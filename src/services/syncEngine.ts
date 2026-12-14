/**
 * Encrypted Sync Engine Coordinator
 * Orchestrates incremental push/pull, client-side encryption + gzip compression,
 * atomic Dexie transactions, conflict resolution, balance recomputation,
 * free-tier quota circuit breaking, cross-tab BroadcastChannel sync, and
 * zero-server `.pfsync` encrypted file transfers.
 */

import { db } from '../db';
import { encryptData } from './crypto';
import { getDeviceId, getDeviceName } from './device';
import {
  deriveRelayAuthToken,
  deriveSyncKey,
  encryptChangeBatch,
  decryptChangeBatch,
  serializeEncryptedSyncFile,
  parseEncryptedSyncFile,
  type SyncCryptoKey,
} from './syncCrypto';
import { SyncAdapter, HttpSyncAdapter, type RelayErrorCode } from './syncAdapter';
import { mergeRecordList, mergeAuditLogs } from './conflictEngine';
import {
  computeWalletBalancesFromTransactions,
  computeSavingsGoalBalances,
} from './balanceRecomputer';
import { resolveEffectiveRelayUrl, PLACEHOLDER_CLOUD_RELAY } from './vaultManager';
import { getServerSessionToken } from './serverAuth';
import type {
  SyncVault,
  DecryptedChangeBatch,
  Wallet,
  AuditLog,
  UserSettings,
  ConflictLog,
  PairedDevice,
} from '../types';

export interface SyncEngineResult {
  success: boolean;
  pushedCount: number;
  pulledCount: number;
  conflictCount: number;
  error?: string;
  code?: RelayErrorCode;
  retryAfterSeconds?: number;
  skippedByGuard?: boolean;
  timestamp: string;
}

export interface RelayGuardState {
  origin: string;
  reason: 'quota' | 'rate_limit' | 'no_cloud_storage';
  cooldownUntilMs: number;
  message: string;
  updatedAt: string;
}

const RELAY_GUARD_PREFIX = 'pf-relay-guard:';
const SYNC_BROADCAST_CHANNEL = 'pf-vault-sync';

// In-memory cache of derived AES-GCM keys to avoid re-running 100k PBKDF2 iterations on every sync
const derivedKeyCache = new Map<string, SyncCryptoKey>();
const inFlightSyncs = new Map<string, Promise<SyncEngineResult>>();

async function getCachedSyncKey(vaultId: string, secret: string, salt: string): Promise<SyncCryptoKey> {
  const cacheKey = `${vaultId}:${secret}:${salt}`;
  const cached = derivedKeyCache.get(cacheKey);
  if (cached) return cached;
  const key = await deriveSyncKey(secret, salt);
  derivedKeyCache.set(cacheKey, key);
  return key;
}

export function getRelayGuardState(origin: string): RelayGuardState | null {
  if (typeof localStorage === 'undefined' || !origin) return null;
  try {
    const raw = localStorage.getItem(`${RELAY_GUARD_PREFIX}${origin}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RelayGuardState;
    if (!parsed || typeof parsed.cooldownUntilMs !== 'number') return null;
    if (Date.now() >= parsed.cooldownUntilMs) {
      localStorage.removeItem(`${RELAY_GUARD_PREFIX}${origin}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearRelayGuardState(origin: string): void {
  if (typeof localStorage === 'undefined' || !origin) return;
  try {
    localStorage.removeItem(`${RELAY_GUARD_PREFIX}${origin}`);
  } catch {
    // Ignore storage unavailability
  }
}

export function recordRelayGuardState(params: {
  origin: string;
  code?: RelayErrorCode;
  retryAfterSeconds?: number;
  message?: string;
}): RelayGuardState | null {
  if (typeof localStorage === 'undefined' || !params.origin) return null;

  let reason: RelayGuardState['reason'] | null = null;
  let defaultDurationSec = 300;
  if (params.code === 'RELAY_QUOTA_EXCEEDED') {
    reason = 'quota';
    defaultDurationSec = 3600;
  } else if (params.code === 'RELAY_STORAGE_NOT_CONFIGURED') {
    reason = 'no_cloud_storage';
    defaultDurationSec = 3600;
  } else if (params.code === 'RATE_LIMITED') {
    reason = 'rate_limit';
    defaultDurationSec = 120;
  }

  if (!reason) return null;

  const durationSec = Math.max(30, Math.min(86400, params.retryAfterSeconds || defaultDurationSec));
  const state: RelayGuardState = {
    origin: params.origin,
    reason,
    cooldownUntilMs: Date.now() + durationSec * 1000,
    message:
      params.message ||
      'Free-tier cloud relay is resting to stay within limits. Local ledger remains 100% active.',
    updatedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(`${RELAY_GUARD_PREFIX}${params.origin}`, JSON.stringify(state));
  } catch {
    // Ignore quota error
  }

  return state;
}

export function notifySameOriginTabs(vaultId: string, sourceDeviceId: string): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(SYNC_BROADCAST_CHANNEL);
    channel.postMessage({ type: 'vault-updated', vaultId, sourceDeviceId, at: Date.now() });
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors
  }
}

export function subscribeSameOriginSync(
  onUpdate: (msg: { vaultId: string; sourceDeviceId: string }) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  try {
    const channel = new BroadcastChannel(SYNC_BROADCAST_CHANNEL);
    const handler = (event: MessageEvent) => {
      const data = event.data as { type?: string; vaultId?: string; sourceDeviceId?: string } | null;
      if (data?.type === 'vault-updated' && data.vaultId) {
        onUpdate({ vaultId: data.vaultId, sourceDeviceId: data.sourceDeviceId || '' });
      }
    };
    channel.addEventListener('message', handler);
    return () => {
      channel.removeEventListener('message', handler);
      channel.close();
    };
  } catch {
    return () => {};
  }
}

/**
 * Creates an AES-256-GCM encrypted pre-sync snapshot backup of the current user's
 * database records before remote changes are merged. Never persists plaintext financial JSON.
 */
export async function createPreSyncBackup(userId: string, vaultSecret?: string): Promise<void> {
  if (typeof localStorage === 'undefined') return;
  const storageKey = `pf-pre-sync-backup-${userId}`;
  try {
    if (!vaultSecret) {
      // Remove any legacy unencrypted snapshot instead of writing plaintext PII/financial records
      localStorage.removeItem(storageKey);
      return;
    }

    const [
      wallets,
      transactions,
      incomeCategories,
      expenseCategories,
      savingsGoals,
      investments,
      settings,
    ] = await Promise.all([
      db.wallets.where('userId').equals(userId).toArray(),
      db.transactions.where('userId').equals(userId).toArray(),
      db.incomeCategories.where('userId').equals(userId).toArray(),
      db.expenseCategories.where('userId').equals(userId).toArray(),
      db.savingsGoals.where('userId').equals(userId).toArray(),
      db.investments.where('userId').equals(userId).toArray(),
      db.settings.get(userId),
    ]);

    const backupData = {
      timestamp: new Date().toISOString(),
      userId,
      wallets,
      transactions,
      incomeCategories,
      expenseCategories,
      savingsGoals,
      investments,
      settings,
    };

    const encryptedSnapshot = await encryptData(JSON.stringify(backupData), vaultSecret);
    localStorage.setItem(storageKey, encryptedSnapshot);
  } catch (err) {
    console.warn('[Sync] Pre-sync backup failed:', err);
  }
}

export function clearPreSyncBackup(userId?: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (userId) {
      localStorage.removeItem(`pf-pre-sync-backup-${userId}`);
    } else {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('pf-pre-sync-backup-')) keysToRemove.push(k);
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Counts how many local records have updatedAt > lastSyncCursor (or lack timestamps before initial sync).
 */
export async function countPendingLocalChanges(vault: SyncVault): Promise<number> {
  const userId = vault.userId;
  const lastCursor = vault.lastSyncCursor || '1970-01-01T00:00:00.000Z';
  const hasSyncedBefore = Boolean(vault.lastSyncCursor);

  const tables = await Promise.all([
    db.wallets.where('userId').equals(userId).toArray(),
    db.transactions.where('userId').equals(userId).toArray(),
    db.incomeCategories.where('userId').equals(userId).toArray(),
    db.expenseCategories.where('userId').equals(userId).toArray(),
    db.savingsGoals.where('userId').equals(userId).toArray(),
    db.savingsContributions.where('userId').equals(userId).toArray(),
    db.investments.where('userId').equals(userId).toArray(),
    db.investmentTransactions.where('userId').equals(userId).toArray(),
    db.rechargeRecords.where('userId').equals(userId).toArray(),
    db.vehicles.where('userId').equals(userId).toArray(),
    db.fuelRecords.where('userId').equals(userId).toArray(),
    db.recurringExpenses.where('userId').equals(userId).toArray(),
  ]);

  let count = 0;
  for (const list of tables) {
    for (const item of list as Array<{ updatedAt?: string; createdAt?: string }>) {
      const t = item.updatedAt || item.createdAt || '';
      if (!t) {
        if (!hasSyncedBefore) count++;
      } else if (t > lastCursor) {
        count++;
      }
    }
  }
  return count;
}

async function loadAllLocalTables(userId: string) {
  const [
    localWallets,
    localTransactions,
    localIncomeCats,
    localExpenseCats,
    localGoals,
    localContributions,
    localInvestments,
    localInvTransactions,
    localRecharges,
    localVehicles,
    localFuels,
    localRecurring,
    localAuditLogs,
    localSettings,
  ] = await Promise.all([
    db.wallets.where('userId').equals(userId).toArray(),
    db.transactions.where('userId').equals(userId).toArray(),
    db.incomeCategories.where('userId').equals(userId).toArray(),
    db.expenseCategories.where('userId').equals(userId).toArray(),
    db.savingsGoals.where('userId').equals(userId).toArray(),
    db.savingsContributions.where('userId').equals(userId).toArray(),
    db.investments.where('userId').equals(userId).toArray(),
    db.investmentTransactions.where('userId').equals(userId).toArray(),
    db.rechargeRecords.where('userId').equals(userId).toArray(),
    db.vehicles.where('userId').equals(userId).toArray(),
    db.fuelRecords.where('userId').equals(userId).toArray(),
    db.recurringExpenses.where('userId').equals(userId).toArray(),
    db.auditLogs.where('userId').equals(userId).toArray(),
    db.settings.where('userId').equals(userId).toArray(),
  ]);

  return {
    localWallets,
    localTransactions,
    localIncomeCats,
    localExpenseCats,
    localGoals,
    localContributions,
    localInvestments,
    localInvTransactions,
    localRecharges,
    localVehicles,
    localFuels,
    localRecurring,
    localAuditLogs,
    localSettings,
  };
}

function buildLocalChangeBatch(params: {
  vault: SyncVault;
  forceFullPush: boolean;
  nowCursor: string;
  deviceId: string;
  deviceName: string;
  tables: Awaited<ReturnType<typeof loadAllLocalTables>>;
}): { changesToPush: DecryptedChangeBatch; totalLocalChanges: number } {
  const { vault, forceFullPush, nowCursor, deviceId, deviceName, tables } = params;
  const hasSyncedBefore = Boolean(vault.lastSyncCursor);
  const lastPushCursor = forceFullPush
    ? '1970-01-01T00:00:00.000Z'
    : vault.lastSyncCursor || '1970-01-01T00:00:00.000Z';

  const filterNewer = <T extends { updatedAt?: string; createdAt?: string; timestamp?: string; deviceId?: string }>(
    records: T[]
  ): T[] => {
    if (forceFullPush) {
      return records.map((r) => (r.deviceId ? r : { ...r, deviceId }));
    }
    return records
      .filter((r) => {
        const time = r.updatedAt || r.createdAt || r.timestamp || '';
        if (!time) return !hasSyncedBefore;
        return time > lastPushCursor;
      })
      .map((r) => (r.deviceId ? r : { ...r, deviceId }));
  };

  // Strip derived currentBalancePaise from pushed wallets (Tier 1: Zero-Balance Transmission)
  const sanitizedWallets: Wallet[] = filterNewer(tables.localWallets).map((w) => ({
    ...w,
    currentBalancePaise: 0,
  }));

  const changesToPush: DecryptedChangeBatch = {
    version: '1.0',
    cursor: nowCursor,
    deviceId,
    deviceName,
    timestamp: nowCursor,
    tables: {
      wallets: sanitizedWallets,
      transactions: filterNewer(tables.localTransactions),
      incomeCategories: filterNewer(tables.localIncomeCats),
      expenseCategories: filterNewer(tables.localExpenseCats),
      savingsGoals: filterNewer(tables.localGoals),
      savingsContributions: filterNewer(tables.localContributions),
      investments: filterNewer(tables.localInvestments),
      investmentTransactions: filterNewer(tables.localInvTransactions),
      rechargeRecords: filterNewer(tables.localRecharges),
      vehicles: filterNewer(tables.localVehicles),
      fuelRecords: filterNewer(tables.localFuels),
      recurringExpenses: filterNewer(tables.localRecurring),
      auditLogs: filterNewer(tables.localAuditLogs),
      settings: filterNewer(tables.localSettings),
    },
  };

  const totalLocalChanges =
    (changesToPush.tables.wallets?.length || 0) +
    (changesToPush.tables.transactions?.length || 0) +
    (changesToPush.tables.incomeCategories?.length || 0) +
    (changesToPush.tables.expenseCategories?.length || 0) +
    (changesToPush.tables.savingsGoals?.length || 0) +
    (changesToPush.tables.savingsContributions?.length || 0) +
    (changesToPush.tables.investments?.length || 0) +
    (changesToPush.tables.investmentTransactions?.length || 0) +
    (changesToPush.tables.rechargeRecords?.length || 0) +
    (changesToPush.tables.vehicles?.length || 0) +
    (changesToPush.tables.fuelRecords?.length || 0) +
    (changesToPush.tables.recurringExpenses?.length || 0) +
    (changesToPush.tables.auditLogs?.length || 0) +
    (changesToPush.tables.settings?.length || 0);

  return { changesToPush, totalLocalChanges };
}

async function applyIncomingBatchesAtomically(params: {
  userId: string;
  incomingBatches: DecryptedChangeBatch[];
  tables: Awaited<ReturnType<typeof loadAllLocalTables>>;
}): Promise<{ pulledCount: number; conflictCount: number }> {
  const { userId, incomingBatches } = params;
  let {
    localWallets,
    localTransactions,
    localIncomeCats,
    localExpenseCats,
    localGoals,
    localContributions,
    localInvestments,
    localInvTransactions,
    localRecharges,
    localVehicles,
    localFuels,
    localRecurring,
    localAuditLogs,
    localSettings,
  } = params.tables;

  let pulledCount = 0;
  let conflictCount = 0;
  const conflictLogsToStore: ConflictLog[] = [];

  await db.transaction(
    'rw',
    [
      db.wallets,
      db.transactions,
      db.incomeCategories,
      db.expenseCategories,
      db.savingsGoals,
      db.savingsContributions,
      db.investments,
      db.investmentTransactions,
      db.rechargeRecords,
      db.vehicles,
      db.fuelRecords,
      db.recurringExpenses,
      db.auditLogs,
      db.settings,
      db.conflictLogs,
    ],
    async () => {
      for (const batch of incomingBatches) {
        const mergeTable = async <
          T extends { id: string; userId?: string; updatedAt?: string; createdAt?: string; deviceId?: string; isDeleted?: boolean }
        >(
          table: {
            bulkGet: (ids: string[]) => Promise<Array<{ userId?: string } | undefined>>;
            bulkPut: (items: T[]) => Promise<unknown>;
          },
          localList: T[],
          remoteList: T[] | undefined,
          entityName: string
        ): Promise<T[]> => {
          if (!remoteList || remoteList.length === 0) return localList;
          pulledCount += remoteList.length;

          const normalizedRemote = remoteList.map((item) => ({ ...item, userId }));
          const { merged, logs } = mergeRecordList(localList, normalizedRemote, entityName, userId);

          if (merged.length > 0) {
            const existingRows = await table.bulkGet(merged.map((m) => m.id));
            const foreignOwned = existingRows.some(
              (row) => row && row.userId && row.userId !== userId
            );
            if (foreignOwned) {
              throw new Error(
                `Sync merge aborted: incoming ${entityName} batch collides with another local profile's record ID.`
              );
            }
          }

          await table.bulkPut(merged);
          if (logs.length > 0) {
            conflictLogsToStore.push(...logs);
            conflictCount += logs.length;
          }
          return merged;
        };

        localWallets = await mergeTable(db.wallets, localWallets, batch.tables.wallets, 'WALLET');
        localTransactions = await mergeTable(db.transactions, localTransactions, batch.tables.transactions, 'TRANSACTION');
        localIncomeCats = await mergeTable(db.incomeCategories, localIncomeCats, batch.tables.incomeCategories, 'INCOME_CATEGORY');
        localExpenseCats = await mergeTable(db.expenseCategories, localExpenseCats, batch.tables.expenseCategories, 'EXPENSE_CATEGORY');
        localGoals = await mergeTable(db.savingsGoals, localGoals, batch.tables.savingsGoals, 'SAVINGS_GOAL');
        localContributions = await mergeTable(db.savingsContributions, localContributions, batch.tables.savingsContributions, 'SAVINGS_CONTRIBUTION');
        localInvestments = await mergeTable(db.investments, localInvestments, batch.tables.investments, 'INVESTMENT');
        localInvTransactions = await mergeTable(db.investmentTransactions, localInvTransactions, batch.tables.investmentTransactions, 'INVESTMENT_TRANSACTION');
        localRecharges = await mergeTable(db.rechargeRecords, localRecharges, batch.tables.rechargeRecords, 'RECHARGE');
        localVehicles = await mergeTable(db.vehicles, localVehicles, batch.tables.vehicles, 'VEHICLE');
        localFuels = await mergeTable(db.fuelRecords, localFuels, batch.tables.fuelRecords, 'FUEL');
        localRecurring = await mergeTable(db.recurringExpenses, localRecurring, batch.tables.recurringExpenses, 'RECURRING');

        if (batch.tables.auditLogs && batch.tables.auditLogs.length > 0) {
          const normalizedLogs = batch.tables.auditLogs.map((l) => ({ ...l, userId }));
          pulledCount += normalizedLogs.length;
          localAuditLogs = mergeAuditLogs(localAuditLogs, normalizedLogs) as AuditLog[];
          if (localAuditLogs.length > 0) {
            const existingLogs = await db.auditLogs.bulkGet(localAuditLogs.map((l) => l.id));
            const foreignLog = existingLogs.some((row) => row && row.userId && row.userId !== userId);
            if (foreignLog) {
              throw new Error('Sync merge aborted: audit log ID conflict with another profile.');
            }
          }
          await db.auditLogs.bulkPut(localAuditLogs);
        }

        if (batch.tables.settings && batch.tables.settings.length > 0) {
          const remoteSetting: UserSettings = { ...batch.tables.settings[0], userId };
          const localSetting = localSettings[0];
          const remoteTime = new Date(remoteSetting.updatedAt || 0).getTime();
          const localTime = new Date(localSetting?.updatedAt || 0).getTime();
          if (!localSetting || (remoteTime > 0 && (!localSetting.updatedAt || remoteTime > localTime))) {
            await db.settings.put(remoteSetting);
            localSettings = [remoteSetting];
            pulledCount += 1;
          }
        }
      }

      if (conflictLogsToStore.length > 0) {
        await db.conflictLogs.bulkPut(conflictLogsToStore);
      }

      // Recompute and persist all wallet and goal balances deterministically from ledger
      const [allWallets, allTransactions, allGoals] = await Promise.all([
        db.wallets.where('userId').equals(userId).toArray(),
        db.transactions.where('userId').equals(userId).toArray(),
        db.savingsGoals.where('userId').equals(userId).toArray(),
      ]);

      const recomputedWallets = computeWalletBalancesFromTransactions(allWallets, allTransactions);
      const recomputedGoals = computeSavingsGoalBalances(allGoals, allTransactions);

      await Promise.all([
        db.wallets.bulkPut(recomputedWallets),
        db.savingsGoals.bulkPut(recomputedGoals),
      ]);
    }
  );

  return { pulledCount, conflictCount };
}

/**
 * Executes an End-to-End Encrypted synchronization pass (deduplicated per vault).
 */
export async function executeSync(params: {
  vault: SyncVault;
  secret: string;
  adapter?: SyncAdapter;
  forceFullPush?: boolean;
  isBackground?: boolean;
}): Promise<SyncEngineResult> {
  const key = params.vault.vaultId;
  const existing = inFlightSyncs.get(key);
  if (existing && !params.forceFullPush) {
    return existing;
  }

  const runPromise = runSyncInternal(params).finally(() => {
    if (inFlightSyncs.get(key) === runPromise) {
      inFlightSyncs.delete(key);
    }
  });
  inFlightSyncs.set(key, runPromise);
  return runPromise;
}

async function runSyncInternal(params: {
  vault: SyncVault;
  secret: string;
  adapter?: SyncAdapter;
  forceFullPush?: boolean;
  isBackground?: boolean;
}): Promise<SyncEngineResult> {
  const { vault, secret, forceFullPush = false, isBackground = false } = params;
  const userId = vault.userId;
  const deviceId = getDeviceId();
  const deviceName = getDeviceName();
  const effectiveRelay = resolveEffectiveRelayUrl(vault.remoteUrl);

  const result: SyncEngineResult = {
    success: false,
    pushedCount: 0,
    pulledCount: 0,
    conflictCount: 0,
    timestamp: new Date().toISOString(),
  };

  if (!params.adapter && (!effectiveRelay || effectiveRelay === PLACEHOLDER_CLOUD_RELAY)) {
    return {
      ...result,
      error:
        'Sync relay URL is not configured. Use Zero-Server .pfsync File Sync or configure a relay URL in Settings -> Offline & Synchronization.',
    };
  }

  // Respect free-tier quota / rate-limit circuit breaker during background syncs (0 wasted server calls)
  if (!params.adapter && isBackground) {
    const guard = getRelayGuardState(effectiveRelay);
    if (guard) {
      return {
        ...result,
        skippedByGuard: true,
        code:
          guard.reason === 'quota'
            ? 'RELAY_QUOTA_EXCEEDED'
            : guard.reason === 'no_cloud_storage'
            ? 'RELAY_STORAGE_NOT_CONFIGURED'
            : 'RATE_LIMITED',
        error: guard.message,
      };
    }
  }

  const relayAuthToken = params.adapter ? undefined : await deriveRelayAuthToken(vault.vaultId, secret);
  const serverSessionToken = params.adapter ? undefined : getServerSessionToken() || undefined;
  const adapter =
    params.adapter || new HttpSyncAdapter(effectiveRelay, relayAuthToken, serverSessionToken);

  try {
    const nowCursor = new Date().toISOString();
    const tables = await loadAllLocalTables(userId);
    const { changesToPush, totalLocalChanges } = buildLocalChangeBatch({
      vault,
      forceFullPush,
      nowCursor,
      deviceId,
      deviceName,
      tables,
    });

    let cachedKey: SyncCryptoKey | null = null;
    const ensureKey = async () => {
      if (!cachedKey) {
        cachedKey = await getCachedSyncKey(vault.vaultId, secret, vault.salt);
      }
      return cachedKey;
    };

    // 1. Push local changes if any exist
    if (totalLocalChanges > 0) {
      const key = await ensureKey();
      const envelope = await encryptChangeBatch(changesToPush, key, vault.salt, vault.vaultId, deviceId);
      const pushRes = await adapter.push(vault.vaultId, envelope);
      if (!pushRes.success) {
        if (!params.adapter) {
          recordRelayGuardState({
            origin: effectiveRelay,
            code: pushRes.code,
            retryAfterSeconds: pushRes.retryAfterSeconds,
            message: pushRes.error,
          });
        }
        result.code = pushRes.code;
        result.retryAfterSeconds = pushRes.retryAfterSeconds;
        throw new Error(pushRes.error || 'Failed to push changes to sync vault');
      }
      result.pushedCount = totalLocalChanges;
    }

    // 2. Pull remote changes since last remote pull cursor
    const pullSince = vault.lastPullCursor ?? vault.lastSyncCursor;
    const pullRes = await adapter.pull(vault.vaultId, pullSince);
    if (!pullRes.success) {
      if (!params.adapter) {
        recordRelayGuardState({
          origin: effectiveRelay,
          code: pullRes.code,
          retryAfterSeconds: pullRes.retryAfterSeconds,
          message: pullRes.error,
        });
      }
      result.code = pullRes.code;
      result.retryAfterSeconds = pullRes.retryAfterSeconds;
      throw new Error(pullRes.error || 'Failed to pull changes from sync vault');
    }

    if (!params.adapter) {
      clearRelayGuardState(effectiveRelay);
    }

    const revokedSet = new Set(vault.revokedDeviceIds || []);
    const remoteEnvelopes = pullRes.envelopes.filter(
      (e) => e.deviceId !== deviceId && !revokedSet.has(e.deviceId)
    );

    const updatedDevices: PairedDevice[] = [...(vault.pairedDevices || [])];

    if (remoteEnvelopes.length > 0) {
      await createPreSyncBackup(userId, secret);
      const key = await ensureKey();

      const incomingBatches: DecryptedChangeBatch[] = [];
      for (const env of remoteEnvelopes) {
        const decrypted = await decryptChangeBatch(env, key);
        incomingBatches.push(decrypted);

        const existingDevice = updatedDevices.find((d) => d.deviceId === env.deviceId);
        if (existingDevice) {
          existingDevice.lastSyncAt = new Date().toISOString();
          if (decrypted.deviceName && existingDevice.name.startsWith('Remote Device')) {
            existingDevice.name = decrypted.deviceName;
          }
        } else {
          updatedDevices.push({
            deviceId: env.deviceId,
            name: decrypted.deviceName || `Paired Device (${env.deviceId.slice(0, 6)})`,
            pairedAt: env.createdAt || new Date().toISOString(),
            lastSyncAt: new Date().toISOString(),
            isCurrent: false,
          });
        }
      }

      const applied = await applyIncomingBatchesAtomically({
        userId,
        incomingBatches,
        tables,
      });
      result.pulledCount = applied.pulledCount;
      result.conflictCount = applied.conflictCount;
    }

    // 3. Advance local push cursor & remote pull cursor independently
    const nextLocalPushCursor = totalLocalChanges > 0 ? nowCursor : vault.lastSyncCursor || nowCursor;
    const nextPullCursor = pullRes.latestCursor || vault.lastPullCursor;

    const latestVault = (await db.syncVaults.get(vault.vaultId)) || vault;
    const updatedVault: SyncVault = {
      ...latestVault,
      remoteUrl: effectiveRelay,
      lastSyncCursor: nextLocalPushCursor,
      lastPullCursor: nextPullCursor,
      lastSyncedAt: new Date().toISOString(),
      pairedDevices: updatedDevices,
    };

    await db.syncVaults.put(updatedVault);

    if (result.pulledCount > 0 || result.pushedCount > 0) {
      notifySameOriginTabs(vault.vaultId, deviceId);
    }

    result.success = true;
    return result;
  } catch (err) {
    result.success = false;
    result.error = (err as Error).message;
    return result;
  }
}

/**
 * Zero-Server Fallback: exports an AES-256-GCM encrypted + gzip-compressed `.pfsync`
 * file that pairs/syncs directly via AirDrop, WhatsApp, Nearby Share, or Drive with
 * 0 server invocations and 0 database commands.
 */
export async function exportEncryptedSyncFile(params: {
  vault: SyncVault;
  secret: string;
  forceFullSnapshot?: boolean;
}): Promise<{ fileContent: string; filename: string; recordCount: number }> {
  const { vault, secret, forceFullSnapshot = true } = params;
  const deviceId = getDeviceId();
  const deviceName = getDeviceName();
  const nowCursor = new Date().toISOString();

  const tables = await loadAllLocalTables(vault.userId);
  const { changesToPush, totalLocalChanges } = buildLocalChangeBatch({
    vault,
    forceFullPush: forceFullSnapshot,
    nowCursor,
    deviceId,
    deviceName,
    tables,
  });

  const key = await getCachedSyncKey(vault.vaultId, secret, vault.salt);
  const envelope = await encryptChangeBatch(changesToPush, key, vault.salt, vault.vaultId, deviceId);
  const fileContent = serializeEncryptedSyncFile(envelope);
  const datePart = nowCursor.split('T')[0];

  return {
    fileContent,
    filename: `RupeeLedger_Sync_${datePart}.pfsync`,
    recordCount: totalLocalChanges,
  };
}

/**
 * Zero-Server Fallback: decrypts and merges a `.pfsync` encrypted file from a paired device
 * using the exact same atomic LWW conflict resolver & balance recomputer.
 */
export async function importEncryptedSyncFile(params: {
  vault: SyncVault;
  secret: string;
  rawFileText: string;
}): Promise<SyncEngineResult> {
  const { vault, secret, rawFileText } = params;
  const timestamp = new Date().toISOString();

  try {
    const envelope = parseEncryptedSyncFile(rawFileText);
    if (envelope.vaultId !== vault.vaultId) {
      throw new Error('This .pfsync file belongs to a different sync vault.');
    }

    const revokedSet = new Set(vault.revokedDeviceIds || []);
    if (revokedSet.has(envelope.deviceId)) {
      throw new Error('This .pfsync file was created by a revoked device.');
    }

    const key = await getCachedSyncKey(vault.vaultId, secret, vault.salt);
    const decrypted = await decryptChangeBatch(envelope, key);

    await createPreSyncBackup(vault.userId, secret);
    const tables = await loadAllLocalTables(vault.userId);
    const applied = await applyIncomingBatchesAtomically({
      userId: vault.userId,
      incomingBatches: [decrypted],
      tables,
    });

    const updatedDevices = [...(vault.pairedDevices || [])];
    if (envelope.deviceId && envelope.deviceId !== getDeviceId()) {
      const existing = updatedDevices.find((d) => d.deviceId === envelope.deviceId);
      if (existing) {
        existing.lastSyncAt = timestamp;
      } else {
        updatedDevices.push({
          deviceId: envelope.deviceId,
          name: decrypted.deviceName || `File Synced Device (${envelope.deviceId.slice(0, 6)})`,
          pairedAt: envelope.createdAt || timestamp,
          lastSyncAt: timestamp,
          isCurrent: false,
        });
      }
    }

    const latestVault = (await db.syncVaults.get(vault.vaultId)) || vault;
    await db.syncVaults.put({
      ...latestVault,
      lastSyncedAt: timestamp,
      pairedDevices: updatedDevices,
    });

    notifySameOriginTabs(vault.vaultId, getDeviceId());

    return {
      success: true,
      pushedCount: 0,
      pulledCount: applied.pulledCount,
      conflictCount: applied.conflictCount,
      timestamp,
    };
  } catch (err) {
    return {
      success: false,
      pushedCount: 0,
      pulledCount: 0,
      conflictCount: 0,
      error: (err as Error).message,
      timestamp,
    };
  }
}

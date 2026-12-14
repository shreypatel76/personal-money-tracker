/**
 * Shared Backup Parsing, Validation & Atomic IndexedDB Restore Service
 *
 * Used both by Settings -> Data Center (in-session restore) and AuthScreen
 * (Sign-In / Sign-Up recovered account import) with zero duplicated logic.
 */

import { db } from '../db';
import { decryptData } from './crypto';
import { logAudit } from './auditLogger';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface ValidatedBackupData {
  wallets: Record<string, any>[];
  transactions: Record<string, any>[];
  incomeCategories: Record<string, any>[];
  expenseCategories: Record<string, any>[];
  savingsGoals: Record<string, any>[];
  savingsContributions: Record<string, any>[];
  investments: Record<string, any>[];
  investmentTransactions: Record<string, any>[];
  rechargeRecords: Record<string, any>[];
  vehicles: Record<string, any>[];
  fuelRecords: Record<string, any>[];
  recurringExpenses: Record<string, any>[];
  meta: {
    exportedAt?: string;
    recoveredFrom?: string;
    originalUserId?: string;
  };
}

export function isEncryptedBackupText(rawText: string, fileName?: string): boolean {
  return Boolean(fileName?.endsWith('.pfenc') || rawText.includes('"algorithm": "AES-GCM-256"'));
}

function sanitizeRow(
  raw: unknown,
  targetUserId: string,
  requiredNumericFields: string[] = []
): Record<string, any> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid backup record format.');
  }
  const rec: Record<string, any> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!FORBIDDEN_KEYS.has(k)) rec[k] = v;
  }
  if (typeof rec.id !== 'string' || !rec.id.trim() || rec.id.length > 128 || FORBIDDEN_KEYS.has(rec.id)) {
    throw new Error('Invalid backup record: missing or unsafe record id.');
  }
  for (const field of requiredNumericFields) {
    const n = rec[field];
    if (typeof n !== 'number' || !Number.isFinite(n)) {
      throw new Error(`Invalid numeric value for "${field}" in backup.`);
    }
  }
  rec.userId = targetUserId;
  return rec;
}

function sanitizeTableRows(
  arr: unknown,
  targetUserId: string,
  requiredNumericFields: string[] = []
): Record<string, any>[] {
  if (arr === undefined || arr === null) return [];
  if (!Array.isArray(arr)) throw new Error('Invalid backup table structure.');
  return arr.map((item) => sanitizeRow(item, targetUserId, requiredNumericFields));
}

/**
 * Parses and strictly validates a `.json` or encrypted `.pfenc` backup string.
 */
export async function parseAndValidateBackupPayload(
  rawText: string,
  targetUserId: string,
  decryptPassphrase?: string,
  fileName?: string
): Promise<ValidatedBackupData> {
  let decodedJson = rawText;
  if (isEncryptedBackupText(rawText, fileName)) {
    if (!decryptPassphrase?.trim()) {
      throw new Error('Enter the decryption passphrase for this .pfenc backup.');
    }
    decodedJson = await decryptData(rawText, decryptPassphrase.trim());
  }

  const data = JSON.parse(decodedJson);
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    data.app !== 'PersonalFinance' ||
    !Array.isArray(data.wallets) ||
    !Array.isArray(data.transactions)
  ) {
    throw new Error('Invalid backup file: Unrecognized application signature or missing core tables.');
  }

  return {
    wallets: sanitizeTableRows(data.wallets, targetUserId, ['openingBalancePaise', 'currentBalancePaise']),
    transactions: sanitizeTableRows(data.transactions, targetUserId, ['amountPaise']),
    incomeCategories: sanitizeTableRows(data.incomeCategories, targetUserId),
    expenseCategories: sanitizeTableRows(data.expenseCategories, targetUserId),
    savingsGoals: sanitizeTableRows(data.savingsGoals, targetUserId, ['targetAmountPaise']),
    savingsContributions: sanitizeTableRows(data.savingsContributions, targetUserId, ['amountPaise']),
    investments: sanitizeTableRows(data.investments, targetUserId, ['quantity', 'averageBuyPricePaise']),
    investmentTransactions: sanitizeTableRows(data.investmentTransactions, targetUserId, [
      'quantity',
      'totalAmountPaise',
    ]),
    rechargeRecords: sanitizeTableRows(data.rechargeRecords, targetUserId, ['amountPaise']),
    vehicles: sanitizeTableRows(data.vehicles, targetUserId),
    fuelRecords: sanitizeTableRows(data.fuelRecords, targetUserId, ['totalAmountPaise']),
    recurringExpenses: sanitizeTableRows(data.recurringExpenses, targetUserId, ['amountPaise']),
    meta: {
      exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : undefined,
      recoveredFrom: typeof data.recoveredFrom === 'string' ? data.recoveredFrom : undefined,
      originalUserId: typeof data.originalUserId === 'string' ? data.originalUserId : undefined,
    },
  };
}

/**
 * Generates fresh unique UUIDs for every entity in a validated backup while preserving all
 * foreign-key links (`walletId`, `targetWalletId`, `categoryId`, `goalId`, `investmentId`,
 * `vehicleId`, `referenceId`). Used when importing a backup into a new account profile on a
 * device where another profile already owns the original IDs.
 */
export function remapValidatedBackupIds(validated: ValidatedBackupData): ValidatedBackupData {
  const idMap = new Map<string, string>();
  const tableNames = [
    'wallets',
    'transactions',
    'incomeCategories',
    'expenseCategories',
    'savingsGoals',
    'savingsContributions',
    'investments',
    'investmentTransactions',
    'rechargeRecords',
    'vehicles',
    'fuelRecords',
    'recurringExpenses',
  ] as const;

  for (const tName of tableNames) {
    for (const row of validated[tName]) {
      if (row.id && !idMap.has(row.id)) {
        idMap.set(row.id, crypto.randomUUID());
      }
    }
  }

  const fkFields = [
    'walletId',
    'targetWalletId',
    'categoryId',
    'goalId',
    'investmentId',
    'vehicleId',
    'referenceId',
  ] as const;

  const mapRows = (rows: Record<string, any>[]) =>
    rows.map((row) => {
      const next: Record<string, any> = {
        ...row,
        id: idMap.get(row.id) || crypto.randomUUID(),
      };
      for (const fk of fkFields) {
        if (typeof row[fk] === 'string' && idMap.has(row[fk])) {
          next[fk] = idMap.get(row[fk]);
        }
      }
      return next;
    });

  return {
    wallets: mapRows(validated.wallets),
    transactions: mapRows(validated.transactions),
    incomeCategories: mapRows(validated.incomeCategories),
    expenseCategories: mapRows(validated.expenseCategories),
    savingsGoals: mapRows(validated.savingsGoals),
    savingsContributions: mapRows(validated.savingsContributions),
    investments: mapRows(validated.investments),
    investmentTransactions: mapRows(validated.investmentTransactions),
    rechargeRecords: mapRows(validated.rechargeRecords),
    vehicles: mapRows(validated.vehicles),
    fuelRecords: mapRows(validated.fuelRecords),
    recurringExpenses: mapRows(validated.recurringExpenses),
    meta: validated.meta,
  };
}

/**
 * Atomically restores validated backup tables into IndexedDB for `userId`.
 * If any incoming row ID is already owned by a different profile on this device,
 * all backup IDs and foreign keys are safely remapped to fresh UUIDs so neither
 * profile overwrites the other.
 */
export async function restoreBackupIntoUser(params: {
  userId: string;
  validated: ValidatedBackupData;
  isEncrypted?: boolean;
  sourceNote?: string;
}): Promise<{ walletsCount: number; transactionsCount: number }> {
  const { userId, validated, isEncrypted = false, sourceNote } = params;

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
    ],
    async () => {
      const checkForeignCollision = async () => {
        const checks: Array<{
          table: { bulkGet: (ids: string[]) => Promise<Array<{ userId?: string } | undefined>> };
          rows: Record<string, any>[];
        }> = [
          { table: db.wallets, rows: validated.wallets },
          { table: db.transactions, rows: validated.transactions },
          { table: db.incomeCategories, rows: validated.incomeCategories },
          { table: db.expenseCategories, rows: validated.expenseCategories },
          { table: db.savingsGoals, rows: validated.savingsGoals },
          { table: db.savingsContributions, rows: validated.savingsContributions },
          { table: db.investments, rows: validated.investments },
          { table: db.investmentTransactions, rows: validated.investmentTransactions },
          { table: db.rechargeRecords, rows: validated.rechargeRecords },
          { table: db.vehicles, rows: validated.vehicles },
          { table: db.fuelRecords, rows: validated.fuelRecords },
          { table: db.recurringExpenses, rows: validated.recurringExpenses },
        ];
        for (const { table, rows } of checks) {
          if (!rows.length) continue;
          const existing = await table.bulkGet(rows.map((r) => r.id));
          if (existing.some((row) => row && row.userId && row.userId !== userId)) {
            return true;
          }
        }
        return false;
      };

      const hasCollision = await checkForeignCollision();
      const targetData = hasCollision ? remapValidatedBackupIds(validated) : validated;

      const tableBindings: Array<{
        table: {
          bulkPut: (rows: any[]) => Promise<unknown>;
        };
        rows: Record<string, any>[];
      }> = [
        { table: db.wallets, rows: targetData.wallets },
        { table: db.transactions, rows: targetData.transactions },
        { table: db.incomeCategories, rows: targetData.incomeCategories },
        { table: db.expenseCategories, rows: targetData.expenseCategories },
        { table: db.savingsGoals, rows: targetData.savingsGoals },
        { table: db.savingsContributions, rows: targetData.savingsContributions },
        { table: db.investments, rows: targetData.investments },
        { table: db.investmentTransactions, rows: targetData.investmentTransactions },
        { table: db.rechargeRecords, rows: targetData.rechargeRecords },
        { table: db.vehicles, rows: targetData.vehicles },
        { table: db.fuelRecords, rows: targetData.fuelRecords },
        { table: db.recurringExpenses, rows: targetData.recurringExpenses },
      ];

      for (const { table, rows } of tableBindings) {
        if (!rows.length) continue;
        await table.bulkPut(rows);
      }
    }
  );

  await logAudit({
    userId,
    entityType: 'USER_SETTINGS',
    entityId: userId,
    action: 'RESTORE',
    details:
      sourceNote ||
      `Restored database from ${isEncrypted ? '.pfenc encrypted' : '.json'} backup file (${validated.wallets.length} wallets, ${validated.transactions.length} transactions)`,
  });

  return {
    walletsCount: validated.wallets.length,
    transactionsCount: validated.transactions.length,
  };
}

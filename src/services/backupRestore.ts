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
 * Atomically restores validated backup tables into IndexedDB for `userId`,
 * aborting if any incoming primary keys collide with another local profile's records.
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
      const tableBindings: Array<{
        table: {
          bulkGet: (ids: string[]) => Promise<Array<{ userId?: string } | undefined>>;
          bulkPut: (rows: any[]) => Promise<unknown>;
        };
        rows: Record<string, any>[];
        label: string;
      }> = [
        { table: db.wallets, rows: validated.wallets, label: 'wallets' },
        { table: db.transactions, rows: validated.transactions, label: 'transactions' },
        { table: db.incomeCategories, rows: validated.incomeCategories, label: 'incomeCategories' },
        { table: db.expenseCategories, rows: validated.expenseCategories, label: 'expenseCategories' },
        { table: db.savingsGoals, rows: validated.savingsGoals, label: 'savingsGoals' },
        { table: db.savingsContributions, rows: validated.savingsContributions, label: 'savingsContributions' },
        { table: db.investments, rows: validated.investments, label: 'investments' },
        {
          table: db.investmentTransactions,
          rows: validated.investmentTransactions,
          label: 'investmentTransactions',
        },
        { table: db.rechargeRecords, rows: validated.rechargeRecords, label: 'rechargeRecords' },
        { table: db.vehicles, rows: validated.vehicles, label: 'vehicles' },
        { table: db.fuelRecords, rows: validated.fuelRecords, label: 'fuelRecords' },
        { table: db.recurringExpenses, rows: validated.recurringExpenses, label: 'recurringExpenses' },
      ];

      for (const { table, rows, label } of tableBindings) {
        if (!rows.length) continue;
        const existing = await table.bulkGet(rows.map((r) => r.id));
        const foreignConflict = existing.some((row) => row && row.userId && row.userId !== userId);
        if (foreignConflict) {
          throw new Error(
            `Restore aborted: backup "${label}" contains record IDs owned by another profile on this device.`
          );
        }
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

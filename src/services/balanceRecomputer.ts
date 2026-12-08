/**
 * Deterministic Wallet Balance Recomputer
 * Implements mathematical derivation of wallet balances directly from transactions.
 * Balances are never blindly trusted from remote nodes during sync.
 */

import { db } from '../db';
import type { Wallet, Transaction, SavingsGoal } from '../types';

/**
 * Pure calculation function: derives currentBalancePaise for all wallets
 * based strictly on openingBalancePaise and all non-deleted transactions.
 */
export function computeWalletBalancesFromTransactions(
  wallets: Wallet[],
  transactions: Transaction[]
): Wallet[] {
  // Map of walletId -> balance delta in paise
  const deltas: Record<string, number> = {};

  for (const w of wallets) {
    deltas[w.id] = 0;
  }

  // Iterate over transactions in deterministic order
  for (const tx of transactions) {
    if (tx.isDeleted) continue;

    const amount = Math.round(tx.amountPaise || 0);

    // Primary wallet effects
    if (tx.walletId && deltas[tx.walletId] !== undefined) {
      switch (tx.type) {
        case 'income':
          deltas[tx.walletId] += amount;
          break;
        case 'expense':
        case 'fuel':
        case 'recharge':
          deltas[tx.walletId] -= amount;
          break;
        case 'transfer':
          // Outflow from source wallet
          deltas[tx.walletId] -= amount;
          break;
        case 'savings_allocation':
          deltas[tx.walletId] -= amount;
          break;
        case 'savings_withdrawal':
          deltas[tx.walletId] += amount;
          break;
        case 'investment_buy':
          deltas[tx.walletId] -= amount;
          break;
        case 'investment_sell':
          deltas[tx.walletId] += amount;
          break;
        case 'adjustment':
          deltas[tx.walletId] += amount;
          break;
      }
    }

    // Target wallet effects for transfers
    if (tx.type === 'transfer' && tx.targetWalletId && deltas[tx.targetWalletId] !== undefined) {
      deltas[tx.targetWalletId] += amount;
    }
  }

  // Return new wallet records with computed currentBalancePaise
  return wallets.map((w) => {
    const opening = Math.round(w.openingBalancePaise || 0);
    const calculatedBalance = opening + (deltas[w.id] || 0);
    return {
      ...w,
      currentBalancePaise: calculatedBalance,
    };
  });
}

/**
 * Pure calculation function: derives currentSavedPaise for savings goals
 * based strictly on initialSavedPaise and transactions of type 'savings_allocation' and 'savings_withdrawal'.
 */
export function computeSavingsGoalBalances(
  goals: SavingsGoal[],
  transactions: Transaction[]
): SavingsGoal[] {
  const goalDeltas: Record<string, number> = {};
  for (const g of goals) {
    goalDeltas[g.id] = 0;
  }

  for (const tx of transactions) {
    if (tx.isDeleted) continue;
    if (!tx.referenceId) continue;

    const goalId = tx.referenceId;
    if (goalDeltas[goalId] !== undefined) {
      if (tx.type === 'savings_allocation') {
        goalDeltas[goalId] += Math.round(tx.amountPaise || 0);
      } else if (tx.type === 'savings_withdrawal') {
        goalDeltas[goalId] -= Math.round(tx.amountPaise || 0);
      }
    }
  }

  return goals.map((g) => {
    const initial = Math.round(g.initialSavedPaise || 0);
    const currentSaved = Math.max(0, initial + (goalDeltas[g.id] || 0));
    const isCompleted = g.targetAmountPaise > 0 && currentSaved >= g.targetAmountPaise;
    return {
      ...g,
      currentSavedPaise: currentSaved,
      status: isCompleted && g.status === 'in_progress' ? 'completed' : g.status,
    };
  });
}

/**
 * Recomputes and persists wallet and savings goal balances in Dexie
 * in a single atomic transaction.
 */
export async function recomputeAndPersistAllBalances(userId: string): Promise<void> {
  await db.transaction('rw', [db.wallets, db.transactions, db.savingsGoals], async () => {
    const [wallets, transactions, goals] = await Promise.all([
      db.wallets.where('userId').equals(userId).toArray(),
      db.transactions.where('userId').equals(userId).toArray(),
      db.savingsGoals.where('userId').equals(userId).toArray(),
    ]);

    const updatedWallets = computeWalletBalancesFromTransactions(wallets, transactions);
    const updatedGoals = computeSavingsGoalBalances(goals, transactions);

    await Promise.all([
      db.wallets.bulkPut(updatedWallets),
      db.savingsGoals.bulkPut(updatedGoals),
    ]);
  });
}

/**
 * Strips volatile derived currentBalancePaise before transmission.
 * Ensures remote devices NEVER ingest a remote balance number.
 */
export function sanitizeWalletForSync(wallet: Wallet): Omit<Wallet, 'currentBalancePaise'> {
  const { currentBalancePaise, ...cleanWallet } = wallet;
  return cleanWallet;
}

/**
 * Scans transactions for accidental duplicate entries logged on separate offline devices.
 * Flagged if two non-deleted transactions share:
 * - Same amountPaise
 * - Same type
 * - Same walletId
 * - Similar date/timestamp
 * - Created from different deviceIds
 */
export function detectPotentialDuplicateTransactions(transactions: Transaction[]): Transaction[][] {
  const duplicates: Transaction[][] = [];
  const activeTxs = transactions.filter((t) => !t.isDeleted);
  const seen = new Set<string>();

  for (let i = 0; i < activeTxs.length; i++) {
    const a = activeTxs[i];
    if (seen.has(a.id)) continue;

    const group: Transaction[] = [a];

    for (let j = i + 1; j < activeTxs.length; j++) {
      const b = activeTxs[j];
      if (seen.has(b.id)) continue;

      const isSameAmount = a.amountPaise === b.amountPaise;
      const isSameType = a.type === b.type;
      const isSameWallet = a.walletId === b.walletId;
      const isDiffDevice = a.deviceId && b.deviceId && a.deviceId !== b.deviceId;
      const isSameDate = a.date === b.date;

      if (isSameAmount && isSameType && isSameWallet && isDiffDevice && isSameDate) {
        group.push(b);
        seen.add(b.id);
      }
    }

    if (group.length > 1) {
      seen.add(a.id);
      duplicates.push(group);
    }
  }

  return duplicates;
}

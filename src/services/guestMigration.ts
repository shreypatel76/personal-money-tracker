import { db } from '../db';
import { getDeviceId } from './device';
import { logAudit } from './auditLogger';
import {
  computeSavingsGoalBalances,
  computeWalletBalancesFromTransactions,
} from './balanceRecomputer';

export interface GuestMigrationSummary {
  guestUserId: string;
  guestName: string;
  transactionsCount: number;
  customWalletsCount: number;
  goalsCount: number;
  investmentsCount: number;
  otherCount: number;
  totalItems: number;
}

const DEFAULT_WALLET_NAMES = new Set([
  'SBI YONO Main',
  'PhonePe',
  'Google Pay',
  'Cash in Hand',
  'Paytm Wallet',
  'FamPay',
]);

/**
 * Checks whether any local Guest profile has user-created financial records
 * eligible for non-destructive migration into a signed-in account.
 */
export async function detectGuestMigrationCandidate(
  targetUserId: string
): Promise<GuestMigrationSummary | null> {
  const allUsers = await db.users.toArray();
  const guestUsers = allUsers.filter((u) => u.isGuest && !u.isDeleted && u.id !== targetUserId);
  if (guestUsers.length === 0) return null;

  for (const guest of guestUsers) {
    const [txs, wallets, goals, investments, recharges, fuels, recurring] = await Promise.all([
      db.transactions.where('userId').equals(guest.id).toArray(),
      db.wallets.where('userId').equals(guest.id).toArray(),
      db.savingsGoals.where('userId').equals(guest.id).toArray(),
      db.investments.where('userId').equals(guest.id).toArray(),
      db.rechargeRecords.where('userId').equals(guest.id).toArray(),
      db.fuelRecords.where('userId').equals(guest.id).toArray(),
      db.recurringExpenses.where('userId').equals(guest.id).toArray(),
    ]);

    const activeTx = txs.filter((t) => !t.isDeleted);
    const activeWallets = wallets.filter(
      (w) =>
        !w.isDeleted &&
        (!DEFAULT_WALLET_NAMES.has(w.name) ||
          w.openingBalancePaise !== 0 ||
          w.currentBalancePaise !== 0)
    );
    const activeGoals = goals.filter((g) => !g.isDeleted);
    const activeInvestments = investments.filter((i) => !i.isDeleted);
    const activeOther =
      recharges.filter((r) => !r.isDeleted).length +
      fuels.filter((f) => !f.isDeleted).length +
      recurring.filter((r) => !r.isDeleted).length;

    const totalItems =
      activeTx.length +
      activeWallets.length +
      activeGoals.length +
      activeInvestments.length +
      activeOther;

    if (totalItems > 0) {
      return {
        guestUserId: guest.id,
        guestName: guest.displayName || 'Guest Explorer',
        transactionsCount: activeTx.length,
        customWalletsCount: activeWallets.length,
        goalsCount: activeGoals.length,
        investmentsCount: activeInvestments.length,
        otherCount: activeOther,
        totalItems,
      };
    }
  }

  return null;
}

/**
 * Safely merges non-deleted guest financial records into `targetUserId` without
 * overwriting any existing target account data. Default wallets with matching
 * names remap cleanly to the target account's wallets; all balances are recomputed
 * deterministically from the combined ledger.
 */
export async function migrateGuestDataToAccount(params: {
  guestUserId: string;
  targetUserId: string;
  removeGuestAfter?: boolean;
}): Promise<{ migratedCount: number }> {
  const { guestUserId, targetUserId, removeGuestAfter = true } = params;
  if (!guestUserId || !targetUserId || guestUserId === targetUserId) {
    return { migratedCount: 0 };
  }

  const now = new Date().toISOString();
  const deviceId = getDeviceId();
  let migratedCount = 0;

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
      db.users,
    ],
    async () => {
      const [
        guestWallets,
        targetWallets,
        guestTxs,
        guestIncomeCats,
        targetIncomeCats,
        guestExpenseCats,
        targetExpenseCats,
        guestGoals,
        guestContribs,
        guestInvestments,
        guestInvTxs,
        guestRecharges,
        guestVehicles,
        targetVehicles,
        guestFuels,
        guestRecurring,
      ] = await Promise.all([
        db.wallets.where('userId').equals(guestUserId).toArray(),
        db.wallets.where('userId').equals(targetUserId).toArray(),
        db.transactions.where('userId').equals(guestUserId).toArray(),
        db.incomeCategories.where('userId').equals(guestUserId).toArray(),
        db.incomeCategories.where('userId').equals(targetUserId).toArray(),
        db.expenseCategories.where('userId').equals(guestUserId).toArray(),
        db.expenseCategories.where('userId').equals(targetUserId).toArray(),
        db.savingsGoals.where('userId').equals(guestUserId).toArray(),
        db.savingsContributions.where('userId').equals(guestUserId).toArray(),
        db.investments.where('userId').equals(guestUserId).toArray(),
        db.investmentTransactions.where('userId').equals(guestUserId).toArray(),
        db.rechargeRecords.where('userId').equals(guestUserId).toArray(),
        db.vehicles.where('userId').equals(guestUserId).toArray(),
        db.vehicles.where('userId').equals(targetUserId).toArray(),
        db.fuelRecords.where('userId').equals(guestUserId).toArray(),
        db.recurringExpenses.where('userId').equals(guestUserId).toArray(),
      ]);

      // 1. Wallets: reuse target wallet by exact name if it exists cleanly; otherwise migrate copy
      const walletIdMap = new Map<string, string>();
      const targetWalletsByName = new Map(
        targetWallets.filter((w) => !w.isDeleted).map((w) => [w.name.toLowerCase(), w])
      );
      const walletsToAdd = [];

      for (const gw of guestWallets.filter((w) => !w.isDeleted)) {
        const existingTarget = targetWalletsByName.get(gw.name.toLowerCase());
        if (existingTarget) {
          walletIdMap.set(gw.id, existingTarget.id);
          if (gw.openingBalancePaise !== 0 && existingTarget.openingBalancePaise === 0) {
            await db.wallets.update(existingTarget.id, {
              openingBalancePaise: gw.openingBalancePaise,
              updatedAt: now,
              deviceId,
            });
            migratedCount++;
          }
        } else {
          const newId = crypto.randomUUID();
          walletIdMap.set(gw.id, newId);
          walletsToAdd.push({
            ...gw,
            id: newId,
            userId: targetUserId,
            deviceId,
            updatedAt: now,
          });
          migratedCount++;
        }
      }
      if (walletsToAdd.length > 0) await db.wallets.bulkPut(walletsToAdd);

      // 2. Categories: keep target defaults, append any custom categories
      const targetIncomeNames = new Set(targetIncomeCats.map((c) => c.name.toLowerCase()));
      const extraIncomeCats = guestIncomeCats
        .filter((c) => !c.isDeleted && !targetIncomeNames.has(c.name.toLowerCase()))
        .map((c) => ({
          ...c,
          id: crypto.randomUUID(),
          userId: targetUserId,
          deviceId,
          updatedAt: now,
        }));
      if (extraIncomeCats.length > 0) {
        await db.incomeCategories.bulkPut(extraIncomeCats);
        migratedCount += extraIncomeCats.length;
      }

      const targetExpenseNames = new Set(targetExpenseCats.map((c) => c.name.toLowerCase()));
      const extraExpenseCats = guestExpenseCats
        .filter((c) => !c.isDeleted && !targetExpenseNames.has(c.name.toLowerCase()))
        .map((c) => ({
          ...c,
          id: crypto.randomUUID(),
          userId: targetUserId,
          deviceId,
          updatedAt: now,
        }));
      if (extraExpenseCats.length > 0) {
        await db.expenseCategories.bulkPut(extraExpenseCats);
        migratedCount += extraExpenseCats.length;
      }

      // 3. Goals & Contributions
      const goalIdMap = new Map<string, string>();
      const goalsToAdd = guestGoals
        .filter((g) => !g.isDeleted)
        .map((g) => {
          const newId = crypto.randomUUID();
          goalIdMap.set(g.id, newId);
          migratedCount++;
          return {
            ...g,
            id: newId,
            userId: targetUserId,
            deviceId,
            updatedAt: now,
          };
        });
      if (goalsToAdd.length > 0) await db.savingsGoals.bulkPut(goalsToAdd);

      const contribsToAdd = guestContribs
        .filter((c) => !c.isDeleted)
        .map((c) => {
          migratedCount++;
          return {
            ...c,
            id: crypto.randomUUID(),
            userId: targetUserId,
            goalId: goalIdMap.get(c.goalId) || c.goalId,
            walletId: walletIdMap.get(c.walletId) || c.walletId,
            deviceId,
            updatedAt: now,
          };
        });
      if (contribsToAdd.length > 0) await db.savingsContributions.bulkPut(contribsToAdd);

      // 4. Investments (map IDs cleanly first so Transaction referenceIds remap accurately)
      const invIdMap = new Map<string, string>();
      const invsToAdd = guestInvestments
        .filter((inv) => !inv.isDeleted)
        .map((inv) => {
          const newId = crypto.randomUUID();
          invIdMap.set(inv.id, newId);
          migratedCount++;
          return {
            ...inv,
            id: newId,
            userId: targetUserId,
            deviceId,
            updatedAt: now,
          };
        });
      if (invsToAdd.length > 0) await db.investments.bulkPut(invsToAdd);

      const invTxsToAdd = guestInvTxs
        .filter((it) => !it.isDeleted)
        .map((it) => {
          migratedCount++;
          return {
            ...it,
            id: crypto.randomUUID(),
            userId: targetUserId,
            investmentId: invIdMap.get(it.investmentId) || it.investmentId,
            walletId: walletIdMap.get(it.walletId) || it.walletId,
            deviceId,
            updatedAt: now,
          };
        });
      if (invTxsToAdd.length > 0) await db.investmentTransactions.bulkPut(invTxsToAdd);

      // 5. Recharges, Vehicles, Fuel, Recurring
      const rechargeIdMap = new Map<string, string>();
      const rechargesToAdd = guestRecharges
        .filter((r) => !r.isDeleted)
        .map((r) => {
          const newId = crypto.randomUUID();
          rechargeIdMap.set(r.id, newId);
          migratedCount++;
          return {
            ...r,
            id: newId,
            userId: targetUserId,
            walletId: walletIdMap.get(r.walletId) || r.walletId,
            deviceId,
            updatedAt: now,
          };
        });
      if (rechargesToAdd.length > 0) await db.rechargeRecords.bulkPut(rechargesToAdd);

      const vehicleIdMap = new Map<string, string>();
      const targetVehiclesByReg = new Map(
        targetVehicles
          .filter((v) => !v.isDeleted && v.registrationNumber)
          .map((v) => [v.registrationNumber!.toLowerCase(), v])
      );
      const vehiclesToAdd = [];
      for (const gv of guestVehicles.filter((v) => !v.isDeleted)) {
        const match = gv.registrationNumber
          ? targetVehiclesByReg.get(gv.registrationNumber.toLowerCase())
          : undefined;
        if (match) {
          vehicleIdMap.set(gv.id, match.id);
        } else {
          const newId = crypto.randomUUID();
          vehicleIdMap.set(gv.id, newId);
          vehiclesToAdd.push({
            ...gv,
            id: newId,
            userId: targetUserId,
            deviceId,
            updatedAt: now,
          });
        }
      }
      if (vehiclesToAdd.length > 0) await db.vehicles.bulkPut(vehiclesToAdd);

      const fuelIdMap = new Map<string, string>();
      const fuelsToAdd = guestFuels
        .filter((f) => !f.isDeleted)
        .map((f) => {
          const newId = crypto.randomUUID();
          fuelIdMap.set(f.id, newId);
          migratedCount++;
          return {
            ...f,
            id: newId,
            userId: targetUserId,
            vehicleId: vehicleIdMap.get(f.vehicleId) || f.vehicleId,
            walletId: walletIdMap.get(f.walletId) || f.walletId,
            deviceId,
            updatedAt: now,
          };
        });
      if (fuelsToAdd.length > 0) await db.fuelRecords.bulkPut(fuelsToAdd);

      const recurringIdMap = new Map<string, string>();
      const recurringToAdd = guestRecurring
        .filter((r) => !r.isDeleted)
        .map((r) => {
          const newId = crypto.randomUUID();
          recurringIdMap.set(r.id, newId);
          migratedCount++;
          return {
            ...r,
            id: newId,
            userId: targetUserId,
            walletId: walletIdMap.get(r.walletId) || r.walletId,
            deviceId,
            updatedAt: now,
          };
        });
      if (recurringToAdd.length > 0) await db.recurringExpenses.bulkPut(recurringToAdd);

      // 6. Transactions (remap walletId, targetWalletId & referenceId to merged targets)
      const remapRefId = (refId?: string): string | undefined => {
        if (!refId) return undefined;
        return (
          goalIdMap.get(refId) ||
          invIdMap.get(refId) ||
          rechargeIdMap.get(refId) ||
          fuelIdMap.get(refId) ||
          recurringIdMap.get(refId) ||
          refId
        );
      };
      const txsToAdd = guestTxs
        .filter((t) => !t.isDeleted)
        .map((t) => {
          migratedCount++;
          return {
            ...t,
            id: crypto.randomUUID(),
            userId: targetUserId,
            walletId: walletIdMap.get(t.walletId) || t.walletId,
            targetWalletId: t.targetWalletId
              ? walletIdMap.get(t.targetWalletId) || t.targetWalletId
              : undefined,
            referenceId: remapRefId(t.referenceId),
            deviceId,
            updatedAt: now,
          };
        });
      if (txsToAdd.length > 0) await db.transactions.bulkPut(txsToAdd);

      // 7. Recompute deterministic wallet & savings goal balances
      const [allTargetWallets, allTargetTxs, allTargetGoals] = await Promise.all([
        db.wallets.where('userId').equals(targetUserId).toArray(),
        db.transactions.where('userId').equals(targetUserId).toArray(),
        db.savingsGoals.where('userId').equals(targetUserId).toArray(),
      ]);
      const recomputedWallets = computeWalletBalancesFromTransactions(allTargetWallets, allTargetTxs);
      const recomputedGoals = computeSavingsGoalBalances(allTargetGoals, allTargetTxs);
      await db.wallets.bulkPut(recomputedWallets);
      await db.savingsGoals.bulkPut(recomputedGoals);

      if (removeGuestAfter) {
        await db.users.delete(guestUserId);
      }
    }
  );

  await logAudit({
    userId: targetUserId,
    entityType: 'USER_SETTINGS',
    entityId: targetUserId,
    action: 'UPDATE',
    details: `Safely migrated ${migratedCount} guest financial record(s) without overwriting existing data.`,
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pf-sync-completed'));
  }

  return { migratedCount };
}

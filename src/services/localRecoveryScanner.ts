import { db } from '../db';
import { migrateGuestDataToAccount } from './guestMigration';

export interface LocalRecoverableSource {
  sourceUserId: string;
  username: string;
  displayName: string;
  transactionsCount: number;
  walletsCount: number;
  goalsCount: number;
  investmentsCount: number;
  otherCount: number;
  totalItems: number;
}

const DEFAULT_EMPTY_WALLET_NAMES = new Set([
  'SBI YONO Main',
  'PhonePe',
  'Google Pay',
  'Cash in Hand',
  'Paytm Wallet',
  'FamPay',
]);

/**
 * Scans the local IndexedDB database for any non-guest user profile or orphaned
 * userId that contains real financial records eligible to be recovered into
 * the currently signed-in account.
 */
export async function detectLocalRecoverableSources(
  currentUserId: string
): Promise<LocalRecoverableSource[]> {
  if (!currentUserId) return [];

  const [
    users,
    txs,
    wallets,
    goals,
    investments,
    recharges,
    fuels,
    recurring,
  ] = await Promise.all([
    db.users.toArray(),
    db.transactions.toArray(),
    db.wallets.toArray(),
    db.savingsGoals.toArray(),
    db.investments.toArray(),
    db.rechargeRecords.toArray(),
    db.fuelRecords.toArray(),
    db.recurringExpenses.toArray(),
  ]);

  const userMap = new Map(users.map((u) => [u.id, u]));
  const stats = new Map<string, LocalRecoverableSource>();

  const getBucket = (uid: string): LocalRecoverableSource | null => {
    if (!uid || uid === currentUserId) return null;
    const owner = userMap.get(uid);
    if (owner?.isGuest) return null; // Guest records have dedicated migration flow

    let b = stats.get(uid);
    if (!b) {
      b = {
        sourceUserId: uid,
        username: owner?.username || 'recovered',
        displayName: owner?.displayName || owner?.username || `Recovered Vault (${uid.slice(0, 6)})`,
        transactionsCount: 0,
        walletsCount: 0,
        goalsCount: 0,
        investmentsCount: 0,
        otherCount: 0,
        totalItems: 0,
      };
      stats.set(uid, b);
    }
    return b;
  };

  for (const t of txs) {
    if (t.isDeleted) continue;
    const b = getBucket(t.userId);
    if (b) b.transactionsCount += 1;
  }

  for (const w of wallets) {
    if (w.isDeleted) continue;
    const isMeaningful =
      !DEFAULT_EMPTY_WALLET_NAMES.has(w.name) ||
      w.openingBalancePaise !== 0 ||
      w.currentBalancePaise !== 0;
    if (!isMeaningful) continue;
    const b = getBucket(w.userId);
    if (b) b.walletsCount += 1;
  }

  for (const g of goals) {
    if (g.isDeleted) continue;
    const b = getBucket(g.userId);
    if (b) b.goalsCount += 1;
  }

  for (const inv of investments) {
    if (inv.isDeleted) continue;
    const b = getBucket(inv.userId);
    if (b) b.investmentsCount += 1;
  }

  for (const r of recharges) {
    if (r.isDeleted) continue;
    const b = getBucket(r.userId);
    if (b) b.otherCount += 1;
  }

  for (const f of fuels) {
    if (f.isDeleted) continue;
    const b = getBucket(f.userId);
    if (b) b.otherCount += 1;
  }

  for (const rec of recurring) {
    if (rec.isDeleted) continue;
    const b = getBucket(rec.userId);
    if (b) b.otherCount += 1;
  }

  const results: LocalRecoverableSource[] = [];
  for (const bucket of stats.values()) {
    bucket.totalItems =
      bucket.transactionsCount +
      bucket.walletsCount +
      bucket.goalsCount +
      bucket.investmentsCount +
      bucket.otherCount;
    if (bucket.totalItems > 0) {
      results.push(bucket);
    }
  }

  return results.sort((a, b) => b.totalItems - a.totalItems);
}

/**
 * Safely copies & merges records from a previous local profile into `targetUserId`
 * without erasing the source profile or overwriting any existing target entries.
 */
export async function recoverLocalSourceIntoAccount(
  sourceUserId: string,
  targetUserId: string
): Promise<{ recoveredCount: number }> {
  const { migratedCount } = await migrateGuestDataToAccount({
    guestUserId: sourceUserId,
    targetUserId,
    removeGuestAfter: false,
  });
  return { recoveredCount: migratedCount };
}

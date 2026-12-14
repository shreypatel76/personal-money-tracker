import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, removeDemoData } from '../db';
import { useAuth } from './AuthContext';
import { logAudit } from '../services/auditLogger';
import { calculateFinancialSummary } from '../services/financialCalculations';
import {
  computeWalletBalancesFromTransactions,
  computeSavingsGoalBalances,
} from '../services/balanceRecomputer';
import type {
  Wallet,
  Transaction,
  IncomeCategory,
  ExpenseCategory,
  SavingsGoal,
  SavingsContribution,
  Investment,
  InvestmentTransaction,
  RechargeRecord,
  Vehicle,
  FuelRecord,
  RecurringExpense,
  AuditLog,
  FinancialSummary,
  PaymentMethod,
} from '../types';

interface FinanceContextType {
  // Reactive Data
  wallets: Wallet[];
  transactions: Transaction[];
  incomeCategories: IncomeCategory[];
  expenseCategories: ExpenseCategory[];
  savingsGoals: SavingsGoal[];
  savingsContributions: SavingsContribution[];
  investments: Investment[];
  investmentTransactions: InvestmentTransaction[];
  rechargeRecords: RechargeRecord[];
  vehicles: Vehicle[];
  fuelRecords: FuelRecord[];
  recurringExpenses: RecurringExpense[];
  auditLogs: AuditLog[];
  summary: FinancialSummary;

  // Actions
  addWallet: (data: {
    name: string;
    type: Wallet['type'];
    openingBalancePaise: number;
    color?: string;
    accountNumberMask?: string;
  }) => Promise<void>;
  updateWallet: (id: string, data: Partial<Wallet>) => Promise<void>;
  archiveWallet: (id: string, isArchived: boolean) => Promise<void>;
  toggleAchieveWallet: (id: string, isAchieved: boolean) => Promise<void>;
  softDeleteWallet: (id: string) => Promise<void>;

  addIncome: (data: {
    amountPaise: number;
    date: string;
    categoryId: string;
    categoryName: string;
    walletId: string;
    paymentMethod: PaymentMethod | string;
    description: string;
    notes?: string;
  }) => Promise<void>;

  addExpense: (data: {
    amountPaise: number;
    date: string;
    categoryId: string;
    categoryName: string;
    subCategoryName?: string;
    walletId: string;
    paymentMethod: PaymentMethod | string;
    description: string;
    notes?: string;
  }) => Promise<void>;

  transferMoney: (data: {
    fromWalletId: string;
    toWalletId: string;
    amountPaise: number;
    date: string;
    description: string;
    notes?: string;
  }) => Promise<void>;

  // Savings Goals Actions
  addSavingsGoal: (data: {
    name: string;
    targetAmountPaise: number;
    startDate: string;
    targetDate: string;
    priority: SavingsGoal['priority'];
    category?: string;
    description?: string;
    primaryWalletId?: string;
    initialSavedPaise?: number;
  }) => Promise<void>;
  updateSavingsGoal: (id: string, data: Partial<SavingsGoal>) => Promise<void>;
  transferGoalAllocation: (data: {
    goalId: string;
    fromWalletId: string;
    toWalletId: string;
    amountPaise: number;
    notes?: string;
  }) => Promise<void>;
  contributeToGoal: (data: {
    goalId: string;
    walletId: string;
    amountPaise: number;
    date: string;
    description: string;
  }) => Promise<void>;
  withdrawFromGoal: (data: {
    goalId: string;
    walletId: string;
    amountPaise: number;
    date: string;
    description: string;
  }) => Promise<void>;
  completeGoal: (goalId: string, returnRemainderWalletId?: string) => Promise<void>;

  // Investment Actions
  addInvestment: (data: {
    category: Investment['category'];
    name: string;
    symbol?: string;
    quantity: number;
    buyPricePerUnitPaise: number;
    chargesPaise: number;
    walletId: string;
    metalPurity?: string;
    notes?: string;
  }) => Promise<void>;
  sellInvestment: (data: {
    investmentId: string;
    quantity: number;
    sellPricePerUnitPaise: number;
    chargesPaise: number;
    destinationWalletId: string;
    notes?: string;
  }) => Promise<void>;
  updateInvestmentPrice: (investmentId: string, newPricePerUnitPaise: number) => Promise<void>;

  // Recharge & Bills Actions
  addRechargeRecord: (data: {
    type: 'mobile' | 'wifi' | 'electricity' | 'other_bill';
    billCategory?: string;
    subType?: 'prepaid' | 'postpaid';
    phoneNumber?: string;
    operator?: string;
    wifiProvider?: string;
    customerId?: string;
    consumerNumber?: string;
    billerName?: string;
    billDueDate?: string;
    amountPaise: number;
    date: string;
    validityDays?: number;
    nextDueDate?: string;
    walletId: string;
    paymentMethod: string;
    notes?: string;
  }) => Promise<void>;

  // Vehicle and Fuel Actions
  addVehicle: (data: {
    name: string;
    type: Vehicle['type'];
    fuelType: Vehicle['fuelType'];
    registrationNumber?: string;
  }) => Promise<void>;
  addFuelRecord: (data: {
    vehicleId: string;
    fuelType: string;
    quantityLitres: number;
    pricePerLitrePaise: number;
    totalAmountPaise: number;
    odometerReadingKm?: number;
    date: string;
    walletId: string;
    paymentMethod: string;
    notes?: string;
  }) => Promise<void>;

  // Recurring Actions
  addRecurringExpense: (data: {
    title: string;
    amountPaise: number;
    frequency: RecurringExpense['frequency'];
    category: string;
    subCategory?: string;
    walletId: string;
    paymentMethod: string;
    startDate: string;
    nextDueDate: string;
    autoProcess: boolean;
    notes?: string;
  }) => Promise<void>;
  processRecurringExpense: (recurringId: string) => Promise<void>;
  toggleRecurringActive: (recurringId: string, isActive: boolean) => Promise<void>;

  // Category Actions
  addCustomCategory: (name: string, type: 'income' | 'expense', subcategories?: string[]) => Promise<void>;

  // Recycle Bin & Soft Delete Actions
  softDeleteTransaction: (id: string) => Promise<void>;
  restoreTransaction: (id: string) => Promise<void>;
  permanentDeleteTransaction: (id: string) => Promise<void>;
  softDeleteRecord: (
    entityType: 'goal' | 'investment' | 'recharge' | 'fuel' | 'recurring' | 'vehicle' | 'wallet' | 'audit',
    id: string
  ) => Promise<void>;
  restoreRecord: (
    entityType: 'goal' | 'investment' | 'recharge' | 'fuel' | 'recurring' | 'vehicle' | 'wallet' | 'audit',
    id: string
  ) => Promise<void>;
  permanentDeleteRecord: (
    entityType: 'goal' | 'investment' | 'recharge' | 'fuel' | 'recurring' | 'vehicle' | 'wallet' | 'audit',
    id: string
  ) => Promise<void>;
  softDeleteAuditLog: (id: string) => Promise<void>;
  restoreAuditLog: (id: string) => Promise<void>;
  permanentDeleteAuditLog: (id: string) => Promise<void>;
  clearAllAuditLogs: () => Promise<void>;
  emptyRecycleBin: () => Promise<void>;
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

function assertOwnedRecord<T extends { userId?: string }>(
  record: T | undefined,
  activeUserId: string,
  entityLabel: string
): T {
  if (!record || record.userId !== activeUserId) {
    throw new Error(`${entityLabel} not found or access denied.`);
  }
  return record;
}

function assertPositiveFinite(value: number, fieldLabel: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${fieldLabel} must be a positive finite amount.`);
  }
  return value;
}

function assertNonNegativeFinite(value: number, fieldLabel: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new Error(`${fieldLabel} cannot be negative.`);
  }
  return value;
}

function sanitizePartialUpdate<T extends Record<string, unknown>>(
  data: T
): Omit<T, 'id' | 'userId' | 'createdAt'> {
  const { id: _id, userId: _uid, createdAt: _created, ...safe } = data;
  return safe;
}

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const userId = currentUser?.id || '';

  // One-time self-heal: strip auto-generated demo/sample records from older profiles.
  // Guarded per-user in localStorage so it runs at most once and never repeats.
  useEffect(() => {
    if (!userId) return;
    const flagKey = `demoDataRemoved:${userId}`;
    try {
      if (localStorage.getItem(flagKey)) return;
    } catch {
      /* localStorage unavailable — fall through and attempt cleanup */
    }
    let cancelled = false;
    (async () => {
      try {
        const n = await removeDemoData(userId);
        if (!cancelled && n > 0) {
          await logAudit({
            userId,
            entityType: 'WALLET',
            entityId: 'SYSTEM',
            action: 'DELETE',
            details: `Removed ${n} auto-generated sample/demo record(s).`,
          });
        }
      } finally {
        try {
          localStorage.setItem(flagKey, '1');
        } catch {
          /* ignore */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Reactive DB queries filtered by current active userId
  const rawWallets =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.wallets.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const transactions =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.transactions
        .where('userId')
        .equals(userId)
        .reverse()
        .sortBy('date');
    }, [userId]) || [];

  const incomeCategories =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.incomeCategories.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const expenseCategories =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.expenseCategories.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const rawSavingsGoals =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.savingsGoals.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const savingsContributions =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.savingsContributions.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const investments =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.investments.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const investmentTransactions =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.investmentTransactions.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const rechargeRecords =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.rechargeRecords.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const vehicles =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.vehicles.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const fuelRecords =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.fuelRecords.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const recurringExpenses =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.recurringExpenses.where('userId').equals(userId).toArray();
    }, [userId]) || [];

  const auditLogs =
    useLiveQuery(async () => {
      if (!userId) return [];
      const list = await db.auditLogs.where('userId').equals(userId).reverse().sortBy('timestamp');
      return list.filter((l) => !l.isDeleted);
    }, [userId]) || [];

  // Balances are DERIVED from the transaction ledger (single source of truth),
  // never trusted from the mutable stored column — keeps all totals correct.
  const wallets = useMemo(
    () => computeWalletBalancesFromTransactions(rawWallets, transactions),
    [rawWallets, transactions]
  );

  const savingsGoals = useMemo(
    () => computeSavingsGoalBalances(rawSavingsGoals, transactions),
    [rawSavingsGoals, transactions]
  );

  // Recalculate summary reactively
  const summary = useMemo(() => {
    return calculateFinancialSummary({
      wallets,
      transactions,
      savingsGoals,
      investments,
    });
  }, [wallets, transactions, savingsGoals, investments]);

  // Wallet operations
  const addWallet = async (data: {
    name: string;
    type: Wallet['type'];
    openingBalancePaise: number;
    color?: string;
    accountNumberMask?: string;
  }) => {
    if (!userId) return;
    if (!Number.isFinite(data.openingBalancePaise)) {
      throw new Error('Opening balance must be a valid finite amount.');
    }
    const now = new Date().toISOString();
    const newWallet: Wallet = {
      id: crypto.randomUUID(),
      userId,
      name: data.name.trim(),
      type: data.type,
      openingBalancePaise: Math.round(data.openingBalancePaise),
      currentBalancePaise: Math.round(data.openingBalancePaise),
      color: data.color || '#6366F1',
      accountNumberMask: data.accountNumberMask,
      isArchived: false,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    };
    await db.wallets.add(newWallet);
    await logAudit({
      userId,
      entityType: 'WALLET',
      entityId: newWallet.id,
      action: 'CREATE',
      details: `Created new wallet: ${newWallet.name}`,
      newValue: newWallet,
    });
  };

  const updateWallet = async (id: string, data: Partial<Wallet>) => {
    if (!userId) return;
    const old = assertOwnedRecord(await db.wallets.get(id), userId, 'Wallet');
    const safeData = sanitizePartialUpdate(data);
    if (safeData.openingBalancePaise !== undefined && !Number.isFinite(safeData.openingBalancePaise)) {
      throw new Error('Opening balance must be a valid finite amount.');
    }
    if (safeData.currentBalancePaise !== undefined && !Number.isFinite(safeData.currentBalancePaise)) {
      throw new Error('Current balance must be a valid finite amount.');
    }
    await db.wallets.update(id, { ...safeData, updatedAt: new Date().toISOString() });
    await logAudit({
      userId,
      entityType: 'WALLET',
      entityId: id,
      action: 'UPDATE',
      details: `Updated wallet: ${safeData.name || old.name}`,
      previousValue: old,
      newValue: safeData,
    });
  };

  const archiveWallet = async (id: string, isArchived: boolean) => {
    if (!userId) return;
    assertOwnedRecord(await db.wallets.get(id), userId, 'Wallet');
    await db.wallets.update(id, { isArchived, updatedAt: new Date().toISOString() });
    await logAudit({
      userId,
      entityType: 'WALLET',
      entityId: id,
      action: 'UPDATE',
      details: isArchived ? 'Archived wallet' : 'Unarchived wallet',
    });
  };

  const toggleAchieveWallet = async (id: string, isAchieved: boolean) => {
    if (!userId) return;
    const now = new Date().toISOString();
    const wallet = assertOwnedRecord(await db.wallets.get(id), userId, 'Wallet');

    await db.wallets.update(id, {
      isAchieved,
      achievedAt: isAchieved ? now : undefined,
      updatedAt: now,
    });

    await logAudit({
      userId,
      entityType: 'WALLET',
      entityId: id,
      action: 'UPDATE',
      details: isAchieved
        ? `Marked wallet "${wallet.name}" as Achieved`
        : `Marked wallet "${wallet.name}" as Unachieved (Active)`,
    });
  };

  const softDeleteWallet = async (id: string) => {
    if (!userId) return;
    assertOwnedRecord(await db.wallets.get(id), userId, 'Wallet');
    await db.wallets.update(id, { isDeleted: true, updatedAt: new Date().toISOString() });
    await logAudit({
      userId,
      entityType: 'WALLET',
      entityId: id,
      action: 'DELETE',
      details: 'Soft-deleted wallet',
    });
  };

  // Income Operations
  const addIncome = async (data: {
    amountPaise: number;
    date: string;
    categoryId: string;
    categoryName: string;
    walletId: string;
    paymentMethod: PaymentMethod | string;
    description: string;
    notes?: string;
  }) => {
    if (!userId) return;
    const amountPaise = Math.round(assertPositiveFinite(data.amountPaise, 'Income amount'));
    const now = new Date().toISOString();
    const txId = crypto.randomUUID();

    // In a Dexie transaction to ensure atomic execution
    await db.transaction('rw', [db.transactions, db.wallets, db.auditLogs], async () => {
      const wallet = assertOwnedRecord(await db.wallets.get(data.walletId), userId, 'Target wallet');

      // 1. Create transaction record
      const newTx: Transaction = {
        id: txId,
        userId,
        type: 'income',
        amountPaise,
        date: data.date,
        walletId: data.walletId,
        categoryId: data.categoryId,
        categoryName: data.categoryName,
        paymentMethod: data.paymentMethod,
        description: data.description.trim(),
        notes: data.notes?.trim(),
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.transactions.add(newTx);

      // 2. Increment destination wallet balance
      const newBalance = wallet.currentBalancePaise + amountPaise;
      await db.wallets.update(data.walletId, {
        currentBalancePaise: newBalance,
        updatedAt: now,
      });

      // 3. Log Audit
      await db.auditLogs.add({
        id: crypto.randomUUID(),
        userId,
        entityType: 'INCOME',
        entityId: txId,
        action: 'CREATE',
        details: `Income of ₹${(amountPaise / 100).toFixed(2)} added to ${wallet.name} (${data.categoryName})`,
        newValueJson: JSON.stringify(newTx),
        timestamp: now,
      });
    });
  };

  // Expense Operations
  const addExpense = async (data: {
    amountPaise: number;
    date: string;
    categoryId: string;
    categoryName: string;
    subCategoryName?: string;
    walletId: string;
    paymentMethod: PaymentMethod | string;
    description: string;
    notes?: string;
  }) => {
    if (!userId) return;
    const amountPaise = Math.round(assertPositiveFinite(data.amountPaise, 'Expense amount'));
    const now = new Date().toISOString();
    const txId = crypto.randomUUID();

    await db.transaction('rw', [db.transactions, db.wallets, db.auditLogs], async () => {
      const wallet = assertOwnedRecord(await db.wallets.get(data.walletId), userId, 'Source wallet');

      const newTx: Transaction = {
        id: txId,
        userId,
        type: 'expense',
        amountPaise,
        date: data.date,
        walletId: data.walletId,
        categoryId: data.categoryId,
        categoryName: data.categoryName,
        subCategoryName: data.subCategoryName,
        paymentMethod: data.paymentMethod,
        description: data.description.trim(),
        notes: data.notes?.trim(),
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.transactions.add(newTx);

      // Deduct from wallet
      const newBalance = wallet.currentBalancePaise - amountPaise;
      await db.wallets.update(data.walletId, {
        currentBalancePaise: newBalance,
        updatedAt: now,
      });

      await db.auditLogs.add({
        id: crypto.randomUUID(),
        userId,
        entityType: 'EXPENSE',
        entityId: txId,
        action: 'CREATE',
        details: `Expense of ₹${(amountPaise / 100).toFixed(2)} spent from ${wallet.name} (${data.categoryName})`,
        newValueJson: JSON.stringify(newTx),
        timestamp: now,
      });
    });
  };

  // Wallet-to-Wallet Transfer (strictly NOT income or expense)
  const transferMoney = async (data: {
    fromWalletId: string;
    toWalletId: string;
    amountPaise: number;
    date: string;
    description: string;
    notes?: string;
  }) => {
    if (!userId) return;
    const amountPaise = Math.round(assertPositiveFinite(data.amountPaise, 'Transfer amount'));
    if (data.fromWalletId === data.toWalletId) {
      throw new Error('Source and destination wallets cannot be the same');
    }
    const now = new Date().toISOString();
    const txId = crypto.randomUUID();

    await db.transaction('rw', [db.transactions, db.wallets, db.auditLogs], async () => {
      const source = assertOwnedRecord(await db.wallets.get(data.fromWalletId), userId, 'Source wallet');
      const target = assertOwnedRecord(await db.wallets.get(data.toWalletId), userId, 'Destination wallet');

      const transferTx: Transaction = {
        id: txId,
        userId,
        type: 'transfer',
        amountPaise,
        date: data.date,
        walletId: data.fromWalletId,
        targetWalletId: data.toWalletId,
        paymentMethod: 'Transfer',
        description: data.description.trim() || `Transfer from ${source.name} to ${target.name}`,
        notes: data.notes?.trim(),
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.transactions.add(transferTx);

      // Deduct from source
      await db.wallets.update(data.fromWalletId, {
        currentBalancePaise: source.currentBalancePaise - amountPaise,
        updatedAt: now,
      });

      // Add to destination
      await db.wallets.update(data.toWalletId, {
        currentBalancePaise: target.currentBalancePaise + amountPaise,
        updatedAt: now,
      });

      await db.auditLogs.add({
        id: crypto.randomUUID(),
        userId,
        entityType: 'TRANSACTION',
        entityId: txId,
        action: 'CREATE',
        details: `Transferred ₹${(amountPaise / 100).toFixed(2)} from ${source.name} to ${target.name}`,
        newValueJson: JSON.stringify(transferTx),
        timestamp: now,
      });
    });
  };

  // Savings Goal Operations
  const addSavingsGoal = async (data: {
    name: string;
    targetAmountPaise: number;
    startDate: string;
    targetDate: string;
    priority: SavingsGoal['priority'];
    category?: string;
    description?: string;
    primaryWalletId?: string;
    initialSavedPaise?: number;
  }) => {
    if (!userId) return;
    const targetAmountPaise = Math.round(assertPositiveFinite(data.targetAmountPaise, 'Goal target amount'));
    const initialPaise = Math.round(assertNonNegativeFinite(data.initialSavedPaise || 0, 'Initial saved amount'));
    const now = new Date().toISOString();
    const todayStr = now.split('T')[0];
    const goalId = crypto.randomUUID();

    await db.transaction('rw', [db.savingsGoals, db.savingsContributions, db.wallets, db.auditLogs], async () => {
      let walletName = '';
      if (initialPaise > 0 && data.primaryWalletId) {
        const wallet = assertOwnedRecord(
          await db.wallets.get(data.primaryWalletId),
          userId,
          'Selected saving wallet'
        );
        if (wallet.currentBalancePaise < initialPaise) {
          throw new Error(
            `Insufficient balance in ${wallet.name}. Available: ₹${(wallet.currentBalancePaise / 100).toFixed(2)}`
          );
        }
        walletName = wallet.name;
        // Deduct/reserve from wallet
        await db.wallets.update(data.primaryWalletId, {
          currentBalancePaise: wallet.currentBalancePaise - initialPaise,
          updatedAt: now,
        });
        // Create initial contribution record
        await db.savingsContributions.add({
          id: crypto.randomUUID(),
          userId,
          goalId,
          walletId: data.primaryWalletId,
          amountPaise: initialPaise,
          date: todayStr,
          description: `Initial savings allocation from ${wallet.name}`,
          isDeleted: false,
          createdAt: now,
        });
      }

      const goal: SavingsGoal = {
        id: goalId,
        userId,
        name: data.name.trim(),
        targetAmountPaise,
        initialSavedPaise: initialPaise,
        currentSavedPaise: initialPaise,
        startDate: data.startDate,
        targetDate: data.targetDate,
        priority: data.priority,
        category: data.category?.trim(),
        description: data.description?.trim(),
        primaryWalletId: data.primaryWalletId,
        status: initialPaise >= targetAmountPaise ? 'completed' : 'in_progress',
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.savingsGoals.add(goal);
      await logAudit({
        userId,
        entityType: 'SAVINGS_GOAL',
        entityId: goal.id,
        action: 'CREATE',
        details: `Created savings goal: ${goal.name}${
          walletName ? ` (Saving via ${walletName}, Initial Saved: ₹${(initialPaise / 100).toFixed(2)})` : ''
        }`,
        newValue: goal,
      });
    });
  };

  const updateSavingsGoal = async (id: string, data: Partial<SavingsGoal>) => {
    if (!userId) return;
    const old = assertOwnedRecord(await db.savingsGoals.get(id), userId, 'Savings goal');
    const safeData = sanitizePartialUpdate(data);
    await db.savingsGoals.update(id, { ...safeData, updatedAt: new Date().toISOString() });
    await logAudit({
      userId,
      entityType: 'SAVINGS_GOAL',
      entityId: id,
      action: 'UPDATE',
      details: `Updated savings goal: ${safeData.name || old.name}`,
      previousValue: old,
      newValue: safeData,
    });
  };

  const transferGoalAllocation = async (data: {
    goalId: string;
    fromWalletId: string;
    toWalletId: string;
    amountPaise: number;
    notes?: string;
  }) => {
    if (!userId) return;
    const amountPaise = Math.round(assertNonNegativeFinite(data.amountPaise, 'Allocation transfer amount'));
    const now = new Date().toISOString();
    const todayStr = now.split('T')[0];

    await db.transaction(
      'rw',
      [db.savingsGoals, db.savingsContributions, db.wallets, db.transactions, db.auditLogs],
      async () => {
        const goal = assertOwnedRecord(await db.savingsGoals.get(data.goalId), userId, 'Savings goal');
        const fromWallet = assertOwnedRecord(await db.wallets.get(data.fromWalletId), userId, 'Current source wallet');
        const toWallet = assertOwnedRecord(await db.wallets.get(data.toWalletId), userId, 'New destination wallet');

        if (data.fromWalletId === data.toWalletId) {
          throw new Error('Current wallet and new wallet cannot be the same');
        }

        // Case 1: Switching associated saving wallet with 0 allocated funds to move
        if (amountPaise <= 0) {
          await db.savingsGoals.update(data.goalId, {
            primaryWalletId: data.toWalletId,
            updatedAt: now,
          });
          await logAudit({
            userId,
            entityType: 'SAVINGS_GOAL',
            entityId: data.goalId,
            action: 'UPDATE',
            details: `Changed saving wallet for "${goal.name}" from ${fromWallet.name} to ${toWallet.name}`,
            previousValue: { primaryWalletId: data.fromWalletId },
            newValue: { primaryWalletId: data.toWalletId },
          });
          return;
        }

        if (toWallet.currentBalancePaise < data.amountPaise) {
          throw new Error(
            `Insufficient balance in ${toWallet.name}. Available: ₹${(toWallet.currentBalancePaise / 100).toFixed(2)}`
          );
        }

        // 1. Unreserve from fromWallet (increase its available balance by amountPaise)
        await db.wallets.update(data.fromWalletId, {
          currentBalancePaise: fromWallet.currentBalancePaise + data.amountPaise,
          updatedAt: now,
        });

        // 2. Reserve in toWallet (decrease its available balance by amountPaise)
        await db.wallets.update(data.toWalletId, {
          currentBalancePaise: toWallet.currentBalancePaise - data.amountPaise,
          updatedAt: now,
        });

        // 3. Re-assign or update contribution records
        const contribs = await db.savingsContributions
          .where('goalId')
          .equals(data.goalId)
          .filter((c) => c.walletId === data.fromWalletId && !c.isDeleted)
          .toArray();

        let remaining = data.amountPaise;
        for (const c of contribs) {
          if (remaining <= 0) break;
          if (c.amountPaise <= remaining) {
            await db.savingsContributions.update(c.id, { walletId: data.toWalletId });
            remaining -= c.amountPaise;
          } else {
            await db.savingsContributions.update(c.id, {
              amountPaise: c.amountPaise - remaining,
            });
            await db.savingsContributions.add({
              id: crypto.randomUUID(),
              userId,
              goalId: data.goalId,
              walletId: data.toWalletId,
              amountPaise: remaining,
              date: todayStr,
              description: `Reallocated from ${fromWallet.name}`,
              isDeleted: false,
              createdAt: now,
            });
            remaining = 0;
          }
        }

        if (remaining > 0) {
          await db.savingsContributions.add({
            id: crypto.randomUUID(),
            userId,
            goalId: data.goalId,
            walletId: data.toWalletId,
            amountPaise: remaining,
            date: todayStr,
            description: `Allocation transferred from ${fromWallet.name}`,
            isDeleted: false,
            createdAt: now,
          });
        }

        // 4. Update goal's primary funding wallet
        await db.savingsGoals.update(data.goalId, {
          primaryWalletId: data.toWalletId,
          updatedAt: now,
        });

        // 5. Add audit-clear internal transfer record
        await db.transactions.add({
          id: crypto.randomUUID(),
          userId,
          type: 'transfer',
          amountPaise: data.amountPaise,
          date: todayStr,
          walletId: data.toWalletId,
          targetWalletId: data.fromWalletId,
          referenceId: data.goalId,
          paymentMethod: 'Internal Transfer',
          description: `Goal Allocation Transfer: ${goal.name} (from ${fromWallet.name} to ${toWallet.name})`,
          notes: data.notes || `Transferred savings goal allocation of ₹${(data.amountPaise / 100).toFixed(2)}`,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        });

        // 6. Audit log
        await db.auditLogs.add({
          id: crypto.randomUUID(),
          userId,
          entityType: 'SAVINGS_GOAL',
          entityId: data.goalId,
          action: 'UPDATE',
          details: `Transferred ₹${(data.amountPaise / 100).toFixed(2)} reserved allocation from ${fromWallet.name} to ${toWallet.name} for goal "${goal.name}"`,
          timestamp: now,
        });
      }
    );
  };

  // Contribute money to a goal: Wallet balance decreases, Goal currentSavedPaise increases.
  // Financial rule: It is an allocation, NOT an expense or income!
  const contributeToGoal = async (data: {
    goalId: string;
    walletId: string;
    amountPaise: number;
    date: string;
    description: string;
  }) => {
    if (!userId) return;
    const amountPaise = Math.round(assertPositiveFinite(data.amountPaise, 'Contribution amount'));
    const now = new Date().toISOString();
    const contribId = crypto.randomUUID();
    const txId = crypto.randomUUID();

    await db.transaction(
      'rw',
      [db.savingsGoals, db.savingsContributions, db.wallets, db.transactions, db.auditLogs],
      async () => {
        const goal = assertOwnedRecord(await db.savingsGoals.get(data.goalId), userId, 'Savings goal');
        const wallet = assertOwnedRecord(await db.wallets.get(data.walletId), userId, 'Wallet');

        // 1. Add contribution record
        const contrib: SavingsContribution = {
          id: contribId,
          userId,
          goalId: data.goalId,
          walletId: data.walletId,
          amountPaise,
          date: data.date,
          description: data.description.trim() || `Contribution to ${goal.name}`,
          isDeleted: false,
          createdAt: now,
        };
        await db.savingsContributions.add(contrib);

        // 2. Create allocation transaction
        const tx: Transaction = {
          id: txId,
          userId,
          type: 'savings_allocation',
          amountPaise,
          date: data.date,
          walletId: data.walletId,
          referenceId: data.goalId,
          paymentMethod: 'Wallet Allocation',
          description: `Goal Allocation: ${goal.name}`,
          notes: data.description,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        };
        await db.transactions.add(tx);

        // 3. Deduct from wallet available balance
        await db.wallets.update(data.walletId, {
          currentBalancePaise: wallet.currentBalancePaise - amountPaise,
          updatedAt: now,
        });

        // 4. Increase goal reserved savings
        const newGoalSaved = goal.currentSavedPaise + amountPaise;
        const isCompleted = newGoalSaved >= goal.targetAmountPaise;
        await db.savingsGoals.update(data.goalId, {
          currentSavedPaise: newGoalSaved,
          status: isCompleted ? 'completed' : goal.status,
          updatedAt: now,
        });

        await db.auditLogs.add({
          id: crypto.randomUUID(),
          userId,
          entityType: 'SAVINGS_CONTRIBUTION',
          entityId: contribId,
          action: 'CREATE',
          details: `Allocated ₹${(amountPaise / 100).toFixed(2)} from ${wallet.name} into goal "${goal.name}"`,
          newValueJson: JSON.stringify(contrib),
          timestamp: now,
        });
      }
    );
  };

  const withdrawFromGoal = async (data: {
    goalId: string;
    walletId: string;
    amountPaise: number;
    date: string;
    description: string;
  }) => {
    if (!userId) return;
    const amountPaise = Math.round(assertPositiveFinite(data.amountPaise, 'Withdrawal amount'));
    const now = new Date().toISOString();
    const txId = crypto.randomUUID();

    await db.transaction(
      'rw',
      [db.savingsGoals, db.wallets, db.transactions, db.auditLogs],
      async () => {
        const goal = assertOwnedRecord(await db.savingsGoals.get(data.goalId), userId, 'Savings goal');
        const wallet = assertOwnedRecord(await db.wallets.get(data.walletId), userId, 'Wallet');
        if (goal.currentSavedPaise < amountPaise) {
          throw new Error('Withdrawal amount exceeds goal reserved amount');
        }

        // 1. Transaction
        const tx: Transaction = {
          id: txId,
          userId,
          type: 'savings_withdrawal',
          amountPaise,
          date: data.date,
          walletId: data.walletId,
          referenceId: data.goalId,
          paymentMethod: 'Goal Withdrawal',
          description: `Withdrawn from Goal: ${goal.name}`,
          notes: data.description,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        };
        await db.transactions.add(tx);

        // 2. Return to wallet
        await db.wallets.update(data.walletId, {
          currentBalancePaise: wallet.currentBalancePaise + amountPaise,
          updatedAt: now,
        });

        // 3. Deduct from goal
        await db.savingsGoals.update(data.goalId, {
          currentSavedPaise: goal.currentSavedPaise - amountPaise,
          status: 'in_progress',
          updatedAt: now,
        });

        await db.auditLogs.add({
          id: crypto.randomUUID(),
          userId,
          entityType: 'SAVINGS_GOAL',
          entityId: data.goalId,
          action: 'UPDATE',
          details: `Withdrew ₹${(amountPaise / 100).toFixed(2)} from goal "${goal.name}" to ${wallet.name}`,
          timestamp: now,
        });
      }
    );
  };

  const completeGoal = async (goalId: string, returnRemainderWalletId?: string) => {
    if (!userId) return;
    const now = new Date().toISOString();
    const goal = assertOwnedRecord(await db.savingsGoals.get(goalId), userId, 'Savings goal');

    if (returnRemainderWalletId && goal.currentSavedPaise > 0) {
      const wallet = assertOwnedRecord(await db.wallets.get(returnRemainderWalletId), userId, 'Wallet');
      await db.wallets.update(returnRemainderWalletId, {
        currentBalancePaise: wallet.currentBalancePaise + goal.currentSavedPaise,
        updatedAt: now,
      });
    }

    await db.savingsGoals.update(goalId, {
      status: 'completed',
      updatedAt: now,
    });

    await logAudit({
      userId,
      entityType: 'SAVINGS_GOAL',
      entityId: goalId,
      action: 'UPDATE',
      details: `Marked savings goal "${goal.name}" as completed`,
    });
  };

  // Investment Operations
  const addInvestment = async (data: {
    category: Investment['category'];
    name: string;
    symbol?: string;
    quantity: number;
    buyPricePerUnitPaise: number;
    chargesPaise: number;
    walletId: string;
    metalPurity?: string;
    notes?: string;
  }) => {
    if (!userId) return;
    const quantity = assertPositiveFinite(data.quantity, 'Quantity');
    const buyPricePerUnitPaise = Math.round(assertPositiveFinite(data.buyPricePerUnitPaise, 'Purchase price'));
    const chargesPaise = Math.round(assertNonNegativeFinite(data.chargesPaise, 'Brokerage/charges'));
    const now = new Date().toISOString();
    const todayStr = now.split('T')[0];
    const invId = crypto.randomUUID();
    const invTxId = crypto.randomUUID();
    const totalInvestedPaise = Math.round(quantity * buyPricePerUnitPaise);
    const totalOutflowPaise = totalInvestedPaise + chargesPaise;

    await db.transaction(
      'rw',
      [db.investments, db.investmentTransactions, db.wallets, db.transactions, db.auditLogs],
      async () => {
        const wallet = assertOwnedRecord(await db.wallets.get(data.walletId), userId, 'Funding wallet');

        const newInvestment: Investment = {
          id: invId,
          userId,
          category: data.category,
          name: data.name.trim(),
          symbol: data.symbol?.toUpperCase().trim(),
          quantity,
          averageBuyPricePaise: buyPricePerUnitPaise,
          totalInvestedPaise,
          currentPricePerUnitPaise: buyPricePerUnitPaise,
          chargesPaise,
          lastPriceUpdate: now,
          metalPurity: data.metalPurity,
          notes: data.notes?.trim(),
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        };
        await db.investments.add(newInvestment);

        const invTx: InvestmentTransaction = {
          id: invTxId,
          userId,
          investmentId: invId,
          type: 'buy',
          quantity,
          pricePerUnitPaise: buyPricePerUnitPaise,
          chargesPaise,
          totalAmountPaise: totalOutflowPaise,
          walletId: data.walletId,
          date: todayStr,
          notes: data.notes,
          isDeleted: false,
          createdAt: now,
        };
        await db.investmentTransactions.add(invTx);

        // Record investment buy transaction linked to wallet
        await db.transactions.add({
          id: crypto.randomUUID(),
          userId,
          type: 'investment_buy',
          amountPaise: totalOutflowPaise,
          date: todayStr,
          walletId: data.walletId,
          referenceId: invId,
          paymentMethod: wallet.name,
          description: `Investment Buy: ${data.name} (${quantity} units)`,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        });

        // Deduct from wallet
        await db.wallets.update(data.walletId, {
          currentBalancePaise: wallet.currentBalancePaise - totalOutflowPaise,
          updatedAt: now,
        });

        await db.auditLogs.add({
          id: crypto.randomUUID(),
          userId,
          entityType: 'INVESTMENT',
          entityId: invId,
          action: 'CREATE',
          details: `Purchased ${quantity} units of ${data.name} for ₹${(totalOutflowPaise / 100).toFixed(2)}`,
          newValueJson: JSON.stringify(newInvestment),
          timestamp: now,
        });
      }
    );
  };

  const sellInvestment = async (data: {
    investmentId: string;
    quantity: number;
    sellPricePerUnitPaise: number;
    chargesPaise: number;
    destinationWalletId: string;
    notes?: string;
  }) => {
    if (!userId) return;
    const quantity = assertPositiveFinite(data.quantity, 'Sell quantity');
    const sellPricePerUnitPaise = Math.round(assertPositiveFinite(data.sellPricePerUnitPaise, 'Sell price'));
    const chargesPaise = Math.round(assertNonNegativeFinite(data.chargesPaise, 'Brokerage/charges'));
    const now = new Date().toISOString();
    const todayStr = now.split('T')[0];

    await db.transaction(
      'rw',
      [db.investments, db.investmentTransactions, db.wallets, db.transactions, db.auditLogs],
      async () => {
        const inv = assertOwnedRecord(await db.investments.get(data.investmentId), userId, 'Investment');
        const wallet = assertOwnedRecord(await db.wallets.get(data.destinationWalletId), userId, 'Destination wallet');
        if (quantity > inv.quantity) throw new Error('Cannot sell more than held quantity');

        const grossProceedsPaise = Math.round(quantity * sellPricePerUnitPaise);
        if (chargesPaise > grossProceedsPaise) {
          throw new Error('Charges cannot exceed gross sale proceeds.');
        }
        const netProceedsPaise = grossProceedsPaise - chargesPaise;
        const costOfSoldSharesPaise = Math.round(quantity * inv.averageBuyPricePaise);
        const realizedProfitPaise = netProceedsPaise - costOfSoldSharesPaise;

        const invTx: InvestmentTransaction = {
          id: crypto.randomUUID(),
          userId,
          investmentId: data.investmentId,
          type: 'sell',
          quantity,
          pricePerUnitPaise: sellPricePerUnitPaise,
          chargesPaise,
          totalAmountPaise: netProceedsPaise,
          realizedProfitPaise,
          walletId: data.destinationWalletId,
          date: todayStr,
          notes: data.notes,
          isDeleted: false,
          createdAt: now,
        };
        await db.investmentTransactions.add(invTx);

        // Record sell transaction in transactions
        await db.transactions.add({
          id: crypto.randomUUID(),
          userId,
          type: 'investment_sell',
          amountPaise: netProceedsPaise,
          date: todayStr,
          walletId: data.destinationWalletId,
          referenceId: data.investmentId,
          paymentMethod: wallet.name,
          description: `Investment Sold: ${inv.name} (${quantity} units, Realized P&L: ₹${(realizedProfitPaise / 100).toFixed(2)})`,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        });

        // Credit to destination wallet
        await db.wallets.update(data.destinationWalletId, {
          currentBalancePaise: wallet.currentBalancePaise + netProceedsPaise,
          updatedAt: now,
        });

        // Update remaining investment holdings
        const remainingQuantity = inv.quantity - quantity;
        if (remainingQuantity <= 0.00001) {
          await db.investments.update(data.investmentId, {
            quantity: 0,
            isDeleted: true,
            updatedAt: now,
          });
        } else {
          const remainingInvested = Math.round(remainingQuantity * inv.averageBuyPricePaise);
          await db.investments.update(data.investmentId, {
            quantity: remainingQuantity,
            totalInvestedPaise: remainingInvested,
            updatedAt: now,
          });
        }

        await db.auditLogs.add({
          id: crypto.randomUUID(),
          userId,
          entityType: 'INVESTMENT',
          entityId: data.investmentId,
          action: 'UPDATE',
          details: `Sold ${quantity} units of ${inv.name}. Realized P&L: ₹${(realizedProfitPaise / 100).toFixed(2)}`,
          timestamp: now,
        });
      }
    );
  };

  const updateInvestmentPrice = async (investmentId: string, newPricePerUnitPaise: number) => {
    if (!userId) return;
    const validatedPrice = Math.round(assertPositiveFinite(newPricePerUnitPaise, 'Market price'));
    const now = new Date().toISOString();
    const inv = assertOwnedRecord(await db.investments.get(investmentId), userId, 'Investment');

    await db.investments.update(investmentId, {
      currentPricePerUnitPaise: validatedPrice,
      lastPriceUpdate: now,
      updatedAt: now,
    });

    await logAudit({
      userId,
      entityType: 'INVESTMENT',
      entityId: investmentId,
      action: 'UPDATE',
      details: `Updated price for ${inv.name} to ₹${(validatedPrice / 100).toFixed(2)}/unit`,
    });
  };

  // Recharge & Bills Operations
  const addRechargeRecord = async (data: {
    type: 'mobile' | 'wifi' | 'electricity' | 'other_bill';
    billCategory?: string;
    subType?: 'prepaid' | 'postpaid';
    phoneNumber?: string;
    operator?: string;
    wifiProvider?: string;
    customerId?: string;
    consumerNumber?: string;
    billerName?: string;
    billDueDate?: string;
    amountPaise: number;
    date: string;
    validityDays?: number;
    nextDueDate?: string;
    walletId: string;
    paymentMethod: string;
    notes?: string;
  }) => {
    if (!userId) return;
    const amountPaise = Math.round(assertPositiveFinite(data.amountPaise, 'Recharge/bill amount'));
    const now = new Date().toISOString();
    const recId = crypto.randomUUID();
    const txId = crypto.randomUUID();

    await db.transaction(
      'rw',
      [db.rechargeRecords, db.transactions, db.wallets, db.auditLogs],
      async () => {
        const wallet = assertOwnedRecord(await db.wallets.get(data.walletId), userId, 'Source wallet');

        const record: RechargeRecord = {
          id: recId,
          userId,
          type: data.type,
          billCategory: (data.billCategory as any) || (data.type === 'mobile' ? 'mobile' : data.type === 'wifi' ? 'wifi' : data.type === 'electricity' ? 'electricity' : 'other'),
          subType: data.subType,
          phoneNumber: data.phoneNumber?.trim(),
          operator: data.operator,
          wifiProvider: data.wifiProvider,
          customerId: data.customerId?.trim(),
          consumerNumber: data.consumerNumber?.trim(),
          billerName: data.billerName?.trim(),
          billDueDate: data.billDueDate,
          amountPaise: data.amountPaise,
          date: data.date,
          validityDays: data.validityDays,
          nextDueDate: data.nextDueDate,
          walletId: data.walletId,
          paymentMethod: data.paymentMethod,
          notes: data.notes?.trim(),
          isDeleted: false,
          createdAt: now,
        };
        await db.rechargeRecords.add(record);

        // Record corresponding expense transaction
        let desc = '';
        let subCat = '';
        if (data.type === 'mobile') {
          desc = `Mobile ${data.subType === 'postpaid' ? 'Postpaid' : 'Prepaid'} Recharge: ${data.operator || ''} ${data.phoneNumber || ''}`;
          subCat = 'Mobile recharge';
        } else if (data.type === 'wifi') {
          desc = `Wi-Fi / Broadband Bill: ${data.wifiProvider || ''} (${data.customerId || ''})`;
          subCat = 'Wi-Fi';
        } else if (data.type === 'electricity') {
          desc = `Electricity Bill: ${data.billerName || ''} (${data.consumerNumber || ''})`;
          subCat = 'Electricity';
        } else {
          desc = `Bill Payment: ${data.billerName || data.billCategory || 'Utility'} (${data.consumerNumber || data.customerId || ''})`;
          subCat = 'Other bills';
        }

        const newTx: Transaction = {
          id: txId,
          userId,
          type: 'recharge',
          amountPaise: data.amountPaise,
          date: data.date,
          walletId: data.walletId,
          categoryName: 'RECHARGE',
          subCategoryName: subCat,
          paymentMethod: data.paymentMethod,
          description: desc.trim(),
          notes: data.notes,
          referenceId: recId,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        };
        await db.transactions.add(newTx);

        // Deduct from wallet
        await db.wallets.update(data.walletId, {
          currentBalancePaise: wallet.currentBalancePaise - data.amountPaise,
          updatedAt: now,
        });

        await db.auditLogs.add({
          id: crypto.randomUUID(),
          userId,
          entityType: 'RECHARGE',
          entityId: recId,
          action: 'CREATE',
          details: `Recorded ${data.type} payment of ₹${(data.amountPaise / 100).toFixed(2)} (${desc.trim()})`,
          newValueJson: JSON.stringify(record),
          timestamp: now,
        });
      }
    );
  };

  // Vehicle and Fuel Operations
  const addVehicle = async (data: {
    name: string;
    type: Vehicle['type'];
    fuelType: Vehicle['fuelType'];
    registrationNumber?: string;
  }) => {
    if (!userId) return;
    const now = new Date().toISOString();
    const newVehicle: Vehicle = {
      id: crypto.randomUUID(),
      userId,
      name: data.name.trim(),
      type: data.type,
      fuelType: data.fuelType,
      registrationNumber: data.registrationNumber?.trim().toUpperCase(),
      isDeleted: false,
      createdAt: now,
    };
    await db.vehicles.add(newVehicle);
    await logAudit({
      userId,
      entityType: 'FUEL',
      entityId: newVehicle.id,
      action: 'CREATE',
      details: `Added new vehicle: ${newVehicle.name} (${newVehicle.fuelType})`,
      newValue: newVehicle,
    });
  };

  const addFuelRecord = async (data: {
    vehicleId: string;
    fuelType: string;
    quantityLitres: number;
    pricePerLitrePaise: number;
    totalAmountPaise: number;
    odometerReadingKm?: number;
    date: string;
    walletId: string;
    paymentMethod: string;
    notes?: string;
  }) => {
    if (!userId) return;
    const quantityLitres = assertPositiveFinite(data.quantityLitres, 'Fuel quantity');
    const totalAmountPaise = Math.round(assertPositiveFinite(data.totalAmountPaise, 'Fuel total amount'));
    const pricePerLitrePaise = Math.round(assertNonNegativeFinite(data.pricePerLitrePaise, 'Fuel rate'));
    const now = new Date().toISOString();
    const fuelId = crypto.randomUUID();
    const txId = crypto.randomUUID();

    await db.transaction(
      'rw',
      [db.fuelRecords, db.vehicles, db.transactions, db.wallets, db.auditLogs],
      async () => {
        const vehicle = assertOwnedRecord(await db.vehicles.get(data.vehicleId), userId, 'Vehicle');
        const wallet = assertOwnedRecord(await db.wallets.get(data.walletId), userId, 'Wallet');

        const fuelRecord: FuelRecord = {
          id: fuelId,
          userId,
          vehicleId: data.vehicleId,
          fuelType: data.fuelType,
          quantityLitres: data.quantityLitres,
          pricePerLitrePaise: data.pricePerLitrePaise,
          totalAmountPaise: data.totalAmountPaise,
          odometerReadingKm: data.odometerReadingKm,
          date: data.date,
          walletId: data.walletId,
          paymentMethod: data.paymentMethod,
          notes: data.notes?.trim(),
          isDeleted: false,
          createdAt: now,
        };
        await db.fuelRecords.add(fuelRecord);

        // Expense transaction
        const tx: Transaction = {
          id: txId,
          userId,
          type: 'fuel',
          amountPaise: data.totalAmountPaise,
          date: data.date,
          walletId: data.walletId,
          categoryName: 'FUEL',
          subCategoryName: vehicle.name,
          paymentMethod: data.paymentMethod,
          description: `Fuel for ${vehicle.name}: ${data.quantityLitres}L ${data.fuelType}`,
          notes: data.notes,
          referenceId: fuelId,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        };
        await db.transactions.add(tx);

        // Deduct from wallet
        await db.wallets.update(data.walletId, {
          currentBalancePaise: wallet.currentBalancePaise - data.totalAmountPaise,
          updatedAt: now,
        });

        await db.auditLogs.add({
          id: crypto.randomUUID(),
          userId,
          entityType: 'FUEL',
          entityId: fuelId,
          action: 'CREATE',
          details: `Logged fuel for ${vehicle.name}: ₹${(data.totalAmountPaise / 100).toFixed(2)} (${data.quantityLitres}L)`,
          newValueJson: JSON.stringify(fuelRecord),
          timestamp: now,
        });
      }
    );
  };

  // Recurring Expenses Operations
  const addRecurringExpense = async (data: {
    title: string;
    amountPaise: number;
    frequency: RecurringExpense['frequency'];
    category: string;
    subCategory?: string;
    walletId: string;
    paymentMethod: string;
    startDate: string;
    nextDueDate: string;
    autoProcess: boolean;
    notes?: string;
  }) => {
    if (!userId) return;
    const amountPaise = Math.round(assertPositiveFinite(data.amountPaise, 'Recurring expense amount'));
    assertOwnedRecord(await db.wallets.get(data.walletId), userId, 'Wallet');
    const now = new Date().toISOString();
    const item: RecurringExpense = {
      id: crypto.randomUUID(),
      userId,
      title: data.title.trim(),
      amountPaise,
      frequency: data.frequency,
      category: data.category,
      subCategory: data.subCategory,
      walletId: data.walletId,
      paymentMethod: data.paymentMethod,
      startDate: data.startDate,
      nextDueDate: data.nextDueDate,
      autoProcess: data.autoProcess,
      isActive: true,
      notes: data.notes?.trim(),
      isDeleted: false,
      createdAt: now,
    };
    await db.recurringExpenses.add(item);
    await logAudit({
      userId,
      entityType: 'RECURRING',
      entityId: item.id,
      action: 'CREATE',
      details: `Created recurring bill rule: ${item.title} (${item.frequency})`,
      newValue: item,
    });
  };

  const processRecurringExpense = async (recurringId: string) => {
    if (!userId) return;
    const now = new Date().toISOString();
    const todayStr = now.split('T')[0];

    await db.transaction(
      'rw',
      [db.recurringExpenses, db.wallets, db.transactions, db.auditLogs],
      async () => {
        const item = assertOwnedRecord(await db.recurringExpenses.get(recurringId), userId, 'Recurring rule');
        if (!item.isActive) throw new Error('Recurring rule not active or not found');

        const wallet = assertOwnedRecord(await db.wallets.get(item.walletId), userId, 'Associated wallet');

        // Prevent duplicate processing on same date
        if (item.lastProcessedDate === todayStr) {
          throw new Error('This recurring expense has already been processed today.');
        }

        // Add expense transaction
        const txId = crypto.randomUUID();
        await db.transactions.add({
          id: txId,
          userId,
          type: 'expense',
          amountPaise: item.amountPaise,
          date: todayStr,
          walletId: item.walletId,
          categoryName: item.category,
          subCategoryName: item.subCategory,
          paymentMethod: item.paymentMethod,
          description: `Recurring payment: ${item.title}`,
          referenceId: item.id,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
        });

        // Deduct from wallet
        await db.wallets.update(item.walletId, {
          currentBalancePaise: wallet.currentBalancePaise - item.amountPaise,
          updatedAt: now,
        });

        // Compute next due date
        const currentDue = new Date(item.nextDueDate);
        if (item.frequency === 'daily') currentDue.setDate(currentDue.getDate() + 1);
        else if (item.frequency === 'weekly') currentDue.setDate(currentDue.getDate() + 7);
        else if (item.frequency === 'monthly') currentDue.setMonth(currentDue.getMonth() + 1);
        else if (item.frequency === 'yearly') currentDue.setFullYear(currentDue.getFullYear() + 1);

        const nextDueDateStr = currentDue.toISOString().split('T')[0];

        await db.recurringExpenses.update(recurringId, {
          lastProcessedDate: todayStr,
          nextDueDate: nextDueDateStr,
          updatedAt: now,
        });

        await db.auditLogs.add({
          id: crypto.randomUUID(),
          userId,
          entityType: 'RECURRING',
          entityId: recurringId,
          action: 'UPDATE',
          details: `Processed recurring payment for ${item.title}: ₹${(item.amountPaise / 100).toFixed(2)}. Next due: ${nextDueDateStr}`,
          timestamp: now,
        });
      }
    );
  };

  const toggleRecurringActive = async (recurringId: string, isActive: boolean) => {
    if (!userId) return;
    assertOwnedRecord(await db.recurringExpenses.get(recurringId), userId, 'Recurring rule');
    await db.recurringExpenses.update(recurringId, { isActive, updatedAt: new Date().toISOString() });
    await logAudit({
      userId,
      entityType: 'RECURRING',
      entityId: recurringId,
      action: 'UPDATE',
      details: isActive ? 'Activated recurring rule' : 'Paused recurring rule',
    });
  };

  const addCustomCategory = async (name: string, type: 'income' | 'expense', subcategories: string[] = []) => {
    if (!userId) return;
    const cleanName = name.trim();
    if (!cleanName) return;
    const now = new Date().toISOString();

    if (type === 'income') {
      const cat: IncomeCategory = {
        id: crypto.randomUUID(),
        userId,
        name: cleanName,
        isDefault: false,
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.incomeCategories.add(cat);
      await logAudit({
        userId,
        entityType: 'INCOME',
        entityId: cat.id,
        action: 'CREATE',
        details: `Created custom income category: ${cleanName}`,
      });
    } else {
      const cat: ExpenseCategory = {
        id: crypto.randomUUID(),
        userId,
        name: cleanName.toUpperCase(),
        subcategories: subcategories.length ? subcategories : ['General'],
        isDefault: false,
        isDeleted: false,
        createdAt: now,
        updatedAt: now,
      };
      await db.expenseCategories.add(cat);
      await logAudit({
        userId,
        entityType: 'EXPENSE',
        entityId: cat.id,
        action: 'CREATE',
        details: `Created custom expense category: ${cleanName}`,
      });
    }
  };

  // Soft Delete Transaction (Rolls back wallet balance!)
  const softDeleteTransaction = async (id: string) => {
    if (!userId) return;
    const now = new Date().toISOString();

    await db.transaction('rw', [db.transactions, db.wallets, db.auditLogs], async () => {
      const tx = await db.transactions.get(id);
      if (!tx || tx.userId !== userId || tx.isDeleted) return;

      const wallet = await db.wallets.get(tx.walletId);
      if (wallet && wallet.userId === userId) {
        // Rollback balance effect
        let newBalance = wallet.currentBalancePaise;
        if (tx.type === 'income') {
          newBalance -= tx.amountPaise; // Remove the credited income
        } else if (tx.type === 'expense' || tx.type === 'fuel' || tx.type === 'recharge' || tx.type === 'investment_buy') {
          newBalance += tx.amountPaise; // Refund the debited expense
        } else if (tx.type === 'transfer' && tx.targetWalletId) {
          const targetWallet = await db.wallets.get(tx.targetWalletId);
          if (targetWallet && targetWallet.userId === userId) {
            newBalance += tx.amountPaise; // Refund source
            await db.wallets.update(tx.targetWalletId, {
              currentBalancePaise: targetWallet.currentBalancePaise - tx.amountPaise,
              updatedAt: now,
            });
          }
        }
        await db.wallets.update(tx.walletId, {
          currentBalancePaise: newBalance,
          updatedAt: now,
        });
      }

      await db.transactions.update(id, {
        isDeleted: true,
        deletedAt: now,
        updatedAt: now,
      });

      await db.auditLogs.add({
        id: crypto.randomUUID(),
        userId,
        entityType: 'TRANSACTION',
        entityId: id,
        action: 'DELETE',
        details: `Soft-deleted transaction: ${tx.description} (₹${(tx.amountPaise / 100).toFixed(2)}) - wallet balance reconciled`,
        previousValueJson: JSON.stringify(tx),
        timestamp: now,
      });
    });
  };

  // Restore Transaction from Recycle Bin (Re-applies wallet balance!)
  const restoreTransaction = async (id: string) => {
    if (!userId) return;
    const now = new Date().toISOString();

    await db.transaction('rw', [db.transactions, db.wallets, db.auditLogs], async () => {
      const tx = await db.transactions.get(id);
      if (!tx || tx.userId !== userId || !tx.isDeleted) return;

      const wallet = await db.wallets.get(tx.walletId);
      if (wallet && wallet.userId === userId) {
        let newBalance = wallet.currentBalancePaise;
        if (tx.type === 'income') {
          newBalance += tx.amountPaise;
        } else if (tx.type === 'expense' || tx.type === 'fuel' || tx.type === 'recharge' || tx.type === 'investment_buy') {
          newBalance -= tx.amountPaise;
        } else if (tx.type === 'transfer' && tx.targetWalletId) {
          const targetWallet = await db.wallets.get(tx.targetWalletId);
          if (targetWallet && targetWallet.userId === userId) {
            newBalance -= tx.amountPaise;
            await db.wallets.update(tx.targetWalletId, {
              currentBalancePaise: targetWallet.currentBalancePaise + tx.amountPaise,
              updatedAt: now,
            });
          }
        }
        await db.wallets.update(tx.walletId, {
          currentBalancePaise: newBalance,
          updatedAt: now,
        });
      }

      await db.transactions.update(id, {
        isDeleted: false,
        deletedAt: undefined,
        updatedAt: now,
      });

      await db.auditLogs.add({
        id: crypto.randomUUID(),
        userId,
        entityType: 'TRANSACTION',
        entityId: id,
        action: 'RESTORE',
        details: `Restored transaction from recycle bin: ${tx.description} (₹${(tx.amountPaise / 100).toFixed(2)})`,
        timestamp: now,
      });
    });
  };

  const permanentDeleteTransaction = async (id: string) => {
    if (!userId) return;
    const tx = assertOwnedRecord(await db.transactions.get(id), userId, 'Transaction');
    await db.transactions.delete(id);
    await logAudit({
      userId,
      entityType: 'TRANSACTION',
      entityId: id,
      action: 'DELETE',
      details: `Permanently removed transaction: ${tx.description || id}`,
    });
  };

  type DeletableEntity = 'goal' | 'investment' | 'recharge' | 'fuel' | 'recurring' | 'vehicle' | 'wallet' | 'audit';
  const getEntityTable = (entityType: DeletableEntity) => {
    const map: Record<DeletableEntity, { get: (k: string) => Promise<{ userId?: string } | undefined>; update: (k: string, changes: Record<string, any>) => Promise<unknown>; delete: (k: string) => Promise<void>; hasDeletedAt: boolean }> = {
      goal: { get: (k) => db.savingsGoals.get(k), update: (k, c) => db.savingsGoals.update(k, c), delete: (k) => db.savingsGoals.delete(k), hasDeletedAt: true },
      investment: { get: (k) => db.investments.get(k), update: (k, c) => db.investments.update(k, c), delete: (k) => db.investments.delete(k), hasDeletedAt: true },
      recharge: { get: (k) => db.rechargeRecords.get(k), update: (k, c) => db.rechargeRecords.update(k, c), delete: (k) => db.rechargeRecords.delete(k), hasDeletedAt: true },
      fuel: { get: (k) => db.fuelRecords.get(k), update: (k, c) => db.fuelRecords.update(k, c), delete: (k) => db.fuelRecords.delete(k), hasDeletedAt: false },
      recurring: { get: (k) => db.recurringExpenses.get(k), update: (k, c) => db.recurringExpenses.update(k, c), delete: (k) => db.recurringExpenses.delete(k), hasDeletedAt: false },
      vehicle: { get: (k) => db.vehicles.get(k), update: (k, c) => db.vehicles.update(k, c), delete: (k) => db.vehicles.delete(k), hasDeletedAt: false },
      wallet: { get: (k) => db.wallets.get(k), update: (k, c) => db.wallets.update(k, c), delete: (k) => db.wallets.delete(k), hasDeletedAt: false },
      audit: { get: (k) => db.auditLogs.get(k), update: (k, c) => db.auditLogs.update(k, c), delete: (k) => db.auditLogs.delete(k), hasDeletedAt: true },
    };
    return map[entityType];
  };

  const softDeleteRecord = async (entityType: DeletableEntity, id: string) => {
    if (!userId) return;
    const now = new Date().toISOString();
    const tbl = getEntityTable(entityType);
    assertOwnedRecord(await tbl.get(id), userId, entityType);
    await tbl.update(id, tbl.hasDeletedAt ? { isDeleted: true, deletedAt: now, updatedAt: now } : { isDeleted: true, updatedAt: now });

    if (entityType !== 'audit') {
      await logAudit({
        userId,
        entityType: 'TRANSACTION',
        entityId: id,
        action: 'DELETE',
        details: `Soft deleted ${entityType} record`,
      });
    }
  };

  const restoreRecord = async (entityType: DeletableEntity, id: string) => {
    if (!userId) return;
    const now = new Date().toISOString();
    const tbl = getEntityTable(entityType);
    assertOwnedRecord(await tbl.get(id), userId, entityType);
    await tbl.update(id, tbl.hasDeletedAt ? { isDeleted: false, deletedAt: undefined, updatedAt: now } : { isDeleted: false, updatedAt: now });

    if (entityType !== 'audit') {
      await logAudit({
        userId,
        entityType: 'TRANSACTION',
        entityId: id,
        action: 'RESTORE',
        details: `Restored ${entityType} record from recycle bin`,
      });
    }
  };

  const permanentDeleteRecord = async (entityType: DeletableEntity, id: string) => {
    if (!userId) return;
    const tbl = getEntityTable(entityType);
    assertOwnedRecord(await tbl.get(id), userId, entityType);
    await tbl.delete(id);

    if (entityType !== 'audit') {
      await logAudit({
        userId,
        entityType: 'TRANSACTION',
        entityId: id,
        action: 'DELETE',
        details: `Permanently removed ${entityType} record`,
      });
    }
  };

  const softDeleteAuditLog = async (id: string) => {
    await softDeleteRecord('audit', id);
  };

  const restoreAuditLog = async (id: string) => {
    await restoreRecord('audit', id);
  };

  const permanentDeleteAuditLog = async (id: string) => {
    await permanentDeleteRecord('audit', id);
  };

  const clearAllAuditLogs = async () => {
    if (!userId) return;
    const now = new Date().toISOString();
    const logs = await db.auditLogs.where('userId').equals(userId).toArray();
    for (const l of logs) {
      await db.auditLogs.update(l.id, { isDeleted: true, deletedAt: now });
    }
  };

  const emptyRecycleBin = async () => {
    if (!userId) return;
    // 1. Transactions
    const txs = await db.transactions.where('userId').equals(userId).filter(t => !!t.isDeleted).toArray();
    for (const t of txs) await db.transactions.delete(t.id);

    // 2. Wallets
    const wls = await db.wallets.where('userId').equals(userId).filter(w => !!w.isDeleted).toArray();
    for (const w of wls) await db.wallets.delete(w.id);

    // 3. Goals
    const gls = await db.savingsGoals.where('userId').equals(userId).filter(g => !!g.isDeleted).toArray();
    for (const g of gls) await db.savingsGoals.delete(g.id);

    // 4. Investments
    const invs = await db.investments.where('userId').equals(userId).filter(i => !!i.isDeleted).toArray();
    for (const i of invs) await db.investments.delete(i.id);

    // 5. Recharges
    const recs = await db.rechargeRecords.where('userId').equals(userId).filter(r => !!r.isDeleted).toArray();
    for (const r of recs) await db.rechargeRecords.delete(r.id);

    // 6. Audit logs
    const logs = await db.auditLogs.where('userId').equals(userId).filter(l => !!l.isDeleted).toArray();
    for (const l of logs) await db.auditLogs.delete(l.id);
  };

  return (
    <FinanceContext.Provider
      value={{
        wallets,
        transactions,
        incomeCategories,
        expenseCategories,
        savingsGoals,
        savingsContributions,
        investments,
        investmentTransactions,
        rechargeRecords,
        vehicles,
        fuelRecords,
        recurringExpenses,
        auditLogs,
        summary,
        addWallet,
        updateWallet,
        archiveWallet,
        toggleAchieveWallet,
        softDeleteWallet,
        addIncome,
        addExpense,
        transferMoney,
        addSavingsGoal,
        updateSavingsGoal,
        transferGoalAllocation,
        contributeToGoal,
        withdrawFromGoal,
        completeGoal,
        addInvestment,
        sellInvestment,
        updateInvestmentPrice,
        addRechargeRecord,
        addVehicle,
        addFuelRecord,
        addRecurringExpense,
        processRecurringExpense,
        toggleRecurringActive,
        addCustomCategory,
        softDeleteTransaction,
        restoreTransaction,
        permanentDeleteTransaction,
        softDeleteRecord,
        restoreRecord,
        permanentDeleteRecord,
        softDeleteAuditLog,
        restoreAuditLog,
        permanentDeleteAuditLog,
        clearAllAuditLogs,
        emptyRecycleBin,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export function useFinance(): FinanceContextType {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return context;
}

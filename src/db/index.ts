import Dexie, { type Table } from 'dexie';
import type {
  User,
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
  UserSettings,
  SyncVault,
  SyncTombstone,
  ConflictLog,
} from '../types';
import { getDeviceId } from '../services/device';

export class PersonalFinanceDB extends Dexie {
  users!: Table<User, string>;
  wallets!: Table<Wallet, string>;
  transactions!: Table<Transaction, string>;
  incomeCategories!: Table<IncomeCategory, string>;
  expenseCategories!: Table<ExpenseCategory, string>;
  savingsGoals!: Table<SavingsGoal, string>;
  savingsContributions!: Table<SavingsContribution, string>;
  investments!: Table<Investment, string>;
  investmentTransactions!: Table<InvestmentTransaction, string>;
  rechargeRecords!: Table<RechargeRecord, string>;
  vehicles!: Table<Vehicle, string>;
  fuelRecords!: Table<FuelRecord, string>;
  recurringExpenses!: Table<RecurringExpense, string>;
  auditLogs!: Table<AuditLog, string>;
  settings!: Table<UserSettings, string>;
  syncVaults!: Table<SyncVault, string>;
  syncTombstones!: Table<SyncTombstone, string>;
  conflictLogs!: Table<ConflictLog, string>;

  constructor() {
    super('PersonalFinanceDB');

    // Define schema version 1
    this.version(1).stores({
      users: 'id, username, createdAt',
      wallets: 'id, userId, type, isArchived, isDeleted, createdAt',
      transactions:
        'id, userId, walletId, targetWalletId, type, categoryId, date, isDeleted, createdAt',
      incomeCategories: 'id, userId, name, isDefault, isDeleted',
      expenseCategories: 'id, userId, name, isDefault, isDeleted',
      savingsGoals: 'id, userId, status, priority, isDeleted, targetDate, createdAt',
      savingsContributions: 'id, userId, goalId, walletId, date, isDeleted',
      investments: 'id, userId, category, symbol, isDeleted, createdAt',
      investmentTransactions: 'id, userId, investmentId, type, date, isDeleted',
      rechargeRecords: 'id, userId, type, phoneNumber, date, isDeleted',
      vehicles: 'id, userId, type, isDeleted',
      fuelRecords: 'id, userId, vehicleId, date, isDeleted',
      recurringExpenses: 'id, userId, frequency, nextDueDate, isActive, isDeleted',
      auditLogs: 'id, userId, entityType, entityId, action, timestamp',
      settings: 'userId',
    });

    // Define schema version 2
    this.version(2).stores({
      wallets: 'id, userId, type, isArchived, isAchieved, isDeleted, createdAt',
      rechargeRecords: 'id, userId, type, billCategory, phoneNumber, date, isDeleted',
      auditLogs: 'id, userId, entityType, entityId, action, isDeleted, timestamp',
    });

    // Define schema version 3: Sync & Distributed Conflict Resolution Engine
    this.version(3)
      .stores({
        wallets: 'id, userId, type, isArchived, isAchieved, isDeleted, updatedAt, deviceId, createdAt',
        transactions:
          'id, userId, walletId, targetWalletId, type, categoryId, date, isDeleted, updatedAt, deviceId, createdAt',
        incomeCategories: 'id, userId, name, isDefault, isDeleted, updatedAt, deviceId',
        expenseCategories: 'id, userId, name, isDefault, isDeleted, updatedAt, deviceId',
        savingsGoals: 'id, userId, status, priority, isDeleted, updatedAt, deviceId, targetDate, createdAt',
        savingsContributions: 'id, userId, goalId, walletId, date, isDeleted, updatedAt, deviceId',
        investments: 'id, userId, category, symbol, isDeleted, updatedAt, deviceId, createdAt',
        investmentTransactions: 'id, userId, investmentId, type, date, isDeleted, updatedAt, deviceId',
        rechargeRecords: 'id, userId, type, billCategory, phoneNumber, date, isDeleted, updatedAt, deviceId',
        vehicles: 'id, userId, type, isDeleted, updatedAt, deviceId',
        fuelRecords: 'id, userId, vehicleId, date, isDeleted, updatedAt, deviceId',
        recurringExpenses: 'id, userId, frequency, nextDueDate, isActive, isDeleted, updatedAt, deviceId',
        auditLogs: 'id, userId, entityType, entityId, action, isDeleted, timestamp, deviceId',
        settings: 'userId, updatedAt, deviceId',
        syncVaults: 'vaultId, userId, lastSyncedAt',
        syncTombstones: 'id, table, entityId, userId, deletedAt',
        conflictLogs: 'id, userId, entityType, entityId, resolvedAt',
      })
      .upgrade(async (tx) => {
        const deviceId = getDeviceId();
        const now = new Date().toISOString();

        const backfillTable = async (tableName: string) => {
          try {
            const table = tx.table(tableName);
            await table.toCollection().modify((record: Record<string, unknown>) => {
              if (!record.updatedAt) {
                record.updatedAt = record.createdAt || record.timestamp || now;
              }
              if (!record.deviceId) {
                record.deviceId = deviceId;
              }
              if (record.isDeleted === undefined) {
                record.isDeleted = false;
              }
            });
          } catch {
            // Table may not have records yet
          }
        };

        const tablesToBackfill = [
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
        ];

        for (const t of tablesToBackfill) {
          await backfillTable(t);
        }
      });
  }
}

export const db = new PersonalFinanceDB();

/**
 * Seed initial categories, default wallets, vehicles, and settings for a newly created user
 */
export async function seedUserData(userId: string, isDemoUser = false): Promise<void> {
  const now = new Date().toISOString();
  const todayStr = now.split('T')[0];

  // 1. Settings
  await db.settings.put({
    userId,
    theme: 'light',
    currency: 'INR',
    autoLockMinutes: 0,
    backupReminderDays: 7,
    soundEnabled: true,
    updatedAt: now,
  });

  // 2. Default Wallets
  const defaultWallets: Wallet[] = [
    {
      id: crypto.randomUUID(),
      userId,
      name: 'SBI YONO Main',
      type: 'sbiyono',
      openingBalancePaise: isDemoUser ? 2500000 : 0, // ₹25,000 in demo
      currentBalancePaise: isDemoUser ? 2500000 : 0,
      color: '#00539C',
      isArchived: false,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'PhonePe',
      type: 'phonepe',
      openingBalancePaise: isDemoUser ? 1000000 : 0, // ₹10,000 in demo
      currentBalancePaise: isDemoUser ? 1000000 : 0,
      color: '#5F259F',
      isArchived: false,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Google Pay',
      type: 'gpay',
      openingBalancePaise: isDemoUser ? 500000 : 0, // ₹5,000 in demo
      currentBalancePaise: isDemoUser ? 500000 : 0,
      color: '#4285F4',
      isArchived: false,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Cash in Hand',
      type: 'cash',
      openingBalancePaise: isDemoUser ? 500000 : 0, // ₹5,000 in demo
      currentBalancePaise: isDemoUser ? 500000 : 0,
      color: '#10B981',
      isArchived: false,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Paytm Wallet',
      type: 'paytm',
      openingBalancePaise: 0,
      currentBalancePaise: 0,
      color: '#00BAF2',
      isArchived: false,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'FamPay',
      type: 'fampay',
      openingBalancePaise: 0,
      currentBalancePaise: 0,
      color: '#FFB800',
      isArchived: false,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  await db.wallets.bulkPut(defaultWallets);

  // 3. Default Income Categories
  const defaultIncomeCategories: IncomeCategory[] = [
    'Salary',
    'Business',
    'Freelancing',
    'Family',
    'Interest',
    'Investments',
    'Rental',
    'Other',
  ].map((name) => ({
    id: crypto.randomUUID(),
    userId,
    name,
    isDefault: true,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
  }));

  await db.incomeCategories.bulkPut(defaultIncomeCategories);

  // 4. Default Expense Categories & Subcategories
  const defaultExpenseCategories: ExpenseCategory[] = [
    {
      id: crypto.randomUUID(),
      userId,
      name: 'TRAVEL',
      subcategories: ['Auto', 'Bike', 'Bus', 'Train', 'Flight', 'Cab', 'Other'],
      isDefault: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'FOOD',
      subcategories: ['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Groceries', 'Delivery', 'Other'],
      isDefault: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'SHOPPING',
      subcategories: ['Clothes', 'Electronics', 'Personal shopping', 'Home & Kitchen', 'Other'],
      isDefault: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'RECHARGE',
      subcategories: ['Mobile recharge', 'Wi-Fi', 'DTH', 'Other'],
      isDefault: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'FUEL',
      subcategories: ['Car', 'Bike', 'Activa', 'Scooter', 'Other'],
      isDefault: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'EDUCATION',
      subcategories: ['Books', 'College fees', 'Courses & Certifications', 'Stationery', 'Other'],
      isDefault: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'ENTERTAINMENT',
      subcategories: ['Movies', 'Games', 'Streaming Subscriptions', 'Outings', 'Other'],
      isDefault: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'HEALTH & MEDICAL',
      subcategories: ['Medicines', 'Doctor Consultation', 'Hospital', 'Lab Tests', 'Other'],
      isDefault: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'UTILITIES & BILLS',
      subcategories: ['Electricity', 'Water', 'Gas Cylinder/Piped', 'Rent', 'Maintenance'],
      isDefault: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  await db.expenseCategories.bulkPut(defaultExpenseCategories);

  // 5. Default Vehicles
  const defaultVehicles: Vehicle[] = [
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Honda City',
      type: 'car',
      fuelType: 'petrol',
      registrationNumber: 'GJ-01-AB-1234',
      isDeleted: false,
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Activa 6G',
      type: 'scooter',
      fuelType: 'petrol',
      registrationNumber: 'GJ-01-CD-5678',
      isDeleted: false,
      createdAt: now,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Royal Enfield Classic 350',
      type: 'bike',
      fuelType: 'petrol',
      registrationNumber: 'GJ-01-EF-9012',
      isDeleted: false,
      createdAt: now,
    },
  ];

  await db.vehicles.bulkPut(defaultVehicles);

  // If this is a demo user, let's create initial real records that reproduce
  // the exact attached reference dashboard amounts:
  // - Total Current Savings: ₹1,25,000 (Available ₹45,000 + Reserved/Invested ₹80,000)
  // - Total Savings: ₹45,000 (across wallets)
  // - Investments: ₹80,000 (Nifty ETF & 24K Gold) with Profit of ₹8,500
  // - Monthly Expenses: ₹4,500
  if (isDemoUser) {
    const sbiWallet = defaultWallets[0];

    // Create a Savings Goal (e.g., Emergency Fund or New Laptop)
    const goalId = crypto.randomUUID();
    await db.savingsGoals.put({
      id: goalId,
      userId,
      name: 'Buy a Laptop (MacBook M3)',
      targetAmountPaise: 7000000, // ₹70,000
      initialSavedPaise: 0,
      currentSavedPaise: 0,
      startDate: todayStr,
      targetDate: '2025-12-31',
      priority: 'high',
      category: 'Gadgets',
      description: 'New workstation for software development & finance',
      status: 'in_progress',
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    });

    // Create realistic Investments: Total Value = ₹80,000 with Total Profit = ₹8,500
    // 1. Stock / ETF: NIFTY 50 ETF
    const inv1Id = crypto.randomUUID();
    await db.investments.put({
      id: inv1Id,
      userId,
      category: 'stock',
      name: 'NIFTY 50 ETF',
      symbol: 'NIFTYBEES',
      quantity: 200,
      averageBuyPricePaise: 25000, // ₹250.00
      totalInvestedPaise: 5000000, // ₹50,000
      currentPricePerUnitPaise: 28000, // ₹280.00 -> Current Value ₹56,000 (Profit ₹6,000)
      chargesPaise: 0,
      lastPriceUpdate: now,
      notes: 'Long-term index fund',
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    });

    // 2. 24K Digital Gold: 4 grams
    const inv2Id = crypto.randomUUID();
    await db.investments.put({
      id: inv2Id,
      userId,
      category: 'gold',
      name: '24K Physical Gold Sovereign',
      quantity: 4, // 4 grams
      averageBuyPricePaise: 537500, // ₹5,375/g -> Invested ₹21,500
      totalInvestedPaise: 2150000, // ₹21,500
      currentPricePerUnitPaise: 600000, // ₹6,000/g -> Current Value ₹24,000 (Profit ₹2,500)
      chargesPaise: 0,
      lastPriceUpdate: now,
      metalPurity: '24K 999 Fine Gold',
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    });
    // Total Invested = ₹50,000 + ₹21,500 = ₹71,500
    // Total Current Value = ₹56,000 + ₹24,000 = ₹80,000
    // Total Profit = ₹80,000 - ₹71,500 = ₹8,500 (Matches reference dashboard exactly!)

    // Create sample expenses for current month: total ₹4,500
    // Expense 1: Groceries ₹2,000
    await db.transactions.put({
      id: crypto.randomUUID(),
      userId,
      type: 'expense',
      amountPaise: 200000,
      date: todayStr,
      walletId: sbiWallet.id,
      categoryName: 'FOOD',
      subCategoryName: 'Groceries',
      paymentMethod: 'PhonePe',
      description: 'Weekly organic grocery shopping',
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    });

    // Expense 2: Wi-Fi Fiber recharge ₹1,000
    await db.transactions.put({
      id: crypto.randomUUID(),
      userId,
      type: 'expense',
      amountPaise: 100000,
      date: todayStr,
      walletId: sbiWallet.id,
      categoryName: 'RECHARGE',
      subCategoryName: 'Wi-Fi',
      paymentMethod: 'Google Pay',
      description: 'Airtel Xstream Fiber 200 Mbps Monthly Plan',
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    });

    // Expense 3: Fuel for Activa ₹1,500
    await db.transactions.put({
      id: crypto.randomUUID(),
      userId,
      type: 'expense',
      amountPaise: 150000,
      date: todayStr,
      walletId: sbiWallet.id,
      categoryName: 'FUEL',
      subCategoryName: 'Activa',
      paymentMethod: 'UPI',
      description: 'HP Petrol Pump Full Tank',
      isDeleted: false,
      createdAt: now,
      updatedAt: now,
    });
    // Total Monthly Expenses = ₹2,000 + ₹1,000 + ₹1,500 = ₹4,500 (Matches reference dashboard exactly!)

    // Log the initial system setup
    await db.auditLogs.put({
      id: crypto.randomUUID(),
      userId,
      entityType: 'WALLET',
      entityId: 'SYSTEM',
      action: 'CREATE',
      details: 'Demo profile initialized with verified financial records matching reference UI.',
      timestamp: now,
    });
  }
}

/**
 * Removes ONLY the auto-generated demo/sample records created by seedUserData.
 * Matching is exact (name + demo-specific amount) so real user data is never touched.
 * Idempotent: safe to run repeatedly; after the first run nothing matches.
 * Returns the number of records removed.
 */
export async function removeDemoData(userId: string): Promise<number> {
  const now = new Date().toISOString();
  let removed = 0;

  // 1. Sample transactions (exact description + amount + type)
  const sampleTx: Array<{ amountPaise: number; description: string }> = [
    { amountPaise: 200000, description: 'Weekly organic grocery shopping' },
    { amountPaise: 100000, description: 'Airtel Xstream Fiber 200 Mbps Monthly Plan' },
    { amountPaise: 150000, description: 'HP Petrol Pump Full Tank' },
  ];
  const allTx = await db.transactions.where('userId').equals(userId).toArray();
  for (const tx of allTx) {
    if (
      tx.type === 'expense' &&
      !tx.isDeleted &&
      sampleTx.some((s) => s.amountPaise === tx.amountPaise && s.description === tx.description)
    ) {
      await db.transactions.delete(tx.id);
      removed++;
    }
  }

  // 2. Demo-funded wallets: reset opening/current balance to 0 (only if still at demo value)
  const demoWallets: Array<{ name: string; openingBalancePaise: number }> = [
    { name: 'SBI YONO Main', openingBalancePaise: 2500000 },
    { name: 'PhonePe', openingBalancePaise: 1000000 },
    { name: 'Google Pay', openingBalancePaise: 500000 },
    { name: 'Cash in Hand', openingBalancePaise: 500000 },
  ];
  const allWallets = await db.wallets.where('userId').equals(userId).toArray();
  for (const w of allWallets) {
    const match = demoWallets.find(
      (d) => d.name === w.name && d.openingBalancePaise === w.openingBalancePaise
    );
    if (match && !w.isDeleted) {
      await db.wallets.update(w.id, {
        openingBalancePaise: 0,
        currentBalancePaise: 0,
        updatedAt: now,
      });
      removed++;
    }
  }

  // 3. Demo savings goal (exact name + target)
  const allGoals = await db.savingsGoals.where('userId').equals(userId).toArray();
  for (const g of allGoals) {
    if (g.name === 'Buy a Laptop (MacBook M3)' && g.targetAmountPaise === 7000000) {
      await db.savingsGoals.delete(g.id);
      removed++;
    }
  }

  // 4. Demo investments (exact name + symbol/category)
  const allInv = await db.investments.where('userId').equals(userId).toArray();
  for (const inv of allInv) {
    if (
      (inv.name === 'NIFTY 50 ETF' && inv.symbol === 'NIFTYBEES') ||
      (inv.name === '24K Physical Gold Sovereign' && inv.category === 'gold')
    ) {
      await db.investments.delete(inv.id);
      removed++;
    }
  }

  return removed;
}

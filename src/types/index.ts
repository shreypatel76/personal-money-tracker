export type ThemeMode = 'light' | 'dark' | 'system';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface User {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  salt: string;
  avatarSeed?: string;
  avatarUrl?: string;
  email?: string;
  authProvider?: 'local' | 'gmail';
  googleSub?: string;
  emailVerified?: boolean;
  gmailLinkedAt?: string;
  cloudVaultId?: string;
  serverUserId?: string;
  isGuest?: boolean;
  createdAt: string;
  updatedAt: string;
  deviceId?: string;
  isDeleted?: boolean;
}

export type WalletType =
  | 'bank'
  | 'phonepe'
  | 'paytm'
  | 'gpay'
  | 'fampay'
  | 'sbiyono'
  | 'cash'
  | 'wallet'
  | 'other';

export interface Wallet {
  id: string;
  userId: string;
  name: string;
  type: WalletType;
  openingBalancePaise: number; // in integer paise
  currentBalancePaise: number; // in integer paise
  color?: string;
  accountNumberMask?: string;
  isArchived: boolean;
  isAchieved?: boolean;
  achievedAt?: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
  deviceId?: string;
}

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'savings_allocation'
  | 'savings_withdrawal'
  | 'investment_buy'
  | 'investment_sell'
  | 'fuel'
  | 'recharge'
  | 'adjustment';

export type PaymentMethod =
  | 'Cash'
  | 'PhonePe'
  | 'Paytm'
  | 'POP UPI'
  | 'FamPay'
  | 'Google Pay'
  | 'UPI'
  | 'SBI YONO'
  | 'Net Banking'
  | 'Credit Card'
  | 'Debit Card'
  | 'Other';

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  amountPaise: number;
  date: string; // ISO 8601 YYYY-MM-DD
  walletId: string; // Source or destination wallet
  targetWalletId?: string; // For transfers
  categoryId?: string;
  categoryName?: string;
  subCategoryName?: string;
  paymentMethod: PaymentMethod | string;
  description: string;
  notes?: string;
  referenceId?: string; // Link to goal, investment, recharge, fuel or recurring
  isDeleted: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
  deviceId?: string;
}

export interface IncomeCategory {
  id: string;
  userId: string;
  name: string;
  icon?: string;
  color?: string;
  isDefault: boolean;
  isDeleted: boolean;
  createdAt?: string;
  updatedAt?: string;
  deviceId?: string;
}

export interface ExpenseCategory {
  id: string;
  userId: string;
  name: string;
  icon?: string;
  color?: string;
  subcategories: string[];
  isDefault: boolean;
  isDeleted: boolean;
  createdAt?: string;
  updatedAt?: string;
  deviceId?: string;
}

export type GoalPriority = 'low' | 'medium' | 'high' | 'urgent';
export type GoalStatus = 'in_progress' | 'completed' | 'paused' | 'archived';

export interface SavingsGoal {
  id: string;
  userId: string;
  name: string;
  targetAmountPaise: number;
  initialSavedPaise: number;
  currentSavedPaise: number;
  startDate: string;
  targetDate: string;
  priority: GoalPriority;
  category?: string;
  description?: string;
  primaryWalletId?: string;
  status: GoalStatus;
  isDeleted: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
  deviceId?: string;
}

export interface SavingsContribution {
  id: string;
  userId: string;
  goalId: string;
  walletId: string;
  amountPaise: number;
  date: string;
  description: string;
  isDeleted: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt?: string;
  deviceId?: string;
}

export type InvestmentCategory = 'stock' | 'gold' | 'silver' | 'mutual_fund' | 'custom';

export interface Investment {
  id: string;
  userId: string;
  category: InvestmentCategory;
  name: string;
  symbol?: string; // e.g. RELIANCE, TCS
  quantity: number; // e.g. shares or grams of gold/silver
  averageBuyPricePaise: number; // per unit in paise
  totalInvestedPaise: number; // in paise
  currentPricePerUnitPaise: number; // in paise
  chargesPaise: number; // brokerage/taxes in paise
  lastPriceUpdate: string;
  metalPurity?: string; // 24K, 22K, 999 etc for Gold/Silver
  notes?: string;
  isDeleted: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
  deviceId?: string;
}

export interface InvestmentTransaction {
  id: string;
  userId: string;
  investmentId: string;
  type: 'buy' | 'sell';
  quantity: number;
  pricePerUnitPaise: number;
  chargesPaise: number;
  totalAmountPaise: number;
  realizedProfitPaise?: number;
  walletId: string;
  date: string;
  notes?: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt?: string;
  deviceId?: string;
}

export type BillCategory = 'mobile' | 'electricity' | 'wifi' | 'water' | 'gas' | 'dth' | 'broadband' | 'other';
export type MobilePlanType = 'prepaid' | 'postpaid';

export interface RechargeRecord {
  id: string;
  userId: string;
  type: 'mobile' | 'wifi' | 'electricity' | 'other_bill';
  billCategory?: BillCategory;
  subType?: MobilePlanType;
  phoneNumber?: string;
  operator?: string; // Jio, Airtel, Vi, BSNL
  wifiProvider?: string; // JioFiber, Airtel Xstream, ACT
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
  isDeleted: boolean;
  deletedAt?: string;
  createdAt: string;
  updatedAt?: string;
  deviceId?: string;
}

export interface Vehicle {
  id: string;
  userId: string;
  name: string; // e.g. Honda City, Activa 6G, Royal Enfield
  type: 'car' | 'bike' | 'scooter' | 'other';
  registrationNumber?: string;
  fuelType: 'petrol' | 'diesel' | 'cng' | 'electric';
  isDeleted: boolean;
  createdAt: string;
  updatedAt?: string;
  deviceId?: string;
}

export interface FuelRecord {
  id: string;
  userId: string;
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
  isDeleted: boolean;
  createdAt: string;
  updatedAt?: string;
  deviceId?: string;
}

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurringExpense {
  id: string;
  userId: string;
  title: string;
  amountPaise: number;
  frequency: RecurrenceFrequency;
  category: string;
  subCategory?: string;
  walletId: string;
  paymentMethod: string;
  startDate: string;
  nextDueDate: string;
  lastProcessedDate?: string;
  autoProcess: boolean; // default false: requires confirmation
  isActive: boolean;
  notes?: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt?: string;
  deviceId?: string;
}

export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'RESTORE' | 'BACKUP' | 'IMPORT';

export interface AuditLog {
  id: string;
  userId: string;
  entityType:
    | 'WALLET'
    | 'TRANSACTION'
    | 'INCOME'
    | 'EXPENSE'
    | 'SAVINGS_GOAL'
    | 'SAVINGS_CONTRIBUTION'
    | 'INVESTMENT'
    | 'RECHARGE'
    | 'FUEL'
    | 'RECURRING'
    | 'USER_SETTINGS';
  entityId: string;
  action: AuditAction;
  details: string;
  previousValueJson?: string;
  newValueJson?: string;
  timestamp: string;
  updatedAt?: string;
  deviceId?: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

export interface UserSettings {
  userId: string;
  theme: ThemeMode;
  currency: CurrencyCode;
  autoLockMinutes: number; // 0 = never, 0.5 (30s), 1, 2, 5, 15, 30
  backupReminderDays: number;
  lastBackupAt?: string;
  updatedAt?: string;
  deviceId?: string;
  isDeleted?: boolean;
  quickPinHash?: string;
  useQuickPin?: boolean;
  defaultWalletId?: string;
  enableConfetti?: boolean;
  privacyByDefault?: boolean;
  hideDecimals?: boolean;
  numberFormat?: 'indian' | 'international';
  compactDensity?: boolean;
  lockOnWindowBlur?: boolean;

  // Category 1: Profile & Account
  avatarUrl?: string;
  profileEmail?: string;

  // Category 2: Appearance & Personalization
  accentColor?: string;
  fontSize?: 'small' | 'default' | 'large';
  sidebarMode?: 'expanded' | 'collapsed' | 'auto';
  animationSpeed?: 'enabled' | 'reduced' | 'disabled';
  soundEnabled?: boolean;

  // Category 3: Currency & Regional
  symbolPlacement?: 'before' | 'after';
  dateFormat?: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  firstDayOfWeek?: 'sunday' | 'monday';

  // Category 4: Dashboard Preferences
  dashboardLayout?: 'standard' | 'compact' | 'analytics';
  visibleWidgets?: string[];
  defaultFinancialPeriod?: 'this_week' | 'this_month' | 'this_year' | 'all_time';
  showFinancialInsights?: boolean;

  // Category 5: Transaction Preferences
  defaultTransactionType?: 'expense' | 'income' | 'transfer';
  defaultCategoryId?: string;
  defaultPaymentMethod?: string;
  requireTransactionConfirmation?: boolean;
  warnDuplicateTransactions?: boolean;

  // Category 6: Categories & Budgets
  monthlyBudgetPaise?: number;
  budgetWarningThreshold?: number; // e.g. 80 for 80%
  categoryBudgets?: Record<string, number>;

  // Category 7: Notifications & Reminders
  enableNotifications?: boolean;
  billReminders?: boolean;
  recurringReminders?: boolean;
  savingsGoalReminders?: boolean;
  budgetAlerts?: boolean;
  securityAlerts?: boolean;
  reminderDaysBefore?: number;

  // Category 8: Privacy & Security
  appLockEnabled?: boolean;
  biometricEnabled?: boolean;
  lockOnRestart?: boolean;

  // Category 9: Offline & Synchronization
  offlineSyncMode?: 'manual' | 'automatic';
  conflictResolution?: 'local_wins' | 'remote_wins' | 'ask';
  lastSyncTimestamp?: string;

  // Category 10: Backup & Data Management
  autoBackupEnabled?: boolean;
  backupAutoEnabled?: boolean;
  backupFrequency?: 'daily' | 'weekly' | 'monthly' | 'manual';
  backupDestination?: 'local' | 'downloads' | 'file_system';
  restoreConflictMode?: 'merge' | 'replace' | 'ask';
  defaultBackupFormat?: 'json' | 'encrypted' | 'excel';
  exportFormat?: 'xlsx' | 'json' | 'csv';
  exportDateRange?: 'all' | '30days' | '90days' | 'thisYear';
  exportIncludeAudit?: boolean;
  exportIncludeSensitive?: boolean;
  backupEncryptionDefault?: boolean;
  includeSensitiveDataInExport?: boolean;
  includeAttachmentsInBackup?: boolean;
  backupRetentionDays?: number;

  // Excel Export Preferences & Sheet Settings
  excelExportType?: 'master' | 'quicksheet' | 'custom';
  excelIncludeTotalsRow?: boolean;
  excelZebraStriping?: boolean;
  excelOmitEmptySheets?: boolean;
  excelSelectedSheets?: string[]; // Array of sheet IDs e.g. ['dashboard', 'income', 'expense', ...]

  // Phone QR Export Preferences
  qrExportScope?: 'quicksheet' | 'recent_30d' | 'full';
  qrExportIncludeTotals?: boolean;

  // QuickSheet Transaction Input Preferences
  quicksheetDefaultPaymentMethod?: string;
  quicksheetDefaultDate?: 'today' | 'yesterday';
  quicksheetQuickAmounts?: number[]; // [100, 200, 500, 1000, 2000]
  quicksheetShowCalculator?: boolean;

  // Category 11: Accessibility
  reduceMotion?: boolean;
  highContrast?: boolean;
  screenReaderOptimized?: boolean;
  largerTouchTargets?: boolean;
  largeTouchTargets?: boolean;
}

export interface FinancialSummary {
  totalCurrentSavingsPaise: number; // Available Wallets + Reserved Savings
  availableSavingsPaise: number; // Only non-archived wallet balances
  reservedSavingsPaise: number; // Locked in active savings goals
  totalInvestmentsPaise: number; // Current market value of investments
  totalProfitPaise: number; // Unrealized profit + monthly realized profit
  monthlyExpensesPaise: number; // Expenses recorded in current month
  monthlyIncomePaise: number; // Income recorded in current month
  netWorthPaise: number; // available + reserved + investments
}

// ═══════════════════════════════════════════════════════════════════════════
// End-to-End Encrypted Sync Architecture
// ═══════════════════════════════════════════════════════════════════════════

export interface PairedDevice {
  deviceId: string;
  name: string;
  pairedAt: string;
  lastSyncAt?: string;
  isCurrent?: boolean;
}

export interface SyncVault {
  vaultId: string;
  userId: string;
  syncKeyHash: string; // SHA-256 hash of pairing secret for local verification
  salt: string;        // Hex salt used for PBKDF2 derivation
  remoteUrl: string;   // Relay endpoint origin
  lastSyncCursor?: string; // Local ISO timestamp of last pushed changes
  lastPullCursor?: string; // Remote relay cursor of last pulled batch
  lastSyncedAt?: string;
  createdAt: string;
  pairedDevices?: PairedDevice[];
  revokedDeviceIds?: string[];
}

export interface SyncTombstone {
  id: string; // `${tableName}_${entityId}`
  table: string;
  entityId: string;
  userId: string;
  deletedAt: string;
  deviceId: string;
  updatedAt: string;
}

export interface ConflictLog {
  id: string;
  userId: string;
  entityType: string;
  entityId: string;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
  winner: 'local' | 'remote';
  resolvedAt: string;
  details: string;
}

export interface DecryptedChangeBatch {
  version: '1.0';
  cursor: string;
  deviceId: string;
  deviceName?: string;
  timestamp: string;
  tables: {
    wallets?: Wallet[];
    transactions?: Transaction[];
    incomeCategories?: IncomeCategory[];
    expenseCategories?: ExpenseCategory[];
    savingsGoals?: SavingsGoal[];
    savingsContributions?: SavingsContribution[];
    investments?: Investment[];
    investmentTransactions?: InvestmentTransaction[];
    rechargeRecords?: RechargeRecord[];
    vehicles?: Vehicle[];
    fuelRecords?: FuelRecord[];
    recurringExpenses?: RecurringExpense[];
    auditLogs?: AuditLog[];
    settings?: UserSettings[];
    tombstones?: SyncTombstone[];
  };
}

export interface EncryptedSyncEnvelope {
  version: '1.0';
  vaultId: string;
  iv: string; // Hex 12 bytes
  salt: string; // Hex 16 bytes
  ciphertext: string; // Hex encrypted DecryptedChangeBatch
  cursor: string; // Monotonic timestamp or counter
  deviceId: string;
  encoding?: 'json' | 'gzip+json';
  serverSeq?: number;
  createdAt: string;
}

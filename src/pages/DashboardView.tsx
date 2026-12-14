import React, { useState, useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { AddIncomeModal } from '../components/modals/AddIncomeModal';
import { AddExpenseModal } from '../components/modals/AddExpenseModal';
import { TransferModal } from '../components/modals/TransferModal';
import { InvestmentModal } from '../components/modals/InvestmentModal';
import { WalletModal } from '../components/modals/WalletModal';
import { WalletCardStack } from '../components/WalletCardStack';
import { RecoverAccountBanner } from '../components/RecoverAccountBanner';
import { Modal } from '../components/Modal';
import { AnimatedNumber, IsoIcon, type IsoTheme, useReducedMotion } from '../ui';
import { formatCurrency } from '../services/currency';
import type { NavigationTab } from '../components/Sidebar';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Plus,
  Minus,
  Target,
  PieChart,
  Sparkles,
  ChevronRight,
  BarChart3,
  Receipt,
  Calendar,
  ShieldCheck,
  SlidersHorizontal,
  Check,
  RotateCcw,
} from 'lucide-react';

interface DashboardViewProps {
  onNavigate: (tab: NavigationTab) => void;
}

export interface NetWorthComposition {
  includeWallets: boolean;
  includeInvestments: boolean;
  includeGoals: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { summary, wallets, transactions, savingsGoals, investments } = useFinance();
  const prefersReduced = useReducedMotion();

  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isInvestmentModalOpen, setIsInvestmentModalOpen] = useState(false);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [isNetWorthOptionsOpen, setIsNetWorthOptionsOpen] = useState(false);
  const [focusedWalletId, setFocusedWalletId] = useState<string | null>(null);

  // Preference for which asset categories are included in Total Net Worth
  const [netWorthConfig, setNetWorthConfig] = useState<NetWorthComposition>(() => {
    try {
      const saved = localStorage.getItem('personal_finance_networth_config');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {
      includeWallets: true,
      includeInvestments: true,
      includeGoals: true,
    };
  });

  const updateNetWorthConfig = (updates: Partial<NetWorthComposition>) => {
    setNetWorthConfig((prev) => {
      const next = { ...prev, ...updates };
      // Prevent unselecting all 3 so Net Worth always has at least one valid metric
      if (!next.includeWallets && !next.includeInvestments && !next.includeGoals) {
        return prev;
      }
      localStorage.setItem('personal_finance_networth_config', JSON.stringify(next));
      return next;
    });
  };

  const activeWallets = useMemo(
    () => wallets.filter((w) => !w.isDeleted && !w.isArchived),
    [wallets]
  );

  // Dynamically calculate Net Worth based on user's selected components
  const calculatedNetWorthPaise = useMemo(() => {
    let total = 0;
    if (netWorthConfig.includeWallets) total += summary.availableSavingsPaise;
    if (netWorthConfig.includeInvestments) total += summary.totalInvestmentsPaise;
    if (netWorthConfig.includeGoals) total += summary.reservedSavingsPaise;
    return total;
  }, [summary, netWorthConfig]);

  // Asset Allocation percentages computed relative to the selected components
  const includedTotalAssetsPaise = Math.max(1, calculatedNetWorthPaise);
  const cashPct = netWorthConfig.includeWallets
    ? Math.round((summary.availableSavingsPaise / includedTotalAssetsPaise) * 100)
    : 0;
  const investPct = netWorthConfig.includeInvestments
    ? Math.round((summary.totalInvestmentsPaise / includedTotalAssetsPaise) * 100)
    : 0;
  const goalPct = netWorthConfig.includeGoals
    ? Math.max(0, 100 - cashPct - investPct)
    : 0;

  const activeComponentsCount =
    (netWorthConfig.includeWallets ? 1 : 0) +
    (netWorthConfig.includeInvestments ? 1 : 0) +
    (netWorthConfig.includeGoals ? 1 : 0);
  const isCustomComposition = activeComponentsCount < 3;

  // Financial Performance calculations (integer paise)
  const netCashFlowPaise = summary.monthlyIncomePaise - summary.monthlyExpensesPaise;
  const savingsRate =
    summary.monthlyIncomePaise > 0
      ? Math.max(0, Math.round((netCashFlowPaise / summary.monthlyIncomePaise) * 1000) / 10)
      : 0;

  // 6-Month Cash Flow Chart Data from actual stored transactions
  const cashFlowData = useMemo(() => {
    const months: { key: string; label: string; income: number; expense: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      months.push({ key, label, income: 0, expense: 0 });
    }

    for (const tx of transactions) {
      if (tx.isDeleted || !tx.date) continue;
      const ym = tx.date.slice(0, 7);
      const bucket = months.find((m) => m.key === ym);
      if (!bucket) continue;
      if (tx.type === 'income') {
        bucket.income += Math.round(tx.amountPaise / 100);
      } else if (tx.type === 'expense' || tx.type === 'fuel' || tx.type === 'recharge') {
        bucket.expense += Math.round(tx.amountPaise / 100);
      }
    }
    return months;
  }, [transactions]);

  // Recent Transactions (latest 6 non-deleted)
  const recentTransactions = useMemo(() => {
    return [...transactions]
      .filter((t) => !t.isDeleted)
      .sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt))
      .slice(0, 6);
  }, [transactions]);

  // Data-driven Financial Insights
  const insights = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const catTotals: Record<string, number> = {};
    for (const tx of transactions) {
      if (tx.isDeleted || !tx.date?.startsWith(ym)) continue;
      if (tx.type === 'expense' || tx.type === 'fuel' || tx.type === 'recharge') {
        const cat = tx.categoryName || 'General';
        catTotals[cat] = (catTotals[cat] || 0) + tx.amountPaise;
      }
    }
    const topCategory = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];

    const activeGoals = savingsGoals.filter((g) => !g.isDeleted && g.status === 'in_progress');
    const totalTarget = activeGoals.reduce((acc, g) => acc + g.targetAmountPaise, 0);
    const totalSaved = activeGoals.reduce((acc, g) => acc + g.currentSavedPaise, 0);
    const goalProgress = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0;

    return {
      topCategory,
      activeGoalsCount: activeGoals.length,
      goalProgress,
      activeInvestmentsCount: investments.filter((i) => !i.isDeleted).length,
    };
  }, [transactions, savingsGoals, investments]);

  const getTxTheme = (type: string): { theme: IsoTheme; isPositive: boolean } => {
    if (type === 'income') return { theme: 'iso-green', isPositive: true };
    if (type === 'transfer') return { theme: 'iso-indigo', isPositive: false };
    if (type === 'investment_buy' || type === 'investment_sell')
      return { theme: 'iso-amber', isPositive: type === 'investment_sell' };
    return { theme: 'iso-red', isPositive: false };
  };

  const currentMonthName = useMemo(
    () => new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    []
  );

  return (
    <div className="space-y-4 sm:space-y-5 pb-8">
      <RecoverAccountBanner
        activeTransactionsCount={transactions.filter((t) => !t.isDeleted).length}
      />

      {/* ─── 1. Net Worth & Asset Allocation Hero (Image-2 Compact Format) ──────── */}
      <section className="card p-4 sm:p-5 relative overflow-hidden animate-fade-up">
        <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-primary-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 w-56 h-56 rounded-full bg-invest/10 blur-3xl" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-center">
          {/* Left: Total Net Worth & Action Pills */}
          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge-primary">
                  <ShieldCheck className="w-3 h-3" />
                  Total Net Worth
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                  Included ({activeComponentsCount}/3)
                </span>
                {savingsRate > 0 && (
                  <span className="badge-income">+{savingsRate}% rate</span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsNetWorthOptionsOpen(true)}
                className={`group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all active:scale-95 ${
                  isCustomComposition
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                    : 'bg-[var(--elevated)] hover:bg-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text)] border border-[var(--border-subtle)]'
                }`}
                title="Configure included assets"
              >
                <SlidersHorizontal className="w-3 h-3 text-primary group-hover:rotate-45 transition-transform" />
                <span>{isCustomComposition ? 'Custom Net Worth' : 'Net Worth: Enabled'}</span>
              </button>
            </div>

            <div className="tabular-nums text-[28px] sm:text-[34px] font-extrabold tracking-tight text-[var(--text)] leading-none">
              <AnimatedNumber paise={calculatedNetWorthPaise} />
            </div>

            {/* Compact Quick Action Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => setIsIncomeModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-income/15 text-income hover:bg-income/20 text-xs font-bold transition-all active:scale-95"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                Add Income
              </button>
              <button
                type="button"
                onClick={() => setIsExpenseModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-expense/15 text-expense hover:bg-expense/20 text-xs font-bold transition-all active:scale-95"
              >
                <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
                Add Expense
              </button>
              <button
                type="button"
                onClick={() => setIsTransferModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/15 text-primary hover:bg-primary/20 text-xs font-bold transition-all active:scale-95"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 stroke-[2.2]" />
                Transfer
              </button>
              <button
                type="button"
                onClick={() => setIsInvestmentModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-invest/15 text-invest hover:bg-invest/20 text-xs font-bold transition-all active:scale-95"
              >
                <BarChart3 className="w-3.5 h-3.5 stroke-[2.2]" />
                Add Investment
              </button>
            </div>
          </div>

          {/* Right: Asset Allocation Panel */}
          <div className="lg:col-span-5 bg-[var(--elevated)] rounded-2xl p-3.5 sm:p-4 border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--text)]">Asset Allocation</span>
              <button
                type="button"
                onClick={() => setIsNetWorthOptionsOpen(true)}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                Configure →
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
              {/* Cash & Bank */}
              <div className={`min-w-0 ${netWorthConfig.includeWallets ? '' : 'opacity-40'}`}>
                <p className="text-[10.5px] font-semibold text-[var(--text-secondary)] truncate">
                  Cash & Bank
                </p>
                <p className="text-xs sm:text-sm font-extrabold tabular-nums text-[var(--text)] mt-0.5 truncate">
                  <AnimatedNumber paise={summary.availableSavingsPaise} />
                </p>
                <p className="text-[10px] font-bold text-primary mt-0.5">
                  {netWorthConfig.includeWallets ? `${cashPct}%` : 'Off'}
                </p>
              </div>

              {/* Investments */}
              <div className={`min-w-0 ${netWorthConfig.includeInvestments ? '' : 'opacity-40'}`}>
                <p className="text-[10.5px] font-semibold text-[var(--text-secondary)] truncate">
                  Investments
                </p>
                <p className="text-xs sm:text-sm font-extrabold tabular-nums text-[var(--text)] mt-0.5 truncate">
                  <AnimatedNumber paise={summary.totalInvestmentsPaise} />
                </p>
                <p className="text-[10px] font-bold text-invest mt-0.5">
                  {netWorthConfig.includeInvestments ? `${investPct}%` : 'Off'}
                </p>
              </div>

              {/* Goals */}
              <div className={`min-w-0 ${netWorthConfig.includeGoals ? '' : 'opacity-40'}`}>
                <p className="text-[10.5px] font-semibold text-[var(--text-secondary)] truncate">
                  Goals
                </p>
                <p className="text-xs sm:text-sm font-extrabold tabular-nums text-[var(--text)] mt-0.5 truncate">
                  <AnimatedNumber paise={summary.reservedSavingsPaise} />
                </p>
                <p className="text-[10px] font-bold text-amber-500 mt-0.5">
                  {netWorthConfig.includeGoals ? `${goalPct}%` : 'Off'}
                </p>
              </div>
            </div>

            {/* Segmented Allocation Bar */}
            <div className="h-2 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden flex gap-0.5">
              {netWorthConfig.includeWallets && cashPct > 0 && (
                <div
                  className="h-full bg-primary transition-all duration-500"
                  style={{ width: `${cashPct}%` }}
                  title={`Cash & Bank: ${cashPct}%`}
                />
              )}
              {netWorthConfig.includeInvestments && investPct > 0 && (
                <div
                  className="h-full bg-invest transition-all duration-500"
                  style={{ width: `${investPct}%` }}
                  title={`Investments: ${investPct}%`}
                />
              )}
              {netWorthConfig.includeGoals && goalPct > 0 && (
                <div
                  className="h-full bg-amber-500 transition-all duration-500"
                  style={{ width: `${goalPct}%` }}
                  title={`Goals: ${goalPct}%`}
                />
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ─── 2. Compact 4-Column KPI Metrics ────────────────────────────────────── */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div
          onClick={() => onNavigate('income')}
          className="card surface-interactive p-3.5 sm:p-4 flex items-center justify-between gap-2"
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Monthly Income</p>
            <div className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--text)] truncate">
              <AnimatedNumber paise={summary.monthlyIncomePaise} />
            </div>
            <p className="text-[10.5px] font-semibold text-income truncate">{currentMonthName}</p>
          </div>
          <IsoIcon icon={ArrowDownLeft} theme="iso-green" size="sm" variant="filled" glow={true} interactive={true} />
        </div>

        <div
          onClick={() => onNavigate('expense')}
          className="card surface-interactive p-3.5 sm:p-4 flex items-center justify-between gap-2"
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Monthly Expenses</p>
            <div className="text-base sm:text-lg font-extrabold tabular-nums text-[var(--text)] truncate">
              <AnimatedNumber paise={summary.monthlyExpensesPaise} />
            </div>
            <p className="text-[10.5px] font-semibold text-expense truncate">{currentMonthName}</p>
          </div>
          <IsoIcon icon={Receipt} theme="iso-red" size="sm" variant="filled" glow={true} interactive={true} />
        </div>

        <div
          onClick={() => onNavigate('reports')}
          className="card surface-interactive p-3.5 sm:p-4 flex items-center justify-between gap-2"
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Net Cash Flow</p>
            <div className={`text-base sm:text-lg font-extrabold tabular-nums truncate ${netCashFlowPaise >= 0 ? 'text-income' : 'text-expense'}`}>
              <AnimatedNumber paise={netCashFlowPaise} />
            </div>
            <p className="text-[10.5px] font-semibold text-primary truncate">
              Savings Rate: {savingsRate}%
            </p>
          </div>
          <IsoIcon icon={PieChart} theme="iso-blue" size="sm" variant="filled" glow={true} interactive={true} />
        </div>

        <div
          onClick={() => onNavigate('investments')}
          className="card surface-interactive p-3.5 sm:p-4 flex items-center justify-between gap-2"
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Investment P&L</p>
            <div className={`text-base sm:text-lg font-extrabold tabular-nums truncate ${summary.totalProfitPaise >= 0 ? 'text-income' : 'text-expense'}`}>
              <AnimatedNumber paise={summary.totalProfitPaise} />
            </div>
            <p className="text-[10.5px] font-semibold text-[var(--text-tertiary)] truncate">
              Unrealized Return
            </p>
          </div>
          <IsoIcon icon={BarChart3} theme="iso-amber" size="sm" variant="filled" glow={true} interactive={true} />
        </div>
      </section>

      {/* ─── 3. Cash-Flow Analytics (7-Col) + Your Wallet Stack (5-Col) ─────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Cash Flow Chart */}
        <div className="lg:col-span-7 card p-4 sm:p-5 flex flex-col justify-between space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[var(--text)]">Cash-Flow Analytics</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                6-month income vs. expense comparison
              </p>
            </div>

            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] font-medium">
                <span className="w-2 h-2 rounded-full bg-primary" />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] font-medium">
                <span className="w-2 h-2 rounded-full bg-rose-400" />
                Expenses
              </span>
              <button
                onClick={() => onNavigate('reports')}
                className="font-semibold text-primary hover:underline inline-flex items-center gap-0.5"
              >
                Full Reports
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="h-52 sm:h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashFlowData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: 'var(--elevated)', opacity: 0.6 }}
                  contentStyle={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="income"
                  name="Income (₹)"
                  fill="var(--primary)"
                  radius={[7, 7, 3, 3]}
                  maxBarSize={20}
                  isAnimationActive={!prefersReduced}
                  animationDuration={650}
                  animationEasing="ease-out"
                />
                <Bar
                  dataKey="expense"
                  name="Expenses (₹)"
                  fill="#FB7185"
                  radius={[7, 7, 3, 3]}
                  maxBarSize={20}
                  isAnimationActive={!prefersReduced}
                  animationDuration={650}
                  animationEasing="ease-out"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Your Wallet Stack */}
        <div className="lg:col-span-5 card p-4 sm:p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[var(--text)]">Your Wallet Stack</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {activeWallets.length} active wallets • Tap a card to inspect
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsWalletModalOpen(true)}
                title="Add new wallet"
                aria-label="Add new wallet"
                className="w-7 h-7 rounded-full bg-[var(--elevated)] hover:bg-primary hover:text-white border border-[var(--border-subtle)] text-[var(--text-secondary)] flex items-center justify-center transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('wallets')}
                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-0.5 pl-1"
              >
                Manage
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {activeWallets.length > 0 ? (
            <div className="my-auto py-1">
              <WalletCardStack
                wallets={activeWallets}
                selectedWalletId={focusedWalletId}
                onSelectWallet={setFocusedWalletId}
                variant="compact"
                onInspectWallet={() => onNavigate('wallets')}
              />
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)] py-8 text-center">
              No active wallets found.
            </p>
          )}
        </div>
      </section>

      {/* ─── 4. Financial Insights Strip (4-Column Image-2 Format) ───────────────── */}
      <section className="card p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2.5">
          <IsoIcon icon={Sparkles} theme="iso-purple" size="xs" variant="filled" glow={true} />
          <div>
            <h3 className="text-sm font-bold text-[var(--text)]">Financial Insights</h3>
            <p className="text-[11px] text-[var(--text-secondary)]">Computed from local records</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Top Spending Category */}
          <div
            onClick={() => onNavigate('expense')}
            className="p-3.5 rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] cursor-pointer hover:border-primary/40 transition-colors flex flex-col justify-between"
          >
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
              Top Spending Category
            </p>
            {insights.topCategory ? (
              <div className="flex items-center justify-between gap-2 mt-1.5">
                <span className="text-xs sm:text-sm font-bold text-[var(--text)] truncate">
                  {insights.topCategory[0]}
                </span>
                <span className="text-xs sm:text-sm font-extrabold tabular-nums text-expense flex-shrink-0">
                  {formatCurrency(insights.topCategory[1], { showPaise: false })}
                </span>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] mt-1.5">No expenses recorded yet.</p>
            )}
          </div>

          {/* Savings Goals Progress */}
          <div
            onClick={() => onNavigate('savings_goals')}
            className="p-3.5 rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] cursor-pointer hover:border-primary/40 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] truncate">
                Savings Goals ({insights.activeGoalsCount} Active)
              </p>
              <span className="text-xs font-extrabold text-amber-500 tabular-nums">
                {insights.goalProgress}%
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--border-subtle)] mt-2.5 overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, insights.goalProgress)}%` }}
              />
            </div>
          </div>

          {/* Investment Portfolio */}
          <div
            onClick={() => onNavigate('investments')}
            className="p-3.5 rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] cursor-pointer hover:border-invest/40 transition-colors flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <BarChart3 className="w-4 h-4 text-invest flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text)] truncate">Investment Portfolio</p>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  {insights.activeInvestmentsCount} active holdings
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] flex-shrink-0" />
          </div>

          {/* Financial Calendar */}
          <div
            onClick={() => onNavigate('calendar')}
            className="p-3.5 rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] cursor-pointer hover:border-primary/40 transition-colors flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Calendar className="w-4 h-4 text-primary flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text)] truncate">Financial Calendar</p>
                <p className="text-[11px] text-[var(--text-secondary)] truncate">
                  Inspect monthly expenses
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] flex-shrink-0" />
          </div>
        </div>
      </section>

      {/* ─── 5. Compact Recent Transactions Ledger ───────────────────────────────── */}
      <section className="card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[var(--text)]">Recent Transactions</h3>
            <p className="text-[11px] text-[var(--text-secondary)]">Latest ledger activity</p>
          </div>
          <button
            onClick={() => onNavigate('search')}
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
          >
            View All
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
            {recentTransactions.map((tx) => {
              const { theme, isPositive } = getTxTheme(tx.type);
              const walletName = wallets.find((w) => w.id === tx.walletId)?.name || 'Account';
              return (
                <div
                  key={tx.id}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-[var(--elevated)] -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <IsoIcon
                      icon={isPositive ? TrendingUp : tx.type === 'transfer' ? ArrowLeftRight : TrendingDown}
                      theme={theme}
                      size="sm"
                      variant="subtle"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text)] truncate">
                        {tx.description || tx.categoryName || tx.type}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {tx.categoryName || tx.type} • {walletName} • {tx.date}
                      </p>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span
                      className={`text-sm font-extrabold tabular-nums ${
                        isPositive
                          ? 'text-income'
                          : tx.type === 'transfer'
                          ? 'text-primary'
                          : 'text-expense'
                      }`}
                    >
                      {isPositive ? '+' : tx.type === 'transfer' ? '' : '-'}
                      {formatCurrency(tx.amountPaise)}
                    </span>
                  </div>
                </div>
              );
            })}
            {recentTransactions.length === 0 && (
              <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
                No transactions yet. Click "+ Add New" to record your first transaction.
              </p>
            )}
          </div>
      </section>

      {/* ─── 5. What to Include in Total Net Worth Configuration Modal ─────────── */}
      <Modal
        isOpen={isNetWorthOptionsOpen}
        onClose={() => setIsNetWorthOptionsOpen(false)}
        title="Net Worth Composition"
        subtitle="Customize which asset categories are included in your Total Net Worth calculation"
        maxWidth="md"
      >
        <div className="space-y-4">
          {/* Live Preview Card */}
          <div className="p-4 rounded-2xl bg-[var(--elevated)] border border-[var(--border-subtle)] flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
                Recalculated Net Worth
              </p>
              <div className="text-2xl font-extrabold tabular-nums text-[var(--text)] mt-0.5">
                <AnimatedNumber paise={calculatedNetWorthPaise} />
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                isCustomComposition ? 'badge-primary' : 'badge-income'
              }`}
            >
              {isCustomComposition ? `${activeComponentsCount} of 3 Selected` : 'All Included'}
            </span>
          </div>

          {/* Interactive Toggle Option Cards */}
          <div className="space-y-2.5">
            {/* 1. Cash & Bank */}
            <div
              onClick={() => updateNetWorthConfig({ includeWallets: !netWorthConfig.includeWallets })}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                netWorthConfig.includeWallets
                  ? 'bg-[var(--surface)] border-primary/40 shadow-xs ring-1 ring-primary/20'
                  : 'bg-[var(--elevated)] border-[var(--border-subtle)] opacity-60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <IsoIcon icon={Wallet} theme="iso-indigo" size="sm" variant={netWorthConfig.includeWallets ? 'filled' : 'subtle'} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-[var(--text)]">Cash & Bank Accounts</h4>
                    <span className="text-[10px] font-bold text-primary">{cashPct}%</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    Liquid balances in bank accounts, UPI, and physical cash
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-extrabold tabular-nums text-[var(--text)]">
                  {formatCurrency(summary.availableSavingsPaise)}
                </span>
                <div
                  className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                    netWorthConfig.includeWallets ? 'bg-primary' : 'bg-slate-300 dark:bg-[#161922]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                      netWorthConfig.includeWallets ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* 2. Investments */}
            <div
              onClick={() => updateNetWorthConfig({ includeInvestments: !netWorthConfig.includeInvestments })}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                netWorthConfig.includeInvestments
                  ? 'bg-[var(--surface)] border-invest/40 shadow-xs ring-1 ring-invest/20'
                  : 'bg-[var(--elevated)] border-[var(--border-subtle)] opacity-60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <IsoIcon icon={BarChart3} theme="iso-amber" size="sm" variant={netWorthConfig.includeInvestments ? 'filled' : 'subtle'} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-[var(--text)]">Investment Portfolio</h4>
                    <span className="text-[10px] font-bold text-invest">{investPct}%</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    Current valuation of stocks, ETFs, digital gold, and mutual funds
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-extrabold tabular-nums text-[var(--text)]">
                  {formatCurrency(summary.totalInvestmentsPaise)}
                </span>
                <div
                  className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                    netWorthConfig.includeInvestments ? 'bg-invest' : 'bg-slate-300 dark:bg-[#161922]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                      netWorthConfig.includeInvestments ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* 3. Goal Reserves */}
            <div
              onClick={() => updateNetWorthConfig({ includeGoals: !netWorthConfig.includeGoals })}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                netWorthConfig.includeGoals
                  ? 'bg-[var(--surface)] border-income/40 shadow-xs ring-1 ring-income/20'
                  : 'bg-[var(--elevated)] border-[var(--border-subtle)] opacity-60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <IsoIcon icon={Target} theme="iso-pink" size="sm" variant={netWorthConfig.includeGoals ? 'filled' : 'subtle'} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-[var(--text)]">Savings Goal Reserves</h4>
                    <span className="text-[10px] font-bold text-income">{goalPct}%</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">
                    Locked savings allocated towards milestone targets
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs font-extrabold tabular-nums text-[var(--text)]">
                  {formatCurrency(summary.reservedSavingsPaise)}
                </span>
                <div
                  className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                    netWorthConfig.includeGoals ? 'bg-income' : 'bg-slate-300 dark:bg-[#161922]'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                      netWorthConfig.includeGoals ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] text-xs">
            <span className="text-[11px] font-semibold text-[var(--text-tertiary)]">Presets:</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updateNetWorthConfig({
                    includeWallets: true,
                    includeInvestments: true,
                    includeGoals: true,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-[var(--elevated)] hover:bg-[var(--border-subtle)] text-[var(--text)] text-[11px] font-semibold transition-colors flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3 text-[var(--text-tertiary)]" />
                All Assets
              </button>
              <button
                type="button"
                onClick={() =>
                  updateNetWorthConfig({
                    includeWallets: true,
                    includeInvestments: false,
                    includeGoals: false,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-[var(--elevated)] hover:bg-[var(--border-subtle)] text-[var(--text)] text-[11px] font-semibold transition-colors"
              >
                Liquid Cash Only
              </button>
              <button
                type="button"
                onClick={() =>
                  updateNetWorthConfig({
                    includeWallets: true,
                    includeInvestments: true,
                    includeGoals: false,
                  })
                }
                className="px-2.5 py-1 rounded-lg bg-[var(--elevated)] hover:bg-[var(--border-subtle)] text-[var(--text)] text-[11px] font-semibold transition-colors"
              >
                Cash + Investments
              </button>
            </div>
          </div>

          {/* Action buttons */}
          <div className="pt-3 flex justify-end">
            <button
              type="button"
              onClick={() => setIsNetWorthOptionsOpen(false)}
              className="btn-primary"
            >
              <Check className="w-4 h-4" />
              Apply & Save Preference
            </button>
          </div>
        </div>
      </Modal>

      {/* ─── 6. Action Form Modals ────────────────────────────────────────────── */}
      <AddIncomeModal isOpen={isIncomeModalOpen} onClose={() => setIsIncomeModalOpen(false)} />
      <AddExpenseModal isOpen={isExpenseModalOpen} onClose={() => setIsExpenseModalOpen(false)} />
      <TransferModal isOpen={isTransferModalOpen} onClose={() => setIsTransferModalOpen(false)} />
      <InvestmentModal isOpen={isInvestmentModalOpen} onClose={() => setIsInvestmentModalOpen(false)} />
      <WalletModal isOpen={isWalletModalOpen} onClose={() => setIsWalletModalOpen(false)} />
    </div>
  );
};
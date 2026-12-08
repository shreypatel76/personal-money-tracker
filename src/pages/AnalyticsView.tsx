import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import { useReducedMotion } from '../ui';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';


const PIE_COLORS = [
  '#6366F1',
  '#F43F5E',
  '#10B981',
  '#F59E0B',
  '#06B6D4',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6',
  '#64748B',
];

export const AnalyticsView: React.FC = () => {
  const { summary, transactions, wallets, savingsGoals, investments } = useFinance();
  const prefersReduced = useReducedMotion();

  const [dateFilter, setDateFilter] = useState<'30' | '90' | '180' | '365'>('30');

  // Compute category expense breakdown
  const categoryTotals: Record<string, number> = {};
  for (const tx of transactions) {
    if (tx.isDeleted) continue;
    if (tx.type === 'expense' || tx.type === 'fuel' || tx.type === 'recharge') {
      const cat = tx.categoryName || 'Other';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + tx.amountPaise;
    }
  }

  const expenseCategoryData = Object.entries(categoryTotals).map(([name, valuePaise]) => ({
    name,
    value: Math.round(valuePaise / 100),
  }));

  // Net Worth composition
  const netWorthCompositionData = [
    { name: 'Liquid Wallets', value: Math.round(summary.availableSavingsPaise / 100) },
    { name: 'Reserved Goals', value: Math.round(summary.reservedSavingsPaise / 100) },
    { name: 'Investments', value: Math.round(summary.totalInvestmentsPaise / 100) },
  ].filter((item) => item.value > 0);

  // Income vs Expense monthly breakdown for the last 6 months
  const monthlyDataMap: Record<string, { month: string; income: number; expense: number }> = {};
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}`;
    const monthName = d.toLocaleDateString('en-GB', { month: 'short' });
    monthlyDataMap[key] = { month: monthName, income: 0, expense: 0 };
  }

  for (const tx of transactions) {
    if (tx.isDeleted || !tx.date) continue;
    const key = tx.date.substring(0, 7);
    if (monthlyDataMap[key]) {
      if (tx.type === 'income') {
        monthlyDataMap[key].income += Math.round(tx.amountPaise / 100);
      } else if (tx.type === 'expense' || tx.type === 'fuel' || tx.type === 'recharge') {
        monthlyDataMap[key].expense += Math.round(tx.amountPaise / 100);
      }
    }
  }

  const monthlyChartData = Object.values(monthlyDataMap);

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            FINANCIAL HEALTH & WEALTH
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            Analytics & Reports
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Visual breakdown of cash inflows, outflows, allocations, and overall net worth
          </p>
        </div>

        {/* Total Net Worth Card Pill */}
        <div className="rounded-2xl p-4 bg-gradient-to-r from-brand-50 to-indigo-50 dark:from-[#0D0E14] dark:to-slate-800 border border-brand-100 dark:border-white/[0.11] flex items-center gap-4">
          <div>
            <span className="text-[10px] font-bold text-brand-600 dark:text-brand-300 uppercase tracking-wider block">
              TOTAL NET WORTH
            </span>
            <span className="text-2xl font-black text-slate-900 dark:text-white">
              {formatCurrency(summary.netWorthPaise)}
            </span>
          </div>
        </div>
      </div>

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Cash Flow: Income vs Expense Bar Chart */}
        <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Income vs Expense
              </h3>
              <p className="text-xs text-slate-400">Past 6 months comparison (in ₹)</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium">
              <span className="flex items-center gap-1.5 text-emerald-600">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Income
              </span>
              <span className="flex items-center gap-1.5 text-rose-500">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Expense
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="month" stroke="#94A3B8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94A3B8" fontSize={11} tickLine={false} />
                <Tooltip
                  formatter={(value: number) => [`₹${value.toLocaleString()}`, '']}
                  contentStyle={{
                    borderRadius: '16px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                    boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                  }}
                />
                <Bar dataKey="income" fill="#10B981" radius={[6, 6, 0, 0]} isAnimationActive={!prefersReduced} animationDuration={700} />
                <Bar dataKey="expense" fill="#F43F5E" radius={[6, 6, 0, 0]} isAnimationActive={!prefersReduced} animationDuration={700} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category-wise Expense Breakdown: Donut Chart */}
        <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Category Expenses
            </h3>
            <p className="text-xs text-slate-400">Distribution across major expense categories</p>
          </div>

          <div className="h-64 w-full flex items-center justify-center">
            {expenseCategoryData.length === 0 ? (
              <div className="text-xs text-slate-400">No expenses recorded yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expenseCategoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                    isAnimationActive={!prefersReduced}
                    animationDuration={700}
                  >
                    {expenseCategoryData.map((_, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={PIE_COLORS[index % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: number) => [`₹${val.toLocaleString()}`, 'Spent']}
                    contentStyle={{
                      borderRadius: '16px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Net Worth Breakdown Card */}
      <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Asset Allocation & Net Worth Formula
          </h3>
          <p className="text-xs text-slate-400">
            Net Worth = Available Wallet Balances + Reserved Savings + Current Investment Value
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-[#0A0B10]/85 border border-indigo-100 dark:border-white/[0.11]">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              1. Liquid Wallets
            </span>
            <span className="text-xl font-bold text-brand-600 dark:text-brand-300">
              {formatCurrency(summary.availableSavingsPaise)}
            </span>
            <span className="text-[10px] text-slate-400 block mt-1">
              Ready cash & bank balances
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-pink-50/50 dark:bg-[#0A0B10]/85 border border-pink-100 dark:border-white/[0.11]">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              2. Reserved Goals
            </span>
            <span className="text-xl font-bold text-pink-600 dark:text-pink-300">
              {formatCurrency(summary.reservedSavingsPaise)}
            </span>
            <span className="text-[10px] text-slate-400 block mt-1">
              Locked for savings goals
            </span>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-[#0A0B10]/85 border border-blue-100 dark:border-white/[0.11]">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
              3. Investments
            </span>
            <span className="text-xl font-bold text-blue-600 dark:text-blue-300">
              {formatCurrency(summary.totalInvestmentsPaise)}
            </span>
            <span className="text-[10px] text-slate-400 block mt-1">
              Stocks, Gold, Silver & ETFs
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

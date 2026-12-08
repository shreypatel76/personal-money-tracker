import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ArrowDownLeft,
  ArrowUpRight,
  Repeat,
  Target,
} from 'lucide-react';

export const CalendarView: React.FC = () => {
  const { transactions, recurringExpenses } = useFinance();

  const [currentMonthDate, setCurrentMonthDate] = useState(() => new Date());
  const [selectedDateStr, setSelectedDateStr] = useState(() => {
    return new Date().toISOString().split('T')[0];
  });

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();

  const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const monthLabel = currentMonthDate.toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });

  const prevMonth = () => {
    setCurrentMonthDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentMonthDate(new Date(year, month + 1, 1));
  };

  // Group transactions by date: YYYY-MM-DD
  const transactionsByDate: Record<string, typeof transactions> = {};
  for (const tx of transactions) {
    if (tx.isDeleted || !tx.date) continue;
    if (!transactionsByDate[tx.date]) transactionsByDate[tx.date] = [];
    transactionsByDate[tx.date].push(tx);
  }

  // Transactions on the selected date
  const dayTransactions = transactionsByDate[selectedDateStr] || [];

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-[22px] bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#FF6B4A] dark:text-[#F87171]">
            CALENDAR TIMELINE
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            Financial Calendar
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Browse day-by-day cash flow activity and upcoming payment obligations
          </p>
        </div>

        {/* Month Selector Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={prevMonth}
            className="p-2 rounded-[12px] bg-slate-50 dark:bg-[#0D0E14] hover:bg-slate-100 border border-slate-200 dark:border-white/[0.11] text-slate-600 dark:text-slate-300 transition-colors"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2.2]" />
          </button>
          <span className="text-sm font-bold text-slate-900 dark:text-white px-2 min-w-[130px] text-center">
            {monthLabel}
          </span>
          <button
            onClick={nextMonth}
            className="p-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] hover:bg-slate-100 border border-slate-200 dark:border-white/[0.11] text-slate-600 dark:text-slate-300"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Calendar Grid (2 cols on desktop) */}
        <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-6">
          {/* Day of week headers */}
          <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs text-slate-400 mb-3">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {/* Blank leading days */}
            {Array.from({ length: firstDayOfMonth }).map((_, i) => (
              <div key={`blank-${i}`} className="h-16 sm:h-20 rounded-2xl bg-transparent" />
            ))}

            {/* Actual Month Days */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateStr = `${year}-${(month + 1).toString().padStart(2, '0')}-${dayNum
                .toString()
                .padStart(2, '0')}`;
              const isSelected = selectedDateStr === dateStr;
              const dayTxs = transactionsByDate[dateStr] || [];

              const hasIncome = dayTxs.some((t) => t.type === 'income');
              const hasExpense = dayTxs.some(
                (t) => t.type === 'expense' || t.type === 'fuel' || t.type === 'recharge'
              );
              const hasGoal = dayTxs.some((t) => t.type === 'savings_allocation');

              return (
                <div
                  key={dateStr}
                  onClick={() => setSelectedDateStr(dateStr)}
                  className={`h-16 sm:h-20 p-1.5 sm:p-2 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-indigo-50/70 dark:bg-[#0D0E14] border-brand-500 shadow-md ring-2 ring-brand-500/20'
                      : 'bg-slate-50/50 dark:bg-[#0A0B10]/70 border-slate-100 dark:border-white/[0.09] hover:bg-slate-100'
                  }`}
                >
                  <span
                    className={`text-xs font-bold ${
                      isSelected
                        ? 'text-brand-600 dark:text-brand-300'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {dayNum}
                  </span>

                  {/* Indicator Dots */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {hasIncome && <span className="w-2 h-2 rounded-full bg-emerald-500" title="Income" />}
                    {hasExpense && <span className="w-2 h-2 rounded-full bg-rose-500" title="Expense" />}
                    {hasGoal && <span className="w-2 h-2 rounded-full bg-pink-500" title="Goal Allocation" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Date Timeline */}
        <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-6 space-y-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <CalendarIcon className="w-4 h-4 text-brand-600" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {selectedDateStr}
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              {dayTransactions.length} activity entries recorded on this day
            </p>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 mt-4 max-h-[360px] overflow-y-auto no-scrollbar">
              {dayTransactions.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  No financial activity recorded on this date.
                </div>
              ) : (
                dayTransactions.map((tx) => {
                  const isCredit = tx.type === 'income';

                  return (
                    <div key={tx.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white block">
                          {tx.description}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {tx.categoryName || tx.type} • {tx.paymentMethod}
                        </span>
                      </div>

                      <span
                        className={`font-bold whitespace-nowrap ${
                          isCredit ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {isCredit ? '+' : '-'}
                        {formatCurrency(tx.amountPaise)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency, rupeesToPaise } from '../services/currency';
import { IsoIcon } from '../ui';
import {
  Search as SearchIcon,
  Filter,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRightLeft,
  Calendar,
  Wallet,
  Tag,
} from 'lucide-react';

export const SearchView: React.FC = () => {
  const { transactions, wallets, savingsGoals, investments } = useFinance();

  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterWalletId, setFilterWalletId] = useState<string>('ALL');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const minPaise = minAmount ? rupeesToPaise(minAmount) : 0;
  const maxPaise = maxAmount ? rupeesToPaise(maxAmount) : Infinity;

  // Search through all transactions
  const results = transactions.filter((tx) => {
    if (tx.isDeleted) return false;

    // Filter type
    if (filterType !== 'ALL' && tx.type !== filterType) return false;

    // Filter wallet
    if (filterWalletId !== 'ALL' && tx.walletId !== filterWalletId && tx.targetWalletId !== filterWalletId) {
      return false;
    }

    // Amount range
    if (tx.amountPaise < minPaise || tx.amountPaise > maxPaise) return false;

    // Date range
    if (startDate && tx.date < startDate) return false;
    if (endDate && tx.date > endDate) return false;

    // Search query
    if (query.trim()) {
      const q = query.toLowerCase();
      const matchDesc = tx.description.toLowerCase().includes(q);
      const matchCat = tx.categoryName?.toLowerCase().includes(q);
      const matchSub = tx.subCategoryName?.toLowerCase().includes(q);
      const matchPay = tx.paymentMethod.toLowerCase().includes(q);
      const matchNotes = tx.notes?.toLowerCase().includes(q);
      if (!matchDesc && !matchCat && !matchSub && !matchPay && !matchNotes) return false;
    }

    return true;
  });

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="p-6 rounded-[22px] bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card flex items-center justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#8C52FF] dark:text-[#A78BFA]">
            GLOBAL SEARCH
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            Global Search
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Instant multi-filter search across income, expenses, wallets, investments, and goals
          </p>
        </div>
        <IsoIcon icon={SearchIcon} theme="iso-purple" size="lg" variant="filled" />
      </div>

      {/* Search Input Box */}
      <div className="p-5 sm:p-6 rounded-[22px] bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card space-y-4">
        <div className="relative">
          <SearchIcon className="w-5 h-5 text-[#8C52FF] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Type anything (e.g. 'Coffee', 'Salary', 'HP Pump', 'SBI YONO', 'Reliance')..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-12 pr-4 py-3 rounded-[14px] bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#8C52FF]"
          />
        </div>

        {/* Multi-Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 pt-2 text-xs">
          <div>
            <label className="block font-semibold text-slate-500 mb-1">Transaction Type</label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-800 dark:text-white"
            >
              <option value="ALL">All Types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
              <option value="transfer">Transfer</option>
              <option value="savings_allocation">Savings Goal Allocation</option>
              <option value="investment_buy">Investment Buy</option>
              <option value="fuel">Fuel Refill</option>
              <option value="recharge">Recharge</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-500 mb-1">Wallet / Account</label>
            <select
              value={filterWalletId}
              onChange={(e) => setFilterWalletId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-800 dark:text-white"
            >
              <option value="ALL">All Wallets</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-500 mb-1">Min Amount (₹)</label>
            <input
              type="number"
              placeholder="0"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-500 mb-1">Max Amount (₹)</label>
            <input
              type="number"
              placeholder="Any"
              value={maxAmount}
              onChange={(e) => setMaxAmount(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-800 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Matching Results ({results.length})
          </h3>
        </div>

        {results.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No matching transactions found. Try adjusting your query or filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                  <th className="pb-3 font-semibold">Type</th>
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 font-semibold">Description</th>
                  <th className="pb-3 font-semibold">Category</th>
                  <th className="pb-3 font-semibold">Wallet</th>
                  <th className="pb-3 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {results.map((tx) => {
                  const wallet = wallets.find((w) => w.id === tx.walletId);
                  const isCredit = tx.type === 'income';
                  const isDebit =
                    tx.type === 'expense' ||
                    tx.type === 'fuel' ||
                    tx.type === 'recharge' ||
                    tx.type === 'savings_allocation' ||
                    tx.type === 'investment_buy';

                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                      <td className="py-3">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-slate-100 dark:bg-[#0D0E14] text-slate-700 dark:text-slate-300">
                          {tx.type}
                        </span>
                      </td>
                      <td className="py-3 text-slate-500 whitespace-nowrap">{tx.date}</td>
                      <td className="py-3 font-bold text-slate-900 dark:text-white">
                        {tx.description}
                      </td>
                      <td className="py-3 text-slate-500">{tx.categoryName || '—'}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-300">
                        {wallet?.name || '—'}
                      </td>
                      <td
                        className={`py-3 text-right font-bold text-sm whitespace-nowrap ${
                          isCredit ? 'text-emerald-600' : isDebit ? 'text-rose-600' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {isCredit ? '+' : isDebit ? '-' : ''}
                        {formatCurrency(tx.amountPaise)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

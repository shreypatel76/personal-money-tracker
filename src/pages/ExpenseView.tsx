import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import { AddExpenseModal } from '../components/modals/AddExpenseModal';
import { ConfirmDeleteModal } from '../components/modals/ConfirmDeleteModal';
import type { Transaction } from '../types';
import {
  Plus,
  Search,
  Trash2,
  Tag,
  Wallet,
} from 'lucide-react';

export const ExpenseView: React.FC = () => {
  const { transactions, wallets, expenseCategories, softDeleteTransaction } = useFinance();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedWallet, setSelectedWallet] = useState('ALL');

  // Delete modal state
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  // Filter expenses (including fuel & recharge)
  const expenseTransactions = transactions.filter((tx) => {
    if (tx.isDeleted) return false;
    if (tx.type !== 'expense' && tx.type !== 'fuel' && tx.type !== 'recharge') return false;
    if (selectedCategory !== 'ALL' && tx.categoryName !== selectedCategory) return false;
    if (selectedWallet !== 'ALL' && tx.walletId !== selectedWallet) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.categoryName?.toLowerCase().includes(q) ||
        tx.subCategoryName?.toLowerCase().includes(q) ||
        tx.paymentMethod.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalExpensePaise = expenseTransactions.reduce((sum, tx) => sum + tx.amountPaise, 0);

  const handleDeleteConfirm = async () => {
    if (!txToDelete) return;
    await softDeleteTransaction(txToDelete.id);
    setTxToDelete(null);
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            TOTAL OUTFLOWS
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 pf-amount">
            {formatCurrency(totalExpensePaise)}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {expenseTransactions.length} expenses recorded across all categories
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-gradient-to-b from-[#FF4B4B] to-[#DC2626] hover:opacity-95 text-white text-xs font-semibold shadow-md shadow-[#DC2626]/20 transition-all"
        >
          <Plus className="w-4 h-4 stroke-[2.4]" />
          Add New Expense
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3 p-4 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by description, subcategory, or notes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
            <Tag className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              <option value="ALL">All Categories</option>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-1 sm:flex-initial">
            <Wallet className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedWallet}
              onChange={(e) => setSelectedWallet(e.target.value)}
              className="px-3 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-xs focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              <option value="ALL">All Wallets</option>
              {wallets
                .filter((w) => !w.isDeleted)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
            </select>
          </div>
        </div>
      </div>

      {/* Expenses Table */}
      <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5 sm:p-6">
        {expenseTransactions.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No expenses found for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 font-semibold">Description</th>
                  <th className="pb-3 font-semibold">Category</th>
                  <th className="pb-3 font-semibold">Subcategory</th>
                  <th className="pb-3 font-semibold">Wallet</th>
                  <th className="pb-3 font-semibold">Method</th>
                  <th className="pb-3 font-semibold text-right">Amount</th>
                  <th className="pb-3 font-semibold text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {expenseTransactions.map((tx) => {
                  const wallet = wallets.find((w) => w.id === tx.walletId);

                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                      <td className="py-3 text-slate-500 whitespace-nowrap">{tx.date}</td>
                      <td className="py-3 font-medium text-slate-900 dark:text-white">
                        {tx.description}
                        {tx.notes && (
                          <span className="block text-[11px] text-slate-400 font-normal">
                            {tx.notes}
                          </span>
                        )}
                      </td>
                      <td className="py-3">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
                          {tx.categoryName}
                        </span>
                      </td>
                      <td className="py-3 text-slate-500">{tx.subCategoryName || 'General'}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-300">
                        {wallet?.name || 'Wallet'}
                      </td>
                      <td className="py-3 text-slate-500">{tx.paymentMethod}</td>
                      <td className="py-3 text-right font-bold text-rose-600 text-sm whitespace-nowrap">
                        -{formatCurrency(tx.amountPaise)}
                      </td>
                      <td className="py-3 text-center">
                        <button
                          onClick={() => setTxToDelete(tx)}
                          title="Delete Expense Record"
                          className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AddExpenseModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      <ConfirmDeleteModal
        isOpen={!!txToDelete}
        onClose={() => setTxToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Expense Record"
        itemName={txToDelete?.description}
        itemDetails={txToDelete ? `Amount: ${formatCurrency(txToDelete.amountPaise)} on ${txToDelete.date} (will be refunded to ${wallets.find(w => w.id === txToDelete.walletId)?.name || 'wallet'})` : undefined}
      />
    </div>
  );
};

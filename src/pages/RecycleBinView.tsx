import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import { ConfirmDeleteModal } from '../components/modals/ConfirmDeleteModal';
import {
  Trash2,
  RotateCcw,
  AlertTriangle,
  Wallet,
  ArrowRightLeft,
  Target,
  BarChart3,
  Smartphone,
  FileText,
  Layers,
  Sparkles,
  ShieldAlert,
} from 'lucide-react';

export const RecycleBinView: React.FC = () => {
  const { currentUser } = useAuth();
  const userId = currentUser?.id || '';

  const {
    wallets,
    transactions,
    savingsGoals,
    investments,
    rechargeRecords,
    restoreTransaction,
    permanentDeleteTransaction,
    restoreRecord,
    permanentDeleteRecord,
    emptyRecycleBin,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<
    'all' | 'transactions' | 'wallets' | 'goals' | 'investments' | 'recharge' | 'audit'
  >('all');

  // Modal states for permanent delete
  const [confirmPermanentItem, setConfirmPermanentItem] = useState<{
    entityType: 'transaction' | 'wallet' | 'goal' | 'investment' | 'recharge' | 'audit';
    id: string;
    title: string;
    details?: string;
  } | null>(null);

  const [isConfirmEmptyOpen, setIsConfirmEmptyOpen] = useState(false);

  // Soft-deleted items from context
  const deletedTransactions = transactions.filter((t) => t.isDeleted);
  const deletedWallets = wallets.filter((w) => w.isDeleted);
  const deletedGoals = savingsGoals.filter((g) => g.isDeleted);
  const deletedInvestments = investments.filter((i) => i.isDeleted);
  const deletedRecharges = rechargeRecords.filter((r) => r.isDeleted);

  // Live query for soft-deleted audit logs
  const deletedAuditLogs =
    useLiveQuery(async () => {
      if (!userId) return [];
      return await db.auditLogs
        .where('userId')
        .equals(userId)
        .filter((l) => !!l.isDeleted)
        .toArray();
    }, [userId]) || [];

  const totalDeletedCount =
    deletedTransactions.length +
    deletedWallets.length +
    deletedGoals.length +
    deletedInvestments.length +
    deletedRecharges.length +
    deletedAuditLogs.length;

  const handleRestore = async (
    entityType: 'transaction' | 'wallet' | 'goal' | 'investment' | 'recharge' | 'audit',
    id: string
  ) => {
    if (entityType === 'transaction') {
      await restoreTransaction(id);
    } else {
      await restoreRecord(entityType, id);
    }
  };

  const handlePermanentDeleteConfirm = async () => {
    if (!confirmPermanentItem) return;
    if (confirmPermanentItem.entityType === 'transaction') {
      await permanentDeleteTransaction(confirmPermanentItem.id);
    } else {
      await permanentDeleteRecord(confirmPermanentItem.entityType, confirmPermanentItem.id);
    }
    setConfirmPermanentItem(null);
  };

  const handleEmptyRecycleBinConfirm = async () => {
    await emptyRecycleBin();
    setIsConfirmEmptyOpen(false);
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-rose-500">
            DATA RECOVERY & TRASH REPOSITORY
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            Recycle Bin
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Safely restore soft-deleted wallets, transactions, goals, investments, bills, and audit logs
          </p>
        </div>

        {totalDeletedCount > 0 && (
          <button
            onClick={() => setIsConfirmEmptyOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-[14px] bg-[#FF4B4B]/10 hover:bg-[#FF4B4B]/20 text-[#FF4B4B] text-xs font-semibold transition-all border border-[#FF4B4B]/20"
          >
            <Trash2 className="w-4 h-4 stroke-[2.2]" />
            Empty Recycle Bin
          </button>
        )}
      </div>

      {/* Tabs / Filters */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-[#0D0E14] overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('all')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'all'
              ? 'bg-white dark:bg-[#050609] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          All Deleted Items ({totalDeletedCount})
        </button>

        <button
          onClick={() => setActiveTab('transactions')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'transactions'
              ? 'bg-white dark:bg-[#050609] text-brand-600 dark:text-brand-300 shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <ArrowRightLeft className="w-3.5 h-3.5" />
          Transactions ({deletedTransactions.length})
        </button>

        <button
          onClick={() => setActiveTab('wallets')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'wallets'
              ? 'bg-white dark:bg-[#050609] text-indigo-600 dark:text-indigo-400 shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Wallet className="w-3.5 h-3.5" />
          Wallets ({deletedWallets.length})
        </button>

        <button
          onClick={() => setActiveTab('goals')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'goals'
              ? 'bg-white dark:bg-[#050609] text-pink-600 dark:text-pink-400 shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          Goals ({deletedGoals.length})
        </button>

        <button
          onClick={() => setActiveTab('investments')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'investments'
              ? 'bg-white dark:bg-[#050609] text-blue-600 dark:text-blue-400 shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          Investments ({deletedInvestments.length})
        </button>

        <button
          onClick={() => setActiveTab('recharge')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'recharge'
              ? 'bg-white dark:bg-[#050609] text-amber-600 dark:text-amber-400 shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          Bills & Recharge ({deletedRecharges.length})
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
            activeTab === 'audit'
              ? 'bg-white dark:bg-[#050609] text-slate-700 dark:text-slate-300 shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          Audit Logs ({deletedAuditLogs.length})
        </button>
      </div>

      {/* Main Content Area */}
      <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5 sm:p-6">
        {totalDeletedCount === 0 ? (
          <div className="py-20 text-center text-slate-400 text-xs space-y-2">
            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-[#0D0E14] flex items-center justify-center mx-auto text-slate-400 mb-2">
              <Trash2 className="w-6 h-6" />
            </div>
            <p className="font-semibold text-slate-700 dark:text-slate-300 text-sm">Recycle Bin is Empty</p>
            <p className="text-slate-400 max-w-sm mx-auto">
              Whenever you delete a transaction, wallet, goal, investment, bill, or audit log, it safely lands here with full recovery options.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 1. TRANSACTIONS SECTION */}
            {(activeTab === 'all' || activeTab === 'transactions') && deletedTransactions.length > 0 && (
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-brand-600" />
                  Deleted Transactions ({deletedTransactions.length})
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                        <th className="pb-2 font-semibold">Date</th>
                        <th className="pb-2 font-semibold">Description</th>
                        <th className="pb-2 font-semibold">Type / Category</th>
                        <th className="pb-2 font-semibold text-right">Amount</th>
                        <th className="pb-2 font-semibold text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {deletedTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                          <td className="py-3 text-slate-500 whitespace-nowrap">{tx.date}</td>
                          <td className="py-3 font-medium text-slate-900 dark:text-white">
                            {tx.description}
                          </td>
                          <td className="py-3">
                            <span className="capitalize px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-[#0D0E14] text-slate-600 dark:text-slate-300">
                              {tx.type} • {tx.categoryName || 'General'}
                            </span>
                          </td>
                          <td className="py-3 text-right font-bold text-slate-900 dark:text-white">
                            {formatCurrency(tx.amountPaise)}
                          </td>
                          <td className="py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => handleRestore('transaction', tx.id)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmPermanentItem({
                                    entityType: 'transaction',
                                    id: tx.id,
                                    title: tx.description,
                                    details: `Amount: ${formatCurrency(tx.amountPaise)} on ${tx.date}`,
                                  })
                                }
                                className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                                title="Permanent Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 2. WALLETS SECTION */}
            {(activeTab === 'all' || activeTab === 'wallets') && deletedWallets.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/[0.09]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-indigo-600" />
                  Deleted Wallets ({deletedWallets.length})
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                        <th className="pb-2 font-semibold">Wallet Name</th>
                        <th className="pb-2 font-semibold">Type</th>
                        <th className="pb-2 font-semibold text-right">Balance</th>
                        <th className="pb-2 font-semibold text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {deletedWallets.map((w) => (
                        <tr key={w.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                          <td className="py-3 font-bold text-slate-900 dark:text-white">{w.name}</td>
                          <td className="py-3 text-slate-400 uppercase">{w.type}</td>
                          <td className="py-3 text-right font-bold text-slate-900 dark:text-white">
                            {formatCurrency(w.currentBalancePaise)}
                          </td>
                          <td className="py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => handleRestore('wallet', w.id)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmPermanentItem({
                                    entityType: 'wallet',
                                    id: w.id,
                                    title: w.name,
                                    details: `Balance: ${formatCurrency(w.currentBalancePaise)}`,
                                  })
                                }
                                className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                                title="Permanent Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 3. GOALS SECTION */}
            {(activeTab === 'all' || activeTab === 'goals') && deletedGoals.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/[0.09]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Target className="w-4 h-4 text-pink-600" />
                  Deleted Savings Goals ({deletedGoals.length})
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                        <th className="pb-2 font-semibold">Goal Name</th>
                        <th className="pb-2 font-semibold">Target Date</th>
                        <th className="pb-2 font-semibold text-right">Target Amount</th>
                        <th className="pb-2 font-semibold text-right">Saved Amount</th>
                        <th className="pb-2 font-semibold text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {deletedGoals.map((g) => (
                        <tr key={g.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                          <td className="py-3 font-bold text-slate-900 dark:text-white">{g.name}</td>
                          <td className="py-3 text-slate-500">{g.targetDate}</td>
                          <td className="py-3 text-right font-bold text-slate-900 dark:text-white">
                            {formatCurrency(g.targetAmountPaise)}
                          </td>
                          <td className="py-3 text-right font-bold text-emerald-600">
                            {formatCurrency(g.currentSavedPaise)}
                          </td>
                          <td className="py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => handleRestore('goal', g.id)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmPermanentItem({
                                    entityType: 'goal',
                                    id: g.id,
                                    title: g.name,
                                    details: `Target: ${formatCurrency(g.targetAmountPaise)}, Saved: ${formatCurrency(g.currentSavedPaise)}`,
                                  })
                                }
                                className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                                title="Permanent Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 4. INVESTMENTS SECTION */}
            {(activeTab === 'all' || activeTab === 'investments') && deletedInvestments.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/[0.09]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-blue-600" />
                  Deleted Investments ({deletedInvestments.length})
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                        <th className="pb-2 font-semibold">Asset Name</th>
                        <th className="pb-2 font-semibold">Category</th>
                        <th className="pb-2 font-semibold text-right">Quantity</th>
                        <th className="pb-2 font-semibold text-right">Invested</th>
                        <th className="pb-2 font-semibold text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {deletedInvestments.map((inv) => (
                        <tr key={inv.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                          <td className="py-3 font-bold text-slate-900 dark:text-white">{inv.name}</td>
                          <td className="py-3 uppercase text-slate-400">{inv.category}</td>
                          <td className="py-3 text-right font-medium">{inv.quantity}</td>
                          <td className="py-3 text-right font-bold text-slate-900 dark:text-white">
                            {formatCurrency(inv.totalInvestedPaise)}
                          </td>
                          <td className="py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => handleRestore('investment', inv.id)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmPermanentItem({
                                    entityType: 'investment',
                                    id: inv.id,
                                    title: inv.name,
                                    details: `Category: ${inv.category}, Invested: ${formatCurrency(inv.totalInvestedPaise)}`,
                                  })
                                }
                                className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                                title="Permanent Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 5. RECHARGE & BILLS SECTION */}
            {(activeTab === 'all' || activeTab === 'recharge') && deletedRecharges.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/[0.09]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-amber-600" />
                  Deleted Bills & Recharge Records ({deletedRecharges.length})
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                        <th className="pb-2 font-semibold">Date</th>
                        <th className="pb-2 font-semibold">Type</th>
                        <th className="pb-2 font-semibold">Details</th>
                        <th className="pb-2 font-semibold text-right">Amount</th>
                        <th className="pb-2 font-semibold text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {deletedRecharges.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                          <td className="py-3 text-slate-500 whitespace-nowrap">{r.date}</td>
                          <td className="py-3 uppercase text-slate-400 font-medium">{r.type}</td>
                          <td className="py-3 font-medium text-slate-900 dark:text-white">
                            {r.phoneNumber || r.billerName || r.wifiProvider}
                          </td>
                          <td className="py-3 text-right font-bold text-slate-900 dark:text-white">
                            {formatCurrency(r.amountPaise)}
                          </td>
                          <td className="py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => handleRestore('recharge', r.id)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmPermanentItem({
                                    entityType: 'recharge',
                                    id: r.id,
                                    title: r.phoneNumber || r.billerName || r.wifiProvider || 'Bill Record',
                                    details: `Amount: ${formatCurrency(r.amountPaise)} on ${r.date}`,
                                  })
                                }
                                className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                                title="Permanent Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 6. AUDIT LOGS SECTION */}
            {(activeTab === 'all' || activeTab === 'audit') && deletedAuditLogs.length > 0 && (
              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/[0.09]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-500" />
                  Deleted Audit History Logs ({deletedAuditLogs.length})
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                        <th className="pb-2 font-semibold">Timestamp</th>
                        <th className="pb-2 font-semibold">Action</th>
                        <th className="pb-2 font-semibold">Entity</th>
                        <th className="pb-2 font-semibold">Details</th>
                        <th className="pb-2 font-semibold text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {deletedAuditLogs.map((l) => (
                        <tr key={l.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                          <td className="py-3 text-slate-500 whitespace-nowrap">
                            {new Date(l.timestamp).toLocaleString('en-GB')}
                          </td>
                          <td className="py-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-[#0D0E14] text-slate-600 dark:text-slate-300">
                              {l.action}
                            </span>
                          </td>
                          <td className="py-3 text-slate-400">{l.entityType}</td>
                          <td className="py-3 text-slate-800 dark:text-slate-200">{l.details}</td>
                          <td className="py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => handleRestore('audit', l.id)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-600 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Restore
                              </button>
                              <button
                                onClick={() =>
                                  setConfirmPermanentItem({
                                    entityType: 'audit',
                                    id: l.id,
                                    title: `Audit log: ${l.action} ${l.entityType}`,
                                    details: l.details,
                                  })
                                }
                                className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                                title="Permanent Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Confirmation Modal for Permanent Delete of Single Item */}
      <ConfirmDeleteModal
        isOpen={!!confirmPermanentItem}
        onClose={() => setConfirmPermanentItem(null)}
        onConfirm={handlePermanentDeleteConfirm}
        title="Permanently Delete Record"
        itemName={confirmPermanentItem?.title}
        itemDetails={`This record will be permanently purged from your device. This action CANNOT be undone! ${confirmPermanentItem?.details || ''}`}
      />

      {/* Confirmation Modal for Emptying Entire Recycle Bin */}
      <ConfirmDeleteModal
        isOpen={isConfirmEmptyOpen}
        onClose={() => setIsConfirmEmptyOpen(false)}
        onConfirm={handleEmptyRecycleBinConfirm}
        title="Empty Entire Recycle Bin?"
        itemName={`Purge all ${totalDeletedCount} deleted records`}
        itemDetails="All deleted transactions, wallets, goals, investments, bills, and logs will be permanently destroyed. This cannot be reversed."
      />
    </div>
  );
};

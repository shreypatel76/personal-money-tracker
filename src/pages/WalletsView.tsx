import React, { useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import { WalletCardStack } from '../components/WalletCardStack';
import { WalletModal } from '../components/modals/WalletModal';
import { TransferModal } from '../components/modals/TransferModal';
import { AddIncomeModal } from '../components/modals/AddIncomeModal';
import { AddExpenseModal } from '../components/modals/AddExpenseModal';
import { ConfirmDeleteModal } from '../components/modals/ConfirmDeleteModal';
import type { Wallet } from '../types';
import {
  Wallet as WalletIcon,
  Plus,
  ArrowRightLeft,
  Search,
  Archive,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle,
  Trash2,
  Trophy,
  RotateCcw,
  Sparkles,
  Pencil,
  CreditCard,
} from 'lucide-react';

export const WalletsView: React.FC = () => {
  const {
    wallets,
    transactions,
    archiveWallet,
    toggleAchieveWallet,
    softDeleteWallet,
    softDeleteTransaction,
  } = useFinance();

  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [walletTab, setWalletTab] = useState<'active' | 'achieved' | 'archived'>('active');

  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [walletToEdit, setWalletToEdit] = useState<Wallet | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);

  // Delete modal state
  const [itemToDelete, setItemToDelete] = useState<{
    type: 'wallet' | 'transaction';
    id: string;
    name: string;
    details?: string;
  } | null>(null);

  // Partition wallets into categories
  const activeWallets = wallets.filter((w) => !w.isDeleted && !w.isArchived && !w.isAchieved);
  const achievedWallets = wallets.filter((w) => !w.isDeleted && !w.isArchived && w.isAchieved);
  const archivedWallets = wallets.filter((w) => !w.isDeleted && w.isArchived);

  const displayedWallets =
    walletTab === 'active'
      ? activeWallets
      : walletTab === 'achieved'
      ? achievedWallets
      : archivedWallets;

  const currentCategoryBalancePaise = displayedWallets.reduce(
    (sum, w) => sum + w.currentBalancePaise,
    0
  );

  const inspectedWallet =
    displayedWallets.find((w) => w.id === selectedWalletId) ||
    displayedWallets[displayedWallets.length - 1] ||
    null;

  const inspectedStats = useMemo(() => {
    if (!inspectedWallet) return { receivedPaise: 0, spentPaise: 0, txCount: 0 };
    let receivedPaise = 0;
    let spentPaise = 0;
    let txCount = 0;
    for (const tx of transactions) {
      if (tx.isDeleted) continue;
      if (tx.walletId !== inspectedWallet.id && tx.targetWalletId !== inspectedWallet.id) {
        continue;
      }
      txCount++;
      if (
        tx.type === 'income' ||
        tx.type === 'savings_withdrawal' ||
        tx.type === 'investment_sell' ||
        (tx.type === 'transfer' && tx.targetWalletId === inspectedWallet.id) ||
        (tx.type === 'adjustment' && tx.amountPaise > 0)
      ) {
        receivedPaise += Math.abs(tx.amountPaise);
      } else if (
        tx.type === 'expense' ||
        tx.type === 'fuel' ||
        tx.type === 'recharge' ||
        tx.type === 'savings_allocation' ||
        tx.type === 'investment_buy' ||
        (tx.type === 'transfer' && tx.walletId === inspectedWallet.id) ||
        (tx.type === 'adjustment' && tx.amountPaise < 0)
      ) {
        spentPaise += Math.abs(tx.amountPaise);
      }
    }
    return { receivedPaise, spentPaise, txCount };
  }, [inspectedWallet, transactions]);

  const handleOpenCreateWallet = () => {
    setWalletToEdit(null);
    setIsWalletModalOpen(true);
  };

  const handleOpenEditWallet = (wallet: Wallet) => {
    setWalletToEdit(wallet);
    setIsWalletModalOpen(true);
  };

  // Filter transactions for selected wallet or all
  const filteredTransactions = transactions.filter((tx) => {
    if (tx.isDeleted) return false;
    if (selectedWalletId && tx.walletId !== selectedWalletId && tx.targetWalletId !== selectedWalletId) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.categoryName?.toLowerCase().includes(q) ||
        tx.paymentMethod.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleToggleAchieve = async (walletId: string, willAchieve: boolean) => {
    if (willAchieve) {
      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
      });
    }
    await toggleAchieveWallet(walletId, willAchieve);
  };

  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;
    if (itemToDelete.type === 'wallet') {
      await softDeleteWallet(itemToDelete.id);
      if (selectedWalletId === itemToDelete.id) {
        setSelectedWalletId(null);
      }
    } else {
      await softDeleteTransaction(itemToDelete.id);
    }
    setItemToDelete(null);
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-10 max-w-7xl mx-auto">
      {/* Top Banner: Category Total Balance */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 sm:p-5 rounded-3xl card">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
            {walletTab === 'active'
              ? 'AVAILABLE IN ACTIVE WALLETS'
              : walletTab === 'achieved'
              ? 'TOTAL IN ACHIEVED WALLETS'
              : 'TOTAL IN ARCHIVED WALLETS'}
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[var(--text)] mt-0.5 tabular-nums pf-amount">
            {formatCurrency(currentCategoryBalancePaise)}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Across {displayedWallets.length}{' '}
            {walletTab === 'active'
              ? 'active wallets & accounts'
              : walletTab === 'achieved'
              ? 'achieved target wallets'
              : 'archived wallets'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsTransferModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-[13px] bg-[#0381FE]/10 dark:bg-[#0381FE]/20 text-[#0381FE] dark:text-[#60A5FA] border border-[#0381FE]/20 text-xs font-semibold hover:bg-[#0381FE]/20 transition-colors shadow-xs"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 stroke-[2.2]" />
            Transfer Funds
          </button>

          <button
            onClick={handleOpenCreateWallet}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-[13px] bg-gradient-to-b from-[#0381FE] to-[#0055D5] hover:opacity-95 text-white text-xs font-semibold shadow-md shadow-[#0055D5]/20 transition-all"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.4]" />
            New Wallet
          </button>
        </div>
      </div>

      {/* Category Tabs: Active vs Achieved vs Archived */}
      <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[var(--elevated)] border border-[var(--border-subtle)] w-fit max-w-full overflow-x-auto no-scrollbar">
        <button
          onClick={() => {
            setWalletTab('active');
            setSelectedWalletId(null);
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            walletTab === 'active'
              ? 'bg-white dark:bg-[#050609] text-brand-600 dark:text-brand-300 shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <WalletIcon className="w-4 h-4" />
          Active Wallets ({activeWallets.length})
        </button>
        <button
          onClick={() => {
            setWalletTab('achieved');
            setSelectedWalletId(null);
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            walletTab === 'achieved'
              ? 'bg-white dark:bg-[#050609] text-emerald-600 dark:text-emerald-400 shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Trophy className="w-4 h-4 text-amber-500" />
          Achieved Wallets ({achievedWallets.length})
        </button>
        <button
          onClick={() => {
            setWalletTab('archived');
            setSelectedWalletId(null);
          }}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            walletTab === 'archived'
              ? 'bg-white dark:bg-[#050609] text-slate-700 dark:text-slate-200 shadow-sm'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <Archive className="w-4 h-4" />
          Archived ({archivedWallets.length})
        </button>
      </div>

      {/* Stacked Wallets Section + Focused Wallet Details */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {walletTab === 'active'
              ? 'ACTIVE WALLET STACK'
              : walletTab === 'achieved'
              ? 'ACHIEVED WALLET STACK'
              : 'ARCHIVED WALLET STACK'}
          </h3>
          <span className="text-xs text-slate-400 font-medium">
            {displayedWallets.length} accounts • Tap a card to focus
          </span>
        </div>

        {displayedWallets.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] p-12 text-center text-slate-400 text-xs">
            {walletTab === 'achieved'
              ? 'No wallets marked as achieved yet. You can mark any active wallet as achieved to separate it.'
              : walletTab === 'archived'
              ? 'No archived wallets.'
              : 'No active wallets found. Click "New Wallet" to create one.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
            {/* Left: Overlapping Apple-Wallet-style Stacked Cards */}
            <div className="lg:col-span-5 rounded-3xl card p-3.5 sm:p-4">
              <WalletCardStack
                wallets={displayedWallets}
                selectedWalletId={selectedWalletId}
                onSelectWallet={setSelectedWalletId}
                variant="full"
                onEditWallet={handleOpenEditWallet}
              />
            </div>

            {/* Right: Focused Wallet Inspector & Operations */}
            {inspectedWallet && (
              <div className="lg:col-span-7 space-y-3.5">
                <div className="rounded-3xl card p-4 sm:p-5 space-y-4">
                  {/* Details Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 flex items-center justify-center text-white shadow-sm flex-shrink-0"
                        style={{
                          backgroundColor: inspectedWallet.color || '#0381FE',
                          borderRadius: '24%',
                        }}
                      >
                        <CreditCard className="w-5 h-5 stroke-[2.2]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                            {inspectedWallet.name}
                          </h4>
                          {inspectedWallet.isAchieved && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300">
                              <Sparkles className="w-3 h-3 text-amber-500" /> Achieved
                            </span>
                          )}
                          {selectedWalletId === inspectedWallet.id && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-100 dark:bg-brand-950 text-brand-700 dark:text-brand-300">
                              <CheckCircle className="w-3 h-3" /> Focused & Filtered
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 uppercase font-semibold tracking-wider mt-0.5">
                          {inspectedWallet.type}
                          {inspectedWallet.accountNumberMask
                            ? ` • ${inspectedWallet.accountNumberMask}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedWalletId(
                          selectedWalletId === inspectedWallet.id ? null : inspectedWallet.id
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                        selectedWalletId === inspectedWallet.id
                          ? 'bg-[#0381FE] text-white shadow-xs'
                          : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#0D0E14] dark:hover:bg-[#161922] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {selectedWalletId === inspectedWallet.id ? 'Clear Focus' : 'Filter Ledger'}
                    </button>
                  </div>

                  {/* Balance & Cashflow Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14]/90 border border-slate-100 dark:border-white/[0.09]">
                      <span className="text-[11px] font-semibold text-slate-400 block">
                        Current Balance
                      </span>
                      <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight pf-amount">
                        {formatCurrency(inspectedWallet.currentBalancePaise)}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-100/80 dark:border-emerald-900/40">
                      <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        Total Received
                      </span>
                      <span className="text-lg font-extrabold text-emerald-700 dark:text-emerald-300 pf-amount">
                        {formatCurrency(inspectedStats.receivedPaise, { showPaise: false })}
                      </span>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-100/80 dark:border-rose-900/40">
                      <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        Total Outflow
                      </span>
                      <span className="text-lg font-extrabold text-rose-700 dark:text-rose-300 pf-amount">
                        {formatCurrency(inspectedStats.spentPaise, { showPaise: false })}
                      </span>
                    </div>
                  </div>

                  {/* Metadata + Management Actions */}
                  <div className="pt-3 border-t border-slate-100 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="pf-amount">
                        Opening:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {formatCurrency(inspectedWallet.openingBalancePaise, { showPaise: false })}
                        </strong>
                      </span>
                      <span>•</span>
                      <span>{inspectedStats.txCount} transactions</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleOpenEditWallet(inspectedWallet)}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0D0E14] dark:hover:bg-[#161922] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>

                      {inspectedWallet.isAchieved ? (
                        <button
                          type="button"
                          onClick={() => handleToggleAchieve(inspectedWallet.id, false)}
                          title="Mark as Unachieved (Restore to Active)"
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0D0E14] dark:hover:bg-[#161922] text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Unachieve
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleAchieve(inspectedWallet.id, true)}
                          title="Mark as Achieved"
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-colors"
                        >
                          <Trophy className="w-3.5 h-3.5" />
                          Achieve
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          archiveWallet(inspectedWallet.id, !inspectedWallet.isArchived)
                        }
                        title={inspectedWallet.isArchived ? 'Unarchive' : 'Archive'}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0D0E14] dark:hover:bg-[#161922] text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        {inspectedWallet.isArchived ? 'Unarchive' : 'Archive'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setItemToDelete({
                            type: 'wallet',
                            id: inspectedWallet.id,
                            name: inspectedWallet.name,
                            details: `Current Balance: ${formatCurrency(
                              inspectedWallet.currentBalancePaise
                            )}`,
                          })
                        }
                        title="Delete Wallet"
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-xs font-semibold text-rose-600 dark:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>

                {/* Quick Card Switcher Strip */}
                {displayedWallets.length > 1 && (
                  <div className="rounded-2xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] px-4 py-3 flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                      Quick Focus:
                    </span>
                    {displayedWallets.map((w) => {
                      const active = selectedWalletId === w.id;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setSelectedWalletId(active ? null : w.id)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold transition-all ${
                            active
                              ? 'bg-[#0381FE] text-white shadow-xs'
                              : 'bg-slate-100 dark:bg-[#0D0E14] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#161922]'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ backgroundColor: w.color || '#0381FE' }}
                          />
                          <span>{w.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Wallet Transaction History */}
      <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {selectedWalletId
                ? `Transactions: ${wallets.find((w) => w.id === selectedWalletId)?.name}`
                : 'All Wallet Transactions'}
            </h3>
            <p className="text-xs text-slate-400">
              Showing {filteredTransactions.length} transaction records
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search transactions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3.5 py-1.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            {selectedWalletId && (
              <button
                onClick={() => setSelectedWalletId(null)}
                className="text-xs text-brand-600 dark:text-brand-400 font-semibold px-2 py-1 hover:underline"
              >
                Clear Filter
              </button>
            )}
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            No transaction records found for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                  <th className="pb-3 font-semibold">Type</th>
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 font-semibold">Description</th>
                  <th className="pb-3 font-semibold">Category / Account</th>
                  <th className="pb-3 font-semibold text-right">Amount</th>
                  <th className="pb-3 font-semibold text-center">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredTransactions.map((tx) => {
                  const isCredit =
                    tx.type === 'income' ||
                    (tx.type === 'transfer' && tx.targetWalletId === selectedWalletId);
                  const isDebit =
                    tx.type === 'expense' ||
                    tx.type === 'fuel' ||
                    tx.type === 'recharge' ||
                    tx.type === 'savings_allocation' ||
                    tx.type === 'investment_buy' ||
                    (tx.type === 'transfer' && tx.walletId === selectedWalletId);

                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.04]">
                      <td className="py-3">
                        {isCredit ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                            <ArrowDownLeft className="w-3 h-3" /> Income
                          </span>
                        ) : isDebit ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400">
                            <ArrowUpRight className="w-3 h-3" /> Outflow
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-brand-600 dark:bg-indigo-950/40 dark:text-brand-300">
                            <ArrowRightLeft className="w-3 h-3" /> Transfer
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-slate-500 whitespace-nowrap">{tx.date}</td>
                      <td className="py-3 font-medium text-slate-800 dark:text-slate-200">
                        {tx.description}
                      </td>
                      <td className="py-3 text-slate-500">
                        {tx.categoryName || tx.paymentMethod}
                      </td>
                      <td
                        className={`py-3 text-right font-bold whitespace-nowrap ${
                          isCredit ? 'text-emerald-600' : isDebit ? 'text-rose-600' : 'text-slate-800 dark:text-white'
                        }`}
                      >
                        {isCredit ? '+' : isDebit ? '-' : ''}
                        {formatCurrency(tx.amountPaise)}
                      </td>
                      <td className="py-3 text-center">
                        <button
                          onClick={() => setItemToDelete({
                            type: 'transaction',
                            id: tx.id,
                            name: tx.description,
                            details: `${formatCurrency(tx.amountPaise)} on ${tx.date}`,
                          })}
                          title="Delete Transaction"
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

      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => {
          setIsWalletModalOpen(false);
          setWalletToEdit(null);
        }}
        walletToEdit={walletToEdit}
      />
      <TransferModal isOpen={isTransferModalOpen} onClose={() => setIsTransferModalOpen(false)} />
      <AddIncomeModal isOpen={isIncomeModalOpen} onClose={() => setIsIncomeModalOpen(false)} />
      <AddExpenseModal isOpen={isExpenseModalOpen} onClose={() => setIsExpenseModalOpen(false)} />
      <ConfirmDeleteModal
        isOpen={!!itemToDelete}
        onClose={() => setItemToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title={itemToDelete?.type === 'wallet' ? 'Delete Wallet' : 'Delete Transaction'}
        itemName={itemToDelete?.name}
        itemDetails={itemToDelete?.details}
      />
    </div>
  );
};
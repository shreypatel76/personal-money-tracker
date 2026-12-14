import React, { useState, useEffect } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency, rupeesToPaise } from '../../services/currency';
import type { SavingsGoal } from '../../types';
import { ArrowRightLeft, ShieldCheck, AlertCircle, ArrowRight } from 'lucide-react';

interface ChangeGoalWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  goal: SavingsGoal | null;
}

export const ChangeGoalWalletModal: React.FC<ChangeGoalWalletModalProps> = ({
  isOpen,
  onClose,
  goal,
}) => {
  const { wallets, savingsContributions, transferGoalAllocation } = useFinance();

  const activeWallets = wallets.filter((w) => !w.isDeleted && !w.isArchived);

  // Find contributions for this goal
  const goalContribs = savingsContributions.filter(
    (c) => c.goalId === goal?.id && !c.isDeleted
  );

  // Group allocations by wallet
  const walletAllocations: { [walletId: string]: number } = {};
  for (const c of goalContribs) {
    walletAllocations[c.walletId] = (walletAllocations[c.walletId] || 0) + c.amountPaise;
  }

  // Wallets that currently have funds allocated for this goal
  const allocatedWalletIds = Object.keys(walletAllocations).filter(
    (id) => walletAllocations[id] > 0
  );

  const [fromWalletId, setFromWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && goal) {
      setError('');
      // Default fromWallet to goal's primaryWalletId or first allocated wallet
      const initialFrom =
        goal.primaryWalletId || allocatedWalletIds[0] || (activeWallets[0]?.id ?? '');
      setFromWalletId(initialFrom);

      // Default toWallet to another wallet
      const otherWallet = activeWallets.find((w) => w.id !== initialFrom);
      setToWalletId(otherWallet?.id || '');

      // Default amount to the allocated amount from initialFrom
      const maxAllocated = walletAllocations[initialFrom] || goal.currentSavedPaise || 0;
      setTransferAmount(maxAllocated > 0 ? (maxAllocated / 100).toString() : '0');
      setNotes(`Reallocated ${goal.name} savings from ${wallets.find(w => w.id === initialFrom)?.name || 'wallet'}`);
    }
  }, [isOpen, goal?.id]);

  // When fromWalletId changes, update max amount
  const handleFromWalletChange = (newFromId: string) => {
    setFromWalletId(newFromId);
    const maxAllocated = walletAllocations[newFromId] || goal?.currentSavedPaise || 0;
    setTransferAmount(maxAllocated > 0 ? (maxAllocated / 100).toString() : '0');
    if (toWalletId === newFromId) {
      const other = activeWallets.find((w) => w.id !== newFromId);
      setToWalletId(other?.id || '');
    }
  };

  const fromWallet = wallets.find((w) => w.id === fromWalletId);
  const toWallet = wallets.find((w) => w.id === toWalletId);

  const currentlyAllocatedFromSourcePaise =
    walletAllocations[fromWalletId] || (goal?.currentSavedPaise ?? 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal) return;
    setError('');

    const trimmedTransfer = transferAmount.trim();
    if (trimmedTransfer && !/^\d+(\.\d{1,2})?$/.test(trimmedTransfer)) {
      setError('Please enter a valid non-negative transfer amount.');
      return;
    }
    const paise = trimmedTransfer ? rupeesToPaise(trimmedTransfer) : 0;
    if (paise < 0 || !Number.isFinite(paise)) {
      setError('Please enter a valid transfer amount.');
      return;
    }
    if (!fromWalletId) {
      setError('Please select the current saving wallet.');
      return;
    }
    if (!toWalletId) {
      setError('Please select the new destination wallet.');
      return;
    }
    if (fromWalletId === toWalletId) {
      setError('Source and destination wallets must be different.');
      return;
    }
    if (paise > currentlyAllocatedFromSourcePaise && currentlyAllocatedFromSourcePaise > 0) {
      setError(
        `Cannot transfer more than the allocated amount (${formatCurrency(currentlyAllocatedFromSourcePaise)})`
      );
      return;
    }
    if (toWallet && paise > toWallet.currentBalancePaise) {
      setError(
        `Insufficient available balance in new wallet "${toWallet.name}". Available: ${formatCurrency(toWallet.currentBalancePaise)}`
      );
      return;
    }

    try {
      setIsSubmitting(true);
      await transferGoalAllocation({
        goalId: goal.id,
        fromWalletId,
        toWalletId,
        amountPaise: paise,
        notes: notes.trim(),
      });
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to reallocate savings');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!goal) return null;

  const paiseToTransfer = transferAmount ? rupeesToPaise(transferAmount) : 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Change Goal Saving Wallet"
      subtitle={`Switch associated wallet and transfer reserved allocation for "${goal.name}"`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Info card */}
        <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-[#0A0B10]/85 border border-indigo-100/80 dark:border-white/[0.1] space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-600 dark:text-slate-300">Goal Target</span>
            <span className="text-slate-900 dark:text-white font-bold">
              {formatCurrency(goal.targetAmountPaise, { showPaise: false })}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-600 dark:text-slate-300">Total Saved for Goal</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-bold">
              {formatCurrency(goal.currentSavedPaise, { showPaise: false })}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-indigo-100/60 dark:border-white/[0.08]">
            💡 This transfers the reserved savings amount from your old wallet to your new wallet. The old wallet is refunded, the new wallet reserves the funds, and goal progress remains intact with zero double-counting.
          </p>
        </div>

        {/* Source and Destination Wallets */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Current Saving Wallet *
            </label>
            <select
              value={fromWalletId}
              onChange={(e) => handleFromWalletChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeWallets.map((w) => {
                const allocated = walletAllocations[w.id] || 0;
                return (
                  <option key={w.id} value={w.id}>
                    {w.name} {allocated > 0 ? `(Allocated: ${formatCurrency(allocated, { showPaise: false })})` : ''}
                  </option>
                );
              })}
            </select>
            {fromWallet && (
              <span className="text-[11px] text-slate-400 block mt-1">
                Allocated from this wallet: {formatCurrency(currentlyAllocatedFromSourcePaise, { showPaise: false })}
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              New Saving Wallet *
            </label>
            <select
              value={toWalletId}
              onChange={(e) => setToWalletId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeWallets
                .filter((w) => w.id !== fromWalletId)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} (Available: {formatCurrency(w.currentBalancePaise, { showPaise: false })})
                  </option>
                ))}
            </select>
            {toWallet && (
              <span className="text-[11px] text-slate-400 block mt-1">
                Available to reserve: {formatCurrency(toWallet.currentBalancePaise, { showPaise: false })}
              </span>
            )}
          </div>
        </div>

        {/* Amount to Reallocate */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Amount to Transfer (₹)
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
              ₹
            </span>
            <input
              type="number"
              step="any"
              min="0"
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              placeholder="0.00"
              className="w-full pl-8 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <span className="text-[10px] text-slate-400 mt-1 block">
            {currentlyAllocatedFromSourcePaise > 0
              ? `Refunds ₹${transferAmount} to ${fromWallet?.name || 'current wallet'} and reserves from ${toWallet?.name || 'new wallet'}.`
              : `Switches associated wallet to ${toWallet?.name || 'new wallet'} (no balance transfer needed).`}
          </span>
        </div>

        {/* Optional Notes */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Reason / Notes (Optional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Switched main savings wallet from XYZ to ABC"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        {/* Submit */}
        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0D0E14] dark:hover:bg-[#161922] text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !toWalletId}
            className="flex items-center gap-2 px-5 py-2 rounded-2xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-brand-500/20 transition-all"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            {isSubmitting
              ? 'Processing...'
              : paiseToTransfer > 0
              ? `Transfer ${formatCurrency(paiseToTransfer, { showPaise: false })} & Switch Wallet`
              : `Switch Saving Wallet`}
          </button>
        </div>
      </form>
    </Modal>
  );
};

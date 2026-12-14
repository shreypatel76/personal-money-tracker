import React, { useState, useEffect } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import { playTransactionSuccessSound } from '../../utils/soundEffects';

interface ContributeGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultGoalId?: string;
}

export const ContributeGoalModal: React.FC<ContributeGoalModalProps> = ({
  isOpen,
  onClose,
  defaultGoalId,
}) => {
  const { savingsGoals, wallets, contributeToGoal } = useFinance();
  const todayStr = new Date().toISOString().split('T')[0];

  const activeGoals = savingsGoals.filter((g) => !g.isDeleted && g.status === 'in_progress');
  const activeWallets = wallets.filter((w) => !w.isArchived && !w.isDeleted);

  const [goalId, setGoalId] = useState('');
  const [walletId, setWalletId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (defaultGoalId) {
        setGoalId(defaultGoalId);
      } else if (activeGoals.length > 0) {
        setGoalId(activeGoals[0].id);
      }
      if (activeWallets.length > 0) {
        setWalletId(activeWallets[0].id);
      }
      setError('');
    }
  }, [isOpen, defaultGoalId, activeGoals.length, activeWallets.length]);

  const selectedGoal = activeGoals.find((g) => g.id === goalId);
  const selectedWallet = activeWallets.find((w) => w.id === walletId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const paise = rupeesToPaise(amount);
    if (paise <= 0) {
      setError('Please enter a valid contribution amount.');
      return;
    }
    if (!goalId) {
      setError('Please select a goal to contribute to.');
      return;
    }
    if (!walletId) {
      setError('Please select a source funding wallet.');
      return;
    }
    if (selectedWallet && paise > selectedWallet.currentBalancePaise) {
      setError(
        `Insufficient wallet balance. Available in ${selectedWallet.name}: ₹${(selectedWallet.currentBalancePaise / 100).toFixed(2)}`
      );
      return;
    }

    try {
      setIsSubmitting(true);
      await contributeToGoal({
        goalId,
        walletId,
        amountPaise: paise,
        date,
        description: description || `Allocation for ${selectedGoal?.name}`,
      });

      playTransactionSuccessSound();

      setAmount('');
      setDescription('');
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to contribute to goal');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Savings to Goal"
      subtitle="Allocate funds from your wallet to reserve for this goal"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40">
            {error}
          </div>
        )}

        <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/40 text-[11px] text-indigo-700 dark:text-indigo-300">
          💡 <strong>Financial Rule:</strong> Allocating money reduces the available wallet balance
          and increases reserved savings. It is not an expense or income.
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Target Goal *
          </label>
          <select
            value={goalId}
            onChange={(e) => setGoalId(e.target.value)}
            className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            {activeGoals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} (Saved: ₹{(g.currentSavedPaise / 100).toFixed(0)} of ₹
                {(g.targetAmountPaise / 100).toFixed(0)})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              From Wallet *
            </label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeWallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} (Bal: ₹{(w.currentBalancePaise / 100).toFixed(0)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Contribution Amount (₹) *
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                ₹
              </span>
              <input
                type="number"
                step="any"
                min="1"
                required
                placeholder="2000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-7 pr-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Date *
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <input
              type="text"
              placeholder="e.g. Monthly allocation, bonus addition"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-2xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#141720] transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-5 py-2 rounded-2xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-semibold shadow-md shadow-pink-500/20 transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Allocating...' : 'Allocate to Goal'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

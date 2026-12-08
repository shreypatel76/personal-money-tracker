import React, { useState, useEffect } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import type { GoalPriority } from '../../types';

interface SavingsGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SavingsGoalModal: React.FC<SavingsGoalModalProps> = ({ isOpen, onClose }) => {
  const { addSavingsGoal, wallets } = useFinance();
  const todayStr = new Date().toISOString().split('T')[0];

  const activeWallets = wallets.filter((w) => !w.isDeleted && !w.isArchived);

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [startDate, setStartDate] = useState(todayStr);
  const [targetDate, setTargetDate] = useState('');
  const [priority, setPriority] = useState<GoalPriority>('medium');
  const [category, setCategory] = useState('Personal');
  const [description, setDescription] = useState('');
  const [walletId, setWalletId] = useState('');
  const [initialSavedAmount, setInitialSavedAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (activeWallets.length > 0 && !walletId) {
        setWalletId(activeWallets[0].id);
      }
      setError('');
    }
  }, [isOpen, activeWallets.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const targetPaise = rupeesToPaise(targetAmount);
    if (targetPaise <= 0) {
      setError('Target amount must be greater than zero.');
      return;
    }
    if (!name.trim()) {
      setError('Please provide a goal name.');
      return;
    }
    if (!targetDate) {
      setError('Please set a target completion date.');
      return;
    }

    const initialPaise = initialSavedAmount ? rupeesToPaise(initialSavedAmount) : 0;
    if (initialPaise > 0) {
      const selectedW = activeWallets.find((w) => w.id === walletId);
      if (selectedW && initialPaise > selectedW.currentBalancePaise) {
        setError(
          `Insufficient balance in ${selectedW.name}. Available: ₹${(selectedW.currentBalancePaise / 100).toFixed(2)}`
        );
        return;
      }
    }

    try {
      setIsSubmitting(true);
      await addSavingsGoal({
        name,
        targetAmountPaise: targetPaise,
        startDate,
        targetDate,
        priority,
        category,
        description,
        primaryWalletId: walletId || activeWallets[0]?.id,
        initialSavedPaise: initialPaise,
      });

      setName('');
      setTargetAmount('');
      setInitialSavedAmount('');
      setDescription('');
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to create goal');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create Savings Goal" subtitle="Set your target and timeline">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Goal Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Buy a Laptop, Emergency Fund, Home Downpayment"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        {/* Saving Wallet & Initial Allocation */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-[#0A0B10]/80 border border-indigo-100 dark:border-white/[0.11]">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Saving Wallet (Associated Account) *
            </label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-white dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeWallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} (Bal: ₹{(w.currentBalancePaise / 100).toFixed(0)})
                </option>
              ))}
            </select>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              Wallet where this goal's funds are reserved
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Initial Saved Amount (₹, optional)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">
                ₹
              </span>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0.00 (e.g. 10000)"
                value={initialSavedAmount}
                onChange={(e) => setInitialSavedAmount(e.target.value)}
                className="w-full pl-7 pr-3.5 py-2 rounded-2xl bg-white dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5 block">
              Deducts from wallet & reserves for this goal
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Target Amount (₹) *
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
                placeholder="70000"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="w-full pl-7 pr-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as GoalPriority)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Target Completion Date *
            </label>
            <input
              type="date"
              required
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Category
          </label>
          <input
            type="text"
            placeholder="e.g. Gadgets, Vacation, Vehicle, Education"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Description
          </label>
          <textarea
            rows={2}
            placeholder="Why you are saving, specs or motivations..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
          />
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
            className="px-5 py-2 rounded-2xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-brand-500/20 transition-all"
          >
            {isSubmitting ? 'Creating...' : 'Create Goal'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

import React, { useState, useEffect } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import type { RecurrenceFrequency } from '../../types';
import { playConfirmationSound } from '../../utils/soundEffects';

interface RecurringModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RecurringModal: React.FC<RecurringModalProps> = ({ isOpen, onClose }) => {
  const { wallets, expenseCategories, addRecurringExpense } = useFinance();
  const activeWallets = wallets.filter((w) => !w.isArchived && !w.isDeleted);
  const todayStr = new Date().toISOString().split('T')[0];

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [category, setCategory] = useState('UTILITIES & BILLS');
  const [subCategory, setSubCategory] = useState('Wi-Fi');
  const [walletId, setWalletId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [startDate, setStartDate] = useState(todayStr);
  const [nextDueDate, setNextDueDate] = useState(todayStr);
  const [autoProcess, setAutoProcess] = useState(false);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (activeWallets.length > 0) setWalletId(activeWallets[0].id);
      if (expenseCategories.length > 0) {
        setCategory(expenseCategories[0].name);
        if (expenseCategories[0].subcategories?.length > 0) {
          setSubCategory(expenseCategories[0].subcategories[0]);
        }
      }
      setError('');
    }
  }, [isOpen, activeWallets.length, expenseCategories]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const paise = rupeesToPaise(amount);
    if (paise <= 0) {
      setError('Amount must be greater than zero.');
      return;
    }
    if (!title.trim()) {
      setError('Please provide a title for this recurring expense.');
      return;
    }
    if (!walletId) {
      setError('Please select a payment wallet.');
      return;
    }

    try {
      setIsSubmitting(true);
      await addRecurringExpense({
        title,
        amountPaise: paise,
        frequency,
        category,
        subCategory,
        walletId,
        paymentMethod,
        startDate,
        nextDueDate,
        autoProcess,
        notes,
      });

      playConfirmationSound();

      setTitle('');
      setAmount('');
      setNotes('');
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to create recurring rule');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Recurring Expense"
      subtitle="Track monthly Wi-Fi, rent, subscriptions, and regular obligations"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Subscription / Bill Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Netflix 4K, House Rent, Gym Membership, Fiber Wi-Fi"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Amount (₹) *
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
                placeholder="649.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full pl-7 pr-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Frequency *
            </label>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly / Annual</option>
              <option value="weekly">Weekly</option>
              <option value="daily">Daily</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Next Due Date *
          </label>
          <input
            type="date"
            required
            value={nextDueDate}
            onChange={(e) => setNextDueDate(e.target.value)}
            className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              A. Source Account / Wallet *
            </label>
            <select
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeWallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} (₹{(w.currentBalancePaise / 100).toFixed(0)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              B. Payment Method / App *
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="POP UPI">POP UPI</option>
              <option value="PhonePe">PhonePe</option>
              <option value="Paytm">Paytm</option>
              <option value="Google Pay">Google Pay</option>
              <option value="UPI">Other UPI App</option>
              <option value="Cash">Cash</option>
              <option value="FamPay">FamPay</option>
              <option value="SBI YONO">SBI YONO</option>
              <option value="Debit Card">Debit Card</option>
              <option value="Credit Card">Credit Card</option>
              <option value="Net Banking">Net Banking</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        {/* Safe Confirmation requirement notice */}
        <div className="flex items-center gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-[#0A0B10]/85 border border-slate-100 dark:border-white/[0.09]">
          <input
            type="checkbox"
            id="autoProcessCheck"
            checked={autoProcess}
            onChange={(e) => setAutoProcess(e.target.checked)}
            className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500"
          />
          <label
            htmlFor="autoProcessCheck"
            className="text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none"
          >
            Allow one-click batch execution on due date (wallet is never deducted silently)
          </label>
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
            className="px-5 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-md shadow-indigo-500/20 transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Creating...' : 'Save Recurring Bill'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

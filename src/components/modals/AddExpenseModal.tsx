import React, { useState, useEffect } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import { playAmountEntrySound, playExpenseAddedSound } from '../../utils/soundEffects';

interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AddExpenseModal: React.FC<AddExpenseModalProps> = ({ isOpen, onClose }) => {
  const { wallets, expenseCategories, addExpense } = useFinance();
  const todayStr = new Date().toISOString().split('T')[0];

  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr);
  const [categoryId, setCategoryId] = useState('');
  const [subCategoryName, setSubCategoryName] = useState('');
  const [walletId, setWalletId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Auto-select initial category & wallet
  useEffect(() => {
    if (isOpen) {
      if (!walletId && wallets.length > 0) {
        setWalletId(wallets[0].id);
      }
      if (!categoryId && expenseCategories.length > 0) {
        setCategoryId(expenseCategories[0].id);
        if (expenseCategories[0].subcategories?.length > 0) {
          setSubCategoryName(expenseCategories[0].subcategories[0]);
        }
      }
      setError('');
    }
  }, [isOpen, wallets, expenseCategories, walletId, categoryId]);

  // When category changes, update subcategory to its first item
  const handleCategoryChange = (newCatId: string) => {
    setCategoryId(newCatId);
    const cat = expenseCategories.find((c) => c.id === newCatId);
    if (cat && cat.subcategories.length > 0) {
      setSubCategoryName(cat.subcategories[0]);
    } else {
      setSubCategoryName('General');
    }
  };

  const selectedCategory = expenseCategories.find((c) => c.id === categoryId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const paise = rupeesToPaise(amount);
    if (paise <= 0) {
      setError('Please enter a valid positive amount.');
      return;
    }
    if (!walletId) {
      setError('Please select a payment wallet.');
      return;
    }
    if (!description.trim()) {
      setError('Please provide a short description.');
      return;
    }

    try {
      setIsSubmitting(true);
      await addExpense({
        amountPaise: paise,
        date,
        categoryId,
        categoryName: selectedCategory?.name || 'Expense',
        subCategoryName,
        walletId,
        paymentMethod,
        description,
        notes,
      });

      playExpenseAddedSound();

      setAmount('');
      setDescription('');
      setNotes('');
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to record expense');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Expense" subtitle="Record new money spent">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Amount (₹) *
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
              ₹
            </span>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e) => {
                const next = e.target.value;
                if (next !== amount) {
                  playAmountEntrySound(next.length < amount.length ? 'operator' : 'digit', 'expense');
                }
                setAmount(next);
              }}
              className="w-full pl-8 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white font-semibold text-base focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Category *
            </label>
            <select
              value={categoryId}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Subcategory *
            </label>
            <select
              value={subCategoryName}
              onChange={(e) => setSubCategoryName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {selectedCategory?.subcategories.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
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
              {wallets
                .filter((w) => !w.isArchived && !w.isDeleted)
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} (Bal: ₹{(w.currentBalancePaise / 100).toFixed(0)})
                  </option>
                ))}
            </select>
            <span className="text-[10px] text-slate-400 mt-0.5 block">Where money comes from</span>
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
              <option value="Cheque">Cheque</option>
              <option value="Other">Other</option>
            </select>
            <span className="text-[10px] text-slate-400 mt-0.5 block">App or mode used to pay</span>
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
              Description *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Lunch at Cafe, Auto fare"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Optional Notes
          </label>
          <textarea
            rows={2}
            placeholder="Merchant name, receipt notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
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
            className="px-5 py-2 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shadow-md shadow-rose-500/20 transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Saving...' : 'Add Expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

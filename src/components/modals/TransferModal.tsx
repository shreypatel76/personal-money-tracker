import React, { useState, useEffect } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import { playTransactionSuccessSound } from '../../utils/soundEffects';

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultSourceWalletId?: string;
}

export const TransferModal: React.FC<TransferModalProps> = ({
  isOpen,
  onClose,
  defaultSourceWalletId,
}) => {
  const { wallets, transferMoney } = useFinance();
  const todayStr = new Date().toISOString().split('T')[0];

  const activeWallets = wallets.filter((w) => !w.isArchived && !w.isDeleted);

  const [fromWalletId, setFromWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr);
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (defaultSourceWalletId) {
        setFromWalletId(defaultSourceWalletId);
        const other = activeWallets.find((w) => w.id !== defaultSourceWalletId);
        if (other) setToWalletId(other.id);
      } else if (activeWallets.length >= 2) {
        setFromWalletId(activeWallets[0].id);
        setToWalletId(activeWallets[1].id);
      }
      setError('');
    }
  }, [isOpen, defaultSourceWalletId, activeWallets.length]);

  const sourceWallet = activeWallets.find((w) => w.id === fromWalletId);
  const targetWallet = activeWallets.find((w) => w.id === toWalletId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (fromWalletId === toWalletId) {
      setError('Source and Destination wallets cannot be the same.');
      return;
    }

    const paise = rupeesToPaise(amount);
    if (paise <= 0) {
      setError('Please enter a valid transfer amount.');
      return;
    }

    if (sourceWallet && paise > sourceWallet.currentBalancePaise) {
      setError(
        `Insufficient balance in ${sourceWallet.name}. Current: ₹${(sourceWallet.currentBalancePaise / 100).toFixed(2)}`
      );
      return;
    }

    try {
      setIsSubmitting(true);
      await transferMoney({
        fromWalletId,
        toWalletId,
        amountPaise: paise,
        date,
        description: description || `Transfer to ${targetWallet?.name}`,
        notes,
      });

      playTransactionSuccessSound();

      setAmount('');
      setDescription('');
      setNotes('');
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to complete transfer');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Transfer Between Wallets"
      subtitle="Move funds between your accounts without counting as income or expense"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              From Wallet (Source) *
            </label>
            <select
              value={fromWalletId}
              onChange={(e) => setFromWalletId(e.target.value)}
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
              To Wallet (Destination) *
            </label>
            <select
              value={toWalletId}
              onChange={(e) => setToWalletId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeWallets.map((w) => (
                <option key={w.id} value={w.id} disabled={w.id === fromWalletId}>
                  {w.name} (₹{(w.currentBalancePaise / 100).toFixed(0)})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Transfer Amount (₹) *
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
              onChange={(e) => setAmount(e.target.value)}
              className="w-full pl-8 pr-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white font-semibold text-base focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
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
              placeholder="e.g. Bank to UPI recharge"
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
            placeholder="Transfer notes or reference..."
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
            className="px-5 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-md shadow-indigo-500/20 transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Transferring...' : 'Transfer Funds'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

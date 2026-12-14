import React, { useEffect, useState } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import type { Wallet, WalletType } from '../../types';
import { playConfirmationSound } from '../../utils/soundEffects';

interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  walletToEdit?: Wallet | null;
}

const WALLET_COLORS = [
  '#6366F1', // Indigo
  '#00539C', // SBI Blue
  '#5F259F', // PhonePe Purple
  '#4285F4', // Google Pay Blue
  '#00BAF2', // Paytm Cyan
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#8B5CF6', // Purple
  '#64748B', // Slate
  '#18181B', // Obsidian Black
  '#BE123C', // Crimson
];

export const WalletModal: React.FC<WalletModalProps> = ({ isOpen, onClose, walletToEdit = null }) => {
  const { addWallet, updateWallet } = useFinance();
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('bank');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [color, setColor] = useState(WALLET_COLORS[0]);
  const [accountNumberMask, setAccountNumberMask] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (walletToEdit) {
      setName(walletToEdit.name);
      setType(walletToEdit.type);
      setOpeningBalance(String((walletToEdit.openingBalancePaise || 0) / 100));
      setColor(walletToEdit.color || WALLET_COLORS[0]);
      setAccountNumberMask(walletToEdit.accountNumberMask || '');
    } else {
      setName('');
      setType('bank');
      setOpeningBalance('0');
      setColor(WALLET_COLORS[0]);
      setAccountNumberMask('');
    }
  }, [isOpen, walletToEdit]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Please provide a wallet name.');
      return;
    }

    const paise = rupeesToPaise(openingBalance);

    try {
      setIsSubmitting(true);
      if (walletToEdit) {
        const delta = paise - (walletToEdit.openingBalancePaise || 0);
        await updateWallet(walletToEdit.id, {
          name: name.trim(),
          type,
          openingBalancePaise: paise,
          currentBalancePaise: walletToEdit.currentBalancePaise + delta,
          color,
          accountNumberMask: accountNumberMask.trim() || undefined,
        });
      } else {
        await addWallet({
          name,
          type,
          openingBalancePaise: paise,
          color,
          accountNumberMask: accountNumberMask.trim() || undefined,
        });
      }

      playConfirmationSound();
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || (walletToEdit ? 'Failed to update wallet' : 'Failed to create wallet'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={walletToEdit ? 'Edit Wallet / Account' : 'Add New Wallet / Account'}
      subtitle={
        walletToEdit
          ? 'Update account label, card finish, masked number, or opening balance'
          : 'Track separate bank accounts, UPI apps, cards, or cash'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Wallet / Bank Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. HDFC Bank, FamPay, Amazon Pay, Cash"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Account Type *
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as WalletType)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="bank">Bank Account</option>
              <option value="sbiyono">SBI YONO</option>
              <option value="phonepe">PhonePe</option>
              <option value="gpay">Google Pay</option>
              <option value="paytm">Paytm</option>
              <option value="fampay">FamPay</option>
              <option value="cash">Cash in Hand</option>
              <option value="wallet">Digital Wallet</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Opening Balance (₹) *
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                ₹
              </span>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="0.00"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="w-full pl-7 pr-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Account Number Mask / Label (Optional)
          </label>
          <input
            type="text"
            placeholder="e.g. •••• 9842"
            value={accountNumberMask}
            onChange={(e) => setAccountNumberMask(e.target.value)}
            className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Wallet Card Color Accent
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            {WALLET_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-7 h-7 transition-transform shadow-xs ${
                  color === c ? 'scale-125 ring-2 ring-offset-2 ring-[#0381FE]' : 'hover:scale-110'
                }`}
                style={{ backgroundColor: c, borderRadius: '24%' }}
              />
            ))}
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
            className="px-5 py-2 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-md shadow-brand-500/20 transition-all disabled:opacity-50"
          >
            {isSubmitting
              ? walletToEdit
                ? 'Saving...'
                : 'Creating...'
              : walletToEdit
              ? 'Save Changes'
              : 'Create Wallet'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

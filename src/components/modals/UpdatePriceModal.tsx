import React, { useState } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import type { Investment } from '../../types';

interface UpdatePriceModalProps {
  isOpen: boolean;
  onClose: () => void;
  investment: Investment | null;
}

export const UpdatePriceModal: React.FC<UpdatePriceModalProps> = ({
  isOpen,
  onClose,
  investment,
}) => {
  const { updateInvestmentPrice } = useFinance();
  const [newPrice, setNewPrice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (investment) {
      setNewPrice((investment.currentPricePerUnitPaise / 100).toString());
      setError('');
    }
  }, [investment]);

  if (!investment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = rupeesToPaise(newPrice);
    if (paise <= 0) {
      setError('Price per unit must be greater than zero.');
      return;
    }

    try {
      setIsSubmitting(true);
      await updateInvestmentPrice(investment.id, paise);
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to update price');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Update Market Price"
      subtitle={`Set latest offline market valuation for ${investment.name}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs font-medium border border-rose-100 dark:border-rose-900/40">
            {error}
          </div>
        )}

        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#0A0B10]/85 border border-slate-100 dark:border-white/[0.09] text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-500">Asset:</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {investment.name} ({investment.symbol || investment.category})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Holdings:</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {investment.quantity} {investment.category === 'gold' ? 'grams' : 'units'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Average Buy Price:</span>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              ₹{(investment.averageBuyPricePaise / 100).toFixed(2)}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Current Market Price Per Unit (₹) *
          </label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
              ₹
            </span>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              className="w-full pl-7 pr-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand-500"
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
            className="px-5 py-2 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Updating...' : 'Update Valuation'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

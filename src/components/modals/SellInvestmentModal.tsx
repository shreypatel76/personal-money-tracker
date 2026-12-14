import React, { useState } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import type { Investment } from '../../types';
import { playTransactionSuccessSound } from '../../utils/soundEffects';

interface SellInvestmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  investment: Investment | null;
}

export const SellInvestmentModal: React.FC<SellInvestmentModalProps> = ({
  isOpen,
  onClose,
  investment,
}) => {
  const { wallets, sellInvestment } = useFinance();
  const activeWallets = wallets.filter((w) => !w.isArchived && !w.isDeleted);

  const [quantity, setQuantity] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [charges, setCharges] = useState('0');
  const [destinationWalletId, setDestinationWalletId] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (investment) {
      setQuantity(investment.quantity.toString());
      setSellPrice((investment.currentPricePerUnitPaise / 100).toString());
      if (activeWallets.length > 0) setDestinationWalletId(activeWallets[0].id);
      setError('');
    }
  }, [investment, activeWallets.length]);

  if (!investment) return null;

  const qtyToSell = parseFloat(quantity) || 0;
  const sellPricePaise = rupeesToPaise(sellPrice);
  const chargesPaise = rupeesToPaise(charges);
  const grossProceedsPaise = Math.round(qtyToSell * sellPricePaise);
  const netProceedsPaise = grossProceedsPaise - chargesPaise;
  const costOfSoldPaise = Math.round(qtyToSell * investment.averageBuyPricePaise);
  const estimatedProfitLossPaise = netProceedsPaise - costOfSoldPaise;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (qtyToSell <= 0 || !Number.isFinite(qtyToSell) || qtyToSell > investment.quantity) {
      setError(`Sell quantity must be between 0.001 and ${investment.quantity}`);
      return;
    }
    if (sellPricePaise <= 0) {
      setError('Sell price per unit must be greater than zero.');
      return;
    }
    if (chargesPaise < 0) {
      setError('Brokerage/charges cannot be negative.');
      return;
    }
    if (netProceedsPaise < 0) {
      setError('Charges cannot exceed total gross proceeds.');
      return;
    }
    if (!destinationWalletId) {
      setError('Please select a destination wallet to receive proceeds.');
      return;
    }

    try {
      setIsSubmitting(true);
      await sellInvestment({
        investmentId: investment.id,
        quantity: qtyToSell,
        sellPricePerUnitPaise: sellPricePaise,
        chargesPaise,
        destinationWalletId,
        notes,
      });

      playTransactionSuccessSound();

      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to process sale');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Sell ${investment.name}`}
      subtitle="Book profits or liquidate partial/full holdings"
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
              Quantity to Sell (Max: {investment.quantity}) *
            </label>
            <input
              type="number"
              step="any"
              min="0.001"
              max={investment.quantity}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Selling Price Per Unit (₹) *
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
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value)}
                className="w-full pl-7 pr-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Brokerage / STT / Charges (₹)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                ₹
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={charges}
                onChange={(e) => setCharges(e.target.value)}
                className="w-full pl-7 pr-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Deposit Proceeds Into *
            </label>
            <select
              value={destinationWalletId}
              onChange={(e) => setDestinationWalletId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {activeWallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Realized Profit Preview Box */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0A0B10]/85 border border-slate-100 dark:border-white/[0.09] space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Net Credit to Wallet:</span>
            <span className="font-bold text-slate-900 dark:text-white text-sm">
              ₹{(netProceedsPaise / 100).toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Realized Profit / Loss:</span>
            <span
              className={`font-bold ${
                estimatedProfitLossPaise >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {estimatedProfitLossPaise >= 0 ? '+' : ''}₹
              {(estimatedProfitLossPaise / 100).toFixed(2)}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Notes
          </label>
          <input
            type="text"
            placeholder="Trade confirmation number or rationale..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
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
            className="px-5 py-2 rounded-2xl bg-slate-900 hover:bg-black text-white dark:bg-white dark:text-slate-900 text-xs font-semibold shadow-md transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Selling...' : 'Confirm Sale'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

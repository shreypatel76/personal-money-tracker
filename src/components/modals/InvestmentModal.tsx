import React, { useState, useEffect } from 'react';
import { Modal } from '../Modal';
import { useFinance } from '../../context/FinanceContext';
import { rupeesToPaise } from '../../services/currency';
import type { InvestmentCategory } from '../../types';
import { playTransactionSuccessSound } from '../../utils/soundEffects';

interface InvestmentModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InvestmentModal: React.FC<InvestmentModalProps> = ({ isOpen, onClose }) => {
  const { wallets, addInvestment } = useFinance();
  const activeWallets = wallets.filter((w) => !w.isArchived && !w.isDeleted);

  const [category, setCategory] = useState<InvestmentCategory>('stock');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [quantity, setQuantity] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [charges, setCharges] = useState('0');
  const [metalPurity, setMetalPurity] = useState('24K (999)');
  const [walletId, setWalletId] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (activeWallets.length > 0) setWalletId(activeWallets[0].id);
      setError('');
    }
  }, [isOpen, activeWallets.length]);

  const qtyNum = parseFloat(quantity) || 0;
  const pricePaise = rupeesToPaise(pricePerUnit);
  const chargesPaise = rupeesToPaise(charges);
  const totalCostPaise = Math.round(qtyNum * pricePaise) + chargesPaise;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Please provide an asset/stock name.');
      return;
    }
    if (qtyNum <= 0 || !Number.isFinite(qtyNum)) {
      setError('Quantity must be greater than zero.');
      return;
    }
    if (pricePaise <= 0) {
      setError('Purchase price per unit must be greater than zero.');
      return;
    }
    if (chargesPaise < 0) {
      setError('Brokerage/charges cannot be negative.');
      return;
    }
    if (!walletId) {
      setError('Please select a payment wallet.');
      return;
    }

    try {
      setIsSubmitting(true);
      await addInvestment({
        category,
        name,
        symbol: category === 'stock' ? symbol : undefined,
        quantity: qtyNum,
        buyPricePerUnitPaise: pricePaise,
        chargesPaise,
        walletId,
        metalPurity: category === 'gold' || category === 'silver' ? metalPurity : undefined,
        notes,
      });

      playTransactionSuccessSound();

      setName('');
      setSymbol('');
      setQuantity('');
      setPricePerUnit('');
      setCharges('0');
      setNotes('');
      onClose();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to add investment');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Investment Holding"
      subtitle="Track Stocks, Gold, Silver, and Mutual Funds completely offline"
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
              Asset Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as InvestmentCategory)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="stock">Stock / Equity / ETF</option>
              <option value="gold">Gold (Physical / Digital)</option>
              <option value="silver">Silver</option>
              <option value="mutual_fund">Mutual Fund / SIP</option>
              <option value="custom">Custom Investment</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Asset Name *
            </label>
            <input
              type="text"
              required
              placeholder={
                category === 'stock'
                  ? 'e.g. Reliance Industries'
                  : category === 'gold'
                  ? 'e.g. 24K Gold Coin'
                  : 'Asset Name'
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        {category === 'stock' ? (
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Ticker Symbol
            </label>
            <input
              type="text"
              placeholder="e.g. RELIANCE, TCS, NIFTYBEES"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs uppercase focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        ) : category === 'gold' || category === 'silver' ? (
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Purity / Grade
            </label>
            <select
              value={metalPurity}
              onChange={(e) => setMetalPurity(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="24K (999)">24K (999 Fine Gold / Pure)</option>
              <option value="22K (916)">22K (916 Hallmark)</option>
              <option value="18K (750)">18K (750 Gold)</option>
              <option value="999 Silver">999 Pure Silver</option>
            </select>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Quantity {category === 'gold' || category === 'silver' ? '(grams)' : '(shares)'} *
            </label>
            <input
              type="number"
              step="any"
              min="0.001"
              required
              placeholder="10"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Purchase Price Per Unit (₹) *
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
                placeholder="250.00"
                value={pricePerUnit}
                onChange={(e) => setPricePerUnit(e.target.value)}
                className="w-full pl-7 pr-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Brokerage / Taxes (₹)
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
                value={charges}
                onChange={(e) => setCharges(e.target.value)}
                className="w-full pl-7 pr-3.5 py-2 rounded-2xl bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.11] text-slate-900 dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Payment Wallet *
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
        </div>

        {/* Calculated Total Cost summary */}
        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#0A0B10]/85 border border-slate-100 dark:border-white/[0.09] flex items-center justify-between text-xs">
          <span className="text-slate-500">Total Purchase Outflow:</span>
          <span className="font-bold text-slate-900 dark:text-white text-sm">
            ₹{(totalCostPaise / 100).toFixed(2)}
          </span>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Optional Notes
          </label>
          <textarea
            rows={2}
            placeholder="Demat account, certificate ref, strategy..."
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
            className="px-5 py-2 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Recording...' : 'Add Investment'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

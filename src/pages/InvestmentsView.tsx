import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency, rupeesToPaise } from '../services/currency';
import { calculateInvestmentMetrics } from '../services/financialCalculations';
import { InvestmentModal } from '../components/modals/InvestmentModal';
import { UpdatePriceModal } from '../components/modals/UpdatePriceModal';
import { SellInvestmentModal } from '../components/modals/SellInvestmentModal';
import type { Investment } from '../types';
import {
  Plus,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Trash2,
  Pencil,
  Check,
  X,
  Sparkles,
} from 'lucide-react';

export const InvestmentsView: React.FC = () => {
  const { investments, softDeleteRecord, updateInvestmentPrice } = useFinance();

  const [activeCategory, setActiveCategory] = useState<'ALL' | 'stock' | 'gold' | 'silver' | 'mutual_fund'>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedInvestmentForPrice, setSelectedInvestmentForPrice] = useState<Investment | null>(null);
  const [selectedInvestmentForSell, setSelectedInvestmentForSell] = useState<Investment | null>(null);

  // In-line price customizing state
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [inlinePriceInput, setInlinePriceInput] = useState<string>('');
  const [savingId, setSavingId] = useState<string | null>(null);

  const startInlineEdit = (inv: Investment) => {
    setEditingPriceId(inv.id);
    setInlinePriceInput((inv.currentPricePerUnitPaise / 100).toString());
  };

  const cancelInlineEdit = () => {
    setEditingPriceId(null);
    setInlinePriceInput('');
  };

  const saveInlinePrice = async (invId: string) => {
    const paise = rupeesToPaise(inlinePriceInput);
    if (paise > 0) {
      try {
        setSavingId(invId);
        await updateInvestmentPrice(invId, paise);
      } finally {
        setSavingId(null);
        setEditingPriceId(null);
      }
    } else {
      setEditingPriceId(null);
    }
  };

  const activeHoldings = investments.filter((inv) => {
    if (inv.isDeleted) return false;
    if (activeCategory !== 'ALL' && inv.category !== activeCategory) return false;
    return true;
  });

  // Calculate totals
  let totalInvestedPaise = 0;
  let totalCurrentValPaise = 0;

  for (const inv of activeHoldings) {
    const metrics = calculateInvestmentMetrics(inv);
    totalInvestedPaise += metrics.costBasisPaise;
    totalCurrentValPaise += metrics.currentValuePaise;
  }

  const totalProfitLossPaise = totalCurrentValPaise - totalInvestedPaise;
  const overallPercentage =
    totalInvestedPaise > 0 ? (totalProfitLossPaise / totalInvestedPaise) * 100 : 0;

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Portfolio Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5">
          <span className="text-xs font-semibold text-slate-400">Total Invested</span>
          <h3 className="text-2xl font-black text-slate-900 dark:text-white mt-1 pf-amount">
            {formatCurrency(totalInvestedPaise, { showPaise: false })}
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">Cost basis across holdings</p>
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5">
          <span className="text-xs font-semibold text-slate-400">Current Valuation</span>
          <h3 className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1 pf-amount">
            {formatCurrency(totalCurrentValPaise, { showPaise: false })}
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">Mark-to-market portfolio value</p>
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5">
          <span className="text-xs font-semibold text-slate-400">Net Profit / Loss</span>
          <h3
            className={`text-2xl font-black mt-1 pf-amount ${
              totalProfitLossPaise >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {totalProfitLossPaise >= 0 ? '+' : ''}
            {formatCurrency(totalProfitLossPaise, { showPaise: false })}
          </h3>
          <p className="text-[11px] text-slate-400 mt-1">Unrealized portfolio return</p>
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5 flex flex-col justify-between">
          <span className="text-xs font-semibold text-slate-400">Overall Return (%)</span>
          <div className="flex items-center gap-1.5 mt-1">
            {overallPercentage >= 0 ? (
              <TrendingUp className="w-5 h-5 text-emerald-500" />
            ) : (
              <TrendingDown className="w-5 h-5 text-rose-500" />
            )}
            <span
              className={`text-2xl font-black ${
                overallPercentage >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {overallPercentage >= 0 ? '+' : ''}
              {overallPercentage.toFixed(2)}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Total weighted percentage</p>
        </div>
      </div>

      {/* Control Bar: Filter Tabs & Add Button */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['ALL', 'stock', 'gold', 'silver', 'mutual_fund'] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-3.5 py-1.5 rounded-[12px] text-xs font-semibold transition-all ${
                activeCategory === cat
                  ? 'bg-gradient-to-b from-[#0381FE] to-[#0055D5] text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-[#0D0E14] text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              {cat === 'ALL'
                ? 'All Holdings'
                : cat === 'stock'
                ? 'Stocks & ETFs'
                : cat === 'gold'
                ? 'Gold'
                : cat === 'silver'
                ? 'Silver'
                : 'Mutual Funds'}
            </button>
          ))}
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-gradient-to-b from-[#0381FE] to-[#0055D5] hover:opacity-95 text-white text-xs font-semibold shadow-md shadow-[#0055D5]/20 transition-all self-end sm:self-auto"
        >
          <Plus className="w-4 h-4 stroke-[2.4]" />
          Add Investment
        </button>
      </div>

      {/* Holdings Table with exact requested columns */}
      <div className="rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-3 px-1">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {activeCategory === 'stock'
                ? 'Stocks & Equity Holdings'
                : activeCategory === 'gold'
                ? 'Gold Holdings'
                : activeCategory === 'silver'
                ? 'Silver Holdings'
                : 'Investment Portfolio'}
            </h3>
            <p className="text-xs text-slate-400">
              💡 Tip: Click on any <strong>Current Price</strong> or the pencil icon to customize/update market prices directly in-line!
            </p>
          </div>
        </div>

        {activeHoldings.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No active investment holdings in this category. Click &quot;Add Investment&quot; to record one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-white/[0.09] text-slate-400">
                  <th className="pb-3.5 font-bold uppercase tracking-wider text-[11px]">Stock Name</th>
                  <th className="pb-3.5 font-bold uppercase tracking-wider text-[11px] text-right">Quantity</th>
                  <th className="pb-3.5 font-bold uppercase tracking-wider text-[11px] text-right">Buying Price</th>
                  <th className="pb-3.5 font-bold uppercase tracking-wider text-[11px] text-right">
                    Current Price <span className="text-brand-500 font-normal lowercase">(customizing)</span>
                  </th>
                  <th className="pb-3.5 font-bold uppercase tracking-wider text-[11px] text-right">Profit / Loss</th>
                  <th className="pb-3.5 font-bold uppercase tracking-wider text-[11px] text-right">How Much Profit / Loss</th>
                  <th className="pb-3.5 font-bold uppercase tracking-wider text-[11px] text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {activeHoldings.map((inv) => {
                  const m = calculateInvestmentMetrics(inv);
                  const isEditingThis = editingPriceId === inv.id;

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.04] transition-colors">
                      {/* 1. STOCK NAME */}
                      <td className="py-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 flex items-center justify-center font-bold text-xs uppercase flex-shrink-0">
                            {inv.symbol ? inv.symbol.slice(0, 2) : inv.name.slice(0, 2)}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block text-sm">
                              {inv.name}
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {inv.symbol && (
                                <span className="inline-block px-1.5 py-0.2 rounded-md bg-slate-100 dark:bg-[#0D0E14] text-slate-600 dark:text-slate-300 font-mono text-[10px] font-semibold">
                                  {inv.symbol}
                                </span>
                              )}
                              <span className="text-[10px] text-slate-400 capitalize">
                                {inv.metalPurity || inv.category}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* 2. QUANTITY */}
                      <td className="py-4 text-right">
                        <span className="font-bold text-slate-900 dark:text-white text-sm">
                          {inv.quantity}
                        </span>
                        <span className="text-[11px] text-slate-400 ml-1">
                          {inv.category === 'gold' || inv.category === 'silver' ? 'g' : 'shares'}
                        </span>
                      </td>

                      {/* 3. BUYING PRICE */}
                      <td className="py-4 text-right">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {formatCurrency(inv.averageBuyPricePaise)}
                        </span>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          Invested: {formatCurrency(inv.totalInvestedPaise, { showPaise: false })}
                        </span>
                      </td>

                      {/* 4. CURRENT PRICE (CUSTOMIZING) */}
                      <td className="py-4 text-right">
                        {isEditingThis ? (
                          <div className="flex items-center justify-end gap-1">
                            <span className="text-slate-400 font-bold text-xs">₹</span>
                            <input
                              type="number"
                              step="any"
                              min="0.01"
                              value={inlinePriceInput}
                              onChange={(e) => setInlinePriceInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveInlinePrice(inv.id);
                                if (e.key === 'Escape') cancelInlineEdit();
                              }}
                              autoFocus
                              className="w-24 px-2 py-1 rounded-xl bg-white dark:bg-[#0D0E14] border-2 border-brand-500 text-right font-bold text-xs text-slate-900 dark:text-white focus:outline-none shadow-sm"
                            />
                            <button
                              onClick={() => saveInlinePrice(inv.id)}
                              disabled={savingId === inv.id}
                              title="Save customized price"
                              className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
                            >
                              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                            <button
                              onClick={cancelInlineEdit}
                              title="Cancel"
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#0D0E14] text-slate-400 hover:text-slate-600 transition-colors"
                            >
                              <X className="w-3.5 h-3.5 stroke-[2.5]" />
                            </button>
                          </div>
                        ) : (
                          <div
                            onClick={() => startInlineEdit(inv)}
                            className="group/price inline-flex items-center justify-end gap-1.5 cursor-pointer px-2 py-1 rounded-xl hover:bg-brand-50 dark:hover:bg-[#141720] transition-colors"
                            title="Click to customize / edit current market price"
                          >
                            <div className="text-right">
                              <span className="font-extrabold text-slate-900 dark:text-white text-sm group-hover/price:text-brand-600 dark:group-hover/price:text-brand-400 transition-colors">
                                {formatCurrency(inv.currentPricePerUnitPaise)}
                              </span>
                              <span className="text-[10px] text-slate-400 block">
                                Value: {formatCurrency(m.currentValuePaise, { showPaise: false })}
                              </span>
                            </div>
                            <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-[#0D0E14] group-hover/price:bg-brand-100 group-hover/price:text-brand-600 flex items-center justify-center text-slate-400 transition-all">
                              <Pencil className="w-3 h-3" />
                            </div>
                          </div>
                        )}
                      </td>

                      {/* 5. PROFIT / LOSS (₹) */}
                      <td className="py-4 text-right whitespace-nowrap">
                        <span
                          className={`font-black text-sm block ${
                            m.isProfitable ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {m.isProfitable ? '+' : ''}
                          {formatCurrency(m.profitLossPaise)}
                        </span>
                        <span className="text-[10px] text-slate-400 block mt-0.5">
                          {m.isProfitable ? 'Profit' : 'Loss'}
                        </span>
                      </td>

                      {/* 6. HOW MUCH PROFIT / LOSS (%) */}
                      <td className="py-4 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold ${
                            m.isProfitable
                              ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/40'
                              : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-100 dark:border-rose-900/40'
                          }`}
                        >
                          {m.isProfitable ? (
                            <TrendingUp className="w-3.5 h-3.5 stroke-[2.5]" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5 stroke-[2.5]" />
                          )}
                          {m.isProfitable ? '+' : ''}
                          {m.percentage.toFixed(2)}%
                        </span>
                      </td>

                      {/* 7. ACTIONS */}
                      <td className="py-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setSelectedInvestmentForPrice(inv)}
                            title="Update price modal"
                            className="p-1.5 rounded-xl hover:bg-blue-50 text-slate-400 hover:text-blue-600 transition-colors"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setSelectedInvestmentForSell(inv)}
                            title="Sell shares/grams"
                            className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#141720] text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => softDeleteRecord('investment', inv.id)}
                            title="Move to Recycle Bin"
                            className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <InvestmentModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} />
      <UpdatePriceModal
        isOpen={!!selectedInvestmentForPrice}
        onClose={() => setSelectedInvestmentForPrice(null)}
        investment={selectedInvestmentForPrice}
      />
      <SellInvestmentModal
        isOpen={!!selectedInvestmentForSell}
        onClose={() => setSelectedInvestmentForSell(null)}
        investment={selectedInvestmentForSell}
      />
    </div>
  );
};

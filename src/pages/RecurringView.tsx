import React, { useState } from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import { RecurringModal } from '../components/modals/RecurringModal';
import {
  Repeat,
  Plus,
  Play,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Trash2,
  Power,
} from 'lucide-react';

export const RecurringView: React.FC = () => {
  const { recurringExpenses, wallets, processRecurringExpense, toggleRecurringActive, softDeleteRecord } = useFinance();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [confirmExecuteId, setConfirmExecuteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const activeRules = recurringExpenses.filter((r) => !r.isDeleted);

  const handleProcess = async (id: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    try {
      setProcessingId(id);
      await processRecurringExpense(id);
      setSuccessMsg('Payment executed safely and recorded in your transaction ledger.');
      setConfirmExecuteId(null);
    } catch (err: unknown) {
      setErrorMsg((err as Error).message || 'Failed to process recurring expense');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            AUTOMATED & SCHEDULED BILLS
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
            Recurring Expenses
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Never miss a bill. Wallets are never deducted silently without confirmation.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-gradient-to-b from-[#0381FE] to-[#0055D5] hover:opacity-95 text-white text-xs font-semibold shadow-md shadow-[#0055D5]/20 transition-all"
        >
          <Plus className="w-4 h-4 stroke-[2.4]" />
          Add Recurring Bill
        </button>
      </div>

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-900/40 text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-100 dark:border-rose-900/40 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-500 flex-shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Grid of Recurring Rules */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {activeRules.map((rule) => {
          const wallet = wallets.find((w) => w.id === rule.walletId);
          const isPendingConfirm = confirmExecuteId === rule.id;

          return (
            <div
              key={rule.id}
              className={`rounded-3xl p-6 border transition-all ${
                rule.isActive
                  ? 'bg-white dark:bg-[#050609] border-slate-100/80 dark:border-white/[0.09] shadow-soft-card'
                  : 'bg-slate-50 dark:bg-[#050609]/80 border-slate-200/60 dark:border-white/[0.09] opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-brand-600 flex items-center justify-center font-bold">
                    <Repeat className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">
                      {rule.title}
                    </h4>
                    <span className="text-[10px] text-slate-400 font-semibold uppercase">
                      {rule.frequency} • {rule.category}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => toggleRecurringActive(rule.id, !rule.isActive)}
                  title={rule.isActive ? 'Pause rule' : 'Resume rule'}
                  className={`p-1.5 rounded-xl text-xs transition-colors ${
                    rule.isActive
                      ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                      : 'bg-slate-200 dark:bg-[#0D0E14] text-slate-400'
                  }`}
                >
                  <Power className="w-4 h-4" />
                </button>
              </div>

              <div className="my-3 py-3 border-y border-slate-100 dark:border-white/[0.08] flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">Amount</span>
                  <span className="text-xl font-black text-rose-600">
                    {formatCurrency(rule.amountPaise)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 block text-[10px]">Payment Account</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {wallet?.name || 'Wallet'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  <span>Next Due: <strong>{rule.nextDueDate}</strong></span>
                </div>

                <div className="flex items-center gap-2">
                  {isPendingConfirm ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleProcess(rule.id)}
                        disabled={processingId === rule.id}
                        className="px-3 py-1 rounded-xl bg-emerald-600 text-white font-bold text-xs shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {processingId === rule.id ? 'Processing...' : 'Confirm'}
                      </button>
                      <button
                        onClick={() => setConfirmExecuteId(null)}
                        className="px-2 py-1 rounded-xl bg-slate-100 dark:bg-[#0D0E14] text-slate-500 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmExecuteId(rule.id)}
                      disabled={!rule.isActive}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-brand-600 hover:bg-indigo-100 text-xs font-semibold transition-colors disabled:opacity-40"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Execute Payment
                    </button>
                  )}

                  <button
                    onClick={() => softDeleteRecord('recurring', rule.id)}
                    className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <RecurringModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};
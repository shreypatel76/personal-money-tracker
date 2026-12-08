import React, { useState } from 'react';
import confetti from 'canvas-confetti';
import { useFinance } from '../context/FinanceContext';
import { formatCurrency } from '../services/currency';
import { ProgressRing, IsoIcon } from '../ui';
import { SavingsGoalModal } from '../components/modals/SavingsGoalModal';
import { ContributeGoalModal } from '../components/modals/ContributeGoalModal';
import { ChangeGoalWalletModal } from '../components/modals/ChangeGoalWalletModal';
import { ConfirmDeleteModal } from '../components/modals/ConfirmDeleteModal';
import type { SavingsGoal } from '../types';
import {
  Target,
  Plus,
  CheckCircle2,
  Calendar,
  Sparkles,
  Trash2,
  ArrowRightLeft,
  Wallet,
} from 'lucide-react';

export const SavingsGoalsView: React.FC = () => {
  const { savingsGoals, wallets, completeGoal, softDeleteRecord } = useFinance();

  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [selectedGoalForContribute, setSelectedGoalForContribute] = useState<string | null>(null);
  const [goalForChangeWallet, setGoalForChangeWallet] = useState<SavingsGoal | null>(null);

  // Delete modal state
  const [goalToDelete, setGoalToDelete] = useState<SavingsGoal | null>(null);

  const activeGoals = savingsGoals.filter((g) => !g.isDeleted);

  const totalTargetPaise = activeGoals.reduce((sum, g) => sum + g.targetAmountPaise, 0);
  const totalSavedPaise = activeGoals.reduce((sum, g) => sum + g.currentSavedPaise, 0);

  const handleComplete = async (goalId: string) => {
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 },
    });
    await completeGoal(goalId);
  };

  const handleDeleteConfirm = async () => {
    if (!goalToDelete) return;
    await softDeleteRecord('goal', goalToDelete.id);
    setGoalToDelete(null);
  };

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
            TOTAL RESERVED IN SAVINGS GOALS
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-pink-600 dark:text-pink-400 mt-1">
            {formatCurrency(totalSavedPaise)}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Total target: {formatCurrency(totalTargetPaise)} across {activeGoals.length} goals
          </p>
        </div>

        <button
          onClick={() => setIsGoalModalOpen(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-[14px] bg-gradient-to-b from-[#EC4899] to-[#BE185D] hover:opacity-95 text-white text-xs font-semibold shadow-md shadow-[#BE185D]/20 transition-all"
        >
          <Plus className="w-4 h-4 stroke-[2.4]" />
          Create New Goal
        </button>
      </div>

      {/* Goals Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {activeGoals.map((goal, index) => {
          const percentage = Math.min(
            100,
            goal.targetAmountPaise > 0
              ? Math.round((goal.currentSavedPaise / goal.targetAmountPaise) * 100)
              : 0
          );
          const remainingPaise = Math.max(0, goal.targetAmountPaise - goal.currentSavedPaise);
          const isDone = goal.status === 'completed' || percentage >= 100;
          const primaryWallet = wallets.find((w) => w.id === goal.primaryWalletId);

          return (
            <div
              key={goal.id}
              style={{ animationDelay: `${Math.min(index * 50, 250)}ms` }}
              className="rounded-[22px] bg-white dark:bg-[#050609] border border-slate-100/80 dark:border-white/[0.09] shadow-soft-card p-6 flex flex-col justify-between space-y-4 hover:shadow-soft-card-hover transition-all animate-fade-up"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5">
                    <IsoIcon icon={Target} theme="iso-pink" size="md" variant="filled" />
                    <div>
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">
                        {goal.name}
                      </h4>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span className="text-[10px] text-slate-400 uppercase font-semibold">
                          {goal.category || 'General'} • Priority: {goal.priority}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">•</span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-brand-600 dark:text-brand-300 text-[10px] font-bold">
                          <Wallet className="w-3 h-3" />
                          {primaryWallet ? primaryWallet.name : 'No wallet set'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <ProgressRing
                      value={percentage / 100}
                      size={42}
                      stroke={4}
                      colorClass={isDone ? 'stroke-apple-green' : 'stroke-accent'}
                    >
                      {isDone ? (
                        <svg className="w-3.5 h-3.5 text-apple-green animate-scale-in" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M20 6L9 17l-5-5" className="animate-stroke-draw" style={{ strokeDasharray: 50 }} />
                        </svg>
                      ) : (
                        <span className="text-[10px] font-bold">{percentage}%</span>
                      )}
                    </ProgressRing>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        isDone
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                          : 'bg-indigo-50 text-brand-600 dark:bg-indigo-950/40 dark:text-brand-300'
                      }`}
                    >
                      {isDone ? 'Completed' : 'In Progress'}
                    </span>
                  </div>
                </div>

                {goal.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mb-3 line-clamp-2">
                    {goal.description}
                  </p>
                )}

                {/* Progress bar */}
                <div className="space-y-1.5 my-3">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-slate-500">Progress</span>
                    <span className="text-pink-600 dark:text-pink-400">{percentage}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-[#0D0E14] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-pink-500 to-rose-500 transition-all duration-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>

                {/* Amounts Breakdown */}
                <div className="grid grid-cols-3 gap-2 py-2 border-y border-slate-100 dark:border-white/[0.08] text-[11px] sm:text-xs">
                  <div className="min-w-0">
                    <span className="text-slate-400 text-[10px] block">Target</span>
                    <span className="font-bold text-slate-900 dark:text-white pf-amount block truncate">
                      {formatCurrency(goal.targetAmountPaise, { showPaise: false })}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-slate-400 text-[10px] block">Saved</span>
                    <span className="font-bold text-emerald-600 pf-amount block truncate">
                      {formatCurrency(goal.currentSavedPaise, { showPaise: false })}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-slate-400 text-[10px] block">Remaining</span>
                    <span className="font-bold text-slate-600 dark:text-slate-300 pf-amount block truncate">
                      {formatCurrency(remainingPaise, { showPaise: false })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Target: {goal.targetDate}</span>
                </div>

                <div className="flex items-center gap-2">
                  {!isDone && (
                    <>
                      <button
                        onClick={() => setSelectedGoalForContribute(goal.id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-pink-50 text-pink-600 hover:bg-pink-100 text-xs font-semibold transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Savings
                      </button>

                      <button
                        onClick={() => setGoalForChangeWallet(goal)}
                        title="Change Saving Wallet / Transfer Allocation"
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 text-brand-600 hover:bg-indigo-100 dark:bg-[#0D0E14] dark:text-brand-300 text-xs font-semibold transition-colors"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Change Wallet</span>
                      </button>
                    </>
                  )}

                  {!isDone ? (
                    <button
                      onClick={() => handleComplete(goal.id)}
                      title="Mark as completed"
                      className="p-1.5 rounded-xl hover:bg-emerald-50 text-slate-400 hover:text-emerald-600 transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-semibold">
                      <Sparkles className="w-3.5 h-3.5" /> Goal Achieved!
                    </span>
                  )}

                  {/* Explicit Delete Button */}
                  <button
                    onClick={() => setGoalToDelete(goal)}
                    title="Delete Savings Goal"
                    className="p-1.5 rounded-xl hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <SavingsGoalModal isOpen={isGoalModalOpen} onClose={() => setIsGoalModalOpen(false)} />
      <ContributeGoalModal
        isOpen={!!selectedGoalForContribute}
        onClose={() => setSelectedGoalForContribute(null)}
        defaultGoalId={selectedGoalForContribute || undefined}
      />
      <ChangeGoalWalletModal
        isOpen={!!goalForChangeWallet}
        onClose={() => setGoalForChangeWallet(null)}
        goal={goalForChangeWallet}
      />
      <ConfirmDeleteModal
        isOpen={!!goalToDelete}
        onClose={() => setGoalToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Savings Goal"
        itemName={goalToDelete?.name}
        itemDetails={goalToDelete ? `Target: ${formatCurrency(goalToDelete.targetAmountPaise)} (Current Saved: ${formatCurrency(goalToDelete.currentSavedPaise)})` : undefined}
      />
    </div>
  );
};

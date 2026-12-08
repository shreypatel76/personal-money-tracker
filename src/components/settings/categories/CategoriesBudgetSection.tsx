import React, { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useFinance } from '../../../context/FinanceContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsSegmentedControl } from '../SettingsSegmentedControl';
import { db } from '../../../db';
import { formatCurrency, rupeesToPaise } from '../../../services/currency';
import { IsoIcon } from '../../../ui';
import {
  Tag,
  Plus,
  Trash2,
  Sliders,
  AlertCircle,
  Save,
  CheckCircle2,
  FolderPlus,
  Coins,
} from 'lucide-react';

export const CategoriesBudgetSection: React.FC = () => {
  const { currentUser, userSettings, updateSettings } = useAuth();
  const { incomeCategories, expenseCategories, addCustomCategory, summary } = useFinance();

  // Budget states
  const [budgetRupees, setBudgetRupees] = useState<string>(() => {
    return userSettings?.monthlyBudgetPaise
      ? String(Math.round(userSettings.monthlyBudgetPaise / 100))
      : '50000';
  });
  const [budgetSaved, setBudgetSaved] = useState(false);

  // New Category states
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'expense' | 'income'>('expense');
  const [newCatSubcats, setNewCatSubcats] = useState('');
  const [catMsg, setCatMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const activeExpense = expenseCategories.filter((c) => !c.isDeleted);
  const activeIncome = incomeCategories.filter((c) => !c.isDeleted);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = rupeesToPaise(budgetRupees);
    await updateSettings({ monthlyBudgetPaise: paise });
    setBudgetSaved(true);
    setTimeout(() => setBudgetSaved(false), 3000);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatMsg(null);
    if (!newCatName.trim()) {
      setCatMsg({ type: 'error', text: 'Category name cannot be empty.' });
      return;
    }

    try {
      const subs = newCatSubcats
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await addCustomCategory(newCatName.trim().toUpperCase(), newCatType, subs);
      setCatMsg({ type: 'success', text: `Category "${newCatName.trim().toUpperCase()}" created!` });
      setNewCatName('');
      setNewCatSubcats('');
    } catch (err: unknown) {
      setCatMsg({ type: 'error', text: (err as Error).message || 'Failed to create category' });
    }
  };

  const handleDeleteCategory = async (catId: string, type: 'income' | 'expense') => {
    if (type === 'income') {
      await db.incomeCategories.update(catId, { isDeleted: true });
    } else {
      await db.expenseCategories.update(catId, { isDeleted: true });
    }
  };

  // Budget utilization calculation
  const budgetPaise = userSettings?.monthlyBudgetPaise || 5000000;
  const spentPaise = summary.monthlyExpensesPaise;
  const spentPct = budgetPaise > 0 ? Math.round((spentPaise / budgetPaise) * 100) : 0;
  const threshold = userSettings?.budgetWarningThreshold || 80;
  const isNearBudget = spentPct >= threshold;

  return (
    <div className="space-y-6">
      {/* 1. Monthly Budget & Warning Threshold */}
      <SettingsSection
        title="Monthly Overall Budget"
        description="Set a target spending ceiling for monthly expenses and get warning indicators"
      >
        <div className="p-5 space-y-4">
          <form onSubmit={handleSaveBudget} className="flex flex-col sm:flex-row items-end gap-3">
            <div className="flex-1 w-full">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-1">
                Monthly Spending Limit (₹)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                value={budgetRupees}
                onChange={(e) => setBudgetRupees(e.target.value)}
                placeholder="50000"
                className="input-field text-sm font-bold"
              />
            </div>

            <button type="submit" className="btn-primary w-full sm:w-auto">
              <Save className="w-4 h-4" />
              Save Budget
            </button>
          </form>

          {budgetSaved && (
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              Monthly budget updated successfully!
            </div>
          )}

          {/* Current utilization preview */}
          <div className="p-3.5 rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-[var(--text)]">Current Month Spent: {formatCurrency(spentPaise)}</span>
              <span className={isNearBudget ? 'text-expense' : 'text-primary'}>
                {spentPct}% of {formatCurrency(budgetPaise)}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  spentPct > 100 ? 'bg-expense' : isNearBudget ? 'bg-warn' : 'bg-primary'
                }`}
                style={{ width: `${Math.min(100, spentPct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* 2. Budget Warning Threshold */}
        <SettingsRow
          icon={AlertCircle}
          iconTheme="iso-amber"
          title="Warning Alert Threshold"
          subtitle="Trigger notifications and amber visual indicators when spending exceeds this %"
          borderBottom={false}
        >
          <SettingsSegmentedControl
            options={[
              { id: '70', label: '70%' },
              { id: '80', label: '80%' },
              { id: '90', label: '90%' },
              { id: '95', label: '95%' },
            ]}
            value={String(userSettings?.budgetWarningThreshold || '80')}
            onChange={(val) => updateSettings({ budgetWarningThreshold: parseInt(val, 10) })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* 2. Create Custom Category Form */}
      <SettingsSection
        title="Create New Category"
        description="Add specialized classifications tailored to your financial lifestyle"
      >
        <form onSubmit={handleCreateCategory} className="p-5 space-y-4">
          {catMsg && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                catMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-400'
              }`}
            >
              {catMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-500" />
              )}
              <span>{catMsg.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-1">
                Category Type
              </label>
              <SettingsSegmentedControl
                options={[
                  { id: 'expense', label: 'Expense' },
                  { id: 'income', label: 'Income' },
                ]}
                value={newCatType}
                onChange={(val) => setNewCatType(val as 'expense' | 'income')}
              />
            </div>

            <div className="sm:col-span-8">
              <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-1">
                Category Name *
              </label>
              <input
                type="text"
                required
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="e.g. SUBSCRIPTIONS, FITNESS"
                className="input-field uppercase"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] block mb-1">
              Subcategories (Comma-separated)
            </label>
            <input
              type="text"
              value={newCatSubcats}
              onChange={(e) => setNewCatSubcats(e.target.value)}
              placeholder="e.g. Netflix, Spotify, Gym, Protein"
              className="input-field"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button type="submit" className="btn-primary">
              <FolderPlus className="w-4 h-4" />
              Add Category
            </button>
          </div>
        </form>
      </SettingsSection>

      {/* 3. Existing Expense Categories */}
      <SettingsSection
        title={`Expense Categories (${activeExpense.length})`}
        description="Active outgoing categories and their subcategory breakdowns"
      >
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto thin-scrollbar">
          {activeExpense.map((cat) => (
            <div
              key={cat.id}
              className="p-3 rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text)] truncate">{cat.name}</p>
                <p className="text-[10px] text-[var(--text-secondary)] truncate">
                  {cat.subcategories?.length ? cat.subcategories.join(', ') : 'General'}
                </p>
              </div>

              {!cat.isDefault && (
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat.id, 'expense')}
                  title="Archive custom category"
                  className="w-7 h-7 rounded-lg text-expense hover:bg-expense/10 flex items-center justify-center transition-colors flex-shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </SettingsSection>

      {/* 4. Existing Income Categories */}
      <SettingsSection
        title={`Income Categories (${activeIncome.length})`}
        description="Sources for incoming salary, dividends, freelancing, and returns"
      >
        <div className="p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-60 overflow-y-auto thin-scrollbar">
          {activeIncome.map((cat) => (
            <div
              key={cat.id}
              className="p-2.5 rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
            >
              <span className="text-xs font-bold text-[var(--text)] truncate">{cat.name}</span>
              {!cat.isDefault && (
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat.id, 'income')}
                  title="Archive category"
                  className="w-6 h-6 rounded text-expense hover:bg-expense/10 flex items-center justify-center transition-colors flex-shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      </SettingsSection>
    </div>
  );
};

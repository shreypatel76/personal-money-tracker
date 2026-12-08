import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useFinance } from '../../../context/FinanceContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsSegmentedControl } from '../SettingsSegmentedControl';
import { SettingsToggle } from '../SettingsToggle';
import {
  LayoutDashboard,
  Calendar,
  Wallet,
  Sparkles,
  Check,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';

const ALL_WIDGETS = [
  { id: 'net_worth', label: 'Net Worth Hero', desc: 'Total wealth summary & asset allocation bar' },
  { id: 'income', label: 'Monthly Income', desc: 'Current month total incoming cash' },
  { id: 'expenses', label: 'Monthly Expenses', desc: 'Current month categorized outflows' },
  { id: 'savings', label: 'Net Cash Flow', desc: 'Income minus expenses & savings rate' },
  { id: 'investments', label: 'Investment Returns', desc: 'Portfolio P&L & unrealized returns' },
  { id: 'cash_flow', label: 'Cash Flow Analytics', desc: '6-month income vs expense comparative chart' },
  { id: 'wallets', label: 'Wallet Overview', desc: 'Quick card balances for active bank & cash accounts' },
  { id: 'transactions', label: 'Recent Transactions', desc: 'Latest ledger entries and status' },
  { id: 'insights', label: 'Financial Insights', desc: 'Automated data-driven alerts & top categories' },
  { id: 'goals', label: 'Savings Goals', desc: 'Target milestones and progress rings' },
];

export const DashboardSection: React.FC = () => {
  const { userSettings, updateSettings } = useAuth();
  const { wallets } = useFinance();

  const activeWallets = wallets.filter((w) => !w.isDeleted && !w.isArchived);
  const visibleWidgets = userSettings?.visibleWidgets || ALL_WIDGETS.map((w) => w.id);

  const toggleWidget = (widgetId: string) => {
    let next: string[];
    if (visibleWidgets.includes(widgetId)) {
      if (visibleWidgets.length <= 1) return; // Prevent disabling everything
      next = visibleWidgets.filter((id) => id !== widgetId);
    } else {
      next = [...visibleWidgets, widgetId];
    }
    updateSettings({ visibleWidgets: next });
  };

  return (
    <div className="space-y-6">
      {/* 1. Default Dashboard Layout */}
      <SettingsSection
        title="Dashboard Architecture"
        description="Choose the primary visual density and default reporting period"
      >
        <SettingsRow
          icon={LayoutDashboard}
          iconTheme="iso-cyan"
          title="Default Dashboard Layout"
          subtitle="Overall presentation format on wide desktop screens"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'standard', label: 'Standard' },
              { id: 'compact', label: 'Compact' },
              { id: 'analytics', label: 'Analytics' },
            ]}
            value={userSettings?.dashboardLayout || 'standard'}
            onChange={(val) => updateSettings({ dashboardLayout: val as 'standard' | 'compact' | 'analytics' })}
          />
        </SettingsRow>

        {/* 2. Default Financial Period */}
        <SettingsRow
          icon={Calendar}
          iconTheme="iso-blue"
          title="Default Timeframe Period"
          subtitle="Initial timeframe pre-selected for cash flow analysis and totals"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'this_year', label: 'This Year' },
            ]}
            value={userSettings?.defaultFinancialPeriod || 'this_month'}
            onChange={(val) => updateSettings({ defaultFinancialPeriod: val as 'this_week' | 'this_month' | 'this_year' })}
          />
        </SettingsRow>

        {/* 3. Default Source Wallet */}
        <SettingsRow
          icon={Wallet}
          iconTheme="iso-indigo"
          title="Default Active Wallet"
          subtitle="Preferred primary account selected during quick transaction entry"
        >
          <select
            value={userSettings?.defaultWalletId || ''}
            onChange={(e) => updateSettings({ defaultWalletId: e.target.value })}
            className="input-field text-xs py-1.5 px-3 max-w-[200px]"
          >
            <option value="">Auto (First active wallet)</option>
            {activeWallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.type.toUpperCase()})
              </option>
            ))}
          </select>
        </SettingsRow>

        {/* 4. Show/Hide Financial Insights */}
        <SettingsRow
          icon={Sparkles}
          iconTheme="iso-purple"
          title="Financial Insights Engine"
          subtitle="Display automated local advice pills, top spending categories, and goal progress"
          borderBottom={false}
        >
          <SettingsToggle
            checked={userSettings?.showFinancialInsights !== false}
            onChange={(checked) => updateSettings({ showFinancialInsights: checked })}
            ariaLabel="Show or hide financial insights"
          />
        </SettingsRow>
      </SettingsSection>

      {/* 5. Show/Hide Dashboard Widgets (10 Widgets) */}
      <SettingsSection
        title="Dashboard Widget Visibility"
        description="Toggle which cards appear on your dashboard. Hidden widgets retain all underlying records."
        footerNote="At least one widget must remain enabled. Drag and reorder will follow your visible selection."
      >
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ALL_WIDGETS.map((widget) => {
            const isVisible = visibleWidgets.includes(widget.id);

            return (
              <div
                key={widget.id}
                onClick={() => toggleWidget(widget.id)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                  isVisible
                    ? 'bg-[var(--surface)] border-primary/40 shadow-xs ring-1 ring-primary/20'
                    : 'bg-[var(--elevated)] border-[var(--border-subtle)] opacity-50 hover:opacity-80'
                }`}
              >
                <div className="min-w-0 pr-2">
                  <h5 className="text-xs font-bold text-[var(--text)] truncate">{widget.label}</h5>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">{widget.desc}</p>
                </div>

                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors flex-shrink-0 ${
                    isVisible ? 'bg-primary text-white' : 'border border-[var(--border)] bg-[var(--elevated)]'
                  }`}
                >
                  {isVisible && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
              </div>
            );
          })}
        </div>
      </SettingsSection>
    </div>
  );
};

import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsSegmentedControl } from '../SettingsSegmentedControl';
import { SettingsToggle } from '../SettingsToggle';
import type { CurrencyCode } from '../../../types';
import {
  Coins,
  ArrowRightLeft,
  Hash,
  Calendar,
  Clock,
  EyeOff,
} from 'lucide-react';

export const CurrencySection: React.FC = () => {
  const { userSettings, updateSettings } = useAuth();

  return (
    <div className="space-y-6">
      {/* 1. Currency & Symbol */}
      <SettingsSection
        title="Currency & Symbol"
        description="Changing display currency adapts symbols throughout the UI without modifying stored values"
      >
        <div className="p-5 space-y-4">
          <label className="text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] block">
            Default Currency
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
              { code: 'USD', symbol: '$', name: 'US Dollar' },
              { code: 'EUR', symbol: '€', name: 'Euro' },
              { code: 'GBP', symbol: '£', name: 'British Pound' },
            ].map((c) => {
              const isSelected = (userSettings?.currency || 'INR') === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => updateSettings({ currency: c.code as CurrencyCode })}
                  className={`p-3 rounded-2xl border text-center transition-all ${
                    isSelected
                      ? 'bg-[var(--surface)] text-primary border-primary shadow-xs ring-2 ring-primary/25 font-bold'
                      : 'bg-[var(--elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-primary/40'
                  }`}
                >
                  <div className="text-xl font-extrabold">{c.symbol}</div>
                  <div className="text-xs font-bold mt-0.5 text-[var(--text)]">{c.code}</div>
                  <div className="text-[10px] text-[var(--text-tertiary)]">{c.name}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Currency Symbol Placement */}
        <SettingsRow
          icon={ArrowRightLeft}
          iconTheme="iso-blue"
          title="Symbol Placement"
          subtitle="Position of the currency indicator relative to numbers (e.g. ₹1,200 vs 1,200 ₹)"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'before', label: 'Before (₹100)' },
              { id: 'after', label: 'After (100 ₹)' },
            ]}
            value={userSettings?.symbolPlacement || 'before'}
            onChange={(val) => updateSettings({ symbolPlacement: val as 'before' | 'after' })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* 3. Number & Date Formatting */}
      <SettingsSection
        title="Number & Date Standards"
        footerNote="All calculations use decimal-safe integer paise arithmetic with zero floating-point drift"
      >
        {/* Number Grouping */}
        <SettingsRow
          icon={Hash}
          iconTheme="iso-amber"
          title="Number Grouping Format"
          subtitle="Grouping style for lakhs and crores vs international thousands"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'indian', label: 'Indian (1,00,000)' },
              { id: 'international', label: 'International (100,000)' },
            ]}
            value={userSettings?.numberFormat || 'indian'}
            onChange={(val) => updateSettings({ numberFormat: val as 'indian' | 'international' })}
          />
        </SettingsRow>

        {/* Hide Decimals */}
        <SettingsRow
          icon={EyeOff}
          iconTheme="iso-purple"
          title="Hide Paise / Cents"
          subtitle="Display rounded clean figures (e.g. ₹5,200 instead of ₹5,200.00)"
        >
          <SettingsToggle
            checked={!!userSettings?.hideDecimals}
            onChange={(checked) => updateSettings({ hideDecimals: checked })}
            ariaLabel="Hide paise or cents decimals"
          />
        </SettingsRow>

        {/* 4. Date Format */}
        <SettingsRow
          icon={Calendar}
          iconTheme="iso-cyan"
          title="Date Format"
          subtitle="Standard date pattern used across ledger tables, filters, and reports"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
              { id: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
              { id: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
            ]}
            value={userSettings?.dateFormat || 'DD/MM/YYYY'}
            onChange={(val) => updateSettings({ dateFormat: val as 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD' })}
          />
        </SettingsRow>

        {/* 5. First Day of Week */}
        <SettingsRow
          icon={Clock}
          iconTheme="iso-teal"
          title="First Day of Week"
          subtitle="Affects financial calendar views and weekly cash flow aggregation"
          borderBottom={false}
        >
          <SettingsSegmentedControl
            options={[
              { id: 'monday', label: 'Monday' },
              { id: 'sunday', label: 'Sunday' },
            ]}
            value={userSettings?.firstDayOfWeek || 'monday'}
            onChange={(val) => updateSettings({ firstDayOfWeek: val as 'sunday' | 'monday' })}
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};

import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useFinance } from '../../../context/FinanceContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsSegmentedControl } from '../SettingsSegmentedControl';
import { SettingsToggle } from '../SettingsToggle';
import {
  Receipt,
  Wallet,
  Tag,
  CreditCard,
  ShieldAlert,
  CopyCheck,
} from 'lucide-react';

const COMMON_PAYMENT_METHODS = [
  'UPI',
  'PhonePe',
  'Google Pay',
  'Paytm',
  'Net Banking',
  'Debit Card',
  'Credit Card',
  'Cash',
];

export const TransactionsSection: React.FC = () => {
  const { userSettings, updateSettings } = useAuth();
  const { wallets, expenseCategories, incomeCategories } = useFinance();

  const activeWallets = wallets.filter((w) => !w.isDeleted && !w.isArchived);
  const allCategories = [
    ...expenseCategories.filter((c) => !c.isDeleted).map((c) => ({ id: c.id, name: `Expense: ${c.name}` })),
    ...incomeCategories.filter((c) => !c.isDeleted).map((c) => ({ id: c.id, name: `Income: ${c.name}` })),
  ];

  return (
    <div className="space-y-6">
      {/* 1. Default Entry Type & Destination */}
      <SettingsSection
        title="Quick Transaction Defaults"
        description="Pre-selected options when opening Quick Add (N) or new entry modal"
      >
        {/* 1. Default Transaction Type */}
        <SettingsRow
          icon={Receipt}
          iconTheme="iso-red"
          title="Default Transaction Type"
          subtitle="Initial tab selected when creating a transaction"
        >
          <SettingsSegmentedControl
            options={[
              { id: 'expense', label: 'Expense' },
              { id: 'income', label: 'Income' },
              { id: 'transfer', label: 'Transfer' },
            ]}
            value={userSettings?.defaultTransactionType || 'expense'}
            onChange={(val) => updateSettings({ defaultTransactionType: val as 'expense' | 'income' | 'transfer' })}
          />
        </SettingsRow>

        {/* 2. Default Wallet */}
        <SettingsRow
          icon={Wallet}
          iconTheme="iso-indigo"
          title="Default Source Wallet"
          subtitle="Pre-filled payment account for expense and withdrawal records"
        >
          <select
            value={userSettings?.defaultWalletId || ''}
            onChange={(e) => updateSettings({ defaultWalletId: e.target.value })}
            className="input-field text-xs py-1.5 px-3 max-w-[200px]"
          >
            <option value="">First Active Account</option>
            {activeWallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.type.toUpperCase()})
              </option>
            ))}
          </select>
        </SettingsRow>

        {/* 3. Default Category */}
        <SettingsRow
          icon={Tag}
          iconTheme="iso-green"
          title="Default Category"
          subtitle="Initial category pre-selected on transaction creation forms"
        >
          <select
            value={userSettings?.defaultCategoryId || ''}
            onChange={(e) => updateSettings({ defaultCategoryId: e.target.value })}
            className="input-field text-xs py-1.5 px-3 max-w-[200px]"
          >
            <option value="">None (Ask each time)</option>
            {allCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </SettingsRow>

        {/* 4. Default Payment Method */}
        <SettingsRow
          icon={CreditCard}
          iconTheme="iso-blue"
          title="Default Payment Method"
          subtitle="Preferred mode of payment (UPI, Net Banking, Cash, Card)"
          borderBottom={false}
        >
          <select
            value={userSettings?.defaultPaymentMethod || 'UPI'}
            onChange={(e) => updateSettings({ defaultPaymentMethod: e.target.value })}
            className="input-field text-xs py-1.5 px-3 max-w-[200px]"
          >
            {COMMON_PAYMENT_METHODS.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>
        </SettingsRow>
      </SettingsSection>

      {/* 2. Safeguards & Confirmations */}
      <SettingsSection
        title="Safety & Duplicate Detection"
        footerNote="Transfers are strictly movements between accounts and never count as income or expense"
      >
        {/* 5. Transaction Confirmation */}
        <SettingsRow
          icon={ShieldAlert}
          iconTheme="iso-amber"
          title="Confirm Before Saving"
          subtitle="Show summary validation check before committing high-value transactions"
        >
          <SettingsToggle
            checked={!!userSettings?.requireTransactionConfirmation}
            onChange={(checked) => updateSettings({ requireTransactionConfirmation: checked })}
            ariaLabel="Require transaction confirmation"
          />
        </SettingsRow>

        {/* 6. Duplicate Transaction Warning */}
        <SettingsRow
          icon={CopyCheck}
          iconTheme="iso-purple"
          title="Duplicate Entry Warning"
          subtitle="Alert when recording identical amount, category, and wallet within 10 minutes"
          borderBottom={false}
        >
          <SettingsToggle
            checked={userSettings?.warnDuplicateTransactions !== false}
            onChange={(checked) => updateSettings({ warnDuplicateTransactions: checked })}
            ariaLabel="Warn on duplicate transactions"
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};

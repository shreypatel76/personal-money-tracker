import React, { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsToggle } from '../SettingsToggle';
import { SettingsSegmentedControl } from '../SettingsSegmentedControl';
import {
  Bell,
  Smartphone,
  Repeat,
  Target,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

export const NotificationsSection: React.FC = () => {
  const { userSettings, updateSettings } = useAuth();
  const [browserPermMsg, setBrowserPermMsg] = useState('');

  const requestBrowserPermission = async () => {
    if ('Notification' in window) {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setBrowserPermMsg('Browser notification permission granted!');
        updateSettings({ enableNotifications: true });
      } else {
        setBrowserPermMsg('Notification permission was not granted by browser.');
      }
      setTimeout(() => setBrowserPermMsg(''), 4000);
    }
  };

  const masterEnabled = userSettings?.enableNotifications !== false;

  return (
    <div className="space-y-6">
      {browserPermMsg && (
        <div className="p-3 rounded-xl bg-primary/10 text-primary text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{browserPermMsg}</span>
        </div>
      )}

      {/* Master Toggle */}
      <SettingsSection
        title="Notification System"
        description="Configure client-side scheduled alerts for bills, budgets, and security events"
      >
        <SettingsRow
          icon={Bell}
          iconTheme="iso-blue"
          title="Enable Notifications"
          subtitle="Master switch for all financial reminders and local alerts"
        >
          <div className="flex items-center gap-2">
            {'Notification' in window && Notification.permission !== 'granted' && (
              <button
                type="button"
                onClick={requestBrowserPermission}
                className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-[11px] font-semibold hover:bg-primary/20 transition-colors"
              >
                Request Permission
              </button>
            )}
            <SettingsToggle
              checked={masterEnabled}
              onChange={(checked) => updateSettings({ enableNotifications: checked })}
              ariaLabel="Enable notifications master toggle"
            />
          </div>
        </SettingsRow>

        <SettingsRow
          icon={Smartphone}
          iconTheme="iso-teal"
          title="Reminder Timing"
          subtitle="How many days before a bill or recurring due date to alert you"
          borderBottom={false}
        >
          <SettingsSegmentedControl
            disabled={!masterEnabled}
            options={[
              { id: '1', label: '1 Day' },
              { id: '3', label: '3 Days' },
              { id: '7', label: '7 Days' },
            ]}
            value={String(userSettings?.reminderDaysBefore || '3')}
            onChange={(val) => updateSettings({ reminderDaysBefore: parseInt(val, 10) })}
          />
        </SettingsRow>
      </SettingsSection>

      {/* Individual Alert Toggles */}
      <SettingsSection
        title="Alert Channels"
        description="Choose which event types deliver notifications"
        footerNote="All alerts are processed offline using your device's local notification engine"
      >
        {/* 1. Bill Reminders */}
        <SettingsRow
          icon={Smartphone}
          iconTheme="iso-cyan"
          title="Bill Due Date Reminders"
          subtitle="Upcoming mobile, Wi-Fi fiber, electricity, and water bill due dates"
        >
          <SettingsToggle
            disabled={!masterEnabled}
            checked={userSettings?.billReminders !== false}
            onChange={(checked) => updateSettings({ billReminders: checked })}
            ariaLabel="Bill reminders"
          />
        </SettingsRow>

        {/* 2. Recurring Payment Reminders */}
        <SettingsRow
          icon={Repeat}
          iconTheme="iso-indigo"
          title="Recurring Payment Schedules"
          subtitle="Remind before automated rent, streaming subscriptions, and EMIs hit your accounts"
        >
          <SettingsToggle
            disabled={!masterEnabled}
            checked={userSettings?.recurringReminders !== false}
            onChange={(checked) => updateSettings({ recurringReminders: checked })}
            ariaLabel="Recurring reminders"
          />
        </SettingsRow>

        {/* 3. Savings Goal Reminders */}
        <SettingsRow
          icon={Target}
          iconTheme="iso-pink"
          title="Savings Milestone Updates"
          subtitle="Monthly savings goal progress alerts and target completion celebrations"
        >
          <SettingsToggle
            disabled={!masterEnabled}
            checked={userSettings?.savingsGoalReminders !== false}
            onChange={(checked) => updateSettings({ savingsGoalReminders: checked })}
            ariaLabel="Savings goal reminders"
          />
        </SettingsRow>

        {/* 4. Budget Alerts */}
        <SettingsRow
          icon={AlertTriangle}
          iconTheme="iso-amber"
          title="Budget Threshold Alerts"
          subtitle="Alert when monthly expenses cross your custom warning threshold"
        >
          <SettingsToggle
            disabled={!masterEnabled}
            checked={userSettings?.budgetAlerts !== false}
            onChange={(checked) => updateSettings({ budgetAlerts: checked })}
            ariaLabel="Budget alerts"
          />
        </SettingsRow>

        {/* 5. Security Alerts */}
        <SettingsRow
          icon={ShieldCheck}
          iconTheme="iso-security"
          title="Security & Backup Reminders"
          subtitle="Alert when a database backup is overdue or authentication credentials are updated"
          borderBottom={false}
        >
          <SettingsToggle
            disabled={!masterEnabled}
            checked={userSettings?.securityAlerts !== false}
            onChange={(checked) => updateSettings({ securityAlerts: checked })}
            ariaLabel="Security alerts"
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsToggle } from '../SettingsToggle';
import { SettingsSegmentedControl } from '../SettingsSegmentedControl';
import { db } from '../../../db';
import type { AuditLog } from '../../../types';
import {
  KeyRound,
  Clock,
  EyeOff,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Shield,
  Save,
} from 'lucide-react';

export const SecuritySection: React.FC = () => {
  const { currentUser, userSettings, changePassword, updateQuickPin, updateSettings } = useAuth();

  // Change Password state
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isChangingPwd, setIsChangingPwd] = useState(false);

  // Quick PIN state
  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showPinModal, setShowPinModal] = useState(false);

  // Audit Logs for security history
  const [securityLogs, setSecurityLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    if (currentUser) {
      db.auditLogs
        .where('userId')
        .equals(currentUser.id)
        .reverse()
        .limit(6)
        .toArray()
        .then(setSecurityLogs);
    }
  }, [currentUser, pwdMsg, pinMsg]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg(null);
    if (newPassword !== confirmPassword) {
      setPwdMsg({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    if (newPassword.length < 8) {
      setPwdMsg({ type: 'error', text: 'Master passphrase must be at least 8 characters.' });
      return;
    }

    try {
      setIsChangingPwd(true);
      const res = await changePassword(oldPassword, newPassword);
      if (!res.success) {
        setPwdMsg({ type: 'error', text: res.error || 'Failed to update password' });
      } else {
        setPwdMsg({ type: 'success', text: 'Master password updated successfully.' });
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } finally {
      setIsChangingPwd(false);
    }
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    if (newPin.length < 4) {
      setPinMsg({ type: 'error', text: 'PIN must be at least 4 numeric digits.' });
      return;
    }
    const res = await updateQuickPin(newPin);
    if (res.success) {
      setPinMsg({ type: 'success', text: 'Quick unlock PIN configured.' });
      setNewPin('');
      setShowPinModal(false);
    } else {
      setPinMsg({ type: 'error', text: res.error || 'Failed to set PIN' });
    }
  };

  const handleRemovePin = async () => {
    await updateQuickPin(null);
    setPinMsg({ type: 'success', text: 'Quick PIN removed. Master password required to unlock.' });
  };

  return (
    <div className="space-y-6">
      {/* 1. Master Passphrase Management */}
      <SettingsSection
        title="Master Passphrase"
        description="Encrypted locally using salted PBKDF2 (SHA-256 with 100,000 iterations)"
      >
        <div className="p-5 space-y-4">
          {pwdMsg && (
            <div
              className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                pwdMsg.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-400'
              }`}
            >
              {pwdMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-500" />
              )}
              <span>{pwdMsg.text}</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-3 max-w-md">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1">
                Current Password *
              </label>
              <input
                type="password"
                required
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1">
                  New Password *
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="input-field"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1">
                  Confirm Password *
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={isChangingPwd}
                className="btn-primary"
              >
                <Save className="w-4 h-4" />
                {isChangingPwd ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      </SettingsSection>

      {/* 2. Quick Numeric PIN Authentication */}
      <SettingsSection
        title="Quick Numeric PIN"
        description="Set a 4-6 digit numeric code to quickly unlock the lock screen"
      >
        {/* Quick PIN */}
        <SettingsRow
          icon={KeyRound}
          iconTheme="iso-blue"
          title="Quick Numeric PIN"
          subtitle={
            userSettings?.useQuickPin
              ? '4-6 digit numeric PIN active for Lock Screen unlock'
              : 'Set a 4-6 digit PIN to unlock the app quickly'
          }
          borderBottom={false}
        >
          {userSettings?.useQuickPin ? (
            <div className="flex items-center gap-2">
              <span className="badge-income">PIN Active</span>
              <button
                type="button"
                onClick={handleRemovePin}
                className="px-2.5 py-1 rounded-lg bg-expense/10 text-expense text-xs font-semibold hover:bg-expense/20"
              >
                Remove
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowPinModal(true)}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              Set Up PIN
            </button>
          )}
        </SettingsRow>
      </SettingsSection>

      {/* 3. Automatic Inactivity Lock & Privacy */}
      <SettingsSection
        title="Lock Timers & Privacy"
        footerNote="Never stores plaintext passphrases. Client-side cryptographic isolation protects all records."
      >
        {/* Application Lock Timeout */}
        <SettingsRow
          icon={Clock}
          iconTheme="iso-security"
          title="Inactivity Auto-Lock"
          subtitle="Automatically lock the interface when idle to protect sensitive balances"
        >
          <SettingsSegmentedControl
            options={[
              { id: '0.5', label: '30s' },
              { id: '1', label: '1m' },
              { id: '2', label: '2m' },
              { id: '5', label: '5m' },
              { id: '15', label: '15m' },
              { id: '0', label: 'Never' },
            ]}
            value={String(userSettings?.autoLockMinutes ?? 0)}
            onChange={(val) => updateSettings({ autoLockMinutes: parseFloat(val) })}
          />
        </SettingsRow>

        {/* Lock on Window Blur */}
        <SettingsRow
          icon={Shield}
          iconTheme="iso-amber"
          title="Lock on Window Blur / Tab Switch"
          subtitle="Instantly lock screen when switching to another browser window or tab"
        >
          <SettingsToggle
            checked={!!userSettings?.lockOnWindowBlur}
            onChange={(checked) => updateSettings({ lockOnWindowBlur: checked })}
            ariaLabel="Lock on window blur"
          />
        </SettingsRow>

        {/* Lock on Restart */}
        <SettingsRow
          icon={RotateCcw}
          iconTheme="iso-teal"
          title="Lock on Application Restart"
          subtitle="Always require credentials upon opening the browser or refreshing page"
        >
          <SettingsToggle
            checked={userSettings?.lockOnRestart !== false}
            onChange={(checked) => updateSettings({ lockOnRestart: checked })}
            ariaLabel="Lock on restart"
          />
        </SettingsRow>

        {/* Hide Financial Amounts */}
        <SettingsRow
          icon={EyeOff}
          iconTheme="iso-red"
          title="Privacy Mode by Default"
          subtitle="Automatically blur numbers on dashboard, balances, and charts until unmasked"
          borderBottom={false}
        >
          <SettingsToggle
            checked={!!userSettings?.privacyByDefault}
            onChange={(checked) => updateSettings({ privacyByDefault: checked })}
            ariaLabel="Privacy mode by default"
          />
        </SettingsRow>
      </SettingsSection>

      {/* 4. Security Activity History */}
      <SettingsSection
        title="Recent Security Activity"
        description="Local tamper-evident audit events logged on this device"
      >
        <div className="p-4 sm:p-5 space-y-2">
          {securityLogs.length > 0 ? (
            securityLogs.map((log) => (
              <div
                key={log.id}
                className="p-2.5 rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] flex items-center justify-between text-xs"
              >
                <div className="min-w-0 pr-2">
                  <span className="font-bold text-[var(--text)]">{log.action}: </span>
                  <span className="text-[var(--text-secondary)] truncate">{log.details}</span>
                </div>
                <span className="text-[10px] text-[var(--text-tertiary)] flex-shrink-0 font-mono">
                  {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))
          ) : (
            <p className="text-xs text-[var(--text-secondary)] py-2 text-center">No recent security events.</p>
          )}
        </div>
      </SettingsSection>

      {/* PIN Setup Modal */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="card p-6 max-w-sm w-full space-y-4 animate-dialog-in shadow-dialog">
            <h3 className="text-base font-extrabold text-[var(--text)]">Configure Quick PIN</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Enter a 4-6 digit numeric code for rapid unlocking.
            </p>

            <form onSubmit={handleSetPin} className="space-y-4">
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                required
                autoFocus
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="4 to 6 digits"
                className="input-field text-center text-xl tracking-widest font-mono"
              />

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPinModal(false)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary flex-1"
                >
                  Save PIN
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

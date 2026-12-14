import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { SettingsSection } from '../SettingsSection';
import { SettingsRow } from '../SettingsRow';
import { SettingsToggle } from '../SettingsToggle';
import { DevicePairingModal } from '../../modals/DevicePairingModal';
import { IncomingPairModal } from '../../modals/IncomingPairModal';
import {
  getOrCreateUserVault,
  parsePairingFragment,
  getSavedCustomRelayUrl,
  setSavedCustomRelayUrl,
  resolveEffectiveRelayUrl,
  type ParsedPairingPayload,
} from '../../../services/vaultManager';
import {
  executeSync,
  countPendingLocalChanges,
  exportEncryptedSyncFile,
  importEncryptedSyncFile,
  getRelayGuardState,
  clearRelayGuardState,
  type RelayGuardState,
} from '../../../services/syncEngine';
import { useToast } from '../../../ui';
import type { SyncVault } from '../../../types';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  Layers,
  Database,
  CheckCircle2,
  Clock,
  QrCode,
  Smartphone,
  AlertCircle,
  Key,
  Globe,
  Download,
  Upload,
} from 'lucide-react';

export const OfflineSyncSection: React.FC = () => {
  const { currentUser, userSettings, updateSettings, reloadUserSettings } = useAuth();
  const pushToast = useToast();

  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const [syncError, setSyncError] = useState('');
  const [isPairingModalOpen, setIsPairingModalOpen] = useState(false);

  // Manual code pairing
  const [showCodeEntry, setShowCodeEntry] = useState(false);
  const [manualCodeInput, setManualCodeInput] = useState('');
  const [incomingPayload, setIncomingPayload] = useState<ParsedPairingPayload | null>(null);

  // Relay configuration
  const [relayInput, setRelayInput] = useState(() => getSavedCustomRelayUrl());
  const [editingRelay, setEditingRelay] = useState(false);

  const [vault, setVault] = useState<SyncVault | null>(null);
  const [secret, setSecret] = useState<string>('');
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [relayGuard, setRelayGuard] = useState<RelayGuardState | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const loadVault = useCallback(() => {
    if (!currentUser) return;
    getOrCreateUserVault(currentUser.id)
      .then(async ({ vault: v, secret: s }) => {
        setVault(v);
        setSecret(s);
        const relay = resolveEffectiveRelayUrl(v.remoteUrl);
        setRelayGuard(getRelayGuardState(relay));
        const count = await countPendingLocalChanges(v);
        setPendingCount(count);
      })
      .catch((err) => console.error('[Sync] Load vault error:', err));
  }, [currentUser]);

  useEffect(() => {
    loadVault();
  }, [loadVault]);

  useEffect(() => {
    const handleSyncCompleted = () => {
      loadVault();
    };
    window.addEventListener('pf-sync-completed', handleSyncCompleted);
    return () => window.removeEventListener('pf-sync-completed', handleSyncCompleted);
  }, [loadVault]);

  const handleManualSync = async () => {
    if (!vault || !secret) {
      pushToast({ message: 'Sync vault initializing, please try again' });
      return;
    }

    if (!isOnline) {
      setSyncError('Cannot sync while offline. Connect to the internet or local Wi-Fi to reach your relay.');
      setTimeout(() => setSyncError(''), 6000);
      return;
    }

    try {
      setIsSyncing(true);
      setSyncMsg('');
      setSyncError('');

      const res = await executeSync({
        vault,
        secret,
      });

      if (!res.success) {
        loadVault();
        throw new Error(res.error || 'Sync failed');
      }

      clearRelayGuardState(resolveEffectiveRelayUrl(vault.remoteUrl));
      loadVault();
      if (res.pulledCount > 0) {
        await reloadUserSettings();
      }
      const msg = `Synced successfully! Pulled ${res.pulledCount} record(s), pushed ${res.pushedCount} record(s).${
        res.conflictCount > 0 ? ` Resolved ${res.conflictCount} conflict(s).` : ''
      }`;
      setSyncMsg(msg);
      pushToast({ message: 'Encrypted sync completed' });
      setTimeout(() => setSyncMsg(''), 7000);
    } catch (err) {
      setSyncError((err as Error).message || 'Synchronization failed');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExportSyncFile = async () => {
    if (!vault || !secret) {
      pushToast({ message: 'Sync vault initializing, please try again' });
      return;
    }
    try {
      const { fileContent, filename, recordCount } = await exportEncryptedSyncFile({
        vault,
        secret,
        forceFullSnapshot: true,
      });
      const blob = new Blob([fileContent], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setSyncError('');
      setSyncMsg(`Exported zero-server encrypted file (${recordCount} records). Share via AirDrop, WhatsApp, or Drive.`);
      pushToast({ message: 'Exported encrypted .pfsync file' });
      setTimeout(() => setSyncMsg(''), 8000);
    } catch (err) {
      setSyncError((err as Error).message || 'Failed to export .pfsync file');
    }
  };

  const handleImportSyncFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !vault || !secret) return;
    try {
      setIsSyncing(true);
      setSyncError('');
      const rawText = await file.text();
      const res = await importEncryptedSyncFile({ vault, secret, rawFileText: rawText });
      if (!res.success) {
        throw new Error(res.error || 'Import failed');
      }
      await reloadUserSettings();
      loadVault();
      setSyncMsg(
        `Imported zero-server sync file! Merged ${res.pulledCount} record(s)${
          res.conflictCount > 0 ? ` (${res.conflictCount} conflict(s) resolved)` : ''
        }.`
      );
      pushToast({ message: 'Encrypted .pfsync file merged' });
      setTimeout(() => setSyncMsg(''), 8000);
    } catch (err) {
      setSyncError((err as Error).message || 'Failed to import .pfsync file');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportCode = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parsePairingFragment(manualCodeInput);
    if (!parsed) {
      setSyncError('Invalid pairing code or URL. Please paste the full PF2:... code or pairing link.');
      return;
    }
    setSyncError('');
    setIncomingPayload(parsed);
    setShowCodeEntry(false);
    setManualCodeInput('');
  };

  const handleSaveRelay = () => {
    try {
      setSavedCustomRelayUrl(relayInput);
      setSyncError('');
      setEditingRelay(false);
      loadVault();
      pushToast({ message: relayInput.trim() ? 'Custom relay endpoint saved' : 'Reset to automatic built-in relay' });
    } catch (err) {
      setSyncError((err as Error).message || 'Invalid relay URL');
    }
  };

  const lastSyncStr = vault?.lastSyncedAt
    ? new Date(vault.lastSyncedAt).toLocaleString()
    : userSettings?.lastSyncTimestamp
    ? new Date(userSettings.lastSyncTimestamp).toLocaleString()
    : 'Never (Operating Offline)';

  const activeRelayDisplay = resolveEffectiveRelayUrl(vault?.remoteUrl);

  return (
    <div className="space-y-6">
      {/* 1. Network & Engine Status Card */}
      <SettingsSection
        title="Offline Engine & Encrypted Sync"
        description="All financial records run 100% offline in IndexedDB with end-to-end encrypted multi-device sync"
      >
        <div className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                isOnline ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-500'
              }`}
            >
              {isOnline ? <Wifi className="w-6 h-6 stroke-[2.2]" /> : <WifiOff className="w-6 h-6 stroke-[2.2]" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-bold text-[var(--text)]">
                  {isOnline ? 'Network Connected' : 'Offline Mode Active'}
                </h4>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${isOnline ? 'badge-income' : 'badge-primary'}`}>
                  {isOnline ? 'E2EE Ready' : 'Local Only'}
                </span>
                {pendingCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    {pendingCount} pending change{pendingCount > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {isOnline
                  ? 'End-to-end encrypted with client-side AES-256-GCM. Relay never sees plaintext.'
                  : 'You can continue creating and editing transactions seamlessly while disconnected.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setIsPairingModalOpen(true)}
              className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0D0E14] hover:bg-slate-200 dark:hover:bg-[#141720] border border-transparent dark:border-white/[0.08] text-xs font-semibold text-black dark:text-white transition-all flex items-center justify-center gap-1.5 active:scale-[0.97]"
            >
              <QrCode className="w-3.5 h-3.5 text-[#0071E3]" />
              Pair Device
            </button>

            <button
              type="button"
              onClick={() => setShowCodeEntry(!showCodeEntry)}
              className="flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0D0E14] hover:bg-slate-200 dark:hover:bg-[#141720] border border-transparent dark:border-white/[0.08] text-xs font-semibold text-black dark:text-white transition-all flex items-center justify-center gap-1.5 active:scale-[0.97]"
            >
              <Key className="w-3.5 h-3.5 text-indigo-500" />
              Enter Code
            </button>

            <button
              type="button"
              onClick={handleManualSync}
              disabled={isSyncing}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-semibold shadow-md shadow-[#0071E3]/25 transition-all flex items-center justify-center gap-2 active:scale-[0.97]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>
        </div>

        {/* Manual Code Import Box */}
        {showCodeEntry && (
          <form onSubmit={handleImportCode} className="mx-5 mb-5 p-4 rounded-2xl bg-slate-50 dark:bg-[#06070B] border border-black/[0.06] dark:border-white/[0.1] space-y-2.5">
            <label className="block text-xs font-bold text-black dark:text-white">
              Paste Pairing Code (PF2:...) or Pairing Link
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                required
                placeholder="Paste PF2:... code or http://.../#p=2&... URL"
                value={manualCodeInput}
                onChange={(e) => setManualCodeInput(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#0D0E14] border border-black/[0.1] dark:border-white/[0.12] text-xs font-mono text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0071E3] text-white text-xs font-semibold shrink-0"
              >
                Import &amp; Pair
              </button>
            </div>
          </form>
        )}

        {syncMsg && (
          <div className="mx-5 mb-5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
            <span>{syncMsg}</span>
          </div>
        )}

        {syncError && (
          <div className="mx-5 mb-5 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
            <span>{syncError}</span>
          </div>
        )}

        {relayGuard && (
          <div className="mx-5 mb-5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300 text-xs space-y-2">
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold leading-snug">
                {relayGuard.reason === 'no_cloud_storage'
                  ? 'Zero-Server Mode Active (No Cloud DB Required): '
                  : 'Free-Tier Relay Cooldown Active: '}
                <span className="font-normal">{relayGuard.message}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  clearRelayGuardState(activeRelayDisplay);
                  loadVault();
                }}
                className="shrink-0 underline font-semibold text-[11px]"
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {/* Zero-Server Sync File Fallback (0 Vercel Invocations, 0 DB Cost) */}
        <div className="mx-5 mb-5 p-4 rounded-2xl bg-[var(--elevated)] border border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h5 className="text-xs font-bold text-[var(--text)]">
              Zero-Server Sync File (.pfsync) — Always Free, Unlimited
            </h5>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              Sync paired devices via AirDrop, WhatsApp, or Drive with 0 cloud invocations or database limits.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pfsync,application/json"
              onChange={handleImportSyncFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleExportSyncFile}
              className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] hover:border-[var(--border)] text-xs font-semibold text-[var(--text)] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#0071E3]" />
              Export .pfsync
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSyncing}
              className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border-subtle)] hover:border-[var(--border)] text-xs font-semibold text-[var(--text)] flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-500" />
              Import .pfsync
            </button>
          </div>
        </div>
      </SettingsSection>

      {/* 2. Device Pairing & Vault Information */}
      <SettingsSection
        title="Device Vault & Authorization"
        description="Private encryption keys are derived locally from pairing secrets and never transmitted across the network"
      >
        <SettingsRow
          icon={Smartphone}
          iconTheme="iso-blue"
          title="Paired Devices"
          subtitle={`${vault?.pairedDevices?.length || 1} active device(s) synchronized to this vault`}
        >
          <button
            type="button"
            onClick={() => setIsPairingModalOpen(true)}
            className="text-xs font-semibold text-[#0071E3] hover:underline"
          >
            Manage Devices →
          </button>
        </SettingsRow>

        <SettingsRow
          icon={Globe}
          iconTheme="iso-teal"
          title="Sync Relay Endpoint"
          subtitle={`Active relay: ${activeRelayDisplay}`}
        >
          <button
            type="button"
            onClick={() => setEditingRelay(!editingRelay)}
            className="text-xs font-semibold text-[#0071E3] hover:underline"
          >
            {editingRelay ? 'Cancel' : 'Configure Relay'}
          </button>
        </SettingsRow>

        {editingRelay && (
          <div className="px-5 pb-4 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={relayInput}
              onChange={(e) => setRelayInput(e.target.value)}
              placeholder="Leave blank for automatic same-origin Vercel/local relay, or enter custom free Worker URL"
              className="flex-1 px-3 py-2 rounded-xl bg-[var(--elevated)] border border-[var(--border-subtle)] text-xs font-mono text-[var(--text)] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
            />
            <button
              type="button"
              onClick={handleSaveRelay}
              className="px-4 py-2 rounded-xl bg-[#0071E3] text-white text-xs font-semibold shrink-0"
            >
              Save Endpoint
            </button>
          </div>
        )}

        <SettingsRow
          icon={Key}
          iconTheme="iso-purple"
          title="Vault Identifier"
          subtitle={`Vault ID: ${vault ? `${vault.vaultId.slice(0, 14)}...` : 'Initializing...'}`}
        >
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
            AES-256-GCM
          </span>
        </SettingsRow>

        <SettingsRow
          icon={RefreshCw}
          iconTheme="iso-blue"
          title="Auto-Sync Paired Devices"
          subtitle="Automatically sync offline changes whenever Wi-Fi or local network reconnects"
        >
          <SettingsToggle
            checked={userSettings?.offlineSyncMode !== 'manual'}
            onChange={(enabled) =>
              updateSettings({ offlineSyncMode: enabled ? 'automatic' : 'manual' })
            }
          />
        </SettingsRow>

        <SettingsRow
          icon={Clock}
          iconTheme="iso-cyan"
          title="Last Synchronized"
          subtitle={`Most recent sync timestamp: ${lastSyncStr}`}
          borderBottom={false}
        >
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            {vault?.lastSyncedAt ? 'Up to date' : 'Offline'}
          </span>
        </SettingsRow>
      </SettingsSection>

      {/* 3. Synchronization Policies & Safety */}
      <SettingsSection
        title="Conflict Resolution & Safety Rules"
        footerNote="Automatic local backup snapshot is created before any remote changes are merged"
      >
        <SettingsRow
          icon={Layers}
          iconTheme="iso-indigo"
          title="Conflict Policy"
          subtitle="Monotonic Version → Tombstones → UTC Timestamp → Device ID tiebreaker"
        >
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            Versioned LWW
          </span>
        </SettingsRow>

        <SettingsRow
          icon={Database}
          iconTheme="iso-green"
          title="Balance Integrity Formula"
          subtitle="Wallet balances are recomputed from transactions on merge, never blindly trusted from remote copies"
          borderBottom={false}
        >
          <span className="text-xs font-semibold text-income">
            Recomputed Deterministically
          </span>
        </SettingsRow>
      </SettingsSection>

      {/* Device Pairing Modal */}
      <DevicePairingModal
        isOpen={isPairingModalOpen}
        onClose={() => {
          setIsPairingModalOpen(false);
          loadVault();
        }}
      />

      {/* Manual Code Pairing Modal */}
      {incomingPayload && (
        <IncomingPairModal
          payload={incomingPayload}
          onClose={() => setIncomingPayload(null)}
          onSuccess={() => {
            setIncomingPayload(null);
            loadVault();
          }}
        />
      )}
    </div>
  );
};

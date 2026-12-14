import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileUp, History, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db } from '../db';
import { executeSync } from '../services/syncEngine';
import { getSessionVaultSecret } from '../services/vaultManager';
import {
  isEncryptedBackupText,
  parseAndValidateBackupPayload,
  restoreBackupIntoUser,
} from '../services/backupRestore';
import {
  detectLocalRecoverableSources,
  recoverLocalSourceIntoAccount,
  type LocalRecoverableSource,
} from '../services/localRecoveryScanner';
import { playConfirmationSound } from '../utils/soundEffects';

interface RecoverAccountBannerProps {
  activeTransactionsCount: number;
}

/**
 * Shown on the Dashboard when the active account has 0 transactions so the user can
 * either 1-click recover existing local profile data on the same browser or import
 * a `.json` / `.pfenc` backup file directly into their signed-in account.
 */
export const RecoverAccountBanner: React.FC<RecoverAccountBannerProps> = ({
  activeTransactionsCount,
}) => {
  const { currentUser } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [sources, setSources] = useState<LocalRecoverableSource[]>([]);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [pendingEncFile, setPendingEncFile] = useState<{ rawText: string; name: string } | null>(null);
  const [encPassphrase, setEncPassphrase] = useState('');

  useEffect(() => {
    if (!currentUser || activeTransactionsCount > 0) {
      setSources([]);
      return;
    }
    let alive = true;
    void detectLocalRecoverableSources(currentUser.id)
      .then((found) => {
        if (alive) setSources(found);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [currentUser, activeTransactionsCount]);

  if (!currentUser || dismissed || (activeTransactionsCount > 0 && !successMsg)) {
    return null;
  }

  const triggerCloudSyncAfterRestore = async () => {
    try {
      const vault = await db.syncVaults.where('userId').equals(currentUser.id).first();
      const secret = getSessionVaultSecret(currentUser.id);
      if (vault && secret) {
        await executeSync({ vault, secret, forceFullPush: false });
      }
    } catch {
      // Offline/local relay may not be attached yet; local DB recovery already committed
    }
  };

  const handleRecoverLocalSource = async (src: LocalRecoverableSource) => {
    setError('');
    setBusy(true);
    try {
      const { recoveredCount } = await recoverLocalSourceIntoAccount(
        src.sourceUserId,
        currentUser.id
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pf-sync-completed'));
      }
      playConfirmationSound();
      setSuccessMsg(
        `Recovered ${recoveredCount} record(s) from @${src.username} into ${currentUser.displayName}.`
      );
      setSources([]);
      void triggerCloudSyncAfterRestore();
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to recover local profile records.');
    } finally {
      setBusy(false);
    }
  };

  const processBackupText = async (rawText: string, fileName: string, passphrase?: string) => {
    setError('');
    setBusy(true);
    try {
      const isEnc = isEncryptedBackupText(rawText, fileName);
      const validated = await parseAndValidateBackupPayload(
        rawText,
        currentUser.id,
        passphrase,
        fileName
      );
      const { walletsCount, transactionsCount } = await restoreBackupIntoUser({
        userId: currentUser.id,
        validated,
        isEncrypted: isEnc,
        sourceNote: `Recovered backup into ${currentUser.displayName} (${validated.wallets.length} wallets, ${validated.transactions.length} transactions)`,
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pf-sync-completed'));
      }
      playConfirmationSound();
      setPendingEncFile(null);
      setEncPassphrase('');
      setSuccessMsg(
        `Restored ${walletsCount} wallets and ${transactionsCount} transactions into ${currentUser.displayName}.`
      );
      void triggerCloudSyncAfterRestore();
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not restore backup file.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const rawText = await file.text();
    if (isEncryptedBackupText(rawText, file.name)) {
      setPendingEncFile({ rawText, name: file.name });
      setError('');
      return;
    }
    await processBackupText(rawText, file.name);
  };

  if (successMsg) {
    return (
      <div className="rounded-2xl bg-emerald-500/12 border border-emerald-500/35 px-4 py-3 flex items-center justify-between gap-3 text-xs animate-fade-in">
        <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300 font-semibold">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss recovery confirmation"
          className="p-1.5 rounded-lg hover:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Account Data Recovery"
      className="rounded-2xl bg-gradient-to-r from-[#0071E3]/10 via-sky-500/10 to-emerald-500/10 border border-[#0071E3]/30 p-3.5 sm:p-4 space-y-2.5 text-xs"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.pfenc,.txt"
        onChange={handleFileSelected}
        className="hidden"
      />

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="inline-flex h-8 w-8 rounded-xl bg-[#0071E3]/15 text-[#0071E3] dark:text-[#2997FF] items-center justify-center flex-shrink-0 mt-0.5">
            <History className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h3 className="font-bold text-[var(--text)] text-xs sm:text-sm">
              Restore Existing Financial Data into {currentUser.displayName}
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
              {sources.length > 0
                ? 'Found your previous financial records already stored in this browser. Merge them cleanly or import a backup file.'
                : 'Starting fresh — import your recovered `.json` or `.pfenc` backup file (e.g. from Downloads) anytime.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss recovery card"
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--elevated)] flex-shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300 font-medium">
          {error}
        </div>
      )}

      {pendingEncFile && (
        <div className="flex flex-col sm:flex-row gap-2 p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
          <input
            type="password"
            value={encPassphrase}
            onChange={(e) => setEncPassphrase(e.target.value)}
            placeholder={`Passphrase for ${pendingEncFile.name}`}
            className="flex-1 px-3 py-2 rounded-lg bg-[var(--elevated)] border border-[var(--border-subtle)] text-base sm:text-xs text-[var(--text)]"
          />
          <button
            type="button"
            disabled={busy || !encPassphrase.trim()}
            onClick={() =>
              void processBackupText(pendingEncFile.rawText, pendingEncFile.name, encPassphrase)
            }
            className="px-3.5 py-2 rounded-lg bg-[#0071E3] text-white font-bold disabled:opacity-50"
          >
            {busy ? 'Decrypting...' : 'Decrypt & Restore'}
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {sources.map((src) => (
          <button
            key={src.sourceUserId}
            type="button"
            disabled={busy}
            onClick={() => void handleRecoverLocalSource(src)}
            className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-xs transition-all active:scale-95 disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {busy
                ? 'Recovering...'
                : `Recover @${src.username} (${src.transactionsCount} txs, ${src.walletsCount} wallets)`}
            </span>
          </button>
        ))}

        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl bg-[var(--surface)] hover:bg-[var(--elevated)] border border-[var(--border)] text-[var(--text)] font-semibold transition-all active:scale-95 disabled:opacity-50"
        >
          <FileUp className="w-3.5 h-3.5 text-[#0071E3]" />
          <span>Restore Backup File (.json / .pfenc)</span>
        </button>
      </div>
    </section>
  );
};

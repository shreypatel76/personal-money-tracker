import React, { useEffect, useRef, useState } from 'react';
import { Modal } from '../Modal';
import { db } from '../../db';
import {
  clearEncryptedVaultSecret,
  importPairedVault,
  persistEncryptedVaultSecret,
  unwrapPairingSecret,
  type ParsedPairingPayload,
} from '../../services/vaultManager';
import { executeSync } from '../../services/syncEngine';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../ui';
import { ShieldCheck, Smartphone, RefreshCw, ArrowRight, KeyRound, Eye, EyeOff, Lock, AlertTriangle } from 'lucide-react';

interface IncomingPairModalProps {
  payload: ParsedPairingPayload | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const IncomingPairModal: React.FC<IncomingPairModalProps> = ({
  payload,
  onClose,
  onSuccess,
}) => {
  const {
    currentUser,
    usersList,
    registerUser,
    loginUser,
    authorizePairedProfile,
    logout,
    reloadUserSettings,
    refreshUsers,
  } = useAuth();
  const pushToast = useToast();

  const [selectedExistingUserId, setSelectedExistingUserId] = useState<string>('new');
  const [matchedVaultUserId, setMatchedVaultUserId] = useState<string | null>(null);
  const [singleAccessCode, setSingleAccessCode] = useState('');
  const [showAccessCode, setShowAccessCode] = useState(false);

  // Shown ONLY if user manually selects an unrelated unpaired local profile whose old passphrase differs
  const [needLegacyLocalPass, setNeedLegacyLocalPass] = useState(false);
  const [legacyLocalPass, setLegacyLocalPass] = useState('');

  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [confirmExternalRelay, setConfirmExternalRelay] = useState(false);

  const lastInitKeyRef = useRef<string>('');
  const errorBannerRef = useRef<HTMLDivElement | null>(null);

  // Initialize target profile ONCE per pairing payload so async refreshUsers() never wipes errors or selection
  useEffect(() => {
    if (!payload) {
      lastInitKeyRef.current = '';
      return;
    }
    const payloadKey = `${payload.vaultId}:${payload.wrappedSecret || payload.secret}`;
    if (lastInitKeyRef.current === payloadKey) return;
    lastInitKeyRef.current = payloadKey;

    setNeedLegacyLocalPass(false);
    setLegacyLocalPass('');
    setError('');
    setConfirmExternalRelay(false);
    setMatchedVaultUserId(null);

    let cancelled = false;
    Promise.all([db.users.toArray(), db.syncVaults.get(payload.vaultId)])
      .then(([allUsers, matchedVault]) => {
        if (cancelled) return;
        if (matchedVault && allUsers.some((u) => u.id === matchedVault.userId)) {
          setMatchedVaultUserId(matchedVault.userId);
          setSelectedExistingUserId(matchedVault.userId);
        } else {
          setMatchedVaultUserId(null);
          setSelectedExistingUserId('new');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMatchedVaultUserId(null);
          setSelectedExistingUserId('new');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [payload]);

  useEffect(() => {
    if (error && errorBannerRef.current) {
      errorBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [error]);

  if (!payload) return null;

  const isLegacyRejected = Boolean(payload.isLegacyInsecure || !payload.wrappedSecret);

  const clearHashFromUrl = () => {
    if (typeof window !== 'undefined' && window.history) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const handleConfirmPairing = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    let createdNewUserId: string | null = null;

    try {
      setSyncing(true);
      setError('');

      if (isLegacyRejected || !payload.wrappedSecret) {
        throw new Error(
          'This legacy pairing QR code does not protect your vault key. Generate a fresh protected QR code on your primary device.'
        );
      }
      if (payload.isExternalRelay && !confirmExternalRelay) {
        throw new Error('Please confirm that you trust the external relay domain shown below before pairing.');
      }

      const trimmedCode = singleAccessCode.trim();
      // 1. Single-step cryptographic unwrap of the vault secret using the Pairing Password / PIN
      const decryptedSecret = await unwrapPairingSecret(
        payload.wrappedSecret,
        trimmedCode,
        payload.vaultId
      );

      let targetUserId = currentUser?.id;

      // 2. If phone isn't signed in yet, unlock or create profile using the SAME single password/PIN
      if (targetUserId) {
        await authorizePairedProfile(targetUserId);
      } else {
        if (usersList.length > 0 && selectedExistingUserId !== 'new') {
          const isMatchedVaultOwner = matchedVaultUserId === selectedExistingUserId;
          const passwordToTry = needLegacyLocalPass ? legacyLocalPass : trimmedCode;
          const loginRes = await loginUser(selectedExistingUserId, passwordToTry);
          if (!loginRes.success) {
            if (isMatchedVaultOwner) {
              // This phone profile already owns this exact vault and the user just proved possession of the
              // laptop's single Pairing PIN via AES-256-GCM unwrap — authorize cleanly with 1 password!
              const authRes = await authorizePairedProfile(selectedExistingUserId, trimmedCode);
              if (!authRes.success) {
                throw new Error(authRes.error || 'Failed to authorize paired profile');
              }
            } else if (!needLegacyLocalPass) {
              setNeedLegacyLocalPass(true);
              throw new Error(
                'Selected profile uses an older local password. Enter that profile password below, or switch Destination Profile to "+ Create Synced Profile".'
              );
            } else {
              throw new Error(loginRes.error || 'Incorrect passphrase for selected profile');
            }
          } else if (isMatchedVaultOwner && needLegacyLocalPass) {
            await authorizePairedProfile(selectedExistingUserId, trimmedCode);
          }
          targetUserId = selectedExistingUserId;
        } else {
          const cleanUsername =
            payload.userName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20) ||
            `user_${Date.now().toString(36)}`;
          const uniqueUsername = usersList.some((u) => u.username === cleanUsername)
            ? `${cleanUsername}_${Math.floor(Math.random() * 999)}`
            : cleanUsername;

          const regRes = await registerUser({
            username: uniqueUsername,
            displayName: payload.userName,
            password: trimmedCode,
            isDemo: false,
            skipSeed: true, // Prevent seeding duplicate wallets/categories before pulling vault!
          });

          if (!regRes.success || !regRes.userId) {
            throw new Error(regRes.error || 'Failed to create local profile');
          }
          targetUserId = regRes.userId;
          createdNewUserId = regRes.userId;
        }
      }

      // 3. Import vault & decrypted key under the active user profile, wrapped cleanly under passphrase
      const vault = await importPairedVault(targetUserId, payload, decryptedSecret);
      const persistCredential = needLegacyLocalPass && legacyLocalPass ? legacyLocalPass : trimmedCode;
      await persistEncryptedVaultSecret(targetUserId, decryptedSecret, persistCredential);

      // 4. Execute initial encrypted sync pass (if relay hits free-tier limit or is unconfigured, preserve paired vault for .pfsync zero-server sync)
      const syncRes = await executeSync({
        vault,
        secret: decryptedSecret,
      });

      const isRelayLimitFallback =
        !syncRes.success &&
        (syncRes.code === 'RELAY_STORAGE_NOT_CONFIGURED' ||
          syncRes.code === 'RELAY_QUOTA_EXCEEDED' ||
          syncRes.code === 'RATE_LIMITED');

      if (!syncRes.success && !isRelayLimitFallback) {
        throw new Error(syncRes.error || 'Initial sync failed. Check relay connection.');
      }

      const existingSettings = await db.settings.get(targetUserId);
      if (!existingSettings) {
        await db.settings.put({
          userId: targetUserId,
          theme: 'light',
          currency: 'INR',
          autoLockMinutes: 0,
          backupReminderDays: 7,
        });
      }

      await reloadUserSettings();
      clearHashFromUrl();

      pushToast({
        message: isRelayLimitFallback
          ? 'Vault paired! Cloud relay is at free-tier limit or offline — use Settings → Offline & Sync to import a .pfsync file.'
          : `Paired successfully! Synced ${syncRes.pulledCount} remote and ${syncRes.pushedCount} local record(s).`,
      });

      onSuccess();
      onClose();
    } catch (err) {
      if (createdNewUserId) {
        try {
          await db.users.delete(createdNewUserId);
          await db.settings.delete(createdNewUserId);
          await db.auditLogs.where('userId').equals(createdNewUserId).delete();
          await db.syncVaults.where('userId').equals(createdNewUserId).delete();
          clearEncryptedVaultSecret(createdNewUserId);
        } catch {
          // Best-effort rollback
        }
        logout();
        await refreshUsers();
      }
      setError((err as Error).message || 'Failed to complete pairing');
    } finally {
      setSyncing(false);
    }
  };

  const handleDismiss = () => {
    clearHashFromUrl();
    onClose();
  };

  return (
    <Modal
      isOpen={!!payload}
      onClose={handleDismiss}
      title="Phone Enclave Pairing"
      subtitle="Single-Password Apple Enclave Sync"
      maxWidth="md"
      appearance="apple-developer"
    >
      <form onSubmit={handleConfirmPairing} className="space-y-3 sm:space-y-3.5 text-center">
        <div className="inline-flex flex-col items-center gap-2">
          <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-tr from-[#0071E3] via-[#3B82F6] to-[#7C3AED] flex items-center justify-center text-white shadow-[0_12px_30px_-6px_rgba(59,130,246,0.55)] animate-dialog-in">
            <Smartphone className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/[0.12] text-[10.5px] font-semibold text-sky-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-pulse" />
            Zero-Knowledge Single Access
          </span>
        </div>

        <div>
          <h3 className="text-base sm:text-lg font-bold tracking-tight text-white">
            Pair with {payload.userName}?
          </h3>
          <p className="text-xs text-slate-300/85 mt-1 max-w-sm mx-auto leading-relaxed">
            {currentUser
              ? 'Enter the pairing password/PIN from your primary device to decrypt and sync your ledger.'
              : 'Enter ONE pairing password/PIN from your primary device to decrypt, create your phone lock, and sync automatically.'}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-white/[0.05] border border-white/[0.11] text-left space-y-1.5 text-xs backdrop-blur-xl">
          <div className="flex justify-between text-slate-400">
            <span>Vault ID:</span>
            <span className="font-mono text-white font-semibold">
              {payload.vaultId.slice(0, 12)}...
            </span>
          </div>
          <div className="flex justify-between text-slate-400 gap-3">
            <span className="shrink-0">Relay Endpoint:</span>
            <span className="font-mono text-sky-200 truncate text-right">
              {payload.remoteUrl}
            </span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Encryption:</span>
            <span className="text-emerald-300 font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> PIN-Protected AES-256-GCM
            </span>
          </div>
        </div>

        {payload.rejectedRelayUrl && (
          <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-200 text-xs font-semibold text-left flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
            <span>
              Blocked untrusted relay URL from QR link and defaulted to your local origin ({payload.remoteUrl}).
            </span>
          </div>
        )}

        {payload.isExternalRelay && (
          <label className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-100 text-xs text-left flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmExternalRelay}
              onChange={(e) => setConfirmExternalRelay(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-amber-300 text-[#0071E3] focus:ring-[#0071E3] shrink-0"
            />
            <span>
              <strong>External relay warning:</strong> This link points to a third-party relay host{' '}
              <span className="font-mono text-amber-200">{payload.remoteUrl}</span>. Confirm you trust this relay to carry your encrypted ciphertext batches.
            </span>
          </label>
        )}

        {/* Single Access Password / Pairing PIN */}
        {!syncing && !payload.isExpired && !isLegacyRejected && (
          <div className="text-left p-3.5 rounded-2xl bg-[#0071E3]/15 border border-[#60A5FA]/35 space-y-2.5">
            {!currentUser && usersList.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold text-slate-200 mb-1">
                  Destination Profile on Phone
                </label>
                <select
                  value={selectedExistingUserId}
                  onChange={(e) => {
                    setSelectedExistingUserId(e.target.value);
                    setNeedLegacyLocalPass(false);
                    setError('');
                  }}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#050814]/85 border border-white/[0.15] text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                >
                  <option value="new">+ Create Synced Profile ({payload.userName})</option>
                  {usersList.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.id === matchedVaultUserId
                        ? `Re-pair & Sync ${u.displayName} (@${u.username}) • 1-Step PIN`
                        : `Merge into ${u.displayName} (@${u.username})`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-sky-200 mb-1.5">
                Single Pairing PIN / Password (from Primary Device) *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-sky-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showAccessCode ? 'text' : 'password'}
                  minLength={4}
                  required
                  autoFocus
                  autoComplete="one-time-code"
                  placeholder="Enter pairing PIN or password"
                  value={singleAccessCode}
                  onChange={(e) => setSingleAccessCode(e.target.value)}
                  className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-xl bg-[#050814]/85 border border-white/[0.16] font-mono text-sm font-bold tracking-wider text-center text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                />
                <button
                  type="button"
                  onClick={() => setShowAccessCode((v) => !v)}
                  aria-label={showAccessCode ? 'Hide code' : 'Show code'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white p-2 rounded-lg hover:bg-white/[0.08]"
                >
                  {showAccessCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[10.5px] text-slate-300/85 mt-1.5 leading-snug">
                {currentUser
                  ? 'Decrypts your vault secret locally using this single code.'
                  : 'Used once to decrypt your QR vault key AND lock this phone profile.'}
              </p>
            </div>

            {/* Fallback ONLY if merging into an unrelated local profile with a different passphrase */}
            {!currentUser &&
              needLegacyLocalPass &&
              selectedExistingUserId !== 'new' &&
              matchedVaultUserId !== selectedExistingUserId && (
              <div className="pt-1 border-t border-white/[0.1]">
                <label className="block text-[11px] font-bold text-amber-200 mb-1.5">
                  Existing Profile&apos;s Previous Passphrase *
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-amber-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={4}
                    placeholder="Enter existing profile passphrase..."
                    value={legacyLocalPass}
                    onChange={(e) => setLegacyLocalPass(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-xl bg-[#050814]/85 border border-amber-400/35 text-xs font-semibold text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {isLegacyRejected && (
          <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-semibold">
            Blocked insecure legacy pairing link: this link exposes unencrypted secrets without PIN protection. Please scan a fresh QR code from your primary device.
          </div>
        )}

        {syncing && (
          <div className="p-3.5 rounded-2xl bg-[#0071E3]/15 border border-[#60A5FA]/35 text-xs font-semibold text-sky-200 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Decrypting &amp; importing your encrypted financial ledger...</span>
          </div>
        )}

        {payload.isExpired && (
          <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-semibold">
            This pairing QR code has expired (10-minute security limit). Please generate a fresh code on your primary device.
          </div>
        )}

        {error && (
          <div
            ref={errorBannerRef}
            className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-semibold text-left"
          >
            {error}
          </div>
        )}

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleDismiss}
            disabled={syncing}
            className="flex-1 min-h-[44px] py-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.12] text-xs font-semibold text-slate-200 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={syncing || !!payload.isExpired || isLegacyRejected || (Boolean(payload.isExternalRelay) && !confirmExternalRelay)}
            className="flex-[1.35] min-h-[44px] py-2.5 px-4 rounded-full bg-[#0071E3] hover:bg-[#0077ED] disabled:opacity-50 text-white text-xs font-semibold shadow-lg shadow-[#0071E3]/35 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            {syncing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Pairing &amp; Syncing...
              </>
            ) : (
              <>
                Decrypt &amp; Pair Vault
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};

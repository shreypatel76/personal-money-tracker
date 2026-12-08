import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Modal } from '../Modal';
import { generateQRCodeSVG } from '../../utils/qrCode';
import {
  getOrCreateUserVault,
  generateProtectedPairingUrl,
  generateProtectedManualCode,
  generateOneTimePairingPin,
  revokePairedDevice,
  rekeyVault,
  secretToMnemonic,
  discoverNetworkOrigins,
  isLoopbackHostname,
  isPrivateLanHostname,
  getSavedCustomOrigin,
  setSavedCustomOrigin,
  getSavedCustomRelayUrl,
  type NetworkDiscoveryResult,
} from '../../services/vaultManager';
import {
  executeSync,
  countPendingLocalChanges,
  exportEncryptedSyncFile,
} from '../../services/syncEngine';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../ui';
import type { SyncVault } from '../../types';
import {
  Copy,
  Check,
  Shield,
  Smartphone,
  Laptop,
  Key,
  Trash2,
  RefreshCw,
  Wifi,
  AlertTriangle,
  HelpCircle,
  UploadCloud,
  Globe,
  CheckCircle2,
  Eye,
  EyeOff,
  Download,
} from 'lucide-react';

interface DevicePairingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DevicePairingModal: React.FC<DevicePairingModalProps> = ({ isOpen, onClose }) => {
  const { currentUser } = useAuth();
  const pushToast = useToast();

  const [vault, setVault] = useState<SyncVault | null>(null);
  const [secret, setSecret] = useState<string>('');
  const [networkInfo, setNetworkInfo] = useState<NetworkDiscoveryResult | null>(null);
  const [activeOrigin, setActiveOrigin] = useState<string>('');
  const [customUrlInput, setCustomUrlInput] = useState<string>('');
  const [isEditingOrigin, setIsEditingOrigin] = useState(false);

  const [pairingUrl, setPairingUrl] = useState<string>('');
  const [manualCode, setManualCode] = useState<string>('');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [oneTimePin, setOneTimePin] = useState<string>(() => generateOneTimePairingPin());
  const [showPin, setShowPin] = useState(false);
  const [isCustomPassMode, setIsCustomPassMode] = useState(false);
  const [customPassDraft, setCustomPassDraft] = useState('');

  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isPushingSnapshot, setIsPushingSnapshot] = useState(false);
  const [snapshotStatus, setSnapshotStatus] = useState<'idle' | 'syncing' | 'ready' | 'error'>('idle');
  const [snapshotError, setSnapshotError] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [rekeying, setRekeying] = useState(false);
  const [showMnemonic, setShowMnemonic] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<{ id: string; name: string } | null>(null);
  const [confirmRekey, setConfirmRekey] = useState(false);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const rebuildPairingCodes = useCallback(
    async (v: SyncVault, s: string, originToUse: string, pinToUse: string) => {
      if (!currentUser) return;
      const userName = currentUser.displayName || currentUser.username;
      const [url, code] = await Promise.all([
        generateProtectedPairingUrl({
          vault: v,
          secret: s,
          userName,
          oneTimePin: pinToUse,
          originOverride: originToUse,
        }),
        generateProtectedManualCode({
          vault: v,
          secret: s,
          userName,
          oneTimePin: pinToUse,
          originOverride: originToUse,
        }),
      ]);
      if (!mountedRef.current) return;
      setPairingUrl(url);
      setManualCode(code);
      setQrSvg(generateQRCodeSVG(url, 220));
    },
    [currentUser]
  );

  const resolveRelayForPush = useCallback(
    (originToUse: string, net: NetworkDiscoveryResult | null): string => {
      const customRelay = getSavedCustomRelayUrl();
      if (customRelay) return customRelay;

      const winOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      const isLocalTarget =
        !originToUse ||
        isLocalhostUrl(originToUse) ||
        Boolean(net?.recommendedOrigins.includes(originToUse));

      if (isLocalTarget && winOrigin) {
        return winOrigin;
      }
      return originToUse || winOrigin;
    },
    []
  );

  const pushFullSnapshot = useCallback(
    async (
      v: SyncVault,
      s: string,
      originToUse: string,
      pinToUse: string,
      net: NetworkDiscoveryResult | null,
      silent = false
    ) => {
      if (!currentUser) return;
      try {
        if (mountedRef.current) {
          setIsPushingSnapshot(true);
          setSnapshotStatus('syncing');
          setSnapshotError('');
        }

        const relayOrigin = resolveRelayForPush(originToUse, net);
        const effectiveVault: SyncVault = { ...v, remoteUrl: relayOrigin };
        const res = await executeSync({ vault: effectiveVault, secret: s, forceFullPush: true });
        if (!res.success) {
          throw new Error(res.error || 'Snapshot upload failed');
        }

        const { vault: refreshedVault } = await getOrCreateUserVault(currentUser.id);
        if (!mountedRef.current) return;

        setVault(refreshedVault);
        setPendingCount(0);
        setSnapshotStatus('ready');
        await rebuildPairingCodes(refreshedVault, s, originToUse, pinToUse);
        if (!silent) {
          pushToast({
            message: `Encrypted snapshot pushed (${res.pushedCount} records ready for phone)`,
          });
        }
      } catch (err) {
        if (!mountedRef.current) return;
        const msg = (err as Error).message || 'Snapshot upload failed';
        setSnapshotStatus('error');
        setSnapshotError(msg);
        if (!silent) {
          pushToast({ message: `Push failed: ${msg}` });
        }
      } finally {
        if (mountedRef.current) {
          setIsPushingSnapshot(false);
        }
      }
    },
    [currentUser, pushToast, rebuildPairingCodes, resolveRelayForPush]
  );

  useEffect(() => {
    if (!isOpen || !currentUser) return;

    let active = true;
    setLoading(true);
    setSnapshotStatus('idle');
    setSnapshotError('');
    setShowPin(false);
    setIsCustomPassMode(false);
    setCustomPassDraft('');
    const freshPin = generateOneTimePairingPin();
    setOneTimePin(freshPin);

    Promise.all([getOrCreateUserVault(currentUser.id), discoverNetworkOrigins()])
      .then(async ([{ vault: v, secret: s }, net]) => {
        if (!active) return;
        setVault(v);
        setSecret(s);
        setNetworkInfo(net);

        const pending = await countPendingLocalChanges(v);
        if (active) setPendingCount(pending);

        // Determine best reachable phone origin (avoid stale DHCP LAN IPs and localhost)
        const savedOrigin = getSavedCustomOrigin();
        const winOrigin = typeof window !== 'undefined' ? window.location.origin : '';
        const winHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

        let resolvedOrigin = winOrigin;
        if (savedOrigin && !isLocalhostUrl(savedOrigin)) {
          let savedHost = '';
          try {
            savedHost = new URL(savedOrigin).hostname;
          } catch {}

          const isStalePrivateIp =
            isPrivateLanHostname(savedHost) &&
            net.recommendedOrigins.length > 0 &&
            !net.recommendedOrigins.includes(savedOrigin);

          if (!isStalePrivateIp) {
            resolvedOrigin = savedOrigin;
          } else if (net.recommendedOrigins.length > 0) {
            resolvedOrigin = net.recommendedOrigins[0];
          }
        } else if (isLoopbackHostname(winHost) && net.recommendedOrigins.length > 0) {
          resolvedOrigin = net.recommendedOrigins[0];
        }

        setActiveOrigin(resolvedOrigin);
        setCustomUrlInput(resolvedOrigin);
        await rebuildPairingCodes(v, s, resolvedOrigin, freshPin);
        if (!active) return;
        setLoading(false);

        // Automatically push an encrypted full snapshot so scanning the QR code works immediately
        await pushFullSnapshot(v, s, resolvedOrigin, freshPin, net, true);
      })
      .catch((err) => {
        console.error('[Pairing] Vault load error:', err);
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, currentUser, rebuildPairingCodes, pushFullSnapshot]);

  const handleSelectOrigin = (newOrigin: string) => {
    const clean = newOrigin.trim().replace(/\/+$/, '');
    if (!clean) return;
    setActiveOrigin(clean);
    setCustomUrlInput(clean);
    setSavedCustomOrigin(clean);
    setIsEditingOrigin(false);
    if (vault && secret) {
      void rebuildPairingCodes(vault, secret, clean, oneTimePin);
    }
  };

  const handleRotateOneTimePin = () => {
    const nextPin = generateOneTimePairingPin();
    setOneTimePin(nextPin);
    setShowPin(false);
    setIsCustomPassMode(false);
    setCustomPassDraft('');
    if (vault && secret) {
      void rebuildPairingCodes(vault, secret, activeOrigin, nextPin);
    }
    pushToast({ message: 'Generated fresh One-Time Pairing PIN & encrypted QR' });
  };

  const handleApplyCustomPairingPassword = () => {
    const trimmed = customPassDraft.trim();
    if (trimmed.length < 4) {
      pushToast({ message: 'Pairing password must be at least 4 characters' });
      return;
    }
    setOneTimePin(trimmed);
    setIsCustomPassMode(false);
    setShowPin(false);
    if (vault && secret) {
      void rebuildPairingCodes(vault, secret, activeOrigin, trimmed);
    }
    pushToast({ message: 'QR code encrypted with your custom single pairing password' });
  };

  const handlePushSnapshot = async () => {
    if (!vault || !secret) return;
    await pushFullSnapshot(vault, secret, activeOrigin, oneTimePin, networkInfo, false);
  };

  const handleDownloadSyncFile = async () => {
    if (!vault || !secret) return;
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
      pushToast({ message: `Exported .pfsync file (${recordCount} encrypted records)` });
    } catch (err) {
      pushToast({ message: `Export failed: ${(err as Error).message}` });
    }
  };

  const handleCopyLink = () => {
    if (!pairingUrl) return;
    navigator.clipboard.writeText(pairingUrl);
    setCopiedLink(true);
    pushToast({ message: 'Pairing URL copied to clipboard' });
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleCopyCode = () => {
    if (!manualCode) return;
    navigator.clipboard.writeText(manualCode);
    setCopiedCode(true);
    pushToast({ message: 'Offline Pairing Code copied! Paste in phone app.' });
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleRevoke = async (deviceId: string, deviceName: string) => {
    if (!vault) return;
    await revokePairedDevice(vault.vaultId, deviceId);
    setVault((prev) =>
      prev
        ? {
            ...prev,
            pairedDevices: prev.pairedDevices?.filter((d) => d.deviceId !== deviceId),
          }
        : prev
    );
    setPendingRevoke(null);
    pushToast({ message: `Revoked access for ${deviceName}` });
  };

  const handleRekey = async () => {
    if (!vault || !currentUser) return;

    try {
      setRekeying(true);
      setConfirmRekey(false);
      const newSecret = await rekeyVault(vault.vaultId, currentUser.id);
      const { vault: updatedVault } = await getOrCreateUserVault(currentUser.id);
      const freshPin = generateOneTimePairingPin();
      setVault(updatedVault);
      setSecret(newSecret);
      setOneTimePin(freshPin);
      setShowPin(false);
      await rebuildPairingCodes(updatedVault, newSecret, activeOrigin, freshPin);
      await pushFullSnapshot(updatedVault, newSecret, activeOrigin, freshPin, networkInfo, true);
      pushToast({ message: 'Vault successfully re-keyed with new encryption keys' });
    } catch (err) {
      pushToast({ message: `Re-key failed: ${(err as Error).message}` });
    } finally {
      setRekeying(false);
    }
  };

  if (!isOpen) return null;

  const isLocalhostSelected = isLocalhostUrl(activeOrigin);
  const isLanHost = (() => {
    try {
      return isPrivateLanHostname(new URL(activeOrigin).hostname);
    } catch {
      return false;
    }
  })();
  const isPublicCloudOrigin = Boolean(activeOrigin) && !isLocalhostSelected && !isLanHost;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Pair Phone via QR Code"
      subtitle="Apple Enclave Pairing • Zero Knowledge"
      maxWidth="2xl"
      appearance="apple-developer"
    >
      <div className="space-y-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-12 space-y-3">
            <RefreshCw className="w-7 h-7 text-[#60A5FA] animate-spin" />
            <p className="text-xs text-slate-400">Discovering local Wi-Fi IP &amp; vault keys...</p>
          </div>
        ) : (
          <>
            {/* Reachable Network Address Selector */}
            <div
              className={`p-3.5 rounded-2xl border space-y-2.5 ${
                isLocalhostSelected
                  ? 'bg-rose-500/15 border-rose-400/30'
                  : 'bg-white/[0.05] border-white/[0.11]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold min-w-0">
                  {isLocalhostSelected ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                      <span className="text-rose-200 leading-snug">
                        Warning: &quot;localhost&quot; won&apos;t load on your phone! Select your Wi-Fi IP below.
                      </span>
                    </>
                  ) : (
                    <>
                      <Wifi className="w-4 h-4 text-sky-400 shrink-0" />
                      <span className="text-white truncate">
                        Phone Access URL:{' '}
                        <span className="font-mono text-sky-300">{activeOrigin}</span>
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsEditingOrigin(!isEditingOrigin)}
                  className="text-[11px] font-semibold text-sky-300 hover:underline shrink-0 flex items-center gap-1"
                >
                  <Globe className="w-3 h-3" />
                  {isEditingOrigin ? 'Cancel' : 'Edit URL'}
                </button>
              </div>

              {/* Discovered LAN IP Pills */}
              {networkInfo && networkInfo.recommendedOrigins.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold text-slate-400 mr-1">Detected IPs:</span>
                  {networkInfo.recommendedOrigins.map((orig, idx) => {
                    const detail = networkInfo.details[idx];
                    const selected = orig === activeOrigin;
                    return (
                      <button
                        key={orig}
                        type="button"
                        onClick={() => handleSelectOrigin(orig)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold transition-all ${
                          selected
                            ? 'bg-[#0071E3] text-white shadow-sm shadow-[#0071E3]/40'
                            : 'bg-white/[0.07] text-slate-200 border border-white/[0.12] hover:border-sky-400'
                        }`}
                      >
                        {orig.replace(/^https?:\/\//, '')}
                        {detail?.name ? ` (${detail.name})` : ''}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Custom URL Editor */}
              {isEditingOrigin && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={customUrlInput}
                    onChange={(e) => setCustomUrlInput(e.target.value)}
                    placeholder="e.g. http://192.168.1.45:3000 or https://your-app.pages.dev"
                    className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#050814]/85 border border-white/[0.15] text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                  />
                  <button
                    type="button"
                    onClick={() => handleSelectOrigin(customUrlInput)}
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-semibold"
                  >
                    Apply
                  </button>
                </div>
              )}
            </div>

            {/* Snapshot Sync Readiness Banner */}
            <div
              className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                snapshotStatus === 'error'
                  ? 'bg-amber-500/15 border-amber-400/30'
                  : snapshotStatus === 'ready'
                  ? 'bg-emerald-500/15 border-emerald-400/30'
                  : 'bg-[#0071E3]/15 border-[#60A5FA]/35'
              }`}
            >
              <div className="text-xs leading-snug flex items-start gap-2">
                {snapshotStatus === 'ready' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : snapshotStatus === 'error' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <RefreshCw className="w-4 h-4 text-sky-400 animate-spin shrink-0 mt-0.5" />
                )}
                <div>
                  <span
                    className={`font-bold block ${
                      snapshotStatus === 'error'
                        ? 'text-amber-200'
                        : snapshotStatus === 'ready'
                        ? 'text-emerald-200'
                        : 'text-sky-100'
                    }`}
                  >
                    {snapshotStatus === 'error'
                      ? 'Cloud Relay Offline or Limit Reached — Zero-Server Mode Ready'
                      : snapshotStatus === 'ready'
                      ? 'Encrypted Snapshot Ready for Phone'
                      : 'Preparing Encrypted Snapshot...'}
                  </span>
                  <span className="text-[11px] text-slate-300/85">
                    {snapshotStatus === 'error'
                      ? `${snapshotError} You can still scan this QR to pair keys, then import the encrypted .pfsync file on your phone with 0 server limits.`
                      : snapshotStatus === 'ready'
                      ? 'Latest balances & transactions are encrypted on the relay. Scan the QR code now.'
                      : pendingCount > 0
                      ? `Encrypting ${pendingCount} local record(s) for zero-knowledge transfer...`
                      : 'Uploading encrypted vault snapshot to relay...'}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {snapshotStatus === 'error' && (
                  <button
                    type="button"
                    onClick={handleDownloadSyncFile}
                    className="px-3.5 py-2 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-amber-100 text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download .pfsync
                  </button>
                )}
                <button
                  type="button"
                  onClick={handlePushSnapshot}
                  disabled={isPushingSnapshot}
                  className="px-3.5 py-2 rounded-full bg-white/[0.1] hover:bg-white/[0.18] disabled:opacity-60 border border-white/[0.15] text-white text-xs font-semibold transition-all flex items-center justify-center gap-1.5 shrink-0 active:scale-[0.97]"
                >
                  {isPushingSnapshot ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="w-3.5 h-3.5 text-sky-300" />
                  )}
                  {isPushingSnapshot ? 'Encrypting...' : 'Refresh Snapshot'}
                </button>
              </div>
            </div>

            {/* QR Display Card */}
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 p-4 sm:p-5 rounded-2xl bg-white/[0.05] border border-white/[0.11]">
              {qrSvg && (
                <div className="p-2.5 rounded-2xl bg-white shadow-[0_12px_32px_rgba(0,0,0,0.55)] shrink-0">
                  <div
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                    className="w-[172px] h-[172px] sm:w-[200px] sm:h-[200px] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                  />
                </div>
              )}

              <div className="space-y-3 flex-1 min-w-0 w-full">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-sky-400" />
                  Scan with Phone Camera
                </h4>
                <ol className="text-xs text-slate-300/90 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    {isPublicCloudOrigin
                      ? 'Works over any Wi-Fi or mobile data connection on HTTPS.'
                      : 'Connect laptop & phone to the same Wi-Fi network.'}
                  </li>
                  <li>Open the phone Camera / Chrome and scan this QR code.</li>
                  <li>Enter ONLY this single Pairing PIN / Password on your phone.</li>
                </ol>

                {secret && (
                  <div className="p-3.5 rounded-2xl bg-[#0071E3]/15 border border-[#60A5FA]/35 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-sky-100">
                      <span>Single Pairing Code / PIN</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowPin((v) => !v)}
                          aria-label={showPin ? 'Hide Pairing Code' : 'Reveal Pairing Code'}
                          title={showPin ? 'Hide PIN / Password' : 'Reveal PIN / Password'}
                          className="p-1.5 rounded-lg hover:bg-white/[0.12] text-sky-300 transition-colors"
                        >
                          {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={handleRotateOneTimePin}
                          aria-label="Generate new One-Time PIN"
                          title="Generate random 6-digit PIN"
                          className="p-1.5 rounded-lg hover:bg-white/[0.12] text-sky-300 transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-base font-extrabold tracking-[0.2em] text-white px-3 py-1 rounded-xl bg-[#050814]/80 border border-white/15 select-all">
                        {showPin ? oneTimePin : '• • • • • •'}
                      </span>
                      {!isCustomPassMode && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomPassDraft('');
                            setIsCustomPassMode(true);
                          }}
                          className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 hover:underline shrink-0"
                        >
                          Set Custom Password
                        </button>
                      )}
                    </div>

                    {isCustomPassMode ? (
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 pt-0.5">
                        <input
                          type="password"
                          value={customPassDraft}
                          autoFocus
                          onChange={(e) => setCustomPassDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleApplyCustomPairingPassword();
                            }
                          }}
                          placeholder="Custom pairing password (4+ chars)"
                          className="flex-1 min-w-[140px] min-h-[34px] px-2.5 py-1 rounded-lg bg-[#050814]/85 border border-white/[0.18] text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCustomPairingPassword}
                          className="min-h-[34px] px-3 rounded-lg bg-[#0071E3] hover:bg-[#0077ED] text-white text-[11px] font-semibold"
                        >
                          Apply
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsCustomPassMode(false)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-slate-300 text-[11px] font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <p className="text-[11px] text-sky-200/85 leading-snug">
                        Enter ONLY this single code on your phone to decrypt, unlock &amp; sync.
                      </p>
                    )}
                  </div>
                )}

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="flex-1 sm:flex-none min-h-[38px] px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white transition-all flex items-center justify-center gap-1.5 active:scale-[0.97]"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedLink ? 'URL Copied' : 'Copy Link'}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="flex-1 sm:flex-none min-h-[38px] px-3.5 py-2 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-xs font-semibold text-white shadow-md shadow-[#0071E3]/30 transition-all flex items-center justify-center gap-1.5 active:scale-[0.97]"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-200" /> : <Key className="w-3.5 h-3.5" />}
                    {copiedCode ? 'Code Copied' : 'Copy PF2 Code'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowHelp(!showHelp)}
                  className="text-[11px] font-semibold text-slate-400 hover:text-sky-300 flex items-center gap-1 pt-0.5"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  {showHelp ? 'Hide connection help' : 'Phone says "Site can\'t be reached"?'}
                </button>
              </div>
            </div>

            {showHelp && (
              <div className="p-3.5 rounded-2xl bg-white/[0.05] border border-white/[0.1] text-xs text-slate-300 space-y-1.5 leading-relaxed">
                <p className="font-bold text-white">Troubleshooting Wi-Fi / Localhost Reachability:</p>
                <p>
                  1. <strong>Windows Firewall:</strong> If your phone times out opening{' '}
                  <span className="font-mono text-sky-300">{activeOrigin}</span>, Windows Firewall may be blocking Node/port 3000 on
                  Public Wi-Fi. Switch your laptop Wi-Fi profile to <em>Private</em> or allow port 3000 inbound TCP.
                </p>
                <p>
                  2. <strong>Free Cloud Hosting (Vercel):</strong> Deploy to Vercel Hobby (free tier) with optional free Upstash Redis (`KV_REST_API_*`), or leave cloud KV empty and sync using <strong>Download .pfsync</strong> above with zero server limits.
                </p>
                <p>
                  3. <strong>Code Fallback:</strong> Tap <strong>Copy PF2 Code</strong> above and paste it directly
                  inside the phone app&apos;s Login screen (&quot;Pair Device with Code / Link&quot;) or Settings.
                </p>
              </div>
            )}

            {/* Security Zero-Knowledge Footer */}
            <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/25 flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <p className="text-[11px] text-emerald-200 leading-relaxed">
                <strong>Zero-Knowledge Guarantee:</strong> The pairing key inside this QR code is encrypted
                with your ephemeral 6-digit One-Time PIN (AES-256-GCM) inside the URL fragment (
                <span className="font-mono">#</span>) — never sent to servers and never valid after 10 minutes.
              </p>
            </div>

            {/* 12-Word Master Recovery Phrase */}
            {secret && (
              <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/25 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5" /> 12-Word Master Recovery Phrase
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowMnemonic(!showMnemonic)}
                    className="text-[11px] text-amber-300 font-semibold hover:underline"
                  >
                    {showMnemonic ? 'Hide Phrase' : 'Reveal Phrase'}
                  </button>
                </div>
                {showMnemonic && (
                  <div className="p-3 rounded-xl bg-[#050814]/85 font-mono text-xs text-white leading-relaxed select-all border border-amber-400/25">
                    {secretToMnemonic(secret)}
                  </div>
                )}
              </div>
            )}

            {/* Paired Devices List */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Authorized Paired Devices ({vault?.pairedDevices?.length || 1})
                </h4>
                <button
                  type="button"
                  onClick={() => setConfirmRekey((prev) => !prev)}
                  disabled={rekeying}
                  className="text-[11px] font-semibold text-rose-400 hover:underline flex items-center gap-1"
                >
                  <Key className="w-3 h-3" />
                  {rekeying ? 'Re-keying...' : 'Re-key Vault'}
                </button>
              </div>

              {confirmRekey && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-rose-200">
                    Re-keying invalidates all currently paired devices until re-paired.
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmRekey(false)}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.08] text-slate-200 font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleRekey}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                    >
                      Confirm Re-key
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {vault?.pairedDevices?.map((device) => (
                  <div
                    key={device.deviceId}
                    className="flex items-center justify-between p-3 rounded-xl bg-white/[0.05] border border-white/[0.09] gap-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#0071E3]/20 text-sky-300 flex items-center justify-center shrink-0">
                        {device.name.toLowerCase().includes('phone') ||
                        device.name.toLowerCase().includes('android') ||
                        device.name.toLowerCase().includes('ios') ? (
                          <Smartphone className="w-4 h-4" />
                        ) : (
                          <Laptop className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs font-bold text-white truncate">{device.name}</p>
                          {device.isCurrent && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#0071E3]/25 text-sky-200 border border-[#60A5FA]/30">
                              This Device
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">
                          Paired: {new Date(device.pairedAt).toLocaleDateString()} • ID: {device.deviceId.slice(0, 8)}...
                        </p>
                      </div>
                    </div>

                    {!device.isCurrent && (
                      pendingRevoke?.id === device.deviceId ? (
                        <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setPendingRevoke(null)}
                            className="px-2 py-1 rounded-lg bg-white/[0.08] text-slate-300 font-semibold"
                          >
                            Keep
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevoke(device.deviceId, device.name)}
                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                          >
                            Revoke
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingRevoke({ id: device.deviceId, name: device.name })}
                          className="p-1.5 text-slate-400 hover:text-rose-400 rounded-lg transition-colors shrink-0"
                          title="Revoke device access"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};

function isLocalhostUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return isLoopbackHostname(u.hostname);
  } catch {
    return url.includes('localhost') || url.includes('127.0.0.1');
  }
}

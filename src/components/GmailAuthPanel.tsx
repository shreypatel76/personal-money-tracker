import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Globe,
  KeyRound,
  Mail,
  ShieldCheck,
  AlertCircle,
  ArrowLeft,
  Send,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db } from '../db';
import { executeSync } from '../services/syncEngine';
import { getSessionVaultSecret } from '../services/vaultManager';
import { validatePasswordStrength } from '../services/serverAuth';
import { playConfirmationSound } from '../utils/soundEffects';
import {
  isGoogleOAuthConfigured,
  isGmailDomain,
  isValidEmailAddress,
  normalizeEmailAddress,
  requestGoogleAccountIdentity,
  sendGmailVerificationOtp,
  verifyGmailVerificationOtp,
  type GoogleAccountIdentity,
} from '../services/gmailAuth';

export const GoogleMarkIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.16-4.06 1.16-3.12 0-5.77-2.11-6.72-4.96H1.27v3.09A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.09C6.23 6.86 8.88 4.75 12 4.75z"
    />
  </svg>
);

interface ContinueWithGmailButtonProps {
  onClick: () => void;
  embedded?: boolean;
  label?: string;
}

export const ContinueWithGmailButton: React.FC<ContinueWithGmailButtonProps> = ({
  onClick,
  embedded = false,
  label = 'Continue with Gmail',
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full py-2.5 px-3.5 rounded-[12px] text-xs font-semibold transition-all flex items-center justify-center gap-2.5 active:scale-[0.98] border ${
      embedded
        ? 'bg-white text-slate-900 border-white/40 hover:bg-slate-100 shadow-sm'
        : 'bg-white dark:bg-[#14161F] text-slate-900 dark:text-white border-slate-200 dark:border-white/[0.12] hover:bg-slate-50 dark:hover:bg-[#1C1F2B] shadow-sm'
    }`}
  >
    <GoogleMarkIcon className="w-4 h-4 flex-shrink-0" />
    <span>{label}</span>
  </button>
);

interface GmailAuthPanelProps {
  embedded?: boolean;
  onBack: () => void;
  onSuccess?: () => void;
}

export const GmailAuthPanel: React.FC<GmailAuthPanelProps> = ({ embedded = false, onBack, onSuccess }) => {
  const { continueWithGmail, usersList } = useAuth();
  const oauthAvailable = isGoogleOAuthConfigured();

  const [verifiedGoogle, setVerifiedGoogle] = useState<GoogleAccountIdentity | null>(null);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [loadDemo, setLoadDemo] = useState(false);
  const [isOAuthBusy, setIsOAuthBusy] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Optional Inbox OTP confirmation step (activated automatically when RESEND_API_KEY is configured)
  const [otpChallengeToken, setOtpChallengeToken] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpTargetEmail, setOtpTargetEmail] = useState('');

  const inputClass = embedded
    ? 'w-full px-3.5 py-2.5 min-h-[42px] rounded-[12px] bg-white/[0.07] border border-white/[0.14] text-base sm:text-xs font-semibold text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0071E3]'
    : 'w-full px-3.5 py-2.5 min-h-[42px] rounded-[14px] bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.1] text-base sm:text-xs font-semibold text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]';

  const labelClass = embedded
    ? 'block text-xs font-semibold text-slate-300 mb-1'
    : 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';

  const matchedLocalProfile = email
    ? usersList.find((u) => u.email && normalizeEmailAddress(u.email) === normalizeEmailAddress(email))
    : undefined;

  const handleGooglePopup = async () => {
    setError('');
    try {
      setIsOAuthBusy(true);
      const identity = await requestGoogleAccountIdentity();
      setVerifiedGoogle(identity);
      setEmail(identity.email);
      if (!displayName) setDisplayName(identity.displayName);
    } catch (err: unknown) {
      setError((err as Error).message || 'Google sign-in failed.');
    } finally {
      setIsOAuthBusy(false);
    }
  };

  const completeGmailSignIn = async (cleanEmail: string, isOtpVerified: boolean) => {
    const res = await continueWithGmail({
      email: cleanEmail,
      passphrase,
      displayName: displayName.trim() || verifiedGoogle?.displayName,
      googleSub: verifiedGoogle?.googleSub,
      avatarUrl: verifiedGoogle?.avatarUrl,
      emailVerified: isOtpVerified || Boolean(verifiedGoogle?.verified),
      isDemo: loadDemo,
    });

    if (!res.success) {
      setError(res.error || 'Could not continue with Gmail.');
      return;
    }

    onSuccess?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = normalizeEmailAddress(verifiedGoogle?.email || email);
    if (!isValidEmailAddress(cleanEmail)) {
      setError('Enter a valid Gmail address (e.g. yourname@gmail.com).');
      return;
    }
    if (!verifiedGoogle && !isGmailDomain(cleanEmail)) {
      setError('Please enter a Gmail address (@gmail.com) or verify via Google Sign-In.');
      return;
    }
    if (passphrase.length < 8) {
      setError('Vault passphrase must be at least 8 characters long.');
      return;
    }

    try {
      setIsSubmitting(true);
      // Dispatch real inbox verification OTP if server has RESEND_API_KEY configured
      if (!matchedLocalProfile?.emailVerified) {
        const otpSend = await sendGmailVerificationOtp(cleanEmail);
        if (otpSend.sent && otpSend.challengeToken) {
          setOtpChallengeToken(otpSend.challengeToken);
          setOtpTargetEmail(cleanEmail);
          setOtpCode('');
          return;
        }
      }
      await completeGmailSignIn(cleanEmail, false);
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not continue with Gmail.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtpAndContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallengeToken) return;
    setError('');
    try {
      setIsSubmitting(true);
      const v = await verifyGmailVerificationOtp(otpTargetEmail, otpCode, otpChallengeToken);
      if (!v.verified) {
        setError(v.error || 'Incorrect verification code.');
        return;
      }
      await completeGmailSignIn(otpTargetEmail, true);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (otpChallengeToken) {
    return (
      <form onSubmit={handleVerifyOtpAndContinue} className="space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#0071E3]" />
            <span className={`font-bold text-sm ${embedded ? 'text-white' : 'text-black dark:text-white'}`}>
              Verify Gmail Inbox Code
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setOtpChallengeToken(null);
              setError('');
            }}
            className={`inline-flex items-center gap-1 text-[11px] font-semibold hover:underline ${
              embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'
            }`}
          >
            <ArrowLeft className="w-3 h-3" />
            Back
          </button>
        </div>

        <p className={`text-[11px] ${embedded ? 'text-sky-200' : 'text-slate-600 dark:text-slate-300'}`}>
          We sent a 6-digit verification code to <strong className="font-bold">{otpTargetEmail}</strong>. Check your Gmail inbox and enter it below.
        </p>

        {error && (
          <div className="p-2.5 rounded-[12px] bg-rose-500/15 text-rose-500 dark:text-rose-300 text-[11px] font-semibold border border-rose-500/25 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className={labelClass}>6-Digit Verification Code *</label>
          <input
            type="text"
            inputMode="numeric"
            pattern="\d{6}"
            maxLength={6}
            required
            autoFocus
            placeholder="000000"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className={`${inputClass} tracking-[0.35em] text-center font-mono text-sm`}
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting || otpCode.length !== 6}
          className="w-full py-2.5 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-semibold text-xs shadow-md shadow-[#0071E3]/30 transition-all disabled:opacity-50"
        >
          {isSubmitting ? 'Verifying & Signing In...' : 'Verify Code & Open Dashboard'}
        </button>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={async () => {
              setError('');
              setIsSubmitting(true);
              try {
                const again = await sendGmailVerificationOtp(otpTargetEmail);
                if (again.sent && again.challengeToken) {
                  setOtpChallengeToken(again.challengeToken);
                } else {
                  setError(again.message || 'Could not resend verification email.');
                }
              } finally {
                setIsSubmitting(false);
              }
            }}
            className={`text-[11px] font-semibold hover:underline ${
              embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'
            }`}
          >
            Resend Code
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={async () => {
              setError('');
              setIsSubmitting(true);
              try {
                await completeGmailSignIn(otpTargetEmail, false);
              } finally {
                setIsSubmitting(false);
              }
            }}
            className={`text-[11px] font-medium hover:underline ${
              embedded ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Skip verification for now
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <GoogleMarkIcon className="w-4 h-4" />
          <span className={`font-bold text-sm ${embedded ? 'text-white' : 'text-black dark:text-white'}`}>
            Continue with Gmail
          </span>
        </div>
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-1 text-[11px] font-semibold hover:underline ${
            embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'
          }`}
        >
          <ArrowLeft className="w-3 h-3" />
          Back
        </button>
      </div>

      {error && (
        <div className="p-2.5 rounded-[12px] bg-rose-500/15 text-rose-500 dark:text-rose-300 text-[11px] font-semibold border border-rose-500/25 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {oauthAvailable ? (
        <button
          type="button"
          onClick={handleGooglePopup}
          disabled={isOAuthBusy}
          className={`w-full py-2.5 px-3 rounded-[12px] border font-semibold flex items-center justify-center gap-2 transition-all ${
            embedded
              ? 'bg-white text-slate-900 border-white/30 hover:bg-slate-100'
              : 'bg-white dark:bg-[#14161F] text-slate-900 dark:text-white border-slate-200 dark:border-white/[0.15] hover:bg-slate-50 dark:hover:bg-[#1D2030]'
          }`}
        >
          <GoogleMarkIcon className="w-4 h-4" />
          <span>
            {isOAuthBusy
              ? 'Connecting to Google...'
              : verifiedGoogle
              ? `Verified: ${verifiedGoogle.email}`
              : 'Verify Google Account with Popup'}
          </span>
        </button>
      ) : (
        <div
          className={`p-2.5 rounded-[12px] border text-[11px] leading-relaxed flex items-start gap-2 ${
            embedded
              ? 'bg-sky-500/10 border-sky-400/25 text-sky-200'
              : 'bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800/40 text-sky-800 dark:text-sky-300'
          }`}
        >
          <Globe className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
          <span>
            Enter the same Gmail &amp; Vault Passphrase on any device or browser to unlock your encrypted cloud ledger.
          </span>
        </div>
      )}

      <div>
        <label className={labelClass}>Gmail Address *</label>
        <div className="relative">
          <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="email"
            required
            readOnly={Boolean(verifiedGoogle)}
            placeholder="yourname@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${inputClass} pl-9`}
          />
        </div>
        {matchedLocalProfile && (
          <p className="text-[10.5px] text-emerald-500 font-semibold mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            Matches existing local profile @{matchedLocalProfile.username}
          </p>
        )}
      </div>

      {!matchedLocalProfile && (
        <div>
          <label className={labelClass}>Profile Name (for new account)</label>
          <input
            type="text"
            placeholder="e.g. Shrey Patel"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className={inputClass}
          />
        </div>
      )}

      <div>
        <label className={labelClass}>Vault / Master Passphrase *</label>
        <div className="relative">
          <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="password"
            required
            placeholder="Min 8 characters (same key across devices)"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            className={`${inputClass} pl-9`}
          />
        </div>
      </div>

      {!matchedLocalProfile && (
        <div
          className={`flex items-center gap-2 p-2 rounded-[12px] border ${
            embedded ? 'bg-white/[0.04] border-white/[0.1]' : 'bg-slate-50 dark:bg-[#0D0E14] border-slate-200 dark:border-white/[0.08]'
          }`}
        >
          <input
            type="checkbox"
            id={embedded ? 'gmailDemoCheckEmbedded' : 'gmailDemoCheck'}
            checked={loadDemo}
            onChange={(e) => setLoadDemo(e.target.checked)}
            className="w-3.5 h-3.5 rounded text-[#0071E3] focus:ring-[#0071E3]"
          />
          <label
            htmlFor={embedded ? 'gmailDemoCheckEmbedded' : 'gmailDemoCheck'}
            className={`text-[11px] cursor-pointer select-none ${embedded ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'}`}
          >
            Load sample wallets &amp; entries if no remote Gmail cloud data exists yet
          </label>
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-2.5 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-semibold text-xs shadow-md shadow-[#0071E3]/30 transition-all disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98]"
      >
        <Cloud className="w-4 h-4" />
        {isSubmitting
          ? 'Syncing Gmail Vault...'
          : matchedLocalProfile
          ? 'Unlock & Sync with Gmail'
          : 'Continue with Gmail'}
      </button>
    </form>
  );
};

interface LinkGmailCardProps {
  onStatus: (status: { type: 'success' | 'error'; text: string }) => void;
}

export const LinkGmailCard: React.FC<LinkGmailCardProps> = ({ onStatus }) => {
  const { currentUser, linkGmailToCurrentUser, markEmailVerified } = useAuth();
  const oauthAvailable = isGoogleOAuthConfigured();

  const [gmailInput, setGmailInput] = useState(currentUser?.email || '');
  const [passphrase, setPassphrase] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [verifiedGoogle, setVerifiedGoogle] = useState<GoogleAccountIdentity | null>(null);
  const [isLinking, setIsLinking] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);

  const [otpChallengeToken, setOtpChallengeToken] = useState<string | null>(null);
  const [otpTargetEmail, setOtpTargetEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);

  const isPassphraseWeakForServer =
    passphrase.length >= 8 && !validatePasswordStrength(passphrase).valid;

  const handleGoogleSelect = async () => {
    try {
      setIsLinking(true);
      const identity = await requestGoogleAccountIdentity();
      setVerifiedGoogle(identity);
      setGmailInput(identity.email);
      onStatus({
        type: 'success',
        text: `Google verified ${identity.email}. Confirm your Master Passphrase below to bind cloud sync.`,
      });
    } catch (err: unknown) {
      onStatus({ type: 'error', text: (err as Error).message || 'Google Sign-In failed.' });
    } finally {
      setIsLinking(false);
    }
  };

  const triggerInboxOtp = async (targetEmail: string, baseSuccessMsg: string) => {
    const otpRes = await sendGmailVerificationOtp(targetEmail);
    if (otpRes.sent && otpRes.challengeToken) {
      setOtpChallengeToken(otpRes.challengeToken);
      setOtpTargetEmail(targetEmail);
      setOtpCode('');
      onStatus({
        type: 'success',
        text: `${baseSuccessMsg} Verification email sent to ${targetEmail} — enter the 6-digit code below.`,
      });
      return;
    }

    onStatus({
      type: 'success',
      text: `${baseSuccessMsg} ${otpRes.message || 'Inbox confirmation emails require RESEND_API_KEY in .env or Vercel env vars.'}`,
    });
  };

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = normalizeEmailAddress(verifiedGoogle?.email || gmailInput);
    if (!isValidEmailAddress(targetEmail)) {
      onStatus({ type: 'error', text: 'Enter a valid Gmail address (e.g. yourname@gmail.com).' });
      return;
    }
    if (!verifiedGoogle && !isGmailDomain(targetEmail)) {
      onStatus({ type: 'error', text: 'Enter a valid @gmail.com address or verify with Google Sign-In.' });
      return;
    }

    try {
      setIsLinking(true);
      const res = await linkGmailToCurrentUser({
        email: targetEmail,
        passphrase,
        cloudPassword: cloudPassword.trim() || undefined,
        googleSub: verifiedGoogle?.googleSub,
        avatarUrl: verifiedGoogle?.avatarUrl,
      });
      if (!res.success) {
        onStatus({ type: 'error', text: res.error || 'Failed to link Gmail account.' });
        return;
      }
      setPassphrase('');
      setCloudPassword('');
      playConfirmationSound();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pf-sync-completed'));
      }
      const baseMsg = `Gmail (${targetEmail}) linked to @${currentUser?.username}. ${res.syncMessage || ''}`.trim();
      await triggerInboxOtp(targetEmail, baseMsg);
    } catch (err: unknown) {
      onStatus({ type: 'error', text: (err as Error).message || 'Failed to link Gmail account.' });
    } finally {
      setIsLinking(false);
    }
  };

  const handleSyncNowClick = async () => {
    if (!currentUser) return;
    setIsSyncingNow(true);
    try {
      const vault = await db.syncVaults.where('userId').equals(currentUser.id).first();
      const secret = getSessionVaultSecret(currentUser.id);
      if (!vault || !secret) {
        onStatus({
          type: 'error',
          text: 'Verify your passphrase below once to unlock the encrypted cloud vault before syncing.',
        });
        return;
      }
      const res = await executeSync({ vault, secret, forceFullPush: false });
      if (!res.success) {
        onStatus({
          type: 'error',
          text: res.error || 'Cloud relay is unavailable or KV storage is not configured.',
        });
        return;
      }
      playConfirmationSound();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('pf-sync-completed'));
      }
      onStatus({
        type: 'success',
        text: `Synced across devices (${res.pushedCount} pushed, ${res.pulledCount} pulled).`,
      });
    } finally {
      setIsSyncingNow(false);
    }
  };

  const handleVerifyInboxCode = async () => {
    if (!otpChallengeToken || otpCode.length !== 6) return;
    try {
      setIsVerifyingOtp(true);
      const res = await verifyGmailVerificationOtp(otpTargetEmail, otpCode, otpChallengeToken);
      if (!res.verified) {
        onStatus({ type: 'error', text: res.error || 'Incorrect 6-digit verification code.' });
        return;
      }
      await markEmailVerified(otpTargetEmail);
      setOtpChallengeToken(null);
      setOtpCode('');
      onStatus({ type: 'success', text: `Gmail inbox (${otpTargetEmail}) verified cleanly.` });
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  return (
    <div className="p-5 space-y-4">
      <form onSubmit={handleLinkSubmit} className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-[var(--border)] flex items-center justify-center">
              <GoogleMarkIcon className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-[var(--text)]">
                {currentUser?.authProvider === 'gmail' && currentUser.email
                  ? `Linked Gmail: ${currentUser.email}`
                  : 'No Gmail Cloud Login Linked Yet'}
              </h4>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Sign in with Gmail &amp; your Master Passphrase from any browser or phone to restore and sync this ledger.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {currentUser?.emailVerified && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/25">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Inbox Verified
              </span>
            )}
            {currentUser?.serverUserId && currentUser?.cloudVaultId ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                <ShieldCheck className="w-3.5 h-3.5" />
                Anywhere Access Active
              </span>
            ) : currentUser?.authProvider === 'gmail' && currentUser.cloudVaultId ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
                <AlertCircle className="w-3.5 h-3.5" />
                Local Only — Link Below for Cloud Auth
              </span>
            ) : null}
          </div>
        </div>

        {oauthAvailable && (
          <button
            type="button"
            onClick={handleGoogleSelect}
            disabled={isLinking}
            className="btn-secondary text-xs w-full sm:w-auto flex items-center justify-center gap-2"
          >
            <GoogleMarkIcon className="w-4 h-4" />
            {verifiedGoogle ? `Verified: ${verifiedGoogle.email}` : 'Choose Gmail via Google Sign-In'}
          </button>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1.5">
              Gmail Address *
            </label>
            <input
              type="email"
              required
              readOnly={Boolean(verifiedGoogle)}
              value={gmailInput}
              onChange={(e) => setGmailInput(e.target.value)}
              placeholder="yourname@gmail.com"
              className="input-field"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1.5">
              Verify Current Passphrase *
            </label>
            <input
              type="password"
              required
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Current profile passphrase"
              className="input-field text-base sm:text-xs"
            />
          </div>
        </div>

        {isPassphraseWeakForServer && (
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1.5">
              Cloud Login Password (min 8 chars + letter &amp; number/symbol) *
            </label>
            <input
              type="password"
              required
              value={cloudPassword}
              onChange={(e) => setCloudPassword(e.target.value)}
              placeholder="Strong password used when signing in from another device"
              className="input-field text-base sm:text-xs"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-[11px] text-[var(--text-tertiary)]">
            Zero-knowledge encrypted — access this exact Gmail ID anytime from any phone or laptop.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {currentUser?.cloudVaultId && (
              <button
                type="button"
                disabled={isSyncingNow || isLinking}
                onClick={() => void handleSyncNowClick()}
                className="btn-secondary text-xs flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingNow ? 'animate-spin' : ''}`} />
                {isSyncingNow ? 'Syncing...' : 'Sync Now'}
              </button>
            )}
            {currentUser?.authProvider === 'gmail' && currentUser.email && !currentUser.emailVerified && (
              <button
                type="button"
                disabled={isLinking}
                onClick={() => triggerInboxOtp(currentUser.email!, `Checking inbox verification for ${currentUser.email}.`)}
                className="btn-secondary text-xs flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Send Code
              </button>
            )}
            <button type="submit" disabled={isLinking} className="btn-primary flex-shrink-0">
              <Cloud className="w-4 h-4" />
              {isLinking
                ? 'Connecting...'
                : !currentUser?.serverUserId && currentUser?.email
                ? 'Activate Anywhere Cloud Access'
                : currentUser?.serverUserId
                ? 'Update Gmail Link'
                : 'Link Gmail Account'}
            </button>
          </div>
        </div>
      </form>

      {otpChallengeToken && (
        <div className="p-3.5 rounded-2xl bg-[var(--elevated)] border border-[var(--border)] flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[200px]">
            <p className="text-xs font-bold text-[var(--text)]">Enter 6-digit code sent to {otpTargetEmail}</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Check your Gmail inbox (valid 10 minutes)</p>
          </div>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="000000"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="input-field w-32 text-center font-mono tracking-widest"
          />
          <button
            type="button"
            disabled={isVerifyingOtp || otpCode.length !== 6}
            onClick={handleVerifyInboxCode}
            className="btn-primary text-xs"
          >
            {isVerifyingOtp ? 'Verifying...' : 'Verify Code'}
          </button>
        </div>
      )}
    </div>
  );
};

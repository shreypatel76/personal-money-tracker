import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { IsoAppLogo } from '../ui';
import { parsePairingFragment, type ParsedPairingPayload } from '../services/vaultManager';
import { validatePasswordStrength } from '../services/serverAuth';
import { ContinueWithGmailButton, GmailAuthPanel } from '../components/GmailAuthPanel';
import { RestoreAccountPanel } from '../components/RestoreAccountPanel';
import {
  ShieldCheck,
  User,
  ArrowRight,
  UserPlus,
  KeyRound,
  AlertCircle,
  QrCode,
  Mail,
  Eye,
  EyeOff,
  CheckCircle2,
  ArrowLeft,
  Compass,
} from 'lucide-react';

interface AuthScreenProps {
  onOpenPairingPayload?: (payload: ParsedPairingPayload) => void;
  initialShowPair?: boolean;
  initialSelectedUserId?: string | null;
  initialMode?: 'login' | 'signup';
  onBackToLanding?: () => void;
  onEnterGuest?: () => void;
  embedded?: boolean;
  onAuthSuccess?: () => void;
}

type AuthViewMode =
  | 'email_signup'
  | 'email_login'
  | 'forgot_password'
  | 'select_profile'
  | 'enter_password'
  | 'create_profile';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onOpenPairingPayload,
  initialShowPair = false,
  initialSelectedUserId = null,
  initialMode,
  onBackToLanding,
  onEnterGuest,
  embedded = false,
  onAuthSuccess,
}) => {
  const {
    usersList,
    registerUser,
    loginUser,
    registerWithEmail,
    loginWithEmail,
    requestPasswordReset,
    confirmPasswordReset,
  } = useAuth();

  const localVaultUsers = usersList.filter((u) => !u.isGuest && !u.isDeleted);

  const getInitialView = (): AuthViewMode => {
    if (initialSelectedUserId) return 'enter_password';
    if (initialMode === 'signup') return 'email_signup';
    if (initialMode === 'login') return 'email_login';
    return localVaultUsers.length > 0 ? 'email_login' : 'email_signup';
  };

  const [view, setView] = useState<AuthViewMode>(getInitialView);
  const [showPairInput, setShowPairInput] = useState(initialShowPair);
  const [pairCodeInput, setPairCodeInput] = useState('');

  useEffect(() => {
    if (initialShowPair) {
      setShowPairInput(true);
    }
  }, [initialShowPair]);

  useEffect(() => {
    if (initialMode === 'signup') {
      setView('email_signup');
      setError('');
      setStatusNotice('');
    } else if (initialMode === 'login') {
      setView('email_login');
      setError('');
      setStatusNotice('');
    }
  }, [initialMode]);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(initialSelectedUserId);
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (initialSelectedUserId) {
      setSelectedUserId(initialSelectedUserId);
      setView('enter_password');
      setPassword('');
      setError('');
    }
  }, [initialSelectedUserId]);

  // Email Sign Up & Login state
  const [emailInput, setEmailInput] = useState('');
  const [emailDisplayName, setEmailDisplayName] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailConfirmPassword, setEmailConfirmPassword] = useState('');
  const [showEmailPassword, setShowEmailPassword] = useState(false);

  // Forgot / Reset Password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetRecoveryKey, setResetRecoveryKey] = useState('');
  const [resetServerMeta, setResetServerMeta] = useState<{
    configured: boolean;
    recoveryWrappedVaultKey?: string;
    vaultSalt?: string;
  } | null>(null);

  // Local offline profile creation state
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loadDemo, setLoadDemo] = useState(false);

  const [error, setError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [gmailModeOpen, setGmailModeOpen] = useState(false);
  const [restoreModeOpen, setRestoreModeOpen] = useState(false);

  const passwordStrength = validatePasswordStrength(
    view === 'forgot_password' ? resetNewPassword : emailPassword
  );

  const handleSelectProfile = (userId: string) => {
    setSelectedUserId(userId);
    setPassword('');
    setError('');
    setView('enter_password');
  };

  const handleEmailSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusNotice('');

    if (emailPassword !== emailConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    const strength = validatePasswordStrength(emailPassword);
    if (!strength.valid) {
      setError(strength.error || 'Please choose a stronger password.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await registerWithEmail({
        email: emailInput,
        password: emailPassword,
        displayName: emailDisplayName || undefined,
      });
      if (!res.success) {
        setError(res.error || 'Registration failed.');
        return;
      }
      onAuthSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusNotice('');

    try {
      setIsSubmitting(true);
      const res = await loginWithEmail({
        email: emailInput,
        password: emailPassword,
      });
      if (!res.success) {
        setError(res.error || 'Invalid email or password.');
        return;
      }
      onAuthSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusNotice('');
    try {
      setIsSubmitting(true);
      const res = await requestPasswordReset(resetEmail);
      if (res.error) {
        setError(res.error);
        return;
      }
      setResetServerMeta({
        configured: res.configured,
        recoveryWrappedVaultKey: res.recoveryWrappedVaultKey,
        vaultSalt: res.vaultSalt,
      });
      setStatusNotice(res.message);
      if (res.configured && res.sent) {
        setResetStep('confirm');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (resetNewPassword !== resetConfirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    const strength = validatePasswordStrength(resetNewPassword);
    if (!strength.valid) {
      setError(strength.error || 'New password is too weak.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await confirmPasswordReset({
        email: resetEmail,
        code: resetCode,
        newPassword: resetNewPassword,
        recoveryCode: resetRecoveryKey.trim() || undefined,
        recoveryWrappedVaultKey: resetServerMeta?.recoveryWrappedVaultKey,
        vaultSalt: resetServerMeta?.vaultSalt,
      });
      if (!res.success) {
        setError(res.error || 'Failed to verify reset code.');
        return;
      }
      onAuthSuccess?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLocalLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    setError('');

    try {
      setIsSubmitting(true);
      const res = await loginUser(selectedUserId, password);
      if (!res.success) {
        setError(res.error || 'Invalid credentials');
      } else {
        onAuthSuccess?.();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLocalRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Master passphrase must be at least 8 characters long.');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await registerUser({
        username,
        displayName: displayName || username,
        password: newPassword,
        isDemo: loadDemo,
      });

      if (!res.success) {
        setError(res.error || 'Failed to create profile');
      } else {
        onAuthSuccess?.();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedUser = usersList.find((u) => u.id === selectedUserId);

  const cardShellClass = embedded
    ? 'w-full rounded-[24px] ocean-glossy-matte p-4 sm:p-6 relative overflow-hidden text-white'
    : 'w-full max-w-md rounded-[32px] bg-white/95 dark:bg-[#06070B]/95 backdrop-blur-2xl border border-black/[0.06] dark:border-white/[0.12] shadow-2xl p-5 sm:p-8 relative overflow-hidden';

  const labelClass = embedded
    ? 'block text-xs font-semibold text-slate-300 mb-1'
    : 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';

  const inputClass = embedded
    ? 'w-full px-3.5 py-2.5 min-h-[42px] rounded-[12px] bg-white/[0.08] border border-white/[0.16] text-base sm:text-xs font-semibold text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0071E3]'
    : 'w-full px-3.5 py-2.5 min-h-[42px] rounded-[14px] bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.1] text-base sm:text-xs font-semibold text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]';

  const showPrimaryToggle =
    !gmailModeOpen &&
    !restoreModeOpen &&
    view !== 'enter_password' &&
    view !== 'forgot_password';

  const cardInner = (
    <div className={cardShellClass}>
      <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/60 dark:via-white/25 to-transparent pointer-events-none" />

      {onBackToLanding && !embedded && (
        <button
          type="button"
          onClick={onBackToLanding}
          className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-[#0071E3] dark:text-[#2997FF] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Overview
        </button>
      )}

      {/* Brand Header */}
      <div
        className={`flex ${
          embedded ? 'items-center justify-between gap-3 mb-3.5 text-left' : 'flex-col items-center text-center mb-5'
        } relative z-10`}
      >
        <div className={`flex ${embedded ? 'items-center gap-3' : 'flex-col items-center'}`}>
          <IsoAppLogo size={embedded ? 40 : 54} className={embedded ? '' : 'mb-2.5'} />
          <div>
            <h2
              className={`${embedded ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'} font-black ${
                embedded ? 'text-white' : 'text-black dark:text-white'
              } tracking-tight`}
            >
              {embedded ? 'Your Account & Vault' : 'PERSONAL FINANCE'}
            </h2>
            <p
              className={`text-[11px] ${
                embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'
              } font-semibold mt-0.5`}
            >
              Sign up once • Sync across all devices
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold bg-[#34C759]/15 ${
            embedded
              ? 'text-emerald-300 border-[#34C759]/30'
              : 'text-[#248A3D] dark:text-[#30D158] border-[#34C759]/20 mt-2.5'
          } border flex-shrink-0`}
        >
          <ShieldCheck className="w-3.5 h-3.5 stroke-[2.2]" />
          E2EE Sync
        </span>
      </div>

      {/* Responsive Sign Up / Log In / Local Vaults Segmented Toggle */}
      {showPrimaryToggle && (
        <div
          className={`grid ${
            localVaultUsers.length > 0 ? 'grid-cols-3' : 'grid-cols-2'
          } gap-1 p-1 rounded-[14px] mb-4 border ${
            embedded
              ? 'bg-white/[0.06] border-white/[0.12]'
              : 'bg-slate-100 dark:bg-[#0D0E14] border-slate-200/80 dark:border-white/[0.08]'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setError('');
              setStatusNotice('');
              setView('email_signup');
            }}
            className={`py-2 px-2 min-h-[38px] rounded-[10px] text-xs font-bold transition-all ${
              view === 'email_signup'
                ? 'bg-[#0071E3] text-white shadow-sm'
                : embedded
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-black dark:hover:text-white'
            }`}
          >
            Sign Up
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setStatusNotice('');
              setView('email_login');
            }}
            className={`py-2 px-2 min-h-[38px] rounded-[10px] text-xs font-bold transition-all ${
              view === 'email_login'
                ? 'bg-[#0071E3] text-white shadow-sm'
                : embedded
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-black dark:hover:text-white'
            }`}
          >
            Log In
          </button>
          {localVaultUsers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setStatusNotice('');
                setView('select_profile');
              }}
              className={`py-2 px-1.5 min-h-[38px] rounded-[10px] text-xs font-bold transition-all truncate ${
                view === 'select_profile' || view === 'create_profile'
                  ? 'bg-[#0071E3] text-white shadow-sm'
                  : embedded
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-black dark:hover:text-white'
              }`}
            >
              Profiles ({localVaultUsers.length})
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className={`p-3 rounded-[14px] text-xs font-semibold border mb-3.5 flex items-start gap-2 ${
            embedded
              ? 'bg-rose-500/15 text-rose-200 border-rose-400/30'
              : 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
          }`}
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {statusNotice && (
        <div
          className={`p-3 rounded-[14px] text-xs font-medium border mb-3.5 flex items-start gap-2 ${
            embedded
              ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30'
              : 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-500/30'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* 0a. CONTINUE WITH GMAIL VIEW */}
      {gmailModeOpen && (
        <GmailAuthPanel
          embedded={embedded}
          onBack={() => {
            setError('');
            setGmailModeOpen(false);
          }}
          onSuccess={onAuthSuccess}
        />
      )}

      {/* 0b. RECOVER / RESTORE ACCOUNT FROM BACKUP VIEW */}
      {restoreModeOpen && (
        <RestoreAccountPanel
          embedded={embedded}
          onBack={() => {
            setError('');
            setRestoreModeOpen(false);
          }}
          onSuccess={onAuthSuccess}
        />
      )}

      {/* A. EMAIL SIGN UP VIEW */}
      {!gmailModeOpen && !restoreModeOpen && view === 'email_signup' && (
        <div className="space-y-3">
          <form onSubmit={handleEmailSignUpSubmit} className="space-y-2.5 text-xs">
            <div>
              <label className={labelClass}>Email Address *</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className={`${inputClass} pl-10 pr-3.5`}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Full Name</label>
              <input
                type="text"
                autoComplete="name"
                placeholder="e.g. Shrey Patel"
                value={emailDisplayName}
                onChange={(e) => setEmailDisplayName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Create Strong Password *</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showEmailPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  placeholder="Min 8 chars (letter + number or symbol)"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  className={`${inputClass} pl-10 pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowEmailPassword(!showEmailPassword)}
                  aria-label={showEmailPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-200"
                >
                  {showEmailPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {emailPassword && (
                <div className="mt-1.5 space-y-1">
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className={embedded ? 'text-slate-300' : 'text-slate-500'}>
                      Strength: <strong>{passwordStrength.label}</strong>
                    </span>
                    <span className={passwordStrength.valid ? 'text-emerald-400 font-semibold' : 'text-amber-400'}>
                      {passwordStrength.valid ? 'Meets policy' : 'Add letters & numbers'}
                    </span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/15 dark:bg-white/10 overflow-hidden flex gap-0.5">
                    {[1, 2, 3, 4].map((lvl) => (
                      <div
                        key={lvl}
                        className={`h-full flex-1 rounded-full transition-colors ${
                          passwordStrength.score >= lvl
                            ? passwordStrength.score >= 4
                              ? 'bg-emerald-400'
                              : passwordStrength.valid
                              ? 'bg-sky-400'
                              : 'bg-amber-400'
                            : 'bg-slate-400/20'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className={labelClass}>Confirm Password *</label>
              <input
                type={showEmailPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                placeholder="Re-enter password"
                value={emailConfirmPassword}
                onChange={(e) => setEmailConfirmPassword(e.target.value)}
                className={inputClass}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 min-h-[44px] rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-bold text-xs shadow-md shadow-[#0071E3]/30 transition-all disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98]"
            >
              <span>{isSubmitting ? 'Creating Encrypted Account...' : 'Sign Up & Sync Data'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-center gap-2 pt-0.5">
            <div className={`flex-1 h-[1px] ${embedded ? 'bg-white/15' : 'bg-slate-200 dark:bg-white/10'}`} />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              or continue with
            </span>
            <div className={`flex-1 h-[1px] ${embedded ? 'bg-white/15' : 'bg-slate-200 dark:bg-white/10'}`} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <ContinueWithGmailButton
              embedded={embedded}
              onClick={() => {
                setError('');
                setGmailModeOpen(true);
              }}
            />
            <button
              type="button"
              onClick={() => {
                setError('');
                setRestoreModeOpen(true);
              }}
              className={`w-full py-2.5 px-3 min-h-[42px] rounded-[12px] border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                embedded
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                  : 'border-emerald-300 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70'
              }`}
            >
              Restore Backup
            </button>
          </div>
        </div>
      )}

      {/* B. EMAIL LOG IN VIEW */}
      {!gmailModeOpen && !restoreModeOpen && view === 'email_login' && (
        <div className="space-y-3">
          <form onSubmit={handleEmailLoginSubmit} className="space-y-3 text-xs">
            <div>
              <label className={labelClass}>Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className={`${inputClass} pl-10 pr-3.5`}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className={`${labelClass} mb-0`}>Password</label>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStatusNotice('');
                    setResetEmail(emailInput);
                    setResetStep('request');
                    setView('forgot_password');
                  }}
                  className={`text-[11px] font-semibold hover:underline ${
                    embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'
                  }`}
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showEmailPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  placeholder="Enter your password"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  className={`${inputClass} pl-10 pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowEmailPassword(!showEmailPassword)}
                  aria-label={showEmailPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-200"
                >
                  {showEmailPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 min-h-[44px] rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-bold text-xs shadow-md shadow-[#0071E3]/30 transition-all disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98]"
            >
              <span>{isSubmitting ? 'Signing In & Syncing...' : 'Log In & Access Synced Data'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-center gap-2 pt-0.5">
            <div className={`flex-1 h-[1px] ${embedded ? 'bg-white/15' : 'bg-slate-200 dark:bg-white/10'}`} />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              or
            </span>
            <div className={`flex-1 h-[1px] ${embedded ? 'bg-white/15' : 'bg-slate-200 dark:bg-white/10'}`} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <ContinueWithGmailButton
              embedded={embedded}
              onClick={() => {
                setError('');
                setGmailModeOpen(true);
              }}
            />
            <button
              type="button"
              onClick={() => {
                setError('');
                setRestoreModeOpen(true);
              }}
              className={`w-full py-2.5 px-3 min-h-[42px] rounded-[12px] border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                embedded
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                  : 'border-emerald-300 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70'
              }`}
            >
              Restore Backup
            </button>
          </div>
        </div>
      )}

      {/* C. FORGOT / RESET PASSWORD VIEW */}
      {!gmailModeOpen && !restoreModeOpen && view === 'forgot_password' && (
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className={`text-sm font-bold ${embedded ? 'text-white' : 'text-black dark:text-white'}`}>
              Reset Account Password
            </h3>
            <button
              type="button"
              onClick={() => {
                setError('');
                setStatusNotice('');
                setView('email_login');
              }}
              className={`text-xs font-semibold hover:underline ${
                embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'
              }`}
            >
              Back to Log In
            </button>
          </div>

          {resetStep === 'request' ? (
            <form onSubmit={handleRequestResetSubmit} className="space-y-3">
              <p className={embedded ? 'text-slate-300' : 'text-slate-600 dark:text-slate-300'}>
                Enter your registered email address to receive a 6-digit password reset verification code.
              </p>
              <div>
                <label className={labelClass}>Registered Email *</label>
                <input
                  type="email"
                  inputMode="email"
                  required
                  placeholder="you@example.com"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  className={inputClass}
                />
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 min-h-[44px] rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-bold"
              >
                {isSubmitting ? 'Requesting Reset Code...' : 'Send Reset Code'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirmResetSubmit} className="space-y-2.5">
              <div>
                <label className={labelClass}>6-Digit Email Code *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  placeholder="123456"
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className={`${inputClass} tracking-[0.25em] font-mono text-center`}
                />
              </div>

              <div>
                <label className={labelClass}>New Strong Password *</label>
                <input
                  type="password"
                  required
                  placeholder="Min 8 chars (letter + number or symbol)"
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Confirm New Password *</label>
                <input
                  type="password"
                  required
                  placeholder="Re-enter new password"
                  value={resetConfirmPassword}
                  onChange={(e) => setResetConfirmPassword(e.target.value)}
                  className={inputClass}
                />
              </div>

              {resetServerMeta?.recoveryWrappedVaultKey && (
                <div>
                  <label className={labelClass}>
                    Account Recovery Key (Optional — preserves cloud encryption key)
                  </label>
                  <input
                    type="text"
                    placeholder="XXXX-XXXX-XXXX-XXXX-..."
                    value={resetRecoveryKey}
                    onChange={(e) => setResetRecoveryKey(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 min-h-[44px] rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-bold"
              >
                {isSubmitting ? 'Resetting Password...' : 'Verify Code & Reset Password'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* 1. SELECT LOCAL PROFILE VIEW */}
      {!gmailModeOpen && !restoreModeOpen && view === 'select_profile' && (
        <div className="space-y-3">
          <div className="space-y-2 max-h-48 overflow-y-auto no-scrollbar">
            {localVaultUsers.map((user) => (
              <button
                key={user.id}
                onClick={() => handleSelectProfile(user.id)}
                className={`w-full p-3 rounded-[14px] border transition-all flex items-center justify-between group active:scale-[0.99] ${
                  embedded
                    ? 'border-white/[0.1] bg-white/[0.06] hover:bg-[#0071E3]/25 hover:border-[#60A5FA]/50'
                    : 'border-black/[0.04] dark:border-white/[0.1] bg-slate-50/70 dark:bg-[#0D0E14]/90 hover:bg-[#0071E3]/10 dark:hover:bg-[#0071E3]/20 hover:border-[#0071E3]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 bg-gradient-to-br from-[#0071E3] to-[#0051D5] text-white font-bold flex items-center justify-center text-xs shadow-sm flex-shrink-0"
                    style={{ borderRadius: '24%' }}
                  >
                    {user.displayName?.[0]?.toUpperCase() || 'U'}
                  </div>
                  <div className="text-left min-w-0">
                    <h4
                      className={`text-sm font-bold truncate transition-colors ${
                        embedded
                          ? 'text-white group-hover:text-sky-300'
                          : 'text-black dark:text-white group-hover:text-[#0071E3] dark:group-hover:text-[#2997FF]'
                      }`}
                    >
                      {user.displayName}
                    </h4>
                    <p
                      className={`text-[11px] truncate ${
                        embedded ? 'text-slate-400' : 'text-[#8E8E93] dark:text-[#98989D]'
                      }`}
                    >
                      @{user.username}
                      {user.email ? ` • ${user.email}` : ' • Local Vault'}
                    </p>
                  </div>
                </div>
                <ArrowRight
                  className={`w-4 h-4 flex-shrink-0 transition-all group-hover:translate-x-1 ${
                    embedded
                      ? 'text-slate-400 group-hover:text-sky-300'
                      : 'text-[#8E8E93] group-hover:text-[#0071E3] dark:group-hover:text-[#2997FF]'
                  }`}
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setError('');
              setView('create_profile');
            }}
            className={`w-full py-2.5 min-h-[42px] rounded-[12px] border border-dashed text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              embedded
                ? 'border-white/25 text-slate-300 hover:border-sky-400 hover:text-sky-300'
                : 'border-slate-300 dark:border-white/20 hover:border-[#0071E3] text-slate-600 dark:text-slate-300 hover:text-[#0071E3]'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            Create Local Offline Vault
          </button>
        </div>
      )}

      {/* 2. ENTER LOCAL PASSWORD VIEW */}
      {!gmailModeOpen && !restoreModeOpen && view === 'enter_password' && selectedUser && (
        <form onSubmit={handleLocalLoginSubmit} className="space-y-3.5">
          <div
            className={`flex items-center gap-3 p-2.5 rounded-[14px] border ${
              embedded
                ? 'bg-white/[0.06] border-white/[0.1]'
                : 'bg-slate-50 dark:bg-[#0D0E14] border-black/[0.04] dark:border-white/[0.1]'
            }`}
          >
            <div
              className="w-9 h-9 bg-gradient-to-br from-[#0071E3] to-[#0051D5] text-white font-bold flex items-center justify-center text-xs"
              style={{ borderRadius: '24%' }}
            >
              {selectedUser.displayName?.[0]?.toUpperCase() || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className={`text-sm font-bold truncate ${embedded ? 'text-white' : 'text-black dark:text-white'}`}>
                {selectedUser.displayName}
              </h4>
              <p className={`text-[11px] truncate ${embedded ? 'text-slate-400' : 'text-[#8E8E93] dark:text-[#98989D]'}`}>
                @{selectedUser.username}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView('select_profile')}
              className={`text-xs font-semibold hover:underline ${
                embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'
              }`}
            >
              Switch
            </button>
          </div>

          <div>
            <label className={labelClass}>Enter Master Passphrase</label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                autoFocus
                placeholder="Master passphrase"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} pl-10 pr-4 font-bold`}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 min-h-[44px] rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-semibold text-xs shadow-md shadow-[#0071E3]/30 transition-all disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            {isSubmitting ? 'Verifying with Enclave...' : 'Unlock Local Profile'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* 3. CREATE LOCAL OFFLINE PROFILE VIEW */}
      {!gmailModeOpen && !restoreModeOpen && view === 'create_profile' && (
        <form onSubmit={handleLocalRegisterSubmit} className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between mb-1">
            <span className={`font-bold flex items-center gap-1.5 ${embedded ? 'text-white' : 'text-black dark:text-white'}`}>
              <User className="w-3.5 h-3.5 text-[#0071E3]" />
              Local Offline Profile
            </span>
            <button
              type="button"
              onClick={() => setView('email_signup')}
              className={`font-semibold hover:underline ${embedded ? 'text-sky-300' : 'text-[#0071E3]'}`}
            >
              Use Email Sync Instead
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={labelClass}>Username *</label>
              <input
                type="text"
                required
                placeholder="e.g. alex_morgan"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Display Name</label>
              <input
                type="text"
                placeholder="e.g. Alex Morgan"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={labelClass}>Master Passphrase *</label>
              <input
                type="password"
                required
                placeholder="Min 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Confirm Passphrase *</label>
              <input
                type="password"
                required
                placeholder="Confirm password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div
            className={`flex items-center gap-2 p-2 rounded-[12px] border ${
              embedded
                ? 'bg-sky-500/10 border-sky-400/25'
                : 'bg-[#0071E3]/10 dark:bg-[#0071E3]/20 border-[#0071E3]/20'
            }`}
          >
            <input
              type="checkbox"
              id={embedded ? 'loadDemoCheckEmbedded' : 'loadDemoCheck'}
              checked={loadDemo}
              onChange={(e) => setLoadDemo(e.target.checked)}
              className="w-4 h-4 rounded text-[#0071E3] focus:ring-[#0071E3]"
            />
            <label
              htmlFor={embedded ? 'loadDemoCheckEmbedded' : 'loadDemoCheck'}
              className={`text-[11px] cursor-pointer select-none font-medium ${
                embedded ? 'text-sky-200' : 'text-[#0071E3] dark:text-[#2997FF]'
              }`}
            >
              Populate initial sample records
            </label>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 min-h-[44px] rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-semibold text-xs shadow-md shadow-[#0071E3]/30 transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Creating Profile...' : 'Create Local Vault'}
          </button>
        </form>
      )}

      {/* GUEST MODE ENTRY CTA (when available cleanly) */}
      {!gmailModeOpen && !restoreModeOpen && onEnterGuest && (
        <button
          type="button"
          onClick={onEnterGuest}
          className={`mt-3 w-full py-2.5 min-h-[42px] rounded-[12px] text-xs font-semibold flex items-center justify-center gap-2 transition-colors border ${
            embedded
              ? 'border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-slate-200'
              : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-200'
          }`}
        >
          <Compass className="w-3.5 h-3.5 text-sky-400" />
          Explore as Guest (Save Later)
        </button>
      )}

      {/* 4. PAIR EXISTING ACCOUNT VIA CODE OR URL */}
      {onOpenPairingPayload && (
        <div
          className={`mt-3.5 pt-3 border-t ${
            embedded ? 'border-white/[0.1]' : 'border-black/[0.06] dark:border-white/[0.08]'
          }`}
        >
          {!showPairInput ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowPairInput(true);
              }}
              className={`w-full py-2 min-h-[40px] rounded-[12px] text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
                embedded
                  ? 'bg-white/[0.07] hover:bg-white/[0.13] text-sky-300 border border-white/[0.1]'
                  : 'bg-slate-100/80 dark:bg-[#0D0E14] hover:bg-blue-50 dark:hover:bg-[#0071E3]/15 text-[#0071E3] dark:text-[#2997FF]'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              Pair Device with Code / Link
            </button>
          ) : (
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className={`font-bold ${embedded ? 'text-white' : 'text-black dark:text-white'}`}>
                  Import Pairing Code
                </span>
                <button
                  type="button"
                  onClick={() => setShowPairInput(false)}
                  className={`text-xs ${
                    embedded ? 'text-slate-400 hover:text-white' : 'text-[#8E8E93] hover:text-black dark:hover:text-white'
                  }`}
                >
                  Cancel
                </button>
              </div>
              <input
                type="text"
                placeholder="Paste PF2:... code or pairing link"
                value={pairCodeInput}
                onChange={(e) => setPairCodeInput(e.target.value)}
                className={`${inputClass} font-mono`}
              />
              <button
                type="button"
                onClick={() => {
                  const parsed = parsePairingFragment(pairCodeInput);
                  if (!parsed) {
                    setError('Invalid pairing code. Copy the full PF2:... code or pairing URL.');
                    return;
                  }
                  setError('');
                  onOpenPairingPayload(parsed);
                }}
                className="w-full py-2.5 min-h-[42px] rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-semibold"
              >
                Continue Pairing
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (embedded) {
    return cardInner;
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-3 sm:p-4 bg-[#F2F2F7] dark:bg-[#000000] font-sans">
      {cardInner}
    </div>
  );
};

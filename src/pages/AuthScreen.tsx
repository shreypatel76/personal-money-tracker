import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { IsoAppLogo } from '../ui';
import { parsePairingFragment, type ParsedPairingPayload } from '../services/vaultManager';
import {
  ShieldCheck,
  Lock,
  User,
  ArrowRight,
  Sparkles,
  UserPlus,
  KeyRound,
  AlertCircle,
  QrCode,
} from 'lucide-react';

interface AuthScreenProps {
  onOpenPairingPayload?: (payload: ParsedPairingPayload) => void;
  initialShowPair?: boolean;
  initialSelectedUserId?: string | null;
  onBackToLanding?: () => void;
  embedded?: boolean;
  onAuthSuccess?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onOpenPairingPayload,
  initialShowPair = false,
  initialSelectedUserId = null,
  onBackToLanding,
  embedded = false,
  onAuthSuccess,
}) => {
  const { usersList, registerUser, loginUser } = useAuth();
  const [showPairInput, setShowPairInput] = useState(initialShowPair);

  useEffect(() => {
    if (initialShowPair) {
      setShowPairInput(true);
    }
  }, [initialShowPair]);
  const [pairCodeInput, setPairCodeInput] = useState('');

  const isFirstTime = usersList.length === 0;

  // View state: 'select_profile' | 'enter_password' | 'create_profile'
  const [view, setView] = useState<'select_profile' | 'enter_password' | 'create_profile'>(
    initialSelectedUserId ? 'enter_password' : isFirstTime ? 'create_profile' : 'select_profile'
  );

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

  // New user form state
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loadDemo, setLoadDemo] = useState(false); // Default OFF so real profiles start clean (no sample wallets/transactions)

  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSelectProfile = (userId: string) => {
    setSelectedUserId(userId);
    setPassword('');
    setError('');
    setView('enter_password');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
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

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (newPassword.length < 4) {
      setError('Password must be at least 4 characters long.');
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
    ? 'w-full rounded-[24px] ocean-glossy-matte p-5 sm:p-6 relative overflow-hidden text-white'
    : 'w-full max-w-md rounded-[32px] bg-white/85 dark:bg-[#06070B]/95 backdrop-blur-2xl border border-black/[0.06] dark:border-white/[0.12] shadow-2xl p-7 sm:p-9 relative overflow-hidden';

  const labelClass = embedded
    ? 'block text-xs font-semibold text-slate-300 mb-1'
    : 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';

  const inputClass = embedded
    ? 'w-full px-3.5 py-2 rounded-[12px] bg-white/[0.07] border border-white/[0.14] text-xs font-semibold text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0071E3]'
    : 'w-full px-3.5 py-2 rounded-[14px] bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.1] text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]';

  const cardInner = (
    <div className={cardShellClass}>
      {/* Specular Top Shimmer */}
      <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/60 dark:via-white/25 to-transparent pointer-events-none" />

      {onBackToLanding && !embedded && (
        <button
          type="button"
          onClick={onBackToLanding}
          className="mb-3 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0071E3] dark:text-[#2997FF] hover:underline"
        >
          ← Back to Overview
        </button>
      )}

      {/* Brand Header */}
      <div className={`flex ${embedded ? 'items-center justify-between gap-3 mb-4 text-left' : 'flex-col items-center text-center mb-7'} relative z-10`}>
        <div className={`flex ${embedded ? 'items-center gap-3' : 'flex-col items-center'}`}>
          <IsoAppLogo size={embedded ? 42 : 64} className={embedded ? '' : 'mb-3'} />
          <div>
            <h2 className={`${embedded ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'} font-black ${embedded ? 'text-white' : 'text-black dark:text-white'} tracking-tight`}>
              {embedded ? 'Start or Unlock Vault' : 'PERSONAL FINANCE'}
            </h2>
            <p className={`text-[11px] ${embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'} font-semibold mt-0.5`}>
              {embedded ? 'On-Device Secure Enclave' : 'Next-Gen Edition'}
            </p>
          </div>
        </div>

        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-semibold bg-[#34C759]/15 ${embedded ? 'text-emerald-300 border-[#34C759]/30' : 'text-[#248A3D] dark:text-[#30D158] border-[#34C759]/20 mt-3'} border flex-shrink-0`}>
          <ShieldCheck className="w-3.5 h-3.5 stroke-[2.2]" />
          {embedded ? 'Encrypted' : 'Secure Enclave • Offline Encrypted'}
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-[14px] bg-rose-500/15 text-rose-300 text-xs font-semibold border border-rose-400/25 mb-3.5 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. SELECT PROFILE VIEW */}
      {view === 'select_profile' && (
        <div className="space-y-3">
          <span className={`text-xs font-semibold ${embedded ? 'text-slate-300' : 'text-[#8E8E93] dark:text-[#98989D]'} block ${embedded ? 'text-left' : 'text-center mb-2'}`}>
            Select Profile to Unlock
          </span>

          <div className="space-y-2 max-h-48 overflow-y-auto no-scrollbar">
            {usersList.map((user) => (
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
                    <h4 className={`text-sm font-bold truncate transition-colors ${embedded ? 'text-white group-hover:text-sky-300' : 'text-black dark:text-white group-hover:text-[#0071E3] dark:group-hover:text-[#2997FF]'}`}>
                      {user.displayName}
                    </h4>
                    <p className={`text-[11px] truncate ${embedded ? 'text-slate-400' : 'text-[#8E8E93] dark:text-[#98989D]'}`}>
                      @{user.username}
                    </p>
                  </div>
                </div>
                <ArrowRight className={`w-4 h-4 flex-shrink-0 transition-all group-hover:translate-x-1 ${embedded ? 'text-slate-400 group-hover:text-sky-300' : 'text-[#8E8E93] group-hover:text-[#0071E3] dark:group-hover:text-[#2997FF]'}`} />
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              setError('');
              setView('create_profile');
            }}
            className={`w-full py-2.5 rounded-[12px] border border-dashed text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
              embedded
                ? 'border-white/25 text-slate-300 hover:border-sky-400 hover:text-sky-300'
                : 'border-slate-300 dark:border-white/20 hover:border-[#0071E3] text-slate-600 dark:text-slate-300 hover:text-[#0071E3]'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            Create New Profile
          </button>
        </div>
      )}

      {/* 2. ENTER PASSWORD VIEW */}
      {view === 'enter_password' && selectedUser && (
        <form onSubmit={handleLoginSubmit} className="space-y-3.5">
          <div className={`flex items-center gap-3 p-2.5 rounded-[14px] border ${embedded ? 'bg-white/[0.06] border-white/[0.1]' : 'bg-slate-50 dark:bg-[#0D0E14] border-black/[0.04] dark:border-white/[0.1]'}`}>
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
              className={`text-[11px] font-semibold hover:underline ${embedded ? 'text-sky-300' : 'text-[#0071E3] dark:text-[#2997FF]'}`}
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
            className="w-full py-2.5 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-semibold text-xs shadow-md shadow-[#0071E3]/30 transition-all disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            {isSubmitting ? 'Verifying with Enclave...' : 'Unlock Dashboard'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* 3. CREATE PROFILE VIEW */}
      {view === 'create_profile' && (
        <form onSubmit={handleRegisterSubmit} className="space-y-2.5 text-xs">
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
                placeholder="Min 4 characters"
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

          <div className={`flex items-center gap-2 p-2 rounded-[12px] border ${embedded ? 'bg-sky-500/10 border-sky-400/25' : 'bg-[#0071E3]/10 dark:bg-[#0071E3]/20 border-[#0071E3]/20'}`}>
            <input
              type="checkbox"
              id={embedded ? 'loadDemoCheckEmbedded' : 'loadDemoCheck'}
              checked={loadDemo}
              onChange={(e) => setLoadDemo(e.target.checked)}
              className="w-3.5 h-3.5 rounded text-[#0071E3] focus:ring-[#0071E3]"
            />
            <label
              htmlFor={embedded ? 'loadDemoCheckEmbedded' : 'loadDemoCheck'}
              className={`text-[11px] cursor-pointer select-none font-medium ${embedded ? 'text-sky-200' : 'text-[#0071E3] dark:text-[#2997FF]'}`}
            >
              Populate initial sample records (Wallets, Goals & Investments)
            </label>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-semibold text-xs shadow-md shadow-[#0071E3]/30 transition-all disabled:opacity-50 active:scale-[0.98]"
          >
            {isSubmitting ? 'Creating Profile...' : 'Start Now & Open Dashboard'}
          </button>

          {usersList.length > 0 && (
            <button
              type="button"
              onClick={() => setView('select_profile')}
              className={`w-full text-center text-xs pt-0.5 transition-colors ${embedded ? 'text-slate-300 hover:text-sky-300' : 'text-[#8E8E93] hover:text-[#0071E3]'}`}
            >
              Back to Profile Selection
            </button>
          )}
        </form>
      )}

      {/* 4. PAIR EXISTING ACCOUNT VIA CODE OR URL */}
      {onOpenPairingPayload && (
        <div className={`mt-4 pt-3.5 border-t ${embedded ? 'border-white/[0.1]' : 'border-black/[0.06] dark:border-white/[0.08]'}`}>
          {!showPairInput ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowPairInput(true);
              }}
              className={`w-full py-2 rounded-[12px] text-xs font-semibold transition-all flex items-center justify-center gap-2 ${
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
                  className={`text-[11px] ${embedded ? 'text-slate-400 hover:text-white' : 'text-[#8E8E93] hover:text-black dark:hover:text-white'}`}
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
                className="w-full py-2 rounded-[12px] bg-[#0071E3] hover:bg-[#0077ED] text-white font-semibold"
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
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-[#F2F2F7] dark:bg-[#000000] font-sans">
      {cardInner}
    </div>
  );
};

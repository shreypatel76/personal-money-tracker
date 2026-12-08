import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Lock, ArrowRight, LogOut, KeyRound } from 'lucide-react';
import { IsoIcon, IsoSecurityBadge } from '../ui';

export const LockScreen: React.FC = () => {
  const { currentUser, userSettings, unlockApp, logout } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [shakeError, setShakeError] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      setIsUnlocking(true);
      const res = await unlockApp(password);
      if (!res.success) {
        setError(res.error || 'Incorrect password');
        setShakeError(true);
        setTimeout(() => setShakeError(false), 450);
      }
    } finally {
      setIsUnlocking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xl font-sans animate-fade-in">
      <div className={`w-full max-w-sm rounded-[28px] bg-white/85 dark:bg-[#06070B]/95 backdrop-blur-2xl border border-black/[0.06] dark:border-white/[0.12] shadow-2xl p-7 text-center space-y-5 relative overflow-hidden transition-all ${
        shakeError ? 'animate-shake-ios' : 'animate-dialog-in'
      }`}>
        {/* Top Specular Shimmer */}
        <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/50 dark:via-white/20 to-transparent pointer-events-none" />

        <div className="flex justify-center">
          <IsoIcon icon={Lock} theme="iso-security" size="xl" variant="filled" glow={true} floating={true} />
        </div>

        <div>
          <h3 className="text-lg font-extrabold text-black dark:text-white tracking-tight">
            Secure Enclave
          </h3>
          <p className="text-xs text-[#8E8E93] dark:text-[#98989D] mt-0.5">
            Signed in as <strong>{currentUser?.displayName}</strong>
          </p>
          <div className="flex justify-center mt-2">
            <IsoSecurityBadge text="Encrypted Memory Locked" />
          </div>
        </div>

        {error && (
          <div className="p-2.5 rounded-[14px] bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleUnlock} className="space-y-3">
          <div className="relative">
            <KeyRound className="w-4 h-4 text-[#8E8E93] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              required
              autoFocus
              placeholder={userSettings?.useQuickPin ? 'Enter passphrase or Quick PIN' : 'Enter passphrase to unlock'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-[14px] bg-slate-50 dark:bg-[#0D0E14] border border-slate-200 dark:border-white/[0.1] text-xs font-bold text-black dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
            />
          </div>

          <button
            type="submit"
            disabled={isUnlocking}
            className="w-full py-2.5 rounded-[14px] bg-gradient-to-r from-[#0071E3] to-[#0051D5] hover:opacity-95 text-white font-semibold text-xs shadow-md shadow-[#0071E3]/25 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            {isUnlocking ? 'Unlocking...' : 'Unlock'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="pt-2 border-t border-black/[0.04] dark:border-white/[0.06]">
          <button
            type="button"
            onClick={logout}
            className="text-xs text-[#8E8E93] hover:text-[#FF3B30] flex items-center justify-center gap-1.5 mx-auto transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out of this profile
          </button>
        </div>
      </div>
    </div>
  );
};

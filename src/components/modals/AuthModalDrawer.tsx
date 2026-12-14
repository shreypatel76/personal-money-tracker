import React, { useEffect } from 'react';
import { X, Cloud } from 'lucide-react';
import { AuthScreen } from '../../pages/AuthScreen';
import type { ParsedPairingPayload } from '../../services/vaultManager';

interface AuthModalDrawerProps {
  isOpen: boolean;
  initialMode?: 'signup' | 'login';
  isGuestSession?: boolean;
  onClose: () => void;
  onAuthSuccess?: () => void;
  onOpenPairingPayload?: (payload: ParsedPairingPayload) => void;
}

/**
 * Responsive Sign Up / Log In modal (desktop) and bottom sheet drawer (mobile)
 * so guests or landing-page visitors can authenticate and unlock cloud sync without leaving context.
 */
export const AuthModalDrawer: React.FC<AuthModalDrawerProps> = ({
  isOpen,
  initialMode = 'signup',
  isGuestSession = false,
  onClose,
  onAuthSuccess,
  onOpenPairingPayload,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Sign up or log in"
        className="w-full sm:max-w-md max-h-[94dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#0B1020] text-white border border-white/[0.15] shadow-2xl overflow-hidden animate-dialog-in pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-[#0B1020]/95 backdrop-blur-md border-b border-white/[0.1]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#0071E3]/20 border border-[#60A5FA]/35 text-sky-300 flex-shrink-0">
              <Cloud className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                {isGuestSession ? 'Save & Sync Your Guest Data' : 'Save & Sync Across Devices'}
              </p>
              <p className="text-[10.5px] text-slate-300 truncate">
                {isGuestSession
                  ? 'Your current guest entries will stay safe for migration'
                  : 'Create a free account or switch to Log In anytime'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4">
          <AuthScreen
            embedded={true}
            initialMode={initialMode}
            onOpenPairingPayload={(payload) => {
              onClose();
              onOpenPairingPayload?.(payload);
            }}
            onAuthSuccess={() => {
              onClose();
              onAuthSuccess?.();
            }}
          />
        </div>
      </div>
    </div>
  );
};

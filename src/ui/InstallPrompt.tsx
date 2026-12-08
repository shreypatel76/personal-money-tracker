import React, { useState, useEffect } from 'react';
import { Download, X, Share2, PlusSquare } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const InstallPrompt: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    // Check if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) {
      return;
    }

    // Check if user dismissed prompt recently
    const dismissedTime = localStorage.getItem('pf-install-dismissed');
    if (dismissedTime && Date.now() - Number(dismissedTime) < 7 * 86400000) {
      return;
    }

    // Check for iOS Safari
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIosDevice);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsVisible(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    // On iOS Safari, show prompt if in browser mode
    if (isIosDevice && !(window.navigator as unknown as { standalone?: boolean }).standalone) {
      setIsVisible(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleInstallClick = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }

    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsVisible(false);
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setIsVisible(false);
    setShowIOSGuide(false);
    localStorage.setItem('pf-install-dismissed', Date.now().toString());
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 max-w-sm rounded-2xl bg-white/90 dark:bg-[#06070B]/95 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.12] p-4 shadow-2xl animate-dialog-in">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0071E3] to-[#42A5F5] flex items-center justify-center text-white shrink-0 shadow-md shadow-[#0071E3]/20">
          <Download className="w-5 h-5" />
        </div>

        <div className="flex-1 min-w-0 pr-4">
          <h4 className="text-sm font-bold text-black dark:text-white">Install Personal Finance</h4>
          <p className="text-xs text-[#8E8E93] dark:text-[#98989D] mt-0.5 leading-snug">
            Install on your home screen for instantaneous offline loading, full-screen view, and QR sync.
          </p>

          {showIOSGuide && (
            <div className="mt-2.5 p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 text-[11px] text-blue-800 dark:text-blue-300 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <Share2 className="w-3.5 h-3.5" /> Tap Safari Share button
              </div>
              <div className="flex items-center gap-1.5 font-semibold">
                <PlusSquare className="w-3.5 h-3.5" /> Select "Add to Home Screen"
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 mt-3">
            <button
              onClick={handleInstallClick}
              className="px-3.5 py-1.5 rounded-xl bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-semibold shadow-sm transition-all active:scale-[0.97]"
            >
              {isIOS ? 'How to Install' : 'Install App'}
            </button>
            <button
              onClick={handleDismiss}
              className="px-3 py-1.5 rounded-xl text-xs font-medium text-[#8E8E93] hover:text-black dark:hover:text-white transition-colors"
            >
              Not Now
            </button>
          </div>
        </div>

        <button
          onClick={handleDismiss}
          className="text-[#8E8E93] hover:text-black dark:hover:text-white p-1 rounded-lg"
          aria-label="Close install prompt"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

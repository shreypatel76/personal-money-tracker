import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Portal, useBodyScrollLock } from '../ui/Portal';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  appearance?: 'default' | 'apple-developer';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'md',
  appearance = 'default',
}) => {
  // Prevent the page behind the modal from scrolling while it is open.
  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Render nothing at all when closed — no invisible overlay is left mounted.
  if (!isOpen) return null;

  const maxWidthClass = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
  }[maxWidth];

  const isAppleDev = appearance === 'apple-developer';

  return (
    <Portal>
      <div
        className="fixed inset-0 flex items-end sm:items-center justify-center p-2.5 sm:p-4"
        style={{ zIndex: 9999 }}
      >
        {/* Backdrop — covers the full viewport, above any sticky header */}
        <div
          onClick={onClose}
          aria-hidden="true"
          className={`absolute inset-0 animate-fade-in ${
            isAppleDev
              ? 'bg-[#02040A]/85 backdrop-blur-xl'
              : 'bg-black/40 backdrop-blur-sm'
          }`}
          style={
            isAppleDev
              ? {
                  backgroundImage:
                    'radial-gradient(ellipse 70% 50% at 50% 35%, rgba(59, 130, 246, 0.20), rgba(168, 85, 247, 0.14) 45%, rgba(2, 4, 10, 0.9) 85%)',
                }
              : undefined
          }
        />

        {/* Modal Card — bottom-sheet ergonomic on phones, centered dialog on tablet/laptop */}
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`relative w-full ${maxWidthClass} max-h-[92dvh] flex flex-col overflow-hidden rounded-[24px] sm:rounded-[22px] animate-dialog-in ${
            isAppleDev
              ? 'bg-[#03050C]/95 border border-white/[0.15] text-white shadow-[0_32px_72px_-12px_rgba(0,0,0,0.95),0_0_56px_-18px_rgba(59,130,246,0.42),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl'
              : 'bg-white dark:bg-[#07080D] dark:border dark:border-white/[0.12] shadow-2xl dark:shadow-[0_32px_72px_-12px_rgba(0,0,0,0.96)]'
          }`}
        >
          {/* Top Hairline Highlight for Apple Developer Appearance */}
          {isAppleDev && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-sky-300/60 to-transparent"
            />
          )}

          {/* Grab Handle */}
          <div className="flex justify-center pt-3 shrink-0">
            <div
              className={`w-9 h-[5px] rounded-full ${
                isAppleDev ? 'bg-white/25' : 'bg-[#D1D1D6] dark:bg-white/20'
              }`}
            />
          </div>

          {/* Header */}
          <div className="relative flex items-start justify-between px-4 sm:px-6 pt-2 pb-3 shrink-0">
            <div className="flex-1 text-center px-8">
              <h3
                className={`text-[16px] sm:text-[17px] font-semibold tracking-tight ${
                  isAppleDev ? 'text-white' : 'text-black dark:text-white'
                }`}
              >
                {title}
              </h3>
              {subtitle && (
                <p
                  className={`text-[12px] sm:text-[13px] mt-0.5 ${
                    isAppleDev ? 'text-sky-300/85' : 'text-[#8E8E93]'
                  }`}
                >
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className={`absolute top-2 right-3 sm:right-5 w-10 h-10 sm:w-8 sm:h-8 rounded-full flex items-center justify-center active:scale-[0.92] transition-all ${
                isAppleDev
                  ? 'bg-white/[0.1] hover:bg-white/[0.18] text-slate-300 hover:text-white border border-white/10'
                  : 'bg-[#E5E5EA] dark:bg-[#12141B] text-[#8E8E93] dark:text-slate-300 hover:bg-[#D1D1D6] dark:hover:bg-[#1C1F2A] dark:border dark:border-white/[0.08]'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Content — safe-area aware on mobile */}
          <div className="overflow-y-auto px-4 sm:px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6">
            {children}
          </div>
        </div>
      </div>
    </Portal>
  );
};
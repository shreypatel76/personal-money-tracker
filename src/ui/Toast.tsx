import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface ToastInput {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}
interface ToastItem extends ToastInput { id: number }

const ToastContext = createContext<(t: ToastInput) => void>(() => {});
export const useToast = () => useContext(ToastContext);

/** Wrap the app once. Use for "Expense deleted  [Undo]" style feedback. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = useCallback((t: ToastInput) => {
    const id = ++idRef.current;
    setItems((l) => [...l.slice(-2), { ...t, id }]);
    window.setTimeout(() => dismiss(id), t.duration ?? 5000);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 pb-[env(safe-area-inset-bottom)]" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="pf-glass pointer-events-auto flex items-center gap-4 rounded-2xl px-4 py-3 text-sm shadow-apple-lg animate-toast-in">
            <span>{t.message}</span>
            {t.actionLabel && (
              <button
                className="font-semibold text-accent tap-press active:scale-[0.96] transition-transform"
                onClick={() => { t.onAction?.(); dismiss(t.id); }}
              >
                {t.actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

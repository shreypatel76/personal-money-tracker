import { Eye, EyeOff } from 'lucide-react';
import { usePrivacy } from './hooks';

/** Eye button: toggles privacy mode across the dashboard, wallet balances, summary cards, and savings goals. */
export function PrivacyToggle({ className = '' }: { className?: string }) {
  const { hidden, toggle } = usePrivacy();

  return (
    <button
      onClick={toggle}
      aria-pressed={hidden}
      title={hidden ? 'Privacy Mode is ON (Click to reveal all amounts)' : 'Privacy Mode is OFF (Click to blur all amounts)'}
      className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-full transition-all duration-200 active:scale-95 ${
        hidden
          ? 'bg-brand-500/15 text-brand-600 dark:text-brand-400 border border-brand-500/30 shadow-sm'
          : 'bg-[#F2F2F7] dark:bg-[#0D0E14] hover:bg-[#E5E5EA] dark:hover:bg-[#141720] text-slate-500 hover:text-slate-900 dark:hover:text-white border border-transparent dark:border-white/[0.08]'
      } ${className}`}
    >
      {hidden ? (
        <>
          <EyeOff className="w-4 h-4 text-brand-500" />
          <span className="hidden lg:inline text-[11px] font-bold">Privacy ON</span>
        </>
      ) : (
        <>
          <Eye className="w-4 h-4 text-slate-400" />
          <span className="hidden lg:inline text-[11px] font-medium text-slate-500">Hide Amounts</span>
        </>
      )}
    </button>
  );
}

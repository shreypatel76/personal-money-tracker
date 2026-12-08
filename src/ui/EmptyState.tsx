import type { ReactNode } from 'react';

interface Props {
  icon: ReactNode;
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
}

/** An empty screen is an invitation to act: say what belongs here and offer the next step. */
export function EmptyState({ icon, title, description, action }: Props) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-accent/10 text-accent">{icon}</div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-xs text-sm text-apple-gray-1">{description}</p>
      {action && (
        <button onClick={action.onClick} className="mt-5 rounded-2xl bg-accent px-5 py-2.5 text-sm font-semibold text-white transition active:scale-95">
          {action.label}
        </button>
      )}
    </div>
  );
}

/** Placeholder block while data loads. Size it with className, e.g. "h-6 w-32". */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-black/5 dark:bg-white/10 ${className}`} aria-hidden="true" />;
}

import { useEffect, useState, type ReactNode } from 'react';
import { useReducedMotion } from './motion';

interface Props {
  /** 0 to 1 (values above 1 are clamped) */
  value: number;
  size?: number;
  stroke?: number;
  /** Tailwind stroke class, e.g. "stroke-accent" or "stroke-apple-green" */
  colorClass?: string;
  label?: string;
  children?: ReactNode;
}

/** Apple-Activity-style ring for savings goals and category budgets. Fills in once on mount. */
export function ProgressRing({ value, size = 72, stroke = 8, colorClass = 'stroke-accent', label, children }: Props) {
  const target = Math.min(1, Math.max(0, value));
  const prefersReduced = useReducedMotion();
  const [p, setP] = useState(prefersReduced ? target : 0);

  useEffect(() => {
    if (prefersReduced) {
      setP(target);
      return;
    }
    const id = requestAnimationFrame(() => setP(target));
    return () => cancelAnimationFrame(id);
  }, [target, prefersReduced]);

  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(target * 100)}
      aria-label={label}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-black/5 dark:stroke-white/10" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
          className={colorClass}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p)}
          style={{ transition: prefersReduced ? 'none' : 'stroke-dashoffset 800ms cubic-bezier(0.2, 0.8, 0.2, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sm font-semibold">{children}</div>
    </div>
  );
}

import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

interface Props {
  current: number;
  previous: number;
  /** For expenses pass false: an increase is bad news */
  higherIsBetter?: boolean;
  suffix?: string;
}

/** "▲ 12% vs last month" chip. Colour reflects good/bad, not just up/down. */
export function DeltaChip({ current, previous, higherIsBetter = true, suffix = 'vs last month' }: Props) {
  if (!previous) return null;
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  if (!isFinite(pct)) return null;
  const flat = Math.abs(pct) < 0.5;
  const up = pct > 0;
  const good = up === higherIsBetter;
  const tone = flat
    ? 'bg-black/5 text-apple-gray-1 dark:bg-white/10'
    : good
      ? 'bg-apple-green/10 text-apple-green'
      : 'bg-apple-red/10 text-apple-red';
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const text = `${Math.abs(pct).toFixed(pct > -10 && pct < 10 ? 1 : 0)}%`;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${tone}`} aria-label={flat ? `No change ${suffix}` : `${up ? 'Up' : 'Down'} ${text} ${suffix}`}>
      <Icon size={12} aria-hidden="true" />
      {text}
      <span className="hidden font-normal opacity-70 sm:inline">{suffix}</span>
    </span>
  );
}

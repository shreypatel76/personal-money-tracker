import { useEffect, useRef, useState } from 'react';
import { formatINR } from './format';
import { useReducedMotion } from './hooks';

interface Props {
  /** Value in integer paise */
  paise: number;
  className?: string;
  duration?: number;
}

/** Counts up from 0 on first render and tweens between values afterwards. Blurs in privacy mode. */
export function AnimatedNumber({ paise, className = '', duration = 700 }: Props) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? paise : 0);
  const fromRef = useRef(reduced ? paise : 0);

  useEffect(() => {
    if (reduced) {
      setShown(paise);
      fromRef.current = paise;
      return;
    }
    const from = fromRef.current;
    if (from === paise) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const v = Math.round(from + (paise - from) * eased);
      fromRef.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paise, reduced, duration]);

  const showPaise = paise % 100 !== 0;
  return (
    <span className={`pf-amount ${className}`} aria-label={formatINR(paise)}>
      <span aria-hidden="true">{formatINR(shown, { showPaise })}</span>
    </span>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { formatINR } from '../format';
import { useReducedMotion } from './useMotionPreference';

interface AnimatedNumberProps {
  /** Value in integer paise */
  paise: number;
  className?: string;
  duration?: number;
  showCurrencySymbol?: boolean;
}

/**
 * High-performance 60fps counter preserving Indian numbering grouping (1,00,000.00).
 * Masked seamlessly under privacy mode (.pf-amount) without text jitter.
 */
export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  paise,
  className = '',
  duration = 650,
  showCurrencySymbol = true,
}) => {
  const isReduced = useReducedMotion();
  const [currentVal, setCurrentVal] = useState(isReduced ? paise : 0);
  const fromRef = useRef(isReduced ? paise : 0);

  useEffect(() => {
    if (isReduced) {
      setCurrentVal(paise);
      fromRef.current = paise;
      return;
    }

    const startVal = fromRef.current;
    if (startVal === paise) return;

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      // iOS smooth cubic-bezier(0.16, 1, 0.3, 1) approximation: 1 - (1 - t)^3
      const eased = 1 - Math.pow(1 - progress, 3);
      const interpolated = Math.round(startVal + (paise - startVal) * eased);

      fromRef.current = interpolated;
      setCurrentVal(interpolated);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [paise, isReduced, duration]);

  const showPaise = paise % 100 !== 0;
  const formattedText = formatINR(currentVal, { showPaise });

  return (
    <span
      className={`pf-amount tabular-nums inline-block ${className}`}
      aria-label={formatINR(paise)}
    >
      <span aria-hidden="true">
        {showCurrencySymbol ? '' : ''}
        {formattedText}
      </span>
    </span>
  );
};

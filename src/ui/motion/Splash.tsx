import React, { useEffect, useRef, useState } from 'react';

interface SplashProps {
  /** True when database and authentication hydration have completed */
  isReady: boolean;
  /** Minimum time to display the brand logo animation (default: 800ms) */
  minDurationMs?: number;
  /** Maximum safety timeout to dismiss the splash even on slow devices (default: 2500ms) */
  maxDurationMs?: number;
}

/**
 * Coordinates the exit of the zero-JS pre-paint splash in index.html.
 * Enforces a minimum display time so the stroke-draw and coin-drop sequence
 * plays out smoothly, while capping at maxDurationMs for performance.
 */
export const Splash: React.FC<SplashProps> = ({
  isReady,
  minDurationMs = 800,
  maxDurationMs = 2500,
}) => {
  const mountTimeRef = useRef(performance.now());
  const [hasExited, setHasExited] = useState(false);

  useEffect(() => {
    if (hasExited) return;

    const splashEl = document.getElementById('splash-root');
    if (!splashEl) {
      setHasExited(true);
      return;
    }

    const dismissSplash = () => {
      splashEl.classList.add('splash-exit');
      setTimeout(() => {
        splashEl.remove();
        setHasExited(true);
      }, 400);
    };

    // Hard safety timeout
    const hardTimer = setTimeout(() => {
      dismissSplash();
    }, maxDurationMs);

    if (isReady) {
      const elapsed = performance.now() - mountTimeRef.current;
      const remaining = Math.max(0, minDurationMs - elapsed);

      const readyTimer = setTimeout(() => {
        clearTimeout(hardTimer);
        dismissSplash();
      }, remaining);

      return () => {
        clearTimeout(readyTimer);
        clearTimeout(hardTimer);
      };
    }

    return () => clearTimeout(hardTimer);
  }, [isReady, minDurationMs, maxDurationMs, hasExited]);

  return null;
};

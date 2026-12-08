import { useEffect, useSyncExternalStore } from 'react';

export type MotionPreference = 'full' | 'reduced' | 'off';

const MOTION_KEY = 'pf-motion-preference';
const motionListeners = new Set<() => void>();

let currentPreference: MotionPreference = (() => {
  if (typeof window === 'undefined') return 'full';
  try {
    const saved = localStorage.getItem(MOTION_KEY) as MotionPreference | null;
    if (saved === 'full' || saved === 'reduced' || saved === 'off') {
      return saved;
    }
  } catch {
    // fallback
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';
})();

function applyMotionPreference(pref: MotionPreference) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.motion = pref;
}

if (typeof document !== 'undefined') {
  applyMotionPreference(currentPreference);
}

export function setMotionPreference(pref: MotionPreference) {
  currentPreference = pref;
  try {
    localStorage.setItem(MOTION_KEY, pref);
  } catch {
    // storage unavailable
  }
  applyMotionPreference(pref);
  motionListeners.forEach((l) => l());
}

/**
 * Hook to read and update user's motion preference: 'full' | 'reduced' | 'off'.
 */
export function useMotionPreference(): {
  preference: MotionPreference;
  setPreference: (pref: MotionPreference) => void;
  isReduced: boolean;
  isOff: boolean;
} {
  const preference = useSyncExternalStore(
    (cb) => {
      motionListeners.add(cb);
      // Also listen to OS reduced-motion changes
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onMqChange = () => {
        try {
          if (!localStorage.getItem(MOTION_KEY)) {
            setMotionPreference(mq.matches ? 'reduced' : 'full');
          }
        } catch {}
      };
      mq.addEventListener('change', onMqChange);
      return () => {
        motionListeners.delete(cb);
        mq.removeEventListener('change', onMqChange);
      };
    },
    () => currentPreference,
    () => 'full' as MotionPreference
  );

  return {
    preference,
    setPreference: setMotionPreference,
    isReduced: preference === 'reduced' || preference === 'off',
    isOff: preference === 'off',
  };
}

/**
 * Standard hook for components to check if motion should be simplified/skipped.
 */
export function useReducedMotion(): boolean {
  const { isReduced } = useMotionPreference();
  return isReduced;
}

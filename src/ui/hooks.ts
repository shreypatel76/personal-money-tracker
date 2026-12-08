import { useEffect, useRef, useSyncExternalStore } from 'react';
export { useMotionPreference, useReducedMotion, setMotionPreference, type MotionPreference } from './motion/useMotionPreference';

/* ---------- Privacy mode (blur all amounts) ---------- */
const PRIVACY_KEY = 'pf-privacy';
const privacyListeners = new Set<() => void>();
let privacyOn = (() => {
  try { return localStorage.getItem(PRIVACY_KEY) === '1'; } catch { return false; }
})();

function applyPrivacy() {
  document.documentElement.dataset.private = privacyOn ? 'true' : 'false';
}
if (typeof document !== 'undefined') applyPrivacy();

export function setPrivacy(on: boolean) {
  privacyOn = on;
  try { localStorage.setItem(PRIVACY_KEY, on ? '1' : '0'); } catch { /* storage unavailable */ }
  applyPrivacy();
  privacyListeners.forEach((l) => l());
}

export function usePrivacy() {
  const hidden = useSyncExternalStore(
    (cb) => { privacyListeners.add(cb); return () => { privacyListeners.delete(cb); }; },
    () => privacyOn,
    () => false,
  );
  return { hidden, toggle: () => setPrivacy(!privacyOn) };
}

/* ---------- Accent colour (Samsung One UI OS Theme) ---------- */
export const ACCENTS = {
  Blue: '3 129 254',      // Samsung One UI Royal Blue (#0381FE)
  Green: '16 185 129',    // Samsung Mint / Health Green (#10B981)
  Purple: '140 82 255',   // Samsung Galaxy Violet (#8C52FF)
  Orange: '255 140 0',    // Samsung Notes Amber (#FF8C00)
  Coral: '255 75 75',     // Samsung Pay / Gallery Coral Red (#FF4B4B)
  Teal: '20 184 166',     // Samsung SmartThings Teal (#14B8A6)
} as const;
export type AccentName = keyof typeof ACCENTS;

const ACCENT_KEY = 'pf-accent-rgb';
const accentListeners = new Set<() => void>();
let accentRgb: string = (() => {
  try { return localStorage.getItem(ACCENT_KEY) || ACCENTS.Blue; } catch { return ACCENTS.Blue; }
})();
if (typeof document !== 'undefined') document.documentElement.style.setProperty('--accent', accentRgb);

export function setAccent(name: AccentName) {
  accentRgb = ACCENTS[name];
  try { localStorage.setItem(ACCENT_KEY, accentRgb); } catch { /* storage unavailable */ }
  document.documentElement.style.setProperty('--accent', accentRgb);
  accentListeners.forEach((l) => l());
}

export function useAccent() {
  const rgb = useSyncExternalStore(
    (cb) => { accentListeners.add(cb); return () => { accentListeners.delete(cb); }; },
    () => accentRgb,
    () => ACCENTS.Blue as string,
  );
  const current = (Object.keys(ACCENTS) as AccentName[]).find((k) => ACCENTS[k] === rgb) ?? 'Blue';
  return { current, set: setAccent };
}

/* ---------- Keyboard shortcuts ----------
   Keys: "n", "/", "mod+k" (Ctrl on Windows, Cmd on Mac). Plain keys are ignored while typing in a field. */
export function useHotkeys(map: Record<string, (e: KeyboardEvent) => void>) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.altKey) return;
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      const key = (mod ? 'mod+' : '') + e.key.toLowerCase();
      const fn = ref.current[key];
      if (!fn || (typing && !mod)) return;
      fn(e);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
}
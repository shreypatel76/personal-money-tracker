/**
 * Subtle, zero-asset Web Audio API tactile sound synthesizer for verified
 * financial actions, navigation feedback, and wallet card gestures.
 *
 * Safeguards:
 * - Respects user preference (`pf-sound-enabled` synced via UserSettings.soundEnabled).
 * - Respects `prefers-reduced-motion: reduce` and `[data-motion="off"]`.
 * - Enforces per-event deduplication cooldowns to prevent duplicate playback.
 * - Unlocks cleanly on user gesture under browser autoplay restrictions and
 *   degrades silently when Web Audio API is unavailable.
 */

const SOUND_PREF_KEY = 'pf-sound-enabled';

let sharedAudioCtx: AudioContext | null = null;
let gestureHookRegistered = false;
const lastSoundPlayedAt = new Map<string, number>();

function ensureAudioUnlockedOnGesture(): void {
  if (gestureHookRegistered || typeof window === 'undefined') return;
  gestureHookRegistered = true;

  const unlock = () => {
    if (!sharedAudioCtx) return;
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!isSoundEnabled()) return null;
  if (document.documentElement.dataset.motion === 'off') return null;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;

  ensureAudioUnlockedOnGesture();

  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;

  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctx();
    } catch {
      return null;
    }
  }

  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function shouldTriggerSound(eventKey: string, minGapMs = 180): boolean {
  const now = Date.now();
  const prev = lastSoundPlayedAt.get(eventKey) ?? 0;
  if (now - prev < minGapMs) return false;
  lastSoundPlayedAt.set(eventKey, now);
  return true;
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('pf-sound-changed', { detail: enabled }));
  } catch {
    // ignore storage failures
  }
}

export function resetSoundCooldownsForTest(): void {
  lastSoundPlayedAt.clear();
}

function playSoftTones(
  notes: Array<{
    freq: number;
    endFreq?: number;
    delay: number;
    duration: number;
    gain: number;
    type?: OscillatorType;
  }>
): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') {
    // Best effort: trigger when resumed if allowed synchronously after click
    if (!ctx) return;
  }

  try {
    const now = ctx.currentTime;
    for (const n of notes) {
      const start = now + n.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type || 'sine';
      osc.frequency.setValueAtTime(n.freq, start);
      if (n.endFreq && n.endFreq !== n.freq) {
        osc.frequency.exponentialRampToValueAtTime(n.endFreq, start + n.duration * 0.85);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(n.gain, start + Math.min(0.018, n.duration * 0.35));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.duration + 0.01);
    }
  } catch {
    // Non-fatal fallback if browser blocks or lacks Web Audio
  }
}

/**
 * Tactile satin card swipe + subtle soft tap chime for wallet card swiping/switching.
 */
export function playWalletSwipeSound(mode: 'focus' | 'collapse' | 'cycle' = 'focus'): void {
  if (!shouldTriggerSound(`wallet-swipe-${mode}`, 140)) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const duration = mode === 'collapse' ? 0.085 : 0.11;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      channel[i] = (Math.random() * 2 - 1) * env * 0.4;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.6, now);
    if (mode === 'collapse') {
      filter.frequency.setValueAtTime(1650, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + duration);
    } else {
      filter.frequency.setValueAtTime(680, now);
      filter.frequency.exponentialRampToValueAtTime(2100, now + duration);
    }

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.075, now + 0.018);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration);

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    if (mode === 'collapse') {
      osc.frequency.setValueAtTime(560, now + 0.01);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.085);
    } else if (mode === 'cycle') {
      osc.frequency.setValueAtTime(480, now + 0.01);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.085);
    } else {
      osc.frequency.setValueAtTime(440, now + 0.01);
      osc.frequency.exponentialRampToValueAtTime(690, now + 0.095);
    }

    oscGain.gain.setValueAtTime(0.0001, now + 0.01);
    oscGain.gain.linearRampToValueAtTime(0.04, now + 0.024);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now + 0.01);
    osc.stop(now + 0.115);
  } catch {
    // non-fatal
  }
}

/**
 * Calm glassy chime when entering the dashboard.
 */
export function playOceanEnterSound(): void {
  if (!shouldTriggerSound('ocean-enter', 350)) return;
  playSoftTones([
    { freq: 523.25, delay: 0, duration: 0.22, gain: 0.028 },
    { freq: 659.25, delay: 0.045, duration: 0.24, gain: 0.028 },
  ]);
}

/**
 * Uplifting warm two-step ascending chime when income is recorded cleanly.
 */
export function playIncomeAddedSound(): void {
  if (!shouldTriggerSound('income-added', 260)) return;
  playSoftTones([
    { freq: 523.25, delay: 0, duration: 0.14, gain: 0.028 }, // C5
    { freq: 659.25, delay: 0.055, duration: 0.16, gain: 0.03 }, // E5
    { freq: 783.99, delay: 0.11, duration: 0.2, gain: 0.026 }, // G5
  ]);
}

/**
 * Clean, understated downward latch tone when an expense is recorded cleanly.
 */
export function playExpenseAddedSound(): void {
  if (!shouldTriggerSound('expense-added', 260)) return;
  playSoftTones([
    { freq: 440, endFreq: 329.63, delay: 0, duration: 0.11, gain: 0.028, type: 'triangle' },
    { freq: 293.66, delay: 0.05, duration: 0.12, gain: 0.022, type: 'sine' },
  ]);
}

/**
 * Crisp completion interval for transfers, goal contributions, investments & bill payments.
 */
export function playTransactionSuccessSound(): void {
  if (!shouldTriggerSound('tx-success', 260)) return;
  playSoftTones([
    { freq: 587.33, delay: 0, duration: 0.12, gain: 0.025 }, // D5
    { freq: 880.0, delay: 0.06, duration: 0.18, gain: 0.026 }, // A5
  ]);
}

/**
 * Reassuring confirmation tick for settings saves, restorations, and account actions.
 */
export function playConfirmationSound(): void {
  if (!shouldTriggerSound('confirm', 260)) return;
  playSoftTones([
    { freq: 659.25, delay: 0, duration: 0.11, gain: 0.024 },
    { freq: 783.99, delay: 0.05, duration: 0.15, gain: 0.022 },
  ]);
}

/**
 * Feather-light low-gain acoustic tick for primary tab navigation switches.
 */
export function playNavigationSound(): void {
  if (!shouldTriggerSound('nav-switch', 140)) return;
  playSoftTones([{ freq: 510, endFreq: 560, delay: 0, duration: 0.045, gain: 0.015 }]);
}

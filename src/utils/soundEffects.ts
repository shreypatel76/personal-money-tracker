/**
 * Subtle, zero-asset Web Audio API tactile sound synthesizer for verified
 * financial actions, income/expense amount entry, navigation feedback, and
 * wallet card swaps.
 *
 * Safeguards:
 * - Respects user preference (`pf-sound-enabled` synced via UserSettings.soundEnabled).
 * - Respects `prefers-reduced-motion: reduce` and `[data-motion="off"]`.
 * - Enforces per-event deduplication cooldowns to prevent duplicate playback.
 * - Unlocks suspended AudioContext cleanly on user gesture so the very first
 *   tap/entry plays reliably on desktop and mobile browsers, and degrades silently
 *   when Web Audio API is unavailable.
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
  return sharedAudioCtx;
}

/**
 * Safely invokes `fn` once AudioContext is running (resuming immediately if suspended
 * during the initiating user gesture so the first click/tap/entry never drops).
 */
function withAudioContext(fn: (ctx: AudioContext) => void): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'running') {
    try {
      fn(ctx);
    } catch {
      // Non-fatal audio fallback
    }
    return;
  }

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        if (!isSoundEnabled()) return;
        try {
          fn(ctx);
        } catch {
          // Non-fatal audio fallback
        }
      })
      .catch(() => {
        // Blocked by browser autoplay policy when no user gesture occurred
      });
  }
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
  withAudioContext((ctx) => {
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
      gain.gain.linearRampToValueAtTime(n.gain, start + Math.min(0.014, n.duration * 0.35));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.duration + 0.01);
    }
  });
}

/**
 * Feather-light tactile tap while entering/adjusting expense or income amounts
 * (numeric keypad taps, amount input keystrokes, preset chips, operators & clear).
 */
export function playAmountEntrySound(
  kind: 'digit' | 'operator' | 'clear' = 'digit',
  txType: 'expense' | 'income' = 'expense'
): void {
  if (!shouldTriggerSound(`amount-entry-${txType}-${kind}`, 55)) return;

  if (kind === 'clear') {
    playSoftTones([{ freq: 480, endFreq: 310, delay: 0, duration: 0.055, gain: 0.02, type: 'triangle' }]);
    return;
  }

  if (kind === 'operator') {
    playSoftTones([
      {
        freq: txType === 'income' ? 587.33 : 520,
        endFreq: txType === 'income' ? 640 : 480,
        delay: 0,
        duration: 0.032,
        gain: 0.018,
      },
    ]);
    return;
  }

  // Subtle digit/preset tap differentiated cleanly for income vs expense entry
  if (txType === 'income') {
    playSoftTones([{ freq: 660, endFreq: 740, delay: 0, duration: 0.036, gain: 0.022 }]);
  } else {
    playSoftTones([
      { freq: 460, endFreq: 405, delay: 0, duration: 0.036, gain: 0.022, type: 'triangle' },
    ]);
  }
}

/**
 * Tactile satin card slide + soft magnetic latch chime when swapping, focusing,
 * or collapsing wallet cards.
 */
export function playWalletSwipeSound(mode: 'focus' | 'collapse' | 'cycle' = 'focus'): void {
  if (!shouldTriggerSound(`wallet-swipe-${mode}`, 120)) return;

  withAudioContext((ctx) => {
    const now = ctx.currentTime;
    const duration = mode === 'collapse' ? 0.09 : mode === 'cycle' ? 0.125 : 0.11;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      channel[i] = (Math.random() * 2 - 1) * env * 0.42;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.5, now);
    if (mode === 'collapse') {
      filter.frequency.setValueAtTime(1650, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + duration);
    } else if (mode === 'cycle') {
      filter.frequency.setValueAtTime(740, now);
      filter.frequency.exponentialRampToValueAtTime(2350, now + duration);
    } else {
      filter.frequency.setValueAtTime(680, now);
      filter.frequency.exponentialRampToValueAtTime(2100, now + duration);
    }

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.08, now + 0.018);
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
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.088);
    } else if (mode === 'cycle') {
      osc.frequency.setValueAtTime(493.88, now + 0.01);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.1);
    } else {
      osc.frequency.setValueAtTime(440, now + 0.01);
      osc.frequency.exponentialRampToValueAtTime(690, now + 0.098);
    }

    oscGain.gain.setValueAtTime(0.0001, now + 0.01);
    oscGain.gain.linearRampToValueAtTime(0.042, now + 0.022);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.125);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now + 0.01);
    osc.stop(now + 0.13);
  });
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
 * Uplifting warm ascending chime when income is recorded cleanly.
 */
export function playIncomeAddedSound(): void {
  if (!shouldTriggerSound('income-added', 260)) return;
  playSoftTones([
    { freq: 523.25, delay: 0, duration: 0.14, gain: 0.03 },
    { freq: 659.25, delay: 0.055, duration: 0.16, gain: 0.032 },
    { freq: 783.99, delay: 0.11, duration: 0.2, gain: 0.028 },
  ]);
}

/**
 * Clean, understated downward latch tone when an expense is recorded cleanly.
 */
export function playExpenseAddedSound(): void {
  if (!shouldTriggerSound('expense-added', 260)) return;
  playSoftTones([
    { freq: 440, endFreq: 329.63, delay: 0, duration: 0.11, gain: 0.03, type: 'triangle' },
    { freq: 293.66, delay: 0.05, duration: 0.12, gain: 0.024, type: 'sine' },
  ]);
}

/**
 * Crisp completion interval for transfers, goal contributions, investments & bill payments.
 */
export function playTransactionSuccessSound(): void {
  if (!shouldTriggerSound('tx-success', 260)) return;
  playSoftTones([
    { freq: 587.33, delay: 0, duration: 0.12, gain: 0.026 },
    { freq: 880.0, delay: 0.06, duration: 0.18, gain: 0.028 },
  ]);
}

/**
 * Reassuring confirmation tick for settings saves, restorations, and account actions.
 */
export function playConfirmationSound(): void {
  if (!shouldTriggerSound('confirm', 260)) return;
  playSoftTones([
    { freq: 659.25, delay: 0, duration: 0.11, gain: 0.026 },
    { freq: 783.99, delay: 0.05, duration: 0.15, gain: 0.024 },
  ]);
}

/**
 * Feather-light low-gain acoustic tick for primary tab navigation switches.
 */
export function playNavigationSound(): void {
  if (!shouldTriggerSound('nav-switch', 140)) return;
  playSoftTones([{ freq: 510, endFreq: 560, delay: 0, duration: 0.045, gain: 0.016 }]);
}

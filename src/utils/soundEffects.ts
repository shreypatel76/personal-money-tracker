/**
 * Offline-first Web Audio API sound synthesizer for tactile card-stack swipes
 * and glossy-matte landing interactions. Zero external audio assets needed.
 */

const SOUND_PREF_KEY = 'pf-sound-enabled';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!isSoundEnabled()) return null;
  if (document.documentElement.dataset.motion === 'off') return null;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;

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

/**
 * Tactile satin card swipe + subtle soft Apple/Samsung tap chime.
 */
export function playWalletSwipeSound(mode: 'focus' | 'collapse' | 'cycle' = 'focus'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    // 1. Brushed matte-polymer card slide sound (short filtered noise burst)
    const duration = mode === 'collapse' ? 0.085 : 0.11;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = noiseBuffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      channel[i] = (Math.random() * 2 - 1) * env * 0.45;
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
    noiseGain.gain.linearRampToValueAtTime(0.085, now + 0.018);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration);

    // 2. Soft harmonic latch tick (subtle pitch glide)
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
    oscGain.gain.linearRampToValueAtTime(0.045, now + 0.024);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now + 0.01);
    osc.stop(now + 0.115);
  } catch {
    // non-fatal if audio fails
  }
}

/**
 * Calm glassy chime when entering the dashboard from the ocean landing view.
 */
export function playOceanEnterSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25]; // C5 -> E5 gentle fifth/third interval
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.032, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.25);
    });
  } catch {
    // non-fatal
  }
}

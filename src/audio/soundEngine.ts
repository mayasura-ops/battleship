/**
 * Synthesized Web Audio cues (Sprint E). No audio assets.
 * Lazy singleton AudioContext created/resumed on first gesture or toggle-on.
 * Safe no-op when there is no window/AudioContext (jsdom, SSR, tests).
 */

export type SoundCue = 'fire' | 'hit' | 'miss' | 'sunk' | 'win' | 'place' | 'click';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = false;

export function setSoundEnabled(v: boolean): void {
  enabled = v;
  if (v) ensureContext();
}

export function isSoundEnabled(): boolean {
  return enabled;
}

/** Create/resume the context. Returns null when unavailable. */
export function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC =
    (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slideTo?: number) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur: number, vol: number, filterFreq: number, delay = 0) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter).connect(gain).connect(master);
  src.start(t0);
}

/** Play a cue if sound is enabled; no-op otherwise / without a context. */
export function playCue(cue: SoundCue): void {
  if (!enabled) return;
  if (!ensureContext() || !ctx) return;
  try {
    switch (cue) {
      case 'fire':
        noiseBurst(0.18, 0.5, 900);
        tone(120, 0.2, 'sine', 0.5, 0, 45);
        break;
      case 'hit':
        tone(740, 0.12, 'square', 0.25);
        tone(1108, 0.09, 'square', 0.15, 0.02);
        noiseBurst(0.08, 0.3, 3000);
        break;
      case 'miss':
        noiseBurst(0.3, 0.35, 700);
        tone(300, 0.25, 'sine', 0.1, 0.05, 140);
        break;
      case 'sunk':
        tone(520, 0.18, 'triangle', 0.35);
        tone(390, 0.18, 'triangle', 0.35, 0.15);
        tone(260, 0.35, 'triangle', 0.35, 0.3, 130);
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.35, i * 0.13));
        break;
      case 'place':
      case 'click':
        tone(660, 0.06, 'sine', 0.2);
        break;
    }
  } catch {
    // Audio failures never break gameplay.
  }
}

/** Map a shot result type to a cue. */
export function cueForShotResult(resultType: 'miss' | 'hit' | 'sunk' | 'win'): SoundCue {
  return resultType;
}

/** Test helper: reset singleton state. */
export function __resetSoundEngineForTests(): void {
  ctx = null;
  master = null;
  enabled = false;
}

/**
 * Game sounds, synthesised with the Web Audio API (no audio files to load).
 * Sound is on by default; the mute choice is remembered on this device.
 * Browsers only allow audio after the player has touched the page, so the
 * audio context starts on the first tap or key press.
 */
import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'cubeConnectSound';
const VOLUME = 0.22;

let ctx = null;
let master = null;
let muted = (() => {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'off';
  } catch {
    return false;
  }
})();
const listeners = new Set();

const unlock = () => {
  if (ctx || typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  ctx = new AudioCtx();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : VOLUME;
  master.connect(ctx.destination);
};

if (typeof window !== 'undefined') {
  const start = () => {
    unlock();
    if (ctx?.state === 'suspended') ctx.resume();
  };
  window.addEventListener('pointerdown', start, { passive: true });
  window.addEventListener('keydown', start);
}

export const isMuted = () => muted;

export const setMuted = (value) => {
  muted = value;
  try {
    localStorage.setItem(STORAGE_KEY, value ? 'off' : 'on');
  } catch {
    // private mode: remember for this visit only
  }
  if (master) master.gain.value = value ? 0 : VOLUME;
  listeners.forEach(fn => fn());
};

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** [muted, setMuted] that re-renders when either changes */
export const useMuted = () => [useSyncExternalStore(subscribe, isMuted, isMuted), setMuted];

// --- building blocks -------------------------------------------------------

const tone = (freq, { at = 0, dur = 0.15, type = 'sine', gain = 1, to = null, attack = 0.005 } = {}) => {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
};

let noiseBuffer = null;
const noise = ({ at = 0, dur = 0.3, gain = 1, filter = 'lowpass', freq = 800, to = null, q = 1 } = {}) => {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
  src.stop(t + dur + 0.05);
};

// --- the sounds ------------------------------------------------------------

const SOUNDS = {
  // Soft wooden thunk
  place: () => {
    tone(180, { dur: 0.12, type: 'triangle', gain: 0.9, to: 90 });
    noise({ dur: 0.06, gain: 0.25, freq: 1200 });
  },
  // Slide and click
  move: () => {
    noise({ dur: 0.16, gain: 0.25, filter: 'bandpass', freq: 600, to: 1800, q: 2 });
    tone(320, { at: 0.15, dur: 0.06, type: 'square', gain: 0.25 });
  },
  turn: () => {
    tone(660, { dur: 0.25, gain: 0.25 });
    tone(990, { at: 0.08, dur: 0.3, gain: 0.18 });
  },
  // Whoosh, then a boom
  fireball: () => {
    // lands with FIREBALL_IMPACT_MS
    noise({ dur: 0.64, gain: 0.35, filter: 'bandpass', freq: 400, to: 2400, q: 1.5 });
    noise({ at: 0.64, dur: 0.6, gain: 1, freq: 1400, to: 60 });
    tone(110, { at: 0.64, dur: 0.5, type: 'sawtooth', gain: 0.5, to: 35 });
  },
  // Icy shimmer
  frost: () => {
    [2093, 2637, 3136, 2349].forEach((f, i) => tone(f, { at: i * 0.05, dur: 0.35, gain: 0.18 }));
    noise({ dur: 0.4, gain: 0.12, filter: 'highpass', freq: 5000 });
  },
  // Quick rising zip, twice
  haste: () => {
    tone(300, { dur: 0.12, type: 'sawtooth', gain: 0.22, to: 1400 });
    tone(400, { at: 0.13, dur: 0.12, type: 'sawtooth', gain: 0.22, to: 1800 });
  },
  // Bell chime
  ward: () => {
    tone(880, { dur: 0.8, gain: 0.35 });
    tone(1320, { dur: 0.7, gain: 0.18 });
    tone(1760, { at: 0.05, dur: 0.6, gain: 0.1 });
  },
  // Ice cracks and shatters
  thaw: () => {
    noise({ dur: 0.05, gain: 0.6, filter: 'highpass', freq: 3000 });
    noise({ at: 0.06, dur: 0.25, gain: 0.35, filter: 'bandpass', freq: 4000, to: 1500, q: 3 });
    tone(2400, { at: 0.04, dur: 0.15, gain: 0.12, to: 1200 });
  },
  wardEnd: () => tone(1320, { dur: 0.3, gain: 0.15, to: 660 }),
  // Fanfare
  win: () => {
    [523, 659, 784].forEach((f, i) => tone(f, { at: i * 0.12, dur: 0.22, type: 'triangle', gain: 0.45 }));
    [523, 659, 784, 1047].forEach(f => tone(f, { at: 0.38, dur: 0.9, type: 'triangle', gain: 0.3 }));
  },
  denied: () => tone(140, { dur: 0.15, type: 'square', gain: 0.2, to: 110 })
};

export const playSound = (name) => {
  if (muted || !ctx || ctx.state !== 'running') return;
  try {
    SOUNDS[name]?.();
  } catch {
    // never let a sound break the game
  }
};

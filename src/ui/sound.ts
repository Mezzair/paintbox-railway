// Tiny synthesised sounds for the toy railway. No audio files: every sound is
// built from oscillators and a shared noise buffer. The setting is remembered.

const KEY = 'paintbox:sound';
let muted = (() => {
  try {
    return localStorage.getItem(KEY) === 'off';
  } catch {
    return false;
  }
})();

const MASTER = 0.8;
let ac: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;
/** The rolling rumble that plays under a run. */
let bed: { src: AudioBufferSourceNode; g: GainNode } | null = null;

export const isMuted = () => muted;

export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem(KEY, m ? 'off' : 'on');
  } catch {
    // Not remembered in private windows; still applies for this visit.
  }
  if (m) dropBed(0.05);
  else unlock();
}

/** Create or wake the audio context. Call from a user gesture. */
export function unlock() {
  if (muted) return;
  try {
    if (!ac) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      ac = new Ctor();
      out = ac.createGain();
      out.gain.value = MASTER;
      out.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') void ac.resume();
  } catch {
    ac = null;
  }
}

function ready(): AudioContext | null {
  if (muted || !ac || !out || ac.state !== 'running') return null;
  return ac;
}

/** Run `fn` now, or as soon as a context that is still waking has woken. */
function soon(fn: (a: AudioContext) => void) {
  if (muted || !ac || !out) return;
  if (ac.state === 'running') return fn(ac);
  void ac
    .resume()
    .then(() => {
      const a = ready();
      if (a) fn(a);
    })
    .catch(() => {});
}

// A hidden tab stops drawing, so it should stop rumbling too.
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.hidden) void ac.suspend();
  else if (!muted) void ac.resume();
});

function env(a: AudioContext, peak: number, t: number, attack: number, hold: number, release: number) {
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  g.connect(out!);
  return g;
}

function hiss(a: AudioContext, t: number, len: number, type: BiquadFilterType, f0: number, f1: number, q: number, dest: AudioNode) {
  const src = a.createBufferSource();
  src.buffer = noise;
  const f = a.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + len);
  src.connect(f).connect(dest);
  src.start(t, Math.random() * 0.5, len + 0.05);
}

function startBed(a: AudioContext) {
  if (bed) return;
  const t = a.currentTime;
  const src = a.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 240;
  f.Q.value = 0.7;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.4, t + 0.5);
  src.connect(f).connect(g).connect(out!);
  src.start(t);
  bed = { src, g };
}

function dropBed(fade: number) {
  if (!bed || !ac) return false;
  const { src, g } = bed;
  bed = null;
  const t = ac.currentTime;
  try {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + fade);
    src.stop(t + fade + 0.05);
  } catch {
    src.disconnect();
  }
  return true;
}

/** Wheels over a rail joint: a low knock with a little tick on top. */
function clack(a: AudioContext, t: number, level: number) {
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(130, t);
  o.frequency.exponentialRampToValueAtTime(70, t + 0.05);
  o.connect(env(a, 0.3 * level, t, 0.003, 0.01, 0.05));
  o.start(t);
  o.stop(t + 0.1);
  hiss(a, t, 0.03, 'bandpass', 1900, 1500, 4, env(a, 0.12 * level, t, 0.002, 0.005, 0.03));
}

let beat = 0;
/**
 * The sound of one tick of running: the rumble underneath, a bar of steam
 * chuffs paced to fill the tick, and the clickety-clack of a rail joint.
 * Call once per tick with the tick length in seconds.
 */
export function roll(tick: number, engines: number) {
  const a = ready();
  if (!a) return;
  startBed(a);
  if (!engines) return;
  const t = a.currentTime + 0.01;
  const loud = Math.min(1.3, 0.85 + 0.15 * engines);
  const beats = Math.max(1, Math.min(4, Math.round(tick / 0.16)));
  const gap = tick / beats;
  const len = Math.min(0.13, gap * 0.8);
  for (let i = 0; i < beats; i++) {
    const at = t + i * gap;
    // The first chuff of the bar is the big one.
    hiss(a, at, len, 'bandpass', (i ? 820 : 1080) + Math.random() * 160, 460, 1.1, env(a, (i ? 0.2 : 0.34) * loud, at, 0.008, 0.02, len - 0.03));
  }
  // At top speed a joint every tick would blur into a buzz.
  if (tick >= 0.25 || beat++ % 2 === 0) {
    clack(a, t, loud);
    clack(a, t + Math.min(0.085, tick * 0.3), loud * 0.7);
  }
}

/** The run is over: the rumble dies away and the engines let off steam. */
export function halt() {
  if (!dropBed(0.35)) return;
  const a = ready();
  if (a) hiss(a, a.currentTime, 0.75, 'highpass', 5200, 1700, 0.5, env(a, 0.09, a.currentTime, 0.04, 0.12, 0.55));
}

/** A quick jet of steam as an engine leaves its shed. */
export function steam() {
  const a = ready();
  if (a) hiss(a, a.currentTime, 0.22, 'highpass', 3600, 1400, 0.6, env(a, 0.1, a.currentTime, 0.01, 0.04, 0.16));
}

/** The station bell, rung when a station has every engine it wanted. */
export function bell() {
  const a = ready();
  if (!a) return;
  const t = a.currentTime + 0.12;
  for (const [f, v, d] of [
    [1245, 0.1, 0.7],
    [2490, 0.045, 0.45],
    [3360, 0.025, 0.25],
  ]) {
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    o.connect(env(a, v, t, 0.004, 0.01, d));
    o.start(t);
    o.stop(t + d + 0.1);
  }
}

function toot(a: AudioContext, t: number, len: number, pitch: number, level = 0.09) {
  const g = env(a, level, t, 0.03, len, 0.09);
  for (const f of [587, 740, 880]) {
    const o = a.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f * pitch * 0.94, t);
    o.frequency.exponentialRampToValueAtTime(f * pitch, t + 0.05);
    o.connect(g);
    o.start(t);
    o.stop(t + len + 0.15);
  }
  hiss(a, t, len + 0.08, 'bandpass', 2400, 2200, 3, env(a, 0.03, t, 0.02, len, 0.08));
}

/** A short toy whistle, as an engine pulls into a station. */
export function whistle(pitch = 1, len = 0.16) {
  soon((a) => toot(a, a.currentTime, len, pitch));
}

/** Toot, toot, tooooot. */
export function fanfare() {
  const a = ready();
  if (!a) return;
  const t = a.currentTime + 0.05;
  toot(a, t, 0.08, 1, 0.1);
  toot(a, t + 0.2, 0.08, 1, 0.1);
  toot(a, t + 0.4, 0.42, 1.12, 0.11);
}

/** Two engines coupling: a bright metal clink. */
export function clink() {
  const a = ready();
  if (!a) return;
  const t = a.currentTime;
  for (const [f, v] of [
    [1760, 0.08],
    [2637, 0.05],
  ]) {
    const o = a.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    o.connect(env(a, v, t, 0.003, 0.01, 0.16));
    o.start(t);
    o.stop(t + 0.25);
  }
}

/** A splash of paint. */
export function splash() {
  const a = ready();
  if (a) hiss(a, a.currentTime, 0.24, 'bandpass', 3200, 700, 1.4, env(a, 0.16, a.currentTime, 0.008, 0.03, 0.2));
}

let lastThud = 0;
/** A soft thud for a derailment. */
export function thud() {
  const a = ready();
  if (!a) return;
  const t = a.currentTime;
  if (t - lastThud < 0.2) return;
  lastThud = t;
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(48, t + 0.3);
  o.connect(env(a, 0.5, t, 0.005, 0.04, 0.3));
  o.start(t);
  o.stop(t + 0.4);
  hiss(a, t, 0.18, 'lowpass', 600, 150, 0.7, env(a, 0.2, t, 0.005, 0.02, 0.15));
}

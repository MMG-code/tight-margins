// Sound: a tiny WebAudio synth, no audio files. Never throws, stays silent
// until the first play() after a user gesture (the context is created lazily).
export type SoundName =
  | "tap" | "flip" | "sign" | "goal" | "whistle" | "win" | "lose" | "unlock" | "error"
  | "click" | "slam" | "kickoff" | "fulltime" | "chance" | "concede" | "cash" | "build" | "cheer";

const KEY = "tm-muted-v1";
let muted = false;
let loaded = false;
const listeners = new Set<(m: boolean) => void>();
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function store(): Storage | null {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}
function loadMute(): void {
  if (loaded) return;
  loaded = true;
  try { muted = store()?.getItem(KEY) === "1"; } catch { /* keep default */ }
}

export function isMuted(): boolean { loadMute(); return muted; }
export function setMuted(m: boolean): void {
  try {
    loadMute();
    muted = !!m;
    try { store()?.setItem(KEY, muted ? "1" : "0"); } catch { /* ignore */ }
    if (master && ctx) master.gain.value = muted ? 0 : 0.5;
    if (!muted && crowdLevel > 0 && !bed) startCrowd(crowdLevel);
    if (!muted && menuWanted && !menuTimer) startMenuMusic();
    if (muted) stopMenuMusic(true);
    for (const fn of [...listeners]) { try { fn(muted); } catch { /* ignore */ } }
  } catch { /* never throw */ }
}
export function subscribeMute(fn: (muted: boolean) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function ensure(): AudioContext | null {
  try {
    if (ctx) { if (ctx.state === "suspended") void ctx.resume().catch(() => {}); return ctx; }
    const AC = (typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined);
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  } catch { ctx = null; master = null; return null; }
}

function noise(c: AudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  const len = c.sampleRate; // one second, looped or sliced
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = b;
  return b;
}

interface ToneOpts { t?: number; dur: number; f0: number; f1?: number; type?: OscillatorType; vol?: number; attack?: number }
function tone(c: AudioContext, o: ToneOpts): void {
  const t = c.currentTime + (o.t ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.f0, t);
  if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  const vol = o.vol ?? 0.3, atk = o.attack ?? 0.008;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  osc.connect(g); g.connect(master!);
  osc.start(t); osc.stop(t + o.dur + 0.02);
}

/** Brown (red) noise: energy falls off with pitch, so it rumbles instead of hissing. The ends are
 * cross-faded so a loop has no seam. Exported so the rig can measure it. */
export function brownNoise(len: number, rnd: () => number = Math.random): Float32Array {
  const out = new Float32Array(len);
  let x = 0, peak = 0;
  for (let i = 0; i < len; i++) { x = (x + 0.02 * (rnd() * 2 - 1)) / 1.02; out[i] = x; peak = Math.max(peak, Math.abs(x)); }
  const k = peak > 0 ? 0.6 / peak : 1;
  for (let i = 0; i < len; i++) out[i]! *= k;
  const fade = Math.floor(len * 0.08);
  for (let i = 0; i < fade; i++) { // blend the tail into the head
    const w = i / fade;
    out[i] = out[i]! * w + out[len - fade + i]! * (1 - w);
  }
  return out.subarray(0, len - fade);
}
let crowdBuf: AudioBuffer | null = null;
function crowdNoise(c: AudioContext): AudioBuffer {
  if (crowdBuf) return crowdBuf;
  const data = brownNoise(Math.floor(c.sampleRate * 8));
  const b = c.createBuffer(1, data.length, c.sampleRate);
  b.getChannelData(0).set(data);
  crowdBuf = b;
  return b;
}

interface HissOpts { t?: number; dur: number; f0: number; f1?: number; q?: number; vol: number; swell?: number; crowd?: boolean }
function hiss(c: AudioContext, o: HissOpts): void {
  const t = c.currentTime + (o.t ?? 0);
  const src = c.createBufferSource();
  src.buffer = o.crowd ? crowdNoise(c) : noise(c);
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = o.q ?? 0.8;
  f.frequency.setValueAtTime(o.f0, t);
  if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  const g = c.createGain();
  const sw = o.swell ?? 0.01;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vol, t + sw);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f); f.connect(g); g.connect(master!);
  src.start(t); src.stop(t + o.dur + 0.02);
}

const notes = (arr: number[], step: number, dur: number, type: OscillatorType, vol: number, c: AudioContext) =>
  arr.forEach((f, i) => tone(c, { t: i * step, dur, f0: f, type, vol }));

const VOICES: Record<SoundName, (c: AudioContext) => void> = {
  tap: (c) => tone(c, { dur: 0.05, f0: 520, f1: 380, type: "triangle", vol: 0.18 }),
  flip: (c) => { hiss(c, { dur: 0.09, f0: 3000, f1: 1200, q: 1.2, vol: 0.16, swell: 0.01 }); tone(c, { t: 0.03, dur: 0.06, f0: 300, f1: 200, type: "triangle", vol: 0.1 }); },
  sign: (c) => { tone(c, { dur: 0.09, f0: 660, type: "square", vol: 0.12 }); tone(c, { t: 0.09, dur: 0.18, f0: 990, type: "square", vol: 0.12 }); },
  goal: (c) => {
    hiss(c, { dur: 1.6, f0: 300, f1: 900, q: 0.6, vol: 0.55, swell: 0.55, crowd: true });
    hiss(c, { t: 0.1, dur: 1.4, f0: 700, f1: 1400, q: 0.8, vol: 0.3, swell: 0.5, crowd: true });
    tone(c, { dur: 0.9, f0: 330, f1: 660, type: "triangle", vol: 0.16, attack: 0.1 });
  },
  whistle: (c) => {
    tone(c, { dur: 0.35, f0: 2900, type: "sine", vol: 0.16 });
    tone(c, { t: 0.02, dur: 0.33, f0: 3050, type: "sine", vol: 0.1 });
    hiss(c, { dur: 0.35, f0: 3000, q: 4, vol: 0.05 });
  },
  win: (c) => {
    notes([523, 659, 784, 1047], 0.13, 0.22, "square", 0.12, c);
    tone(c, { t: 0.55, dur: 0.7, f0: 1047, type: "triangle", vol: 0.2 });
    tone(c, { t: 0.55, dur: 0.7, f0: 784, type: "triangle", vol: 0.14 });
    hiss(c, { t: 0.4, dur: 1.0, f0: 400, f1: 1000, q: 0.6, vol: 0.25, swell: 0.3, crowd: true });
  },
  lose: (c) => notes([392, 330, 262, 196], 0.17, 0.3, "triangle", 0.18, c),
  unlock: (c) => { tone(c, { dur: 0.25, f0: 1175, type: "sine", vol: 0.16 }); tone(c, { t: 0.09, dur: 0.4, f0: 1568, type: "sine", vol: 0.16 }); tone(c, { t: 0.18, dur: 0.5, f0: 2093, type: "sine", vol: 0.09 }); },
  error: (c) => { tone(c, { dur: 0.12, f0: 180, type: "sawtooth", vol: 0.14 }); tone(c, { t: 0.13, dur: 0.18, f0: 140, type: "sawtooth", vol: 0.14 }); },
  // A softer, lower tap for buttons that open or close things.
  click: (c) => { tone(c, { dur: 0.035, f0: 760, f1: 520, type: "triangle", vol: 0.11 }); hiss(c, { dur: 0.03, f0: 4200, q: 1, vol: 0.04 }); },
  // Two short blasts to start a match.
  kickoff: (c) => {
    for (const t of [0, 0.3]) {
      tone(c, { t, dur: 0.22, f0: 2900, type: "sine", vol: 0.16 });
      tone(c, { t: t + 0.02, dur: 0.2, f0: 3060, type: "sine", vol: 0.1 });
      hiss(c, { t, dur: 0.22, f0: 3000, q: 4, vol: 0.05 });
    }
    hiss(c, { t: 0.2, dur: 1.2, f0: 350, f1: 800, q: 0.6, vol: 0.3, swell: 0.4, crowd: true });
  },
  // Three long blasts, then the crowd.
  fulltime: (c) => {
    for (const t of [0, 0.5, 1.0]) {
      tone(c, { t, dur: t === 1.0 ? 0.6 : 0.34, f0: 2850, type: "sine", vol: 0.16 });
      tone(c, { t: t + 0.02, dur: t === 1.0 ? 0.58 : 0.32, f0: 3000, type: "sine", vol: 0.1 });
      hiss(c, { t, dur: t === 1.0 ? 0.6 : 0.34, f0: 3000, q: 4, vol: 0.05 });
    }
    hiss(c, { t: 1.1, dur: 1.6, f0: 350, f1: 900, q: 0.6, vol: 0.4, swell: 0.6, crowd: true });
  },
  // The crowd draws breath for a chance.
  chance: (c) => { hiss(c, { dur: 0.8, f0: 300, f1: 800, q: 0.7, vol: 0.3, swell: 0.55, crowd: true }); },
  // They score: a groan that sinks.
  concede: (c) => { hiss(c, { dur: 1.2, f0: 500, f1: 180, q: 0.6, vol: 0.5, swell: 0.12, crowd: true }); tone(c, { dur: 0.7, f0: 196, f1: 110, type: "triangle", vol: 0.1, attack: 0.05 }); },
  // Coins and a till bell for money and signings.
  cash: (c) => {
    tone(c, { dur: 0.07, f0: 1800, type: "square", vol: 0.07 });
    tone(c, { t: 0.06, dur: 0.07, f0: 2300, type: "square", vol: 0.07 });
    tone(c, { t: 0.14, dur: 0.5, f0: 3136, type: "sine", vol: 0.12 });
    tone(c, { t: 0.14, dur: 0.5, f0: 4186, type: "sine", vol: 0.05 });
  },
  // A heavy thud for building work.
  build: (c) => { tone(c, { dur: 0.22, f0: 120, f1: 45, type: "sine", vol: 0.3 }); hiss(c, { dur: 0.12, f0: 300, f1: 120, q: 0.8, vol: 0.16 }); tone(c, { t: 0.2, dur: 0.18, f0: 110, f1: 45, type: "sine", vol: 0.22 }); },
  // A short cheer when something goes your way.
  cheer: (c) => { hiss(c, { dur: 1.0, f0: 350, f1: 950, q: 0.6, vol: 0.55, swell: 0.3, crowd: true }); },
  // Logo slam: metallic thud + crowd swell, timed to the intro end card.
  slam: (c) => {
    tone(c, { dur: 0.5, f0: 160, f1: 42, type: "sine", vol: 0.55 });
    tone(c, { dur: 0.28, f0: 1240, f1: 620, type: "triangle", vol: 0.12 });
    hiss(c, { dur: 0.16, f0: 2600, f1: 700, q: 0.8, vol: 0.22 });
    hiss(c, { t: 0.03, dur: 1.8, f0: 320, f1: 980, q: 0.6, vol: 0.6, swell: 0.35, crowd: true });
    hiss(c, { t: 0.12, dur: 1.5, f0: 750, f1: 1500, q: 0.8, vol: 0.28, swell: 0.4, crowd: true });
  },
};

// ---------------------------------------------------------------- crowd bed
// A looping murmur for match screens. It follows a level from 0 to 1 and sits
// under the master gain, so the mute switch silences it too.
let bed: { src: AudioBufferSourceNode; lp: BiquadFilterNode; hp: BiquadFilterNode; g: GainNode; lfo: OscillatorNode; lfoG: GainNode } | null = null;
let crowdLevel = 0; // wanted level. 0 means off
const BED_MAX = 0.14;

function bedStart(c: AudioContext): void {
  if (bed || !master) return;
  const src = c.createBufferSource();
  src.buffer = crowdNoise(c);
  src.loop = true;
  // Rumble only: nothing above about a kilohertz, nothing below the thump of a big room.
  const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 110; hp.Q.value = 0.5;
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.Q.value = 0.4;
  const g = c.createGain();
  g.gain.value = 0.0001;
  // A slow wave makes the crowd swell and ebb, like people and not a machine.
  const lfo = c.createOscillator(); lfo.type = "sine"; lfo.frequency.value = 0.17;
  const lfoG = c.createGain(); lfoG.gain.value = 0;
  lfo.connect(lfoG); lfoG.connect(g.gain);
  src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(master);
  src.start(0, Math.random() * 4); lfo.start();
  bed = { src, lp, hp, g, lfo, lfoG };
}
function bedSet(c: AudioContext, level: number, ramp: number): void {
  if (!bed) return;
  const t = c.currentTime;
  bed.g.gain.cancelScheduledValues(t);
  bed.g.gain.setTargetAtTime(Math.max(0.0001, level * BED_MAX), t, ramp / 3);
  bed.lfoG.gain.setTargetAtTime(level * BED_MAX * 0.4, t, ramp / 3);
  // A busier crowd is a little brighter as well as louder.
  bed.lp.frequency.setTargetAtTime(500 + level * 600, t, ramp / 3);
}
const CROWD_KEY = "tm-crowd-off-v1";
let crowdOff: boolean | null = null;
/** The crowd murmur has its own switch, apart from the main mute. */
export function crowdEnabled(): boolean {
  if (crowdOff === null) { try { crowdOff = store()?.getItem(CROWD_KEY) === "1"; } catch { crowdOff = false; } }
  return !crowdOff;
}
export function setCrowdEnabled(on: boolean): void {
  try {
    crowdOff = !on;
    try { store()?.setItem(CROWD_KEY, on ? "0" : "1"); } catch { /* ignore */ }
    if (!on) {
      const b = bed;
      if (b && ctx) { bed = null; const t = ctx.currentTime; b.g.gain.cancelScheduledValues(t); b.g.gain.setTargetAtTime(0.0001, t, 0.1); b.src.stop(t + 0.5); b.lfo.stop(t + 0.5); }
    } else if (crowdLevel > 0) startCrowd(crowdLevel);
  } catch { /* never throw */ }
}

/** Start the crowd murmur at a level from 0 to 1. Safe to call again. */
export function startCrowd(level = 0.3): void {
  try {
    loadMute();
    crowdLevel = Math.max(0.0001, Math.min(1, level));
    if (muted || !crowdEnabled()) return;
    const c = ensure();
    if (!c) return;
    bedStart(c);
    bedSet(c, crowdLevel, 0.6);
  } catch { /* never throw */ }
}
/** Move the crowd level, from 0 to 1, over about `ramp` seconds. */
export function setCrowd(level: number, ramp = 0.8): void {
  try {
    crowdLevel = Math.max(0, Math.min(1, level));
    if (!bed || !ctx) return;
    bedSet(ctx, crowdLevel, ramp);
  } catch { /* never throw */ }
}
/** Fade the crowd out and stop it. */
export function stopCrowd(): void {
  try {
    crowdLevel = 0;
    const b = bed;
    if (!b || !ctx) { bed = null; return; }
    bed = null;
    const t = ctx.currentTime;
    b.g.gain.cancelScheduledValues(t);
    b.g.gain.setTargetAtTime(0.0001, t, 0.15);
    b.src.stop(t + 0.8);
    b.lfo.stop(t + 0.8);
  } catch { bed = null; }
}
export const crowdOn = (): boolean => bed !== null;

let lastAt = 0;
export function play(name: SoundName): void {
  try {
    loadMute();
    if (muted) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if ((name === "tap" || name === "click") && now - lastAt < 40) return; // cheap guard against rapid retriggers and a click plus a tap
    lastAt = now;
    const c = ensure();
    if (!c || !master) return;
    VOICES[name]?.(c);
  } catch { /* sound must never break the game */ }
}

// ---------------------------------------------------------------- click sounds
let clicksOn = false;
/** One listener gives every button a click. Buttons that already play their own tap are not doubled. Opt out with data-sound="off". */
export function installClickSounds(): void {
  if (clicksOn || typeof document === "undefined") return;
  clicksOn = true;
  document.addEventListener("click", (e) => {
    try {
      const el = (e.target as Element | null)?.closest?.("button, [role='button'], a[href], .btn-hard, .ticket");
      if (!el) return;
      if (el.closest("[data-sound='off']") || el.classList.contains("sound-toggle")) return;
      if ((el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") return;
      play("click");
    } catch { /* never throw */ }
  }, true);
}

// ---------------------------------------------------------------- menu music
// Simple generated melodic loop for menus/hub: soft piano-ish arpeggio over
// Am–F–C–G, no audio file, seamless 16s cycle, low volume. Starts only
// after a user gesture (callers gate on intro unmute/skip or first tap) and
// follows the persisted mute toggle. Stops outside the hub so matches and
// the intro voice stay clean.
let menuTimer: number | null = null;
let menuWanted = false;
let menuStep = 0;
const CHORDS = [
  { bass: 110.0, notes: [220.0, 261.63, 329.63, 440.0] },   // Am
  { bass: 87.31, notes: [174.61, 220.0, 261.63, 349.23] },  // F
  { bass: 130.81, notes: [261.63, 329.63, 392.0, 523.25] }, // C
  { bass: 98.0, notes: [196.0, 246.94, 293.66, 392.0] },    // G
];
const MELODY = [4, -1, 3, 2, 4, -1, 3, 1, 4, -1, 3, 2, 3, 2, 1, -1];
function menuBar(c: AudioContext): void {
  const chord = CHORDS[Math.floor(menuStep / 4) % 4]!;
  const stepInBar = menuStep % 4;
  if (stepInBar === 0) tone(c, { dur: 3.8, f0: chord.bass, type: "sine", vol: 0.10, attack: 0.08 });
  for (let i = 0; i < 4; i++) {
    const idx = MELODY[(menuStep * 4 + i) % MELODY.length]!;
    if (idx < 0) continue;
    const f = chord.notes[idx % chord.notes.length]! * (idx >= 4 ? 1 : 1);
    tone(c, { t: i * 0.5, dur: 1.1, f0: f, type: "triangle", vol: 0.055, attack: 0.02 });
    tone(c, { t: i * 0.5, dur: 0.7, f0: f * 2, type: "sine", vol: 0.016, attack: 0.02 });
  }
  menuStep++;
}
export function startMenuMusic(): void {
  try {
    menuWanted = true;
    loadMute();
    if (muted || menuTimer) return;
    const c = ensure();
    if (!c || !master) return;
    menuBar(c);
    menuTimer = window.setInterval(() => { if (!muted && ctx) menuBar(ctx); }, 2000);
  } catch { /* never throw */ }
}
export function stopMenuMusic(keepWanted = false): void {
  try {
    if (!keepWanted) menuWanted = false;
    if (menuTimer) { window.clearInterval(menuTimer); menuTimer = null; }
  } catch { menuTimer = null; }
}
export const menuMusicOn = (): boolean => menuTimer !== null;

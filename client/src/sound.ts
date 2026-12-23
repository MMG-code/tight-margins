// Sound: recorded music, commentary and crowd from ./audio, plus a tiny WebAudio
// synth for taps and for anything whose file has not loaded yet. Never throws,
// stays silent until a user gesture (the context is created lazily).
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
// Music and crowd each have their own bus so both can dip under the commentary.
let musicBus: GainNode | null = null;
let crowdBus: GainNode | null = null;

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
    if (muted) hush();
    syncMusic();
    for (const fn of [...listeners]) { try { fn(muted); } catch { /* ignore */ } }
  } catch { /* never throw */ }
}
export function subscribeMute(fn: (muted: boolean) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function ensure(): AudioContext | null {
  try {
    if (ctx) { if (ctx.state !== "running") void ctx.resume().catch(() => {}); return ctx; }
    const AC = (typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined);
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.connect(master);
    crowdBus = ctx.createGain(); crowdBus.connect(master);
    ctx.onstatechange = () => syncMusic();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  } catch { ctx = null; master = null; return null; }
}

// ---------------------------------------------------------------- recorded clips
const clips = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<AudioBuffer | null>>();
/** Fetch and decode a file once. A failed load can be tried again later. */
function load(name: string): Promise<AudioBuffer | null> {
  const got = clips.get(name);
  if (got) return Promise.resolve(got);
  const busy = loading.get(name);
  if (busy) return busy;
  const c = ctx;
  if (!c) return Promise.resolve(null);
  const p = (async () => {
    try {
      const res = await fetch(new URL(`./audio/${name}.mp3`, import.meta.url).href);
      if (!res.ok) return null;
      const buf = await c.decodeAudioData(await res.arrayBuffer());
      clips.set(name, buf);
      return buf;
    } catch { return null; } finally { loading.delete(name); }
  })();
  loading.set(name, p);
  return p;
}
interface ClipOpts { t?: number; vol?: number; rate?: number }
let reaction: { src: AudioBufferSourceNode; g: GainNode } | null = null; // the roar or groan still ringing
/** Play a loaded clip. False when it isn't loaded, so the synth can stand in. */
function clip(c: AudioContext, name: string, o: ClipOpts = {}): boolean {
  const buf = clips.get(name);
  if (!buf || !master) { void load(name); return false; }
  const src = c.createBufferSource(), g = c.createGain();
  src.buffer = buf;
  if (o.rate) src.playbackRate.value = o.rate;
  g.gain.value = o.vol ?? 1;
  src.connect(g); g.connect(master);
  src.start(c.currentTime + (o.t ?? 0));
  if (name === "fx-roar" || name === "fx-groan") { // a new reaction takes over from the last, they never pile up
    if (reaction) { reaction.g.gain.setTargetAtTime(0.0001, c.currentTime, 0.12); reaction.src.stop(c.currentTime + 0.7); }
    reaction = { src, g };
  }
  return true;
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
    if (clip(c, "fx-roar", { vol: 1.1 })) return;
    hiss(c, { dur: 1.6, f0: 300, f1: 900, q: 0.6, vol: 0.55, swell: 0.55, crowd: true });
    hiss(c, { t: 0.1, dur: 1.4, f0: 700, f1: 1400, q: 0.8, vol: 0.3, swell: 0.5, crowd: true });
    tone(c, { dur: 0.9, f0: 330, f1: 660, type: "triangle", vol: 0.16, attack: 0.1 });
  },
  whistle: (c) => {
    if (clip(c, "fx-whistle", { vol: 0.5 })) return;
    tone(c, { dur: 0.35, f0: 2900, type: "sine", vol: 0.16 });
    tone(c, { t: 0.02, dur: 0.33, f0: 3050, type: "sine", vol: 0.1 });
    hiss(c, { dur: 0.35, f0: 3000, q: 4, vol: 0.05 });
  },
  win: (c) => {
    if (clip(c, "fx-roar")) return;
    notes([523, 659, 784, 1047], 0.13, 0.22, "square", 0.12, c);
    tone(c, { t: 0.55, dur: 0.7, f0: 1047, type: "triangle", vol: 0.2 });
    tone(c, { t: 0.55, dur: 0.7, f0: 784, type: "triangle", vol: 0.14 });
    hiss(c, { t: 0.4, dur: 1.0, f0: 400, f1: 1000, q: 0.6, vol: 0.25, swell: 0.3, crowd: true });
  },
  lose: (c) => { if (!clip(c, "fx-groan")) notes([392, 330, 262, 196], 0.17, 0.3, "triangle", 0.18, c); },
  unlock: (c) => { tone(c, { dur: 0.25, f0: 1175, type: "sine", vol: 0.16 }); tone(c, { t: 0.09, dur: 0.4, f0: 1568, type: "sine", vol: 0.16 }); tone(c, { t: 0.18, dur: 0.5, f0: 2093, type: "sine", vol: 0.09 }); },
  error: (c) => { tone(c, { dur: 0.12, f0: 180, type: "sawtooth", vol: 0.14 }); tone(c, { t: 0.13, dur: 0.18, f0: 140, type: "sawtooth", vol: 0.14 }); },
  // A softer, lower tap for buttons that open or close things.
  click: (c) => { tone(c, { dur: 0.035, f0: 760, f1: 520, type: "triangle", vol: 0.11 }); hiss(c, { dur: 0.03, f0: 4200, q: 1, vol: 0.04 }); },
  // Two short blasts to start a match.
  kickoff: (c) => {
    if (clip(c, "fx-whistle", { vol: 0.5, rate: 1.25 })) { clip(c, "fx-whistle", { t: 0.36, vol: 0.5 }); return; }
    for (const t of [0, 0.3]) {
      tone(c, { t, dur: 0.22, f0: 2900, type: "sine", vol: 0.16 });
      tone(c, { t: t + 0.02, dur: 0.2, f0: 3060, type: "sine", vol: 0.1 });
      hiss(c, { t, dur: 0.22, f0: 3000, q: 4, vol: 0.05 });
    }
    hiss(c, { t: 0.2, dur: 1.2, f0: 350, f1: 800, q: 0.6, vol: 0.3, swell: 0.4, crowd: true });
  },
  // Three long blasts, then the crowd.
  fulltime: (c) => {
    if (clip(c, "fx-whistle", { vol: 0.5 })) { clip(c, "fx-whistle", { t: 0.6, vol: 0.5 }); clip(c, "fx-whistle", { t: 1.2, vol: 0.5, rate: 0.8 }); return; }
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
  concede: (c) => { if (clip(c, "fx-groan", { vol: 1.1 })) return; hiss(c, { dur: 1.2, f0: 500, f1: 180, q: 0.6, vol: 0.5, swell: 0.12, crowd: true }); tone(c, { dur: 0.7, f0: 196, f1: 110, type: "triangle", vol: 0.1, attack: 0.05 }); },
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
  cheer: (c) => { if (clip(c, "fx-roar", { vol: 0.8 })) return; hiss(c, { dur: 1.0, f0: 350, f1: 950, q: 0.6, vol: 0.55, swell: 0.3, crowd: true }); },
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
let bed: { src: AudioBufferSourceNode; lp: BiquadFilterNode; hp: BiquadFilterNode; g: GainNode; lfo: OscillatorNode; lfoG: GainNode; real: boolean; max: number } | null = null;
let crowdLevel = 0; // wanted level. 0 means off
const BED_MAX = 0.14, REAL_MAX = 1.2;
const CROWD_LOOP = 14; // seconds
const LEAD = 0.25; // loops carry a wrapped quarter second at each end, so decoder delay never opens a gap

function bedStart(c: AudioContext): void {
  if (bed || !master) return;
  // The recorded crowd when it is ready. Until then a soft rumble holds the place.
  const rec = clips.get("crowd"), real = !!rec;
  if (!rec) void load("crowd").then((b) => { if (b && bed && !bed.real && ctx) { dropBed(0.3); bedStart(ctx); bedSet(ctx, crowdLevel, 0.6); } });
  const src = c.createBufferSource();
  src.buffer = rec ?? crowdNoise(c);
  src.loop = true;
  if (real) { src.loopStart = LEAD; src.loopEnd = LEAD + CROWD_LOOP; }
  // Rumble only: nothing above about a kilohertz, nothing below the thump of a big room.
  const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = real ? 60 : 110; hp.Q.value = 0.5;
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.Q.value = 0.4;
  const g = c.createGain();
  g.gain.value = 0.0001;
  // A slow wave makes the crowd swell and ebb, like people and not a machine.
  const lfo = c.createOscillator(); lfo.type = "sine"; lfo.frequency.value = 0.17;
  const lfoG = c.createGain(); lfoG.gain.value = 0;
  lfo.connect(lfoG); lfoG.connect(g.gain);
  src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(crowdBus ?? master);
  src.start(0, LEAD + Math.random() * 4); lfo.start();
  bed = { src, lp, hp, g, lfo, lfoG, real, max: real ? REAL_MAX : BED_MAX };
}
function bedSet(c: AudioContext, level: number, ramp: number): void {
  if (!bed) return;
  const t = c.currentTime;
  bed.g.gain.cancelScheduledValues(t);
  bed.g.gain.setTargetAtTime(Math.max(0.0001, level * bed.max), t, ramp / 3);
  bed.lfoG.gain.setTargetAtTime(level * bed.max * 0.3, t, ramp / 3);
  // A busier crowd is a little brighter as well as louder.
  bed.lp.frequency.setTargetAtTime(bed.real ? 2500 + level * 6000 : 500 + level * 600, t, ramp / 3);
}
function dropBed(fade: number): void {
  const b = bed;
  bed = null;
  if (!b || !ctx) return;
  const t = ctx.currentTime;
  b.g.gain.cancelScheduledValues(t);
  b.g.gain.setTargetAtTime(0.0001, t, fade);
  b.src.stop(t + fade * 5);
  b.lfo.stop(t + fade * 5);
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
      dropBed(0.1);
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
    dropBed(0.15);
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

// ---------------------------------------------------------------- switches
function pref(key: string) {
  let off: boolean | null = null;
  return {
    on(): boolean {
      if (off === null) { try { off = store()?.getItem(key) === "1"; } catch { off = false; } }
      return !off;
    },
    set(on: boolean): void { off = !on; try { store()?.setItem(key, on ? "0" : "1"); } catch { /* ignore */ } },
  };
}
const musicPref = pref("tm-music-off-v1"), voicePref = pref("tm-voice-off-v1");
export const musicEnabled = (): boolean => musicPref.on();
export function setMusicEnabled(on: boolean): void { try { musicPref.set(on); syncMusic(); } catch { /* never throw */ } }
export const commentaryEnabled = (): boolean => voicePref.on();
export function setCommentaryEnabled(on: boolean): void { try { voicePref.set(on); if (!on) hush(); } catch { /* never throw */ } }

// ---------------------------------------------------------------- music
// Two instrumental loops that take turns. Louder on the hub, quieter in the
// modes, silent during matches so the crowd and commentary have the floor.
const TRACKS = [{ name: "music-funk", loop: 30.963, times: 4 }, { name: "music-garage", loop: 37.5, times: 3 }];
const MUSIC_VOL = { hub: 0.55, mode: 0.3 };
let musicMode: keyof typeof MUSIC_VOL | null = null;
let holds = 0;
let trackAt = 0;
let track: { src: AudioBufferSourceNode; g: GainNode; timer: ReturnType<typeof setTimeout> } | null = null;

function endTrack(fade: number): void {
  const m = track;
  track = null;
  if (!m || !ctx) return;
  clearTimeout(m.timer);
  const t = ctx.currentTime;
  m.g.gain.cancelScheduledValues(t);
  m.g.gain.setTargetAtTime(0.0001, t, fade / 3);
  m.src.stop(t + fade * 1.5);
}
function beginTrack(c: AudioContext, buf: AudioBuffer): void {
  const info = TRACKS[trackAt]!, src = c.createBufferSource(), g = c.createGain();
  src.buffer = buf;
  src.loop = true; src.loopStart = LEAD; src.loopEnd = LEAD + info.loop;
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.setTargetAtTime(MUSIC_VOL[musicMode ?? "mode"], c.currentTime, 0.25);
  src.connect(g); g.connect(musicBus ?? master!);
  src.start(0, LEAD);
  const timer = setTimeout(() => { endTrack(1.2); trackAt = (trackAt + 1) % TRACKS.length; syncMusic(); }, info.loop * info.times * 1000);
  track = { src, g, timer };
}
const musicWanted = (): boolean => !!musicMode && !holds && !muted && musicEnabled();
/** Makes what is playing match what is wanted. Nothing downloads before the first tap. */
function syncMusic(): void {
  try {
    if (!musicWanted()) { endTrack(0.5); return; }
    const c = ctx;
    if (!c || c.state !== "running") return;
    if (track) { track.g.gain.setTargetAtTime(MUSIC_VOL[musicMode!], c.currentTime, 0.4); return; }
    const name = TRACKS[trackAt]!.name, buf = clips.get(name);
    if (buf) beginTrack(c, buf);
    else void load(name).then((b) => { if (b && !track && musicWanted() && ctx?.state === "running") syncMusic(); });
  } catch { /* never throw */ }
}
let waking = false;
/** Phones only let sound start from a tap, and stop it when the app is left. */
function wakeOnTap(): void {
  if (waking || typeof window === "undefined" || !window.addEventListener) return;
  waking = true;
  const wake = () => { try { if (!muted && ctx?.state !== "running") { ensure(); syncMusic(); } } catch { /* never throw */ } };
  for (const e of ["pointerup", "touchend", "click", "keydown"]) window.addEventListener(e, wake, { capture: true, passive: true });
  window.addEventListener("visibilitychange", () => {
    try { if (ctx) void (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); } catch { /* never throw */ }
  }, true);
}
/** Which music should be playing: the hub's, a mode's, or none. */
export function setMusic(mode: "hub" | "mode" | null): void {
  loadMute();
  musicMode = mode;
  wakeOnTap();
  syncMusic();
}
/** Silence the music while a match is on. Call the result to give it back. */
export function holdMusic(): () => void {
  holds++;
  syncMusic();
  let done = false;
  return () => { if (!done) { done = true; holds--; syncMusic(); } };
}
export const musicOn = (): boolean => track !== null;

// ---------------------------------------------------------------- commentary
// name: [how much it matters, the recordings]. A line never talks over one that
// matters as much, never repeats straight away, and small moments leave a gap.
const LINES = {
  goal: [3, ["goal1", "goal2", "goal3", "goal5", "goal6"]], corner: [3, ["goal4", "goal3"]], concede: [3, ["concede1", "concede2", "concede3"]],
  champions: [4, ["champions1"]], win: [4, ["win1"]], lose: [4, ["lose1"]], full: [3, ["full1"]], pens: [3, ["pens1"]],
  injury: [2, ["injury1"]], half: [2, ["half1"]], kickoff: [2, ["kickoff1", "kickoff2"]], yellow: [2, ["yellow1", "yellow2"]],
  save: [1, ["save1", "save2"]], tackle: [1, ["tackle1", "tackle2"]], block: [1, ["tackle2"]],
  wide: [1, ["miss2"]], over: [1, ["miss3"]], miss: [1, ["miss1", "miss4"]],
  sign: [1, ["sign1", "sign2", "sign3"]], right: [2, ["right1", "right2", "right3"]], wrong: [1, ["wrong1"]], again: [2, ["wrong2"]],
} satisfies Record<string, [number, string[]]>;
export type Line = keyof typeof LINES;
export const LINE_NAMES = Object.keys(LINES) as Line[];
const GAP = 2.2, LATE = 1200, VOICE_VOL = 1.35;
let talking: { src: AudioBufferSourceNode; g: GainNode; rank: number; from: number; until: number } | null = null;
let asked = 0;
const lastSaid = new Map<Line, string>();

function duck(c: AudioContext, down: boolean, at: number): void {
  musicBus?.gain.setTargetAtTime(down ? 0.35 : 1, at, down ? 0.06 : 0.35);
  crowdBus?.gain.setTargetAtTime(down ? 0.55 : 1, at, down ? 0.06 : 0.35);
}
function hush(): void {
  const v = talking;
  talking = null; asked++;
  if (!v || !ctx) return;
  const t = ctx.currentTime;
  v.g.gain.setTargetAtTime(0.0001, t, 0.03);
  v.src.stop(t + 0.2);
  for (const b of [musicBus, crowdBus]) b?.gain.cancelScheduledValues(t);
  duck(ctx, false, t);
}
/** Have the commentator call something. Returns true when a line was taken on. */
export function say(line: Line, delay = 0): boolean {
  try {
    loadMute();
    if (muted || !commentaryEnabled() || !LINES[line]) return false;
    const c = ensure();
    if (!c || !master) return false;
    const [rank, takes] = LINES[line] as [number, string[]];
    if (talking) {
      // Another goal cuts in on the last one once its first words are out.
      const goalAgain = rank === 3 && talking.rank === 3 && c.currentTime > talking.from + 1.4;
      if (c.currentTime < talking.until ? talking.rank >= rank && !goalAgain : rank === 1 && c.currentTime < talking.until + GAP) return false;
      hush();
    }
    const fresh = takes.filter((x) => x !== lastSaid.get(line));
    const pool = fresh.length ? fresh : takes;
    const take = pool[Math.floor(Math.random() * pool.length)]!;
    lastSaid.set(line, take);
    const mine = ++asked, t0 = Date.now();
    const start = (buf: AudioBuffer | null) => {
      try {
        // Too late, or something newer was called while this one was loading.
        if (!buf || mine !== asked || muted || !commentaryEnabled() || !master || Date.now() - t0 > LATE) return;
        const src = c.createBufferSource(), g = c.createGain(), at = c.currentTime + delay;
        src.buffer = buf; g.gain.value = VOICE_VOL;
        src.connect(g); g.connect(master);
        src.start(at);
        talking = { src, g, rank, from: at, until: at + buf.duration };
        duck(c, true, at); duck(c, false, at + buf.duration);
      } catch { /* never throw */ }
    };
    const buf = clips.get(`say-${take}`);
    if (buf) start(buf); else void load(`say-${take}`).then(start);
    return true;
  } catch { return false; }
}
/** Load lines ahead of a match or a round, so the first call isn't late. */
export function readyLines(lines: Line[]): void {
  try {
    if (!ctx || muted) return;
    for (const f of ["fx-roar", "fx-groan", "fx-whistle"]) void load(f);
    if (commentaryEnabled()) for (const l of lines) for (const take of LINES[l][1]) void load(`say-${take}`);
  } catch { /* never throw */ }
}
export const talkingNow = (): boolean => !!talking && !!ctx && ctx.currentTime < talking.until;

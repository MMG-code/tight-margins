// Sound rig: runs sound.ts against a fake AudioContext. It can't hear anything,
export {};
// so it checks the wiring: nothing throws, mute silences, the crowd bed starts,
// follows a level, stops and returns after unmute, and click sounds don't double.
// Run: npx tsx scripts/sound_rig.ts
const issues: string[] = [];
let checks = 0;
const ok = (c: boolean, m: string) => { checks++; if (!c && issues.length < 30) issues.push(m); };

let created = { osc: 0, buf: 0, gain: 0, filt: 0 };
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
class FakeCtx {
  currentTime = 0; sampleRate = 8000; state = "running"; destination = {};
  resume() { return Promise.resolve(); }
  createGain() { created.gain++; return { gain: param(), connect() {} }; }
  createOscillator() { created.osc++; return { type: "", frequency: param(), connect() {}, start() {}, stop() {} }; }
  createBiquadFilter() { created.filt++; return { type: "", Q: param(), frequency: param(), connect() {} }; }
  createBuffer(_c: number, len: number) { created.buf++; return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return { buffer: null, loop: false, connect() {}, start() {}, stop() {} }; }
}
const store = new Map<string, string>();
const listeners: ((e: unknown) => void)[] = [];
(globalThis as Record<string, unknown>).window = { AudioContext: FakeCtx };
(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
(globalThis as Record<string, unknown>).document = { addEventListener: (_t: string, fn: (e: unknown) => void) => { listeners.push(fn); } };

const S = await import("../client/src/sound");
const names: string[] = ["tap","flip","sign","goal","whistle","win","lose","unlock","error","click","kickoff","fulltime","chance","concede","cash","build","cheer"];

// The crowd noise must rumble, not hiss. Roughness is the energy of the sample-to-sample change
// divided by the energy of the signal: about 2 for white noise (TV static), far lower for a rumble.
{
  const rough = (a: Float32Array) => { let d = 0, e = 0; for (let i = 1; i < a.length; i++) { d += (a[i]! - a[i - 1]!) ** 2; e += a[i]! ** 2; } return d / Math.max(1e-12, e); };
  const white = new Float32Array(44100).map(() => Math.random() * 2 - 1);
  const brown = S.brownNoise(44100 * 8);
  ok(rough(white) > 1.7, `white noise roughness ${rough(white).toFixed(2)} not about 2`);
  ok(rough(brown) < 0.1, `crowd noise roughness ${rough(brown).toFixed(3)}, it still hisses`);
  let peak = 0; for (const v of brown) peak = Math.max(peak, Math.abs(v));
  ok(peak <= 0.75 && peak > 0.2, `crowd noise peak ${peak.toFixed(2)} out of range`);
  // Loop seam: the jump from the last sample back to the first is no bigger than a typical step.
  const typical = Math.sqrt(rough(brown) * (brown.reduce((s, v) => s + v * v, 0) / brown.length));
  ok(Math.abs(brown[0]! - brown[brown.length - 1]!) < typical * 8 + 0.02, `loop seam jump ${Math.abs(brown[0]! - brown[brown.length - 1]!).toFixed(3)}`);
  ok(brown.every((v) => Number.isFinite(v)), "non-finite crowd sample");
  // Two runs differ, so it is noise and not a fixed pattern.
  const b2 = S.brownNoise(1000);
  ok(b2[10] !== S.brownNoise(1000)[10], "crowd noise is not random");
}

// Every sound plays without throwing and makes audio nodes.
for (const n of names) {
  const before = created.osc + created.buf;
  let threw = false;
  try { S.play(n as never); } catch { threw = true; }
  ok(!threw, `${n} threw`);
  // the tap guard may skip fast repeats, so only require nodes once overall below
  void before;
}
ok(created.osc > 10, "no oscillators were created");
// Unknown names never throw.
try { S.play("nonsense" as never); ok(true, ""); } catch { ok(false, "unknown name threw"); }

// Mute: nothing new is created and the bed doesn't start.
S.setMuted(true);
const mutedBefore = created.osc;
for (const n of names) S.play(n as never);
ok(created.osc === mutedBefore, "sound played while muted");
S.startCrowd(0.4);
ok(!S.crowdOn(), "crowd started while muted");
// Unmute: the crowd bed returns because it was wanted.
S.setMuted(false);
ok(S.crowdOn(), "crowd did not return after unmute");
S.setCrowd(0.9); S.setCrowd(0); S.setCrowd(2); S.setCrowd(-1);
ok(S.crowdOn(), "crowd stopped by setCrowd");
S.stopCrowd();
ok(!S.crowdOn(), "crowd did not stop");
S.stopCrowd(); // twice is fine
S.setCrowd(0.5); // after stop does nothing
ok(!S.crowdOn(), "setCrowd restarted a stopped crowd");
S.startCrowd(0.2); S.startCrowd(0.7);
ok(S.crowdOn(), "second startCrowd broke the bed");
S.stopCrowd();
// The crowd has its own switch.
ok(S.crowdEnabled(), "crowd not enabled by default");
S.setCrowdEnabled(false);
ok(!S.crowdEnabled(), "crowd switch did not turn off");
S.startCrowd(0.5);
ok(!S.crowdOn(), "crowd started while its switch is off");
S.setCrowdEnabled(true);
ok(S.crowdEnabled(), "crowd switch did not turn on");
S.startCrowd(0.5);
ok(S.crowdOn(), "crowd did not start with its switch on");
S.setCrowdEnabled(false);
ok(!S.crowdOn(), "switching the crowd off left the bed running");
S.setCrowdEnabled(true);
S.stopCrowd();

// Click sounds: one listener, installs once, plays click for buttons only, skips disabled and opt-outs.
S.installClickSounds(); S.installClickSounds();
ok(listeners.length === 1, `click listener installed ${listeners.length} times`);
const mkEl = (o: { match?: boolean; disabled?: boolean; optOut?: boolean; toggle?: boolean }) => ({
  closest: (sel: string) => sel.includes("data-sound") ? (o.optOut ? {} : null) : (o.match ? mkSelf(o) : null),
});
const mkSelf = (o: { disabled?: boolean; toggle?: boolean; optOut?: boolean }) => ({ disabled: !!o.disabled, classList: { contains: (c: string) => !!o.toggle && c === "sound-toggle" }, getAttribute: () => null, closest: (sel: string) => (sel.includes("data-sound") && o.optOut ? {} : null) });
const fire = (o: Parameters<typeof mkEl>[0]) => { const b = created.osc + created.buf; listeners[0]!({ target: mkEl(o) }); return created.osc + created.buf - b; };
await new Promise((r) => setTimeout(r, 60)); // clear the retrigger guard
ok(fire({ match: true }) > 0, "button click made no sound");
await new Promise((r) => setTimeout(r, 60));
ok(fire({ match: false }) === 0, "non-button click made a sound");
await new Promise((r) => setTimeout(r, 60));
ok(fire({ match: true, disabled: true }) === 0, "disabled button made a sound");
await new Promise((r) => setTimeout(r, 60));
ok(fire({ match: true, optOut: true }) === 0, "opted-out button made a sound");
await new Promise((r) => setTimeout(r, 60));
ok(fire({ match: true, toggle: true }) === 0, "sound toggle clicked twice");
// A click followed at once by a tap is a single sound.
await new Promise((r) => setTimeout(r, 60));
const b0 = created.osc + created.buf;
listeners[0]!({ target: mkEl({ match: true }) }); S.play("tap");
const one = created.osc + created.buf - b0;
await new Promise((r) => setTimeout(r, 60));
const b1 = created.osc + created.buf; S.play("click"); const clickOnly = created.osc + created.buf - b1;
ok(one <= clickOnly, `click plus tap made ${one} nodes, a click alone makes ${clickOnly}`);

console.log(`sound rig: ${checks} checks, ${issues.length} issues`);
for (const m of issues) console.log(" -", m);
process.exit(issues.length ? 1 : 0);

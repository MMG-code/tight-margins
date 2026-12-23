// Headless checks for the live match movement model and the minute-by-minute engine path.
// Run: npx tsx scripts/matchview_rig.ts [careers]
import * as M from "../client/src/career";
import { START, balanceOf, ballAt, hashStr, nextPlay, place, rng, shapeOf, shotTarget } from "../client/src/matchmotion";
import type { PlayState, Spot } from "../client/src/matchmotion";
import type { Pos } from "../client/src/career";

let checks = 0; const issues: string[] = [];
const ok = (c: boolean, m: string) => { checks++; if (!c) { if (issues.length < 25) issues.push(m); } };

const SHAPES: Pos[][] = [
  ["G", "D", "D", "D", "D", "M", "M", "M", "M", "F", "F"],
  ["G", "D", "D", "D", "D", "M", "M", "M", "M", "M", "F"],
  ["G", "D", "D", "D", "M", "M", "M", "M", "F", "F", "F"],
  ["G", "D", "D", "D", "D", "D", "M", "M", "M", "F", "F"],
  ["G", "D", "D", "D", "M", "M", "M", "F", "F"],
];

// 1. Placement stays on the pitch, the teams hold their halves at the start, and drift is deterministic.
for (const slots of SHAPES) {
  const shape = shapeOf(slots);
  ok(shape.length === slots.length, "shape length");
  for (const sh of shape) ok(sh.x > 0 && sh.x < 100 && sh.d >= 0 && sh.d <= 1, "shape bounds");
  for (let tick = 0; tick < 120; tick++) {
    for (const push of [-1, 0, 1]) {
      for (const ball of [{ x: 50, y: 50 }, { x: 5, y: 3 }, { x: 95, y: 97 }] as Spot[]) {
        const u = place({ side: "user", shape, ball, push, tick, seed: 42, calm: false });
        const o = place({ side: "opp", shape, ball, push: -push, tick, seed: 42, calm: false });
        for (const s of [...u, ...o]) ok(Number.isFinite(s.x) && Number.isFinite(s.y) && s.x >= 6 && s.x <= 94 && s.y >= 5 && s.y <= 95, `off pitch ${s.x},${s.y}`);
        // keepers stay near their own goal
        ok(u[0]!.y > 70, `user keeper too far up: ${u[0]!.y}`);
        ok(o[0]!.y < 30, `opp keeper too far down: ${o[0]!.y}`);
      }
    }
  }
  const a = place({ side: "user", shape, ball: { x: 50, y: 50 }, push: 0, tick: 5, seed: 9, calm: false });
  const b = place({ side: "user", shape, ball: { x: 50, y: 50 }, push: 0, tick: 5, seed: 9, calm: false });
  ok(JSON.stringify(a) === JSON.stringify(b), "placement not deterministic");
  // at kick-off the outfield of each side is in its own half (allowing for drift)
  const u0 = place({ side: "user", shape, ball: { x: 50, y: 50 }, push: 0, tick: 0, seed: 1, calm: true });
  const o0 = place({ side: "opp", shape, ball: { x: 50, y: 50 }, push: 0, tick: 0, seed: 1, calm: true });
  ok(u0.slice(1).every((s) => s.y > 42), "user outfield crosses halfway at kick-off");
  ok(o0.slice(1).every((s) => s.y < 58), "opp outfield crosses halfway at kick-off");
  // pushing up moves the line forward
  const lo = place({ side: "user", shape, ball: { x: 50, y: 50 }, push: -1, tick: 0, seed: 1, calm: true });
  const hi = place({ side: "user", shape, ball: { x: 50, y: 50 }, push: 1, tick: 0, seed: 1, calm: true });
  ok(hi[shape.length - 1]!.y < lo[shape.length - 1]!.y, "push does not move the forwards up");
}

// 2. The ball keeps moving between valid players, both sides get it, and a side on top gets more of it.
for (const bal of [-1, 0, 1]) {
  const slots = SHAPES[0]!, shape = shapeOf(slots);
  const r = rng(7 + bal);
  let st: PlayState = START; let user = 0; const N = 4000; let passes = 0;
  const carriers = new Set<string>();
  for (let t = 0; t < N; t++) {
    const u = place({ side: "user", shape, ball: { x: 50, y: 50 }, push: bal, tick: t, seed: 3, calm: false });
    const o = place({ side: "opp", shape, ball: { x: 50, y: 50 }, push: -bal, tick: t, seed: 3, calm: false });
    const next = nextPlay(st, { r, balance: bal, userSlots: slots, oppSlots: slots, userPos: u, oppPos: o });
    ok(next.carrier >= 0 && next.carrier < slots.length, "carrier out of range");
    ok(next.moves === st.moves + 1, "moves counter");
    if (next.poss === "user") user++;
    if (next.carrier !== st.carrier || next.poss !== st.poss) passes++;
    carriers.add(`${next.poss}${next.carrier}`);
    const b = ballAt((next.poss === "user" ? u : o)[next.carrier], next.poss);
    ok(b.x >= 3 && b.x <= 97 && b.y >= 2 && b.y <= 98, "ball off pitch");
    st = next;
  }
  const share = user / N;
  if (bal === 1) ok(share > 0.55, `on top but only ${share.toFixed(2)} of the ball`);
  if (bal === -1) ok(share < 0.45, `pressed but ${share.toFixed(2)} of the ball`);
  if (bal === 0) ok(share > 0.4 && share < 0.6, `even game gives ${share.toFixed(2)}`);
  ok(passes / N > 0.85, `ball barely moves: ${passes / N}`);
  ok(carriers.size >= 18, `only ${carriers.size} different carriers`);
}
{
  const r = rng(5);
  for (const side of ["user", "opp"] as const) for (const goal of [false, true]) for (let i = 0; i < 200; i++) {
    const t = shotTarget(side, goal, r);
    ok(t.x >= 30 && t.x <= 70, "shot target x");
    ok(side === "user" ? t.y < 6 : t.y > 94, "shot target is at the wrong goal");
  }
  ok(hashStr("a|b") === hashStr("a|b") && hashStr("a|b") !== hashStr("b|a"), "hash");
}

// 3. Balance reads the engine's own events.
ok(balanceOf([], 30) === 0, "balance empty");
ok(balanceOf([{ minute: 29, kind: "chance", side: "user" }, { minute: 28, kind: "goal", side: "user" }], 30) > 0.5, "balance user");
ok(balanceOf([{ minute: 29, kind: "chance", side: "opp" }, { minute: 28, kind: "chance", side: "opp" }, { minute: 27, kind: "chance", side: "opp" }], 30) <= -1 + 1e-9, "balance opp");
ok(balanceOf([{ minute: 5, kind: "chance", side: "user" }], 30) === 0, "old events count");

// 4. Playing a match minute by minute: same rules as 15-minute steps, and no spam in the feed.
const N = Number(process.argv[2] ?? 6);
for (let n = 0; n < N; n++) {
  const c = M.newCareer("Rig Manager", "Aston Villa", 2024);
  const f = M.userFixture(c);
  ok(!!f, "no fixture");
  const msg = M.startLiveMatch(c);
  ok(!!c.liveMatch, `no live match: ${msg}`);
  const lm = c.liveMatch!;
  let guard = 0, lastMinute = 0;
  while (c.liveMatch && guard++ < 200) {
    const before = c.liveMatch.minute;
    M.advanceLiveMatch(c, 1);
    if (!c.liveMatch) break;
    ok(c.liveMatch.minute === before + 1, `minute stepped ${before}->${c.liveMatch.minute}`);
    lastMinute = c.liveMatch.minute;
    if (c.liveMatch.minute === 45) ok(c.liveMatch.events.some((e) => e.text.startsWith("Half-time")), "no half-time line");
  }
  ok(!c.liveMatch, "match did not finish");
  ok(lastMinute === 89 || lastMinute === 0, `last minute ${lastMinute}`);
  const infos = lm.events.filter((e) => e.kind === "info").length;
  // kick-off + half-time + at most one mood line per quarter hour
  ok(infos <= 1 + 1 + 6, `${infos} info lines in the feed`);
  const goals = lm.events.filter((e) => e.kind === "goal").length;
  ok(goals === lm.hg + lm.ag, `goal events ${goals} vs score ${lm.hg}-${lm.ag}`);
  ok(lm.scorers.length === lm.hg + lm.ag, "scorers vs score");
}
// 15-minute steps still give one mood line per step.
{
  const c = M.newCareer("Rig Manager", "Aston Villa", 2024);
  M.startLiveMatch(c);
  const lm = c.liveMatch!;
  M.advanceLiveMatch(c, 15); M.advanceLiveMatch(c, 15);
  ok(lm.events.filter((e) => e.kind === "info").length === 3, "15 step mood lines");
}

// The commentator has a fitting line for every goal, chance, tackle, booking and injury.
{
  const { lineFor, callFor } = await import("../client/src/commentary");
  const n = { card: 0, tackle: 0, chance: 0, goal: 0 }, heard = new Set<string>(), GAMES = 60;
  for (let g = 0; g < GAMES; g++) {
    const c = M.newCareer("Rig Manager", "Aston Villa", 2024);
    M.startLiveMatch(c);
    const lm = c.liveMatch!;
    M.advanceLiveMatch(c, 89);
    const names = lm.events.filter((e) => e.kind === "card").map((e) => e.text.replace(/^\d+' /, ""));
    ok(new Set(names).size === names.length, "a player was booked twice and stayed on");
    for (const e of lm.events) {
      if (e.kind in n) n[e.kind as keyof typeof n]++;
      const l = lineFor(e);
      if (e.kind !== "info" && e.kind !== "sub") ok(!!l, `no line for: ${e.text}`);
      if (l) heard.add(l);
      if (l === "save") ok(/save|keeper/i.test(e.text), `"What a save" for: ${e.text}`);
      if (l === "goal" || l === "corner") ok(e.kind === "goal" && e.side === "user", `goal shout for: ${e.text}`);
    }
  }
  for (const l of ["goal", "concede", "save", "wide", "over", "miss", "block", "tackle", "yellow", "half"]) ok(heard.has(l), `${l} never came up in ${GAMES} matches`);
  ok(n.card / GAMES > 1.5 && n.card / GAMES < 5, `${(n.card / GAMES).toFixed(1)} bookings a match`);
  ok(n.tackle / GAMES > 1.5 && n.tackle / GAMES < 5, `${(n.tackle / GAMES).toFixed(1)} big tackles a match`);
  console.log(`per match: ${Object.entries(n).map(([k, v]) => `${(v / GAMES).toFixed(1)} ${k}`).join(", ")}`);
  const ev = (kind: string, side: string, text = "") => ({ minute: 1, kind, side, text }) as never;
  ok(callFor([ev("goal", "user"), ev("tackle", "opp"), ev("card", "opp")]) === "goal", "a tackle was called instead of the goal");
  ok(callFor([ev("goal", "user"), ev("goal", "opp")]) === "concede", "the latest goal was not the one called");
  ok(callFor([]) === null, "a line for nothing");
}

console.log(`${checks} checks, ${issues.length ? issues.length + " issues" : "0 issues"}`);
for (const i of issues) console.log(" -", i);
process.exit(issues.length ? 1 : 0);

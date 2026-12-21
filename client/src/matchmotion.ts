// Movement model for the live match pitch. Pure and seeded, so a rig can test it.
//
// The match engine (career.ts) works in minutes and has no positions. This
// layer only shows the game: both teams hold a shape, push up or drop back with
// the balance of recent chances, lean toward the ball, and drift a little.
// It never changes a result. Everything here is in pitch percent (0..100).
// The user's team attacks up the screen, the opposition down it.

import type { Pos } from "./career";

export interface Spot { x: number; y: number }
export type Side = "user" | "opp";
/** x is across the pitch, d is depth: 0 = own goal line, 1 = the far goal line. */
export interface ShapeSlot { x: number; d: number }

export interface PlayState {
  /** Which side has the ball right now. */
  poss: Side;
  /** Index into that side's XI of the player on the ball. */
  carrier: number;
  /** Counts up with every move of the ball, so the view can restart the trail. */
  moves: number;
  /** Where the ball came from, for the trail. */
  from: Spot;
}

export type Script =
  | { kind: "shot"; side: Side; target: Spot; until: number }
  | { kind: "goal"; side: Side; target: Spot; until: number }
  | { kind: "restart"; until: number };

/** Small seeded generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Base shape for a list of position slots, in team-relative terms. Works for any
 * formation, including one we only know from the players' positions. */
export function shapeOf(slots: Pos[]): ShapeSlot[] {
  const out: ShapeSlot[] = new Array(slots.length);
  const ids = (p: Pos) => slots.map((s, i) => (s === p ? i : -1)).filter((i) => i >= 0);
  const line = (list: number[], d: number) =>
    list.forEach((id, i) => { out[id] = { x: ((i + 1) / (list.length + 1)) * 100, d }; });
  line(ids("G"), 0.04);
  line(ids("D"), 0.21);
  const mids = ids("M");
  if (mids.length >= 5) { const k = Math.floor(mids.length / 2); line(mids.slice(0, k), 0.31); line(mids.slice(k), 0.43); }
  else line(mids, 0.37);
  const fwd = ids("F");
  line(fwd, fwd.length === 1 ? 0.56 : 0.53);
  for (let i = 0; i < out.length; i++) if (!out[i]) out[i] = { x: 50, d: 0.4 };
  return out;
}

/** Who has the initiative, -1 (they press you) to 1 (you do), from the engine's own
 * chances and goals in the last quarter hour. */
export function balanceOf(events: { minute: number; kind: string; side?: "user" | "opp" }[], minute: number): number {
  let b = 0;
  for (const e of events) {
    if (e.minute <= minute - 15) continue;
    const w = e.kind === "goal" ? 1.5 : e.kind === "chance" ? 1 : 0;
    b += e.side === "user" ? w : e.side === "opp" ? -w : 0;
  }
  return clamp(b / 3, -1, 1);
}

export interface PlaceOpts {
  side: Side;
  shape: ShapeSlot[];
  ball: Spot;
  /** -1..1: how far this team is pushing up (positive) or sitting back (negative). */
  push: number;
  tick: number;
  seed: number;
  /** Gentler drift, for a paused match. */
  calm: boolean;
  /** Goalkeeper dive: the keeper leans toward this x. */
  keeperTo?: number;
}

/** Where every player of one team stands on this tick. */
export function place(o: PlaceOpts): Spot[] {
  const r = rng(o.seed + (o.side === "user" ? 11 : 97));
  const amp = o.calm ? 0.7 : 1.7;
  return o.shape.map((s) => {
    const ph1 = r() * 6.28, ph2 = r() * 6.28, w1 = 0.5 + r() * 0.5, w2 = 0.4 + r() * 0.5;
    const keeper = s.d < 0.1;
    const d = clamp(s.d + (keeper ? 0.012 : 0.075) * o.push, 0.02, 0.8);
    let y = o.side === "user" ? 94 - d * 88 : 6 + d * 88;
    let x = s.x;
    if (!keeper) {
      y += (o.ball.y - y) * 0.14;
      x += (o.ball.x - x) * 0.1;
    } else if (o.keeperTo !== undefined) {
      x += (o.keeperTo - x) * 0.55;
    } else {
      x += (o.ball.x - x) * 0.12;
    }
    x += Math.sin(o.tick * w1 + ph1) * amp * (keeper ? 0.4 : 1);
    y += Math.cos(o.tick * w2 + ph2) * amp * (keeper ? 0.3 : 0.8);
    return { x: clamp(x, 6, 94), y: clamp(y, 5, 95) };
  });
}

const LINE_W: Record<Pos, number> = { G: 0.35, D: 2, M: 3.4, F: 2.2 };

/** Move the ball on: keep or swap possession, then pick the next player on it.
 * Passes tend to go to someone near the last carrier. */
export function nextPlay(prev: PlayState, o: {
  r: () => number; balance: number; userSlots: Pos[]; oppSlots: Pos[]; userPos: Spot[]; oppPos: Spot[];
  attackBias?: number;
}): PlayState {
  const r = o.r;
  const pUser = clamp(0.5 + 0.2 * o.balance + (o.attackBias ?? 0), 0.22, 0.78);
  // Possession is sticky, but drifts toward whoever is on top.
  const keep = prev.poss === "user" ? Math.max(0.55, pUser) : Math.max(0.55, 1 - pUser);
  const poss: Side = r() < keep ? prev.poss : prev.poss === "user" ? "opp" : "user";
  const slots = poss === "user" ? o.userSlots : o.oppSlots;
  const pos = poss === "user" ? o.userPos : o.oppPos;
  const here = poss === prev.poss ? pos[prev.carrier] : undefined;
  const weights = slots.map((s, i) => {
    let w = LINE_W[s];
    const p = pos[i];
    if (here && p) w *= 1 / (0.3 + Math.hypot(p.x - here.x, p.y - here.y) / 35);
    if (poss === prev.poss && i === prev.carrier) w *= 0.15;
    return w;
  });
  let roll = r() * weights.reduce((a, b) => a + b, 0), carrier = weights.length - 1;
  for (let i = 0; i < weights.length; i++) { roll -= weights[i] as number; if (roll <= 0) { carrier = i; break; } }
  return { poss, carrier, moves: prev.moves + 1, from: prev.from };
}

/** Where the ball sits when a player has it: a little ahead of him, toward goal. */
export function ballAt(carrier: Spot | undefined, side: Side): Spot {
  if (!carrier) return { x: 50, y: 50 };
  return { x: clamp(carrier.x + 1.6, 4, 96), y: clamp(carrier.y + (side === "user" ? -2.4 : 2.4), 3, 97) };
}

/** Where a shot ends up: the goal mouth for a chance, the back of the net for a goal. */
export function shotTarget(side: Side, goal: boolean, r: () => number): Spot {
  const x = 50 + (r() * 2 - 1) * (goal ? 6 : 13);
  return { x, y: side === "user" ? (goal ? 1.6 : 4.6) : (goal ? 98.4 : 95.4) };
}

export const START: PlayState = { poss: "user", carrier: 0, moves: 0, from: { x: 50, y: 50 } };

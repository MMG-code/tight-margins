// Tight Margins: Draft Cup, two players on one phone. Pure engine, no framework.
//
// Every pack is drawn from its own seed made of (game seed, player, slot,
// reroll number). So each player gets a fresh random page for their k-th
// pick, and a reroll reloads a new page for that player only: player two
// never sees the same pack player one just saw. A player you already
// signed is swapped out of your pack (drawPack excludes held pids and
// never repeats a pid within a page). Picks alternate, and the state is
// plain JSON so a refresh never loses a game.

import {
  BOOSTS, FORMATIONS, boostById, rand, drawPack, formationSlots, leaguesOf, packSize, rateTeam, seedFromString, simulateTie, startingRerolls, usedPids,
  type Boost, type Card, type FormationId, type MatchResult, type Team,
} from "./draftcup";

export interface TwoPConfig {
  seed: number;
  draftEras: string[];
  leagues?: string[];
  formation: FormationId;
  format: 1 | 3; // 1 = one match, 3 = first to two wins across three matches
  names: [string, string];
}
export type TwoPPhase = "draft" | "boost" | "played" | "done";
export interface TwoPState {
  v: 1;
  r: number; // match sim rng
  cfg: TwoPConfig;
  phase: TwoPPhase;
  teams: [Card[], Card[]];
  pack: Card[]; // the active player's pack
  rerollN: number; // rerolls used on the current slot by the active player
  rerolls: [number, number];
  built?: [Team, Team];
  boostOffer: [string[], string[]];
  boostPick: [string | null, string | null];
  matches: MatchResult[];
  wins: [number, number];
  winner?: 0 | 1;
}

export const TWO_P_IDS: [string, string] = ["p1", "p2"];
const cfgLike = (cfg: TwoPConfig) => ({ draftEras: cfg.draftEras });

/** Player names: trimmed, capped, never empty, never equal. */
export function cleanNames(a: string, b: string): [string, string] {
  const clean = (x: string, d: string) => x.replace(/\s+/g, " ").trim().slice(0, 14) || d;
  const n1 = clean(a, "Player 1");
  let n2 = clean(b, "Player 2");
  if (n2.toLowerCase() === n1.toLowerCase()) n2 = `${n2.slice(0, 12)} 2`;
  return [n1, n2];
}

/** Whose turn it is to pick. Player 1 first, then alternating. */
export const turnOf = (s: TwoPState): 0 | 1 => (s.teams[0].length <= s.teams[1].length ? 0 : 1);
export const slotOf = (s: TwoPState): number => s.teams[turnOf(s)].length;
export const posOf = (s: TwoPState) => formationSlots(s.cfg.formation)[slotOf(s)];

/** The pack for a given player, slot, reroll number and held players. Pure. */
export function packFor(cfg: TwoPConfig, player: 0 | 1, slot: number, rerollN: number, held: Set<string>): Card[] {
  const pos = formationSlots(cfg.formation)[slot];
  if (!pos) return [];
  const rng = { r: seedFromString(`${cfg.seed >>> 0}:pack:${player}:${slot}:${rerollN}`) };
  return drawPack(rng, cfg.draftEras, pos, held, packSize(cfgLike(cfg)), leaguesOf(cfg));
}

function refreshPack(s: TwoPState): void {
  const p = turnOf(s);
  s.pack = packFor(s.cfg, p, s.teams[p].length, s.rerollN, usedPids(s.teams[p]));
}

export function newTwoP(cfg: TwoPConfig): TwoPState {
  const names = cleanNames(cfg.names[0], cfg.names[1]);
  const c: TwoPConfig = { ...cfg, names, seed: cfg.seed >>> 0 };
  const s: TwoPState = {
    v: 1, r: seedFromString(`${c.seed}:sim`), cfg: c, phase: "draft", teams: [[], []], pack: [], rerollN: 0,
    rerolls: [startingRerolls(cfgLike(c)), startingRerolls(cfgLike(c))],
    boostOffer: [[], []], boostPick: [null, null], matches: [], wins: [0, 0],
  };
  refreshPack(s);
  return s;
}

export function rerollTwoP(s: TwoPState): boolean {
  if (s.phase !== "draft") return false;
  const p = turnOf(s);
  if (s.rerolls[p] <= 0) return false;
  s.rerolls[p] -= 1;
  s.rerollN += 1;
  refreshPack(s);
  return true;
}

function offerFor(s: TwoPState, p: 0 | 1): string[] {
  const rng = { r: seedFromString(`${s.cfg.seed}:boost:${p}:${s.matches.length}`) };
  const bag = BOOSTS.filter((b) => !b.unlock).map((b) => b.id);
  const out: string[] = [];
  for (let k = 0; k < 3 && bag.length; k++) {
    const u = rand(rng);
    out.push(bag.splice(Math.floor(u * bag.length), 1)[0]!);
  }
  return out;
}

function startBoosts(s: TwoPState): void {
  s.phase = "boost";
  s.boostOffer = [offerFor(s, 0), offerFor(s, 1)];
  s.boostPick = [null, null];
}

/** Sign a card from the active player's pack. */
export function pickTwoP(s: TwoPState, idx: number): boolean {
  if (s.phase !== "draft") return false;
  const card = s.pack[idx];
  if (!card) return false;
  const p = turnOf(s);
  s.teams[p].push(card);
  s.rerollN = 0;
  if (s.teams[0].length === 11 && s.teams[1].length === 11) {
    s.pack = [];
    const f = s.cfg.formation;
    s.built = [0, 1].map((i) => ({
      id: TWO_P_IDS[i]!, name: s.cfg.names[i]!, cards: s.teams[i]!, formation: f, rating: rateTeam(s.teams[i]!), user: false,
    })) as [Team, Team];
    startBoosts(s);
  } else {
    refreshPack(s);
  }
  return true;
}

/** Whose boost is next to choose, or undefined when both have chosen. */
export const boostTurn = (s: TwoPState): 0 | 1 | undefined => (s.boostPick[0] == null ? 0 : s.boostPick[1] == null ? 1 : undefined);

/** Record a boost. When both are in, the match is simulated. Returns the result then. */
export function chooseBoostTwoP(s: TwoPState, id: string): MatchResult | undefined {
  if (s.phase !== "boost") return undefined;
  const p = boostTurn(s);
  if (p === undefined || !s.boostOffer[p].includes(id)) return undefined;
  s.boostPick[p] = id;
  if (boostTurn(s) !== undefined) return undefined;
  const [a, b] = s.built!;
  const ba: Boost | undefined = boostById(s.boostPick[0]!);
  const bb: Boost | undefined = boostById(s.boostPick[1]!);
  const res = simulateTie(s, s.matches.length, a, b, ba, bb);
  s.matches.push(res);
  s.wins[res.winner === a.id ? 0 : 1] += 1;
  s.phase = "played";
  return res;
}

/** After the match viewer: finish the game, or set up the next match. */
export function afterMatch(s: TwoPState): void {
  if (s.phase !== "played") return;
  const need = s.cfg.format === 3 ? 2 : 1;
  if (s.wins[0] >= need || s.wins[1] >= need) {
    s.phase = "done";
    s.winner = s.wins[0] >= need ? 0 : 1;
  } else {
    startBoosts(s);
  }
}

export const lastMatch = (s: TwoPState): MatchResult | undefined => s.matches[s.matches.length - 1];

export function shareTextTwoP(s: TwoPState): string {
  const [n1, n2] = s.cfg.names;
  const w = s.winner ?? (s.wins[0] >= s.wins[1] ? 0 : 1);
  const scores = s.matches.map((m) => `${m.goals[0]}-${m.goals[1]}${m.pens ? " pens" : ""}`).join(", ");
  const t = s.built;
  const ov = t ? ` Team ${Math.round(t[0].rating.overall)} v ${Math.round(t[1].rating.overall)}.` : "";
  return `Tight Margins Draft Cup, two players. ${s.cfg.names[w]} beat ${s.cfg.names[1 - w]} ${s.cfg.format === 3 ? `${Math.max(...s.wins)}-${Math.min(...s.wins)} in the series` : `in one match`} (${n1} v ${n2}: ${scores}).${ov}`;
}

export const FORMATION_IDS_2P = Object.keys(FORMATIONS) as FormationId[];

/** Headless driver used by the rig: both players pick with a simple rule. */
export function autoPlayTwoP(s: TwoPState, pick: (s: TwoPState, p: 0 | 1) => number): void {
  let guard = 0;
  while (s.phase !== "done" && guard++ < 500) {
    if (s.phase === "draft") pickTwoP(s, pick(s, turnOf(s)));
    else if (s.phase === "boost") { const p = boostTurn(s)!; chooseBoostTwoP(s, s.boostOffer[p][0]!); }
    else if (s.phase === "played") afterMatch(s);
  }
}

// Tight Margins: Draft Cup. Pure game engine, no framework dependencies.
//
// Draft an XI from packs of five cards drawn from any era you allow, then
// play a knockout cup against AI teams drafted from the cup's era.
// Everything runs off one seeded RNG stored in the state, so a run can be
// saved, resumed, replayed and tested headlessly.

import { CLUB_LEAGUES, DATA, CORE_LEAGUES, ALL_LEAGUES, EXTRA_LEAGUES, allPlayers, extraReady, poolVersion, valueAt, ageAt, ERA_PACKS } from "./game";
import { applyRatingCaps } from "./icons";

export type Pos = "G" | "D" | "M" | "F";
export type Level = 1 | 2 | 3 | 4 | 5;
export type Tier = "common" | "rare" | "star" | "icon";

export interface Card {
  id: string; // `${playerId}:${season}`
  pid: string;
  name: string;
  pos: Pos;
  season: number; // season start year
  club: string;
  league: string;
  nat: string;
  age: number;
  rating: number;
  tier: Tier;
}

export const FORMATIONS: Record<string, { label: string; slots: Pos[] }> = {
  "4-4-2": { label: "4-4-2", slots: ["G", "D", "D", "D", "D", "M", "M", "M", "M", "F", "F"] },
  "4-3-3": { label: "4-3-3", slots: ["G", "D", "D", "D", "D", "M", "M", "M", "F", "F", "F"] },
  "3-5-2": { label: "3-5-2", slots: ["G", "D", "D", "D", "M", "M", "M", "M", "M", "F", "F"] },
  "5-3-2": { label: "5-3-2", slots: ["G", "D", "D", "D", "D", "D", "M", "M", "M", "F", "F"] },
  "4-5-1": { label: "4-5-1", slots: ["G", "D", "D", "D", "D", "M", "M", "M", "M", "M", "F"] },
};
export type FormationId = keyof typeof FORMATIONS;

export const LEVELS: Record<Level, { label: string; blurb: string; noise: number; packs: number; bonus: number }> = {
  1: { label: "Sunday League", blurb: "They draft by feel. Forgiving.", noise: 22, packs: 1, bonus: -12.5 },
  2: { label: "Semi-Pro", blurb: "Decent scouts, a few blind spots.", noise: 15, packs: 1, bonus: -8.5 },
  3: { label: "Professional", blurb: "Solid drafting. Expect a game.", noise: 9, packs: 1, bonus: -4.5 },
  4: { label: "World Class", blurb: "Sees two packs a slot. Rarely errs.", noise: 4, packs: 2, bonus: -5.8 },
  5: { label: "Legend", blurb: "Three packs a slot and a small edge. Brutal.", noise: 0, packs: 3, bonus: -4.2 },
};

// ---------------------------------------------------------------- RNG
// State holds the RNG word, so it serialises with the run.
export function rand(s: { r: number }): number {
  s.r = (s.r + 0x6d2b79f5) >>> 0;
  let t = s.r;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randInt = (s: { r: number }, n: number) => Math.floor(rand(s) * n);
function gauss(s: { r: number }): number {
  const u = Math.max(1e-9, rand(s)), v = rand(s);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
export function poisson(s: { r: number }, lambda: number): number {
  const L = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k++; p *= rand(s); } while (p > L && k < 12);
  return k - 1;
}
export function seedFromString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---------------------------------------------------------------- card pool
// Rating is the percentile of a blend of market value, production and
// appearances within its season and position, mapped onto a fixed curve.
// Because it is a percentile, every season has the same spread of ratings,
// so a 1994 striker and a 2022 striker with the same rating are peers.

const CURVE: [number, number][] = [[0, 48], [0.54, 69.9], [0.82, 79.9], [0.96, 89.9], [1, 98]];
function curve(p: number): number {
  for (let i = 1; i < CURVE.length; i++) {
    const [p1, r1] = CURVE[i]!;
    const [p0, r0] = CURVE[i - 1]!;
    if (p <= p1) return r0 + ((r1 - r0) * (p - p0)) / (p1 - p0);
  }
  return 98;
}
export const tierOf = (rating: number): Tier =>
  rating >= 90 ? "icon" : rating >= 80 ? "star" : rating >= 70 ? "rare" : "common";

function production(pos: Pos, apps: number, goals: number, assists: number | null, cs: number | null, mins: number | null): number {
  assists ??= 0; cs ??= Math.round(apps * 0.28); // unknown: league-average clean-sheet rate, not 0
  const games = Math.max(apps, 1);
  const per90 = (mins ?? apps * 75) / 90 || 1;
  if (pos === "F") return (goals + 0.55 * assists) / Math.max(per90, 1);
  if (pos === "M") return (goals * 0.9 + assists * 0.8) / Math.max(per90, 1);
  if (pos === "D") return (cs / games) * 0.7 + (goals + assists) / games;
  return cs / games;
}

let ALL_CARDS: Card[] | null = null;
// Sorted core-league distributions per season|pos, used to rate cards from
// the extra leagues against the same yardstick (no shift to core ratings).
const REF = new Map<string, { val: number[]; prod: number[]; apps: number[]; blend: number[] }>();
export function allCards(): Card[] {
  if (ALL_CARDS) return ALL_CARDS;
  type Raw = { card: Omit<Card, "rating" | "tier">; val: number; prod: number; apps: number };
  const buckets = new Map<string, Raw[]>();
  for (const p of DATA.players) {
    if (!p.n) continue;
    for (const [seasonStr, row] of Object.entries(p.s)) {
      const season = Number(seasonStr);
      const pos = row[0] as Pos;
      if (pos !== "G" && pos !== "D" && pos !== "M" && pos !== "F") continue;
      const apps = row[2] as number;
      if (apps < 5) continue;
      const val = valueAt(p, season);
      if (val == null) continue;
      const reliab = apps / (apps + 8);
      const prod = production(pos, apps, row[3] as number, row[4] as number | null, row[5] as number | null, (row[9] as number | null) ?? null) * reliab;
      const key = `${season}|${pos}`;
      const raw: Raw = {
        card: {
          id: `${p.i}:${season}`, pid: p.i, name: p.n, pos, season, club: row[1] as string,
          league: row[10] as string, nat: p.c, age: ageAt(p, season),
        },
        val, prod, apps,
      };
      const b = buckets.get(key);
      if (b) b.push(raw); else buckets.set(key, [raw]);
    }
  }
  const out: Card[] = [];
  const pctRank = (arr: number[]) => {
    const idx = arr.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
    const rank = new Array<number>(arr.length);
    idx.forEach(([, i], r) => { rank[i] = arr.length > 1 ? r / (arr.length - 1) : 0.5; });
    return rank;
  };
  for (const [bkey, list] of buckets.entries()) {
    REF.set(bkey, {
      val: list.map((x) => x.val).sort((a, b) => a - b),
      prod: list.map((x) => x.prod).sort((a, b) => a - b),
      apps: list.map((x) => x.apps).sort((a, b) => a - b),
      blend: [],
    });
    const pv = pctRank(list.map((x) => x.val));
    const pp = pctRank(list.map((x) => x.prod));
    const pa = pctRank(list.map((x) => x.apps));
    const blend = list.map((_, i) => 0.58 * pv[i]! + 0.3 * pp[i]! + 0.12 * pa[i]!);
    const pb = pctRank(blend);
    REF.get(bkey)!.blend = blend.slice().sort((a, b) => a - b);
    list.forEach((x, i) => {
      const rating = applyRatingCaps(x.card.pid, x.card.pos, x.card.season, Math.round(curve(pb[i]!)), x.card.age, x.card.league);
      out.push({ ...x.card, rating, tier: tierOf(rating) });
    });
  }
  ALL_CARDS = out;
  return out;
}

// pool index: pos -> cards (all seasons). Filtered by era on demand.
const POOL_CACHE = new Map<string, Card[]>();
let EXTRA_CARDS: Card[] = [];
let extraVersion = -1;
const frac = (sorted: number[], x: number): number => {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid]! < x) lo = mid + 1; else hi = mid; }
  return sorted.length ? lo / sorted.length : 0.5;
};
/** Cards from the extra leagues (Championship, Eredivisie, ...). Empty until
 *  loadExtraLeagues() has run. Rated against the core distribution, so a
 *  lower-league star rates below a big-five star of the same output. */
export function extraCards(): Card[] {
  if (!extraReady()) return [];
  if (extraVersion === poolVersion()) return EXTRA_CARDS;
  allCards(); // make sure REF exists
  const out: Card[] = [];
  for (const p of allPlayers()) {
    if (!p.n) continue;
    // Team-pack rows live beside the real-league rows (game.ts mergeTeamPack).
    const rows: [string, (typeof p.s)[string]][] = [
      ...Object.entries(p.s),
      ...(p.clubRows
        ? Object.entries(p.clubRows).flatMap(([packId, packRows]) =>
            packRows ? Object.entries(packRows).filter(([y]) => p.s[y]?.[10] !== packId) : [])
        : []),
    ];
    for (const [seasonStr, row] of rows) {
      if (!EXTRA_LEAGUES.includes(row[10] as never)) continue;
      const season = Number(seasonStr);
      const pos = row[0] as Pos;
      if (pos !== "G" && pos !== "D" && pos !== "M" && pos !== "F") continue;
      const apps = row[2] as number;
      if (apps < 5) continue;
      const val = valueAt(p, season);
      if (val == null) continue;
      const ref = REF.get(`${season}|${pos}`);
      if (!ref) continue;
      const prod = production(pos, apps, row[3] as number, row[4] as number | null, row[5] as number | null, (row[9] as number | null) ?? null) * (apps / (apps + 8));
      const blend = 0.58 * frac(ref.val, val) + 0.3 * frac(ref.prod, prod) + 0.12 * frac(ref.apps, apps);
      const rating = applyRatingCaps(p.i, pos, season, Math.round(curve(frac(ref.blend, blend))), ageAt(p, season), row[10] as string);
      out.push({
        id: CLUB_LEAGUES.includes(row[10] as never) ? `${p.i}:${season}:${row[10]}` : `${p.i}:${season}`,
        pid: p.i, name: p.n, pos, season, club: row[1] as string,
        league: row[10] as string, nat: p.c, age: ageAt(p, season), rating, tier: tierOf(rating),
      });
    }
  }
  EXTRA_CARDS = out;
  extraVersion = poolVersion();
  POOL_CACHE.clear();
  return out;
}
export function eraRange(ids: string[]): [number, number][] {
  return ERA_PACKS.filter((p) => ids.includes(p.id)).map((p) => [p.from, p.to] as [number, number]);
}
/** The leagues a cup draws from. Undefined means the big five. Old saved cups
 *  with `wide: true` mean all eleven. */
export function leaguesOf(cfg: { leagues?: string[]; wide?: boolean }): string[] {
  if (cfg.leagues && cfg.leagues.length) return cfg.leagues;
  return cfg.wide ? [...ALL_LEAGUES] : [...CORE_LEAGUES];
}
export const usesExtraLeagues = (leagues: readonly string[]): boolean => leagues.some((l) => (EXTRA_LEAGUES as string[]).includes(l));
export function poolFor(eras: string[], pos: Pos, leagues: readonly string[] = CORE_LEAGUES): Card[] {
  const extra = usesExtraLeagues(leagues) ? extraCards() : [];
  const key = `${[...eras].sort().join(",")}|${pos}|${[...leagues].sort().join(",")}|${extra.length ? "w" : "c"}`;
  const hit = POOL_CACHE.get(key);
  if (hit) return hit;
  const ranges = eraRange(eras);
  const lg = new Set<string>(leagues);
  const list = (extra.length ? [...allCards(), ...extra] : allCards())
    .filter((c) => c.pos === pos && lg.has(c.league) && ranges.some(([a, b]) => c.season >= a && c.season <= b));
  POOL_CACHE.set(key, list);
  return list;
}
const ALL_ERA_IDS = (): string[] => ERA_PACKS.map((p) => p.id);
/** Leagues whose cards are actually in memory. Extra packs stay empty until loadExtraLeagues(). */
const loadedLeagues = (): string[] => (extraReady() ? [...ALL_LEAGUES] : [...CORE_LEAGUES]);
const unusedCards = (eras: string[], pos: Pos, leagues: readonly string[], taken: Set<string>): Card[] =>
  poolFor(eras, pos, leagues).filter((c) => !taken.has(c.pid));
/** Pool used when dealing a pack. If the requested league + era slice cannot
 *  supply `need` unused cards, widen eras first, then leagues, then both.
 *  poolFor itself stays exact so the UI can still warn about thin pools. */
export function draftPool(eras: string[], pos: Pos, leagues: readonly string[], taken: Set<string>, need: number): Card[] {
  const original = poolFor(eras, pos, leagues);
  if (unusedCards(eras, pos, leagues, taken).length >= need) return original;
  const allEras = ALL_ERA_IDS();
  const wideLgs = loadedLeagues();
  const attempts: [string[], readonly string[]][] = [
    [allEras, leagues],
    [eras, wideLgs],
    [allEras, wideLgs],
  ];
  let best: Card[] = unusedCards(eras, pos, leagues, taken);
  for (const [e, l] of attempts) {
    const pool = unusedCards(e, pos, l, taken);
    if (pool.length > best.length) best = pool;
    if (pool.length >= need) return pool;
  }
  return best;
}
/** Card counts for a pool, by position. The draft needs real depth at every spot. */
export const MIN_DEPTH = 25;
export function poolDepth(eras: string[], leagues: readonly string[]): { total: number; byPos: Record<Pos, number>; min: number; thin: Pos[] } {
  const byPos: Record<Pos, number> = { G: 0, D: 0, M: 0, F: 0 };
  for (const p of ["G", "D", "M", "F"] as Pos[]) byPos[p] = poolFor(eras, p, leagues).length;
  const thin = (Object.keys(byPos) as Pos[]).filter((p) => byPos[p] < MIN_DEPTH);
  return { total: byPos.G + byPos.D + byPos.M + byPos.F, byPos, min: Math.min(...Object.values(byPos)), thin };
}
export const eraOfSeason = (season: number): string | undefined =>
  ERA_PACKS.find((p) => season >= p.from && season <= p.to)?.id;

// ---------------------------------------------------------------- team strength
export interface Lines { G: number; D: number; M: number; F: number }
export interface TeamRating { lines: Lines; chemistry: number; chemNotes: string[]; overall: number }

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 50);

export function chemistryOf(team: Card[]): { bonus: number; notes: string[] } {
  const notes: string[] = [];
  let bonus = 0;
  const byClub = new Map<string, number>();
  const byNat = new Map<string, number>();
  const byEra = new Map<string, number>();
  for (const c of team) {
    byClub.set(c.club, (byClub.get(c.club) ?? 0) + 1);
    byNat.set(c.nat, (byNat.get(c.nat) ?? 0) + 1);
    const e = eraOfSeason(c.season);
    if (e) byEra.set(e, (byEra.get(e) ?? 0) + 1);
  }
  let club = 0;
  for (const [name, n] of byClub) if (n >= 2) { club += 0.6 * (n - 1); notes.push(`${n} from ${name}`); }
  club = Math.min(club, 4);
  let nat = 0;
  for (const [name, n] of byNat) if (n >= 3) { nat += 0.5 * (n - 2); notes.push(`${n} ${name}`); }
  nat = Math.min(nat, 2);
  let era = 0;
  for (const [, n] of byEra) if (n >= 6) { era = 1.5; notes.push("Golden era: 6+ from one era"); }
  bonus = club + nat + era;
  return { bonus: Math.min(6, Math.round(bonus * 10) / 10), notes };
}

export function rateTeam(team: Card[]): TeamRating {
  const lines: Lines = {
    G: avg(team.filter((c) => c.pos === "G").map((c) => c.rating)),
    D: avg(team.filter((c) => c.pos === "D").map((c) => c.rating)),
    M: avg(team.filter((c) => c.pos === "M").map((c) => c.rating)),
    F: avg(team.filter((c) => c.pos === "F").map((c) => c.rating)),
  };
  const chem = chemistryOf(team);
  const overall = lines.G * 0.14 + lines.D * 0.3 + lines.M * 0.28 + lines.F * 0.28 + chem.bonus;
  return { lines, chemistry: chem.bonus, chemNotes: chem.notes, overall };
}

// ---------------------------------------------------------------- boosts
export interface Boost {
  id: string;
  label: string;
  blurb: string;
  // points added to lines for the user's team during the match
  mod: Partial<Lines>;
  // special effects handled by the simulator
  fx?: "secondWind" | "shootout" | "captain";
  unlock?: string; // achievement id that unlocks it
}
export const BOOSTS: Boost[] = [
  { id: "bus", label: "Park the Bus", blurb: "+6 defence, +3 keeper, -5 attack.", mod: { D: 6, G: 3, F: -5 } },
  { id: "press", label: "Gegenpress", blurb: "+5 midfield, +3 attack, -3 defence.", mod: { M: 5, F: 3, D: -3 } },
  { id: "allout", label: "All-Out Attack", blurb: "+8 attack, -6 defence.", mod: { F: 8, D: -6 } },
  { id: "legs", label: "Fresh Legs", blurb: "+2 to every line.", mod: { G: 2, D: 2, M: 2, F: 2 } },
  { id: "second", label: "Second Wind", blurb: "From minute 60, if you trail, +9 attack.", mod: {}, fx: "secondWind" },
  { id: "lucky", label: "Lucky Charm", blurb: "Penalty shootout odds swing your way.", mod: {}, fx: "shootout" },
  { id: "captain", label: "Captain's Armband", blurb: "Your best player lifts his whole line by 4.", mod: {}, fx: "captain" },
  { id: "wall", label: "Wall of Gloves", blurb: "+8 keeper.", mod: { G: 8 }, unlock: "clean_sheet" },
  { id: "maestro", label: "Maestro", blurb: "+7 midfield, +2 attack.", mod: { M: 7, F: 2 }, unlock: "comeback" },
  { id: "golden", label: "Golden Touch", blurb: "+4 attack, +4 midfield.", mod: { F: 4, M: 4 }, unlock: "cup_winner" },
];
export const boostById = (id: string): Boost | undefined => BOOSTS.find((b) => b.id === id);

// ---------------------------------------------------------------- state
export interface CupConfig {
  seed: number;
  cupEra: string; // era pack id the opponents are drafted from, or "all"
  draftEras: string[]; // era pack ids you may draft from
  level: Level;
  size: 8 | 16;
  formation: FormationId;
  daily?: string;
  fair?: boolean; // packs and opponents come from the seed alone, so the same seed is the same cup for everyone
  leagues?: string[]; // league codes the cup draws from. Undefined means the big five
  wide?: boolean; // legacy: true means all eleven leagues. Use `leagues` instead
}
export interface Team { id: string; name: string; cards: Card[]; formation: FormationId; rating: TeamRating; user: boolean }
export interface Goal { min: number; side: 0 | 1; scorer: string; assist?: string }
export interface MatchLog {
  phase: number; // 0..7 (6 regulation, 2 extra time)
  min: number;
  text: string;
  goal?: 0 | 1;
}
export interface MatchResult {
  round: number;
  home: string; away: string; // team ids
  goals: [number, number];
  goalEvents: Goal[];
  extraTime: boolean;
  pens?: [number, number];
  winner: string;
  log: MatchLog[];
  boost?: string;
  oppBoost?: string;
  userStrength?: number;
  oppStrength?: number;
}
export type CupPhase = "draft" | "bracket" | "done";
export interface CupState {
  rerollN?: number; // fair cups only: rerolls used on the current slot
  v: 1;
  r: number;
  cfg: CupConfig;
  phase: CupPhase;
  userId: string;
  slotIdx: number;
  pack: Card[];
  rerolls: number;
  team: Card[]; // user team in slot order
  teams: Record<string, Team>;
  bracket: string[][]; // team ids per round
  round: number; // current round index
  results: MatchResult[]; // all played matches
  boostOffer: string[];
  userBoostsUsed: string[];
  champion?: string;
  eliminatedIn?: number;
  unlocked: string[]; // boost unlocks passed in
}

const FANTASY_A = ["Redbridge", "Harbour", "Ironworks", "Moorside", "Kingsway", "Foxglove", "Stonebridge", "Northgate", "Copperfield", "Lakeside",
  "Thornbury", "Westmere", "Eastvale", "Ashgrove", "Brookfield", "Highcliffe", "Marshgate", "Oakhurst", "Silverdale", "Valemont"];
const FANTASY_B = ["Rovers", "United", "Athletic", "Town", "City", "Wanderers", "Albion", "Rangers", "Dynamo", "Argyle"];

export const TOTAL_ROUNDS = (size: number) => Math.log2(size);
export const roundName = (size: number, round: number): string => {
  const left = size / Math.pow(2, round);
  return left === 2 ? "Final" : left === 4 ? "Semi-final" : left === 8 ? "Quarter-final" : "Round of 16";
};

export function formationSlots(id: FormationId): Pos[] { return FORMATIONS[id]!.slots; }

export function usedPids(team: Card[]): Set<string> { return new Set(team.map((c) => c.pid)); }

// Rarity weights bias packs so a typical pack holds one standout.
const RARITY_W: Record<Tier, number> = { common: 1, rare: 0.75, star: 0.4, icon: 0.14 };

export function drawPack(s: { r: number }, eras: string[], pos: Pos, taken: Set<string>, count: number, leagues: readonly string[] = CORE_LEAGUES): Card[] {
  const pool = draftPool(eras, pos, leagues, taken, count);
  const out: Card[] = [];
  if (!pool.length) return out;
  const pids = new Set<string>(taken);
  let guard = 0;
  while (out.length < count && guard++ < 400) {
    const c = pool[randInt(s, pool.length)];
    if (!c || pids.has(c.pid)) continue;
    if (rand(s) > RARITY_W[c.tier]) continue;
    pids.add(c.pid);
    out.push(c);
  }
  return out.sort((a, b) => b.rating - a.rating);
}

export const packSize = (cfg: { draftEras: string[] }): number => (cfg.draftEras.length >= 3 ? 6 : 5);
export const startingRerolls = (cfg: { draftEras: string[] }): number => 2 + (cfg.draftEras.length >= 3 ? 1 : 0);

export function aiBuildTeam(s: { r: number }, cfg: CupConfig, level: Level, id: string, name: string, roundBonus: number): Team {
  const eras = cfg.cupEra === "all" ? ERA_PACKS.map((p) => p.id) : [cfg.cupEra];
  const formationIds = Object.keys(FORMATIONS) as FormationId[];
  const formation = formationIds[randInt(s, formationIds.length)]!;
  const L = LEVELS[level];
  const lgs = leaguesOf(cfg);
  const cards: Card[] = [];
  for (const pos of formationSlots(formation)) {
    const taken = usedPids(cards);
    let best: Card | undefined, bestScore = -Infinity;
    for (let p = 0; p < L.packs; p++) {
      for (const c of drawPack(s, eras, pos, taken, 5, lgs)) {
        const score = c.rating + gauss(s) * L.noise;
        if (score > bestScore) { bestScore = score; best = c; }
      }
    }
    if (!best) best = draftPool(eras, pos, lgs, taken, 1)[0];
    if (!best) continue;
    cards.push(best);
  }
  const rating = rateTeam(cards);
  const bonus = L.bonus + roundBonus;
  rating.lines = { G: rating.lines.G + bonus, D: rating.lines.D + bonus, M: rating.lines.M + bonus, F: rating.lines.F + bonus };
  rating.overall += bonus;
  return { id, name, cards, formation, rating, user: false };
}

export function newCup(cfg: CupConfig, unlockedIn: string[] = []): CupState {
  // The Daily Cup must be identical for everyone, so it ignores personal unlocks.
  const unlocked = cfg.daily ? [] : unlockedIn;
  const s: CupState = {
    v: 1, r: cfg.seed >>> 0, cfg, phase: "draft", userId: "you", slotIdx: 0, pack: [], rerolls: startingRerolls(cfg),
    team: [], teams: {}, bracket: [], round: 0, results: [], boostOffer: [], userBoostsUsed: [], unlocked,
  };
  s.pack = packNow(s, formationSlots(cfg.formation)[0]!, new Set()).filter((c) => !!c?.pid);
  return s;
}

/** The pack for the current slot. Fair cups seed it from (seed, slot, reroll number) so picks never change what comes next. */
function packNow(s: CupState, pos: Pos, taken: Set<string>): Card[] {
  if (!s.cfg.fair) return drawPack(s, s.cfg.draftEras, pos, taken, packSize(s.cfg), leaguesOf(s.cfg));
  const rng = { r: seedFromString(`${s.cfg.seed >>> 0}:pack:${s.slotIdx}:${s.rerollN ?? 0}`) };
  return drawPack(rng, s.cfg.draftEras, pos, taken, packSize(s.cfg), leaguesOf(s.cfg));
}

export const currentSlotPos = (s: CupState): Pos | undefined => formationSlots(s.cfg.formation)[s.slotIdx];

export function reroll(s: CupState): boolean {
  if (s.phase !== "draft" || s.rerolls <= 0) return false;
  const pos = currentSlotPos(s);
  if (!pos) return false;
  s.rerolls -= 1;
  s.rerollN = (s.rerollN ?? 0) + 1;
  s.pack = packNow(s, pos, usedPids(s.team)).filter((c) => !!c?.pid);
  return true;
}

/** Pick a card from the current pack. When the XI is full the cup is built. */
export function pickCard(s: CupState, idx: number): boolean {
  if (s.phase !== "draft") return false;
  const card = s.pack[idx];
  const pos = currentSlotPos(s);
  if (!card || !pos) return false;
  s.team.push(card);
  s.slotIdx += 1;
  s.rerollN = 0;
  const next = currentSlotPos(s);
  if (next) {
    s.pack = packNow(s, next, usedPids(s.team)).filter((c) => !!c?.pid);
  } else {
    s.pack = [];
    buildCup(s);
  }
  return true;
}

function buildCup(s: CupState): void {
  // Fair cups build the draw from the seed alone, then hand the stream to the match sim.
  if (s.cfg.fair) s.r = seedFromString(`${s.cfg.seed >>> 0}:cup`);
  const userTeam: Team = { id: "you", name: "Your XI", cards: s.team, formation: s.cfg.formation, rating: rateTeam(s.team), user: true };
  s.teams = { you: userTeam };
  const rounds = TOTAL_ROUNDS(s.cfg.size);
  const names = new Set<string>();
  const ids: string[] = ["you"];
  for (let i = 1; i < s.cfg.size; i++) {
    let name = "";
    do { name = `${FANTASY_A[randInt(s, FANTASY_A.length)]} ${FANTASY_B[randInt(s, FANTASY_B.length)]}`; } while (names.has(name));
    names.add(name);
    const id = `ai${i}`;
    // Teams a user may meet later are slightly stronger.
    const seedBonus = (i % 2 === 0 ? 0.6 : 0) + (rounds > 3 ? 0.4 : 0);
    s.teams[id] = aiBuildTeam(s, s.cfg, s.cfg.level, id, name, seedBonus);
    ids.push(id);
  }
  // Seeded shuffle for the draw.
  for (let i = ids.length - 1; i > 0; i--) { const j = randInt(s, i + 1); [ids[i], ids[j]] = [ids[j]!, ids[i]!]; }
  s.bracket = [ids];
  s.round = 0;
  s.phase = "bracket";
  if (s.cfg.fair) s.r = seedFromString(`${s.cfg.seed >>> 0}:sim`);
  s.boostOffer = offerBoosts(s);
}

export function offerBoosts(s: CupState): string[] {
  const pool = BOOSTS.filter((b) => !b.unlock || s.unlocked.includes(b.unlock));
  const bag = [...pool];
  const out: string[] = [];
  for (let k = 0; k < 3 && bag.length; k++) out.push(bag.splice(randInt(s, bag.length), 1)[0]!.id);
  return out;
}

export const userOpponent = (s: CupState): string | undefined => {
  const ids = s.bracket[s.round];
  if (!ids) return undefined;
  const i = ids.indexOf("you");
  if (i < 0) return undefined;
  return ids[i % 2 === 0 ? i + 1 : i - 1];
};

// ---------------------------------------------------------------- match sim
function applyMod(lines: Lines, mod: Partial<Lines>): Lines {
  return { G: lines.G + (mod.G ?? 0), D: lines.D + (mod.D ?? 0), M: lines.M + (mod.M ?? 0), F: lines.F + (mod.F ?? 0) };
}
const attackOf = (l: Lines) => l.F * 0.52 + l.M * 0.38 + l.D * 0.1;
const defenceOf = (l: Lines) => l.D * 0.42 + l.G * 0.3 + l.M * 0.28;

function linesFor(team: Team, boost?: Boost): Lines {
  let lines = { ...team.rating.lines };
  if (boost) {
    lines = applyMod(lines, boost.mod);
    if (boost.fx === "captain") {
      const best = [...team.cards].sort((a, b) => b.rating - a.rating)[0];
      if (best) lines = applyMod(lines, { [best.pos]: 4 } as Partial<Lines>);
    }
  }
  return lines;
}

const BASE_GOALS = 1.32;
const SENSITIVITY = 0.052;
export function expectedGoals(att: Lines, def: Lines): number {
  return BASE_GOALS * Math.exp((attackOf(att) - defenceOf(def)) * SENSITIVITY);
}

/** AI chooses a boost by reading the matchup. Smarter at higher levels. */
export function aiBoost(level: Level, own: Team, opp: Team, rng: { r: number }): Boost | undefined {
  if (level <= 1) return undefined;
  const diff = own.rating.overall - opp.rating.overall;
  const pool = BOOSTS.filter((b) => !b.unlock);
  if (level === 2) return pool[randInt(rng, pool.length)];
  const pick = (id: string) => pool.find((b) => b.id === id);
  if (diff < -3) return pick("allout") ?? pool[0];
  if (diff > 3) return pick("bus");
  return pick(level >= 4 ? "press" : "legs");
}

function pickScorer(s: { r: number }, team: Team): Card {
  const w = team.cards.map((c) => (c.pos === "F" ? 5 : c.pos === "M" ? 2.2 : c.pos === "D" ? 0.5 : 0.02) * Math.pow(c.rating / 70, 3));
  const total = w.reduce((a, b) => a + b, 0);
  let x = rand(s) * total;
  for (let i = 0; i < w.length; i++) { x -= w[i]!; if (x <= 0) return team.cards[i]!; }
  return team.cards[team.cards.length - 1]!;
}

const QUIET = ["The ball is worked about the middle third.", "A cagey spell, neither side giving much away.", "A free-kick drifts harmlessly over.",
  "Tempers flare after a late challenge.", "Both keepers have little to do.", "A swift counter is snuffed out.", "Crowd noise swells as the tempo lifts.",
  "A corner is cleared, then another.", "Good defending shuts the door.", "A shot from range sails wide."];
const PRESSURE = ["{a} pile on the pressure.", "{a} come close, the keeper tips it over.", "A big chance for {a}, but it's blocked on the line.",
  "{a} hit the post!", "{a} knock on the door again."];

interface Sim { goals: [number, number]; events: Goal[]; log: MatchLog[] }

function simPhase(s: { r: number }, sim: Sim, phase: number, a: Team, b: Team, la: Lines, lb: Lines, isExtra: boolean): void {
  const scale = isExtra ? 1 / 6 : 1 / 6;
  const lamA = expectedGoals(la, lb) * scale;
  const lamB = expectedGoals(lb, la) * scale;
  const gA = poisson(s, lamA), gB = poisson(s, lamB);
  const mins = Array.from({ length: gA + gB }, () => (isExtra ? 90 : 0) + phase * 15 + 1 + randInt(s, 15))
    .sort((x, y) => x - y);
  const sides: (0 | 1)[] = [...Array(gA).fill(0), ...Array(gB).fill(1)];
  for (let i = sides.length - 1; i > 0; i--) { const j = randInt(s, i + 1); [sides[i], sides[j]] = [sides[j]!, sides[i]!]; }
  if (mins.length === 0) {
    const lean = lamA > lamB * 1.4 ? a : lamB > lamA * 1.4 ? b : null;
    const text = lean && rand(s) < 0.6 ? PRESSURE[randInt(s, PRESSURE.length)]!.replace("{a}", lean.name) : QUIET[randInt(s, QUIET.length)]!;
    sim.log.push({ phase, min: (isExtra ? 90 : 0) + phase * 15 + 8, text });
  }
  mins.forEach((min, i) => {
    const side = sides[i]!;
    const team = side === 0 ? a : b;
    const scorer = pickScorer(s, team);
    const others = team.cards.filter((c) => c.id !== scorer.id && c.pos !== "G");
    const assister = rand(s) < 0.7 ? others[randInt(s, others.length)] : undefined;
    sim.goals[side] += 1;
    sim.events.push({ min, side, scorer: scorer.name, assist: assister?.name });
    sim.log.push({
      phase, min, goal: side,
      text: `GOAL! ${scorer.name} (${team.name}) scores${assister ? `, set up by ${assister.name}` : ""}. ${sim.goals[0]}-${sim.goals[1]}.`,
    });
  });
}

function shootout(s: { r: number }, a: Team, b: Team, aLucky: boolean, bLucky: boolean): [number, number] {
  const pa = 0.74 + (a.rating.lines.F - b.rating.lines.G) * 0.0016 + (aLucky ? 0.08 : 0);
  const pb = 0.74 + (b.rating.lines.F - a.rating.lines.G) * 0.0016 + (bLucky ? 0.08 : 0);
  let ga = 0, gb = 0;
  for (let k = 0; k < 5; k++) { if (rand(s) < pa) ga++; if (rand(s) < pb) gb++; }
  let guard = 0;
  while (ga === gb && guard++ < 20) { if (rand(s) < pa) ga++; if (rand(s) < pb) gb++; }
  if (ga === gb) ga++;
  return [ga, gb];
}

/** Simulate one tie. `boostA` and `boostB` are optional boosts for each side. */
export function simulateTie(s: { r: number }, round: number, a: Team, b: Team, boostA?: Boost, boostB?: Boost): MatchResult {
  const sim: Sim = { goals: [0, 0], events: [], log: [] };
  sim.log.push({ phase: -1, min: 0, text: `Kick-off: ${a.name} v ${b.name}.` });
  let la = linesFor(a, boostA), lb = linesFor(b, boostB);
  const baseA = la, baseB = lb;
  for (let phase = 0; phase < 6; phase++) {
    if (phase === 4) {
      // Second Wind check at minute 60.
      if (boostA?.fx === "secondWind" && sim.goals[0] < sim.goals[1]) la = applyMod(baseA, { F: 9 });
      if (boostB?.fx === "secondWind" && sim.goals[1] < sim.goals[0]) lb = applyMod(baseB, { F: 9 });
    }
    simPhase(s, sim, phase, a, b, la, lb, false);
    if (phase === 2) sim.log.push({ phase, min: 45, text: `Half-time: ${a.name} ${sim.goals[0]}-${sim.goals[1]} ${b.name}.` });
  }
  let extra = false;
  let pens: [number, number] | undefined;
  let winner: string;
  if (sim.goals[0] === sim.goals[1]) {
    extra = true;
    sim.log.push({ phase: 6, min: 90, text: "Level after 90. Extra time." });
    for (let phase = 0; phase < 2; phase++) simPhase(s, sim, phase, a, b, la, lb, true);
  }
  if (sim.goals[0] === sim.goals[1]) {
    sim.log.push({ phase: 7, min: 120, text: "Still level. Penalties." });
    pens = shootout(s, a, b, boostA?.fx === "shootout", boostB?.fx === "shootout");
    winner = pens[0] > pens[1] ? a.id : b.id;
    sim.log.push({ phase: 7, min: 120, text: `Shootout: ${pens[0]}-${pens[1]}. ${winner === a.id ? a.name : b.name} go through.` });
  } else {
    winner = sim.goals[0] > sim.goals[1] ? a.id : b.id;
    sim.log.push({ phase: 7, min: extra ? 120 : 90, text: `Full time: ${a.name} ${sim.goals[0]}-${sim.goals[1]} ${b.name}.` });
  }
  return {
    round, home: a.id, away: b.id, goals: [sim.goals[0], sim.goals[1]], goalEvents: sim.events, extraTime: extra, pens, winner,
    log: sim.log, boost: boostA?.id, oppBoost: boostB?.id,
    userStrength: attackOf(baseA) - defenceOf(baseB), oppStrength: attackOf(baseB) - defenceOf(baseA),
  };
}

/** Play the user's tie for the current round with the chosen boost, then
 *  sim the rest of the round and advance the bracket. Returns the user's result. */
export function playRound(s: CupState, boostId?: string): MatchResult | undefined {
  if (s.phase !== "bracket") return undefined;
  const ids = s.bracket[s.round]!;
  const userIdx = ids.indexOf("you");
  const results: MatchResult[] = [];
  let userResult: MatchResult | undefined;
  const next: string[] = [];
  for (let i = 0; i < ids.length; i += 2) {
    const a = s.teams[ids[i]!]!, b = s.teams[ids[i + 1]!]!;
    const involvesUser = a.user || b.user;
    let bu: Boost | undefined;
    if (involvesUser && boostId && s.boostOffer.includes(boostId)) bu = boostById(boostId);
    const aiSide = involvesUser ? (a.user ? b : a) : null;
    const oppBoost = aiSide ? aiBoost(s.cfg.level, aiSide, a.user ? a : b, s) : undefined;
    let r: MatchResult;
    if (involvesUser) {
      r = a.user ? simulateTie(s, s.round, a, b, bu, oppBoost) : simulateTie(s, s.round, a, b, oppBoost, bu);
      if (!a.user) { /* user is away side: boost fields refer to a/b, keep as simulated */ }
      userResult = r;
    } else {
      const ba = aiBoost(s.cfg.level, a, b, s), bb = aiBoost(s.cfg.level, b, a, s);
      r = simulateTie(s, s.round, a, b, ba, bb);
    }
    results.push(r);
    next.push(r.winner);
  }
  s.results.push(...results);
  if (boostId && userIdx >= 0) s.userBoostsUsed.push(boostId);
  const won = next.includes("you");
  if (!won) {
    s.phase = "done";
    s.eliminatedIn = s.round;
  } else if (next.length === 1) {
    s.phase = "done";
    s.champion = "you";
  } else {
    s.bracket.push(next);
    s.round += 1;
    s.boostOffer = offerBoosts(s);
  }
  return userResult;
}

export const userMatches = (s: CupState): MatchResult[] => s.results.filter((r) => r.home === "you" || r.away === "you");
export const userGoals = (r: MatchResult): [number, number] => (r.home === "you" ? r.goals : [r.goals[1], r.goals[0]]);

// ---------------------------------------------------------------- AI-driven player proxies (used by the rig and "auto draft")
/** Pick the best card for the slot. Re-roll if nothing in the pack reaches `thresh`. */
export function autoDraft(s: CupState, thresh = 78, noise = 0): void {
  let guard = 0;
  while (s.phase === "draft" && guard++ < 200) {
    const live = s.pack.filter((c) => !!c?.pid);
    if (!live.length) break;
    const best = Math.max(...live.map((c) => c.rating));
    if (best < thresh && s.rerolls > 0 && rand(s) < 0.9) { reroll(s); continue; }
    let idx = 0, top = -Infinity;
    s.pack.forEach((c, i) => {
      if (!c?.pid) return;
      // lean towards a club or nationality already held, to chase chemistry
      const link = s.team.some((t) => t.club === c.club) ? 1.2 : 0;
      const sc = c.rating + link + (noise ? gauss(s) * noise : 0);
      if (sc > top) { top = sc; idx = i; }
    });
    pickCard(s, idx);
  }
}

/** Choose the best boost for the user's next tie. */
export function bestBoostFor(s: CupState): string | undefined {
  const opp = userOpponent(s);
  if (!opp) return s.boostOffer[0];
  const me = s.teams.you!;
  const diff = me.rating.overall - s.teams[opp]!.rating.overall;
  const want = diff < -3 ? ["allout", "second", "maestro", "press", "golden"] : diff > 3 ? ["bus", "wall", "lucky", "legs"] : ["golden", "press", "maestro", "legs", "captain", "second"];
  for (const id of want) if (s.boostOffer.includes(id)) return id;
  return s.boostOffer[0];
}


// ---------------------------------------------------------------- cup links
// A link carries the settings and the seed. With `fair` set, that is the whole
// cup: same packs for your k-th pick, same opponents, same bracket draw.
const LINK_VERSION = "1";

/** Short text code for a cup, safe to put in a URL hash. */
export function encodeCup(cfg: CupConfig): string {
  const lg = (cfg.leagues && cfg.leagues.length ? cfg.leagues : cfg.wide ? [...ALL_LEAGUES] : []).join("_") || "-";
  return [LINK_VERSION, (cfg.seed >>> 0).toString(36), cfg.cupEra, cfg.draftEras.join("_"), cfg.level, cfg.size, cfg.formation, lg].join(".");
}

/** Parse and validate a code. Returns undefined for anything malformed or unknown. */
export function decodeCup(code: string): CupConfig | undefined {
  const p = code.trim().split(".");
  if (p.length !== 8 || p[0] !== LINK_VERSION) return undefined;
  const seed = parseInt(p[1]!, 36);
  if (!Number.isFinite(seed) || seed < 0 || seed > 4294967295) return undefined;
  const eraIds = ERA_PACKS.map((e) => e.id);
  const cupEra = p[2]!;
  if (cupEra !== "all" && !eraIds.includes(cupEra)) return undefined;
  const draftEras = p[3]!.split("_");
  if (!draftEras.length || draftEras.some((e) => !eraIds.includes(e)) || new Set(draftEras).size !== draftEras.length) return undefined;
  const level = Number(p[4]);
  if (![1, 2, 3, 4, 5].includes(level)) return undefined;
  const size = Number(p[5]);
  if (size !== 8 && size !== 16) return undefined;
  const formation = p[6]!;
  if (!(formation in FORMATIONS)) return undefined;
  let leagues: string[] | undefined;
  if (p[7] !== "-") {
    leagues = p[7]!.split("_");
    if (leagues.some((l) => !(ALL_LEAGUES as readonly string[]).includes(l)) || new Set(leagues).size !== leagues.length) return undefined;
  }
  return { seed: seed >>> 0, cupEra, draftEras, level: level as Level, size, formation: formation as FormationId, fair: true, ...(leagues ? { leagues } : {}) };
}

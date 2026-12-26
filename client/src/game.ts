// Game engine: hidden-stat seven-a-side investment draft.
// Buy at a player's market value in the season you sign him, sell at his
// value in a later transfer window, and finish with cash + team value.
// Manager: yearly wages out, fixed trophy bonuses in (only for trophies
// won while he's your manager, inside the span).
//
// Two modes:
//  - classic: draft all seven (+ manager) up front, then play seven
//    seasons with two transfer windows to sell/hold and re-draft.
//  - progressive ("one a season"): manager first, then one position per
//    season for seven seasons. Identities stay sealed until full time.
//    At random swap points you may swap a player, but only for one of
//    the leftover sealed cards from the page you originally bought him
//    from - never a fresh page.
//
// Data packs: era packs (1990-95 ... 2020-26) and league packs
// (Premier League / La Liga / Bundesliga / Serie A / Ligue 1)
// toggle which seasons and players are in.
import rawData from "./data/players.json";
import { iconPriceFloor } from "./icons";
import packManifest from "./data/league-packs.json";
import {
MANAGERS,
TROPHY_BONUS,
managerWageRate,
managersFor,
priorTrophies,
trophyLabel,
type League,
type Manager,
} from "./data/managers";

export type { League };
import { CLUB_LEAGUES, TEAM_PACKS, isClubLeague, teamPackFor } from "./team-packs";
export { CLUB_LEAGUES, TEAM_PACKS, isClubLeague, teamPackFor };
export type Mode = "classic" | "progressive";
export type Pos = "G" | "D" | "M" | "F";
export type TeamSize = 7 | 11;
export const FORMATIONS: Record<TeamSize, Pos[]> = {
  7: ["G", "D", "D", "M", "M", "F", "F"],
  11: ["G", "D", "D", "D", "D", "M", "M", "M", "M", "F", "F"],
};
export const SLOT_POS: Pos[] = FORMATIONS[7];
export const formationOf = (s: { formation?: Pos[] }): Pos[] =>
  s.formation ?? FORMATIONS[7];
/** Progressive draft load per season: 7-a-side is one a season;
 *  11-a-side front-loads two a season so the XI completes in seven. */
export function draftCounts(teamSize: TeamSize): number[] {
  return teamSize === 11 ? [2, 2, 2, 2, 1, 1, 1] : [1, 1, 1, 1, 1, 1, 1];
}
/** Trading friction: a 5% agent fee on every sale (classic window
 *  sales and the sell leg of a swap), and per-window caps so the
 *  game rewards investing over annual churn. */
export const SALE_FEE = 0.05;
export const salesCap = (s: GameState): number => ((s.teamSize ?? 7) === 11 ? 3 : 2);
export const swapCap = (s: GameState): number => ((s.teamSize ?? 7) === 11 ? 2 : 1);
/** Extra-clue price scales with the game: max(£250k, 1% of budget). */
export const clueCost = (s: GameState): number =>
  Math.round(Math.max(0.25, s.budget * 0.01) * 100) / 100;

export function draftSeasonForSlot(teamSize: TeamSize, slotOrder: number[], slot: number): number {
  const idx = slotOrder.indexOf(slot);
  let acc = 0;
  const counts = draftCounts(teamSize);
  for (let season = 0; season < counts.length; season++) {
    acc += counts[season] ?? 0;
    if (idx < acc) return season;
  }
  return 6;
}
export const POS_LABEL: Record<Pos, string> = {
  G: "Goalkeeper",
  D: "Defender",
  M: "Midfielder",
  F: "Forward",
};
export const LEAGUE_LABEL: Record<League, string> = {
  PL: "Premier League",
  ES: "La Liga",
  DE: "Bundesliga",
  IT: "Serie A",
  FR: "Ligue 1",
  CH: "Championship",
  L1: "League One",
  L2: "League Two",
  NL: "Eredivisie",
  SC: "Scottish Prem",
  PT: "Liga Portugal",
  TR: "Süper Lig",
  BE: "Belgian Pro League",
  GR: "Greek Super League",
  EK: "Polish Ekstraklasa",
  MLS: "MLS",
  LU: "Leeds United",
};
export const ALL_LEAGUES: League[] = ["PL", "ES", "DE", "IT", "FR", "CH", "L1", "L2", "NL", "SC", "PT", "TR", "BE", "GR", "EK", "MLS", "LU"];
/** Team packs (Leeds first) live in team-packs.ts; CLUB_LEAGUES is
 *  re-exported above. LEEDS_LEAGUE kept for existing callers. */
export const LEEDS_LEAGUE: League = "LU";

export interface EraPack {
  id: string;
  label: string;
  from: number; // first season-start year in the pack
  to: number; // last season-start year in the pack
  note: string;
}
export const ERA_PACKS: EraPack[] = [
  { id: "p90", label: "1990–95", from: 1992, to: 1994, note: "Data starts 1992/93, the first Premier League season" },
  { id: "p95", label: "1995–99", from: 1995, to: 1999, note: "Bosman, Shearer to Newcastle, the Galácticos build" },
  { id: "p00", label: "2000–10", from: 2000, to: 2009, note: "Real market values begin Oct 2004; estimates before" },
  { id: "p10", label: "2010–20", from: 2010, to: 2019, note: "xG clues from 2014/15" },
  { id: "p20", label: "2020–26", from: 2020, to: 2025, note: "The modern money era" },
];
export const ALL_PACK_IDS = ERA_PACKS.map((p) => p.id);

// [pos, club, apps, goals, assists, cleanSheets, yellow, red,
//  wins|null, minutes|null, league, xg?, xa?, shots?, keyPasses?,
//  saves?, tackles?, interceptions?, bigChances?, penGoals?, conceded?,
//  euApps?, euGoals?, euAssists?]  (CL / EL / UEFA Cup / Conference)
export type SeasonRow = [
  string, string, number, number, number | null, number | null, number | null, number | null,
  number | null, number | null, string,
  ...(number | null | undefined)[],
];
export interface PlayerRec {
  i: string;
  n: string;
  c: string;
  d: string;
  p: string;
  lv: number;
  was?: string[]; // ids this player had before duplicate records were joined
  e?: number[]; // years whose value is a modelled estimate
  v: Record<string, number>;
  s: Record<string, SeasonRow>;
  /** Team-pack season rows, keyed by pack id then season. Kept
   *  beside `s` so a mid-season mover keeps his main-club row for
   *  his real league and his club row for the team-pack pool. */
  clubRows?: Partial<Record<League, Record<string, SeasonRow>>>;
}
interface Dataset {
  meta: {
    generated: string;
    seasons: number[];
    minApps: number;
    eurGbp: number;
    leagues: string[];
    sources: string[];
    coverage: Record<string, Record<string, { pool: number }>>;
    playerCount: number;
    poolRows: number;
    poolRowsByLeague: Record<string, number>;
  };
  players: PlayerRec[];
}
export const DATA = rawData as Dataset;
export const PLAYERS = new Map<string, PlayerRec>();
/** Register a record under its id and any older ids, so old saves still find him. */
function register(rec: PlayerRec): void {
  PLAYERS.set(rec.i, rec);
  for (const old of rec.was ?? []) PLAYERS.set(old, rec);
}
DATA.players.forEach(register);

export const seasonLabel = (start: number) =>
  `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
export const money = (m: number) =>
  `${m < 0 ? "−" : ""}£${Math.abs(m) >= 100 ? Math.abs(m).toFixed(0) : Math.abs(m).toFixed(1)}m`;
export const signedMoney = (m: number) =>
  `${m >= 0 ? "+" : "−"}£${Math.abs(m).toFixed(1)}m`;

export function ageAt(p: PlayerRec, season: number): number {
  const dob = new Date(`${p.d}T00:00:00Z`);
  const at = Date.UTC(season, 8, 1);
  return Math.floor((at - dob.getTime()) / (365.25 * 86400000));
}

/** Market value (£m) at 1 Sep of `year`. After a player's last real
 *  valuation (retirement / leaving tracked football) value decays. */
export function valueAt(p: PlayerRec, year: number): number | null {
  let best: number | null = null;
  let bestYear = year;
  for (let y = year; y >= 1992; y--) {
    const v = p.v[String(y)];
    if (v != null) {
      best = v;
      bestYear = y;
      break;
    }
  }
  const iconFloor = iconPriceFloor(p.i, year);
  if (best == null) return iconFloor == null ? null : Math.round(iconFloor * 100) / 100;
  const decayFrom = Math.max(p.lv + 1, bestYear);
  if (year > decayFrom) {
    best = Math.max(0.05, best * Math.pow(0.55, year - decayFrom));
  }
  if (iconFloor != null) best = Math.max(best, iconFloor);
  return Math.round(best * 100) / 100;
}

/** Is the value shown for `year` a modelled estimate (pre-Oct-2004
 *  values, or players with no real valuation history)? */
export function isEstimated(p: PlayerRec, year: number): boolean {
  if (!p.e?.length) return false;
  for (let y = year; y >= 1992; y--) {
    if (p.v[String(y)] != null) return p.e.includes(y);
  }
  return false;
}

// Season/position/league index so pool lookups don't scan all
// 20,000+ players on every deal, budget preview and span check.
const POOL_INDEX = new Map<string, PlayerRec[]>();
function indexPlayers(list: PlayerRec[]): void {
  POOL_INDEX.clear();
  const add = (season: string, row: SeasonRow, p: PlayerRec) => {
    const key = `${season}|${row[0]}|${row[10]}`;
    const bucket = POOL_INDEX.get(key);
    if (bucket) bucket.push(p);
    else POOL_INDEX.set(key, [p]);
  };
  for (const p of list) {
    for (const [season, row] of Object.entries(p.s)) add(season, row, p);
    // Team-pack rows index under their pack id beside the real league.
    if (p.clubRows) for (const [packId, rows] of Object.entries(p.clubRows)) {
      if (!rows) continue;
      for (const [season, row] of Object.entries(rows)) {
        if (p.s[season]?.[10] !== packId) add(season, row, p);
      }
    }
  }
}

/** A view of a player with his team-pack row for `season` in place,
 *  so clues/reveals in a team game show that club's stats. */
export function clubView(p: PlayerRec, season: number, packId: League): PlayerRec {
  const row = p.clubRows?.[packId]?.[String(season)];
  if (!row || p.s[String(season)] === row) return p;
  return { ...p, s: { ...p.s, [String(season)]: row } };
}
export const leedsView = (p: PlayerRec, season: number): PlayerRec => clubView(p, season, "LU");
/** First team pack in a league selection, if any. */
export const clubPackIn = (leagues: readonly League[]): League | undefined =>
  leagues.find((l) => isClubLeague(l));
indexPlayers(DATA.players);

// ------------------------------------------------ extra league packs
// The big five ship in the core file. Championship, Eredivisie,
// Scottish Premiership, Liga Portugal, Süper Lig and the Belgian Pro
// League live in a second file that loads on demand. DATA.players stays
// core-only (the Long Haul reads it); duel and Draft Cup use allPlayers().
export const CORE_LEAGUES: League[] = ["PL", "ES", "DE", "IT", "FR"];
export const EXTRA_LEAGUES: League[] = ["CH", "L1", "L2", "NL", "SC", "PT", "TR", "BE", "GR", "EK", "MLS", "LU"];
export const needsExtra = (leagues: readonly League[]) => leagues.some((l) => EXTRA_LEAGUES.includes(l));
/** League-pack manifest: every league is an attachable pack (base or
 *  future add-on). All packs are enabled in this build — no paywall.
 *  See docs/LEAGUE-PACKS.md. */
export interface LeaguePack {
  id: League; name: string; country: string; tier: number;
  kind: "base" | "addon"; enabledByDefault: boolean; chunk: string;
  seasons: [number, number]; players: number; playerSeasons: number;
  chunkBytes: number; source: string; licence: string;
}
export const LEAGUE_PACKS = packManifest.packs as LeaguePack[];
export const packFor = (lg: League) => LEAGUE_PACKS.find((p) => p.id === lg);
let ALL_PLAYERS: PlayerRec[] = DATA.players;
let extraLoaded = false;
let extraPromise: Promise<void> | null = null;
let dataVersion = 0;
export const extraReady = () => extraLoaded;
/** Bumps when the player pool changes, so caches can rebuild. */
export const poolVersion = () => dataVersion;
export const allPlayers = () => ALL_PLAYERS;

interface TeamSupplementRow {
  pos: Pos; apps: number; goals: number | null; assists: number | null;
  yellow: number | null; red: number | null; minutes: number | null;
  cleanSheets: number | null; valueM: number | null;
}
interface TeamSupplement {
  players: Record<string, {
    name: string; nationality: string | null; dob: string | null;
    pos: Pos; inGamePool: boolean;
    seasons: Record<string, TeamSupplementRow>;
  }>;
}

/** Fold a team-pack supplement into the merged pool. Existing
 *  records keep their real league rows; club rows sit in
 *  `clubRows[pack.id]`. Supplement-only players with a date of
 *  birth join as pack-only records. Fringe players with no DOB
 *  (Leeds: nine wiki-only) stay in the supplement for browsing,
 *  out of the playable pool. */
function mergeTeamPack(
  merged: PlayerRec[], at: Map<string, number>,
  pack: (typeof TEAM_PACKS)[number], supplement: TeamSupplement,
): void {
  for (const [id, lp] of Object.entries(supplement.players)) {
    const rows: Record<string, SeasonRow> = {};
    const values: Record<string, number> = {};
    for (const [season, r] of Object.entries(lp.seasons)) {
      rows[season] = [r.pos, pack.club, r.apps, r.goals ?? 0, r.assists,
        r.cleanSheets, r.yellow, r.red, null, r.minutes, pack.id];
      if (r.valueM != null && r.valueM > 0) values[season] = r.valueM;
    }
    const i = at.get(id);
    if (i !== undefined) {
      const rec = merged[i]!;
      const clone: PlayerRec = {
        ...rec, s: { ...rec.s }, v: { ...rec.v },
        clubRows: { ...rec.clubRows, [pack.id]: rows },
        lv: Math.max(rec.lv, ...Object.keys(rows).map(Number)),
      };
      for (const [season, v] of Object.entries(values)) clone.v[season] ??= v;
      merged[i] = clone;
      register(clone);
    } else if (lp.dob) {
      const rec: PlayerRec = {
        i: id,
        n: lp.name.replace(/ \(\d+\)$/, ""),
        c: (lp.nationality ?? "").split(/\s{2,}/)[0] ?? "",
        d: lp.dob, p: lp.pos,
        lv: Math.max(...Object.keys(rows).map(Number)),
        v: values, s: rows, clubRows: { [pack.id]: rows },
      };
      at.set(id, merged.length);
      merged.push(rec);
      register(rec);
    }
  }
}

export function loadExtraLeagues(): Promise<void> {
  if (extraLoaded) return Promise.resolve();
  extraPromise ??= Promise.all([
    import("./data/players-extra.json"),
    import("./data/players-lower.json"),
    import("./data/players-extra2.json"),
    import("./data/players-extra3.json"),
    import("./data/players-mls.json"),
    import("./data/leeds-supplement.json"),
  ]).then(([extraMod, lowerMod, extra2Mod, extra3Mod, mlsMod, leedsMod]) => {
    const extra = [
      ...(extraMod.default as unknown as { players: PlayerRec[] }).players,
      ...(lowerMod.default as unknown as { players: PlayerRec[] }).players,
      ...(extra2Mod.default as unknown as { players: PlayerRec[] }).players,
      ...(extra3Mod.default as unknown as { players: PlayerRec[] }).players,
      ...(mlsMod.default as unknown as { players: PlayerRec[] }).players,
    ];
    const merged: PlayerRec[] = DATA.players.slice();
    const at = new Map(merged.map((p, i) => [p.i, i]));
    for (const rec of extra) {
      const i = at.get(rec.i);
      if (i === undefined) {
        at.set(rec.i, merged.length);
        merged.push(rec);
        register(rec);
      } else {
        // Same player in both files: build a new merged record and leave
        // the core object alone (the Long Haul holds references to it).
        // Season rows union; values merge too — the existing record wins
        // per year, the incoming chunk fills gaps (a player known from
        // the big five may only have a modelled value for his Polish
        // seasons, and dropping it left those pool rows priceless).
        const core = merged[i]!;
        const v = { ...rec.v, ...core.v };
        const e = [...new Set([
          ...(core.e ?? []),
          ...(rec.e ?? []).filter((y) => core.v[String(y)] == null),
        ])].sort((a, b) => a - b);
        const both: PlayerRec = {
          ...core,
          s: { ...core.s, ...rec.s },
          v,
          ...(e.length ? { e } : {}),
          lv: Math.max(core.lv, rec.lv),
        };
        merged[i] = both;
        register(both);
      }
    }
    mergeTeamPack(merged, at, teamPackFor("LU")!, leedsMod.default as unknown as TeamSupplement);
    ALL_PLAYERS = merged;
    indexPlayers(merged);
    extraLoaded = true;
    dataVersion++;
  }).catch((err) => {
    extraPromise = null; // allow a retry after a network failure
    throw err;
  });
  return extraPromise;
}

export function poolFor(season: number, pos: Pos, leagues: League[]): PlayerRec[] {
  const out: PlayerRec[] = [];
  const seen = new Set<string>();
  for (const lg of leagues) {
    const bucket = POOL_INDEX.get(`${season}|${pos}|${lg}`);
    if (!bucket) continue;
    for (const p of bucket) {
      if (seen.has(p.i)) continue; // LU + real league: one card per player
      seen.add(p.i);
      out.push(isClubLeague(lg) ? clubView(p, season, lg) : p);
    }
  }
  return out;
}

function percentile(sorted: number[], f: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))] ?? 0;
}

/** Era-scaled budget: roughly what a strong seven costs that season
 *  (75th-percentile price per slot), so 1992/93 and 2025/26 both bite. */
export function eraBudget(
  season: number,
  leagues: League[],
  formation: Pos[] = FORMATIONS[7],
): number {
  let total = 0;
  for (const pos of formation) {
    const vals = poolFor(season, pos, leagues)
      .map((p) => valueAt(p, season) ?? 0)
      .sort((a, b) => a - b);
    total += percentile(vals, 0.75);
  }
  // Lower-league pools price in hundreds of thousands: round finer
  // there instead of flooring every budget at £5m.
  return total < 20 ? Math.max(3, Math.round(total)) : Math.round(total / 5) * 5;
}

/** Span starts whose seven seasons all sit inside enabled era packs,
 *  with a deep enough pool (and manager pool) in the enabled leagues. */
export function validSpanStarts(
  packIds: string[],
  leagues: League[],
  formation: Pos[] = FORMATIONS[7],
): number[] {
  if (!leagues.length) return [];
  const enabled = new Set<number>();
  for (const pack of ERA_PACKS) {
    if (!packIds.includes(pack.id)) continue;
    for (let y = pack.from; y <= pack.to; y++) enabled.add(y);
  }
  const starts: number[] = [];
  for (let start = 1992; start <= 2019; start++) {
    let ok = true;
    for (let y = start; y < start + 7 && ok; y++) {
      if (!enabled.has(y)) ok = false;
    }
    if (!ok) continue;
    if (managersFor(leagues, start).length < 4) continue;
    // A club-only pool (Leeds) is one squad deep: a season is viable
    // when it can field the formation with priced players. Both sides
    // may mirror-sign the same Leeds player (see dealCards), so the
    // two-sides depth rule for leagues would kill every span.
    const clubOnly = leagues.length === 1 && CLUB_LEAGUES.includes(leagues[0]!);
    for (let y = start; y < start + 7 && ok; y++) {
      for (const pos of ["G", "D", "M", "F"] as Pos[]) {
        const needed = clubOnly
          ? formation.filter((f) => f === pos).length
          : Math.max(4, 2 * formation.filter((f) => f === pos).length);
        const pool = poolFor(y, pos, leagues);
        const depth = clubOnly ? pool.filter((p) => (valueAt(p, y) ?? 0) > 0).length : pool.length;
        if (depth < needed) {
          ok = false;
          break;
        }
      }
    }
    if (ok) starts.push(start);
  }
  return starts;
}

// ---------------------------------------------------------------- state
export interface Signing {
  playerId: string;
  slot: number;
  boughtSeason: number;
  boughtPrice: number;
  soldSeason: number | null;
  soldPrice: number | null;
}
/** The sealed page a signing came from: the leftover cards you can
 *  swap to later in progressive mode. */
export interface Page {
  season: number;
  statKeys: string[];
  /** Leftover sealed cards; a swapped-out player sits out a season
   *  before he can be swapped back in (availableFrom season). */
  leftovers: { id: string; availableFrom: number }[];
  clueKeysById?: Record<string, string[]>;
  leftoverIds?: string[]; // legacy saves
}
export interface ManagerPick {
  name: string;
  club: string;
  league: League;
  wagePerYear: number;
  fromSeason: number;
  toSeason: number | null; // sacked / replaced
  wagesPaid: number;
  bonuses: { season: number; label: string; amount: number }[];
  compensation: number;
}
export interface Side {
  name: string;
  isCpu: boolean;
  cash: number;
  squad: (Signing | null)[];
  pages: (Page | null)[];
  manager: ManagerPick | null;
  soldHistory: Signing[];
  managerHistory: ManagerPick[];
}
export type Phase = "draft" | "season" | "window-sell" | "window-draft" | "swap" | "final";
export interface PickTask {
  side: number;
  slot: number; // 0-6, or 7 = manager
}
export interface Card {
  kind: "player" | "manager";
  playerId?: string;
  managerName?: string;
  managerLeague?: League;
  price: number; // player price, or manager wage per year
  /** This card's own metric subset — every player is judged on a
   *  different draw from the 10-20 metric pool for his position. */
  clueKeys?: string[];
}
export interface Reveal {
  /** Player id, for his photo. Absent for managers and older saves. */
  pid?: string;
  side: number;
  title: string;
  detail: string;
  price: number;
}
export interface GameState {
  version: 2;
  mode: Mode;
  teamSize: TeamSize;
  formation: Pos[];
  leagues: League[];
  packs: string[];
  spanStart: number;
  budget: number;
  sides: [Side, Side];
  phase: Phase;
  seasonIdx: number; // 0..6, 7 = finished
  queue: PickTask[];
  cards: Card[];
  statKeys: string[];
  extraClue: { cardIdx: number; key: string } | null;
  sellTurn: number;
  sellDone: [boolean, boolean];
  swapsUsed: [number, number];
  swapClue: { slot: number; playerId: string; key: string } | null;
  windowCount: number;
  slotOrder: number[]; // progressive: which slot is drafted each season
  draftedSeasons: number; // progressive: seasons whose slot draft is queued/done
  swapSeasons: number[]; // progressive: seasonIdx values with a swap window
  reveal: Reveal | null;
  /** Daily Duel date (YYYY-MM-DD) when this game is today's seeded daily. */
  daily?: string;
  /** Seed the game was dealt from, when seeded (Daily Duel). */
  seed?: number;
  /** Live seeded-RNG state; serialises with the save so a resumed daily
   *  keeps dealing the same cards. Absent = unseeded Math.random play. */
  rng?: number;
  log: { season: number; text: string }[];
  history: { season: number; net: [number, number]; cash: [number, number]; team: [number, number] }[];
}

/** Fill in fields added after v1 so old saves keep working. */
export function normalizeGame(raw: GameState): GameState {
  const g = raw as GameState & Record<string, unknown>;
  g.version = 2;
  g.mode = (g.mode as Mode) ?? "classic";
  g.teamSize = (g.teamSize as TeamSize) ?? 7;
  g.formation = (g.formation as Pos[]) ?? [...FORMATIONS[g.teamSize]];
  g.leagues = (g.leagues as League[]) ?? ["PL"];
  g.packs = (g.packs as string[]) ?? [...ALL_PACK_IDS];
  g.extraClue = g.extraClue ?? null;
  g.slotOrder =
    g.slotOrder ?? Array.from({ length: g.formation.length }, (_, i) => i);
  g.draftedSeasons = g.draftedSeasons ?? 7;
  g.swapSeasons = g.swapSeasons ?? [];
  g.swapsUsed = g.swapsUsed ?? [0, 0];
  g.swapClue = g.swapClue ?? null;
  for (const side of g.sides) {
    side.pages = side.pages ?? [null, null, null, null, null, null, null];
    for (const page of side.pages) {
      if (page && !page.leftovers) {
        page.leftovers = (page.leftoverIds ?? []).map((id) => ({
          id,
          availableFrom: page.season,
        }));
      }
    }
    if (side.manager && !side.manager.league) side.manager.league = "PL";
  }
  return g;
}

const emptySide = (
  name: string,
  isCpu: boolean,
  budget: number,
  teamSize: TeamSize,
): Side => ({
  name,
  isCpu,
  cash: budget,
  squad: Array.from({ length: teamSize }, () => null),
  pages: Array.from({ length: teamSize }, () => null),
  manager: null,
  soldHistory: [],
  managerHistory: [],
});

type Rng = () => number;
function shuffle<T>(arr: T[], rng: Rng = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}
const pick = <T,>(arr: T[], rng: Rng = Math.random): T => arr[Math.floor(rng() * arr.length)] as T;

/** The game's random source. Seeded games (Daily Duel) draw from state.rng
 *  (mulberry32, same step as draftcup/guesswho) so the deal, clue draws and
 *  CPU choices are identical for everyone and survive save/resume; unseeded
 *  games keep Math.random exactly as before. Note: drawing advances
 *  state.rng in place, like dealCards already mutates the state it is given. */
export function rngOf(s: GameState): Rng {
  if (s.rng === undefined) return Math.random;
  return () => {
    s.rng = ((s.rng as number) + 0x6d2b79f5) >>> 0;
    let t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Progressive draft order, shuffled but balanced: the keeper is
 *  never left to the last seasons and the two forwards are never
 *  both dumped in the final draft. */
function balancedSlotOrder(n: number, rng: Rng = Math.random): number[] {
  const order = shuffle(Array.from({ length: n }, (_, i) => i), rng);
  const gkAt = order.indexOf(0);
  const gkLimit = Math.ceil(n / 2);
  if (gkAt >= gkLimit) {
    const swapAt = Math.floor(rng() * gkLimit);
    [order[gkAt], order[swapAt]] = [order[swapAt] as number, order[gkAt] as number];
  }
  const forwards = n === 11 ? [9, 10] : [5, 6];
  if (forwards.includes(order[n - 1] as number) && forwards.includes(order[n - 2] as number)) {
    const mid = Math.floor(n / 2);
    [order[n - 1], order[mid]] = [order[mid] as number, order[n - 1] as number];
  }
  return order;
}
const round2 = (n: number) => Math.round(n * 100) / 100;
/** Negative-cash guard: the club covers any shortfall, cash never
 *  drops below zero. Returns the amount actually paid. */
function spend(side: Side, amount: number): number {
  const paid = Math.min(amount, Math.max(0, side.cash));
  side.cash = round2(side.cash - paid);
  return round2(paid);
}

export function newGame(opts: {
  names: [string, string];
  cpu: boolean;
  mode: Mode;
  teamSize?: TeamSize;
  leagues: League[];
  packs: string[];
  spanStart: number;
  budget: number;
  /** Seed the deal/clues/CPU (Daily Duel). Omit for ordinary random play. */
  seed?: number;
  /** Daily Duel date stamp, carried into the state for recording/sharing. */
  daily?: string;
}): GameState {
  const teamSize = opts.teamSize ?? 7;
  const formation = [...FORMATIONS[teamSize]];
  const managerSlot = formation.length;
  const queue: PickTask[] = [];
  if (opts.mode === "classic") {
    for (let slot = 0; slot < formation.length; slot++) {
      const first = slot % 2 === 0 ? 0 : 1;
      queue.push({ side: first, slot }, { side: 1 - first, slot });
    }
    queue.push({ side: 1, slot: managerSlot }, { side: 0, slot: managerSlot });
  } else {
    // Manager first, then positions season by season.
    queue.push({ side: 1, slot: managerSlot }, { side: 0, slot: managerSlot });
  }
  const leagueNames = opts.leagues.map((l) => LEAGUE_LABEL[l]).join(" + ");
  const state: GameState = {
    version: 2,
    mode: opts.mode,
    teamSize,
    formation,
    leagues: opts.leagues,
    packs: opts.packs,
    spanStart: opts.spanStart,
    budget: opts.budget,
    sides: [
      emptySide(opts.names[0], false, opts.budget, teamSize),
      emptySide(opts.names[1], opts.cpu, opts.budget, teamSize),
    ],
    phase: "draft",
    seasonIdx: 0,
    queue,
    cards: [],
    statKeys: [],
    extraClue: null,
    sellTurn: 1,
    sellDone: [false, false],
    swapsUsed: [0, 0],
    swapClue: null,
    windowCount: 0,
    ...(opts.daily ? { daily: opts.daily } : {}),
    ...(opts.seed !== undefined ? { seed: opts.seed >>> 0, rng: opts.seed >>> 0 } : {}),
    slotOrder: Array.from({ length: formation.length }, (_, i) => i), // shuffled below, from the game RNG
    draftedSeasons: 0,
    // Transfers/swaps every season: a window at the start of
    // seasons 2-7 in both modes.
    swapSeasons: opts.mode === "progressive" ? [1, 2, 3, 4, 5, 6] : [],
    reveal: null,
    log: [
      {
        season: opts.spanStart,
        text: `${leagueNames} · ${teamSize}-a-side · ${opts.mode === "classic" ? "Classic, whole team up front, transfers every season" : "One a season, identities sealed until full time, swaps every season"}. Span ${seasonLabel(opts.spanStart)} to ${seasonLabel(opts.spanStart + 6)}. Budget ${money(opts.budget)} each.`,
      },
    ],
    history: [],
  };
  state.slotOrder = balancedSlotOrder(formation.length, rngOf(state));
  dealCards(state);
  return state;
}

export const currentSeason = (s: GameState) => s.spanStart + Math.min(s.seasonIdx, 6);
export const valuationYear = (s: GameState) =>
  s.phase === "final" ? s.spanStart + 7 : currentSeason(s);

export function teamValue(side: Side, year: number): number {
  return side.squad.reduce((sum, signing) => {
    if (!signing) return sum;
    const p = PLAYERS.get(signing.playerId);
    return sum + (p ? (valueAt(p, year) ?? 0) : 0);
  }, 0);
}
export const netWorth = (s: GameState, sideIdx: number) => {
  const side = s.sides[sideIdx];
  return side ? side.cash + teamValue(side, valuationYear(s)) : 0;
};

function ownedIds(s: GameState): Set<string> {
  const ids = new Set<string>();
  for (const side of s.sides)
    for (const signing of side.squad) if (signing) ids.add(signing.playerId);
  return ids;
}

// ---------------------------------------------------------------- clues
const IDENTITY_KEYS = ["age", "nat", "club"];
/** Progressive mode seals harder: age bands, no club clue. */
const SEALED_IDENTITY_KEYS = ["ageBand", "nat"];
/** The metric pool: 16-24 data points per position, mixing raw
 *  season stats with derived rates (per-90s, conversion, clean-sheet
 *  rate, value trend, career mileage). Each card draws its own
 *  subset, so no two players are judged on quite the same metrics.
 *  Availability still gates by era: xG from 2014/15, Opta extras
 *  from 2006/07, minutes patchy early — a metric only appears on a
 *  card when that player actually has the data. */
const PERF_KEYS: Record<Pos, string[]> = {
  G: ["cs", "csRate", "apps", "mins", "minsPerApp", "saves", "savesPerApp", "conceded", "concededPerApp", "wins", "winRate", "yc", "cards", "valueTrend", "careerApps", "seasonsPlayed", "euApps"],
  D: ["cs", "csRate", "apps", "mins", "minsPerApp", "tackles", "interceptions", "defActions", "goals", "assists", "ga", "wins", "winRate", "yc", "cards", "valueTrend", "careerApps", "seasonsPlayed", "euApps", "euGoals"],
  M: ["goals", "assists", "ga", "g90", "a90", "xg", "xa", "xga", "xg90", "xa90", "keyPasses", "kp90", "bigChances", "bc90", "apps", "mins", "minsPerApp", "tackles", "defActions", "cs", "wins", "winRate", "yc", "valueTrend", "careerApps", "euApps", "euGoals", "euAssists"],
  F: ["goals", "g90", "goalsPerApp", "xg", "xg90", "assists", "a90", "ga", "xga", "shots", "conv", "keyPasses", "bigChances", "penGoals", "apps", "mins", "minsPerApp", "yc", "cards", "valueTrend", "careerApps", "seasonsPlayed", "euApps", "euGoals", "euAssists"],
};
/** How many metrics each player card shows (1 identity + rest). */
export const CLUES_PER_CARD = 6;
export const STAT_LABEL: Record<string, string> = {
  age: "Age",
  ageBand: "Age band",
  nat: "Nationality",
  club: "Club",
  apps: "Appearances",
  goals: "Goals",
  assists: "Assists",
  cs: "Clean sheets",
  yc: "Yellow cards",
  wins: "Team wins",
  mins: "Minutes",
  xg: "xG",
  xa: "xA",
  shots: "Shots",
  keyPasses: "Key passes",
  saves: "Saves",
  tackles: "Tackles",
  interceptions: "Interceptions",
  bigChances: "Big chances",
  penGoals: "Penalty goals",
  conceded: "Goals conceded",
  mgrLeague: "League titles",
  mgrCups: "Cup wins",
  mgrEurope: "European trophies",
  mgrWage: "Exact wages",
  rc: "Red cards",
  cards: "Cards (Y+R)",
  ga: "Goals + assists",
  g90: "Goals / 90",
  a90: "Assists / 90",
  goalsPerApp: "Goals / game",
  xga: "xG + xA",
  xg90: "xG / 90",
  xa90: "xA / 90",
  conv: "Shot conversion",
  minsPerApp: "Mins / game",
  csRate: "Clean-sheet %",
  winRate: "Win %",
  defActions: "Tkl + Int",
  kp90: "Key passes / 90",
  bc90: "Big chances / 90",
  savesPerApp: "Saves / game",
  concededPerApp: "Conc. / game",
  valueTrend: "Value trend",
  careerApps: "Career apps",
  seasonsPlayed: "Seasons",
  euApps: "Europe apps",
  euGoals: "Europe goals",
  euAssists: "Europe assists",
};

const EXTRA_INDEX: Record<string, number> = {
  xg: 11, xa: 12, shots: 13, keyPasses: 14, saves: 15, tackles: 16,
  interceptions: 17, bigChances: 18, penGoals: 19, conceded: 20,
  euApps: 21, euGoals: 22, euAssists: 23, // CL / EL / UEFA Cup / Conference League
};

export function statValue(p: PlayerRec, season: number, key: string): string {
  const row = p.s[String(season)];
  if (!row) return "—";
  switch (key) {
    case "age": return String(ageAt(p, season));
    case "ageBand": {
      const a = ageAt(p, season);
      const lo = Math.floor(a / 3) * 3;
      return `${lo}–${lo + 2}`;
    }
    case "nat": return p.c || "—";
    case "club": return row[1] || "—";
    case "apps": return String(row[2]);
    case "goals": return String(row[3]);
    case "assists": return row[4] == null ? "—" : String(row[4]);
    case "cs": return row[5] == null ? "—" : String(row[5]);
    case "yc": return row[6] == null ? "—" : String(row[6]);
    case "wins": return row[8] == null ? "—" : String(row[8]);
    case "mins": return row[9] == null ? "—" : row[9].toLocaleString("en-GB");
    case "rc": return row[7] == null ? "—" : String(row[7]);
    case "cards": return row[6] == null || row[7] == null ? "—" : String(row[6] + row[7]);
    case "ga": return row[4] == null ? "—" : String(row[3] + row[4]);
    case "goalsPerApp": return row[2] ? (row[3] / row[2]).toFixed(2) : "—";
    case "minsPerApp": return row[9] != null && row[2] ? String(Math.round(row[9] / row[2])) : "—";
    case "csRate": return row[5] != null && row[2] ? `${Math.round((row[5] / row[2]) * 100)}%` : "—";
    case "winRate": return row[8] != null && row[2] ? `${Math.round((row[8] / row[2]) * 100)}%` : "—";
    case "g90": case "a90": case "xg90": case "xa90": case "kp90": case "bc90": {
      if (row[9] == null || row[9] < 270) return "—";
      const base =
        key === "g90" ? row[3] : key === "a90" ? row[4]
        : key === "xg90" ? row[11] : key === "xa90" ? row[12]
        : key === "kp90" ? row[14] : row[18];
      if (base == null) return "—";
      return ((Number(base) / row[9]) * 90).toFixed(2);
    }
    case "xga":
      return row[11] != null && row[12] != null
        ? (Number(row[11]) + Number(row[12])).toFixed(1)
        : "—";
    case "conv":
      return row[13] != null && Number(row[13]) >= 10
        ? `${Math.round((row[3] / Number(row[13])) * 100)}%`
        : "—";
    case "defActions":
      return row[16] != null && row[17] != null
        ? String(Number(row[16]) + Number(row[17]))
        : "—";
    case "savesPerApp":
      return row[15] != null && row[2] ? (Number(row[15]) / row[2]).toFixed(1) : "—";
    case "concededPerApp":
      return row[20] != null && row[2] ? (Number(row[20]) / row[2]).toFixed(2) : "—";
    case "valueTrend": {
      const now = p.v[String(season)];
      const prev = p.v[String(season - 1)];
      if (now == null || prev == null || prev <= 0) return "—";
      const pct = Math.round(((now - prev) / prev) * 100);
      return `${pct > 0 ? "+" : ""}${pct}%`;
    }
    case "careerApps": {
      let total = 0;
      for (const [y, r] of Object.entries(p.s)) if (Number(y) <= season) total += r[2];
      return total ? String(total) : "—";
    }
    case "seasonsPlayed": {
      const n = Object.keys(p.s).filter((y) => Number(y) <= season).length;
      return n ? String(n) : "—";
    }
    default: {
      const idx = EXTRA_INDEX[key];
      if (idx == null) return "—";
      const v = row[idx];
      if (v == null) return "—";
      return key === "xg" || key === "xa" ? Number(v).toFixed(1) : String(v);
    }
  }
}

export function managerStatValue(m: Manager, spanStart: number, key: string): string {
  const prior = m.trophies.filter(([season]) => season < spanStart);
  switch (key) {
    case "mgrLeague": return String(prior.filter(([, t]) => t === "L").length);
    case "mgrCups": return String(prior.filter(([, t]) => t === "FA" || t === "LC").length);
    case "mgrEurope": return String(prior.filter(([, t]) => t === "CL" || t === "EL" || t === "EC").length);
    default: return "—";
  }
}

/** One from each price band, so every deal has a punt and a premium. */
function stratified<T>(sorted: T[], n: number, rng: Rng = Math.random): T[] {
  if (sorted.length <= n) return [...sorted];
  const out: T[] = [];
  for (let band = 0; band < n; band++) {
    const lo = Math.floor((band * sorted.length) / n);
    const hi = Math.floor(((band + 1) * sorted.length) / n);
    out.push(pick(sorted.slice(lo, Math.max(lo + 1, hi)), rng));
  }
  return out;
}

/** Deal the five sealed cards for the pick at the head of the queue. */
export function dealCards(s: GameState): void {
  const task = s.queue[0];
  s.cards = [];
  s.statKeys = [];
  s.extraClue = null;
  if (!task) return;
  const side = s.sides[task.side];
  if (!side) return;
  const season = currentSeason(s);

  if (task.slot === formationOf(s).length) {
    const taken = new Set(
      s.sides.map((x) => x.manager?.name).filter(Boolean) as string[],
    );
    let pool = managersFor(s.leagues, season).filter((m) => !taken.has(m.name));
    if (pool.length < 5) {
      // Widen the net rather than deal a short page.
      const seen = new Set(pool.map((m) => m.name));
      pool = [
        ...pool,
        ...MANAGERS.filter(
          (m) =>
            s.leagues.includes(m.league) &&
            !taken.has(m.name) &&
            !seen.has(m.name) &&
            m.from <= season + 2 &&
            season - 2 <= m.to,
        ),
      ];
    }
    // One card per person, even in mixed-league pools.
    const byName = new Map<string, Manager>();
    for (const m of pool) {
      const cur = byName.get(m.name);
      if (!cur || managerWageRate(m, s.spanStart) > managerWageRate(cur, s.spanStart)) {
        byName.set(m.name, m);
      }
    }
    pool = [...byName.values()];
    pool.sort((a, b) => managerWageRate(a, s.spanStart) - managerWageRate(b, s.spanStart));
    const chosen = stratified(pool, 5, rngOf(s));
    s.cards = shuffle(
      chosen.map((m) => ({
        kind: "manager" as const,
        managerName: m.name,
        managerLeague: m.league,
        price: round2(managerWageRate(m, s.spanStart) * s.budget),
      })),
      rngOf(s),
    );
    s.statKeys = ["club", "prior", "wage"];
    return;
  }

  const pos = formationOf(s)[task.slot] ?? "M";
  // Club-only (team pack): both sides draft from one squad, so mirror
  // signings are allowed — only your own squad blocks a repeat.
  const clubOnly = s.leagues.length === 1 && CLUB_LEAGUES.includes(s.leagues[0]!);
  const owned = clubOnly
    ? new Set(side.squad.filter(Boolean).map((x) => x!.playerId))
    : ownedIds(s);
  const slotsLeftAfter = side.squad.filter((x) => !x).length - 1;
  const cap = side.cash - 0.3 * Math.max(0, slotsLeftAfter);
  let candidates = poolFor(season, pos, s.leagues)
    .filter((p) => !owned.has(p.i))
    .map((p) => ({ p, price: valueAt(p, season) ?? 0 }))
    .filter((c) => c.price > 0 && c.price <= cap)
    .sort((a, b) => a.price - b.price);
  if (candidates.length < 5) {
    candidates = poolFor(season, pos, s.leagues)
      .filter((p) => !owned.has(p.i))
      .map((p) => ({ p, price: valueAt(p, season) ?? 0 }))
      .filter((c) => c.price > 0)
      .sort((a, b) => a.price - b.price)
      .slice(0, Math.max(5, candidates.length));
  }
  const chosen = stratified(candidates, 5, rngOf(s));
  // Affordable-page guarantee: at least one card must be buyable.
  if (chosen.length && chosen.every((c) => c.price > side.cash)) {
    const cheapest = candidates[0];
    if (cheapest && !chosen.includes(cheapest)) chosen[chosen.length - 1] = cheapest;
  }
  // Each card draws its OWN metric subset from the position pool:
  // one identity clue + five performance metrics that player has
  // data for. Different players, different metrics.
  const identityKeys = s.mode === "progressive" ? SEALED_IDENTITY_KEYS : IDENTITY_KEYS;
  s.cards = shuffle(
    chosen.map((c) => {
      const perfAvailable = PERF_KEYS[pos].filter(
        (key) => statValue(c.p, season, key) !== "—",
      );
      const clueKeys = [
        pick(identityKeys, rngOf(s)),
        ...shuffle(perfAvailable, rngOf(s)).slice(0, CLUES_PER_CARD - 1),
      ];
      return {
        kind: "player" as const,
        playerId: c.p.i,
        price: c.price,
        clueKeys,
      };
    }),
    rngOf(s),
  );
  s.statKeys = s.cards[0]?.clueKeys ?? [];
}

export const EXTRA_CLUE_COST = 0.5; // legacy flat price; see clueCost()
export type ClueCategory = "performance" | "identity";

/** Pay for one extra clue on one card, choosing the category
 *  (performance stat vs identity). Once per turn, price scaled to
 *  the budget: max(£250k, 1% of starting budget). */
export function applyBuyClue(
  s: GameState,
  cardIdx: number,
  category: ClueCategory = "performance",
): GameState {
  if (s.extraClue) return s;
  const task = s.queue[0];
  const card = s.cards[cardIdx];
  if (!task || !card) return s;
  const side = s.sides[task.side];
  const cost = clueCost(s);
  if (!side || side.cash < cost) return s;
  const season = currentSeason(s);
  let options: string[] = [];
  if (card.kind === "manager") {
    options =
      category === "identity"
        ? ["mgrLeague", "mgrCups"]
        : ["mgrEurope", ...(s.mode === "progressive" ? ["mgrWage"] : [])];
  } else if (card.playerId) {
    const raw = PLAYERS.get(card.playerId);
    if (!raw) return s;
    const packId = clubPackIn(s.leagues);
    const p = packId ? clubView(raw, season, packId) : raw;
    const pos = formationOf(s)[task.slot] ?? "M";
    const identityKeys = s.mode === "progressive" ? SEALED_IDENTITY_KEYS : IDENTITY_KEYS;
    const shown = card.clueKeys ?? s.statKeys;
    const pool = category === "identity" ? identityKeys : PERF_KEYS[pos];
    options = pool.filter(
      (key) => !shown.includes(key) && statValue(p, season, key) !== "—",
    );
    if (!options.length) {
      const other = category === "identity" ? PERF_KEYS[pos] : identityKeys;
      options = other.filter(
        (key) => !shown.includes(key) && statValue(p, season, key) !== "—",
      );
    }
  }
  if (!options.length) return s;
  const next = structuredClone(s);
  const nextSide = next.sides[task.side] as Side;
  nextSide.cash = round2(nextSide.cash - cost);
  next.extraClue = { cardIdx, key: pick(options, rngOf(next)) };
  next.log.push({
    season,
    text: `${nextSide.name} pays ${money(cost)} for an extra ${category} clue.`,
  });
  return next;
}

export function applyPick(s: GameState, cardIdx: number): GameState {
  const next = structuredClone(s);
  const task = next.queue[0];
  const card = next.cards[cardIdx];
  if (!task || !card) return s;
  const side = next.sides[task.side];
  if (!side) return s;
  const season = currentSeason(next);
  const sealed = next.mode === "progressive";

  if (card.kind === "manager" && card.managerName) {
    const m =
      MANAGERS.find((x) => x.name === card.managerName && x.league === card.managerLeague) ??
      MANAGERS.find((x) => x.name === card.managerName);
    if (!m) return s;
    side.manager = {
      name: m.name,
      club: m.club,
      league: m.league,
      wagePerYear: card.price,
      fromSeason: season,
      toSeason: null,
      wagesPaid: 0,
      bonuses: [],
      compensation: 0,
    };
    if (sealed) {
      next.log.push({
        season,
        text: `${side.name} appoints a sealed manager (${money(card.price)}/yr wages).`,
      });
    } else {
      next.reveal = {
        side: task.side,
        title: m.name,
        detail: `${m.club} · ${priorTrophies(m, next.spanStart)} major trophies before ${seasonLabel(next.spanStart)} · wages ${money(card.price)}/yr · league title bonus ${money(round2(TROPHY_BONUS.L * next.budget))}, cup bonus ${money(round2(TROPHY_BONUS.FA * next.budget))}`,
        price: card.price,
      };
      next.log.push({ season, text: `${side.name} appoints ${m.name} (${money(card.price)}/yr).` });
    }
  } else if (card.playerId) {
    const p = PLAYERS.get(card.playerId);
    if (!p) return s;
    spend(side, card.price);
    side.squad[task.slot] = {
      playerId: p.i,
      slot: task.slot,
      boughtSeason: season,
      boughtPrice: card.price,
      soldSeason: null,
      soldPrice: null,
    };
    side.pages[task.slot] = {
      season,
      statKeys: [...next.statKeys],
      leftovers: next.cards
        .filter((c, i) => i !== cardIdx && c.playerId)
        .map((c) => ({ id: c.playerId as string, availableFrom: season })),
      clueKeysById: Object.fromEntries(
        next.cards
          .filter((c) => c.playerId)
          .map((c) => [c.playerId as string, c.clueKeys ?? []]),
      ),
    };
    const posLabel = POS_LABEL[formationOf(next)[task.slot] ?? "M"];
    if (sealed) {
      next.log.push({
        season,
        text: `${side.name} signs a sealed ${posLabel.toLowerCase()} for ${money(card.price)} (${seasonLabel(season)}).`,
      });
    } else {
      const rowPack = clubPackIn(next.leagues);
      const row = (rowPack ? clubView(p, season, rowPack) : p).s[String(season)];
      next.reveal = {
        side: task.side,
        pid: p.i,
        title: p.n,
        detail: `${posLabel} · ${row?.[1] ?? ""} · age ${ageAt(p, season)} · ${p.c}${isEstimated(p, season) ? " · price is a modelled estimate" : ""}`,
        price: card.price,
      };
      next.log.push({
        season,
        text: `${side.name} signs ${p.n} for ${money(card.price)} (${seasonLabel(season)}).`,
      });
    }
  }

  next.queue = next.queue.slice(1);
  if (next.queue.length) {
    dealCards(next);
  } else {
    afterQueueEmpty(next);
  }
  return next;
}

/** Queue drained: either the season starts, or (progressive) the next
 *  position draft for this season is dealt. */
function afterQueueEmpty(s: GameState): void {
  if (s.mode === "progressive" && s.draftedSeasons <= s.seasonIdx) {
    queueSlotDraft(s);
    return;
  }
  s.phase = "season";
  enterSeason(s);
}

function queueSlotDraft(s: GameState): void {
  const counts = draftCounts(s.teamSize ?? 7);
  const startIdx = counts.slice(0, s.seasonIdx).reduce((a, b) => a + b, 0);
  const slots = s.slotOrder.slice(startIdx, startIdx + (counts[s.seasonIdx] ?? 1));
  const queue: PickTask[] = [];
  // A sacked sealed manager is replaced before the season draft.
  for (const sideIdx of [s.seasonIdx % 2, 1 - (s.seasonIdx % 2)]) {
    if (!s.sides[sideIdx]?.manager) queue.push({ side: sideIdx, slot: formationOf(s).length });
  }
  slots.forEach((slot, i) => {
    const first = (s.seasonIdx + i) % 2 === 0 ? 0 : 1;
    queue.push({ side: first, slot }, { side: 1 - first, slot });
  });
  s.queue = queue;
  s.draftedSeasons = s.seasonIdx + 1;
  s.phase = "draft";
  dealCards(s);
}

/** Wages out at the start of each season. */
function enterSeason(s: GameState): void {
  const season = currentSeason(s);
  for (const side of s.sides) {
    if (side.manager) {
      const paid = spend(side, side.manager.wagePerYear);
      side.manager.wagesPaid = round2(side.manager.wagesPaid + paid);
    }
  }
  recordHistory(s, season);
}

function recordHistory(s: GameState, season: number): void {
  const point = {
    season,
    net: [netWorth(s, 0), netWorth(s, 1)] as [number, number],
    cash: [s.sides[0].cash, s.sides[1].cash] as [number, number],
    team: [teamValue(s.sides[0], season), teamValue(s.sides[1], season)] as [number, number],
  };
  const existing = s.history.findIndex((h) => h.season === season);
  if (existing >= 0) s.history[existing] = point;
  else s.history.push(point);
}

/** End the current season: trophy bonuses in (only trophies won while
 *  the manager is yours, inside the span), then move on. Classic
 *  windows open at the start of seasons 3 and 5; progressive swap
 *  windows land at the random points drawn at kick-off. */
export function advanceSeason(s: GameState): GameState {
  const next = structuredClone(s);
  const season = currentSeason(next);
  for (const side of next.sides) {
    if (!side.manager) continue;
    const mgr = side.manager;
    const m =
      MANAGERS.find((x) => x.name === mgr.name && x.league === mgr.league) ??
      MANAGERS.find((x) => x.name === mgr.name);
    if (!m) continue;
    for (const [tSeason, type] of m.trophies) {
      if (tSeason !== season) continue;
      if (tSeason < mgr.fromSeason) continue;
      if (mgr.toSeason != null && tSeason >= mgr.toSeason) continue;
      const amount = round2(TROPHY_BONUS[type] * next.budget);
      const label = trophyLabel(type, mgr.league);
      side.cash = round2(side.cash + amount);
      mgr.bonuses.push({ season, label, amount });
      next.log.push({
        season,
        text:
          next.mode === "progressive"
            ? `${side.name}'s sealed manager banks a trophy bonus: +${money(amount)}.`
            : `${side.name}'s manager ${m.name} wins the ${label} (${seasonLabel(season)}): +${money(amount)} bonus.`,
      });
    }
  }
  next.seasonIdx += 1;
  next.reveal = null;
  if (next.seasonIdx >= 7) {
    next.phase = "final";
    recordHistory(next, next.spanStart + 7);
    return next;
  }
  if (next.mode === "classic") {
    next.phase = "window-sell";
    next.windowCount += 1;
    next.sellTurn = next.windowCount % 2 === 1 ? 1 : 0;
    next.sellDone = [false, false];
    recordHistory(next, currentSeason(next));
    next.log.push({
      season: currentSeason(next),
      text: `Transfer window opens (${seasonLabel(currentSeason(next))}) — one every season. Sell at today's value, buy sealed replacements, or hold.`,
    });
    return next;
  }
  if (next.mode === "progressive") {
    if (next.swapSeasons.includes(next.seasonIdx)) {
      next.phase = "swap";
      next.windowCount += 1;
      next.sellTurn = next.windowCount % 2 === 1 ? 1 : 0;
      next.sellDone = [false, false];
      next.swapsUsed = [0, 0];
      next.swapClue = null;
      // Inflation grant: later-season prices run hotter than the
      // starting budget, so both sides get an equal top-up.
      const grant = round2(next.budget * 0.025);
      for (const side of next.sides) side.cash = round2(side.cash + grant);
      recordHistory(next, currentSeason(next));
      next.log.push({
        season: currentSeason(next),
        text: `Swap window opens (${seasonLabel(currentSeason(next))}). Both sides bank a ${money(grant)} inflation grant. Swap ${swapCap(next) === 2 ? "up to two players" : "one player"} for leftovers from their original pages, sack the sealed manager, or hold.`,
      });
      return next;
    }
    queueSlotDraft(next);
    return next;
  }
  enterSeason(next);
  return next;
}

/** Classic window: sell selected slots (and optionally sack the
 *  manager) for one side, then draft sealed replacements. */
export function applySell(
  s: GameState,
  sideIdx: number,
  slots: number[],
  sackManager: boolean,
): GameState {
  const next = structuredClone(s);
  const side = next.sides[sideIdx];
  if (!side) return s;
  const season = currentSeason(next);
  for (const slot of slots.slice(0, salesCap(next))) {
    const signing = side.squad[slot];
    if (!signing) continue;
    const p = PLAYERS.get(signing.playerId);
    const gross = p ? (valueAt(p, season) ?? 0) : 0;
    const price = round2(gross * (1 - SALE_FEE));
    signing.soldSeason = season;
    signing.soldPrice = price;
    side.cash = round2(side.cash + price);
    side.soldHistory.push(signing);
    side.squad[slot] = null;
    side.pages[slot] = null;
    next.log.push({
      season,
      text: `${side.name} sells ${p?.n ?? "a player"} for ${money(price)} after the 5% agent fee (bought ${money(signing.boughtPrice)}, ${signedMoney(price - signing.boughtPrice)}).`,
    });
  }
  if (sackManager && side.manager) {
    const comp = spend(side, side.manager.wagePerYear);
    side.manager.compensation = comp;
    side.manager.toSeason = season;
    side.managerHistory.push(side.manager);
    next.log.push({
      season,
      text: `${side.name} sacks ${side.manager.name} (compensation ${money(comp)}).`,
    });
    side.manager = null;
  }
  next.sellDone[sideIdx] = true;
  if (next.sellDone[0] && next.sellDone[1]) {
    const queue: PickTask[] = [];
    const first = next.windowCount % 2 === 1 ? 1 : 0;
    for (let slot = 0; slot < formationOf(next).length; slot++) {
      const order = slot % 2 === 0 ? [first, 1 - first] : [1 - first, first];
      for (const sideIdx2 of order) {
        if (!next.sides[sideIdx2]?.squad[slot]) queue.push({ side: sideIdx2, slot });
      }
    }
    for (const sideIdx2 of [first, 1 - first]) {
      if (!next.sides[sideIdx2]?.manager)
        queue.push({ side: sideIdx2, slot: formationOf(next).length });
    }
    next.queue = queue;
    if (queue.length) {
      next.phase = "window-draft";
      dealCards(next);
    } else {
      next.phase = "season";
      enterSeason(next);
    }
  } else {
    next.sellTurn = 1 - sideIdx;
  }
  return next;
}

/** Progressive swap window: swap a signing for a leftover sealed
 *  card from his original page (sell at today's value less the 5%
 *  agent fee, buy the leftover at today's value), or hold
 *  (slot = null). Eleven-a-side may swap twice a season; the man
 *  swapped out sits off the page for a season. */
export function applySwap(
  s: GameState,
  sideIdx: number,
  slot: number | null,
  leftoverId: string | null,
): GameState {
  const next = structuredClone(s);
  const side = next.sides[sideIdx];
  if (!side) return s;
  const season = currentSeason(next);
  let swapped = false;
  if (slot != null && leftoverId) {
    const signing = side.squad[slot];
    const page = side.pages[slot];
    const incoming = PLAYERS.get(leftoverId);
    const entry = page?.leftovers.find((l) => l.id === leftoverId);
    if (signing && page && incoming && entry && entry.availableFrom <= season) {
      const outgoing = PLAYERS.get(signing.playerId);
      const sellPrice = round2((outgoing ? (valueAt(outgoing, season) ?? 0) : 0) * (1 - SALE_FEE));
      const buyPrice = valueAt(incoming, season) ?? 0;
      if (side.cash + sellPrice >= buyPrice) {
        signing.soldSeason = season;
        signing.soldPrice = sellPrice;
        side.soldHistory.push(signing);
        side.cash = round2(side.cash + sellPrice - buyPrice);
        side.squad[slot] = {
          playerId: incoming.i,
          slot,
          boughtSeason: season,
          boughtPrice: buyPrice,
          soldSeason: null,
          soldPrice: null,
        };
        page.leftovers = [
          ...page.leftovers.filter((l) => l.id !== leftoverId),
          { id: signing.playerId, availableFrom: season + 1 },
        ];
        swapped = true;
        next.log.push({
          season,
          text: `${side.name} swaps his sealed ${POS_LABEL[formationOf(next)[slot] ?? "M"].toLowerCase()} (sold for ${money(sellPrice)} after fees, bought the leftover for ${money(buyPrice)}).`,
        });
      }
    }
  }
  if (!swapped) {
    next.log.push({ season, text: `${side.name} holds everyone in the swap window.` });
  }
  next.swapsUsed[sideIdx] = (next.swapsUsed[sideIdx] ?? 0) + (swapped ? 1 : 0);
  next.swapClue = null;
  const maySwapAgain =
    swapped &&
    (next.swapsUsed[sideIdx] ?? 0) < swapCap(next) &&
    side.squad.some((signing, slot2) => signing && swapOptions(next, sideIdx, slot2).length > 0);
  if (maySwapAgain) {
    next.sellTurn = sideIdx;
    return next;
  }
  next.sellDone[sideIdx] = true;
  if (next.sellDone[0] && next.sellDone[1]) {
    queueSlotDraft(next);
  } else {
    next.sellTurn = 1 - sideIdx;
  }
  return next;
}

/** Sack the sealed manager in a progressive swap window.
 *  Compensation is one year's wages; a replacement is drafted
 *  sealed before the season's position draft. */
export function applySackManager(s: GameState, sideIdx: number): GameState {
  const next = structuredClone(s);
  const side = next.sides[sideIdx];
  if (!side?.manager || next.phase !== "swap") return s;
  const season = currentSeason(next);
  const comp = spend(side, side.manager.wagePerYear);
  side.manager.compensation = comp;
  side.manager.toSeason = season;
  side.managerHistory.push(side.manager);
  side.manager = null;
  next.log.push({
    season,
    text: `${side.name} sacks his sealed manager (compensation ${money(comp)}). A sealed replacement will be drafted.`,
  });
  return next;
}

/** Pay for one extra clue on a leftover card in the swap window.
 *  Once per swap turn. */
export function applyBuySwapClue(
  s: GameState,
  sideIdx: number,
  slot: number,
  playerId: string,
): GameState {
  if (s.swapClue || s.phase !== "swap" || s.sellTurn !== sideIdx) return s;
  const side = s.sides[sideIdx];
  const page = side?.pages[slot];
  const rawP = PLAYERS.get(playerId);
  const swapPack = clubPackIn(s.leagues);
  const p = rawP && page && swapPack ? clubView(rawP, page.season, swapPack) : rawP;
  const cost = clueCost(s);
  if (!side || !page || !p || side.cash < cost) return s;
  const pos = formationOf(s)[slot] ?? "M";
  const shown = page.clueKeysById?.[playerId] ?? page.statKeys;
  const options = PERF_KEYS[pos].filter(
    (key) => !shown.includes(key) && statValue(p, page.season, key) !== "—",
  );
  if (!options.length) return s;
  const next = structuredClone(s);
  const nextSide = next.sides[sideIdx] as Side;
  nextSide.cash = round2(nextSide.cash - cost);
  next.swapClue = { slot, playerId, key: pick(options, rngOf(next)) };
  next.log.push({
    season: currentSeason(next),
    text: `${nextSide.name} pays ${money(cost)} for an extra clue on a leftover card.`,
  });
  return next;
}

/** Leftover cards available to swap to for a slot, priced today. */
export function swapOptions(
  s: GameState,
  sideIdx: number,
  slot: number,
): { playerId: string; price: number }[] {
  const side = s.sides[sideIdx];
  const page = side?.pages[slot];
  if (!side || !page) return [];
  const owned = ownedIds(s);
  const season = currentSeason(s);
  return page.leftovers
    .filter((l) => l.availableFrom <= season && !owned.has(l.id))
    .map((l) => {
      const p = PLAYERS.get(l.id);
      return { playerId: l.id, price: p ? (valueAt(p, season) ?? 0) : 0 };
    })
    .filter((o) => o.price > 0);
}

// ---------------------------------------------------------------- CPU
function clueQuality(p: PlayerRec, season: number, keys: string[]): number {
  let quality = 0;
  for (const key of keys) {
    const raw = statValue(p, season, key);
    const num = Number(raw.replace(/[^0-9.]/g, ""));
    if (Number.isNaN(num)) continue;
    switch (key) {
      case "age": quality += Math.max(0, 30 - num) * 1.6; break;
      case "goals": case "assists": quality += num * 2.2; break;
      case "xg": case "xa": quality += num * 2.0; break;
      case "cs": quality += num * 1.4; break;
      case "apps": case "wins": quality += num * 0.5; break;
      case "mins": quality += num / 220; break;
      case "shots": quality += num * 0.08; break;
      case "keyPasses": quality += num * 0.35; break;
      case "bigChances": quality += num * 0.8; break;
      case "saves": quality += num * 0.25; break;
      case "tackles": quality += num * 0.18; break;
      case "interceptions": quality += num * 0.3; break;
      case "penGoals": quality += num * 1.0; break;
      case "euApps": quality += num * 0.45; break;
      case "euGoals": case "euAssists": quality += num * 2.0; break;
      case "conceded": quality -= num * 0.15; break;
      case "yc": case "cards": quality -= num * 0.4; break;
      case "ga": quality += num * 1.6; break;
      case "g90": quality += num * 26; break;
      case "a90": quality += num * 22; break;
      case "goalsPerApp": quality += num * 24; break;
      case "xga": quality += num * 1.4; break;
      case "xg90": quality += num * 24; break;
      case "xa90": quality += num * 20; break;
      case "conv": quality += num * 0.35; break;
      case "minsPerApp": quality += num * 0.06; break;
      case "csRate": quality += num * 0.28; break;
      case "winRate": quality += num * 0.22; break;
      case "defActions": quality += num * 0.16; break;
      case "kp90": quality += num * 7; break;
      case "bc90": quality += num * 14; break;
      case "savesPerApp": quality += num * 3.2; break;
      case "concededPerApp": quality -= num * 5; break;
      case "valueTrend": quality += num * 0.22; break;
      case "careerApps": quality += Math.min(18, num * 0.05); break;
      case "seasonsPlayed": quality += Math.min(10, num * 0.9); break;
      default: break;
    }
  }
  // Normalise so cards showing more metrics don't win by volume.
  return quality / Math.sqrt(Math.max(1, keys.length) / 3);
}

/** Age the CPU is allowed to use: exact age, or the midpoint of a sealed band. */
function visibleAge(p: PlayerRec, season: number, keys: string[]): number | null {
  if (keys.includes("age")) return ageAt(p, season);
  if (keys.includes("ageBand")) {
    const lo = Math.floor(ageAt(p, season) / 3) * 3;
    return lo + 1;
  }
  return null;
}

/** CPU judges only what a human sees: the clues and the price. */
export function cpuPickIndex(s: GameState): number {
  const task = s.queue[0];
  if (!task) return 0;
  const season = currentSeason(s);
  let best = 0;
  let bestScore = -Infinity;
  s.cards.forEach((card, idx) => {
    let score: number;
    if (card.kind === "manager") {
      const m =
        MANAGERS.find((x) => x.name === card.managerName && x.league === card.managerLeague) ??
        MANAGERS.find((x) => x.name === card.managerName);
      const prior = m ? priorTrophies(m, s.spanStart) : 0;
      // Value for money, but a cheap zero-trophy punt is a real
      // option now wages price reputation properly.
      score = (prior + 1.6) / Math.pow(Math.max(0.2, card.price), 0.7);
    } else {
      const p = card.playerId ? PLAYERS.get(card.playerId) : undefined;
      if (!p) return;
      const keys = [...(card.clueKeys ?? s.statKeys)];
      if (s.extraClue && s.extraClue.cardIdx === idx) keys.push(s.extraClue.key);
      const quality = clueQuality(p, season, keys);
      // Sealed one-a-season cards hide more, so price and runway matter more.
      const priceExp = s.mode === "progressive" ? 0.70 : 0.62;
      score = (quality + 8) / Math.pow(Math.max(0.4, card.price), priceExp);
      // Budget-aware: don't blow the kitty early with slots to fill.
      const side = s.sides[task.side] as Side;
      const slotsLeft = side.squad.filter((x) => !x).length;
      if (slotsLeft > 2 && card.price > side.cash * 0.38) score *= 0.72;
      // Horizon-aware: late in the span, resale runway is short.
      const seasonsLeft = 7 - s.seasonIdx;
      if (seasonsLeft <= 2 && card.price > s.budget * 0.16) score *= 0.8;
      // Early in the span a cheap card still has time to grow into its price.
      if (seasonsLeft >= 4 && card.price < s.budget * 0.045) score *= 1.07;
      // Age is only used when the card (or a bought clue) actually shows it.
      const shownAge = visibleAge(p, season, keys);
      if (shownAge != null) {
        if (shownAge <= 22 && seasonsLeft >= 4) score *= s.mode === "progressive" ? 1.28 : 1.16;
        else if (shownAge <= 25 && seasonsLeft >= 3) score *= s.mode === "progressive" ? 1.16 : 1.08;
        else if (shownAge >= 32) score *= 0.76;
        else if (shownAge >= 30 && seasonsLeft >= 3) score *= 0.86;
      }
    }
    score *= 0.92 + rngOf(s)() * 0.16; // a little human fallibility
    if (score > bestScore) {
      bestScore = score;
      best = idx;
    }
  });
  return best;
}

/** The CPU sometimes pays for an extra clue too. */
export function cpuMaybeBuyClue(s: GameState): GameState {
  const task = s.queue[0];
  if (!task || s.extraClue) return s;
  const side = s.sides[task.side];
  if (!side || side.cash < s.budget * 0.08) return s;
  // Sealed mode hides names, so the CPU more often pays to see an age band.
  if (s.mode === "progressive") {
    if (rngOf(s)() > 0.62) return s;
    return applyBuyClue(s, cpuPickIndex(s), rngOf(s)() < 0.7 ? "identity" : "performance");
  }
  if (rngOf(s)() > 0.35) return s;
  return applyBuyClue(s, cpuPickIndex(s), rngOf(s)() < 0.6 ? "performance" : "identity");
}

/** CPU sacks an expensive manager who has banked nothing. */
export function cpuSackDecision(s: GameState, sideIdx: number): boolean {
  const side = s.sides[sideIdx];
  if (!side?.manager) return false;
  if (s.seasonIdx < 2) return false;
  const bonuses = side.manager.bonuses.reduce((a, b) => a + b.amount, 0);
  return bonuses === 0 && side.manager.wagePerYear > s.budget * 0.02;
}

export function cpuSellDecision(
  s: GameState,
  sideIdx: number,
): { slots: number[]; sack: boolean } {
  const side = s.sides[sideIdx];
  if (!side) return { slots: [], sack: false };
  const season = currentSeason(s);
  const slots: number[] = [];
  side.squad.forEach((signing, slot) => {
    if (!signing) return;
    const p = PLAYERS.get(signing.playerId);
    if (!p) return;
    const now = valueAt(p, season) ?? 0;
    const age = ageAt(p, season);
    const dropped = now < signing.boughtPrice * 0.62;
    const ageingWinner = age >= 31 && now > s.budget * 0.05;
    const ageing = age >= 33 && now > s.budget * 0.03;
    if (dropped || ageing || ageingWinner) slots.push(slot);
  });
  return { slots: slots.slice(0, salesCap(s)), sack: cpuSackDecision(s, sideIdx) };
}

export function cpuSwapDecision(
  s: GameState,
  sideIdx: number,
): { slot: number | null; leftoverId: string | null } {
  const side = s.sides[sideIdx];
  if (!side) return { slot: null, leftoverId: null };
  const season = currentSeason(s);
  const holder: { best: { slot: number; leftoverId: string; gain: number } | null } = {
    best: null,
  };
  side.squad.forEach((signing, slot) => {
    if (!signing) return;
    const p = PLAYERS.get(signing.playerId);
    const page = side.pages[slot];
    if (!p || !page) return;
    const now = valueAt(p, season) ?? 0;
    const dropped = now < signing.boughtPrice * 0.68;
    const ageing = ageAt(p, season) >= 32 && now > s.budget * 0.03;
    if (!dropped && !ageing) return;
    for (const option of swapOptions(s, sideIdx, slot)) {
      if (side.cash + now * (1 - SALE_FEE) < option.price) continue;
      const incoming = PLAYERS.get(option.playerId);
      if (!incoming) continue;
      const quality = clueQuality(
        incoming,
        page.season,
        page.clueKeysById?.[option.playerId] ?? page.statKeys,
      );
      const gain = quality / Math.sqrt(Math.max(0.4, option.price));
      if (!holder.best || gain > holder.best.gain) {
        holder.best = { slot, leftoverId: option.playerId, gain };
      }
    }
  });
  return holder.best
    ? { slot: holder.best.slot, leftoverId: holder.best.leftoverId }
    : { slot: null, leftoverId: null };
}

export interface FinalSide {
  cash: number;
  team: number;
  total: number;
  profit: number;
  playerPL: number;
  managerPL: number;
}
export function finalSide(s: GameState, sideIdx: number): FinalSide {
  const side = s.sides[sideIdx] as Side;
  const team = teamValue(side, s.spanStart + 7);
  const total = side.cash + team;
  let playerPL = 0;
  for (const signing of side.soldHistory)
    playerPL += (signing.soldPrice ?? 0) - signing.boughtPrice;
  for (const signing of side.squad) {
    if (!signing) continue;
    const p = PLAYERS.get(signing.playerId);
    playerPL += (p ? (valueAt(p, s.spanStart + 7) ?? 0) : 0) - signing.boughtPrice;
  }
  let managerPL = 0;
  for (const m of [...side.managerHistory, ...(side.manager ? [side.manager] : [])]) {
    managerPL +=
      m.bonuses.reduce((a, b) => a + b.amount, 0) - m.wagesPaid - m.compensation;
  }
  return {
    cash: side.cash,
    team,
    total,
    profit: total - s.budget,
    playerPL: round2(playerPL),
    managerPL: round2(managerPL),
  };
}

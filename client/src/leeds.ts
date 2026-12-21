// Leeds United dedicated section — data side.
//
// Mason (2026-12-21): a section where he just selects Leeds, then selects
// by year; as many Leeds players as can be found from 1995 onwards.
// This module is the typed pool + season manifest over the Leeds
// supplement (PR #39: 384 players, 851 player-seasons, 1995/96–2025/26,
// bySeason index sorted by league apps). The supplement JSON is copied
// to client/src/data/ so it lazy-loads as its own chunk like profiles;
// docs/data/leeds-supplement.json in PR #39 remains the provenance copy
// and docs/LEEDS-DATA.md documents sources/licences/gaps. Keep the two
// JSON copies in step (scripts/leeds_section_rig.ts checks counts).
//
// Surfaces consume this, they do not re-derive Leeds squads:
//  - Duel / One-a-Season: leedsDuelPool(year, pos) + leedsSpanStarts()
//  - Guess Who: leedsGuessWhoIds(year?) (in-pool ids only — rounds need
//    a PlayerRec; supplement-only fringe stays browsable, not guessable)
//  - Long Haul manager: leedsManagerStart(year) (club + league + squad)
// Design (wheel/section layout) is Gamer's; engine hooks (club-filtered
// dealing) are Claude's — see docs/LEEDS-SECTION.md.
import { allPlayers, FORMATIONS, seasonLabel, type PlayerRec, type Pos, type TeamSize } from "./game";

export type LeedsLeague = "PL" | "CH" | "L1";

export interface LeedsSeasonRow {
  pos: Pos;
  apps: number;
  goals: number | null;
  assists: number | null;
  yellow: number | null;
  red: number | null;
  minutes: number | null;
  cleanSheets: number | null;
  /** £m on the game's value series; null = not sourced, never invented. */
  valueM: number | null;
  source: string;
}
export interface LeedsPlayer {
  id: string;
  name: string;
  nationality: string | null;
  dob: string | null;
  pos: Pos;
  subPos: string | null;
  inGamePool: boolean;
  seasons: Record<string, LeedsSeasonRow>;
}
interface LeedsSupplement {
  meta: Record<string, unknown>;
  bySeason: Record<string, { league: LeedsLeague; count: number; playerIds: string[] }>;
  players: Record<string, Omit<LeedsPlayer, "id">>;
}

let DATA: LeedsSupplement | null = null;
let pending: Promise<void> | null = null;
export const leedsReady = () => DATA !== null;

/** Lazy-load the Leeds supplement chunk (201 KB raw, own chunk). */
export function loadLeeds(): Promise<void> {
  if (DATA) return Promise.resolve();
  pending ??= import("./data/leeds-supplement.json")
    .then((m) => { DATA = m.default as unknown as LeedsSupplement; })
    .catch((e) => { pending = null; throw e; });
  return pending;
}
function data(): LeedsSupplement {
  if (!DATA) throw new Error("Leeds supplement not loaded — await loadLeeds() first");
  return DATA;
}

/** Selection state for select-Leeds-then-year (wheel/list agnostic). */
export interface LeedsSelection { club: "Leeds United"; year: number }
export const leedsSelection = (year: number): LeedsSelection => ({ club: "Leeds United", year });

export interface LeedsSeasonManifest {
  year: number;
  label: string;               // "1995/96"
  league: LeedsLeague;
  count: number;               // squad size in supplement
  byPos: Record<Pos, number>;
  priced: number;              // rows with a sourced valueM
  inPool: number;              // rows whose id exists in the game pool
  /** Enough depth at every position to deal a full side that year. */
  duelViable: Record<TeamSize, boolean>;
  /** Long Haul takeover years run 2000/01–2024/25. */
  managerStart: boolean;
}

const POSITIONS: Pos[] = ["G", "D", "M", "F"];
function manifestFor(year: number): LeedsSeasonManifest | null {
  const s = data().bySeason[String(year)];
  if (!s) return null;
  const byPos: Record<Pos, number> = { G: 0, D: 0, M: 0, F: 0 };
  let priced = 0, inPool = 0;
  for (const id of s.playerIds) {
    const p = data().players[id];
    const row = p?.seasons[String(year)];
    if (!p || !row) continue;
    byPos[row.pos]++;
    if (row.valueM != null) priced++;
    if (p.inGamePool) inPool++;
  }
  const viable = (size: TeamSize) =>
    POSITIONS.every((pos) => byPos[pos] >= FORMATIONS[size].filter((f) => f === pos).length);
  return {
    year, label: seasonLabel(year), league: s.league, count: s.count,
    byPos, priced, inPool,
    duelViable: { 7: viable(7), 11: viable(11) },
    managerStart: year >= 2000 && year <= 2024,
  };
}

/** Every Leeds season 1995/96–2025/26, oldest first — the year picker. */
export function leedsSeasons(): LeedsSeasonManifest[] {
  return Object.keys(data().bySeason).map(Number).sort((a, b) => a - b)
    .map(manifestFor).filter((m): m is LeedsSeasonManifest => m !== null);
}
export const leedsSeason = (year: number) => manifestFor(year);
export const leedsYears = () => leedsSeasons().map((m) => m.year);

/** Squad for a year, supplement order (league apps desc). */
export function leedsSquad(year: number): (LeedsPlayer & { row: LeedsSeasonRow })[] {
  const s = data().bySeason[String(year)];
  if (!s) return [];
  const out: (LeedsPlayer & { row: LeedsSeasonRow })[] = [];
  for (const id of s.playerIds) {
    const p = data().players[id];
    const row = p?.seasons[String(year)];
    if (p && row) out.push({ id, ...p, row });
  }
  return out;
}
export const leedsPlayer = (id: string): LeedsPlayer | undefined => {
  const p = data().players[id];
  return p ? { id, ...p } : undefined;
};
export const leedsPlayerCount = () => Object.keys(data().players).length;

/** Join to the game pool record (xG/rating/clues) when the id exists.
 *  Call after loadExtraLeagues() for Championship/League One ids. */
let poolIndex: Map<string, PlayerRec> | null = null;
let poolIndexSize = -1;
export function leedsPoolRec(id: string): PlayerRec | undefined {
  const all = allPlayers();
  if (!poolIndex || poolIndexSize !== all.length) {
    poolIndex = new Map(all.map((p) => [p.i, p]));
    poolIndexSize = all.length;
  }
  return poolIndex.get(id);
}

/** Duel/One-a-Season pool: Leeds players at a position in a year.
 *  Supplement-only players are included with their supplement row;
 *  dealing/pricing them is Claude's engine hook (valueM fallback). */
export function leedsDuelPool(year: number, pos?: Pos) {
  return leedsSquad(year).filter((p) => !pos || p.row.pos === pos);
}

/** Seven-season span starts where every year can field the formation
 *  from Leeds alone — the Leeds-only duel validity check, mirroring
 *  validSpanStarts() depth rules for a single club. */
export function leedsSpanStarts(teamSize: TeamSize = 7): number[] {
  const seasons = leedsSeasons();
  const byYear = new Map(seasons.map((m) => [m.year, m]));
  return seasons.map((m) => m.year).filter((start) => {
    for (let y = start; y < start + 7; y++) {
      if (!byYear.get(y)?.duelViable[teamSize]) return false;
    }
    return true;
  });
}

/** Guess Who candidates: in-pool Leeds ids, optionally one year only.
 *  Rounds build from PlayerRec, so supplement-only ids are excluded. */
export function leedsGuessWhoIds(year?: number): string[] {
  const ids = year != null
    ? leedsSquad(year).filter((p) => p.inGamePool).map((p) => p.id)
    : Object.entries(data().players).filter(([, p]) => p.inGamePool).map(([id]) => id);
  return [...new Set(ids)].sort();
}

/** Long Haul takeover descriptor for a Leeds start year. */
export function leedsManagerStart(year: number) {
  const m = manifestFor(year);
  if (!m || !m.managerStart) return null;
  return {
    club: "Leeds United" as const,
    year, label: m.label, league: m.league,
    squadIds: leedsSquad(year).map((p) => p.id),
    inPoolIds: leedsGuessWhoIds(year),
  };
}

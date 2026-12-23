// Real season numbers for a Draft Cup card. Nothing here is estimated or
// invented: a stat is listed only when the dataset actually holds it.
import { PLAYERS, type League, type PlayerRec, type SeasonRow } from "./game";
import type { Card, Pos } from "./draftcup";

export interface RevealStat {
  key: string;
  label: string;
  value: string;
}

const CORE: { key: string; label: string; idx: number; digits?: number }[] = [
  { key: "apps", label: "Apps", idx: 2 },
  { key: "goals", label: "Goals", idx: 3 },
  { key: "assists", label: "Assists", idx: 4 },
  { key: "cs", label: "Clean sheets", idx: 5 },
  { key: "mins", label: "Minutes", idx: 9 },
  { key: "shots", label: "Shots", idx: 13 },
  { key: "keyPasses", label: "Key passes", idx: 14 },
  { key: "saves", label: "Saves", idx: 15 },
  { key: "tackles", label: "Tackles", idx: 16 },
  { key: "interceptions", label: "Interceptions", idx: 17 },
  { key: "xg", label: "xG", idx: 11, digits: 1 },
  { key: "xa", label: "xA", idx: 12, digits: 1 },
  { key: "bigChances", label: "Big chances", idx: 18 },
  { key: "penGoals", label: "Penalties", idx: 19 },
  { key: "conceded", label: "Conceded", idx: 20 },
  { key: "yc", label: "Yellows", idx: 6 },
  { key: "rc", label: "Reds", idx: 7 },
  { key: "wins", label: "Team wins", idx: 8 },
  { key: "euApps", label: "Europe apps", idx: 21 },
  { key: "euGoals", label: "Europe goals", idx: 22 },
  { key: "euAssists", label: "Europe assists", idx: 23 },
];

const ORDER: Record<Pos, string[]> = {
  G: ["saves", "cs", "conceded", "apps", "mins", "wins", "yc", "rc", "euApps"],
  D: ["tackles", "interceptions", "cs", "apps", "mins", "goals", "assists", "yc", "rc", "wins"],
  M: ["keyPasses", "assists", "tackles", "goals", "apps", "mins", "interceptions", "shots", "xa", "xg"],
  F: ["goals", "shots", "assists", "xg", "apps", "mins", "keyPasses", "bigChances", "penGoals", "xa"],
};

function rowFor(card: Card): { player: PlayerRec; row: SeasonRow } | null {
  const player = PLAYERS.get(card.pid);
  if (!player) return null;
  const season = String(card.season);
  const main = player.s[season];
  if (main && main[1] === card.club && main[10] === card.league) return { player, row: main };
  const pack = player.clubRows?.[card.league as League]?.[season];
  if (pack) return { player, row: pack };
  if (main) return { player, row: main };
  return null;
}

function format(raw: number, digits?: number): string {
  if (digits != null) return Number(raw).toFixed(digits);
  return Number.isInteger(raw) ? String(raw) : String(raw);
}

/** Season stats that exist on this card. Missing fields are omitted. */
export function cardRevealStats(card: Card): RevealStat[] {
  const hit = rowFor(card);
  if (!hit) return [];
  const found = new Map<string, RevealStat>();
  for (const spec of CORE) {
    const raw = hit.row[spec.idx];
    if (typeof raw !== "number" || !Number.isFinite(raw)) continue;
    const value = spec.key === "mins" ? raw.toLocaleString("en-GB") : format(raw, spec.digits);
    found.set(spec.key, { key: spec.key, label: spec.label, value });
  }
  const ordered: RevealStat[] = [];
  const seen = new Set<string>();
  for (const key of ORDER[card.pos]) {
    const stat = found.get(key);
    if (!stat) continue;
    ordered.push(stat);
    seen.add(key);
  }
  for (const spec of CORE) {
    if (seen.has(spec.key)) continue;
    const stat = found.get(spec.key);
    if (stat) ordered.push(stat);
  }
  return ordered;
}

// Local crest lookup. Files live in client/public so GitHub Pages serves
// them from the same origin. Clubs outside the top four have no entry.
import raw from "./data/club-meta.json";

export interface ClubMeta {
  slug: string;
  name: string;
  league: string;
  city: string;
  stadium: string;
  nickname: string;
  primary: string;
  secondary: string;
  founded: number | null;
  honours: string;
  span: string;
  file: string;
}

interface LeagueMeta { id: string; name: string; file: string }

const data = raw as {
  leagues: Record<string, LeagueMeta>;
  clubs: Record<string, ClubMeta>;
  alias: Record<string, string>;
};

/** Same folding as scripts/fetch_top4_crests.py so aliases match. */
export function normClub(s: string): string {
  return s.normalize("NFKD").replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const byNorm = new Map<string, ClubMeta>();
for (const [key, slug] of Object.entries(data.alias)) {
  const club = data.clubs[slug];
  if (club?.file) byNorm.set(key, club);
}

/** A broadcast-short city. Wikidata often returns a London borough or a long municipal name. */
export function shortCity(city: string): string {
  const c = city.trim();
  if (!c) return "";
  if (/london/i.test(c)) return "London";
  if (/hull/i.test(c)) return "Hull";
  if (/^newcastle\b/i.test(c)) return "Newcastle";
  if (/compostela/i.test(c)) return "Compostela";
  if (/tenerife/i.test(c)) return "Tenerife";
  return c.split(/ (?:upon|an der|im|de la|de) /i)[0] || c;
}

export function clubMeta(name: string): ClubMeta | undefined {
  if (!name) return undefined;
  return byNorm.get(normClub(name));
}

function asset(folder: string, file: string): string {
  const base = import.meta.env?.BASE_URL ?? "./";
  return `${base}${folder}/${file}`;
}

/** Bundled crest URL, or null when this club keeps the generated shield. */
export function crestSrc(name: string): string | null {
  const club = clubMeta(name);
  return club?.file ? asset("crests", club.file) : null;
}

const leagueByName = new Map<string, LeagueMeta>();
for (const league of Object.values(data.leagues)) {
  leagueByName.set(league.id.toLowerCase(), league);
  leagueByName.set(normClub(league.name), league);
}

/** Bundled league badge for PL, La Liga, Bundesliga or Serie A. */
export function leagueFile(idOrName: string): string | null {
  if (!idOrName) return null;
  const hit = data.leagues[idOrName]
    ?? leagueByName.get(idOrName.toLowerCase())
    ?? leagueByName.get(normClub(idOrName));
  return hit?.file ? asset("leagues", hit.file) : null;
}

export const CREST_COUNTS = {
  clubs: Object.values(data.clubs).filter((c) => c.file).length,
  leagues: Object.values(data.leagues).filter((l) => l.file).length,
};

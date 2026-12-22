// Local crest lookup. Files live in client/public so GitHub Pages serves
// them from the same origin. Clubs outside the top four have no entry.
import raw from "./data/club-meta.json";
import { midBadgeForClubName, midLeagueBadges } from "./data/club-badges-mid";
import { badgeForTopLeagueClub, topLeagueBadges } from "./data/club-badges-top-leagues";
import { smallLeagueBadgeForClubName, smallLeagueBadges } from "./data/club-badges-small-leagues";
import { TEAM_PACKS, teamPackFor } from "./team-packs";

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
  return folder ? `${base}${folder}/${file}` : `${base}${file}`;
}

// Dataset spellings that the packs do not know. Folded with normClub.
const EXTRA_ALIAS: Record<string, string> = {
  "ajax amsterdam": "art/badges/nl/ajax.svg",
  "feyenoord rotterdam": "art/badges/nl/feyenoord.svg",
  "twente enschede": "art/badges/nl/fc-twente.svg",
  "fc toulouse": "art/badges/fr/toulouse.svg",
  "rc strasbourg alsace": "art/badges/fr/strasbourg.svg",
  "stade brestois 29": "art/badges/fr/brest.svg",
  "stade reims": "art/badges/fr/reims.svg",
};

// Last resort: a name that is the start of exactly one badge slug ("Plymouth" is plymouth-argyle).
let slugIndex: { slug: string; path: string }[] | null = null;
function byUniquePrefix(name: string): string | null {
  const n = normClub(name).replace(/ /g, "-");
  if (n.length < 5) return null;
  if (!slugIndex) {
    slugIndex = [
      ...midLeagueBadges.map((b) => ({ slug: b.slug, path: b.badge })),
      ...(["be", "gr", "l1", "l2", "ek"] as const).flatMap((c) => smallLeagueBadges(c).map((b) => ({ slug: b.slug, path: b.badge }))),
      ...topLeagueBadges.filter((b) => b.kind === "club").map((b) => ({ slug: b.slug, path: b.badge })),
    ];
  }
  const hits = slugIndex.filter((x) => x.slug.startsWith(n + "-"));
  const paths = new Set(hits.map((h) => h.path));
  return paths.size === 1 ? [...paths][0]! : null;
}

/** Bundled crest URL, or null when this club keeps the generated shield.
 * Order: the top-four crests, then Muse's packs (Ligue 1 and the other top flights, Championship to
 * Turkey, Belgium to Poland and the lower English leagues), then a unique-prefix match. Files are
 * fetched one at a time by the <img> that shows them, never preloaded. */
export function crestSrc(name: string): string | null {
  const club = clubMeta(name);
  if (club?.file) return asset("crests", club.file);
  if (!name) return null;
  const extra = EXTRA_ALIAS[normClub(name)];
  if (extra) return asset("", extra);
  const top = badgeForTopLeagueClub(name);
  if (top?.badge) return asset("", top.badge);
  const mid = midBadgeForClubName(name);
  if (mid?.badge) return asset("", mid.badge);
  const small = smallLeagueBadgeForClubName(name);
  if (small?.badge) return asset("", small.badge);
  const prefix = byUniquePrefix(name);
  return prefix ? asset("", prefix) : null;
}

const leagueByName = new Map<string, LeagueMeta>();
for (const league of Object.values(data.leagues)) {
  leagueByName.set(league.id.toLowerCase(), league);
  leagueByName.set(normClub(league.name), league);
}

/** Bundled league badge for PL, La Liga, Bundesliga or Serie A. */
export function leagueFile(idOrName: string): string | null {
  if (!idOrName) return null;
  // Team pack: the club badge is the league badge.
  const pack = teamPackFor(idOrName) ?? TEAM_PACKS.find((t) => normClub(t.club) === normClub(idOrName));
  if (pack) return asset("", pack.badge);
  const hit = data.leagues[idOrName]
    ?? leagueByName.get(idOrName.toLowerCase())
    ?? leagueByName.get(normClub(idOrName));
  return hit?.file ? asset("leagues", hit.file) : null;
}

export const CREST_COUNTS = {
  clubs: Object.values(data.clubs).filter((c) => c.file).length,
  leagues: Object.values(data.leagues).filter((l) => l.file).length,
};

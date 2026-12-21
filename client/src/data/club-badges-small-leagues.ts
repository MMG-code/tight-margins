// Real club badges: Belgian Pro League, Greek Super League, EFL League One,
// EFL League Two and Polish Ekstraklasa (2025/26 members), plus league logos.
// Mason 2026-12-21: Tight Margins is not for sale, personal play only, real
// badges/imagery approved. Companion to the Premier League pack
// (club-badges.ts, separate PR); same shape, separate manifest so the packs
// merge in any order.
//
// Assets live in client/public/art/badges/{be,gr,l1,l2,ek}/*.svg and
// client/public/art/badges/leagues/*.svg. They are NOT imported/bundled:
// reference them by URL so the browser lazy-loads only the badges for the
// league/club on screen (loading="lazy" + decoding="async"). Never preload
// a whole pack. Full manifest with a source URL per asset:
// club-badges-small-leagues.json. Placement/design is Gamer's lane — see
// docs/BADGES-SMALL-LEAGUES.md for the asks.
//
// Format: SVG where the source crest is a reasonably sized SVG; PNG-only
// crests and oversized SVGs are small WebP (256–384px) wrapped in an SVG
// file, so every badge is one lazy text asset with the same URL shape.
//
// Rights: club badges/crests and league logos are trademarks (and copyright
// works) of the clubs/leagues. Fine for this personal, non-commercial game
// as Mason directed; they would gate any future commercial or paid-DLC
// release (replace or license then — Mason's call at that point).

import manifest from "./club-badges-small-leagues.json";

export interface SmallLeagueBadge {
  club: string;
  slug: string;
  /** BE | GR | L1 | L2 | EK */
  league: string;
  leagueName: string;
  /** Path under client/public, e.g. "art/badges/be/anderlecht.svg". */
  badge: string;
  era: string;
  sourcePage: string;
  sourceFile: string;
  originalUrl: string;
  originalBytes: number;
  bytes: number;
  /** "svg" or "webp-in-svg" (small WebP wrapped in an SVG file). */
  format: string;
  rights: string;
  optimisation?: string;
  width?: number;
  height?: number;
}

export type SmallLeagueCode = "be" | "gr" | "l1" | "l2" | "ek";

const leagues = manifest.leagues as Record<
  SmallLeagueCode,
  { name: string; season: string; clubs: SmallLeagueBadge[] }
>;

/** Badges for one league pack (2025/26 members). Load lazily per pack. */
export function smallLeagueBadges(code: SmallLeagueCode): SmallLeagueBadge[] {
  return leagues[code]?.clubs ?? [];
}

export const belgianProLeagueBadges = smallLeagueBadges("be");
export const greekSuperLeagueBadges = smallLeagueBadges("gr");
export const leagueOneBadges = smallLeagueBadges("l1");
export const leagueTwoBadges = smallLeagueBadges("l2");
export const ekstraklasaBadges = smallLeagueBadges("ek");

/** League logos: art/badges/leagues/{be,gr,l1,l2,ek}.svg */
export const smallLeagueLogos: SmallLeagueBadge[] =
  manifest.leagueLogos as SmallLeagueBadge[];

const all: SmallLeagueBadge[] = [
  ...belgianProLeagueBadges,
  ...greekSuperLeagueBadges,
  ...leagueOneBadges,
  ...leagueTwoBadges,
  ...ekstraklasaBadges,
];

const bySlug = new Map(all.map((b) => [b.slug, b]));

// Dataset names that differ from the manifest club name.
const ALIASES: Record<string, string> = {
  "union sg": "union-saint-gilloise",
  "royale union saint-gilloise": "union-saint-gilloise",
  "standard liege": "standard-liege",
  "oh leuven": "oh-leuven",
  "oud-heverlee leuven": "oh-leuven",
  aek: "aek-athens",
  aris: "aris-thessaloniki",
  ofi: "ofi-crete",
  ael: "ael",
  "ael larissa": "ael",
  "mk dons": "milton-keynes-dons",
  "milton keynes dons": "milton-keynes-dons",
  "legia warsaw": "legia-warsaw",
  "legia warszawa": "legia-warsaw",
  "lech poznan": "lech-poznan",
  "gornik zabrze": "gornik-zabrze",
  "wisla plock": "wisla-plock",
  "zaglebie lubin": "zaglebie-lubin",
  "rakow czestochowa": "rakow-czestochowa",
  "widzew lodz": "widzew-lodz",
  "jagiellonia bialystok": "jagiellonia-bialystok",
  "lechia gdansk": "lechia-gdansk",
  "pogon szczecin": "pogon-szczecin",
  "bruk-bet termalica": "bruk-bet-termalica-nieciecza",
  termalica: "bruk-bet-termalica-nieciecza",
};

function normalise(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function smallLeagueBadge(slug: string): SmallLeagueBadge | undefined {
  return bySlug.get(slug);
}

/** Look a badge up by the club names used in the player/career datasets. */
export function smallLeagueBadgeForClubName(
  name: string,
): SmallLeagueBadge | undefined {
  const key = normalise(name);
  const slug = ALIASES[key] ?? key.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return bySlug.get(slug);
}

/** URL for a public/ asset path from the manifest, honouring the Vite base. */
export function smallLeagueBadgeUrl(publicPath: string): string {
  return `${import.meta.env.BASE_URL}${publicPath.replace(/^\//, "")}`;
}

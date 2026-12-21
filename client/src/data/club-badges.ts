// Real Premier League club badges + Leeds United imagery (data lane, Muse).
// Mason 2026-12-21: Tight Margins is not for sale, just for him to play when
// bored, and he wants it to look nice — real badges and imagery, Premier
// League especially, Leeds United very especially.
//
// Assets live in client/public/art/badges/pl/*.svg and
// client/public/art/leeds/*.webp. They are NOT imported/bundled: reference
// them by URL so the browser lazy-loads only the badges/photos actually on
// screen (use loading="lazy" + decoding="async" on the <img>).
// Full manifest with a source URL per asset: club-badges.json.
// Placement/design is Gamer's lane — see docs/BADGES.md for the asks.
//
// Rights: club badges/crests are club trademarks (and copyright works).
// Fine for this personal, non-commercial game as Mason directed; they would
// gate any future commercial or paid-DLC release (Mason's call then).

import manifest from "./club-badges.json";

export interface ClubBadge {
  club: string;
  slug: string;
  short: string;
  league: string;
  /** Path under client/public, e.g. "art/badges/pl/leeds-united.svg". */
  badge: string;
  era: string;
  sourcePage: string;
  sourceFile: string;
  originalUrl: string;
  originalBytes: number;
  bytes: number;
  format: string;
  rights: string;
  optimisation?: string;
}

export interface LeedsPhoto {
  slug: string;
  subject: string;
  /** Path under client/public, e.g. "art/leeds/elland-road.webp". */
  file: string;
  width: number;
  height: number;
  bytes: number;
  sourcePage: string;
  sourceFile: string;
  licence: string;
  licenceUrl: string;
  author: string;
  attribution: string;
  modifications: string;
}

/** All 20 Premier League clubs, 2025/26 (Leeds, Burnley, Sunderland up). */
export const premierLeagueBadges: ClubBadge[] =
  manifest.premierLeague2025_26 as ClubBadge[];

export const leedsPhotos: LeedsPhoto[] = manifest.leedsUnited
  .imagery as LeedsPhoto[];

/** Historic Leeds badge eras; file is null until a clean source is found. */
export const leedsHistoricBadges = manifest.leedsUnited.historicBadges;

const bySlug = new Map(premierLeagueBadges.map((b) => [b.slug, b]));

const ALIASES: Record<string, string> = {
  arsenal: "arsenal",
  "aston villa": "aston-villa",
  villa: "aston-villa",
  bournemouth: "bournemouth",
  "afc bournemouth": "bournemouth",
  brentford: "brentford",
  brighton: "brighton",
  "brighton & hove albion": "brighton",
  "brighton and hove albion": "brighton",
  burnley: "burnley",
  chelsea: "chelsea",
  "crystal palace": "crystal-palace",
  palace: "crystal-palace",
  everton: "everton",
  fulham: "fulham",
  leeds: "leeds-united",
  "leeds united": "leeds-united",
  liverpool: "liverpool",
  "man city": "manchester-city",
  "manchester city": "manchester-city",
  "man utd": "manchester-united",
  "man united": "manchester-united",
  "manchester united": "manchester-united",
  newcastle: "newcastle-united",
  "newcastle united": "newcastle-united",
  forest: "nottingham-forest",
  "nottingham forest": "nottingham-forest",
  "nottm forest": "nottingham-forest",
  sunderland: "sunderland",
  spurs: "tottenham-hotspur",
  tottenham: "tottenham-hotspur",
  "tottenham hotspur": "tottenham-hotspur",
  "west ham": "west-ham-united",
  "west ham united": "west-ham-united",
  wolves: "wolves",
  "wolverhampton wanderers": "wolves",
  wolverhampton: "wolves",
};

export function clubBadge(slug: string): ClubBadge | undefined {
  return bySlug.get(slug);
}

/** Look a badge up by the club names used in the player/career datasets. */
export function badgeForClubName(name: string): ClubBadge | undefined {
  const key = name.trim().toLowerCase().replace(/\s+/g, " ");
  const slug = ALIASES[key] ?? key.replace(/[^a-z0-9]+/g, "-");
  return bySlug.get(slug);
}

/** URL for a public/ asset path from the manifest, honouring the Vite base. */
export function badgeUrl(publicPath: string): string {
  return `${import.meta.env.BASE_URL}${publicPath.replace(/^\//, "")}`;
}

/** Leeds United, front and centre. */
export const leedsBadge: ClubBadge | undefined = bySlug.get("leeds-united");
export const ellandRoadHero: LeedsPhoto | undefined = leedsPhotos.find(
  (p) => p.slug === "elland-road",
);

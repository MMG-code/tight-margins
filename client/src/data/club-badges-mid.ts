// Real club badges, batch C — Championship, Eredivisie, Scottish
// Premiership, Primeira Liga, Süper Lig (data lane, Muse).
// Mason 2026-12-21: Tight Margins is not for sale, just for him to play when
// bored, and he wants real badges/imagery.
//
// Assets live in client/public/art/badges/{ch,nl,sc,pt,tr}/*.svg plus
// art/badges/leagues/{code}-league.svg. They are NOT imported/bundled:
// reference them by URL so the browser lazy-loads only the selected league
// pack / visible clubs (use loading="lazy" + decoding="async" on the <img>).
// Full manifest with a source URL per asset: club-badges-mid.json.
// Placement/design is Gamer's lane — see docs/BADGES-MID-LEAGUES.md.
//
// Rights: club/league badges and logos are trademarks (and copyright works)
// of the clubs/leagues. Fine for this personal, non-commercial game as Mason
// directed; they would gate any future commercial or paid-DLC release
// (Mason's call then, not a blocker now).

import manifest from "./club-badges-mid.json";

export type MidLeagueCode = "CH" | "NL" | "SC" | "PT" | "TR";

export interface MidClubBadge {
  club: string;
  slug: string;
  league: string;
  kind: string;
  /** Path under client/public, e.g. "art/badges/ch/wrexham.svg". */
  badge: string;
  era: string;
  sourcePage: string;
  sourceFile: string;
  clubPage: string;
  originalUrl: string;
  originalBytes: number;
  bytes: number;
  format: string;
  rights: string;
  optimisation: string;
}

/** All 90 current club badges: CH 24, NL 18, SC 12, PT 18, TR 18. */
export const midLeagueBadges: MidClubBadge[] = (
  manifest.badges as MidClubBadge[]
).filter((b) => b.kind === "club");

/** The 5 league logos (EFL Championship, Eredivisie, Scottish Premiership,
 *  Liga Portugal Betclic, Süper Lig). */
export const leagueLogos: MidClubBadge[] = (
  manifest.badges as MidClubBadge[]
).filter((b) => b.kind === "league");

export function badgesForLeague(code: MidLeagueCode): MidClubBadge[] {
  return midLeagueBadges.filter((b) => b.league === code);
}

export function leagueLogo(code: MidLeagueCode): MidClubBadge | undefined {
  return leagueLogos.find((b) => b.league === code);
}

const bySlug = new Map(midLeagueBadges.map((b) => [b.slug, b]));

// Dataset-style short names -> badge slug.
const ALIASES: Record<string, string> = {
  birmingham: "birmingham-city",
  blackburn: "blackburn-rovers",
  charlton: "charlton-athletic",
  coventry: "coventry-city",
  derby: "derby-county",
  hull: "hull-city",
  ipswich: "ipswich-town",
  leicester: "leicester-city",
  boro: "middlesbrough",
  norwich: "norwich-city",
  oxford: "oxford-united",
  pompey: "portsmouth",
  preston: "preston-north-end",
  qpr: "queens-park-rangers",
  "sheff utd": "sheffield-united",
  "sheffield utd": "sheffield-united",
  "sheff wed": "sheffield-wednesday",
  "sheffield wed": "sheffield-wednesday",
  stoke: "stoke-city",
  swansea: "swansea-city",
  "west brom": "west-bromwich-albion",
  wba: "west-bromwich-albion",
  az: "az-alkmaar",
  groningen: "fc-groningen",
  heerenveen: "sc-heerenveen",
  heracles: "heracles-almelo",
  nec: "nec-nijmegen",
  zwolle: "pec-zwolle",
  psv: "psv-eindhoven",
  sparta: "sparta-rotterdam",
  twente: "fc-twente",
  utrecht: "fc-utrecht",
  volendam: "fc-volendam",
  hearts: "heart-of-midlothian",
  hibs: "hibernian",
  killie: "kilmarnock",
  "st mirren": "st-mirren",
  braga: "sporting-braga",
  estrela: "estrela-da-amadora",
  sporting: "sporting-cp",
  vitoria: "vitoria-guimaraes",
  "vitoria guimaraes": "vitoria-guimaraes",
  besiktas: "besiktas",
  fenerbahce: "fenerbahce",
  fener: "fenerbahce",
  galatasaray: "galatasaray",
  gala: "galatasaray",
  goztepe: "goztepe",
  basaksehir: "istanbul-basaksehir",
  "istanbul basaksehir": "istanbul-basaksehir",
  kasimpasa: "kasimpasa",
  rizespor: "caykur-rizespor",
  "caykur rizespor": "caykur-rizespor",
  karagumruk: "fatih-karagumruk",
  eyupspor: "eyupspor",
  genclerbirligi: "genclerbirligi",
};

/** Look a badge up by the club names used in the player/career datasets.
 *  Returns undefined for historic/relegated clubs with no badge yet —
 *  fall back to the existing generated badge. */
export function midBadgeForClubName(name: string): MidClubBadge | undefined {
  const key = name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .replace(/\s+/g, " ");
  const slug = ALIASES[key] ?? key.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return bySlug.get(slug);
}

/** URL for a public/ asset path from the manifest, honouring the Vite base. */
export function midBadgeUrl(publicPath: string): string {
  return `${import.meta.env.BASE_URL}${publicPath.replace(/^\//, "")}`;
}

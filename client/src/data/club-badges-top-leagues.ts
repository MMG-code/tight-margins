// Real club badges + league branding, imagery batch B: La Liga (es),
// Bundesliga (de), Serie A (it), Ligue 1 (fr) — data lane, Muse.
// Mason 2026-12-21: imagery swarm biggest league down; Tight Margins is not
// for sale, personal play only, real badges approved. Companion to the
// PL/Leeds pack (club-badges.json/.ts) and league stadium imagery
// (league-imagery.json) — separate files so parallel packs cannot clash;
// fold the manifests together when wiring placement (Gamer's lane).
//
// Assets live in client/public/art/badges/{es,de,it,fr}/*.svg. They are NOT
// imported/bundled: reference by URL so the browser lazy-loads only the
// visible league pack (loading="lazy" + decoding="async"), never all 102.
// Full manifest with a source URL per asset: club-badges-top-leagues.json.
//
// Rights: club/league badges are trademarks (and copyright works). Fine for
// this personal, non-commercial game as Mason directed; they would gate any
// future commercial or paid-DLC release (Mason's call then — see
// docs/BADGES-TOP-LEAGUES.md).

import manifest from "./club-badges-top-leagues.json";

export type TopLeagueCode = "es" | "de" | "it" | "fr";

export interface TopLeagueBadge {
  club: string;
  slug: string;
  league: TopLeagueCode;
  leagueName: string;
  kind: "club" | "league";
  /** Path under client/public, e.g. "art/badges/es/real-madrid.svg". */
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
  thumbUrl?: string;
}

export const topLeagueBadges: TopLeagueBadge[] =
  manifest.badges as TopLeagueBadge[];

/** All badges (clubs + league logo) for one league pack — lazy per pack. */
export function badgesForLeague(league: TopLeagueCode): TopLeagueBadge[] {
  return topLeagueBadges.filter((b) => b.league === league);
}

/** Current-season clubs only (excludes recent/relegated + league logo). */
export function currentBadgesForLeague(
  league: TopLeagueCode,
): TopLeagueBadge[] {
  return badgesForLeague(league).filter(
    (b) => b.kind === "club" && b.era.startsWith("current"),
  );
}

export function leagueLogo(league: TopLeagueCode): TopLeagueBadge | undefined {
  return topLeagueBadges.find((b) => b.league === league && b.kind === "league");
}

export function topLeagueBadge(
  league: TopLeagueCode,
  slug: string,
): TopLeagueBadge | undefined {
  return topLeagueBadges.find((b) => b.league === league && b.slug === slug);
}

/** URL for an <img src>, honouring the Vite base path. */
export function badgeUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

function norm(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Dataset / colloquial names -> slug. Keys are normalised (no accents).
const ALIASES: Record<string, string> = {
  "real madrid cf": "real-madrid", "fc barcelona": "barcelona", barca: "barcelona",
  "atletico de madrid": "atletico-madrid", atleti: "atletico-madrid", atletico: "atletico-madrid",
  "athletic club": "athletic-bilbao", "villarreal cf": "villarreal",
  "real betis balompie": "real-betis", betis: "real-betis", celta: "celta-vigo",
  "rc celta": "celta-vigo", rayo: "rayo-vallecano", "ca osasuna": "osasuna",
  "rcd mallorca": "mallorca", "valencia cf": "valencia", "getafe cf": "getafe",
  "rcd espanyol": "espanyol", "deportivo alaves": "alaves", "girona fc": "girona",
  "sevilla fc": "sevilla", "elche cf": "elche", "levante ud": "levante",
  "cd leganes": "leganes", "ud las palmas": "las-palmas",
  "real valladolid": "valladolid", "cadiz cf": "cadiz", "ud almeria": "almeria",
  "granada cf": "granada",
  "fc bayern munich": "bayern-munich", "bayern munchen": "bayern-munich", bayern: "bayern-munich",
  bvb: "borussia-dortmund", dortmund: "borussia-dortmund", leipzig: "rb-leipzig",
  "bayer 04 leverkusen": "bayer-leverkusen", leverkusen: "bayer-leverkusen",
  stuttgart: "vfb-stuttgart", frankfurt: "eintracht-frankfurt", freiburg: "sc-freiburg",
  "1 fsv mainz 05": "mainz-05", mainz: "mainz-05", wolfsburg: "vfl-wolfsburg",
  gladbach: "borussia-monchengladbach", monchengladbach: "borussia-monchengladbach",
  "sv werder bremen": "werder-bremen", werder: "werder-bremen", augsburg: "fc-augsburg",
  "tsg 1899 hoffenheim": "tsg-hoffenheim", hoffenheim: "tsg-hoffenheim",
  "1 fc union berlin": "union-berlin", union: "union-berlin", "fc st pauli": "st-pauli",
  hamburg: "hamburger-sv", hsv: "hamburger-sv", "1 fc koln": "1-fc-koln",
  cologne: "1-fc-koln", koln: "1-fc-koln", heidenheim: "1-fc-heidenheim",
  bochum: "vfl-bochum", kiel: "holstein-kiel", "sv darmstadt 98": "darmstadt-98",
  darmstadt: "darmstadt-98", "fc schalke 04": "schalke-04", schalke: "schalke-04",
  hertha: "hertha-bsc", "hertha berlin": "hertha-bsc",
  "ssc napoli": "napoli", "inter milan": "inter", internazionale: "inter",
  "atalanta bc": "atalanta", "juventus fc": "juventus", juve: "juventus",
  "as roma": "roma", "acf fiorentina": "fiorentina", "ss lazio": "lazio",
  milan: "ac-milan", "bologna fc": "bologna", "como 1907": "como",
  "torino fc": "torino", "udinese calcio": "udinese", "genoa cfc": "genoa",
  verona: "hellas-verona", "cagliari calcio": "cagliari", "parma calcio": "parma",
  "us lecce": "lecce", "us sassuolo": "sassuolo", "pisa sc": "pisa",
  "us cremonese": "cremonese", "empoli fc": "empoli", "venezia fc": "venezia",
  "ac monza": "monza", "frosinone calcio": "frosinone",
  "us salernitana": "salernitana", "uc sampdoria": "sampdoria",
  "paris saint germain": "paris-saint-germain", psg: "paris-saint-germain",
  "olympique de marseille": "marseille", "as monaco": "monaco", "ogc nice": "nice",
  "lille osc": "lille", "olympique lyonnais": "lyon", "rc strasbourg": "strasbourg",
  "rc lens": "lens", "stade brestois": "brest", "toulouse fc": "toulouse",
  "aj auxerre": "auxerre", "stade rennais": "rennes", "fc nantes": "nantes",
  "angers sco": "angers", "le havre ac": "le-havre", "fc lorient": "lorient",
  "fc metz": "metz", "stade de reims": "reims", "as saint etienne": "saint-etienne",
  "montpellier hsc": "montpellier", "clermont foot": "clermont",
  "girondins de bordeaux": "bordeaux",
};

/** Look a badge up by club name as it appears in the datasets / UI. */
export function badgeForTopLeagueClub(
  name: string,
): TopLeagueBadge | undefined {
  const n = norm(name);
  const slug = ALIASES[n];
  return topLeagueBadges.find(
    (b) => b.kind === "club" && (norm(b.club) === n || b.slug === slug),
  );
}

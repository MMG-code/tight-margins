// Team packs: select-by-team pools that sit in the leagues list like
// a league pack, but draw from one club. Mason 2026-12-22: Leeds
// first, then the rest of the Premier League teams over time,
// English teams first, so people select by team directly.
//
// Adding a team pack (see docs/TEAM-SELECT.md):
//  1. Add its id to the League union (data/managers.ts) and an entry
//     below + LEAGUE_LABEL / lib names / league-packs.json manifest.
//  2. Ship a supplement JSON in the Leeds shape (players keyed by
//     game-pool id, per-season rows) and register its loader in
//     game.ts loadExtraLeagues -> mergeTeamPack.
//  3. Badge art in client/public; leagueFile() resolves pack.badge.
// Everything else (Duel, Draft Cup, Guess Who, rigs) reads
// TEAM_PACKS / CLUB_LEAGUES, so no surface code changes per team.
import type { League } from "./data/managers";

export interface TeamPack {
  /** League-list id, e.g. "LU". Two letters, unique across leagues. */
  id: League;
  /** Display club name, e.g. "Leeds United". */
  club: string;
  /** Short name for chips/summaries. */
  short: string;
  country: string;
  /** Club name as it appears in career/manager club lists. */
  careerClub: string;
  /** Badge asset under client/public. */
  badge: string;
  tone: string;
  /** First/last season-start years in the supplement. */
  seasons: [number, number];
  players: number;
  playerSeasons: number;
  /** Supplement chunk merged by loadExtraLeagues. */
  chunk: string;
}

export const TEAM_PACKS: TeamPack[] = [
  {
    id: "LU",
    club: "Leeds United",
    short: "Leeds",
    country: "England",
    careerClub: "Leeds",
    badge: "art/badges/pl/leeds-united.svg",
    tone: "#1d428a",
    seasons: [1995, 2025],
    players: 384,
    playerSeasons: 851,
    chunk: "leeds-supplement.json",
  },
];

/** League-list ids that are team packs, in display order. */
export const CLUB_LEAGUES: League[] = TEAM_PACKS.map((p) => p.id);
export const teamPackFor = (id: string): TeamPack | undefined =>
  TEAM_PACKS.find((p) => p.id === id);
export const isClubLeague = (id: string): boolean => !!teamPackFor(id);

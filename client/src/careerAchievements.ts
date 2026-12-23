// What a Long Haul career has earned. Only the Long Haul imports this.
import { LEAGUE_NAMES, LEAGUE_TIER } from "./career";
import type { Career, LeagueId } from "./career";

const TOP_FLIGHT: string[] = ["PL", "ES", "DE", "IT", "FR"];
const ENGLISH: string[] = ["PL", "CH", "L1", "L2"];

/** Ids earned by the current state of a Long Haul career. Pure. */
export function evaluateCareer(c: Career): string[] {
  const out: string[] = [];
  const hist = c.history ?? [];
  const seasons = Math.max(c.seasonsPlayed ?? 0, hist.length);
  if (seasons >= 1) out.push("first_career");
  let promoted = false;
  for (let i = 1; i < hist.length; i++) {
    const a = hist[i - 1]!, b = hist[i]!;
    if (ENGLISH.includes(a.league) && ENGLISH.includes(b.league) && LEAGUE_TIER[b.league] > LEAGUE_TIER[a.league]) promoted = true;
  }
  if (promoted) out.push("promotion");
  const names = Object.values(LEAGUE_NAMES);
  const titles = Math.max((c.trophies ?? []).filter((t) => names.some((n) => t.startsWith(n))).length, hist.filter((h) => h.pos === 1).length);
  if (titles >= 1) out.push("champion");
  if (titles >= 3) out.push("trophy_cabinet");
  if (seasons >= 5) out.push("five_seasons");
  if (seasons >= 10) out.push("veteran");
  const cur = c.clubs?.[c.userClub]?.league as LeagueId | "OUT" | undefined;
  const leagues: string[] = [...hist.map((h) => h.league), ...(cur && cur !== "OUT" ? [cur] : [])];
  if (leagues.some((l) => TOP_FLIGHT.includes(l))) out.push("top_flight");
  if (leagues.some((l) => !ENGLISH.includes(l))) out.push("abroad");
  if (Object.values(c.players ?? {}).some((p) => p.club === c.userClub && p.wage >= 300)) out.push("giant_wage");
  if ((c.clubs?.[c.userClub]?.balance ?? 0) >= 100) out.push("deep_pockets");
  if (c.phase === "sacked") out.push("the_sack");
  return out;
}

import { recordDistinct, recordMetrics } from "./achievementStore";
/** Snapshot metrics from career state. Best/set only, so calling after every
 *  action never inflates counters. */
export function recordCareerMetrics(c: Career): void {
  const hist = c.history ?? [];
  const seasons = Math.max(c.seasonsPlayed ?? 0, hist.length);
  const names = Object.values(LEAGUE_NAMES);
  const titles = Math.max((c.trophies ?? []).filter((t) => names.some((n) => t.startsWith(n))).length, hist.filter((h) => h.pos === 1).length);
  let promotions = 0;
  for (let i = 1; i < hist.length; i++)
    if (ENGLISH.includes(hist[i - 1]!.league) && ENGLISH.includes(hist[i]!.league) && LEAGUE_TIER[hist[i]!.league] > LEAGUE_TIER[hist[i - 1]!.league]) promotions++;
  const squad = Object.values(c.players ?? {}).filter((p) => p.club === c.userClub);
  const club = c.clubs?.[c.userClub];
  const backToBack = hist.some((h, i) => h.pos === 1 && hist[i + 1]?.pos === 1) ? 1 : 0;
  recordMetrics([
    ["career.seasons", seasons, {}, "set"],
    ["career.seasonsOneCareer", seasons],
    ["career.titles", titles, {}, "set"],
    ["career.titlesOneCareer", titles],
    ["career.promotions", promotions, {}, "set"],
    ["career.topFlightSeasons", hist.filter((h) => TOP_FLIGHT.includes(h.league)).length, {}, "set"],
    ["career.nonEnglishSeasons", hist.filter((h) => !ENGLISH.includes(h.league)).length, {}, "set"],
    ["career.bestWageK", Math.max(0, ...squad.map((p) => p.wage))],
    ["career.bestBalanceM", club?.balance ?? 0],
    ["career.sackings", c.phase === "sacked" ? 1 : 0],
    ["career.bestSeasonPoints", Math.max(0, ...hist.map((h) => h.pts))],
    ["career.topFourFinishes", hist.filter((h) => h.pos <= 4).length, {}, "set"],
    ["career.backToBackTitles", backToBack],
    ["career.bestSquadValueM", squad.reduce((a, p) => a + p.value, 0)],
    ["career.bestPlayerSeasonGoals", Math.max(0, ...squad.map((p) => p.seasonGoals))],
    ["career.bestPlayerSeasonAssists", Math.max(0, ...squad.map((p) => p.seasonAssists))],
    ["career.bestGkCleanSheetsSeason", Math.max(0, ...squad.filter((p) => p.pos === "G").map((p) => p.cs))],
    ["career.bestSeasonWins", club?.w ?? 0],
    ["career.bestSeasonGoals", club?.gf ?? 0],
    ["career.fewestConcededSeason", club && club.p >= 30 ? club.ga : 999],
    ["career.u21Signings", squad.filter((p) => c.season - Number(p.dob.slice(0, 4)) <= 21).length, {}, "set"],
    ["career.u21GoalsSeason", squad.filter((p) => c.season - Number(p.dob.slice(0, 4)) <= 21).reduce((a, p) => a + p.seasonGoals, 0)],
    ["career.signings35Plus", squad.filter((p) => c.season - Number(p.dob.slice(0, 4)) >= 35).length, {}, "set"],
  ]);
  recordDistinct("career.distinctClubsManaged", hist.map((h) => h.club));
  recordDistinct("career.distinctLeaguesManaged", hist.map((h) => h.league));
  recordDistinct("global.distinctModesPlayed", ["career"]);
}

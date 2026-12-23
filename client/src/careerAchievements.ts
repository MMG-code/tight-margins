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

import { recordDistinct, recordMetric, recordMetrics, recordPlayedToday } from "./achievementStore";
const COUNTRY: Record<string, string> = {
  PL: "England", CH: "England", L1: "England", L2: "England", ES: "Spain",
  DE: "Germany", IT: "Italy", FR: "France", NL: "Netherlands", SC: "Scotland",
};
const SIZE: Record<string, number> = { PL: 20, CH: 24, L1: 24, L2: 24, ES: 20, DE: 18, IT: 20, FR: 20, NL: 18, SC: 12 };
const DERBIES: [string, string][] = [
  ["Man Utd", "Man City"], ["Liverpool", "Everton"], ["Arsenal", "Spurs"], ["Chelsea", "Fulham"],
  ["Leeds", "Man Utd"], ["Newcastle", "Sunderland"], ["Aston Villa", "Birmingham"],
  ["West Ham", "Millwall"], ["Sheff Utd", "Sheffield Wednesday"], ["Celtic", "Rangers"],
  ["Real Madrid", "Barcelona"], ["Real Madrid", "Atlético Madrid"], ["Barcelona", "Espanyol"],
  ["Milan", "Inter"], ["Roma", "Lazio"], ["Juventus", "Torino"], ["Bayern Munich", "Borussia Dortmund"],
  ["Ajax", "Feyenoord"], ["PSV Eindhoven", "Ajax"],
];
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
  recordPlayedToday();
  // Countries, doubles/trebles (trophies carry their season label),
  // clean-sheet seasons and relegation escapes from history.
  recordDistinct("career.distinctCountriesManaged", hist.map((h) => COUNTRY[h.league]).filter(Boolean) as string[]);
  const perSeason = new Map<string, number>();
  for (const t of c.trophies ?? []) {
    const label = t.slice(-7);
    perSeason.set(label, (perSeason.get(label) ?? 0) + 1);
  }
  recordMetrics([
    ["career.doubles", [...perSeason.values()].filter((n) => n >= 2).length, {}, "set"],
    ["career.trebles", [...perSeason.values()].filter((n) => n >= 3).length, {}, "set"],
    ["career.bestCleanSheetsSeason", squad.filter((p) => p.pos === "G").reduce((a, p) => a + p.cs, 0)],
    ["career.relegationEscapes", hist.filter((h, i) =>
      h.pos > (SIZE[h.league] ?? 20) - 3 && hist[i + 1]?.league === h.league).length, {}, "set"],
  ]);
  // Title without a signing that season / title the season after
  // selling the top scorer: flags set by the transfer hooks in career.ts.
  try {
    const signingSeason = Number(localStorage.getItem("tm-career-signing-season"));
    const soldSeason = Number(localStorage.getItem("tm-career-sold-top-scorer-season"));
    const titleSeasons = hist.filter((h) => h.pos === 1).map((h) => h.season);
    if (titleSeasons.some((y) => y > signingSeason))
      recordMetric("career.titlesNoSignings", 1);
    if (soldSeason && titleSeasons.includes(soldSeason + 1))
      recordMetric("career.titlesAfterSellingTopScorer", 1);
  } catch { /* storage unavailable */ }
  recordMatchMetrics(c);
}

/** Win/unbeaten streaks, big margins, comebacks and late winners.
 *  Called after every manager action; a small snapshot in localStorage
 *  diffs the club's W/D/L so each league result counts once. Live-match
 *  goal events give comebacks/late winners; quick-simmed games only
 *  give the margin from the results lines. */
function recordMatchMetrics(c: Career): void {
  const club = c.clubs?.[c.userClub];
  if (!club || typeof localStorage === "undefined") return;
  const key = "tm-career-match-snapshot";
  const id = `${c.managerName}|${c.startSeason}`;
  type Snap = { id: string; season: number; w: number; d: number; l: number; win: number; unbeaten: number; sig: string };
  let snap: Snap | null = null;
  try { snap = JSON.parse(localStorage.getItem(key) ?? "null") as Snap | null; } catch { snap = null; }
  if (!snap || snap.id !== id || snap.season !== c.season)
    snap = { id, season: c.season, w: club.w, d: club.d, l: club.l, win: 0, unbeaten: 0, sig: "" };
  const dw = club.w - snap.w, dd = club.d - snap.d, dl = club.l - snap.l;
  if (dw + dd + dl > 0) {
    if (dl > 0) { snap.win = 0; snap.unbeaten = 0; }
    else {
      snap.unbeaten += dw + dd;
      snap.win = dd > 0 ? 0 : snap.win + dw;
    }
    if (dw === 1 && dd === 0 && dl === 0) {
      // One new result: read its margin, and its goals if watched live.
      const line = (c.lastResults?.lines ?? []).find((l) => l.includes(c.userClub));
      const m = line?.match(/(\d+)-(\d+)/);
      if (m && line) {
        const mine = line.startsWith(c.userClub) ? Number(m[1]) : Number(m[2]);
        const theirs = line.startsWith(c.userClub) ? Number(m[2]) : Number(m[1]);
        recordMetric("career.bestGoalMargin", mine - theirs);
        const opp = line.replace(c.userClub, "").replace(/\d+-\d+/, "").trim();
        if (DERBIES.some(([a, b]) => (a === c.userClub && b === opp) || (b === c.userClub && a === opp)))
          recordMetric("career.derbyWins", 1, {}, "add");
      }
      const goals = (c.lastMatchEvents ?? []).filter((e) => e.kind === "goal" && e.side);
      const sig = `${c.season}|${c.week}|${goals.map((g) => `${g.minute}${g.side}`).join(",")}`;
      if (goals.length && sig !== snap.sig) {
        snap.sig = sig;
        let me = 0, them = 0, trailed = false, lateWinner = false;
        for (const g of [...goals].sort((a, b) => a.minute - b.minute)) {
          if (g.side === "user") { me++; if (g.minute >= 85 && me === them + 1) lateWinner = true; }
          else { them++; if (them > me) trailed = true; }
        }
        if (trailed && me > them) recordMetric("career.comebackWins", 1, {}, "add");
        if (lateWinner && me > them) recordMetric("career.lateWinners", 1, {}, "add");
      }
    }
    recordMetric("career.bestWinStreak", snap.win);
    recordMetric("career.bestUnbeatenRun", snap.unbeaten);
  }
  snap.w = club.w; snap.d = club.d; snap.l = club.l;
  try { localStorage.setItem(key, JSON.stringify(snap)); } catch { /* ignore */ }
}

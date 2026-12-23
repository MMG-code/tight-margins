// Achievement evaluators: what a finished cup or duel has earned. These need
// the player data, so only the game modes import this file. The list, the
// saved unlocks and the toast live in achievementStore.ts. The Long Haul has
// its own file, careerAchievements.ts, so other modes skip the career data.
import type { CupState, MatchResult } from "./draftcup";
import { eraOfSeason, startingRerolls, userMatches, userGoals } from "./draftcup";

export * from "./achievementStore";

const userWon = (r: MatchResult) => r.winner === "you";
function trailed(r: MatchResult): boolean {
  const userSide = r.home === "you" ? 0 : 1;
  const ev = r.goalEvents.map((e, i) => ({ e, i })).sort((a, b) => a.e.min - b.e.min || a.i - b.i);
  let me = 0, them = 0;
  for (const { e } of ev) {
    if (e.side === userSide) me++; else them++;
    if (them > me) return true;
  }
  return false;
}

/** Ids earned by a finished (or eliminated) Draft Cup run. Pure. */
export function evaluateCup(s: CupState): string[] {
  const out: string[] = [];
  const ms = userMatches(s);
  const wins = ms.filter(userWon);
  if (wins.length) out.push("first_blood");
  if (wins.some((r) => userGoals(r)[1] === 0)) out.push("clean_sheet");
  if (wins.some(trailed)) out.push("comeback");
  const champion = s.champion === "you";
  if (champion) out.push("cup_winner");
  const finalRound = Math.log2(s.cfg.size) - 1;
  if (ms.some((r) => r.round >= finalRound)) out.push("finalist");
  if (champion && ms.length > 0 && ms.every((r) => userGoals(r)[1] === 0)) out.push("invincible");
  if (champion) {
    const eras = new Set(s.team.map((c) => eraOfSeason(c.season)).filter(Boolean));
    if (eras.size >= 4) out.push("time_traveller");
  }
  const me = s.teams["you"]?.rating.overall;
  if (me !== undefined && wins.some((r) => {
    const opp = s.teams[r.home === "you" ? r.away : r.home];
    return !!opp && opp.rating.overall - me >= 4;
  })) out.push("giant_killer");
  if (wins.some((r) => r.pens)) out.push("shootout_hero");
  const tally = new Map<string, number>();
  for (const r of ms) {
    const side = r.home === "you" ? 0 : 1;
    for (const e of r.goalEvents) if (e.side === side) tally.set(e.scorer, (tally.get(e.scorer) ?? 0) + 1);
  }
  if ([...tally.values()].some((n) => n >= 5)) out.push("golden_boot");
  if (champion && s.cfg.level === 5) out.push("legend_slayer");
  const clubs = new Map<string, number>();
  for (const c of s.team) clubs.set(c.club, (clubs.get(c.club) ?? 0) + 1);
  if (s.team.length >= 11 && [...clubs.values()].some((n) => n >= 5)) out.push("one_club_lads");
  if (wins.some((r) => { const [f, a] = userGoals(r); return f - a >= 4; })) out.push("sunday_best");
  if (ms.some((r) => userGoals(r)[0] >= 5)) out.push("goal_fest");
  if (wins.some((r) => r.extraTime && !r.pens)) out.push("extra_time_hero");
  if (s.team.filter((c) => c.tier === "icon").length >= 3) out.push("icon_xi");
  return out;
}

/** Ids earned by a finished duel. `margin` is winner's profit minus loser's, in £m. */
export function evaluateDuel(o: { won: boolean; vsCpu: boolean; margin: number; teamSize: 7 | 11; mode: string }): string[] {
  const out: string[] = [];
  if (!o.won) return out;
  out.push("first_win");
  if (o.vsCpu) out.push(o.teamSize === 7 ? "win_cpu_7" : "win_cpu_11");
  else out.push("beat_human");
  if (o.margin >= 20) out.push("big_margin");
  if (o.margin >= 60) out.push("landslide");
  return out;
}

// ---------------------------------------------------------- metric recording
import { recordDistinct, recordMetric, recordMetrics, recordPlayedToday } from "./achievementStore";
import { ICONS } from "./icons";
import { DATA } from "./game";
import { buildGameRatings, ratingKey, ratingTier } from "./gamerating";
let ratingsCache: ReturnType<typeof buildGameRatings> | null = null;
const overallOf = (pid: string, season?: number): number | undefined => {
  if (season === undefined) return undefined;
  ratingsCache ??= buildGameRatings(DATA.players);
  return ratingsCache.get(ratingKey(pid, season))?.overall;
};
const CLUB_ALIASES: Record<string, string> = {
  "Leeds": "Leeds United", "Man Utd": "Manchester United", "Man City": "Manchester City",
  "Spurs": "Tottenham Hotspur", "Milan": "AC Milan", "Bayern": "Bayern Munich",
  "PSG": "Paris Saint-Germain", "Newcastle": "Newcastle United", "West Ham": "West Ham United",
};
const canon = (club: string) => CLUB_ALIASES[club] ?? club;
const ICON_LABEL: Record<string, string> = {
  "3140": "Ronaldo Nazário", "3111": "Zinedine Zidane",
};
export interface TeamMember { pid: string; name: string; club: string; league?: string; season?: number; age?: number; rating?: number; tier?: string; nat?: string; boughtM?: number; finalValueM?: number }
export function recordTeamMetrics(teamIn: TeamMember[], won: boolean): void {
  if (!teamIn.length) return;
  // Fill rating/tier from the season overall where the mode did not pass
  // them (the duel), so rating achievements work in every mode.
  const team = teamIn.map((m) => {
    const rating = m.rating ?? overallOf(m.pid, m.season);
    return { ...m, rating, tier: m.tier ?? (rating !== undefined ? ratingTier(rating) : undefined) };
  });
  if (team.some((m) => (m.rating ?? 0) >= 88 && m.boughtM !== undefined && m.finalValueM !== undefined && m.boughtM < m.finalValueM / 2))
    recordMetric("global.bargainEliteOwned", 1, {}, "add");
  const clubs = new Map<string, number>();
  for (const m of team) clubs.set(canon(m.club), (clubs.get(canon(m.club)) ?? 0) + 1);
  for (const [club, n] of clubs) {
    recordMetric("global.bestSameClub", n, { club }, "best");
    if (won && n >= 3) recordMetric("global.winsWithClubCore", 1, { club, minPlayers: 3 }, "add");
  }
  const leagues = [...new Set(team.map((m) => m.league).filter(Boolean))] as string[];
  if (won && leagues.length === 1) recordMetric("global.singleLeagueWins", 1, { league: leagues[0]!.toLowerCase() }, "add");
  const iconIds = new Set(ICONS.map((i) => i.id));
  const ownedIcons = team.filter((m) => iconIds.has(m.pid));
  for (const m of ownedIcons) {
    const spec = ICONS.find((i) => i.id === m.pid)!;
    recordMetric("global.iconOwned", 1, { player: ICON_LABEL[m.pid] ?? spec.name }, "add");
  }
  if (ownedIcons.length) recordDistinct("global.distinctIconsOwned", ownedIcons.map((m) => m.pid));
  if (["3111", "3140", "3373"].every((id) => team.some((m) => m.pid === id)))
    recordDistinct("global.distinctIconsOwned", ["3111", "3140", "3373"], { players: ["Zinedine Zidane", "Ronaldo Nazário", "Ronaldinho"] });
  const names = new Set(team.map((m) => m.name));
  if (names.has("Lionel Messi") && names.has("Cristiano Ronaldo"))
    recordMetric("global.iconPairOwned", 1, { players: ["Lionel Messi", "Cristiano Ronaldo"] }, "add");
  const def = ["5803", "18944"].filter((id) => team.some((m) => m.pid === id)).length
    + (team.some((m) => m.pid === "5023" || m.pid === "3979") ? 1 : 0);
  recordMetric("global.defensiveIconsOwned", def, {}, "best");
  recordDistinct("global.distinctPlayersOwned", team.map((m) => m.pid));
  recordDistinct("global.distinctClubsOwnedFrom", team.map((m) => canon(m.club)));
  recordDistinct("global.distinctNationsOwned", team.map((m) => m.nat).filter(Boolean) as string[]);
  recordDistinct("global.distinctLeaguesOwned", leagues);
  recordDistinct("global.distinctErasOwned", team.map((m) => m.season ? Math.floor(m.season / 10) * 10 : "").filter(Boolean));
  recordMetric("global.players90PlusOwned", team.filter((m) => (m.rating ?? 0) >= 90).length, {}, "best");
  if (won && team.some((m) => canon(m.club) === "Leeds United" && m.season === 1995))
    recordMetric("global.winsWithSeasonClub", 1, { club: "Leeds United", season: "1995/96" }, "add");
}

export function recordCupMetrics(s: CupState): void {
  const ms = userMatches(s); const wins = ms.filter(userWon);
  const champion = s.champion === "you";
  const tally = new Map<string, number>(); let hatTricks = 0;
  for (const r of ms) {
    const side = r.home === "you" ? 0 : 1; const per = new Map<string, number>();
    for (const e of r.goalEvents) if (e.side === side) {
      tally.set(e.scorer, (tally.get(e.scorer) ?? 0) + 1);
      per.set(e.scorer, (per.get(e.scorer) ?? 0) + 1);
    }
    if ([...per.values()].some((n) => n >= 3)) hatTricks++;
  }
  const clubs = new Map<string, number>();
  for (const c of s.team) clubs.set(c.club, (clubs.get(c.club) ?? 0) + 1);
  let cleanStreak = 0, bestClean = 0, scoreStreak = 0, bestScore = 0;
  for (const r of ms) {
    const [f, a] = userGoals(r);
    cleanStreak = a === 0 ? cleanStreak + 1 : 0; bestClean = Math.max(bestClean, cleanStreak);
    scoreStreak = f > 0 ? scoreStreak + 1 : 0; bestScore = Math.max(bestScore, scoreStreak);
  }
  recordMetrics([
    ["cup.tieWins", wins.length, {}, "add"],
    ["cup.cleanSheetWins", wins.filter((r) => userGoals(r)[1] === 0).length, {}, "add"],
    ["cup.comebackWins", wins.filter(trailed).length, {}, "add"],
    ["cup.titles", champion ? 1 : 0, {}, "add"],
    ["cup.titles", champion ? 1 : 0, { level: s.cfg.level }, "add"],
    ["cup.finals", ms.some((r) => r.round >= Math.log2(s.cfg.size) - 1) ? 1 : 0, {}, "add"],
    ["cup.noConcedeTitles", champion && ms.every((r) => userGoals(r)[1] === 0) ? 1 : 0, {}, "add"],
    ["cup.bestEraSpread", new Set(s.team.map((c) => eraOfSeason(c.season))).size],
    ["cup.bestEraSpreadTitle", champion ? new Set(s.team.map((c) => eraOfSeason(c.season))).size : 0],
    ["cup.bestLeagueSpread", new Set(s.team.map((c) => c.league)).size],
    ["cup.shootoutWins", wins.filter((r) => r.pens).length, {}, "add"],
    ["cup.extraTimeWins", wins.filter((r) => r.extraTime && !r.pens).length, {}, "add"],
    ["cup.bestPlayerGoalsInCup", Math.max(0, ...tally.values())],
    ["cup.hatTricks", hatTricks, {}, "add"],
    ["cup.bestSameClub", Math.max(0, ...clubs.values())],
    ["cup.bestGoalMargin", Math.max(0, ...wins.map((r) => userGoals(r)[0] - userGoals(r)[1]))],
    ["cup.bestGoalsInTie", Math.max(0, ...ms.map((r) => userGoals(r)[0]))],
    ["cup.bestFinalGoals", Math.max(0, ...ms.filter((r) => r.round >= Math.log2(s.cfg.size) - 1).map((r) => userGoals(r)[0]))],
    ["cup.bestIconsInXI", s.team.filter((c) => c.tier === "icon").length],
    ["cup.bestTeamRating", s.teams["you"]?.rating.overall ?? 0],
    ["cup.bestCleanSheetStreak", bestClean],
    ["cup.bestScoringStreak", bestScore],
    ["cup.titlesWithU21", champion && s.team.some((c) => c.age <= 21) ? 1 : 0, {}, "add"],
    ["global.totalWins", wins.length, {}, "add"],
    ["global.totalGoals", ms.reduce((a, r) => a + userGoals(r)[0], 0), {}, "add"],
    ["global.totalCleanSheets", ms.filter((r) => userGoals(r)[1] === 0).length, {}, "add"],
    ["cup.boostsUsed", s.userBoostsUsed.length, {}, "add"],
    // One pack per drafted slot plus every reroll pack opened.
    ["cup.packsOpened", s.team.length + Math.max(0, startingRerolls(s.cfg) - s.rerolls), {}, "add"],
  ]);
  recordPlayedToday();
  const me = s.teams["you"]?.rating.overall;
  if (me !== undefined) {
    const upsets = wins.map((r) => (s.teams[r.home === "you" ? r.away : r.home]?.rating.overall ?? me) - me);
    recordMetric("cup.bestRatingUpset", Math.max(0, ...upsets));
  }
  recordDistinct("global.distinctModesPlayed", ["cup"]);
  recordTeamMetrics(s.team.map((c) => ({ pid: c.pid, name: c.name, club: c.club, league: c.league, season: c.season, age: c.age, rating: c.rating, tier: c.tier, nat: c.nat })), champion);
}

export function recordDuelMetrics(o: {
  won: boolean; vsCpu: boolean; margin: number; profit?: number; teamSize: number; mode: string;
  team?: TeamMember[]; oppTeam?: TeamMember[]; teamValueM?: number; playersSold?: number; daily?: boolean;
  cluesBought?: number; heldFullTerm?: number; bargains?: number; trailedLate?: boolean;
}): void {
  recordPlayedToday();
  if (o.won) {
    recordMetrics([
      ["duel.winsNoClue", o.cluesBought === 0 ? 1 : 0, {}, "add"],
      ["duel.bargainWins", o.bargains ?? 0, {}, "add"],
      ["duel.comebackWins", o.trailedLate ? 1 : 0, {}, "add"],
    ]);
    const avg = (t?: TeamMember[]) => {
      const rs = (t ?? []).map((m) => m.rating ?? overallOf(m.pid, m.season) ?? 0).filter(Boolean);
      return rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : undefined;
    };
    const mine = avg(o.team), theirs = avg(o.oppTeam);
    if (mine !== undefined && theirs !== undefined && mine < theirs)
      recordMetric("duel.underdogWins", 1, {}, "add");
  }
  recordMetric("duel.playersHeldFullTerm", o.heldFullTerm ?? 0);
  const mode = o.mode === "progressive" ? "one-a-season" : "classic";
  if (o.won) {
    recordMetrics([
      ["duel.wins", 1, {}, "add"],
      ["duel.wins", 1, { vs: o.vsCpu ? "cpu" : "human", size: o.teamSize }, "add"],
      ["duel.wins", 1, { mode }, "add"],
      ["duel.wins", 1, { size: o.teamSize }, "add"],
      ["global.totalWins", 1, {}, "add"],
      ["global.friendWins", o.vsCpu ? 0 : 1, {}, "add"],
    ]);
    // Win streak tracked as a metric-side counter reset on a loss.
    const streak = (Number(localStorageSafe("tm-duel-streak")) || 0) + 1;
    localStorageSafe("tm-duel-streak", String(streak));
    recordMetric("duel.bestWinStreak", streak);
  } else localStorageSafe("tm-duel-streak", "0");
  recordMetrics([
    ["duel.bestMarginM", o.won ? o.margin : 0],
    ["duel.bestProfitM", o.profit ?? 0],
    ["global.cumulativeProfitM", Math.max(0, o.profit ?? 0), {}, "add"],
    ["duel.bestTeamValueM", o.teamValueM ?? 0],
    ["duel.playersSold", o.playersSold ?? 0, {}, "add"],
    ["duel.winsByUnder1M", o.won && o.margin < 1 ? 1 : 0, {}, "add"],
  ]);
  if (o.team?.length) {
    const ratings = o.team.map((m) => m.rating ?? overallOf(m.pid, m.season) ?? 0).filter(Boolean);
    if (ratings.length) recordMetric("duel.bestTeamRating", ratings.reduce((a, b) => a + b, 0) / ratings.length);
    recordMetric("duel.bestIconsInTeam", o.team.filter((m) => (m.tier ?? ratingTier(m.rating ?? overallOf(m.pid, m.season) ?? 0)) === "icon").length);
    const clubs = new Map<string, number>();
    for (const m of o.team) clubs.set(m.club, (clubs.get(m.club) ?? 0) + 1);
    recordMetric("duel.bestSameClub", Math.max(0, ...clubs.values()));
    recordMetric("duel.bestDistinctNations", new Set(o.team.map((m) => m.nat).filter(Boolean)).size);
    if (o.won) {
      recordDistinct("duel.distinctLeaguesWon", o.team.map((m) => m.league).filter(Boolean) as string[]);
      recordDistinct("duel.distinctErasWon", o.team.map((m) => m.season ? Math.floor(m.season / 10) * 10 : "").filter(Boolean));
      if (o.team.some((m) => (m.age ?? 99) <= 21)) recordMetric("duel.winsWithU21", 1, {}, "add");
      if (o.team.some((m) => (m.age ?? 0) >= 35)) recordMetric("duel.winsWith35Plus", 1, {}, "add");
    }
    recordTeamMetrics(o.team, o.won);
  }
  recordDistinct("global.distinctModesPlayed", ["duel"]);
  if (o.daily) {
    recordMetrics([
      ["daily.bestMarginM", o.won ? o.margin : 0],
    ]);
    if (o.team?.length) {
      const ratings = o.team.map((m) => m.rating ?? overallOf(m.pid, m.season) ?? 0).filter(Boolean);
      if (ratings.length) recordMetric("daily.bestTeamRating", ratings.reduce((a, b) => a + b, 0) / ratings.length);
    }
  }
}
function localStorageSafe(key: string, set?: string): string | null {
  try {
    if (typeof localStorage === "undefined") return null;
    if (set !== undefined) { localStorage.setItem(key, set); return set; }
    return localStorage.getItem(key);
  } catch { return null; }
}

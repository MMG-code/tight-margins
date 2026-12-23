// Achievement evaluators: what a finished cup or duel has earned. These need
// the player data, so only the game modes import this file. The list, the
// saved unlocks and the toast live in achievementStore.ts. The Long Haul has
// its own file, careerAchievements.ts, so other modes skip the career data.
import type { CupState, MatchResult } from "./draftcup";
import { eraOfSeason, userMatches, userGoals } from "./draftcup";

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

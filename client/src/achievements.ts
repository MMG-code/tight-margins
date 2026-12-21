// Achievements: definitions, persistence and pure evaluators.
// Persistence is localStorage "tm-achievements-v1" (id -> ISO date). If storage
// is missing, blocked or corrupt we fall back to an in-memory map and never throw.
import type { CupState, MatchResult } from "./draftcup";
import { eraOfSeason, userMatches, userGoals } from "./draftcup";
import { LEAGUE_NAMES, LEAGUE_TIER } from "./career";
import type { Career, LeagueId } from "./career";

export type AchievementMode = "duel" | "cup" | "career" | "global";
export interface Achievement {
  id: string; // ids "clean_sheet", "comeback", "cup_winner" unlock Draft Cup boosts, keep them
  title: string;
  blurb: string;
  mode: AchievementMode;
  secret?: boolean;
}

export const MODE_LABELS: Record<AchievementMode, string> = {
  duel: "Duel", cup: "Draft Cup", career: "Long Haul", global: "Collection",
};

export const ACHIEVEMENTS: Achievement[] = [
  // Duel
  { id: "first_win", mode: "duel", title: "Off the Mark", blurb: "Win your first duel." },
  { id: "win_cpu_7", mode: "duel", title: "Small-Sided Boss", blurb: "Beat the CPU in a 7-a-side duel." },
  { id: "win_cpu_11", mode: "duel", title: "Full Strength", blurb: "Beat the CPU in an 11-a-side duel." },
  { id: "big_margin", mode: "duel", title: "Fat Profit", blurb: "Win a duel by a margin of £20m or more." },
  { id: "landslide", mode: "duel", title: "Daylight Robbery", blurb: "Win a duel by a margin of £60m or more." },
  { id: "beat_human", mode: "duel", title: "Bragging Rights", blurb: "Beat a real person in a duel." },
  // Draft Cup
  { id: "first_blood", mode: "cup", title: "First Blood", blurb: "Win any Draft Cup tie." },
  { id: "clean_sheet", mode: "cup", title: "Shut the Door", blurb: "Win a cup tie without conceding. Unlocks Wall of Gloves." },
  { id: "comeback", mode: "cup", title: "Never Say Die", blurb: "Win a cup tie after trailing. Unlocks Maestro." },
  { id: "cup_winner", mode: "cup", title: "Cup Winners", blurb: "Win a Draft Cup. Unlocks Golden Touch." },
  { id: "finalist", mode: "cup", title: "Wembley Way", blurb: "Reach a cup final." },
  { id: "invincible", mode: "cup", title: "Invincible", blurb: "Win a cup without conceding a single goal." },
  { id: "time_traveller", mode: "cup", title: "Time Traveller", blurb: "Win a cup with players from 4 or more eras." },
  { id: "giant_killer", mode: "cup", title: "Giant Killer", blurb: "Beat a side rated 4 or more points above you." },
  { id: "shootout_hero", mode: "cup", title: "Nerves of Steel", blurb: "Win a tie on penalties." },
  { id: "golden_boot", mode: "cup", title: "Golden Boot", blurb: "Have one player score 5 or more in a single cup." },
  { id: "legend_slayer", mode: "cup", title: "Legend Slayer", blurb: "Win a cup on Legend difficulty." },
  { id: "one_club_lads", mode: "cup", title: "One Club Lads", blurb: "Draft 5 or more players from the same club." },
  { id: "sunday_best", mode: "cup", title: "Sunday Best", blurb: "Win a cup tie by 4 or more goals." },
  { id: "goal_fest", mode: "cup", title: "Goal Fest", blurb: "Score 5 or more in a single cup tie." },
  { id: "extra_time_hero", mode: "cup", title: "Extra Time Hero", blurb: "Win a tie in extra time, no penalties needed." },
  { id: "icon_xi", mode: "cup", title: "Icon Collector", blurb: "Draft 3 or more icons in one XI." },
  // Long Haul career
  { id: "first_career", mode: "career", title: "Gaffer", blurb: "Finish your first season as a manager." },
  { id: "promotion", mode: "career", title: "Going Up", blurb: "Win promotion to a higher league." },
  { id: "champion", mode: "career", title: "Champions", blurb: "Win a league title." },
  { id: "trophy_cabinet", mode: "career", title: "Trophy Cabinet", blurb: "Win 3 league titles in one career." },
  { id: "five_seasons", mode: "career", title: "Settling In", blurb: "Complete 5 seasons in one career." },
  { id: "veteran", mode: "career", title: "Long Servant", blurb: "Complete 10 seasons in one career." },
  { id: "top_flight", mode: "career", title: "Top Table", blurb: "Manage in a top-flight league." },
  { id: "abroad", mode: "career", title: "Continental", blurb: "Manage a club outside England." },
  { id: "giant_wage", mode: "career", title: "Big Name, Big Wage", blurb: "Have a player on £300k a week or more." },
  { id: "deep_pockets", mode: "career", title: "Deep Pockets", blurb: "Hold a club balance of £100m or more." },
  { id: "the_sack", mode: "career", title: "The Sack", blurb: "Get sacked. It happens to the best.", secret: true },
  // Collection
  { id: "all_rounder", mode: "global", title: "All-Rounder", blurb: "Earn something in Duel, Draft Cup and Long Haul." },
  { id: "ten_up", mode: "global", title: "Ten Up", blurb: "Unlock 10 achievements." },
  { id: "boost_collector", mode: "global", title: "Boost Collector", blurb: "Unlock all three Draft Cup boosts." },
  { id: "completionist", mode: "global", title: "Completionist", blurb: "Unlock every other achievement.", secret: true },
  // Who Am I? (Guess Who quiz)
  { id: "guess_first", mode: "global", title: "Name Dropper", blurb: "Guess a mystery player in Who Am I?" },
  { id: "guess_perfect", mode: "global", title: "Instant Recall", blurb: "Name a mystery player from the very first clue." },
  { id: "guess_streak5", mode: "global", title: "Five Alive", blurb: "Guess 5 mystery players in a row." },
  { id: "guess_daily", mode: "global", title: "Daily Habit", blurb: "Play the Daily Guess Who." },
  { id: "guess_flawless", mode: "global", title: "Full Marks", blurb: "Get all 5 players right in one Who Am I? game." },
  { id: "guess_hard", mode: "global", title: "Deep Cut", blurb: "Guess a mystery player on Hard difficulty." },
];

export const achievementById = (id: string): Achievement | undefined => ACHIEVEMENTS.find((a) => a.id === id);

// ---------------------------------------------------------------- persistence
const KEY = "tm-achievements-v1";
let memory: Record<string, string> = {};
let cache: Record<string, string> | null = null;
const listeners = new Set<(a: Achievement) => void>();

function store(): Storage | null {
  try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; }
}
function load(): Record<string, string> {
  if (cache) return cache;
  let out: Record<string, string> = {};
  try {
    const raw = store()?.getItem(KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v === "string" && achievementById(k)) out[k] = v;
        }
      }
    } else out = { ...memory };
  } catch { out = { ...memory }; }
  cache = out;
  return out;
}
function save(m: Record<string, string>): void {
  memory = { ...m };
  try { store()?.setItem(KEY, JSON.stringify(m)); } catch { /* quota or blocked: memory still holds it */ }
}
/** Test hook: drop the cache so the next read re-reads storage. */
export function reloadAchievements(): void { cache = null; }
/** Test and "reset progress" hook. */
export function resetAchievements(): void {
  cache = {}; memory = {};
  try { store()?.removeItem(KEY); } catch { /* ignore */ }
}

export function unlockedIds(): string[] { return Object.keys(load()); }
/** ISO date an achievement was unlocked, if it was. */
export function unlockedAt(id: string): string | undefined { return load()[id]; }

/** Unlock one achievement. Returns true if it was new. Fires subscribers (toast). */
export function award(id: string): boolean {
  const a = achievementById(id);
  if (!a) return false;
  const m = load();
  if (m[id]) return false;
  m[id] = new Date().toISOString();
  save(m);
  for (const fn of [...listeners]) { try { fn(a); } catch { /* a bad listener never breaks the game */ } }
  // Collection achievements follow from the others.
  for (const g of evaluateGlobal(Object.keys(m))) if (!m[g]) award(g);
  return true;
}
/** Award several; returns the ids that were new. */
export function awardMany(ids: string[]): string[] {
  const fresh: string[] = [];
  for (const id of ids) if (award(id)) fresh.push(id);
  return fresh;
}
export function subscribe(fn: (a: Achievement) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

// ---------------------------------------------------------------- evaluators (pure)
const BOOST_UNLOCKS = ["clean_sheet", "comeback", "cup_winner"];

/** Collection achievements from a set of unlocked ids. Pure. */
export function evaluateGlobal(have: string[]): string[] {
  const has = new Set(have);
  const out: string[] = [];
  const modes = new Set([...has].map((id) => achievementById(id)?.mode));
  if (modes.has("duel") && modes.has("cup") && modes.has("career")) out.push("all_rounder");
  if ([...has].filter((i) => achievementById(i)).length >= 10) out.push("ten_up");
  if (BOOST_UNLOCKS.every((i) => has.has(i))) out.push("boost_collector");
  if (ACHIEVEMENTS.every((a) => a.id === "completionist" || has.has(a.id) || out.includes(a.id))) out.push("completionist");
  return out;
}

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

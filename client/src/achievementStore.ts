// Achievement list, saved unlocks and the toast subscription. No engine or
// dataset imports: the hub loads this file through AchievementToaster, and
// anything imported here is downloaded on the very first screen.
// Persistence is localStorage "tm-achievements-v1" (id -> ISO date). If storage
// is missing, blocked or corrupt we fall back to an in-memory map and never throw.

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

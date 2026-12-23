// Daily Challenge: one seeded duel, cup and mystery player per day, the
// same for everyone, with a local streak/record and spoiler-free share
// cards. Pure logic + a guarded localStorage store; no engine or dataset
// imports, so the hub can read it without loading any game chunk.
//
// The Daily Cup (DraftCup.tsx) and Daily Guess Who (guesswho.ts) already
// seed themselves from the date; this module adds the missing Daily Duel
// plan and the shared record that ties the three together. Dates are UTC
// (toISOString), matching the existing dailies, so "today" flips at the
// same moment for every player worldwide.
//
// Design/animation treatment is Gamer's lane: this file only supplies the
// data (plan, status, streak, share text) behind existing ticket/panel
// styling. Nothing here assumes a theme.

import { recordMetric, recordPlayedToday } from "./achievementStore";
export type DailyMode = "duel" | "cup" | "guess";
export const DAILY_MODES: DailyMode[] = ["duel", "cup", "guess"];
export const DAILY_MODE_LABEL: Record<DailyMode, string> = {
  duel: "Daily Duel",
  cup: "Daily Cup",
  guess: "Daily Guess Who",
};

/** UTC date key, e.g. "2026-12-21". Same convention as the other dailies. */
export const todayIso = () => new Date().toISOString().slice(0, 10);

/** FNV-1a, identical to draftcup.ts/guesswho.ts seedFromString. */
export function seedFromString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Mulberry32 step on a boxed state, identical to draftcup.ts/guesswho.ts rand. */
export function rand(s: { r: number }): number {
  s.r = (s.r + 0x6d2b79f5) >>> 0;
  let t = s.r;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Deterministic variant picker that does not consume an RNG stream. */
export function variant<T>(key: string, options: readonly T[]): T {
  return options[seedFromString(key) % options.length] as T;
}

// ------------------------------------------------------------------ duel plan
export interface DailyDuelPlan {
  date: string;
  /** Seed for game.ts newGame({ seed }): same deal, clues and CPU for everyone. */
  seed: number;
  mode: "classic" | "progressive";
  teamSize: 7 | 11;
  /** Core leagues only, so the daily never waits on the extra-leagues chunk. */
  leagues: string[];
  packs: string[];
  /** 0..1 position in the valid span list; resolved against the engine. */
  spanPick: number;
  tierLabel: string;
  tierMult: number;
}

const LEAGUE_SETS: string[][] = [
  ["PL"], ["PL", "ES"], ["ES"], ["DE", "IT"], ["PL", "ES", "DE", "IT", "FR"],
  ["IT"], ["FR", "ES"], ["DE"], ["PL", "DE"], ["FR"],
];
const PACK_SETS: string[][] = [
  ["p90", "p95", "p00", "p10", "p20"],
  ["p95", "p00", "p10", "p20"],
  ["p00", "p10", "p20"],
  ["p90", "p95", "p00"],
  ["p10", "p20"],
  ["p95", "p00", "p10"],
];
const TIERS = [
  { label: "Tight", mult: 0.85 },
  { label: "Standard", mult: 1.3 },
  { label: "Splash", mult: 2.2 },
] as const;

/** The day's duel settings. Pure function of the date: same for everyone. */
export function dailyDuelPlan(date: string): DailyDuelPlan {
  const seed = seedFromString(`duel-${date}`);
  const r = { r: seed };
  const mode = rand(r) < 0.5 ? "classic" : "progressive";
  const teamSize = rand(r) < 0.65 ? 7 : 11;
  const leagues = [...(LEAGUE_SETS[Math.floor(rand(r) * LEAGUE_SETS.length)] as string[])];
  const packs = [...(PACK_SETS[Math.floor(rand(r) * PACK_SETS.length)] as string[])];
  const spanPick = rand(r);
  const tier = TIERS[Math.floor(rand(r) * TIERS.length)] as (typeof TIERS)[number];
  return { date, seed, mode, teamSize, leagues, packs, spanPick, tierLabel: tier.label, tierMult: tier.mult };
}

/** Pick the span start for a plan from the engine's valid list. */
export function spanForPlan(plan: DailyDuelPlan, validStarts: number[]): number | null {
  if (!validStarts.length) return null;
  const idx = Math.min(validStarts.length - 1, Math.floor(plan.spanPick * validStarts.length));
  return validStarts[idx] as number;
}

// ------------------------------------------------------------------ record
export interface DailyResult {
  /** true = won/solved/champions, false = lost, undefined = played, no verdict. */
  won?: boolean;
  /** Short spoiler-free label, e.g. "Won by £12.4m", "Out in the Semi-final", "Solved in 4". */
  label: string;
}
export interface DailyRecord {
  v: 1;
  days: Record<string, Partial<Record<DailyMode, DailyResult>>>;
}
export const emptyRecord = (): DailyRecord => ({ v: 1, days: {} });

/**
 * Record a finished daily. The first result of the day sticks (one attempt
 * counts, replays are for fun), so the returned record is unchanged when
 * that mode was already recorded that day.
 */
export function recordResult(
  rec: DailyRecord, date: string, mode: DailyMode, result: DailyResult,
): { rec: DailyRecord; recorded: boolean } {
  if (rec.days[date]?.[mode]) return { rec, recorded: false };
  const next: DailyRecord = { v: 1, days: { ...rec.days, [date]: { ...rec.days[date], [mode]: result } } };
  return { rec: next, recorded: true };
}

const DAY_MS = 86400000;
const dayNum = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
const dateOf = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);
const playedOn = (rec: DailyRecord, date: string) =>
  DAILY_MODES.some((m) => rec.days[date]?.[m]);

export interface DailyStats {
  /** Consecutive days with at least one daily finished, ending today or yesterday. */
  streak: number;
  bestStreak: number;
  daysPlayed: number;
  /** Days where all three dailies were finished. */
  fullDays: number;
  perMode: Record<DailyMode, { played: number; won: number }>;
}

export function dailyStats(rec: DailyRecord, today: string): DailyStats {
  const perMode: DailyStats["perMode"] = {
    duel: { played: 0, won: 0 }, cup: { played: 0, won: 0 }, guess: { played: 0, won: 0 },
  };
  let fullDays = 0;
  const playedDays: number[] = [];
  for (const [date, modes] of Object.entries(rec.days)) {
    let any = false;
    let all = true;
    for (const m of DAILY_MODES) {
      const r = modes[m];
      if (r) { any = true; perMode[m].played++; if (r.won) perMode[m].won++; }
      else all = false;
    }
    if (any) playedDays.push(dayNum(date));
    if (all) fullDays++;
  }
  playedDays.sort((a, b) => a - b);
  let bestStreak = 0;
  let run = 0;
  let prev = -Infinity;
  for (const n of playedDays) {
    run = n === prev + 1 ? run + 1 : 1;
    if (run > bestStreak) bestStreak = run;
    prev = n;
  }
  // Current streak: count back from today, or yesterday if today is unplayed
  // (the streak is still alive until the day ends).
  let streak = 0;
  let cursor = dayNum(today);
  if (!playedOn(rec, dateOf(cursor))) cursor--;
  while (playedOn(rec, dateOf(cursor))) { streak++; cursor--; }
  return { streak, bestStreak, daysPlayed: playedDays.length, fullDays, perMode };
}

// ------------------------------------------------------------------ store
const KEY = "tm-daily-record-v1";
export function loadRecord(): DailyRecord {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyRecord();
    const parsed = JSON.parse(raw) as DailyRecord;
    if (!parsed || parsed.v !== 1 || typeof parsed.days !== "object" || !parsed.days) return emptyRecord();
    return parsed;
  } catch { return emptyRecord(); }
}
export function saveRecord(rec: DailyRecord): void {
  try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch { /* storage blocked/full */ }
}
/** Load, record (first result sticks), save. Returns the stored record. */
export function recordDaily(date: string, mode: DailyMode, result: DailyResult): DailyRecord {
  const { rec, recorded } = recordResult(loadRecord(), date, mode, result);
  if (recorded) {
    saveRecord(rec);
    try {
      const stats = dailyStats(rec, date);
      recordMetric("daily.bestPlayStreakDays", stats.bestStreak);
      recordPlayedToday();
      if (mode === "duel") {
        recordMetric("daily.played", 1, {}, "add");
        if (result.won) recordMetric("daily.wins", 1, {}, "add");
        // Consecutive Daily Duel wins, by calendar day.
        let streak = 0;
        for (let n = dayNum(date); rec.days[dateOf(n)]?.duel?.won; n--) streak++;
        recordMetric("daily.bestWinStreak", streak);
        if (streak >= 7) {
          // A perfect week is counted once per ISO week it completes in.
          const d = new Date(`${date}T00:00:00Z`);
          const week = `${d.getUTCFullYear()}-W${Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)}`;
          const seenKey = "tm-daily-perfect-weeks";
          let seen: string[] = [];
          try { seen = JSON.parse(localStorage.getItem(seenKey) ?? "[]") as string[]; } catch { seen = []; }
          if (!seen.includes(week)) {
            seen.push(week);
            try { localStorage.setItem(seenKey, JSON.stringify(seen)); } catch { /* ignore */ }
            recordMetric("daily.perfectWeeks", 1, {}, "add");
          }
        }
      }
      const day = rec.days[date] ?? {};
      if (day.duel && day.guess) recordMetric("daily.bothModesSameDay", 1, {}, "add");
    } catch { /* metrics never block */ }
  }
  return rec;
}

// ------------------------------------------------------------------ share cards
const square = (r: DailyResult | undefined) => (!r ? "⬜" : r.won === true ? "🟩" : r.won === false ? "🟥" : "🟨");

/**
 * Spoiler-free combined card for the day: one square per daily plus the
 * labels the player earned. Safe to paste anywhere; no answers in it.
 */
export function dailyShareText(date: string, rec: DailyRecord): string {
  const day = rec.days[date] ?? {};
  const stats = dailyStats(rec, date);
  const lines = [
    `TIGHT MARGINS DAILY · ${date}`,
    DAILY_MODES.map((m) => square(day[m])).join(""),
    ...DAILY_MODES.filter((m) => day[m]).map((m) => `${DAILY_MODE_LABEL[m]}: ${day[m]!.label}`),
    stats.streak > 1 ? `${stats.streak}-day streak. Same cards for everyone — beat that.` : "Same cards for everyone today. Beat that.",
  ];
  return lines.join("\n");
}

/** Header line for a mode's own share card when it was today's daily. */
export function dailyShareHeader(date: string, mode: DailyMode, rec: DailyRecord): string {
  const stats = dailyStats(rec, date);
  const streak = stats.streak > 1 ? ` · ${stats.streak}-day streak` : "";
  return `${DAILY_MODE_LABEL[mode]} · ${date}${streak}`;
}

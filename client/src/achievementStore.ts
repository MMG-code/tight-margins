// Achievement catalogue (400), saved unlocks, generic metric store and toast
// subscription. No engine/dataset imports: hub loads this on first screen.
import { ACHIEVEMENT_CATALOGUE, type AchievementCategory, type AchievementTier } from "./achievementCatalogue";
export type { AchievementCategory, AchievementTier };
export type AchievementMode = "duel" | "cup" | "career" | "global";
export interface Achievement {
  id: string; title: string; blurb: string; mode: AchievementMode;
  category: AchievementCategory; tier: AchievementTier; metric: string;
  target: number; filter: Record<string, string | number | string[]>; secret?: boolean;
}
export const MODE_LABELS: Record<AchievementMode, string> = {
  duel: "Duel", cup: "Draft Cup", career: "Long Haul", global: "Collection",
};
export const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  duel: "Duel", cup: "Draft Cup", career: "Long Haul", global: "Collection",
  guess: "Who Am I?", daily: "Daily", legends: "Legends & Teams",
};
const modeOf = (c: AchievementCategory): AchievementMode =>
  c === "duel" || c === "cup" || c === "career" ? c : "global";
export const ACHIEVEMENTS: Achievement[] = ACHIEVEMENT_CATALOGUE.map((a) => ({ ...a, mode: modeOf(a.category) }));
const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
export const achievementById = (id: string) => BY_ID.get(id);

const KEY = "tm-achievements-v1";
const MKEY = "tm-achievement-metrics-v1";
let memory: Record<string, string> = {};
let cache: Record<string, string> | null = null;
let metricMemory: Record<string, number> = {};
let metricCache: Record<string, number> | null = null;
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
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>))
          if (typeof v === "string" && BY_ID.has(k)) out[k] = v;
    } else out = { ...memory };
  } catch { out = { ...memory }; }
  cache = out; return out;
}
function save(m: Record<string, string>): void {
  memory = { ...m };
  try { store()?.setItem(KEY, JSON.stringify(m)); } catch { /* memory holds it */ }
}
function loadMetrics(): Record<string, number> {
  if (metricCache) return metricCache;
  let out: Record<string, number> = {};
  try {
    const raw = store()?.getItem(MKEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>))
          if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    } else out = { ...metricMemory };
  } catch { out = { ...metricMemory }; }
  metricCache = out; return out;
}
function saveMetrics(m: Record<string, number>): void {
  metricMemory = { ...m };
  try { store()?.setItem(MKEY, JSON.stringify(m)); } catch { /* memory holds it */ }
}
export function reloadAchievements(): void { cache = null; metricCache = null; }
export function resetAchievements(): void {
  cache = {}; memory = {}; metricCache = {}; metricMemory = {};
  try { store()?.removeItem(KEY); store()?.removeItem(MKEY); } catch { /* ignore */ }
}
export function unlockedIds(): string[] { return Object.keys(load()); }
export function unlockedAt(id: string): string | undefined { return load()[id]; }
export function metricValue(key: string): number { return loadMetrics()[key] ?? 0; }
export function allMetrics(): Record<string, number> { return { ...loadMetrics() }; }

export function award(id: string): boolean {
  const a = BY_ID.get(id); if (!a) return false;
  const m = load(); if (m[id]) return false;
  m[id] = new Date().toISOString(); save(m);
  for (const fn of [...listeners]) { try { fn(a); } catch { /* listener never breaks game */ } }
  // Collection follows from unlock count / modes / boosts.
  const have = Object.keys(m);
  recordMetric("global.unlocked", have.length, {}, "best", false);
  recordMetric("global.unlockedExcludingSelf", have.filter((i) => i !== "completionist").length, {}, "set", false);
  recordMetric("global.boostUnlocks", BOOST_UNLOCKS.filter((i) => m[i]).length, {}, "set", false);
  const cats = new Set(have.map((i) => BY_ID.get(i)?.category));
  recordMetric("global.modesWithUnlock", ["duel", "cup", "career"].filter((c) => cats.has(c as AchievementCategory)).length, {}, "set", false);
  for (const g of evaluateGlobal(have)) if (!m[g]) award(g);
  return true;
}
export function awardMany(ids: string[]): string[] {
  const fresh: string[] = [];
  for (const id of ids) if (award(id)) fresh.push(id);
  return fresh;
}
export function subscribe(fn: (a: Achievement) => void): () => void {
  listeners.add(fn); return () => { listeners.delete(fn); };
}

const BOOST_UNLOCKS = ["clean_sheet", "comeback", "cup_winner"];
export function evaluateGlobal(have: string[]): string[] {
  const has = new Set(have); const out: string[] = [];
  const cats = new Set([...has].map((id) => BY_ID.get(id)?.category));
  if (cats.has("duel") && cats.has("cup") && cats.has("career")) out.push("all_rounder");
  if ([...has].filter((i) => BY_ID.has(i)).length >= 10) out.push("ten_up");
  if (BOOST_UNLOCKS.every((i) => has.has(i))) out.push("boost_collector");
  if (ACHIEVEMENTS.every((a) => a.id === "completionist" || has.has(a.id) || out.includes(a.id))) out.push("completionist");
  return out;
}

// ---------------------------------------------------------- generic metrics
export type MetricFilter = Record<string, string | number | string[] | undefined>;
export const metricKey = (metric: string, filter: MetricFilter = {}) =>
  metric + "|" + Object.entries(filter).filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join("+") : v}`).join(",");
const LOWER_IS_BETTER = new Set(["career.fewestConcededSeason"]);
/** Record a metric and award every catalogue entry it satisfies.
 *  kind: add = counter, best = keep highest (lowest for fewest-conceded),
 *  set = distinct-count style absolute value. Returns newly unlocked ids. */
export function recordMetric(
  metric: string, value: number, filter: MetricFilter = {},
  kind: "add" | "best" | "set" = "best", evaluate = true,
): string[] {
  if (!Number.isFinite(value)) return [];
  const m = loadMetrics(); const key = metricKey(metric, filter);
  const prev = m[key];
  m[key] = kind === "add" ? (prev ?? 0) + value
    : kind === "set" ? value
    : prev === undefined ? value
    : LOWER_IS_BETTER.has(metric) ? Math.min(prev, value) : Math.max(prev, value);
  saveMetrics(m);
  if (!evaluate) return [];
  const fresh: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (a.metric !== metric) continue;
    // Entry filter must be a subset of the recorded filter (or exact key).
    const ok = Object.entries(a.filter).every(([k, v]) => String(filter[k]) === String(v));
    if (!ok) continue;
    const v = m[metricKey(a.metric, a.filter)] ?? (Object.keys(a.filter).length === 0 ? m[key] : undefined);
    if (v === undefined) continue;
    if (LOWER_IS_BETTER.has(metric) ? v <= a.target : v >= a.target)
      if (award(a.id)) fresh.push(a.id);
  }
  return fresh;
}
/** Convenience: several metrics at once. */
export function recordMetrics(rows: [string, number, MetricFilter?, ("add"|"best"|"set")?][]): string[] {
  const out: string[] = [];
  for (const [metric, value, filter, kind] of rows) out.push(...recordMetric(metric, value, filter ?? {}, kind ?? "best"));
  return out;
}
/** Distinct calendar days with a finished game in any mode. */
export function recordPlayedToday(): void {
  try { recordDistinct("global.distinctDaysPlayed", [new Date().toISOString().slice(0, 10)]); } catch { /* ignore */ }
}
/** Distinct-value set metric (players owned, leagues, nations...), persisted
 *  as a JSON list under a side key; awards on the distinct count. */
export function recordDistinct(metric: string, values: (string | number)[], filter: MetricFilter = {}): string[] {
  const m = loadMetrics(); const sideKey = `set:${metricKey(metric, filter)}`;
  let have: string[] = [];
  try { have = JSON.parse(store()?.getItem(sideKey) ?? "[]") as string[]; } catch { have = []; }
  const set = new Set([...have, ...values.map(String)]);
  try { store()?.setItem(sideKey, JSON.stringify([...set].slice(-2000))); } catch { /* ignore */ }
  void m;
  return recordMetric(metric, set.size, filter, "set");
}

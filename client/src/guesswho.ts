// Who Am I? Pure engine for the Guess Who quiz modes. No React, no DOM.
// Clue ladders are built from the player records (season rows) and, when it is
// loaded, optional profile data (height, foot, birthplace, caps, career).
// Every profile field is optional: with zero profile data the game still plays.
import { ERA_PACKS, allPlayers, poolVersion, type League, type PlayerRec } from "./game";
import { profileOf, type Profile } from "./profiles";

// ------------------------------------------------------------------ rng
export function rand(s: { r: number }): number {
  s.r = (s.r + 0x6d2b79f5) >>> 0;
  let t = s.r;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function seedFromString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ------------------------------------------------------------------ names
const SPECIAL: Record<string, string> = { "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "đ": "d", "ł": "l", "ı": "i", "þ": "th", "ð": "d" };
/** Lower case, accents and punctuation removed, single spaces. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[øæœßđłıþð]/g, (c) => SPECIAL[c] ?? c)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
const PARTICLES = new Set(["de", "van", "von", "da", "di", "dos", "le", "el", "al", "ter", "ten", "der", "du", "la", "del", "den", "do", "das", "bin", "ben"]);
const nameTokens = (name: string) => norm(name).split(" ").filter((t) => t.length >= 3 && !PARTICLES.has(t));
/** True if the text would give away part of the name. */
export function leaks(name: string, text: string): boolean {
  const toks = nameTokens(name);
  if (!toks.length) return false;
  const n = norm(text);
  const words = new Set(n.split(" "));
  return toks.some((t) => words.has(t) || (t.length >= 6 && n.includes(t)));
}
export const sameName = (a: string, b: string) => norm(a) === norm(b) && norm(a) !== "";

// ------------------------------------------------------------------ types
export type Difficulty = "easy" | "medium" | "hard";
export type RoundKind = "ladder" | "career";
export interface PoolCfg { leagues: League[]; eras: string[]; difficulty: Difficulty }
export type ClueKind =
  | "role" | "nation" | "born" | "club" | "stat" | "build" | "peak" | "europe" | "origin" | "caps"
  | "detail" | "other" | "totals" | "path" | "initials" | "shirt";
export interface Stint { club: string; from?: number; to?: number; loan?: boolean }
export interface Clue {
  kind: ClueKind;
  label: string;
  text: string;
  clubs?: string[];
  stints?: Stint[];
  /** Career rounds: how many later stages are still hidden. */
  hidden?: number;
}
export interface Round {
  kind: RoundKind;
  id: string;
  name: string;
  key: string;
  nation: string;
  pos: string;
  born: string;
  stints: Stint[];
  clues: Clue[];
}

const POS_WORD: Record<string, string> = { G: "goalkeeper", D: "defender", M: "midfielder", F: "forward" };
export const seasonLabel = (n: number) => `${n}/${String((n + 1) % 100).padStart(2, "0")}`;
const yearsLabel = (a: number, b: number) => (a === b ? `${a}-${String((a + 1) % 100).padStart(2, "0")}` : `${a}-${String((b + 1) % 100).padStart(2, "0")}`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const num = (v: unknown): number => (typeof v === "number" && isFinite(v) ? v : 0);
// Clue wording: deterministic variants keyed by player+kind, so the same
// player always reads the same way (daily fairness) without consuming the
// round RNG stream that picks clubs. Presentation only; facts unchanged.
const wording = <T,>(p: PlayerRec, kind: string, options: readonly T[]): T =>
  options[seedFromString(`${p.i}:${kind}`) % options.length] as T;
const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");
const listOf = (items: string[]) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

// ------------------------------------------------------------------ fame and pools
const fameCache = new WeakMap<PlayerRec, number>();
/** Fame from the data: peak value, league appearances and European appearances. */
export function fameOf(p: PlayerRec): number {
  const hit = fameCache.get(p);
  if (hit !== undefined) return hit;
  let peak = 0;
  for (const v of Object.values(p.v)) if (typeof v === "number" && v > peak) peak = v;
  let apps = 0, eu = 0;
  for (const r of Object.values(p.s)) { apps += num(r[2]); eu += num(r[21]); }
  const f = Math.log(1 + peak) * 12 + Math.min(apps, 500) / 25 + Math.min(eu, 150) / 10;
  fameCache.set(p, f);
  return f;
}

export const ALL_ERAS = ERA_PACKS.map((e) => e.id);
export const DEFAULT_CFG: PoolCfg = { leagues: ["PL", "ES", "DE", "IT", "FR"], eras: ALL_ERAS, difficulty: "medium" };
export const DIFFICULTY_SHARE: Record<Difficulty, number> = { easy: 0.03, medium: 0.25, hard: 1 };

function seasonOk(eras: string[], season: number): boolean {
  return ERA_PACKS.some((e) => eras.includes(e.id) && season >= e.from && season <= e.to);
}
export function inPool(p: PlayerRec, cfg: Pick<PoolCfg, "leagues" | "eras">): boolean {
  if (!p.n || !norm(p.n)) return false;
  for (const [s, r] of Object.entries(p.s)) {
    if (cfg.leagues.includes(r[10] as League) && seasonOk(cfg.eras, Number(s))) return true;
  }
  if (p.clubRows) {
    for (const [packId, rows] of Object.entries(p.clubRows)) {
      if (!rows || !cfg.leagues.includes(packId as League)) continue;
      for (const s of Object.keys(rows)) if (seasonOk(cfg.eras, Number(s))) return true;
    }
  }
  return false;
}

const poolCache = new Map<string, PlayerRec[]>();
/** Everyone in the chosen leagues and eras, in a fixed order (by id). */
export function poolOf(cfg: Pick<PoolCfg, "leagues" | "eras">): PlayerRec[] {
  const key = `${poolVersion()}|${[...cfg.leagues].sort().join(",")}|${[...cfg.eras].sort().join(",")}`;
  let hit = poolCache.get(key);
  if (!hit) {
    hit = allPlayers().filter((p) => inPool(p, cfg)).sort((a, b) => (a.i < b.i ? -1 : a.i > b.i ? 1 : 0));
    if (poolCache.size > 12) poolCache.clear();
    poolCache.set(key, hit);
  }
  return hit;
}
/** Mystery candidates: the famous slice for the difficulty. */
export function candidatesOf(cfg: PoolCfg): PlayerRec[] {
  const pool = poolOf(cfg);
  if (cfg.difficulty === "hard") return pool;
  const share = DIFFICULTY_SHARE[cfg.difficulty];
  const floor = cfg.difficulty === "easy" ? 30 : 60;
  const n = Math.min(pool.length, Math.max(floor, Math.ceil(pool.length * share)));
  return [...pool].sort((a, b) => fameOf(b) - fameOf(a) || (a.i < b.i ? -1 : 1)).slice(0, n)
    .sort((a, b) => (a.i < b.i ? -1 : a.i > b.i ? 1 : 0));
}

// ------------------------------------------------------------------ record helpers
type Row = PlayerRec["s"][string];
const rowsOf = (p: PlayerRec): [number, Row][] =>
  Object.entries(p.s).filter(([, r]) => !!r[1]).map(([s, r]) => [Number(s), r] as [number, Row]).sort((a, b) => a[0] - b[0]);

/** Clubs in order from season rows, consecutive seasons at one club merged. */
export function stintsFromRows(p: PlayerRec): Stint[] {
  const out: Stint[] = [];
  for (const [season, r] of rowsOf(p)) {
    const last = out[out.length - 1];
    if (last && last.club === r[1] && last.to !== undefined && season - last.to <= 1) last.to = season;
    else out.push({ club: r[1], from: season, to: season });
  }
  return out;
}
/** Career path for display: the longer of the profile career and the season rows. */
export function stintsOf(p: PlayerRec, prof?: Profile): Stint[] {
  const rows = stintsFromRows(p);
  const pc = prof?.career;
  if (Array.isArray(pc)) {
    const names: string[] = [];
    for (const c of pc) if (typeof c === "string" && c && names[names.length - 1] !== c) names.push(c);
    if (names.length > rows.length) {
      const cy = Array.isArray(prof?.cy) ? prof!.cy! : [];
      const loans = new Set(prof?.loans ?? []);
      const aligned = pc.length === names.length;
      return names.map((club, i) => {
        const st: Stint = { club };
        const y = aligned ? cy[i] : 0;
        if (y && y > 1950 && y < 2100) st.from = y;
        if (aligned && loans.has(i)) st.loan = true;
        return st;
      });
    }
  }
  return rows;
}
const decadeOf = (year: number) => Math.floor(year / 10) * 10;
function bornText(d: string): string | null {
  const y = Number(d.slice(0, 4));
  if (!y || y < 1900) return null;
  const k = y % 10;
  return `${k <= 3 ? "early" : k >= 7 ? "late" : "mid"} ${decadeOf(y)}s`;
}
function eraText(rows: [number, Row][]): string {
  const a = decadeOf(rows[0]![0]), b = decadeOf(rows[rows.length - 1]![0]);
  return a === b ? `${a}s` : b - a === 10 ? `${a}s and ${b}s` : `${a}s to ${b}s`;
}
const money = (v: number) => `£${v >= 10 ? Math.round(v) : v.toFixed(1)}m`;

function pickRow(p: PlayerRec, rows: [number, Row][], avoidClub?: string): [number, Row] | null {
  if (!rows.length) return null;
  const score = (r: Row) => (p.p === "G" ? num(r[2]) + num(r[5]) * 0.5 : p.p === "D" ? num(r[2]) * 0.2 + num(r[3]) + num(r[4]) * 0.7 + num(r[5]) * 0.1 : num(r[3]) * 1.2 + num(r[4]) + num(r[2]) * 0.05);
  const ok = rows.filter(([, r]) => num(r[2]) >= 5);
  const pool = ok.length ? ok : rows;
  const sorted = [...pool].sort((a, b) => score(b[1]) - score(a[1]));
  const other = avoidClub ? sorted.find(([, r]) => r[1] !== avoidClub) : undefined;
  return other ?? sorted[0] ?? null;
}
function statClue(p: PlayerRec, season: number, r: Row): Clue | null {
  const apps = num(r[2]);
  if (apps < 1) return null;
  const g = num(r[3]), sv = num(r[15]);
  const a = r[4] == null ? null : num(r[4]); // unknown assists are not 0
  const cs = r[5] == null ? null : num(r[5]); // unknown clean sheets are not 0
  let tail: string;
  if (p.p === "G") {
    tail = cs == null ? `${plural(apps, "game")}${sv > 0 ? ` and ${plural(sv, "save")}` : ""}`
      : `${plural(apps, "game")} and ${plural(cs, "clean sheet")}${sv > 0 ? `, ${plural(sv, "save")}` : ""}`;
  } else if (p.p === "D") {
    tail = `${plural(apps, "game")}, ${plural(g, "goal")}${a == null ? "" : ` and ${plural(a, "assist")}`}${cs != null && cs > 0 ? `, ${plural(cs, "clean sheet")}` : ""}`;
  } else {
    tail = a == null ? `${plural(g, "goal")} in ${plural(apps, "game")}`
      : `${plural(g, "goal")} and ${plural(a, "assist")} in ${plural(apps, "game")}`;
  }
  // Copy contract (guesswho_rig): stat clues start "In YYYY/YY at Club: ".
  return { kind: "stat", label: "One season", text: `In ${seasonLabel(season)} at ${r[1]}: ${tail}.`, clubs: [r[1]] };
}

// ------------------------------------------------------------------ clue ladder
function initialsOf(name: string): string {
  return name.trim().split(/[\s-]+/).filter(Boolean).map((w) => (w[0] ?? "").toUpperCase() + ".").join(" ");
}

interface Ctx { p: PlayerRec; prof?: Profile; rows: [number, Row][]; rng: { r: number } }

function ladderClues(c: Ctx): Clue[] {
  const { p, prof, rows, rng } = c;
  const stints = stintsOf(p, prof);
  const rowClubs = [...new Set(rows.map(([, r]) => r[1]))];
  const statRow = pickRow(p, rows);
  const pickClub = (avoid: string[]): string | null => {
    const left = rowClubs.filter((x) => !avoid.includes(x));
    const from = left.length ? left : rowClubs;
    return from.length ? from[Math.floor(rand(rng) * from.length)]! : null;
  };
  const used = new Set<ClueKind>();
  const shownClubs: string[] = [];
  const out: Clue[] = [];
  const add = (clue: Clue | null): boolean => {
    if (!clue || used.has(clue.kind)) return false;
    if (clue.kind !== "initials" && leaks(p.n, clue.text)) return false;
    used.add(clue.kind);
    out.push(clue);
    return true;
  };

  const role = (): Clue | null => rows.length ? {
    kind: "role", label: "Role",
    text: wording(p, "role", [
      `A ${POS_WORD[p.p] ?? "player"} whose seasons in our data run through the ${eraText(rows)}.`,
      `He played as a ${POS_WORD[p.p] ?? "player"} in the ${eraText(rows)}.`,
      `A ${POS_WORD[p.p] ?? "player"} of the ${eraText(rows)}, with ${plural(rows.length, "season")} on record.`,
    ]),
  } : null;
  const nation = (): Clue | null => p.c ? {
    kind: "nation", label: "Nation",
    text: wording(p, "nation", [
      `He hails from ${p.c}.`,
      `Nationality: ${p.c}. That narrows the map.`,
      `His nationality is listed as ${p.c}.`,
    ]),
  } : null;
  const born = (): Clue | null => {
    const b = bornText(p.d);
    return b ? {
      kind: "born", label: "Born",
      text: wording(p, "born", [`Born in the ${b}.`, `A child of the ${b}, born then and there.`, `His birth decade: the ${b}.`]),
    } : null;
  };
  const club = (): Clue | null => {
    const cl = pickClub(statRow ? [statRow[1][1]] : []);
    if (!cl) return null;
    shownClubs.push(cl);
    return {
      kind: "club", label: "A club", clubs: [cl],
      text: wording(p, "club", [`He played for ${cl}.`, `One of his clubs: ${cl}.`, `He turned out for ${cl} along the way.`]),
    };
  };
  const stat = (): Clue | null => {
    const first = statRow && statClue(p, statRow[0], statRow[1]);
    if (first) return first;
    return null;
  };
  const build = (): Clue | null => {
    const h = num(prof?.h), f = prof?.foot;
    const foot = f === "L" ? "left-footed" : f === "R" ? "right-footed" : f === "B" ? "two-footed" : "";
    if (h >= 140 && h <= 220) {
      const inches = Math.round(h / 2.54);
      const imperial = `${Math.floor(inches / 12)}ft ${inches % 12}in`;
      return { kind: "build", label: "Build", text: `Stands ${Math.round(h)} cm (${imperial}) tall${foot ? ` and is ${foot}` : ""}.` };
    }
    if (foot) return { kind: "build", label: "Build", text: wording(p, "build", [`He is ${foot}.`, `Favours his ${foot === "two-footed" ? "both feet equally" : foot.replace("-footed", " foot")}.`]) };
    return null;
  };
  const detail = (): Clue | null => {
    const sp = prof?.sp;
    return sp && sp.length < 30 ? { kind: "detail", label: "Role in detail", text: `Best known as ${article(sp)} ${sp.toLowerCase()}.` } : null;
  };
  const citizen = (): Clue | null => {
    const cz = prof?.cz;
    return cz && cz.length >= 2 ? { kind: "origin", label: "Citizenship", text: `He holds ${listOf(cz.slice(0, 3))} citizenship.` } : null;
  };
  const peak = (): Clue | null => {
    let best = 0, year = "";
    for (const [y, v] of Object.entries(p.v)) if (typeof v === "number" && v > best) { best = v; year = y; }
    if (best < 0.5) return null;
    return {
      kind: "peak", label: "Peak value",
      text: wording(p, "peak", [
        `At his peak (${year}) the market valued him at about ${money(best)}.`,
        `His highest valuation was roughly ${money(best)} (${year}).`,
        `Peak value about ${money(best)} (${year}). Price tags tell stories.`,
      ]),
    };
  };
  const europe = (): Clue | null => {
    let best: [number, Row] | null = null;
    for (const [s, r] of rows) if (num(r[21]) >= 1 && (!best || num(r[21]) > num(best[1][21]))) best = [s, r];
    if (!best) return null;
    const [s, r] = best;
    const g = num(r[22]);
    return {
      kind: "europe", label: "In Europe", clubs: [r[1]],
      text: wording(p, "europe", [
        `In ${seasonLabel(s)} he played ${plural(num(r[21]), "European game")} for ${r[1]}${g > 0 ? ` and scored ${plural(g, "goal")}` : ""}.`,
        `In ${seasonLabel(s)} he played ${plural(num(r[21]), "European game")} for ${r[1]}${g > 0 ? `, scoring ${plural(g, "goal")}` : ""}.`,
      ]),
    };
  };
  const origin = (): Clue | null => {
    const bc = prof?.bc, bp = prof?.bp;
    if (bp && bc) return { kind: "origin", label: "Birthplace", text: wording(p, "origin", [`Born in ${bp}, ${bc}.`, `He comes from ${bp} in ${bc}.`]) };
    if (bc) return { kind: "origin", label: "Birthplace", text: `Born in ${bc}.` };
    if (bp) return { kind: "origin", label: "Birthplace", text: wording(p, "origin", [`Born in ${bp}.`, `He comes from ${bp}.`]) };
    return null;
  };
  const caps = (): Clue | null => {
    const n = num(prof?.caps), g = num(prof?.ig);
    if (n < 1) return null;
    return {
      kind: "caps", label: "Country",
      text: wording(p, "caps", [
        `${plural(n, "cap")} for his country${g > 0 ? ` and ${plural(g, "international goal")}` : ""}.`,
        `${plural(n, "cap")} for his country${g > 0 ? `, with ${plural(g, "goal")} scored` : ""}.`,
      ]),
    };
  };
  const shirt = (): Clue | null => num(prof?.shirt) > 0 ? {
    kind: "shirt", label: "Shirt",
    text: wording(p, "shirt", [`He often wore the number ${prof!.shirt} shirt.`, `Look for number ${prof!.shirt} on his back.`]),
  } : null;
  const other = (): Clue | null => {
    const avoid = [...shownClubs, ...(statRow ? [statRow[1][1]] : [])];
    const left = rowClubs.filter((x) => !avoid.includes(x));
    if (!left.length) return null;
    const cl = left[Math.floor(rand(rng) * left.length)]!;
    shownClubs.push(cl);
    return {
      kind: "other", label: "Another club", clubs: [cl],
      text: wording(p, "other", [`He also played for ${cl}.`, `Another stop on the journey: ${cl}.`, `${cl} is on his CV too.`]),
    };
  };
  const totals = (): Clue | null => {
    let apps = 0, goals = 0, assists = 0, cs = 0;
    for (const [, r] of rows) { apps += num(r[2]); goals += num(r[3]); assists += num(r[4]); cs += num(r[5]); }
    if (apps < 10) return null;
    const tail = p.p === "G" ? `${plural(apps, "game")} and ${plural(cs, "clean sheet")}` : `${plural(apps, "game")}, ${plural(goals, "goal")} and ${plural(assists, "assist")}`;
    return {
      kind: "totals", label: "Career in the data",
      text: wording(p, "totals", [
        `Across ${plural(rows.length, "season")} in our data: ${tail}.`,
        `His recorded career totals: ${tail}.`,
      ]),
    };
  };
  const path = (): Clue | null => {
    if (stints.length < 2) return null;
    const shown = stints.slice(-8);
    const cut = stints.length - shown.length;
    return {
      kind: "path", label: "Clubs in order",
      text: `${cut ? "His later clubs, in order" : "His clubs, in order"}: ${shown.map((s) => s.club).join(" \u2192 ")}.`,
      stints: shown,
    };
  };
  const initials = (): Clue => {
    const letters = norm(p.n).replace(/ /g, "").length;
    return {
      kind: "initials", label: "Initials",
      text: wording(p, "initials", [
        `Last clue: initials ${initialsOf(p.n)}, ${letters} letters in his name.`,
        `Initials ${initialsOf(p.n)}, ${letters} letters in his name and no spaces.`,
      ]),
    };
  };

  const slots: (() => Clue | null)[][] = [
    [role], [nation], [born], [club], [stat],
    [build, detail, peak, europe, shirt],
    [origin, citizen, caps, other, totals],
    [path, totals, europe, other],
  ];
  for (const slot of slots) for (const f of slot) if (add(f())) break;
  // A late "extra" clue for players with spare data, so rich players get a longer ladder.
  if (out.length < 8) for (const f of [detail, peak, europe, other, totals, caps, shirt, citizen]) if (add(f())) break;
  out.push(initials());
  return out;
}

const CAREER_MAX_STEPS = 6;
function careerClues(c: Ctx): Clue[] | null {
  const { p, prof, rows } = c;
  const stints = stintsOf(p, prof);
  if (stints.length < 3) return null;
  // Path stages: reveal from the start, adding clubs until the whole path is shown.
  const n = stints.length;
  const steps = Math.min(CAREER_MAX_STEPS, n - 1);
  const counts: number[] = [];
  for (let k = 0; k < steps; k++) counts.push(Math.min(n, Math.round(2 + (k * (n - 2)) / Math.max(1, steps - 1))));
  const uniq = [...new Set(counts)];
  if (uniq[uniq.length - 1] !== n) uniq.push(n);
  const out: Clue[] = uniq.map((cnt, i) => ({
    kind: "path" as const,
    label: i === 0 ? "First clubs" : "More of the path",
    text: i === 0
      ? `A ${POS_WORD[p.p] ?? "player"}. His first clubs, in order.`
      : `The path so far, in order.`,
    stints: stints.slice(0, cnt),
    hidden: n - cnt,
  }));
  const tail: Clue[] = [];
  if (p.c) tail.push({ kind: "nation", label: "Nation", text: wording(p, "nation", [`He hails from ${p.c}.`, `Nationality: ${p.c}. That narrows the map.`]) });
  const b = bornText(p.d);
  if (b && rows.length) tail.push({ kind: "born", label: "Born", text: wording(p, "born", [`Born in the ${b}.`, `His birth decade: the ${b}.`]) });
  tail.push({ kind: "initials", label: "Initials", text: `Last clue: initials ${initialsOf(p.n)}, ${norm(p.n).replace(/ /g, "").length} letters in his name.` });
  const all = [...out, ...tail];
  // Leak check on any clue that shows club names or other text.
  for (const cl of all) {
    if (cl.kind === "initials") continue;
    const text = cl.text + " " + (cl.stints ?? []).map((s) => s.club).join(" ");
    if (leaks(p.n, text)) return null;
  }
  return all;
}

/** Build a round for one player, or null if no sensible clue set exists. */
export function buildRound(p: PlayerRec, kind: RoundKind, seed: number, opts: { profiles?: boolean; profile?: Profile } = {}): Round | null {
  if (!p.n || !norm(p.n)) return null;
  const rows = rowsOf(p);
  if (!rows.length) return null;
  const prof = opts.profile ?? (opts.profiles === false ? undefined : profileOf(p.i));
  const rng = { r: seedFromString(`${seed}:${p.i}`) };
  const ctx: Ctx = { p, prof, rows, rng };
  const clues = kind === "career" ? careerClues(ctx) : ladderClues(ctx);
  if (!clues || clues.length < 3) return null;
  return {
    kind, id: p.i, name: p.n, key: norm(p.n), nation: p.c, pos: p.p, born: p.d.slice(0, 4),
    stints: stintsOf(p, prof), clues,
  };
}

export interface GameOpts { kind: RoundKind; cfg: PoolCfg; seed: number; rounds: number; profiles?: boolean }
/** Pick a game's rounds. Deterministic for a seed, and independent of whether profiles are loaded. */
export function buildGame(o: GameOpts): Round[] {
  const cand = candidatesOf(o.cfg);
  const out: Round[] = [];
  if (!cand.length) return out;
  const rng = { r: o.seed >>> 0 };
  const taken = new Set<string>();
  const minClues = o.kind === "career" ? 4 : 6;
  let tries = 0;
  while (out.length < o.rounds && tries < 400) {
    tries++;
    const p = cand[Math.floor(rand(rng) * cand.length)]!;
    const key = norm(p.n);
    if (!key || taken.has(key)) continue;
    // Choice is made on season data alone so profile loading never changes who is picked.
    const probe = buildRound(p, o.kind, o.seed, { profiles: false });
    const need = tries < 150 ? minClues : tries < 300 ? 4 : 3;
    if (!probe || probe.clues.length < need) continue;
    const real = buildRound(p, o.kind, o.seed, { profiles: o.profiles }) ?? probe;
    taken.add(key);
    out.push(real);
  }
  // Career pools can run dry (tiny pools): top up with ladder rounds.
  if (out.length < o.rounds && o.kind === "career") {
    out.push(...buildGame({ ...o, kind: "ladder", rounds: o.rounds - out.length, seed: o.seed ^ 0x9e3779b9 })
      .filter((r) => !taken.has(r.key)));
  }
  return out.slice(0, o.rounds);
}

// ------------------------------------------------------------------ daily
export const dailyCfg: PoolCfg = { leagues: ["PL", "ES", "DE", "IT", "FR"], eras: ALL_ERAS, difficulty: "medium" };
export const dailySeed = (date: string) => seedFromString(`guesswho-${date}`);
export function dailyRound(date: string, profiles = true): Round {
  const seed = dailySeed(date);
  const cfg = dailyCfg;
  let rounds = buildGame({ kind: "ladder", cfg, seed, rounds: 1, profiles });
  if (!rounds.length) rounds = buildGame({ kind: "ladder", cfg: { ...cfg, difficulty: "hard" }, seed, rounds: 1, profiles });
  return rounds[0]!;
}
export const todayIso = () => new Date().toISOString().slice(0, 10);

// ------------------------------------------------------------------ scoring and round state
/** 10 points for the first clue down to 1. Never rises with more clues. */
export const pointsFor = (shown: number): number => Math.max(1, 11 - Math.max(1, shown));

export interface RoundState {
  round: Round;
  shown: number;
  wrong: string[];
  done: boolean;
  won: boolean;
  gaveUp: boolean;
  points: number;
  /** Wrong guesses made on the last clue. */
  lastWrong: number;
  /** Wrong guesses allowed on the last clue before the round ends. */
  lastChances: number;
}
export function startRound(round: Round, lastChances = 1): RoundState {
  return { round, shown: 1, wrong: [], done: false, won: false, gaveUp: false, points: 0, lastWrong: 0, lastChances };
}
export type GuessResult = "correct" | "wrong" | "repeat" | "empty" | "closed";
export function guessName(rs: RoundState, text: string): { rs: RoundState; result: GuessResult } {
  if (rs.done) return { rs, result: "closed" };
  const key = norm(text);
  if (!key) return { rs, result: "empty" };
  if (key === rs.round.key) {
    return { rs: { ...rs, done: true, won: true, points: pointsFor(rs.shown) }, result: "correct" };
  }
  if (rs.wrong.includes(key)) return { rs, result: "repeat" };
  const total = rs.round.clues.length;
  const next: RoundState = { ...rs, wrong: [...rs.wrong, key] };
  if (rs.shown < total) next.shown = rs.shown + 1;
  else {
    next.lastWrong = rs.lastWrong + 1;
    if (next.lastWrong >= rs.lastChances) next.done = true;
  }
  return { rs: next, result: "wrong" };
}
export function revealNext(rs: RoundState): RoundState {
  if (rs.done || rs.shown >= rs.round.clues.length) return rs;
  return { ...rs, shown: rs.shown + 1 };
}
export function giveUp(rs: RoundState): RoundState {
  return rs.done ? rs : { ...rs, done: true, won: false, gaveUp: true, points: 0 };
}

// ------------------------------------------------------------------ two players on one phone
export interface TwoState {
  rounds: Round[];
  idx: number;
  turn: 0 | 1;
  rs: RoundState;
  scores: [number, number];
  /** Per finished round: who won it (null if nobody) and their points. */
  log: { winner: 0 | 1 | null; points: number; name: string }[];
  finished: boolean;
}
export function twoStart(rounds: Round[]): TwoState {
  return { rounds, idx: 0, turn: 0, rs: startRound(rounds[0]!, 2), scores: [0, 0], log: [], finished: false };
}
export function twoGuess(t: TwoState, text: string): { t: TwoState; result: GuessResult } {
  if (t.rs.done) return { t, result: "closed" };
  const { rs, result } = guessName(t.rs, text);
  if (result === "empty" || result === "closed") return { t, result };
  if (result === "correct") {
    const scores: [number, number] = [...t.scores];
    scores[t.turn] += rs.points;
    return { t: { ...t, rs, scores }, result };
  }
  return { t: { ...t, rs, turn: t.turn === 0 ? 1 : 0 }, result };
}
/** Pass the turn. The clue still unlocks, so passing is not free. */
export function twoPass(t: TwoState): TwoState {
  if (t.rs.done) return t;
  const total = t.rs.round.clues.length;
  let rs = t.rs;
  if (rs.shown < total) rs = { ...rs, shown: rs.shown + 1 };
  else {
    rs = { ...rs, lastWrong: rs.lastWrong + 1 };
    if (rs.lastWrong >= rs.lastChances) rs = { ...rs, done: true };
  }
  return { ...t, rs, turn: t.turn === 0 ? 1 : 0 };
}
/** Close a finished round and move on. */
export function twoNext(t: TwoState): TwoState {
  if (!t.rs.done) return t;
  const winner: 0 | 1 | null = t.rs.won ? t.turn : null;
  const log = [...t.log, { winner, points: t.rs.points, name: t.rs.round.name }];
  const idx = t.idx + 1;
  if (idx >= t.rounds.length) return { ...t, log, finished: true };
  // The starter alternates each round.
  return { ...t, log, idx, turn: (idx % 2) as 0 | 1, rs: startRound(t.rounds[idx]!, 2) };
}
export function twoWinner(t: TwoState): 0 | 1 | null {
  return t.scores[0] === t.scores[1] ? null : t.scores[0] > t.scores[1] ? 0 : 1;
}

// ------------------------------------------------------------------ search
export interface Entry { name: string; key: string; tokens: string[]; nation: string; pos: string; born: string; fame: number }
export interface SearchIndex { entries: Entry[] }
export function buildIndex(pool: PlayerRec[]): SearchIndex {
  const seen = new Map<string, Entry>();
  for (const p of pool) {
    const key = norm(p.n);
    if (!key) continue;
    const f = fameOf(p);
    const prev = seen.get(key);
    if (prev) { if (f > prev.fame) prev.fame = f; continue; }
    seen.set(key, { name: p.n, key, tokens: key.split(" "), nation: p.c, pos: p.p, born: p.d.slice(0, 4), fame: f });
  }
  return { entries: [...seen.values()] };
}
function lev1(a: string, b: string): boolean {
  // Is the edit distance at most one?
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0, j = 0, edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (la > lb) i++; else if (lb > la) j++; else { i++; j++; }
  }
  return edits + (la - i) + (lb - j) <= 1;
}
/** Accent-insensitive, prefix and fuzzy search. Strong matches first, famous names win ties. */
export function search(idx: SearchIndex, query: string, limit = 6): Entry[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const qt = q.split(" ");
  const scored: [number, Entry][] = [];
  for (const e of idx.entries) {
    let s = -1;
    if (e.key === q) s = 0;
    else if (e.key.startsWith(q)) s = 1;
    else if (qt.every((t) => e.tokens.some((w) => w.startsWith(t)))) s = 2;
    else if (e.key.includes(q)) s = 3;
    if (s >= 0) scored.push([s, e]);
  }
  if (scored.length < limit) {
    const have = new Set(scored.map(([, e]) => e.key));
    for (const e of idx.entries) {
      if (have.has(e.key)) continue;
      if (qt.every((t) => t.length >= 4 && e.tokens.some((w) => lev1(t, w) || lev1(t, w.slice(0, t.length))) || e.tokens.some((w) => w.startsWith(t)))) scored.push([4, e]);
    }
  }
  scored.sort((a, b) => a[0] - b[0] || b[1].fame - a[1].fame || a[1].name.length - b[1].name.length);
  return scored.slice(0, limit).map(([, e]) => e);
}

// ------------------------------------------------------------------ share text
const sq = (shown: number, total: number) => "\u25A0".repeat(Math.min(shown, total)) + "\u25A1".repeat(Math.max(0, total - shown));
export function shareGame(o: { title: string; difficulty: string; rounds: RoundState[]; total: number }): string {
  const lines = o.rounds.map((r, i) => `${i + 1}. ${sq(r.shown, r.round.clues.length)} ${r.won ? `${r.points} pts` : "missed"}`);
  return [`Tight Margins Who Am I? ${o.title} \u00B7 ${o.difficulty}`, ...lines, `Score ${o.total}/${o.rounds.length * 10}`].join("\n");
}
export function shareDaily(date: string, rs: RoundState): string {
  return [
    `Tight Margins Daily Who Am I? ${date}`,
    `${sq(rs.shown, rs.round.clues.length)} ${rs.won ? `solved in ${plural(rs.shown, "clue")}, ${rs.points} pts` : "not solved"}`,
  ].join("\n");
}
export function shareTwo(t: TwoState): string {
  const w = twoWinner(t);
  return [
    `Tight Margins Who Am I? Two players`,
    `Player 1 ${t.scores[0]} - ${t.scores[1]} Player 2`,
    w === null ? "A draw." : `Player ${w + 1} wins.`,
  ].join("\n");
}

// ------------------------------------------------------------------ saved stats
const STATS_KEY = "tm-guess-stats-v1";
const DAILY_KEY = "tm-guess-daily-v1";
export interface Stats {
  rounds: number; solved: number; games: number;
  streak: number; bestStreak: number;
  best: { ladder: number; career: number };
  firstClue: number;
}
export interface DailyRec { date: string; won: boolean; shown: number; points: number; name: string }
export interface DailyStore { days: Record<string, DailyRec>; streak: number; best: number; last: string }

const store = (): Storage | null => { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } };
const emptyStats = (): Stats => ({ rounds: 0, solved: 0, games: 0, streak: 0, bestStreak: 0, best: { ladder: 0, career: 0 }, firstClue: 0 });
export function loadStats(): Stats {
  try {
    const raw = store()?.getItem(STATS_KEY);
    if (!raw) return emptyStats();
    const o = JSON.parse(raw) as Partial<Stats>;
    const e = emptyStats();
    return {
      rounds: num(o.rounds), solved: num(o.solved), games: num(o.games), streak: num(o.streak), bestStreak: num(o.bestStreak),
      best: { ladder: num(o.best?.ladder), career: num(o.best?.career) }, firstClue: num(o.firstClue) || e.firstClue,
    };
  } catch { return emptyStats(); }
}
export function saveStats(s: Stats): void { try { store()?.setItem(STATS_KEY, JSON.stringify(s)); } catch { /* storage blocked */ } }
/** Fold one finished round into the stats. Pure. */
export function addRound(s: Stats, won: boolean, shown: number): Stats {
  const streak = won ? s.streak + 1 : 0;
  return { ...s, rounds: s.rounds + 1, solved: s.solved + (won ? 1 : 0), streak, bestStreak: Math.max(s.bestStreak, streak), firstClue: s.firstClue + (won && shown === 1 ? 1 : 0) };
}
export function addGame(s: Stats, kind: RoundKind, score: number): Stats {
  return { ...s, games: s.games + 1, best: { ...s.best, [kind]: Math.max(s.best[kind], score) } };
}
export function loadDaily(): DailyStore {
  try {
    const raw = store()?.getItem(DAILY_KEY);
    if (!raw) return { days: {}, streak: 0, best: 0, last: "" };
    const o = JSON.parse(raw) as Partial<DailyStore>;
    return { days: o.days && typeof o.days === "object" ? o.days : {}, streak: num(o.streak), best: num(o.best), last: typeof o.last === "string" ? o.last : "" };
  } catch { return { days: {}, streak: 0, best: 0, last: "" }; }
}
const dayBefore = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
/** Record today's daily. Pure: returns the new store. */
export function addDaily(s: DailyStore, rec: DailyRec): DailyStore {
  if (s.days[rec.date]) return s;
  const streak = rec.won ? (s.last === dayBefore(rec.date) || s.last === rec.date ? s.streak + 1 : 1) : 0;
  return { days: { ...s.days, [rec.date]: rec }, streak, best: Math.max(s.best, streak), last: rec.won ? rec.date : s.last };
}
export function saveDaily(s: DailyStore): void { try { store()?.setItem(DAILY_KEY, JSON.stringify(s)); } catch { /* storage blocked */ } }

// ------------------------------------------------------------------ achievements
/** Ids earned by one finished round. Pure. */
export function roundAchievements(o: { won: boolean; shown: number; streak: number; difficulty: Difficulty; daily?: boolean }): string[] {
  const out: string[] = [];
  if (o.daily) out.push("guess_daily");
  if (!o.won) return out;
  out.push("guess_first");
  if (o.shown === 1) out.push("guess_perfect");
  if (o.streak >= 5) out.push("guess_streak5");
  if (o.difficulty === "hard") out.push("guess_hard");
  return out;
}
export const gameAchievements = (won: number, rounds: number): string[] => (rounds >= 5 && won === rounds ? ["guess_flawless"] : []);

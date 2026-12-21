// Tight Margins: The Long Haul, domestic cups.
// One knockout cup per country plus the English League Cup. Pure
// functions on Career. Simplifications, stated honestly: single leg
// ties, no replays, and only clubs inside the simulated leagues enter
// (so the Copa del Rey, DFB-Pokal and friends are top flight only).
//
// Calendar: a cup round is a midweek slot that sits in front of league
// matchweek `round.week + 1`. Playing it does not advance c.week, so a
// cup tie can never double-book a league match. Sides with no tie that
// slot never see it: their rounds are simulated silently.
//
// NOTE: this file imports values from ./career and career.ts imports
// from here. Nothing below touches those imports at module load.
import {
  LEAGUE_NAMES, LEAGUE_TIER, ageOf, clubStrength, effectiveRating,
  formationSlots, money, seasonLabel, squadOf,
} from "./career";
import type { Career, Fixture, LeagueId, LiveMatch, MPlayer } from "./career";

export type CupId = "FA" | "EFL" | "CDR" | "POK" | "CIT" | "CDF" | "KNVB" | "SFA";
export interface CupTie {
  h: string; a: string;
  hg?: number; ag?: number;
  /** Decided after extra time. */
  et?: 1;
  /** Penalty shoot-out score, home first. */
  pens?: [number, number];
  /** Winner. Present once the tie is played. */
  w?: string;
  /** Neutral venue (semi-finals and finals). */
  n?: 1;
  /** Scorers, kept for the user's ties only. */
  sc?: string[];
}
export interface CupRound { name: string; week: number; ties: CupTie[]; done?: 1 }
export interface Cup {
  id: CupId; season: number; rounds: CupRound[];
  /** Clubs that skip the preliminary round and enter at round 2. */
  byes: string[];
  /** True when round 1 is a preliminary round for the weakest clubs. */
  pre: boolean;
  field: number;
  winner?: string; runnerUp?: string;
}
export interface CupSeasonResult {
  cup: CupId; winner: string; runnerUp?: string;
  /** Present when the user's club was in the field. */
  user?: string;
}
export interface CupsState {
  season: number;
  cups: Cup[];
  /** Cup yellow cards this season, by player id. Two means a one tie ban. */
  yellows: Record<string, number>;
  /** Remaining cup ties banned, by player id. */
  bans: Record<string, number>;
  hall: { season: number; cup: CupId; winner: string; runnerUp?: string }[];
}

interface CupDef {
  id: CupId; name: string; leagues: LeagueId[];
  /** Length of the nation's top league season, for the calendar. */
  L: number; start: number; end: number;
  /** Prize money multiplier. */
  prize: number; blurb: string;
}
export const CUP_DEFS: CupDef[] = [
  { id: "FA", name: "FA Cup", leagues: ["PL", "CH", "L1", "L2"], L: 38, start: 7, end: 36, prize: 1,
    blurb: "All 92 clubs. The bottom 56 start in round one, the rest enter in the Round of 64." },
  { id: "EFL", name: "League Cup", leagues: ["PL", "CH", "L1", "L2"], L: 38, start: 3, end: 27, prize: 0.6,
    blurb: "All 92 clubs, single leg all the way to Wembley. Early dates, so squad rotation matters." },
  { id: "CDR", name: "Copa del Rey", leagues: ["ES"], L: 38, start: 6, end: 36, prize: 0.8,
    blurb: "La Liga clubs only in this game. The bottom eight start in round one." },
  { id: "POK", name: "DFB-Pokal", leagues: ["DE"], L: 34, start: 5, end: 33, prize: 0.7,
    blurb: "Bundesliga clubs only in this game. The bottom four start in round one." },
  { id: "CIT", name: "Coppa Italia", leagues: ["IT"], L: 38, start: 6, end: 36, prize: 0.7,
    blurb: "Serie A clubs only in this game. The bottom eight start in round one." },
  { id: "CDF", name: "Coupe de France", leagues: ["FR"], L: 38, start: 6, end: 36, prize: 0.6,
    blurb: "Ligue 1 clubs only in this game. The bottom eight start in round one." },
  { id: "KNVB", name: "KNVB Cup", leagues: ["NL"], L: 34, start: 5, end: 33, prize: 0.5,
    blurb: "Eredivisie clubs only in this game. The bottom four start in round one." },
  { id: "SFA", name: "Scottish Cup", leagues: ["SC"], L: 22, start: 3, end: 21, prize: 0.4,
    blurb: "Premiership clubs only in this game. The bottom eight start in round one." },
];
export const cupDef = (id: CupId): CupDef => CUP_DEFS.find((d) => d.id === id) as CupDef;
export const cupName = (id: CupId): string => cupDef(id).name;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const irnd = (a: number, b: number) => Math.floor(rnd(a, b + 1));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
function poisson(lambda: number): number {
  let l = Math.exp(-lambda), k = 0, p = 1;
  do { k++; p *= Math.random(); } while (p > l && k < 9);
  return k - 1;
}
const eraScale = (season: number) => Math.exp(0.062 * (season - 2012));

// Seeded randomness for draws, so a career's draws are reproducible.
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function seeded(seed: string): () => number {
  let a = hashStr(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let inboxSeqCups = 0;
function note(c: Career, text: string): void {
  const top = c.inbox.reduce((m, i) => Math.max(m, i.id), 1000);
  inboxSeqCups = Math.max(inboxSeqCups, top) + 1;
  c.inbox.unshift({ id: inboxSeqCups, season: c.season, week: c.week, text });
  c.inbox = c.inbox.slice(0, 60);
}

/** Money paid to a club for a cup result. The finance module can
 * redirect this one function. */
export function cupPrize(c: Career, club: string, amount: number): void {
  const cl = c.clubs[club];
  if (cl && Number.isFinite(amount)) cl.balance = round2(cl.balance + amount);
}

const leagueOf = (c: Career, club: string): LeagueId | "OUT" => c.clubs[club]?.league ?? "OUT";
const tierOf = (c: Career, club: string): number => {
  const l = leagueOf(c, club);
  return l === "OUT" ? 2 : LEAGUE_TIER[l];
};

// ---------- structure ----------
function roundName(teams: number, first: boolean, pre: boolean): string {
  if (first && pre) return "First Round";
  switch (teams) {
    case 2: return "Final";
    case 4: return "Semi-finals";
    case 8: return "Quarter-finals";
    default: return `Round of ${teams}`;
  }
}
function pow2Floor(n: number): number { let p = 1; while (p * 2 <= n) p *= 2; return p; }

/** Number of rounds and their sizes for a field of n clubs. */
export function roundPlan(n: number): { pre: boolean; sizes: number[] } {
  const P = pow2Floor(n);
  const pre = n > P;
  const sizes: number[] = [];
  if (pre) sizes.push(2 * (n - P));
  for (let s = P; s >= 2; s /= 2) sizes.push(s);
  return { pre, sizes };
}

function assignWeeks(def: CupDef, count: number, taken: Set<number>): number[] {
  const out: number[] = [];
  let prev = 0;
  for (let i = 0; i < count; i++) {
    let w = Math.round(def.start + (i * (def.end - def.start)) / Math.max(1, count - 1));
    while (taken.has(w) || w <= prev || w === 20) w++;
    w = Math.min(w, 44);
    taken.add(w); out.push(w); prev = w;
  }
  return out;
}

function drawTies(c: Career, cup: Cup, ri: number, teams: string[]): CupTie[] {
  const rng = seeded(`${c.managerName}|${c.startSeason}|${cup.season}|${cup.id}|${ri}`);
  const list = [...teams];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j] as string, list[i] as string];
  }
  const neutral = (cup.rounds[ri]?.name === "Final" || cup.rounds[ri]?.name === "Semi-finals");
  const ties: CupTie[] = [];
  for (let i = 0; i + 1 < list.length; i += 2) {
    let h = list[i] as string, a = list[i + 1] as string;
    const th = tierOf(c, h), ta = tierOf(c, a);
    if (th > ta || (th === ta && rng() < 0.5)) [h, a] = [a, h]; // lower division hosts
    const tie: CupTie = { h, a };
    if (neutral) tie.n = 1;
    ties.push(tie);
  }
  return ties;
}

/** Build this season's cups. Safe to call on a fresh season. */
export function startSeasonCups(c: Career): void {
  const prevHall = c.cups?.hall ?? [];
  const cups: Cup[] = [];
  const takenByNation = new Map<string, Set<number>>();
  for (const def of CUP_DEFS) {
    const field = Object.values(c.clubs).filter((x) => x.league !== "OUT"
      && def.leagues.includes(x.league as LeagueId)).map((x) => x.name);
    if (field.length < 4) continue;
    const plan = roundPlan(field.length);
    const key = def.leagues.join("");
    const taken = takenByNation.get(key) ?? new Set<number>();
    takenByNation.set(key, taken);
    const weeks = assignWeeks(def, plan.sizes.length, taken);
    // Rank: division first, then squad strength. Weakest go first.
    const ranked = field.map((n) => ({ n, q: tierOf(c, n) * 100 + clubStrength(c, n) }))
      .sort((x, y) => x.q - y.q).map((x) => x.n);
    const cup: Cup = {
      id: def.id, season: c.season, byes: [], pre: plan.pre, field: field.length,
      rounds: plan.sizes.map((s, i) => ({
        name: roundName(s, i === 0, plan.pre), week: weeks[i] as number, ties: [],
      })),
    };
    if (plan.pre) {
      const preTeams = ranked.slice(0, plan.sizes[0] as number);
      cup.byes = ranked.slice(plan.sizes[0] as number);
      (cup.rounds[0] as CupRound).ties = drawTies(c, cup, 0, preTeams);
    } else {
      (cup.rounds[0] as CupRound).ties = drawTies(c, cup, 0, ranked);
    }
    cups.push(cup);
  }
  c.cups = { season: c.season, cups, yellows: {}, bans: {}, hall: prevHall };
  for (const cup of cups) announceDraw(c, cup, 0, true);
}

function userTieOf(c: Career, rd: CupRound): CupTie | undefined {
  return rd.ties.find((t) => t.h === c.userClub || t.a === c.userClub);
}
function describeOpp(c: Career, club: string): string {
  const l = leagueOf(c, club);
  return `${club} (${l === "OUT" ? "outside the leagues" : LEAGUE_NAMES[l]})`;
}
function announceDraw(c: Career, cup: Cup, ri: number, initial = false): void {
  const rd = cup.rounds[ri];
  if (!rd) return;
  const name = cupName(cup.id);
  const tie = userTieOf(c, rd);
  if (tie) {
    const home = tie.h === c.userClub;
    const opp = home ? tie.a : tie.h;
    note(c, `${name} draw, ${rd.name}: ${tie.n ? "at a neutral venue against" : home ? "you are at home to" : "you travel to"} ${describeOpp(c, opp)}. Midweek before matchweek ${rd.week + 1}.`);
  } else if (initial && cup.byes.includes(c.userClub)) {
    note(c, `${name}: your club has a bye. You enter in the ${cup.rounds[1]?.name ?? "next round"}, midweek before matchweek ${(cup.rounds[1]?.week ?? 0) + 1}.`);
  }
}

// ---------- queries ----------
export const cupsOf = (c: Career): Cup[] => c.cups?.cups ?? [];
const currentRound = (cup: Cup): number => cup.rounds.findIndex((r) => !r.done);

/** Rounds that are due this week: the current round of each cup, drawn,
 * with its midweek slot at or before the current week. */
function dueRounds(c: Career, limitWeek: number): { cup: Cup; ri: number }[] {
  const out: { cup: Cup; ri: number }[] = [];
  for (const cup of cupsOf(c)) {
    const ri = currentRound(cup);
    const rd = cup.rounds[ri];
    if (ri >= 0 && rd && rd.ties.length > 0 && rd.week <= limitWeek) out.push({ cup, ri });
  }
  return out;
}
function findUserDue(c: Career): { cup: Cup; ri: number; tie: CupTie } | undefined {
  for (const d of dueRounds(c, c.week)) {
    const rd = d.cup.rounds[d.ri] as CupRound;
    const tie = userTieOf(c, rd);
    if (tie && tie.w == null) return { ...d, tie };
  }
  return undefined;
}

export interface UserCupStatus {
  cup: Cup; name: string;
  state: "alive" | "bye" | "out" | "won" | "notIn";
  round?: CupRound; ri?: number; tie?: CupTie; outTie?: CupTie;
}
/** Where the user's club stands in each cup. */
export function userCupStatus(c: Career): UserCupStatus[] {
  const out: UserCupStatus[] = [];
  for (const cup of cupsOf(c)) {
    const def = cupDef(cup.id);
    const inField = cup.rounds.some((r) => r.ties.some((t) => t.h === c.userClub || t.a === c.userClub))
      || cup.byes.includes(c.userClub);
    if (!inField) continue;
    if (cup.winner === c.userClub) { out.push({ cup, name: def.name, state: "won" }); continue; }
    let lost: CupTie | undefined, lostRound: CupRound | undefined;
    for (const rd of cup.rounds) {
      const t = userTieOf(c, rd);
      if (t && t.w && t.w !== c.userClub) { lost = t; lostRound = rd; }
    }
    if (lost && lostRound) { out.push({ cup, name: def.name, state: "out", round: lostRound, outTie: lost }); continue; }
    const ri = currentRound(cup);
    const rd = cup.rounds[ri];
    if (!rd) { out.push({ cup, name: def.name, state: "out" }); continue; }
    const tie = userTieOf(c, rd);
    if (tie) out.push({ cup, name: def.name, state: "alive", round: rd, ri, tie });
    else if (cup.byes.includes(c.userClub) && ri === 0) out.push({ cup, name: def.name, state: "bye", round: cup.rounds[1], ri: 1 });
    else out.push({ cup, name: def.name, state: "out", round: rd });
  }
  return out;
}

export const tieLabel = (cup: Cup, ri: number): string =>
  `${cupName(cup.id)} ${cup.rounds[ri]?.name ?? ""}`.trim();

/** A synthetic fixture so the office shows the cup tie as the next match. */
export function userCupFixture(c: Career): Fixture | undefined {
  if (!c.cups || (c.phase !== "season" && c.phase !== "preseason" && c.phase !== "january")) return undefined;
  const hit = findUserDue(c);
  if (!hit) return undefined;
  return { home: hit.tie.h, away: hit.tie.a, cup: tieLabel(hit.cup, hit.ri) };
}

/** How the user's club rates against an opponent, for the tie card. */
export function tieOutlook(c: Career, tie: CupTie): { you: number; opp: number; verdict: string; opponent: string } {
  const opponent = tie.h === c.userClub ? tie.a : tie.h;
  const you = clubStrength(c, c.userClub), opp = clubStrength(c, opponent);
  const d = cupStrength(c, c.userClub) - cupStrength(c, opponent);
  const verdict = d >= 7 ? "Strong favourites" : d >= 3 ? "Favourites" : d > -3 ? "Evenly matched"
    : d > -7 ? "Underdogs" : "Big underdogs";
  return { you: Math.round(you * 10) / 10, opp: Math.round(opp * 10) / 10, verdict, opponent };
}

// ---------- lineups ----------
const bannedIds = (c: Career) => c.cups?.bans ?? {};

function userLineup(c: Career): { xi: string[]; bench: string[] } {
  const bans = bannedIds(c);
  const ok = (id: string) => {
    const p = c.players[id];
    return !!p && p.club === c.userClub && !p.loanTo && p.injured === 0 && !(bans[id] && bans[id] > 0);
  };
  const slots = formationSlots(c.formation);
  const squad = squadOf(c, c.userClub).filter((p) => ok(p.id))
    .sort((a, b) => effectiveRating(b) - effectiveRating(a));
  const used = new Set<string>();
  const xi: string[] = [];
  slots.forEach((pos, i) => {
    const want = c.xi[i];
    if (want && ok(want) && !used.has(want)) { used.add(want); xi.push(want); return; }
    const pick = squad.find((p) => p.pos === pos && !used.has(p.id)) ?? squad.find((p) => !used.has(p.id));
    if (pick) { used.add(pick.id); xi.push(pick.id); }
  });
  const bench: string[] = [];
  for (const id of c.subs) if (ok(id) && !used.has(id) && bench.length < 6) { bench.push(id); used.add(id); }
  for (const p of squad) { if (bench.length >= 6) break; if (!used.has(p.id)) { bench.push(p.id); used.add(p.id); } }
  return { xi, bench };
}

function bestXI(c: Career, club: string): { xi: MPlayer[]; bench: MPlayer[] } {
  const f = c.clubs[club]?.formation ?? "4-4-2";
  const squad = squadOf(c, club).filter((p) => p.injured === 0)
    .sort((a, b) => effectiveRating(b) - effectiveRating(a));
  const used = new Set<string>(); const xi: MPlayer[] = [];
  for (const pos of formationSlots(f)) {
    const pick = squad.find((p) => p.pos === pos && !used.has(p.id)) ?? squad.find((p) => !used.has(p.id));
    if (pick) { used.add(pick.id); xi.push(pick); }
  }
  return { xi, bench: squad.filter((p) => !used.has(p.id)).slice(0, 6) };
}

const ratings = (xi: MPlayer[], energy?: Record<string, number>) => {
  const avg = (ps: MPlayer[]) => ps.length
    ? ps.reduce((s, p) => s + effectiveRating(p, energy?.[p.id]), 0) / ps.length : 58;
  return { att: avg(xi.filter((p) => p.pos === "F" || p.pos === "M")), def: avg(xi.filter((p) => p.pos === "D" || p.pos === "G")) };
};

/** Rest tired starters for the cup: swaps in fresher squad players. */
export function restTired(c: Career): string {
  const slots = formationSlots(c.formation);
  const inXI = new Set(c.xi);
  let swaps = 0;
  c.xi.forEach((id, i) => {
    const p = c.players[id];
    if (!p || p.fitness >= 80) return;
    const pool = squadOf(c, c.userClub).filter((q) => q.injured === 0 && !inXI.has(q.id) && q.fitness >= 85
      && q.rating >= p.rating - 9 && (q.pos === (slots[i] ?? p.pos)));
    const best = pool.sort((a, b) => b.rating - a.rating)[0];
    if (best) { c.xi[i] = best.id; inXI.add(best.id); inXI.delete(id); swaps++;
      c.subs = c.subs.filter((s) => s !== best.id); if (!c.subs.includes(id)) c.subs.unshift(id); c.subs = c.subs.slice(0, 6); }
  });
  return swaps ? `Rested ${swaps} tired starter${swaps > 1 ? "s" : ""}. Use Pick best XI to put your strongest side back for the league.`
    : "Nobody in your XI is tired enough to need a rest, or no fresh replacement is good enough.";
}

// ---------- results ----------
function shootout(strengthH: number, strengthA: number): [number, number] {
  const pH = clamp(0.74 + (strengthH - strengthA) * 0.003, 0.66, 0.82);
  const pA = clamp(0.74 + (strengthA - strengthH) * 0.003, 0.66, 0.82);
  let h = 0, a = 0;
  for (let k = 0; k < 5; k++) { if (Math.random() < pH) h++; if (Math.random() < pA) a++; }
  let guard = 0;
  while (h === a && guard++ < 30) {
    const kh = Math.random() < pH, ka = Math.random() < pA;
    if (kh) h++; if (ka) a++;
    if (kh !== ka) break;
  }
  if (h === a) { if (Math.random() < 0.5) h++; else a++; }
  return [h, a];
}

function settle(tie: CupTie, hg: number, ag: number, et: boolean, sH: number, sA: number): void {
  tie.hg = hg; tie.ag = ag;
  if (et) tie.et = 1;
  if (hg === ag) { tie.pens = shootout(sH, sA); tie.et = 1; }
  tie.w = hg > ag ? tie.h : hg < ag ? tie.a : (tie.pens && tie.pens[0] > tie.pens[1] ? tie.h : tie.a);
}

export const tieScore = (t: CupTie): string => {
  if (t.hg == null) return "v";
  const s = `${t.hg}-${t.ag}`;
  return t.pens ? `${s} (${t.pens[0]}-${t.pens[1]} pens)` : t.et ? `${s} aet` : s;
};

/** Squad strength plus a division premium. Lower division squads in this
 * game sit close to the top flight on raw ratings, so cups add a
 * quality gap per division to keep upsets at a believable rate. */
export const PREMIUM_PER_TIER = 4;
const DIVISION: Partial<Record<string, number>> = { PL: 3, CH: 2, L1: 1, L2: 0 };
const divisionOf = (c: Career, club: string): number => DIVISION[leagueOf(c, club)] ?? 3;
const cupStrength = (c: Career, club: string): number =>
  clubStrength(c, club) + divisionOf(c, club) * PREMIUM_PER_TIER;

/** Cup xG: a little more upset-prone than the league (day form, rotation). */
function cupXg(sH: number, sA: number, neutral: boolean): [number, number] {
  const day = () => rnd(-1.4, 1.4);
  const diff = (sH + day() - (sA + day())) * 0.85;
  return [clamp(1.28 + diff * 0.1 + (neutral ? 0 : 0.25), 0.15, 4), clamp(1.15 - diff * 0.1, 0.12, 4)];
}

function simAITie(c: Career, tie: CupTie): void {
  const sH = cupStrength(c, tie.h), sA = cupStrength(c, tie.a);
  const [xh, xa] = cupXg(sH, sA, !!tie.n);
  let hg = poisson(xh), ag = poisson(xa), et = false;
  if (hg === ag) { et = true; hg += poisson(xh * 0.3); ag += poisson(xa * 0.3); }
  settle(tie, hg, ag, et, sH, sA);
}

const scorerWeights = (xi: MPlayer[]) => xi.map((p) =>
  p.pos === "F" ? 10 + p.rating / 6 : p.pos === "M" ? 4.5 : p.pos === "D" ? 1.2 : 0.05);
function pickWeighted(xi: MPlayer[]): MPlayer | undefined {
  const w = scorerWeights(xi);
  let roll = Math.random() * w.reduce((s, x) => s + x, 0);
  for (let i = 0; i < xi.length; i++) { roll -= w[i] as number; if (roll <= 0) return xi[i]; }
  return xi[xi.length - 1];
}

/** Fatigue, form, injuries and cards for one user player after a tie. */
function creditUserPlayer(c: Career, p: MPlayer, won: boolean, lost: boolean, conceded: number,
  fitnessAfter: number | undefined, extraTime: boolean, quick: boolean): void {
  p.apps++; p.seasonApps++;
  if (quick) {
    const ageDrain = ageOf(p, c.season) >= 32 ? 4 : ageOf(p, c.season) <= 22 ? -2 : 0;
    const pressDrain = c.pressing === "high" ? 4 : c.pressing === "low" ? -2 : 0;
    p.fitness = clamp(p.fitness - irnd(10, 18) - ageDrain - pressDrain - (extraTime ? 6 : 0), 30, 100);
    const injuryP = 0.016 * (p.fitness < 60 ? 1.9 : 1) * (c.training === "intense" ? 1.35 : 1) * (extraTime ? 1.25 : 1);
    if (Math.random() < injuryP) {
      p.injured = Math.random() < 0.12 ? irnd(10, 28) : irnd(1, 6);
      if (p.injured >= 10 && Math.random() < 0.5) p.potential = Math.max(p.rating - 4, p.potential - irnd(2, 6));
      note(c, `${p.name} limps off in the cup and misses about ${p.injured} week${p.injured > 1 ? "s" : ""}.`);
    }
  } else if (fitnessAfter != null) {
    p.fitness = clamp(Math.round(fitnessAfter - (extraTime ? 5 : 0)), 25, 100);
  }
  if (conceded === 0 && (p.pos === "G" || p.pos === "D")) p.cs++;
  p.form = clamp(p.form + (won ? 0.15 : lost ? -0.15 : 0.02) + rnd(-0.1, 0.1), 5.2, 8.6);
  p.morale = clamp(p.morale + (won ? 3.5 : lost ? -3.5 : 0.5), 5, 99);
  // Discipline: a red is a one tie ban, two cup yellows is a one tie ban.
  const st = c.cups;
  if (!st) return;
  if (Math.random() < 0.011) {
    st.bans[p.id] = (st.bans[p.id] ?? 0) + (Math.random() < 0.2 ? 2 : 1);
    note(c, `${p.name} was sent off in the cup. He is banned for the next cup tie.`);
  } else if (Math.random() < 0.075) {
    const y = (st.yellows[p.id] ?? 0) + 1;
    st.yellows[p.id] = y;
    if (y >= 2) {
      st.yellows[p.id] = 0; st.bans[p.id] = (st.bans[p.id] ?? 0) + 1;
      note(c, `${p.name} picked up a second cup booking. He is suspended for the next cup tie.`);
    }
  }
}

/** After a user tie, bans tick down for players who sat it out. */
function tickBans(c: Career, played: Set<string>): void {
  const bans = c.cups?.bans;
  if (!bans) return;
  for (const id of Object.keys(bans)) {
    if (played.has(id)) continue;
    bans[id] = (bans[id] ?? 1) - 1;
    if ((bans[id] ?? 0) <= 0) delete bans[id];
  }
}

function boardBump(c: Career, delta: number): void {
  const club = c.clubs[c.userClub];
  if (club) club.confidence = clamp(Math.round(club.confidence + delta), 0, 100);
}

function userWon(c: Career, tie: CupTie): boolean { return tie.w === c.userClub; }

/** Everything that follows once the user's tie has a result. */
function onUserResult(c: Career, cup: Cup, ri: number, tie: CupTie): void {
  const rd = cup.rounds[ri] as CupRound;
  const opp = tie.h === c.userClub ? tie.a : tie.h;
  const name = cupName(cup.id);
  const score = `${tie.h} ${tieScore(tie)} ${tie.a}`;
  const last = ri === cup.rounds.length - 1;
  const semi = rd.name === "Semi-finals";
  if (userWon(c, tie)) {
    boardBump(c, last ? 6 : semi ? 3 : rd.name === "Quarter-finals" ? 2 : 1);
    if (last) note(c, `${name} winners! ${score}. The board are delighted and the trophy is yours.`);
    else if (tierOf(c, opp) - tierOf(c, c.userClub) <= -1.5)
      note(c, `${name} ${rd.name}: ${score}. Through, with a lower division side out of the way.`);
    else note(c, `${name} ${rd.name}: ${score}. Through to the next round.`);
  } else {
    const giant = tierOf(c, opp) - tierOf(c, c.userClub) <= -1.5;
    boardBump(c, last ? 2 : giant ? -3 : 0);
    note(c, `${name} ${rd.name}: ${score}. ${last ? "Beaten in the final." : giant ? "A shock exit to lower division opposition. The board are not pleased." : "You are out of the cup."}`);
  }
}

/** Quick simulation of the user's own tie with their real XI. */
function simUserTie(c: Career, cup: Cup, ri: number, tie: CupTie): string {
  const userHome = tie.h === c.userClub;
  const opp = userHome ? tie.a : tie.h;
  const lineup = userLineup(c);
  const userXI = lineup.xi.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const oppXI = bestXI(c, opp).xi;
  const U = ratings(userXI), O = ratings(oppXI);
  const attMult = c.mentality === "attacking" ? 1.24 : c.mentality === "defensive" ? 0.76 : 1;
  const defMult = c.mentality === "attacking" ? 1.2 : c.mentality === "defensive" ? 0.78 : 1;
  const pressAtt = c.pressing === "high" ? 1.1 : c.pressing === "low" ? 0.94 : 1;
  const pressDef = c.pressing === "high" ? 0.94 : c.pressing === "low" ? 1.05 : 1;
  const day = () => rnd(-1.3, 1.3);
  const home = tie.n ? 0 : 0.28;
  const prem = (divisionOf(c, c.userClub) - divisionOf(c, opp)) * PREMIUM_PER_TIER;
  const xgU = clamp((1.25 + ((U.att + day() + prem / 2) - (O.def)) * 0.1 * 0.85 + (userHome ? home : 0)) * attMult * pressAtt, 0.12, 4.2);
  const xgO = clamp((1.25 + ((O.att + day()) - (U.def + prem / 2)) * 0.1 * 0.85 + (userHome ? 0 : home)) * defMult * pressDef, 0.12, 4.2);
  let gu = poisson(xgU), go = poisson(xgO), et = false;
  if (gu === go) { et = true; gu += poisson(xgU * 0.3 * 0.9); go += poisson(xgO * 0.3); }
  const sU = cupStrength(c, c.userClub), sO = cupStrength(c, opp);
  const hg = userHome ? gu : go, ag = userHome ? go : gu;
  settle(tie, hg, ag, et, userHome ? sU : sO, userHome ? sO : sU);
  const won = tie.w === c.userClub;
  const sc: string[] = [];
  for (let g = 0; g < gu; g++) {
    const s = pickWeighted(userXI);
    if (s) {
      s.goals++; s.seasonGoals++; s.form = clamp(s.form + 0.25, 5.2, 8.6); sc.push(`${s.name} (${c.userClub})`);
      const mates = userXI.filter((p) => p !== s && p.pos !== "G");
      const as = mates[irnd(0, Math.max(0, mates.length - 1))];
      if (as && Math.random() < 0.72) { as.assists++; as.seasonAssists++; }
    }
  }
  for (const p of userXI) creditUserPlayer(c, p, won, !won, go, undefined, et, true);
  tie.sc = sc;
  tickBans(c, new Set(userXI.map((p) => p.id)));
  onUserResult(c, cup, ri, tie);
  return `${tieLabel(cup, ri)}: ${tie.h} ${tieScore(tie)} ${tie.a}`;
}

// ---------- round progression ----------
const PRIZE_UNIT: Record<number, number> = { 2: 1, 4: 0.45, 8: 0.25, 16: 0.14, 32: 0.09, 64: 0.06 };
function payRound(c: Career, cup: Cup, ri: number): void {
  const def = cupDef(cup.id);
  const rd = cup.rounds[ri] as CupRound;
  const teams = rd.ties.length * 2;
  const unit = (cup.pre && ri === 0) ? 0.04 : (PRIZE_UNIT[teams] ?? 0.05);
  const tierMoney = (club: string) => 0.45 * Math.exp((tierOf(c, club) - 3.4) * 0.95) * eraScale(c.season) * def.prize;
  for (const t of rd.ties) {
    if (!t.w) continue;
    const loser = t.w === t.h ? t.a : t.h;
    let amt = unit * tierMoney(t.w);
    if (tierOf(c, loser) - tierOf(c, t.w) >= 1.5) amt += 0.5 * unit * tierMoney(loser); // giant killing bonus
    cupPrize(c, t.w, amt);
    if (teams === 2) cupPrize(c, loser, 0.4 * unit * tierMoney(loser));
    if (t.w === c.userClub && amt > 0.005)
      note(c, `${def.name} prize money: ${money(round2(amt))} for winning in the ${rd.name}.`);
    if (tierOf(c, loser) - tierOf(c, t.w) >= 2 && teams >= 4) {
      c.news = [`Cup shock: ${t.w} beat ${loser} ${tieScore(t)} in the ${def.name} ${rd.name}.`, ...c.news].slice(0, 12);
    }
  }
}

function finishRound(c: Career, cup: Cup, ri: number): void {
  const rd = cup.rounds[ri] as CupRound;
  rd.done = 1;
  payRound(c, cup, ri);
  const winners = rd.ties.map((t) => t.w as string);
  if (ri === cup.rounds.length - 1) {
    const final = rd.ties[0] as CupTie;
    cup.winner = final.w; cup.runnerUp = final.w === final.h ? final.a : final.h;
    if (c.cups) {
      c.cups.hall.push({ season: c.season, cup: cup.id, winner: cup.winner as string, runnerUp: cup.runnerUp });
      c.cups.hall = c.cups.hall.slice(-200);
    }
    return;
  }
  const next = cup.rounds[ri + 1] as CupRound;
  next.ties = drawTies(c, cup, ri + 1, ri === 0 && cup.pre ? [...winners, ...cup.byes] : winners);
  announceDraw(c, cup, ri + 1);
}

/** Play every unplayed tie of a round. The user's tie is simmed unless
 * it has been played already (a live match). Returns the user's line. */
function playRound(c: Career, cup: Cup, ri: number): string {
  const rd = cup.rounds[ri] as CupRound;
  let userLine = "";
  for (const t of rd.ties) {
    if (t.w) continue;
    if (t.h === c.userClub || t.a === c.userClub) userLine = simUserTie(c, cup, ri, t);
    else simAITie(c, t);
  }
  finishRound(c, cup, ri);
  return userLine;
}

/** Midweek legs recover a little before the weekend. */
function afterSlot(c: Career): void {
  for (const p of squadOf(c, c.userClub)) {
    if (p.injured > 0) continue;
    p.fitness = clamp(p.fitness + irnd(3, 7), 25, 100);
  }
}

/** Hook for playWeek: play the midweek slot if the user has a tie.
 * Returns the user's result line, or null when there is no user tie
 * (other rounds are then simulated silently). */
export function cupSlot(c: Career): string | null {
  if (!c.cups) return null;
  const due = dueRounds(c, c.week);
  if (!due.length) return null;
  let line: string | null = null;
  for (const d of due) {
    const rd = d.cup.rounds[d.ri] as CupRound;
    const hasUser = !!userTieOf(c, rd);
    const l = playRound(c, d.cup, d.ri);
    if (hasUser && l) line = line ? `${line}. ${l}` : l;
  }
  if (line) afterSlot(c);
  return line;
}

/** Hook for startLiveMatch: start the user's cup tie as a live match. */
export function startCupLive(c: Career): string {
  const hit = findUserDue(c);
  if (!hit) return "";
  const { cup, ri, tie } = hit;
  const userHome = tie.h === c.userClub;
  const opp = userHome ? tie.a : tie.h;
  const lineup = userLineup(c);
  const o = bestXI(c, opp);
  const energy: Record<string, number> = {};
  for (const id of [...lineup.xi, ...lineup.bench]) { const p = c.players[id]; if (p) energy[id] = clamp(p.fitness, 35, 100); }
  for (const p of [...o.xi, ...o.bench]) energy[p.id] = clamp(p.fitness, 35, 100);
  const label = tieLabel(cup, ri);
  const banned = Object.keys(bannedIds(c)).filter((id) => c.players[id]?.club === c.userClub)
    .map((id) => c.players[id]?.name).filter(Boolean);
  c.liveMatch = {
    league: (c.clubs[c.userClub]?.league === "OUT" ? "CH" : c.clubs[c.userClub]?.league) as LeagueId,
    home: tie.h, away: tie.a, userHome, minute: 0, hg: 0, ag: 0,
    subsUsed: 0, maxSubs: c.season >= 2020 ? 5 : 3,
    userXI: lineup.xi, userBench: lineup.bench,
    oppXI: o.xi.map((p) => p.id), oppBench: o.bench.map((p) => p.id),
    appeared: [...lineup.xi, ...o.xi.map((p) => p.id)], energy,
    events: [{ minute: 0, kind: "info",
      text: `Kick-off, ${label}: ${tie.h} v ${tie.a}${tie.n ? " at a neutral venue" : ""}. Extra time and penalties if level.${banned.length ? ` Suspended: ${banned.join(", ")}.` : ""}` }],
    scorers: [], injuredIds: [], oppSubsDone: 0,
    cup: { id: cup.id, round: ri, tie: cup.rounds[ri]?.ties.indexOf(tie) ?? 0, label },
  } as LiveMatch;
  return `Kick-off, ${label}.`;
}

/** Hook for finishLiveMatch: extra time, penalties, results, fatigue. */
export function finishCupLive(c: Career): string {
  const lm = c.liveMatch;
  if (!lm?.cup) return "";
  const cup = cupsOf(c).find((x) => x.id === lm.cup?.id);
  const rd = cup?.rounds[lm.cup.round];
  const tie = rd?.ties[lm.cup.tie];
  if (!cup || !rd || !tie) { c.liveMatch = null; return ""; }
  lm.events.push({ minute: 90, kind: "info", text: `Full time: ${lm.home} ${lm.hg}-${lm.ag} ${lm.away}.` });
  let et = false;
  const userPlayers = lm.userXI.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  const oppPlayers = lm.oppXI.map((id) => c.players[id]).filter(Boolean) as MPlayer[];
  if (lm.hg === lm.ag) {
    et = true;
    const fatigue = (xi: MPlayer[]) => { const e: Record<string, number> = {};
      for (const p of xi) e[p.id] = clamp((lm.energy[p.id] ?? p.fitness) - 6, 25, 100); return e; };
    const U = ratings(userPlayers, fatigue(userPlayers)), O = ratings(oppPlayers, fatigue(oppPlayers));
    const xgU = clamp(1.2 + (U.att - O.def) * 0.1, 0.1, 4) * 0.3;
    const xgO = clamp(1.2 + (O.att - U.def) * 0.1, 0.1, 4) * 0.3;
    lm.events.push({ minute: 90, kind: "info", text: "90' Level after 90 minutes. Extra time." });
    const add = (isUser: boolean, n: number, xi: MPlayer[]) => {
      for (let g = 0; g < n; g++) {
        const s = pickWeighted(xi); if (!s) continue;
        const minute = irnd(91, 120);
        if (isUser === lm.userHome) lm.hg++; else lm.ag++;
        const mates = xi.filter((p) => p !== s && p.pos !== "G");
        const assister = Math.random() < 0.72 ? mates[irnd(0, Math.max(0, mates.length - 1))] : undefined;
        lm.scorers.push({ playerId: s.id, club: isUser ? c.userClub : (lm.userHome ? lm.away : lm.home), minute, assistId: assister?.id });
        lm.events.push({ minute, kind: "goal", side: isUser ? "user" : "opp",
          text: `${minute}' GOAL in extra time! ${s.name} scores. ${lm.home} ${lm.hg}-${lm.ag} ${lm.away}.` });
      }
    };
    add(true, poisson(xgU), userPlayers);
    add(false, poisson(xgO), oppPlayers);
    lm.events.sort((a, b) => a.minute - b.minute);
    lm.events.push({ minute: 120, kind: "info", text: `120' End of extra time: ${lm.home} ${lm.hg}-${lm.ag} ${lm.away}.` });
  }
  const sH = cupStrength(c, tie.h), sA = cupStrength(c, tie.a);
  settle(tie, lm.hg, lm.ag, et, sH, sA);
  if (tie.pens) lm.events.push({ minute: 120, kind: "info",
    text: `Penalties: ${tie.h} ${tie.pens[0]}-${tie.pens[1]} ${tie.a}. ${tie.w} go through.` });
  const won = tie.w === c.userClub;
  const oppGoals = lm.userHome ? lm.ag : lm.hg;
  tie.sc = lm.scorers.filter((s) => s.club === c.userClub)
    .map((s) => `${c.players[s.playerId]?.name ?? "?"} ${s.minute}'`);
  const playedUser = new Set<string>();
  for (const id of new Set(lm.appeared)) {
    const p = c.players[id];
    if (!p || p.club !== c.userClub) continue;
    playedUser.add(id);
    creditUserPlayer(c, p, won, !won, oppGoals, lm.energy[id] ?? p.fitness, et, false);
    if (lm.injuredIds.includes(id)) {
      p.injured = Math.random() < 0.1 ? irnd(8, 24) : irnd(1, 5);
      if (p.injured >= 8 && Math.random() < 0.5) p.potential = Math.max(p.rating - 4, p.potential - irnd(2, 6));
      note(c, `${p.name} came off injured in the cup tie, out for about ${p.injured} week${p.injured > 1 ? "s" : ""}.`);
    }
  }
  for (const id of new Set(lm.appeared)) { // opposition legs do not matter beyond this match
    const p = c.players[id];
    if (p && p.club !== c.userClub && lm.injuredIds.includes(id)) p.injured = irnd(1, 4);
  }
  for (const s of lm.scorers) {
    const scorer = c.players[s.playerId];
    if (scorer) { scorer.goals++; scorer.seasonGoals++; scorer.form = clamp(scorer.form + 0.25, 5.2, 8.6); }
    const as = s.assistId ? c.players[s.assistId] : undefined;
    if (as) { as.assists++; as.seasonAssists++; }
  }
  tickBans(c, playedUser);
  c.lastMatchEvents = lm.events;
  c.liveMatch = null;
  onUserResult(c, cup, lm.cup.round, tie);
  const line = `${tieLabel(cup, lm.cup.round)}: ${tie.h} ${tieScore(tie)} ${tie.a}`;
  // The rest of the slot: every other tie in the due rounds.
  for (const d of dueRounds(c, c.week)) playRound(c, d.cup, d.ri);
  afterSlot(c);
  return `Full time: ${line}`;
}

// ---------- season boundaries ----------
function userResultText(c: Career, cup: Cup): string | undefined {
  if (cup.winner === c.userClub) return "Winners";
  let last: CupRound | undefined; let inField = cup.byes.includes(c.userClub);
  for (const rd of cup.rounds) { if (userTieOf(c, rd)) { last = rd; inField = true; } }
  if (!inField) return undefined;
  if (last?.name === "Final") return "Runners-up";
  return last ? `Out in the ${last.name}` : "Did not play";
}

/** Hook for endSeason: finish anything left, record results, award. */
export function closeSeasonCups(c: Career): void {
  const st = c.cups;
  if (!st) return;
  for (let guard = 0; guard < 12; guard++) {
    const due = dueRounds(c, 999);
    if (!due.length) break;
    for (const d of due) playRound(c, d.cup, d.ri);
  }
  const results: CupSeasonResult[] = [];
  for (const cup of st.cups) {
    if (!cup.winner) continue;
    const user = userResultText(c, cup);
    results.push({ cup: cup.id, winner: cup.winner, runnerUp: cup.runnerUp, user });
    if (cup.winner === c.userClub) c.trophies.push(`${cupName(cup.id)} ${seasonLabel(c.season)}`);
    if (user) note(c, `${cupName(cup.id)} ${seasonLabel(c.season)}: ${cup.winner} win it${cup.runnerUp ? ` (beat ${cup.runnerUp})` : ""}. You: ${user.toLowerCase()}.`);
  }
  const h = c.history[c.history.length - 1];
  if (h) h.cups = results;
}

/** Old saves: build this season's cups and play the slots already past. */
export function ensureCups(c: Career): void {
  if (c.cups && c.cups.season === c.season) {
    c.cups.yellows = c.cups.yellows ?? {}; c.cups.bans = c.cups.bans ?? {}; c.cups.hall = c.cups.hall ?? [];
    return;
  }
  if (c.phase === "sacked" || c.phase === "retired") { c.cups = undefined; return; }
  startSeasonCups(c);
  if (c.week > 0 || c.phase === "review") {
    const limit = c.phase === "review" ? 999 : c.week - 1;
    for (let guard = 0; guard < 12; guard++) {
      const due = dueRounds(c, limit);
      if (!due.length) break;
      for (const d of due) playRound(c, d.cup, d.ri);
    }
    note(c, "Domestic cups have been added to your save. Rounds already past were simulated for you.");
  }
}

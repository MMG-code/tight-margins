// Club finances for The Long Haul. Pure functions over Career.
//
// Every number is meant to be explainable in one line:
//  - League revenue base = the league's median wage bill divided by the
//    share of income that clubs there spend on wages (LEAGUE_FIN.wageRatio).
//    So money is balanced against the game's own wage scale, not real life.
//  - A club's size ("stature") scales its gates, commercial income and
//    running costs. Stature drifts slowly with results.
//  - Income: gates (home matches only), broadcast (equal share), commercial,
//    prize money (merit by final position), parachute after relegation.
//  - Costs: player wages, running costs, overdraft interest.
// Figures are estimates, not real accounts.
import {
  advanceWeek as clubWeek, attendanceFor, commercialFactor, gateFactor, normalizeClub, noteResult, settleBonuses, startProject, type ClubState, type ProjectKind,
} from "./club";
import { advanceAcademy, annualCost, canHire, dismiss as dismissStaff, hire as hireStaffer, normalizeStaff, staffBill, startAcademy, type StaffState } from "./staff";
import type { Career, LeagueId, MClub } from "./career";
import { ALL_LEAGUES, money, pushInbox, squadOf, tableOf } from "./career";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const r2 = (v: number) => Math.round(v * 100) / 100;
const fin = (v: number) => (Number.isFinite(v) ? v : 0);

interface LeagueFin {
  wageRatio: number; // wages / revenue for a median club
  opex: number; // running costs as share of base revenue
  gate: number; broadcast: number; merit: number; // shares of base revenue (rest is commercial)
  cap: number; // median stadium capacity, for display
}
export const LEAGUE_FIN: Record<LeagueId, LeagueFin> = {
  PL: { wageRatio: 0.70, opex: 0.28, gate: 0.17, broadcast: 0.32, merit: 0.16, cap: 38000 },
  ES: { wageRatio: 0.70, opex: 0.28, gate: 0.17, broadcast: 0.29, merit: 0.12, cap: 30000 },
  DE: { wageRatio: 0.70, opex: 0.28, gate: 0.22, broadcast: 0.25, merit: 0.12, cap: 38000 },
  IT: { wageRatio: 0.72, opex: 0.26, gate: 0.15, broadcast: 0.30, merit: 0.12, cap: 28000 },
  FR: { wageRatio: 0.72, opex: 0.26, gate: 0.15, broadcast: 0.28, merit: 0.12, cap: 22000 },
  CH: { wageRatio: 0.80, opex: 0.18, gate: 0.35, broadcast: 0.12, merit: 0.04, cap: 20000 },
  NL: { wageRatio: 0.75, opex: 0.23, gate: 0.25, broadcast: 0.20, merit: 0.06, cap: 20000 },
  SC: { wageRatio: 0.78, opex: 0.20, gate: 0.30, broadcast: 0.22, merit: 0.08, cap: 10000 },
  L1: { wageRatio: 0.82, opex: 0.16, gate: 0.38, broadcast: 0.09, merit: 0.03, cap: 10000 },
  L2: { wageRatio: 0.85, opex: 0.13, gate: 0.42, broadcast: 0.08, merit: 0.03, cap: 5500 },
};
const LADDER: LeagueId[] = ["PL", "CH", "L1", "L2"];
/** Parachute payments after relegation, as a share of the old league's base revenue, by year. */
const PARACHUTE: Record<string, number[]> = { PL: [0.30, 0.18, 0.08], CH: [0.22, 0.10], L1: [0.12] };

export interface FinSeason {
  season: number; club: string; league: LeagueId; pos: number;
  gates: number; broadcast: number; commercial: number; prize: number; parachute: number;
  wages: number; running: number; interest: number; transfersNet: number; balanceEnd: number;
  from?: number; // matchweek you took over, when the figures cover only part of the season
}
export interface FinanceState {
  v: 1; club: string; season: number;
  base: Partial<Record<LeagueId, number>>; // annual revenue of a median club, £m
  stat: Record<string, number>; // club size as ln(multiplier on a median club), about -1.2 to 1.6
  lg: Record<string, string>; // each club's league when the season began
  para: Record<string, number[]>; // parachute payments per club, this season first
  wageBudget: number; transferBudget: number; overdraft: number; startBalance: number; // £m
  bought: number; sold: number; // transfer spend and sales this season
  gates: number; broadcast: number; commercial: number; prize: number; parachuteIn: number;
  wages: number; running: number; interest: number; // ledger so far this season
  weeks: { w: number; bal: number }[]; // balance after each matchweek
  embargo: boolean; insolvencies: number; lastAdmin: number;
  joinWeek?: number; // set when you take over mid-season: the ledger counts from this matchweek
  finHit: number; // board confidence lost to money this career spell
  adminSack: boolean; warnAt: number;
  past: FinSeason[];
}

export const rounds = (c: Career, league: LeagueId) => Math.max(1, c.fixtures[league]?.length ?? 38);

function median(xs: number[]): number {
  if (!xs.length) return 1;
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1] as number;
}
/** League used for money maths: a club outside the simulated leagues is treated as League Two. */
const lgOf = (club: MClub): LeagueId => (club.league === "OUT" ? "L2" : club.league);
const wageBillAnnual = (c: Career, club: string, league: LeagueId) =>
  squadOf(c, club).reduce((s, p) => s + p.wage, 0) / 1000 * rounds(c, league);
/** Club size multiplier: e^size. Size starts from the squad wage bill relative to the league median. */
const sizeMult = (size: number, _league?: LeagueId) => Math.exp(size);

export function finOf(c: Career): FinanceState {
  const f = c.fin as FinanceState | undefined;
  if (f && f.v === 1 && f.club === c.userClub) return f;
  return initFinance(c);
}

/** The user's stadium, matchday and sponsor state. Created or repaired on first use. */
export function clubOf(c: Career): ClubState {
  const club = c.clubs[c.userClub] as MClub;
  const league = lgOf(club);
  const f = finOf(c);
  const m = sizeMult(f.stat[club.name] ?? 0, league);
  const cap = Math.round(LEAGUE_FIN[league].cap * Math.pow(m, 0.8) / 100) * 100;
  const s = normalizeClub(c.club, c.userClub, league, cap, c.startSeason);
  c.club = s;
  return s;
}

/** The user's backroom staff and academy. Created or repaired on first use. */
export function staffOf(c: Career): StaffState {
  const s = normalizeStaff(c.staff, c.userClub, c.season, c.startSeason);
  c.staff = s;
  return s;
}
const yearlyRev = (c: Career) => Math.max(0.5, projectedRevenue(c, false));

/** Sign someone from the shortlist. */
export function hireStaff(c: Career, id: number): string {
  const s = staffOf(c);
  const cand = s.pool.find((x) => x.id === id);
  if (!cand) return "He has taken another job.";
  const chk = canHire(s, cand);
  if (!chk.ok) return chk.why ?? "Can't hire him.";
  const r = hireStaffer(s, id);
  return r.ok ? `${r.msg} He costs ${money(annualCost(cand.rating, yearlyRev(c)))} a year.` : r.msg;
}
/** Let someone go and pay him off. */
export function fireStaff(c: Career, id: number): string {
  const club = c.clubs[c.userClub];
  const s = staffOf(c);
  const r = dismissStaff(s, id, yearlyRev(c));
  if (r.ok && club) club.balance = r2(fin(club.balance - r.payoff));
  return r.msg;
}
/** Start the next academy level and take its cost from the balance. */
export function buildAcademy(c: Career): string {
  const club = c.clubs[c.userClub];
  if (!club) return "";
  const f = finOf(c);
  const s = staffOf(c);
  if (f.embargo) return "The board have frozen spending until the debt is cleared.";
  const r = startAcademy(s, yearlyRev(c));
  if (!r.ok) return r.msg;
  if (club.balance - r.cost < -f.overdraft) { s.project = undefined; return "The bank won't fund that. The balance would go past the overdraft limit."; }
  club.balance = r2(fin(club.balance - r.cost));
  return `${r.msg} It costs ${money(r.cost)}.`;
}
/** Yearly staff bill in £m, for the finance screen. */
export const staffBillOf = (c: Career): number => staffBill(staffOf(c), yearlyRev(c));

/** Start a stadium project and take its cost from the club balance. Returns a message for the player. */
export function buildProject(c: Career, kind: ProjectKind): string {
  const club = c.clubs[c.userClub];
  if (!club) return "";
  const s = clubOf(c);
  const f = finOf(c);
  const rev = Math.max(0.5, projectedRevenue(c, false));
  if (f.embargo) return "The board have frozen spending until the debt is cleared.";
  const r = startProject(s, kind, rev);
  if (!r.ok) return r.msg;
  if (club.balance - r.cost < -f.overdraft) { s.stadium.project = undefined; return "The bank won't fund that. The balance would go past the overdraft limit."; }
  club.balance = r2(fin(club.balance - r.cost));
  f.running += 0; // the build is a capital cost, not a running cost
  return `${r.msg} It costs ${money(r.cost)}.`;
}

/** Season-start setup for every club. Called from newCareer and startNextSeason. */
export function initFinance(c: Career): FinanceState {
  const old = c.fin as FinanceState | undefined;
  const f: FinanceState = {
    v: 1, club: c.userClub, season: c.season,
    base: {}, stat: old?.stat ?? {}, lg: {}, para: old?.para ?? {},
    wageBudget: 0, transferBudget: 0, overdraft: 0, startBalance: 0, bought: 0, sold: 0,
    gates: 0, broadcast: 0, commercial: 0, prize: 0, parachuteIn: 0, wages: 0, running: 0, interest: 0,
    weeks: [], embargo: false, insolvencies: old?.insolvencies ?? 0, lastAdmin: old?.lastAdmin ?? -9,
    finHit: old?.club === c.userClub ? old.finHit : 0, adminSack: false, warnAt: -99,
    past: old?.past ?? [],
  };
  const sameSeason = old && old.season === c.season && old.club !== c.userClub;
  const newSeason = !old || old.season !== c.season || sameSeason;
  if (sameSeason && c.week > 0) f.joinWeek = c.week;
  // Parachutes: age last season's, add new ones for clubs that dropped a rung.
  for (const league of ALL_LEAGUES) {
    const clubs = Object.values(c.clubs).filter((x) => x.league === league);
    const wages = clubs.map((x) => wageBillAnnual(c, x.name, league));
    f.base[league] = Math.max(0.3, median(wages) / LEAGUE_FIN[league].wageRatio);
    // Size the first time we meet a club: its wage bill against the league median (wages track income in real football).
    const wmed = Math.max(0.01, median(wages));
    clubs.forEach((x, i) => {
      if (f.stat[x.name] === undefined) f.stat[x.name] = clamp(Math.log(Math.max(0.01, wages[i] as number) / wmed), -1.2, 2.2);
    });
  }
  for (const club of Object.values(c.clubs)) {
    if (club.league === "OUT") continue;
    if (old && newSeason && old.season !== c.season) {
      const arr = f.para[club.name];
      if (arr) { arr.shift(); if (!arr.length) delete f.para[club.name]; }
      const was = old.lg?.[club.name];
      const a = LADDER.indexOf(was as LeagueId), b = LADDER.indexOf(lgOf(club));
      if (a >= 0 && b > a && PARACHUTE[was as string]) {
        const baseOld = old.base?.[was as LeagueId] ?? f.base[was as LeagueId] ?? 1;
        f.para[club.name] = (PARACHUTE[was as string] as number[]).map((s) => r2(s * baseOld));
      }
    }
    f.lg[club.name] = club.league;
  }
  c.fin = f;
  setBudgets(c, f);
  return f;
}

function setBudgets(c: Career, f: FinanceState): void {
  const club = c.clubs[c.userClub];
  if (!club) return;
  const league = lgOf(club);
  const rev = projectedRevenue(c, true);
  const wb = wageBillAnnual(c, club.name, league);
  f.startBalance = club.balance;
  f.wageBudget = r2(Math.max(LEAGUE_FIN[league].wageRatio * rev, wb * 0.92));
  f.overdraft = r2(Math.max(0.25 * rev, 0.4));
  const conf = clamp(club.confidence / 65, 0.7, 1.2);
  f.transferBudget = r2(Math.max(0, (0.10 * rev + 0.35 * Math.max(0, club.balance - 0.15 * rev)) * conf));
  f.bought = 0; f.sold = 0;
  f.embargo = club.balance < -f.overdraft;
}

// ---------- weekly model ----------
interface Ctx { homes: Set<string>; pos: Map<string, number>; size: Map<string, number> }
function ctxFor(c: Career, round: number): Ctx {
  const homes = new Set<string>(), pos = new Map<string, number>(), size = new Map<string, number>();
  for (const league of ALL_LEAGUES) {
    for (const fx of c.fixtures[league]?.[round] ?? []) homes.add(fx.home);
    const t = tableOf(c, league);
    t.forEach((x, i) => { pos.set(x.name, i + 1); size.set(x.name, t.length); });
  }
  return { homes, pos, size };
}
/** Gate income for one home match. */
function gatePerMatch(c: Career, f: FinanceState, club: MClub, posFrac: number): number {
  const L = LEAGUE_FIN[lgOf(club)];
  const R = rounds(c, lgOf(club));
  const m = sizeMult(f.stat[club.name] ?? 0, lgOf(club));
  return ((f.base[lgOf(club)] ?? 1) * L.gate / (R / 2)) * Math.pow(m, 0.9) * (0.92 + 0.16 * posFrac);
}
interface Weekly { gate: number; broadcast: number; commercial: number; parachute: number; wages: number; running: number }
function weeklyParts(c: Career, f: FinanceState, club: MClub, home: boolean, posFrac: number): Weekly {
  const league = lgOf(club);
  const L = LEAGUE_FIN[league];
  const R = rounds(c, league);
  const B = f.base[league] ?? 1;
  const m = sizeMult(f.stat[club.name] ?? 0, league);
  return {
    gate: home ? gatePerMatch(c, f, club, posFrac) : 0,
    broadcast: B * L.broadcast / R,
    commercial: B * (1 - L.gate - L.broadcast - L.merit) * Math.pow(m, 1.2) / R,
    parachute: (f.para[club.name]?.[0] ?? 0) / R,
    wages: squadOf(c, club.name).reduce((s, p) => s + p.wage, 0) / 1000,
    running: B * L.opex * Math.pow(m, 0.45) / R,
  };
}
/** Merit prize for finishing in 0-indexed position i of n (weights sum to n). */
function meritFor(c: Career, f: FinanceState, league: LeagueId, i: number, n: number): number {
  let sum = 0;
  for (let k = 0; k < n; k++) sum += Math.pow(n - k, 1.5);
  const w = (Math.pow(n - i, 1.5) / sum) * n;
  return (f.base[league] ?? 1) * LEAGUE_FIN[league].merit * w;
}

/** Called each matchweek after the round is played (c.week already advanced). */
export function weeklyFinance(c: Career): void {
  const f = finOf(c);
  const round = c.week - 1;
  const ctx = ctxFor(c, round);
  for (const club of Object.values(c.clubs)) {
    if (club.league === "OUT" || round >= rounds(c, lgOf(club))) continue; // that league's season is over
    const n = ctx.size.get(club.name) ?? 20;
    const posFrac = 1 - ((ctx.pos.get(club.name) ?? n / 2) - 1) / Math.max(1, n - 1);
    const w = weeklyParts(c, f, club, ctx.homes.has(club.name), club.p < 4 ? 0.5 : posFrac);
    const isUser = club.name === c.userClub;
    let upkeep = 0;
    if (isUser) {
      const cs = clubOf(c);
      w.gate *= gateFactor(cs, club.p < 4 ? 0.5 : posFrac);
      w.commercial *= commercialFactor(cs);
      const ev = clubWeek(cs, Math.max(0.5, projectedRevenue(c, false)), rounds(c, lgOf(club)));
      upkeep = ev.upkeep;
      if (c.staff) {
        const ss = staffOf(c);
        upkeep += staffBill(ss, Math.max(0.5, projectedRevenue(c, false))) / rounds(c, lgOf(club));
        const done = advanceAcademy(ss);
        if (done) pushInbox(c, done);
      }
      if (ev.done) pushInbox(c, ev.done);
      for (const d of ev.expired) pushInbox(c, `${d.brand} ${d.slot === "kit" ? "kit" : d.slot === "stadium" ? "naming" : "shirt"} deal has ended. A new one was agreed at fair value. Check the Sponsors screen for better offers.`);
      const fx = (c.fixtures[lgOf(club)]?.[round] ?? []).find((x) => x.home === club.name || x.away === club.name);
      if (fx && fx.hg != null && fx.ag != null) {
        const mine = fx.home === club.name ? fx.hg : fx.ag, theirs = fx.home === club.name ? fx.ag : fx.hg;
        noteResult(cs, mine > theirs, mine === theirs, mine, theirs);
      }
    }
    const interest = club.balance < 0 ? -club.balance * 0.07 / rounds(c, lgOf(club)) : 0;
    const net = w.gate + w.broadcast + w.commercial + w.parachute - w.wages - w.running - interest - upkeep;
    club.balance = r2(fin(club.balance + net));
    if (isUser) {
      f.gates += w.gate; f.broadcast += w.broadcast; f.commercial += w.commercial; f.parachuteIn += w.parachute;
      f.wages += w.wages; f.running += w.running + upkeep; f.interest += interest;
      f.weeks.push({ w: c.week, bal: club.balance });
      if (f.weeks.length > 60) f.weeks.shift();
    }
  }
  userConsequences(c, f);
}

function userConsequences(c: Career, f: FinanceState): void {
  const club = c.clubs[c.userClub];
  if (!club || club.league === "OUT" || c.phase === "sacked") return;
  const league = lgOf(club);
  const bill = wageBillAnnual(c, club.name, league);
  const over = bill / Math.max(0.1, f.wageBudget);
  let hit = 0;
  if (over > 1.25) hit += 1.0; else if (over > 1.10) hit += 0.5; else if (over > 1.03) hit += 0.2;
  if (club.balance < -f.overdraft) hit += 1.2; else if (club.balance < 0) hit += 0.4;
  if (hit > 0) {
    club.confidence = clamp(Math.round((club.confidence - hit) * 10) / 10, 0, 100);
    f.finHit += hit;
  }
  const rev = projectedRevenue(c, false);
  if (bill / Math.max(0.1, rev) > 0.9 && c.week - f.warnAt >= 8 && c.week > 4) {
    f.warnAt = c.week;
    pushInbox(c, `Finance warning: wages are ${Math.round(bill / rev * 100)}% of income. The board want them under ${Math.round(LEAGUE_FIN[league].wageRatio * 100 + 10)}%. Sell or stop adding to the wage bill.`);
  }
  if (!f.embargo && club.balance < -f.overdraft) {
    f.embargo = true;
    pushInbox(c, `The bank has called in the overdraft. The board impose a transfer embargo until the balance is back above ${money(-f.overdraft * 0.6)}.`);
  } else if (f.embargo && club.balance > -f.overdraft * 0.6) {
    f.embargo = false;
    pushInbox(c, "The embargo is lifted. The books are back inside the overdraft limit.");
  }
  if (club.balance < -f.overdraft * 1.5) administration(c, f, club);
}

/** Insolvency: points deduction, forced sales, and the sack on a repeat. */
function administration(c: Career, f: FinanceState, club: MClub): void {
  f.insolvencies++;
  const repeat = c.seasonsPlayed - f.lastAdmin <= 3 && f.lastAdmin > -9;
  f.lastAdmin = c.seasonsPlayed;
  club.pts = Math.max(0, club.pts - 9);
  const squad = [...squadOf(c, club.name)].sort((a, b) => b.value - a.value);
  const keep = new Set([...squad].sort((a, b) => b.rating - a.rating).slice(0, 5).map((p) => p.id));
  const sold: string[] = [];
  for (const p of squad) {
    if (club.balance >= -f.overdraft * 0.5 || sold.length >= 5) break;
    if (keep.has(p.id) || squadOf(c, club.name).length <= 16) continue;
    const fee = r2(p.value * 0.75);
    club.balance = r2(club.balance + fee);
    f.sold += fee;
    p.marketClub = "Sold by the administrators"; p.club = "MARKET"; p.wage = Math.max(1, p.wage);
    c.xi = c.xi.filter((id) => id !== p.id); c.subs = c.subs.filter((id) => id !== p.id);
    sold.push(p.name);
  }
  pushInbox(c, `${club.name} enter administration. Nine points are deducted and the administrators sell ${sold.length ? sold.join(", ") : "what they can"} to meet the debts.`);
  club.confidence = clamp(club.confidence - 25, 0, 100);
  f.finHit += 25;
  if (repeat) { f.adminSack = true; c.phase = "sacked"; pushInbox(c, "A second insolvency in three years. The board dismiss you. The club will not forgive it."); }
  f.embargo = club.balance < -f.overdraft;
}

// ---------- projections ----------
interface Projection {
  revenue: number; gates: number; broadcast: number; commercial: number; prize: number; parachute: number;
  wages: number; running: number; interest: number; endBalance: number;
}
/** Whole-season income estimate. `neutral` assumes mid-table prize money. */
function projectedRevenue(c: Career, neutral: boolean): number {
  const p = projectSeason(c, neutral);
  return p.revenue;
}
export function projectSeason(c: Career, neutral = false): Projection {
  const f = c.fin as FinanceState;
  const club = c.clubs[c.userClub] as MClub;
  const league = lgOf(club);
  const R = rounds(c, league);
  const t = tableOf(c, league);
  const n = t.length;
  const i0 = Math.max(0, t.findIndex((x) => x.name === club.name));
  const posFrac = neutral || club.p < 4 ? 0.5 : 1 - i0 / Math.max(1, n - 1);
  const done = neutral ? 0 : Math.min(R, c.week);
  let homesLeft = 0;
  for (let r = done; r < R; r++) if ((c.fixtures[league]?.[r] ?? []).some((x) => x.home === club.name)) homesLeft++;
  const w = weeklyParts(c, f, club, false, posFrac);
  const left = R - done;
  const g = gatePerMatch(c, f, club, posFrac) * homesLeft;
  const merit = meritFor(c, f, league, neutral || club.p < 4 ? (n - 1) / 2 : i0, n);
  const interestRate = club.balance < 0 ? -club.balance * 0.07 : 0;
  const p: Projection = {
    gates: (neutral ? 0 : f.gates) + g,
    broadcast: (neutral ? 0 : f.broadcast) + w.broadcast * left,
    commercial: (neutral ? 0 : f.commercial) + w.commercial * left,
    prize: neutral ? meritFor(c, f, league, (n - 1) / 2, n) : merit,
    parachute: (neutral ? 0 : f.parachuteIn) + w.parachute * left,
    wages: (neutral ? 0 : f.wages) + w.wages * left,
    running: (neutral ? 0 : f.running) + w.running * left,
    interest: (neutral ? 0 : f.interest) + interestRate * (left / R),
    revenue: 0, endBalance: 0,
  };
  p.revenue = p.gates + p.broadcast + p.commercial + p.prize + p.parachute;
  const remainingIncome = g + (w.broadcast + w.commercial + w.parachute) * left + merit;
  p.endBalance = club.balance + remainingIncome - (w.wages + w.running) * left - interestRate * (left / R);
  for (const k of Object.keys(p) as (keyof Projection)[]) p[k] = fin(p[k]);
  return p;
}

// ---------- hooks used by career.ts ----------
/** Transfer gate for placeBid. Returns a refusal message, or "" if the bid may go in. */
export function financeBidBlock(c: Career, fee: number, wage: number, isFree: boolean): string {
  const f = finOf(c);
  const club = c.clubs[c.userClub] as MClub;
  const league = lgOf(club);
  if (f.embargo) {
    const bill = wageBillAnnual(c, club.name, league) + wage * rounds(c, league) / 1000;
    if (!isFree || bill > f.wageBudget)
      return `Transfer embargo. The bank has the club over its ${money(f.overdraft)} overdraft. Only free signings inside the wage budget are allowed until the balance recovers.`;
  }
  if (!isFree && fee > club.balance + f.overdraft * 0.5)
    return `The board won't sanction ${money(fee)}. Balance ${money(club.balance)} plus half the ${money(f.overdraft)} overdraft will not cover it.`;
  return "";
}
/** Record a completed transfer (positive = money in). Overspending the budget costs board confidence. */
export function noteTransfer(c: Career, amount: number): void {
  const f = finOf(c);
  const club = c.clubs[c.userClub] as MClub;
  if (amount >= 0) { f.sold += amount; return; }
  f.bought += -amount;
  const left = transferRemaining(c);
  if (left < 0) {
    const rev = Math.max(1, projectedRevenue(c, true));
    const hit = clamp(Math.min(-left, -amount) / rev * 30, 0, 10);
    club.confidence = clamp(Math.round((club.confidence - hit) * 10) / 10, 0, 100);
    f.finHit += hit;
    pushInbox(c, `The board are unhappy. That deal took transfer spending ${money(-left)} over the budget.`);
  }
}
export const transferRemaining = (c: Career): number => {
  const f = finOf(c);
  return r2(f.transferBudget - f.bought + 0.5 * f.sold);
};

/** Season end, once per club, in table order (i is 0-indexed finishing place). Replaces the old flat prize money. */
export function settleSeasonMoney(c: Career, league: LeagueId, club: MClub, i: number, n: number): void {
  const f = finOf(c);
  const prize = meritFor(c, f, league, i, n);
  club.balance = r2(fin(club.balance + prize));
  const z = 1 - (2 * i) / Math.max(1, n - 1);
  f.stat[club.name] = clamp((f.stat[club.name] ?? 0) + 0.08 * z + (i === 0 ? 0.03 : 0), -1.4, 2.2);
  if (club.name !== c.userClub) {
    // Owners cover AI clubs that go too deep, so the simulated world stays solvent.
    const floor = -0.3 * (f.base[league] ?? 1);
    if (club.balance < floor) club.balance = r2(floor);
    return;
  }
  f.prize += prize;
  {
    // Sponsor bonuses for a high finish, paid with the prize money.
    const cs = clubOf(c);
    const b = settleBonuses(cs, i + 1, 0, f.commercial);
    if (b.total > 0) {
      club.balance = r2(fin(club.balance + b.total));
      f.commercial += b.total;
      pushInbox(c, `Sponsor bonuses paid: ${b.lines.join(", ")}.`);
    }
    const homeGames = Math.max(1, Math.round(rounds(c, league) / 2));
    cs.history = [...cs.history, { season: c.season, gates: r2(f.gates), avgAtt: attendanceFor(cs, 1 - i / Math.max(1, n - 1)).attendance, sold: homeGames }].slice(-8);
  }
  const S: FinSeason = {
    season: c.season, club: club.name, league, pos: i + 1,
    gates: r2(f.gates), broadcast: r2(f.broadcast), commercial: r2(f.commercial), prize: r2(f.prize),
    parachute: r2(f.parachuteIn), wages: r2(f.wages), running: r2(f.running), interest: r2(f.interest),
    transfersNet: r2(f.sold - f.bought), balanceEnd: club.balance,
    ...(f.joinWeek ? { from: f.joinWeek } : {}),
  };
  f.past = [...f.past, S].slice(-6);
  const income = S.gates + S.broadcast + S.commercial + S.prize + S.parachute;
  const profit = (income - S.wages - S.running - S.interest) / Math.max(1, income);
  const d = profit > 0.08 ? 4 : profit > 0 ? 2 : profit > -0.1 ? -2 : -6;
  club.confidence = clamp(club.confidence + d, 0, 100);
  if (d < 0) f.finHit += -d;
  pushInbox(c, `Season accounts: income ${money(income)}, wages ${money(S.wages)}, running costs ${money(S.running)}. ${profit >= 0 ? "A trading profit" : "A trading loss"} of ${money(Math.abs(income - S.wages - S.running - S.interest))} before transfers.`);
}

/** Make an old or partial save safe: fill every field, drop non-finite numbers. */
export function normalizeFinance(c: Career): void {
  const f = c.fin as FinanceState | undefined;
  if (!f) return;
  if (f.v !== 1 || typeof f.club !== "string") { c.fin = undefined; return; }
  f.base = f.base ?? {}; f.stat = f.stat ?? {}; f.lg = f.lg ?? {}; f.para = f.para ?? {};
  f.weeks = (f.weeks ?? []).filter((x) => Number.isFinite(x?.bal));
  f.past = f.past ?? [];
  for (const k of ["wageBudget", "transferBudget", "overdraft", "startBalance", "bought", "sold", "gates", "broadcast",
    "commercial", "prize", "parachuteIn", "wages", "running", "interest", "finHit", "insolvencies", "lastAdmin", "warnAt"] as const)
    (f as unknown as Record<string, number>)[k] = fin((f as unknown as Record<string, number>)[k] ?? 0);
  f.embargo = !!f.embargo; f.adminSack = !!f.adminSack;
}

// ---------- read-only view for the UI ----------
export interface FinanceView {
  league: LeagueId; rounds: number; week: number; balance: number;
  proj: Projection; bill: number; wageBudget: number; wageIncome: number; wageTarget: number;
  transferBudget: number; transferLeft: number; overdraft: number; embargo: boolean;
  attendance: number; capacity: number; gatePerMatch: number; parachute: number;
  ledger: { gates: number; broadcast: number; commercial: number; prize: number; parachute: number; wages: number; running: number; interest: number };
  weeks: { w: number; bal: number }[]; past: FinSeason[]; confidence: number; joinWeek?: number;
  status: "healthy" | "tight" | "danger" | "insolvent";
  insolvencies: number;
}
export function financeView(c: Career): FinanceView {
  const f = finOf(c);
  const club = c.clubs[c.userClub] as MClub;
  const league = lgOf(club);
  const proj = projectSeason(c);
  const bill = wageBillAnnual(c, club.name, league);
  const t = tableOf(c, league);
  const posFrac = club.p < 4 ? 0.5 : 1 - Math.max(0, t.findIndex((x) => x.name === club.name)) / Math.max(1, t.length - 1);
  const m = sizeMult(f.stat[club.name] ?? 0, league);
  const cs = clubOf(c);
  const cap = cs.stadium.capacity;
  const att = attendanceFor(cs, posFrac).attendance;
  const status = club.balance < -f.overdraft * 1.5 ? "insolvent" : club.balance < -f.overdraft || f.embargo ? "danger"
    : club.balance < 0 || bill > f.wageBudget * 1.05 ? "tight" : "healthy";
  return {
    league, rounds: rounds(c, league), week: c.week, balance: club.balance, proj, bill,
    wageBudget: f.wageBudget, wageIncome: bill / Math.max(0.1, proj.revenue), wageTarget: LEAGUE_FIN[league].wageRatio,
    transferBudget: f.transferBudget, transferLeft: transferRemaining(c), overdraft: f.overdraft, embargo: f.embargo,
    attendance: att, capacity: cap, gatePerMatch: gatePerMatch(c, f, club, posFrac) * gateFactor(cs, posFrac), parachute: f.para[club.name]?.[0] ?? 0,
    ledger: { gates: f.gates, broadcast: f.broadcast, commercial: f.commercial, prize: f.prize, parachute: f.parachuteIn,
      wages: f.wages, running: f.running, interest: f.interest },
    weeks: f.weeks, past: f.past, confidence: club.confidence, joinWeek: f.joinWeek, status, insolvencies: f.insolvencies,
  };
}

/** Season income and costs for any club, as the model sees it (used by rigs). Prize money assumes finishing place `place` (1-indexed), default mid-table. */
export function modelClub(c: Career, name: string, place?: number) {
  const f = finOf(c);
  const club = c.clubs[name] as MClub;
  const league = lgOf(club);
  const R = rounds(c, league), n = tableOf(c, league).length;
  const i = place ? place - 1 : (n - 1) / 2;
  const w = weeklyParts(c, f, club, false, 1 - i / Math.max(1, n - 1));
  const gates = gatePerMatch(c, f, club, 1 - i / Math.max(1, n - 1)) * (R / 2);
  const prize = meritFor(c, f, league, i, n);
  const revenue = gates + (w.broadcast + w.commercial + w.parachute) * R + prize;
  const wages = w.wages * R, running = w.running * R;
  return { revenue, wages, running, margin: revenue - wages - running, stature: f.stat[name] ?? 0 };
}

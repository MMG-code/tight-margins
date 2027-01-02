// Headless economy & AI difficulty sweep for Tight Margins.
// Report script only: reads the live engines, never patches them.
// Not named *_rig.ts, so CI does not add it to the pull-request set.
//
// Usage:
//   npx tsx scripts/economy_sweep.ts
//   npx tsx scripts/economy_sweep.ts --quick
//   npx tsx scripts/economy_sweep.ts --shard 1/4 --career-only
//   npx tsx scripts/economy_sweep.ts --out /tmp/sweep.json
import { writeFileSync } from "node:fs";
import * as G from "../client/src/game";
import * as C from "../client/src/draftcup";
import * as M from "../client/src/career";
import * as F from "../client/src/finance";
import {
  MANAGERS,
  TROPHY_BONUS,
  managerWageRate,
  managersFor,
  priorTrophies,
} from "../client/src/data/managers";
import {
  MANAGER_PACK,
  PACK_TROPHY_WEIGHT,
  packManagersFor,
  packWageRate,
  type PackManager,
} from "../client/src/data/managers-pack";

type DuelStrat =
  | "cpu" | "random" | "cheapYoung" | "genius"
  | "primeAge" | "starHeavy" | "balanced" | "veteranValue";
type CareerStyle = "spender" | "wheeler" | "youth" | "presser" | "pragmatist" | "chaos" | "saver" | "balanced" | "reckless";
type ClubBand = "top" | "mid" | "bottom";

const DUEL_STRATS: DuelStrat[] = [
  "cpu", "random", "cheapYoung", "genius",
  "primeAge", "starHeavy", "balanced", "veteranValue",
];
const HUMAN_STRATS: DuelStrat[] = [
  "cheapYoung", "primeAge", "starHeavy", "balanced", "veteranValue", "random",
];
const CAREER_STYLES: CareerStyle[] = [
  "spender", "wheeler", "youth", "presser", "pragmatist", "chaos", "saver", "balanced", "reckless",
];
const TIERS = [
  { id: "tight", mult: 0.85 },
  { id: "standard", mult: 1.3 },
  { id: "splash", mult: 2.2 },
] as const;
const GREEK_BIG = new Set(["Olympiacos", "Panathinaikos", "AEK", "AEK Athens", "PAOK"]);
const LIVE_BIG_CLUBS = new Set([
  "Manchester United", "Arsenal", "Chelsea", "Liverpool", "Manchester City",
  "Tottenham Hotspur", "Real Madrid", "Barcelona", "Atlético Madrid",
  "Atletico Madrid", "Valencia", "Sevilla",
  "Bayern Munich", "Dortmund", "Leverkusen", "Leipzig",
  "Juventus", "Inter", "Milan", "Napoli", "Roma",
  "PSG", "Marseille", "Lyon", "Monaco",
]);

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback;
};
const QUICK = flag("--quick");
const CAREER_ONLY = flag("--career-only");
const DUEL_ONLY = flag("--duel-only");
const CUP_ONLY = flag("--cup-only");
const OUT = opt("--out", "");
const shardArg = opt("--shard", "1/1");
const [shard, shards] = shardArg.split("/").map(Number) as [number, number];

const rnd = (n: number) => Math.floor(Math.random() * n);
const pickFrom = <T,>(a: T[]): T => a[rnd(a.length)] as T;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const med = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1] as number;
};
const pctl = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] as number;
};
const finite = (n: unknown) => typeof n === "number" && Number.isFinite(n);

/** Same rounding the live Duel setup uses (Duel.tsx tierBudget). Copied
 *  here so this script does not import the React screen. */
const tierBudget = (eraPrice: number, mult: number) => {
  const raw = eraPrice * mult;
  return raw < 20 ? Math.max(3, Math.round(raw)) : Math.max(5, Math.round(raw / 5) * 5);
};

const issues: string[] = [];
const note = (s: string) => { if (issues.length < 80) issues.push(s); };

function affordableIdx(s: G.GameState): number[] {
  const task = s.queue[0];
  if (!task) return [];
  const side = s.sides[task.side] as G.Side;
  const idx = s.cards.map((_, i) => i).filter((i) => {
    const c = s.cards[i] as G.Card;
    return c.kind === "manager" || c.price <= side.cash;
  });
  if (idx.length) return idx;
  let best = 0;
  s.cards.forEach((c, i) => { if (c.price < (s.cards[best] as G.Card).price) best = i; });
  return [best];
}

function ageOfCard(s: G.GameState, i: number): number {
  const c = s.cards[i] as G.Card;
  const p = c.playerId ? G.PLAYERS.get(c.playerId) : undefined;
  return p ? G.ageAt(p, G.currentSeason(s)) : 99;
}

function cheapYoungPick(s: G.GameState): number {
  const season = G.currentSeason(s);
  const idx = affordableIdx(s);
  const players = idx.filter((i) => (s.cards[i] as G.Card).kind === "player");
  if (!players.length) {
    return idx.sort((a, b) => (s.cards[a] as G.Card).price - (s.cards[b] as G.Card).price)[0] ?? 0;
  }
  const young = players.filter((i) => {
    const c = s.cards[i] as G.Card;
    const p = c.playerId ? G.PLAYERS.get(c.playerId) : undefined;
    return p && G.ageAt(p, season) <= 25;
  });
  const pool = young.length ? young : players;
  return pool.sort((a, b) => (s.cards[a] as G.Card).price - (s.cards[b] as G.Card).price)[0] ?? 0;
}

function geniusPick(s: G.GameState): number {
  const season = G.currentSeason(s);
  const endYear = s.spanStart + 7;
  let best = affordableIdx(s)[0] ?? 0;
  let bestScore = -Infinity;
  for (const i of affordableIdx(s)) {
    const card = s.cards[i] as G.Card;
    let score: number;
    if (card.kind === "manager") {
      const m = MANAGERS.find((x) => x.name === card.managerName && x.league === card.managerLeague)
        ?? MANAGERS.find((x) => x.name === card.managerName);
      const seasonsLeft = 7 - s.seasonIdx;
      const bonuses = m
        ? m.trophies
            .filter(([y]) => y >= season && y < s.spanStart + 7)
            .reduce((a, [, t]) => a + TROPHY_BONUS[t] * s.budget, 0)
        : 0;
      score = bonuses - card.price * seasonsLeft;
    } else {
      const p = card.playerId ? G.PLAYERS.get(card.playerId) : undefined;
      if (!p) continue;
      const finalV = G.valueAt(p, endYear) ?? 0;
      let peak = finalV;
      for (let y = season + 1; y <= endYear; y++) peak = Math.max(peak, G.valueAt(p, y) ?? 0);
      score = Math.max(finalV, peak * 0.95) - card.price;
    }
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}

function pickFor(strategy: DuelStrat, s: G.GameState): number {
  if (strategy === "cpu") return G.cpuPickIndex(s);
  if (strategy === "random") return pickFrom(affordableIdx(s));
  if (strategy === "cheapYoung") return cheapYoungPick(s);
  if (strategy === "genius") return geniusPick(s);
  const idx = affordableIdx(s);
  const players = idx.filter((i) => (s.cards[i] as G.Card).kind === "player");
  if (!players.length) return idx.sort((a, b) => (s.cards[a] as G.Card).price - (s.cards[b] as G.Card).price)[0] ?? 0;
  const price = (i: number) => (s.cards[i] as G.Card).price;
  const byPrice = [...players].sort((a, b) => price(a) - price(b));
  const band = (lo: number, hi: number) => players.filter((i) => ageOfCard(s, i) >= lo && ageOfCard(s, i) <= hi);
  if (strategy === "primeAge") {
    const p = band(24, 29);
    return (p.length ? p : players).sort((a, b) => price(b) - price(a))[0] ?? 0;
  }
  if (strategy === "starHeavy") return byPrice[byPrice.length - 1] ?? 0;
  if (strategy === "veteranValue") {
    const p = band(30, 99);
    return (p.length ? p : players).sort((a, b) => price(a) - price(b))[0] ?? 0;
  }
  return byPrice[Math.floor(byPrice.length / 2)] ?? 0;
}

function sellFor(strategy: DuelStrat, s: G.GameState, sideIdx: number): { slots: number[]; sack: boolean } {
  const side = s.sides[sideIdx] as G.Side;
  const season = G.currentSeason(s);
  const cap = G.salesCap(s);
  let slots: number[] = [];
  let sack = false;
  if (strategy === "cpu") {
    const d = G.cpuSellDecision(s, sideIdx);
    slots = d.slots; sack = d.sack;
  } else if (strategy === "random") {
    side.squad.forEach((signing, slot) => { if (signing && Math.random() < 0.15) slots.push(slot); });
    sack = Math.random() < 0.05;
  } else if (strategy === "cheapYoung") {
    side.squad.forEach((signing, slot) => {
      if (!signing) return;
      const p = G.PLAYERS.get(signing.playerId);
      if (p && G.ageAt(p, season) >= 30) slots.push(slot);
    });
  } else if (strategy === "genius") {
    side.squad.forEach((signing, slot) => {
      if (!signing) return;
      const p = G.PLAYERS.get(signing.playerId);
      if (!p) return;
      const now = G.valueAt(p, season) ?? 0;
      const next = G.valueAt(p, Math.min(s.spanStart + 7, season + 1)) ?? 0;
      const finalV = G.valueAt(p, s.spanStart + 7) ?? 0;
      if (next < now * 0.97 || finalV < now * 0.8) slots.push(slot);
    });
    if (side.manager) {
      const m = MANAGERS.find((x) => x.name === side.manager?.name && x.league === side.manager?.league);
      const future = m?.trophies.some(([y]) => y >= season && y < s.spanStart + 7);
      if (!future && side.manager.wagePerYear > s.budget * 0.012) sack = true;
    }
  } else {
    const d = G.cpuSellDecision(s, sideIdx);
    slots = d.slots; sack = d.sack;
  }
  slots.sort((a, b) => {
    const va = side.squad[a] ? (G.valueAt(G.PLAYERS.get(side.squad[a]!.playerId)!, season) ?? 0) : 0;
    const vb = side.squad[b] ? (G.valueAt(G.PLAYERS.get(side.squad[b]!.playerId)!, season) ?? 0) : 0;
    return vb - va;
  });
  return { slots: slots.slice(0, cap), sack };
}

function swapFor(strategy: DuelStrat, s: G.GameState, sideIdx: number): { slot: number | null; leftoverId: string | null } {
  const side = s.sides[sideIdx] as G.Side;
  const season = G.currentSeason(s);
  if (strategy === "cpu" || strategy === "primeAge" || strategy === "starHeavy" || strategy === "balanced" || strategy === "veteranValue") {
    return G.cpuSwapDecision(s, sideIdx);
  }
  if (strategy === "random") {
    if (Math.random() > 0.35) return { slot: null, leftoverId: null };
    const slots = side.squad.map((x, i) => (x ? i : -1)).filter((i) => i >= 0);
    if (!slots.length) return { slot: null, leftoverId: null };
    const slot = pickFrom(slots);
    const options = G.swapOptions(s, sideIdx, slot);
    if (!options.length) return { slot: null, leftoverId: null };
    return { slot, leftoverId: pickFrom(options).playerId };
  }
  if (strategy === "cheapYoung") {
    for (let slot = 0; slot < side.squad.length; slot++) {
      const signing = side.squad[slot];
      if (!signing) continue;
      const p = G.PLAYERS.get(signing.playerId);
      if (!p || G.ageAt(p, season) < 30) continue;
      const now = G.valueAt(p, season) ?? 0;
      const options = G.swapOptions(s, sideIdx, slot)
        .filter((o) => side.cash + now * 0.95 >= o.price)
        .sort((a, b) => {
          const pa = G.PLAYERS.get(a.playerId); const pb = G.PLAYERS.get(b.playerId);
          return (pa ? G.ageAt(pa, season) : 99) - (pb ? G.ageAt(pb, season) : 99);
        });
      if (options.length) return { slot, leftoverId: (options[0] as { playerId: string }).playerId };
    }
    return { slot: null, leftoverId: null };
  }
  let best: { slot: number; leftoverId: string; gain: number } | null = null;
  side.squad.forEach((signing, slot) => {
    if (!signing) return;
    const p = G.PLAYERS.get(signing.playerId);
    if (!p) return;
    const now = G.valueAt(p, season) ?? 0;
    const curFinal = G.valueAt(p, s.spanStart + 7) ?? 0;
    for (const o of G.swapOptions(s, sideIdx, slot)) {
      if (side.cash + now * 0.95 < o.price) continue;
      const inc = G.PLAYERS.get(o.playerId);
      if (!inc) continue;
      const gain = (G.valueAt(inc, s.spanStart + 7) ?? 0) - curFinal - (o.price - now * 0.95);
      if (!best || gain > best.gain) best = { slot, leftoverId: o.playerId, gain };
    }
  });
  const b = best as { slot: number; leftoverId: string; gain: number } | null;
  return b && b.gain > s.budget * 0.01
    ? { slot: b.slot, leftoverId: b.leftoverId }
    : { slot: null, leftoverId: null };
}

interface DuelGame {
  slice: string;
  mode: G.Mode;
  teamSize: G.TeamSize;
  strategies: [DuelStrat, DuelStrat];
  winner: number;
  margin: number;
  totals: [number, number];
  cash: [number, number];
  playerPL: [number, number];
  managerPL: [number, number];
  minCash: number;
  maxCash: number;
  budget: number;
  tier: string;
  leagues: string;
  spanStart: number;
  decade: string;
  softLock: boolean;
  nan: boolean;
  negative: boolean;
  overflow: boolean;
  crash: string | null;
}

const CORE_SETS: G.League[][] = [
  ["PL"], ["ES"], ["DE"], ["IT"], ["FR"],
  ["PL", "ES", "DE", "IT", "FR"], ["PL", "ES"], ["DE", "IT", "FR"],
];
const EXTRA_SETS: G.League[][] = [
  ["CH"], ["L1"], ["L2"], ["CH", "L1", "L2"], ["GR"], ["NL"], ["SC"],
  ["PT"], ["TR"], ["BE"], ["EK"], ["MLS"], ["PL", "CH"],
  ["PL", "CH", "L1", "L2"], ["ES", "PT", "NL"], ["GR", "SC", "BE"],
  G.ALL_LEAGUES.filter((l) => l !== "LU"),
];

function decadeOf(year: number): string {
  if (year < 2000) return "1990s";
  if (year < 2010) return "2000s";
  return "2010s";
}

function inspectSide(s: G.GameState, tag: string): { nan: boolean; negative: boolean; overflow: boolean; minCash: number; maxCash: number } {
  let nan = false, negative = false, overflow = false;
  let minCash = Infinity, maxCash = -Infinity;
  for (const side of s.sides) {
    if (!finite(side.cash) || !finite(s.budget)) { nan = true; note(`${tag} non-finite cash/budget`); }
    if (side.cash < 0) { negative = true; note(`${tag} negative cash ${side.cash}`); }
    if (Math.abs(side.cash) > 1e6) { overflow = true; note(`${tag} cash overflow ${side.cash}`); }
    minCash = Math.min(minCash, side.cash);
    maxCash = Math.max(maxCash, side.cash);
    if (side.manager && (!finite(side.manager.wagePerYear) || side.manager.wagePerYear < 0)) {
      nan = true; note(`${tag} bad manager wage`);
    }
  }
  return { nan, negative, overflow, minCash, maxCash };
}

function playDuel(
  slice: string,
  mode: G.Mode,
  teamSize: G.TeamSize,
  strategies: [DuelStrat, DuelStrat],
  leagues: G.League[],
  tier: (typeof TIERS)[number],
  gameIdx: number,
): DuelGame {
  const packs = [...G.ALL_PACK_IDS];
  let starts = G.validSpanStarts(packs, leagues, G.FORMATIONS[teamSize]);
  if (!starts.length) {
    note(`no valid spans ${leagues.join("+")} ${mode} ${teamSize}`);
    starts = G.validSpanStarts(packs, ["PL"], G.FORMATIONS[teamSize]);
  }
  const spanStart = starts[gameIdx % starts.length] as number;
  const budget = tierBudget(G.eraBudget(spanStart, leagues, G.FORMATIONS[teamSize]), tier.mult);
  const empty: DuelGame = {
    slice, mode, teamSize, strategies, winner: -1, margin: 0, totals: [0, 0], cash: [0, 0],
    playerPL: [0, 0], managerPL: [0, 0], minCash: 0, maxCash: 0, budget, tier: tier.id,
    leagues: leagues.join("+"), spanStart, decade: decadeOf(spanStart),
    softLock: true, nan: false, negative: false, overflow: false, crash: null,
  };
  try {
    let s = G.newGame({
      names: [strategies[0], strategies[1]], cpu: false, mode, teamSize, leagues, packs, spanStart, budget,
    });
    let guard = 0;
    let minCash = Infinity, maxCash = -Infinity, nan = false, negative = false, overflow = false;
    while (s.phase !== "final" && guard++ < 900) {
      const snap = inspectSide(s, `${slice}/${gameIdx}`);
      nan = nan || snap.nan; negative = negative || snap.negative; overflow = overflow || snap.overflow;
      minCash = Math.min(minCash, snap.minCash); maxCash = Math.max(maxCash, snap.maxCash);
      if (s.phase === "draft" || s.phase === "window-draft") {
        const task = s.queue[0];
        if (!task) break;
        const strategy = strategies[task.side] as DuelStrat;
        if (strategy === "cpu") s = G.cpuMaybeBuyClue(s);
        s = G.applyPick(s, pickFor(strategy, s));
      } else if (s.phase === "season") {
        s = G.advanceSeason(s);
      } else if (s.phase === "window-sell") {
        const d = sellFor(strategies[s.sellTurn] as DuelStrat, s, s.sellTurn);
        s = G.applySell(s, s.sellTurn, d.slots, d.sack);
      } else if (s.phase === "swap") {
        const d = swapFor(strategies[s.sellTurn] as DuelStrat, s, s.sellTurn);
        s = G.applySwap(s, s.sellTurn, d.slot, d.leftoverId);
      }
    }
    const f0 = G.finalSide(s, 0);
    const f1 = G.finalSide(s, 1);
    if (![f0.total, f1.total, f0.cash, f1.cash, f0.playerPL, f1.playerPL, f0.managerPL, f1.managerPL].every(finite)) {
      nan = true; note(`${slice}/${gameIdx} non-finite final`);
    }
    return {
      ...empty,
      winner: f0.total === f1.total ? -1 : f0.total > f1.total ? 0 : 1,
      margin: Math.abs(f0.total - f1.total),
      totals: [f0.total, f1.total],
      cash: [f0.cash, f1.cash],
      playerPL: [f0.playerPL, f1.playerPL],
      managerPL: [f0.managerPL, f1.managerPL],
      minCash, maxCash, softLock: s.phase !== "final", nan, negative, overflow, crash: null,
    };
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    note(`crash duel ${slice}/${gameIdx}: ${msg}`);
    return { ...empty, crash: msg };
  }
}

function h2hWin(games: DuelGame[], a: DuelStrat, b: DuelStrat): { n: number; aWin: number; bWin: number; draw: number } {
  let n = 0, aWin = 0, bWin = 0, draw = 0;
  for (const g of games) {
    const iA = g.strategies[0] === a && g.strategies[1] === b ? 0
      : g.strategies[0] === b && g.strategies[1] === a ? 1 : -1;
    if (iA < 0) continue;
    n++;
    if (g.winner < 0) draw++;
    else if (g.strategies[g.winner] === a) aWin++;
    else bWin++;
  }
  return { n, aWin, bWin, draw };
}

function summariseDuel(games: DuelGame[]) {
  const byConfig: Record<string, DuelGame[]> = {};
  for (const g of games) {
    const extra = g.leagues.split("+").some((lg) => G.EXTRA_LEAGUES.includes(lg as G.League));
    const key = `${g.slice}|${g.mode}|${g.teamSize}|${extra ? "extra" : "core"}`;
    (byConfig[key] ??= []).push(g);
  }
  const configs = Object.entries(byConfig).map(([key, rows]) => {
    const [slice, mode, teamSize, pool] = key.split("|");
    const vsCpu = HUMAN_STRATS.concat(["genius"]).map((st) => {
      const h = h2hWin(rows, st, "cpu");
      return { strategy: st, n: h.n, winPct: pct(h.aWin, h.n - h.draw), rawWinPct: pct(h.aWin, h.n) };
    });
    const cpuVsRandom = h2hWin(rows, "cpu", "random");
    const cpuVsCheap = h2hWin(rows, "cpu", "cheapYoung");
    const cpuVsGenius = h2hWin(rows, "cpu", "genius");
    const cheapOverall = rows.flatMap((r) => r.strategies.map((st, side) => ({ r, st, side }))).filter((x) => x.st === "cheapYoung");
    const byTier = TIERS.map((t) => {
      const sub = rows.filter((r) => r.tier === t.id);
      const h = h2hWin(sub, "cheapYoung", "cpu");
      return { tier: t.id, n: sub.length, cheapVsCpu: pct(h.aWin, h.n - h.draw), softLocks: sub.filter((r) => r.softLock).length };
    });
    const byLeague: Record<string, { n: number; cheapVsCpu: number; cpuVsRandom: number }> = {};
    for (const lg of [...new Set(rows.map((r) => r.leagues))]) {
      const sub = rows.filter((r) => r.leagues === lg);
      const h = h2hWin(sub, "cheapYoung", "cpu");
      const c = h2hWin(sub, "cpu", "random");
      byLeague[lg] = { n: sub.length, cheapVsCpu: pct(h.aWin, h.n - h.draw), cpuVsRandom: pct(c.aWin, c.n - c.draw) };
    }
    const byDecade: Record<string, number> = {};
    for (const d of ["1990s", "2000s", "2010s"]) {
      const sub = rows.filter((r) => r.decade === d);
      const cheap = sub.flatMap((r) => r.strategies.map((st, side) => ({ r, st, side }))).filter((x) => x.st === "cheapYoung");
      byDecade[d] = pct(cheap.filter(({ r, side }) => r.winner === side).length, cheap.length);
    }
    return {
      slice, mode, teamSize: Number(teamSize), pool, games: rows.length,
      seasons: rows.length * 7,
      softLocks: rows.filter((r) => r.softLock).length,
      crashes: rows.filter((r) => r.crash).length,
      nan: rows.filter((r) => r.nan).length,
      negativeCash: rows.filter((r) => r.negative).length,
      overflow: rows.filter((r) => r.overflow).length,
      avgMargin: r2(avg(rows.map((r) => r.margin))),
      cpuVsRandom: pct(cpuVsRandom.aWin, cpuVsRandom.n - cpuVsRandom.draw),
      cpuVsCheapYoung: pct(cpuVsCheap.aWin, cpuVsCheap.n - cpuVsCheap.draw),
      cheapYoungVsCpu: pct(cpuVsCheap.bWin, cpuVsCheap.n - cpuVsCheap.draw),
      cpuVsGenius: pct(cpuVsGenius.aWin, cpuVsGenius.n - cpuVsGenius.draw),
      cheapYoungOverall: pct(cheapOverall.filter(({ r, side }) => r.winner === side).length, cheapOverall.length),
      vsCpu, byTier, byLeague, byDecade,
      managerPL: Object.fromEntries(DUEL_STRATS.map((st) => {
        const mine = rows.flatMap((r) => r.strategies.map((x, side) => ({ r, side, x }))).filter((x) => x.x === st);
        return [st, r2(avg(mine.map(({ r, side }) => r.managerPL[side] as number)))];
      })),
    };
  });
  return {
    games: games.length,
    seasons: games.length * 7,
    softLocks: games.filter((g) => g.softLock).length,
    crashes: games.filter((g) => g.crash).length,
    nan: games.filter((g) => g.nan).length,
    negativeCash: games.filter((g) => g.negative).length,
    overflow: games.filter((g) => g.overflow).length,
    configs,
  };
}

function runDuelSlice() {
  const games: DuelGame[] = [];
  const replicaN = QUICK ? 48 : 1200;
  const expandN = QUICK ? 2 : 12;
  const configs: { mode: G.Mode; teamSize: G.TeamSize; extra: boolean }[] = [
    { mode: "classic", teamSize: 7, extra: false },
    { mode: "classic", teamSize: 11, extra: false },
    { mode: "progressive", teamSize: 7, extra: false },
    { mode: "progressive", teamSize: 11, extra: false },
    { mode: "classic", teamSize: 7, extra: true },
    { mode: "progressive", teamSize: 7, extra: true },
  ];
  const pairs: [DuelStrat, DuelStrat][] = [
    ["cpu", "random"], ["cpu", "cheapYoung"], ["cpu", "genius"],
    ["random", "cheapYoung"], ["random", "genius"], ["cheapYoung", "genius"],
  ];
  let idx = 0;
  const t0 = Date.now();
  for (const cfg of configs) {
    const sets = cfg.extra ? EXTRA_SETS : CORE_SETS;
    for (let i = 0; i < replicaN; i++) {
      const pair = pairs[i % pairs.length] as [DuelStrat, DuelStrat];
      const strategies: [DuelStrat, DuelStrat] = Math.floor(i / pairs.length) % 2 === 0 ? pair : [pair[1], pair[0]];
      const leagues = sets[i % sets.length] as G.League[];
      const tier = TIERS[Math.floor(i / pairs.length) % TIERS.length] as (typeof TIERS)[number];
      games.push(playDuel("replica", cfg.mode, cfg.teamSize, strategies, leagues, tier, idx++));
    }
    console.log(`  replica ${cfg.mode} ${cfg.teamSize}${cfg.extra ? " extra" : ""} ${replicaN} games (${Math.round((Date.now() - t0) / 1000)}s)`);
  }
  const expandSets: G.League[][] = QUICK
    ? [["PL"], ["L2"], ["GR"]]
    : [["PL"], ["CH"], ["L1"], ["L2"], ["GR"], ["PL", "ES", "DE", "IT", "FR"], ["PL", "CH", "L1", "L2"], G.ALL_LEAGUES.filter((l) => l !== "LU")];
  const expandCfgs: { mode: G.Mode; teamSize: G.TeamSize }[] = [
    { mode: "classic", teamSize: 7 }, { mode: "classic", teamSize: 11 },
    { mode: "progressive", teamSize: 7 }, { mode: "progressive", teamSize: 11 },
  ];
  for (const cfg of expandCfgs) {
    for (const st of HUMAN_STRATS) {
      for (const tier of TIERS) {
        for (const leagues of expandSets) {
          for (let i = 0; i < expandN; i++) {
            const strategies: [DuelStrat, DuelStrat] = i % 2 === 0 ? [st, "cpu"] : ["cpu", st];
            games.push(playDuel("expand", cfg.mode, cfg.teamSize, strategies, leagues, tier, idx++));
          }
        }
      }
    }
    console.log(`  expand ${cfg.mode} ${cfg.teamSize} (${Math.round((Date.now() - t0) / 1000)}s, ${games.length} duel games so far)`);
  }
  return { games, summary: summariseDuel(games), seconds: Math.round((Date.now() - t0) / 100) / 10 };
}

interface CupRow {
  level: C.Level;
  strat: "greedy" | "random" | "cheapYoung" | "starHeavy";
  leagues: string;
  era: string;
  size: 8 | 16;
  win: boolean;
  rounds: number;
  overall: number;
  nan: boolean;
  crash: string | null;
}

function draftBy(s: C.CupState, strat: CupRow["strat"]) {
  if (strat === "random") {
    while (s.phase === "draft") C.pickCard(s, Math.floor(C.rand(s) * s.pack.length));
    return;
  }
  if (strat === "greedy") { C.autoDraft(s, 78); return; }
  while (s.phase === "draft") {
    const pack = s.pack;
    let idx = 0;
    if (strat === "cheapYoung") {
      const young = pack.map((c, i) => ({ c, i })).filter((x) => x.c.age <= 25);
      const pool = young.length ? young : pack.map((c, i) => ({ c, i }));
      pool.sort((a, b) => a.c.rating - b.c.rating || a.c.age - b.c.age);
      idx = pool[0]?.i ?? 0;
    } else {
      let best = -1;
      pack.forEach((c, i) => { if (c.rating > best) { best = c.rating; idx = i; } });
    }
    C.pickCard(s, idx);
  }
}

function runCupSlice() {
  const n = QUICK ? 8 : 40;
  const leagueSets: { label: string; leagues?: string[] }[] = QUICK
    ? [{ label: "big5" }, { label: "GR", leagues: ["GR"] }]
    : [
      { label: "big5" },
      { label: "PL", leagues: ["PL"] },
      { label: "CH", leagues: ["CH"] },
      { label: "L1", leagues: ["L1"] },
      { label: "L2", leagues: ["L2"] },
      { label: "GR", leagues: ["GR"] },
      { label: "all", leagues: [...G.ALL_LEAGUES.filter((l) => l !== "LU")] },
    ];
  const eras = QUICK ? ["p10"] : ["p90", "p00", "p10", "p20"];
  const rows: CupRow[] = [];
  const t0 = Date.now();
  for (const level of [1, 2, 3, 4, 5] as C.Level[]) {
    for (const strat of ["greedy", "random", "cheapYoung", "starHeavy"] as CupRow["strat"][]) {
      for (const set of leagueSets) {
        for (const era of eras) {
          for (let g = 0; g < n; g++) {
            const size: 8 | 16 = g % 2 === 0 ? 16 : 8;
            const row: CupRow = {
              level, strat, leagues: set.label, era, size, win: false, rounds: 0, overall: 0, nan: false, crash: null,
            };
            try {
              const cfg: C.CupConfig = {
                seed: 17000 + level * 1000 + g * 17 + era.charCodeAt(1) + set.label.length * 13,
                cupEra: era, draftEras: [era], level, size, formation: "4-3-3",
                ...(set.leagues ? { leagues: set.leagues } : {}),
              };
              const s = C.newCup(cfg);
              draftBy(s, strat);
              let rounds = 0;
              while (s.phase === "bracket" && rounds++ < 6) {
                const boost = strat === "greedy" || strat === "starHeavy" ? C.bestBoostFor(s) : undefined;
                C.playRound(s, boost);
              }
              row.win = s.champion === "you";
              row.rounds = s.champion ? (size === 16 ? 4 : 3) : (s.eliminatedIn ?? 0);
              row.overall = s.teams.you?.rating.overall ?? 0;
              if (!finite(row.overall)) { row.nan = true; note(`cup NaN overall L${level} ${strat}`); }
              if (s.phase !== "done") note(`cup unfinished L${level} ${strat} ${set.label}`);
            } catch (e) {
              row.crash = (e as Error).message ?? String(e);
              note(`crash cup L${level} ${strat}: ${row.crash}`);
            }
            rows.push(row);
          }
        }
      }
    }
    console.log(`  cup level ${level} done (${Math.round((Date.now() - t0) / 1000)}s, ${rows.length} cups)`);
  }
  const byLevel = ([1, 2, 3, 4, 5] as C.Level[]).map((level) => {
    const sub = rows.filter((r) => r.level === level);
    const byStrat = Object.fromEntries((["greedy", "random", "cheapYoung", "starHeavy"] as const).map((st) => {
      const mine = sub.filter((r) => r.strat === st);
      return [st, { n: mine.length, winPct: pct(mine.filter((r) => r.win).length, mine.length), avgRounds: r2(avg(mine.map((r) => r.rounds))) }];
    }));
    return {
      level, label: C.LEVELS[level].label, n: sub.length,
      greedyWin: (byStrat.greedy as { winPct: number }).winPct,
      byStrat,
    };
  });
  const byLeague: Record<string, { n: number; greedyL3: number; greedyL5: number }> = {};
  for (const set of leagueSets) {
    const l3 = rows.filter((r) => r.leagues === set.label && r.level === 3 && r.strat === "greedy");
    const l5 = rows.filter((r) => r.leagues === set.label && r.level === 5 && r.strat === "greedy");
    byLeague[set.label] = { n: l3.length + l5.length, greedyL3: pct(l3.filter((r) => r.win).length, l3.length), greedyL5: pct(l5.filter((r) => r.win).length, l5.length) };
  }
  const ladder = [0, 1, 2, 3].every((i) => (byLevel[i + 1]?.greedyWin ?? 0) <= (byLevel[i]?.greedyWin ?? 0) + 4);
  return {
    cups: rows.length,
    seasons: rows.length, // one cup run is one drafted season-equivalent contest
    crashes: rows.filter((r) => r.crash).length,
    nan: rows.filter((r) => r.nan).length,
    ladderMonotone: ladder,
    byLevel, byLeague,
    seconds: Math.round((Date.now() - t0) / 100) / 10,
  };
}

function careerWindow(c: M.Career, style: CareerStyle): void {
  const club = c.clubs[c.userClub] as M.MClub;
  const league = club.league as M.LeagueId;
  if (c.youthChoice?.[0]) {
    const best = style === "youth"
      ? [...c.youthChoice].sort((a, b) => b.potentialStars - a.potentialStars)[0]
      : c.youthChoice[0];
    if (best) M.pickYouth(c, best.id);
  }
  const sellIfPressed = style === "saver" || style === "balanced" || style === "pragmatist";
  for (const item of [...c.inbox].filter((i) => i.offer)) {
    const p = c.players[item.offer?.playerId ?? ""];
    if (!p || p.club !== c.userClub) continue;
    if (style === "wheeler" || style === "chaos") { M.acceptOffer(c, item.id); continue; }
    const squad = M.squadOf(c, c.userClub);
    const top = [...squad].sort((a, b) => b.rating - a.rating).slice(0, 8).some((x) => x.id === p.id);
    const f = F.financeView(c);
    if (sellIfPressed && (!top || f.balance < 0 || f.wageIncome > 0.85) && (item.offer?.fee ?? 0) >= p.value) M.acceptOffer(c, item.id);
    else M.rejectOffer(c, item.id);
  }
  if (style === "wheeler" || style === "chaos") {
    const frees = M.freeAgents(c).sort((a, b) => b.rating - a.rating);
    if (frees[0]) {
      M.placeBid(c, frees[0].id, 0, Math.round(M.wageDemand(frees[0], league, c.season)), 3);
      M.advanceWeek(c);
    }
    const sellable = M.squadOf(c, c.userClub).filter((p) => !c.xi.includes(p.id)).sort((a, b) => b.value - a.value)[0];
    if (sellable) M.listPlayer(c, sellable.id);
  }
  const bids = style === "saver" ? 0 : style === "balanced" || style === "pragmatist" || style === "youth" || style === "presser" ? 1
    : style === "spender" ? 2 : style === "reckless" || style === "chaos" ? 3 : 1;
  for (let b = 0; b < bids; b++) {
    const v = F.financeView(c);
    const cap = style === "reckless" ? v.balance + v.overdraft * 0.5
      : style === "spender" || style === "wheeler" ? Math.max(0.5, Math.min(v.balance * 0.7, v.transferLeft * 1.3))
      : Math.max(0.3, Math.min(v.transferLeft, v.balance * 0.5));
    const wageMul = style === "reckless" ? 1.4 : style === "spender" ? 1.15 : 1.0;
    const squad = M.squadOf(c, c.userClub);
    const worst = Math.min(...squad.map((p) => p.rating));
    const cands = M.marketPlayers(c).filter((p) => p.value * 1.15 <= cap && p.rating > worst + (style === "reckless" ? 2 : 6)
      && !c.pendingBids.some((x) => x.playerId === p.id));
    const target = style === "reckless" || style === "spender"
      ? cands.sort((a, b) => b.rating - a.rating)[0]
      : cands.sort((a, b) => (b.rating - a.rating) / Math.max(1, b.value) - (a.rating - a.value) / Math.max(1, a.value))[0];
    if (!target) break;
    const wage = Math.round(M.wageDemand(target, league, c.season) * wageMul);
    if ((style === "balanced" || style === "saver") && v.bill + Math.max(1, wage) * v.rounds / 1000 > v.wageBudget) continue;
    M.placeBid(c, target.id, Math.round(target.value * 1.15 * 100) / 100, Math.max(1, wage), 4);
  }
  if (style === "youth") {
    const youngsters = M.squadOf(c, c.userClub).filter((p) => M.ageOf(p, c.season) <= 21 && !c.xi.includes(p.id));
    for (const y of youngsters.slice(0, 3)) if (c.loansOut < 3) M.loanOut(c, y.id);
  }
  if (style === "presser") M.setTactics(c, "attacking", "high");
  if (style === "pragmatist") M.setTactics(c, "defensive", "low");
  M.autoPick(c);
}

interface CareerRow {
  style: CareerStyle;
  league: M.LeagueId;
  band: ClubBand;
  club: string;
  season: number;
  seasons: number;
  finishes: number[];
  titles: number;
  promotions: number;
  relegations: number;
  sacked: number;
  startBal: number;
  endBal: number;
  minBal: number;
  maxBal: number;
  nan: boolean;
  negative: boolean;
  overflow: boolean;
  crash: string | null;
  expectation: string;
}

function pickClub(season: number, league: M.LeagueId, band: ClubBand): string {
  const c = M.newCareer("seed", "Leeds", season);
  const table = M.tableOf(c, league);
  const names = table.map((x) => x.name);
  if (!names.length) return M.clubsForSeason(season)[league][0] ?? "Leeds";
  if (band === "top") return names[0] as string;
  if (band === "bottom") return names[names.length - 1] as string;
  return names[Math.floor(names.length / 2)] as string;
}

function runCareerOne(style: CareerStyle, league: M.LeagueId, band: ClubBand, season: number, years: number): CareerRow {
  const club = pickClub(season, league, band);
  const row: CareerRow = {
    style, league, band, club, season, seasons: 0, finishes: [], titles: 0, promotions: 0, relegations: 0,
    sacked: 0, startBal: 0, endBal: 0, minBal: Infinity, maxBal: -Infinity,
    nan: false, negative: false, overflow: false, crash: null, expectation: "",
  };
  try {
    const c = M.newCareer(`Sweep-${style}`, club, season);
    row.startBal = c.clubs[c.userClub]?.balance ?? 0;
    row.expectation = c.clubs[c.userClub]?.expectation ?? "";
    let startLeague = c.clubs[c.userClub]?.league;
    for (let s = 0; s < years; s++) {
      careerWindow(c, style);
      let guard = 0;
      while (c.phase !== "review" && guard++ < 90) {
        if (c.phase === "sacked") {
          row.sacked++;
          const jobs = M.jobOffers(c);
          if (jobs[0]) M.takeJob(c, jobs[0]);
          else break;
        }
        if (c.phase === "january") { careerWindow(c, style); c.phase = "season"; }
        if (c.phase === "preseason") c.phase = "season";
        M.playWeek(c);
        const bal = c.clubs[c.userClub]?.balance ?? 0;
        if (!finite(bal)) { row.nan = true; note(`career NaN balance ${club} ${c.season}`); }
        if (bal < 0) row.negative = true;
        if (Math.abs(bal) > 1e5) { row.overflow = true; note(`career overflow ${club} ${bal}`); }
        row.minBal = Math.min(row.minBal, bal);
        row.maxBal = Math.max(row.maxBal, bal);
      }
      if (c.phase !== "review" && c.phase !== "sacked") {
        note(`career stuck ${club} phase=${c.phase}`);
        break;
      }
      row.seasons++;
      const hist = c.history[c.history.length - 1];
      if (hist) {
        row.finishes.push(hist.pos);
        if (hist.pos === 1) row.titles++;
      }
      const nowLeague = c.clubs[c.userClub]?.league;
      if (startLeague && nowLeague && nowLeague !== "OUT" && startLeague !== "OUT") {
        if (M.LEAGUE_TIER[nowLeague] > M.LEAGUE_TIER[startLeague]) row.promotions++;
        if (M.LEAGUE_TIER[nowLeague] < M.LEAGUE_TIER[startLeague]) row.relegations++;
      }
      startLeague = nowLeague;
      if (s < years - 1) M.startNextSeason(c);
    }
    row.endBal = c.clubs[c.userClub]?.balance ?? 0;
    if (!finite(row.endBal) || !finite(row.startBal)) row.nan = true;
  } catch (e) {
    row.crash = (e as Error).message ?? String(e);
    note(`crash career ${club} ${style}: ${row.crash}`);
  }
  return row;
}

function runCareerSlice() {
  const years = QUICK ? 2 : 3;
  const repeats = QUICK ? 1 : 3;
  const leagues = (QUICK ? ["PL", "L2", "CH"] : [...M.ALL_LEAGUES]) as M.LeagueId[];
  const bands: ClubBand[] = ["top", "mid", "bottom"];
  const jobs: { style: CareerStyle; league: M.LeagueId; band: ClubBand; season: number }[] = [];
  for (const league of leagues) {
    for (const band of bands) {
      for (const style of CAREER_STYLES) {
        for (let r = 0; r < repeats; r++) {
          const season = 2006 + ((r * 5 + CAREER_STYLES.indexOf(style) + bands.indexOf(band)) % 14);
          jobs.push({ style, league, band, season });
        }
      }
    }
  }
  const mine = jobs.filter((_, i) => i % shards === shard - 1);
  const rows: CareerRow[] = [];
  const t0 = Date.now();
  for (let i = 0; i < mine.length; i++) {
    const job = mine[i]!;
    rows.push(runCareerOne(job.style, job.league, job.band, job.season, years));
    if ((i + 1) % 20 === 0 || i + 1 === mine.length) {
      console.log(`  career ${i + 1}/${mine.length} shard ${shard}/${shards} (${Math.round((Date.now() - t0) / 1000)}s)`);
    }
  }
  const seasons = rows.reduce((a, r) => a + r.seasons, 0);
  const byStyle = Object.fromEntries(CAREER_STYLES.map((st) => {
    const sub = rows.filter((r) => r.style === st);
    return [st, {
      n: sub.length,
      avgFinish: r2(avg(sub.flatMap((r) => r.finishes))),
      sackRate: pct(sub.filter((r) => r.sacked > 0).length, sub.length),
      startBal: r2(avg(sub.map((r) => r.startBal))),
      endBal: r2(avg(sub.map((r) => r.endBal))),
      medianEnd: r2(med(sub.map((r) => r.endBal))),
      titles: sub.reduce((a, r) => a + r.titles, 0),
    }];
  }));
  const byLeague = Object.fromEntries(leagues.map((lg) => {
    const sub = rows.filter((r) => r.league === lg);
    return [lg, {
      n: sub.length,
      avgFinish: r2(avg(sub.flatMap((r) => r.finishes))),
      sackRate: pct(sub.filter((r) => r.sacked > 0).length, sub.length),
      medianEnd: r2(med(sub.map((r) => r.endBal))),
      titleRate: pct(sub.reduce((a, r) => a + r.titles, 0), Math.max(1, sub.reduce((a, r) => a + r.seasons, 0))),
      negEnd: sub.filter((r) => r.endBal < 0).length,
    }];
  }));
  const byBand = Object.fromEntries(bands.map((b) => {
    const sub = rows.filter((r) => r.band === b);
    return [b, {
      n: sub.length,
      avgFinish: r2(avg(sub.flatMap((r) => r.finishes))),
      sackRate: pct(sub.filter((r) => r.sacked > 0).length, sub.length),
      titleRate: pct(sub.reduce((a, r) => a + r.titles, 0), Math.max(1, sub.reduce((a, r) => a + r.seasons, 0))),
      medianEnd: r2(med(sub.map((r) => r.endBal))),
    }];
  }));
  return {
    careers: rows.length,
    seasons,
    crashes: rows.filter((r) => r.crash).length,
    nan: rows.filter((r) => r.nan).length,
    overflow: rows.filter((r) => r.overflow).length,
    negativeEver: rows.filter((r) => r.negative).length,
    sackCareers: rows.filter((r) => r.sacked > 0).length,
    medianEnd: r2(med(rows.map((r) => r.endBal))),
    p10: r2(pctl(rows.map((r) => r.endBal), 0.1)),
    p90: r2(pctl(rows.map((r) => r.endBal), 0.9)),
    byStyle, byLeague, byBand,
    wheeler: byStyle.wheeler,
    seconds: Math.round((Date.now() - t0) / 100) / 10,
    rows: QUICK ? rows : undefined,
  };
}

function packRep(m: PackManager, spanStart: number): number {
  return MANAGER_PACK.filter((x) => x.name === m.name).reduce(
    (sum, x) => sum + x.trophies.filter(([season]) => season < spanStart)
      .reduce((s, [, code]) => s + (PACK_TROPHY_WEIGHT[x.league][code] ?? 0), 0),
    0,
  );
}

function analyticCalls() {
  const liveClubs = [...new Set(MANAGERS.map((m) => m.club))];
  const liveBigHits = liveClubs.filter((c) => LIVE_BIG_CLUBS.has(c));
  const ole = MANAGERS.find((m) => m.name === "Ole Gunnar Solskjær");
  const dyche = MANAGERS.find((m) => m.name === "Sean Dyche");
  const shortNameMisses = ["Man Utd", "Man City", "Spurs", "Nottm Forest"].filter((c) => liveClubs.includes(c) && !LIVE_BIG_CLUBS.has(c));
  const liveGr = managersFor(["GR"], 2015);
  const liveCh = managersFor(["CH"], 2015);
  const liveL2 = managersFor(["L2"], 2015);
  const packGr = packManagersFor(["GR"], 2015);
  const packCh = packManagersFor(["CH"], 2015);
  const aHolders = MANAGER_PACK.filter((m) => m.trophies.some(([, c]) => c === "A"));
  const aWageLift = aHolders.map((m) => {
    const withA = packWageRate(m, 2025);
    const stripped: PackManager = { ...m, trophies: m.trophies.filter(([, c]) => c !== "A") };
    // packWageRate reads MANAGER_PACK by name, so simulate the weight drop directly.
    const drop = PACK_TROPHY_WEIGHT[m.league].A ?? 0;
    const wageWithout = Math.min(0.075 * (m.league === "CH" ? 0.7 : m.league === "L1" ? 0.55 : 0.45),
      (m.league === "CH" ? 0.7 : m.league === "L1" ? 0.55 : 0.45) * (0.008 + Math.max(0, packRep(m, 2025) - drop) * 0.005));
    return { name: m.name, league: m.league, withA, wageWithout, lift: r2((withA - wageWithout) * 1000) / 1000 };
  });
  const greekBig = packGr.filter((m) => GREEK_BIG.has(m.club));
  const greekOther = packGr.filter((m) => !GREEK_BIG.has(m.club));
  const sameRepPairs: { big: string; other: string; rep: number; bigWage: number; otherWage: number }[] = [];
  for (const b of greekBig) {
    const rb = packRep(b, 2015);
    const match = greekOther.find((o) => Math.abs(packRep(o, 2015) - rb) < 0.01);
    if (match) sameRepPairs.push({
      big: `${b.name}/${b.club}`, other: `${match.name}/${match.club}`,
      rep: rb, bigWage: packWageRate(b, 2015), otherWage: packWageRate(match, 2015),
    });
  }
  return {
    cheapYoungNote: "Measured in the duel replica slice against the 21 Dec H2H table.",
    automaticPromotion: {
      masonCall: "Yes, automatic promotion counts as a manager honour (Issue #1, 21 Dec 2026 21:36 GMT).",
      packRecordsA: aHolders.length,
      liveTrophyTypes: ["L", "CL", "FA", "EL", "LC", "EC"],
      liveManagersForCH: liveCh.length,
      liveManagersForL2: liveL2.length,
      livePoolLeaguesCH: [...new Set(liveCh.map((m) => m.league))],
      packWiredIntoGame: false,
      packWageLiftFromA: aWageLift,
      inEffectInLiveGame: false,
    },
    greekBigClubWages: {
      masonCall: "Yes, Greek big four (Olympiacos, Panathinaikos, AEK, PAOK) get a manager wage bump (Issue #1, 21 Dec 2026 21:36 GMT).",
      liveManagersForGR: liveGr.length,
      livePoolLeaguesGR: [...new Set(liveGr.map((m) => m.league))],
      liveSample: liveGr.slice(0, 5).map((m) => `${m.name}/${m.club}/${m.league}`),
      liveBigClubNamesThatMatch: liveBigHits,
      liveShortClubNamesMissingPremium: shortNameMisses,
      liveBigClubPremiumFires: liveBigHits.length > 0,
      oleWage: ole ? managerWageRate(ole, 2019) : null,
      dycheWage: dyche ? managerWageRate(dyche, 2019) : null,
      packGreekBigMeanWage: r2(avg(greekBig.map((m) => packWageRate(m, 2015))) * 10000) / 10000,
      packGreekOtherMeanWage: r2(avg(greekOther.map((m) => packWageRate(m, 2015))) * 10000) / 10000,
      packSameRepPairs: sameRepPairs.slice(0, 8),
      packHasGreekClubPremium: sameRepPairs.length ? sameRepPairs.every((p) => p.bigWage > p.otherWage + 1e-9) : false,
      inEffectInLiveGame: false,
    },
    liveWageShape: {
      floor: 0.0062, perRep: 0.0046, cap: 0.072, clubPremium: 0.009,
      trophyBonus: TROPHY_BONUS,
      priorExample: MANAGERS[0] ? priorTrophies(MANAGERS[0], 2015) : 0,
    },
  };
}

async function main() {
  const t0 = Date.now();
  console.log(`economy sweep start quick=${QUICK} shard=${shard}/${shards} seed=${process.env.SEED ?? "none"}`);
  await G.loadExtraLeagues();
  const calls = analyticCalls();
  console.log("analytic calls:");
  console.log(`  live GR managers: ${calls.greekBigClubWages.liveManagersForGR} from ${calls.greekBigClubWages.livePoolLeaguesGR.join(",")}`);
  console.log(`  live BIG_CLUBS name matches: ${calls.greekBigClubWages.liveBigClubNamesThatMatch.length}`);
  console.log(`  pack A honours: ${calls.automaticPromotion.packRecordsA}; pack wired: ${calls.automaticPromotion.packWiredIntoGame}`);

  let duel = null as ReturnType<typeof runDuelSlice> | null;
  let cup = null as ReturnType<typeof runCupSlice> | null;
  let career = null as ReturnType<typeof runCareerSlice> | null;

  if (!CAREER_ONLY && !CUP_ONLY) {
    console.log("duel slice...");
    duel = runDuelSlice();
    console.log(`duel done: ${duel.games.length} games / ${duel.summary.seasons} seasons in ${duel.seconds}s`);
  }
  if (!CAREER_ONLY && !DUEL_ONLY) {
    console.log("cup slice...");
    cup = runCupSlice();
    console.log(`cup done: ${cup.cups} cups in ${cup.seconds}s`);
  }
  if (!DUEL_ONLY && !CUP_ONLY) {
    console.log("career slice...");
    career = runCareerSlice();
    console.log(`career done: ${career.careers} careers / ${career.seasons} seasons in ${career.seconds}s`);
  }

  const report = {
    generatedAt: new Date().toISOString(),
    mainHint: "63b1af5",
    quick: QUICK,
    shard: `${shard}/${shards}`,
    seconds: Math.round((Date.now() - t0) / 100) / 10,
    issues,
    calls,
    duel: duel?.summary ?? null,
    cup,
    career: career ? { ...career, rows: undefined } : null,
  };
  const json = JSON.stringify(report, null, 2);
  if (OUT) writeFileSync(OUT, json);
  console.log(json);
  const bad = (duel?.summary.crashes ?? 0) + (duel?.summary.nan ?? 0) + (cup?.crashes ?? 0) + (cup?.nan ?? 0)
    + (career?.crashes ?? 0) + (career?.nan ?? 0);
  if (bad) {
    console.error(`SWEEP: ${bad} crash/NaN events`);
    process.exitCode = 1;
  } else {
    console.error("SWEEP: clean of crashes and NaNs");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

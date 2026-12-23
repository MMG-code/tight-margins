// Tight Margins headless test rig.
// Usage: bun scripts/test_rig.ts <mode> <teamSize> <games> <seedOffset> <outFile>
// Plays full games with four strategies and reports balance metrics.
import * as G from "../client/src/game";
import { MANAGERS, TROPHY_BONUS } from "../client/src/data/managers";
import { writeFileSync } from "node:fs";

type Strategy = "cpu" | "random" | "cheapYoung" | "genius";
const STRATEGIES: Strategy[] = ["cpu", "random", "cheapYoung", "genius"];
const PAIRS: [Strategy, Strategy][] = [
  ["cpu", "random"], ["cpu", "cheapYoung"], ["cpu", "genius"],
  ["random", "cheapYoung"], ["random", "genius"], ["cheapYoung", "genius"],
];

const rnd = (n: number) => Math.floor(Math.random() * n);
const pickFrom = <T,>(a: T[]): T => a[rnd(a.length)] as T;

function affordableIdx(s: G.GameState): number[] {
  const task = s.queue[0];
  if (!task) return [];
  const side = s.sides[task.side] as G.Side;
  const idx = s.cards.map((c, i) => i).filter((i) => {
    const c = s.cards[i] as G.Card;
    return c.kind === "manager" || c.price <= side.cash;
  });
  if (idx.length) return idx;
  // cheapest card as escape
  let best = 0;
  s.cards.forEach((c, i) => { if (c.price < (s.cards[best] as G.Card).price) best = i; });
  return [best];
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
      const nextV = G.valueAt(p, Math.min(endYear, season + 1)) ?? 0;
      // resale option: best future value before the end
      let peak = finalV;
      for (let y = season + 1; y <= endYear; y++) peak = Math.max(peak, G.valueAt(p, y) ?? 0);
      score = Math.max(finalV, peak * 0.95) - card.price + (nextV - card.price) * 0.25;
    }
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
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

function pickFor(strategy: Strategy, s: G.GameState): number {
  switch (strategy) {
    case "cpu": return G.cpuPickIndex(s);
    case "random": return pickFrom(affordableIdx(s));
    case "cheapYoung": return cheapYoungPick(s);
    case "genius": return geniusPick(s);
  }
}

function sellFor(strategy: Strategy, s: G.GameState, sideIdx: number): { slots: number[]; sack: boolean } {
  const side = s.sides[sideIdx] as G.Side;
  const season = G.currentSeason(s);
  const cap = (G as unknown as { salesCap?: (s: G.GameState) => number }).salesCap?.(s) ?? 99;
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
  } else {
    // genius: sell anyone whose value is about to fall, sack a manager
    // with no future trophies and a real wage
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
  }
  // keep the most valuable sales within the cap
  slots.sort((a, b) => {
    const va = side.squad[a] ? (G.valueAt(G.PLAYERS.get(side.squad[a]!.playerId)!, season) ?? 0) : 0;
    const vb = side.squad[b] ? (G.valueAt(G.PLAYERS.get(side.squad[b]!.playerId)!, season) ?? 0) : 0;
    return vb - va;
  });
  return { slots: slots.slice(0, cap), sack };
}

function swapFor(strategy: Strategy, s: G.GameState, sideIdx: number): { slot: number | null; leftoverId: string | null } {
  const side = s.sides[sideIdx] as G.Side;
  const season = G.currentSeason(s);
  if (strategy === "cpu") return G.cpuSwapDecision(s, sideIdx);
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
  // genius: best final-value gain available on any page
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

interface GameResult {
  strategies: [Strategy, Strategy];
  winner: number; // 0, 1, -1 draw
  margin: number;
  totals: [number, number];
  cash: [number, number];
  playerPL: [number, number];
  managerPL: [number, number];
  sales: [number, number];
  swaps: number;
  picks: number;
  minCash: number;
  softLock: boolean;
  leagues: string;
  spanStart: number;
  tier: number;
}

const PACK_VARIANTS: string[][] = [
  [...G.ALL_PACK_IDS],
  [...G.ALL_PACK_IDS],
  [...G.ALL_PACK_IDS],
  ["p90", "p95", "p00"],
  ["p00", "p10"],
  ["p10", "p20"],
  ["p95", "p00", "p10"],
];

function playGame(mode: G.Mode, teamSize: G.TeamSize, gameIdx: number): GameResult {
  const pair = PAIRS[gameIdx % PAIRS.length] as [Strategy, Strategy];
  const strategies: [Strategy, Strategy] =
    Math.floor(gameIdx / PAIRS.length) % 2 === 0 ? pair : [pair[1], pair[0]];
  const leagueSets = (process.env.RIG_EXTRA
    ? [["LU"], ["CH"], ["NL"], ["SC"], ["PT"], ["TR"], ["BE"], ["GR"], ["EK"], ["MLS"], ["PL", "CH"], ["ES", "PT", "NL"], ["CH", "SC", "BE", "TR"], ["GR", "SC", "BE"], ["EK", "SC", "BE"], [...G.ALL_LEAGUES]]
    : [
      ["PL"], ["ES"], ["DE"], ["IT"], ["FR"],
      ["PL", "ES", "DE", "IT", "FR"], ["PL", "ES"], ["DE", "IT", "FR"],
    ]) as G.League[][];
  const leagues = leagueSets[gameIdx % leagueSets.length] as G.League[];
  const tier = [0.85, 1.3, 2.2][gameIdx % 3] as number;
  let packs = PACK_VARIANTS[gameIdx % PACK_VARIANTS.length] as string[];
  let starts = G.validSpanStarts(packs, leagues, G.FORMATIONS[teamSize]);
  if (!starts.length) {
    packs = [...G.ALL_PACK_IDS];
    starts = G.validSpanStarts(packs, leagues, G.FORMATIONS[teamSize]);
  }
  const spanStart = pickFrom(starts);
  const budget = Math.max(5, Math.round((G.eraBudget(spanStart, leagues, G.FORMATIONS[teamSize]) * tier) / 5) * 5);
  let s = G.newGame({
    names: [strategies[0], strategies[1]], cpu: false, mode, teamSize, leagues, packs, spanStart, budget,
  });
  let picks = 0;
  let swaps = 0;
  let minCash = Infinity;
  let guard = 0;
  const sackDecision = (G as unknown as {
    cpuSackDecision?: (s: G.GameState, side: number) => boolean;
  }).cpuSackDecision;
  while (s.phase !== "final" && guard++ < 900) {
    minCash = Math.min(minCash, s.sides[0].cash, s.sides[1].cash);
    if (s.phase === "draft" || s.phase === "window-draft") {
      const task = s.queue[0];
      if (!task) break;
      const strategy = strategies[task.side] as Strategy;
      if (strategy === "cpu") s = G.cpuMaybeBuyClue(s);
      else if (strategy === "genius" && Math.random() < 0.5) {
        const buy = (G as unknown as { applyBuyClue: (s: G.GameState, i: number, c?: string) => G.GameState }).applyBuyClue;
        s = buy(s, pickFor(strategy, s), "performance");
      }
      s = G.applyPick(s, pickFor(strategy, s));
      picks++;
    } else if (s.phase === "season") {
      s = G.advanceSeason(s);
    } else if (s.phase === "window-sell") {
      const sideIdx = s.sellTurn;
      const d = sellFor(strategies[sideIdx] as Strategy, s, sideIdx);
      s = G.applySell(s, sideIdx, d.slots, d.sack);
    } else if (s.phase === "swap") {
      const sideIdx = s.sellTurn;
      const strategy = strategies[sideIdx] as Strategy;
      if (strategy === "genius" || strategy === "cpu") {
        const sackFn = (G as unknown as { applySackManager?: (s: G.GameState, side: number) => G.GameState }).applySackManager;
        const mgr = s.sides[sideIdx]?.manager;
        if (sackFn && mgr) {
          const m = MANAGERS.find((x) => x.name === mgr.name && x.league === mgr.league);
          const season = G.currentSeason(s);
          const future = m?.trophies.some(([y]) => y >= season && y < s.spanStart + 7);
          const cpuWants = strategy === "cpu" && sackDecision ? sackDecision(s, sideIdx) : false;
          if ((strategy === "genius" && !future && mgr.wagePerYear > s.budget * 0.012) || cpuWants) {
            s = sackFn(s, sideIdx);
          }
        }
      }
      const d = swapFor(strategy, s, sideIdx);
      if (d.slot != null) swaps++;
      s = G.applySwap(s, sideIdx, d.slot, d.leftoverId);
    }
  }
  const softLock = s.phase !== "final";
  const f0 = G.finalSide(s, 0);
  const f1 = G.finalSide(s, 1);
  return {
    strategies,
    winner: f0.total === f1.total ? -1 : f0.total > f1.total ? 0 : 1,
    margin: Math.abs(f0.total - f1.total),
    totals: [f0.total, f1.total],
    cash: [f0.cash, f1.cash],
    playerPL: [f0.playerPL, f1.playerPL],
    managerPL: [f0.managerPL, f1.managerPL],
    sales: [s.sides[0].soldHistory.length, s.sides[1].soldHistory.length],
    swaps,
    picks,
    minCash,
    softLock,
    leagues: leagues.join("+"),
    spanStart,
    tier,
  };
}

const ready = process.env.RIG_EXTRA ? G.loadExtraLeagues() : Promise.resolve();
ready.then(() => {
const [modeArg, teamArg, gamesArg, offsetArg, outArg] = process.argv.slice(2);
const mode = (modeArg === "progressive" ? "progressive" : "classic") as G.Mode;
const teamSize = (Number(teamArg) === 11 ? 11 : 7) as G.TeamSize;
const games = Number(gamesArg ?? 300);
const offset = Number(offsetArg ?? 0);
const results: GameResult[] = [];
const t0 = Date.now();
for (let i = 0; i < games; i++) results.push(playGame(mode, teamSize, offset + i));
const summary = {
  mode, teamSize, games, offset,
  seconds: Math.round((Date.now() - t0) / 100) / 10,
  softLocks: results.filter((r) => r.softLock).length,
  negativeCashGames: results.filter((r) => r.minCash < 0).length,
  avgMargin: avg(results.map((r) => r.margin)),
  avgPicks: avg(results.map((r) => r.picks)),
  avgSwaps: avg(results.map((r) => r.swaps)),
  byStrategy: Object.fromEntries(
    STRATEGIES.map((st) => {
      const mine = results.flatMap((r) =>
        r.strategies.map((x, side) => ({ r, side })).filter(({ r, side }) => r.strategies[side] === st),
      );
      return [st, {
        games: mine.length,
        winPct: pct(mine.filter(({ r, side }) => r.winner === side).length, mine.length),
        avgTotal: avg(mine.map(({ r, side }) => r.totals[side] as number)),
        avgCash: avg(mine.map(({ r, side }) => r.cash[side] as number)),
        avgPlayerPL: avg(mine.map(({ r, side }) => r.playerPL[side] as number)),
        avgManagerPL: avg(mine.map(({ r, side }) => r.managerPL[side] as number)),
        avgSales: avg(mine.map(({ r, side }) => r.sales[side] as number)),
      }];
    }),
  ),
};
function avg(a: number[]): number {
  return a.length ? Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 100) / 100 : 0;
}
function pct(n: number, d: number): number {
  return d ? Math.round((n / d) * 1000) / 10 : 0;
}
if (outArg) writeFileSync(outArg, JSON.stringify({ summary, results }, null, 1));
console.log(JSON.stringify(summary, null, 1));
if (summary.softLocks || summary.negativeCashGames) process.exitCode = 1;

});

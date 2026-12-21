// Meta-scatter rig: does any single buying strategy dominate?
// Mason's rule: no obvious meta play the AI always goes to; wins scattered.
// Usage: npx tsx scripts/meta_scatter_rig.ts [gamesPerPairing]
// Strategies are rig-level archetypes (age/price bands a human could aim
// for from clues); cpu = shipped cpuPickIndex; cpuSmart = proposed
// age-aware CPU variant, simulated here before any engine change.
import * as G from "../client/src/game";

type Strat = "cpu" | "cpuSmart" | "cheapYoung" | "primeAge" | "starHeavy" | "balanced" | "veteranValue" | "random";
const STRATS: Strat[] = ["cheapYoung", "primeAge", "starHeavy", "balanced", "veteranValue", "random"];
let seed = 1234567;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pickFrom = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)] as T;

function affordable(s: G.GameState): number[] {
  const task = s.queue[0]; if (!task) return [];
  const side = s.sides[task.side] as G.Side;
  const idx = s.cards.map((c, i) => i).filter((i) => {
    const c = s.cards[i] as G.Card;
    return c.kind === "manager" || c.price <= side.cash;
  });
  return idx.length ? idx : [0];
}
function ageOf(s: G.GameState, i: number): number {
  const c = s.cards[i] as G.Card;
  const p = c.playerId ? G.PLAYERS.get(c.playerId) : undefined;
  return p ? G.ageAt(p, G.currentSeason(s)) : 99;
}
function pickFor(st: Strat, s: G.GameState): number {
  if (st === "cpu") return G.cpuPickIndex(s);
  const idx = affordable(s);
  const players = idx.filter((i) => (s.cards[i] as G.Card).kind === "player");
  if (!players.length) return idx.sort((a, b) => (s.cards[a] as G.Card).price - (s.cards[b] as G.Card).price)[0] ?? 0;
  const price = (i: number) => (s.cards[i] as G.Card).price;
  const byPrice = [...players].sort((a, b) => price(a) - price(b));
  const band = (lo: number, hi: number) => players.filter((i) => ageOf(s, i) >= lo && ageOf(s, i) <= hi);
  switch (st) {
    case "random": return pickFrom(idx);
    case "cheapYoung": { const p = band(0, 25); return (p.length ? p : players).sort((a, b) => price(a) - price(b))[0] ?? 0; }
    case "primeAge": { const p = band(24, 29); return (p.length ? p : players).sort((a, b) => price(b) - price(a))[0] ?? 0; }
    case "starHeavy": return byPrice[byPrice.length - 1] ?? 0;
    case "veteranValue": { const p = band(30, 99); return (p.length ? p : players).sort((a, b) => price(a) - price(b))[0] ?? 0; }
    case "balanced": return byPrice[Math.floor(byPrice.length / 2)] ?? 0;
    case "cpuSmart": {
      // Proposed CPU: age-aware value score + personality jitter.
      let best = players[0] ?? 0, bs = -Infinity;
      for (const i of players) {
        const age = ageOf(s, i);
        const runway = Math.max(0.15, 1 - Math.max(0, age - 24) * 0.09);
        const score = (runway / Math.pow(Math.max(0.4, price(i)), 0.45)) * (0.85 + rnd() * 0.3);
        if (score > bs) { bs = score; best = i; }
      }
      return best;
    }
  }
}
function play(mode: G.Mode, teamSize: G.TeamSize, a: Strat, b: Strat, gameIdx: number): number {
  const leagueSets = [["PL"], ["ES"], ["DE"], ["IT"], ["FR"], ["PL", "ES", "DE", "IT", "FR"]] as G.League[][];
  const leagues = leagueSets[gameIdx % leagueSets.length] as G.League[];
  const packs = [...G.ALL_PACK_IDS];
  const starts = G.validSpanStarts(packs, leagues, G.FORMATIONS[teamSize]);
  const spanStart = starts[Math.floor(rnd() * starts.length)] as number;
  const tier = [0.85, 1.3, 2.2][gameIdx % 3] as number;
  const budget = Math.max(5, Math.round((G.eraBudget(spanStart, leagues, G.FORMATIONS[teamSize]) * tier) / 5) * 5);
  const strats: [Strat, Strat] = gameIdx % 2 ? [b, a] : [a, b];
  let s = G.newGame({ names: [strats[0], strats[1]], cpu: false, mode, teamSize, leagues, packs, spanStart, budget });
  let guard = 0;
  while (s.phase !== "final" && guard++ < 900) {
    if (s.phase === "draft" || s.phase === "window-draft") {
      const task = s.queue[0]; if (!task) break;
      s = G.applyPick(s, pickFor(strats[task.side] as Strat, s));
    } else if (s.phase === "season") s = G.advanceSeason(s);
    else if (s.phase === "window-sell") {
      const d = G.cpuSellDecision(s, s.sellTurn);
      s = G.applySell(s, s.sellTurn, d.slots, d.sack);
    } else if (s.phase === "swap") {
      const d = G.cpuSwapDecision(s, s.sellTurn);
      s = G.applySwap(s, s.sellTurn, d.slot, d.leftoverId);
    }
  }
  const f0 = G.finalSide(s, 0).total, f1 = G.finalSide(s, 1).total;
  if (f0 === f1) return -1;
  return (f0 > f1 ? strats[0] : strats[1]) === a ? 0 : 1;
}
const games = Number(process.argv[2] ?? 120);
for (const mode of ["classic", "progressive"] as G.Mode[]) {
  for (const teamSize of [7, 11] as G.TeamSize[]) {
    for (const cpu of ["cpu", "cpuSmart"] as Strat[]) {
      const line: string[] = [];
      for (const st of STRATS) {
        let wins = 0, played = 0;
        for (let i = 0; i < games; i++) { const r = play(mode, teamSize, st, cpu, i); if (r >= 0) { played++; if (r === 0) wins++; } }
        line.push(`${st} ${played ? Math.round((wins / played) * 1000) / 10 : 0}%`);
      }
      console.log(`${mode} ${teamSize}-a-side vs ${cpu} (n=${games}/strategy): ${line.join(" | ")}`);
    }
  }
}

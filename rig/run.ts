import { dealPage, finalScore, newGame, pick } from "../src/engine.ts";
import { makeRng } from "../src/rng.ts";
import { syntheticPool } from "../src/pool.ts";
import * as strategies from "../src/strategies.ts";
import { SEVEN_A_SIDE, type GameConfig, type Tier } from "../src/types.ts";

const GAMES = Number(process.env.GAMES ?? 300);
const tiers: Tier[] = ["tight", "standard", "splash"];

function play(seed: number, tier: Tier, strat: strategies.Strategy) {
  const rng = makeRng(seed);
  const pool = syntheticPool(rng);
  const players = new Map(pool.map((p) => [p.id, p]));
  const config: GameConfig = { seed, slots: SEVEN_A_SIDE, tier, basePrice: 8_000_000, agentFee: 0.05 };
  let state = newGame(config);
  const taken = new Set<string>();
  while (state.nextSlot < config.slots.length) {
    const page = dealPage(state, pool, taken, rng);
    if (!page) throw new Error(`soft-lock: no page at slot ${state.nextSlot} seed ${seed}`);
    const card = strat.choose(page, state, players, rng);
    if (!card) throw new Error(`soft-lock: nothing affordable at slot ${state.nextSlot} seed ${seed}`);
    taken.add(card.playerId);
    state = pick(state, card);
    if (state.cash < 0) throw new Error("negative cash");
  }
  return finalScore(state, players).profit;
}

const list = [strategies.random, strategies.cheapest, strategies.genius];
const results = new Map<string, number[]>();
for (const s of list) results.set(s.name, []);

for (let g = 0; g < GAMES; g++) {
  const tier = tiers[g % tiers.length]!;
  for (const s of list) results.get(s.name)!.push(play(1000 + g, tier, s));
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
console.log(`games per strategy: ${GAMES}`);
for (const s of list) console.log(`${s.name.padEnd(9)} mean profit £${(mean(results.get(s.name)!) / 1e6).toFixed(2)}m`);
let geniusWins = 0;
for (let g = 0; g < GAMES; g++) {
  const ge = results.get("genius")![g]!;
  if (ge > results.get("random")![g]! && ge > results.get("cheapest")![g]!) geniusWins++;
}
console.log(`genius beats random and cheapest in ${((geniusWins / GAMES) * 100).toFixed(1)}% of seeds`);

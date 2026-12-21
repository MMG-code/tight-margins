import type { Card, GameConfig, GameState, Page, Player, Position } from "./types.ts";
import { TIER_MULTIPLIER } from "./types.ts";
import { type Rng, shuffle } from "./rng.ts";

export function newGame(config: GameConfig): GameState {
  const budget = Math.round(config.basePrice * config.slots.length * TIER_MULTIPLIER[config.tier]);
  return { config, budget, cash: budget, squad: [], sold: [], nextSlot: 0 };
}

export function currentSlot(state: GameState): Position | undefined {
  return state.config.slots[state.nextSlot];
}

// Spend ceiling for the current slot. Reserves the cheapest eligible players
// for every later slot so a page is always affordable (no soft-locks).
export function maxAffordable(state: GameState, pool: Player[], taken: Set<string>): number {
  const later = state.config.slots.slice(state.nextSlot + 1);
  const used = new Set<string>();
  let reserve = 0;
  for (const position of later) {
    const cheapest = pool
      .filter((p) => p.position === position && !taken.has(p.id) && !used.has(p.id))
      .sort((a, b) => a.price - b.price)[0];
    if (!cheapest) continue;
    used.add(cheapest.id);
    reserve += cheapest.price;
  }
  return Math.max(0, state.cash - reserve);
}

// Deal a page of up to five sealed cards, one per price quintile of the
// affordable pool. If a quintile is empty it is skipped.
export function dealPage(state: GameState, pool: Player[], taken: Set<string>, rng: Rng): Page | undefined {
  const position = currentSlot(state);
  if (!position) return undefined;
  const limit = maxAffordable(state, pool, taken);
  const eligible = pool
    .filter((p) => p.position === position && !taken.has(p.id) && p.price <= limit)
    .sort((a, b) => a.price - b.price);
  if (eligible.length === 0) return undefined;

  const cards: Card[] = [];
  for (let q = 0; q < 5; q++) {
    const lo = Math.floor((eligible.length * q) / 5);
    const hi = Math.max(lo + 1, Math.floor((eligible.length * (q + 1)) / 5));
    const bucket = eligible.slice(lo, hi);
    const pick = bucket[Math.floor(rng() * bucket.length)];
    if (pick && !cards.some((c) => c.playerId === pick.id)) {
      cards.push({ playerId: pick.id, price: pick.price, metrics: {} });
    }
  }
  return { position, cards: shuffle(cards, rng) };
}

export function pick(state: GameState, card: Card): GameState {
  if (card.price > state.cash) throw new Error("cannot afford card");
  if (!currentSlot(state)) throw new Error("squad already full");
  return {
    ...state,
    cash: state.cash - card.price,
    squad: [...state.squad, { playerId: card.playerId, paid: card.price }],
    nextSlot: state.nextSlot + 1,
  };
}

// Sale applies the agent fee, e.g. 5% of the sale price.
export function sellValue(futureValue: number, agentFee: number): number {
  return Math.round(futureValue * (1 - agentFee));
}

export interface FinalScore {
  cash: number;
  teamValue: number;
  total: number;
  profit: number; // total minus starting budget
  perPlayer: { playerId: string; paid: number; value: number; pnl: number }[];
}

// Final score = cash + team value at span end. Team value uses futureValue
// without the agent fee because unsold players are not sold.
export function finalScore(state: GameState, playersById: Map<string, Player>): FinalScore {
  const perPlayer = state.squad.map((s) => {
    const p = playersById.get(s.playerId);
    if (!p) throw new Error(`unknown player ${s.playerId}`);
    return { playerId: s.playerId, paid: s.paid, value: p.futureValue, pnl: p.futureValue - s.paid };
  });
  const teamValue = perPlayer.reduce((n, p) => n + p.value, 0);
  const total = state.cash + teamValue;
  return { cash: state.cash, teamValue, total, profit: total - state.budget, perPlayer };
}

// Share card squares for the daily challenge: green profit, red loss,
// mustard within +/-5% of the buy price.
export function shareSquares(score: FinalScore): string {
  return score.perPlayer
    .map((p) => {
      const ratio = p.paid === 0 ? 0 : p.pnl / p.paid;
      if (Math.abs(ratio) <= 0.05) return "🟨";
      return p.pnl > 0 ? "🟩" : "🟥";
    })
    .join("");
}

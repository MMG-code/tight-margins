import type { Card, GameState, Page, Player } from "./types.ts";
import type { Rng } from "./rng.ts";

export interface Strategy {
  name: string;
  choose(page: Page, state: GameState, players: Map<string, Player>, rng: Rng): Card | undefined;
}

const affordable = (page: Page, state: GameState) => page.cards.filter((c) => c.price <= state.cash);

export const random: Strategy = {
  name: "random",
  choose(page, state, _players, rng) {
    const opts = affordable(page, state);
    return opts[Math.floor(rng() * opts.length)];
  },
};

export const cheapest: Strategy = {
  name: "cheapest",
  choose(page, state) {
    return affordable(page, state).sort((a, b) => a.price - b.price)[0];
  },
};

// Sees the future: picks the card with the best resale ratio it can afford.
export const genius: Strategy = {
  name: "genius",
  choose(page, state, players) {
    return affordable(page, state).sort((a, b) => {
      const pa = players.get(a.playerId)!;
      const pb = players.get(b.playerId)!;
      return pb.futureValue - pb.price - (pa.futureValue - pa.price);
    })[0];
  },
};

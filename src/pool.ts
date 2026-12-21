import type { Player, Position } from "./types.ts";
import { type Rng } from "./rng.ts";

// Synthetic pool for testing the engine and rig. Real data replaces this.
export function syntheticPool(rng: Rng, perPosition = 60): Player[] {
  const positions: Position[] = ["GK", "DEF", "MID", "FWD"];
  const out: Player[] = [];
  for (const position of positions) {
    for (let i = 0; i < perPosition; i++) {
      const price = Math.round(500_000 + Math.pow(rng(), 2.2) * 40_000_000);
      // Future value is noisy around price: some risers, some busts.
      const drift = 0.55 + rng() * 1.1;
      out.push({
        id: `${position}-${i}`,
        name: `${position} ${i}`,
        position,
        price,
        futureValue: Math.round(price * drift),
      });
    }
  }
  return out;
}

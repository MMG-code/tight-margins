export type Position = "GK" | "DEF" | "MID" | "FWD";

// A player in the pool. buyPrice is the price when drafted, sellPrice the
// modelled market value at span end. In the real game both come from the
// dataset, here they are plain numbers so the engine stays testable.
export interface Player {
  id: string;
  name: string;
  position: Position;
  price: number;
  futureValue: number;
}

export interface Card {
  playerId: string;
  price: number;
  // Sealed: no name or club until reveal. Metrics are partial clues only.
  metrics: Record<string, number>;
}

export interface Page {
  position: Position;
  cards: Card[]; // five, one from each price quintile when the pool allows
}

export type Tier = "tight" | "standard" | "splash";
export const TIER_MULTIPLIER: Record<Tier, number> = {
  tight: 0.85,
  standard: 1.3,
  splash: 2.2,
};

export interface GameConfig {
  seed: number;
  slots: Position[]; // squad shape, e.g. 7-a-side without manager
  tier: Tier;
  basePrice: number; // 75th percentile slot price for the era
  agentFee: number; // 0.05 in the current design
}

export interface Signing {
  playerId: string;
  paid: number;
}

export interface GameState {
  config: GameConfig;
  budget: number;
  cash: number;
  squad: Signing[];
  sold: { playerId: string; paid: number; received: number }[];
  nextSlot: number;
}

export const SEVEN_A_SIDE: Position[] = ["GK", "DEF", "DEF", "MID", "MID", "FWD", "FWD"];

import { test } from "node:test";
import assert from "node:assert/strict";
import { dealPage, finalScore, newGame, pick, sellValue, shareSquares } from "../src/engine.ts";
import { makeRng, seedFromString } from "../src/rng.ts";
import { syntheticPool } from "../src/pool.ts";
import { SEVEN_A_SIDE, type GameConfig } from "../src/types.ts";

const config: GameConfig = { seed: 1, slots: SEVEN_A_SIDE, tier: "standard", basePrice: 8_000_000, agentFee: 0.05 };

test("same seed deals the same page", () => {
  const a = dealPage(newGame(config), syntheticPool(makeRng(5)), new Set(), makeRng(9));
  const b = dealPage(newGame(config), syntheticPool(makeRng(5)), new Set(), makeRng(9));
  assert.deepEqual(a, b);
});

test("page has at most five cards and all are affordable", () => {
  const state = newGame(config);
  const page = dealPage(state, syntheticPool(makeRng(2)), new Set(), makeRng(3))!;
  assert.ok(page.cards.length <= 5 && page.cards.length > 0);
  assert.ok(page.cards.every((c) => c.price <= state.cash));
});

test("pick reduces cash and advances the slot", () => {
  const state = newGame(config);
  const page = dealPage(state, syntheticPool(makeRng(2)), new Set(), makeRng(3))!;
  const next = pick(state, page.cards[0]!);
  assert.equal(next.cash, state.cash - page.cards[0]!.price);
  assert.equal(next.nextSlot, 1);
});

test("agent fee is 5%", () => {
  assert.equal(sellValue(1_000_000, 0.05), 950_000);
});

test("share squares: one per slot, no names", () => {
  const pool = syntheticPool(makeRng(4));
  const players = new Map(pool.map((p) => [p.id, p]));
  let state = newGame(config);
  const rng = makeRng(8);
  const taken = new Set<string>();
  while (state.nextSlot < config.slots.length) {
    const page = dealPage(state, pool, taken, rng)!;
    const card = page.cards.sort((a, b) => a.price - b.price)[0]!;
    taken.add(card.playerId);
    state = pick(state, card);
  }
  const squares = shareSquares(finalScore(state, players));
  assert.equal([...squares].length, 7);
  assert.match(squares, /^[🟩🟥🟨]+$/u);
});

test("date string seed is stable", () => {
  assert.equal(seedFromString("2026-12-21"), seedFromString("2026-12-21"));
  assert.notEqual(seedFromString("2026-12-21"), seedFromString("2026-12-22"));
});

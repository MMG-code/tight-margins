# Tight Margins

Football investment game. Blind-pick players from sealed cards, sell at future market value, profit is the score. This repo is the engine skeleton and test rig. The live game is built elsewhere, so this is a place to design and test rules headlessly.

## Run

    cd sandbox && npm install
    npm run typecheck
    npm test
    npm run rig          # GAMES=500 npm run rig for more seeds

## Layout

- `src/rng.ts` seeded PRNG and date seeds (daily challenge)
- `src/types.ts` cards, pages, config, tiers
- `src/engine.ts` deal, pick, final score, share squares
- `src/pool.ts` synthetic player pool (real dataset replaces this)
- `src/strategies.ts` random, cheapest, genius
- `rig/run.ts` headless runs, soft-lock and negative-cash checks
- `docs/` design brief and proposals

## Status

Engine is simplified. Missing so far: sealed metrics, extra clues, selling and swaps, managers, One-a-Season mode, CPU strategy. The pool is synthetic, so rig numbers show the harness works and say nothing about real balance.

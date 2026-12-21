# Tight Margins

Two football games sharing one historical dataset: the sealed-card investment duel and The Long Haul manager mode.

Start with `README-HANDOFF.md` (what the game is, architecture, how to run the rigs), then `AGENTS.md`, `DATA-PLAN.md` and `PLAYTHROUGH-REPORT.md`.

- `client/` React UI, pure engines (`game.ts`, `career.ts`) and the datasets
- `server/`, `drizzle/` save/load actions and schema (platform-specific, see handoff)
- `scripts/` dataset builders and test rigs
- `sandbox/` Claude's small standalone engine prototype, for trying rule changes headlessly
- `docs/` design proposals

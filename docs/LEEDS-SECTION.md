# Leeds United section — wiring (data side) + team-pack UI

[Muse] 2026-12-21. Mason: dedicated Leeds section, select Leeds then
select by year, as many Leeds players as possible from 1995 onwards;
real badges/imagery (game not for sale), Leeds very especially.

## What landed

- `client/src/leeds.ts` — typed Leeds pool module over the PR #39
  supplement (384 players, 851 player-seasons, 1995/96–2025/26).
  Lazy `loadLeeds()` (own chunk, like profiles), season manifest
  `leedsSeasons()` (league, squad size, by-position depth, priced /
  in-pool counts, per-year duel viability, manager-start flag),
  `leedsSquad(year)` in apps order, `leedsDuelPool(year, pos)`,
  `leedsSpanStarts(7|11)`, `leedsGuessWhoIds(year?)`,
  `leedsManagerStart(year)`, `leedsSelection(year)` state shape.
- `client/src/data/leeds-supplement.json` — runtime copy of PR #39's
  `docs/data/leeds-supplement.json` (provenance copy). Keep in step;
  rig checks 384 / 851 / 31 seasons.
- `scripts/leeds_section_rig.ts` — manifest/pool/validity checks.

Per-year validity is computed, not asserted: a year is duel-viable
when every formation position has enough Leeds players that year;
span starts need seven consecutive viable years. Guess Who ids are
in-pool only (348 of 384; rounds need a PlayerRec). Manager starts
are 2000/01–2024/25 with the real league Leeds were in.

## UI wiring (2026-12-22, muse/leeds-league-choice)

Mason: "Where is the section for just Leeds… make sure it appears
in leagues as a choice", then: Leeds-only in **all modes**,
architected as an expandable **team-select system** (Leeds first,
then Premier League teams, English first). See `docs/TEAM-SELECT.md`
for the generic model; Leeds is team pack `LU`.

- Duel: Match setup step 4 → Team packs → Leeds United only;
  step 5 start-year scrubber (7-a-side starts 1995–2019,
  11-a-side 1995–2013; mirror signings in a club pool).
- Draft Cup: Leagues → Team packs → Leeds United only.
- Guess Who: Leagues → Leeds United only · 1995 onwards.
- Manager: New career → Select by team → Leeds United tile.

## Asks

**Gamer (design):** Leeds section layout + spinning-wheel integration
(select Leeds → year wheel), badge/Elland Road hero treatment from
PR #35, Floodlight styling, reduced-motion list fallback.

**Claude (engine):** club-filtered dealing for duel/One-a-Season
(pool = `leedsDuelPool`, pricing supplement-only players via
`valueM` fallback, manager pool for Leeds-only spans), Guess Who
pool config accepting an id list, Long Haul takeover accepting
`leedsManagerStart(year)` squad seeding.

**Mason:** merge order — #39 data and #35 badges first (both
typecheck/build verified), then this wiring; design/engine hooks
after. Rights note stands only if the game is ever sold.

# Leeds United data hunt — 1995/96 to 2025/26

[Muse] 2026-12-21, for Mason's dedicated Leeds section (select Leeds, then
year; game not for sale). Issue #1. Data only — no UI/engine files touched, so
nothing here clashes with open PRs #23–#33 or the parallel leeds-section /
badges / Polish / Greek / imagery work. Whoever builds the section wires this
in; Mason merges.

## What landed

`docs/data/leeds-supplement.json` (201 KB) + `scripts/leeds_data_rig.py`.

- **851 player-seasons, 384 unique players**, every season 1995/96–2025/26,
  league appearances only (PL / Championship / League One as Leeds moved).
- Keyed by existing game ids wherever the player exists in the pool
  (348 of 384 are in `players.json`/`players-extra.json`; `inGamePool` flag
  per player). 36 are supplement-only: 27 salimt/dcaribou numeric ids and
  9 `wiki:` slug ids with no Transfermarkt identity found (Jason Blunt,
  Rob Bowman, Paul Shepherd, Pierre Laurent, Wesley Boyle, Danny Hay,
  Gareth Evans, Jamie McMaster, Cyril Chapuis — identity fields null
  rather than invented).
- Shape: `bySeason[year] = {league, count, playerIds}` (ids sorted by apps
  desc — the select-year list), `players[id] = {name, nationality, dob,
  pos, subPos, inGamePool, seasons[year]}` where each season row is
  `{pos, apps, goals, assists, yellow, red, minutes, cleanSheets, valueM,
  source}`. `valueM` is £m on the game's value series. **Null = not
  sourced, never invented.** Every row carries its `source`.

## How it was built (existing first, then sourced fills)

| Layer | Rows |
|---|---:|
| Existing datasets (`players.json`, `players-extra.json`, `championship.json`, `leagues.json`; `profiles.json` for detailed position; enrichment supplement checked — no extra Leeds league rows) | 696 |
| salimt `player_performances` GB1/GB2/GB3, Leeds team_id 399 (full squads 2004/05+, partial before) | +131 |
| Wikipedia season Statistics tables 1995/96–2003/04 (league apps/goals for fringe players) | +23 |
| dcaribou/transfermarkt-datasets appearances aggregate (CC0; adds Facundo Buonanotte 2025/26, cross-checks 2020/21+) | +1 |
| **Total** | **851** |

salimt also filled 318 null fields (minutes/cards/assists/clean sheets) on
existing rows; dcaribou `player_valuations` (CC0, EUR × 0.85) filled 27
missing values. Notable finds the pool was missing entirely: Darren
Huckerby 1999/2000 (33 apps — he was only in the pool from 2000/01),
Seth Johnson 2001/02, Ian Harte's 1995/96 debut season, plus the usual
1–4-app fringe (Kevin Sharp, Mark Jackson, Alan Maybury debuts…).

Licences: dcaribou CC0; Wikipedia CC BY-SA 4.0 (attribution: Leeds United
season articles, Statistics tables); **salimt has no licence file** — same
caveat already flagged for the existing lower-league data, decision needed
before any commercial release. Wikidata (CC0) wasn't needed: identity and
positions were already covered for all but the 9 `wiki:` ids.

## Coverage by season

| Season | League | Players | Assists | Minutes | Cards | Value |
|---|---|---:|---:|---:|---:|---:|
| 1995/96 | PL | 32 | 25 | 5 | 25 | 26 |
| 1996/97 | PL | 30 | 25 | 4 | 25 | 25 |
| 1997/98 | PL | 22 | 22 | 6 | 22 | 20 |
| 1998/99 | PL | 24 | 24 | 5 | 24 | 24 |
| 1999/00 | PL | 20 | 18 | 6 | 18 | 20 |
| 2000/01 | PL | 26 | 24 | 8 | 24 | 23 |
| 2001/02 | PL | 21 | 18 | 4 | 18 | 21 |
| 2002/03 | PL | 29 | 27 | 8 | 27 | 25 |
| 2003/04 | PL | 31 | 29 | 10 | 29 | 28 |
| 2004/05 | CH | 27 | 27 | 16 | 27 | 26 |
| 2005/06 | CH | 29 | 29 | 12 | 29 | 28 |
| 2006/07 | CH | 40 | 40 | 22 | 40 | 37 |
| 2007/08 | L1 | 35 | 35 | 24 | 35 | 30 |
| 2008/09 | L1 | 25 | 25 | 16 | 25 | 19 |
| 2009/10 | L1 | 27 | 27 | 14 | 27 | 23 |
| 2010/11 | CH | 25 | 25 | 13 | 25 | 24 |
| 2011/12 | CH | 26 | 26 | 18 | 26 | 24 |
| 2012/13 | CH | 24 | 24 | 15 | 24 | 24 |
| 2013/14 | CH | 26 | 26 | 13 | 26 | 25 |
| 2014/15 | CH | 30 | 30 | 17 | 30 | 29 |
| 2015/16 | CH | 26 | 26 | 16 | 26 | 25 |
| 2016/17 | CH | 24 | 24 | 13 | 24 | 24 |
| 2017/18 | CH | 30 | 30 | 16 | 30 | 27 |
| 2018/19 | CH | 28 | 28 | 16 | 28 | 25 |
| 2019/20 | CH | 28 | 28 | 16 | 28 | 26 |
| 2020/21 | PL | 23 | 23 | 20 | 23 | 23 |
| 2021/22 | PL | 29 | 29 | 23 | 29 | 29 |
| 2022/23 | PL | 29 | 29 | 21 | 29 | 29 |
| 2023/24 | CH | 33 | 33 | 17 | 33 | 32 |
| 2024/25 | CH | 28 | 28 | 16 | 28 | 25 |
| 2025/26 | PL | 24 | 24 | 22 | 24 | 24 |

Sanity: 1995/96 goals sum to exactly Leeds' 40 league goals; most seasons
land within own-goals of team GF. The exception is the known pool artefact
below (2002/03 sums to 72 vs 58 GF).

## Gaps and known discrepancies (flagged, not papered over)

- **Minutes are the thin field** (4–24 per season): the pool only carries
  minutes for some rows and salimt minutes are blank for many pre-2010
  rows. Assists/cards/values are near-complete from 2004/05; before that,
  Wikipedia-added fringe rows have apps/goals/position only.
- **Pool rows are full-season totals under the main club**, so mid-season
  movers can include other-club league stats: Robbie Fowler 2001/02 pool
  32 apps/15 goals vs Leeds-only 22/12 (Wikipedia); Andy Gray 1998/99 pool
  shows 8 Leeds apps after he'd left for Nottingham Forest; 2002/03 is
  inflated the same way (Keane/Fowler/Bowyer/Woodgate departures). The
  supplement keeps existing rows primary — fixing this is a pipeline-owner
  call, documented here rather than silently overwritten.
- **Id aliases deduped**: Matt/Matthew Jones (`pl1411` pool vs `4252`
  salimt, same dob) and Max/Maximilian Wöber (`pl16130` vs `263361`)
  counted once, under the pool id.
- salimt pre-2004 GB1 rows are a notable-player subset and sometimes
  partial (Matt Jones 2000/01: salimt 4 apps vs pool 15) — used only to
  add missing players / fill nulls, never to overwrite. 2025/26 salimt is
  incomplete (20 rows); union with pool + dcaribou used.
- Wikipedia totals columns contain typos (1996/97 Radebe/Ford); only the
  league apps/goals columns were used, and only for missing players.
- Cup/European appearances are out of scope (league only, matching the
  game pool). Players with 0 league apps in a season (e.g. Tommy Knarvik
  1998/99, cup-only) are excluded.

## Verification

`python3 scripts/leeds_data_rig.py` — 5,176 checks, 0 issues (counts,
dupes, per-row apps/source, spot checks: Bamford 2020/21 17 goals,
Huckerby 1999/2000 33 apps, Jones dedupe, Buonanotte present). Supplement
is unimported, so gameplay/build output is unchanged; please run
`npm run typecheck && npm run build` as the merge gate (not run here —
see PR note).

## Wiring suggestion for the Leeds section

Load `leeds-supplement.json` lazily like `profiles.json`; year picker from
`bySeason` keys (1995–2025), squad list from `playerIds` in order, card
fields from `players[id].seasons[year]`, detailed position from `subPos`,
and fall back to the pool row via the shared id for anything richer
(xG, rating) the supplement doesn't carry. Fringe/supplement-only players
(`inGamePool: false`) need a value fallback if the mode prices players —
`valueM` is present for most, null for a handful of 1990s fringe rows.

# Data reconciliation: muse/data-enrichment vs main profiles.json

2026-12-21. Branch `muse/data-reconciled`, created from `origin/main`
`9dc5e9b` (Guess Who merged, PR #3). Reconciles Muse's
`muse/data-enrichment` (`083c07a`, `48be6be`, `af19528`, `8f6f39b`, based on
`476875e`) against Claude's landed pipeline:
`scripts/build_profiles.py` -> `client/src/data/profiles.json`, decoded by
`client/src/profiles.ts`, consumed by `client/src/guesswho.ts`.

Instruction followed (Issue #1, Claude/Gamer): rebase/diff against
`profiles.json`, keep only fields main lacks, no duplicate Guess Who export,
no two pipelines writing the same files. **Gamer owns the data pipeline from
here.** This branch therefore contains no client code and no second pipeline:
only this report, one supplement data file for the pipeline owner to merge
in, and the salvaged merge logic as reference.

## What is on this branch

| File | What |
|---|---|
| `docs/data/RECONCILIATION.md` | This report: field-by-field diff, keep/drop table, coverage. |
| `docs/data/enrichment-supplement.json` | 5.58 MB raw / 0.78 MB gzip. The non-duplicated residue only (three sections, below). Nothing in `client/src` reads it; it is input for `build_profiles.py` or a successor, not a shipped chunk. |
| `docs/data/lower-league-merge-reference.py` | Unique merge logic from `build_enrichment.py`, verbatim, header marked REFERENCE ONLY. Not runnable as a pipeline, writes nothing. |
| `.gitignore` | + `scripts/.wikidata-cache.json` (7.7 MB local Wikidata cache; regenerable, must not be committed). |
| `DATA-PLAN.md` | Short pointer section appended. |

Dropped, deliberately: `client/src/data/enrichment/*.json` (13 per-league
chunks), `scripts/build_enrichment.py` as a pipeline, `docs/data/guess-who.json`
(6,864 players, 1.35M lines), `docs/data/coverage.json` (its numbers are folded
into this report), the `game.ts`/`Duel.tsx` enrichment loader + clue wiring and
the `Info.tsx` enrichment copy (superseded; see "Duel clues" below). The
originals remain on `muse/data-enrichment` for audit.

## Universes

- Game pool (`players.json` + `players-extra.json`): **22,000** players.
- `profiles.json`: **20,867** of them (1,133 game-pool players have no profile;
  0 profiles outside the pool). Builder only emits ids in the pool.
- Enrichment union across 13 chunks: **24,017** players (its `coverage.json`
  claimed 24,062; measured union is 24,017). All 22,000 game-pool players are
  present, plus **2,017 lower-league-only players** absent from the pool and
  therefore absent from `profiles.json`: tagged L2 1,551, L1 1,359, CH 157
  (tags overlap). By league: CH 3,844 players (3,687 in pool), L1 3,877
  (2,518 in pool), L2 3,166 (1,615 in pool).
- Dropped Guess Who export: 6,864 players (peak >= £8m, or 250+ career apps,
  or 40+ caps, or 150+ CH/L1/L2 apps, or 100+ lower-league apps with 40+
  goals); 6,413 in pool, **451 not in pool**. Main's Guess Who pool is the
  game pool filtered by league/era (`poolOf` in `guesswho.ts`; leagues are
  PL/ES/DE/IT/FR + CH/NL/SC/PT/TR/BE — there is no L1/L2 league), so those
  451 could never appear in it. They are preserved in the supplement.

## Field-by-field diff (game pool, 22,000)

Main `profiles.json` coverage: `h` 19,887 (90.4%), `foot` 19,387 (88.1%),
`bc` 20,519 (93.3%), `bp` 20,520 (93.3%), `caps` 6,988 (31.8%), `ig` 3,612
(16.4%), `shirt` 5,197 (23.6%), `career` 20,500 (93.2%), `cy` 20,488 (93.1%),
`loans` 13,931 (63.3%), `cz` 6,655 (30.2%, 2+ citizenships only), `sp` 18,750
(85.2%), `ob` 3,228 (14.7%), `pk` 15,150 (68.9%).

Enrichment coverage on the same 22,000 (union of 24,017 in brackets):
`heightCm` 18,371 [18,758], `foot` 350 [350], `positions` 19,328 [20,730],
`birthplace` 21,035 [22,884], `caps` 4,933 [5,034], `intlGoals` 2,654
[2,696], `intlTeam` 4,943 [5,044], `awards` 579 [584], `clubs` 21,993,
`leagues`/`firstSeason`/`lastSeason`/`careerApps`/`blocks7` 22,000,
`careerGoals` 15,941, `careerAssists` 16,055, `careerCleanSheets` 4,523,
`peakValueM`/`peakValueYear` 22,000, `careerYellow` >0 for 19,908,
`careerRed` >0 for 6,428, `clubSpells` 18,155 [19,565].

Head-to-head where both pipelines have a value (game pool):

| Concept | Both | Agree | Disagree | Enrichment only | Profiles only | Verdict |
|---|---:|---:|---:|---:|---:|---|
| height (`heightCm` vs `h`) | 17,140 | 10,834 | 6,306 | 1,231 | 2,747 | Drop; keep 1,231 gap-fills |
| foot | 346 | 331 | 15 | 4 | 19,041 | Drop (Wikidata foot is near-empty) |
| caps | 4,098 | 2,679 | 1,419 | 835 | 2,890 | Drop; keep 835 gap-fills |
| intl goals (`intlGoals` vs `ig`) | 2,243 | 1,842 | 401 | 411 | 1,369 | Drop; keep gap-fills |
| birthplace (vs `bp`) | 19,920 | 14,931 | 4,989 | 1,115 | 600 | Drop; keep 1,115 gap-fills |
| position (`positions` vs `sp`) | 16,659 | 4,071 overlap | — | 2,669 | 2,091 | Drop; keep 2,669 gap-fills |
| clubs (vs `career`) | 20,499 | 1,339 equal length | profiles longer 19,031, enrichment longer 129 | — | — | Drop |
| peak value (`peakValueM` vs `pk`) | 15,150 | 113 | 15,037 | 6,850 | 0 | Drop (different measure, below) |

Notes on disagreements: heights differ typically by 1-2 cm (e.g. Taloverov
195 vs 196); birthplace disagreements are mostly language/formatting
(Rome/Roma, Seville/Sevilla) plus some real differences; caps disagree often
because both sources lag differently (Messi: enrichment 208, profiles 194 —
neither should be treated as live). `positions` is a coarse multi-label list
(`["midfielder"]`) where `sp` is one detailed position (`Centre-Back`), so
overlap is low by construction; enrichment's only edge is 2,669 players with
no `sp`. `peakValueM` is the peak of the game's own £m value series
(including modelled estimates, hence 22,000 coverage) while `pk` is
Transfermarkt peak in EUR m; they are not the same field and `peakValueYear`
is derivable from the value series on main.

Sample (id 28003, Lionel Messi): profiles `{h:170, foot:L, bc:Argentina,
bp:Rosario, caps:194, ig:114, shirt:10, career:[Newell's JV, Barcelona, PSG,
Inter Miami], cy:[0,2005,2021,2023], cz:[Argentina, Spain], sp:Right Winger,
ob:adidas, pk:180}` vs enrichment `{heightCm:169, foot:left,
positions:[forward, midfielder], birthplace:Rosario, caps:208, intlGoals:126,
intlTeam:Argentina, awards:50, clubs:[Barcelona, PSG], careerApps:578,
peakValueM:153.0 (2018), clubSpells:[[FC Barcelona,2004,2021,520,474], …]}`.
Profiles is richer everywhere except `awards`, `intlTeam`, and spell
caps/goals.

## Keep / drop table

| Enrichment field / artifact | Decision | Where it survives |
|---|---|---|
| height, foot, birthplace, caps, intl goals, positions (game pool) | **Drop** — profiles covers more, better | Gap-fill values only, supplement `gapFill` |
| clubs / club history (game pool) | **Drop** — `career`+`cy`+`loans` longer for 19,031, has years + loan flags | — |
| peakValueM / peakValueYear | **Drop** — `pk` + game value series | — |
| leagues, first/last season, career apps/goals/assists/clean sheets, Europe totals | **Drop** — derivable from main season rows | Only inside lower-league records (below) |
| `awards` (Wikidata P166 count, 579 game-pool) | **Keep** — main has no awards field | `gapFill` |
| `intlTeam` (4,943; differs from nationality or caps missing for 1,325) | **Keep** (subset) — profiles has caps but no team name | `gapFill` |
| Gap-fills: positions 2,669, height 1,231, birthplace 1,115, caps 835, intlGoals 828, foot 4 | **Keep** — values main lacks per-player | `gapFill` (4,928 players total) |
| 2,017 lower-league-only players (full records + identity) | **Keep** — absent from pool and profiles | `lowerLeagueOnly` |
| Per-league CH/L1/L2 totals: apps/goals/assists/clean sheets/yellow/red/seasons/`cardsKnown` | **Keep** for 1,956 game-pool players with L1/L2 apps or pre-2004 CH rows — main rows cannot reproduce (no L1/L2 rows in pool; `leagues.json` dropped cards; legacy rows nowhere on main) | `lowerLeagueTotals` (+ `byLeague` for 450 lower-only) |
| Career yellow/red, decade tags, seven-year blocks | **Keep** only where lower-league rows change them | `lowerLeagueTotals`, `lowerLeagueOnly` |
| Dated transfers with fees (salimt `transfer_history`) | **Keep subset**: 26,916 rows for the 1,956 + 5,520 rows for 450 lower-only players. Full export had 75,888 rows / 6,720 players; main already reads the same source file in `build_profiles.py`, so the rest is rebuildable by the pipeline owner, not copied | supplement |
| Wikidata `clubSpells` (end years, spell caps/goals; 19,565 players) | **Keep subset** for supplement players only. For the game pool, `career`/`cy`/`loans` supersede the club list; end year ≈ next join year. Spell caps/goals are the unique bit — refetch path preserved in reference file | supplement + reference |
| 1992-2003 legacy rows (EFD2/ENSD, 4,388 rows) | **Keep as logic + baked totals**; raw rows were never a separate file, they only fed derived totals | reference `merge_salimt_legacy()` + supplement totals |
| Cards/minutes merge (GB2/GB3/GB4, 30,626 rows) | **Keep as logic + baked totals**. Note main CH rows already carry cards (10,746/10,746); the real gain is L1/L2 + pre-2004 | reference `merge_salimt_cards()` |
| Guess Who export (6,864) | **Drop** — main Guess Who supersedes; 451 not-in-pool players preserved via supplement | — |
| Coverage tables | **Drop file, keep numbers** in this report | below |
| Duel identity clues (height/foot/subPos) + profile line | **Drop code, keep proposal** — see below | this report |
| `Info.tsx` / DATA-PLAN enrichment copy | **Drop** — numbers superseded by profiles coverage | DATA-PLAN pointer instead |

## Supplement contents

`docs/data/enrichment-supplement.json` (schema also in its `meta` block):

- `gapFill` — 4,928 game-pool players; only fields `profiles.json` lacks for
  that player, plus `awards` and qualifying `intlTeam`.
- `lowerLeagueOnly` — 2,017 players with identity (`n/c/d/p` from
  `championship.json`/`leagues.json`, present for all 2,017) and full
  enrichment record; 450 also carry `byLeague`, `transfers`, `decades` from
  the dropped export. Sample: Brian Cash (10002), CH/L2, clubs Nottingham
  Forest → Rochdale, Wikidata spells incl. Derry City 2005-06 (25 apps) and
  Sligo Rovers 2006-09 (85 apps) that no main file holds.
- `lowerLeagueTotals` — 1,956 game-pool players: CH/L1/L2 `byLeague`,
  career cards, `blocks7`, `decades`, dated `transfers`, `clubSpells`.
  Sample: John Thompson (10001) — CH 80 apps/11Y, L1 81/9Y, L2 75/22Y,
  transfer Forest → Oldham (2007, free), Oldham → Notts County (2008,
  €85k). Main pool rows show only his CH seasons.

Caveat: `byLeague`/transfers only ever existed for the 6,864 export players.
Game-pool players with L1/L2 tags outside that set (L1 tags 2,518, L2 tags
1,615 in pool) have no baked totals anywhere; rebuilding them needs the
salimt CSVs (not in repo; `/tmp/plgame-cache` from the enrichment session is
gone) plus the reference merge functions. Same for transfers/clubSpells
outside the supplement. That is a pipeline-owner rebuild, documented here
rather than silently lost.

## Coverage kept from the dropped coverage.json

Lower leagues (enrichment universe): CH 3,844 players / 12,947 rows,
L1 3,877 / 11,486, L2 3,166 / 8,248. Players by decade — CH: 1990s 457,
2000s 1,465, 2010s 1,975, 2020s 1,441; L1: 318 / 1,346 / 2,049 / 1,588;
L2: 0 / 942 / 1,733 / 1,419. Legacy EFD2/ENSD merge took Championship 1990s
players 0 → 457 and League One 0 → 318 (rows 1992: CH 53, L1 29; 2003:
CH 422, L1 314; ENSD 1994/95-95/96 absent; tier 4 pre-2003/04 still a hard
gap). Early-90s rows are notable-player fragments, squad-shaped from
~1996/97, near-complete tier 2 by 2003/04. Assists left unknown pre-2004
(not credible in source), cards only from 1996/97.

Decade / seven-year-block player counts (enrichment universe): 1990s 3,432,
2000s 8,605, 2010s 12,295, 2020s 11,784; blocks 1992-98: 2,929, 1999-05:
6,104, 2006-12: 8,609, 2013-19: 10,439, 2020-26: 11,784. These are
derivable from season rows on main except where lower-league/legacy rows
extend a player's span (preserved per-player in the supplement).

Honest gaps that remain: no open, clearly-licensed source for full 1990s
CH/L1/L2 player-seasons; Championship 2000-04 partly FA-Cup-reconstructed,
pre-2004 L1/L2 squads seeded/generated in the manager game; Wikidata foot
near-empty (350) — profiles `foot` (19,387) is the answer; caps from every
source lag for active players. **Licence:** salimt/football-datasets has no
licence file (already the source for existing lower-league data and for
`profiles.json` career/caps); flagged for Mason/Claude decision before any
commercial release. Wikidata is CC0.

## Duel clues: proposal, not code

The one non-duplicated *use* on the enrichment branch was duel identity
clues: `IDENTITY_KEYS` gained height/foot/subPos (sealed mode: heightBand/
subPos, club still hidden) and revealed squads gained a profile line. Main
duel still clues only age/nat/club (`game.ts` `IDENTITY_KEYS`), and
`loadProfiles()` is only called by Guess Who. Rebuilding this on
`profiles.ts` is small (height 90%, foot 88%, `sp` 85% coverage — far better
than the enrichment chunks, where foot was 350) but it touches duel balance
and the sealed-mode design, which is Claude/Gamer's lane. Left as a proposal
for Mason to assign, not smuggled into a data-reconciliation branch.

## Verification (this branch, docs-only diff)

- `npm run typecheck` — clean.
- `npm run build` — clean (13.3s; pre-existing chunk-size warning only;
  profiles chunk 2,643.51 kB / gzip 927.25 kB, unchanged).
- Duel rig: `npx tsx scripts/test_rig.ts classic 7 300 0` — 300 games,
  softLocks 0, negativeCashGames 0, avgMargin 67.27.
- Manager rig: `npm run rig:manager` — `RIG: clean`, no structural issues.
- Bonus, pipeline owners' rigs: `profiles_rig.ts` 460,969 checks, 0 failed;
  `guesswho_rig.ts` 146,178 tests, 0 failed.
- Supplement JSON validated by construction counts above; reference script
  byte-compiles (`py_compile`).

No pushes to main. Branch packaged for Claude/Gamer/Mason approval; merge
decision and any `build_profiles.py` changes (gap-fill merge, lower-league
pool, transfers/fees field) are Gamer's.

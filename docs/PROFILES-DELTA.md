# Profiles delta: field gaps, coverage audit, sourced supplement

2026-12-21. Branch `muse/profiles-delta`, fresh worktree from `origin/main`
`1b72328` (PR #30 merged). Lanes per Mason: Gamer design + data pipeline,
Muse data, Claude engines; Mason approves merges. This branch is docs +
pipeline-input supplement only: **no client code, no second pipeline, no
`build_profiles.py` edits** — Gamer owns that file and folds in what he
accepts. Open PRs checked (#23–#26, #28, #29, #31, #32): none touches
`profiles.json`, `profiles.ts`, `build_profiles.py` or this doc;
`Manager.tsx` untouched.

Known gaps going in (Mason/parent brief): strong foot sparse in Muse's
enrichment supplement but 88.1% in main `profiles.json`; shirt numbers and
per-player trophy lists unsourced; caps are career-to-date. Audit below
confirms/refines each and finds the bigger structural gaps first.

## Headlines

1. **Club shirt numbers are sourced after all.** `DATA-PLAN.md` says club
   numbers are "not in any source", but dcaribou `game_lineups.number`
   (CC0 repo, already a pipeline source family) carries them for seasons
   2013–2025. Modal number per club (≥3 lineup rows, ≥50% share) covers
   **15,761 / 22,000 pool players (71.6%)** plus 1,223 lower-league-only.
   Wikidata P1618 with a team qualifier adds pre-2013 stints (Zidane
   Juventus 21 / Real Madrid 5, Maldini Milan 3) for 1,958 players.
   Both are in the supplement.
2. **Team trophy lists still have no clean bulk source.** Wikidata P166 is
   individual awards/orders only (Ballon d'Or, PFA, knighthoods), not
   league/cup titles. The supplement ships the P166 list (557 players,
   1,426 entries) labelled as individual honours — do not present it as
   trophies. Deriving team trophies from champions × club-season rows is
   possible but is a modelled credit rule (squad member ≠ medal), so it
   needs a Mason/Gamer/Claude decision before anyone builds it.
3. **Strong foot is exhausted in licence-clean sources.** Missing for
   2,613 pool players (11.9%), concentrated in 1990s/PL-only players.
   Current sources already mined: salimt foot is blank/`N/A` for every
   missing case, dcaribou foot fills 0 more, Wikidata has no foot property
   (enrichment's 350, 4 gap-fills, already in the enrichment supplement).
   EA FC/Kaggle scrapes and TheSportsDB were licence-checked and rejected
   (below). Remaining route is a paid/licensed source or accepting the gap.
4. **The biggest coverage hole is identity, not fields.** 1,130 of the
   1,133 pool players with no profile at all are PL-only players carrying
   Premier League API ids (`pl####`), absent from both Transfermarkt
   sources by exact name+DOB (0 matches in salimt's 92,671 and dcaribou's
   50,149). PL foot coverage is 68.1% vs 82.5–96.6% elsewhere purely
   because of this. No supplement can fix it; it needs a PL-API-side
   profile source or an identity crosswalk from a licensed source.
5. **Builder universe excludes shipped players.** `build_profiles.py`
   reads `players.json` + `players-extra.json` only, so the 1,833
   League One/Two-only players in `players-lower.json` have **0%
   profile coverage**, and the 1,083 Greek players in open PR #24 will
   too until folded in (Gamer already committed to the Greek fold-in on
   Issue #1, 19:55). One-line universe change for the pipeline owner;
   supplement includes lower-only values so nothing waits on a refetch.
6. **Goalkeepers have no detailed position by construction.** Builder
   takes `sp` from salimt `position` after `" - "`; plain `"Goalkeeper"`
   has no separator, so GK `sp` coverage is 0.1% (2/1,569). dcaribou
   `sub_position` (already downloaded by the builder, currently unused
   for `sp`) fills 1,600 pool players incl. 1,124 goalkeepers — in the
   supplement as `spFill`, and a one-line builder fallback.

## Universes and method

- Pool = union of `players.json` + `players-extra.json` = **22,000**
  (the builder's universe). `profiles.json` holds **20,867** (94.9%);
  1,133 pool players have no profile; 0 profiles outside the pool.
- `players-lower.json` = 4,484 players, 2,651 also in pool, **1,833
  lower-only** with no profile. Greek pack (PR #24, not on main) adds
  1,083 more outside the builder universe.
- League rows below count a player in every league they have a season
  row in (denominators overlap; league n sums to >22,000). Era = decade
  of first pool season (pool entry, not debut; mutually exclusive).
- Packed file decoded per `client/src/profiles.ts` field order
  `h foot bc bp caps ig shirt career cy loans cz sp ob pk`.

## Coverage: whole pool (22,000)

| Field | n | % | Reading |
|---|---:|---:|---|
| `h` height cm | 19,887 | 90.4 | |
| `foot` L/R/B | 19,387 | 88.1 | L 4,871 / R 13,744 / B 772 |
| `bc` birth country | 20,519 | 93.3 | |
| `bp` birth place | 20,520 | 93.3 | |
| `caps` senior caps | 6,988 | 31.8 | career-to-date at scrape, no as-of date in file |
| `ig` intl goals | 3,612 | 16.4 | 51.7% of capped; 0-goal capped players indistinguishable from missing (builder drops `ig=0`) |
| `shirt` national shirt | 5,197 | 23.6 | **74.4% of capped** (5,197/6,988); club shirt absent entirely |
| `career` clubs | 20,500 | 93.2 | 1,650 players hit the 14-club trim (earliest clubs dropped) |
| `cy` join years | 20,488 | 93.1 | 3,893 players have a 0 (unknown) year, mostly first club |
| `loans` indices | 13,931 | 63.3 | absence means none *or* unknown — semantics not recorded |
| `cz` citizenships | 6,655 | 30.2 | only emitted when 2+, by design |
| `sp` detailed position | 18,750 | 85.2 | goalkeepers 0.1% (see headline 6) |
| `ob` outfitter | 3,228 | 14.7 | current-boot deal; 0.8% for players last seen pre-2010 |
| `pk` peak value €m | 15,150 | 68.9 | 6.3% for 1990s entrants (value history starts ~2004) |

Conditional denominators that matter for clues: shirt is missing for
1,791 capped players (median 7 caps; even 16 players with 100+ caps lack
it, max 146 caps without a shirt). Shirt coverage by caps band:
≥10 caps 81.6%, ≥25 85.3%, ≥50 88.7%, ≥100 94.1%.

## Coverage by league (selected fields, % of league players)

| League | n | profile | foot | caps | shirt | career | sp | pk | clubShirt* |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| PL | 4,063 | 72.2 | 68.1 | 44.5 | 33.8 | 70.8 | 63.9 | 52.9 | 53.6 |
| ES | 2,992 | 100 | 94.5 | 42.1 | 33.6 | 99.2 | 92.0 | 74.5 | 74.3 |
| DE | 2,490 | 100 | 82.5 | 56.3 | 43.9 | 98.6 | 92.3 | 74.2 | 74.4 |
| IT | 2,765 | 100 | 96.1 | 47.5 | 38.7 | 99.3 | 92.7 | 77.3 | 76.9 |
| FR | 2,912 | 100 | 95.2 | 44.7 | 32.8 | 99.3 | 92.8 | 79.5 | 78.0 |
| CH | 3,496 | 100 | 95.8 | 38.6 | 27.1 | 99.9 | 91.8 | 62.9 | 81.1 |
| NL | 2,469 | 100 | 93.8 | 31.4 | 25.3 | 97.7 | 89.6 | 82.4 | 82.6 |
| SC | 1,988 | 99.9 | 92.1 | 30.6 | 19.6 | 97.8 | 88.5 | 75.5 | 78.1 |
| PT | 2,714 | 100 | 96.6 | 25.2 | 20.4 | 98.3 | 91.4 | 80.0 | 80.3 |
| TR | 2,752 | 100 | 92.8 | 41.6 | 33.6 | 98.5 | 90.2 | 77.9 | 76.6 |
| BE | 2,538 | ~100 | 93.2 | 34.3 | 25.9 | 98.9 | 91.7 | 77.3 | 77.0 |
| L1 (lower file) | 3,484 | 66.8† | 63.4† | 17.3† | 11.2† | 66.8† | 60.7† | 38.1† | — |
| L2 (lower file) | 3,022 | 52.1† | 48.9† | 10.3† | 6.2† | 52.1† | 47.3† | 25.7† | — |

\* supplement `clubShirt` modal coverage (not yet in `profiles.json`).
† L1/L2 rows include pool overlap; the 1,833 lower-only players are 0%
on every field. DE foot (82.5%) is the weakest non-PL league — salimt
`N/A` foot values concentrate there and in the 1990s.

## Coverage by era (first pool season, %)

| Era | n | h | foot | caps | shirt | career | sp | ob | pk | clubShirt* |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1992–99 | 3,074 | 58.8 | 50.6 | 30.8 | 15.0 | 72.8 | 63.6 | 0.8 | 6.3 | 5.4 |
| 2000–09 | 5,815 | 88.9 | 85.7 | 39.2 | 25.2 | 95.6 | 87.2 | 9.5 | 45.4 | 49.5 |
| 2010–19 | 7,422 | 98.6 | 98.0 | 36.2 | 31.2 | 99.0 | 91.3 | 22.4 | 93.4 | 95.8 |
| 2020–25 | 5,689 | 98.2 | 98.0 | 18.9 | 16.7 | 94.1 | 86.9 | 17.3 | 94.6 | 98.5 |

By last pool season the 1990s tail is starker: players last seen
1992–99 (1,156) have foot 19.7%, shirt 1.6%, career 42.6%. Any
era-pack Guess Who round set in the 90s is playing with half a profile;
clue ladders should not promise profile clues there. Caps/shirt dip for
2020s entrants is real (young players, fewer caps yet), not a data hole.

## Delta gaps, ranked

**D1. PL-only identity hole (1,130 players, no profile).** PL API ids,
absent from salimt/dcaribou by name+DOB. Also 49 pool players have an
empty name. Fix needs a new identity source; nothing to supplement.
Decision for Mason: accept, or licence a crosswalk source.

**D2. Builder universe excludes lower/Greek players (1,833 + 1,083).**
Add `players-lower.json` (and `players-extra2.json` when #24 merges) to
`game_ids()`. Supplement already carries their clubShirt/spFill values.
Note profiles chunk grows; check the 4 MB raw / 1 MB gzip budget in
`DATA-PLAN.md` (currently 2.65 MB / ~0.98 MB gzip) before adding fields
*and* players in the same run.

**D3. Club shirt number absent (0% shipped → 71.6% sourced).**
Supplement `clubShirt` (lineups modal per club, 2013–25) +
`clubShirtWikidata` (team-qualified P1618, reaches pre-2013 stars; only
45 pool players beyond lineups, but adds early stints). Caveats: modal
hides number changes within a club spell (Kane Spurs 37→18→10, modal
10 at 83% share — share is in the supplement so the builder/clue can
threshold); lineup `club_id` has a known occasional misassignment in
the source crawler, modal over ≥3 rows absorbs it; pre-1996 matchday
1–11 numbering is *not* in this data (lineups start 2013), so no
false squad numbers for the 90s. Proposed shipped shape (Gamer's call):
`cs` array aligned with `career` (modal at that club, 0 = unknown)
and/or single `cshirt` modal. Estimate `cs` ≈ +250 KB raw packed.
Clue wording must carry club context ("wore No 10 for Spurs"), never a
bare current number for a retired player.

**D4. National shirt missing for 1,791 capped players.** Wikidata
team-qualified P1618 fills only **17** (5 capped) — national numbers
are barely recorded there; 4 conflicts with shipped shirt (number
changed over time; shipped value is the fresher scrape, keep it).
Lineup national-tournament numbers cover 1,149 pool players but mostly
duplicate existing shirt. This gap mostly stays; threshold clue use by
caps band instead.

**D5. Trophy/honours list absent.** P166 individual honours in
supplement (557 players; Messi 190 entries / ~50 distinct, Gerrard 4).
Reconciles with enrichment supplement `awards` count (distinct labels):
554 of 579 overlap, 481 exact-count agreements; 25 old-only players
dropped out of current Wikidata P166 or the P2446 join — flagging, not
patching. Team trophies: no licence-clean bulk source found (below).
Options: (a) ship individual honours only, labelled as such;
(b) derive team trophies = champions list × player's club-season rows
with an apps threshold — modelled, needs a credit rule and a champions
table the repo does not currently ship; (c) paid source. Mason's call.

**D6. Strong foot missing 2,613 (88.1% shipped).** Exhausted in clean
sources (headline 3). Missing-foot split: PL 1,295 of the league rows,
1990s entrants 1,520. Enrichment gapFill adds 4. Do not infer foot from
position side (left-back ≠ left-footed) or Wikidata handedness P552
(hand ≠ foot; also near-empty for footballers).

**D7. Caps are career-to-date with no as-of stamp, and a fresher
source is already downloaded.** dcaribou `players.international_caps`
is unused by the builder: it fills 3,302 pool players with no caps and
is higher than shipped caps for 1,305 of 2,712 players present in both
(dc scrape is fresher for active players: Nicolas Jackson 14→37,
Ismaïla Sarr 64→87) but lower/bogus for 31 (Lewis Holtby 24 vs 3).
Proposed merge rule for Gamer: `caps = max(salimt, dcaribou)` with the
31-style regressions guarded by the max, plus a `generated`/as-of meta
block in the packed file (currently only `v:1`). Same for `ig`
(dcaribou fills 1,315). Clue wording should say "caps to date" for
active players — Claude/Gamer lane. Supplement deliberately does not
dump caps candidates; builder already fetches the file.

**D8. `ig=0` ambiguity.** Builder emits goals only when `0 < g <= caps`,
so a capped scoreless defender looks identical to unknown. Emit `ig:0`
explicitly when source goals is 0 and caps > 0 (question: is salimt
goals 0 ever a scrape-missing? Spot-check before shipping).

**D9. Career truncation and unknown join years.** 1,650 careers trimmed
to last 14 clubs (Guess Who path clues lose early clubs for
journeymen); 3,893 players have a `cy` 0. Options: raise cap to 18–20
(size cost), or keep first club + last 13. First-club year is partly
derivable from season rows/Wikidata P54 start (reference logic already
in repo). Gamer's call; rig invariant `career.length <= 14` must move
with it.

**D10. Enrichment supplement gapFill still unmerged.** Merging it
(pipeline owner's run) lifts pool coverage to: h 96.0%, bp 98.3%,
caps 35.6%, ig 20.2%, foot 88.1% (+4). Its `positions` fills (2,669)
are coarse labels (`goalkeeper` 1,450, `midfielder` 370…) — merging
them into `sp` would pollute the detailed-position string table;
prefer `spFill` from dcaribou `sub_position` (same vocabulary as
shipped `sp`, incl. Goalkeeper) and drop coarse positions, or map
`goalkeeper → Goalkeeper` only.

**D11. Semantics of absence.** `loans` absent = none-or-unknown, `cz`
absent = single citizenship, `ob` absent = no boot deal *or* retired
before records, `pk` absent = pre-value-history. Record these in
`profiles.ts` comments when fields are next touched, so clue code
doesn't treat absence as a fact. (Spec note only; no code here.)

## Source hunt: licence-checked

Accepted (used in supplement):

| Source | Fields | Licence | Notes |
|---|---|---|---|
| dcaribou/transfermarkt-datasets `game_lineups` + `games` + `clubs` | club shirt modal per club | CC0-1.0 repo licence (https://github.com/dcaribou/transfermarkt-datasets) | Already a pipeline source; updates paused, current to 2026-07-06 per its README. Underlying Transfermarkt scrape caveat unchanged from existing pipeline — same decision already flagged for commercial release. |
| dcaribou `players.sub_position` / `international_caps` | spFill; caps delta (spec only) | CC0-1.0 | Already downloaded by builder; columns unused. |
| Wikidata P1618 (team-qualified), P166, join P2446 via QLever | club/national shirt, individual honours | CC0 structured data (https://www.wikidata.org/wiki/Wikidata:Licensing) | No-team P1618 excluded: 4,675 players, ~49% disagree with lineup modal (stale current-club numbers). |
| salimt/football-datasets (existing) | — | **No licence file** (already flagged) | Checked for foot/identity fills: none available. No new salimt-derived data in supplement. |

Rejected:

| Source | Why |
|---|---|
| EA FC / FIFA Kaggle datasets (preferred foot, shirt) | Scraped from SoFIFA/EA; uploader MIT/Apache labels do not clear EA's rights in the underlying database. |
| FBref / Sports Reference | Terms restrict systematic scraping / database creation; no redistribution licence. |
| StatsBomb open data | Bespoke user agreement: non-commercial, no redistribution, logo attribution. Lineup jersey numbers exist but terms don't fit a shipped game chunk. |
| TheSportsDB | Free tier is development-only; app-store publishing needs a paid plan; crowd-edited shirt/foot quality unverified. Paid route exists if Mason wants it. |
| footballcsv `cache.footballsquads` | Repo claims CC0 but underlying footballsquads.co.uk terms are non-commercial with credit, commercial by permission — licence does not clearly clear. |
| openfootball | CC0, but player datasets carry no foot/shirt fields at pool scale (results/squads only). |
| Wikipedia honours sections | CC BY-SA share-alike + infobox parsing; would encumber the data chunk. Wikidata P166 is the CC0 subset. |
| Transfermarkt honours pages (direct scrape) | Terms prohibit automated access; existing pipeline already carries this caveat via dcaribou/salimt — not adding a new direct scrape. |

## Supplement

`docs/data/profiles-delta-supplement-part1.json` +
`part2.json` (2.55 MB total, split under the connector push limit like
the enrichment supplement; rejoin by merging top-level dicts, `meta` in
part 1 — verified exact). Nothing in `client/src` reads it.

| Section | Players | Content |
|---|---:|---|
| `clubShirt` | 16,984 (15,761 pool + 1,223 lower-only) | `{modal:[number,rows,sharePct], byClub:[[club,number,rows,sharePct,firstSeason,lastSeason]]}` |
| `clubShirtWikidata` | 1,958 | `[[teamLabel,number,startYear,endYear]]` team-qualified P1618 |
| `nationalShirtFill` | 17 | unique national number where shipped shirt missing |
| `honours` | 557 (1,426 entries) | `[[label,year\|null]]` P166 individual awards/orders |
| `spFill` | 1,965 (1,600 pool + 365 lower-only) | detailed position incl. 1,176 Goalkeeper |

Spot checks: Messi modal 10 (Barcelona 10 ×390 rows 100%, PSG 30,
Miami 10); Ronaldo 7 everywhere (Sporting 28 via Wikidata); Gerrard
Liverpool 8; Kane Spurs 10 (83%) / Bayern 9; Haaland Dortmund 9 /
Man City 9 (Salzburg/Molde 30). All numbers 1–99, ids inside
pool ∪ lower universe, no URLs.

## Proposed merge spec for the pipeline owner (Gamer)

1. Universe: add `players-lower.json` (+ Greek file post-#24) to
   `game_ids()`; re-check chunk budget.
2. `sp`: fall back to dcaribou `sub_position` (fixes goalkeepers).
3. New packed fields (v2, keep `profiles.ts` FIELDS in step):
   `cs` club-shirt array aligned with `career` (0 = unknown; match
   supplement `byClub` club name to career name, Wikidata team label
   as fallback for pre-2013 stints), `hon` honours as string-table
   indices + years. Single-number `cshirt` modal is the cheaper
   alternative if chunk budget bites.
4. Caps/ig: merge dcaribou `international_caps/goals` with max-rule;
   emit `ig:0` explicitly; add `meta {generated, sources, universe}`
   to packed output.
5. Merge enrichment `gapFill` h/bp/caps/ig/foot; skip coarse
   `positions` (use `spFill` instead); `awards` count superseded by
   `honours` list.
6. Rig additions (`profiles_rig.ts`): cs aligned length = career
   length, numbers 1–99, honours labels non-empty/no URL, GK sp
   present, caps ≥ ig incl. ig=0, spot checks Messi 10/30, Gerrard 8,
   Kane 10/9, Zidane 21/5 (Wikidata path).
7. `DATA-PLAN.md`: correct "club numbers are not in any source".

## Questions

**Gamer (pipeline/design):** (1) `cs` aligned array vs single `cshirt`
modal vs both? (2) Modal threshold ≥3 rows/≥50% share right for a clue,
or stricter (≥5/≥60% = 15,091 pool)? (3) Fold lower-only into profiles
in the same run as Greek, or separate? (4) Honours clue presentation —
individual awards only, labelled how? (5) Career trim raise to 18–20?

**Claude (engines):** (1) GuessWho clue ladder: where do club-shirt
(with club context) and honours clues rank vs existing shirt/caps
clues, and should 90s era packs suppress profile clues given 50.6%
foot / 15.0% shirt coverage? (2) Caps wording "to date" for active
players in clue text? (3) Packed v2 shape — any decoder preference
before Gamer builds it?

**Mason (decisions):** (1) Team trophies: individual honours only,
derived champions×squad model, or paid source? (2) PL-only 1,130:
accept the hole or licence a crosswalk? (3) Foot gap: accept 88.1% or
paid source (TheSportsDB/Sportradar class)? Salimt licence decision
before any commercial release still stands from reconciliation.

## Verification (docs + supplement only, no code touched)

- Coverage recomputed from shipped files on main `1b72328`; pool
  totals match `docs/data/RECONCILIATION.md` exactly (foot 19,387 =
  88.1% etc.), confirming the audit reads the same data.
- Supplement built from downloaded CC0 sources in `/tmp/plgame-cache`
  (pipeline cache dir); split parts rejoin-verified byte-equivalent
  content; schema/range/id-universe assertions passed; spot checks
  above.
- No client code changed, so no typecheck/build/rig run required;
  `git diff` is this doc + two supplement parts only.

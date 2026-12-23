# MLS pack — Major League Soccer across the board

[Muse] 2026-12-22, for Mason: add MLS as a league choice in every mode,
team-select order Leeds → traditional big six → entire Premier League →
Serie A → Bundesliga → MLS → rest of the leagues, each team selectable.

## What shipped in this branch

- `client/src/data/players-mls.json` — lazy chunk, **2,214 players,
  8,153 player-seasons, 1996–2025** (MLS founded 1996), 1.26 MB raw.
  Rows: apps/goals/assists/cards/minutes/clean sheets/position/club,
  3+ appearances, regular season only (MLSP playoffs excluded).
- League code `MLS` in `ALL_LEAGUES`/`EXTRA_LEAGUES`, so it appears in
  Duel setup, Draft Cup `LeaguePicker` and Guess Who chips from the
  shared lists — no per-surface wiring. Manifest entry in
  `league-packs.json` (addon kind, enabled by default, no paywall).
- Values: real Transfermarkt value at 1 Sep from Oct 2004 where sourced;
  earlier/missing are modelled estimates labelled `e` (est. in game),
  MLS multiplier 0.08. 2024 pool median £1.02m, p90 £3.4m, max £25.5m
  (Messi). Spot checks: Messi 2024 19 apps/20 goals/10 assists,
  Beckham 2011 26/2/13, Donovan 2014 31/10/14, Vela 2023 34/9/7.
- Builder: `python3 scripts/build_mls_pack.py` (supplement pattern like
  Greek pack; season rows dropped when the player already has another
  league's row that season — 207 dropped, existing row kept).

## Sources and licences

salimt/football-datasets `player_performances` (MLS1), profiles and
market values — **no licence file**, same unresolved caveat as every
extra league; decision needed before any commercial release (game not
for sale per Mason). dcaribou/transfermarkt-datasets (CC0) valuations
and player identities.

## Known gaps, labelled not papered over

- **Calendar-year seasons**: MLS season key is the calendar year, so a
  1996 row displays under the game's 1996/97 label. Pool depth is thin
  early (1996: 23 players; salimt early rows are a notable subset) and
  grows to 652 by 2025 — valid duel spans start later than 1996, see
  league-options rig output.
- **Minutes**: salimt minutes_played is minutes per goal (fixed in data 2026-12-23, scripts/fix_data_integrity.py)
  (Messi 2024 = 74). Plausible totals kept; plausible averages derived
  as avg × apps; otherwise null.
- **Manager takeover (Long Haul)**: MLS not offered yet — added to the
  league-options rig known-gap list alongside PT/TR/BE/GR. Duel manager
  market borrows big-five managers, as other extra leagues do. MLS
  clubs/managers in career engine is Claude/Gamer lane follow-up.
- **Badge/logo**: no MLS league logo or club crests bundled yet;
  LeagueBadge falls back to a navy disc. Imagery is Gamer's lane —
  MLS logo + club crests queued there. Club names cleaned of FC/CF
  suffixes (Inter Miami, Los Angeles), matching existing convention.
- Daily Duel league sets (PR #51 bundle) do not deal MLS yet.

## Team-select order (Mason, 2026-12-22)

Leeds (pack zero) → big six (Man Utd, Liverpool, Arsenal in PR #56;
Chelsea, Man City, Spurs in this branch — big six complete) → entire
Premier League → Serie A → Bundesliga → MLS teams → rest of leagues.
Each team selectable in all modes once its pack is wired; data packs
land ahead of UI wiring, generic model in docs/TEAM-PACKS.md.

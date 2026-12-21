# Other modes fun audit — Muse lane (2026-12-21)

Mason: improve the other game modes too, no double-jobbing. Claude owns
engines, Gamer owns design/UI overhaul + balance/QA, Muse owns content,
testing and assigned UX. Items below are small, high-value, and flagged by
owner so nobody duplicates work.

## Duel (Classic / One-a-Season)
- **Fun now:** sealed cards, metric variety, extra clues, reveal payoff.
- **Muse next:** daily challenge share card text (seed, score, best pick,
  biggest flop) copy-ready for socials; full-time "story of the game" lines
  generated from P/L swings; value sparkline already on muse/data-visuals.
- **Claude ask:** daily seed determinism guarantee + share-link state;
  manager wage/bonus rebalance hook (fair strategies show negative manager
  P/L in rigs).
- **Gamer ask:** cheap-and-young meta sweep; onboarding copy.

## Draft Cup
- **Fun now:** cup run, same-cup-by-link (PR #6), Daily Cup.
- **Muse next:** cup-run narrative lines (giant-killing, final heartbreak)
  generated from results; do not restyle Cup challenge card until #6 merges
  (Claude request).
- **Claude ask:** none beyond #6 merge; event hooks for narrative lines.
- **Gamer ask:** mobile QA on cup bracket at 390px.

## Guess Who / Who Am I?
- **Fun now:** clue ladder, career path, daily, two players (merged main).
- **Muse next:** lower-league notable pool supplement (451 players in
  muse/data-reconciled supplement) once Gamer integrates; clue wording audit
  for height/foot/caps bands.
- **Claude ask:** naming consistency Who Am I? vs Guess Who (Issue #8).
- **Gamer ask:** difficulty balance by era/league.

## Manager complexity slice 2 (this branch)
Board archetypes (patient, trigger-happy, ambitious, frugal, interfering,
local-hero) with patience/ambition/spending/interference/sack-line, weekly
board actions with small confidence drift, press conferences with
consequences, promises logged and judged, news-cycle articles (transfer
sagas escalating weekly, manager pressure, title race, relegation dogfight,
wonderkid hype, injury crisis). Additive save state on Career.hub.
Engine hooks for Claude: sack threshold by archetype sackLine, signing
promise judging from transfer log, board interference team-selection events.

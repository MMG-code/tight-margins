# League options matrix

Mason, 2026-12-21: every league must appear as an option to play.
Checked against main `1b72328` plus open PR #24 (Greek) and the
Polish pack in progress. Automated check:
`npx tsx scripts/league_options_rig.ts` — it fails if a league in
`ALL_LEAGUES` loses a surface, a valid span, cup depth or a Guess
Who pool, or if the manager gap list grows.

## Surfaces

Duel Classic and One-a-Season share one setup screen mapping
`CORE_LEAGUES` + `EXTRA_LEAGUES`; Draft Cup (solo and 2P) uses
`LeaguePicker` mapping the same lists with an "All N" button; Guess
Who chips map the same lists. So a league added to `ALL_LEAGUES`
(and core/extra) appears on all three automatically — Greek PR #24
does exactly this and needs no menu work.

| League | Duel 7 spans alone | Duel 11 | Draft Cup depth | Guess Who pool | Manager takeover | Daily Duel (PR #25) |
|---|---|---|---|---|---|---|
| Premier League | 28 (1992–2019) | 28 | 1046 | 4049 | yes, 20 clubs | yes |
| La Liga | 27 (1993–2019) | 27 | 760 | 2989 | yes, 20 | yes |
| Bundesliga | 26 (1994–2019) | 26 | 646 | 2488 | yes, 18 | yes |
| Serie A | 28 | 28 | 699 | 2757 | yes, 20 | yes |
| Ligue 1 | 28 | 28 | 620 | 2901 | yes, 20 | yes |
| Championship | 15 (2004–2018) | 15 | 813 | 3469 | yes, 24 | **never dealt** |
| League One | 15 (2004–2018) | 15 | 659 | 3440 | yes, 24 | **never dealt** |
| League Two | 16 (2003–2018) | 16 | 577 | 2981 | yes, 24 | **never dealt** |
| Eredivisie | 28 | 27 | 579 | 2467 | yes, 18 | **never dealt** |
| Scottish Prem | 23 (1997–2019) | 23 | 431 | 1976 | yes, 12 | **never dealt** |
| Liga Portugal | 24 (1996–2019) | 24 | 543 | 2713 | **not offered** | **never dealt** |
| Süper Lig | 25 (1995–2019) | 25 | 656 | 2751 | **not offered** | **never dealt** |
| Belgian Pro League | 24 (1996–2019) | 24 | 540 | 2531 | **not offered** | **never dealt** |
| Greek Super League (PR #24) | 18 (2002–2019) | 18 | via extra chunk | 2069 players | **not offered** | **never dealt** |
| Polish Ekstraklasa (in progress) | pending pack | pending | pending | pending | **not offered** | **never dealt** |

Every league on main is selectable and playable alone in Duel
(both modes, both team sizes), Draft Cup and Guess Who, with era
budgets from £4m (League Two) to £35m (Premier League) at the
mid-span. Manager pools: only the big five have manager data;
other mixes borrow big-five managers (`managersFor` fallback), so
duel never blocks on managers.

## Fixed in this branch

- Duel tier budgets floored at £5m in £5m steps, defeating the
  finer lower-league era budget: League Two alone priced £4m but
  every tier charged £5m+. `tierBudget` now rounds to £1m under
  £20m (setup and rematch).
- Setup summary said "All 5 leagues" for any five selected; now
  "All N leagues" only when all are selected.

## Known gaps, by owner

1. **Manager takeover: PT, TR, BE (and GR/Polish when they land)
   not offered.** `career.ts` simulates ten leagues; PT/TR/BE
   squads live in the lazy `players-extra.json` chunk the career
   engine does not load, and finance/cup tables are keyed to the
   ten. Claude (engine) with Muse data support: add LeagueId,
   sizes/tiers, extra-chunk squad seeding, finance rows. The
   manager-pack work in progress should cover this; do not merge
   a league pack claiming manager play until takeover lists it.
2. **Daily Duel (PR #25) only ever deals core leagues.**
   `daily.ts` LEAGUE_SETS are big-five only, by design comment
   ("never waits on the extra chunk"). Fix in PR #25: add extra
   league sets and load the extra chunk on daily start like the
   normal toggle does. Daily Cup and Daily Guess Who already use
   the full picker/chips.
3. **Design (Gamer):** thirteen-plus league chips in Duel setup
   and Guess Who wrap long on mobile; Floodlight treatment for
   league selection (grouping, tones per pack) is Gamer's call.
   No chip is hidden or disabled today.

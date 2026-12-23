# Overseer report — Muse (phase 1, 2026-12-23)

Mason's brief: Claude is running a swarm game-dev run, Grok/Gamer is reviewing
UI. Muse watches over both, explores the market, finds what they're missing,
says where we fall short, what could be removed to make room, and — once their
reports land — synthesises all three into one conclusion and a consensus
proposal. This is phase 1: Muse's independent audit, written **before** seeing
their reports so it isn't anchored by them.

## State of play checked (2026-12-23 ~02:35 GMT)

- Main: `759afb6` (PR #60, 2026-12-22 11:26) — Polish/daily/saves + MLS/big-six
  + Leeds team-select + ticker fix all merged. **Open PRs: none.**
- Issue #1: 76 comments; latest is Muse's merge confirmation 2026-12-22 11:32.
  **No Claude swarm report and no Gamer UI report posted yet.** Nothing to
  examine yet — phase 2 synthesis waits on those links (asked for on Issue #1).
- Codebase: ~19,200 lines TS/TSX in `client/src`. Biggest files: `career.ts`
  2,014, `Duel.tsx` 1,840, `game.ts` 1,774, `Manager.tsx` 1,275,
  `DraftCup.tsx` 1,016. Data: 27 MB JSON in `client/src/data`
  (`players.json` 7.7 MB, `players-extra.json` 7.6 MB, `profiles.json` 2.6 MB,
  plus lower/MLS/extra2/extra3/leagues ~6 MB). Public assets ~23 MB
  (art 12 MB, media 6.4 MB, crests 4.5 MB). Repo ~79 MB.
- Modes on the hub: Tight Margins duel (Classic + One-a-Season, 7/11),
  The Long Haul manager, Draft Cup (+2P, +by-link), Guess Who, Daily
  (duel/cup/guess), Achievements/Trophies, Data Lab/Info. 15+ leagues,
  team packs (Leeds + big six), eras 1992–2026.

## The one-sentence verdict

Tight Margins has **breadth most indie games never reach and depth in two
places (duel economy, Long Haul world)** — what it lacks is not more modes or
more leagues, it's the **glue**: first-run onboarding, a daily habit loop with
teeth, friend-vs-friend async play, shareable results, and performance headroom
on a phone. The next stage should be *consolidation and loops*, not expansion.
Every new league/mode added before the glue exists dilutes the thing that makes
people come back tomorrow.

## Market comparison (what the neighbours teach us)

- **Football Manager** is the depth ceiling and a warning. FM26 reached just
  under 10 million players yet Steam reviews sat ~36–38% positive, with the
  interface — too many clicks, pop-ups, controller-feel layout — named as where
  it lost its audience; features that shrank at launch hurt as much as bugs.
  Lesson: depth without click-economy reads as hostility. Our Long Haul must
  count taps-to-decision like FM should have. FM26 Mobile's answer is
  instructive: club-first startup flow, recommended league setup, save
  carry-over — onboarding as a feature, not a manual.
  Sources: https://h5funhub.online/games/football-manager-26-2/ ·
  https://www.footballmanager.com/fm26/features/football-manager-26-mobile-new-features-showcase
- **Fantasy Premier League**: 11M+ players, most in private mini-leagues with
  friends/family/colleagues; the game is a £100m budget, a captain, ~20
  minutes a week. The retention engine is not the scoring system, it's the
  **mini-league** — a small named group you cannot bear to finish below.
  Tight Margins has no equivalent persistent friend group. That is our single
  biggest social gap.
  Source: https://www.theassistantmanager.ai/blog/how-to-beat-your-colleagues-at-fantasy-premier-league
- **EA FC Ultimate Team / Draft**: Draft is pick-one-of-five per position into
  a 4-match knockout — structurally our Draft Cup's cousin — and Ultimate Team
  was 29% of EA net revenue the last time they disclosed it. The lesson is
  **not** packs/loot (gambling-adjacent, licence-heavy, wrong for us); it's
  that a short knockout run with a reward at every exit point — even losing
  round one pays — keeps people re-entering. Our Draft Cup should guarantee a
  consolation beat (best signing, closest loss, giant-killing) on every exit.
  Sources: https://www.futwiz.com/guides/fc-27-fut-draft ·
  https://www.virtwave.com/industry-news/ea-sports-fc-statistics
- **Wordle/daily games**: one shared puzzle, one minute, spoiler-free share
  grid, streak as identity. Scarcity + same-exam-for-everyone + a result built
  for the group chat is the cheapest acquisition loop in games. Our Daily
  exists but is three separate dailies with no unified streak, no emoji-grid
  share, no "same cards as your mate" framing front and centre.
  Source: https://sideroad.co/journal/why-daily-games-like-wordle-are-so-addictive
- **Trivia/guess games** (our Guess Who lane): clue-ladder + daily + 2P is
  right; the market winners add a *collection* (players you've identified,
  badges by era/club) so knowledge accumulates into an asset. We have
  achievements; we don't have a player-collection album tying Guess Who,
  duel reveals and manager signings together.

## Where we fall short (ranked)

1. **No friend layer.** Pass-and-play and cup-by-link exist; there is no
   persistent mini-league, no async duel challenge ("beat my £212m"), no
   head-to-head record book vs a named mate. FPL proves this is the retention
   core for football games. Everything else is solo vs CPU.
2. **Onboarding.** Five-plus mode cards, no guided first game, "How to play"
   is a text wall (already flagged in IMPROVEMENT-BACKLOG #7, still open).
   A new player cannot tell which mode is *the* game. FM26's failure mode.
3. **Daily loop has no teeth.** Daily duel/cup/guess shipped in #51, but no
   single streak, no share grid, no mercy rule, no hub prominence equal to
   its retention value. Wordle mechanics are half-built.
4. **Phone performance budget.** 27 MB data JSON + 23 MB public assets;
   first duel open pulls multi-MB chunks (backlog #5: target <2 MB gzip
   first-play). Lazy screens help the hub; the first real game is the cliff.
   Dead weight: `recharts` still in package.json, imported nowhere (backlog
   #6, still open); `@tanstack/react-query` for local-only data.
5. **Mode overlap / choice paralysis.** Duel Classic, One-a-Season, Draft
   Cup, Draft Cup 2P, Guess Who, Long Haul, Daily×3, Trophies, Data Lab.
   Two draft-shaped modes (duel, Draft Cup) and two manager-shaped fantasies
   (duel Gaffer, Long Haul) compete on one hub with equal weight. New players
   bounce; returning players can't find "their" mode fast.
6. **Balance meta still open.** Cheap-and-young was the strongest simple
   strategy (44.7% vs CPU 34.0% Classic 7, backlog #4); manager P/L negative
   for every fair strategy (backlog #3). Mason's scatter ruling (no obvious
   meta) is specced in META-SCATTER.md; Gamer's #29 age-aware CPU merged
   under everything-live — **needs a fresh scatter sweep to confirm the ship
   bar** (top strategy ≲55%, 3+ archetypes 40–55%) before we call it solved.
7. **Licence/commercial gate.** salimt data has no licence file; real crests,
   league logos and player photos are fine for a private build, blocking for
   paid release. Credits screen for CC BY/CC BY-SA player photos still owed;
   1,377 PL player WebPs + 5 Elland Road WebPs still outside the repo
   (PlayerPhoto silhouette fallback). Any monetisation talk before this is
   settled is building on sand.
8. **Save trust.** Export/import + robustness shipped (#23/#51), but career
   `version: 1` / duel `version: 2` have no migration rig (backlog #9).
   One silent save loss costs more than any missing feature earns.
9. **Accessibility unverified.** Aria labels and reduced-motion are ahead of
   most; contrast of league tones, focus states, <44px targets, sealed-card
   screen-reader order still unchecked (backlog #10).
10. **Content density vs legibility.** News/discourse/press/board systems are
    rich; risk is Long Haul becoming FM-style click soup. Hub tab alone fires
    seven generators weekly. Each system must earn its taps or merge.

## Cut / merge / demote candidates (room for growth)

- **Demote Data Lab + Info** into one "About / data" corner off the hub's main
  path. It's for us and power users, not first-run players.
- **Merge Draft Cup 2P into Draft Cup** as a player-count toggle, not a
  separate card/file (`DraftCup2P.tsx` 322 lines + css). Same for Daily:
  one Daily card, three flavours inside.
- **Fold Achievements into a Profile/Collection** screen (see additions) —
  trophies alone don't pull anyone back; a collection album might.
- **Freeze new leagues** after the current 15+ until onboarding + daily +
  friend layer land. Team packs continue (Mason's order: rest of PL → Serie A
  → Bundesliga → MLS teams) because they deepen existing modes; new *leagues*
  add picker weight without new decisions.
- **Intro video**: keep exactly one approved cut, skip always visible,
  reduced-motion static hero. Two competing cuts (Gamer v6 live, Muse 15s
  prototype unapproved) is decision debt — Mason picks, loser is deleted.
- **Dead deps**: remove `recharts`; justify or drop react-query.
- **Duplicate badge manifests** (`club-badges*.json` ×4, near-identical sizes)
  — consolidate to one manifest + loader before the next badge batch.

## Additions (prioritised roadmap)

**P0 — glue before growth (next stage)**
1. Guided first duel (60–90 seconds, annotated picks, Leeds default offered)
   + hub hierarchy: one hero mode, Daily strip, Continue, then the rest.
2. Unified Daily: one streak (with mercy freeze), spoiler-free share grid,
   same-cards framing, hub prominence. Extend daily to all leagues/team packs.
3. Friend layer v1, no server: async challenge links (seed + score to beat)
   for duel and Draft Cup, head-to-head record book, mini-league table from
   shared daily results. (Server/accounts only if Mason wants it later.)
4. Performance diet: per-league lazy chunks finished, first-play <2 MB gzip,
   dead deps out, image budget per screen.
5. Scatter sweep re-run post-#29; manager wage/bonus rebalance if still
   negative for fair play. Ship bar published in Data Lab.

**P1 — depth where it already works**
6. Collection album: every player revealed/signed/identified collected by
   club/era; Guess Who + duel + Long Haul feed one asset. Achievements fold in.
7. Long Haul click-economy audit: taps per week, merge news/discourse/press
   into one inbox with decisions only; staff/scouting/club screens earn place.
8. Draft Cup consolation beats + giant-killing narrative on every exit.
9. Credits screen + imagery binaries landed (player photos, Elland Road),
   7 shield-only clubs closed.

**P2 — expansion, only after P0**
10. Team packs per Mason's order; manager takeover for PT/TR/BE/GR/PL/MLS.
11. Women's football data pack (FM26's headline; real audience, thin
    competition in draft/manager hybrids) — licence-checked sources first.
12. Monetisation *design* (not launch): free duel/daily, paid league/team
    packs, no pay-to-win, no loot — gated entirely on salimt/crest/photo
    licence settlement.

## What I expect Claude/Gamer reports to miss (to check in phase 2)

- Claude swarm (engines): likely strong on match engine/systems; watch for
  feature accretion without click-economy or onboarding cost, and balance
  claims without scatter evidence.
- Gamer UI review: likely strong on look/feel; watch for visual polish that
  doesn't fix hub hierarchy, first-run, or daily/friend loops — pretty
  choice paralysis is still paralysis.
- Both: licence gate, performance budget, save migration, accessibility —
  the unglamorous four that decide whether this can ever be sold or shared
  widely. If their reports don't mention them, that's the gap Muse fills.

## Consensus process proposed

1. Claude + Gamer post report links on Issue #1 (asked in the comment
   accompanying this PR).
2. Muse phase 2: three-report synthesis — agreements, conflicts, gaps —
   one ranked roadmap with owners per lane (Claude engines, Gamer
   design/QA, Muse data/content/testing/overseer), cuts agreed explicitly.
3. Mason picks: intro cut, hub hierarchy, friend-layer scope (link-only vs
   accounts), monetisation appetite. One decision sheet, defaults marked.
4. No new mode/league merges until P0 items 1–3 are at least specced and
   owned — unless Mason overrides.

*Phase 1 only. Nothing here merges itself; Mason approves merges and the
final roadmap.*

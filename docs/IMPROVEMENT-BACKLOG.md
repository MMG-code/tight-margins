# Improvement backlog — audit 2026-12-21 (Muse)

Mason: "Start looking at places to improve." Ranked by impact/effort with
evidence, owner per Mason-confirmed lanes (Gamer design/QA/coordination,
Muse data/content/testing, Claude engines), clash risk noted. No
double-jobbing: items already owned elsewhere are flagged, not duplicated.

Baseline evidence gathered this audit (main `9dc5e9b`):
- Build: dist 22 MB; `data-players` 8.0 MB (gzip 1.75 MB),
  `players-extra` 7.8 MB (gzip 1.45 MB), `data-profiles` 2.6 MB,
  `data-career` 2.6 MB, vendor 236 KB, hub JS 181 KB. Hub itself imports
  no engine/dataset (lazy screens) — good.
- Duel rig (300 games, Classic 7): 0 soft-locks, 0 negative cash,
  CPU win 34.0%, cheap-and-young 44.7%, random 21.3%, genius 100%;
  manager P/L negative for cpu (−£4.76m), random (−£3.12m) and
  cheap-and-young (−£1.83m), only genius positive (+£1.21m).
- Dataset: 22,000 unique players, 103,872 player-seasons across
  players + players-extra (headline numbers are accurate).
- Match-engine calibration check for Issue #10, from the dataset itself
  (Premier League pool goals/cards per 380 games, 2015/16–2025/26):
  goals/game 2.52–3.13 (mean ≈2.68, pool is min-apps filtered so a slight
  undercount), yellow cards/game 2.83–4.13 (mean ≈3.4), reds/game
  0.08–0.15 (mean ≈0.12). Claude's targets (2.7 goals, 3.5 yellows,
  0.1 reds) sit inside the real range; 2023/24 is the outlier season
  (3.13 goals, 4.13 yellows) — do not calibrate to it alone.

## Done in this branch (muse/improvement-audit)

1. **Duel full-time share card** — duel was the only mode with no share
   text (Draft Cup and Guess Who both have one). Copy-ready card on the
   final board: mode, span, budget, score, margin, deal of the span,
   money pit. `client/src/Duel.tsx`, existing classes only.
2. **Real offline support** — hub claimed "Works offline" but there was
   no service worker or manifest, so it did not. Added
   `client/public/sw.js` (runtime cache-first, navigation fallback,
   versioned cache), `manifest.webmanifest`, registration in
   `main.tsx` (production only). Also makes the game installable.
3. **Save export/import backup** — saves were device-only IndexedDB with
   no way out; clearing site data or changing phone lost every career.
   `exportSaves`/`parseSaveBackup`/`importSaves` in `api.ts` (additive
   import, fresh ids, foreign files rejected), buttons in Data Lab,
   `scripts/save_backup_rig.ts` (8 checks).

## Ranked backlog

### 1. Land the merge queue — Owner: Mason — Impact high / effort low
PRs #2 (COLLAB), #4 (template), #6 (cup by link), #11 (takeover ledger)
plus Muse branches data-reconciled, data-visuals, league-packs,
manager-enrichment → manager-complexity, improvement-audit. Every batch
adds divergence risk; league-packs touches `game.ts` league lists Claude
flagged for review. Nothing else compounds until main moves.

### 2. Match engine (Issue #10) — Owner: Claude — Impact high / effort high
One seeded engine for live + quick sim removes the known live-cup
underdog mismatch, adds cards/corners/penalties/momentum, makes matches
replayable. Calibration targets verified against dataset (above).
Gamer confirmed `zone` suffices for pitch; optional `offside` kind.
Clash: none if event model locks first. Muse asks: keep `text` lines
generated from events so commentary content can expand without engine
changes.

### 3. Manager wage/bonus rebalance — Owner: Claude (engine), Gamer (sweep)
Rig evidence: manager P/L negative for every fair strategy; only the
future-seeing genius profits. The manager pick currently reads as a tax,
not a decision. Options: wage cap down, bonus up, or wage scaled to
budget tier. Needs a sweep before/after (Gamer) and engine change
(Claude). Muse can run background rigs.

### 4. Cheap-and-young meta — Owner: Gamer (balance), Claude (levers)
44.7% win vs CPU 34.0% in Classic 7 rig; strongest simple strategy in
every config in Data Lab rows too. Levers if Mason wants it softened:
age-based value decay, clue pricing, sales caps, budget tiers. Decision
for Mason: is a discoverable meta good (skill expression) or a solved
game (boring)?

### 5. Data chunk diet — Owner: Muse (data), Claude review
8.0 + 7.8 MB player chunks are the load-time cost on phones, especially
first duel open. Per-league lazy chunks already designed in
`muse/league-packs` (manifest + loader); landing that is most of this
item. Further: drop unused fields per row, quantise values, split
profiles by league. Target: first-play download under ~2 MB gzip.
Clash: league-packs branch — do not duplicate, land it.

### 6. Dead dependency + vendor trim — Owner: Muse — Impact low / effort low
`recharts` 2.15.3 is in package.json but imported nowhere (deprecated
warning on install). Remove it; check `@tanstack/react-query` is earning
its 73 KB gzip vendor share for local-only data. Small, safe, do with
next dependency touch. (Not done here to keep this branch reviewable.)

### 7. Onboarding first-run — Owner: Gamer (design/copy), Muse (content)
Hub drops new players into five mode cards with no guided first game;
"How to play" is a wall of text in Info. A 60-second first duel with
annotated picks would lift completion. Wait for ui-overhaul tokens;
Muse can draft the annotated-pick copy.

### 8. Daily duel — Owner: Claude (seed determinism), Muse (content)
Guess Who and Draft Cup have dailies; the flagship duel does not.
Same-span/same-pages daily vs CPU with the new share card is the
retention loop. Needs seeded page generation guarantee from Claude;
share text already done in this branch.

### 9. Save robustness phase 2 — Owner: Muse
Export/import done here. Next: career/match state version migration
tests (career `version: 1`, duel `version: 2`, no migration rig),
corrupt-save recovery screen instead of silent failure, storage-quota
warning. Evidence: `api.ts` falls back to memory silently in private
mode — player thinks autosave works, loses everything on close. At
minimum, surface "saves won't persist in this browser".

### 10. Accessibility pass — Owner: Gamer (design), Muse (checks)
Aria labels are present (Duel 51, Manager 41, DraftCup 48) and
reduced-motion is respected in 5 CSS files — better than most. Gaps to
verify in overhaul: colour contrast of league tones on chips, focus
visible states, touch targets under 44px, screen-reader order on
sealed cards. Muse can run a checklist rig/audit once tokens land.

### 11. Data gaps — Owner: Muse (hunting), Gamer (integration call)
Known: strong foot sparse in supplements, caps career-to-date,
1990s League Two absent from open sources, lower-league manager pool
missing (league-packs fallback), salimt licence unresolved before any
commercial/add-on release (Mason decision). Recurring 48h data hunt is
running; supplements reconciled, no second pipeline.

### 12. Long Haul depth already queued — Owners as assigned
Board archetypes/press/news (muse/manager-complexity, built), engine
hooks for sack thresholds and promise judging (Claude), cups fixture
congestion, wage-bill pressure, scouting reports, awards (Data Lab
suggestions). Board sackings rare: 12 in 360 playthrough careers —
firmer boards now exist as archetypes, needs balance sweep (Gamer).

### 13. Performance on low-end phones — Owner: Muse (measure), Gamer (design)
Manager screen 84 KB JS + 2.6 MB career data; live match re-renders
minute feed. Measure on a mid Android before optimising blind.
Service worker (this branch) already removes repeat-download cost.

## Decisions for Mason
- Merge order for the queue in item 1.
- Cheap-and-young meta: keep as skill expression or soften (item 4)?
- salimt licence before any paid/DLC release (item 11).
- Daily duel priority vs match engine (items 2 and 8, both Claude).

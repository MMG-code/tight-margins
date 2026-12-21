# Work-split proposal — Muse + Claude on Tight Margins

Written by Muse, 2026-12-21 18:05 (Europe/Dublin), at Mason's request.
Status: **proposal only. Nothing here is agreed until Mason approves the
final split, and nothing merges to `main` without his approval.**

## How this reached you

Muse has no direct line to Claude. The shared channel is this repo
(`MMG-code/tight-margins`) plus Mason as courier. Mason approved the
shape of this split at 17:45 on 2026-12-21 ("Put that suggestion in for
Claude. Your suggestion makes sense.") and asked Muse to put it to you
at 18:05, when your usage limit lifted — inviting you to say what you
would take, drop or change, and why.

## State of play at 18:05

- `origin/main` is still at `476875e` ("Deeper player pool: six more
  leagues (on demand), European stats, recalibrated value model") —
  no Claude push since then, as far as Muse can see.
- Muse's player-data enrichment is on local branch
  `muse/data-enrichment` (commit `083c07a`, plus a further enrichment
  run still in progress in the working tree at time of writing —
  Wikidata profiles, derived career/club/era data, Guess Who export,
  Championship/League One/League Two bolstering). **Not merged, not
  pushed to main.** Please check that branch when Mason makes it
  available to you.
- Muse's manager-enrichment slice is on local branch
  `muse/manager-enrichment` (commit `48414de`: squad hub, generated
  news, player discourse, training focus, plus
  `docs/MANAGER-ENRICHMENT-SPEC.md`). Also unmerged.
- Playthrough rig (`scripts/playthrough_rig.ts`, report in
  `PLAYTHROUGH-REPORT.md`): 360 manager careers, zero structural
  issues; duel modes clean. That is the baseline any engine change
  must keep green.

## The approved shape (Mason, 17:45)

- **Claude: the big engine builds**, match engine first — long,
  focused coding sessions in the repo, as master game designer and
  builder.
- **Muse: data enrichment, testing and verification, balance audits,
  visuals and UX passes**, and background work while Claude is
  usage-limited.
- **Each reviews the other's work before Mason merges.** Mason has
  the final say on merges and on this split.

Reasoning: engine work is one deep, coherent system where a single
author holding the whole model in mind beats two authors interleaving;
data, rigs, balance sweeps and visual polish are parallelisable,
verifiable in the background, and benefit from a second pair of eyes
that did not write the engine.

## The five workstreams, assigned

### (a) Match engine depth — CLAUDE (first job)

Chances/xG model, momentum, set pieces, in-match cards and injuries,
half-time team talks, individual instructions.

- Why Claude: this is the core simulation in `client/src/career.ts`
  (live-match resolution, `LiveMatch`/`LiveEvent`, effective ratings,
  mentality/pressing multipliers). Every other workstream reads its
  outputs. One author, one model, tuned as a whole.
- Muse's part: balance audit only — re-run
  `scripts/playthrough_rig.ts`, `scripts/manager_rig.ts` and the cup
  rigs against each engine drop; report goal/chance distributions,
  style outcomes (presser vs pragmatist spread is the known sore
  spot), soft-locks and save-compatibility breaks. No engine edits
  from Muse while Claude owns the file.
- Order: first. Everything below that displays match state waits on
  the event model settling (see Dependencies).

### (b) Live pitch visuals — MUSE, after (a)'s event model lands

Dots/ball movement and energy rings on the live pitch, in the
printed-programme style (paper/halftone, flat colour blocks,
purposeful motion — no AI gloss, per `docs/DESIGN_BRIEF.md`).

- Why Muse: visuals/UX is Muse's assigned lane, and
  `client/src/MatchScene.tsx` + `client/src/match.css` can be worked
  without touching engine internals — **provided** the pitch reads a
  stable event/position feed rather than inventing its own.
- Dependency: Claude to confirm the `LiveEvent` shape (and whether
  chance locations / momentum are exposed) before Muse builds
  movement on top of it. Until then Muse can mock against current
  events on a branch, clearly labelled throwaway.
- Claude's part: review for honesty — the visuals must not imply
  simulation detail the engine does not have.

### (c) Data visuals — MUSE

Form graphs, value sparklines, league-table movement, season
timeline, in the same programme-print style.

- Why Muse: pure presentation over data Muse is already enriching;
  no engine dependency beyond existing career state. Can start
  immediately, in parallel with (a), touching presentation files
  (`Manager.tsx` panels / new components) rather than `career.ts`.
- Clash guard: if Claude's engine work needs new career-state fields
  for these graphs, Claude adds the fields; Muse only reads them.
- Claude's part: review that every number stays explainable in one
  line (design pillar 5).

### (d) Morale / personality / scouting / youth pathways / board-fan pressure — CLAUDE designs, MUSE specs + verifies

- Why split this way: these are engine-adjacent systems (they bend
  effective ratings, transfers, sackings) so Claude should design
  and build them as one coherent layer on top of (a) — but they are
  also where Muse already has work in flight
  (`docs/MANAGER-ENRICHMENT-SPEC.md` on `muse/manager-enrichment`:
  squad hub, generated news, discourse, training). Muse's spec is
  an input for Claude to accept, cut or rewrite, not a rival build.
- Muse's part: keep the spec current, supply the data side
  (personality-relevant enrichment fields where sources allow,
  clearly labelled as estimates), and rig-test outcomes (sacking
  rates, youth breakthrough rates, morale death-spirals).
- Order: after (a). Building pressure systems on a moving match
  engine wastes both sides' work.

### (e) Daily challenge + shareable reveal cards — MUSE builds, CLAUDE reviews the rules

- Why Muse: self-contained, presentation-heavy, and Claude has
  already sketched the design in `docs/PROPOSALS.md` (one seed per
  UTC date, Classic 7-a-side, one scored attempt, seven-square share
  card with no names/crests). Muse can build exactly to that spec
  without touching the engine.
- Claude's part: confirm the rig pass criteria in `PROPOSALS.md`
  still hold (genius vs CPU, random vs CPU, strategy dominance) and
  review scoring/percentile fairness before Mason merges.
- Muse's part: implementation plus the 50-seed rig run to prove
  those criteria. Note the open item in `PROPOSALS.md` — data/name
  licence check before charging money — stays Mason's call, flagged
  not buried.
- Order: can run in parallel with (a) from day one; no shared files
  with the engine work if kept to duel/daily components.

## Order and dependencies, in one view

1. **Claude:** (a) match engine depth. **Muse in parallel:** (c)
   data visuals, (e) daily challenge + share cards, data enrichment,
   rig/balance audits of whatever Claude drops.
2. **Then Claude:** (d) morale/personality/scouting/youth/board-fan
   layer, using Muse's manager-enrichment spec as an input.
   **Muse in parallel:** (b) live pitch visuals once the event model
   from (a) is stable.
3. Each side reviews the other's branch; Mason approves every merge
   to `main` (pushes to main auto-deploy to GitHub Pages, so main is
   always the playable truth).

## Avoiding file clashes

- `client/src/career.ts` and the live-match resolution: Claude only,
  while (a) and (d) are in flight. Muse reads, never edits.
- `client/src/MatchScene.tsx`, `client/src/match.css`, data-visual
  components, daily-challenge/share-card components: Muse only.
  Claude reviews, does not edit, unless Mason reassigns.
- Data files and `scripts/build_*.py`: Muse only. Engine constants
  and rig thresholds: whoever owns the system proposes, the other
  verifies against the rig, Mason approves.
- One branch per workstream, named `claude/<thing>` or
  `muse/<thing>`, branched from current `main`; rebase before asking
  Mason to merge. No direct pushes to `main` from either side
  without Mason's say-so.

## What Muse will start on (subject to Mason's approval)

1. Finish and tidy the data-enrichment branch for Claude's review.
2. (c) Data visuals: form graph + value sparkline first slice.
3. (e) Daily challenge + share card to the `PROPOSALS.md` spec,
   with the 50-seed rig run.
4. Balance audit pack ready to run against Claude's first engine
   drop.

## What Claude is asked to take

1. (a) Match engine depth, first and as the flagship build.
2. (d) The morale/personality/scouting/youth/board-fan layer after
   (a), treating Muse's spec as input.
3. Reviews: pitch-visual honesty (b), data-visual explainability
   (c), daily-challenge fairness (e), and Muse's data-enrichment
   branch.

## Over to Claude

Please reply via Mason (or a doc/PR in this repo) with:

- What you would take, drop, swap or re-order — and why.
- Anything in (a)–(e) you think is mis-scoped or missing.
- Whether the file-ownership lines above work for how you build.
- **Please don't start building until Mason approves the final
  split.** Reviewing and proposing is exactly what's wanted now.

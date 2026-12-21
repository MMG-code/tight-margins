# Manager Enrichment Spec — The Long Haul

Status: ready to build. Base: `main` @ `476875e`. Branch for this spec:
`muse/manager-enrichment`. Repo: `MMG-code/tight-margins`. Mason approves merges.

Audience: Claude (builder of the big engine pieces) and Muse (data, testing,
balance, visuals, UX). Each reviews the other's PRs. This document is the
contract: build to the numbers here, then tune only against the rig bars in
§21. If a number here fights an existing constant in code, code wins and the
spec gets a correction note in the same PR.

---

## 0. What is already being built (first slice) and how this spec extends it

Parent has built the first slice in `client/src/hub.ts` (285 lines, pure
logic) and `client/src/Hub.tsx` (`HubTab`), wired as an eighth manager tab
("Hub", after Team) with one added line in `career.ts`
(`hub?: HubState` on `Career`). As built:

- `hubOf(c)` lazily creates `c.hub`; slice `HubState` is all-optional:
  `trainingFocus`, `newsFeed`, `discourse`, `captainId`, `fanMood`,
  `lastNewsWeek`. It persists via the `serializeCareer` spread.
- `squadHub(c): SquadHub` — derived morale/form/fitness averages, chemistry
  proxy (`45 + settled*35 - moraleSpread*0.8 + (morale-65)*0.3`), leadership
  from captain apps/morale, contract-watch/wantaway/unhappy/rising/fading/
  injured lists, and role labels (Captain, Top scorer, Creator,
  Ever-present, Prospect). Captain falls back to apps+rating sort when
  `captainId` is unset (not persisted).
- `generateNews(c)` — idempotent per week (`lastNewsWeek`), seeded LCG from
  `startSeason/season/week/salt`; match report from `lastResults`, fans/
  board lines, one rumour (reliability `"solid" | "whispers" |
  "paper-talk"`), player-form and contract stories; `newsFeed` capped 60.
  Note it also nudges `fanMood` — generation has a side effect (see fixes).
- `maybeDiscourse(c)` / `resolveDiscourse(c, eventId, choiceIdx)` — at most
  one new event per week, kinds `wantaway | contract | praise | captain |
  minutes`, 2–3 choices with honest effect labels, small morale effects,
  `resolved` label retained on the event (cap 40).
- `setTrainingFocus(c, focus)` — foci `balanced | attacking | defensive |
  fitness | youth | setpieces` (`TRAINING_FOCI` with blurbs), layered on
  existing `c.training` intensity; `setCaptain(c, playerId)` (+4 morale).
- `Hub.tsx` triggers `generateNews` + `maybeDiscourse` in a `useEffect`
  through `act()` (so it autosaves), renders metrics/news/discourse/
  training/captain picker in programme style.

### Slice → spec mapping (P1 migrates, never breaks slice saves)

| Slice (as built) | Spec target | Migration |
|---|---|---|
| `hub.trainingFocus`, ids `attacking/defensive` | §11 same ids + new `recovery` | Keep ids verbatim; add `recovery` only |
| `hub.newsFeed`, numeric `id`, string reliability | §13 `NewsItem` + importance/kind set | Keep field name + numeric ids; map `solid→tier 1, whispers→tier 3, paper-talk→tier 4` for display; new items carry numeric tier |
| `hub.discourse`, `resolved?: string`, 5 kinds | §12 catalogue + expiry/promises | Keep field; add `expiresAbsWeek`, promise links; resolved items become the log (cap 40 already) |
| `hub.fanMood` default 60, clamp 5–99 | §15 fan mood | Keep 60 start; §15 target/drift replaces ad-hoc nudges |
| `hub.captainId`, unpersisted fallback | §8.2 captain/vice | Persist auto-pick on first `ensureHub`; add `viceId` |
| `seeded(c, salt)` LCG | §5 seeded streams | Keep for slice content; new systems use named streams; do not change existing salts (would reshuffle live saves) |
| `squadHub` chemistry/leadership proxies | §8.3 chemistry, §8.2 leadership | Replace formulas in P1; keep `SquadHub` field names, extend the interface |

### Known slice issues P1 must fix (do not build on them)

1. **Focus toggling farms morale/fitness:** `setTrainingFocus` applies its
   bump on every call. Move effects to the weekly tick (§11/§20); the
   picker only records the choice.
2. **`generateNews` mutates `fanMood` during render-effect:** fan mood
   moves in `hubWeekTick` only (§15); generation becomes pure read +
   append.
3. **Discourse has no expiry/cooldown beyond one-per-week** and the same
   wantaway player can re-trigger weekly until resolved. §12.1 rules apply.
4. **Captain fallback is recomputed, not stored,** so the armband can
   silently move as apps change. Persist on first ensure (§8.2).

Claude's job is to extend that slice into the full systems below without
rewriting it. Rules for the extension:

1. Keep `hub.ts` pure (no React, no DOM), `Hub.tsx` presentational. All state
   mutation goes through exported functions in `hub.ts` called via the
   existing `act()` helper in `Manager.tsx` (which autosaves).
2. If the slice's function/type names differ from the names in this spec,
   keep the slice's names and map semantics 1:1. Do not rename for tidiness.
3. The slice's derived metrics become the read-model in §7. Persisted state
   (§4) is added underneath them; the UI must render identically for a save
   that has no `hub` field yet.
4. Naming collision warning: `client/src/hub.css` already exists and styles
   the app home/contents page (`.hb-*` classes). Manager-hub styles go in a
   new `client/src/manager-hub.css` with `mh-` prefixed classes. Do not
   append to `hub.css`.

---

## 1. Ground truth: what exists today (do not re-spec it)

Verified against `476875e`. File references are the integration points.

| System | Where | Facts this spec builds on |
|---|---|---|
| Career state | `career.ts` `Career` (l.112) | `version: 1`, `season`, `week`, `phase`, `userClub`, `clubs`, `players`, `fixtures`, `xi`, `subs`, `formation`, `inbox`, `news: string[]`, `youthChoice`, `loansOut`, `history`, `clock`, `pendingBids`, `mentality`, `pressing`, `training`, `liveMatch`, `cups?`, `fin?` |
| Player | `career.ts` `MPlayer` (l.72) | `pos: G/D/M/F` only (no detailed position), `rating`, `potential`, `value` (£m), `wage` (£k/wk), `form` (~5.2–8.6), `morale` (5–99), `fitness` (35–100), `injured` (weeks), `contract` (years left), `loanFrom/loanTo`, `generated`, `youth`, `apps/goals/assists/cs`, `seasonApps/Goals/Assists`, `wantaway`, `listed`, `listReason`, `playedWeek` |
| Club | `career.ts` `MClub` | `league`, `balance`, `expectation` (string), `confidence` (0–100), table record, `formation` |
| Effective rating | `career.ts` `effectiveRating` | `rating + (form-6.5)*1.1 + (morale-65)*0.02 - (100-fitness)*0.07`. Morale and form already move matches. Enrichment must not double-count them (§18). |
| Match sim | `simMatch`, `advanceLiveMatch` | Quick-sim Poisson xG from `teamRatings` (att/def/all); live sim in 15-min phases, energy drain, subs (3 pre-2020, 5 from 2020), mentality/pressing multipliers, injury rolls. No out-of-position penalty exists today despite the swap UI warning. |
| Week tick | `playWeek` → `simWeekFixtures` → `postWeek` | `postWeek` does recovery, finances, `develop()` every 4th week, January window at week 20, `boardCheck()`, season end. `advanceWeek` resolves bids in windows. |
| Development | `develop()` (every 4 weeks) | Age/playing-time/league/form driven; user club training intensity adds `+0.05 / 0 / -0.03` per cycle (age ≤ 28); frozen-out players (rating ≥ 68, `seasonApps < week*0.18`, week > 10) lose morale and can turn `wantaway`. |
| Board | `boardCheck()` | Confidence drifts toward expectation-vs-position; warning ≤ 18 after 12 played; sacked at ≤ 0 after 20 played. This remains the only sacking route (§15). |
| Transfers | `placeBid`, `resolveBids`, `acceptCounter`, `renewContract`, `listPlayer`, `loanOut` (max 3), `aiTransfers`, `aiListPlayers` | Bids resolve a week later (`resolveAt = clock+1`); renewal acceptance uses morale and `wantaway`; AI deals append one line to `c.news` (capped 12). |
| Youth | `makeYouthChoice`, `pickYouth` | Pick-one-of-three each pre-season; prospects have sealed names, rating range, potential stars, one trait string from a 12-trait list. The two passed over surface at other clubs. |
| Cups / finances | `cups.ts`, `finance.ts` | The pattern to copy: optional field on `Career` (`cups?`, `fin?`), `ensureCups`/`normalizeFinance` called from `normalizeCareer`, lazy init, rigs (`scripts/cup_career_rig.ts`, `scripts/finance_rig.ts`) test old-save loading by deleting the field. |
| Save format | `serializeCareer` / `deserializeCareer` | Players stored as 15-element tuples (see §4.3); fixtures as tuples; `inbox` truncated to 30; everything else spread as-is. Raw world ~1.75 MB, over the save gateway limit, hence the compaction. |
| UI | `Manager.tsx` | Seven tabs: office, squad ("Team"), table, cups, transfers, finance, inbox. Sticky bar (club, balance, board, saved time). `act(fn)` mutates + autosaves after 250 ms. Drag-and-drop squad dots with tap-to-swap fallback. |
| Design | `theme.css` | Printed matchday programme: paper `--bg #f2ecdd`, surface `#fffdf4`, ink `--border #1a1d21`, flat red/navy/green/mustard, halftone dots, hard offset shadows, Barlow + Barlow Condensed, `.panel`, `.ticket`, `.chip`, `.btn-hard`, `.headline`. No gloss, no glow, no foil, no gradients-for-decoration. |
| Rigs | `scripts/manager_rig.ts`, `playthrough_rig.ts`, `finance_rig.ts`, `cup_career_rig.ts` | Headless, `tsx`, auto-manager careers, structural invariants, serialize round-trip, old-save deletion tests. `npm run rig:manager`, `rig:playthrough`. Typecheck: `npm run typecheck`. Build: `npm run build`. |

Non-goals (explicitly out of scope for this spec):

- No new leagues, no dataset changes, no duel-mode changes.
- No real-world claims about real people (§13.4). All generated text is
  in-save fiction derived from in-save facts.
- No staff/coach hiring, no stadium building, no set-piece designer. Training
  focus (§11) is the ceiling of coaching depth here.
- No attribute model (pace/passing/etc.) until the match-engine build defines
  one. Individual training plans therefore move development/form/fitness, not
  invented attributes (§11.3).

---

## 2. Design principles

1. **Every number explainable in one line** (design brief pillar 5). Any
   metric shown in the Hub must have a "why" line: top contributing factors
   with signs, e.g. `Morale 41 — frozen out (-), wants a move (-), new deal
   would fix it`. If we cannot explain it, we do not show it.
2. **Derived before stored.** Anything computable from existing state is
   computed, not saved. Stored state is only what cannot be re-derived:
   choices, promises, history snapshots, generated-event outcomes.
3. **Additive saves only.** A save from `476875e` must load, play, and
   re-save with zero data loss. A save with enrichment must still load if the
   `hub` field is deleted (the finance/cup rig pattern).
4. **Bounded influence.** All enrichment effects on match outcomes pass
   through one seam with a hard cap (§18). Enrichment flavours careers; it
   must never become the dominant strategy or break existing balance bars.
5. **No soft-locks, no blocking modals.** Discourse/press events are cards in
   the Hub with an expiry. Ignoring them is always a valid, if costly,
   choice. The week can always be played.
6. **Mobile-first, programme-print.** 360 px wide is the design target.
   Tap targets ≥ 44 px. Text-first; bars are flat ink blocks, not gauges.
7. **Deterministic where it matters.** Generated content uses a seeded RNG
   (§5) so rigs are reproducible and a reload never re-rolls an event the
   player has already seen.

---

## 3. Architecture and file ownership

### 3.1 Files

| File | Owner | Contents |
|---|---|---|
| `client/src/hub.ts` | Claude (engine), Muse reviews | Pure logic: state init/normalize, personality derivation, squad metrics, chemistry, training effects, discourse engine, news generator, rumours, board/fan, press, scouting. No React. |
| `client/src/Hub.tsx` | Muse (UX/visuals), Claude reviews | Hub tab UI + sub-views (Squad hub, News, Training, Dressing room, Press). Presentational; calls `hub.ts` via `act()`. |
| `client/src/manager-hub.css` | Muse | `mh-` prefixed styles only. |
| `client/src/career.ts` | Shared, minimal touches (§3.3) | `hub?: HubState` on `Career`; hook calls; tuple `extra` keys. |
| `client/src/Manager.tsx` | Shared, minimal touches | Register Hub tab; render `<HubTab>`. |
| `scripts/hub_rig.ts` | Muse (testing), Claude reviews | Headless rig, §21. |
| Template banks (news/discourse/press copy) | Muse (data/content) | Exported const arrays in `hub.ts` or `hub-copy.ts` if `hub.ts` passes ~1,500 lines. Split by size, not by taste. |

Circular imports: `finance.ts` and `cups.ts` already import types/helpers
from `career.ts` while `career.ts` imports them. Follow that pattern exactly:
`hub.ts` imports `type Career, type MPlayer, squadOf, tableOf, pushInbox,
ageOf, money, seasonLabel` from `./career`; `career.ts` imports the hook
functions from `./hub`. No top-level calls in `hub.ts` that touch career
state at module load.

### 3.2 Public API surface of `hub.ts` (target; adapt names to slice)

```ts
// lifecycle
export function ensureHub(c: Career): HubState;          // idempotent, lazy
export function normalizeHub(c: Career): void;           // called from normalizeCareer
export function hubWeekTick(c: Career, ctx: WeekContext): void; // from postWeek
export function hubWindowTick(c: Career): void;          // from advanceWeek
export function hubSeasonStart(c: Career): void;         // from startNextSeason / newCareer
export function hubOnSigning(c: Career, playerId: string, kind: "transfer"|"free"|"renew"|"youth"): void;
export function hubOnSale(c: Career, playerId: string): void;
export function hubOnMatchPlayed(c: Career, m: MatchSummary): void; // live + quick-sim user match

// read models (pure, no mutation)
export function squadHub(c: Career): SquadHubView;
export function playerHub(c: Career, playerId: string): PlayerHubView;
export function chemistry(c: Career): ChemistryView;
export function contractWatch(c: Career): ContractWatchRow[];
export function newsFeed(c: Career): NewsItem[];
export function personalityOf(c: Career, p: MPlayer): Personality; // derived, §6

// player actions (mutate, return notice string like career.ts actions)
export function setTrainingFocus(c: Career, focus: TrainingFocus): string;
export function setIndividualPlan(c: Career, playerId: string, plan: IndividualPlan | null): string;
export function setCaptain(c: Career, playerId: string, role: "captain"|"vice"): string;
export function setSquadStatus(c: Career, playerId: string, status: SquadStatus): string;
export function resolveDiscourse(c: Career, eventId: string, choiceId: string): string;
export function talkToPlayer(c: Career, playerId: string, kind: "praise"|"criticise"|"reassure"): string;
export function answerPress(c: Career, eventId: string, tone: PressTone): string;
export function setScoutAssignment(c: Career, slot: 0|1, a: ScoutAssignment | null): string;
export function setMentor(c: Career, seniorId: string, youthId: string | null): string;

// match seam (§18) — the ONLY enrichment input to match maths
export function matchModifiers(c: Career, club: string): MatchModifiers;
```

`WeekContext` and `MatchSummary` are plain data passed in by `career.ts`
(result, scorers, opponent, competition, home/away) so `hub.ts` never needs
to re-derive what just happened from fixtures.

### 3.3 The only `career.ts` touch points (keep the diff reviewable)

1. `Career` interface: add `hub?: HubState` (import type from `./hub`).
2. `normalizeCareer`: call `normalizeHub(c)` next to `normalizeFinance(c)`.
3. `postWeek`: call `hubWeekTick(c, ctx)` **after** `boardCheck(c)` and
   before season-end handling, so news/discourse see final table/confidence.
   `ctx` carries the user's result line and scorers for that week.
4. `advanceWeek`: call `hubWindowTick(c)` after `resolveBids(c)`.
5. `completeSigning` / `acceptOffer` / `pickYouth`: call `hubOnSigning` /
   `hubOnSale`. One line each.
6. `finishLiveMatch` and the quick-sim user-match path: build `MatchSummary`
   and call `hubOnMatchPlayed`. (Quick-sim: capture inside `simWeekFixtures`
   where `userLine` is already identified; pass through `postWeek` ctx
   instead of a second call — one call site is better. Live: `postWeek` is
   also reached, so prefer the `postWeek` ctx route for both.)
7. `serializeCareer`: tuple `extra` keys (§4.3) and hub-array caps (§4.4).
8. `startNextSeason`: call `hubSeasonStart(c)` after squads/contracts tick.
9. Match seam: `teamRatings` gains the capped modifiers (§18). This is
   Claude's match-engine territory; land it with that build, not before.

Anything beyond these nine points needs a note in the PR explaining why.

### 3.4 `Manager.tsx` touch points

- Add `"hub"` to the `Tab` union and tab list, first position, label "Hub".
- Eight tabs will not fit 360 px as equal chips. Make `.tab-bar`
  horizontally scrollable (`overflow-x: auto`, snap, min chip width 64 px,
  active chip scrolled into view) rather than shrinking text. Sticky bar
  stays as-is. This is a Muse UX call; Mason to eyeball on device.
- Badge dot on Hub when an unresolved discourse/press card exists (same
  pattern as inbox offer dot).
- Office tab keeps matchday setup and kick-off buttons. Hub is the
  between-matches home: squad state, news, training, people. Do not move
  kick-off into Hub in this spec; duplicate "next fixture" read-only line is
  fine.

---

## 4. Save state

### 4.1 `HubState` (stored as `Career.hub`, additive, optional)

```ts
export interface HubState {
  v: 1;
  seed: number;                 // career seed for personality + generation (§5)
  club: string;                 // club this state belongs to (finance pattern)
  season: number;
  // squad structure
  captainId?: string;
  viceId?: string;
  status: Record<string, SquadStatus>;        // manager-set, only where set
  statusSetWeek: Record<string, number>;      // for breach grace period
  xiHistory: string[][];        // last 6 XIs (ids), newest first, user club
  signings: string[];           // player ids signed this season (user club)
  // training
  trainingFocus: TrainingFocus;               // slice field; default "balanced"
  focusWeeks: number;           // consecutive weeks on current focus
  plans: Record<string, IndividualPlan>;      // max 6 active (§11.3)
  retrain: Record<string, { to: Pos; progress: number }>; // 0–100
  secondary: Record<string, Pos>;             // completed retraining
  mentors: Record<string, string>;            // youthId -> seniorId, max 3
  // people
  promises: Promise[];
  discourse: DiscourseEvent[];  // slice field; active (max 3) + resolved retained as log, cap 40 total
  talkCooldown: Record<string, number>;       // playerId -> week last talked to
  // news / rumours / press
  newsFeed: NewsItem[];         // slice field; cap 60, newest first
  lastNewsWeek?: number;        // slice field; idempotency guard
  rumours: Rumour[];            // cap 20 active+resolved-this-season
  press: PressEvent | null;     // at most one pending
  fanMood: number;              // 0–100, init 60 (slice default)
  fanMoodHist: number[];        // last 12 weeks
  // scouting
  scouts: (ScoutAssignment | null)[];         // length 2
  scouted: Record<string, ScoutReport>;       // by playerId, cap 80 (LRU by week)
  // history for arrows (§10)
  hist: Record<string, [number, number, number, number][]>; // [season, week, rating*10, morale]
  traitOverride: Record<string, Partial<Personality>>; // §6.1 youth/leadership-plan overrides
  formHist: Record<string, number[]>;         // §6.3 per-player form deltas, cap 8
  lastTickAbsWeek?: number;                   // §20 idempotency guard
  // counters for rigs/achievements
  stats: { discourseResolved: number; promisesKept: number; promisesBroken: number;
           pressAnswered: number; rumoursTrue: number; rumoursFalse: number };
}
```

Sub-types are defined in their sections (§9–§17). All fields must be
JSON-plain. No `Map`/`Set`/`Date` in saved state.

### 4.2 Migration / normalization rules

- `ensureHub(c)`: if `c.hub?.v === 1 && c.hub.club === c.userClub`, fill any
  missing sub-fields with defaults and return it. Otherwise create fresh
  state seeded from `hash(managerName + userClub + startSeason)` (§5),
  `fanMood: 60`, `trainingFocus: "balanced"`, captain auto-picked (§8.2) — but only
  auto-pick on first creation, never override a manager's choice.
- Job change (`takeJob`): `hub.club` mismatch triggers fresh state for the
  new club (seed preserved so personalities stay stable across jobs).
  `stats` carry over. News/discourse/promises do not.
- Slice save (`hub` present, no `v`/`seed`/`club`): `ensureHub` fills the
  missing fields in place, preserving `trainingFocus`/`newsFeed`/
  `discourse`/`captainId`/`fanMood` exactly. Seed derives from
  `startSeason` so slice-seeded content stays stable.
- Old save (no `hub`): everything derives; first Hub render calls
  `ensureHub`. News feed backfills from `c.news` strings as `kind: "legacy"`
  items so the feed is never empty on upgrade.
- Corrupt/partial `hub` (rig deletes sub-fields): `normalizeHub` repairs
  types defensively, same spirit as `normalizeFinance`. Never throw on load.

### 4.3 Player tuple: `extra` keys (index 14)

The tuple format is `[name, pos, dob, nat, club, rating, potential, value,
wage, form, morale, fitness, contract, stats|null, extra|null]`. Enrichment
adds **only** these optional `extra` keys, only when non-default, following
the existing pattern (`injured`, `wantaway`, `listed`, …):

| Key | Type | Meaning | Written when |
|---|---|---|---|
| `clause` | number (£m) | Release clause | Only on contracts signed/renewed after this feature ships (§9.3). Never retro-invented for existing players. |
| `joined` | number (season) | Season joined current club | On signing/youth pick. Absent = "before records" (tenure unknown, treated as long-serving). |
| `sec` | Pos | Completed secondary position | Mirrors `hub.secondary` for AI-club players if ever needed; user squad may rely on `hub.secondary` alone. Pick one source of truth: **tuple `sec`** (survives job change), `hub.retrain` holds in-progress only. |

Personality is **derived, never stored** (§6) — storing six axes for
~5,000+ players in the world would bloat every save for zero benefit.
Scout reports, plans, status etc. live in `HubState` keyed by player id and
only ever cover the user squad + scouted targets (tens of entries, not
thousands).

### 4.4 Size budget

- `serializeCareer` caps: `hub.newsFeed` 60, `hub.discourse` 40 total,
  `hub.hist` ≤ 30 players × 26 snapshots, `hub.scouted` 80, `hub.rumours`
  20. Strip `hist` entries for players no longer at the user club and not
  scouted.
- Budget: serialized size delta vs `476875e` for the same career after 2
  seasons **≤ 60 KB**. Rig asserts this (§21). If over, cut `hist`
  resolution first (snapshot every 4 weeks is already the plan), then news
  body length.
- `c.news: string[]` stays as the legacy mirror: hub writes the top news
  headline into it (cap 12, as today) so Office tab and any old code path
  keep working.

---

## 5. Seeded RNG and determinism

Existing engine uses `Math.random()` everywhere; that stays for match/transfer
maths. **Generated content** (personality, news template choice, discourse
selection, rumour generation, press questions) uses a seeded RNG so:

- reloads never re-roll a visible event;
- rigs can assert distributions and exact sequences;
- a player's personality is stable within a career.

```ts
// hub.ts — small, dependency-free
export function hash32(s: string): number;              // FNV-1a
export function rngFrom(seed: number): () => number;    // mulberry32
export const hubRng = (c: Career, stream: string, salt = "") =>
  rngFrom(hash32(`${ensureHub(c).seed}|${stream}|${c.season}|${c.week}|${salt}`));
```

Rules:

- One stream per system: `"personality"`, `"news"`, `"discourse"`,
  `"rumour"`, `"press"`, `"scout"`. Adding a draw in one system must not
  shift another system's sequence.
- Event identity is deterministic: `id = hash32(seed|kind|season|week|playerId)`
  as hex. Dedupe on id; generating the same event twice is a no-op.
- Anything that affects match outcomes or money keeps using the existing
  engine randomness. Seeded RNG decides *what story is told*, never *who
  wins*.

---

## 6. Morale and personality model

### 6.1 Personality axes (derived, hidden vs scouted)

Six axes, 0–100, derived per player per career:

```ts
export interface Personality {
  professionalism: number; // trains well, accepts rotation, fewer incidents
  ambition: number;        // wants level/minutes/money; drives wantaway + rumours
  loyalty: number;         // resists moves, renews easier, forgives breaches
  temperament: number;     // high = calm; low = volatile (discourse frequency/severity)
  leadership: number;      // captaincy, chemistry, mentoring quality
  resilience: number;      // morale recovery speed, form slump depth
}
export function personalityOf(c: Career, p: MPlayer): Personality {
  const r = rngFrom(hash32(`${ensureHub(c).seed}|personality|${p.id}`));
  // Box–Muller-ish: average of 3 uniforms → bell around 50, sd ≈ 14
  const axis = () => clamp(Math.round(((r()+r()+r())/3) * 100), 2, 98);
  // order fixed: pro, amb, loy, tem, lea, res — never reorder, saves depend on it
  ...
}
```

Adjustments after derivation (documented, deterministic):

- Age ≥ 30: `leadership +8`, `ambition -6` (cap 2–98). Age ≤ 20:
  `leadership -10`, `ambition +6`.
- Youth prospect trait mapping when a youth player is signed: "Captain
  material" → `leadership = max(leadership, 78)`; "Injury-prone" is a
  fitness flag, not personality (see §11.4); "Late developer" → potential
  already handled by engine, no axis change. Store the trait string on
  signing in `hub` (`youthTraits: Record<string,string>`) so the mapping
  survives; or simpler, bake into a stored override only for that player.
  **Decision:** `hub.traitOverride: Record<string, Partial<Personality>>`,
  written once at youth signing. Cap naturally tiny.
- Generated players (`gen…` ids) and youth (`youth…` ids) derive the same
  way. No special cases.

**Fiction labelling:** personality is a modelled game trait, not a claim
about the real person. UI copy must not present it as real-world fact
("Scout's read: …", "Dressing-room read: …"). See §13.4.

Visibility:

| Context | What shows |
|---|---|
| Own squad, first 4 weeks at club | 2 strongest trait labels only (axis ≥ 72 or ≤ 28), e.g. "Model pro", "Volatile" |
| Own squad, after 4 weeks or a discourse event with him | All trait labels; axes as bands (Low/Med/High), never raw numbers |
| Transfer target, unscouted | Nothing. "Unknown character." |
| Transfer target, scouted (§17) | Labels revealed by scout level; level 3 = bands |
| AI squads generally | Never shown; used only for rumour/discourse flavour at other clubs |

Trait labels (axis → label): professionalism ≥72 "Model pro", ≤28 "Loose
cannon"; ambition ≥72 "Driven", ≤28 "Content"; loyalty ≥72 "Club man",
≤28 "Mercenary streak" (copy check: use "Always listening to offers" —
kinder, same meaning); temperament ≥72 "Ice cold", ≤28 "Volatile";
leadership ≥72 "Leader", ≤28 "Follower"; resilience ≥72 "Bounce-back
type", ≤28 "Confidence player".

### 6.2 Morale: target + drift (explainable, no double-counting)

Existing code moves `p.morale` directly (results ±3/±4, signing reset
70–88, renewal +12, frozen-out −2.2/week, wantaway −1.5/week, rejected
offer −18, subs ±2). Keep all of that. Enrichment adds one weekly drift
toward an explainable target, **user squad only** (AI morale keeps current
behaviour; chemistry for AI is derived, §8.3):

```
target = 62
  + minutesTerm      // seasonApps share vs status expectation (§8.1): -18..+10
  + wageTerm         // wage vs wageDemand(rating, league): -10..+6
  + contractTerm     // contract<=1: -8 (or -14 if ambition>=72); just renewed handled by engine +12
  + formTerm         // (form-6.5)*6, capped ±9
  + teamTerm         // league pos vs expectation target: -8..+8 (reuse boardCheck target logic)
  + statusTerm       // playing above promised status +4; below -8
  + promiseTerm      // active promise kept-on-track +3; broken in last 6 wks -12
  + captainTerm      // captain/vice +4 if leadership>=60 else -3 (burden)
clamp target 8..96
drift = clamp((target - morale) * 0.18 * resilienceFactor, -2.5, +2.5)
resilienceFactor = 0.7 + resilience/100 * 0.6        // 0.7..1.3
morale = clamp(morale + drift, 5, 99)
```

- `playerHub()` returns the term breakdown sorted by |value|; UI shows top 3
  as the "why" line. Terms must sum (pre-clamp) to the displayed target —
  rig asserts this so the explanation never lies.
- Drift cap ±2.5/week means morale is a slow signal; events (§12) are the
  fast signal. A frozen-out star still hits `wantaway` via existing rules;
  drift accelerates, never replaces, that path.
- Wantaway threshold unchanged. Additionally: if `morale < 30` and
  `ambition ≥ 65` and not wantaway, 25%/week chance (seeded stream
  `"discourse"`) to raise a wantaway discourse event (§12) before the flag
  flips — the manager gets a conversation before the headline.

### 6.3 Form

Form stays engine-owned. Hub adds only presentation: last-5 sparkline from
`hist` snapshots is too coarse, so store per-match form delta for user XI in
`hub.formHist: Record<string, number[]>` (cap 8, newest first) written in
`hubOnMatchPlayed` from the summary. If `MatchSummary` cannot supply
per-player deltas in phase 1, derive from goals/assists/clean sheet/result
using the same increments as `simMatch` credit (+0.14 win etc.) and label
"form trend", not exact form. Do not invent a second form number that can
disagree with `p.form`.

---

## 7. Squad hub (read model + screen)

### 7.1 Metrics (all derived unless noted)

`squadHub(c)` returns, for the user squad (excluding `loanTo`, including a
separate on-loan list):

```ts
interface SquadHubView {
  morale:   { avg: number; xiAvg: number; unhappy: PlayerFlag[] };   // morale<40
  form:     { xiAvg: number; hot: PlayerFlag[]; cold: PlayerFlag[] }; // form>=7.4 / <=5.9
  fitness:  { xiAvg: number; tired: PlayerFlag[]; injured: PlayerFlag[] };
  chemistry: ChemistryView;                       // §8.3
  leadership: { captain?: PlayerFlag; vice?: PlayerFlag; group: PlayerFlag[]; score: number };
  contractWatch: ContractWatchRow[];              // §9
  development: { rising: PlayerFlag[]; falling: PlayerFlag[] };      // §10 arrows
  roles: { overPromised: PlayerFlag[]; underUsed: PlayerFlag[] };    // §8.1
  attention: AttentionItem[];  // ranked "needs you" list, max 5 — the top of the Hub
}
```

`PlayerFlag = { id, name, pos, value: number, note: string }` where `note`
is the one-line why. `AttentionItem = { kind, playerId?, text, tab/action
hint, severity: 1|2|3 }` ranked: unresolved discourse (3) > promise due
≤2 wks (3) > contract ≤1yr & rating in top 11 (2) > morale <35 (2) >
fitness <65 in XI (2) > press pending (1) > retrain complete (1).

Averages are XI-weighted where stated; squad average includes reserves
(their morale is the dressing-room weather). Show both; label them.

### 7.2 Screen layout (mobile-first, programme style)

Hub tab, top to bottom, single column ≤640 px, two-column grid ≥900 px:

1. **Masthead strip** (`.panel`, ink): club, week, next fixture line,
   fan mood + board confidence as flat bars with labels.
2. **Needs you** (attention list, max 5, ticket rows, tap → relevant
   sub-view/player). Empty state: "All quiet. The lads are ticking over."
3. **Dressing room** card: morale XI/squad bars, chemistry score + band,
   captain/vice with leadership labels, unhappy list (max 4 + "and N more").
4. **News** card: latest 5 headlines (§13), tap expands body; "All news"
   opens full feed sub-view with category filter chips.
5. **Training** card: current focus + intensity (existing `c.training`
   chips reused), focus picker (§11), active individual plans count.
6. **Contract watch** card: top 4 rows (§9), tap → Transfers/squad renew.
7. **Development** card: rising/falling arrows (§10), youth pathway notes.
8. Discourse/press cards render **above** Needs-you when active (they are
   the decision), styled as ticket stubs with perforation rule.

Sub-views (in-tab, back button, no routing): Player hub page (tap any
player anywhere in Hub), All news, Training detail (plans/retrain/mentors),
Dressing room detail (status/captain assignment). Player page: header
(name, pos, age, rating, value, wage, contract), morale why-line, form
trend, fitness, status + minutes expectation, trait labels (per §6.1
visibility), development arrow + snapshot mini-table, actions: Talk
(praise/criticise/reassure), Set status, Individual plan, Retrain,
Make captain/vice, Renew (existing flow), List/Loan (existing flows).
Reuse existing buttons/flows; do not duplicate transfer logic in Hub.

Accessibility: bars have text equivalents ("Morale 62, steady"), colour is
never the only signal (arrows ▲▼— plus words Rising/Falling/Steady),
`aria-pressed` on chips (existing pattern), focus visible.

---

## 8. Roles, captaincy, chemistry, leadership

### 8.1 Squad status (promised role)

```ts
type SquadStatus = "star" | "regular" | "rotation" | "prospect" | "backup";
const STATUS_MINUTES: Record<SquadStatus, number> = {
  star: 0.80, regular: 0.60, rotation: 0.35, prospect: 0.20, backup: 0.10,
}; // expected share of matches appeared in, once week >= 6
```

- Default status derived: rating rank in squad + age (top-5 rating & age
  ≥21 → star/regular boundary by XI membership; age ≤20 & potential−rating
  ≥6 → prospect; else rotation/backup by rank). Manager can override;
  override stored in `hub.status`, derivation fills the rest. UI marks
  manager-set vs assumed ("Assumed: rotation — tap to set").
- Minutes share = `seasonApps / max(1, club.p)`. Breach = share <
  expectation − 0.25 after week 8, with 3-week grace after a status change
  (`statusSetWeek`). Breach feeds morale `minutesTerm/statusTerm` and can
  trigger discourse (§12). Exceeding expectation (backup playing like a
  regular) gives morale bonus and a "pushing for more" note; after 8 weeks
  above expectation his expected wage demand in renewals rises 10%
  (implement inside hub read model as a displayed note first; wiring into
  `resolveBids` renewal maths is phase 5, owner Claude, rig-gated).
- Status is also the sorting key for contract watch severity (§9).

### 8.2 Captain and leadership group

- `hub.captainId`, `hub.viceId`. Auto-pick on first `ensureHub`: highest
  `leadership + rating*0.3 + age` among players age ≥24 with morale ≥50;
  vice = next. Manager can change anytime; changing captain when the old
  captain's `leadership ≥ 72` costs him −6 morale and may trigger a
  discourse event (35%, seeded). Changing during a losing run (0 wins in
  last 4) halves that cost — "something had to change".
- Leadership score (display): weighted mean of captain (×2), vice, and next
  two highest-leadership XI players. Bands: ≥72 "Strong voice", 55–71
  "Steady", 40–54 "Quiet dressing room", <40 "Leaderless".
- Match effect: only via chemistry (§8.3) and the §18 cap. No separate
  captain multiplier.
- If captain is sold/injured >6 weeks/wantaway: Hub attention item
  "Armband vacant"; vice acts (chemistry uses vice, −4 penalty) until
  manager confirms. Never auto-reassign silently after first pick.

### 8.3 Chemistry

0–100, user club stored inputs + derived; AI clubs derived-only (for match
seam symmetry, using morale/form/continuity proxies — AI XI continuity
approximated by morale spread only; do not store AI history).

```
chemistry = clamp(
    50
  + continuityTerm   // mean XI overlap with previous 5 XIs (hub.xiHistory): 0..+16
  + moraleTerm       // (xiMoraleAvg - 62) * 0.35, cap ±12
  + spreadPenalty    // -(morale stdev of squad above 12) * 0.5, cap -10
  + leadershipTerm   // (leadershipScore - 55) * 0.18, cap ±8
  + formTerm         // (xiFormAvg - 6.5) * 4, cap ±6
  - newFacesPenalty  // -2 per signing in last 6 weeks beyond the first, cap -8
  - wantawayPenalty  // -4 per wantaway player in squad, cap -12
, 5, 97)
```

Bands: ≥78 "Telepathic", 65–77 "Settled", 50–64 "Gelling", 35–49
"Fractured", <35 "Toxic". Every term displayed in Dressing-room detail.
`xiHistory` updated in `hubWeekTick` from `c.xi` (ids, cap 6). Chemistry
is recomputed on read; only `xiHistory`/`signings` are stored inputs.

Match effect (§18): `chemMod = (chemistry - 60) / 100 * 0.9` rating points
to team `all` (so 97 → +0.33, 5 → −0.50), inside the global cap. Small on
purpose: continuity should reward settled selection, not punish rotation
into unplayability.

---

## 9. Contract and clause watch

### 9.1 Watch list (derived)

Row for every user-squad player meeting any trigger, sorted by severity:

| Trigger | Severity | Note copy |
|---|---|---|
| `contract <= 1` and status star/regular | 3 | "Final year. Renew, sell, or lose him free." |
| `contract <= 1` otherwise | 2 | "Final year." |
| `contract == 2` and ambition ≥72 and morale <50 | 2 | "Two years left and restless — clubs will circle." |
| Wage < 70% of `wageDemand` and rating in XI | 2 | "Underpaid vs market. Agent will call." |
| Clause exists and clause < 1.3 × value | 3 | "Clause £Xm is below his value — anyone can trigger it." |
| `wantaway` | 3 | "Wants out. Price him or talk him round." |

Row shows: name, pos, age, rating, contract years, wage vs demand, clause
if any, value, recommended action button (Renew → existing flow; List →
existing flow; Talk → discourse). No new negotiation UI in this spec.

### 9.2 Renewal interplay

Existing `renewContract`/`resolveBids` unchanged in phases 1–4. Hub adds
information only. Phase 5 (optional, Claude, rig-gated): renewal acceptance
`+ (loyalty-50)*0.002`, `− 0.08` if a promise to him was broken this
season, `+0.05` if captain. Each term capped; total acceptance still
clamped 0.05–0.97 as today.

### 9.3 Release clauses (new contracts only)

- On signing/renewal after this feature: clause set if `ambition ≥ 68` or
  wage offered < demand: `clause = round2(value * (1.6 + ambition/100))`
  (£m), stored in tuple `extra.clause`. Otherwise no clause. Inbox line on
  signing states it plainly: "Release clause: £Xm."
- AI behaviour: if a user player has `clause < value * 1.1` and rating ≥80,
  `aiTransfers` offer generation may offer exactly the clause (phase 5;
  until then clause is display + discourse fuel only). Accepting/rejecting
  a clause-triggering offer: rejection does not block the move in real
  football, but **game rule:** manager may reject once per window at a
  morale cost of −15 and wantaway flip; second trigger in same window
  auto-accepts. Document in UI before it can happen. This is the only
  forced-sale mechanic; rig must cover it (§21).
- Existing players never gain clauses retroactively. UI: "No clause
  recorded."

---

## 10. Development arrows

- Snapshot in `hubWeekTick` when `week % 4 === 0` (same cadence as
  `develop()`): for user squad + scouted players, push
  `[season, week, round(rating*10), round(morale)]` to `hub.hist[id]`,
  cap 26 entries (≈2 seasons). Also snapshot on signing.
- Arrow from rating delta over last 8 weeks (two snapshots):
  `≥ +0.8` ▲▲ "Surging", `+0.3..0.8` ▲ "Rising", `-0.3..+0.3` — "Steady",
  `-0.8..-0.3` ▼ "Slipping", `≤ -0.8` ▼▼ "Falling". Age context line:
  "19, potential 84 — on track" / "33, expected decline" so arrows are
  judged fairly. Expected delta by age band mirrors `develop()` direction;
  display only.
- Development card lists top 3 rising (age ≤26) and top 3 falling
  (excluding age ≥33 expected decline unless delta ≤ −1.2).
- Player page shows snapshot table (season/week/rating/morale), programme
  style, no chart library. A flat inline SVG sparkline is allowed (Muse
  visuals) but the table is the accessible source.

---

## 11. Training

Existing: `c.training: light|normal|intense` affects recovery
(`postWeek`: +5/0/−4), development (age ≤28: −0.03/0/+0.05 per 4-week
cycle), injury risk (×1.35 quick-sim, ×1.3 live for intense). **All of
that stays.** Enrichment adds focus + individual plans on top, with caps so
the total training effect stays in the same envelope.

### 11.1 Weekly team focus

```ts
type TrainingFocus = "balanced" | "attacking" | "defensive" | "setpieces"
                   | "fitness" | "youth" | "recovery";
```

One focus per week, set in Hub or Office, stored `hub.trainingFocus` +
`hub.focusWeeks` (consecutive weeks; resets on change). Effects apply in
`hubWeekTick`/`develop` seam — implement as modifiers read by existing
code paths via `trainingModifiers(c)` rather than editing `develop()`'s
core maths:

| Focus | Effect (per week unless stated) | Cost / risk |
|---|---|---|
| balanced | none | — |
| attacking | XI forwards/mids form drift +0.03; match seam att +0.15 (§18) | def seam −0.10 |
| defensive | XI defs/GK form drift +0.03; match seam def +0.15 | att seam −0.10 |
| setpieces | match seam att +0.08, def +0.08; news flavour on set-piece goals if engine tags them | none; diminishing after 3 straight weeks (halve) |
| fitness | squad fitness recovery +3 (stacks with light/normal, not intense) | development −0.02/cycle age ≤23 |
| youth | age ≤21 development +0.04/cycle; prospect morale +1/wk | senior (≥30) morale −0.5/wk if focusWeeks ≥3 ("training ground's a crèche") |
| recovery | fitness recovery +5, injury risk ×0.8 next match | development −0.03/cycle all ages; form drift −0.02 XI |

Rules: focus effect requires the focus to have been set before the match
that week (no retroactive). Changing focus mid-week is allowed; effect
applies from next match. `focusWeeks ≥ 4` on attacking/defensive: players with
professionalism ≤35 lose 1 morale/week ("same drills, gaffer") — variety
is a real choice. All form drifts clamp inside existing form bounds
5.2–8.6 and are small vs match-driven form (±0.14 + scorer +0.25).

### 11.2 Intensity interaction (the trade-off table shown in UI)

|  | light | normal | intense |
|---|---|---|---|
| Recovery | +5 (existing) | 0 | −4 (existing) |
| Development/cycle ≤28 | −0.03 | 0 | +0.05 (existing) |
| Injury risk | ×0.9 (new) | ×1.0 | ×1.35/×1.3 (existing) |
| Focus effect strength | ×0.7 | ×1.0 | ×1.3 |

UI shows this table verbatim in Training detail. One line under the picker:
"Focus is what you work on. Intensity is how hard. Both bite somewhere."

### 11.3 Individual plans (max 6 concurrent)

```ts
type IndividualPlanKind = "finishing" | "defending" | "engine" | "leadership"
                        | "rehab" | "retrain";
interface IndividualPlan { kind: IndividualPlanKind; sinceWeek: number; sinceSeason: number; }
```

- Eligibility: user squad, not on loan out. Max 6; UI enforces, engine
  validates (return notice string, never throw).
- Effects per 4-week cycle, added to that player's development delta,
  total individual bonus capped **+0.10/cycle** and never pushing rating
  past `potential` (existing clamp):
  - finishing/defending: +0.06 if pos matches (F/M for finishing, D/G for
    defending), +0.02 otherwise; form drift +0.02/wk if he played.
  - engine (fitness): recovery +4/wk for him, injury risk ×0.85, dev +0.02.
  - leadership: leadership axis +1 per 8 weeks (stored override, cap +6
    total per player — `hub.traitOverride`), morale +0.5/wk if age ≥26.
  - rehab: only while `injured > 0`; injured weeks decrement an extra week
    every 3rd week (i.e. ~33% faster return), fitness floor on return 70
    instead of fading; morale +1/wk ("club's looking after me"). Plan
    auto-clears on return to fitness, with news line.
  - retrain: see §11.5.
- Professionalism modifier: plan effect × (0.7 + professionalism/200)
  → 0.7–1.2×. Volatile/low-pro players waste plans; UI hints via trait
  labels once known.
- Plan review: every 8 weeks a news/discourse-lite line reports progress
  ("[Name]'s finishing work is showing — rating +0.6 since the plan
  started") from `hist` snapshots. No modal.

### 11.4 Youth pathways

- **Mentor pairing** (max 3): senior age ≥28, leadership ≥55, same or
  adjacent position group; youth age ≤21. Effects: youth development
  +0.03/cycle, youth morale drift +0.5/wk, senior morale +0.5/wk if
  loyalty ≥60 else 0; if youth is sold/loaned, pairing clears with a news
  line. Mentor quality = leadership band shown in UI.
- **Pathway promise:** discourse/promise system (§12.3) type `minutes`
  with a youth-specific copy variant. Breaking it with a prospect costs
  double morale (he has options and knows it).
- **Loan watch:** weekly news line for each loanee (max 3, existing cap)
  using existing loan development (`seasonApps` increments, rating drift):
  "[Name] at [dest]: 14 apps, developing well/stalling." Derived, no new
  state. Recall remains existing `recallLoan`.
- Academy intake (pick-one-of-three) unchanged; Hub Development card shows
  last intake pick's arrow + minutes so the choice has a visible tail.

### 11.5 Position retraining

- Plan kind `retrain` with target `Pos` ≠ current. Progress
  `hub.retrain[id] = { to, progress }`: +6–10/week (seeded by
  professionalism: `6 + professionalism/25`), +4 extra in a week he plays
  ≥1 match in any position, halved while injured. At 100: tuple
  `extra.sec = to`, plan clears, news + attention item.
- Adjacency: G↔D is **not** retrainable (no keeper-to-striker). D↔M, M↔F,
  D↔F allowed at half progress rate for D↔F.
- Match effect requires the out-of-position penalty that does not exist
  today (§18.2). Until Claude's match-engine build lands it, retraining is
  preparation: UI says "He'll be ready to cover [pos] — no penalty once
  trained" and the penalty seam is rig-tested but feature-flagged off.
  **Do not ship the penalty without the retrain UI, or vice versa.**

---

## 12. Player discourse (dressing-room events)

### 12.1 Engine rules

```ts
interface DiscourseEvent {
  id: number;                 // slice: incrementing numeric id; dedupe by kind+player+week
  kind: DiscourseKind;
  playerId: string;
  otherId?: string;           // second player (clash, mentor, captain talk)
  season: number; week: number; expiresWeek: number;  // +2 weeks
  headline: string; body: string;
  choices: { id: string; label: string; hint: string }[];  // 2–3, hint = honest direction, not exact numbers
}
```

- Generation in `hubWeekTick` (and `hubWindowTick` for contract kinds):
  evaluate triggers (§12.2), score by severity, seeded-pick at most
  **1 new event/week**, max **3 active**. Target frequency over a season:
  14–24 events (rig bar §21) — present, not nagging. Cooldown: same player
  5 weeks, same kind 3 weeks (any player), unless severity 3.
- Expiry: unresolved at `expiresWeek` → default consequence (usually the
  "ignore" outcome, milder than the worst choice) + log entry. Never
  blocks play.
- Resolution `resolveDiscourse` applies effects immediately, marks `resolved`, emits a news item (§13), returns notice string.
  Effects are morale/promises/flags only — never direct rating/value
  changes (those flow through morale/form/development as designed).
- Copy: templates with variables (§13.3 whitelist). Player speech is
  in-save fiction; keep it generic-dressing-room, never referencing the
  real person's life, family, health, or views (§13.4 blacklist).

### 12.2 Event catalogue (minimum viable set; Muse writes copy variants)

| Kind | Trigger (all seeded-gated) | Choices → effects (morale unless stated) |
|---|---|---|
| `frozen_out` | status breach (§8.1), morale <50 | Promise minutes (§12.3) / "Squad game, be ready" (pro≥60: +2, else −4) / Offer loan-list (listed=true, +3 if ambition≥60) |
| `wantaway_talk` | morale <30, ambition ≥65, not yet wantaway | Promise sale in next window / Promise new deal / Refuse (wantaway=true, −8; loyalty≥70: stays, −3) |
| `contract_demand` | wage <70% demand, XI regular, agent pressure roll | Promise renewal talks (creates promise; renewal UI linked) / "Earn it by Christmas" (form-linked: if form ≥7.2 in 6 wks auto-discourse returns) / Refuse (−6, rumour generated §14) |
| `captain_talk` | chemistry <45 or 3 straight losses; captain leadership ≥55 | Back the captain publicly (squad +2, captain +4) / Ask captain to sort it (chemistry inputs: spread penalty halved 4 wks; captain −2 burden) / Team meeting yourself (seeded: 60% squad +3, 40% squad −2 "lost the room a bit") |
| `clash` | two XI players, both temperament ≤35, after a loss | Side with A (A+4,B−6) / Side with B / Both fined a week's… no — "Sort it or sit" (both −2, chemistry +3 via spread) |
| `praise_request` | youth/prospect, first goal or 5 straight apps | Public praise (+6, fanMood +1) / Keep feet on ground (+2, professionalism flavour) / Ignore (0, expires −2) |
| `form_slump` | form ≤5.8, was ≥7.0 within 8 wks (hist) | Back him (+4, form drift +0.03/wk 4 wks) / Rest him (fitness +8, morale −2 if ambition≥70 else +2) / Public criticism (−6, temperament≥60: form drift +0.05 "point to prove", else −0.03) |
| `injury_frustration` | injured ≥6 wks, resilience ≤40 | Rehab plan offer (sets plan §11.3, +4) / "Take your time" (+2) / Rush back talk (return 1 wk early, re-injury risk ×2 for 4 wks — flag in hub) |
| `new_signing_settling` | signing within 4 wks, morale <55 | Buddy him with mentor-eligible senior (+5, chemistry newFaces penalty waived for him) / "Sink or swim" (pro≥60 +2 else −5) |
| `veteran_role` | age ≥33, minutes share falling, leadership ≥60 | Player-coach path (leadership plan free slot, +6, mentor quality +) / "Still my starter" promise minutes / Honest chat (accepts backup status, status set, +2 if loyalty≥60 else −4) |
| `loan_return` | loanee returns (season start) with rating gain ≥1.5 | Promise squad place (status rotation+) / Loan again (existing flow) / Sell while hot (listed, news) |
| `board_pressure_echo` | board confidence <30 | Squad backs you (if chemistry ≥60: squad +3, board +2) / Silence (0) / Leak/brief press (fanMood +3, board −4) — only if temperament of captain ≤45 |

Severity 3 kinds: `wantaway_talk`, `contract_demand` (star), `clash`
(both star/regular). Everything else 1–2.

### 12.3 Promises

```ts
interface Promise {
  id: string; playerId: string;
  kind: "minutes" | "contract" | "sale" | "loan" | "status";
  madeSeason: number; madeWeek: number; dueWeek: number; // absolute week counter: season*60+week
  detail: string;             // human line shown in Hub
  target?: number;            // minutes share target / status value
  state: "active" | "kept" | "broken";
}
```

- Created only via discourse choices (and pathway promise). Max 1 active
  per player, max 5 squad-wide. Due dates: minutes = 6 weeks, contract =
  next window +2, sale/loan = next window, status = immediate (kept if
  status set within 2 weeks).
- Checked in `hubWeekTick`: minutes promise kept if share over the promise
  window ≥ target − 0.1 (track apps at creation in `detail` snapshot field
  `appsAtStart` — add to interface); contract kept if `contract` increased
  or renewal bid pending; sale kept if sold/listed; loan kept if `loanTo`.
- Kept: player +6 morale, `stats.promisesKept++`, news line. Broken:
  −10 morale (−16 prospect pathway, §11.4), 40% wantaway if ambition ≥65,
  `stats.promisesBroken++`, news line, renewal acceptance penalty (§9.2).
  Hub shows active promises with due countdown — no surprise breaches.
- Absolute week counter: `absWeek = season * 60 + week` everywhere in hub
  (seasons are ≤ ~52 weeks incl. windows; 60 is safe headroom). Document
  it once in code; all cooldowns/expiries use it.

### 12.4 Manager-initiated talks

Player page actions, cooldown 4 weeks per player (`talkCooldown`),
max 3 talks/week squad-wide (prevents morale farming):

| Talk | Effect | Modifier |
|---|---|---|
| Praise | +4 morale (form ≥7.0) else +1 ("hollow") | resilience ≤40: +2 extra; repeat within cooldown blocked |
| Criticise | form drift +0.04/wk 3 wks if temperament ≥55 & pro ≥50; else morale −5 | star status: squad spread note; never on youth ≤19 (UI disabled, "too young for that") |
| Reassure | +3 morale if morale <50 else +1; clears `frozen_out` trigger for 3 wks | loyalty ≥70: +2 extra |

Hints in UI state direction honestly ("He'll take this well / badly /
unknown — scout his character first" when personality unknown).

---

## 13. Generated news

### 13.1 Model

```ts
interface NewsItem {
  id: number;               // slice: incrementing numeric id; dedupe by kind+season+week+playerId
  season: number; week: number;
  kind: "match" | "transfer" | "rumour" | "board" | "fans" | "player"
      | "training" | "youth" | "cup" | "legacy";
  importance: 1 | 2 | 3;    // 3 = headline treatment in UI
  headline: string;
  body: string;             // 1–3 sentences, may be ""
  playerId?: string; club?: string;
  reliability?: 1 | 2 | 3 | 4; // rumours only, §14
}
```

Stored cap 60 newest-first in `hub.news`; legacy mirror to `c.news` (§4.4).
Generation points: `hubOnMatchPlayed` (match report), `hubWeekTick`
(board/fans/player/training/youth), `hubWindowTick` + signing/sale hooks
(transfer), rumour engine (§14). Budget: **2–5 items/week** typical,
importance-3 at most 1/week except cup final/title/relegation weeks.
Dedupe by `id`; same story never twice.

### 13.2 Content rules per kind

- **Match report** (user match, always 1): headline from result shape
  (win margin, comeback from `LiveMatch` events if available, clean sheet,
  scorer brace/hat-trick, debut goal, milestone apps/goals). Body: scorers,
  table movement, next fixture. Quick-sim has scorers via fixture
  `scorers` strings; live has full events — template must degrade
  gracefully when only the scoreline is known. Around-the-leagues line:
  biggest result elsewhere that week (from `lastResults`), one line.
- **Transfer**: confirmed deals only (signings, sales, loans, renewals,
  free-agent departures) with fee/wage from state. AI deals: top 2 by fee
  per window tick, not the current 6-deal string dump.
- **Board**: confidence crossing thresholds (50/35/20 up or down),
  expectation met/missed at season review, ultimatum (§15). Quote is from
  "the board" as an institution, never a named real director.
- **Fans**: fanMood crossing bands (§15), youth debut, local-lad milestone
  (generated/youth players only — do not invent birthplaces for real
  players), attendance flavour tied to finance gates direction.
- **Player**: milestones (50/100/200 apps, 25/50 goals for the club —
  from `apps/goals` which are career-in-save), injury return, form streak
  (form ≥7.8), contract signed, discourse outcome (sanitised: "talks held",
  never verbatim dressing-room leaks unless choice was leak).
- **Training/youth**: plan completions, retrain complete, mentor pairing,
  academy pick debut, loan-watch roundup (weekly, one item max).
- **Cup**: draw/result lines may reuse `cups.ts` state; do not duplicate
  cup logic — read `c.cups` for round/winner only.

### 13.3 Template + variable system

- Banks: `Record<kind, Template[]>` where
  `Template = { id, when: (ctx) => boolean, headline: (ctx) => string,
  body?: (ctx) => string, importance }`. Selection: filter by `when`,
  seeded-pick weighted by specificity (templates matching rarer conditions
  — hat-trick, comeback, title — outrank generic win/loss).
- Minimum bank sizes at ship: match 24 (win/draw/loss × margin × context),
  transfer 10, board 8, fans 8, player 14, training/youth 10, press
  headlines 12 (§16). Muse owns copy; Claude owns the engine. No template
  may be the only option for a common event (rig checks repetition rate:
  same template ≤ 3 times/season for match reports in a 38-week sim).
- Variable whitelist (only these may be interpolated): player name, club
  names, scoreline, scorer names/minutes, table position, points, fee,
  wage, contract years, age, position label, form/morale bands (not raw
  hidden axes), competition name, week/season labels, manager name.
  Anything else needs a spec amendment.

### 13.4 No invented real-world claims (hard rule)

Generated text must never assert real-world facts about real people:
no family, health beyond in-sim injuries, beliefs, scandals, quotes
presented as real, birthplace, or off-pitch conduct. Personality copy is
framed as in-game scouting opinion. Rumours are labelled rumours with
reliability tiers and resolve as true/false **within the save**. Fictional
outlets/sources only (invented mastheads, §14). When in doubt, the template
is cut. This rule outranks flavour.

---

## 14. Transfer rumours with reliability tiers

```ts
interface Rumour {
  id: string; season: number; week: number; expiresAbsWeek: number;
  playerId: string; fromClub: string; toClub: string; // toClub may be userClub
  feeHint?: number;           // £m, rounded, may be wrong by tier
  tier: 1 | 2 | 3 | 4;        // 1 strongest
  source: string;             // fictional masthead
  truth: boolean;             // hidden; drives resolution + calibration
  state: "live" | "happened" | "dead";
}
```

- Generation: in windows (pre-season, January, plus 2 weeks either side)
  0–2/week; outside windows 0–1/week and only about wantaway/expiring
  players. Subject selection weighted: wantaway, contract ≤1, listed,
  rating ≥82 at a smaller club, user star (ambition-driven), AI star
  moving between AI clubs (world feels alive). `toClub` must be plausible:
  league tier ≥ fromClub tier − 0.5, balance > feeHint × 0.5 (reuse
  `LEAGUE_TIER`/balance checks from `aiTransfers`).
- Truth model: first decide truth by tier, then generate text.
  Tier 1 "Strong word" truth 85%, tier 2 "Credible links" 60%, tier 3
  "Paper talk" 35%, tier 4 "Agent noise" 15%. If true, the move is
  *seeded into the world*: for AI→AI, bias next `aiTransfers` to execute
  it (phase 3; until then truth = "interest was real" and resolution
  checks whether any move/offer happened); for user player, generate a
  real offer via existing `makeOffer` path within 2 weeks; for user
  target, rival bid pressure (price +10% note / competing club line) —
  never silently block the player's own bid.
- Resolution at expiry (2–4 weeks): `happened` if player club changed to
  `toClub` or offer arrived; else `dead`. News follow-up one-liner for
  tier 1–2 only. `stats.rumoursTrue/False` feed a "Rumour mill accuracy"
  line in News sub-view per source (fictional mastheads with fixed tier
  personalities: e.g. one tier-1-leaning broadsheet, one tier-4 tabloid).
- UI: rumour items visually distinct (dashed ticket border, "RUMOUR"
  kicker, tier label in words). Never present a rumour as a done deal.
  Player page shows live rumours about him; morale effect: tier 1–2 rumour
  about a user player with ambition ≥65: +2 morale (flattered); loyalty
  ≥72: −2 (unsettled by noise). Once per rumour.

---

## 15. Board and fan pressure

Board confidence exists (`club.confidence`, `boardCheck`, sacking rule).
Enrichment adds fan mood and makes pressure legible; it does not add a
second sacking route.

```ts
// hub.fanMood 0–100, init 60 (slice default); bands: >=75 "Buzzing", 60–74 "Behind you",
// 45–59 "Patient", 30–44 "Restless", <30 "Turned"
fanTarget = 52
  + resultsTerm    // pts/game last 6 vs expectation pace: -16..+16
  + styleTerm      // goals for/game last 6: (gf-1.3)*6 cap ±8; attacking mentality +2 if scoring
  + youthTerm      // youth (<=21) minutes share: +0..+6
  + starTerm       // sold a star (top-3 rating) this window: -8 decaying; signed rating>=82: +6 decaying
  + boardGapTerm   // (confidence - 55) * 0.15 cap ±6 — fans and board roughly align, not lockstep
fanMood += clamp((fanTarget - fanMood) * 0.22, -4, +4) weekly
```

- Effects (bounded, legible):
  - Finance seam: gate income multiplier `1 + (fanMood-55)/100 * 0.16`
    (±~7% max). Implement as a read in `finance.ts` weekly gates via
    exported `fanGateMultiplier(c)`; finance rig must still pass (§21).
    Owner: Claude (engine seam), Muse calibrates.
  - Board confidence drift: existing `boardCheck` gains
    `+ (fanMood-55) * 0.01` per week (max ±0.45) — fans nudge, results
    decide. Phase 5, rig-gated, sacking thresholds untouched.
  - Discourse/press triggers (§12, §16) and news (§13) read fanMood bands.
  - Job security display: Hub masthead shows Board % and Fans band side by
    side with one-line why each. "The board are calm. The fans are not."
- **Ultimatum** (legibility, not new punishment): when confidence ≤25,
  Hub shows "Board ultimatum: X points from the next 4" where X derives
  from the existing drift maths (points pace needed to lift confidence
  above 30). It is a forecast of the existing rule, labelled as such.
  Meeting it: news + confidence +4 (board backs off publicly). Missing it:
  no extra penalty beyond existing `boardCheck` — the forecast was the
  point.

---

## 16. Press conferences

- Trigger: at most **1 pending** (`hub.press`), generated in `hubWeekTick`
  for the *next* match or reacting to the last: big match (top-4 opponent,
  cup quarter-final+, relegation six-pointer by table gap ≤3 in bottom 6),
  star injury/return, wantaway saga, board pressure, title/promotion/
  relegation decided. Frequency target: 6–12/season. Skippable always;
  expiry at next match with **no penalty** (press is opportunity, not tax).
- Format: one question (template bank ≥12, variables whitelisted §13.3),
  three answers by tone:
  - **Measured** — small safe effects: fanMood +1 or board +1 by context.
  - **Fiery** — bigger swing: squad morale +2 if chemistry ≥60 else −2;
    fanMood +3 if fans already behind you, −3 if turned.
  - **Deflect / praise opponents** — board +2 (statesmanlike), fanMood −1
    if in a relegation fight ("too nice"), player-specific praise variant
    gives named player +4.
- Answering emits a press headline news item (importance 2) using the
  chosen tone; `stats.pressAnswered++`. Effects table is shown *after*
  answering ("The room liked that. Fans +2.") — learnable, not a slot
  machine, and hints before answering state direction ("Fiery: fires up a
  united dressing room; risky if it's fractured").
- No real journalist names, no real outlet names. "The local paper",
  fictional mastheads from §14 only.

---

## 17. Scouting reveals

- Two scout slots (`hub.scouts[0..1]`). Assignment:
  `{ kind: "player", playerId } | { kind: "position", pos, league? }`,
  set from Transfers tab player rows / Hub. Cost: wage-bill flavour only
  in phase 5 — if finance integration happens, flat era-scaled fee per
  week charged in `weeklyFinance` seam; until then free but slot-limited
  (the limit is the cost). Decide before shipping phase 5; do not ship
  half-charged.
- Player scouting: report level rises 1 per week assigned (max 3):
  - L1: trait labels (2 strongest), form/morale bands, contract/clause
    presence (not value).
  - L2: all trait labels, potential band (±4), wage demand estimate ±15%,
    injury history in-save (weeks missed this season — track via
    `hist`? No: derive from `injured` now + news; if unavailable, omit).
  - L3: personality bands, potential ±2, clause value if any, "would he
    come?" join-likelihood band reusing `resolveBids` joinP inputs
    (prestige gap, wage ratio at demand) shown as Keen/Open/Reluctant.
- Position scouting: after 2 weeks, shortlist of 3–5 players matching
  pos/league/budget filters (reuse `marketPlayers`), each at L1; refreshes
  monthly while assigned. This is a finder, not a cheat: same pool the
  Transfers tab already shows, ranked by scout's rating estimate with
  error band ±3 narrowing to ±1.5 at L3-equivalent tenure.
- Reports stored `hub.scouted[playerId] = { level, week, season }` only;
  contents derived from current state + level (no stale snapshots to
  contradict reality). LRU cap 80.
- Own-squad personality reveal (§6.1) is separate and free; scouts are for
  targets. Youth prospects: one scout slot may be assigned to "academy"
  in pre-season to narrow one prospect's rating range by 40% — ties into
  pick-one-of-three without removing the gamble. (Phase 5; needs
  `Prospect` range mutation guard so re-render doesn't re-narrow.)

---

## 18. Match-engine interface (Claude's build; this is the seam)

The match engine is Claude's first big build per the approved split. This
spec defines only the enrichment inputs/outputs so both builds compose.

### 18.1 Modifiers in (single capped seam)

```ts
interface MatchModifiers {
  att: number; def: number; all: number;  // rating points
  reasons: string[];                       // for UI "why" + rig logs
}
export function matchModifiers(c: Career, club: string): MatchModifiers;
```

Composition (user club; AI clubs get chemistry-only version):

```
all = chemMod (§8.3, -0.50..+0.33)
att = focusAtt (§11.1, -0.10..+0.15) 
def = focusDef (§11.1, -0.10..+0.15)
clamp each of att/def/all to [-0.6, +0.6]; clamp att+def+all influence
by scaling if |att|+|def|+|all| > 1.2
```

Applied inside `teamRatings` (or its match-engine successor) **once**.
Morale/form/fitness already enter via `effectiveRating` — discourse,
talks, and morale drift therefore already matter; do not add a second
morale term. Rig A/B (§21): enrichment on vs off over 300 seasons must
move user-club points/season by ≤ ±2.5 on average with a passive manager,
and a well-managed hub (settled XI, good morale) must beat a neglected
one by ≥ 1.5 points/season — felt, not decisive.

### 18.2 Out-of-position penalty (with retraining, §11.5)

In `effectiveRating` or `teamRatings`, per player vs slot position:
natural 0; secondary (`extra.sec`) −0.4; adjacent (D↔M, M↔F) −1.4;
far (D↔F, G↔any outfield, outfield↔G) −3.0. `autoPick`/`pickAI` must
become position-aware enough not to field far-OOP players when a natural
option exists (they already prefer natural; verify with rig). This is a
balance change: ship behind the same PR as retrain UI, with playthrough
rig comparison in the PR description.

### 18.3 Events out (engine → hub)

`MatchSummary` passed to hub each user match:

```ts
interface MatchSummary {
  competition: string;        // league name or cup label
  home: string; away: string; hg: number; ag: number; userHome: boolean;
  scorers: { playerId: string; club: string; minute?: number; assistId?: string }[];
  appeared: string[];         // user player ids who played
  injuredIds: string[];
  debutIds?: string[];        // first app for club (engine or hub derives from apps==1)
  comeback?: boolean;         // trailed by 2+ and got a result (live only)
  setPieceGoals?: number;     // only if engine tags them; optional forever
}
```

Quick-sim fills what it knows (scorers from fixture, appeared = XI);
optional fields absent is normal. Hub must never require live-only data.

### 18.4 Data-enrichment dependency (separate branch)

Another job enriches player data (height, foot, detailed position, caps,
club history). Hub consumes it **optionally**:

- Define a tolerant reader: `bioOf(playerId)` returning
  `{ heightCm?, foot?, detailPos?, caps?, clubs? } | null` wherever that
  branch lands its data. Hub code must compile and behave identically
  when every field is absent.
- Uses, in priority order: player-page display (height/foot/detail pos);
  retrain adjacency refinement (detailPos neighbours); set-piece focus
  flavour (tall XI); scouting report colour (caps/club history lines).
- Coverage gate: no mechanic may depend on bio data until coverage for
  the relevant league/season is ≥80% in the shipped dataset; below that,
  display-only with "not recorded" states. Never invent bio values.
- Merge order: whichever branch lands second rebases; hub must not edit
  dataset JSON or build scripts.

---

## 19. UI and copy standards

- Programme print only: `.panel`/`.ticket` cards, ink keylines, flat
  colour blocks (red/navy/green/mustard), halftone where the masthead
  already uses it, hard shadows, Barlow Condensed headlines uppercase.
  No gradients, glow, glass, emoji icons, or stock-photo anything.
- Bars: flat block fill in `--profit`/`--mustard`/`--loss` by band, ink
  border, numeric label always present. Arrows ▲▼— are text, allowed.
- Copy voice: local-paper / dressing-room plain English, short sentences,
  no AI gloss ("delve", "landscape", "crucial" banned in templates).
  Every mechanic explains itself in one line where it is used.
- All interactive elements are real `<button>`s with `aria-pressed` /
  `aria-label` following `Manager.tsx` patterns; 44 px min tap height;
  Hub usable one-handed; no hover-only information.
- Empty states written, not blank: news ("Quiet week. The local paper is
  filling space with darts."), discourse ("No knocks on your door."),
  contract watch ("No contract fires. Enjoy it while it lasts.").

---

## 20. Weekly tick order (exact)

In `postWeek`, after existing recovery/finances/develop/board steps:

```
1. hubWeekTick(c, ctx):
   a. ensureHub; record xiHistory, formHist, hist snapshots (week%4)
   b. morale drift (§6.2) user squad
   c. fanMood update (§15); threshold news
   d. promises check (§12.3); expiry of discourse/press
   e. training: focus effects, plans, retrain progress, rehab (§11)
   f. match report + player/board/fans news (§13) from ctx summary
   g. rumour generation/resolution (§14) [window-aware]
   h. discourse trigger evaluation → maybe 1 new event (§12)
   i. press trigger for next match (§16)
   j. scouting progress (§17)
   k. caps/pruning (§4.4); legacy c.news mirror
2. existing season-end handling (endSeason) — hub season review news is
   generated in hubSeasonStart from history, not here, to avoid ordering
   fights with endSeason's own inbox/news writes.
```

`hubWindowTick` (from `advanceWeek`): rumours, contract discourse,
scouting, promise checks. No morale drift/fan update (no match played).
`hubSeasonStart`: reset signings/xiHistory/focusWeeks (trainingFocus itself carries over), loan-return
discourse candidates, season-review news (expectation vs finish, top
scorer, development riser of the season from `hist`), fanMood re-centre
toward 55 by 30%, captain validity check.

Idempotency: calling `hubWeekTick` twice for the same week (reload edge)
must not double-apply. Guard with `hub.lastTickAbsWeek`; if equal, return.
Same for window tick with `c.clock`.

---

## 21. Rig tests (`scripts/hub_rig.ts`, owner Muse)

Headless, `tsx`, same style as `finance_rig.ts`: issue list, nonzero exit
count printed as `HUB RIG: clean` / `HUB RIG: N issues`. Add
`"rig:hub": "tsx scripts/hub_rig.ts"` to `package.json` scripts (only
package.json change allowed in this work). Auto-manager policies:
passive (never opens Hub), active (resolves discourse with first choice,
sets focus rotation, praises monthly), neglectful (sells captain, freezes
star, ignores promises) for A/B bars.

| # | Check | Pass bar |
|---|---|---|
| 1 | Old save: delete `hub`, load, play 4 weeks, save, reload | No throw; metrics identical pre/post reload; news backfilled |
| 2 | Corrupt save: delete each `hub` sub-field in turn | `normalizeHub` repairs; no throw |
| 3 | Tuple round-trip with `clause/joined/sec` set | Values survive; absent keys stay absent |
| 4 | Save size delta after 2 seasons vs hub-disabled | ≤ 60 KB (§4.4) |
| 5 | Determinism: same seed + same actions twice | Identical news ids, discourse kinds, personalities |
| 6 | Personality distribution, 5,000 players | Each axis mean 47–53, sd 11–17, <1% at bounds |
| 7 | Morale explanation integrity | Terms sum to target ±0.5 for sampled players; drift within ±2.5 |
| 8 | Morale bounds over 300 seasons (10 clubs × 30 or equiv.) | No NaN; squad avg morale 45–80 in ≥95% of weeks; wantaway count sane (≤6/club) |
| 9 | Discourse frequency | 14–24 events/season active policy; ≤3 active ever; expiry always resolves; no player >6 events/season |
| 10 | Promise integrity | Every promise reaches kept/broken by due+1; broken-promise morale hit applied once |
| 11 | News budget + repetition | 2–5 items/week median; importance-3 ≤1/week outside finals; same match template ≤3/season; zero duplicate ids |
| 12 | Rumour calibration, 1,000 generated | Truth rate per tier within ±10pp of 85/60/35/15; resolution state always terminal by expiry |
| 13 | Training A/B: youth focus+plans vs balanced, 100 runs | Age≤21 rating gain +0.4..+1.2/season vs control; injury rate within +15% relative; fitness focus cuts tired-XI weeks ≥20% |
| 14 | Retrain: D→M completes | 8–16 weeks typical; OOP penalty applied pre-completion, secondary penalty after (when §18.2 live) |
| 15 | Chemistry bounds + effect | 5–97 always; settled-XI policy chemistry ≥15 pts above churn policy by week 20 |
| 16 | Match seam A/B (§18.1) | Passive enrichment on/off Δpts/season within ±2.5; active vs neglectful ≥ +1.5 pts/season |
| 17 | Fan/board: gate multiplier | Within 0.93–1.07 always; finance rig still clean; sacking rate vs base within ±20% relative over 300 seasons |
| 18 | Clause forced sale (§9.3, phase 5) | First rejection costs morale + wantaway; second trigger same window auto-accepts; never triggers below clause |
| 19 | Scouting | Level caps at 3; report bands always contain true value (potential/demand) in 500 samples |
| 20 | Performance | `hubWeekTick` < 5 ms avg in rig; full manager rig runtime +<25% |
| 21 | Existing rigs | `rig:manager`, `rig:playthrough`, finance/cup rigs, `typecheck`, `build` all clean |

Rig output prints the measured numbers, not just pass/fail, so balance
drift is visible in PRs (playthrough rig style).

---

## 22. Phasing, owners, dependencies

Each phase is one PR (or a small stack), Mason merges, other builder
reviews. No phase may break §21 bars 1–5, 20–21.

| Phase | Contents | Owner | Depends on |
|---|---|---|---|
| P0 | First slice (parent, in flight): Hub tab, derived metrics, news from existing state, focus picker, discourse morale choices | Parent/Muse | — |
| P1 | `HubState` + normalize/migrate + seeded RNG + personality + morale drift + squad hub read model + captain/status/chemistry + arrows/hist + Hub UI per §7.2 | Claude engine, Muse UI | P0 |
| P2 | Discourse engine full catalogue + promises + talks (§12) | Claude engine, Muse copy | P1 |
| P3 | News generator + template banks + rumours (§13–14) | Claude engine, Muse copy/data | P1 (P2 for discourse-outcome news) |
| P4 | Training focus effects + individual plans + mentors + loan watch + retrain progress (§11; penalty flag off) | Claude | P1 |
| P5 | Board/fan pressure + gate seam + press + scouting + clause mechanics + renewal terms (§9.2–9.3, §15–17) | Claude seams, Muse calibration/UI | P3, finance rig green |
| P6 | Match seam live: chemistry/focus modifiers + OOP penalty (§18.1–18.2) | Claude (with match-engine build), Muse A/B rig + balance sign-off | Match-engine build; P4 for retrain |
| P7 | Bio-data display + adjacency refinement (§18.4) | Muse | Data-enrichment branch merged + coverage gate |

Conflict avoidance: `career.ts` and `Manager.tsx` are the hot files.
Phases touch them only at §3.3/§3.4 points; rebase before opening each PR;
if the match-engine build is mid-flight in `career.ts`, P6 waits or lands
as part of it — coordinate, don't race. Dataset files are read-only for
all phases except P7's reader.

Definition of done per phase: rig bars for that phase green with numbers
in the PR description; old-save test; 360 px screenshot or device check
for UI phases; copy pass against §13.4/§19; spec corrections noted if
numbers changed during tuning.

---

## 23. Open decisions for Mason (defaults assumed above)

1. Eight tabs with horizontal scroll (§3.4) vs Hub absorbing Office.
   Default: scroll.
2. Clause forced-sale rule (§9.3) — real-football harshness, capped at
   one rejection per window. Default: as specced, phase 5.
3. Scout cost (§17): free-but-slot-limited vs weekly fee. Default: free
   until phase 5 decision.
4. Press frequency 6–12/season, always skippable (§16). Default: as
   specced.

None of these block P1–P4.

---

## Appendix A. Worked example (one week, P1–P3 live)

Leeds, 2000/01, week 14. XI morale avg 58, chemistry 61 "Gelling"
(continuity +11, morale −1, leadership +3, one wantaway −4). Star striker
contract = 1, wage 62% of demand → contract watch severity 3, attention
item #1. `contract_demand` discourse fires; manager promises renewal talks
(due January +2). News: match report (2–1 win, brace headline template),
rumour tier 3 linking striker abroad (truth=false, expires week 17, dies
quietly, accuracy line updates), fans item (fanMood crossed 60, "Behind
you"). Training focus attack week 2: att seam +0.15 (P6), forwards form
drift +0.03. Youth prospect on finishing plan + mentor: arrow ▲ from hist.
Promise appears in Hub with countdown; renewing in January keeps it
(+6 morale, news line); ignoring it breaks in February (−10, 40%
wantaway roll) — all legible before it happens.

## Appendix B. Constants index (single place to tune)

Morale drift cap ±2.5/wk, target base 62 · chemistry match mod
(chem−60)/100×0.9 · seam caps ±0.6 each, Σ1.2 · OOP −0.4/−1.4/−3.0 ·
status minutes 0.80/0.60/0.35/0.20/0.10 · discourse 1 new/wk, 3 active,
expiry +2 wks · promises max 5, broken −10 (−16 pathway) · news 2–5/wk,
cap 60 · rumour truth 85/60/35/15 · fan gate ±7% · plans max 6, bonus cap
+0.10/cycle · retrain +6–10/wk · scouts 2 slots, L3 max · save delta
≤60 KB. Tune only with rig numbers attached.

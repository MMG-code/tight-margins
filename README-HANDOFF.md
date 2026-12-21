# Tight Margins — full game handoff package

Prepared 2026-12-21 for Mason, to hand the complete game to Claude
(or any other builder) and continue development there.

## What this is

Two football games sharing one historical dataset, in one React +
TypeScript app, designed mobile-first with a printed matchday
programme identity (paper/halftone, ink keylines, flat red/navy/
green/mustard blocks, hard offset shadows — deliberately not glossy
"AI-looking"; the owner explicitly rejected that direction).

1. **Tight Margins (the duel)** — two managers (pass-and-play or vs
   CPU) build a team from sealed cards over seven seasons
   (1992/93–2025/26): you see the price and a handful of real metrics
   from that season, different on every card, but not the name.
   Classic mode (whole team up front, transfer window every season)
   and One-a-Season (one position per season, identities sealed until
   full time, swaps only to leftovers from the original page).
   7-a-side (1-2-2-2 + manager) or 11-a-side. Five toggleable league
   packs (Premier League, La Liga, Bundesliga, Serie A, Ligue 1),
   toggleable era packs, manager wages + trophy bonuses, extra clues
   for cash, final score = cash + team value.
2. **The Long Haul (manager mode)** — take over any club in ten
   divisions (Premier League, Championship, League One, League Two,
   La Liga, Bundesliga, Serie A, Ligue 1, Eredivisie, Scottish
   Premiership) from any season 2000/01–2024/25, manage up to 25
   seasons. Real players enter at their real clubs in their real
   years and retire on schedule; from takeover careers diverge.
   Linked English pyramid with real promotion/relegation/play-off
   rules, live match sim in 15-minute phases with substitutions and
   touchline tactics, drag-and-drop team management on a pitch view,
   negotiated transfers (bids answered a week later, counter-offers,
   wage/contract negotiation, refusals, transfer-listed players, free
   agents), contracts/renewals, loans (max 3 out), sealed
   pick-one-of-three youth academy, board expectations/sacking/job
   offers, energy/fitness/form/morale, weekly training intensity.

## Contents

```
client/src/App.tsx        Duel UI + home + Data Lab (~2,200 lines)
client/src/Manager.tsx    Manager mode UI (~1,200 lines)
client/src/game.ts        Duel engine (pure TS, no framework deps)
client/src/career.ts      Manager engine (pure TS, no framework deps)
client/src/theme.css      Programme design system (Tailwind v4 tokens)
client/src/api.ts         Typed RPC client (platform SDK — see below)
client/src/main.tsx       React entry (platform SDK bits — see below)
client/src/data/players.json       12,581 players, 55,877 player-seasons (7.4 MB)
client/src/data/championship.json  Championship squads (0.7 MB)
client/src/data/leagues.json       L1/L2/NL/SC squads (1.8 MB)
client/src/data/managers.ts        Curated manager pools + trophy tables
server/src/actions.ts     Save/load actions (matches + careers tables)
server/src/schema.ts      Drizzle schema (2 tables, JSON state docs)
drizzle/*.sql             Migrations 0001–0005
scripts/build_dataset.py       Rebuilds players.json from sources
scripts/build_manager_data.py  Rebuilds championship.json
scripts/build_leagues_data.py  Rebuilds leagues.json
scripts/test_rig.ts        Duel balance rig (300 games/config default)
scripts/manager_rig.ts     Manager structural rig + pyramid/live checks
scripts/playthrough_rig.ts 360-career deep playthrough (see report)
DATA-PLAN.md              Full provenance: every source, test, decision
PLAYTHROUGH-REPORT.md     Latest 360-career + 800-duel audit results
icon.webp                 App icon (soccer ball — owner insists)
space.json / package.json / tsconfigs / bunfig.toml
```

## Architecture — the important bit

**The engines are pure TypeScript with zero framework dependencies.**
`game.ts` and `career.ts` import only the JSON datasets and each
other. All rules live there; the React UI and the headless rigs drive
the same functions. Porting = keep those two files + data, rebuild
the shell around them.

State shapes:
- Duel: `GameState` in game.ts, serialized as JSON into the
  `matches.state` column; summary columns power history/resume.
- Career: `Career` in career.ts; `serializeCareer()` compacts the
  ~4,800-player world to ~1.8 MB JSON (tuple-encoded players,
  fixtures as tuples); `deserializeCareer()` + `normalizeCareer()`
  load old saves forward-compatibly. Stored in `careers.state`.
- Autosave after every action; continue-career on the home screen.

## What is NOT in the package (and how to recreate it)

- **The hosted runtime** (`@hatch/space-sdk`): this was built inside
  Muse's Spaces platform. The SDK provides `createActionClient`
  (client→server RPC), `defineAction` (server actions), the query
  client, safe-area scrim, and the bundler (`client/build.mjs`).
  It is **not** included and won't resolve from npm.
  To run standalone, replace three small seams:
  1. `client/src/api.ts` — swap `createActionClient` for your own
     fetch/localStorage implementation exposing the same 8 methods:
     listMatches, getMatch, saveMatch, deleteMatch, listCareers,
     getCareer, saveCareer, deleteCareer (signatures in
     `server/src/actions.ts`). A localStorage/IndexedDB version is
     ~50 lines and needs no server at all.
  2. `client/src/main.tsx` — use a plain `QueryClient` from
     @tanstack/react-query and drop `SafeAreaTopScrim` (or keep a
     CSS safe-area padding).
  3. Build with Vite or Bun directly: entry `client/src/main.tsx`,
     Tailwind v4 plugin, JSON imports enabled. The datasets are
     large (9.9 MB total JSON); code-split manager data if bundle
     size matters.
- **Mason's saves** (`app.db`, 3.2 MB SQLite): deliberately excluded —
  they are his personal game history. Schema is in
  `server/src/schema.ts` + `drizzle/`; a fresh DB starts empty and
  both games work from zero. If he wants his Leeds career migrated,
  the `careers.state` JSON can be exported row-by-row and imported
  into whatever store replaces it — ask him.
- **Secrets/credentials**: none exist in this codebase. No API keys,
  no external calls at runtime; the dataset is baked in. The only
  network reference is Google Fonts (Barlow / Barlow Condensed) in
  theme.css.
- `node_modules`, build output, audit screenshots: excluded,
  regenerable.

## Running the rigs (no platform needed)

```bash
bun scripts/manager_rig.ts            # structural + pyramid + live + swaps
bun scripts/playthrough_rig.ts 360    # deep playthrough (~7 min)
bun scripts/test_rig.ts classic 7 300 # duel balance, per config
bun scripts/test_rig.ts progressive 11 300
```
Rigs import only the engines + data, so they run anywhere Bun/Node
with TS support runs. Keep them green after any engine change —
that discipline is how this game stayed stable.

## Data provenance (summary; full detail in DATA-PLAN.md)

- Premier League stats: official PL API (footballapi.pulselive.com),
  1992/93–2025/26. Other leagues + Championship/L1/L2/NL/SC:
  salimt performances tables. Market values: Transfermarkt datasets
  (dcaribou, CC0) from Oct 2004; **pre-2004 values are modelled
  estimates** (performance percentile + age curve + era scale),
  labelled "est." in game — the owner approved rough guesstimates
  for the 90s. xG/xA: Understat mirror, 2014/15+.
- Ratings in manager mode are a derived model (market value prior +
  appearances/goals + future-peak potential hint), not a scouting
  database. Known gaps: early-90s coverage thin outside England
  (some stars missing, e.g. Matthäus, Baggio), League One/Two
  records start 2004/05 (earlier seasons seeded and labelled),
  2000–04 Division One squads partly reconstructed, no cups yet,
  foreign second tiers not simulated.

## Design intent (owner's words, distilled)

- Looks human-designed, printed-programme, colourful but flat;
  motion small and purposeful; never glossy AI gradients/foil.
- Mobile-first, thumb-reach controls, sticky status (budget/board/
  notifications always visible), autosave + obvious way back in.
- Nothing instant in transfers: bids take a week.
- 15-minute match phases are the liked rhythm.
- Drag player dots on the pitch to swap; tap-to-swap fallback;
  dragged icon sits exactly under the thumb.
- Real players at real clubs in real years is the soul of manager
  mode; careers diverging from there is the game.
- Ambition: app-like quality, eventual App Store. Engines are
  already portable; a native shell mainly needs the save layer.

## Suggested next steps (from the playthrough audit)

Cup competitions; wage-bill/FFP pressure; firmer board sackings
(only 12 in 360 careers); scouting reports; season awards; duel
balance pass (cheap-and-young is the strongest simple strategy,
manager wages run at a loss for non-genius play).

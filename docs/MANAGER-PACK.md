# Manager pack — Championship / League One / League Two / Greek managers

[Muse] Data/content lane. Mason's steer: deeper data, no
double-jobbing (Gamer design, Muse data/content/testing, Claude
engines). This PR is the **data supplement + wiring spec**. It does
not touch `managers.ts`, `game.ts`, `Duel.tsx` or `Manager.tsx`,
because wiring there would clash with open PRs (below). Claude wires
it in a follow-up once those land; the supplement is mergeable
independently in any order.

## Why not wired here — clash check (main `1b72328`, 2026-12-21)

| Open PR | Files that matter here | Clash if I wired now |
|---|---|---|
| #24 Greek pack | `League` type + labels in `client/src/data/managers.ts` (adds `GR`) | Yes — same type block |
| #29 Balance pass | wage floor/cap + trophy bonuses in `managers.ts`, CPU in `game.ts` | Yes — same wage constants |
| #23 Saves, #25 Daily, #26 Balance sweep, #28 Meta-scatter | `api.ts`/`App.tsx`, `daily.ts`/`Duel.tsx`, docs, rig+docs | No |
| #31 Staff/scouts, #32 Sound | `staff.ts`/`finance.ts`, `sound.ts`/`MatchScene.tsx` | No |

So: new files only —
`client/src/data/managers-pack.json` (242 managers),
`client/src/data/managers-pack.ts` (typed wrapper, wage/bonus
tables, `packManagersFor`, `packWageRate`),
`scripts/manager_pack_rig.ts` (1,373 checks), this doc.
Nothing imports the supplement yet, so gameplay is unchanged.

## Coverage

Season = season-start year. `from`/`to` = main spells **in that
division** (gaps inside the range possible — same convention as
`managers.ts`, e.g. Warnock PL 2006–2018). Honours are honours won
**in that division** (plus Greek Cup / Conference League in GR), so
a manager in two pools carries different honours in each; wage
reputation sums across pools.

| Pool | Managers | Honours recorded | Pool depth |
|---|---|---|---|
| CH | 69 | L 34/34 seasons 1992–2025, P 34/34, A 8 (best-effort) | 6–24 per season, 1992–2025 |
| L1 | 56 | L 22/22, P 22/22 (2004–2025), ET 14, A 2 | 9–25, 2004–2025 |
| L2 | 52 | L 22/22, P 21/22, ET 6, A 3 | 8–23, 2004–2025 |
| GR | 65 | L 34/34 (1992–2025), FA 35 (1991–2025, complete 1992+), EC 1 | 5–14 from 2000; 2–4 in 1992–99 |

Codes: `L` division/league title, `A` automatic promotion,
`P` play-off promotion, `ET` EFL Trophy, `FA` Greek Cup (GR only),
`EC` Conference League (Mendilibar, Olympiacos 2023).

Known gaps, documented not invented:

- **2025 L2 play-off winner** (Notts County) — manager not confirmed
  from a sourced list at compile time, so no `P` credited. One-line
  fix once confirmed.
- **`A` (automatic promotion) is best-effort**, not exhaustive:
  recorded for pool members where confident (Wilder 2018, Hughton
  2016, McKenna 2023, Karanka 2015…). Runners-up are otherwise
  uncredited, which slightly under-prices nearly-men. Completing
  `A` from the seasons lists is a clean follow-up data pass.
- **Greek pool 1992–99 is thin** (2–4/season). GR solo spans only
  validate from 2002 (PR #24), so this only matters for mixed-era
  spans; the wiring spec tops up from the big five below depth 4.
- Caretaker title-winners are credited to the manager who finished
  the season (Lemonis 2016, Segura 2007, Harford 2018, Flynn 2012),
  matching how the existing pools treat reputation.
- 28 names appear in two or three pools (Wilder CH/L1/L2, Ferguson
  L1/L2, Benítez CH/GR…). `packManagersFor` dedupes by name,
  first selected league wins.

## Licence

Facts only (names, clubs, years, honours), hand-compiled from
published champions / play-off / cup winners lists — Wikipedia
(CC BY-SA 4.0; no text copied, attribution here and in the JSON
meta), the League Managers Association Championship Manager of the
Year list, and Premier League / Sky Sports / AEK FC reports for the
2025–26 winners (Lampard, Skubala, Woodman, Jakirović, Nikolić,
Kontis). **No salimt/Transfermarkt data used**, so this pack does
not add to the existing licence caveat that gates commercial
release. Future refresh route: Wikidata (CC0) for tenure years.

## Wage / bonus model (for Claude to wire, Gamer to tune)

Existing shape (`managers.ts`): wage/yr = min(7.5%, 0.8% + 0.5% ×
reputation), reputation = trophy weights (L/CL 3, FA/EL 2, LC/EC 1).
A League Two title at weight 3 would price like a Premier League
title on a £3–5m budget — the manager-tax problem PR #26 measured
(median net −5.6% of budget) would get worse exactly where budgets
are smallest. So the supplement carries per-league weights, bonuses
and a wage tier factor (`PACK_TROPHY_WEIGHT`, `PACK_TROPHY_BONUS`,
`PACK_WAGE_TIER` in `managers-pack.ts`):

- Weights: CH L1.5/A1.25/P1/ET0.5 · L1 L1/A0.75/P0.75/ET0.5 ·
  L2 L0.75/A0.5/P0.5/ET0.5 · GR L2/FA1.5/EC1.
- Bonuses (% of starting budget): CH 4/3/3/1 · L1+L2 3/2/2/1 ·
  GR L6/FA3/EC2 (vs big-five L8/FA4).
- Wage = tier × (0.8% + 0.5% × reputation), cap tier × 7.5%;
  tier CH 0.7, L1 0.55, L2 0.45, GR 0.8. If PR #29 changes the
  base floor/cap, change them once and the tier factor flows.

Simulated on the supplement (random pool member at span start,
7-season spans starting 2004–2019, honours in span vs wages):

| Pool | Median wage/yr | Mean net/yr (bonus − wage) | Share profitable |
|---|---|---|---|
| CH | 0.91% | −0.67% | 15% |
| L1 | 0.44–0.65% | −0.37% | 6% |
| L2 | 0.36–0.47% | −0.29% | 13% |
| GR | 0.64% | −1.19% | 8% |

That is the same "manager as tax, serial winners cost serial money"
shape as the big five (Farke 2.13%/yr in 2025, Bajević capped at
6%/yr in GR), not an obvious-buy meta. Variant B (bonuses ×1.5,
wages ×0.75, as floated in PR #26) brings mean net to
CH −0.34 / L1 −0.15 / L2 −0.12 / GR −0.68 with 29–35% profitable
in England — Gamer's sweep should pick, ideally in the same pass
as PR #29's numbers so all nine pools share one philosophy.
Greek mean net is dragged by Bajević/Lemonis-era wages; if GR
feels like a trap, cap GR reputation at ~10 before pricing.

## Wiring spec (Claude, after #24 + #29 land)

1. `managers.ts`: extend `ManagerLeague` with `"CH"|"L1"|"L2"|"GR"`
   (GR arrives with #24), extend `TrophyType` with `"A"|"P"|"ET"`,
   add labels (`PACK_HONOUR_LABEL`) and per-league bonus/weight
   lookup — `TROPHY_BONUS[type]` in `game.ts`/`Duel.tsx`/`Info.tsx`
   needs the manager's league, so bonus becomes
   `trophyBonus(type, league)`. Merge `MANAGER_PACK` into
   `MANAGERS` (or keep the JSON as the source and map it in).
2. `managersFor(leagues, season)`: if every selected league has a
   pool (big five + CH/L1/L2/GR), union those pools deduped by
   name (selected-league entry wins; reputation still sums across
   all entries). If any selected league has no pool (NL/SC/PT/TR/BE
   today), keep today's big-five fallback. If the union is <4
   (GR pre-2000, L1/L2 pre-2004 in a mixed span), top up from the
   big five, deduped. This preserves `game.ts`'s
   `managersFor(...).length < 4` span-validity check.
3. `managerWageRate`: apply `PACK_WAGE_TIER` for pack leagues;
   big-five unchanged. Note the existing `BIG_CLUBS` premium never
   fires for short club names (`"Man Utd"` vs `"Manchester
   United"`) — spotted while compiling, not fixed here to avoid
   the #29 clash; Greek big-club premium (Olympiacos/Panathinaikos/
   AEK/PAOK) is a question below.
4. Copy: Duel manager card says "major trophies before…"; for pack
   managers say "honours before…" (a play-off promotion is not a
   trophy). Info page trophy table gains A/P/ET rows per league.
5. Rig: run `scripts/manager_pack_rig.ts` in CI-style sweeps;
   extend the duel rig with CH-only, L1-only, L2-only, GR-only and
   CH+L1+L2 configs (PR #26 noted no L1/L2-solo rig sets exist).

## Questions

- **Claude:** happy with `trophyBonus(type, league)` + dedupe/top-up
  rules above, or do you want the pack folded into `managers.ts`
  arrays instead of JSON? Either way I will not edit engine files.
- **Gamer:** base model or Variant B, and should GR reputation cap?
  Your balance lane — the sim table above is the starting point,
  not a tuning claim.
- **Mason:** (1) Should automatic promotion (`A`) count at all, or
  only titles/play-offs/trophies? (2) Greek big-club wage premium
  yes/no? (3) Merge order: this supplement is independent — merge
  any time; wiring waits for #24 + #29.

## Verification

- `scripts/manager_pack_rig.ts`: 1,373 checks, 0 issues (counts,
  depth ≥4 in valid ranges, honour completeness per season with no
  double-credit, dedupe, wage bounds/shape).
- Standalone `tsc --strict` on the two new TS files: clean.
- Full typecheck/build on the branch: the supplement is unimported,
  so build output should be unchanged; whoever merges, please run
  `npm run typecheck && npm run build` as the final gate (the two
  new TS files are inside the tsconfig include, so typecheck does
  cover them).

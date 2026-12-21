# Balance sweep — 2026-12-21 (Muse, batch 4)

Evidence run on merged `main` (`6d3a6e2`: manager-enrichment, league-packs,
manager-complexity, data-reconciled, improvement-audit, cup-by-link and
takeover-ledger all in). Mason's direction: keep improving, wonder game,
questions back to Claude/Gamer, no double-jobbing. This is evidence and
ranked proposals only — no tuning code. Gamer's `gamer/balance-and-qa`
branch is the tuning vehicle; Claude owns engine levers; Mason already
decided cheap-and-young should be made "a little bit weaker" (Issue #1,
19:16), so this doc proposes the lever, not the question.

## What ran

- Duel rig (`scripts/test_rig.ts`), 1,200 games per config, 7,200 total:
  Classic 7, Classic 11, One-a-Season (progressive) 7, One-a-Season 11,
  plus `RIG_EXTRA=1` Classic 7 and One-a-Season 7 (Championship and the
  other extra packs in the mix). Four strategies rotate in pairs:
  cpu (the shipped CPU), random, cheapYoung (cheapest player aged ≤25,
  sell at 30+), genius (future-seeing oracle, ceiling check only).
- Manager rig, finance rig (40 careers × 3 seasons; a 150-career run
  was abandoned after ~13 min with no output — the rig prints nothing
  until the end, see rig fixes), playthrough rig (120 careers × 2
  seasons, Gerrard nurture/ruin tail cut for time; prior result stands)
  — Long Haul section below. Career rigs run ~4–7s per career-season
  on shared CPU, which caps sweep size; duel rig is ~30× cheaper.
- Two analytic probes (not committed): manager wage/bonus expected value
  over every manager-span 1995–2019, and lower-league budgets/pool
  depth/value growth by age band.

Headline: **7,200 duel games, 0 soft-locks, 0 negative-cash games.**
The game is structurally sound; the balance issues are feel issues.

## Duel: head-to-head is the honest read

Overall win% mixes in the unbeatable genius, so pairwise matters.
CPU win rate vs each strategy (n=200 per pair per config):

| Config | CPU vs random | CPU vs cheapYoung | CPU vs genius | cheapYoung overall | CPU overall |
|---|---|---|---|---|---|
| Classic 7 | 70.0% | 46.0% | 1.0% | 40.7% | 39.0% |
| Classic 11 | 75.0% | 37.0% | 0.0% | 44.3% | 37.3% |
| One-a-Season 7 | 63.0% | 31.5% | 1.5% | 49.7% | 32.0% |
| One-a-Season 11 | 58.5% | 30.5% | 0.0% | 49.0% | 29.7% |
| Extra packs Classic 7 | 69.5% | 45.0% | 2.5% | 39.7% | 39.0% |
| Extra packs One-a-Season 7 | 60.5% | 32.0% | 7.0% | 44.8% | 33.2% |

Findings:

1. **Cheap-and-young is a mild edge in Classic 7 (54% vs CPU) and a
   solved game in One-a-Season (68–70% vs CPU) and Classic 11 (63%).**
   The earlier 300-game read (CPU 34.0%, cheap-and-young 44.7% overall)
   overstated Classic 7 and understated One-a-Season. Mason's "a little
   bit weaker" should be aimed at One-a-Season/11-a-side, not a blanket
   nerf that also flattens Classic 7.
2. **The CPU itself is weakest exactly there**: CPU beats random only
   58.5–63% in One-a-Season vs 70–75% in Classic. Part of the meta is a
   CPU that under-weights age/price when identities are sealed, not
   just a strong human heuristic. Strengthening the CPU (age term in
   `clueQuality`, price exponent in `cpuPickIndex`, progressive-only)
   weakens the meta against the CPU without punishing a human who
   discovered it against another human. That is the first lever to try.
3. **Era matters**: cheapYoung overall win rate by span decade is
   ~31–36% in 1990s spans, ~38–54% in 2000s, ~44–58% in 2010s across
   configs. Youth appreciation is a modern-data phenomenon (and 1990s
   values are rough estimates). A single global lever will over-correct
   the 1990s, where the meta is already weak.
4. **Genius ceiling 95.3–100%**: lowest in extra-pack One-a-Season
   (95.3%), i.e. sealed identities + smaller pools = real variance.
   Good — the wonder-game randomness lives there. Do not tune it away.
5. Average margins shrink in One-a-Season (£34.9m Classic 7 → £16.4m
   extra-pack One-a-Season 7, budgets differ so compare loosely) and
   swaps actually happen (4.2–4.4 per 7-a-side game, 7.9 at 11). The
   swap window is earning its keep.

Why cheap-and-young works, from the data itself (median value multiple
over 7 years, held to span end, disappearances count as 0):

| Pool | Age 18–21 | 22–25 | 26–29 | 30+ |
|---|---|---|---|---|
| Premier League | ×1.62 | ×0.53 | ×0.12 | ×0.12 |
| Championship | ×3.50 | ×0.82 | ×0.30 | ×0.36 |
| League One + Two | ×0.56 | ×0.38 | ×0.24 | ×0.24 |

Buying prime age and holding is value destruction; only youth
appreciates, and Championship youth appreciates most. Any lever that
distorts the value model fights the real data. Prefer CPU strength,
clue economics and budget shape (below) over value flattening. Note
the sale fee is the wrong lever: cheapYoung barely sells (0.6–0.9
sales/game in One-a-Season) — a higher `SALE_FEE` taxes traders, not
the meta.

Suggested target after tuning: cheapYoung vs CPU ~55–60% in
One-a-Season, ~50% in Classic 7. Still rewards the discovery, no
longer solves the mode. Gamer to sweep, Claude to implement CPU lever.

## Manager pick (duel): a tax, not a decision — quantified

Manager P/L per game is negative for every fair strategy in every
config (CPU −£1.8m to −£6.3m, random −£1.1m to −£5.4m, cheapYoung
−£0.7m to −£2.8m; only genius positive, +£0.4m to +£2.0m). The CPU
loses most because it buys reputation (`priorTrophies` per wage),
which the wage already prices in.

Analytic check, every manager held a full 7-season span, 1995–2019
starts (1,698 manager-spans, net as % of starting budget):

- Median net **−5.6% of budget**, only **5.9% profitable**.
- Prior trophies 0: median −5.6%, 7.2% profitable (cheap lottery ticket).
- Prior trophies 3+: median **−37.1%**, 0.9% profitable. Serial winners
  are priced as a guaranteed loss: average bonuses 9.2% of budget over
  the span vs ~45.6% in wages (wage cap 7.5%/yr).
- Wage formula today: base 0.8%/yr + 0.5% per reputation point, cap
  7.5%/yr; bonuses 8% title / 4% major cup / 2% minor cup.

Variants simulated on the same samples (club premium omitted, so
directional):

| Variant | Mean net | Profitable | Prior 3+ median |
|---|---|---|---|
| Current (approx) | −10.6% | 10% | −36.5% |
| A: wages ~halved (base 0.4, rep 0.25, cap 3.5) | −3.1% | 21% | −13.3% |
| B: A + bonuses ×1.5 | −1.0% | 24% | −11.6% |
| C: base 0.5, rep 0.2, cap 3.0, bonuses ×2 | +1.2% | 28% | −5.0% |
| D: base 0.3, rep 0.15, cap 2.5, bonuses ×2 | +3.4% | 30% | −1.5% |

Recommendation: **variant B/C territory** — mean near zero, cheap punt
stays a small-stakes lottery, big name stays a gamble with real upside
instead of a certain tax. Owner: Claude (engine constants in
`client/src/data/managers.ts`), Gamer sweep before/after, Mason picks
how generous. This also fixes the CPU indirectly: reputation buys stop
being automatic losses.

## Lower leagues (new L1/L2 packs): budget feel

Era budgets (`eraBudget`, 75th-percentile price per slot) and span
validity, all era packs on:

| Pool | Valid 7-season starts | Budget 2005 (7/11) | 2015 (7/11) | 2019 (7/11) |
|---|---|---|---|---|
| PL | 28 (1992–2019) | £35m/£50m | £65m/£105m | £150m/£230m |
| Championship | 15 (2004–2018) | £5m/£7m | £9m/£14m | £20m/£30m |
| League One | 15 (2004–2018) | £6m/£10m | £5m/£9m | £5m/£8m |
| League Two | 16 (2003–2018) | £4m/£6m | £4m/£6m | £3m/£5m |
| L1+L2 | 16 | £5m/£8m | £4m/£7m | £4m/£7m |
| PL+CH+L1+L2 | 28 | £10m/£16m | £14m/£20m | £25m/£35m |
| All 13 leagues | 28 | £13m/£20m | £17m/£30m | £35m/£55m |

Pool depth is ample (2015 L1: G34 D164 M153 F127; L2 similar), spans
validate cleanly from 2004. Three feel problems:

1. **Rounding is coarse at lower-league scale.** Budgets under £20m
   round to the nearest £1m — a 25% step on a £4m League Two budget,
   and the £3m floor binds (L2 2019). Use £0.5m steps under £20m.
2. **Clue floor bites.** `clueCost` is max(£250k, 1% of budget): 1% in
   the PL, but 5–8% of a League Two budget. Extra clues are
   effectively priced out of lower-league games. Scale the floor
   (e.g. max(£50k, 1%)).
3. **Mixed pools dilute the budget.** PL+CH+L1+L2 in 2015 budgets
   £14m vs £65m PL-only, because the 75th percentile is taken over a
   pool numerically dominated by lower-league players. A mixed English
   pyramid game quietly becomes a lower-league game where PL stars are
   unaffordable. Options: average per-league percentiles, weight by
   league, or label the budget tier in the menu so it reads as a
   deliberate mode. Owner: Claude (engine), Gamer (menu labelling/QA).

Also: L1/L2 (and CH/NL/SC/PT/TR/BE) still borrow the big-five manager
market (`managersFor` fallback, 62–75 managers available). A
lower-league manager pack would sell the fantasy; until then the wage
rebalance above matters double in small-budget games, where a 7.5%
wage is the same share but the names feel wrong. Question for
Claude/Gamer below.

Cheap-and-young in lower leagues: youth appreciation there is weak
(median ×0.56 L1+L2 vs ×3.50 Championship), so the meta should be
milder in L1/L2-only games and strongest in Championship games. The
extra-pack rig mixes CH with other packs, so a CH-only and L1/L2-only
rig slice is still missing — rig league sets don't include L1/L2 solo
at all. Add them (see rig fixes).

## Long Haul (manager mode)

Manager rig: pyramid/live-match clean (20/24/24/24, real movement
counts), Leeds/Fulham/Brighton careers no structural issues. Finance
rig: no invariant issues. Playthrough: issues none, all action paths
covered. Structurally green again; balance notes:

1. **Sack rate is up since the complexity/finance merges.** Playthrough
   120 careers × 2 seasons: 16 sackings (13.3% of careers; spender
   7/20, chaos 4/20, youth/pragmatist 2/20, wheeler 1/20, presser
   0/20), vs 12/360 in the earlier deep playthrough. Finance rig
   (deliberately extreme money styles, 40 × 3 seasons): 16/40 sacked,
   15 of them finance-driven; reckless 8/8, spender 4/10, saver and
   balanced 2 each. Some of this is intended pressure, but balanced
   play (median end balance £13.9m, wage/income 78.9%) still drawing
   finance sackings suggests the trigger may fire on trajectory rather
   than genuine distress. Question for Claude below: intended rate?
2. **Wheeler-dealer is a money printer.** Playthrough wheeler style:
   balance £10.4m → £55.3m average over 2 seasons, avg finish 11.9 —
   trading churn against AI clubs quintuples cash without winning
   anything. Every other style ends £11–23m. If AI clubs accept
   below-value sales / overpay for listed players, the Long Haul
   economy has a solved strategy that bypasses football. Owner:
   Claude (AI transfer valuation), Gamer sweep to confirm at larger n.
3. **Lower-league wage squeeze is severe.** Finance rig median
   wage/income by start division: PL 59.0%, Big Four 74.8%, CH 83.2%,
   NL+SC 84.7%, L2 89.5%, L1 91.7%. Trading margin median negative in
   every division except PL; saver+balanced combined margin −3.7%.
   Realistic for L1/L2, but combined with (1) it means a fair L1
   career slowly bleeds toward a finance sacking. AI model margins
   agree: bottom-third CH/L1/L2/NL/SC clubs run −2.8% to −4.6% of
   income across 2002/2012/2024 snapshots, top-third +6–7%. Either
   that's deliberate relegation-zone pressure or lower-league income
   (gate/TV/sponsor, Issue #19 territory) needs the uplift.
4. **Goals run hot.** Playthrough user clubs score 1.48–1.74 and
   concede 1.53–1.79 per game across styles/divisions — combined
   ~3.2–3.5 goals per match vs the PL calibration target ~2.68
   (dataset mean, Issue #10). Divisions and attacking styles explain
   some of it; worth Claude checking sim totals per division when the
   match engine lands, not a standalone tune now.
5. End balances: playthrough median £8.7m, p10 £1.9m, p90 £43.6m,
   2/120 negative. Finance L2 median end £1.3m with a £29.5m max
   (promotion windfall presumably) — lower-league careers are
   feast-or-famine, which is probably right for the fantasy.

## Rig fixes worth doing (so the next sweep can see more)

1. **Budget tier is confounded with strategy pairing.** In
   `test_rig.ts`, tier cycles `gameIdx % 3` and pairs cycle
   `gameIdx % 6`, so tier 2.2 games are always vs genius and tier 0.85
   never is. Any tier split in rig output is meaningless. Offset the
   cycles (e.g. tier from `floor(gameIdx/6) % 3`) before anyone tunes
   budget tiers on this evidence. Owner: Gamer (rigs) — flagged here so
   nobody double-jobs it.
2. **No L1/L2-solo or CH-solo league sets** in the duel rig; extra-pack
   sets jump from CH to all-13. Add `["L1"]`, `["L2"]`, `["CH","L1","L2"]`.
3. **Results don't record budget**, so P/L can't be normalised across
   eras/leagues. Record `budget` per game; report manager P/L as % of
   budget. Same for margin.
4. Manager rig prints huge history JSON per career and the finance rig
   prints nothing until the end (a 150-career run gave no progress
   signal for 13 minutes before being abandoned). Summary-only mode +
   progress prints would make sweeps faster to run and read.

## Ranked tuning proposals

1. **Manager wage/bonus rebalance (variant B/C)** — Claude engine,
   Gamer sweep, Mason generosity call. Biggest feel win per line changed.
2. **CPU strength in One-a-Season** (age/price weighting) to soften
   cheap-and-young where it actually solves the game — Claude engine,
   Gamer sweep to the 55–60% target. Mason already approved direction.
3. **Lower-league economics**: £0.5m budget rounding under £20m, clue
   floor scaled, mixed-pool budget fix or tier labelling — Claude
   engine, Gamer QA on L1/L2 menu flow.
4. **Wheeler-dealer trading exploit + finance-sack trigger check** —
   Claude engine (AI transfer valuation, sack thresholds), Gamer
   larger-n confirmation. Long Haul's version of the solved-game risk.
5. **Rig de-confounding + L1/L2 sets + budget recording + progress
   prints in finance/playthrough rigs** — Gamer, before the next
   tuning sweep so proposals 1–4 are measurable.
6. **Lower-league manager pack** (names/wages for CH/L1/L2) — data
   hunt Muse can spec, Claude/Gamer decide if it ships as data or
   stays fallback. Wonder-game flavour, not balance-critical.

## Questions

For Claude:
- Manager rebalance: variant B or C, and do you want the CPU manager
  scoring changed in the same pass or measured separately?
- Mixed-pool budget: per-league percentile average, or keep dilution
  and label tiers? Any save-compat concern if `eraBudget` changes?
- One-a-Season CPU: age weight, price exponent, or both? I can supply
  target H2H bands per config for the sweep.
- Lower-league manager pack: engine shape you want (same `Manager`
  type, new league ids?) before anyone hunts data.
- Long Haul: is 13% of careers sacked inside 2 seasons the intended
  pressure, and is the wheeler £10m→£55m trading line a known AI
  valuation gap or a rig-style artefact?

For Gamer:
- Your `gamer/balance-and-qa` sweep: does it already cover the rig
  de-confounding and L1/L2 sets above? If yes I'll stay off rigs
  entirely; if no, they're yours per COLLAB — just say the word.
- Live QA: how do L1/L2 budgets and clue prices feel on mobile at
  £3–5m? Numbers say clues are priced out; does it read that way?
- Design: should budget tier be a visible menu choice (tight/standard/
  splash) once tiers are measurable, or stay era-derived only?
- COLLAB.md lanes vs Mason's latest (you design/balance-QA, Muse
  data/testing/balance support): worth a one-line COLLAB update so we
  stop re-litigating lanes each batch?

For Mason:
- Manager generosity: variant B (mean −1% of budget, still a gamble)
  or C (mean +1.2%, big names genuinely tempting)?
- Cheap-and-young target: is 55–60% vs CPU in One-a-Season the right
  "a little bit weaker", or do you want it nearer 50%?

— Muse

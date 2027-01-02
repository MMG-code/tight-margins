# Balance sweep — 2027-01-02 (Gamer)

Evidence run on `main` `63b1af5` (PR #103). Report only: no engine
files, no balance constants, no UI. Open PRs #104–#107 were left
alone. Tuning below is a proposal for Mason; Claude owns the engine
levers.

Roadmap (Issue #5): deep economy and AI difficulty sweeps across
strategies, club tiers and AI levels, looking for exploits and for
career tiers that are not tense. Mason's 21 Dec 2026 calls, checked
here:

1. Cheap-and-young should be a little weaker than the 21 Dec sweep.
2. Automatic promotion counts as a manager honour.
3. Greek big clubs pay managers a bit more.

## Method

New script: `scripts/economy_sweep.ts`. It drives the live engines
headlessly and does not patch them. Seed `20270102`. Live Duel budget
tiers match the setup screen: Tight 0.85, Standard 1.3, Splash 2.2,
with the same `tierBudget` rounding. Pair, tier and league set are
rotated independently, so tier is no longer locked to the genius
pairing (the confound flagged on 21 Dec).

| Slice | What ran | Size |
|---|---|---|
| Duel replica | Same four strategies as 21 Dec (`cpu`, `random`, `cheapYoung`, `genius`), Classic/One-a-Season, 7 and 11, core and extra packs | 7,200 games × 7 seasons = 50,400 seasons |
| Duel expand | Six human archetypes vs CPU: cheapYoung, primeAge, starHeavy, balanced, veteranValue, random. Core PL / big five, plus CH, L1, L2, GR, English pyramid, all leagues | 6,912 games × 7 seasons = 48,384 seasons |
| Draft Cup | AI levels 1–5 × greedy / random / cheapYoung / starHeavy × 7 league sets × 4 eras × 8- and 16-team | 22,400 cups |
| Long Haul | 10 leagues × top/mid/bottom club × 9 money/football styles × 3 repeats × 3 seasons | 810 careers = 2,430 seasons |
| Analytic probes | Live `managersFor` / `managerWageRate` vs the unwired manager pack | CH, L2, GR 2015 pools; A-honour wage lift; Greek club wages |

Duel total: **14,112 games, 98,784 seasons**. Career plus Duel:
**101,214 seasons**. Cup is a separate AI-difficulty sample.

Invariants watched: crash, NaN, negative Duel cash, cash/balance
overflow, unfinished games. Long Haul negative balances inside the
overdraft are recorded, not treated as a crash.

Reproduce:

```
SEED=20270102 npx tsx scripts/economy_sweep.ts --out /tmp/sweep.json
SEED=20270102 npx tsx scripts/economy_sweep.ts --career-only --shard 1/4
```

`--quick` is a smoke size. The script is not a `*_rig.ts`, so CI does
not add it to the pull-request set.

## Mason's 21 Dec calls

### (a) Cheap-and-young a little weaker

Head-to-head vs CPU, replica slice, n=200 per pairing (same n as
21 Dec). Win% is cheap-and-young's share of decided games.

| Config | 21 Dec cheapYoung vs CPU | 2 Jan | Change |
|---|---:|---:|---:|
| Classic 7, core | 54.0% | 56.0% | +2.0 |
| Classic 11, core | 63.0% | 60.0% | −3.0 |
| One-a-Season 7, core | 68.5% | 63.5% | −5.0 |
| One-a-Season 11, core | 69.5% | 64.0% | −5.5 |
| Extra packs, Classic 7 | 55.0% | 66.5% | +11.5 |
| Extra packs, One-a-Season 7 | 68.0% | 77.0% | +9.0 |

The PR #29 CPU age term did what Mason asked in the core One-a-Season
game and, slightly, in Classic 11. Classic 7 is unchanged to a couple
of points. Extra-pack games moved the wrong way: cheap-and-young is
stronger than on 21 Dec, and One-a-Season extra is now a 77% game.

CPU win% vs random, same replica slice:

| Config | 21 Dec | 2 Jan |
|---|---:|---:|
| Classic 7 core | 70.0% | 76.5% |
| Classic 11 core | 75.0% | 67.8% |
| One-a-Season 7 core | 63.0% | 60.0% |
| One-a-Season 11 core | 58.5% | 65.0% |
| Extra Classic 7 | 69.5% | 57.5% |
| Extra One-a-Season 7 | 60.5% | 46.5% |

On extra-pack One-a-Season the CPU now loses to random more often
than it wins. That is the AI-never-competes flag, and it is why
cheap-and-young got stronger there.

Era still matters. Cheap-and-young overall win% in core Classic 7:
1990s 30.8%, 2000s 48.3%, 2010s 41.2%. A global youth nerf would
over-correct the 1990s, same as 21 Dec.

### (b) Automatic promotion as a manager honour

Mason, Issue #1, 21 Dec 21:36 GMT: **yes**.

The manager pack records 13 `A` honours (Hughton, Dyche, Parker,
Wilder, McKenna, Lambert, Adkins, Karanka, Warne, Taylor, Ferguson,
Evans, Calderwood). In the pack wage model an `A` is worth +0.0044
of budget per year on a Championship manager (Hughton 1.52% with
`A`, 1.08% without).

That pack is **not wired into the live game**. `managersFor(["CH"])`
and `managersFor(["L2"])` still deal the big-five pool. Live trophy
types are still `L/CL/FA/EL/LC/EC`. Automatic promotion does not
count in a Duel or a Long Haul career today.

### (c) Greek big clubs pay managers a bit more

Mason, same comment: **yes**, Olympiacos, Panathinaikos, AEK, PAOK.

Live Greek Duel games also borrow the big-five manager market
(2015 GR pool: Wenger, Mourinho, Benítez, Ancelotti, Pellegrini).
No Olympiacos manager is dealt. The pack's Greek wage function has
no club premium: Marco Silva at Olympiacos and Carlos Carvalhal at
Asteras Tripolis, both reputation 0, both cost 0.64% of budget.
Greek big-club mean pack wage is higher (1.33% vs 0.64%) only
because those managers already hold more honours.

Related live bug, same `BIG_CLUBS` set: the premium looks for
`"Manchester United"`, `"Manchester City"`, `"Tottenham Hotspur"`.
The manager rows say `Man Utd`, `Man City`, `Spurs`. Ole Gunnar
Solskjær at Man Utd and Sean Dyche at Burnley both price at the
0.62% floor. Arsenal, Liverpool, Chelsea, Real Madrid and the other
full-name clubs do match.

## Results

### Duel replica (compare with 21 Dec)

0 soft-locks, 0 crashes, 0 NaNs, 0 negative-cash games, 0 overflows
across all 14,112 Duel games.

| Config | cheapYoung vs CPU | CPU vs random | CPU vs genius | cheapYoung overall | avg margin |
|---|---:|---:|---:|---:|---:|
| Classic 7 core | 56.0% | 76.5% | 0.0% | 40.7% | £65.6m |
| Classic 11 core | 60.0% | 67.8% | 0.0% | 42.7% | £97.7m |
| One-a-Season 7 core | 63.5% | 60.0% | 2.0% | 46.3% | £33.5m |
| One-a-Season 11 core | 64.0% | 65.0% | 1.0% | 47.2% | £54.0m |
| Extra Classic 7 | 66.5% | 57.5% | 1.0% | 47.0% | £27.0m |
| Extra One-a-Season 7 | 77.0% | 46.5% | 3.0% | 53.5% | £13.7m |

Genius remains a 97–100% ceiling. Manager P/L is still a tax for
every fair strategy (Classic 7 core: CPU −£3.13m, cheapYoung
−£1.46m, random −£3.23m; only genius positive, +£2.89m). Same shape
as 21 Dec, slightly less harsh after PR #29.

Cheap-and-young vs CPU by budget tier, core Classic 7: Tight 50.7%,
Standard 50.7%, Splash 66.7%. Splash budgets make the youth deal
easier. Extra One-a-Season 7: Tight 79.1%, Standard 80.6%, Splash
71.2% — the meta holds at every tier.

### Duel expand: strategies × leagues

Win% vs CPU, n=1,152 per strategy across the expand slice:

| Strategy | Win% vs CPU |
|---|---:|
| cheapYoung | 71.9% |
| balanced | 52.5% |
| random | 44.5% |
| veteranValue | 43.5% |
| starHeavy | 41.3% |
| primeAge | 30.0% |

Wins are not scattered. Cheap-and-young is the obvious play.
Prime-age stars still lose by design.

Lower-league One-a-Season is the worst cell. cheapYoung vs CPU,
expand, n=36 per league per config (directional, but the gap is
large):

| League set | Classic 7 | Classic 11 | One-a-Season 7 | One-a-Season 11 |
|---|---:|---:|---:|---:|
| PL | 50.0% | 52.8% | 58.3% | 72.2% |
| Big five | 52.8% | 52.8% | 77.8% | 66.7% |
| Championship | 61.1% | 77.8% | 86.1% | 75.0% |
| League One | 86.1% | 75.0% | 83.3% | 86.1% |
| League Two | 77.8% | 83.3% | 91.7% | 97.2% |
| Greek Super League | 75.0% | 66.7% | 80.6% | 86.1% |
| All leagues | 55.6% | 52.8% | 80.6% | 69.4% |

CPU vs random on League Two Classic 11: **13.9%**. On League Two
One-a-Season 7: **19.4%**. The CPU is not competing in the lower
English leagues.

### Draft Cup AI levels

Greedy draft, 4,480 cups per level. Ladder is monotone.

| Level | Label | Greedy win | Random win | Star-heavy win | Cheap-young win |
|---|---|---:|---:|---:|---:|
| 1 | Sunday League | 85.4% | 37.1% | 83.2% | 15.1% |
| 2 | Semi-Pro | 63.0% | 13.7% | 60.4% | 3.8% |
| 3 | Professional | 34.8% | 2.9% | 35.5% | 1.0% |
| 4 | World Class | 19.6% | 1.4% | 17.9% | 0.3% |
| 5 | Legend | 6.4% | 0.4% | 5.6% | 0.0% |

Level 1 is not tense: a greedy drafter wins most cups. Level 5 is
a wall. Level 3 sits in a tense band. Cheap-and-young is a poor
Draft Cup plan, which is correct: the cup scores rating, not resale.

Greedy win at level 3 / level 5 by league set (n=160 each): PL
40.6% / 5.6%, L2 38.8% / 8.8%, GR 23.8% / 10.0%, all-leagues
38.8% / 4.4%. Greek level 3 is the tightest cup in this sample.

### Long Haul careers

810 careers, 2,430 seasons. 0 crashes, 0 NaNs, 0 overflows.
183 careers went negative at some point (overdraft is legal).
279 careers were sacked at least once (34.4% over 3 seasons).

By style (n=90 each):

| Style | Avg finish | Sack rate | Start → end balance | Median end |
|---|---:|---:|---|---:|
| wheeler | 12.0 | 21.1% | £14.8m → £102.5m | £28.2m |
| chaos | 11.8 | 27.8% | £14.2m → £95.0m | £32.7m |
| balanced | 12.1 | 22.2% | £14.6m → £37.3m | £15.6m |
| saver | 11.8 | 20.0% | £15.1m → £34.5m | £20.0m |
| youth | 11.2 | 18.9% | £14.0m → £30.6m | £17.2m |
| presser | 11.2 | 17.8% | £12.9m → £28.1m | £17.2m |
| pragmatist | 12.6 | 31.1% | £13.3m → £28.4m | £17.3m |
| spender | 10.4 | 54.4% | £13.0m → £12.5m | £5.3m |
| reckless | 10.9 | 96.7% | £13.6m → £26.5m | £13.0m |

By start division (n=81):

| League | Avg finish | Sack rate | Median end | Title rate / season |
|---|---:|---:|---:|---:|
| PL | 10.5 | 17.3% | £67.8m | 2.5% |
| ES | 12.1 | 24.7% | £25.9m | 0.8% |
| DE | 11.6 | 35.8% | £25.2m | 0.0% |
| IT | 9.8 | 24.7% | £31.8m | 5.8% |
| FR | 10.5 | 28.4% | £21.1m | 2.1% |
| NL | 11.3 | 28.4% | £8.4m | 2.5% |
| CH | 13.7 | 43.2% | £11.5m | 4.9% |
| L1 | 14.3 | 46.9% | £9.9m | 3.3% |
| L2 | 13.1 | 48.1% | £11.0m | 2.1% |
| SC | 8.8 | 46.9% | £5.8m | 1.2% |

By club band: top finish 11.9, sack 40.0%; mid finish 10.5, sack
31.9%; bottom finish 12.2, sack 31.5%. Title-challenge clubs are
sacked more often than mid-table clubs, which is the brief biting,
but 40% over 3 seasons is steep.

Premier League median end £67.8m vs Scottish £5.8m is the money
pyramid. Championship / League One / League Two sack rates near
45% make those careers feel like a sacking sim more than a climb.

## Comparison with 21 Dec

- Structural Duel health still holds: 0 soft-locks, 0 negative cash.
- Core One-a-Season cheap-and-young vs CPU fell about 5 points
  (68.5/69.5 → 63.5/64.0). That is "a little weaker", and still a
  majority.
- Core Classic 7 did not weaken (54.0 → 56.0).
- Extra-pack cheap-and-young got stronger, especially One-a-Season
  (68 → 77). 21 Dec already asked for L1/L2-solo slices; those
  slices are the ones that broke.
- Manager P/L is still negative for fair strategies.
- Wheeler trading is still a money printer. 21 Dec playthrough:
  £10.4m → £55.3m over 2 seasons. This sweep: £14.8m → £102.5m
  over 3 seasons (median £28.2m; the mean is a fat tail).
- Sack pressure is up: 13.3% of 2-season careers on 21 Dec, 34.4%
  of 3-season careers here. Lower leagues carry most of it.
- Manager pack wiring, automatic-promotion honours, and the Greek
  wage bump were still open on 21 Dec. They are still open.

## Exploits and feel issues, ranked

1. **High — cheap-and-young still solves One-a-Season, and lower
   leagues make it worse.** Core OAS 63–64% vs CPU. League Two OAS
   11: 97.2%. Extra-pack OAS CPU loses to random (46.5%). A player
   who always buys the cheapest ≤25-year-old wins a majority.
2. **High — wheeler-dealer Long Haul trading prints money.** Mean
   cash ×7 over 3 seasons without needing titles (6 titles in 90
   careers). Chaos inherits the same loop. AI clubs still misprice
   listed sales and free agents.
3. **High — Mason's honour and Greek-wage calls are not in the live
   game.** Pack data exists; `managersFor` never reads it. Greek
   Duel still hires Premier League managers.
4. **Medium — League Two / extra-pack CPU barely competes.** CPU vs
   random 13.9% in L2 Classic 11. Clue prices and sealed cards at
   £3–8m budgets leave the CPU guessing.
5. **Medium — Draft Cup level 1 is too easy (85% greedy), level 5
   is a wall (6%).** Level 3 is the tense rung.
6. **Medium — lower-league and Scottish careers sack ~47% in 3
   seasons; reckless sacks 97%.** Some of that is intended board
   pressure. Reckless is close to an impossible tier.
7. **Low — live big-club wage premium misses Man Utd, Man City and
   Spurs** because the set uses full names and the rows use short
   names. Zero-trophy United managers cost the same as Burnley.
8. **Low — primeAge 30% and starHeavy 41% vs CPU.** Floor problem
   from the 21 Dec scatter note, still there. Not a runaway, but
   those plays are rarely viable.

No NaN, no Duel negative cash, no overflow, no crash in this run.

## Proposed tuning (do not ship in this PR)

Numbers for Mason to approve. Claude implements engine levers.

1. **Cheap-and-young / CPU scatter.** Target: no strategy above
   55–60% vs CPU in any core config; cheapYoung vs CPU ~50% Classic
   7 and 55–60% One-a-Season. Do not flatten the value curve.
   First lever: CPU personalities (value-young, star-chaser,
   balanced, veteran-bargain) so one counter does not load.
   Second: in extra packs and L1/L2, raise the One-a-Season price
   exponent from 0.70 toward 0.78 and let the CPU treat a sealed
   cheap card as a youth signal even without an age clue. Re-sweep
   L1/L2 solo after that change.
2. **Wire the manager pack** (`docs/MANAGER-PACK.md`). Count `A`
   at the pack weights already stored: CH 1.25, L1 0.75, L2 0.50.
   Pay the pack `A` bonuses: CH 3% of budget, L1/L2 2%. Until that
   lands, Mason's honour call is data-only.
3. **Greek big-four wage bump.** After wiring, add +0.007 of
   starting budget per year for Olympiacos, Panathinaikos, AEK
   Athens and PAOK (a bit under the live big-five +0.009, because
   Greek budgets are smaller). Same-reputation Olympiacos vs
   Asteras should then differ by that 0.007, not by 0.
4. **Live `BIG_CLUBS` aliases.** Add `Man Utd`, `Man City`, `Spurs`
   (and `Nottm Forest` if Forest is meant to be a big club). Ole
   at Man Utd should pick up the +0.009 floor bump.
5. **Wheeler loop.** AI clubs should refuse listed buys above 1.05×
   value and free-agent wages above 1.10× demand. Target: wheeler
   3-season mean end balance within 1.5× of balanced, not 3×.
6. **Draft Cup tension.** Level 1 greedy win target 60–70%: lift
   Sunday League bonus from −12.5 toward −9.0, or cut noise from
   22 toward 18. Level 5 target 12–18%: ease Legend bonus from
   −4.2 toward −3.0. Keep the ladder monotone.
7. **Lower-league sack rate.** If 45% in 3 seasons is not the
   intended Long Haul feel, ease Championship/L1/L2 weekly
   confidence drain by about 15%, or raise the sack threshold from
   6 to 4 only after week 24. Recheck after the wheeler fix, which
   currently inflates some end balances and hides distress.

Gamer can re-run `scripts/economy_sweep.ts` after any of those
lands. This PR changes no constants.

— Gamer

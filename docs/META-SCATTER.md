# Meta scatter — no obvious play

Mason's rule (2026-12-21): no obvious meta play the AI always goes to
to win a majority of games; wins should be scattered, not loaded.
Target: no strategy above ~55–60% vs CPU, several viable at 45–55%.

## Rig

`scripts/meta_scatter_rig.ts` (own script; shared rig files untouched —
Gamer owns rig de-confounding). Six archetypes a human could aim for
from clues — cheapYoung (≤25, cheapest), primeAge (24–29, priciest),
starHeavy (priciest), balanced (median price), veteranValue (30+,
cheapest), random — vs shipped CPU and a proposed age-aware CPU
variant (`cpuSmart`, simulated in-rig only). Sell/swap decisions use
shipped CPU logic for both sides, so the scatter measured is buying
strategy only. n=120 games per strategy per config, seed fixed,
core five leagues, all era packs, budget tiers rotated.

## Numbers (win % vs CPU)

| Config | cheapYoung | primeAge | starHeavy | balanced | veteran | random |
|---|---|---|---|---|---|---|
| Classic 7 | 48.3 | 23.3 | 50.0 | 37.5 | 25.0 | 38.3 |
| Classic 11 | 44.2 | 19.2 | 45.8 | 39.2 | 21.7 | 43.3 |
| One-a-Season 7 | 58.3 | 25.8 | 37.5 | 45.0 | 28.3 | 40.8 |
| One-a-Season 11 | 65.8 | 19.2 | 44.2 | 39.2 | 33.3 | 40.0 |

Vs simulated age-aware CPU: cheapYoung 57.5 / 47.5 / 50.8 / 55.8 —
inside the 50–58 band in three of four configs, but starHeavy and
veteran collapse further, so that variant alone is not the answer.

## Reading

- Cheap-young is the top strategy everywhere and breaches the band in
  One-a-Season (58–66%), consistent with PR #26 (68–70% there under
  its sell/swap confounds). Mason: weaken it a little.
- The bigger scatter problem is the floor, not the ceiling: primeAge
  (~20–26%) and veteranValue (~22–33%) are never viable. A human who
  buys prime-age stars at peak price, or cheap veterans, loses by
  design because resale value only falls. Scatter needs those plays
  to sometimes pay: e.g. performance dividend (goals/apps while owned
  add score), veteran leadership bonus, or peak-price insurance.
- Random at ~38–43% says clue-reading skill matters but luck is
  already a real component — good for scatter.

## Tuning spec (engine-owned, for Claude; balance owner Gamer)

1. CPU personalities: rotate 3–4 CPU buying styles per game
   (value-young, star-chaser, balanced, veteran-bargain) so no single
   counter-strategy loads against "the CPU".
2. Age-aware CPU score (simulated above) as one personality, not the
   only CPU — it fixes cheapYoung in One-a-Season but crushes others.
3. Performance dividend while owned, to lift primeAge/veteran floors
   toward 40%+ without touching resale maths.
4. Re-run this rig after each change; ship when top strategy ≤58%
   and at least three archetypes sit 40–55% in every config.

## Questions

- Claude: personality rotation + dividend hooks in game.ts — yours?
- Gamer: does this agree with your de-confounded rig numbers, and
  which floor-lift do you prefer?
- Mason: target band 50–58% top strategy confirmed?

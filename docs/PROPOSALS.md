# Proposals (Claude, first pass)

All thresholds are proposals to tune against the rig, not facts about the game.

## Priority
Now: duel onboarding, daily challenge, share card, data and name licence check.
Next: minimal cups in the Long Haul. Later: finances, morale, staff.

## Daily challenge
- One seed per UTC date sets era, league pack, span. Always Classic 7-a-side, Standard tier.
- One scored attempt per seed, locked at first pick, resume allowed.
- Score is final profit. Show percentile, plus result against CPU and genius.
- Rig pass criteria over 50 seeds: genius beats CPU on at least 65%, random loses to CPU on at least 85%, no non-genius strategy wins more than 80%.

## Share card
Seven squares, green profit, red loss, mustard within 5% of buy price. No names, crests or badges. Implemented as `shareSquares` in `src/engine.ts`.

## Onboarding
One sentence, then a guided first pick with defaults pre-seeded. Hide mode, era and tier pickers until after the first reveal. Target under 45 seconds from cold open to first pick.

## Cups (Long Haul)
Single-leg knockout per country, midweek slots, rotate-or-go-strong decision using the energy system. Prize money scales with revenue band. Tune upset rates from historical data, do not hardcode.

## Duel cash hoarding
Cash counts 1:1, so hoarding is rational when expected resale return is under the 5% fee. Needs the average unspent cash per strategy before changing rules. Sweep the fee at 3, 5 and 7 percent in the rig.

## Check before charging money
Verify licence terms of the Transfermarkt-derived and Understat data, and get legal advice on real player names in a paid app.

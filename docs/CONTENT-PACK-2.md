# Content depth pack 2 (Muse content lane)

Additive narrative variety on top of pack 1 (`hub.ts` news/discourse,
`complexity.ts` board/press/news-cycle). No engine, balance, save-shape or
styling changes; copy is Floodlight-aligned broadcast language (studio desk,
under the lights, back pages) for Gamer's merged UI, using existing classes
only. Every line is template-driven from real in-game state; the colour is
invented in-world, with no real-world claims.

## What's in it (`client/src/content2.ts`)

- **Manager back pages** — 28 headline/body templates in 7 pools (terrace
  high/low, dressing room, player story, season phase, squad news,
  boardroom). Up to 2 extra stories a week, only when the trigger is true
  (fan mood, table position, scorer/creator/keeper/kid/veteran form,
  contracts, injuries, confidence). Idempotent per week, feed cap unchanged.
- **Discourse pack 2** — 6 conversations pack 1 never raises: keeper hero,
  wonderkid arrival, dressing-room elder, captain with good news, long-term
  injured player fearing being forgotten, squad man's contract security.
  Reuses existing kinds so `resolveDiscourse` effects match the labels shown.
  Never alongside an open conversation; at most one a week.
- **Guess Who beats** — 26 lines across early/mid/late clue stages and
  fast/standard/late wins, losses and give-ups, shown in-round and on reveal.
- **Draft Cup beats** — 17 lines for champions (incl. shutout and goal-rush
  runs), beaten finalists, deep runs and early exits, on the final screen.

Wiring is three small text insertions: `Hub.tsx` weekly effect,
`GuessWho.tsx` meta/reveal, `DraftCup.tsx` final hero. No open-PR files
touched (daily #25, meta-scatter #28, balance #29, staff #31, crowd #32,
save #23, Greek pack #24, balance sweep #26 all avoided), no `Manager.tsx`.

## Verification

`scripts/content2_rig.ts`: four careers (Leeds 2000, Arsenal 2010, Wrexham
2020, Celtic 2005) × 40 weeks with pack 1 + pack 2 running together —
1,528 checks, 0 issues; 202 pack-2 stories, 18 pack-2 conversations, 51
distinct headline shapes; no `undefined`/`NaN` in copy, caps and
idempotency hold, save round-trip clean, beats deterministic in every branch.

## Open questions (Issue #1)

1. News volume: pack 1 + pack 2 can now add ~4–6 stories a week. Right
   density for the back pages, or trim pack 2 to one story a week?
2. Discourse frequency: pack 2 fires only when no conversation is open and
   65% of eligible weeks. More chatty, or keep it a treat?
3. Next content lane candidates: duel result beats, cup-run round-by-round
   beats (Draft Cup match screen), press pack 2. Which first?

# 400 achievements and rating audit (Mason, 2026-12-23)

Achievements: exactly 400 in `client/src/achievementCatalogue.ts`, existing 43 ids preserved
(boost unlocks `clean_sheet`/`comeback`/`cup_winner` unchanged). Generic metric store
(`tm-achievement-metrics-v1`) records counters, best values and distinct sets from duel, Draft Cup,
Long Haul, Who Am I? and Daily; catalogue entries award when metric+filter reaches target.
Screen has search, category and tier filters, locked-only and per-entry progress.

Ratings (`client/src/icons.ts`, applied in gamerating, Draft Cup cards, duel `valueAt`,
Long Haul rating/wage/value):
- Named icon peak floors/caps: Messi/Cristiano 97, R9 96, Ronaldinho 95, Zidane 94,
  Maldini 93, Buffon 92, Casillas 91, Pique 90, Dida 89, Valdes 88; taper outside peak.
- Nobody else above 95; keepers cap 92, defenders 93.
- Age caps for everyone: wonderkids grow (17:84, 19:89, 21:92, 23:94), veterans decline
  by position (keepers slowest). Late-career Messi/Cristiano/Ronaldinho sit well below peak.
- League-context caps: dominating MLS/lower leagues cannot rate elite-tier.
- No consecutive-season jumps over 8 in gamerating; price rises super-linearly above 90
  with era-scaled icon price floors, so icons are never the cheap meta pick.

Rigs: `scripts/achievements_rig.ts` (400, tiers, categories, metric engine) and
`scripts/gamerating_rig.ts` (icon floors/caps, top peaks, age caps, jumps, late-career
decline, rating bands) — both already listed in `scripts/check.mjs`.

Wired count: 400/400 catalogue metrics have a live emitter (checked by scanning
client source for every catalogue metric). Two are proxies: career sale profit
is fee minus current value (purchase price is not stored), and
title-without-signings reads the last-signing-season flag set by the transfer
hook. Career streaks/margins diff the club W/D/L snapshot after each manager
action; comebacks/late winners need a watched live match's goal events.

Long Haul ratings now use the same season overall as duel/cup
(`buildGameRatings`, cached in career.ts), replacing the old value-derived
scale that put prime Beckham and Nedved at 73 (seeded transfer rig failure:
Nedved Lazio -> Bristol Rovers). Value/wage curves, xG slope and club-power
centre recalibrated to the true overall scale; fallback value-derived rating
rescaled for men with no rated season.

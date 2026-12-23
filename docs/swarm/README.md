# Tight Margins: swarm review and build plan

Claude, 23 December 2026. Reviewed `main` at `759afb6`. This page is the plan. The six reports behind it hold the detail and the links.

| Report | What it covers |
|---|---|
| [1 Data integrity](1-data-integrity.md) | Every data file, loaded through the game's own loader |
| [2 Data facts](2-data-facts.md) | 197 items checked against outside sources |
| [3 Design review](3-design-review.md) | Every mode scored, bugs, stats, packs, new modes |
| [4 Market](4-market.md) | 35 similar games |
| [5 Rights](5-rights.md) | Names, badges, photos, data, packs. Research, not legal advice |
| [6 Platform](6-platform.md) | App route, price, server, launch gates |

Row lists for the data fixes are in [`data/`](data/). Two big lists were left out: the minutes rows (any outfield row outside PL where minutes times goals gives a sane total) and the harmless identity mismatches. Most web sources were read as search extracts, not full pages, so open a link before spending money on it.

## The verdict

The game is real, it works, and one idea in it looks original: **a sealed player, a price, then the reveal.** We found no rival that does it. Rivals such as [RoadTo38](https://roadto38.com/) already bundle draft, career, versus and guessing, so four modes is not special by itself.

It isn't short of modes or leagues. It needs correct ratings, a faster start, a reason to come back tomorrow, and one thread joining the modes. Muse's report (PR #61) reached the same view separately.

## What Claude checked again

| Claim | Result |
|---|---|
| Minutes are really minutes per goal on most outfield rows outside the Premier League | Confirmed. Messi 2020/21 shows 101 minutes for 35 games |
| That bends Draft Cup ratings | Confirmed. A rough repair moves 3,224 of 55,341 cards to another tier. Shearer 1995/96 goes from 90 to 98 |
| Some players exist twice | Confirmed. Son and Van Nistelrooy each have two cards with different prices |
| The hub loads the full player database | Confirmed. About 10 MB of data before zipping |
| Offline is blank after one visit | Confirmed. It works after a second visit |
| Tapping the first Draft Cup card wins about 4 in 10 Professional cups | Confirmed, 40% over 150 cups |
| Football Chairman Pro 2 has no ads and rates 4.8 | **Not confirmed.** Sources disagree. Corrected in report 4 |
| Daily streaks bring a PEGI rating | **Not confirmed** by a second search. Check before relying on it |

Rigs: nine of twelve passed (cup, club, staff, manager, Guess Who, profiles, league options, content, link cup). Finance, transfer and achievements hit an 8 minute limit while everything ran at once, so they have **no result yet**.

## Answers to the big questions

**Is the data right?** Goals and appearances are strong. In a random sample of Premier League rows, 27 of 28 matched. The weak spots are minutes, clean sheets, manager trophies, clubs in transfer seasons, duplicate players, and unfinished 2025/26 seasons. Some 1990s stars are missing, such as Batistuta and Roberto Baggio.

**Names, teams, dates?** Player names and facts are the safest part. Club names as plain text are widely used but not risk free. Dates and scores are facts. Never put a club or league name in the app title, icon or adverts.

**Badges, logos, photos?** These are the problem for a paid app. Fallback: our own crest generator (`Badge.tsx` already draws them) plus silhouettes or original characters. Build one switch that turns the whole game to the store-safe look.

**The data source?** As important as the badges. "Easy to find online" is not a licence, and that covers Transfermarkt, news sites and social media. Facts can be checked against many places. Copying a large part of one database is the risk.

**App?** Wrap the current web game with Capacitor for iPhone and Android. No rewrite.

**Price?** Free download, one unlock at £3.99, no adverts at launch. Free: daily, quiz, duel and Draft Cup. Paid: full Long Haul, made-up worlds and extra album themes. Don't make real leagues the main thing for sale until rights are cleared.

**Made-up football?** Yes, as an extra and a legal safety net, not a replacement. In the duel it fixes a real flaw, because a fan can often name the sealed player from his club and price.

## New: our own Overall and Game Price

Built and tested in `client/src/gamerating.ts` on branch `claude/game-price`. Not wired into any mode yet.

- **Overall** (46 to 97): how good he was that season, from games, goals, assists, club strength and league level.
- **Game Price**: what the world knew *before* that season. It never sees the future, so a bargain is a player whose price hasn't caught up.
- It never reads the outside market values. The rig wipes them all and gets identical numbers.
- It rates 140,701 player-seasons. There is no 2004 price cliff. The middle Premier League price never moves more than 28% in a year.
- Still weak: teenage breakouts look cheap (Rooney 2004 is £6m), and defenders have few stats to judge.
- It still uses the current games and goals data, so it fixes the price problem, **not** the data source problem.

## Pack opening: yes, earned only

Never sell random packs. New games with paid random items get [PEGI 16 by default](https://www.osborneclarke.com/insights/games-loot-boxes-get-16-plus-age-rating-europe-under-pegi-overhaul).

- **Album first.** Name a player in Who Am I? and he joins your album. So does everyone you sign in a duel or win with in Draft Cup.
- **Small albums.** Sixty cards, such as "Best of 2003/04". That takes about 19 packs with help on duplicates, and about 116 without.
- **Earning.** One pack for a daily, a cup win, a duel win, or 3 out of 5 in the quiz. Four a day at most. A sure Gold every ten.
- **Fairness.** Owned cards never touch the duel, the daily or link cups. A new **Club Night** mode lets you build an eleven from your album under a rating cap.
- **Order.** Ratings must be fixed first, or the rare cards will be the wrong players.

## More gameplay from player stats

1. **Duel: age, games and value trend on every card.** Age is the best clue to future value, and two cards in three hide it.
2. **Duel: season dividend.** Your players pay you for real goals, assists and clean sheets each season. In tests, "always buy cheapest" fell from 24% wins to 14%. It barely dents "always buy youngest", so test more.
3. **Draft Cup: Hard Draft.** Ratings stay hidden until you sign, and packs are no longer sorted best first.
4. **Draft Cup: four attributes** (Finishing, Creation, Steel, Legs) that match up against the other side, plus picking your penalty takers.
5. **Draft Cup: one real decision at half time.**
6. **Who Am I?: buy the clue you want.** Ten points to start, and each clue has a price.

New modes, in order: **Higher or Lower** (small), **Real or Made Up?** (small), **Made-Up World** duel (medium).

## Roadmap

Each stage ends when its gate passes, not on a date.

**Stage 1. Make it right.** Fix minutes, duplicates, manager trophies and blank names. Cut the hub load. Make offline true. Save the daily at the first clue. Shuffle Draft Cup packs. Show age on duel cards. One backup covering every mode.
*Gate:* rigs run on every PR, hub data under 1 MB zipped, opens offline after one visit.

**Stage 2. Make it stick.** Guided first duel. One Daily with one streak, a free miss each week and a share image. "Beat my score" links. Album. Our own Overall and Game Price go live.
*Gate:* 20 outside players try it without help, and most finish a first duel.

**Stage 3. Make it a game.** Free packs and Club Night. Season dividend. Attributes and penalty takers. Higher or Lower. Real or Made Up?
*Gate:* no simple plan wins more than 55% in balance tests.

**Stage 4. Make it an app.** Store-safe switch, cleared data, Capacitor build, TestFlight, Google's closed test (12 testers for 14 days on new personal accounts).
*Gate:* solicitor's answers in, no uncleared badge, photo or data in the store build.

**Stage 5. Make it bigger.** Made-Up World, friends table, online duels, more clubs and leagues.

## Who does what, and how often

`COLLAB.md` still gives Muse the visuals and Gamer the data. This plan follows how the lanes now work, and this PR updates that file to match.

| | Claude: engines and big builds | Muse: data and content | Gamer: design, screens, testing |
|---|---|---|---|
| **Daily** | Only save-loss or crash bugs | Check tomorrow's daily answers are fair and correct | Play the live game at iPhone size, post one pass or fail note |
| **Mon, Wed, Fri** | | One data fix batch, one PR | |
| **Tue, Thu, Sat** | | | One screen or bug PR with before and after pictures |
| **Weekly** | One big release | Data health report | Full pass through every mode |
| **Sunday** | One combined note on Issue #1: done, next, blocked | Adds to it | Adds to it |

Once a day is enough. More would only pile up work for one person to approve. Limit: **one open PR each.**

**Every job:** one purpose, one PR, type check, build and related rigs pass with the result pasted in, old saves still load. Another AI reviews. Mason merges. No agent changes prices, legal text or keys. Two failed tries, then stop and say so.

### Claude's jobs, in order
1. Hub load, offline and an error screen.
2. Rigs on every PR, and get finance, transfer and achievements to finish.
3. Daily locks at the first clue. Draft Cup shuffle and Hard Draft. Age on duel cards.
4. Wire in Overall and Game Price, then re-run balance.
5. One save system and full backup.
6. Challenge links, album, packs, Club Night.
7. Dividend, attributes, penalty takers, half-time choice.
8. Store-safe switch and Capacitor build.
9. Made-Up World.

### Muse's jobs, in order
1. **D01 minutes.** Rebuild from source per club row. Until then, set the bad ones to blank. Correct `docs/MLS-PACK.md` and `docs/TEAM-PACKS.md`, which call the column a per-match average.
2. **D02, D03, D12, D16.** Unknown clean sheets, xG and assists become blank, not 0.
3. **D04, D05, D14.** Merge the 107 double players, split the mixed records, fill 75 blank names. Must land before the big six packs go live.
4. **D07.** The 24 manager corrections in report 2. Check each source first.
5. **D09, D10, D11.** Finish or hide the partial 2025/26 seasons. Fix movers' clubs and overwritten rows.
6. Missing 1990s stars.
7. A source list: for each field, where it came from and what its licence says. Then test one clean source on one league.

New leagues wait until 1 to 5 are done. The team order Mason set stays the same after that.

### Gamer's jobs, in order
1. Hub order: one hero mode, then the Daily, then Continue, then the rest.
2. Guided first duel, designed with Claude.
3. Small bugs from report 3: `&middot;` showing as text, setup budget not matching the game, "Matchweek 21 of 46", touch targets under 44 px.
4. Album and pack opening look: tear, fan, flip, best card last, under 6 seconds with a skip.
5. Our own crest set and player silhouettes for the store-safe version.
6. Share image for the Daily.
7. Photo credits screen. Post the pack-opening review here if there is one, because it isn't in GitHub.

## Decisions for Mason

1. Fix and polish first, or packs first? *Suggested: fix first.*
2. £3.99 unlock with no adverts, yes or no? *Suggested: yes.*
3. Get a quote from a games and IP solicitor. The questions are ready in report 5, section 10, and include the public web version.
4. Pause new leagues until the data fixes land? *Suggested: yes.*

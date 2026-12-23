# Tight Margins: game design and technical review

Date: 23 December 2026. Code reviewed: `main` at `759afb6`. Nothing in the repo was changed.
Paths are relative to the repo root. The screenshots and scratch scripts were not committed.

## 1. Plain summary

The game is real and it works. I finished a duel, won a Draft Cup, played the quiz and played a Long Haul season. I saw no script crash online. The strongest idea is the sealed card: judge a footballer without his name, pay, then see who he was. No other mode has a moment that good. Build the app around it.

Six things hold it back.

1. **The ratings are wrong for the biggest Premier League strikers.** About a third of the outfield rows with minutes in Spain, Germany, Italy and France hold minutes per goal, not minutes played. That inflates those leagues and pushes Henry, Shearer, Salah, Kane and Rooney down by about 10 points. Around 408 Icons change hands when it is corrected.
2. **Skill is hidden in the wrong place.** In the duel, age and price say most about future value. Goals only become a useful clue once you know the age, and most cards do not show the age.
3. **Draft Cup shows the rating and sorts the pack best first.** The best simple plan is to tap the first card eleven times. Then you watch.
4. **There is no thread between modes.** Nothing you do in the quiz helps the draft. A collection fixes this.
5. **The first screen downloads the whole player database.** 3.2 MB before anything shows. About 2.3 MB of that is not needed.
6. **"Works offline" is not true after one visit.** I got an empty screen.

Do first: fix minutes, fix the first load, put age on every duel card, hide or shuffle ratings in Draft Cup, close the daily replay hole. All are small jobs. Then build the collection album with free packs. Then a made-up world, which also gives a legal fallback.

## 2. Scorecard

Scores are my opinion. The reasons mostly rest on measurements below.

| Mode | Score | Why |
|---|---|---|
| Tight Margins duel | 7 | Best idea and best reveal. Weak clue design, slow opponent turns, no reward after the end |
| Draft Cup | 6 | Quick, clear, good to look at, sharable by link. Picks are nearly automatic and matches are only watched |
| Who Am I? | 6 | Clean and well tested. Same clue order nearly every time. Medium is too hard |
| The Long Haul | 6 | Most depth by far. Heavy first screens and one rating number per player |
| Daily challenge | 5 | Right idea. Can be replayed, no friends table, first result is local only |
| Achievements | 4 | 43 badges, three of them unlock a boost. Nothing else is earned |
| App readiness | 4 | Good base. Load size, offline, crash handling and rights all need work |

## 3. What I measured playing it

390 by 844 screen, service worker off, intro skipped, production build.

| Item | Result |
|---|---|
| Hub to first duel choice | 2 taps (card, Kick off). The setup screen lists 6 steps, but all have defaults |
| Hub to first cup pack | 4 taps. Five settings screens worth of choice before any play |
| Hub to first quiz clue | 2 taps |
| Hub to first Long Haul match | About 3 taps plus a season menu. The club list is long and unguided |
| Classic 7-a-side duel, selling nobody | About 45 taps, 49 seconds for a script. I guess 6 to 10 minutes for a person who reads |
| Cup draft | 22 taps. Full cup 3 rounds, about 5 minutes for a person (guess) |
| Daily from hub | 2 taps. The hub button opens the mode menu, not the daily |

First-run confusion seen:
- The hub never says which mode to try first. All five cards are the same size.
- Duel setup said "Standard £45.0m" with a random span. The game then opened with £195m each.
- A sealed card reading "Goalkeeper, Chelsea, £51.0m, 2019/20" is not sealed to any fan. It is Kepa. The club clue gives names away in Classic.
- Draft Cup shows 17 leagues on step one.
- After a live Long Haul match ends you land back in the office. There is a one line result but no match report moment.
- One match took Pembridge from fresh to 52% energy, and 8 of 11 were marked tired after week one.

## 4. Mode by mode

### 4.1 Tight Margins duel

**Loop.** See five sealed cards, sign one, see the name, then hold or sell over seven seasons. Most money wins.

**What decides it.** Cash plus market value at the end (`client/src/game.ts` `finalSide`, `teamValue`, `valueAt`). No match is played. Goals, assists and the rest are only clues.

**Measured: which clue predicts value seven years later.** 23,342 player-seasons, 2005 to 2018, big five leagues. The number is a rank correlation from 0 to 1.

| Clue | Forwards | Midfield | Defenders |
|---|---|---|---|
| Age | -0.62 | -0.62 | -0.57 |
| Career apps | -0.45 | -0.47 | -0.46 |
| Price | -0.31 | -0.31 | -0.34 |
| Value trend | 0.20 | 0.25 | 0.21 |
| Goals | 0.00 | 0.02 | 0.03 |
| Goals, once age and price are known | 0.28 | 0.17 | 0.16 |
| Goals plus assists, once age and price are known | 0.32 | 0.20 | 0.17 |

So the stats do hold skill, but only when age is on the card. Each card gets one identity clue at random out of age, nation or club (`IDENTITY_KEYS`, `dealCards`). Two cards in three show no exact age. The player is asked to use goals without the one fact that makes goals useful.

**Measured: simple plans against the CPU, 300 games each.**

| Plan | Classic 7 win % | One a season 7 win % |
|---|---|---|
| Always cheapest | 21 | 51 |
| Random | 23 | 42 |
| Always dearest | 21 | 39 |
| Always youngest (plan can see true age) | 61 | 79 |
| Knows every future value | 83 | 95 |

These plans never sell. The runs vary by a few points: a second 300 game run gave 24, 21, 30, 55 and 85 in Classic. The young plan matches Muse's finding in `docs/META-SCATTER.md`. In One a season, tapping the cheapest card every time is a coin flip. That is too kind.
The CPU ends with about 60% of its budget unspent. In my game it finished with £141m of £195m in cash and won. That looks like it did nothing.

**Shallow:** no reason to want a famous player. No rivalry over the same card. Extra clues are random.
**Retention:** daily, share card, continue button. No ladder and no rewards.

### 4.2 Draft Cup

**Loop.** Eleven packs of 5 or 6 cards, pick one each, then three or four knockout matches with one boost each.

**What decides it.** One rating per card (`client/src/draftcup.ts` `allCards`): 58% market value rank, 30% production rank, 12% appearances rank, all within season and position. Production is goals and assists per 90 for forwards and midfielders, clean sheets plus goals and assists for defenders, clean sheets for keepers. The match uses only four line averages (`rateTeam`, `expectedGoals`).

**Stored but not used in the rating:** xG, xA, shots, key passes, saves, tackles, interceptions, big chances, penalties, goals conceded, wins, cards, European games, height, foot, caps, detailed role, career path.

**Measured, 1,000 cups each, eight teams, 4-4-2:**

| How you pick | Sunday League | Professional | Legend |
|---|---|---|---|
| First card every time, first boost | 90% | 44% | 8% |
| Random card, suggested boost | 38% | 4% | not run to the end |
| First card every time, no boost | 89% | 40% | 7% |
| First card, suggested boost | 90% | 44% | 9% |
| First card, re-roll weak packs | 91% | 52% | 15% |
| Best mix of rating and chemistry, no re-rolls | 89% | 42% | 9% |

Boost choice is worth 2 to 4 points. Re-rolling is worth about 8 at Professional and 6 at Legend. Chasing chemistry with a simple bot added nothing. The pack is sorted best first in code (`drawPack` ends with a sort by rating) so the choice is made for you. Chemistry averaged only +1.0 of a possible 6 when ignored.
Legend at 8 to 15% for a sensible player feels like a wall. That is fine if it is labelled as such.

**Fun:** odd mixes of eras, quick result, a cup link for friends that gives the same packs.
**Shallow:** no choices during a match. Opponents carry a hidden handicap (`LEVELS.bonus`), so their shown defenders do not average to their shown DEF score.

### 4.3 Who Am I?

**Loop.** Clues appear one at a time. Fewer clues means more points.

**What decides it.** What you know. `fameOf` ranks players by peak value, apps and European games. Easy takes the top 3%, Medium 25%, Hard all (`DIFFICULTY_SHARE`).

**Measured, 1,500 rounds:** 99% have nine clues in the same order: role, nation, birth period, a club, one season, build, birthplace, club path, initials. Clue one is always like "He played as a forward in the 2000s and 2010s". The 10 point answer is a lottery.
Easy holds 375 players, Medium 3,117, Hard 12,467. Medium is described as "Well known players" but includes Beñat Prados and Lucas Höler. The daily uses Medium. The next 30 dailies include Kakhaber Kaladze, Roque Mesa and Marc Pubill beside Fernando Torres. That will break streaks for normal fans.

**Fun:** the club path clue is the star. Search and spelling help are good.
**Shallow:** you cannot choose a clue or risk points. The name is thrown away after the round.

### 4.4 The Long Haul

**Loop.** Pick a club, set team and tactics, play or sim weeks, trade in windows, keep the board happy.

**What decides it.** One number, `rating`, bent by form, morale and energy (`career.ts` `effectiveRating`, `teamRatings`, `simMatch`). Rating comes from market value with small extras for apps and goals (`ratingFromValue`). Potential leans on the player's real future peak value (`potentialFor`), so a fan who knows history can buy future stars. That is good fun and should be sold as a feature.

**Unused:** all passing, shooting, tackling and saving stats, height, foot, caps, detailed role.

**Measured:** in my hands-off Everton season, 35 points, 17th, stayed up and was still sacked. In the rig, picking the freshest side each week gave 55 points and 7th on average (40 seasons, four clubs). One season proves little, but it points to resting players being a big skill. Sim season warned me about tired players and still did not rotate them. All-out attack plus high press gave 57.6 points and sitting deep gave 53.3. Those gaps are close to the noise for 40 seasons, so I do not call it a fault.

**Fun:** real squads, academy choice, sacking and job offers, cups.
**Shallow:** two forwards rated 66 play the same.
**Heavy:** eight tabs, long pages, five sim buttons at the bottom.

### 4.5 Daily and achievements

The daily strip is clear and has a good spoiler-free share text. The first finished result counts, but nothing locks at the first move. Achievements unlock three cup boosts and nothing more. Top Table unlocks just by choosing a Premier League club.

## 5. Confirmed bugs

Reproduced in the build or proved by script unless marked.

| # | Size | Bug | Repro or proof | Where |
|---|---|---|---|---|
| 1 | High | Wrong minutes distort ratings and clues. Haaland 2020/21 at Dortmund: 28 games, 27 goals, "89 minutes" | 5,826 of 18,238 outfield rows with minutes and 20+ apps in ES, DE, IT, FR show under 15 minutes a game. 1,075 of 2,401 outfield Icons rest on such rows | `client/src/data/players.json` field 9, `draftcup.ts` `production` |
| 2 | High | Hub loads the full player and career data. Comment in `App.tsx` says it imports none | `index.html` preloads both data files. Chain: `AchievementToaster` to `achievements.ts` to `draftcup.ts` and `career.ts` to `game.ts` | `client/src/achievements.ts` lines 4 to 7 |
| 3 | High | Blank screen offline after one visit, while the hub says "Works offline" | Open once, go offline, reload. Page text length is 0. After a second online visit the hub works | `client/public/sw.js` install list has no JS or CSS |
| 4 | High | Opening a mode offline that was never opened leaves a blank page | Offline, tap Draft Cup. The text is empty. There is no error boundary in the code | `client/src/App.tsx` |
| 5 | Medium | Daily quiz "One attempt" can be replayed | Reveal all nine clues, reload, open again. Back at clue 1 worth 10 points | `GuessWho.tsx` `Daily` saves only in `finish` |
| 6 | Medium | Cup story names the wrong boost when you are the away side | I won the final with Second Wind. The story said "All-Out Attack did its job". The giant-killing line uses the same swapped sides | `DraftCup.tsx` lines 120 and 121 |
| 7 | Medium | Player photos are all missing | The list names 1,377 photos. The folder `client/public/art/players` does not exist. Each listed player causes a 404 and then a silhouette. A 673 KB list still loads | `PlayerPhoto.tsx`, `pl-player-imagery.json` |
| 8 | Medium | Setup budget does not match the game | Random span shows £45.0m. My game started at £195m | `Duel.tsx` line 347 |
| 9 | Medium | xG for 2025/26 covers only part of the season | xG to goals ratio is 0.13 in 2025/26 and 0.9 to 1.15 before. Haaland shows 27 goals and 4.9 xG | `players.json` |
| 10 | Low | Text code shown on screen | With a 2 day streak the duel daily card reads "&MIDDOT; 2-DAY STREAK" | `Duel.tsx` line 461 |
| 11 | Low | Stadium does not fit the year | Everton 2003/04 plays at Hill Dickinson Stadium, opened in 2025. The office says 50,507 attend and Finance says 38,000 seats | `club-meta.json`, `Manager.tsx`, `finance.ts` |
| 12 | Low | Raw club labels and wrong era names | "Hereford United (- 2014)", "Chester City (- 2010)", Milton Keynes Dons in 2003/04 | career league data |
| 13 | Low | Premier League season shows "Matchweek 21 of 46" | Any Premier League career | `Manager.tsx` line 235 |
| 14 | Low | "Sim to January" is still offered in January | Sim to January, look at the buttons | `Manager.tsx` |
| 15 | Low | Continue card on the hub ignores a saved Draft Cup | Read in code. It looks at matches and careers only | `App.tsx` `Hub` |
| 16 | Low | Seven managers have two spells in one league and lookup takes the first | Dalglish, Keegan, Capello, Koeman, Daum, Stevens, Puel. A Barcelona Koeman card becomes the Valencia one. Found by reading, not seen in play | `game.ts` lines 1116 and 1264 |
| 17 | Low | Same intro film shipped twice, 3.3 MB wasted | Only the v6 file is used | `client/public/media` |

How sure I am about bug 1: minutes times goals gives a sane total. Haaland 89 x 27 = 2,403. I rebuilt all 31,970 forward and midfield ratings with that repair. 5,649 moved by 3 or more, 3,216 changed tier. Henry 2003/04 goes 88 to 98. Shearer 2001/02 goes 87 to 97. Salah 2018/19 goes 88 to 98. Real minutes from a source would be better than my repair. Many other rows are blank, and the code then guesses 75 minutes a game.

## 6. Using player stats to make play more competitive

**What is really stored** (55,408 big five rows): apps, goals, assists, clean sheets and league 100%. Penalties 70%. Minutes 59%, many wrong. Shots 49%. xG 42%. European games 30%. Wins 27%. Goals conceded 20%. Tackles 15%. Big chances 8%. Saves 1%. Of 20,867 profiles, height covers 19,887, foot 19,387, detailed role 18,750, career path 20,500 and caps 6,988.
Rule: build on fields near 100%. Use thin fields only as a small extra.

**1. Core clues on every card (duel).** Always show age band, apps and value trend. Keep three random clues. In Classic, drop club as a free clue and sell it as the dear one.
Example: Haaland 2022/23 would show 21 to 23, 35 apps, value up 15%, plus three from 36 goals, 8 assists, xG 32.8 and so on.
Risk: makes youth easier to spot, so pair it with number 2 and different CPU styles.

**2. Season dividend (duel).** Players pay you while you own them.
Points: forward = goals + 0.6 x assists + 0.1 x apps. Midfielder = 1.3 x goals + assists + 0.1 x apps. Defender and keeper = clean sheets + goals + assists + 0.1 x apps. Money = budget x 0.0015 x points.
Example: Haaland 2022/23 has 36 + 4.8 + 3.5 = 44.3 points. On a £195m budget that is £13.0m for the season.
Tested over 300 games a plan: always dearest rises from 30% to 34% in Classic. Always cheapest falls from 24% to 14%, and from 53% to 43% in One a season. The young plan falls only from 55% to 52%, so this is not a full cure alone. Risk is low.

**3. Four attributes per card (cup and career).** Each is a percentile in his season and position.
Finishing = goals per app. Creation = assists per app. Steel = tackles plus interceptions, or team clean sheets when missing. Legs = apps.
Example: Mark Noble 2015/16, 37 apps, 7 goals, 4 assists, 103 tackles, 83 interceptions. Against Premier League midfielders that year: Finishing 93, Creation 72, Steel 97, Legs 91. His single rating is 81, so he becomes a real choice over a flashier 85.
Risk: Steel data covers 15% of rows. Mark estimates and keep the weight small.

**4. Matchups (cup).** Your attack uses 0.6 Finishing + 0.4 Creation against their Steel. Goals = 1.32 x exp(0.052 x gap) x (1 + 0.004 x (your Creation - their Steel)). Cap the last part at 0.85 to 1.15.
Example: Creation 85 against Steel 60 gives x1.10. Show scouting before the draft ends so picks can answer the opponent.
Risk: re-run the cup rig for win rates.

**5. Penalty takers and shootouts (cup).** Player picks five takers. Chance = 0.72 + 0.01 x min(penalties scored that season, 10). Keeper takes off 0.002 x (rating - 70).
Example: Ciro Immobile 2019/20 scored 14 penalties. 0.72 + 0.10 = 0.82. Against a 90 keeper that is 0.78.
Risk: 30% of rows have no figure. Treat blank as 2.

**6. Old team mates (chemistry).** Same club and same real season gives +0.8 a pair. Shared career club in different years gives +0.2. Cap 6 in total.
Example: Haaland and Foden, both Man City 2022/23, gives +0.8. Today they get +0.6 for the club and nothing for the season.
Risk: one club stacking. Cap 4 from any one club.

**7. Height at set pieces (cup and career).** Extra goals a match = 0.25 x (1 + 0.05 x average height gap in cm), held between 0.1 and 0.4.
Example: Haaland is 195 cm. The average defender in the data is 183.5 cm. A side 4 cm taller gets 0.30.
Risk: small and easy to see. 9% of core players have no profile, so use the position average.

**8. Buy the clue you want (quiz).** Start with 10 points. Player picks a clue type. Role costs 0, nation 1, height and foot 1, one season 2, a club 2, club path 4, initials 5. A wrong guess costs 1.
Example: Haaland. Pay 1 for Norway, 1 for 195 cm left-footed, answer for 8 points.
Risk: a best order may appear. Rotate which types are on offer each round.

## 7. Pack opening

**Earlier work in the repo.** I searched all `gamer/*` and `muse/*` branches and docs. There is no pack-opening review. The nearest is `docs/OVERSEER-REPORT-MUSE.md` on `origin/muse/overseer-report`. It says no to paid packs and yes to a collection album (Additions item 6). I agree. If the owner has a separate reply from Gamer or Grok, it is not in GitHub.

**Verdict: feasible, medium size, worth doing, free only.** Draft Cup already deals packs, weights by rarity and has cards with four tiers. Never sell random packs. Sell known things such as a league album or a card style. That avoids most loot box rules and suits store rating rules, but take advice before launch.

### Rarity from real data

Counted from the rating the game uses now. 140,569 cards across all 17 leagues, 27,539 players. Fix bug 1 first because it moves many cards.

| Tier | Rating | All leagues | Big five | Premier League | Suggested chance a card |
|---|---|---|---|---|---|
| Bronze | under 70 | 106,375 | 29,332 | 5,840 | 55% |
| Silver | 70 to 79 | 21,898 | 15,385 | 4,927 | 28% |
| Gold | 80 to 89 | 9,549 | 8,033 | 3,082 | 13% |
| Elite | 90 to 95 | 1,985 | 1,844 | 679 | 3.4% |
| Legend | 96 and up | 762 | 747 | 255 | 0.6% |

By era, Legends in the big five: 29 in 1992 to 94, 68 in 1995 to 99, 209 in 2000 to 09, 266 in 2010 to 19, 175 since 2020.

140,000 cards is not a collection. Nobody finishes that. Make small albums. Good first ones: best 60 of one league season, one club across the eras, one world of made-up players.

### Duplicates and earn rate

I simulated 300 collectors, five cards a pack.

| Album | No help | Half of duplicates re-dealt, and 4 duplicates buy a missing card |
|---|---|---|
| All 435 of Premier League 2003/04 | 811 packs, 270 days at 3 a day | 126 packs, 42 days |
| Best 60 of that season | 116 packs, 39 days | 19 packs, 6 days |

Use the second rule. Earn one pack for each daily played, one for a won cup or duel, one for a 3 of 5 quiz. Cap at 4 a day. Always give a pack for a finished loss. Give a sure Gold every 10 packs.

### Data and storage

Record: `{ v:1, owned:{ cardId:count }, shards, unopened:[{seed, album}], log }`. Card id already exists as `playerId:season`. Rating can change, so save only the id.
5,000 owned cards take 65 KB as short text or 153 KB as full records. One owned bit for every card is 23 KB. All fit easily. Use IndexedDB through `client/src/api.ts`, not localStorage, so backup and export cover it. Without a server players can edit their own save. That is fine until trading or ranked play.

### Animation

Use CSS 3D flips. Tear strip, five backs fan out, tap each, best last, with a gold flash and sound. Reduced motion shows the cards at once. No new library. Aim for under 6 seconds with a skip.

Reuse: `drawPack`, `RARITY_W`, `tierOf` and seeded `rand` in `draftcup.ts`. Card faces and tier styles in `DraftCup.tsx` and `draftcup.css`. The duel reveal flip in `Duel.tsx`. `ScreenWipe` in `Motion.tsx`. Sounds in `sound.ts`. The toaster for rewards. `api.ts` for saves.

### Feeding each mode without breaking fairness

- **Quiz.** Right answer adds that player to the album at once. Best and cheapest link of the three.
- **Duel.** Each player you signed goes in the album at full time. Owned cards never affect play.
- **Draft Cup.** Normal, daily and link cups stay fair, no owned cards. Add a separate Club Night where you build an XI from your album under a rating cap, for example 850 total for eleven. Then a deep album gives more choices, not more power.
- **Long Haul.** Cosmetic only, such as a legends wall.

Effort: album and store S to M. Rewards S. Opening screen M. Club Night M. Trading L because it needs a server.

## 8. New modes

**1. The Made-Up League (top pick).** A world of 40 clubs in two divisions, with invented towns, crests and 1,000 players. Each world has a seed, so friends share one world by link. Players have the four attributes from section 6, a hidden ceiling, a short life story and a career that moves on each season. Play the sealed duel with real suspense, because nobody knows the future, not even an expert.
Why it might work: the duel's biggest flaw is that names and clubs give the answer away. A made-up world removes that. It also needs no names, badges or photos licence. Why it may not: real football memory is the main hook today. Test it as an extra, not a swap.
Reuse: fictional club names (`FANTASY_A`, `FANTASY_B`), generated badges, `generatedPlayer`, `develop`, `valueFor`, fixtures, cups, finances and brands. Work needed: names. Today there are 30 first names and 30 surnames, all England, which is only 900 pairs. Add about 12 nations with 200 names each and a check against real players.
Size: duel in a made-up world M. Full made-up career L.

**2. Real or Made Up?** Five career cards, one is invented. Spot the fake. 60 seconds, easy to share. Uses the quiz data and the generator. Size S to M. Good daily.

**3. Higher or Lower.** Two cards, which was worth more or scored more. Best run wins. One tap play and a natural first screen. Size S.

**4. Budget XI.** £100m and a rule for the day, such as no two from one club. Highest team score wins. Uses the cup engine. Size S to M.

**5. Ghost duel.** Beat a friend's saved run on the same seed by link. Uses the daily seed code. Size M, no server needed.

Do first: 3, then 2, then 1.

## 9. Ready to be an app?

### Measured

Served with gzip from this machine, one run per mode, so real phones will differ.

| Test | Fast | 4x slower CPU, 10 Mbps | 4x slower CPU, 1.6 Mbps |
|---|---|---|---|
| Hub visible | 0.4 to 0.7 s | 3.1 to 3.7 s | 13.5 to 13.8 s |
| Open a mode after that | 0.4 to 0.6 s | 0.5 to 1.4 s | 2.3 to 3.4 s |

- Hub download 3.17 MB in 31 files: player data 1.76 MB, career data 0.55 MB, the rest 0.87 MB. A first visit adds the 3.3 MB intro film.
- Build output 51 MB raw. All 17 leagues add about 2.3 MB zipped and took 3.7 s with a 4x slower CPU.
- Memory 49 to 56 MB in a core mode, 123 MB with all leagues. Acceptable, but watch old phones.
- One career save is about 867 KB. Fine in IndexedDB.
- Tap targets: 14 of 14 buttons on the duel draft screen are under 44 px in height or width. Some by 1 px, clue buttons are 36 px. 42 text pieces there are under 11 px. Draft Cup is much better, 1 of 40.
- `tsc` passes. The daily rig passes. The quiz rig ran 146,235 checks with no failure. The cup, club and staff rigs did not finish in 60 seconds, but Claude re-ran them with more time and all three passed.
- Deploy runs type check and build only. No rig runs, so a balance or save fault can ship.

### Structure

19,157 lines of client code. Largest: `career.ts` 2,014, `Duel.tsx` 1,840, `game.ts` 1,774, `Manager.tsx` 1,275, `DraftCup.tsx` 1,016. Engines are kept apart from screens, which is very good for an app. `game.ts` also owns the data loading, and that is what drags the data into the hub. There are three copies of the seeded random code and two card formats called Card. Split data loading out first. `recharts` is installed and unused.

### Route (opinion)

Wrap the web app with Capacitor for iOS and Android. Do not rewrite. Bundle all data in the app, which removes the load and offline problems. Before a store build: fix bugs 1 to 4, add an error screen, PNG icons (there is one WebP icon only), native share, haptics, save backup, and settle names, badges, photos and data rights. The repo's own note calls the crests a "Personal hobby build". League logos sit on the hub today. A switch to generated badges is ready because `Badge.tsx` already draws them.

Works with no server: all solo modes, link challenges, same-phone play, album.
Needs a server: friends table, ranked, cloud saves, trading, live duels, trusted daily scores. Start with one small service for daily scores and friends.

## 10. Proposals ranked by impact against effort

S is up to two days, M about a week, L two to four weeks, for one person. These are opinion.

| Rank | Job | Impact | Effort |
|---|---|---|---|
| 1 | Fix minutes, then re-rate all cards (bug 1) | High | S to M |
| 2 | Cut data from the hub load (bug 2). About 73% less to download | High | S |
| 3 | Age, apps and trend on every duel card | High | S |
| 4 | Draft Cup: shuffle the pack, add Hard Draft with ratings hidden until signed | High | S |
| 5 | Offline file list and an error screen (bugs 3 and 4) | High | S |
| 6 | Save the daily at the first clue or pick. Use Easy players on most days | High | S |
| 7 | Guided first duel, one real choice in under 20 seconds, then offer the daily | High | M |
| 8 | Album fed by quiz answers and duel signings, no packs yet | High | M |
| 9 | Free packs and the opening scene | High | M |
| 10 | Higher or Lower, and Real or Made Up? | Medium | S to M |
| 11 | Season dividend plus CPU styles that spend their money | Medium | S to M |
| 12 | Quiz with bought clues and mixed clue order | Medium | S to M |
| 13 | Four attributes, matchups and penalty takers in the cup. One choice at half time | High | M |
| 14 | Made-up world duel | High | M |
| 15 | Friends table and trusted daily scores | High | L |
| 16 | Career: auto rest in Sim season, match report, shorter office page | Medium | M |
| 17 | Capacitor build with a no-badges switch | High | M |
| 18 | Full made-up career | High | L |

**Best next step:** ranks 1 to 6 in one release, then 7 and 8. Do not build packs on ratings that are about to change.

## 11. What I did not test

Two-player modes on one phone, One a season by hand, a full second career season, Safari or a real phone, a screen reader, and the live website. Session times for people are guesses from tap counts. The simulated plans are simple bots, not real players.

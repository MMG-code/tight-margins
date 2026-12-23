# Tight Margins: internal data integrity audit

Checked on main at commit 759afb6. Loaded through the game's own loader (`loadExtraLeagues()` run with `npx tsx`), so these numbers are what the game really uses. Nothing in the checkout was changed.

## Plain English summary

The core of the data is good. Appearances, goals, player ids and club lists hold up well, and 15 of 16 famous scoring totals I tested were exact. The files have no broken rows, no NaN, no negative numbers and no repeated ids.

The problems sit in five places.

1. **Minutes are wrong for 35,906 outfield rows.** The source column holds minutes PER GOAL, not total minutes. We store and show it as minutes. Messi 2011/12 shows 65 minutes for 37 games. This also breaks Mins / game and every per-90 clue. It is easy to fix.
2. **Clean sheets show 0 when we just do not know.** Every defender, midfielder and forward outside the Premier League shows 0 (116,715 rows). So do 260 keepers in 2025/26.
3. **107 Premier League players exist twice.** Son, Alisson, Robertson, Van Nistelrooy, Kuyt and others have one card for the Premier League and one for everywhere else, with different prices.
4. **Prices before 2004/05 are all estimates, and too low at the top.** Prices jump when real values start. Rooney goes from £2.4m to £31.5m in one summer.
5. **Early seasons abroad are very thin, and some 2025/26 data is half finished.**

### Headline numbers

| Measure | Value |
|---|---|
| Players after merge | 27,729 |
| Player-seasons after merge | 140,701 |
| League packs | 16 leagues plus Leeds |
| Seasons | 1992/93 to 2025/26 |
| Prices that are modelled, not real | 32,416 of 140,693 (23%) |
| Modelled share before 2004/05 | 100% |
| Players with no profile | 6,862 (25%) |
| Named club-seasons with fewer than 11 players | 2,478 of 9,062 (27%) |
| Named club-seasons with no goalkeeper | 1,876 of 9,062 (21%) |
| Rows whose club shows no real crest | 40,279 (29%) |
| Player photos listed / on disk | 1,377 / 0 |

The two club-season counts skip Premier League clubs with fewer than 5 rows, because those are wrong club labels (issue D10).

## Priority issues: CONFIRMED

Owners are suggestions. Data pipeline means whoever owns `scripts/build_*.py`.

| ID | Severity | Count | Example | Fix | Owner |
|---|---|---|---|---|---|
| D01 Minutes are minutes per goal | Critical | 35,906 rows, plus at least 149 in MLS | Di Natale 2009/10: 35 apps, 29 goals, "104" minutes. 104 x 29 = 3,016 | Multiply by goals per source row before adding clubs together. Use dcaribou minutes from 2012/13 where present. Until then hide `mins`, `minsPerApp` and all `/90` clues on these rows | Data pipeline |
| D02 Unknown clean sheets stored as 0, outfield | High | 116,715 rows, 100% of outfield rows outside PL | A Real Madrid centre-back shows "Clean sheets 0" and "Clean-sheet 0%" | Store null for outfield players outside PL, and make `cs` and `csRate` show a dash for null | Data pipeline, plus small `game.ts` change |
| D03 Unknown clean sheets stored as 0, keepers 2025/26 | High | 260 of 261 keepers in 10 leagues | All 29 La Liga keepers show 0 | Fill from results, or null | Data pipeline |
| D04 Same player, two ids | High | 107 players, 366 PL-side rows | Son `pl4999` and `91845`. Alisson `pl20559` and `105470` | Build a crosswalk from `split_identities.csv` and merge into the Transfermarkt id, then keep the real values | Data pipeline |
| D05 Two people in one record, or wrong profile | High | 14 confirmed, 2 suspected, likely more | Alan Smith `3768` is Arsenal (born 1962) and Leeds (born 1980). He is "55" at Notts County | Split using the existing `position_overrides.json` split system | Data pipeline |
| D06 Price jump from 2003 to 2004 | High | 2,404 players cross it. 664 at least double, 286 at least triple | Ferdinand £6.1m to £21.3m. Ronaldinho £6.1m to £32.3m | Refit the pre-2004 model so its 2003 output meets real 2004 values, above all for top players and under 26s | Data pipeline, balance check by game design |
| D07 Manager titles wrong | High | 7 wrong entries, 5 missing | Mourinho has the 2013/14 league. City won it. He won 2014/15 | Apply `manager_title_errors.csv` | Data pipeline |
| D08 Photos not in the build | High | 1,377 of 1,377 files missing | `art/players/pl/theo-walcott.webp` | Run the fetch script and commit the files, or remove the claim. The game falls back to a silhouette, so nothing looks broken | Imagery |
| D09 2025/26 is only partly there | High | CH 26 rows, L1 and L2 none, EK 185 rows, max 8 games | Championship normally has about 580 rows | Reload after a finished source season | Data pipeline |
| D10 Wrong club on PL rows | Medium | 37 foreign clubs and 66 blank clubs | Morata 2018/19 is listed as "Atlético Madrid" in the Premier League | Pick the club from PL games only | Data pipeline |
| D11 Season rows overwritten at merge | Medium | 797 rows lost, 629 of them Championship | Lookman 2016/17: Everton (PL) replaced by Charlton (L1) | `{...core.s, ...rec.s}` lets the last file win. In 259 cases the row that won has fewer games. Keep the row with more apps, or keep both | Engine |
| D12 xG 2025/26 frozen early in the season | Medium | All 5 big leagues. xG is 14% of goals. Normal is about 95% to 114% | Kane: xG 4.1 with 36 goals | Null xG, xA and key passes for 2025, or refresh | Data pipeline |
| D13 European stats missing for 2025/26 | Medium | 0 rows, against 1,398 the year before | All players | Refresh | Data pipeline |
| D14 Blank player names | Medium | 75 players, 359 rows. Also 43 in championship.json and 84 in leagues.json | id `3445`, born 1981, Wolfsburg and Zaragoza | The source drops names with an apostrophe. players-lower.json has none at all. Fill by id. Until then stop dealing blank names in the Duel. Draft Cup and Guess Who already skip them | Data pipeline |
| D15 Crest names do not match | Medium | 362 club names, 40,279 rows | Benfica, Porto, Besiktas, Anderlecht, Olympiacos and PAOK badges are on disk but never found | Add aliases from `crest_alias_failures.csv` | Imagery / front end |
| D16 Assists missing but shown as 0 | Medium | 68 league-seasons, 7,809 rows | League One 2008/09: 976 goals, 4 assists | Null where the league total is not believable | Data pipeline |
| D17 Scottish season cut short | Medium | 2,300 rows from 2017/18 on | Kyogo 2022/23 shows 23 goals. The real figure is 27 | Add the games after the split. Nobody passes 33 apps | Data pipeline |
| D18 Fake date of birth 1970-01-01 | Medium | 39 players, 177 rows | Julian Schieber is "49" in 2018 | Null and fill from another source. The script uses this date as a default | Data pipeline |
| D19 Career list drops Willem II | Medium | 185 players | "II" at the end of a name is read as a reserve team | Add an exception in `build_profiles.py` | Data pipeline |
| D20 Career list cut to last 14 clubs | Low | up to 1,650 players at the cap | Leroy Lita's list has no Bristol City or Reading | Raise the cap, or mark the list as shortened | Data pipeline |
| D21 Club names not consistent | Low | 42 clubs with two or more spellings, more abroad | Parma, Parma Calcio 1913, AC Parma. 13 Greek clubs changed name in 2025 | One canonical club table with an id | Data pipeline |
| D22 Stale counts | Low | 2 places | Front page says 22,000 players and 103,872 rows. Real: 27,729 and 140,701. The Championship manifest says 10,746 rows and 10,117 load | Generate from the data | Front end |
| D23 Country names not consistent | Low | 114 blank, several double spellings | Türkiye 682, Turkey 360, Turkiye 22 | One lookup table | Data pipeline |
| D24 Leeds photos missing | Low | At least 4 files | `art/leeds/elland-road.webp` | Add or drop | Imagery |

## Evidence for the main findings

### D01 minutes

I tested the idea on outfield rows with 20 or more games.

| Outfield rows outside PL and MLS, to 2024/25 (median) | Raw minutes per game | Raw times goals, per game |
|---|---|---|
| 1 goal | 78 | 78 |
| 5 or more goals | 9 | 76 |

- Raw minutes fall as goals rise. Multiplying by goals puts it right.
- 34,493 of the 35,906 rows (96%) land between 30 and 92 minutes a game after the fix.
- Goalkeepers and Premier League rows are fine. 2025/26 is mostly fine because it comes from another source.
- 25,665 bad rows still pass the 270 minute check, so they can show a false per-90 figure. Piatek 2018/19 shows 7.2 goals per 90.
- The docs say this column mixes totals and per-match averages. That reading is wrong. The MLS builder multiplies by games for that reason, so Messi 2024 reads 1,406 minutes when 74 x 20 goals = 1,480.
- A player with two clubs in a season has two per-goal figures added together. Those rows need a rebuild from source, not a patch.

### D04 split players

All 107 share the exact date of birth and a matching name. I removed 6 false matches by hand. The two cards also disagree on price: 140 same-season conflicts are at least double. Van Nistelrooy 2004 is £4.45m on one id and £34m on the other. All 590 rows on `pl` ids from 2005 on use modelled values, even for stars.

### D05 mixed records

- **Two people in one record (10):** Alan Smith, Mark Wright, Tommy Wright, Rob Jones, David Robertson, David Smith, Martin Smith, Martin Scott, Michael Thomas, Jóhann Gudmundsson.
- **Right rows, wrong profile (4):** Thomas Sørensen, Dave Watson, Jamie Lawrence, Mark Davies.
- **Suspected only (2):** Bruno Ribeiro, Morten Pedersen.
- These come from general football knowledge plus the clubs and birth dates in our files. Check each before splitting.

### D06 values

Do the top tens look right? From 2004 on, yes: Messi, Ronaldo, Neymar, Mbappé, Haaland, Yamal. Before 2004, no.

| Era | Top modelled price | Comment |
|---|---|---|
| 1992 to 1994 | 1994: Zola £5.8m, then Bernd Hobsch £4.75m | Hobsch is second in all three years. Not believable |
| 1995 to 1999 | Figo £9.0m in 1999 | Shearer is £6.0m in 1996, the summer he moved for about £15m |
| 2000 to 2003 | Henry £19.2m | Zidane is £9.8m in 2001. Maldini is £1.13m in 2003 |

The Premier League median grows 14% to 25% a year from 2000 to 2003, then jumps 36% in one step in 2004. Young players gain most: ages 22 to 25 rise 63%, over 33s fall about 32%.

## Coverage

How full the squads are. Full detail in `coverage_league_season.csv`.

| League | Club count matches reality? | Squads usable from (90% of clubs have 11 or more players, every season after) |
|---|---|---|
| Premier League | Yes: 22 clubs to 1994/95, then 20 | From 1992/93 |
| La Liga | 13 of 20 clubs in 1992/93, right from 1995/96 on, bar one club in 1996/97 | 2003/04 |
| Bundesliga | 17 of 18 in 1992/93, then right | 2008/09 |
| Serie A | Yes | 2005/06 |
| Ligue 1 | Yes | 2010/11 |
| Championship | Yes from 2004/05. Nothing before. 10 of 24 in 2025/26 | 2006/07, except 2025/26 |
| League One | Yes, 2004/05 to 2024/25 | 2008/09 |
| League Two | Yes from 2004/05. 6 of 24 in 2003/04 | 2015/16 |
| Eredivisie | Yes from 1995/96, bar 2001/02 | 2012/13 |
| Scotland | Yes from 1997/98 | 2017/18 |
| Portugal | 1 club in 1992 to 1994. Right from 1998/99 | 2012/13 |
| Turkey | Right from 1995/96 | 2011/12 |
| Belgium | Right from 1995/96 | 2013/14 |
| Greece | Close to right. Squads very thin until about 2018 | 2019/20 |
| Poland | 1 player in 1992/93 | 2014/15, except 2025/26 |
| MLS | 8 of 10 in 1996, then right | 2017 |

| Period | Club-seasons | Fewer than 11 players | No goalkeeper |
|---|---|---|---|
| 1992 to 1999 | 1,543 | 1,309 (85%) | 871 (56%) |
| 2000 to 2004 | 1,182 | 609 (52%) | 383 (32%) |
| 2005 to 2009 | 1,485 | 366 (25%) | 300 (20%) |
| 2010 to 2019 | 3,049 | 185 (6%) | 296 (10%) |
| 2020 to 2025 | 1,842 | 48 (3%) | 65 (4%) |

This table includes the mislabelled PL clubs, so it adds up to slightly more than the headline. Real stars are missing in the thin years. Igor Protti, joint top scorer in Serie A in 1995/96, is not in the list for that season.

In the Long Haul, missing players are filled with made-up names. Several Division One squads from 2000/01 to 2003/04 have no real player at all.

## Freshness

- Data was built 21 December 2026 (MLS 22 December).
- **2025/26 looks complete for:** PL, La Liga, Bundesliga, Serie A, Ligue 1, Eredivisie, Portugal, Turkey. Players reach the full number of games.
- **Complete but short:** Scotland stops at 33 games. Belgium and Greece leave out the play-offs.
- **Stopped early:** Championship at 5 games, Poland at 8 games, MLS 2025 at 29 of 34.
- **Missing:** League One, League Two, and all of 2026/27, which is already under way.
- The files hold no match dates, so these are read from the highest games played. No exact last matchday can be given.

## Checked and fine

- No repeated id inside any file. No bad types. No negative numbers. More goals than games only in real cases such as Messi's 50 in 37.
- Positions: D 48,624, M 43,997, F 37,804, G 10,276 rows. No keeper has more than one goal in a season. No defender has 20. The highest is Tavernier with 17. No player switches in or out of goal. 207 players change outfield position. 375 disagree with their detailed position, for example Jesús Navas stored as M but listed as a right-back.
- No text damage in names. Accents are clean. Names such as Fjørtoft are correct.
- Profiles: 20,867, with no orphans. Heights are all believable.
- Club badge files: every crest the game asks for is on disk.
- Leeds pack: 384 players, 851 rows, matches the docs copy exactly. A keeper every season. 9 players with no birth date stay out of play, as designed.
- PL goals add up to 93% to 97% of the official total in the 12 seasons I checked. The gap fits own goals and players under 5 games.

## SUSPECTED, needs a human look

| ID | What | Count | Why unsure |
|---|---|---|---|
| S1 | One-year price dips or spikes of 3.5 times or more | 128 | Some may be real source values, others mixed records. Example Andy King 2009: £2.0m, £0.04m, £1.1m |
| S2 | More mixed-up identities | 1,176 players flagged, 731 after removing shortened careers | Most flags are harmless: renamed clubs, Willem II, or 2025 moves newer than the profile |
| S3 | Photo shown for the wrong namesake | 51 names, 136 players | Photos join on name only. Aaron Ramsey and Adam Smith each have two players. Not visible until photos ship |
| S4 | Darryl Powell set as centre-back in the override file | 1 | I believe he was a midfielder |
| S5 | 17 Leeds players marked as not in the pool although they are | 17 | Leaves them out of the Leeds Guess Who list |
| S6 | Leeds mid-season movers | 101 rows | Can show two clubs' totals under Leeds. Already noted in the docs |

## What I did not check

- No outside source was used. Comparisons with real results come from general football knowledge, so confirm D07 and D17 before editing.
- I did not check each player's goals, cards or assists against a second source.
- I did not check the other team packs in `docs/data/team-packs`, since the game does not load them.
- I did not check 2025/26 title winners, cups or European trophies one by one. Only league titles were reviewed for managers.
- Club name mismatches between managers and players exist (51 names). I did not trace any effect in play.
- I did not open badge images to confirm they show the right club.
- Licences and game balance are outside this audit.

## Suggested order of work

1. Hide the minutes and per-90 clues, and unknown clean sheets. Small change, stops false clues at once.
2. Rebuild minutes from source (D01) and null the unknowns (D02, D03, D12, D16).
3. Merge the 107 split players and split the mixed ones (D04, D05).
4. Fix manager titles, names, clubs and crests (D07, D10, D14, D15).
5. Refit pre-2004 prices (D06), then retest balance.
6. Refresh 2025/26 and start 2026/27 (D09, D13, D17).

## Files

All in `docs/swarm/data/`. Scripts are in `docs/swarm/data/scripts/`. Run `dump.ts` first, as it makes the merged file the others read. The scripts read and write in `docs/swarm/data/`, so move them back up one folder to rerun.

| File | Holds |
|---|---|
| minutes_per_goal_rows.csv | D01 rows with an estimated true figure |
| gk_2025_zero_clean_sheets.csv | D03 |
| split_identities.csv, split_identity_value_conflicts.csv | D04 |
| merged_wrong_person.csv, identity_mismatch_vs_profile.csv | D05, S2 |
| value_cliff_2003_2004.csv, top10_values_per_season.csv, value_spikes.csv | D06, S1 |
| manager_title_errors.csv | D07 |
| pl_rows_foreign_club.csv, blank_club_rows.csv | D10 |
| season_overwrites.csv | D11 |
| blank_names.csv, blank_names_championship.csv, blank_names_leagues.csv | D14 |
| crest_alias_failures.csv, clubs_without_crest.csv, club_aliases_same_crest.csv | D15, D21. The first file is a loose word match and needs a human check |
| league_seasons_missing_assists.csv | D16 |
| dob_epoch.csv | D18 |
| coverage_league_season.csv, squad_sizes.csv | Coverage |
| position_flips.csv, position_vs_detailed.csv | Positions |
| photo_namesake_risk.csv | S3 |
| dup_same_dob_club_season.csv, dup_same_name_dob.csv | Duplicate search. Mostly twins and chance birthdays |
| row_anomalies.csv | Every row that failed a range check. Many are real |

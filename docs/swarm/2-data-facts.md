# Tight Margins: data checked against outside sources

Date: 23 December 2026. Nothing in the repo was changed.
Full log: `data/fact_checks.csv` (item, game value, source value, URL, verdict).

## Headline

- Logged checks: 197. Match 125, mismatch 51, definitional difference 10, could not verify 11.
- That is **not** an error rate for the game. Many logged items were picked because they looked wrong.
- The fair figures come from the seeded random samples (seed 20261223):
  - 30 random Premier League rows, 2020/21 to 2025/26. 28 could be matched, 27 agree on club, apps and goals. The other is one goal apart.
  - 25 random player profiles. 21 agree. 4 differ on height by 4 or 5 cm, or on foot. The source there is not perfect, so those 4 are not proven errors.
- Bulk checks behind that (bigger, but only where a free source exists):
  - Premier League goals, 10 seasons: 4,220 of 4,229 rows equal (99.8%).
  - Premier League apps, 9 seasons: 3,611 of 3,638 equal (99.3%). Most misses are holes in the source.
  - Premier League club, 6 seasons: 2,480 of 2,507 right (98.9%). 21 or so name the wrong club.
  - League champions worked out from real results for about 275 seasons and set against manager titles.

**Short answer:** goals and apps are good. Weak spots are clubs in a season with a transfer, manager trophies, three unfinished seasons, and missing 1990s stars.

### Limits

- This is a sample. Unchecked rows can still be wrong.
- Wikipedia and RSSSF pages could not be opened from here. Facts from them were read in search result text. Files from GitHub were opened in full.
- The Premier League source likely shares its origin with the game's data, so it is not fully independent.
- Outside England, single rows were mostly checked for top scorers only. Lower league and small league rows had only their club membership tested.
- Season years below are the start year, as in the game (1998 means 1998/99).

## Confirmed errors

### 1. Manager trophies and jobs (`client/src/data/managers.ts`, Greek ones in `managers-pack.json`)

These change play, because trophies set wages and bonus cash.

| Manager | Game says | Should be | Source |
|---|---|---|---|
| Mourinho (Chelsea) | L 2013 | L 2014. As is, 2013 has two champions and 2014 none | [UEFA](https://www.uefa.com/news-media/news/0221-0f8a946513c3-dd09bedd6207-1000--mourinho-basks-in-chelsea-s-title-triumph) |
| Ferguson | FA Cups missing | Add FA 1993, 1995, 1998 | [Man Utd](https://www.manutd.com/en/History/Trophy-Room/FA-Cup) |
| Capello (Italy) | L 1994, 1999, 2003 | Remove 1994 and 2003. Change 1999 to 2000 | [results file](https://raw.githubusercontent.com/jalapic/engsoccerdata/master/data-raw/italy.csv) |
| Eriksson (Lazio) | L 1998, FA 1996 | L 1999, FA 1997 | [season page](https://en.wikipedia.org/wiki/1999%E2%80%932000_SS_Lazio_season), [cup](https://www.football-italia.net/151745/coppa-no-foreigner-matches-eriksson) |
| Malesani (Parma) | FA 1997 | FA 1998 | [final](https://en.wikipedia.org/wiki/1999_Coppa_Italia_final) |
| Conte (Italy) | L 2019 | Remove. Juventus won | [results file](https://raw.githubusercontent.com/jalapic/engsoccerdata/master/data-raw/italy.csv) |
| Allegri | L 2018 missing | Add | [Juventus](https://juventus.com/en/news/articles/coach-allegri-s-records) |
| Hitzfeld | L 2002 and FA 1999 missing | Add both | [DFB](https://datencenter.dfb.de/en/data-center/people/ottmar-hitzfeld/coach) |
| Galtier | L 2021 | L 2022. Pochettino won 2021 and is not in the French list | [list](https://www.wikipedia.org/wiki/List_of_Ligue_1_winning_managers) |
| Goethals | L 1992 | Remove. Title was stripped. The game already does this for Juventus | [scandal page](https://en.wikipedia.org/wiki/French_football_bribery_scandal) |
| Vialli | Juventus manager 1992 to 1995 | He was a player there. He managed Chelsea 1998 to 2000 (League Cup, FA Cup) | [page](https://en.wikipedia.org/wiki/Gianluca_Vialli) |
| Dieter Hoeneß | Hertha manager 1997 to 2009 | He was general manager, not coach | [list](https://en.wikipedia.org/wiki/List_of_Hertha_BSC_managers) |
| Ulivieri | FA 2001 | Remove. Carmignani was in charge | [final](https://en.wikipedia.org/wiki/2002_Coppa_Italia_final) |
| Terim | FA 2000 | Remove. Mancini was in charge | [final](https://en.wikipedia.org/wiki/2001_Coppa_Italia_final) |
| Scala | FA 1992 | Remove. Torino won it | [RSSSF](https://rsssf.org/tablesi/italcup93.html) |
| Simoni (Inter) | none | Add EL 1997 | [Inter](https://www.inter.it/en/news/uefa-cup-inter-lazio-1998-25-year-anniversary?platform=app) |
| Giresse (PSG) | FA 1997 | Remove. Ricardo was coach | [final](https://en.wikipedia.org/wiki/1998_Coupe_de_France_final) |
| Gillot | FA 2006 | Move to Alain Perrin | [final](https://en.wikipedia.org/wiki/2007_Coupe_de_France_final) |
| Montanier | FA 2013 | Remove. His Rennes side lost the final | [final](https://en.wikipedia.org/wiki/2014_Coupe_de_France_final) |
| Lemonis | FA 2001 | Move to Fernando Santos (AEK) | [final](https://en.wikipedia.org/wiki/2002_Greek_Football_Cup_final) |
| Rocha | FA 1992 | Remove. Osim was coach | [club list](https://www.pao.gr/en/historyitem/all-time-coaches/), [final](https://en.wikipedia.org/wiki/1993_Greek_Football_Cup_final) |
| Emery (Villa) | none | Add EL 2025 | [UEFA](https://www.uefa.com/news-media/news/02a6-20d1afe2ba1d-6052cde75702-1000--coaching-insights-from-the-2026-club-competition-finals/) |
| Glasner (Palace) | FA 2024 only | Add EC 2025 | [Sky](https://www.skysports.com/football/news/37002/13548210/crystal-palace-1-0-rayo-vallecano-uefa-conference-league-final-win-gives-oliver-glasner-perfect-farewell-as-jean-philippe-mateta-scores-winner) |
| Matarazzo (Real Sociedad) | no entry | Won the Copa del Rey 2025 | [Dawn](https://www.dawn.com/news/1993353) |

Right as stored for 2025: Guardiola, Arteta, Chivu, Kompany, Sage, Luis Enrique.

### 2. Three seasons are not finished

- **MLS 2025** stops part way. Messi has 19 games and 19 goals. Real: [28 and 29](https://www.mlssoccer.com/news/inter-miami-s-lionel-messi-wins-2025-mls-golden-boot-presented-by-audi). Bouanga has 15, real 24. Surridge has 20, real 24.
- **Ekstraklasa 2025** stops after about 8 games. Bobcek has 5 goals. Real: [20](https://app.cms.ekstraklasa.org/en/news/tomas-bobcek-top-scorer-of-the-20252026-season/).
- **Championship 2025** has only 26 rows, all with 5 apps. A normal season has about 600.
- League One and League Two stop at 2024.

### 3. Wrong club when a player moved

Each player has one row per year, so a mover's whole season goes to one club. Often it is the wrong one.

- Cantona 1992: 35 games, 15 goals at Leeds. Real: [Leeds 13 and 6, Man Utd 22 and 9](https://premierleague.com/players/342).
- Yorke 1998: shown at Aston Villa. He [joined Man Utd on 20 August 1998](https://en.wikipedia.org/wiki/Dwight_Yorke), the treble season.
- Sheringham 1992: Golden Boot season shown at Nottingham Forest, not [Tottenham](https://en.wikipedia.org/wiki/Premier_League_Golden_Boot).
- Robbie Keane 2002: 32 games, 14 goals at Leeds. Real: [Leeds 3 and 1](https://premierleague.com/players/1692), Spurs 29 and 13.
- Fowler 2001: 15 goals at Leeds. Real for Leeds: [12](https://en.wikipedia.org/wiki/2001%E2%80%9302_Leeds_United_A.F.C._season).
- Healy 2004: 12 goals at Leeds. Real for Leeds: [7](https://en.wikipedia.org/wiki/2004%E2%80%9305_Leeds_United_A.F.C._season).
- Some Premier League rows name a **foreign club**. Checked with [FPL match files](https://github.com/vaastav/Fantasy-Premier-League):
  - 2020: Aboubakar Kamara (Dijon, was Fulham), Tosun (Besiktas, was Everton), Stephens (Brighton, was Burnley)
  - 2021: Maitland-Niles (Roma, was Arsenal), Broja (Chelsea, was Southampton), Gallagher (Chelsea, was Palace), Weghorst (Wolfsburg, was Burnley)
  - 2022: Ouattara (Lorient, was Bournemouth), Weghorst (Besiktas, was Man Utd)
  - 2023: Worrall (Besiktas, was Forest), Fornals (Betis, was West Ham), Kalajdzic (Frankfurt, was Wolves), Benrahma (Lyon, was West Ham)
  - 2024: Malen (Dortmund, was Villa), Buendía (Leverkusen, was Villa), Schlupp (Celtic, was Palace), Billing (Napoli, was Bournemouth)
  - 2025: Gruda (Leipzig, was Brighton), Uche (Getafe, was Palace), Malen (Roma, was Villa), Adingra (Monaco, was Sunderland)
- About 18 older rows have the same fault, such as Balotelli (Milan 2012), Schürrle (Wolfsburg 2014) and Morata (Atlético 2018).
- 66 Premier League rows, all from 1992 to 2011, have a **blank club**, such as Darren Bent, Joe Cole and Ashley Young.

### 4. Player profiles

- Dejan Stankovic: 42 caps, 3 goals. Real: [103 and 15](https://rsssf.org/miscellaneous/joeg-recintlp.html).
- Vidic: 36 caps, 1 goal. Real: [56 and 2](https://uefa.com/uefaeuro/history/news/0254-0d7d3dc6cc6f-877997cf1daf-1000--vidic-brings-end-to-international-career-with-serbia). Both lose the Serbia and Montenegro years. Other players from countries that split may too.
- Kanté: caps blank. Real: [about 69 and 2](https://www.thestatszone.com/fwc26/players/ngolo-kante).
- Haaland: international goals blank. Real: [55 by January 2026](https://rsssf.org/miscellaneous/haaland-intlg.html).
- Caps are an old snapshot, about autumn 2025. Kane shows 109 and 74, now [125 and 91](https://www.englandfootball.com/mens-senior-team/squad/Harry-Kane). At least 95 players have too few goals.

### 5. Same person twice

About 100 people exist under two ids. Examples: van Nistelrooy, Andy Cole, Kuyt, Andy Robertson, Park Ji-sung, Alex Song, Hleb.
The six big club files in `docs/data/team-packs` repeat them inside one squad. Son, van Nistelrooy, Robertson, Kanu and Cole each appear twice in the same season. Fix this before those packs go live. Only Leeds is live today and Leeds looks clean.

### 6. Missing stars

- Not in the game: Batistuta, Roberto Baggio, Signori, Bierhoff, Matthäus, Kirsten, Michael Laudrup, Romário, van Basten, Hagi, Zamorano, Papin.
- Luca Toni is missing too. He was Serie A top scorer in 2005 with [31](https://en.wikipedia.org/wiki/2005%E2%80%9306_Serie_A). The game's leader is Trezeguet on 23.
- MLS lacks early top scorers: [Lassiter 1996, Diallo 2000](https://en.wikipedia.org/wiki/MLS_Golden_Boot) and [Ruiz 2002](https://www.mlssoccer.com/news/which-golden-boot-winner-had-most-valuable-impact-his-team).
- Donovan has 95 MLS goals in the game. Real: [144](https://www.mlssoccer.com/players/landon-donovan).
- Diego Rossi 2020 has 9 goals. Real: [14](https://www.mlssoccer.com/news/lafcs-diego-rossi-wins-2020-mls-golden-boot-presented-audi).
- No profile for 6,852 players, among them Shearer, Bergkamp, Cantona and Viduka.

### 7. Text and rules

- `cups.ts` line 662 gives five subs from 2020. The Premier League used [three in 2020/21 and 2021/22, five from 2022/23](https://premierleague.com/news/2669074). Other leagues did use five.
- `Info.tsx` says eleven leagues. The data has 16.
- Right: Shearer £3.6m and £15m, Figo £37m, League One four down, League Two two down.

## Checked and fine

- All eight all-time Premier League goal totals tested: Shearer 260, Kane 213, Rooney 208, Cole 187, Agüero 184, Lampard 177, Ferdinand 149, van Persie 144.
- Leeds top scorers: Yeboah, Hasselbaink, Bridges, Viduka 2000 and 2002, Beckford, McCormack, Wood, Bamford.
- Messi 50, Immobile 36, Vela 34, Josef Martínez 31, Nikolics 28, Frankowski's four Polish titles.
- Club league membership in nearly all leagues, apart from the Premier League rows above.

## Not errors, just different counting

- All-time apps run a little low: Milner 654 v 658, Barry 651 v 653, Lampard 607 v 609, Speed 521 v 535. The game has no European or English rows under 5 apps and one row per year.
- Calciopoli: Juventus titles are left out. That is a fair choice.
- Nine goal counts one apart from FPL (such as Wissa 2024, 19 v 18) are likely credit changes.

## Could not verify

- From memory, no source seen: Scala UEFA Cup 1994, Beckenbauer UEFA Cup 1995, Guidolin Coppa 1996 and Floro Copa 1992 look missing.
- Kontis Greek Cup 2025, the GOAL video title, and "values start October 2004".
- Viduka 2001 (11 in game, a search summary said 12).

## What to do, in order

1. Fix the 24 manager lines. Small job, real effect on play.
2. Finish or hide MLS 2025, Ekstraklasa 2025 and Championship 2025.
3. Fix foreign and blank clubs in Premier League rows. Then allow two rows a year for movers.
4. Merge the double ids before any big six pack ships.
5. Refresh caps, and add up caps for countries that split.
6. Add the missing 1990s stars, or keep "league top scorer" questions out of those seasons.
7. Add a test: one champion per league per season, no blank club, and every club in the league that year.

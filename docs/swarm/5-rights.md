# Names, badges, photos, data and packs: what an app version can use

Research date: 23 December 2026. Written by a researcher, not a lawyer. This is general information and not legal advice. It covers UK and EU law first, then the US because Apple and Google work worldwide.

**How to read it**

- GREEN: common practice, low risk if done as described.
- AMBER: may be fine, depends on how it is done. Ask a solicitor.
- RED: do not ship in a commercial app without permission.
- "Law" means a statute, a court ruling or a written store rule. "Judgement" means this report's own view.
- **(check)** marks a point from general knowledge that was not confirmed in a source today.
- Limits: the Apple guidelines, Apple forum threads and GitHub pages were opened and read. Most other sources were read as search extracts because the pages could not be opened from here. A solicitor should read the originals.

---

## The one-page answer

| Question | Light | Plain answer |
|---|---|---|
| Are player names OK? | GREEN for plain facts, AMBER for paid use | Real names with real facts in a quiz or draft game is the strongest position. Risk goes up with faces, avatars, adverts that feature a player, and selling a named player as an item. |
| Are team names OK? | AMBER, leaning green | Plain text such as "Arsenal, 2003/04" is widely used to describe facts. It is not risk free. Football Manager changed one club's name after a claim. Never use a club name in the app name, icon, keywords or ads. |
| Are league names OK? | AMBER | Fine in a sentence of fact. Do not brand a paid product with one. Use "England, top tier" for pack titles. |
| Are dates, seasons, scores, appearances and goals OK? | GREEN as facts | Nobody owns the fact that a player scored 20 goals. A large copied collection of facts is a separate question. |
| Is the current data source OK for a paid app? | RED until cleared | This is as important as the badges. The stored data is built mainly from Transfermarkt-derived files and a Premier League data feed. The licences seen so far do not clearly cover commercial use. |
| Are Transfermarkt market values OK? | RED | They are published estimates, not plain facts. Replace them with your own price formula. |
| Are club badges and league logos OK? | RED | No, not without a licence. Being on Wikipedia does not make them free. |
| Are Creative Commons player photos OK? | AMBER in a free reference screen, RED on paid cards and in ads | The photo licence covers the photographer's rights. It does not cover the player or the badge on the shirt. |
| Are card packs OK? | GREEN if only earned, RED if sold to under 18s | Sold random packs now bring a PEGI 16 rating by default and more law is coming. |

**So is it the images and logos that are the problem?** Mostly yes, plus the data source. Names and dates are the easy part.

**The recommended plan (judgement)**

1. Ship the app with no badges, no league logos and no player photos.
2. Use a home-made crest generator, plus silhouettes or original drawn avatars that are not likenesses.
3. Keep real player and club names as plain text facts, with a switch that can change any club name quickly.
4. Rebuild the stats from a source with a clear commercial licence. Replace market values with your own formula.
5. Sell leagues or game modes as fixed, known content. Let players earn random packs, never buy them.
6. Pay for one short solicitor review before the store launch.

---

## What the project uses now

Read from the project's own documents.

| Item | Where from, as the docs say | Current status note in the docs |
|---|---|---|
| About 300 club badge files by league, a further crest folder of 197 files, and league logos | English Wikipedia file pages, source recorded per file (`docs/BADGES*.md`) | Already marked as needing replacement or a licence before a commercial release |
| 1,377 Premier League player photos | Wikimedia Commons, licence and author recorded per file (`docs/PL-PLAYER-IMAGERY.md`) | Already marked for a rights check before a commercial release |
| Stadium photos | Wikimedia Commons (`docs/IMAGERY.md`) | Credits needed |
| Premier League stats | The Premier League's data feed (`DATA-PLAN.md`) | No licence note found |
| Other leagues, values, careers | `salimt/football-datasets` and `dcaribou/transfermarkt-datasets` | First marked as having no licence, second as CC0 |
| xG | A GitHub mirror of Understat | No licence note found |
| Managers | Names, clubs, years and honours compiled from published lists (`docs/MANAGER-PACK.md`) | Facts only, no text copied |

The project already keeps good records of where each file came from. That makes swapping things out much easier.

---

## 1. Player names and stats

**GREEN for a stats quiz or draft. AMBER for selling named players. RED for unlicensed lifelike avatars.**

### UK and Ireland

**Law**

- The UK has no single "image right". People use passing off, trade marks, privacy and data law. In the Rihanna T-shirt case the Court of Appeal found passing off because buyers would think she had approved the shirt. Selling something with a famous face is not automatically passing off. [Judgment, 2015 EWCA Civ 3](https://www.judiciary.uk/wp-content/uploads/2015/01/fenty-others-v-arcadia-others1.pdf)
- Irvine v Talksport is the main false endorsement case. A driver's picture was changed so that he seemed to back a radio station. He won. [HMRC summary of the passing off rules](https://gov.uk/hmrc-internal-manuals/capital-gains-manual/cg68410)
- Ireland also has no standalone image right. Passing off and constitutional privacy may help a claimant. No reported Irish decision was found on the exact point. [Pinsent Masons guide](https://www.pinsentmasons.com/out-law/guides/image-rights-ireland)
- UK law may change. The government said in December 2026 that it will shortly consult on digital replicas, with options that could go as far as a wider personality right. [Report of the ministerial answer](https://ppc.land/uk-to-consult-on-ai-replicas-of-performers-voices-and-faces/), [CMS](https://cms.law/en/gbr/legal-updates/personality-rights-in-the-uk-possible-reform-on-the-horizon-to-address-ai-related-challenges)

**Judgement:** a name beside real stats does not say "this player backs our game". A star's name in the store title, or a star's face on the shop page, could.

### Germany and the wider EU

**Law**

- Oliver Kahn v Electronic Arts, Hamburg Regional Court, 25 April 2003, case 324 O 381/02. The Higher Regional Court rejected EA's appeal on 13 January 2004. EA was stopped from selling a football game with his name and recognisable likeness. Reports say the court did not accept that the licence chain through FIFA and FIFPRO covered his personal rights. [Case summary](https://www.fifplay.com/oliver-kahn-sued-ea-sports-over-fifa/), [Pinsent Masons](https://pinsentmasons.com/out-law/news/football-game-banned-over-players-image-rights), [Expatica on the appeal](https://expatica.com/de/general/kahn-wins-computer-game-battle-103995)
- German courts treat commercial use of a well-known person's name or picture as touching a money right that belongs to that person. A normal licence fee can be the measure of damages. [BGH I ZR 96/07](https://lexetius.com/2008,2621), [BGH I ZR 2/21](https://dejure.org/dienste/vernetzung/rechtsprechung?Text=I+ZR+2%2F21)
- An older BGH case, VI ZR 200/66 of 20 February 1968, is about selling collectable pictures of footballers. The full text could not be read here, so its exact rule is **(check)**. Ask about it before selling cards with player pictures in Germany.

**Judgement:** Kahn was about a playable, recognisable person, not a text quiz. No ruling was found that bans plain names and stats in a quiz. Germany is still the EU country to be most careful in.

### United States

**Law**

- C.B.C. v MLB Advanced Media, Eighth Circuit 2007. A fantasy baseball company could use names and stats without a licence. The court accepted that a publicity claim existed under state law, but free speech rights won because the information was already public. The Supreme Court declined to hear it. [Opinion](https://law.justia.com/cases/federal/appellate-courts/ca8/06-3358/063357p-2011-02-25.html)
- Daniels v FanDuel, Indiana Supreme Court 2018. Fantasy sites could use names, pictures and stats because the material had newsworthy value under Indiana's statute. The answer was narrow and only covers Indiana law. [Opinion](https://law.justia.com/cases/indiana/supreme-court/2018/18s-cq-134.html)
- Keller v Electronic Arts, Ninth Circuit 2013, and Hart v Electronic Arts, Third Circuit 2013, went the other way for realistic player avatars. They rejected EA's free speech defence at that stage. They were not full trials. [Keller](https://law.justia.com/cases/federal/appellate-courts/ca9/10-15387/10-15387-2013-07-31.html), [Hart](https://law.justia.com/cases/federal/appellate-courts/ca3/11-3750/11-3750-2013-05-21.html)

**Judgement:** the line is facts versus a playable copy of the person. This game is much closer to fantasy sport.

### Four kinds of use, from low to high risk (judgement)

1. **Guess the player or draft by stats, text only.** Lowest risk.
2. **Paid league pack where names are part of a known database.** Low to medium. You sell a game with facts in it, not a person.
3. **Paid random pack where a named star is the prize.** Medium to high. The name becomes the thing being sold. US player unions do sue card makers. The NFL players' union brought a [case about trading cards](https://www.law360.co.uk/articles/2473075). American football cards are not the same as a quiz, but it shows where unions look.
4. **Face, likeness, voice or a playable avatar of a real player.** High. Get a licence.

**Living or not:** data law covers living people only **(check: GDPR recital 27)**. In some places, including Germany and some US states, name and image rights can last after death **(check)**. Do not treat late players as free of all rights. Never invent personal claims about a real person.

### GDPR and Project Red Card

**AMBER, low in practice for basic career facts.**

- Stats linked to a named living player are likely to be personal data. Being public does not switch GDPR off. [DAC Beachcroft](https://www.dacbeachcroft.com/en/what-we-think/sports-data-mining-project-red-card)
- Project Red Card is a players' campaign against companies that trade performance data. No court ruling was found that decides the point. [CMS](https://cms.law/en/gbr/legal-updates/the-future-of-sports-data-project-red-card-and-performance-data), [Computer Weekly on the move to objection requests](https://www.computerweekly.com/news/366622859/Footballers-object-to-processing-of-performance-data)
- The EU Court said on 14 July 2026, in case C-474/24, that GDPR does not in principle block publishing the names of professional athletes who broke doping rules, subject to balancing in the individual case. It is a different subject, but it shows that courts balance interests and do not ban all naming. [Press release 103/26](https://curia.europa.eu/site/upload/docs/application/pdf/2026-07/cp260103en.pdf)

**What to do:** keep only career facts. Leave out injuries, health, religion and private life. Write a one-page legitimate interests note. Add a contact route so a player can object or ask for a correction. Publish a privacy notice.

### FIFPRO

FIFPRO sells group licences for names and likenesses in games. It takes [applications from developers of games and apps](https://www.fifpro.org/who-we-are/commercial). One reported deal covered [over 65,000 players](https://www.blockchaingamer.biz/amp/news/41133/soccerverse-fifpro-license-65000-football-players/). No public price was found. It does not cover club badges, and some countries or star players sit outside it. A court in Brazil has questioned whether FIFPRO could grant those rights for players there. [Freshfields](https://www.freshfields.com/en/our-thinking/blogs/technology-quotient/foul-play-ibrahimovic-and-the-role-of-digital-likeness-in-sports-video-games-102gpgj)

FIFPRO sells licences. That does not prove that every use of a name legally needs one.

---

## 2. Club and league names

**AMBER, leaning green, as plain text. RED as branding.**

**Law**

- Club and league names are often registered trade marks. Section 11 of the UK Trade Marks Act 1994 allows use of signs that describe characteristics of goods or services, but only in line with honest practices. [Section 11](https://www.legislation.gov.uk/ukpga/1994/26/section/11)
- Arsenal v Reed is the warning. Saying "this is only a badge of support" did not save an unofficial seller. [CITMA article](https://citma.shorthandstories.com/multi-issue-magazine-fashion/with-our-blogs/football-clubs-and-trade-marks-badge-of-origin-or-mark-of-allegiance/index.html)

**Manchester United v Sega and Sports Interactive**

- The club sued over its name and over a generic striped badge used in place of its crest. The game maker said the name was a [legitimate reference to the team in a football context](https://news.yahoo.com/man-united-sues-management-simulation-162040482.html) and had been used since 1992 without complaint.
- In 2020 the High Court refused an attempt to widen the claim to cover fan-made patches. [2020 EWHC 1439 (Ch)](https://www.bailii.org/ew/cases/EWHC/Ch/2020/1439.html), [RPC summary](https://www.rpclegal.com/thinking/ip/segas-early-win-against-man-utd-in-football-manager-trade-mark-case/)
- In 2021 it settled with no admission. The club became "Manchester UFC" or "Man UFC" from FM22. **No court decided whether the plain name was allowed.** [William Fry](https://www.williamfry.com/knowledge/manchester-united-settle-trade-mark-dispute-with-sega/), [Sky Sports](https://www.skysports.com/football/news/11667/12374507/manchester-united-to-be-renamed-on-football-manager-following-trademark-settlement)

**What other games do**

| Game | What was found | Source |
|---|---|---|
| Football Manager, Juventus | Shown as "Zebre" after Konami took exclusive game rights | [Goal](https://www.goal.com/en/news/how-to-fix-juventus-in-fm-2020-get-the-real-names-for-clubs/2zqphmt6sjdu1a3wnnqz7dn8h) |
| Football Manager, Germany | The club leagues were licensed, but the national team still had fake players in FM26. FM27's list appears to add the German national team | [FMScout](https://www.fmscout.com/a-fm26-unlock-germany-japan-national-teams.html), [FM27 list](https://www.footballmanager.com/news/football-manager-27-licences) |
| Football Manager, England | The Premier League became a new licence in FM26 | [Official list](https://www.footballmanager.com/news/football-manager-26-licences) |
| Pro Evolution Soccer | Used names such as "Man Red" and "Merseyside Red" and let players edit | [Goal](https://www.goal.com/en/lists/the-best-worst-fake-team-names-on-pes-pro-evo/anccdjz4ch841hslr7suaqk9j) |
| Online Soccer Manager | Advertises real clubs and players. Has a Belgian league licence for badges and pictures. Its wider licences were not found | [Pro League](https://www.proleague.be/nieuws/pro-league-extends-partnership-with-gamebasics) |
| Soccer Manager | Has a FIFPRO partnership | [Studio](https://invinciblesstudio.com/?p=549) |
| Active Soccer 2023 | Supplies editable name files and says it is not linked to real teams or players | [Steam](https://steamcommunity.com/app/2187300/discussions/0/5940851423459781991) |
| New Star Soccer | A forum user reported real club names and shirt colours with no logos. Licence position not found | [GameDev.net](https://gamedev.net/forums/topic/704665-using-teams-names-and-shirts-colors-in-your-games/5416683) |
| Football Chairman | The store page mentions taking over "real" teams. Licence position not found | [App Store](https://apps.apple.com/app/id6499549945) |
| Top Eleven, football quiz apps | No reliable source found on their licences | None |

Other apps doing something is not a defence. They may have a licence, or nobody may have complained yet.

**Rules to follow (judgement)**

- Use one plain font for every club name. Do not copy club lettering.
- Never put a club, league, tournament or player name in the app name, subtitle, icon, keywords or ads.
- Title packs "England: Top Tier", "Spain: Top Tier" and so on. The real league name can appear inside as a fact.
- Do not sell a pack named after one club. That looks like club merchandise.
- Add: "Unofficial. Not connected to or approved by any club, league or player." It helps, but does not fix a real infringement.
- Keep all names in one remote file so a name can change in an hour.

---

## 3. Seasons, dates and results

**GREEN as facts. AMBER when a large part of somebody's database is copied.**

**Law**

- **Copyright in lists.** In Football Dataco v Yahoo, C-604/10, 2012, the EU Court held that effort and skill in making fixture data is not enough for database copyright. There must be creative choice in the selection or arrangement. [Judgment copy](https://telifakademi.ktb.gov.tr/TR-307697/databases.html), [CMS](https://cms.law/en/gbr/legal-updates/yahoo!-wins-european-leg-on-protection-of-football-fixture-lists)
- **Database right for fixtures.** In the 2004 Fixtures Marketing cases the EU Court held that money spent creating fixtures does not count. Money spent collecting, checking or presenting existing data does. [Wolters Kluwer](https://legalblogs.wolterskluwer.com/copyright-blog/football-dataco-skill-and-labour-is-dead/)
- **Database right for match events.** Football Dataco v Sportradar and Stan James, 2013 EWCA Civ 27, went the other way for live match data. Goals and scorers were collected at a cost of about £600,000 a year. The right existed and a substantial part had been taken. [CMS](https://cms.law/en/gbr/legal-updates/the-final-score-on-database-rights)
- **Where it counts.** The EU Court in C-173/11 said reuse happens in the country whose public you aim at. A server abroad does not solve it. [Wolters Kluwer](https://legalblogs.wolterskluwer.com/copyright-blog/football-dataco-ii-re-utilisation-must-be-interpreted-broadly/)
- **After Brexit.** Rights that existed in the UK or EEA before 1 January 2021 continue for their full term. For newer databases, UK protection is for UK people and businesses, and new UK databases do not get the EEA right. The right normally lasts 15 years. [GOV.UK](https://www.gov.uk/guidance/sui-generis-database-rights), [term and test](https://www.gov.uk/government/publications/knowledge-asset-management-kam-hub/kam-guide-intellectual-property-management)

**In plain terms:** "Leeds won the league in 1991/92" is free to say. Copying tens of thousands of rows from one company's database is different, even if every row is a fact.

---

## 4. Where the data comes from

**RED for a paid app until replaced or cleared. This is the biggest non-image issue.**

### What the sources say

- `salimt/football-datasets`: GitHub's own record shows **no licence** as of today, and describes the data as from Transfermarkt. [GitHub record](https://api.github.com/repos/salimt/football-datasets). No licence normally means no permission is given.
- `dcaribou/transfermarkt-datasets`: marked CC0 and described as built from Transfermarkt data. The page says nothing about permission from Transfermarkt. Its updates are paused at 6 July 2026. [Repository](https://github.com/dcaribou/transfermarkt-datasets)
- Transfermarkt's terms could not be opened. A 2018 mailing list post quotes them in German as banning commercial re-marketing of the content. That is second-hand and old, so read the [current terms](https://www.transfermarkt.co.uk/intern/anb) first. [2018 post](https://stat.ethz.ch/pipermail/r-package-devel/2018q1/002405.html)
- Premier League data feed: the league's site terms say the website and app are protected by copyright and database rights and allow downloads for private and personal use. No open licence for the feed was found. [Terms](https://www.premierleague.com/terms-and-conditions)
- Understat mirror: no licence was checked or found. Leave xG out until it is.

### Can a CC0 label clear someone else's data?

**No.** A person can only give away rights they hold. CC0 on the repository can clear the uploader's own work. It cannot clear rights that Transfermarkt may have. The project's own research already uses this reasoning for uploaded video game data in `docs/PROFILES-DELTA.md`.

**Getting data second-hand does not fix it.** Commentary on the EU Court's ruling in British Horseracing Board v William Hill, C-203/02, says extraction can be indirect, through another source. [Pinsent Masons](https://www.pinsentmasons.com/out-law/guides/british-horseracing-board-v-william-hill)

**Points on the other side.** A later EU case, CV-Online Latvia, C-762/19, looks at whether the use harms the database maker's investment. It does not bind UK courts. [Bird & Bird](https://www.twobirds.com/en/insights/2021/uk/cv-online-latvia-cjeu-complicates-the-enforcement-of-database-rights). No public case by Transfermarkt against a dataset repository was found. That is not permission.

**Contracts matter too.** Ryanair v PR Aviation, C-30/14, says website terms can limit use even where no database right exists. [Pinsent Masons](https://www.pinsentmasons.com/out-law/news/website-operators-can-prohibit-screen-scraping-of-unprotected-data-via-terms-and-conditions-says-eu-court-in-ryanair-case). Whether terms bind someone who only used a third-party copy is a solicitor question.

### Why market values are riskier than goals

A goal is a fact. A Transfermarkt value is an opinion made by [community discussion and editor review](https://emeraldinsight.com/insight/content/doi/10.1108/AAAJ-05-2022-5824/full/html). It is closer to creative or editorial output, and it is the site's best-known product. Whether each value has copyright is unsettled **(check)**. Converting it to pounds does not make it new.

A model **trained on** those values may still carry questions. The current pre-2004 estimates are fitted to real Transfermarkt values, so rebuild the model from licensed stats, age, position, division and your own scale. Call the result "Game Price", not market value.

### Cleaner sources

| Source | Terms found | Player, club, season, apps, goals? | Light |
|---|---|---|---|
| [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) | CC0 | Good for names, birth dates, positions, clubs and years. [Matches played](https://www.wikidata.org/wiki/Property:P1350) exists, but usually per club spell, not per season **(check)** | GREEN, with spot checks |
| Wikipedia career tables | Text and page content are CC BY-SA | Good season tables for many players, uneven for small leagues. Take facts, credit the source, do not copy prose. Bulk copying needs a solicitor's view | AMBER, leaning green |
| [openfootball](https://github.com/openfootball) | Mostly CC0 | Fixtures, results and tables. No season-by-season appearance data seen | GREEN for results |
| [football-data.co.uk](https://github.com/nfdisco/fbdata/) | A third party says the site claims copyright in its files. The site's own terms were not seen | Results and odds, not player careers | AMBER, ask first |
| [StatsBomb open data](https://github.com/statsbomb/open-data) | Free for research and genuine interest in analytics. Needs credit and the logo. Commercial use not addressed on the page read | Selected competitions only | RED for a paid app without written consent |
| [API-Football](https://www.api-football.com/terms) | Building apps and fantasy games is an intended use. No resale. It says it grants no commercial rights over competitions and the user must obtain any other rights | Season stats by player. Test old seasons before paying | AMBER |
| [Sportmonks](https://www.sportmonks.com/integrity-support/) | Says storing and showing data inside your own product is allowed. No resale of the feed. The user still handles GDPR | Season stats by player. Test depth before 2005 | AMBER, leaning green |
| Opta / Stats Perform, Football DataCo | Contract only. [Football DataCo licenses UK league data](https://en.wikipedia.org/wiki/Football_DataCo) | Best quality | GREEN with a contract |

**Prices found.** Sportmonks listed an entry plan of [€29 a month, June 2026](https://www.sportmonks.com/football-api/alternatives/). API-Football is listed by third parties at [from $19 a month](https://slashdot.org/software/p/API-Football/). Check the live pages. No public Opta price was found.

**Rebuild route (judgement)**

1. Wikidata for identity: name, birth date, nationality, position, clubs and years.
2. One paid provider for apps and goals. Before paying, get written answers to three questions. Can we ship the data offline inside an app? Can we keep it after the plan ends? How far back does each league go?
3. Wikipedia for spot checks and small gaps, as facts with credit.
4. Your own Game Price formula.
5. Keep a source and licence field on every row. Do not mix old rows into the new set.
6. Start with a smaller set you can prove. Five leagues with clean records beats fifteen with unknown records.

Do not use the old dataset to fill gaps in the new one. That would carry the same question forward.

---

## 5. Badges and league logos

**RED.**

**Law**

- Most club badges are protected by copyright, and many are also registered trade marks. [Badge misuse guide](https://www.sports.legal/2017/02/football-club-badges-the-legal-implications-of-misuse/)
- **Premier League v Panini, 2003 EWCA Civ 995.** The closest UK case. Panini sold unlicensed stickers and an album with players in club shirts. The Court of Appeal held that the badges and league emblem on the shirts were not there by accident, so copying them infringed copyright. [Judgment](https://www.wipo.int/wipolex/en/text/594033), [summary](https://swanturton.com/incidental-inclusion-defence-fails-for-club-badges-in-unofficial-football-stickers/)
- Clubs do act. Tottenham made a non-league club [change its badge](https://www.mondaq.com/uk/trademark/286004/tottenham-hotspur-1-0-fleet-spurs).

**Wikipedia badges are not free to reuse.** English Wikipedia uses many logos under US fair use for its own articles. [Wikipedia logo policy](https://en.wikipedia.org/wiki/Wikipedia:Logos). That reason does not pass to an app, and UK fair dealing is narrower **(check)**.

**Points people often get wrong (judgement)**

- Redrawing, recolouring or simplifying a badge is still copying if people recognise it.
- An old badge may be out of copyright, but it can still be a trade mark.
- A "PD-textlogo" tag may deal with US copyright only. It does not clear the trade mark.
- Being free, or saying "fan made", does not create permission.

An app store build should not contain the files at all, even switched off.

---

## 6. Creative Commons photos

**AMBER in a free, factual screen. RED on paid cards, store pictures and ads.**

**Licence rules**

- CC BY and CC BY-SA allow commercial use, but you must give credit, link the licence and say what you changed. [BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- BY-SA adds share-alike to adapted versions. Keep cropped or filtered versions under a compatible BY-SA licence. A plain photo beside your own code and design should not normally force the whole app under BY-SA **(check)**.
- App stores are awkward. Creative Commons' own wiki notes that Apple's copy protection [may conflict with the licences](https://wiki.creativecommons.org/wiki/4.0/Technical_protection_measures). It is a discussion note, not a ruling. A practical step is to also offer the same photo files openly on a web page.
- One photo is listed as GFDL, and a few use older licence versions. Drop them or check them one at a time.

**The other rights**

- Creative Commons licences do not clear the publicity, personality or privacy rights of the person in the picture. [CC FAQ](https://creativecommons.org/faq/)
- Commons warns that commercial use of a person's picture [usually needs consent](https://commons.wikimedia.org/wiki/Commons:Photographs_of_identifiable_people).
- A badge on a shirt can still be a problem. See Panini above.

**What to do:** leave photos out of the first app. If they return later, use them only on a free information page, with a per-photo credit screen and shirts cropped, and after advice. Stadium photos are easier, but check building photo rules by country.

---

## 7. App store rules

**AMBER. The stores can say no even when the law might say yes.**

**Apple, read in full today:** [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

- 5.2.1: "Don't use protected third-party material such as trademarks, copyrighted works, or patented ideas in your app without permission". Submit the app through the person or company that owns or licensed the rights.
- 5.2.2: if you show content from a third-party service, its terms must allow it, and Apple can ask for proof.
- 2.3.7: do not pack metadata with trademarked terms.
- 2.3.9: you must have the rights to everything in icons, screenshots and previews.
- 4.2: the app must be more than a repackaged website. A wrapped web game should add app features such as offline play, haptics and Game Center.

**Google Play:** the [IP policy](https://support.google.com/googleplay/android-developer/answer/9888072?hl=en) bars use of others' trade marks without permission or in a way likely to confuse, and advises developers to get written documentation or a licence.

**Evidence from football apps.** These are developer reports, not official statistics.

- A football app update was rejected because it [resembled one or multiple third-party sports teams or leagues](https://developer.apple.com/forums/thread/699048). Apple gave two choices: prove the rights or remove the content.
- In 2018 a developer said Apple kept rejecting an app after the logos were gone, and then [pointed to team names](https://developer.apple.com/forums/thread/103672).
- Two football card apps were removed on 4 December 2026 after an EA trade mark claim, [their developer's repository says](https://github.com/appskies/Fut-Website/pull/3). Avoid the look and terms of EA's card mode, including "FUT", "Ultimate Team" and its card shapes.

**Submission kit:** a sheet that lists each source and licence, a review note that says names are factual text and no logos are used, original screenshots with no club names or players, and a ready build with alternate club names.

---

## 8. Packs and loot boxes

**GREEN if packs are only earned. AMBER to RED if sold.**

| Place | Position in December 2026 | Source |
|---|---|---|
| UK law | Government says loot boxes are not gambling under the Gambling Act 2005 | [GOV.UK, 4 Dec 2026](https://www.gov.uk/government/news/government-steps-up-industry-pressure-on-loot-box-protections) |
| UK pressure | Voluntary protections were found not fully effective. A four-point plan covers age checks, risk awareness, clear information and reporting. The aim is no under-18 access without parental permission | Same page |
| UK adverts | Store pages must clearly say that random paid items are present. "In-app purchases" alone is not enough. Monitoring began 26 May 2026 | [ASA notice](https://www.asa.org.uk/resource/enforcement-notice-disclosure-of-loot-boxes-in-app-stores.html) |
| PEGI | From June 2026, new games with paid random items get PEGI 16 by default. This includes card packs | [Osborne Clarke](https://www.osborneclarke.com/insights/games-loot-boxes-get-16-plus-age-rating-europe-under-pegi-overhaul), [PEGI slides](https://better-internet-for-kids.europa.eu/sites/default/files/2026-06/PEGI%2025th%20June.pdf) |
| IARC on mobile stores | The new PEGI questions were due to roll out gradually. Answer the live form truthfully | [PEGI briefing](https://better-internet-for-kids.europa.eu/sites/default/files/2026-06/PEGI%20briefing%2025-06.pdf) |
| Ireland | The Gambling Regulation Act 2024 was reported not to cover loot boxes. The matter is under review | [The Journal](https://jrnl.ie/6628051) |
| Belgium | The regulator's 2018 view is that paid loot boxes meet the gambling definition. Boxes bought only with currency earned in play were treated differently | [CMS](https://cms.law/en/bel/publication/loot-boxes-a-treasure-trove-of-gambling-regulatory-issues) |
| Netherlands | The top administrative court cancelled EA's penalty. It said FIFA packs were part of a wider game of skill. Other games may differ | [CMS](https://cms.law/en/nld/legal-updates/Dutch-court-rules-fifa-loot-boxes-not-a-game-of-chance-revokes-ea-penalty) |
| Austria | The Supreme Court ruled that FIFA packs were not gambling. The ruling is tied to that game | [DLA Piper](https://www.dlapiper.com/insights/publications/2026/01/supreme-court-shifts-the-playing-field-lootboxes-fall-outside-the-austrian-gambling-act) |
| Australia | Paid loot boxes get at least M. Simulated gambling gets R18+ | [Classification Board](https://www.classification.gov.au/about-us/media-and-news/news/new-classifications-for-gambling-content-video-games) |
| Brazil | Paid loot boxes barred in games aimed at or likely to be used by minors, from March 2026 | [IAPP](https://iapp.org/news/a/brazil-s-digital-eca-rethinking-monetization-and-design-in-games) |
| Apple | Odds for each item type must be shown before purchase | [Guideline 3.1.1](https://developer.apple.com/app-store/review/guidelines/) |
| Google | Odds must be shown for random paid items | [Payments policy](https://support.google.com/googleplay/android-developer/answer/9858738) |

**EU Digital Fairness Act.** The Commission published its proposal on 11 November 2026. **It is not law.** Parliament and member states still have to agree it. As proposed, paid random rewards need odds shown and are banned for minors. Pay-to-win and pay-to-progress would also be barred for minors. An age rating suitable for under 18s may count as evidence that a game is aimed at them. [Lexology](https://www.lexology.com/library/detail.aspx?g=0de3c40f-ff43-458e-8d02-df68c4ee8705), [This Week in Videogames](https://thisweekinvideogames.com/news/european-commissions-digital-fairness-act-proposal-takes-aim-at-loot-boxes-in-game-currencies-personalised-pricing-and-more/), [Liaise Advocaten](https://www.liaiseadvocaten.nl/en/digital-fairness-act-video-games/)

**What changes if packs are earned and never sold?**

Most of these rules turn on the word "paid". A pack that cannot be bought by any route should fall outside paid loot box rules and store odds rules. That is a reading of the rules, not a written exemption for this game. To stay on the right side:

- Do not sell packs, coins, gems, keys, energy or extra pulls that lead to a pack.
- Do not bundle packs with a paid league or a subscription.
- No trading, cash value or gifting between players.
- Show the odds anyway. It builds trust.
- Avoid casino pictures such as reels, chips and near misses.
- Rewarded ads for packs are a grey area. Leave them out of version one.
- Avoid countdown offers. PEGI may give [PEGI 12](https://www.gtlaw.com/en/insights/2026/3/pegi-updates-eu-video-game-age-rating-system) for time-limited or quantity-limited offers.

**Good things to sell:** a one-time unlock, a named league expansion with its full contents listed, extra modes, original themes and ad removal.

---

## 9. Fallback plan

| | Tier 1: Safe | Tier 2: Medium (recommended) | Tier 3: Licensed |
|---|---|---|---|
| Player names | Invented, or initials and clues | Real names as text facts | Real names under licence |
| Club names | Invented or city based, such as "North London Red" | Real names as text, with a fast switch to alternates | Official names |
| League names | "England Tier 1" | Tier name on packs, real name only as an inside fact | Official names |
| Badges | Crest generator | Crest generator | Official badges |
| Faces | Silhouettes or original characters | Silhouettes or original characters that are not likenesses | Licensed photos |
| Stats | Made up, or CC0 | Clean paid provider plus CC0 | Official provider |
| Prices | Own formula | Own formula | Own formula or a licence |
| Packs | Earned only | Earned only | Earned first, legal advice before selling |
| Main risk | The game loses some magic | A complaint, or a store asking for proof | Cost, time and approvals |
| Best use | Emergency switch and made-up mode | First store release | After proven sales |

**Build Tier 2 with Tier 1 ready to switch on.** One data field per club should hold real name, alternate name, colours and pattern.

**Crest generator rules**

- Use 6 to 8 shield shapes, simple patterns, two or three colours and neutral icons such as a star, ball, chevron or wave.
- Pick the shape and icon by a random seed, not by looking at the real badge.
- Do not match a real club's animal, tower, cannon, bird, motto, date or layout.
- Do not copy real kit designs, sponsors or maker logos.

**Do colours alone carry risk?** LOW, AMBER in combination. A plain red or a red and white pairing is not owned by one football club in a general sense. Colour marks can exist, but they are hard to register **(check: Libertel C-104/01 and Heidelberger Bauchemie C-49/02)**. The risk comes from the whole picture: colours, plus name, plus shape, plus a similar symbol. Note that the Manchester United claim also attacked a generic red and white striped badge. It settled, so there is no ruling. Use broad colours, not exact official codes, and vary the pattern.

**Alternate names.** City and colour names are the well-known PES method. They lower risk but are not perfect. Avoid nicknames such as "Gunners" or "Red Devils", since clubs may have registered them. Check each one.

**Editable names file.** A blank editor for a player's own use is common in this genre. In the Manchester United case the court refused the attempt to add claims about user patches. That was a ruling about that claim, not a general safe zone. Do not supply, link to or promote a file that restores real badges. Google also bars apps that [encourage infringement](https://support.google.com/googleplay/android-developer/answer/9888072?hl=en).

**A made-up football mode has real value.** Invented clubs, players and history carry the lowest rights risk, work in every country and give the project something it owns. Make sure invented players do not match real ones by name and career.

---

## 10. Before launch

### Do now, no legal spend

1. Make a store build with no badges, league logos or player photos in the files.
2. Remove club, league and player names from store text, screenshots and trailers.
3. Move all names to one switchable file and add the crest generator.
4. Replace market values with Game Price, built without Transfermarkt values.
5. Test two data providers on 50 players from the 1990s, 2000s and today. Ask the three written questions in section 4.
6. Keep a rights sheet: file, source, licence, date checked, where used.
7. Add an unofficial notice, a credits page, a privacy notice, a contact address and a same-day complaint process.
8. Keep packs earned only.

Item 1 is about the store build. Whether the public web version and public repository should change too is a separate question for the solicitor, because "not for sale" is not a general exception.

### Questions for a solicitor

1. Is factual use of these club and league names in a paid app inside section 11, and what wording should we avoid?
2. Does a paid league pack with real player names create passing off or image right risk in the UK, Ireland, Germany and the US?
3. Can we launch with the new data source, given its contract? Is any old data still in the product?
4. What should happen to the badges, photos and datasets in the public web version and repository?
5. Is our legitimate interests note enough under UK and EU GDPR?
6. Are our earned packs outside paid random item rules, including ads and league purchases?
7. Is our app name free to use and register?
8. Should we launch first in a few countries and leave some for later?
9. Should a limited company publish the app, and what insurance fits?

### Rough cost order, low to high

| Step | Cost found | Source |
|---|---|---|
| Fixing assets and names yourself | No outside fee | None |
| Data provider trial | From about €29 or $19 a month, check live prices | Section 4 |
| UK trade mark filing for your own name | £205 online for one class, £60 for each extra class since April 2026 | [GOV.UK](https://www.gov.uk/how-to-register-a-trade-mark/start-your-application) |
| Name clearance search | About £400 at one firm, £1,200 to £2,000 per territory at another | [Harper James](https://harperjames.co.uk/article/trade-mark-search), [Potter Clarkson](https://www.potterclarkson.com/services/safelaunch) |
| Fixed-fee review of the questions above | No reliable public price found, ask two or three firms | None |
| Group player licence | Not published | [FIFPRO](https://www.fifpro.org/who-we-are/commercial) |
| Club, league and official data licences | Not published, likely the highest | None |

---

## What is still uncertain

- No UK court has decided whether plain club names in a football game infringe.
- No clear UK or EU ruling was found on real player names in a text-only quiz or draft game.
- Transfermarkt's current terms were not read.
- It is not settled how far database right reaches historical player stats copied through another repository.
- The Digital Fairness Act text will probably change.
- The UK digital replica consultation was not published when checked.
- Store decisions can vary by reviewer. A pass today is not a promise for the next update.

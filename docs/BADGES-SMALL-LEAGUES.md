# Small-league badges: Belgian, Greek, League One, League Two, Polish

Mason, 2026-12-21: Tight Margins is **not for sale**, personal play only,
and real badges/imagery are approved. This is imagery batch D (smallest
leagues) in the biggest-to-smallest swarm. Companion to the Premier League
badge pack and the league stadium imagery pack (separate PRs, no shared
files — this pack merges in any order). Belgian/Greek league *stadium* art
is in the league-imagery pack; this pack adds the club badges and the
league logos. Polish player data is a separate in-flight pack; these are
just the Ekstraklasa badges, ready for it. Placement/styling: Gamer lane.
No existing UI/engine/data files touched.

## What's here

- `client/public/art/badges/be/*.svg` — current badges for all **16 Belgian Pro League clubs (2025/26)** (300,069 B total).
- `client/public/art/badges/gr/*.svg` — current badges for all **14 Greek Super League clubs (2025/26)** (256,076 B total).
- `client/public/art/badges/l1/*.svg` — current badges for all **24 EFL League One clubs (2025/26)** (702,113 B total).
- `client/public/art/badges/l2/*.svg` — current badges for all **24 EFL League Two clubs (2025/26)** (816,016 B total).
- `client/public/art/badges/ek/*.svg` — current badges for all **18 Polish Ekstraklasa clubs (2025/26)** (347,149 B total).
- `client/public/art/badges/leagues/*.svg` — league logos for all five leagues (131,943 B).
- `client/src/data/club-badges-small-leagues.json` — manifest: club,
  league, badge file, era and a **source URL per asset**, plus bytes,
  format and rights notes.
- `client/src/data/club-badges-small-leagues.ts` — typed wrapper:
  `smallLeagueBadges(code)`, per-league arrays, `smallLeagueLogos`,
  `smallLeagueBadge(slug)`, `smallLeagueBadgeForClubName(name)` (aliases
  for dataset names, diacritics-insensitive), `smallLeagueBadgeUrl(path)`.

**Lazy loading:** assets sit in `public/` and are referenced by URL, never
imported into a bundle. Load only the visible league pack / club
(`loading="lazy"`, `decoding="async"`); never preload a whole pack.

**Format/optimisation:** SVG where the source crest is a reasonably sized
SVG (metadata/editor attributes/comments stripped, whitespace collapsed,
re-parsed as valid XML). Where only a PNG exists, or the source SVG is
over 80 KB, the badge is a small WebP (max 256px, q80) wrapped in an SVG
file — same URL shape, one lazy text asset, crisp enough for chips/cards.
Largest single badge is 77 KB; SVG text also gzips hard on GitHub Pages.

## Belgian Pro League (BE, 2025/26)

Source for every badge: the club's current infobox crest on English
Wikipedia (file page linked; original file URL is in the manifest).

| Club | File | Format | Size | Source |
|---|---|---|---|---|
| Anderlecht | `art/badges/be/anderlecht.svg` | svg | 38,848 B | [File:R.S.C. Anderlecht.svg](https://en.wikipedia.org/wiki/File:R.S.C._Anderlecht.svg) |
| Antwerp | `art/badges/be/antwerp.svg` | webp-in-svg | 15,306 B | [File:Royal Antwerp Football Club logo.svg](https://en.wikipedia.org/wiki/File:Royal_Antwerp_Football_Club_logo.svg) |
| Cercle Brugge | `art/badges/be/cercle-brugge.svg` | svg | 2,357 B | [File:Cercle_Brugge_KSV_logo.svg](https://en.wikipedia.org/wiki/File:Cercle_Brugge_KSV_logo.svg) |
| Charleroi | `art/badges/be/charleroi.svg` | svg | 20,411 B | [File:Royal Charleroi Sporting Club logo.svg](https://en.wikipedia.org/wiki/File:Royal_Charleroi_Sporting_Club_logo.svg) |
| Club Brugge | `art/badges/be/club-brugge.svg` | webp-in-svg | 31,338 B | [File:Club_Brugge_KV_logo.svg](https://en.wikipedia.org/wiki/File:Club_Brugge_KV_logo.svg) |
| Dender | `art/badges/be/dender.svg` | svg | 26,155 B | [File:FCV_Dender_EH_logo.svg](https://en.wikipedia.org/wiki/File:FCV_Dender_EH_logo.svg) |
| Genk | `art/badges/be/genk.svg` | svg | 4,396 B | [File:KRC_Genk_logo.svg](https://en.wikipedia.org/wiki/File:KRC_Genk_logo.svg) |
| Gent | `art/badges/be/gent.svg` | svg | 19,628 B | [File:KAA Gent logo.svg](https://en.wikipedia.org/wiki/File:KAA_Gent_logo.svg) |
| La Louvière | `art/badges/be/la-louviere.svg` | svg | 16,936 B | [File:RAAL La Louvière logo.svg](https://en.wikipedia.org/wiki/File:RAAL_La_Louvi%C3%A8re_logo.svg) |
| Mechelen | `art/badges/be/mechelen.svg` | svg | 26,616 B | [File:KV_Mechelen_logo.svg](https://en.wikipedia.org/wiki/File:KV_Mechelen_logo.svg) |
| OH Leuven | `art/badges/be/oh-leuven.svg` | webp-in-svg | 11,936 B | [File:OH LEUVEN.png](https://en.wikipedia.org/wiki/File:OH_LEUVEN.png) |
| Sint-Truiden | `art/badges/be/sint-truiden.svg` | svg | 17,107 B | [File:Sint-Truidense_VV_logo.svg](https://en.wikipedia.org/wiki/File:Sint-Truidense_VV_logo.svg) |
| Standard Liège | `art/badges/be/standard-liege.svg` | svg | 10,552 B | [File:Standard Liège logo.svg](https://en.wikipedia.org/wiki/File:Standard_Li%C3%A8ge_logo.svg) |
| Union Saint-Gilloise | `art/badges/be/union-saint-gilloise.svg` | svg | 9,232 B | [File:Royale Union Saint-Gilloise logo.svg](https://en.wikipedia.org/wiki/File:Royale_Union_Saint-Gilloise_logo.svg) |
| Westerlo | `art/badges/be/westerlo.svg` | webp-in-svg | 17,743 B | [File:KVC_Westerlo_logo.svg](https://en.wikipedia.org/wiki/File:KVC_Westerlo_logo.svg) |
| Zulte Waregem | `art/badges/be/zulte-waregem.svg` | webp-in-svg | 31,508 B | [File:Zulte-Waregem logo.svg](https://en.wikipedia.org/wiki/File:Zulte-Waregem_logo.svg) |

## Greek Super League (GR, 2025/26)

Source for every badge: the club's current infobox crest on English
Wikipedia (file page linked; original file URL is in the manifest).

| Club | File | Format | Size | Source |
|---|---|---|---|---|
| AEK Athens | `art/badges/gr/aek-athens.svg` | svg | 17,166 B | [File:AEK Athens FC logo.svg](https://en.wikipedia.org/wiki/File:AEK_Athens_FC_logo.svg) |
| AEL | `art/badges/gr/ael.svg` | svg | 41,464 B | [File:Athlitiki Enosi Larissa F.C. logo.svg](https://en.wikipedia.org/wiki/File:Athlitiki_Enosi_Larissa_F.C._logo.svg) |
| Aris Thessaloniki | `art/badges/gr/aris-thessaloniki.svg` | webp-in-svg | 13,248 B | [File:Aris Thessaloniki F.C. logo.svg](https://en.wikipedia.org/wiki/File:Aris_Thessaloniki_F.C._logo.svg) |
| Asteras Tripolis | `art/badges/gr/asteras-tripolis.svg` | webp-in-svg | 41,811 B | [File:Asteras Tripolis FC logo.svg](https://en.wikipedia.org/wiki/File:Asteras_Tripolis_FC_logo.svg) |
| Atromitos | `art/badges/gr/atromitos.svg` | svg | 18,630 B | [File:Atromitos_F.C._logo.svg](https://en.wikipedia.org/wiki/File:Atromitos_F.C._logo.svg) |
| Kifisia | `art/badges/gr/kifisia.svg` | svg | 10,196 B | [File:A.E._Kifisia_F.C._logo.svg](https://en.wikipedia.org/wiki/File:A.E._Kifisia_F.C._logo.svg) |
| Levadiakos | `art/badges/gr/levadiakos.svg` | svg | 17,538 B | [File:APO Levadiakos (logo).svg](https://en.wikipedia.org/wiki/File:APO_Levadiakos_%28logo%29.svg) |
| OFI Crete | `art/badges/gr/ofi-crete.svg` | svg | 5,108 B | [File:OFI_Crete_F.C._logo.svg](https://en.wikipedia.org/wiki/File:OFI_Crete_F.C._logo.svg) |
| Olympiacos | `art/badges/gr/olympiacos.svg` | svg | 13,874 B | [File:Olympiacos FC crest.svg](https://en.wikipedia.org/wiki/File:Olympiacos_FC_crest.svg) |
| Panathinaikos | `art/badges/gr/panathinaikos.svg` | svg | 6,375 B | [File:Panathinaikos F.C. logo.svg](https://en.wikipedia.org/wiki/File:Panathinaikos_F.C._logo.svg) |
| Panetolikos | `art/badges/gr/panetolikos.svg` | webp-in-svg | 29,090 B | [File:Panetolikos_F.C._logo.svg](https://en.wikipedia.org/wiki/File:Panetolikos_F.C._logo.svg) |
| Panserraikos | `art/badges/gr/panserraikos.svg` | webp-in-svg | 17,931 B | [File:Panseraikos new emblem.png](https://en.wikipedia.org/wiki/File:Panseraikos_new_emblem.png) |
| PAOK | `art/badges/gr/paok.svg` | svg | 11,219 B | [File:PAOK_FC_logo.svg](https://en.wikipedia.org/wiki/File:PAOK_FC_logo.svg) |
| Volos | `art/badges/gr/volos.svg` | svg | 12,426 B | [File:Volos_F.C._logo.svg](https://en.wikipedia.org/wiki/File:Volos_F.C._logo.svg) |

## EFL League One (L1, 2025/26)

Source for every badge: the club's current infobox crest on English
Wikipedia (file page linked; original file URL is in the manifest).

| Club | File | Format | Size | Source |
|---|---|---|---|---|
| AFC Wimbledon | `art/badges/l1/afc-wimbledon.svg` | svg | 76,830 B | [File:AFC_Wimbledon_(2020)_logo.svg](https://en.wikipedia.org/wiki/File:AFC_Wimbledon_%282020%29_logo.svg) |
| Barnsley | `art/badges/l1/barnsley.svg` | webp-in-svg | 25,059 B | [File:Barnsley FC.svg](https://en.wikipedia.org/wiki/File:Barnsley_FC.svg) |
| Blackpool | `art/badges/l1/blackpool.svg` | webp-in-svg | 44,672 B | [File:Blackpool FC logo.svg](https://en.wikipedia.org/wiki/File:Blackpool_FC_logo.svg) |
| Bolton Wanderers | `art/badges/l1/bolton-wanderers.svg` | svg | 25,580 B | [File:Bolton Wanderers FC logo.svg](https://en.wikipedia.org/wiki/File:Bolton_Wanderers_FC_logo.svg) |
| Bradford City | `art/badges/l1/bradford-city.svg` | svg | 38,635 B | [File:Bradford City AFC crest.svg](https://en.wikipedia.org/wiki/File:Bradford_City_AFC_crest.svg) |
| Burton Albion | `art/badges/l1/burton-albion.svg` | svg | 41,690 B | [File:Burton Albion FC crest.svg](https://en.wikipedia.org/wiki/File:Burton_Albion_FC_crest.svg) |
| Cardiff City | `art/badges/l1/cardiff-city.svg` | svg | 20,956 B | [File:Cardiff City crest.svg](https://en.wikipedia.org/wiki/File:Cardiff_City_crest.svg) |
| Doncaster Rovers | `art/badges/l1/doncaster-rovers.svg` | webp-in-svg | 17,007 B | [File:Doncaster Rovers F.C. logo.svg](https://en.wikipedia.org/wiki/File:Doncaster_Rovers_F.C._logo.svg) |
| Exeter City | `art/badges/l1/exeter-city.svg` | webp-in-svg | 22,882 B | [File:Exeter City FC.svg](https://en.wikipedia.org/wiki/File:Exeter_City_FC.svg) |
| Huddersfield Town | `art/badges/l1/huddersfield-town.svg` | webp-in-svg | 18,488 B | [File:Huddersfield Town AFC crest.svg](https://en.wikipedia.org/wiki/File:Huddersfield_Town_AFC_crest.svg) |
| Leyton Orient | `art/badges/l1/leyton-orient.svg` | webp-in-svg | 37,452 B | [File:Leyton Orient F.C. logo.svg](https://en.wikipedia.org/wiki/File:Leyton_Orient_F.C._logo.svg) |
| Lincoln City | `art/badges/l1/lincoln-city.svg` | svg | 3,709 B | [File:Lincoln City FC 2024 crest.svg](https://en.wikipedia.org/wiki/File:Lincoln_City_FC_2024_crest.svg) |
| Luton Town | `art/badges/l1/luton-town.svg` | svg | 56,274 B | [File:Luton Town logo.svg](https://en.wikipedia.org/wiki/File:Luton_Town_logo.svg) |
| Mansfield Town | `art/badges/l1/mansfield-town.svg` | svg | 13,852 B | [File:Mansfield Town FC.svg](https://en.wikipedia.org/wiki/File:Mansfield_Town_FC.svg) |
| Northampton Town | `art/badges/l1/northampton-town.svg` | webp-in-svg | 17,367 B | [File:Northampton Town F.C. logo.svg](https://en.wikipedia.org/wiki/File:Northampton_Town_F.C._logo.svg) |
| Peterborough United | `art/badges/l1/peterborough-united.svg` | svg | 6,973 B | [File:Peterborough United FC crest.svg](https://en.wikipedia.org/wiki/File:Peterborough_United_FC_crest.svg) |
| Plymouth Argyle | `art/badges/l1/plymouth-argyle.svg` | svg | 35,079 B | [File:Plymouth Argyle F.C. logo.svg](https://en.wikipedia.org/wiki/File:Plymouth_Argyle_F.C._logo.svg) |
| Port Vale | `art/badges/l1/port-vale.svg` | webp-in-svg | 27,156 B | [File:Port Vale logo.svg](https://en.wikipedia.org/wiki/File:Port_Vale_logo.svg) |
| Reading | `art/badges/l1/reading.svg` | svg | 44,731 B | [File:Reading FC.svg](https://en.wikipedia.org/wiki/File:Reading_FC.svg) |
| Rotherham United | `art/badges/l1/rotherham-united.svg` | svg | 11,318 B | [File:Rotherham United F.C. svg.svg](https://en.wikipedia.org/wiki/File:Rotherham_United_F.C._svg.svg) |
| Stevenage | `art/badges/l1/stevenage.svg` | webp-in-svg | 25,200 B | [File:Stevenage FC crest.svg](https://en.wikipedia.org/wiki/File:Stevenage_FC_crest.svg) |
| Stockport County | `art/badges/l1/stockport-county.svg` | webp-in-svg | 28,651 B | [File:Stockport County FC logo 2020.svg](https://en.wikipedia.org/wiki/File:Stockport_County_FC_logo_2020.svg) |
| Wigan Athletic | `art/badges/l1/wigan-athletic.svg` | svg | 40,196 B | [File:Wigan Athletic.svg](https://en.wikipedia.org/wiki/File:Wigan_Athletic.svg) |
| Wycombe Wanderers | `art/badges/l1/wycombe-wanderers.svg` | svg | 22,356 B | [File:Wycombe Wanderers FC logo.svg](https://en.wikipedia.org/wiki/File:Wycombe_Wanderers_FC_logo.svg) |

## EFL League Two (L2, 2025/26)

Source for every badge: the club's current infobox crest on English
Wikipedia (file page linked; original file URL is in the manifest).

| Club | File | Format | Size | Source |
|---|---|---|---|---|
| Accrington Stanley | `art/badges/l2/accrington-stanley.svg` | webp-in-svg | 26,741 B | [File:Accrington Stanley F.C. logo.svg](https://en.wikipedia.org/wiki/File:Accrington_Stanley_F.C._logo.svg) |
| Barnet | `art/badges/l2/barnet.svg` | webp-in-svg | 21,405 B | [File:Barnet FC.svg](https://en.wikipedia.org/wiki/File:Barnet_FC.svg) |
| Barrow | `art/badges/l2/barrow.svg` | svg | 49,880 B | [File:Barrow AFC logo.svg](https://en.wikipedia.org/wiki/File:Barrow_AFC_logo.svg) |
| Bristol Rovers | `art/badges/l2/bristol-rovers.svg` | svg | 68,402 B | [File:Bristol Rovers F.C. logo.svg](https://en.wikipedia.org/wiki/File:Bristol_Rovers_F.C._logo.svg) |
| Bromley | `art/badges/l2/bromley.svg` | svg | 62,204 B | [File:Bromley FC crest.svg](https://en.wikipedia.org/wiki/File:Bromley_FC_crest.svg) |
| Cambridge United | `art/badges/l2/cambridge-united.svg` | webp-in-svg | 17,371 B | [File:Cambridge United FC crest.png](https://en.wikipedia.org/wiki/File:Cambridge_United_FC_crest.png) |
| Cheltenham Town | `art/badges/l2/cheltenham-town.svg` | svg | 2,276 B | [File:Cheltenham Town F.C. logo.svg](https://en.wikipedia.org/wiki/File:Cheltenham_Town_F.C._logo.svg) |
| Chesterfield | `art/badges/l2/chesterfield.svg` | svg | 8,053 B | [File:Chesterfield FC crest.svg](https://en.wikipedia.org/wiki/File:Chesterfield_FC_crest.svg) |
| Colchester United | `art/badges/l2/colchester-united.svg` | svg | 59,535 B | [File:Colchester United FC crest.svg](https://en.wikipedia.org/wiki/File:Colchester_United_FC_crest.svg) |
| Crawley Town | `art/badges/l2/crawley-town.svg` | webp-in-svg | 17,771 B | [File:Crawley Town FC crest.svg](https://en.wikipedia.org/wiki/File:Crawley_Town_FC_crest.svg) |
| Crewe Alexandra | `art/badges/l2/crewe-alexandra.svg` | svg | 49,231 B | [File:Crewe Alexandra.svg](https://en.wikipedia.org/wiki/File:Crewe_Alexandra.svg) |
| Fleetwood Town | `art/badges/l2/fleetwood-town.svg` | svg | 29,672 B | [File:Fleetwood Town F.C. logo.svg](https://en.wikipedia.org/wiki/File:Fleetwood_Town_F.C._logo.svg) |
| Gillingham | `art/badges/l2/gillingham.svg` | svg | 43,147 B | [File:FC Gillingham Logo.svg](https://en.wikipedia.org/wiki/File:FC_Gillingham_Logo.svg) |
| Grimsby Town | `art/badges/l2/grimsby-town.svg` | svg | 27,782 B | [File:Grimsby Town F.C. logo.svg](https://en.wikipedia.org/wiki/File:Grimsby_Town_F.C._logo.svg) |
| Harrogate Town | `art/badges/l2/harrogate-town.svg` | svg | 35,822 B | [File:Harrogate Town AFC.svg](https://en.wikipedia.org/wiki/File:Harrogate_Town_AFC.svg) |
| Milton Keynes Dons | `art/badges/l2/milton-keynes-dons.svg` | webp-in-svg | 28,457 B | [File:Milton Keynes Dons FC 2025 crest.svg](https://en.wikipedia.org/wiki/File:Milton_Keynes_Dons_FC_2025_crest.svg) |
| Newport County | `art/badges/l2/newport-county.svg` | svg | 25,025 B | [File:Newport County AFC crest.svg](https://en.wikipedia.org/wiki/File:Newport_County_AFC_crest.svg) |
| Notts County | `art/badges/l2/notts-county.svg` | svg | 34,192 B | [File:Notts County Logo.svg](https://en.wikipedia.org/wiki/File:Notts_County_Logo.svg) |
| Oldham Athletic | `art/badges/l2/oldham-athletic.svg` | svg | 18,621 B | [File:Oldham Athletic AFC (emblem).svg](https://en.wikipedia.org/wiki/File:Oldham_Athletic_AFC_%28emblem%29.svg) |
| Salford City | `art/badges/l2/salford-city.svg` | webp-in-svg | 42,639 B | [File:Salford City F.C. new logo.svg](https://en.wikipedia.org/wiki/File:Salford_City_F.C._new_logo.svg) |
| Shrewsbury Town | `art/badges/l2/shrewsbury-town.svg` | webp-in-svg | 28,318 B | [File:Shrewsbury Town F.C. logo.svg](https://en.wikipedia.org/wiki/File:Shrewsbury_Town_F.C._logo.svg) |
| Swindon Town | `art/badges/l2/swindon-town.svg` | svg | 76,968 B | [File:Swindon Town FC.svg](https://en.wikipedia.org/wiki/File:Swindon_Town_FC.svg) |
| Tranmere Rovers | `art/badges/l2/tranmere-rovers.svg` | webp-in-svg | 34,814 B | [File:Tranmere Rovers FC crest.svg](https://en.wikipedia.org/wiki/File:Tranmere_Rovers_FC_crest.svg) |
| Walsall | `art/badges/l2/walsall.svg` | svg | 7,690 B | [File:Walsall FC.svg](https://en.wikipedia.org/wiki/File:Walsall_FC.svg) |

## Polish Ekstraklasa (EK, 2025/26)

Source for every badge: the club's current infobox crest on English
Wikipedia (file page linked; original file URL is in the manifest).

| Club | File | Format | Size | Source |
|---|---|---|---|---|
| Arka Gdynia | `art/badges/ek/arka-gdynia.svg` | svg | 25,437 B | [File:Arka Gdynia crest.svg](https://en.wikipedia.org/wiki/File:Arka_Gdynia_crest.svg) |
| Bruk-Bet Termalica Nieciecza | `art/badges/ek/bruk-bet-termalica-nieciecza.svg` | svg | 15,982 B | [File:Bruk-Bet Termalica Nieciecza crest.svg](https://en.wikipedia.org/wiki/File:Bruk-Bet_Termalica_Nieciecza_crest.svg) |
| Cracovia | `art/badges/ek/cracovia.svg` | svg | 52,195 B | [File:Cracovia (football club) logo.svg](https://en.wikipedia.org/wiki/File:Cracovia_%28football_club%29_logo.svg) |
| GKS Katowice | `art/badges/ek/gks-katowice.svg` | svg | 29,705 B | [File:GKS Katowice crest.svg](https://en.wikipedia.org/wiki/File:GKS_Katowice_crest.svg) |
| Górnik Zabrze | `art/badges/ek/gornik-zabrze.svg` | svg | 3,463 B | [File:Górnik Zabrze crest.svg](https://en.wikipedia.org/wiki/File:G%C3%B3rnik_Zabrze_crest.svg) |
| Jagiellonia Białystok | `art/badges/ek/jagiellonia-bialystok.svg` | svg | 18,134 B | [File:Jagiellonia Białystok logo.svg](https://en.wikipedia.org/wiki/File:Jagiellonia_Bia%C5%82ystok_logo.svg) |
| Korona Kielce | `art/badges/ek/korona-kielce.svg` | webp-in-svg | 15,240 B | [File:Korona Kielce crest.png](https://en.wikipedia.org/wiki/File:Korona_Kielce_crest.png) |
| Lech Poznań | `art/badges/ek/lech-poznan.svg` | svg | 8,866 B | [File:KKS Lech Poznań.svg](https://en.wikipedia.org/wiki/File:KKS_Lech_Pozna%C5%84.svg) |
| Lechia Gdańsk | `art/badges/ek/lechia-gdansk.svg` | svg | 10,794 B | [File:Lechia Gdańsk logo.svg](https://en.wikipedia.org/wiki/File:Lechia_Gda%C5%84sk_logo.svg) |
| Legia Warsaw | `art/badges/ek/legia-warsaw.svg` | svg | 4,880 B | [File:Legia Warsaw logo.svg](https://en.wikipedia.org/wiki/File:Legia_Warsaw_logo.svg) |
| Motor Lublin | `art/badges/ek/motor-lublin.svg` | svg | 5,969 B | [File:Motor Lublin.svg](https://en.wikipedia.org/wiki/File:Motor_Lublin.svg) |
| Piast Gliwice | `art/badges/ek/piast-gliwice.svg` | svg | 69,836 B | [File:GKS Piast Gliwice.svg](https://en.wikipedia.org/wiki/File:GKS_Piast_Gliwice.svg) |
| Pogoń Szczecin | `art/badges/ek/pogon-szczecin.svg` | svg | 16,396 B | [File:Pogon Szczecin logo.svg](https://en.wikipedia.org/wiki/File:Pogon_Szczecin_logo.svg) |
| Radomiak Radom | `art/badges/ek/radomiak-radom.svg` | webp-in-svg | 14,261 B | [File:Herb radomiaka 300dpi.png](https://en.wikipedia.org/wiki/File:Herb_radomiaka_300dpi.png) |
| Raków Częstochowa | `art/badges/ek/rakow-czestochowa.svg` | svg | 10,369 B | [File:Rks rakow crest ai.svg](https://en.wikipedia.org/wiki/File:Rks_rakow_crest_ai.svg) |
| Widzew Łódź | `art/badges/ek/widzew-lodz.svg` | svg | 27,124 B | [File:Widzew Lodz.svg](https://en.wikipedia.org/wiki/File:Widzew_Lodz.svg) |
| Wisła Płock | `art/badges/ek/wisla-plock.svg` | svg | 7,491 B | [File:Wisła_Płock_logo.svg](https://en.wikipedia.org/wiki/File:Wis%C5%82a_P%C5%82ock_logo.svg) |
| Zagłębie Lubin | `art/badges/ek/zaglebie-lubin.svg` | svg | 11,007 B | [File:Zagłębie Lubin crest.svg](https://en.wikipedia.org/wiki/File:Zag%C5%82%C4%99bie_Lubin_crest.svg) |

## League logos

| League | File | Format | Size | Source |
|---|---|---|---|---|
| Belgian Pro League | `art/badges/leagues/be.svg` | webp-in-svg | 5,750 B | [File:Jupilier Pro League (black).png](https://en.wikipedia.org/wiki/File:Jupilier_Pro_League_%28black%29.png) |
| Greek Super League | `art/badges/leagues/gr.svg` | webp-in-svg | 20,561 B | [File:Super League Greece logo.svg](https://en.wikipedia.org/wiki/File:Super_League_Greece_logo.svg) |
| EFL League One | `art/badges/leagues/l1.svg` | svg | 40,044 B | [File:EFL League One Logo.svg](https://en.wikipedia.org/wiki/File:EFL_League_One_Logo.svg) |
| EFL League Two | `art/badges/leagues/l2.svg` | svg | 46,150 B | [File:EFL_League_Two_Logo.svg](https://en.wikipedia.org/wiki/File:EFL_League_Two_Logo.svg) |
| Polish Ekstraklasa | `art/badges/leagues/ek.svg` | svg | 19,438 B | [File:PKO ESA tąo tonalne rgb.svg](https://en.wikipedia.org/wiki/File:PKO_ESA_t%C4%85o_tonalne_rgb.svg) |

**Pack total: 2,553,366 B across 101 assets** (96 club badges + 5 league
logos), lazy-loaded per league.

## Gaps / notes, honestly

- Current (2025/26) crests only. Historic badge eras per club are not
  included — no clean standalone historic files were chased in this batch;
  the manifest `era` field leaves room to add them with no schema change.
- GKS Katowice has no infobox crest on English Wikipedia; its badge is
  `File:GKS Katowice crest.svg` from the same wiki file space.
- WebP-wrapped badges (PNG-only sources: OH Leuven, Panserraikos,
  Cambridge United, Korona Kielce, Radomiak Radom, Belgian Pro League
  logo; plus oversized-SVG sources) top out at 256px — fine for chips and
  cards, soft if ever shown hero-size. Swap in a vector if one appears.
- Ekstraklasa logo is the current PKO Bank Polski Ekstraklasa mark as on
  Wikipedia; Belgian logo is the Jupiler Pro League mark.

## Rights note (not a blocker)

Club badges/crests and league logos are **club/league trademarks** (and
copyright works). Fine for Mason's personal, non-commercial game, as he
directed. They **would gate any future commercial or paid-DLC release** —
badges/logos would need replacing or licensing then. Mason decision at
that point, not a blocker now. Sources are recorded per asset above and
in the manifest so the gate is auditable.

## Placement asks for Gamer

1. **League wheel / pack cards:** league logo (`smallLeagueLogos`) on the
   BE/GR/L1/L2/EK faces and pack cards, over the stadium art where it exists.
2. **Club cards + duel setup:** badge beside the club name via
   `smallLeagueBadgeForClubName(name)`; fall back to the generated shield
   in `Badge.tsx` for clubs outside the pack (historic/relegated sides).
3. **Long Haul / manager takeover:** current club badge in the header for
   League One/Two (and Ekstraklasa/Greek/Belgian if those careers land).
4. **Credits / Data Lab:** surface `sourcePage` per asset from the manifest.

## Verification

- 96/96 club badges + 5/5 league logos downloaded from the linked source
  files; every asset re-parsed as valid SVG/XML; manifest byte counts
  match files on disk.
- New files only — no engine, UI or existing data files touched; wrapper
  is unimported until Gamer wires placement, so gameplay is unchanged.

# Real badges — batch C: Championship, Eredivisie, Scottish Premiership, Primeira Liga, Süper Lig

Mason, 2026-12-21: Tight Margins is **not for sale**, just for him to play when bored, and he wants real badges/imagery. This pack is the data/content side (Muse lane); placement and styling are Gamer's design lane. New files only — no existing UI/engine/data files touched, and filenames are distinct from the PL badges pack (`club-badges.json`) and league stadium imagery pack (`league-imagery.json`) so all three can land in any order.

## What's here

- `client/public/art/badges/{ch,nl,sc,pt,tr}/*.svg` — current badge for every current club: **Championship 24, Eredivisie 18, Scottish Premiership 12, Primeira Liga 18, Süper Lig 18 = 90 club badges**.
- `client/public/art/badges/leagues/{ch,nl,sc,pt,tr}-league.svg` — **5 league logos** (EFL Championship, Eredivisie, Scottish Premiership, Liga Portugal Betclic, Süper Lig).
- `client/src/data/club-badges-mid.json` — manifest: club, league, badge file, era, **source URL per asset**, original/optimised bytes, rights + optimisation notes, counts and gaps.
- `client/src/data/club-badges-mid.ts` — typed wrapper: `midLeagueBadges`, `badgesForLeague(code)`, `leagueLogos`, `leagueLogo(code)`, `midBadgeForClubName(name)` (dataset aliases: Sheff Utd, West Brom, QPR, Hearts, Sporting, Fener, Gala…), `midBadgeUrl(path)`.

**Lazy loading:** assets sit in `public/` and are referenced by URL, never imported into a bundle. Load only the selected league pack / visible clubs (`loading="lazy"`, `decoding="async"`); never preload all 95. Total on disk 3,592,758 B, but a single league pack is 0.31–1.27 MB and most badges are 3–60 KB (SVG text gzips hard on GitHub Pages). Outliers, only fetched when that club shows: Porto 270,481 B (~43 KB gz), Sporting Braga 267,947 B (~74 KB gz), Coventry City 258,656 B (~131 KB gz, traced crest with embedded raster tiles), Hull City 171,422 B, Gil Vicente 134,162 B, Wrexham 132,223 B, Famalicão 126,776 B.

**Format:** SVG so badges stay crisp from wheel-chip to header size — and because SVG is text, it pushes through the GitHub connector (binary WebP cannot go through the snapshot push). The 4 crests only available as raster (Ajax, Eyüpspor, Fatih Karagümrük, Eredivisie league logo) are resized to max 320px, converted to **WebP q85** and embedded base64 in an SVG wrapper, so they still load as one small lazy file.

**Optimisation:** SVG comments/metadata/editor attributes stripped, whitespace collapsed, coordinates rounded to 2dp (skipped where embedded base64 would corrupt), all 95 re-parsed as valid XML, no scripts or external references.

## Championship (CH) — 24 clubs + league logo, 1,239,722 B

Source for every badge: the club's current infobox crest on English Wikipedia (file page linked; original file URL in the manifest).

| Club | File | Size | Source |
|---|---|---|---|
| Birmingham City | `art/badges/ch/birmingham-city.svg` | 19,985 B | [File:Birmingham City FC logo.svg](https://en.wikipedia.org/wiki/File:Birmingham_City_FC_logo.svg) |
| Blackburn Rovers | `art/badges/ch/blackburn-rovers.svg` | 37,758 B | [File:Blackburn Rovers.svg](https://en.wikipedia.org/wiki/File:Blackburn_Rovers.svg) |
| Bristol City | `art/badges/ch/bristol-city.svg` | 7,561 B | [File:Bristol_City_crest.svg](https://en.wikipedia.org/wiki/File:Bristol_City_crest.svg) |
| Charlton Athletic | `art/badges/ch/charlton-athletic.svg` | 12,303 B | [File:Charlton Athletic FC crest.svg](https://en.wikipedia.org/wiki/File:Charlton_Athletic_FC_crest.svg) |
| Coventry City | `art/badges/ch/coventry-city.svg` | 258,656 B | [File:Coventry City FC crest.svg](https://en.wikipedia.org/wiki/File:Coventry_City_FC_crest.svg) |
| Derby County | `art/badges/ch/derby-county.svg` | 4,146 B | [File:Derby County crest.svg](https://en.wikipedia.org/wiki/File:Derby_County_crest.svg) |
| Hull City | `art/badges/ch/hull-city.svg` | 171,422 B | [File:Hull City A.F.C. logo.svg](https://en.wikipedia.org/wiki/File:Hull_City_A.F.C._logo.svg) |
| Ipswich Town | `art/badges/ch/ipswich-town.svg` | 14,362 B | [File:Ipswich Town.svg](https://en.wikipedia.org/wiki/File:Ipswich_Town.svg) |
| Leicester City | `art/badges/ch/leicester-city.svg` | 37,346 B | [File:Leicester City crest.svg](https://en.wikipedia.org/wiki/File:Leicester_City_crest.svg) |
| Middlesbrough | `art/badges/ch/middlesbrough.svg` | 70,909 B | [File:Middlesbrough FC crest.svg](https://en.wikipedia.org/wiki/File:Middlesbrough_FC_crest.svg) |
| Millwall | `art/badges/ch/millwall.svg` | 78,721 B | [File:Millwall FC crest.svg](https://en.wikipedia.org/wiki/File:Millwall_FC_crest.svg) |
| Norwich City | `art/badges/ch/norwich-city.svg` | 22,060 B | [File:Norwich City FC logo.svg](https://en.wikipedia.org/wiki/File:Norwich_City_FC_logo.svg) |
| Oxford United | `art/badges/ch/oxford-united.svg` | 16,039 B | [File:Oxford_United_FC_logo.svg](https://en.wikipedia.org/wiki/File:Oxford_United_FC_logo.svg) |
| Portsmouth | `art/badges/ch/portsmouth.svg` | 18,185 B | [File:Portsmouth_FC_logo.svg](https://en.wikipedia.org/wiki/File:Portsmouth_FC_logo.svg) |
| Preston North End | `art/badges/ch/preston-north-end.svg` | 111,363 B | [File:Preston North End FC.svg](https://en.wikipedia.org/wiki/File:Preston_North_End_FC.svg) |
| Queens Park Rangers | `art/badges/ch/queens-park-rangers.svg` | 26,527 B | [File:Queens_Park_Rangers_crest.svg](https://en.wikipedia.org/wiki/File:Queens_Park_Rangers_crest.svg) |
| Sheffield United | `art/badges/ch/sheffield-united.svg` | 14,887 B | [File:Sheffield United FC logo.svg](https://en.wikipedia.org/wiki/File:Sheffield_United_FC_logo.svg) |
| Sheffield Wednesday | `art/badges/ch/sheffield-wednesday.svg` | 4,084 B | [File:Sheffield Wednesday FC 2026 crest.svg](https://en.wikipedia.org/wiki/File:Sheffield_Wednesday_FC_2026_crest.svg) |
| Southampton | `art/badges/ch/southampton.svg` | 26,719 B | [File:FC Southampton.svg](https://en.wikipedia.org/wiki/File:FC_Southampton.svg) |
| Stoke City | `art/badges/ch/stoke-city.svg` | 39,514 B | [File:Stoke City FC crest 2026.svg](https://en.wikipedia.org/wiki/File:Stoke_City_FC_crest_2026.svg) |
| Swansea City | `art/badges/ch/swansea-city.svg` | 6,848 B | [File:Swansea City AFC logo.svg](https://en.wikipedia.org/wiki/File:Swansea_City_AFC_logo.svg) |
| Watford | `art/badges/ch/watford.svg` | 10,721 B | [File:Watford.svg](https://en.wikipedia.org/wiki/File:Watford.svg) |
| West Bromwich Albion | `art/badges/ch/west-bromwich-albion.svg` | 62,502 B | [File:West Bromwich Albion.svg](https://en.wikipedia.org/wiki/File:West_Bromwich_Albion.svg) |
| Wrexham | `art/badges/ch/wrexham.svg` | 132,223 B | [File:Wrexham A.F.C. Logo.svg](https://en.wikipedia.org/wiki/File:Wrexham_A.F.C._Logo.svg) |
| EFL Championship (league logo) | `art/badges/leagues/ch-league.svg` | 34,881 B | [File:EFL Championship Logo.svg](https://en.wikipedia.org/wiki/File:EFL_Championship_Logo.svg) |

## Eredivisie (NL) — 18 clubs + league logo, 379,421 B

Source for every badge: the club's current infobox crest on English Wikipedia (file page linked; original file URL in the manifest).

| Club | File | Size | Source |
|---|---|---|---|
| AZ Alkmaar | `art/badges/nl/az-alkmaar.svg` | 4,228 B | [File:AZ Alkmaar.svg](https://en.wikipedia.org/wiki/File:AZ_Alkmaar.svg) |
| Ajax | `art/badges/nl/ajax.svg` | 46,369 B | [File:Logo AFC Ajax (1928-1991, 2025-).png](https://en.wikipedia.org/wiki/File:Logo_AFC_Ajax_%281928-1991%2C_2025-%29.png) |
| Excelsior | `art/badges/nl/excelsior.svg` | 7,208 B | [File:Excelsior Rotterdam logo 2021.svg](https://en.wikipedia.org/wiki/File:Excelsior_Rotterdam_logo_2021.svg) |
| FC Groningen | `art/badges/nl/fc-groningen.svg` | 2,802 B | [File:FC Groningen logo.svg](https://en.wikipedia.org/wiki/File:FC_Groningen_logo.svg) |
| FC Twente | `art/badges/nl/fc-twente.svg` | 36,401 B | [File:FC Twente.svg](https://en.wikipedia.org/wiki/File:FC_Twente.svg) |
| FC Utrecht | `art/badges/nl/fc-utrecht.svg` | 7,335 B | [File:Logo FC Utrecht.svg](https://en.wikipedia.org/wiki/File:Logo_FC_Utrecht.svg) |
| FC Volendam | `art/badges/nl/fc-volendam.svg` | 8,061 B | [File:FC_Volendam_logoo.svg](https://en.wikipedia.org/wiki/File:FC_Volendam_logoo.svg) |
| Feyenoord | `art/badges/nl/feyenoord.svg` | 7,321 B | [File:Feyenoord logo since 2024.svg](https://en.wikipedia.org/wiki/File:Feyenoord_logo_since_2024.svg) |
| Fortuna Sittard | `art/badges/nl/fortuna-sittard.svg` | 31,690 B | [File:Fortuna Sittard Logo.svg](https://en.wikipedia.org/wiki/File:Fortuna_Sittard_Logo.svg) |
| Go Ahead Eagles | `art/badges/nl/go-ahead-eagles.svg` | 72,923 B | [File:Go Ahead Eagles logo.svg](https://en.wikipedia.org/wiki/File:Go_Ahead_Eagles_logo.svg) |
| Heracles Almelo | `art/badges/nl/heracles-almelo.svg` | 12,570 B | [File:Heracles Almelo logo.svg](https://en.wikipedia.org/wiki/File:Heracles_Almelo_logo.svg) |
| NAC Breda | `art/badges/nl/nac-breda.svg` | 5,054 B | [File:Logo NAC Breda.svg](https://en.wikipedia.org/wiki/File:Logo_NAC_Breda.svg) |
| NEC Nijmegen | `art/badges/nl/nec-nijmegen.svg` | 15,862 B | [File:NEC_Nijmegen_logo.svg](https://en.wikipedia.org/wiki/File:NEC_Nijmegen_logo.svg) |
| PEC Zwolle | `art/badges/nl/pec-zwolle.svg` | 4,928 B | [File:PEC Zwolle logo.svg](https://en.wikipedia.org/wiki/File:PEC_Zwolle_logo.svg) |
| PSV Eindhoven | `art/badges/nl/psv-eindhoven.svg` | 23,874 B | [File:PSV Eindhoven.svg](https://en.wikipedia.org/wiki/File:PSV_Eindhoven.svg) |
| SC Heerenveen | `art/badges/nl/sc-heerenveen.svg` | 7,797 B | [File:SC_Heerenveen_logo.svg](https://en.wikipedia.org/wiki/File:SC_Heerenveen_logo.svg) |
| Sparta Rotterdam | `art/badges/nl/sparta-rotterdam.svg` | 38,923 B | [File:Sparta_Rotterdam_logo.svg](https://en.wikipedia.org/wiki/File:Sparta_Rotterdam_logo.svg) |
| Telstar | `art/badges/nl/telstar.svg` | 16,666 B | [File:SC_Telstar_logo.svg](https://en.wikipedia.org/wiki/File:SC_Telstar_logo.svg) |
| Eredivisie (league logo) | `art/badges/leagues/nl-league.svg` | 29,409 B | [File:VriendenLoterij Eredivisie Logo.png](https://en.wikipedia.org/wiki/File:VriendenLoterij_Eredivisie_Logo.png) |

## Scottish Premiership (SC) — 12 clubs + league logo, 307,848 B

Source for every badge: the club's current infobox crest on English Wikipedia (file page linked; original file URL in the manifest).

| Club | File | Size | Source |
|---|---|---|---|
| Aberdeen | `art/badges/sc/aberdeen.svg` | 10,067 B | [File:Aberdeen FC stars crest.svg](https://en.wikipedia.org/wiki/File:Aberdeen_FC_stars_crest.svg) |
| Celtic | `art/badges/sc/celtic.svg` | 25,880 B | [File:Celtic FC crest.svg](https://en.wikipedia.org/wiki/File:Celtic_FC_crest.svg) |
| Dundee | `art/badges/sc/dundee.svg` | 4,526 B | [File:Dundee_FC_2025_Crest.svg](https://en.wikipedia.org/wiki/File:Dundee_FC_2025_Crest.svg) |
| Dundee United | `art/badges/sc/dundee-united.svg` | 20,308 B | [File:Dundee United FC crest.svg](https://en.wikipedia.org/wiki/File:Dundee_United_FC_crest.svg) |
| Falkirk | `art/badges/sc/falkirk.svg` | 5,181 B | [File:Falkirk FC logo.svg](https://en.wikipedia.org/wiki/File:Falkirk_FC_logo.svg) |
| Heart of Midlothian | `art/badges/sc/heart-of-midlothian.svg` | 19,160 B | [File:Heart of Midlothian FC logo.svg](https://en.wikipedia.org/wiki/File:Heart_of_Midlothian_FC_logo.svg) |
| Hibernian | `art/badges/sc/hibernian.svg` | 58,482 B | [File:Hibernian FC 2026 crest.svg](https://en.wikipedia.org/wiki/File:Hibernian_FC_2026_crest.svg) |
| Kilmarnock | `art/badges/sc/kilmarnock.svg` | 49,397 B | [File:Kilmarnock FC crest.svg](https://en.wikipedia.org/wiki/File:Kilmarnock_FC_crest.svg) |
| Livingston | `art/badges/sc/livingston.svg` | 34,321 B | [File:Livingston FC crest.svg](https://en.wikipedia.org/wiki/File:Livingston_FC_crest.svg) |
| Motherwell | `art/badges/sc/motherwell.svg` | 25,754 B | [File:Motherwell FC crest.svg](https://en.wikipedia.org/wiki/File:Motherwell_FC_crest.svg) |
| Rangers | `art/badges/sc/rangers.svg` | 15,301 B | [File:Rangers_FC.svg](https://en.wikipedia.org/wiki/File:Rangers_FC.svg) |
| St Mirren | `art/badges/sc/st-mirren.svg` | 23,509 B | [File:St Mirren FC crest.svg](https://en.wikipedia.org/wiki/File:St_Mirren_FC_crest.svg) |
| Scottish Premiership (league logo) | `art/badges/leagues/sc-league.svg` | 15,962 B | [File:Scottish Premiership logo.svg](https://en.wikipedia.org/wiki/File:Scottish_Premiership_logo.svg) |

## Primeira Liga (Liga Portugal) (PT) — 18 clubs + league logo, 1,272,157 B

Source for every badge: the club's current infobox crest on English Wikipedia (file page linked; original file URL in the manifest).

| Club | File | Size | Source |
|---|---|---|---|
| AVS | `art/badges/pt/avs.svg` | 4,991 B | [File:AVS Futebol SAD logo.svg](https://en.wikipedia.org/wiki/File:AVS_Futebol_SAD_logo.svg) |
| Alverca | `art/badges/pt/alverca.svg` | 18,808 B | [File:F.C. Alverca logo.svg](https://en.wikipedia.org/wiki/File:F.C._Alverca_logo.svg) |
| Arouca | `art/badges/pt/arouca.svg` | 68,784 B | [File:F.C. Arouca logo.svg](https://en.wikipedia.org/wiki/File:F.C._Arouca_logo.svg) |
| Benfica | `art/badges/pt/benfica.svg` | 71,504 B | [File:SL Benfica logo.svg](https://en.wikipedia.org/wiki/File:SL_Benfica_logo.svg) |
| Casa Pia | `art/badges/pt/casa-pia.svg` | 6,003 B | [File:Casa Pia A.C. logo.svg](https://en.wikipedia.org/wiki/File:Casa_Pia_A.C._logo.svg) |
| Estoril | `art/badges/pt/estoril.svg` | 3,619 B | [File:GD Estoril Praia logo.svg](https://en.wikipedia.org/wiki/File:GD_Estoril_Praia_logo.svg) |
| Estrela da Amadora | `art/badges/pt/estrela-da-amadora.svg` | 14,625 B | [File:Símbolo CFEA.svg](https://en.wikipedia.org/wiki/File:S%C3%ADmbolo_CFEA.svg) |
| Famalicão | `art/badges/pt/famalicao.svg` | 126,776 B | [File:F.C. Famalicão logo.svg](https://en.wikipedia.org/wiki/File:F.C._Famalic%C3%A3o_logo.svg) |
| Gil Vicente | `art/badges/pt/gil-vicente.svg` | 134,162 B | [File:Gil_Vicente_F.C._logo.svg](https://en.wikipedia.org/wiki/File:Gil_Vicente_F.C._logo.svg) |
| Moreirense | `art/badges/pt/moreirense.svg` | 6,913 B | [File:Moreirense Futebol Clube logo.svg](https://en.wikipedia.org/wiki/File:Moreirense_Futebol_Clube_logo.svg) |
| Nacional | `art/badges/pt/nacional.svg` | 80,020 B | [File:C.D. Nacional logo.svg](https://en.wikipedia.org/wiki/File:C.D._Nacional_logo.svg) |
| Porto | `art/badges/pt/porto.svg` | 270,481 B | [File:FC Porto.svg](https://en.wikipedia.org/wiki/File:FC_Porto.svg) |
| Rio Ave | `art/badges/pt/rio-ave.svg` | 58,930 B | [File:Rio Ave FC logo.svg](https://en.wikipedia.org/wiki/File:Rio_Ave_FC_logo.svg) |
| Santa Clara | `art/badges/pt/santa-clara.svg` | 16,987 B | [File:C.D. Santa Clara logo.svg](https://en.wikipedia.org/wiki/File:C.D._Santa_Clara_logo.svg) |
| Sporting Braga | `art/badges/pt/sporting-braga.svg` | 267,947 B | [File:S.C. Braga logo.svg](https://en.wikipedia.org/wiki/File:S.C._Braga_logo.svg) |
| Sporting CP | `art/badges/pt/sporting-cp.svg` | 13,665 B | [File:Sporting Clube de Portugal logo (2026).svg](https://en.wikipedia.org/wiki/File:Sporting_Clube_de_Portugal_logo_%282026%29.svg) |
| Tondela | `art/badges/pt/tondela.svg` | 2,908 B | [File:C.D._Tondela_logo.svg](https://en.wikipedia.org/wiki/File:C.D._Tondela_logo.svg) |
| Vitória Guimarães | `art/badges/pt/vitoria-guimaraes.svg` | 98,058 B | [File:Vitória Guimarães.svg](https://en.wikipedia.org/wiki/File:Vit%C3%B3ria_Guimar%C3%A3es.svg) |
| Primeira Liga (league logo) | `art/badges/leagues/pt-league.svg` | 6,976 B | [File:Liga Portugal Betclic logo.svg](https://en.wikipedia.org/wiki/File:Liga_Portugal_Betclic_logo.svg) |

## Süper Lig (TR) — 18 clubs + league logo, 393,610 B

Source for every badge: the club's current infobox crest on English Wikipedia (file page linked; original file URL in the manifest).

| Club | File | Size | Source |
|---|---|---|---|
| Alanyaspor | `art/badges/tr/alanyaspor.svg` | 42,405 B | [File:Alanyaspor logo.svg](https://en.wikipedia.org/wiki/File:Alanyaspor_logo.svg) |
| Antalyaspor | `art/badges/tr/antalyaspor.svg` | 18,961 B | [File:Antalyaspor logo.svg](https://en.wikipedia.org/wiki/File:Antalyaspor_logo.svg) |
| Beşiktaş | `art/badges/tr/besiktas.svg` | 9,282 B | [File:BesiktasJK-Logo.svg](https://en.wikipedia.org/wiki/File:BesiktasJK-Logo.svg) |
| Eyüpspor | `art/badges/tr/eyupspor.svg` | 21,877 B | [File:Eyüpspor Logosu.png](https://en.wikipedia.org/wiki/File:Ey%C3%BCpspor_Logosu.png) |
| Fatih Karagümrük | `art/badges/tr/fatih-karagumruk.svg` | 21,205 B | [File:Fatih Karagümrük S.K..png](https://en.wikipedia.org/wiki/File:Fatih_Karag%C3%BCmr%C3%BCk_S.K..png) |
| Fenerbahçe | `art/badges/tr/fenerbahce.svg` | 33,355 B | [File:Fenerbahçe.svg](https://en.wikipedia.org/wiki/File:Fenerbah%C3%A7e.svg) |
| Galatasaray | `art/badges/tr/galatasaray.svg` | 4,600 B | [File:Galatasaray S.K. Logo 2026 5-stars.svg](https://en.wikipedia.org/wiki/File:Galatasaray_S.K._Logo_2026_5-stars.svg) |
| Gaziantep | `art/badges/tr/gaziantep.svg` | 13,158 B | [File:Gazişehir Gaziantep logo.svg](https://en.wikipedia.org/wiki/File:Gazi%C5%9Fehir_Gaziantep_logo.svg) |
| Gençlerbirliği | `art/badges/tr/genclerbirligi.svg` | 22,857 B | [File:Gençlerbirliği S.K. crest.svg](https://en.wikipedia.org/wiki/File:Gen%C3%A7lerbirli%C4%9Fi_S.K._crest.svg) |
| Göztepe | `art/badges/tr/goztepe.svg` | 13,654 B | [File:Göztepe_S.K._logo.svg](https://en.wikipedia.org/wiki/File:G%C3%B6ztepe_S.K._logo.svg) |
| Kasımpaşa | `art/badges/tr/kasmpasa.svg` | 15,785 B | [File:Kasimpasa logo.svg](https://en.wikipedia.org/wiki/File:Kasimpasa_logo.svg) |
| Kayserispor | `art/badges/tr/kayserispor.svg` | 25,660 B | [File:Kayserispor logo.svg](https://en.wikipedia.org/wiki/File:Kayserispor_logo.svg) |
| Kocaelispor | `art/badges/tr/kocaelispor.svg` | 27,147 B | [File:Kocaelispor_logo.svg](https://en.wikipedia.org/wiki/File:Kocaelispor_logo.svg) |
| Konyaspor | `art/badges/tr/konyaspor.svg` | 24,588 B | [File:Konyaspor logo.svg](https://en.wikipedia.org/wiki/File:Konyaspor_logo.svg) |
| Samsunspor | `art/badges/tr/samsunspor.svg` | 15,901 B | [File:Samsunspor crest.svg](https://en.wikipedia.org/wiki/File:Samsunspor_crest.svg) |
| Trabzonspor | `art/badges/tr/trabzonspor.svg` | 3,353 B | [File:Trabzonspor Amblem.svg](https://en.wikipedia.org/wiki/File:Trabzonspor_Amblem.svg) |
| Çaykur Rizespor | `art/badges/tr/caykur-rizespor.svg` | 18,949 B | [File:Çaykur_Rizespor_logo.svg](https://en.wikipedia.org/wiki/File:%C3%87aykur_Rizespor_logo.svg) |
| İstanbul Başakşehir | `art/badges/tr/istanbul-basaksehir.svg` | 50,758 B | [File:İstanbul Başakşehir logo.svg](https://en.wikipedia.org/wiki/File:%C4%B0stanbul_Ba%C5%9Fak%C5%9Fehir_logo.svg) |
| Süper Lig (league logo) | `art/badges/leagues/tr-league.svg` | 10,115 B | [File:Turkish Süper Lig logo (2024).svg](https://en.wikipedia.org/wiki/File:Turkish_S%C3%BCper_Lig_logo_%282024%29.svg) |

## Gaps, honestly

- Historic/era badges not included (current crests only) - drop-in later with same schema.
- Clubs outside the current top-flight/Championship line-ups (e.g. relegated or historic dataset clubs) have no badge yet; lookup returns undefined so UI should fall back to the existing generated badge.
- Coventry City (258,656 B), Porto (270,481 B) and Sporting Braga (267,947 B) are large traced SVGs (gzip ~131/43/74 KB); lazy-load only when on screen, never in a pack preload.
- Club line-ups are the 2025/26 current clubs; a few Wikipedia infoboxes already show a 2026 crest (Sheffield Wednesday, Stoke City, Hibernian, Sporting CP, Galatasaray) — that current crest is what's included.

## Rights note (not a blocker)

Club/league badges and logos are **trademarks** (and copyright works) of the clubs/leagues. That is fine for Mason's personal, non-commercial game, as he directed. It **would gate any future commercial or paid-DLC release** — badges/logos would need replacing/licensing then. That is a Mason decision at that point, not a blocker now. A source URL is recorded per asset in the manifest for that audit.

## Placement asks for Gamer

1. **League wheel / pack cards:** league logo (`leagueLogo(code)`) on the CH/NL/SC/PT/TR faces, club badges as wheel-segment chips / pack-card row for the selected league only.
2. **Club cards + duel setup:** badge beside the club name via `midBadgeForClubName(name)`; fall back to the existing generated badge when it returns undefined (historic/relegated clubs).
3. **Long Haul / manager header:** current club's badge in the header for Championship careers (and any future NL/SC/PT/TR career).
4. **Credits / Data Lab:** surface `sourcePage` per asset from `club-badges-mid.json`.

## Verification

- 95/95 assets downloaded from the linked source files, optimised and re-parsed as valid SVG/XML; manifest byte counts match files on disk; no scripts/external refs.
- Wrapper is unimported until Gamer wires placement, so gameplay/build output is unchanged; typecheck/build run in the PR (see PR body).

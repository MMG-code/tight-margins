# Real badges — batch B: La Liga, Bundesliga, Serie A, Ligue 1

Mason, 2026-12-21: imagery swarm, biggest league down to smallest, as much
as possible. Tight Margins is **not for sale** (personal play), real badges
approved; sources recorded per asset; commercial rights are a gate in docs
only. This is the data/content side (Muse lane); placement/styling is
Gamer's design lane. New files only — no engine, UI or existing data files
touched, so it cannot clash with open PRs or the parallel PL/Leeds badge
pack (`club-badges.json`) and league stadium imagery (`league-imagery.json`).
Fold the manifests together when wiring.

## What's here

- `client/public/art/badges/{es,de,it,fr}/*.svg` — **98 club badges**
  (every current 2025/26 club in the four leagues, plus recently relegated /
  recent top-flight clubs) and **4 league logos** = 102 assets, 2,106,977 B
  total on disk. SVG so they stay crisp from wheel-chip to header size and
  are text files (pushable through the GitHub connector; binary WebP is not).
- `client/src/data/club-badges-top-leagues.json` — manifest: club, league,
  file, era, **source URL per asset**, original/optimised bytes, rights.
- `client/src/data/club-badges-top-leagues.ts` — typed wrapper:
  `badgesForLeague`, `currentBadgesForLeague`, `leagueLogo`,
  `topLeagueBadge(league, slug)`, `badgeForTopLeagueClub(name)` (accent-
  insensitive, aliases for dataset names like "Bayern", "PSG", "Inter Milan"),
  `badgeUrl(path)`.

**Lazy per pack:** assets sit in `public/`, referenced by URL, never bundled.
Load only the visible league's badges (`loading="lazy"`, `decoding="async"`);
never preload all 102. Per-pack weight: es 815,655 B, de 204,830 B,
it 616,538 B, fr 469,954 B — and SVG text gzips hard on GitHub Pages.

**Optimisation:** comments/metadata/editor attributes stripped, path
coordinates rounded (0.1 / 0.01 by viewBox scale), all 102 re-parsed as
valid XML, no scripts or external references. Five source SVGs were too
heavy as vectors (Real Betis 6.5 MB embedded raster, Sevilla 2.7 MB /
7,349 paths, Getafe, Las Palmas, Nice): those are rendered at ~500 px via
the Wikipedia thumbnail and embedded as WebP q86 in an SVG wrapper, noted
per entry in the manifest (`optimisation` + `thumbUrl`).

**Source for every badge:** the club's/league's current infobox crest on
English Wikipedia (file page linked below; original file URL in manifest).

**Contrast notes for Gamer:** Juventus is the current black variant and
Napoli the white-and-azure variant (both as on Wikipedia) — choose card
surface or a CSS filter accordingly; opposite variants exist on Wikipedia
if a swap is wanted. League logos are current sponsored branding
(LaLiga EA Sports, Serie A Enilive, Ligue 1 McDonald's) as per infobox.

## Rights note (not a blocker)

Club and league badges/logos are **trademarks** (and copyright works). Fine
for Mason's personal, non-commercial game, as he directed. They **would
gate any future commercial or paid-DLC release** — badges would need
replacing/licensing then. That is a Mason decision at that point, not a
blocker now.

## Gaps

- None for current 2025/26 clubs: 20/20 La Liga, 18/18 Bundesliga,
  20/20 Serie A, 18/18 Ligue 1, plus league logos 4/4.
- Historic badge eras (e.g. old crests per decade) not included — current
  crest only, same as the PL pack; eras can drop into the manifest later.
- Second-tier-only clubs beyond the recent set (e.g. Segunda/2. Bundesliga/
  Serie B/Ligue 2 regulars) are the next batches down the swarm.

## Verification

- 102/102 assets downloaded from the linked source files, optimised,
  re-parsed as valid SVG/XML; manifest byte counts match files on disk.
- Wrapper is unimported until Gamer wires placement, so gameplay/build
  output is unchanged; run `npm run typecheck && npm run build` as the
  merge gate (standalone `tsc --strict` check on the wrapper in PR body).

### La Liga (`es`) — 26 clubs (20 current 2025/26 + 6 recent) + league logo, 815,655 B

| Club | File | Size | Era | Source |
|---|---|---|---|---|
| Real Madrid | `art/badges/es/real-madrid.svg` | 33,477 B | current | [File:Real Madrid CF.svg](https://en.wikipedia.org/wiki/File:Real_Madrid_CF.svg) |
| Barcelona | `art/badges/es/barcelona.svg` | 10,925 B | current | [File:FC Barcelona (crest).svg](https://en.wikipedia.org/wiki/File:FC_Barcelona_%28crest%29.svg) |
| Atlético Madrid | `art/badges/es/atletico-madrid.svg` | 5,214 B | current | [File:Atletico Madrid Logo 2024.svg](https://en.wikipedia.org/wiki/File:Atletico_Madrid_Logo_2024.svg) |
| Athletic Bilbao | `art/badges/es/athletic-bilbao.svg` | 22,914 B | current | [File:Club Athletic Bilbao logo.svg](https://en.wikipedia.org/wiki/File:Club_Athletic_Bilbao_logo.svg) |
| Villarreal | `art/badges/es/villarreal.svg` | 18,983 B | current | [File:Villarreal CF logo-en.svg](https://en.wikipedia.org/wiki/File:Villarreal_CF_logo-en.svg) |
| Real Betis | `art/badges/es/real-betis.svg` | 56,929 B | current | [File:Real Betis 2022 logo.svg](https://en.wikipedia.org/wiki/File:Real_Betis_2022_logo.svg) |
| Celta Vigo | `art/badges/es/celta-vigo.svg` | 20,714 B | current | [File:RC Celta de Vigo logo.svg](https://en.wikipedia.org/wiki/File:RC_Celta_de_Vigo_logo.svg) |
| Rayo Vallecano | `art/badges/es/rayo-vallecano.svg` | 29,987 B | current | [File:Rayo Vallecano logo.svg](https://en.wikipedia.org/wiki/File:Rayo_Vallecano_logo.svg) |
| Osasuna | `art/badges/es/osasuna.svg` | 9,023 B | current | [File:CA Osasuna 2024 crest.svg](https://en.wikipedia.org/wiki/File:CA_Osasuna_2024_crest.svg) |
| Mallorca | `art/badges/es/mallorca.svg` | 77,831 B | current | [File:Rcd mallorca.svg](https://en.wikipedia.org/wiki/File:Rcd_mallorca.svg) |
| Real Sociedad | `art/badges/es/real-sociedad.svg` | 27,209 B | current | [File:Real Sociedad logo.svg](https://en.wikipedia.org/wiki/File:Real_Sociedad_logo.svg) |
| Valencia | `art/badges/es/valencia.svg` | 6,982 B | current | [File:Valenciacf.svg](https://en.wikipedia.org/wiki/File:Valenciacf.svg) |
| Getafe | `art/badges/es/getafe.svg` | 60,097 B | current | [File:Getafe logo.svg](https://en.wikipedia.org/wiki/File:Getafe_logo.svg) |
| Espanyol | `art/badges/es/espanyol.svg` | 12,165 B | current | [File:RCD Espanyol crest.svg](https://en.wikipedia.org/wiki/File:RCD_Espanyol_crest.svg) |
| Alavés | `art/badges/es/alaves.svg` | 9,162 B | current | [File:Deportivo Alaves logo (2020).svg](https://en.wikipedia.org/wiki/File:Deportivo_Alaves_logo_%282020%29.svg) |
| Girona | `art/badges/es/girona.svg` | 19,616 B | current | [File:Girona FC Logo.svg](https://en.wikipedia.org/wiki/File:Girona_FC_Logo.svg) |
| Sevilla | `art/badges/es/sevilla.svg` | 52,713 B | current | [File:Sevilla_FC_logo.svg](https://en.wikipedia.org/wiki/File:Sevilla_FC_logo.svg) |
| Elche | `art/badges/es/elche.svg` | 23,364 B | current | [File:Elche CF logo.svg](https://en.wikipedia.org/wiki/File:Elche_CF_logo.svg) |
| Levante | `art/badges/es/levante.svg` | 8,778 B | current | [File:Levante Unión Deportiva, S.A.D. logo.svg](https://en.wikipedia.org/wiki/File:Levante_Uni%C3%B3n_Deportiva%2C_S.A.D._logo.svg) |
| Real Oviedo | `art/badges/es/real-oviedo.svg` | 10,196 B | current | [File:Real Oviedo logo.svg](https://en.wikipedia.org/wiki/File:Real_Oviedo_logo.svg) |
| Leganés | `art/badges/es/leganes.svg` | 50,174 B | recent | [File:Club Deportivo Leganés logo.svg](https://en.wikipedia.org/wiki/File:Club_Deportivo_Legan%C3%A9s_logo.svg) |
| Las Palmas | `art/badges/es/las-palmas.svg` | 51,625 B | recent | [File:UD Las Palmas logo.svg](https://en.wikipedia.org/wiki/File:UD_Las_Palmas_logo.svg) |
| Valladolid | `art/badges/es/valladolid.svg` | 89,669 B | recent | [File:Real Valladolid CF crest.svg](https://en.wikipedia.org/wiki/File:Real_Valladolid_CF_crest.svg) |
| Cádiz | `art/badges/es/cadiz.svg` | 90,831 B | recent | [File:Cádiz CF logo.svg](https://en.wikipedia.org/wiki/File:C%C3%A1diz_CF_logo.svg) |
| Almería | `art/badges/es/almeria.svg` | 10,557 B | recent | [File:UD Almeria logo.svg](https://en.wikipedia.org/wiki/File:UD_Almeria_logo.svg) |
| Granada | `art/badges/es/granada.svg` | 2,870 B | recent | [File:Logo of Granada Club de Fútbol.svg](https://en.wikipedia.org/wiki/File:Logo_of_Granada_Club_de_F%C3%BAtbol.svg) |
| La Liga | `art/badges/es/la-liga-league.svg` | 3,650 B | league logo | [File:LaLiga EA Sports 2023 Vertical Logo.svg](https://en.wikipedia.org/wiki/File:LaLiga_EA_Sports_2023_Vertical_Logo.svg) |

### Bundesliga (`de`) — 23 clubs (18 current 2025/26 + 5 recent) + league logo, 204,830 B

| Club | File | Size | Era | Source |
|---|---|---|---|---|
| Bayern Munich | `art/badges/de/bayern-munich.svg` | 5,686 B | current | [File:FC Bayern München logo (2024).svg](https://en.wikipedia.org/wiki/File:FC_Bayern_M%C3%BCnchen_logo_%282024%29.svg) |
| Borussia Dortmund | `art/badges/de/borussia-dortmund.svg` | 2,890 B | current | [File:Borussia Dortmund logo.svg](https://en.wikipedia.org/wiki/File:Borussia_Dortmund_logo.svg) |
| RB Leipzig | `art/badges/de/rb-leipzig.svg` | 15,734 B | current | [File:RB Leipzig 2014 logo.svg](https://en.wikipedia.org/wiki/File:RB_Leipzig_2014_logo.svg) |
| Bayer Leverkusen | `art/badges/de/bayer-leverkusen.svg` | 25,900 B | current | [File:Bayer 04 Leverkusen logo.svg](https://en.wikipedia.org/wiki/File:Bayer_04_Leverkusen_logo.svg) |
| VfB Stuttgart | `art/badges/de/vfb-stuttgart.svg` | 6,126 B | current | [File:VfB Stuttgart 1893 Logo.svg](https://en.wikipedia.org/wiki/File:VfB_Stuttgart_1893_Logo.svg) |
| Eintracht Frankfurt | `art/badges/de/eintracht-frankfurt.svg` | 4,719 B | current | [File:Eintracht Frankfurt crest.svg](https://en.wikipedia.org/wiki/File:Eintracht_Frankfurt_crest.svg) |
| SC Freiburg | `art/badges/de/sc-freiburg.svg` | 8,314 B | current | [File:SC Freiburg logo.svg](https://en.wikipedia.org/wiki/File:SC_Freiburg_logo.svg) |
| Mainz 05 | `art/badges/de/mainz-05.svg` | 2,248 B | current | [File:1. FSV Mainz 05 logo.svg](https://en.wikipedia.org/wiki/File:1._FSV_Mainz_05_logo.svg) |
| VfL Wolfsburg | `art/badges/de/vfl-wolfsburg.svg` | 1,283 B | current | [File:VfL Wolfsburg logo 2026.svg](https://en.wikipedia.org/wiki/File:VfL_Wolfsburg_logo_2026.svg) |
| Borussia Mönchengladbach | `art/badges/de/borussia-monchengladbach.svg` | 1,242 B | current | [File:Borussia Mönchengladbach logo.svg](https://en.wikipedia.org/wiki/File:Borussia_M%C3%B6nchengladbach_logo.svg) |
| Werder Bremen | `art/badges/de/werder-bremen.svg` | 1,164 B | current | [File:SV-Werder-Bremen-Logo.svg](https://en.wikipedia.org/wiki/File:SV-Werder-Bremen-Logo.svg) |
| FC Augsburg | `art/badges/de/fc-augsburg.svg` | 29,079 B | current | [File:FC Augsburg logo.svg](https://en.wikipedia.org/wiki/File:FC_Augsburg_logo.svg) |
| TSG Hoffenheim | `art/badges/de/tsg-hoffenheim.svg` | 5,972 B | current | [File:Logo TSG Hoffenheim.svg](https://en.wikipedia.org/wiki/File:Logo_TSG_Hoffenheim.svg) |
| Union Berlin | `art/badges/de/union-berlin.svg` | 10,073 B | current | [File:1. FC Union Berlin Logo.svg](https://en.wikipedia.org/wiki/File:1._FC_Union_Berlin_Logo.svg) |
| St. Pauli | `art/badges/de/st-pauli.svg` | 12,230 B | current | [File:FC St. Pauli logo (2018).svg](https://en.wikipedia.org/wiki/File:FC_St._Pauli_logo_%282018%29.svg) |
| Hamburger SV | `art/badges/de/hamburger-sv.svg` | 691 B | current | [File:HSV-Logo.svg](https://en.wikipedia.org/wiki/File:HSV-Logo.svg) |
| 1. FC Köln | `art/badges/de/1-fc-koln.svg` | 15,222 B | current | [File:Wappen 1 FC Koeln.svg](https://en.wikipedia.org/wiki/File:Wappen_1_FC_Koeln.svg) |
| 1. FC Heidenheim | `art/badges/de/1-fc-heidenheim.svg` | 8,463 B | current | [File:1. FC Heidenheim 1846.svg](https://en.wikipedia.org/wiki/File:1._FC_Heidenheim_1846.svg) |
| VfL Bochum | `art/badges/de/vfl-bochum.svg` | 7,008 B | recent | [File:VfL Bochum logo.svg](https://en.wikipedia.org/wiki/File:VfL_Bochum_logo.svg) |
| Holstein Kiel | `art/badges/de/holstein-kiel.svg` | 11,771 B | recent | [File:Holstein Kiel Logo.svg](https://en.wikipedia.org/wiki/File:Holstein_Kiel_Logo.svg) |
| Darmstadt 98 | `art/badges/de/darmstadt-98.svg` | 11,818 B | recent | [File:SV Darmstadt 98 logo.svg](https://en.wikipedia.org/wiki/File:SV_Darmstadt_98_logo.svg) |
| Schalke 04 | `art/badges/de/schalke-04.svg` | 2,849 B | recent | [File:FC Schalke 04 Logo.svg](https://en.wikipedia.org/wiki/File:FC_Schalke_04_Logo.svg) |
| Hertha BSC | `art/badges/de/hertha-bsc.svg` | 10,333 B | recent | [File:Hertha BSC Logo 2012.svg](https://en.wikipedia.org/wiki/File:Hertha_BSC_Logo_2012.svg) |
| Bundesliga | `art/badges/de/bundesliga-league.svg` | 4,015 B | league logo | [File:Bundesliga logo (2017).svg](https://en.wikipedia.org/wiki/File:Bundesliga_logo_%282017%29.svg) |

### Serie A (`it`) — 26 clubs (20 current 2025/26 + 6 recent) + league logo, 616,538 B

| Club | File | Size | Era | Source |
|---|---|---|---|---|
| Napoli | `art/badges/it/napoli.svg` | 4,290 B | current | [File:SSC Napoli 2025 (white and azure).svg](https://en.wikipedia.org/wiki/File:SSC_Napoli_2025_%28white_and_azure%29.svg) |
| Inter | `art/badges/it/inter.svg` | 1,024 B | current | [File:FC Internazionale Milano 2021.svg](https://en.wikipedia.org/wiki/File:FC_Internazionale_Milano_2021.svg) |
| Atalanta | `art/badges/it/atalanta.svg` | 11,251 B | current | [File:Atalanta BC new logo.svg](https://en.wikipedia.org/wiki/File:Atalanta_BC_new_logo.svg) |
| Juventus | `art/badges/it/juventus.svg` | 362 B | current | [File:Juventus FC - logo black (Italy, 2020).svg](https://en.wikipedia.org/wiki/File:Juventus_FC_-_logo_black_%28Italy%2C_2020%29.svg) |
| Roma | `art/badges/it/roma.svg` | 32,681 B | current | [File:AS Roma logo (2017).svg](https://en.wikipedia.org/wiki/File:AS_Roma_logo_%282017%29.svg) |
| Fiorentina | `art/badges/it/fiorentina.svg` | 1,441 B | current | [File:Logo ACF Fiorentina.svg](https://en.wikipedia.org/wiki/File:Logo_ACF_Fiorentina.svg) |
| Lazio | `art/badges/it/lazio.svg` | 129,710 B | current | [File:S.S. Lazio badge.svg](https://en.wikipedia.org/wiki/File:S.S._Lazio_badge.svg) |
| AC Milan | `art/badges/it/ac-milan.svg` | 8,351 B | current | [File:Logo of AC Milan.svg](https://en.wikipedia.org/wiki/File:Logo_of_AC_Milan.svg) |
| Bologna | `art/badges/it/bologna.svg` | 35,519 B | current | [File:Bologna F.C. 1909 logo.svg](https://en.wikipedia.org/wiki/File:Bologna_F.C._1909_logo.svg) |
| Como | `art/badges/it/como.svg` | 7,271 B | current | [File:Calcio Como - logo (Italy, 2019-).svg](https://en.wikipedia.org/wiki/File:Calcio_Como_-_logo_%28Italy%2C_2019-%29.svg) |
| Torino | `art/badges/it/torino.svg` | 11,608 B | current | [File:Torino FC Logo.svg](https://en.wikipedia.org/wiki/File:Torino_FC_Logo.svg) |
| Udinese | `art/badges/it/udinese.svg` | 91,121 B | current | [File:Udinese Calcio logo.svg](https://en.wikipedia.org/wiki/File:Udinese_Calcio_logo.svg) |
| Genoa | `art/badges/it/genoa.svg` | 4,552 B | current | [File:Genoa CFC crest.svg](https://en.wikipedia.org/wiki/File:Genoa_CFC_crest.svg) |
| Hellas Verona | `art/badges/it/hellas-verona.svg` | 13,617 B | current | [File:Hellas Verona FC logo (2020).svg](https://en.wikipedia.org/wiki/File:Hellas_Verona_FC_logo_%282020%29.svg) |
| Cagliari | `art/badges/it/cagliari.svg` | 14,295 B | current | [File:Cagliari Calcio 1920.svg](https://en.wikipedia.org/wiki/File:Cagliari_Calcio_1920.svg) |
| Parma | `art/badges/it/parma.svg` | 8,230 B | current | [File:Logo Parma Calcio 1913 (adozione 2016).svg](https://en.wikipedia.org/wiki/File:Logo_Parma_Calcio_1913_%28adozione_2016%29.svg) |
| Lecce | `art/badges/it/lecce.svg` | 42,057 B | current | [File:US Lecce crest.svg](https://en.wikipedia.org/wiki/File:US_Lecce_crest.svg) |
| Sassuolo | `art/badges/it/sassuolo.svg` | 9,286 B | current | [File:US Sassuolo Calcio logo.svg](https://en.wikipedia.org/wiki/File:US_Sassuolo_Calcio_logo.svg) |
| Pisa | `art/badges/it/pisa.svg` | 14,109 B | current | [File:Pisa SC crest.svg](https://en.wikipedia.org/wiki/File:Pisa_SC_crest.svg) |
| Cremonese | `art/badges/it/cremonese.svg` | 6,040 B | current | [File:US Cremonese logo.svg](https://en.wikipedia.org/wiki/File:US_Cremonese_logo.svg) |
| Empoli | `art/badges/it/empoli.svg` | 23,598 B | recent | [File:Empoli FC crest.svg](https://en.wikipedia.org/wiki/File:Empoli_FC_crest.svg) |
| Venezia | `art/badges/it/venezia.svg` | 1,576 B | recent | [File:Venezia FC crest.svg](https://en.wikipedia.org/wiki/File:Venezia_FC_crest.svg) |
| Monza | `art/badges/it/monza.svg` | 13,334 B | recent | [File:AC Monza logo (2021).svg](https://en.wikipedia.org/wiki/File:AC_Monza_logo_%282021%29.svg) |
| Frosinone | `art/badges/it/frosinone.svg` | 110,320 B | recent | [File:Frosinone_Calcio_logo.svg](https://en.wikipedia.org/wiki/File:Frosinone_Calcio_logo.svg) |
| Salernitana | `art/badges/it/salernitana.svg` | 5,103 B | recent | [File:US Salernitana 1919 logo.svg](https://en.wikipedia.org/wiki/File:US_Salernitana_1919_logo.svg) |
| Sampdoria | `art/badges/it/sampdoria.svg` | 3,577 B | recent | [File:U.C._Sampdoria_logo.svg](https://en.wikipedia.org/wiki/File:U.C._Sampdoria_logo.svg) |
| Serie A | `art/badges/it/serie-a-league.svg` | 12,215 B | league logo | [File:Serie A ENILIVE logo.svg](https://en.wikipedia.org/wiki/File:Serie_A_ENILIVE_logo.svg) |

### Ligue 1 (`fr`) — 23 clubs (18 current 2025/26 + 5 recent) + league logo, 469,954 B

| Club | File | Size | Era | Source |
|---|---|---|---|---|
| Paris Saint-Germain | `art/badges/fr/paris-saint-germain.svg` | 7,992 B | current | [File:Paris Saint-Germain F.C..svg](https://en.wikipedia.org/wiki/File:Paris_Saint-Germain_F.C..svg) |
| Marseille | `art/badges/fr/marseille.svg` | 3,985 B | current | [File:Olympique de Marseille 2026 logo.svg](https://en.wikipedia.org/wiki/File:Olympique_de_Marseille_2026_logo.svg) |
| Monaco | `art/badges/fr/monaco.svg` | 13,222 B | current | [File:LogoASMonacoFC2021.svg](https://en.wikipedia.org/wiki/File:LogoASMonacoFC2021.svg) |
| Nice | `art/badges/fr/nice.svg` | 72,049 B | current | [File:OGC Nice logo.svg](https://en.wikipedia.org/wiki/File:OGC_Nice_logo.svg) |
| Lille | `art/badges/fr/lille.svg` | 5,988 B | current | [File:Lille OSC 2018 logo.svg](https://en.wikipedia.org/wiki/File:Lille_OSC_2018_logo.svg) |
| Lyon | `art/badges/fr/lyon.svg` | 6,762 B | current | [File:Olympique Lyonnais logo.svg](https://en.wikipedia.org/wiki/File:Olympique_Lyonnais_logo.svg) |
| Strasbourg | `art/badges/fr/strasbourg.svg` | 17,205 B | current | [File:Racing Club de Strasbourg logo.svg](https://en.wikipedia.org/wiki/File:Racing_Club_de_Strasbourg_logo.svg) |
| Lens | `art/badges/fr/lens.svg` | 28,217 B | current | [File:RC Lens logo.svg](https://en.wikipedia.org/wiki/File:RC_Lens_logo.svg) |
| Brest | `art/badges/fr/brest.svg` | 44,811 B | current | [File:Stade Brestois 29 logo.svg](https://en.wikipedia.org/wiki/File:Stade_Brestois_29_logo.svg) |
| Toulouse | `art/badges/fr/toulouse.svg` | 33,545 B | current | [File:Toulouse FC 2018 logo.svg](https://en.wikipedia.org/wiki/File:Toulouse_FC_2018_logo.svg) |
| Auxerre | `art/badges/fr/auxerre.svg` | 5,719 B | current | [File:AJAuxerreLogo.svg](https://en.wikipedia.org/wiki/File:AJAuxerreLogo.svg) |
| Rennes | `art/badges/fr/rennes.svg` | 12,221 B | current | [File:Stade Rennais FC.svg](https://en.wikipedia.org/wiki/File:Stade_Rennais_FC.svg) |
| Nantes | `art/badges/fr/nantes.svg` | 8,408 B | current | [File:Logo FC Nantes (avec fond) - 2019.svg](https://en.wikipedia.org/wiki/File:Logo_FC_Nantes_%28avec_fond%29_-_2019.svg) |
| Angers | `art/badges/fr/angers.svg` | 6,512 B | current | [File:Angers Sporting Club de l'Ouest logo.svg](https://en.wikipedia.org/wiki/File:Angers_Sporting_Club_de_l%27Ouest_logo.svg) |
| Le Havre | `art/badges/fr/le-havre.svg` | 6,019 B | current | [File:Le Havre AC logo.svg](https://en.wikipedia.org/wiki/File:Le_Havre_AC_logo.svg) |
| Lorient | `art/badges/fr/lorient.svg` | 80,942 B | current | [File:FC Lorient logo.svg](https://en.wikipedia.org/wiki/File:FC_Lorient_logo.svg) |
| Paris FC | `art/badges/fr/paris-fc.svg` | 9,036 B | current | [File:Paris Football Club logo (2024).svg](https://en.wikipedia.org/wiki/File:Paris_Football_Club_logo_%282024%29.svg) |
| Metz | `art/badges/fr/metz.svg` | 1,283 B | current | [File:FC Metz 2021 Logo.svg](https://en.wikipedia.org/wiki/File:FC_Metz_2021_Logo.svg) |
| Reims | `art/badges/fr/reims.svg` | 11,053 B | recent | [File:Stade de Reims logo.svg](https://en.wikipedia.org/wiki/File:Stade_de_Reims_logo.svg) |
| Saint-Étienne | `art/badges/fr/saint-etienne.svg` | 8,541 B | recent | [File:AS Saint-Étienne logo.svg](https://en.wikipedia.org/wiki/File:AS_Saint-%C3%89tienne_logo.svg) |
| Montpellier | `art/badges/fr/montpellier.svg` | 25,462 B | recent | [File:Montpellier HSC logo.svg](https://en.wikipedia.org/wiki/File:Montpellier_HSC_logo.svg) |
| Clermont | `art/badges/fr/clermont.svg` | 16,342 B | recent | [File:Clermont Foot logo.svg](https://en.wikipedia.org/wiki/File:Clermont_Foot_logo.svg) |
| Bordeaux | `art/badges/fr/bordeaux.svg` | 41,420 B | recent | [File:FC Girondins de Bordeaux logo.svg](https://en.wikipedia.org/wiki/File:FC_Girondins_de_Bordeaux_logo.svg) |
| Ligue 1 | `art/badges/fr/ligue-1-league.svg` | 3,220 B | league logo | [File:Logo Ligue 1 McDonald's 2024.svg](https://en.wikipedia.org/wiki/File:Logo_Ligue_1_McDonald%27s_2024.svg) |
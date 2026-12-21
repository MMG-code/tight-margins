# Real badges + Leeds imagery

Mason, 2026-12-21: Tight Margins is **not for sale**, just for him to play
when bored, and he wants it to look nice — **real badges and imagery,
especially Premier League, very especially Leeds United.** This pack is the
data/content side (Muse lane); placement and styling are Gamer's design lane.
No existing UI files are touched, so it cannot clash with open PRs.

## What's here

- `client/public/art/badges/pl/*.svg` — current badges for all **20 Premier
  League clubs (2025/26)**, Leeds United included. SVG so they stay crisp
  from wheel-chip size to a big Leeds header, and they are text files.
- `client/public/art/leeds/*.webp` — Elland Road / Leeds imagery (below).
- `client/src/data/club-badges.json` — manifest: club, badge file, era and a
  **source URL per asset**, plus bytes and rights notes.
- `client/src/data/club-badges.ts` — typed wrapper: `premierLeagueBadges`,
  `clubBadge(slug)`, `badgeForClubName(name)` (aliases for dataset names like
  "Man City", "Spurs", "Leeds"), `badgeUrl(path)`, `leedsBadge`,
  `ellandRoadHero`, `leedsPhotos`, `leedsHistoricBadges`.

**Lazy loading:** assets sit in `public/` and are referenced by URL, never
imported into a bundle. Only load the badges/photos on screen
(`loading="lazy"`, `decoding="async"`); never preload all 20. Total badge
weight is 1,181,682 B on disk, but most badges are 4–50 KB and SVG text gzips
hard on GitHub Pages (Liverpool is the outlier at ~562 KB / ~81 KB gzipped;
Newcastle ~136 KB / ~43 KB gzipped — both only fetched when that club shows).

**Optimisation:** SVG metadata/editor attributes/comments stripped,
unreferenced ids removed, path coordinates rounded to 0.1 (all 20 re-parsed
as valid XML after optimisation). Photos resized/cropped to 960×540
(landscape) or 540×720 (statues) and converted to WebP q78.

## Premier League badges (2025/26)

Source for every badge: the club's current infobox crest on English
Wikipedia (file page linked; original file URL is in the manifest).

| Club | File | Size | Source |
|---|---|---|---|
| Arsenal | `art/badges/pl/arsenal.svg` | 10,255 B | [File:Arsenal FC.svg](https://en.wikipedia.org/wiki/File:Arsenal_FC.svg) |
| Aston Villa | `art/badges/pl/aston-villa.svg` | 23,898 B | [File:Aston Villa FC new crest.svg](https://en.wikipedia.org/wiki/File:Aston_Villa_FC_new_crest.svg) |
| AFC Bournemouth | `art/badges/pl/bournemouth.svg` | 60,775 B | [File:AFC Bournemouth (2013).svg](https://en.wikipedia.org/wiki/File:AFC_Bournemouth_(2013).svg) |
| Brentford | `art/badges/pl/brentford.svg` | 19,304 B | [File:Brentford FC crest.svg](https://en.wikipedia.org/wiki/File:Brentford_FC_crest.svg) |
| Brighton & Hove Albion | `art/badges/pl/brighton.svg` | 9,057 B | [File:Brighton and Hove Albion FC crest.svg](https://en.wikipedia.org/wiki/File:Brighton_and_Hove_Albion_FC_crest.svg) |
| Burnley | `art/badges/pl/burnley.svg` | 26,263 B | [File:Burnley FC Logo.svg](https://en.wikipedia.org/wiki/File:Burnley_FC_Logo.svg) |
| Chelsea | `art/badges/pl/chelsea.svg` | 35,506 B | [File:Chelsea FC.svg](https://en.wikipedia.org/wiki/File:Chelsea_FC.svg) |
| Crystal Palace | `art/badges/pl/crystal-palace.svg` | 43,544 B | [File:Crystal Palace FC logo (2022).svg](https://en.wikipedia.org/wiki/File:Crystal_Palace_FC_logo_(2022).svg) |
| Everton | `art/badges/pl/everton.svg` | 47,396 B | [File:Everton FC logo.svg](https://en.wikipedia.org/wiki/File:Everton_FC_logo.svg) |
| Fulham | `art/badges/pl/fulham.svg` | 3,837 B | [File:Fulham FC.svg](https://en.wikipedia.org/wiki/File:Fulham_FC_(shield).svg) |
| Leeds United | `art/badges/pl/leeds-united.svg` | 14,475 B | [File:Leeds United F.C. logo.svg](https://en.wikipedia.org/wiki/File:Leeds_United_F.C._logo.svg) |
| Liverpool | `art/badges/pl/liverpool.svg` | 561,891 B | [File:Liverpool FC.svg](https://en.wikipedia.org/wiki/File:Liverpool_FC.svg) |
| Manchester City | `art/badges/pl/manchester-city.svg` | 17,916 B | [File:Manchester City FC badge.svg](https://en.wikipedia.org/wiki/File:Manchester_City_FC_badge.svg) |
| Manchester United | `art/badges/pl/manchester-united.svg` | 24,222 B | [File:Manchester United FC crest.svg](https://en.wikipedia.org/wiki/File:Manchester_United_FC_crest.svg) |
| Newcastle United | `art/badges/pl/newcastle-united.svg` | 135,950 B | [File:Newcastle United FC 2026 crest.svg](https://en.wikipedia.org/wiki/File:Newcastle_United_FC_2026_crest.svg) |
| Nottingham Forest | `art/badges/pl/nottingham-forest.svg` | 29,740 B | [File:Nottingham Forest F.C. logo.svg](https://en.wikipedia.org/wiki/File:Nottingham_Forest_F.C._logo.svg) |
| Sunderland | `art/badges/pl/sunderland.svg` | 95,727 B | [File:Logo Sunderland.svg](https://en.wikipedia.org/wiki/File:Logo_Sunderland.svg) |
| Tottenham Hotspur | `art/badges/pl/tottenham-hotspur.svg` | 8,698 B | [File:Tottenham Hotspur.svg](https://en.wikipedia.org/wiki/File:Tottenham_Hotspur.svg) |
| West Ham United | `art/badges/pl/west-ham-united.svg` | 12,616 B | [File:West Ham United FC logo.svg](https://en.wikipedia.org/wiki/File:West_Ham_United_FC_logo.svg) |
| Wolverhampton Wanderers | `art/badges/pl/wolves.svg` | 612 B | [File:Wolverhampton Wanderers FC crest.svg](https://en.wikipedia.org/wiki/File:Wolverhampton_Wanderers_FC_crest.svg) |

## Leeds United / Elland Road imagery

Leeds badge: `art/badges/pl/leeds-united.svg` (current shield, 1998–present).
Photos are Wikimedia Commons, CC-licensed — keep the attribution reachable
in-game (credits / Data Lab), as with the league imagery pack. Note
`art/leagues/ch.webp` in the separate `muse/league-imagery` pack is also
Elland Road; this pack does not duplicate that file.

| Subject | File | Dimensions | Size | Licence | Author | Source |
|---|---|---|---|---|---|---|
| Elland Road stadium | `art/leeds/elland-road.webp` | 960×540 | 167,972 B | CC BY-SA 3.0 de | Arne Müseler, cropped by Blackcat | [source](https://commons.wikimedia.org/wiki/File:Elland_Road_2023_cropped.jpg) |
| Elland Road East Stand | `art/leeds/east-stand.webp` | 960×540 | 57,712 B | CC BY-SA 4.0 | Mtaylor848 | [source](https://commons.wikimedia.org/wiki/File:East_Stand,_Elland_Road,_Leeds_(12th_July_2025).jpg) |
| Elland Road South Stand | `art/leeds/south-stand.webp` | 960×540 | 76,240 B | CC BY-SA 4.0 | Mtaylor848 | [source](https://commons.wikimedia.org/wiki/File:South_Stand,_Elland_Road,_Leeds_(12th_July_2025)_001.jpg) |
| Billy Bremner statue, Elland Road | `art/leeds/billy-bremner-statue.webp` | 540×720 | 58,454 B | CC BY-SA 4.0 | Mtaylor848 | [source](https://commons.wikimedia.org/wiki/File:Billy_Bremner_statue,_Elland_Road,_Leeds_(12th_July_2025)_002.jpg) |
| Don Revie statue, Elland Road | `art/leeds/don-revie-statue.webp` | 540×720 | 37,392 B | CC BY-SA 4.0 | Mtaylor848 | [source](https://commons.wikimedia.org/wiki/File:Don_Revie_statue,_Elland_Road,_Leeds_(12th_July_2025)_004.jpg) |

Leeds photo total: 397,770 B.

### Historic Leeds badges — gap, honestly

No clean standalone historic badge files were found on English Wikipedia or
Wikimedia Commons (searched 2026-12-21), so none are faked or redrawn. The
eras are recorded in the manifest (`leedsUnited.historicBadges`) so files
can drop in later with no schema change: city coat of arms 1934–1961,
perched owl 1964–1971, LUFC script 1971–1973, Smiley 1973–1980, peacock
1981–1984, Yorkshire rose & ball 1984–1998, shield 1998–present.
History sources are linked in the manifest.

## Rights note (not a blocker)

Club badges/crests are **club trademarks** (and copyright works). That is
fine for Mason's personal, non-commercial game, as he directed. It **would
gate any future commercial or paid-DLC release** — badges would need
replacing/licensing then. That is a Mason decision at that point, not a
blocker now. Elland Road photos carry their CC licences above; attribution
must stay with them.

## Placement asks for Gamer

1. **League wheel / spinning picker:** PL face = Leeds badge over the
   Elland Road hero; PL club badges as wheel-segment chips / pack-card row.
2. **Club cards + duel setup:** badge beside the club name via
   `badgeForClubName(name)`; Leeds card gets the big treatment.
3. **Leeds section header:** `leedsBadge` large + `art/leeds/elland-road.webp`
   hero; Bremner/Revie statue photos for history/centenary flavour.
4. **Long Haul / manager takeover:** current club's badge in the header;
   a Leeds career gets the Elland Road header + East/South Stand shots.
5. **Credits / Data Lab:** surface `sourcePage` + `attribution` per asset
   from `club-badges.json`.

## Verification

- 20/20 PL badges downloaded from the linked source files, optimised and
  re-parsed as valid SVG/XML; manifest byte counts match files on disk.
- 5 Leeds photos converted to WebP; dimensions/bytes in the manifest.
- New files only — no engine, UI or existing data files touched.
- Full `npm run typecheck && npm run build` still to run as the merge gate
  (see PR body): the wrapper is unimported until Gamer wires placement, so
  gameplay/build output is unchanged either way.

# Premier League player imagery

Batch A of Mason's 21:33 imagery direction (biggest league first, player
imagery as far back as possible). Scope: Premier League players only.
Club badges and league/stadium imagery are separate batches — not touched here.

## What landed

- **1,377 players imaged** of 1,565 attempted (88%), 1992/93 onwards.
- Files: `client/public/art/players/pl/<slug>.webp` — WebP, max dimension
  256px, quality 72, ~6.8 KB average, **9.35 MB total**.
- Manifest: `client/src/data/pl-player-imagery.json` — slug → name, era,
  file, bytes, source page, Commons source file/URL, licence, licence URL,
  author; plus the full gaps list with reasons.
- Reproducible fetcher: `scripts/fetch_pl_player_imagery.py` (curated era
  lists in-file; re-runnable, keeps existing files, seeds licences from the
  previous manifest so a metadata outage cannot wipe attribution).

| Era (primary PL era) | Imaged | Gaps |
|---|---:|---:|
| 1992–1995 | 72 | 21 |
| 1995–2000 | 87 | 10 |
| 2000–2005 | 144 | 18 |
| 2005–2010 | 184 | 49 |
| 2010–2015 | 172 | 28 |
| 2015–2020 | 400 | 27 |
| 2020–2026 | 318 | 35 |

## Sources and licences

Wikimedia Commons only. Each image is the lead image of the player's
en.wikipedia article, accepted only when (a) the article's short description
identifies a footballer (wrong-person guard for generic names) and (b) the
file is hosted on Commons — en.wikipedia-local non-free files are skipped
and recorded as gaps. Licence/author/source URL per image are in the
manifest. Licence mix: CC BY-SA 4.0 (439), CC BY-SA 3.0 (260+18 AT),
CC BY 2.0 (186), CC0 (168), CC BY-SA 2.0 (120), CC BY 4.0 (76), CC BY 3.0
(70), public domain (26), other CC/GFDL/Attribution (15). Attribution must
be surfaced in-game (credits/Data Lab) and retained with the files;
CC BY-SA adaptations are share-alike.

**Commercial rights gate (docs only, per Mason):** the game is not for
sale yet and Mason has approved real imagery for the GitHub version. Before
any commercial/DLC release: re-check each licence, player image/likeness
rights, and incidental club/sponsor trademarks in photos. Nothing here
blocks current non-commercial use.

## Honest gaps and limits

- 188 attempted players have no usable Commons lead image — mostly
  1990s/2000s English squad players with no free photo (e.g. Gary
  Pallister, David Batty, Paul McGrath, Tony Yeboah, George Weah,
  Kevin Phillips, Nigel Martyn). Full list in the manifest `gaps`.
- 1990s stars are usually photographed much later in life (pundit/manager
  era) — that is what Commons holds; era-correct action shots are
  generally not freely licensed.
- Era is the player's primary/iconic PL era, assigned in the curated
  lists, not a full season-by-season mapping. Join to player data by
  slugified name; a few names need the manifest `name` field for exact
  matching (accents/apostrophes).
- Coverage is "notable players per era", broad but not every PL player
  ever; the fetcher lists are the place to extend.

## Wiring notes (for Gamer/Claude)

- Lazy-load per era/pack only: load `art/players/pl/<slug>.webp` for
  visible/selected players, never the whole 9.35 MB pack upfront.
- Manifest is data-only and additive; no existing files were modified,
  so it should not clash with open PRs. Suggested uses: player cards,
  Guess Who, Draft Cup/duel reveals, Leeds-by-year section (Leeds PL
  players 2020–23 included; pre-2020 Leeds imagery is a later batch).
- Fallback for gaps: initials/kit-colour placeholder (Gamer's design call).

# Team packs — select by club, then year

[Muse] 2026-12-22, for Mason: Leeds first, then the rest of the Premier
League teams over time, English first, so people can pick their own team
directly in the draft (Tight Margins duel / Draft Cup). Data only — the
Leeds league-choice UI wiring is a separate job; this generalises the
Leeds supplement shape so every club pack drops into the same surfaces.

## Model

A team pack is one JSON supplement per club, identical in shape to
`docs/data/leeds-supplement.json` (PR #39):

- `meta` — club, slug, pool club name, salimt team id, counts, sources,
  licences, known discrepancies, `coverageBySeason`.
- `bySeason[year] = {league, count, playerIds}` — season key is the start
  year (1995 = 1995/96), ids sorted by league apps desc: the select-year
  squad list.
- `players[id] = {name, nationality, dob, pos, subPos, inGamePool,
  seasons[year]}` — keyed by existing game ids wherever the player is in
  the pool; each season row is `{pos, apps, goals, assists, yellow, red,
  minutes, cleanSheets, valueM, source}`. League appearances only.
  `valueM` is £m on the game's value series (modelled pre-Oct-2004).
  **Null = not sourced, never invented.** Every row carries its `source`.

`docs/data/team-packs/manifest.json` lists built packs (Leeds is pack
zero) plus the ranked queue. Wiring suggestion, mirroring Leeds: copy a
supplement to `client/src/data/team-packs/` when its club goes live so it
lazy-loads as its own chunk; keep the docs copy as provenance. A generic
`teamPack(slug)` loader can replace the Leeds-specific module once the
second club is wired — do not build per-club modules.

Build/refresh: `python3 scripts/build_team_packs.py [slug ...]` (add a
`CLUBS` entry: slug, display name, pool club name, salimt team id).
Validate: `python3 scripts/team_packs_rig.py`.

## Coverage audit (existing pool, 2026-12-22)

`docs/data/team-packs/coverage.json` — every English club (PL/CH/L1/L2)
already in the game pool: **167 clubs** (alias `Nottm Forest` merged into
Nottingham Forest). Top of the table, ranked by player-seasons:

| # | Club | Players | Player-seasons | Seasons in pool |
|---|---|---:|---:|---|
| 1 | Arsenal | 203 | 756 | 1992–2025 |
| 2 | Chelsea | 243 | 746 | 1992–2025 |
| 3 | Man Utd | 183 | 732 | 1992–2025 |
| 4 | Aston Villa | 265 | 729 | 1992–2025 |
| 5 | Liverpool | 212 | 726 | 1992–2025 |
| 6 | Everton | 229 | 724 | 1992–2025 |
| 7 | Spurs | 241 | 722 | 1992–2025 |
| 8 | Leeds | 304 | 707 | 1992–2025 |
| 9 | Newcastle | 231 | 703 | 1993–2025 |
| 10 | Blackburn Rovers | 271 | 676 | 1992–2024 |
| 11 | West Ham | 272 | 670 | 1993–2025 |
| 12 | Southampton | 265 | 661 | 1992–2024 |
| 13 | Middlesbrough | 285 | 647 | 1992–2025 |
| 14 | Man City | 224 | 619 | 1992–2025 |
| 15 | Nottingham Forest | 308 | 611 | 1992–2025 |

Pool rows carry a minApps cut, so a club supplement is always bigger
than its pool count once fringe players are added back (below). Gaps to
know about: Man City has no Championship/League One rows in the pool
(PL only, 1992–2025 with missing seasons outside the top flight);
lower-league seasons start 2004/05 for most clubs; pre-2004 values are
modelled estimates.

## Built (traditional big six complete, Mason order 2026-12-22)

Leeds first, then the traditional big six, then the entire Premier
League, Serie A, Bundesliga, MLS, then the rest of the leagues — each
team selectable in all modes once wired.

| Club | Player-seasons | Players | Existing rows | salimt adds | salimt fills |
|---|---:|---:|---:|---:|---:|
| Manchester United | 873 | 228 | 679 | 194 | 112 |
| Arsenal | 844 | 222 | 689 | 155 | 86 |
| Liverpool | 824 | 251 | 660 | 164 | 75 |
| Chelsea | 841 | 283 | 677 | 164 | 89 |
| Tottenham Hotspur | 837 | 257 | 662 | 175 | 98 |
| Manchester City | 740 | 265 | 556 | 184 | 65 |

Man City 1996–99 squads are thin (11–15/season): salimt legacy
tier-2/3 codes (EFD2/ENSD, now mapped) carry a notable-player subset
for those years; documented gap, no invented filler.

Every season 1995/96–2025/26, squads of 19–34. Spot checks: Ronaldo
2007/08 31 goals, Cantona 1995/96 14, Rooney 2011/12 27; Salah 2017/18
32, Gerrard 2008/09 16, Torres 2007/08 24; Henry 2003/04 30, Bergkamp
1997/98 16, Saka 2022/23 14. Season goal sums land on/near team GF
(e.g. Liverpool 2024/25 sums to 85 vs 86 GF; the difference is own
goals and the mover artefact below).

## Ranked queue (English first)

Rest of the Premier League next (Newcastle United, Aston Villa,
Everton, West Ham United, Leicester City, Southampton, Crystal
Palace, Fulham, then remaining PL clubs by coverage), then Serie A
clubs, Bundesliga clubs, MLS clubs (league pack in docs/MLS-PACK.md),
then the rest of the leagues. One `CLUBS` entry + one script run per
club; batches of 2–3 keep PRs reviewable.

## Sources, licences, gaps

Existing game datasets first (players*.json; profiles.json for
sub-position), then salimt/football-datasets `player_performances`
(GB1–GB4) for fringe players below the pool minApps cut and null fills —
never overwriting a sourced value. **salimt has no licence file** — same
caveat as the existing lower-league and Leeds data; decision needed
before any commercial release (game not for sale per Mason).

Known discrepancies, flagged not papered over:

- Pool rows are full-season league totals under the main club, so
  mid-season movers can include other-club stats (e.g. Paul Jones
  2003/04 shows 26 apps under Liverpool). Existing rows stay primary.
- salimt `minutes_played` is minutes per goal (fixed in data 2026-12-23, scripts/fix_data_integrity.py)
  (Henry 2003/04 = 111); the builder only accepts plausible season
  totals (30–100 × apps), otherwise minutes stay null.
- salimt pre-2004 GB1 rows are a notable-player subset, sometimes
  partial; adds/fills only.
- Assists differ between pool and salimt for some 1990s/2000s rows
  (Henry 2003/04 pool 6 vs salimt 9); pool wins, discrepancy noted.
- Cup/European appearances out of scope (league only, matching pool).

## Verification

`python3 scripts/team_packs_rig.py` — counts, dupes, apps order,
per-row source, minutes bound, manifest consistency, spot checks above.
Supplements are unimported, so gameplay/build output is unchanged.

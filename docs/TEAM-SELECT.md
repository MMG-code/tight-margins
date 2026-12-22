# Team select — team packs in every mode

Mason, 2026-12-22: the Leeds-only option must be in **all modes** —
duel/draft, Draft Cup, Guess Who, manager where feasible — and
architected as a **team-select system**: Leeds first, then the rest
of the Premier League teams over time, English teams first, so
people select by team directly. Not a Leeds hard-coded one-off.

## How it works

A team pack is a league-list entry whose pool is one club. It
appears wherever leagues are chosen, alongside the league packs:

| Mode | Path |
|---|---|
| Duel (Classic + One-a-Season, 7/11) | Match setup → step 4 Leagues and eras → **Team packs · select by team** → Leeds United only (other leagues off for Leeds-only) → step 5 start-year scrubber |
| Draft Cup | Setup → Leagues → **Team packs** → Leeds United only (all eras recommended; a single era can be short of goalkeepers) |
| Guess Who | Leagues → **Leeds United only · 1995 onwards**; era chips narrow the years |
| The Long Haul (manager) | New career → **Select by team** → Leeds United tile (shows Leeds' division that season; disabled if the club is outside the playable leagues that year) |

Mixed pools work too: a team pack can sit alongside real leagues.
In the duel pool a player is never dealt twice; his team-pack row
wins when the pack is selected.

## Data model

- `client/src/team-packs.ts` — the registry. One `TeamPack` entry
  per club: id, club/short/career names, country, badge, tone,
  seasons, player/player-season counts, supplement chunk.
  `CLUB_LEAGUES` / `teamPackFor()` / `isClubLeague()` derive from it.
- Supplement JSON (Leeds: `leeds-supplement.json`, 384 players,
  851 player-seasons, 1995/96–2025/26) in the shape
  `{ club, players: [{ id, name, nat, dob, pos, seasons: { year:
  { pos, apps, goals, assists, cleanSheets, yellow, red, minutes,
  value } } }] }`, keyed by game-pool id where the player exists.
- `game.ts mergeTeamPack()` folds a supplement into the merged
  pool generically: existing records keep their real-league rows,
  club rows sit in `PlayerRec.clubRows[packId]` (a mid-season mover
  keeps both rows); supplement-only players with a date of birth
  join as pack-only records; no-DOB fringe stays browse-only.
  `clubView(p, season, packId)` swaps the club row in for
  clues/reveals. `leedsView` is a one-line alias.
- Duel rules for a club pool: span validity needs enough priced
  players to field one formation per season (not two league
  squads); both sides may sign the same player (**mirror
  signings**) so a one-goalkeeper season still fields two teams.
  Your own squad still cannot repeat a player.
- Draft Cup cards from club rows carry a `:${packId}` id suffix so
  they never collide with the same player's real-league card.
- Guess Who pool membership checks `clubRows` for selected packs.
- Manager mode needs no supplement: the tile resolves the club in
  `clubsForSeason(season)` and starts a normal career there.
- `league-packs.json` carries a manifest entry per team pack
  (tier 0, `kind: "addon"`, enabled by default — same DLC-ready
  architecture as league packs, everything available now).
- Badge: `crests.ts leagueFile()` resolves `pack.badge`, so the
  club badge is the league badge everywhere. Leeds also shows the
  Elland Road banner in the league picker (`league-imagery.json`).

## Adding the next team (English first)

1. Build the supplement (squad rows per season, game-pool ids).
2. Add the two-letter id to the `League` union
   (`client/src/data/managers.ts`), `LEAGUE_LABEL` + `ALL_LEAGUES`
   (`game.ts`), names/tone (`lib.ts`), manifest entry
   (`league-packs.json`), and the `TEAM_PACKS` entry.
3. Register the supplement loader in `loadExtraLeagues()` →
   `mergeTeamPack(merged, at, pack, supplement)`.
4. Ship badge art under `client/public/art/badges/`.
5. Run `scripts/league_options_rig.ts` (it iterates club packs
   from the registry) and the duel rig with `RIG_EXTRA=1`.

No surface code changes: Duel, Draft Cup, Guess Who and the
manager tile all render from `TEAM_PACKS`.

Roadmap order (Mason): rest of the Premier League teams over time,
English teams first. Manager-mode tiles only work for clubs in a
simulated league that season — already true for English clubs
PL→League Two.

## Leeds specifics

- Duel spans: 7-a-side starts 1995–2019 (25), 11-a-side 1995–2013
  (19; 2020/21 has only three priced midfielders, so no 4-4-2).
- Nine wiki-only fringe players (no DOB/nationality/value) are in
  the supplement/`leeds.ts` for browsing, out of the playable pool.
- Known gaps: Daily Duel still draws from the big five; manager
  takeover of Leeds pre-2000/01 is not offered (careers start
  2000/01); historic Leeds badges not yet sourced.

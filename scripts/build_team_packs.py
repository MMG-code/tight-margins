#!/usr/bin/env python3
"""Team-pack data: audit English-club coverage + build club supplements.

Mason (2026-12-22): Leeds first, then the rest of the Premier League teams
over time, English first, so people can select by team directly in the
draft. This script is the generic version of the Leeds supplement build
(docs/LEEDS-DATA.md): same shape, any club.

Sources, in order (existing first, never invent, null = not sourced):
  1. Existing game datasets (players*.json) — rows already in the pool,
     keyed by existing game ids, values on the game's GBP series.
  2. salimt/football-datasets player_performances (GB1/GB2/GB3/GB4),
     if a local cache is present (SALIMT_DIR env, default
     ~/workspace/.tm-scratch/polish-cache). Adds fringe players the pool's
     minApps cut dropped and fills null minutes/cards/assists/clean
     sheets. NO LICENCE FILE — same caveat as existing lower-league data;
     decision needed before any commercial release (game not for sale).
  3. profiles.json for detailed sub-position (sp).

Usage: python3 scripts/build_team_packs.py [slug ...]   (default: all
configured clubs). Writes docs/data/team-packs/<slug>-supplement.json,
docs/data/team-packs/manifest.json and docs/data/team-packs/coverage.json
(audit of every English club already in the pool).
"""
import csv
import json
import os
import sys
from collections import Counter, defaultdict

ROOT = os.path.join(os.path.dirname(__file__), "..")
DATA = os.path.join(ROOT, "client", "src", "data")
OUT = os.path.join(ROOT, "docs", "data", "team-packs")
SALIMT = os.environ.get(
    "SALIMT_DIR", os.path.expanduser("~/workspace/.tm-scratch/polish-cache"))
FIRST, LAST = 1995, 2025
ENG = {"PL", "CH", "L1", "L2"}
COMP = {"GB1": "PL", "GB2": "CH", "GB3": "L1", "GB4": "L2",
        "EFD2": "CH", "ENSD": "L1"}  # legacy tier-2/3 codes (pre-2004)
# Pool club-name variants that are the same club (audit + supplements).
ALIASES = {"Nottm Forest": "Nottingham Forest"}

# slug -> (display name, pool club name, salimt team_id)
CLUBS = {
    "manchester-united": ("Manchester United", "Man Utd", "985"),
    "liverpool": ("Liverpool", "Liverpool", "31"),
    "arsenal": ("Arsenal", "Arsenal", "11"),
    "chelsea": ("Chelsea", "Chelsea", "631"),
    "manchester-city": ("Manchester City", "Man City", "281"),
    "tottenham-hotspur": ("Tottenham Hotspur", "Spurs", "148"),
    "newcastle-united": ("Newcastle United", "Newcastle", "762"),
    "aston-villa": ("Aston Villa", "Aston Villa", "405"),
    "everton": ("Everton", "Everton", "29"),
}
# Ranked queue after this batch (biggest PL clubs first, then English
# ever-presents); see docs/TEAM-PACKS.md. Add a CLUBS entry to build one.
QUEUE = ["west-ham-united", "leicester-city", "southampton",
         "crystal-palace", "fulham"]
# Extra meta notes for this batch. Pool values stay primary; gaps labelled.
CLUB_NOTES = {
    "newcastle-united": [
        "Championship seasons 2009/10 and 2016/17 are in the pool as CH"
        " and in salimt as GB2; league apps only.",
        "Pre-2004 assists, minutes, cards and clean sheets have no"
        " licence-clean source yet. Pool rows keep whatever the existing"
        " datasets already carry; remaining nulls stay null, never"
        " invented. Wikipedia / Quiz FC pl-history (CC BY-SA) used only"
        " as an apps/goals cross-check, not as drop-in data.",
        "1995/96 spot check: Les Ferdinand 37 apps / 25 goals (pool;"
        " Wikipedia season table agrees). Early squads stay thin where"
        " salimt pre-2004 is a notable-player subset (1995/96 18,"
        " 1996/97 19); missing fringe names labelled, not invented.",
    ],
    "aston-villa": [
        "Championship seasons 2016/17, 2017/18 and 2018/19 are in the"
        " pool as CH and in salimt as GB2; league apps only.",
        "Pre-2004 assists, minutes, cards and clean sheets have no"
        " licence-clean source yet. Pool rows keep whatever the existing"
        " datasets already carry; remaining nulls stay null, never"
        " invented. Wikipedia / Quiz FC pl-history (CC BY-SA) used only"
        " as an apps/goals cross-check, not as drop-in data.",
        "1995/96 spot check: Dwight Yorke 17 goals (pool and Wikipedia"
        " agree). Apps split: pool carries 35; Wikipedia 1995-96"
        " appearances table lists 36 league starts. Pool wins,"
        " discrepancy noted. 1995/96 squad is 19 after salimt fringe"
        " adds; remaining wiki-only fringe labelled, not invented.",
    ],
    "everton": [
        "Premier League ever-present in this pack window: every season"
        " 1995/96-2025/26 is PL.",
        "Pre-2004 assists, minutes, cards and clean sheets have no"
        " licence-clean source yet. Pool rows keep whatever the existing"
        " datasets already carry; remaining nulls stay null, never"
        " invented. Wikipedia / Quiz FC pl-history (CC BY-SA) used only"
        " as an apps/goals cross-check, not as drop-in data.",
        "1995/96 Andrey Kanchelskis (pool spelling; also written Andrei):"
        " 32 apps. Goals split: 16 in most published sources (Wikipedia"
        " 1995-96 Everton season page top scorer, Everton encyclopedias),"
        " 15 in others (Wikipedia career table, archived Premier League"
        " player page, salimt). The pool carries 15; pool wins,"
        " discrepancy noted, not silently resolved.",
    ],
}


def load_pool():
    players = {}
    for f in ("players.json", "players-extra.json", "players-extra2.json",
              "players-lower.json"):
        path = os.path.join(DATA, f)
        if not os.path.exists(path):
            continue
        for p in json.load(open(path))["players"]:
            if p["i"] in players:
                cur = players[p["i"]]
                cur["s"].update(p["s"])
                cur["v"].update(p.get("v", {}))
                if not cur.get("n"):
                    cur["n"] = p.get("n", "")
            else:
                players[p["i"]] = dict(p)
    return players


def load_subpos():
    path = os.path.join(DATA, "profiles.json")
    if not os.path.exists(path):
        return {}
    d = json.load(open(path))
    table = d.get("t", {}).get("s", [])
    out = {}
    for pid, r in d.get("p", {}).items():
        if len(r) > 11 and r[11] is not None and r[11] < len(table):
            out[pid] = table[r[11]]
    return out


def audit(players):
    clubs = defaultdict(lambda: {"players": set(), "rows": 0,
                                 "seasons": Counter(), "leagues": Counter()})
    for pid, p in players.items():
        for y, row in p["s"].items():
            if row[10] not in ENG:
                continue
            name = ALIASES.get(row[1], row[1])
            c = clubs[name]
            c["players"].add(pid)
            c["rows"] += 1
            c["seasons"][int(y)] += 1
            c["leagues"][row[10]] += 1
    ranked = sorted(clubs.items(), key=lambda kv: -kv[1]["rows"])
    return {name: {"players": len(c["players"]), "playerSeasons": c["rows"],
                   "seasons": [min(c["seasons"]), max(c["seasons"])],
                   "seasonCount": len(c["seasons"]),
                   "leagues": dict(c["leagues"]),
                   "rowsBySeason": {str(y): c["seasons"][y]
                                    for y in sorted(c["seasons"])}}
            for name, c in ranked}


def season_start(name):
    # salimt season_name "95/96" / "25/26" -> start year
    yy = int(name.split("/")[0])
    return 1900 + yy if yy >= 90 else 2000 + yy


def num(v):
    if v is None or v == "":
        return None
    f = float(v)
    return int(f) if f == int(f) else f


POSMAP = {"Goalkeeper": "G", "Defence": "D", "Midfield": "M", "Attack": "F"}


def load_salimt(team_ids):
    """{(team_id, player_id, year): row} + identity from profiles csv."""
    perf_path = os.path.join(SALIMT, "salimt_performances.csv")
    if not os.path.exists(perf_path):
        return {}, {}
    rows = {}
    with open(perf_path) as f:
        for r in csv.DictReader(f):
            if r["team_id"] in team_ids and r["competition_id"] in COMP:
                y = season_start(r["season_name"])
                if FIRST <= y <= LAST:
                    rows[(r["team_id"], r["player_id"], y)] = r
    ident = {}
    prof_path = os.path.join(SALIMT, "salimt_profiles.csv")
    wanted = {pid for _, pid, _ in rows}
    if os.path.exists(prof_path):
        with open(prof_path) as f:
            for r in csv.DictReader(f):
                if r["player_id"] in wanted:
                    ident[r["player_id"]] = r
    return rows, ident


def build_club(slug, display, pool_name, team_id, players, subpos,
               salimt_rows, salimt_ident):
    supp = {}          # pid -> player dict
    league_by_year = {}
    existing = added = filled = 0

    def ensure(pid, name, nat, dob, pos):
        if pid not in supp:
            supp[pid] = {"name": name, "nationality": nat, "dob": dob,
                         "pos": pos, "subPos": subpos.get(pid),
                         "inGamePool": pid in players, "seasons": {}}
        return supp[pid]

    # 1. existing pool rows
    for pid, p in players.items():
        for y, row in p["s"].items():
            yi = int(y)
            if not (FIRST <= yi <= LAST):
                continue
            if ALIASES.get(row[1], row[1]) != pool_name or row[10] not in ENG:
                continue
            league_by_year[yi] = row[10]
            rec = ensure(pid, p.get("n") or None, p.get("c") or None,
                         p.get("d") or None, row[0])
            rec["seasons"][y] = {
                "pos": row[0], "apps": row[2], "goals": row[3],
                "assists": row[4], "yellow": row[6], "red": row[7],
                "minutes": row[9], "cleanSheets": row[5],
                "valueM": p.get("v", {}).get(y),
                "source": "existing:pool"}
            existing += 1

    # 2. salimt adds + null fills (never overwrite a sourced value)
    for (tid, pid, y), r in sorted(salimt_rows.items()):
        if tid != team_id:
            continue
        apps = num(r["nb_on_pitch"])
        if not apps:
            continue
        league_by_year.setdefault(y, COMP[r["competition_id"]])
        # salimt minutes_played is inconsistent: some rows carry a
        # per-match average (e.g. Henry 2003/04 = 111) instead of a season
        # total. Only accept plausible season totals, else null.
        mins = num(r["minutes_played"])
        if mins is not None and not (apps * 30 <= mins <= apps * 100):
            mins = None
        srow = {"pos": None, "apps": apps, "goals": num(r["goals"]),
                "assists": num(r["assists"]),
                "yellow": num(r["yellow_cards"]),
                "red": (num(r["second_yellow_cards"]) or 0)
                       + (num(r["direct_red_cards"]) or 0),
                "minutes": mins,
                "cleanSheets": num(r["clean_sheets"]),
                "valueM": None, "source": "salimt"}
        if pid in supp and str(y) in supp[pid]["seasons"]:
            cur = supp[pid]["seasons"][str(y)]
            changed = False
            for k in ("goals", "assists", "yellow", "red", "minutes",
                      "cleanSheets"):
                if cur.get(k) is None and srow[k] is not None:
                    cur[k] = srow[k]
                    changed = True
            if changed:
                cur["source"] += "+salimt-fill"
                filled += 1
            continue
        ident = salimt_ident.get(pid, {})
        pool_rec = players.get(pid)
        if pool_rec:
            name, nat, dob, pos = (pool_rec.get("n") or (ident.get("player_name") or ident.get("name_in_home_country") or "").split(" (")[0] or None,
                                   pool_rec.get("c") or None,
                                   pool_rec.get("d") or None,
                                   pool_rec.get("p"))
        else:
            name = (ident.get("player_name") or ident.get("name_in_home_country") or "").split(" (")[0] or None
            nat = ident.get("citizenship") or None
            dob = ident.get("date_of_birth") or None
            pos = POSMAP.get(ident.get("main_position"))
        rec = ensure(pid, name, nat, dob, pos)
        if not rec["subPos"] and ident.get("position"):
            rec["subPos"] = ident["position"].split(" - ")[-1]
        srow["pos"] = pos
        if pid in players:
            srow["valueM"] = players[pid].get("v", {}).get(str(y))
        rec["seasons"][str(y)] = srow
        added += 1

    by_season = {}
    coverage = {}
    for y in range(FIRST, LAST + 1):
        ids = [pid for pid, p in supp.items() if str(y) in p["seasons"]]
        ids.sort(key=lambda pid: (-(supp[pid]["seasons"][str(y)]["apps"] or 0),
                                  supp[pid]["name"] or ""))
        if not ids:
            continue
        by_season[str(y)] = {"league": league_by_year.get(y),
                             "count": len(ids), "playerIds": ids}
        rows = [supp[pid]["seasons"][str(y)] for pid in ids]
        coverage[str(y)] = {
            "league": league_by_year.get(y), "players": len(ids),
            "withAssists": sum(r["assists"] is not None for r in rows),
            "withMinutes": sum(r["minutes"] is not None for r in rows),
            "withCards": sum(r["yellow"] is not None for r in rows),
            "withValue": sum(r["valueM"] is not None for r in rows)}
    total = sum(s["count"] for s in by_season.values())
    meta = {
        "club": display, "slug": slug, "poolClubName": pool_name,
        "salimtTeamId": team_id,
        "seasons": f"{FIRST}/{str(FIRST + 1)[2:]}-{LAST}/{str(LAST + 1)[2:]}"
                   " (season key = start year)",
        "generated": "2026-12-22",
        "purpose": "Team-pack data: select club, then year. League "
                   "appearances only. Same shape as leeds-supplement.json.",
        "playerSeasons": total, "uniquePlayers": len(supp),
        "existingDatasetRows": existing, "salimtAddedRows": added,
        "salimtFilledRows": filled,
        "inGamePoolPlayers": sum(p["inGamePool"] for p in supp.values()),
        "fields": "apps/goals/assists/yellow/red/minutes/cleanSheets are "
                  "league-only; valueM is GBP millions (game value series; "
                  "modelled pre-Oct-2004); null = not sourced, never "
                  "invented",
        "sources": [
            "Existing game datasets first: players.json, players-extra.json,"
            " players-extra2.json, players-lower.json; profiles.json (subPos)",
            "salimt/football-datasets player_performances (GB1-GB4): fringe"
            " players below the pool minApps cut + null fills; NO LICENCE"
            " FILE - decision needed before commercial release (game not"
            " for sale per Mason)"],
        "knownDiscrepancies": [
            "Pool rows are full-season league totals under the main club,"
            " so mid-season movers can include other-club stats. Supplement"
            " keeps existing rows primary and flags this rather than"
            " overwriting (same artefact documented for Leeds).",
            "salimt pre-2004 GB1 rows are a notable-player subset and"
            " sometimes partial; used only to add missing players / fill"
            " null fields, never to overwrite existing rows."]
        + CLUB_NOTES.get(slug, []),
        "coverageBySeason": coverage}
    return {"meta": meta, "bySeason": by_season, "players": supp}


def main():
    slugs = sys.argv[1:] or list(CLUBS)
    players = load_pool()
    subpos = load_subpos()
    os.makedirs(OUT, exist_ok=True)
    cov = audit(players)
    with open(os.path.join(OUT, "coverage.json"), "w") as f:
        json.dump({"generated": "2026-12-22",
                   "note": "English clubs (PL/CH/L1/L2) already in the game "
                           "pool, ranked by player-seasons. Aliases merged: "
                           + str(ALIASES),
                   "clubs": cov}, f, indent=1)
    print(f"audit: {len(cov)} English clubs in pool")
    team_ids = {CLUBS[s][2] for s in slugs}
    salimt_rows, salimt_ident = load_salimt(team_ids)
    print(f"salimt rows for batch: {len(salimt_rows)}")
    manifest_path = os.path.join(OUT, "manifest.json")
    manifest = {"generated": "2026-12-22", "packs": {}}
    if os.path.exists(manifest_path):
        manifest = json.load(open(manifest_path))
    # Leeds is pack zero, built earlier in the same shape.
    manifest["packs"]["leeds-united"] = {
        "club": "Leeds United", "file": "../leeds-supplement.json",
        "playerSeasons": 851, "uniquePlayers": 384,
        "seasons": [1995, 2025], "status": "built (PR #39)"}
    for slug in slugs:
        display, pool_name, team_id = CLUBS[slug]
        supp = build_club(slug, display, pool_name, team_id, players,
                          subpos, salimt_rows, salimt_ident)
        path = os.path.join(OUT, f"{slug}-supplement.json")
        with open(path, "w") as f:
            json.dump(supp, f, separators=(",", ":"))
        m = supp["meta"]
        manifest["packs"][slug] = {
            "club": display, "file": f"{slug}-supplement.json",
            "playerSeasons": m["playerSeasons"],
            "uniquePlayers": m["uniquePlayers"],
            "inGamePoolPlayers": m["inGamePoolPlayers"],
            "seasons": [FIRST, LAST], "status": "built"}
        print(f"{display}: {m['playerSeasons']} player-seasons, "
              f"{m['uniquePlayers']} players "
              f"({m['existingDatasetRows']} existing + "
              f"{m['salimtAddedRows']} salimt adds, "
              f"{m['salimtFilledRows']} fills)")
    manifest["queue"] = QUEUE
    with open(manifest_path, "w") as f:
        json.dump(manifest, f, indent=1)


if __name__ == "__main__":
    main()

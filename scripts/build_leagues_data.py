#!/usr/bin/env python3
"""League One/Two, Eredivisie and Scottish Premiership data for
The Long Haul phase 2. Source: salimt/football-datasets
player_performances (GB3, GB4, NL1, SC1).
- NL1/SC1 records run from 2000/01; GB3/GB4 from 2004/05 (before
  that the game seeds clubs from the 2004 lists with generated
  squads, labelled in the Data Lab).
Output: client/src/data/leagues.json
  clubs: {league: {season: [club names]}}
  players: {tmId: {n,c,d,p, s:{season:[league,club,apps,goals,assists,cs]}}}
"""
import csv, json, os, re

CACHE = "/tmp/plgame-cache"
OUT = os.path.join(os.path.dirname(__file__), "..", "client", "src", "data", "leagues.json")
COMP = {"GB3": "L1", "GB4": "L2", "NL1": "NL", "SC1": "SC"}

CANON = {
    "Brighton & Hove Albion": "Brighton", "Queens Park Rangers": "QPR",
    "Sheffield Wednesday": "Sheff Wed", "Sheffield United": "Sheff Utd",
    "Nottingham Forest": "Nottm Forest", "Preston North End": "Preston",
    "Blackburn Rovers": "Blackburn", "Bolton Wanderers": "Bolton",
    "Birmingham City": "Birmingham", "Norwich City": "Norwich",
    "Leicester City": "Leicester", "Stoke City": "Stoke", "Hull City": "Hull",
    "Cardiff City": "Cardiff", "Swansea City": "Swansea", "Coventry City": "Coventry",
    "Bradford City": "Bradford", "Huddersfield Town": "Huddersfield",
    "Ipswich Town": "Ipswich", "Luton Town": "Luton", "Rotherham United": "Rotherham",
    "Wigan Athletic": "Wigan", "Charlton Athletic": "Charlton", "Derby County": "Derby",
    "Plymouth Argyle": "Plymouth", "Oxford United": "Oxford",
    "AFC Bournemouth": "Bournemouth", "West Bromwich Albion": "West Brom",
    "Wolverhampton Wanderers": "Wolves", "Leeds United": "Leeds",
    "West Ham United": "West Ham", "Newcastle United": "Newcastle",
    "Manchester United": "Man Utd", "Manchester City": "Man City",
    "Tottenham Hotspur": "Spurs",
}
def canon(name):
    name = re.sub(r"\s+(FC|AFC)$", "", (name or "").strip())
    return CANON.get(name, name)

POS = {"Goalkeeper": "G", "Defender": "D", "Midfield": "M", "Attack": "F"}
profiles = {}
with open(f"{CACHE}/salimt_profiles.csv", encoding="utf-8") as fh:
    for p in csv.DictReader(fh):
        profiles[p["player_id"]] = {
            "n": re.sub(r"\s*\(\d+\)$", "", p["player_name"]),
            "c": (p["citizenship"] or "").split("  ")[0],
            "d": (p["date_of_birth"] or "")[:10] or "1980-01-01",
            "p": POS.get(p["main_position"], "M"),
        }

clubs = {lg: {} for lg in COMP.values()}
players = {}
with open(f"{CACHE}/salimt_performances.csv", encoding="utf-8") as fh:
    for r in csv.DictReader(fh):
        league = COMP.get(r["competition_id"])
        if not league:
            continue
        m = re.match(r"(\d{2})/(\d{2})$", r["season_name"] or "")
        if not m:
            continue
        yy = int(m.group(1))
        season = 1900 + yy if yy >= 50 else 2000 + yy
        if not (2000 <= season <= 2024):
            continue
        club = canon(r["team_name"])
        apps = int(float(r["nb_on_pitch"] or 0))
        if apps > 0:
            clubs[league].setdefault(str(season), set()).add(club)
        if apps < 3 or r["player_id"] not in profiles:
            continue
        rec = players.setdefault(r["player_id"], {**profiles[r["player_id"]], "s": {}})
        old = rec["s"].get(str(season))
        if old is None or apps > old[2]:
            rec["s"][str(season)] = [league, club, apps,
                int(float(r["goals"] or 0)), int(r["assists"] or 0),
                int(r["clean_sheets"] or 0)]

out = {
    "meta": {"source": "salimt/football-datasets player_performances GB3/GB4/NL1/SC1",
             "playerCount": len(players),
             "rows": sum(len(p["s"]) for p in players.values())},
    "clubs": {lg: {s: sorted(v) for s, v in sorted(seasons.items())}
              for lg, seasons in clubs.items()},
    "players": players,
}
from apply_position_overrides import apply_simple
apply_simple(players)
out["players"] = players
with open(OUT, "w") as f:
    json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
print(f"wrote {OUT}: {len(players)} players, {out['meta']['rows']} rows, "
      f"{os.path.getsize(OUT)/1e6:.2f} MB")
for lg in COMP.values():
    print(lg, {y: len(clubs[lg].get(str(y), ())) for y in (2000, 2004, 2014, 2024)})

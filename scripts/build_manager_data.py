#!/usr/bin/env python3
"""Championship data for Tight Margins manager mode (phase 1).

Sources: salimt/football-datasets player_performances.
- GB2 (Championship) per-season player records exist 2004/05 onwards.
- 2000/01-2003/04 (Division One): team lists curated from published
  final tables (FCHD/Wikipedia, checked 2026-12-21); squads partly
  reconstructed from FA Cup (FAC) team records for players with no
  Premier League row that season. The game tops thin squads up with
  generated players, labelled as such in the Data Lab.

Output: client/src/data/championship.json
  clubs: {season: [24 club names]}
  players: {tmId: {n,c,d,p, s:{season:[club,apps,goals,assists,cs,mins]}}}
"""
import csv, json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))

CACHE = "/tmp/plgame-cache"
OUT = os.path.join(os.path.dirname(__file__), "..", "client", "src", "data", "championship.json")

# Canonical club names, matching the main dataset's cleaned style.
CANON = {
    "Manchester United": "Man Utd", "Manchester City": "Man City",
    "Tottenham Hotspur": "Spurs", "Wolverhampton Wanderers": "Wolves",
    "Brighton & Hove Albion": "Brighton", "West Ham United": "West Ham",
    "Newcastle United": "Newcastle", "Leeds United": "Leeds",
    "West Bromwich Albion": "West Brom", "Queens Park Rangers": "QPR",
    "Sheffield Wednesday": "Sheff Wed", "Sheffield United": "Sheff Utd",
    "Nottingham Forest": "Nottm Forest", "Preston North End": "Preston",
    "Blackburn Rovers": "Blackburn", "Bolton Wanderers": "Bolton",
    "Birmingham City": "Birmingham", "Norwich City": "Norwich",
    "Leicester City": "Leicester", "Stoke City": "Stoke",
    "Hull City": "Hull", "Cardiff City": "Cardiff", "Swansea City": "Swansea",
    "Coventry City": "Coventry", "Bradford City": "Bradford",
    "Huddersfield Town": "Huddersfield", "Ipswich Town": "Ipswich",
    "Luton Town": "Luton", "Millwall FC": "Millwall",
    "Rotherham United": "Rotherham", "Wigan Athletic": "Wigan",
    "Charlton Athletic": "Charlton", "Derby County": "Derby",
    "Plymouth Argyle": "Plymouth", "Oxford United": "Oxford",
    "Portsmouth FC": "Portsmouth", "Sunderland AFC": "Sunderland",
    "Middlesbrough FC": "Middlesbrough", "Watford FC": "Watford",
    "Burnley FC": "Burnley", "Fulham FC": "Fulham",
    "Crystal Palace": "Crystal Palace", "AFC Bournemouth": "Bournemouth",
    "Bournemouth": "Bournemouth",
}
def canon(name):
    name = re.sub(r"\s+(FC|AFC)$", "", (name or "").strip())
    return CANON.get(name, name)

# Division One 2000/01 (published final table), then season-to-season
# movements applied: promoted/relegated clubs swapped each year.
DIV1_2000 = ["Fulham","Blackburn","Bolton","Preston","Birmingham","West Brom",
    "Burnley","Wimbledon","Watford","Sheff Utd","Nottm Forest","Wolves",
    "Gillingham","Crewe Alexandra","Norwich","Barnsley","Sheff Wed",
    "Grimsby Town","Stockport County","Crystal Palace","Portsmouth",
    "Huddersfield","QPR","Tranmere Rovers"]
MOVES = {
    2001: (["Fulham","Blackburn","Bolton","Huddersfield","QPR","Tranmere Rovers"],
           ["Bradford","Coventry","Man City","Millwall","Rotherham","Walsall"]),
    2002: (["Man City","West Brom","Birmingham","Barnsley","Crewe Alexandra","Stockport County"],
           ["Leicester","Derby","Ipswich","Brighton","Reading","Stoke"]),
    2003: (["Portsmouth","Leicester","Wolves","Sheff Wed","Brighton","Grimsby Town"],
           ["West Ham","West Brom","Sunderland","Wigan","Crewe Alexandra","Cardiff"]),
}
clubs = {2000: list(DIV1_2000)}
for season in (2001, 2002, 2003):
    out, into = MOVES[season]
    clubs[season] = [c for c in clubs[season - 1] if c not in out] + into
    assert len(clubs[season]) == 24, (season, clubs[season])

# player profiles for names/dob/position/nationality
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

players = {}
def add(pid, season, club, apps, goals, assists, cs, mins):
    prof = profiles.get(pid)
    if not prof:
        return
    rec = players.setdefault(pid, {**prof, "s": {}})
    old = rec["s"].get(str(season))
    if old is None or apps > old[1]:
        rec["s"][str(season)] = [club, apps, goals, assists, cs, mins]

gb2_teams = {}
with open(f"{CACHE}/salimt_performances.csv", encoding="utf-8") as fh:
    for r in csv.DictReader(fh):
        comp = r["competition_id"]
        if comp not in ("GB2", "FAC"):
            continue
        m = re.match(r"(\d{2})/(\d{2})$", r["season_name"] or "")
        if not m:
            continue
        yy = int(m.group(1))
        season = 1900 + yy if yy >= 50 else 2000 + yy
        club = canon(r["team_name"])
        apps = int(float(r["nb_on_pitch"] or 0))
        if comp == "GB2" and 2004 <= season <= 2024:
            gb2_teams.setdefault(season, set()).add(club)
            if apps >= 3:
                add(r["player_id"], season, club, apps,
                    int(float(r["goals"] or 0)), int(r["assists"] or 0),
                    int(r["clean_sheets"] or 0),
                    int(float(r["minutes_played"])) if r["minutes_played"] else None)
        elif comp == "FAC" and season in clubs and club in clubs[season] and apps >= 1:
            # Pre-2004 squad reconstruction from FA Cup records.
            add(r["player_id"], season, club, apps,
                int(float(r["goals"] or 0)), int(r["assists"] or 0),
                int(r["clean_sheets"] or 0), None)

for season, teams in sorted(gb2_teams.items()):
    clubs[season] = sorted(teams)
    assert len(clubs[season]) == 24, (season, len(clubs[season]), clubs[season])

out = {
    "meta": {
        "source": "salimt/football-datasets player_performances (GB2 2004/05-2024/25; FAC reconstruction 2000/01-2003/04; Division One team lists from published final tables)",
        "playerCount": len(players),
        "rows": sum(len(p["s"]) for p in players.values()),
    },
    "clubs": {str(k): v for k, v in sorted(clubs.items())},
    "players": players,
}
from apply_position_overrides import apply_simple
apply_simple(players)
out["players"] = players
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w") as f:
    json.dump(out, f, separators=(",", ":"), ensure_ascii=False)
print(f"wrote {OUT}: {len(players)} players, {out['meta']['rows']} rows, "
      f"{os.path.getsize(OUT)/1e6:.2f} MB")
for season in (2000, 2001, 2002, 2003, 2004, 2014, 2024):
    n = sum(1 for p in players.values() if str(season) in p["s"])
    print(season, "clubs", len(clubs[season]), "players", n)

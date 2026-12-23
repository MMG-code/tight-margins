#!/usr/bin/env python3
"""Validate docs/data/team-packs/*.json. Stdlib only, no game code."""
import glob
import json
import os
import sys

base = os.path.join(os.path.dirname(__file__), "..", "docs", "data", "team-packs")
checks = 0
issues = []


def chk(cond, msg):
    global checks
    checks += 1
    if not cond:
        issues.append(msg)


manifest = json.load(open(os.path.join(base, "manifest.json")))
coverage = json.load(open(os.path.join(base, "coverage.json")))
chk(len(coverage["clubs"]) >= 160, "coverage audit club count")
chk(coverage["clubs"]["Arsenal"]["playerSeasons"] >= 700, "Arsenal audit rows")
chk("leeds-united" in manifest["packs"], "Leeds pack zero in manifest")

SPOT = {  # sourced facts: (player, season, goals)
    "manchester-united": [("Cristiano Ronaldo", "2007", 31),
                          ("Eric Cantona", "1995", 14),
                          ("Wayne Rooney", "2011", 27)],
    "liverpool": [("Mohamed Salah", "2017", 32),
                  ("Steven Gerrard", "2008", 16),
                  ("Fernando Torres", "2007", 24)],
    "arsenal": [("Thierry Henry", "2003", 30),
                ("Dennis Bergkamp", "1997", 16),
                ("Bukayo Saka", "2022", 14)],
    "chelsea": [("Frank Lampard", "2009", 22),
                ("Didier Drogba", "2009", 29),
                ("Eden Hazard", "2018", 16)],
    "manchester-city": [("Sergio Agüero", "2014", 26),
                        ("Erling Haaland", "2022", 36),
                        ("Kevin De Bruyne", "2019", 13)],
    "tottenham-hotspur": [("Harry Kane", "2017", 30),
                          ("Gareth Bale", "2012", 21),
                          ("Son Heung-Min", "2021", 23)],
    "newcastle-united": [("Les Ferdinand", "1995", 25)],
    "aston-villa": [("Dwight Yorke", "1995", 17)],
    # Pool carries 15; 16 appears in most other published sources.
    # Discrepancy is recorded in meta, not silently resolved.
    "everton": [("Andrey Kanchelskis", "1995", 15)],
}

# League-only 1995/96 anchors: (player, season, apps, goals)
SPOT_APPS = {
    "newcastle-united": [("Les Ferdinand", "1995", 37, 25)],
    "aston-villa": [("Dwight Yorke", "1995", 35, 17)],
    "everton": [("Andrey Kanchelskis", "1995", 32, 15)],
}

# Championship seasons that must be labelled CH, not PL.
CH_SEASONS = {
    "newcastle-united": ["2009", "2016"],
    "aston-villa": ["2016", "2017", "2018"],
}

for path in sorted(glob.glob(os.path.join(base, "*-supplement.json"))):
    slug = os.path.basename(path)[:-len("-supplement.json")]
    d = json.load(open(path))
    m = d["meta"]
    chk(m["uniquePlayers"] == len(d["players"]), f"{slug} uniquePlayers")
    chk(manifest["packs"][slug]["playerSeasons"] == m["playerSeasons"],
        f"{slug} manifest count")
    total = 0
    for y in range(1995, 2026):
        s = d["bySeason"].get(str(y))
        chk(s is not None, f"{slug} missing season {y}")
        if not s:
            continue
        total += s["count"]
        chk(s["count"] == len(s["playerIds"]) == len(set(s["playerIds"])),
            f"{slug} {y} count/dupes")
        # Man City 1996-99: salimt legacy tier-2/3 rows are a notable-player
        # subset (11-15/season); documented gap, not invented filler.
        thin_ok = slug == "manchester-city" and y <= 1999
        chk(s["count"] >= (11 if thin_ok else 18),
            f"{slug} {y} squad too thin: {s['count']}")
        if str(y) in CH_SEASONS.get(slug, []):
            chk(s["league"] == "CH",
                f"{slug} {y} expected Championship, got {s['league']}")
        if slug == "everton":
            chk(s["league"] == "PL",
                f"{slug} {y} expected Premier League, got {s['league']}")
        apps = [d["players"][pid]["seasons"][str(y)]["apps"]
                for pid in s["playerIds"]]
        chk(apps == sorted(apps, reverse=True), f"{slug} {y} apps order")
        for pid in s["playerIds"]:
            p = d["players"].get(pid)
            chk(p is not None and bool(p["name"]), f"{slug} {pid} identity")
            r = p["seasons"].get(str(y)) if p else None
            chk(r is not None, f"{slug} {pid} no {y} row")
            if not r:
                continue
            chk(isinstance(r["apps"], (int, float)) and r["apps"] > 0,
                f"{slug} {pid} {y} apps")
            chk(bool(r["source"]), f"{slug} {pid} {y} source")
            if r["minutes"] is not None and r["source"].startswith("salimt"):
                # Builder guards salimt minutes to plausible season totals.
                # Pool rows are exempt: mid-season movers carry full-season
                # totals under the main club (documented artefact).
                chk(r["apps"] * 30 <= r["minutes"] <= r["apps"] * 100,
                    f"{slug} {pid} {y} implausible minutes {r['minutes']}")
    chk(total == m["playerSeasons"], f"{slug} bySeason total {total}")
    for name, y, goals in SPOT.get(slug, []):
        chk(any(p["name"] == name
                and p["seasons"].get(y, {}).get("goals") == goals
                for p in d["players"].values()),
            f"{slug} spot {name} {y} goals={goals}")
    for name, y, apps, goals in SPOT_APPS.get(slug, []):
        chk(any(p["name"] == name
                and p["seasons"].get(y, {}).get("apps") == apps
                and p["seasons"].get(y, {}).get("goals") == goals
                for p in d["players"].values()),
            f"{slug} spot {name} {y} apps={apps} goals={goals}")
    if slug == "everton":
        notes = " ".join(m.get("knownDiscrepancies") or [])
        chk("Kanchelskis" in notes and "15" in notes and "16" in notes,
            "everton meta records Kanchelskis 15 vs 16 goals split")
        chk(any(p["name"] == "Andrey Kanchelskis"
                and p["seasons"].get("1995", {}).get("goals") == 15
                for p in d["players"].values()),
            "everton pool Kanchelskis 1995 goals=15")
    if slug == "aston-villa":
        notes = " ".join(m.get("knownDiscrepancies") or [])
        chk("Yorke" in notes and "35" in notes and "36" in notes,
            "villa meta records Yorke 35 vs 36 apps split")
    if slug in ("newcastle-united", "aston-villa", "everton"):
        notes = " ".join(m.get("knownDiscrepancies") or [])
        chk("Pre-2004" in notes and "never" in notes,
            f"{slug} meta labels pre-2004 licence gaps")
        cov = m.get("coverageBySeason") or {}
        for y in range(1995, 2004):
            c = cov.get(str(y))
            chk(c is not None and "withMinutes" in c and "withAssists" in c
                and "withCards" in c,
                f"{slug} {y} coverage labels assists/minutes/cards")

print(f"team_packs_rig: {checks} checks, {len(issues)} issues")
for i in issues[:40]:
    print("ISSUE", i)
sys.exit(1 if issues else 0)

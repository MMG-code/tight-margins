#!/usr/bin/env python3
"""Validate docs/data/leeds-supplement.json. Stdlib only, no game code."""
import json, os, sys
path = os.path.join(os.path.dirname(__file__), "..", "docs", "data", "leeds-supplement.json")
d = json.load(open(path))
checks = 0; issues = []
def chk(cond, msg):
    global checks; checks += 1
    if not cond: issues.append(msg)
chk(d["meta"]["playerSeasons"] == 851, "playerSeasons != 851")
chk(d["meta"]["uniquePlayers"] == 384, "uniquePlayers != 384")
chk(len(d["players"]) == 384, "players dict size")
total = 0
for y in range(1995, 2026):
    s = d["bySeason"][str(y)]; total += s["count"]
    chk(s["count"] == len(s["playerIds"]) == len(set(s["playerIds"])), f"{y} count/dupes")
    chk(s["count"] >= 20, f"{y} squad too thin: {s['count']}")
    for pid in s["playerIds"]:
        p = d["players"].get(pid); chk(p is not None, f"{y} missing player {pid}")
        if not p: continue
        chk(bool(p["name"]), f"{pid} no name")
        r = p["seasons"].get(str(y)); chk(r is not None, f"{pid} no {y} row")
        if r:
            chk(isinstance(r["apps"], int) and r["apps"] > 0, f"{pid} {y} apps")
            chk(r["goals"] is None or r["goals"] >= 0, f"{pid} {y} goals")
            chk(bool(r["source"]), f"{pid} {y} no source")
chk(total == 851, f"bySeason total {total}")
# spot checks (sourced facts)
chk(d["players"]["183334"]["seasons"]["2020"]["goals"] == 17, "Bamford 2020/21 goals")
chk(any(p["name"] == "Darren Huckerby" and p["seasons"].get("1999", {}).get("apps") == 33 for p in d["players"].values()), "Huckerby 1999/2000")
chk(any(p["name"] == "Facundo Buonanotte" for p in d["players"].values()), "Buonanotte present")
chk(sum(1 for p in d["players"].values() if p["name"] in ("Matt Jones", "Matthew Jones")) == 1, "Jones deduped")
print(f"leeds_data_rig: {checks} checks, {len(issues)} issues")
for i in issues: print("ISSUE", i)
sys.exit(1 if issues else 0)

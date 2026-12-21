#!/usr/bin/env python3
"""Audit player positions for obvious G/D/M/F misclassifications.

Cross-checks season rows against Transfermarkt profile subpositions,
goalkeeper/outfield flips, and the locked override list. Does not invent
stats; it only reports disagreements a human can verify.
"""
from __future__ import annotations

import collections
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "client", "src", "data")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from apply_position_overrides import load_overrides  # noqa: E402

SP_BUCKET = {
    "Goalkeeper": "G",
    "Centre-Back": "D", "Left-Back": "D", "Right-Back": "D", "Sweeper": "D",
    "Defensive Midfield": "M", "Central Midfield": "M", "Attacking Midfield": "M",
    "Left Midfield": "M", "Right Midfield": "M",
    "Centre-Forward": "F", "Second Striker": "F",
}
AMBIGUOUS = {"Left Winger", "Right Winger", "Attacking Midfield", "Second Striker"}


def load_players():
    players = {}
    for name in ("players.json", "players-extra.json"):
        blob = json.load(open(os.path.join(DATA, name), encoding="utf-8"))
        for p in blob["players"]:
            rec = players.setdefault(p["i"], {"n": p["n"], "p": p["p"], "d": p.get("d"), "s": {}})
            rec["s"].update(p["s"])
            rec["p"] = p["p"]
            rec["n"] = p["n"]
            rec["d"] = p.get("d")
    return players


def profile_sp(pid, prof, subs):
    row = prof["p"].get(str(pid))
    if not row or len(row) < 12 or row[11] is None:
        return None
    return subs[row[11]]


def main():
    players = load_players()
    prof = json.load(open(os.path.join(DATA, "profiles.json"), encoding="utf-8"))
    subs = prof["t"]["s"]
    ov = load_overrides()

    print(f"players {len(players)}")
    huth = players.get("2998")
    if not huth:
        print("Robert Huth 2998: MISSING")
    else:
        seasons = {y: row[0] for y, row in sorted(huth["s"].items())}
        print(f"Robert Huth 2998: main={huth['p']} seasons={seasons}")

    print("\n== locked overrides still applied ==")
    for pid, spec in ov.get("players", {}).items():
        rec = players.get(pid)
        if not rec:
            print(f"  MISSING {pid} {spec.get('note')}")
            continue
        bad = [y for y, row in rec["s"].items() if row[0] != spec["p"]]
        mark = "OK" if rec["p"] == spec["p"] and not bad else "DRIFT"
        print(f"  {mark} {rec['n']} {pid} main={rec['p']} want={spec['p']} drifted_seasons={bad}")

    print("\n== G / outfield flips ==")
    flips = 0
    for pid, rec in players.items():
        poss = {row[0] for row in rec["s"].values()}
        if "G" in poss and (poss - {"G"}):
            flips += 1
            print(f"  {rec['n']} {pid} { {y: row[0] for y, row in sorted(rec['s'].items())} }")
    if not flips:
        print("  none")

    print("\n== profile CB/FB/GK vs season pos (English pyramid, unambiguous) ==")
    hits = []
    for pid, rec in players.items():
        sp = profile_sp(pid, prof, subs)
        if not sp or sp in AMBIGUOUS:
            continue
        want = SP_BUCKET.get(sp)
        if want not in ("G", "D", "F"):
            continue
        for year, row in rec["s"].items():
            if len(row) < 11 or row[10] not in ("PL", "CH"):
                continue
            if want == "D" and row[0] in ("M", "F", "G"):
                hits.append((rec["n"], pid, year, row[0], want, sp, row[1], row[10]))
            elif want == "G" and row[0] != "G":
                hits.append((rec["n"], pid, year, row[0], want, sp, row[1], row[10]))
            elif want == "F" and row[0] in ("D", "G") and row[3] >= 8:
                hits.append((rec["n"], pid, year, row[0], want, sp, row[1], row[10]))
    print(f"  remaining flagged rows: {len(hits)}")
    by = collections.Counter((h[0], h[1], h[5]) for h in hits)
    for (name, pid, sp), n in by.most_common(25):
        print(f"  {name} {pid} profile={sp} flagged_seasons={n}")

    print("\n== championship / leagues vs override p ==")
    for fname in ("championship.json", "leagues.json"):
        blob = json.load(open(os.path.join(DATA, fname), encoding="utf-8"))
        for pid, spec in ov.get("players", {}).items():
            rec = blob["players"].get(pid)
            if rec and rec.get("p") != spec["p"]:
                print(f"  {fname} {rec['n']} {pid} p={rec['p']} want={spec['p']}")
    print("done")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Apply high-confidence position and identity overrides to baked datasets.

Builders call apply_players() / apply_simple() before writing JSON so a
rebuild cannot reintroduce the audited bugs. Run this file directly to
patch the committed client/src/data/*.json files.
"""
from __future__ import annotations

import json
import os
from copy import deepcopy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "client", "src", "data")
OVERRIDES_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "position_overrides.json")
CORE_LEAGUES = {"PL", "ES", "DE", "IT", "FR"}
EXTRA_LEAGUES = {"CH", "NL", "SC", "PT", "TR", "BE"}


def load_overrides():
    with open(OVERRIDES_PATH, encoding="utf-8") as fh:
        return json.load(fh)


def _season_year(season) -> int:
    return int(season)


def _partition_map(src: dict, keep_from: int | None, move_until: int | None, for_keep: bool) -> dict:
    out = {}
    for year, value in (src or {}).items():
        y = int(year)
        if for_keep:
            if keep_from is None or y >= keep_from:
                out[year] = value
        else:
            if move_until is None or y <= move_until:
                out[year] = value
    return out


def _apply_season_pos(rec: dict, spec: dict) -> None:
    if not spec:
        return
    star = spec.get("*")
    for year, row in rec.get("s", {}).items():
        pos = spec.get(year, star)
        if pos and row:
            row[0] = pos


def apply_players(players: list[dict], overrides: dict | None = None) -> list[dict]:
    """Mutate a players.json-style list in place and return it."""
    ov = overrides or load_overrides()
    by_id = {p["i"]: p for p in players}

    for split in ov.get("splits", []):
        src = by_id.get(split["id"])
        if not src:
            continue
        keep_from = split.get("keepSeasonsFrom")
        move = split["move"]
        moved_seasons = {}
        kept_seasons = {}
        for year, row in src.get("s", {}).items():
            y = _season_year(year)
            if y <= move.get("seasonsUntil", -1):
                moved_seasons[year] = row
            elif keep_from is None or y >= keep_from:
                kept_seasons[year] = row
            else:
                kept_seasons[year] = row
        if moved_seasons:
            moved = {
                "i": move["id"],
                "n": move["n"],
                "c": move["c"],
                "d": move["d"],
                "p": move["p"],
                "v": _partition_map(src.get("v", {}), keep_from, move.get("seasonsUntil"), False),
                "s": moved_seasons,
                "e": [y for y in src.get("e", []) if y <= move.get("seasonsUntil", -1)],
                "lv": src.get("lv"),
            }
            if moved["lv"] is not None:
                moved_years = [int(y) for y in moved["v"]] or [int(y) for y in moved_seasons]
                moved["lv"] = min(moved["lv"], max(moved_years))
            # Replace any previous synthetic copy.
            players[:] = [p for p in players if p["i"] != move["id"]]
            players.append(moved)
            by_id[move["id"]] = moved
        src["s"] = kept_seasons
        src["v"] = _partition_map(src.get("v", {}), keep_from, move.get("seasonsUntil"), True)
        src["e"] = [y for y in src.get("e", []) if keep_from is None or y >= keep_from]
        src.update(split.get("keep", {}))
        if src.get("v"):
            src["lv"] = max(int(y) for y in src["v"])
        by_id[src["i"]] = src

    for pid, spec in ov.get("seasonPos", {}).items():
        rec = by_id.get(pid)
        if rec:
            _apply_season_pos(rec, spec)

    for pid, spec in ov.get("players", {}).items():
        rec = by_id.get(pid)
        if rec and spec.get("p"):
            rec["p"] = spec["p"]

    # Drop empty records left behind by a split.
    players[:] = [p for p in players if p.get("s")]
    players.sort(key=lambda p: p["n"])
    return players


def apply_simple(players: dict, overrides: dict | None = None) -> dict:
    """Championship / lower-league maps keyed by player id: {n,c,d,p,s}."""
    ov = overrides or load_overrides()
    for split in ov.get("splits", []):
        rec = players.get(split["id"])
        if rec:
            rec.update(split.get("keep", {}))
    for pid, spec in ov.get("players", {}).items():
        rec = players.get(pid)
        if rec and spec.get("p"):
            rec["p"] = spec["p"]
    return players


def _dump(path: str, data) -> None:
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, separators=(",", ":"), ensure_ascii=False)


def _league_of(row) -> str:
    return row[10] if len(row) > 10 else ""


def resplit_core_extra(core_path: str, extra_path: str) -> None:
    core = json.load(open(core_path, encoding="utf-8"))
    extra = json.load(open(extra_path, encoding="utf-8"))
    merged = {}
    for rec in core["players"] + extra["players"]:
        hit = merged.get(rec["i"])
        if not hit:
            merged[rec["i"]] = deepcopy(rec)
        else:
            hit["s"].update(rec["s"])
            hit["v"].update(rec.get("v", {}))
            hit["e"] = sorted(set(hit.get("e", []) + rec.get("e", [])))
            for key in ("n", "c", "d", "p", "lv"):
                if rec.get(key) not in (None, ""):
                    hit[key] = rec[key]
    players = apply_players(list(merged.values()))

    def part(leagues):
        recs = []
        for p in players:
            s = {k: r for k, r in p["s"].items() if _league_of(r) in leagues}
            if s:
                recs.append({**p, "s": s})
        return recs

    core["players"] = part(CORE_LEAGUES)
    extra["players"] = part(EXTRA_LEAGUES)
    if "meta" in core and "playerCount" in core["meta"]:
        core["meta"]["playerCount"] = len(players)
        core["meta"]["poolRows"] = sum(len(p["s"]) for p in players)
    _dump(core_path, core)
    _dump(extra_path, extra)
    print(f"patched {core_path}: {len(core['players'])} players")
    print(f"patched {extra_path}: {len(extra['players'])} players")


def patch_committed() -> None:
    resplit_core_extra(
        os.path.join(DATA, "players.json"),
        os.path.join(DATA, "players-extra.json"),
    )
    for name in ("championship.json", "leagues.json"):
        path = os.path.join(DATA, name)
        data = json.load(open(path, encoding="utf-8"))
        apply_simple(data["players"])
        _dump(path, data)
        print(f"patched {path}: {len(data['players'])} players")


if __name__ == "__main__":
    patch_committed()

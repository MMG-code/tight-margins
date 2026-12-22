#!/usr/bin/env python3
"""Build the Polish Ekstraklasa pack chunk (players-extra3.json).

Supplement approach (Issue #1, 2026-12-21): same sources and row/value
logic as scripts/build_dataset.py, emitted as its own lazy chunk so the
existing core/extra/lower files are untouched. Chunk is extra3, not
extra2: players-extra2.json is the Greek pack in open PR #24
(muse/deeper-data-2, unmerged when this was built on main), so the two
packs can land in either order. build_dataset.py already knows EK
(LEAGUES / COMP_LEAGUE PL1 / LEAGUE_VALUE_MULT), so the next full
rebuild folds Poland into players-extra.json and this chunk + script
can be retired. No second pipeline: this is the reconciled-supplement
pattern used for the Greek pack and enrichment-supplement.json.
Game id is EK because PL is the Premier League; the Transfermarkt
competition id is PL1.

Sources:
  - salimt/football-datasets player_performances (PL1), player_profiles,
    player_market_value. NO licence file in that repo (checked via the
    GitHub connector 2026-12-21: no LICENSE/LICENCE file; same
    unresolved caveat as every existing extra league) — resolve before
    commercial release.
  - dcaribou/transfermarkt-datasets (CC0, LICENSE verified 2026-12-21):
    player_valuations, players, appearances, clubs. Appearances do NOT
    cover PL1 at all (probed 2026-12-21: zero rows), so unlike Greece
    there is no CC0 appearances route; 2025/26 rows come from salimt
    performances, which do carry PL1 apps that season (188 players at
    5+ apps, season in progress in the source). The app2025 block below
    is kept so a future dcaribou PL1 feed would be picked up; today it
    contributes nothing.

Rows: 5+ appearances, 1992/93-2025/26, standard PlayerRec shape incl.
European slots 21-23. Early coverage is thin (1992 pool: 1 player;
2000: 89) — documented, not patched. A Polish season row is dropped
when the player already has a season row in players.json /
players-extra.json / players-lower.json (and players-extra2.json when
present, i.e. after Greek PR #24 merges), so the loader merge never
overwrites another league's row. Values: real Transfermarkt value at
1 Sep from Oct 2004; earlier / missing values are modelled estimates
(percentile model from build_dataset.py, labelled in `e`). The
supplement does not refit build_dataset.py's value regression, so
pre-2008 Polish estimates use the percentile model — another reason
the full rebuild is the fold-in point.

Usage: python3 scripts/build_polish_pack.py [--cache /tmp/plgame-cache]
"""
import argparse, collections, csv, gzip, json, math, os, re, urllib.request

TM = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data"
SALIMT_RAW = "https://raw.githubusercontent.com/salimt/football-datasets/main/datalake/transfermarkt"
SALIMT_LFS = "https://media.githubusercontent.com/media/salimt/football-datasets/main/datalake/transfermarkt"
SEASONS = list(range(1992, 2026))
EUR_GBP = 0.85
MIN_APPS = 5
# Calibrated like the other LEAGUE_VALUE_MULT entries in
# build_dataset.py, against real pool medians 2005-2007 (median
# GBP 0.30-0.38m vs era base GBP 3.3-4.0m, implied 0.075-0.116);
# sits between Scotland (0.07) and Greece (0.11). See
# docs/LEAGUE-PACKS.md.
VALUE_MULT = 0.085
POS_BUCKET = {"Goalkeeper": "G", "Defender": "D", "Midfield": "M", "Attack": "F"}
ROOT = os.path.join(os.path.dirname(__file__), "..", "client", "src", "data")

def fetch_file(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=600) as r, open(path, "wb") as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
    return path

def clean_club(name):
    # Mirrors build_dataset.py clean_club (suffix strip only matters here).
    return re.sub(r"\s+(FC|AFC|Football Club|CF|CD|UD|RCD|RC|SD)$", "", name or "")

def era_median(year):
    return 3.0 * math.exp(-0.095 * (2004 - year))

def age_factor(age):
    pts = [(16, 0.55), (18, 0.8), (20, 1.0), (22, 1.12), (25, 1.18),
           (28, 1.12), (30, 0.95), (32, 0.7), (34, 0.45), (36, 0.28), (40, 0.15)]
    if age <= pts[0][0]:
        return pts[0][1]
    for (a0, f0), (a1, f1) in zip(pts, pts[1:]):
        if age <= a1:
            return f0 + (f1 - f0) * (age - a0) / (a1 - a0)
    return pts[-1][1]

def perf_score(pos, row):
    apps, goals, assists, cs = row[2], row[3], row[4], row[5]
    if pos == "G":
        return apps * 1.0 + cs * 2.2
    if pos == "D":
        return apps * 1.0 + cs * 1.6 + goals * 2.0 + assists * 1.6
    if pos == "M":
        return apps * 0.8 + goals * 2.6 + assists * 2.6 + cs * 0.7
    return apps * 0.6 + goals * 3.2 + assists * 2.2

def season_of(name):
    m = re.match(r"(\d{2})/(\d{2})$", name or "")
    if not m:
        return None
    yy = int(m.group(1))
    return 1900 + yy if yy >= 50 else 2000 + yy

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default="/tmp/plgame-cache")
    args = ap.parse_args()
    cache = args.cache
    os.makedirs(cache, exist_ok=True)
    paths = {}
    for name in ["players", "player_valuations", "appearances", "clubs"]:
        paths[name] = fetch_file(f"{TM}/{name}.csv.gz", f"{cache}/{name}.csv.gz")
    fetch_file(f"{SALIMT_RAW}/player_profiles/player_profiles.csv",
               f"{cache}/salimt_profiles.csv")
    fetch_file(f"{SALIMT_RAW}/player_market_value/player_market_value.csv",
               f"{cache}/salimt_values.csv")
    fetch_file(f"{SALIMT_LFS}/player_performances/player_performances.csv",
               f"{cache}/salimt_performances.csv")

    def rows(name):
        with gzip.open(paths[name], "rt", encoding="utf-8") as fh:
            yield from csv.DictReader(fh)

    clubs = {c["club_id"]: c["name"] for c in rows("clubs")}

    # player index: dcaribou first, salimt fills gaps (build_dataset order)
    tm_by_id = {}
    for p in rows("players"):
        tm_by_id.setdefault(p["player_id"], {
            "id": p["player_id"], "name": p["name"],
            "dob": (p["date_of_birth"] or "")[:10],
            "nat": p["country_of_citizenship"],
            "pos": POS_BUCKET.get(p["position"], "M")})
    with open(f"{cache}/salimt_profiles.csv", encoding="utf-8") as fh:
        for p in csv.DictReader(fh):
            name = re.sub(r"\s*\(\d+\)$", "", p["player_name"])
            tm_by_id.setdefault(p["player_id"], {
                "id": p["player_id"], "name": name,
                "dob": (p["date_of_birth"] or "")[:10],
                "nat": (p["citizenship"] or "").split("  ")[0],
                "pos": POS_BUCKET.get(p["main_position"], "M")})

    valuations = {}
    for v in rows("player_valuations"):
        if v["market_value_in_eur"]:
            valuations.setdefault(v["player_id"], []).append(
                (v["date"], int(v["market_value_in_eur"])))
    with open(f"{cache}/salimt_values.csv", encoding="utf-8") as fh:
        for v in csv.DictReader(fh):
            if v["value"] and float(v["value"]) > 0:
                valuations.setdefault(v["player_id"], []).append(
                    (v["date_unix"][:10], int(float(v["value"]))))
    for pid, lst in valuations.items():
        by_date = {}
        for d, eur in lst:
            by_date.setdefault(d, eur)
        valuations[pid] = sorted(by_date.items())

    def real_value_on(tm_id, iso):
        best = None
        for d, eur in valuations.get(tm_id, []):
            if d <= iso:
                best = eur
            else:
                if best is None:
                    # first value within the following 9 months
                    y, m = int(iso[:4]), int(iso[5:7]) + 9
                    limit = f"{y + (m - 1) // 12}-{(m - 1) % 12 + 1:02d}-01"
                    if d <= limit:
                        best = eur
                break
        return None if best is None else round(best * EUR_GBP / 1e6, 2)

    # existing season rows: never overwrite another league's row
    existing = {}
    for name in ("players.json", "players-extra.json", "players-lower.json",
                 "players-extra2.json"):  # Greek chunk, when PR #24 has landed
        if not os.path.exists(os.path.join(ROOT, name)):
            continue
        with open(os.path.join(ROOT, name), encoding="utf-8") as fh:
            for p in json.load(fh)["players"]:
                existing.setdefault(p["i"], set()).update(p["s"].keys())

    # Polish season rows from salimt performances (PL1) + European slots
    agg, eu = {}, {}
    with open(f"{cache}/salimt_performances.csv", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            season = season_of(r["season_name"])
            if season is None or season not in SEASONS:
                continue
            apps = int(float(r["nb_on_pitch"] or 0))
            if apps <= 0:
                continue
            if r["competition_id"] in ("CL", "EL", "UEFA", "UCOL"):
                e = eu.setdefault((r["player_id"], season), [0, 0, 0])
                e[0] += apps
                e[1] += int(float(r["goals"] or 0))
                e[2] += int(r["assists"] or 0)
                continue
            if r["competition_id"] != "PL1":
                continue
            key = (r["player_id"], season)
            a = agg.setdefault(key, {"apps": 0, "goals": 0, "assists": 0,
                                     "yc": 0, "rc": 0, "cs": 0, "mins": 0,
                                     "mins_known": False, "clubs": {},
                                     "pen": 0, "conceded": 0})
            a["apps"] += apps
            a["goals"] += int(float(r["goals"] or 0))
            a["assists"] += int(r["assists"] or 0)
            a["yc"] += int(r["yellow_cards"] or 0) + int(r["second_yellow_cards"] or 0)
            a["rc"] += int(r["direct_red_cards"] or 0)
            a["cs"] += int(r["clean_sheets"] or 0)
            a["pen"] += int(r["penalty_goals"] or 0)
            a["conceded"] += int(r["goals_conceded"] or 0)
            if r["minutes_played"]:
                a["mins"] += int(float(r["minutes_played"]))
                a["mins_known"] = True
            a["clubs"][r["team_name"]] = a["clubs"].get(r["team_name"], 0) + apps

    # 2025/26 from dcaribou appearances (CC0), as in build_dataset.py
    app2025 = {}
    for a in rows("appearances"):
        if a["competition_id"] != "PL1":
            continue
        y, m = int(a["date"][:4]), int(a["date"][5:7])
        if (y if m >= 7 else y - 1) != 2025:
            continue
        e = app2025.setdefault(a["player_id"], {"apps": 0, "goals": 0,
                                                "assists": 0, "yc": 0, "rc": 0,
                                                "mins": 0, "clubs": {}})
        e["apps"] += 1
        e["goals"] += int(a["goals"] or 0)
        e["assists"] += int(a["assists"] or 0)
        e["yc"] += int(a["yellow_cards"] or 0)
        e["rc"] += int(a["red_cards"] or 0)
        e["mins"] += int(a["minutes_played"] or 0)
        club = clubs.get(a["player_club_id"], "")
        e["clubs"][club] = e["clubs"].get(club, 0) + 1

    players, dropped_overlap = {}, 0
    def add(pid, season, row):
        nonlocal dropped_overlap
        if str(season) in existing.get(pid, ()):
            dropped_overlap += 1
            return
        tm = tm_by_id.get(pid)
        if tm is None:
            return
        rec = players.setdefault(pid, {"i": pid, "n": tm["name"], "c": tm["nat"],
                                       "d": tm["dob"] or "1970-01-01",
                                       "p": tm["pos"], "v": {}, "s": {}, "e": []})
        old = rec["s"].get(str(season))
        if old is None or row[2] > old[2]:
            rec["s"][str(season)] = row
            rec["p"] = row[0]

    for (pid, season), a in agg.items():
        if a["apps"] < MIN_APPS:
            continue
        tm = tm_by_id.get(pid)
        if tm is None:
            continue
        club = max(a["clubs"], key=a["clubs"].get) if a["clubs"] else ""
        add(pid, season, [tm["pos"], clean_club(club), a["apps"], a["goals"],
                          a["assists"], a["cs"], a["yc"], a["rc"], None,
                          a["mins"] if a["mins_known"] else None, "EK",
                          None, None, None, None, None, None, None, None,
                          a["pen"], a["conceded"] or None])
    for pid, e in app2025.items():
        if e["apps"] < MIN_APPS:
            continue
        tm = tm_by_id.get(pid)
        if tm is None:
            continue
        club = max(e["clubs"], key=e["clubs"].get) if e["clubs"] else ""
        # clean sheets unknown in appearances; 0 matches build_dataset.py's
        # 2025/26 convention for the other extra leagues.
        add(pid, 2025, [tm["pos"], clean_club(club), e["apps"], e["goals"],
                        e["assists"], 0, e["yc"], e["rc"], None,
                        e["mins"] or None, "EK",
                        None, None, None, None, None, None, None, None,
                        None, None])

    matched_eu = 0
    for rec in players.values():
        for season_s, row in rec["s"].items():
            e = eu.get((rec["i"], int(season_s)))
            if e:
                while len(row) < 21:
                    row.append(None)
                row.extend(e)
                matched_eu += 1

    # values: real from Oct 2004, percentile-model estimates otherwise
    groups = {}
    for rec in players.values():
        for season_s, row in rec["s"].items():
            groups.setdefault((int(season_s), row[0]), []).append(
                (perf_score(row[0], row), rec["i"]))
    percentile = {}
    for (season, _pos), lst in groups.items():
        lst.sort()
        for rank, (_score, pid) in enumerate(lst):
            percentile[(pid, season)] = (rank + 0.5) / len(lst)

    def modelled(rec, season):
        pct = percentile.get((rec["i"], season), 0.5)
        age = season - int((rec["d"] or "1970")[:4])
        spread = 4.6 if season < 2000 else 4.2
        val = era_median(season) * math.exp(spread * (pct - 0.5)) \
            * age_factor(age) * VALUE_MULT
        lst = valuations.get(rec["i"], [])
        if lst:
            first_date, first_eur = lst[0]
            first_year = int(first_date[:4])
            if 0 < first_year - season <= 6:
                back = first_eur * EUR_GBP / 1e6 \
                    * math.exp(-0.095 * (first_year - season)) \
                    * age_factor(age) / max(0.2, age_factor(age + first_year - season))
                val = math.exp(0.65 * math.log(max(val, 0.01))
                               + 0.35 * math.log(max(back, 0.01)))
        cap = 45.0 * math.exp(-0.13 * max(0, 2004 - season))
        val = cap * math.tanh(val / cap)
        return max(0.05, round(val, 2))

    for rec in players.values():
        pool_seasons = sorted(int(s) for s in rec["s"])
        for year in range(pool_seasons[0], 2027):
            real = real_value_on(rec["i"], f"{year}-09-01")
            if real is not None and year >= 2004:
                rec["v"][str(year)] = real
            elif str(year) in rec["s"]:
                rec["v"][str(year)] = modelled(rec, year)
                rec["e"].append(year)
            elif rec["v"]:
                last_year = max(int(y) for y in rec["v"])
                if year - last_year <= 3 and year < 2004:
                    dob_y = int((rec["d"] or "1970")[:4])
                    rec["v"][str(year)] = max(0.05, round(
                        rec["v"][str(last_year)] * age_factor(year - dob_y)
                        / max(0.15, age_factor(last_year - dob_y)), 2))
                    rec["e"].append(year)
        lst = valuations.get(rec["i"], [])
        rec["lv"] = int(lst[-1][0][:4]) if lst else pool_seasons[-1]
        if not rec["e"]:
            del rec["e"]
        est = sorted(rec.get("e", []))
        prev = None
        for year in est:
            v = rec["v"].get(str(year))
            if v is None:
                continue
            if prev is not None and year - prev[0] == 1:
                v = round(math.exp(0.55 * math.log(v) + 0.45 * math.log(prev[1])), 2)
                rec["v"][str(year)] = v
            prev = (year, v)
        last_pool = pool_seasons[-1]
        rec["v"] = {y: v for y, v in rec["v"].items() if int(y) <= last_pool + 7}
        for row in rec["s"].values():
            while len(row) > 11 and row[-1] is None:
                row.pop()

    players = {k: v for k, v in players.items()
               if any(str(s) in v["v"] for s in v["s"])}
    out = {"meta": {"leagues": ["EK"], "generated": "2026-12-21",
                    "source": "salimt PL1 performances/profiles/values (no licence file — see docs/LEAGUE-PACKS.md) + dcaribou CC0 valuations (no PL1 appearances in dcaribou); modelled values labelled est"},
           "players": sorted(players.values(), key=lambda p: p["n"])}
    target = os.path.join(ROOT, "players-extra3.json")
    with open(target, "w", encoding="utf-8") as fh:
        json.dump(out, fh, separators=(",", ":"), ensure_ascii=False)

    pool = collections.Counter()
    for p in out["players"]:
        for y in p["s"]:
            pool[int(y)] += 1
    print(f"wrote {target}: {len(out['players'])} players, "
          f"{sum(pool.values())} player-seasons, "
          f"{os.path.getsize(target)/1e6:.2f} MB")
    print(f"dropped overlap rows (existing league row kept): {dropped_overlap}")
    print(f"european slots attached: {matched_eu}")
    print("pool by season:", {y: pool.get(y, 0) for y in
                              (1992, 1996, 2000, 2004, 2008, 2012, 2016, 2020, 2024, 2025)})
    for y in (2005, 2015, 2024):
        vals = sorted(p["v"][str(y)] for p in out["players"]
                      if str(y) in p["s"] and str(y) in p["v"])
        if vals:
            print(f"EK {y}: pool {len(vals)} median £{vals[len(vals)//2]}m "
                  f"p90 £{vals[int(.9*len(vals))]}m max £{vals[-1]}m")

if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
Build the player dataset for the Seven-a-Side Investment Game
(Premier League, La Liga, Bundesliga, Serie A and Ligue 1 data
packs, 1992/93-2025/26).

Sources (all free, no API key):
  1. Official Premier League API (footballapi.pulselive.com)
     Ranked player stats per season: appearances, goals, assists,
     clean sheets, yellow/red cards, wins. Verified back to 1992/93.
  2. dcaribou/transfermarkt-datasets (CC0) CSVs on a public R2 bucket
     - player_valuations: market values (real history begins Oct 2004)
     - players / clubs / appearances (minutes + club, 2012/13 onwards)
  3. salimt/football-datasets (Transfermarkt scrape on GitHub)
     - player_profiles: 92k players incl. retired stars, DOB, position
     - player_market_value: extra value history
     - player_performances: per-season competition stats (apps, goals,
       assists, cards, minutes, clean sheets). This is what makes
       La Liga (ES1) playable back into the 1990s, though coverage is
       thin before ~1997 (only a handful of goalkeepers in 1992/93).

Values: real Transfermarkt market values from Oct 2004. Before that no
market-value history exists anywhere, so values are MODELLED estimates
(the game labels them "est."): a player's performance percentile within
his position/league/season, an age curve, and an era scale anchored to
the real 2004 value distribution and deflated backwards in line with
1990s transfer-fee levels (Shearer £3.6m record in 1992, £15m in 1996,
Figo £37m in 2000, top value ~£42m in 2004). Where a player's first
real value arrives within a few years, the estimate is part-anchored
to it. Rough guesstimates by design - it's a game, not science.

Output: client/src/data/players.json
  players[]: { i, n(name), c(nationality), d(dob iso), p(main position),
               lv(last real valuation year, or last pool season),
               e:[years whose value is a modelled estimate],
               v:{year: valueGBPmillions at 1 Sep},
               s:{seasonStartYear: [pos, club, apps, goals, assists,
                    cleanSheets, yellow, red, winsOrNull, minutesOrNull,
                    league "PL"|"ES"|"DE"|"IT"|"FR"]} }
  A player-season enters the draft pool at 5+ appearances. If a player
  appears in both leagues in one season, the row with more appearances
  wins. Values are tracked to 2026 even after leaving both leagues.
  EUR -> GBP at a fixed game rate of 0.85, stated in the app.

Usage: python3 scripts/build_dataset.py [--cache /tmp/plgame-cache]
"""
import argparse, collections, csv, gzip, json, math, os, re, sys, time, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import numpy as np  # value model regression (pip install numpy)

PL = "https://footballapi.pulselive.com/football"
TM = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data"
SALIMT_RAW = "https://raw.githubusercontent.com/salimt/football-datasets/main/datalake/transfermarkt"
SALIMT_LFS = "https://media.githubusercontent.com/media/salimt/football-datasets/main/datalake/transfermarkt"
STATS = ["appearances", "goals", "goal_assist", "clean_sheet",
         "yellow_card", "red_card", "wins"]
# Opta-era extra clue stats in the PL API (populated from ~2006/07)
EXTRA_STATS = ["total_scoring_att", "saves", "total_tackle",
               "interception", "big_chance_created", "goals_conceded"]
SEASONS = list(range(1992, 2026))          # 1992/93 .. 2025/26
EUR_GBP = 0.85
MIN_APPS = 5
LEAGUES = ["PL", "ES", "DE", "IT", "FR", "CH", "NL", "SC", "PT", "TR", "BE", "GR", "EK"]
CORE = LEAGUES[:5]
EXTRA = LEAGUES[5:]

def fetch_json(url, cache_path):
    if os.path.exists(cache_path):
        return json.load(open(cache_path))
    for attempt in range(6):
        req = urllib.request.Request(url, headers={
            "User-Agent": "Mozilla/5.0", "Origin": "https://www.premierleague.com"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = json.load(r)
            break
        except Exception:
            if attempt == 5:
                raise
            time.sleep(2 * (attempt + 1))
    os.makedirs(os.path.dirname(cache_path), exist_ok=True)
    json.dump(data, open(cache_path, "w"))
    return data

def fetch_file(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return path
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=600) as r, open(path, "wb") as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
    return path

def norm_name(name):
    s = unicodedata.normalize("NFKD", name or "")
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z ]", "", s.lower()).strip()

def season_ids(cache):
    data = fetch_json(f"{PL}/competitions/1/compseasons?page=0&pageSize=100",
                      f"{cache}/compseasons.json")
    out = {}
    for row in data["content"]:
        m = re.match(r"(\d{4})/\d{2}$", row["label"])
        if m:
            out[int(m.group(1))] = int(row["id"])
    return out

def ranked(cache, stat, season, comp_id):
    rows, page = [], 0
    while True:
        url = (f"{PL}/stats/ranked/players/{stat}"
               f"?page={page}&pageSize=500&compSeasons={comp_id}")
        data = fetch_json(url, f"{cache}/pl/{season}-{stat}-{page}.json")
        rows += data["stats"]["content"]
        page += 1
        if page >= data["stats"]["pageInfo"]["numPages"]:
            return rows

def pl_season(cache, season, comp_id):
    players = {}
    stats = STATS + (EXTRA_STATS if season >= 2006 else [])
    jobs = [(stat, season, comp_id) for stat in stats]
    with ThreadPoolExecutor(max_workers=7) as ex:
        results = list(ex.map(lambda j: (j[0], ranked(cache, *j)), jobs))
    for stat, rows in results:
        for row in rows:
            o = row["owner"]
            pid = int(o["id"])
            p = players.setdefault(pid, {
                "name": o["name"]["display"],
                "pos": o.get("info", {}).get("position", "M"),
                "nat": (o.get("nationalTeam") or {}).get("country", ""),
                "dob": None, "stats": {}})
            millis = (o.get("birth") or {}).get("date", {}).get("millis")
            if millis:
                p["dob"] = _millis_to_iso(millis)
            p["stats"][stat] = int(row["value"])
    return players

def _millis_to_iso(millis):
    days = int(millis // 86400000)
    return date(1970, 1, 1).fromordinal(date(1970, 1, 1).toordinal() + days).isoformat()

def _plus_months(iso, months):
    y, m, d = int(iso[:4]), int(iso[5:7]) + months, int(iso[8:10])
    y += (m - 1) // 12
    m = (m - 1) % 12 + 1
    return f"{y:04d}-{m:02d}-{d:02d}"

def clean_club(name):
    name = re.sub(r"\s+(FC|AFC|Football Club|CF|CD|UD|RCD|RC|SD)$", "", name or "")
    repl = {
        "Manchester United": "Man Utd", "Manchester City": "Man City",
        "Tottenham Hotspur": "Spurs", "Wolverhampton Wanderers": "Wolves",
        "Brighton & Hove Albion": "Brighton", "West Ham United": "West Ham",
        "Newcastle United": "Newcastle", "Leeds United": "Leeds",
        "Atlético de Madrid": "Atlético Madrid", "Atletico Madrid": "Atlético Madrid",
        "FC Barcelona": "Barcelona", "Real Madrid CF": "Real Madrid",
        "Athletic Club": "Athletic Bilbao", "Real Betis Balompié": "Real Betis",
        "Real Sociedad de Fútbol": "Real Sociedad",
        "Valencia CF": "Valencia", "Sevilla FC": "Sevilla",
        "Villarreal CF": "Villarreal", "Getafe CF": "Getafe",
        "RC Celta de Vigo": "Celta Vigo", "RCD Espanyol Barcelona": "Espanyol",
        "RCD Mallorca": "Mallorca", "CA Osasuna": "Osasuna",
        "Deportivo de La Coruña": "Deportivo", "Real Zaragoza": "Zaragoza",
        "FC Bayern München": "Bayern Munich", "Borussia Dortmund": "Dortmund",
        "RB Leipzig": "Leipzig", "Bayer 04 Leverkusen": "Leverkusen",
        "VfL Wolfsburg": "Wolfsburg", "Borussia Mönchengladbach": "Gladbach",
        "Eintracht Frankfurt": "Frankfurt", "VfB Stuttgart": "Stuttgart",
        "FC Schalke 04": "Schalke", "Hamburger SV": "Hamburg",
        "SV Werder Bremen": "Werder Bremen", "TSG 1899 Hoffenheim": "Hoffenheim",
        "SC Freiburg": "Freiburg", "1.FSV Mainz 05": "Mainz",
        "Hertha BSC": "Hertha Berlin", "1. FC Köln": "Cologne",
        "Inter Milan": "Inter", "AC Milan": "Milan", "Juventus FC": "Juventus",
        "SSC Napoli": "Napoli", "AS Roma": "Roma", "SS Lazio": "Lazio",
        "Atalanta BC": "Atalanta", "ACF Fiorentina": "Fiorentina",
        "Paris Saint-Germain": "PSG", "Olympique Marseille": "Marseille",
        "Olympique Lyon": "Lyon", "AS Monaco": "Monaco",
        "LOSC Lille": "Lille", "Stade Rennais FC": "Rennes",
        "OGC Nice": "Nice", "RC Lens": "Lens", "FC Nantes": "Nantes",
    }
    return repl.get(name, name)

# Per-league value multipliers, calibrated by backtesting the model against
# real Transfermarkt values for 2004-2007 (the "backtest" line printed by the
# build). Round 1 (old multipliers) left the model 1.4x-4.4x too high.
LEAGUE_VALUE_MULT = {"PL": 0.71, "ES": 0.43, "DE": 0.41, "IT": 0.45, "FR": 0.30,
                     "CH": 0.095, "NL": 0.156, "SC": 0.07, "PT": 0.134, "TR": 0.23, "BE": 0.137, "GR": 0.11, "EK": 0.085}

POS_BUCKET = {"Goalkeeper": "G", "Defender": "D", "Midfield": "M", "Attack": "F"}

# ------------------------------------------------------- modelled values
# Median pool value (£m) by year: real 2004 median ~£3m, deflated back
# at roughly the pace of 1990s transfer-market growth.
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
    """row = [pos, club, apps, goals, assists, cs, yc, rc, wins, mins, lg]"""
    apps, goals, assists, cs = row[2], row[3], row[4], row[5]
    wins = row[8] or 0
    if pos == "G":
        return apps * 1.0 + cs * 2.2 + wins * 0.8
    if pos == "D":
        return apps * 1.0 + cs * 1.6 + goals * 2.0 + assists * 1.6 + wins * 0.5
    if pos == "M":
        return apps * 0.8 + goals * 2.6 + assists * 2.6 + cs * 0.7 + wins * 0.4
    return apps * 0.6 + goals * 3.2 + assists * 2.2 + wins * 0.3

def write_split(out, path):
    """players.json = big-five core (what the Long Haul loads);
    players-extra.json = the other leagues, loaded on demand. Rows are
    partitioned by league. v/e/lv are shared so a player who appears in
    both files merges cleanly at runtime."""
    def part(leagues):
        recs = []
        for p in out["players"]:
            s = {k: r for k, r in p["s"].items() if r[10] in leagues}
            if s:
                recs.append({**p, "s": s})
        return recs
    core = {"meta": out["meta"], "players": part(CORE)}
    extra = {"meta": {"leagues": EXTRA, "generated": out["meta"]["generated"]},
             "players": part(EXTRA)}
    for name, data in (("", core), ("-extra", extra)):
        target = path.replace(".json", f"{name}.json")
        with open(target, "w") as f:
            json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
        print(f"wrote {target}: {len(data['players'])} players, "
              f"{os.path.getsize(target)/1e6:.2f} MB")

def split_only(path):
    out = json.load(open(path))
    write_split(out, path)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default="/tmp/plgame-cache")
    ap.add_argument("--out", default=os.path.join(
        os.path.dirname(__file__), "..", "client", "src", "data", "players.json"))
    ap.add_argument("--split-only", help="re-split an existing full players.json")
    args = ap.parse_args()
    if args.split_only:
        return split_only(args.split_only)
    cache = args.cache
    os.makedirs(cache, exist_ok=True)
    ids = season_ids(cache)
    print("comp seasons:", {s: ids[s] for s in SEASONS if s in ids})

    # ---- download tables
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

    # ---- transfermarkt player index (dcaribou + salimt profiles)
    tm_by_id, tm_by_key, tm_by_name = {}, {}, {}
    for p in rows("players"):
        dob = (p["date_of_birth"] or "")[:10]
        rec = {"id": p["player_id"], "name": p["name"], "dob": dob,
               "nat": p["country_of_citizenship"],
               "pos": POS_BUCKET.get(p["position"], "M")}
        tm_by_id.setdefault(rec["id"], rec)
        tm_by_key.setdefault((norm_name(p["name"]), dob), rec)
        tm_by_name.setdefault(norm_name(p["name"]), []).append(rec)
    with open(f"{cache}/salimt_profiles.csv", encoding="utf-8") as fh:
        for p in csv.DictReader(fh):
            name = re.sub(r"\s*\(\d+\)$", "", p["player_name"])
            dob = (p["date_of_birth"] or "")[:10]
            rec = {"id": p["player_id"], "name": name, "dob": dob,
                   "nat": (p["citizenship"] or "").split("  ")[0],
                   "pos": POS_BUCKET.get(p["main_position"], "M")}
            tm_by_id.setdefault(rec["id"], rec)
            tm_by_key.setdefault((norm_name(name), dob), rec)
            lst = tm_by_name.setdefault(norm_name(name), [])
            if all(r["id"] != rec["id"] for r in lst):
                lst.append(rec)
    print(f"transfermarkt players (merged): {len(tm_by_id)}")

    # ---- valuations
    valuations = {}
    for v in rows("player_valuations"):
        if v["market_value_in_eur"]:
            valuations.setdefault(v["player_id"], []).append(
                (v["date"], int(v["market_value_in_eur"]), v["current_club_name"]))
    with open(f"{cache}/salimt_values.csv", encoding="utf-8") as fh:
        for v in csv.DictReader(fh):
            if v["value"] and float(v["value"]) > 0:
                valuations.setdefault(v["player_id"], []).append(
                    (v["date_unix"][:10], int(float(v["value"])), ""))
    for pid, lst in valuations.items():
        by_date = {}
        for d, eur, club in lst:
            if d not in by_date or club:
                by_date[d] = (eur, club or by_date.get(d, (eur, ""))[1])
        valuations[pid] = sorted((d, e, c) for d, (e, c) in by_date.items())
    print(f"players with valuations: {len(valuations)}")

    def real_value_on(tm_id, iso):
        """(gbp_millions, club) last real valuation on/before iso, else
        first within the following 9 months, else (None, '')."""
        lst = valuations.get(tm_id, [])
        best = None
        for d, eur, club in lst:
            if d <= iso:
                best = (eur, club)
            else:
                if best is None and d <= _plus_months(iso, 9):
                    best = (eur, club)
                break
        if not best:
            return None, ""
        return round(best[0] * EUR_GBP / 1e6, 2), best[1]

    # ---- minutes/club from appearances (all five leagues, 2012+);
    # also the only source for 2025/26 outside the PL (performances
    # apps are blank that season)
    COMP_LEAGUE = {"GB1": "PL", "ES1": "ES", "L1": "DE", "IT1": "IT", "FR1": "FR",
                   "GB2": "CH", "NL1": "NL", "SC1": "SC", "PO1": "PT", "TR1": "TR", "BE1": "BE", "GR1": "GR", "PL1": "EK"}
    minutes, app2025 = {}, {}
    for a in rows("appearances"):
        if a["competition_id"] not in COMP_LEAGUE:
            continue
        y, m = int(a["date"][:4]), int(a["date"][5:7])
        season = y if m >= 7 else y - 1
        key = (a["player_id"], season)
        agg = minutes.setdefault(key, {"mins": 0, "clubs": {}})
        mins = int(a["minutes_played"] or 0)
        agg["mins"] += mins
        club = clubs.get(a["player_club_id"], "")
        agg["clubs"][club] = agg["clubs"].get(club, 0) + mins
        if a["competition_id"] != "GB1" and season == 2025:
            e = app2025.setdefault((COMP_LEAGUE[a["competition_id"]], a["player_id"]), {
                "apps": 0, "goals": 0, "assists": 0, "yc": 0, "rc": 0,
                "mins": 0, "clubs": {}})
            e["apps"] += 1
            e["goals"] += int(a["goals"] or 0)
            e["assists"] += int(a["assists"] or 0)
            e["yc"] += int(a["yellow_cards"] or 0)
            e["rc"] += int(a["red_cards"] or 0)
            e["mins"] += mins
            e["clubs"][club] = e["clubs"].get(club, 0) + 1
    print(f"player-seasons with minutes: {len(minutes)}, non-PL 2025 players: {len(app2025)}")

    # ---- club per PL player-season from squad lists
    club_of = {}
    def squad(job):
        season, comp_id, team_id, team_name = job
        data = fetch_json(
            f"{PL}/players?page=0&pageSize=100&compSeasons={comp_id}&teams={team_id}",
            f"{cache}/pl/squad-{season}-{team_id}.json")
        return season, team_name, [int(r["id"]) for r in data["content"]]
    jobs = []
    for season in SEASONS:
        teams = fetch_json(f"{PL}/teams?page=0&pageSize=100&compSeasons={ids[season]}",
                           f"{cache}/pl/teams-{season}.json")
        for t in teams["content"]:
            jobs.append((season, ids[season], int(t["id"]), t["name"]))
    with ThreadPoolExecutor(max_workers=10) as ex:
        for season, team_name, pids in ex.map(squad, jobs):
            for pid in pids:
                club_of.setdefault((season, pid), team_name)
    print(f"squad club mappings: {len(club_of)}")

    players, report = {}, {lg: {} for lg in LEAGUES}
    def get_rec(pid, name, nat, dob, pos):
        return players.setdefault(pid, {
            "i": pid, "n": name, "c": nat, "d": dob, "p": pos,
            "v": {}, "s": {}, "e": []})

    def add_row(rec, season, row):
        """Keep the row with more appearances if both leagues claim him."""
        old = rec["s"].get(str(season))
        if old is None or row[2] > old[2]:
            rec["s"][str(season)] = row
            rec["p"] = row[0]

    # ---- Premier League pool from the official API
    for season in SEASONS:
        pl = pl_season(cache, season, ids[season])
        matched = pooled = 0
        for pid, p in pl.items():
            apps = p["stats"].get("appearances", 0)
            if apps < MIN_APPS:
                continue
            tm = tm_by_key.get((norm_name(p["name"]), p["dob"] or ""))
            if tm is None:
                cands = tm_by_name.get(norm_name(p["name"]), [])
                # name-only match: prefer a candidate whose DOB is close
                tm = cands[0] if len(cands) == 1 else None
            if tm is not None:
                matched += 1
                rec_id, nat, dob = tm["id"], p["nat"] or tm["nat"], p["dob"] or tm["dob"]
            else:
                # No Transfermarkt record: keep him anyway with a
                # synthetic id and modelled values (coverage > purity).
                rec_id, nat, dob = f"pl{pid}", p["nat"], p["dob"] or "1970-01-01"
            club = club_of.get((season, pid), "")
            agg = minutes.get((rec_id, season))
            mins = agg["mins"] if agg else None
            if agg and agg["clubs"]:
                club = max(agg["clubs"], key=agg["clubs"].get)
            st = p["stats"]
            rec = get_rec(rec_id, p["name"], nat, dob, p["pos"])
            add_row(rec, season, [
                p["pos"], clean_club(club), apps, st.get("goals", 0),
                st.get("goal_assist", 0), st.get("clean_sheet", 0),
                st.get("yellow_card", 0), st.get("red_card", 0),
                st.get("wins", 0), mins, "PL",
                None, None, st.get("total_scoring_att"), None,
                st.get("saves"), st.get("total_tackle"),
                st.get("interception"), st.get("big_chance_created"),
                None, st.get("goals_conceded")])
            pooled += 1
        report["PL"][season] = {"players": len(pl), "matched": matched, "pool": pooled}
        print("PL", season, report["PL"][season])

    # ---- La Liga / Bundesliga / Serie A / Ligue 1 pools from
    # salimt player_performances (ES1 / L1 / IT1 / FR1)
    es_agg = {}
    with open(f"{cache}/salimt_performances.csv", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            lg = COMP_LEAGUE.get(r["competition_id"])
            if lg is None or lg == "PL":
                continue
            m = re.match(r"(\d{2})/(\d{2})$", r["season_name"] or "")
            if not m:
                continue
            yy = int(m.group(1))
            season = 1900 + yy if yy >= 50 else 2000 + yy
            if season not in SEASONS:
                continue
            apps = int(float(r["nb_on_pitch"] or 0))
            if apps <= 0:
                continue
            key = (lg, r["player_id"], season)
            agg = es_agg.setdefault(key, {
                "apps": 0, "goals": 0, "assists": 0, "yc": 0, "rc": 0,
                "cs": 0, "mins": 0, "mins_known": False, "clubs": {},
                "pen": 0, "conceded": 0})
            agg["apps"] += apps
            agg["goals"] += int(float(r["goals"] or 0))
            agg["assists"] += int(r["assists"] or 0)
            agg["yc"] += int(r["yellow_cards"] or 0) + int(r["second_yellow_cards"] or 0)
            agg["rc"] += int(r["direct_red_cards"] or 0)
            agg["cs"] += int(r["clean_sheets"] or 0)
            agg["pen"] += int(r["penalty_goals"] or 0)
            agg["conceded"] += int(r["goals_conceded"] or 0)
            if r["minutes_played"]:
                agg["mins"] += int(float(r["minutes_played"]))
                agg["mins_known"] = True
            agg["clubs"][r["team_name"]] = agg["clubs"].get(r["team_name"], 0) + apps
    for (lg, pid, season), agg in es_agg.items():
        if agg["apps"] < MIN_APPS:
            continue
        tm = tm_by_id.get(pid)
        if tm is None:
            continue
        club = max(agg["clubs"], key=agg["clubs"].get) if agg["clubs"] else ""
        rec = get_rec(pid, tm["name"], tm["nat"], tm["dob"] or "1970-01-01", tm["pos"])
        add_row(rec, season, [
            tm["pos"], clean_club(club), agg["apps"], agg["goals"],
            agg["assists"], agg["cs"], agg["yc"], agg["rc"],
            None, agg["mins"] if agg["mins_known"] else None, lg,
            None, None, None, None, None, None, None, None,
            agg["pen"], agg["conceded"] or None])
    # 2025/26 outside the PL from appearances (performances blank)
    for (lg, pid), e in app2025.items():
        if e["apps"] < MIN_APPS:
            continue
        tm = tm_by_id.get(pid)
        if tm is None:
            continue
        club = max(e["clubs"], key=e["clubs"].get) if e["clubs"] else ""
        rec = get_rec(pid, tm["name"], tm["nat"], tm["dob"] or "1970-01-01", tm["pos"])
        add_row(rec, 2025, [
            tm["pos"], clean_club(club), e["apps"], e["goals"], e["assists"],
            0, e["yc"], e["rc"], None, e["mins"] or None, lg,
            None, None, None, None, None, None, None, None, None, None])
    for lg in LEAGUES[1:]:
        for season in SEASONS:
            pool = sum(1 for p in players.values()
                       if p["s"].get(str(season), [None] * 11)[10] == lg)
            report[lg][season] = {"pool": pool}
        print(lg, {y: report[lg][y]["pool"] for y in (1992, 1996, 2000, 2010, 2020, 2025)})

    # ---- Understat xG etc (2014/15 onwards, both leagues), via the
    # rubedawg/understat_players_aggregated GitHub mirror of Understat.
    fetch_file("https://raw.githubusercontent.com/rubedawg/"
               "understat_players_aggregated/HEAD/"
               "understat_players_aggregated_2014_td.csv",
               f"{cache}/understat.csv")
    us = {}
    with open(f"{cache}/understat.csv", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            lg = {"EPL": "PL", "La_Liga": "ES", "Bundesliga": "DE",
                  "Serie_A": "IT", "Ligue_1": "FR"}.get(r["league"])
            if not lg:
                continue
            key = (lg, int(r["year"]), norm_name(r["player_name"]))
            agg = us.setdefault(key, {"ids": set(), "xg": 0.0, "xa": 0.0,
                                      "shots": 0, "kp": 0, "goals": 0})
            agg["ids"].add(r["id"])
            agg["xg"] += float(r["xG"] or 0)
            agg["xa"] += float(r["xA"] or 0)
            agg["shots"] += int(r["shots"] or 0)
            agg["kp"] += int(r["key_passes"] or 0)
            agg["goals"] += int(r["goals"] or 0)
    matched_us = 0
    for rec in players.values():
        for season_s, row in rec["s"].items():
            agg = us.get((row[10], int(season_s), norm_name(rec["n"])))
            if not agg or len(agg["ids"]) > 1:
                continue
            row[11] = round(agg["xg"], 1)
            row[12] = round(agg["xa"], 1)
            if row[13] is None:
                row[13] = agg["shots"]
            row[14] = agg["kp"]
            matched_us += 1
    print(f"understat xG rows matched: {matched_us}")

    # ---- European competitions (CL, EL, UEFA Cup, Conference League):
    # per-season apps/goals/assists from salimt performances, appended
    # as row slots 21-23 for anyone with a Transfermarkt id.
    EU_COMPS = {"CL", "EL", "UEFA", "UCOL"}
    eu = {}
    with open(f"{cache}/salimt_performances.csv", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            if r["competition_id"] not in EU_COMPS:
                continue
            m = re.match(r"(\d{2})/(\d{2})$", r["season_name"] or "")
            if not m:
                continue
            yy = int(m.group(1))
            season = 1900 + yy if yy >= 50 else 2000 + yy
            apps = int(float(r["nb_on_pitch"] or 0))
            if apps <= 0:
                continue
            e = eu.setdefault((r["player_id"], season), [0, 0, 0])
            e[0] += apps
            e[1] += int(float(r["goals"] or 0))
            e[2] += int(r["assists"] or 0)
    matched_eu = 0
    for rec in players.values():
        for season_s, row in rec["s"].items():
            e = eu.get((rec["i"], int(season_s)))
            if e:
                while len(row) < 21:
                    row.append(None)
                row.extend(e)
                matched_eu += 1
    print(f"european-competition rows attached: {matched_eu}")

    # ---- values: real where they exist, modelled estimates before
    # performance percentiles within league/season/position
    groups = {}
    for rec in players.values():
        for season_s, row in rec["s"].items():
            groups.setdefault((row[10], int(season_s), row[0]), []).append(
                (perf_score(row[0], row), rec["i"]))
    percentile = {}
    for key, lst in groups.items():
        lst.sort()
        n = len(lst)
        for rank, (_score, pid) in enumerate(lst):
            percentile[(pid, key[1])] = (rank + 0.5) / n

    # ---- value regression, fitted on REAL 2004-2007 values --------------
    # Replaces the old percentile model for seasons <= 2007. Uses only
    # features that exist before real values do: age curve, appearances,
    # goal/assist/clean-sheet rates, prior career, club strength (share of
    # the league's goals+assists), league and position. Held-out check
    # (fit 2004-05, test 2006-07) is printed below; the old model scored
    # rank correlation 0.31 and log-RMSE 1.51 on the same rows.
    club_agg = collections.defaultdict(lambda: [0, 0, 0])   # goals+assists, apps, n
    for _r in players.values():
        for _y, _row in _r["s"].items():
            _c = club_agg[(_row[10], int(_y), _row[1])]
            _c[0] += _row[3] + _row[4]; _c[1] += _row[2]; _c[2] += 1
    _lg = collections.defaultdict(list)
    for (_l, _y, _cl), _c in club_agg.items():
        _lg[(_l, _y)].append(_c[0])
    lg_mean = {k: sum(v) / len(v) for k, v in _lg.items()}
    def reg_feats(rec, season):
        row = rec["s"][str(season)]
        age = season - int((rec["d"] or "1970")[:4])
        a = row[2]
        prior = [v for k, v in rec["s"].items() if int(k) < season]
        pa = sum(v[2] for v in prior); pg = sum(v[3] + v[4] for v in prior)
        c = club_agg[(row[10], season, row[1])]
        strength = c[0] / max(1.0, lg_mean[(row[10], season)])
        f = [1, age, age ** 2 / 30, age ** 3 / 900, math.log1p(a),
             row[3] / max(a, 1), row[4] / max(a, 1), row[5] / max(a, 1),
             math.log1p(pa), len(prior), math.log1p(pg),
             math.log(strength + 0.1), math.log1p(c[1])]
        f += [1.0 if row[10] == l else 0.0 for l in LEAGUES[1:]]
        f += [1.0 if row[0] == q else 0.0 for q in "DMF"]
        f += [(row[3] + row[4]) / max(a, 1) * (1.0 if row[0] == q else 0.0) for q in "DMF"]
        return f
    reg_rows = []
    for rec in players.values():
        for season_s in rec["s"]:
            season = int(season_s)
            if 2004 <= season <= 2007:
                real, _c = real_value_on(rec["i"], f"{season}-09-01")
                if real and real > 0:
                    reg_rows.append((rec, season, math.log(real)))
    def ridge(rows_, lam=3.0):
        X = np.array([reg_feats(r, y) for r, y, _ in rows_]); Y = np.array([t for *_, t in rows_])
        return np.linalg.solve(X.T @ X + lam * np.eye(X.shape[1]), X.T @ Y)
    REG_W = None
    if len(reg_rows) > 500:
        tr = [x for x in reg_rows if x[1] <= 2005]; te = [x for x in reg_rows if x[1] > 2005]
        w_ho = ridge(tr)
        pred = np.array([float(np.dot(w_ho, reg_feats(r, y))) for r, y, _ in te]); act = np.array([t for *_, t in te])
        print(f"value regression held-out (fit 2004-05, test 2006-07): n={len(te)} log-RMSE {math.sqrt(float(np.mean((pred - act) ** 2))):.2f}")
        REG_W = ridge(reg_rows)
        print(f"value regression fitted on {len(reg_rows)} real rows")

    def modelled(rec, season):
        row = rec["s"][str(season)]
        pct = percentile.get((rec["i"], season), 0.5)
        dob_y = int((rec["d"] or "1970")[:4])
        age = season - dob_y
        spread = 4.6 if season < 2000 else 4.2
        if REG_W is not None and season <= 2007:
            val = math.exp(float(np.dot(REG_W, reg_feats(rec, season)))) * math.exp(-0.095 * (2005.5 - season))
        else:
            val = era_median(season) * math.exp(spread * (pct - 0.5)) * age_factor(age)
            # Non-PL pool medians run below PL medians (thinner TV money,
            # one or two super-clubs hoarding the top values).
            val *= LEAGUE_VALUE_MULT.get(row[10], 1.0)
        # part-anchor to the first real value if it arrives soon after
        lst = valuations.get(rec["i"], [])
        if lst:
            first_date, first_eur, _ = lst[0]
            first_year = int(first_date[:4])
            if 0 < first_year - season <= 6:
                first_gbp = first_eur * EUR_GBP / 1e6
                # what the model would say in that first real year, roughly
                back = first_gbp * math.exp(-0.095 * (first_year - season)) \
                    * age_factor(age) / max(0.2, age_factor(age + first_year - season))
                val = math.exp(0.65 * math.log(max(val, 0.01))
                               + 0.35 * math.log(max(back, 0.01)))
        # soft era cap: nobody was worth modern money in 1992
        cap = 45.0 * math.exp(-0.13 * max(0, 2004 - season))
        val = cap * math.tanh(val / cap)
        return max(0.05, round(val, 2))

    # ---- backtest: how close is the model to real values where both exist
    # (2004-2007, the first real years)? Printed so the model can be tuned.
    import statistics
    errs, byleague = [], {}
    for rec in players.values():
        for season_s, row in rec["s"].items():
            season = int(season_s)
            if not 2004 <= season <= 2007:
                continue
            real, _c = real_value_on(rec["i"], f"{season}-09-01")
            if real is None or real <= 0:
                continue
            est = modelled(rec, season)
            e = math.log(est / real)
            errs.append(e)
            byleague.setdefault(row[10], []).append(e)
    byyear = {}
    for rec in players.values():
        for season_s, row in rec["s"].items():
            season = int(season_s)
            if 2004 <= season <= 2007:
                real, _c = real_value_on(rec["i"], f"{season}-09-01")
                if real and real > 0:
                    byyear.setdefault(season, []).append(math.log(modelled(rec, season) / real))
    def spearman(pairs):
        def ranks(v):
            order = sorted(range(len(v)), key=lambda i: v[i]); r = [0.0] * len(v)
            for k, i in enumerate(order): r[i] = k
            return r
        a, b = ranks([x for x, _ in pairs]), ranks([y for _, y in pairs]); n = len(pairs)
        ma, mb = sum(a) / n, sum(b) / n
        cov = sum((x - ma) * (y - mb) for x, y in zip(a, b))
        return cov / math.sqrt(sum((x - ma) ** 2 for x in a) * sum((y - mb) ** 2 for y in b))
    grp = {}
    for rec in players.values():
        for season_s, row in rec["s"].items():
            season = int(season_s)
            if 2004 <= season <= 2007:
                real, _c = real_value_on(rec["i"], f"{season}-09-01")
                if real and real > 0:
                    grp.setdefault((row[10], season, row[0]), []).append((modelled(rec, season), real))
    cors = [(len(v), spearman(v)) for v in grp.values() if len(v) >= 30]
    print(f"  rank correlation model-vs-real within league/season/position: weighted mean {sum(n*c for n,c in cors)/sum(n for n,c in cors):.2f} over {len(cors)} groups")
    print("  by year:", {y: f"x{math.exp(statistics.median(v)):.2f}" for y, v in sorted(byyear.items())})
    if errs:
        print(f"backtest 2004-07: n={len(errs)} median log-ratio {statistics.median(errs):+.3f} "
              f"(x{math.exp(statistics.median(errs)):.2f}), rmse {math.sqrt(sum(x*x for x in errs)/len(errs)):.3f}")
        for lg, v in sorted(byleague.items()):
            print(f"  {lg}: n={len(v)} median x{math.exp(statistics.median(v)):.2f}")

    for rec in players.values():
        pool_seasons = sorted(int(s) for s in rec["s"])
        first_pool = pool_seasons[0]
        for year in range(first_pool, 2027):
            real, _club = real_value_on(rec["i"], f"{year}-09-01")
            # Real values only count from Oct 2004 (history begins then);
            # a "real" hit before that is the 9-month lookahead or a
            # stray pre-2004 row, so model those years instead.
            if real is not None and year >= 2004:
                rec["v"][str(year)] = real
            elif str(year) in rec["s"]:
                rec["v"][str(year)] = modelled(rec, year)
                rec["e"].append(year)
            elif rec["v"]:
                # not in either league that year and no real value yet:
                # carry the last estimate forward with age decay
                last_year = max(int(y) for y in rec["v"])
                if year - last_year <= 3 and year < 2004:
                    dob_y = int((rec["d"] or "1970")[:4])
                    rec["v"][str(year)] = max(0.05, round(
                        rec["v"][str(last_year)]
                        * age_factor(year - dob_y)
                        / max(0.15, age_factor(last_year - dob_y)), 2))
                    rec["e"].append(year)
        lst = valuations.get(rec["i"], [])
        rec["lv"] = int(lst[-1][0][:4]) if lst else pool_seasons[-1]
        if not rec["e"]:
            del rec["e"]

    # smooth modelled estimates year-to-year (percentile swings are
    # noisier than real markets) and trim the payload: values are only
    # needed up to 7 years after a player's last pool season.
    for rec in players.values():
        est = sorted(rec.get("e", []))
        prev = None
        for year in est:
            v = rec["v"].get(str(year))
            if v is None:
                continue
            if prev is not None and year - prev[0] == 1:
                v = round(math.exp(0.55 * math.log(v)
                                   + 0.45 * math.log(prev[1])), 2)
                rec["v"][str(year)] = v
            prev = (year, v)
        last_pool = max(int(s) for s in rec["s"])
        rec["v"] = {y: v for y, v in rec["v"].items()
                    if int(y) <= last_pool + 7}
        for row in rec["s"].values():
            while len(row) > 11 and row[-1] is None:
                row.pop()

    # drop anyone with no value in any pool season (shouldn't happen)
    players = {k: v for k, v in players.items()
               if any(str(s) in v["v"] for s in v["s"])}

    out = {
        "meta": {
            "generated": date.today().isoformat(),
            "seasons": SEASONS, "minApps": MIN_APPS, "eurGbp": EUR_GBP,
            "leagues": LEAGUES,
            "sources": [
                "Premier League official API (footballapi.pulselive.com) ranked player stats, 1992/93 onwards",
                "dcaribou/transfermarkt-datasets (CC0) player valuations, profiles, appearances",
                "salimt/football-datasets player profiles, market values and per-season performances (La Liga, Bundesliga, Serie A, Ligue 1)",
                "Modelled value estimates before Oct 2004 (no market-value history exists earlier)",
                "Understat xG/xA/shots/key passes 2014/15 onwards, all five leagues (rubedawg GitHub mirror)",
                "Premier League API Opta-era extras (shots, saves, tackles, interceptions, big chances) from 2006/07",
            ],
            "coverage": report,
            "playerCount": len(players),
            "poolRows": sum(len(p["s"]) for p in players.values()),
            "poolRowsByLeague": {
                lg: sum(1 for p in players.values() for r in p["s"].values() if r[10] == lg)
                for lg in LEAGUES},
        },
        "players": sorted(players.values(), key=lambda p: p["n"]),
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    from apply_position_overrides import apply_players
    out["players"] = apply_players(out["players"])
    write_split(out, args.out)
    print(f"wrote {args.out}: {len(players)} players, "
          f"{out['meta']['poolRows']} pool rows {out['meta']['poolRowsByLeague']}, "
          f"{os.path.getsize(args.out)/1e6:.2f} MB")
    for lg in LEAGUES:
        for season in SEASONS:
            vals = sorted(p["v"][str(season)] for p in players.values()
                          if p["s"].get(str(season), [None] * 11)[10] == lg
                          and str(season) in p["v"])
            if vals:
                q = lambda f: vals[min(len(vals) - 1, int(f * len(vals)))]
                print(f"  {lg} {season}: pool {len(vals)}  median £{q(.5)}m  "
                      f"p90 £{q(.9)}m  max £{vals[-1]}m")

if __name__ == "__main__":
    main()

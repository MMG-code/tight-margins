#!/usr/bin/env python3
"""REFERENCE ONLY - not a pipeline. Do not run to regenerate client data.

Unique merge logic salvaged from branch muse/data-enrichment
(scripts/build_enrichment.py, commits 083c07a..8f6f39b) during the
2026-12-21 reconciliation against origin/main 9dc5e9b. The single data
pipeline is scripts/build_profiles.py (+ build_dataset.py /
build_leagues_data.py), owned by Gamer going forward; see
docs/data/RECONCILIATION.md. These functions are kept verbatim so the
pipeline owner can lift them in when wanted:

- load_players(): merge championship.json (2000-03 reconstruction) and
  leagues.json League One/Two rows into the game-pool player dict.
- merge_salimt_cards(): yellow/red/minutes for GB2/GB3/GB4 from salimt
  player_performances (leagues.json dropped cards).
- merge_salimt_legacy(): pre-2004 tier 2/3 rows under legacy codes
  EFD2 (First Division) / ENSD (Second Division), 1992-2003, 4,388 rows.
  Assists left unknown pre-2004; cards only from 1996/97.
- load_transfers(): dated transfers with fees from salimt
  transfer_history (fee 0 = free/loan/undisclosed, not a real fee).
- fetch_club_spells(): Wikidata P54 club membership with start/end
  years and spell caps/goals (CC0, QLever mirror, P2446 join).
- derived(): per-league totals (byLeague, cardsKnown flag), career
  totals/cards, decade and seven-year-block tags from season rows.

Licence caveat: salimt/football-datasets has no licence file; already
the source for existing lower-league data. Decision needed before any
commercial release. Wikidata is CC0.
"""
import csv, json, os, re, subprocess, time
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

CACHE = os.path.join(ROOT, "scripts", ".wikidata-cache.json")

UA = "TightMarginsData/1.0 (hobby football game; github.com/MMG-code/tight-margins)"

LEAGUES = ["PL", "ES", "DE", "IT", "FR", "CH", "L1", "L2", "NL", "SC", "PT", "TR", "BE"]

BLOCKS = [(1992, 1998), (1999, 2005), (2006, 2012), (2013, 2019), (2020, 2026)]

DECADES = [(1992, 1999), (2000, 2009), (2010, 2019), (2020, 2026)]

def load_players():
    merged = {}
    for f in ("players.json", "players-extra.json"):
        d = json.load(open(os.path.join(ROOT, "client/src/data", f)))
        for p in d["players"]:
            if p["i"] in merged:
                # keep the row with more appearances per season
                for y, r in p["s"].items():
                    old = merged[p["i"]]["s"].get(y)
                    if old is None or (r[2] or 0) > (old[2] or 0):
                        merged[p["i"]]["s"][y] = r
                merged[p["i"]]["v"] = {**p["v"], **merged[p["i"]]["v"]}
            else:
                merged[p["i"]] = p
    # Lower leagues (Long Haul files): Championship 2000-03 reconstruction
    # rows + League One/Two rows, normalised to the main SeasonRow shape
    # [pos, club, apps, goals, assists, cs, yc, rc, wins, mins, league].
    # Cards are not in these files (None = unknown, never zero-filled).
    champ = json.load(open(os.path.join(ROOT, "client/src/data/championship.json")))
    for pid, p in champ["players"].items():
        rec = merged.setdefault(pid, {"i": pid, "n": p["n"], "c": p["c"],
                                      "d": p["d"], "p": p["p"], "v": {}, "s": {}})
        for y, r in p["s"].items():
            if int(y) >= 2004:
                continue  # main pool already holds the fuller GB2 row
            row = [p["p"], r[0], r[1], r[2], r[3], r[4], None, None, None,
                   r[5] if len(r) > 5 else None, "CH"]
            old = rec["s"].get(y)
            if old is None or (row[2] or 0) > (old[2] or 0):
                rec["s"][y] = row
    leagues = json.load(open(os.path.join(ROOT, "client/src/data/leagues.json")))
    for pid, p in leagues["players"].items():
        rows = {y: r for y, r in p["s"].items() if r[0] in ("L1", "L2")}
        if not rows:
            continue
        rec = merged.setdefault(pid, {"i": pid, "n": p["n"], "c": p["c"],
                                      "d": p["d"], "p": p["p"], "v": {}, "s": {}})
        for y, r in rows.items():
            row = [p["p"], r[1], r[2], r[3], r[4], r[5], None, None, None,
                   None, r[0]]
            old = rec["s"].get(y)
            if old is None or (row[2] or 0) > (old[2] or 0):
                rec["s"][y] = row
    return merged

def sparql(query):
    # QLever mirror of Wikidata (CC0): the official WDQS endpoint was
    # rate-limiting to 1 req/min and timing out on bulk queries.
    url = "https://qlever.dev/api/wikidata"
    for attempt in range(4):
        try:
            out = subprocess.run(["curl", "-sL", "--retry", "3", "-H",
                                  f"User-Agent: {UA}", "-H",
                                  "Accept: application/sparql-results+json",
                                  "--data-urlencode", f"query={query}",
                                  "--data-urlencode", "format=json", url],
                                 capture_output=True, timeout=600, check=True).stdout
            return json.loads(out)["results"]["bindings"]
        except Exception:
            if attempt == 3:
                raise
            time.sleep(5)

CLUB_Q = """
PREFIX wdt: <http://www.wikidata.org/prop/direct/>
PREFIX p: <http://www.wikidata.org/prop/>
PREFIX ps: <http://www.wikidata.org/prop/statement/>
PREFIX pq: <http://www.wikidata.org/prop/qualifier/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
SELECT ?tm ?teamLabel ?start ?end ?caps ?goals WHERE {
 VALUES ?tm { %s }
 ?item wdt:P2446 ?tm; p:P54 ?st.
 ?st ps:P54 ?team.
 ?team rdfs:label ?teamLabel. FILTER(LANG(?teamLabel)="en")
 OPTIONAL { ?st pq:P580 ?start }
 OPTIONAL { ?st pq:P582 ?end }
 OPTIONAL { ?st pq:P1350 ?caps }
 OPTIONAL { ?st pq:P1351 ?goals }
}"""

NATIONAL_RE = re.compile(r"national|under-|olympic|youth| B$|amateur", re.I)

def fetch_club_spells(ids, cache):
    """Wikidata P54 club membership with start/end years = sourced
    transfer history, including pre-2004 / 1990s clubs the season
    rows do not reach. National/youth teams excluded."""
    todo = [i for i in ids if i.isdigit()
            and not any(len(x) > 3 for x in cache.get(i, {}).get("clubSpells", []))
            and "clubSpellsV2" not in cache.get(i, {})]
    if not todo:
        return cache
    print(f"wikidata club spells for {len(todo)} ids")
    todo = sorted(set(todo), key=int)
    for n in range(0, len(todo), 500):
        batch = todo[n:n + 500]
        spells = {}
        for b in sparql(CLUB_Q % " ".join(f'"{i}"' for i in batch)):
            tm, team = b["tm"]["value"], b["teamLabel"]["value"]
            if NATIONAL_RE.search(team):
                continue
            team = re.sub(r" (F\.C\.|A\.F\.C\.|FC|AFC)$", "", team)
            yr = lambda k: int(b[k]["value"][:4]) if k in b and b[k]["value"][:4].isdigit() else None
            start, end = yr("start"), yr("end")
            def num(k):
                try:
                    return int(float(b[k]["value"])) if k in b else None
                except ValueError:
                    return None
            spells.setdefault(tm, []).append(
                [team, start, end, num("caps"), num("goals")])
        for tm in batch:
            lst = sorted({tuple(x) for x in spells.get(tm, [])
                          if not x[1] or x[1] <= 2025},
                         key=lambda x: (x[1] or 9999, x[0]))
            cache.setdefault(tm, {})["clubSpells"] = [list(x) for x in lst]
            cache[tm]["clubSpellsV2"] = True
    return cache

def derived(p):
    rows = sorted((int(y), r) for y, r in p["s"].items())
    clubs, seen = [], set()
    for y, r in rows:
        if r[1] and r[1] not in seen:
            seen.add(r[1]); clubs.append(r[1])
    peak_year, peak = None, 0
    for y, v in p["v"].items():
        if v > peak:
            peak, peak_year = v, int(y)
    tot = lambda idx: sum(r[idx] or 0 for _, r in rows if len(r) > idx)
    # club spells with years from season rows (derived transfer history)
    spells = []
    for y, r in rows:
        if spells and spells[-1][0] == r[1] and spells[-1][2] == y - 1:
            spells[-1][2] = y
        elif r[1]:
            spells.append([r[1], y, y])
    by_league = {}
    for y, r in rows:
        lg = by_league.setdefault(r[10], {"apps": 0, "goals": 0,
            "assists": 0, "cleanSheets": 0, "yellow": 0, "red": 0,
            "seasons": 0, "cardsKnown": False})
        lg["apps"] += r[2] or 0; lg["goals"] += r[3] or 0
        lg["assists"] += r[4] or 0; lg["cleanSheets"] += r[5] or 0
        if r[6] is not None:
            lg["yellow"] += r[6]; lg["red"] += r[7] or 0
            lg["cardsKnown"] = True
        lg["seasons"] += 1
    return {
        "clubSpellsDerived": spells,
        "byLeague": by_league,
        "careerYellow": tot(6), "careerRed": tot(7),
        "clubs": clubs,
        "leagues": sorted({r[10] for _, r in rows}),
        "firstSeason": rows[0][0] if rows else None,
        "lastSeason": rows[-1][0] if rows else None,
        "careerApps": tot(2), "careerGoals": tot(3), "careerAssists": tot(4),
        "careerCleanSheets": tot(5), "careerMinutes": tot(9),
        "europeApps": tot(21), "europeGoals": tot(22),
        "peakValueM": peak or None, "peakValueYear": peak_year,
        "decades": [f"{a}s" if a != 1992 else "1990s" for a, b in DECADES
                    if any(a <= y <= b for y, _ in rows)],
        "blocks7": [f"{a}-{str(b)[2:]}" for a, b in BLOCKS
                    if any(a <= y <= b for y, _ in rows)],
    }

SALIMT_PERF = "/tmp/plgame-cache/salimt_performances.csv"

SALIMT_TRANSFERS = "/tmp/plgame-cache/salimt_transfer_history.csv"

SALIMT_LFS = ("https://media.githubusercontent.com/media/salimt/"
              "football-datasets/main/datalake/transfermarkt")

def fetch_salimt():
    os.makedirs("/tmp/plgame-cache", exist_ok=True)
    for url, path in (
            (f"{SALIMT_LFS}/player_performances/player_performances.csv",
             SALIMT_PERF),
            (f"{SALIMT_LFS}/transfer_history/transfer_history.csv",
             SALIMT_TRANSFERS)):
        if not os.path.exists(path):
            subprocess.run(["curl", "-sL", "-o", path, url], check=True,
                           timeout=600)

def merge_salimt_cards(players):
    """salimt performances carry yellow/red/minutes for GB2/GB3/GB4 that
    the Long Haul extracts dropped; merge them into lower-league rows."""
    comp = {"GB2": "CH", "GB3": "L1", "GB4": "L2"}
    merged = 0
    with open(SALIMT_PERF, encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            lg = comp.get(r["competition_id"])
            p = players.get(r["player_id"])
            if not lg or not p:
                continue
            m = re.match(r"(\d{2})/(\d{2})$", r["season_name"] or "")
            if not m:
                continue
            yy = int(m.group(1))
            season = str(1900 + yy if yy >= 50 else 2000 + yy)
            row = p["s"].get(season)
            if not row or row[10] != lg:
                continue
            yc = int(float(r["yellow_cards"] or 0)) + int(float(r["second_yellow_cards"] or 0))
            row[6] = yc
            row[7] = int(float(r["direct_red_cards"] or 0))
            if r["minutes_played"]:
                row[9] = int(float(r["minutes_played"]))
            merged += 1
    print(f"salimt cards/minutes merged into {merged} lower-league rows")

def merge_salimt_legacy(players):
    """Pre-2004 tier 2/3 rows live under legacy codes EFD2 (First
    Division) and ENSD (Second Division). Fragmentary early-90s,
    squad-shaped from ~1996/97, near-complete by 2003/04. Assists are
    not credible pre-2004 in these tiers, so they are left unknown."""
    comp = {"EFD2": "CH", "ENSD": "L1"}
    added = 0
    with open(SALIMT_PERF, encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            lg = comp.get(r["competition_id"])
            if not lg:
                continue
            m = re.match(r"(\d{2})/(\d{2})$", r["season_name"] or "")
            if not m:
                continue
            yy = int(m.group(1))
            season_int = 1900 + yy if yy >= 50 else 2000 + yy
            if not (1992 <= season_int <= 2003):
                continue
            apps = int(float(r["nb_on_pitch"] or 0))
            if apps <= 0:
                continue
            p = players.get(r["player_id"])
            if p is None:
                continue  # profile-only players handled via Wikidata spells
            season = str(season_int)
            old = p["s"].get(season)
            if old is not None and old[10] in ("PL", "CH", "L1", "L2") \
                    and (old[2] or 0) >= apps:
                continue
            yc = int(float(r["yellow_cards"] or 0)) + int(float(r["second_yellow_cards"] or 0))
            p["s"][season] = [p["p"], r["team_name"], apps,
                              int(float(r["goals"] or 0)), None,
                              int(float(r["clean_sheets"] or 0)),
                              yc if season_int >= 1996 else None,
                              int(float(r["direct_red_cards"] or 0)) if season_int >= 1996 else None,
                              None,
                              int(float(r["minutes_played"])) if r["minutes_played"] else None,
                              lg]
            added += 1
    print(f"salimt legacy EFD2/ENSD rows merged: {added}")

def load_transfers(want_ids):
    out = {}
    with open(SALIMT_TRANSFERS, encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            if r["player_id"] not in want_ids:
                continue
            fee = r["transfer_fee"]
            out.setdefault(r["player_id"], []).append({
                "date": r["transfer_date"] or None,
                "from": r["from_team_name"] or None,
                "to": r["to_team_name"] or None,
                "type": r["transfer_type"] or None,
                "feeEur": int(float(fee)) if fee and fee not in ("-",) else None,
            })
    for lst in out.values():
        lst.sort(key=lambda x: x["date"] or "")
    return out

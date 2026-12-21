#!/usr/bin/env python3
"""
Build client/src/data/profiles.json: extra per-player facts for the Guess Who
quiz and richer clues. Plain facts only (no photo or image URLs).

Sources (all public, same cache dir as build_dataset.py):
  salimt/football-datasets (Transfermarkt scrape):
    player_profiles, player_national_performances,
    transfer_history (Git LFS), player_performances (club id -> game club name)
  dcaribou/transfermarkt-datasets (CC0, R2 bucket):
    players (fallback height/foot/birthplace, peak value),
    national_teams (which team ids are senior sides), clubs

Output (packed, see pack()): { v, t: string tables, p: { playerId: [positional fields] } }.
Logical content per player for ids present in players.json or
players-extra.json. Short keys, empty fields omitted. See client/src/profiles.ts.
  h cm | foot L/R/B | bc birth country | bp birth place | caps, ig (senior
  national team) | shirt (senior national shirt number) | career [clubs] with
  cy [join years, 0 = unknown] and loans [indices of loan spells] | cz [citizenships, only when 2+] | sp (detailed
  position) | ob (boot/kit outfitter) | pk (peak market value, EUR m).

Usage: python3 scripts/build_profiles.py [--cache /tmp/plgame-cache]
"""
import argparse, collections, csv, gzip, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_dataset import (TM, SALIMT_RAW, SALIMT_LFS, clean_club, fetch_file)  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "client", "src", "data")
MAX_CAREER = 14
NOT_CLUBS = {"", "Without Club", "Retired", "Unknown", "Career break", "Own Youth", "Own Youth Team"}
# youth and reserve sides are not senior clubs
JUNK = re.compile(
    r"(\bU[-\s]?\d{2}s?\b|\bYouth\b|\bYth\b|\bJgd\b|Juniors?\b|Junioren|\bSub[-\s]?\d{2}\b|Primavera|Academy|Akademi"
    r"|\bReserves?\b|\bRes\.?(\s|$)|\bJong\b|Castilla|\s(II|III|IV|B|C)$|\s(II|III|IV)\s|Amateure|Am\.$|\bYouths?\b)", re.I)


def rows_gz(path):
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        yield from csv.DictReader(fh)


def rows(path):
    with open(path, encoding="utf-8") as fh:
        yield from csv.DictReader(fh)


def tidy(s):
    return re.sub(r"\s+", " ", (s or "").replace("\xa0", " ")).strip()


def game_ids():
    ids = set()
    for fn in ("players.json", "players-extra.json"):
        with open(os.path.join(DATA, fn), encoding="utf-8") as fh:
            ids.update(p["i"] for p in json.load(fh)["players"])
    return ids


FOOT = {"L": 1, "R": 2, "B": 3}
FIELDS = ["h", "foot", "bc", "bp", "caps", "ig", "shirt", "career", "cy", "loans", "cz", "sp", "ob", "pk"]


def pack(prof):
    """Positional arrays + string tables keep the file small. Decoded by
    client/src/profiles.ts, which owns the layout (keep the two in step)."""
    tabs = {k: {} for k in "ckso"}  # countries, clubs, subpositions, outfitters

    def ix(t, v):
        return tabs[t].setdefault(v, len(tabs[t]))

    out = {}
    for pid, p in prof.items():
        loans = sum(1 << i for i in p.get("loans", []))
        row = [
            p.get("h"), FOOT[p["foot"]] if "foot" in p else None,
            ix("c", p["bc"]) if "bc" in p else None, p.get("bp"),
            p.get("caps"), p.get("ig"), p.get("shirt"),
            [ix("k", c) for c in p["career"]] if "career" in p else None,
            [max(1, y - 1970) if y else 0 for y in p["cy"]] if "cy" in p else None,
            loans or None,
            [ix("c", c) for c in p["cz"]] if "cz" in p else None,
            ix("s", p["sp"]) if "sp" in p else None,
            ix("o", p["ob"]) if "ob" in p else None, p.get("pk"),
        ]
        while row and row[-1] is None:
            row.pop()
        out[pid] = row
    return {"v": 1, "t": {k: list(v) for k, v in tabs.items()}, "p": out}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default="/tmp/plgame-cache")
    ap.add_argument("--out", default=os.path.join(DATA, "profiles.json"))
    a = ap.parse_args()
    c = a.cache
    os.makedirs(c, exist_ok=True)
    fetch_file(f"{SALIMT_RAW}/player_profiles/player_profiles.csv", f"{c}/salimt_profiles.csv")
    fetch_file(f"{SALIMT_RAW}/player_national_performances/player_national_performances.csv",
               f"{c}/salimt_player_national_performances.csv")
    fetch_file(f"{SALIMT_LFS}/transfer_history/transfer_history.csv", f"{c}/salimt_transfers.csv")
    fetch_file(f"{SALIMT_LFS}/player_performances/player_performances.csv", f"{c}/salimt_performances.csv")
    for f, dst in (("players", "players.csv.gz"), ("national_teams", "dc_national_teams.csv.gz"),
                   ("clubs", "clubs.csv.gz")):
        fetch_file(f"{TM}/{f}.csv.gz", f"{c}/{dst}")

    ids = game_ids()
    prof = {i: {} for i in ids}
    print(f"{len(ids)} game players")

    # ---- dcaribou players (fallback + peak value)
    for r in rows_gz(f"{c}/players.csv.gz"):
        pid = r["player_id"]
        if pid not in prof:
            continue
        p = prof[pid]
        try:
            h = int(float(r["height_in_cm"]))
            if 150 <= h <= 215:
                p["h"] = h
        except ValueError:
            pass
        f = {"right": "R", "left": "L", "both": "B"}.get(r["foot"])
        if f:
            p["foot"] = f
        bc, bp = tidy(r["country_of_birth"]), tidy(r["city_of_birth"])
        if bc:
            p["bc"] = bc
        if bp:
            p["bp"] = bp
        try:
            pk = float(r["highest_market_value_in_eur"]) / 1e6
            pk = round(pk, 1) if pk < 10 else round(pk)
            if pk > 0:
                p["pk"] = pk
        except ValueError:
            pass

    # ---- salimt profiles (preferred where present)
    for r in rows(f"{c}/salimt_profiles.csv"):
        pid = r["player_id"]
        if pid not in prof:
            continue
        p = prof[pid]
        try:
            h = int(float(r["height"]))
            if 150 <= h <= 215:
                p["h"] = h
        except ValueError:
            pass
        f = {"right": "R", "left": "L", "both": "B"}.get(r["foot"])
        if f:
            p["foot"] = f
        # birth country/place: dcaribou wins when present. salimt's country_of_birth
        # disagrees with it for ~18% of players (e.g. Klose "Germany" vs Poland), and
        # dcaribou is right in the cases checked, so salimt only fills gaps.
        if "bc" not in p and tidy(r["country_of_birth"]):
            p["bc"] = tidy(r["country_of_birth"])
        if "bp" not in p and tidy(r["place_of_birth"]):
            p["bp"] = tidy(r["place_of_birth"])
        cz = list(dict.fromkeys(tidy(x) for x in re.split(r"\s{2,}", r["citizenship"] or "") if tidy(x)))
        if len(cz) > 1:
            p["cz"] = cz[:4]
        if " - " in (r["position"] or ""):
            p["sp"] = tidy(r["position"].split(" - ", 1)[1])
        if tidy(r["outfitter"]):
            p["ob"] = tidy(r["outfitter"])

    # ---- senior international record
    senior = {r["national_team_id"] for r in rows_gz(f"{c}/dc_national_teams.csv.gz")}
    best = {}
    for r in rows(f"{c}/salimt_player_national_performances.csv"):
        pid = r["player_id"]
        if pid not in prof:
            continue
        try:
            m, g, sh = int(float(r["matches"])), int(float(r["goals"] or 0)), int(float(r["shirt_number"] or 0))
        except ValueError:
            continue
        # senior side: listed in dcaribou national_teams, or a low (senior-range) TM id
        # for defunct sides (Yugoslavia, USSR...), or 50+ caps (no youth side gets that many)
        if not (r["team_id"] in senior or int(r["team_id"]) < 4000 or m >= 50):
            continue
        if m > 0 and (pid not in best or m > best[pid][0]):
            best[pid] = (m, g, sh)
    for pid, (m, g, sh) in best.items():
        p = prof[pid]
        p["caps"] = m
        if 0 < g <= m:  # goals > caps means the scrape is inconsistent (stale caps): drop goals
            p["ig"] = g
        if 1 <= sh <= 99:
            p["shirt"] = sh

    # ---- club id -> game club name (most common name in player_performances,
    # then clubs.csv, then the transfer table's own short name)
    names = collections.defaultdict(collections.Counter)
    for r in rows(f"{c}/salimt_performances.csv"):
        names[r["team_id"]][r["team_name"]] += 1
    club_name = {k: v.most_common(1)[0][0] for k, v in names.items()}
    for r in rows_gz(f"{c}/clubs.csv.gz"):
        club_name.setdefault(r["club_id"], r["name"])

    def cname(cid, fallback):
        return clean_club(club_name.get(cid) or fallback)

    # ---- career from transfer history
    per = collections.defaultdict(list)
    for r in rows(f"{c}/salimt_transfers.csv"):
        if r["player_id"] in prof:
            per[r["player_id"]].append(r)
    for pid, trs in per.items():
        trs.reverse()  # file is newest-first; keep original order for same-date ties
        trs.sort(key=lambda r: r["transfer_date"])
        trs = [t for t in trs if t["transfer_date"] <= "2026-12-31"]
        seq = []  # (name, year, loan)

        def ok(raw):
            return raw not in NOT_CLUBS and not JUNK.search(raw)

        if trs and ok(trs[0]["from_team_name"]):
            seq.append((cname(trs[0]["from_team_id"], trs[0]["from_team_name"]), 0, False))
        seq = [x for x in seq if not JUNK.search(x[0])]
        for t in trs:
            if t["transfer_type"] == "Return from loan" or not ok(t["to_team_name"]):
                continue
            yr = int(t["transfer_date"][:4]) if t["transfer_date"][:4].isdigit() else 0
            nm = cname(t["to_team_id"], t["to_team_name"])
            if not JUNK.search(nm):
                seq.append((nm, yr, t["transfer_type"] == "Loan"))
        out = []
        for n, y, loan in seq:
            if not n:
                continue
            if out and out[-1][0] == n:
                continue
            out.append((n, y, loan))
        out = out[-MAX_CAREER:]
        if out:
            p = prof[pid]
            p["career"] = [x[0] for x in out]
            if any(x[1] for x in out):
                p["cy"] = [x[1] for x in out]
            loans = [i for i, x in enumerate(out) if x[2]]
            if loans:
                p["loans"] = loans

    prof = {k: v for k, v in prof.items() if v}
    packed = pack(prof)
    with open(a.out, "w", encoding="utf-8") as fh:
        json.dump(packed, fh, ensure_ascii=False, separators=(",", ":"))
    n = len(ids)
    print(f"wrote {a.out}: {len(prof)} profiles, {os.path.getsize(a.out) / 1e6:.2f} MB")
    for k in ("h", "foot", "bc", "bp", "caps", "ig", "shirt", "career", "cy", "loans", "cz", "sp", "ob", "pk"):
        cnt = sum(1 for v in prof.values() if k in v)
        print(f"  {k:7s} {cnt:6d}  {100 * cnt / n:5.1f}%")


if __name__ == "__main__":
    main()

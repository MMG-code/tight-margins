#!/usr/bin/env python3
"""Job #65 data fixes (swarm audit D01-D04, D07, D12, D14, D16).

Idempotent: safe to re-run. Minutes fix is guarded by a marker in
each file's meta so a second run cannot multiply twice.

- D01 minutes-per-goal -> total minutes (outfield, non-PL, <=2024).
  MLS stored mpg*apps, so true = stored/apps*goals. Rows landing
  outside 5..100 mins/app become null (unknown, not false).
- D02 unknown clean sheets (outfield outside PL) 0 -> null.
- D03 keeper clean sheets 2025 all-zero -> null.
- D12 xG/xA/key passes 2025 frozen early -> null.
- D16 assists null in league-seasons listed as missing.
- D14 blank names filled (Wikidata CC0 by Transfermarkt id P2446,
  plus four checked by club/DOB).
- D04 107 split identities merged into the Transfermarkt id:
  PL-only seasons/values fold in, clashes keep the TM record.
"""
import csv
import glob
import json
import os

ROOT = os.path.join(os.path.dirname(__file__), "..")
DATA = os.path.join(ROOT, "client/src/data")
FILES = sorted(glob.glob(os.path.join(DATA, "players*.json")))

BLANK_NAMES = {
 "11496": "John O'Neil",
 "125888": "Leighton O'Brien",
 "129839": "Nicolas Esceth-N'Zi",
 "129964": "Tcham N'Toya",
 "130290": "Fabián O'Neill",
 "131967": "Daniel O'Shaughnessy",
 "1328422": "Raees Bangura-Williams",
 "1336": "Babacar N'Diaye",
 "141349": "Liam O'Neil",
 "148449": "Carlo l'Ami",
 "148908": "Aiden O'Brien",
 "15502": "Désiré Mbonabucya",
 "15708": "Garry O'Connor",
 "167472": "Youssouf M'Changama",
 "16836": "Chris O'Grady",
 "186786": "Stephan 't Hart",
 "198474": "Yannick Mboné",
 "201796": "Etienne Bito'o",
 "21323": "Burton O'Brien",
 "21685": "Roberto D'Aversa",
 "21871": "Papa Waigo",
 "224554": "Francesco Dell'Anno",
 "23352": "Stefano Dall'Acqua",
 "25103": "Seyni N'Diaye",
 "255679": "Callum O'Dowda",
 "26798": "Momar N'Diaye",
 "27386": "Samir Bertin d'Avesnes",
 "27446": "Pius Ndiefi",
 "27585": "Salvatore D'Alterio",
 "280982": "Eoghan O'Connell",
 "29546": "James O'Connor",
 "325214": "Corey O'Keeffe",
 "32620": "Dany N'Guessan",
 "3325": "Kristian O'Leary",
 "3445": "Andrés D'Alessandro",
 "34628": "George O'Callaghan",
 "34629": "Roy O'Donovan",
 "357661": "Thomas O'Connor",
 "364024": "Paudie O'Connor",
 "36641": "Stephen O'Donnell",
 "366681": "Lee O'Connor",
 "371262": "Callum O'Hare",
 "37156": "David M'Bodji",
 "3786": "James O'Connor",
 "38090": "Jamie O'Hara",
 "3964": "Bruno Ngotty",
 "3987": "Phil O'Donnell",
 "4218": "Floribert N'Galula",
 "44797": "Joe O'Cearuill",
 "45943": "Brian O'Callaghan",
 "46008": "Mahamed N'Diaye",
 "49667": "Richard O'Donnell",
 "52221": "Michaël N'dri",
 "531678": "D'Mani Mellor",
 "5392": "Erwan Manac'h",
 "5520": "Shiva N'Zigou",
 "55381": "Jean-Yves Mvoto",
 "554174": "J'Neil Lloyd Bennett",
 "556168": "Kouassi N'Goran",
 "5649": "Sylvain N'Diaye",
 "56605": "Emanuele D'Anna",
 "57053": "John-Joe O'Toole",
 "610786": "Ollie O'Neill",
 "6631": "Modeste Mbami",
 "67268": "Roscoe D'Sane",
 "68327": "Jay O'Shea",
 "711544": "Jake O'Brien",
 "71259": "Josh O'Keefe",
 "741228": "Joe O'Brien-Whitmarsh",
 "818237": "Tommi O'Reilly",
 "843394": "Gatlin O'Donkor",
 "854825": "Donay O'Brien-Brady",
 "854935": "Mikey O'Neil",
 "87668": "Bondz N'Gala",
 "929715": "Connor O'Riordan",
 "93321": "Luke O'Neill",
 "966649": "Connor O'Brien"
}


def load(path):
    with open(path) as f:
        return json.load(f)


def save(path, data):
    with open(path, "w") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def main():
    missing_assists = set()
    with open(os.path.join(ROOT, "docs/swarm/data/league_seasons_missing_assists.csv")) as f:
        for row in csv.DictReader(f):
            missing_assists.add((row["league"], row["season"]))

    splits = {}
    with open(os.path.join(ROOT, "docs/swarm/data/split_identities.csv")) as f:
        for row in csv.DictReader(f):
            splits[row["pl_id"]] = row["tm_id"]

    datasets = {path: load(path) for path in FILES}
    counts = {"minutes_fixed": 0, "minutes_nulled": 0, "cs_nulled": 0,
              "gk_cs_nulled": 0, "xg_nulled": 0, "assists_nulled": 0,
              "names_filled": 0, "splits_merged": 0, "split_rows_folded": 0}

    # --- D04: fold pl* records into their Transfermarkt record ---
    # The seasons stay in the file they came from. The Long Haul and the
    # default pools read players.json alone, so a Premier League season moved
    # to an extra-league file would vanish there. When the Transfermarkt record
    # lives in another file, the pl* record stays put under the new id and
    # game.ts joins the two by id. The old id is kept in "was" for old saves.
    by_id = {}
    for path, data in datasets.items():
        for p in data["players"]:
            by_id.setdefault(p["i"], []).append((path, p))
    for pl_id, tm_id in splits.items():
        if pl_id not in by_id or tm_id not in by_id:
            continue
        tm_any = by_id[tm_id][0][1]
        for path, pl in by_id[pl_id]:
            tm = next((p for f, p in by_id[tm_id] if f == path), None)
            if tm is None:
                for k in ("i", "n", "c", "d", "p"):
                    pl[k] = tm_any[k] or pl[k]
                for season in pl["v"]:
                    pl["v"][season] = tm_any["v"].get(season, pl["v"][season])
                pl["was"] = [pl_id]
                by_id[tm_id].append((path, pl))
                counts["split_rows_folded"] += len(pl["s"])
                continue
            for season, row in pl["s"].items():
                if season not in tm["s"]:
                    tm["s"][season] = row
                    counts["split_rows_folded"] += 1
            for season, v in pl["v"].items():
                tm["v"].setdefault(season, v)
            tm["lv"] = max(tm["lv"], pl["lv"])
            tm["was"] = sorted({*tm.get("was", []), pl_id})
            datasets[path]["players"] = [p for p in datasets[path]["players"] if p["i"] != pl_id]
        counts["splits_merged"] += 1

    # --- per-row fixes ---
    for path, data in datasets.items():
        minutes_done = data["meta"].get("minutesFix") == "mpg-v1"
        for p in data["players"]:
            if not p["n"] and p["i"] in BLANK_NAMES:
                p["n"] = BLANK_NAMES[p["i"]]
                counts["names_filled"] += 1
            for season, r in p["s"].items():
                year = int(season)
                while len(r) < 20:
                    r.append(None)
                # D01 minutes
                if not minutes_done and r[9] is not None and r[0] != "G" and r[10] != "PL" and year <= 2024:
                    if r[3] and r[2]:
                        true = r[9] / r[2] * r[3] if r[10] == "MLS" else r[9] * r[3]
                        per_app = true / r[2]
                        if 5 <= per_app <= 100:
                            r[9] = round(true)
                            counts["minutes_fixed"] += 1
                        else:
                            r[9] = None
                            counts["minutes_nulled"] += 1
                    else:
                        r[9] = None
                        counts["minutes_nulled"] += 1
                # D02/D03 clean sheets unknown
                if r[5] == 0 and ((r[0] != "G" and r[10] != "PL") or (r[0] == "G" and year == 2025)):
                    r[5] = None
                    counts["gk_cs_nulled" if r[0] == "G" else "cs_nulled"] += 1
                # D12 frozen 2025 xG
                if year == 2025:
                    for idx in (11, 12, 14):
                        if r[idx] is not None:
                            r[idx] = None
                            counts["xg_nulled"] += 1
                # D16 assists unknown
                if (r[10], season) in missing_assists and r[4] is not None:
                    r[4] = None
                    counts["assists_nulled"] += 1
                # trim trailing nulls back off
                while len(r) > 11 and r[-1] is None:
                    r.pop()
        data["meta"]["minutesFix"] = "mpg-v1"
        save(path, data)


    # Leeds supplement: Championship rows carry the same mpg fault.
    leeds_path = os.path.join(DATA, "leeds-supplement.json")
    leeds = load(leeds_path)
    if leeds.get("meta", {}).get("minutesFix") != "mpg-v1":
        for p in leeds["players"].values():
            for r in p["seasons"].values():
                m, apps, goals = r.get("minutes"), r.get("apps"), r.get("goals") or 0
                if m and apps and goals and m / apps < 30:
                    true = m * goals
                    r["minutes"] = round(true) if 5 <= true / apps <= 100 else None
                    counts["minutes_fixed"] += 1
                if r.get("cleanSheets") == 0:
                    r["cleanSheets"] = None
        leeds.setdefault("meta", {})["minutesFix"] = "mpg-v1"
        save(leeds_path, leeds)
    # D04 again: a split player listed here under both ids would come back twice.
    doubled = [i for i in leeds["players"] if splits.get(i) in leeds["players"]]
    for pl_id in doubled:
        old = leeds["players"].pop(pl_id)
        for season, row in old["seasons"].items():
            leeds["players"][splits[pl_id]]["seasons"].setdefault(season, row)
        for squad in leeds["bySeason"].values():
            squad["playerIds"] = [splits[pl_id] if i == pl_id else i for i in squad["playerIds"]]
        leeds["meta"]["uniquePlayers"] = len(leeds["players"])
    if doubled:
        save(leeds_path, leeds)
    print(json.dumps(counts, indent=1))


if __name__ == "__main__":
    main()

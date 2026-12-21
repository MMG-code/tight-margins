#!/usr/bin/env python3
"""Build League One / League Two duel packs + league-pack manifest.

Sources are existing repo data only (no second pipeline, no scraping):
- client/src/data/leagues.json (salimt performances GB3/GB4, via
  build_leagues_data.py) for L1/L2 season rows, 2004/05-2024/25.
- client/src/data/players.json + players-extra.json for real market
  values where the same Transfermarkt id already has them.
Players without a real value get a modelled estimate (labelled in
`e`), scaled by league tier, apps, goals/assists/clean sheets and age.
Cards/minutes/wins are unknown in leagues.json and stay null — never
invented. Output: players-lower.json + league-packs.json manifest.
"""
import json, os, collections

ROOT = os.path.join(os.path.dirname(__file__), "..", "client", "src", "data")

def load(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as fh:
        return json.load(fh)

leagues = load("leagues.json")
values = {}
for name in ("players.json", "players-extra.json"):
    for p in load(name)["players"]:
        values.setdefault(p["i"], p)

TIER = {"L1": 0.55, "L2": 0.32}  # £m scale vs Championship-ish pool

def modelled(row, pos, dob, season):
    league, _club, apps, goals, assists, cs = row
    age = season - int(dob[:4])
    age_f = 1.25 if age <= 23 else 1.0 if age <= 29 else 0.7 if age <= 32 else 0.45
    perf = apps / 30 + goals * 0.16 + assists * 0.10 + (cs * 0.05 if pos in "GD" else 0)
    return round(max(0.05, TIER[league] * perf * age_f), 2)

players, rows_by_league = [], collections.Counter()
for pid, p in leagues["players"].items():
    rows = {y: r for y, r in p["s"].items() if r[0] in TIER and r[2] >= 5}
    if not rows:
        continue
    real = values.get(pid)
    v, est = {}, []
    for y, r in rows.items():
        season = int(y)
        rows_by_league[r[0]] += 1
        if real and real["v"].get(y) is not None:
            v[y] = real["v"][y]
            if season in (real.get("e") or []):
                est.append(season)
        else:
            v[y] = modelled(r, p["p"], p["d"], season)
            est.append(season)
    # carry a decaying tail value one season past the last row
    last = max(int(y) for y in rows)
    if str(last + 1) not in v:
        v[str(last + 1)] = round(max(0.05, v[str(last)] * 0.8), 2)
        est.append(last + 1)
    rec = {"i": pid, "n": p["n"], "c": p["c"], "d": p["d"], "p": p["p"],
           "lv": last + 1, "v": v,
           "s": {y: [p["p"], r[1], r[2], r[3], r[4], r[5], None, None, None, None, r[0]]
                 for y, r in rows.items()}}
    if est:
        rec["e"] = sorted(set(est))
    players.append(rec)

out = {"meta": {"leagues": ["L1", "L2"], "generated": "2026-12-21",
                "source": "leagues.json (salimt GB3/GB4) + existing values; modelled values labelled est"},
       "players": players}
with open(os.path.join(ROOT, "players-lower.json"), "w", encoding="utf-8") as fh:
    json.dump(out, fh, separators=(",", ":"), ensure_ascii=False)

# ---- manifest: every league as an attachable pack, all enabled now
core, extra = load("players.json"), load("players-extra.json")
# Supplement chunks are optional so packs can land in any order:
# players-extra2.json = Greek (PR #24), players-extra3.json = Polish.
supplements = [load(n) for n in ("players-extra2.json", "players-extra3.json")
               if os.path.exists(os.path.join(ROOT, n))]
def counts(data):
    c, yrs, ids = collections.Counter(), collections.defaultdict(set), collections.defaultdict(set)
    for p in data["players"]:
        for y, row in p["s"].items():
            c[row[10]] += 1; yrs[row[10]].add(int(y)); ids[row[10]].add(p["i"])
    return c, yrs, ids

meta = {
 "PL": ("Premier League","England",1,"base"), "ES": ("La Liga","Spain",1,"base"),
 "DE": ("Bundesliga","Germany",1,"base"), "IT": ("Serie A","Italy",1,"base"),
 "FR": ("Ligue 1","France",1,"base"), "CH": ("Championship","England",2,"addon"),
 "L1": ("League One","England",3,"addon"), "L2": ("League Two","England",4,"addon"),
 "NL": ("Eredivisie","Netherlands",1,"addon"), "SC": ("Scottish Premiership","Scotland",1,"addon"),
 "PT": ("Liga Portugal","Portugal",1,"addon"), "TR": ("Süper Lig","Türkiye",1,"addon"),
 "BE": ("Belgian Pro League","Belgium",1,"addon"),
 "GR": ("Greek Super League","Greece",1,"addon"),
 "EK": ("Polish Ekstraklasa","Poland",1,"addon"),
}
chunk = {**{k: "players.json" for k in ("PL","ES","DE","IT","FR")},
         **{k: "players-extra.json" for k in ("CH","NL","SC","PT","TR","BE")},
         "L1": "players-lower.json", "L2": "players-lower.json",
         "GR": "players-extra2.json", "EK": "players-extra3.json"}
packs = []
for data in (core, extra, out, *supplements):
    c, yrs, ids = counts(data)
    for lg, n in c.items():
        name, country, tier, kind = meta[lg]
        packs.append({
            "id": lg, "name": name, "country": country, "tier": tier,
            "kind": kind, "enabledByDefault": True, "chunk": chunk[lg],
            "seasons": [min(yrs[lg]), max(yrs[lg])],
            "players": len(ids[lg]), "playerSeasons": n,
            "chunkBytes": os.path.getsize(os.path.join(ROOT, chunk[lg])),
            "source": "Existing repo datasets; see DATA-PLAN.md",
            "licence": "Mixed open sources; salimt licence unresolved — see docs/LEAGUE-PACKS.md",
        })
order = list(meta)
packs.sort(key=lambda p: order.index(p["id"]))
manifest = {"version": 1, "generated": "2026-12-21",
            "note": "All packs enabled in the GitHub build; kind is future packaging only, no paywall.",
            "packs": packs}
with open(os.path.join(ROOT, "league-packs.json"), "w", encoding="utf-8") as fh:
    json.dump(manifest, fh, indent=1, ensure_ascii=False)
print(f"players-lower: {len(players)} players, rows {dict(rows_by_league)}")
for p in packs:
    print(p["id"], p["seasons"], p["players"], p["playerSeasons"], p["chunk"])

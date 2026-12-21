# Enrichment supplement — split for GitHub push limits

`enrichment-supplement.json` (5.58 MB, minified) exceeds the GitHub connector's
request-size limit (HTTP 413 on push), so on this branch it is split into
`enrichment-supplement-part1.json` … `part4.json`. Each part holds a slice of
every top-level key (`gapFill`, `lowerLeagueOnly`, `lowerLeagueTotals`, `meta`
in part 1). Rejoining by merging the dictionaries reproduces the original file
exactly (verified before push):

```python
import json, glob
merged = {}
for path in sorted(glob.glob("enrichment-supplement-part*.json")):
    for key, value in json.load(open(path)).items():
        if isinstance(value, dict):
            merged.setdefault(key, {}).update(value)
        else:
            merged[key] = value
json.dump(merged, open("enrichment-supplement.json", "w"), separators=(",", ":"))
```

See `RECONCILIATION.md` for what the supplement contains and why.

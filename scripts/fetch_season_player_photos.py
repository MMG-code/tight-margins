#!/usr/bin/env python3
"""Fetch small Wikimedia Commons face photos for players in the game dataset.

Walks one league at a time, current season first, then earlier seasons.
A player already imaged is reused and never downloaded again.
Only Commons-hosted lead images on a footballer article are kept.
No photo is invented: a miss stays a gap and the game keeps the silhouette.

Output:
  client/public/art/players/<league>/<slug>.webp
  client/src/data/player-imagery.json   combined index used by the game
  client/src/data/pl-player-imagery.json updated when the league is PL
"""
from __future__ import annotations

import argparse
import io
import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "client/src/data"
PUBLIC = ROOT / "client/public/art/players"
COMBINED = ROOT / "client/public/art/players/player-imagery.json"
PL_MANIFEST = DATA / "pl-player-imagery.json"
UA = {
    "User-Agent": "TightMarginsImagery/1.0 (personal football game; https://github.com/MMG-code/tight-margins)"
}
PACK_FILES = [
    "players.json",
    "players-extra.json",
    "players-lower.json",
    "players-extra2.json",
    "players-extra3.json",
    "players-mls.json",
]


def slugify(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    s = re.sub(r"\(.*?\)", "", s).strip().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def api(base: str, params: dict, tries: int = 7) -> dict:
    url = base + "?" + urllib.parse.urlencode(params)
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (429, 500, 502, 503, 504):
                time.sleep(min(40, 2 * (2**i)))
                continue
            raise
        except Exception as e:
            last = e
            time.sleep(min(20, 1.5 * (2**i)))
    raise last  # type: ignore[misc]


def load_rows() -> list[dict]:
    rows = []
    for fn in PACK_FILES:
        path = DATA / fn
        if not path.exists():
            continue
        blob = json.loads(path.read_text())
        rows.extend(blob["players"] if isinstance(blob, dict) else blob)
    return rows


def players_for_league(league: str) -> list[tuple[str, int]]:
    """Unique named players, ordered by most recent season first."""
    latest: dict[str, int] = {}
    for row in load_rows():
        name = (row.get("n") or "").strip()
        if not name:
            continue
        for year, season in (row.get("s") or {}).items():
            if isinstance(season, list) and len(season) > 10 and season[10] == league:
                y = int(year)
                if name not in latest or y > latest[name]:
                    latest[name] = y
    return sorted(latest.items(), key=lambda kv: (-kv[1], kv[0].lower()))


def load_combined() -> dict:
    if COMBINED.exists():
        return json.loads(COMBINED.read_text())
    players = {}
    if PL_MANIFEST.exists():
        old = json.loads(PL_MANIFEST.read_text())
        for slug, entry in old.get("players", {}).items():
            players[slug] = {**entry, "league": "PL"}
    return {
        "pack": "player-faces",
        "note": "Small Wikimedia Commons face photos. Silhouette if a player has no free photo.",
        "players": players,
        "gaps": [],
    }


def save_combined(index: dict) -> None:
    index["players"] = dict(sorted(index["players"].items()))
    COMBINED.write_text(json.dumps(index, indent=1, ensure_ascii=False))
    # Keep the original PL manifest in step so existing tooling still reads it.
    if PL_MANIFEST.exists():
        pl = json.loads(PL_MANIFEST.read_text())
        for slug, entry in index["players"].items():
            if entry.get("league") == "PL" and slug not in pl.get("players", {}):
                pl.setdefault("players", {})[slug] = {k: v for k, v in entry.items() if k != "league"}
        pl["counts"] = {
            **pl.get("counts", {}),
            "imaged": len(pl.get("players", {})),
        }
        PL_MANIFEST.write_text(json.dumps(pl, indent=1, ensure_ascii=False))


def wiki_lookup(names: list[str]) -> dict[str, dict]:
    """Return name -> lead image info for footballer articles."""
    found: dict[str, dict] = {}
    titles = []
    for name in names:
        titles.append(name)
        titles.append(f"{name} (footballer)")
    # Wikipedia allows up to 50 titles.
    for i in range(0, len(titles), 40):
        batch = titles[i : i + 40]
        data = api(
            "https://en.wikipedia.org/w/api.php",
            {
                "action": "query",
                "format": "json",
                "prop": "pageimages|description",
                "piprop": "thumbnail|name",
                "pithumbsize": 256,
                "titles": "|".join(batch),
                "redirects": 1,
            },
        )
        alias = {}
        for n in data.get("query", {}).get("normalized", []):
            alias[n["to"]] = n["from"]
        for n in data.get("query", {}).get("redirects", []):
            alias[n["to"]] = alias.get(n["from"], n["from"])
        for page in data.get("query", {}).get("pages", {}).values():
            if "missing" in page or "thumbnail" not in page:
                continue
            title = page.get("title", "")
            orig = alias.get(title, title)
            desc = page.get("description") or ""
            football = bool(re.search(r"football|soccer", desc, re.I) or "footballer" in title.lower() or "footballer" in orig.lower())
            if not football:
                continue
            display = re.sub(r"\s*\(footballer\)$", "", orig, flags=re.I)
            display = re.sub(r"\s*\(footballer\)$", "", title, flags=re.I) if display == orig else display
            # Prefer the plain name key the dataset uses.
            key = display
            thumb = page["thumbnail"]["source"].split("?")[0]
            if "/wikipedia/commons/" not in thumb:
                continue
            found[key] = {
                "resolved_title": title,
                "file": page.get("pageimage") or "",
                "thumb": thumb,
            }
        time.sleep(0.35)
    return found


def commons_meta(files: list[str]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    for i in range(0, len(files), 15):
        batch = ["File:" + f for f in files[i : i + 15] if f]
        if not batch:
            continue
        data = api(
            "https://commons.wikimedia.org/w/api.php",
            {
                "action": "query",
                "format": "json",
                "prop": "imageinfo",
                "iiprop": "extmetadata|url",
                "titles": "|".join(batch),
            },
        )
        for page in data.get("query", {}).get("pages", {}).values():
            ii = (page.get("imageinfo") or [{}])[0]
            em = ii.get("extmetadata", {})

            def val(k, em=em):
                v = em.get(k, {}).get("value", "")
                return re.sub(r"<[^>]+>", "", v).strip()

            key = page.get("title", "").removeprefix("File:").replace(" ", "_")
            out[key] = {
                "licence": val("LicenseShortName") or "unknown",
                "licence_url": val("LicenseUrl") or None,
                "author": (val("Artist") or "")[:160] or None,
                "description_url": ii.get("descriptionurl"),
            }
        time.sleep(0.35)
    return out


def download_face(thumb: str, dest: Path) -> None:
    req = urllib.request.Request(thumb, headers=UA)
    last = None
    raw = None
    for i in range(6):
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                raw = r.read()
            break
        except Exception as e:
            last = e
            time.sleep(min(20, 1.5 * (2**i)))
    if raw is None:
        raise last  # type: ignore[misc]
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    im.thumbnail((256, 256), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=72, method=6)


def existing_file(slug: str, league: str) -> Path | None:
    for folder in (league.lower(), "pl"):
        path = PUBLIC / folder / f"{slug}.webp"
        if path.exists() and path.stat().st_size > 400:
            return path
    return None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--league", default="PL")
    parser.add_argument("--limit", type=int, default=0, help="Stop after this many new lookups")
    args = parser.parse_args()
    league = args.league.upper()
    folder = league.lower()

    index = load_combined()
    ordered = players_for_league(league)
    print(f"{league}: {len(ordered)} unique players, current season first", flush=True)

    reused = 0
    pending: list[tuple[str, int]] = []
    for name, season in ordered:
        slug = slugify(name)
        if not slug:
            continue
        hit = existing_file(slug, folder)
        if hit and slug in index["players"]:
            reused += 1
            continue
        if hit and slug not in index["players"]:
            # File exists from the earlier PL pack; keep it and fill metadata later if needed.
            index["players"][slug] = {
                "name": name,
                "league": league,
                "season": season,
                "file": f"art/players/{hit.parent.name}/{slug}.webp",
                "bytes": hit.stat().st_size,
                "licence": "see pl-player-imagery.json",
                "author": None,
                "source_url": None,
            }
            reused += 1
            continue
        pending.append((name, season))

    print(f"reused {reused}, to look up {len(pending)}", flush=True)
    if args.limit:
        pending = pending[: args.limit]

    imaged = 0
    gaps = 0
    # Process current season first, in small batches.
    for i in range(0, len(pending), 20):
        batch = pending[i : i + 20]
        names = [n for n, _ in batch]
        try:
            info = wiki_lookup(names)
        except Exception as e:
            print("wiki batch failed", e, flush=True)
            time.sleep(5)
            continue
        files = [v["file"] for v in info.values() if v.get("file")]
        try:
            meta = commons_meta(files)
        except Exception as e:
            print("commons meta failed", e, flush=True)
            meta = {}
        for name, season in batch:
            slug = slugify(name)
            hit = info.get(name)
            if not hit:
                gaps += 1
                index.setdefault("gaps", []).append({"name": name, "league": league, "season": season, "reason": "no free Commons footballer photo"})
                continue
            dest = PUBLIC / folder / f"{slug}.webp"
            try:
                if not dest.exists():
                    download_face(hit["thumb"], dest)
                lic = meta.get(hit["file"], {})
                index["players"][slug] = {
                    "name": name,
                    "league": league,
                    "season": season,
                    "file": f"art/players/{folder}/{slug}.webp",
                    "bytes": dest.stat().st_size,
                    "source_page": "https://en.wikipedia.org/wiki/" + urllib.parse.quote(hit["resolved_title"].replace(" ", "_")),
                    "source_file": hit["file"],
                    "source_url": lic.get("description_url")
                    or ("https://commons.wikimedia.org/wiki/File:" + urllib.parse.quote(hit["file"])),
                    "host": "wikimedia-commons",
                    "licence": lic.get("licence") or "unknown",
                    "licence_url": lic.get("licence_url"),
                    "author": lic.get("author"),
                }
                imaged += 1
            except Exception as e:
                gaps += 1
                index.setdefault("gaps", []).append({"name": name, "league": league, "season": season, "reason": str(e)})
            time.sleep(0.05)
        save_combined(index)
        print(f"{league} progress {min(i+20, len(pending))}/{len(pending)} new={imaged} gaps={gaps} index={len(index['players'])}", flush=True)

    save_combined(index)
    print(json.dumps({"league": league, "reused": reused, "new": imaged, "gaps": gaps, "index": len(index["players"])}), flush=True)


if __name__ == "__main__":
    main()

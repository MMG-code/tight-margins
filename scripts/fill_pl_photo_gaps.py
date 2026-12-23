#!/usr/bin/env python3
"""Fill missing Premier League face photos from Wikidata P18 and Commons.

Only freely licensed Commons images of a matched footballer are kept.
A miss stays a gap. Existing photos are never replaced.
"""
from __future__ import annotations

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
DATA = ROOT / "client/src/data/players.json"
PUBLIC = ROOT / "client/public/art/players"
INDEX = PUBLIC / "player-imagery.json"
UA = {"User-Agent": "TightMarginsImagery/1.0 (personal football game; https://github.com/MMG-code/tight-margins)"}
FREE = re.compile(r"(cc|public domain|pd-|gfdl|copyrighted free use|attribution)", re.I)


def slugify(name: str) -> str:
    folded = (name.replace("ð", "d").replace("Ð", "d").replace("þ", "th").replace("Þ", "th")
              .replace("ł", "l").replace("Ł", "l").replace("ø", "o").replace("Ø", "o")
              .replace("ß", "ss").replace("æ", "ae").replace("œ", "oe"))
    s = unicodedata.normalize("NFKD", folded).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def api(base: str, params: dict, tries: int = 6) -> dict:
    url = base + "?" + urllib.parse.urlencode(params)
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=50) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (429, 500, 502, 503, 504):
                time.sleep(min(30, 1.5 * (2**i)))
                continue
            raise
        except Exception as e:
            last = e
            time.sleep(min(16, 1.2 * (2**i)))
    raise last  # type: ignore[misc]


def pl_players() -> list[dict]:
    rows = json.loads(DATA.read_text())["players"]
    out = []
    for row in rows:
        name = (row.get("n") or "").strip()
        if not name:
            continue
        seasons, clubs = [], set()
        for year, season in (row.get("s") or {}).items():
            if isinstance(season, list) and len(season) > 10 and season[10] == "PL":
                seasons.append(int(year))
                clubs.add(season[1])
        if not seasons:
            continue
        born = (row.get("d") or "")[:4]
        out.append({
            "name": name,
            "slug": slugify(name),
            "nation": row.get("c") or "",
            "born": int(born) if born.isdigit() else None,
            "season": max(seasons),
            "clubs": sorted(clubs),
        })
    out.sort(key=lambda p: (-p["season"], p["name"].lower()))
    return out


def footballer(desc: str) -> bool:
    return bool(re.search(r"football|soccer", desc or "", re.I))


def pick_entity(player: dict, hits: list[dict]) -> str | None:
    scored = []
    for hit in hits:
        desc = hit.get("description") or ""
        if not footballer(desc):
            continue
        score = 1
        label = hit.get("label") or ""
        if slugify(label) == player["slug"]:
            score += 3
        if player["born"] and str(player["born"]) in desc:
            score += 4
        if player["nation"] and player["nation"].split()[0].lower() in desc.lower():
            score += 1
        scored.append((score, hit["id"]))
    if not scored:
        return None
    scored.sort(reverse=True)
    # Ambiguous: two footballers with the same score and no birth-year match.
    if len(scored) > 1 and scored[0][0] == scored[1][0] and scored[0][0] < 5:
        return None
    return scored[0][1]


def claim_image(entity: dict) -> str | None:
    claims = entity.get("claims", {}).get("P18") or []
    preferred = [c for c in claims if c.get("rank") == "preferred"]
    ordered = preferred + [c for c in claims if c.get("rank") != "preferred"]
    for claim in ordered:
        snak = claim.get("mainsnak", {})
        if snak.get("snaktype") != "value":
            continue
        value = snak.get("datavalue", {}).get("value")
        if isinstance(value, str) and value:
            return value
    return None


def commons_info(filename: str) -> dict | None:
    data = api("https://commons.wikimedia.org/w/api.php", {
        "action": "query", "format": "json", "prop": "imageinfo",
        "iiprop": "url|extmetadata", "iiurlwidth": 256,
        "titles": "File:" + filename,
    })
    page = next(iter(data.get("query", {}).get("pages", {}).values()), {})
    ii = (page.get("imageinfo") or [None])[0]
    if not ii:
        return None
    em = ii.get("extmetadata", {})

    def val(key: str) -> str:
        return re.sub(r"<[^>]+>", "", em.get(key, {}).get("value", "")).strip()

    licence = val("LicenseShortName") or "unknown"
    if not FREE.search(licence):
        return None
    return {
        "licence": licence,
        "licence_url": val("LicenseUrl") or None,
        "author": val("Artist")[:160] or None,
        "source_url": ii.get("descriptionurl"),
        "thumb": (ii.get("thumburl") or ii.get("url") or "").split("?")[0],
        "file": filename,
    }


def save_face(url: str, dest: Path) -> None:
    req = urllib.request.Request(url, headers=UA)
    raw = None
    last = None
    for i in range(5):
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                raw = r.read()
            break
        except Exception as e:
            last = e
            time.sleep(min(16, 1.4 * (2**i)))
    if raw is None:
        raise last  # type: ignore[misc]
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    im.thumbnail((256, 256), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=72, method=6)


def main() -> None:
    index = json.loads(INDEX.read_text())
    players = pl_players()
    missing = [p for p in players if p["slug"] not in index["players"] and not (PUBLIC / "pl" / f"{p['slug']}.webp").exists()]
    print(f"PL players {len(players)}, missing {len(missing)}, current season first", flush=True)
    filled = 0
    still = 0
    for i, player in enumerate(missing, 1):
        try:
            search = api("https://www.wikidata.org/w/api.php", {
                "action": "wbsearchentities", "search": player["name"], "language": "en",
                "uselang": "en", "type": "item", "limit": 6, "format": "json",
            })
            qid = pick_entity(player, search.get("search") or [])
            if not qid:
                still += 1
                continue
            ent = api("https://www.wikidata.org/w/api.php", {
                "action": "wbgetentities", "ids": qid, "props": "claims", "format": "json",
            })["entities"][qid]
            # Birth-year guard when both sides have a year.
            born_claim = (ent.get("claims", {}).get("P569") or [{}])[0]
            born_time = (((born_claim.get("mainsnak") or {}).get("datavalue") or {}).get("value") or {}).get("time", "")
            if player["born"] and born_time:
                year = int(born_time[1:5]) if born_time[1:5].isdigit() else None
                if year and abs(year - player["born"]) > 1:
                    still += 1
                    continue
            filename = claim_image(ent)
            if not filename:
                still += 1
                continue
            meta = commons_info(filename)
            if not meta or not meta["thumb"]:
                still += 1
                continue
            dest = PUBLIC / "pl" / f"{player['slug']}.webp"
            save_face(meta["thumb"], dest)
            index["players"][player["slug"]] = {
                "name": player["name"],
                "league": "PL",
                "season": player["season"],
                "file": f"art/players/pl/{player['slug']}.webp",
                "bytes": dest.stat().st_size,
                "source_file": filename,
                "source_url": meta["source_url"],
                "host": "wikimedia-commons",
                "licence": meta["licence"],
                "licence_url": meta["licence_url"],
                "author": meta["author"],
                "wikidata": qid,
            }
            filled += 1
        except Exception as e:
            still += 1
            print("fail", player["name"], e, flush=True)
        if i % 25 == 0 or i == len(missing):
            INDEX.write_text(json.dumps(index, indent=1, ensure_ascii=False))
            print(f"progress {i}/{len(missing)} filled={filled} still={still} index={len(index['players'])}", flush=True)
        time.sleep(0.15)
    INDEX.write_text(json.dumps(index, indent=1, ensure_ascii=False))
    print(json.dumps({"filled": filled, "still_missing_attempts": still, "index": len(index["players"])}), flush=True)


if __name__ == "__main__":
    main()

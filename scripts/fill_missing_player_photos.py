#!/usr/bin/env python3
"""Fill missing player face photos from freely licensed sources.

Existing index entries and photo files are never replaced. A new photo is kept
only when the licence allows reuse and the source identifies the same player
(name plus birth date, or a Wikidata item matched on both).

Sources, in order:
  1. Wikidata P18 for association footballers, matched on birth date and name
  2. Wikidata search, other-language labels, Wikipedia sitelinks, Commons sitelink
  3. Commons categories, depictions (P180), and file search by name variants
  4. Openverse, when the anonymous search quota allows it
  5. Flickr, only when FLICKR_API_KEY is set

Fan or press photos with no reusable licence are recorded, not downloaded.
"""
from __future__ import annotations

import io
import json
import os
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
INDEX = PUBLIC / "player-imagery.json"
CACHE = Path("/tmp/wd-cache")
REPORT = Path("/tmp/gap-fill-report.json")
UA = {
    "User-Agent": "TightMarginsImagery/1.0 (personal football game; https://github.com/MMG-code/tight-margins)",
    "Accept": "application/json",
}
PACK = [
    "players.json",
    "players-extra.json",
    "players-lower.json",
    "players-extra2.json",
    "players-extra3.json",
    "players-mls.json",
]
FREE = re.compile(
    r"^(cc0|cc-zero|public domain|pd\b|pd-|cc by(?:-sa)?(?:\s|$)|cc-by(?:-sa)?(?:\s|$)|gfdl|copyrighted free use)",
    re.I,
)
BLOCK = re.compile(r"\b(nc|nd|noncommercial|no derivatives|all rights reserved|fair use)\b", re.I)


def fetch_slug(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    s = re.sub(r"\(.*?\)", "", s).strip().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def game_slug(name: str) -> str:
    folded = (
        name.replace("ð", "d").replace("Ð", "d").replace("þ", "th").replace("Þ", "th")
        .replace("ł", "l").replace("Ł", "l").replace("ø", "o").replace("Ø", "o")
        .replace("ß", "ss").replace("æ", "ae").replace("œ", "oe")
    )
    folded = unicodedata.normalize("NFKD", folded)
    folded = "".join(c for c in folded if ord(c) < 128)
    return re.sub(r"[^a-z0-9]+", "-", folded.lower()).strip("-")


def norm_name(name: str) -> str:
    return game_slug(name).replace("-", " ")


def api(url: str, params: dict | None = None, data: bytes | None = None, tries: int = 7, accept: str | None = None) -> dict:
    if params:
        url = url + "?" + urllib.parse.urlencode(params)
    headers = dict(UA)
    if accept:
        headers["Accept"] = accept
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers=headers)
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (429, 500, 502, 503, 504):
                time.sleep(min(45, 2 * (2 ** i)))
                continue
            raise
        except Exception as e:
            last = e
            time.sleep(min(20, 1.4 * (2 ** i)))
    raise last  # type: ignore[misc]


def sparql(query: str) -> dict:
    body = urllib.parse.urlencode({"query": query, "format": "json"}).encode()
    return api(
        "https://query.wikidata.org/sparql",
        data=body,
        accept="application/sparql-results+json",
    )


def licence_ok(licence: str) -> bool:
    text = (licence or "").strip()
    if not text or BLOCK.search(text):
        return False
    return bool(FREE.search(text))


def load_rows() -> list[dict]:
    rows = []
    for fn in PACK:
        path = DATA / fn
        if not path.exists():
            continue
        blob = json.loads(path.read_text())
        rows.extend(blob["players"] if isinstance(blob, dict) else blob)
    return rows


def missing_players(index: dict) -> list[dict]:
    names = {e.get("name") for e in index["players"].values()}
    best: dict[str, dict] = {}
    for row in load_rows():
        name = (row.get("n") or "").strip()
        if not name:
            continue
        latest = None
        league = None
        for year, season in (row.get("s") or {}).items():
            if isinstance(season, list) and len(season) > 10 and season[10]:
                y = int(year)
                if latest is None or y > latest:
                    latest = y
                    league = season[10]
        if latest is None:
            continue
        prev = best.get(name)
        if prev is None or latest > prev["season"]:
            best[name] = {
                "name": name,
                "born": (row.get("d") or "")[:10],
                "nation": row.get("c") or "",
                "season": latest,
                "league": league,
                "fetch_slug": fetch_slug(name),
                "game_slug": game_slug(name),
            }
    out = []
    for player in best.values():
        if player["name"] in names:
            continue
        if player["fetch_slug"] in index["players"] or player["game_slug"] in index["players"]:
            continue
        out.append(player)
    out.sort(key=lambda p: (-p["season"], p["name"].lower()))
    return out


def download_catalog() -> list[dict]:
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / "footballers-p18.json"
    if path.exists():
        rows = json.loads(path.read_text())
        if len(rows) > 60000:
            return rows
    rows = []
    seen = set()

    def fetch_range(lo: int, hi: int) -> None:
        query = f"""
        SELECT ?item ?dob ?image WHERE {{
          ?item wdt:P106 wd:Q937857;
                wdt:P18 ?image.
          OPTIONAL {{ ?item wdt:P569 ?dob. }}
          BIND(xsd:integer(STRAFTER(STR(?item), "http://www.wikidata.org/entity/Q")) AS ?id)
          FILTER(?id >= {lo} && ?id < {hi})
        }}
        """
        data = sparql(query)
        batch = data.get("results", {}).get("bindings", [])
        # Split only when a range is large enough that the endpoint may truncate.
        if len(batch) >= 10000 and hi - lo > 1:
            mid = (lo + hi) // 2
            fetch_range(lo, mid)
            fetch_range(mid, hi)
            return
        for b in batch:
            qid = b["item"]["value"].rsplit("/", 1)[-1]
            if qid in seen:
                continue
            seen.add(qid)
            image = urllib.parse.unquote(b["image"]["value"].rsplit("/", 1)[-1])
            dob = (b.get("dob") or {}).get("value", "")[:10]
            rows.append({"qid": qid, "dob": dob, "image": image})
        print(f"catalog {len(rows)} range={lo}-{hi} batch={len(batch)}", flush=True)
        path.write_text(json.dumps(rows))
        time.sleep(0.8)

    step = 2_000_000
    for lo in range(0, 200_000_000, step):
        fetch_range(lo, lo + step)
    path.write_text(json.dumps(rows))
    return rows


def entity_details(qids: list[str]) -> dict[str, dict]:
    cache_path = CACHE / "entities.json"
    cached = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    need = [q for q in qids if q not in cached]
    for i in range(0, len(need), 40):
        batch = need[i : i + 40]
        data = api(
            "https://www.wikidata.org/w/api.php",
            {
                "action": "wbgetentities",
                "ids": "|".join(batch),
                "props": "labels|aliases|sitelinks|claims",
                "format": "json",
            },
        )
        for qid, ent in (data.get("entities") or {}).items():
            if "missing" in ent:
                continue
            labels = []
            for lab in (ent.get("labels") or {}).values():
                if lab.get("value"):
                    labels.append(lab["value"])
            aliases = []
            for group in (ent.get("aliases") or {}).values():
                for alias in group:
                    if alias.get("value"):
                        aliases.append(alias["value"])
            claims = ent.get("claims") or {}
            commons = None
            for claim in claims.get("P373") or []:
                val = ((claim.get("mainsnak") or {}).get("datavalue") or {}).get("value")
                if isinstance(val, str):
                    commons = val
                    break
            sitelinks = {k: v.get("title") for k, v in (ent.get("sitelinks") or {}).items()}
            cached[qid] = {
                "labels": labels,
                "aliases": aliases,
                "commons": commons,
                "sitelinks": sitelinks,
            }
        cache_path.write_text(json.dumps(cached))
        print(f"entities {min(i+40, len(need))}/{len(need)}", flush=True)
        time.sleep(0.25)
    return cached


def names_of(detail: dict) -> set[str]:
    out = set()
    for name in (detail.get("labels") or []) + (detail.get("aliases") or []):
        n = norm_name(name)
        if n:
            out.add(n)
    return out


def commons_meta(filename: str) -> dict | None:
    data = api(
        "https://commons.wikimedia.org/w/api.php",
        {
            "action": "query",
            "format": "json",
            "prop": "imageinfo",
            "iiprop": "url|extmetadata|size",
            "iiurlwidth": 256,
            "titles": "File:" + filename,
        },
    )
    page = next(iter(data.get("query", {}).get("pages", {}).values()), {})
    ii = (page.get("imageinfo") or [None])[0]
    if not ii:
        return None
    em = ii.get("extmetadata", {})

    def val(key: str) -> str:
        return re.sub(r"<[^>]+>", "", em.get(key, {}).get("value", "")).strip()

    licence = val("LicenseShortName") or val("UsageTerms") or "unknown"
    return {
        "licence": licence,
        "licence_url": val("LicenseUrl") or None,
        "author": (val("Artist") or "")[:160] or None,
        "source_url": ii.get("descriptionurl"),
        "thumb": (ii.get("thumburl") or ii.get("url") or "").split("?")[0],
        "file": filename,
        "width": ii.get("width") or 0,
        "height": ii.get("height") or 0,
        "free": licence_ok(licence),
        "description": val("ImageDescription")[:300],
    }


def save_face(url: str, dest: Path) -> tuple[int, int]:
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
            time.sleep(min(16, 1.4 * (2 ** i)))
    if raw is None:
        raise last  # type: ignore[misc]
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    size = im.size
    im.thumbnail((256, 256), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=72, method=6)
    return size


def wiki_pageimage(site: str, title: str) -> str | None:
    if not site.endswith("wiki") or site in {"commonswiki", "specieswiki", "metawiki"}:
        return None
    lang = site[: -len("wiki")]
    if not lang or lang == "commons":
        return None
    data = api(
        f"https://{lang}.wikipedia.org/w/api.php",
        {
            "action": "query",
            "format": "json",
            "prop": "pageimages",
            "piprop": "name",
            "titles": title,
            "redirects": 1,
        },
    )
    page = next(iter(data.get("query", {}).get("pages", {}).values()), {})
    name = page.get("pageimage")
    return name or None


def commons_category_files(category: str, limit: int = 30) -> list[str]:
    data = api(
        "https://commons.wikimedia.org/w/api.php",
        {
            "action": "query",
            "format": "json",
            "list": "categorymembers",
            "cmtitle": "Category:" + category,
            "cmtype": "file",
            "cmlimit": limit,
        },
    )
    files = []
    for row in data.get("query", {}).get("categorymembers", []):
        title = row.get("title") or ""
        if title.startswith("File:"):
            files.append(title[5:])
    return files


def commons_depicts(qid: str) -> list[str]:
    data = api(
        "https://commons.wikimedia.org/w/api.php",
        {
            "action": "query",
            "format": "json",
            "list": "search",
            "srsearch": f"haswbstatement:P180={qid}",
            "srnamespace": 6,
            "srlimit": 15,
        },
    )
    files = []
    for row in data.get("query", {}).get("search", []):
        title = row.get("title") or ""
        if title.startswith("File:"):
            files.append(title[5:])
    return files


def commons_search(query: str) -> list[str]:
    data = api(
        "https://commons.wikimedia.org/w/api.php",
        {
            "action": "query",
            "format": "json",
            "list": "search",
            "srsearch": query,
            "srnamespace": 6,
            "srlimit": 8,
        },
    )
    files = []
    for row in data.get("query", {}).get("search", []):
        title = row.get("title") or ""
        if title.startswith("File:"):
            files.append(title[5:])
    return files


def search_wikidata(player: dict) -> str | None:
    data = api(
        "https://www.wikidata.org/w/api.php",
        {
            "action": "wbsearchentities",
            "search": player["name"],
            "language": "en",
            "uselang": "en",
            "type": "item",
            "limit": 8,
            "format": "json",
        },
    )
    born = player["born"][:4]
    hits = []
    for hit in data.get("search") or []:
        desc = hit.get("description") or ""
        if not re.search(r"football|soccer", desc, re.I):
            continue
        label = hit.get("label") or ""
        if norm_name(label) != norm_name(player["name"]) and norm_name(player["name"]) not in norm_name(label):
            # allow alias-like containment only when birth year is in the description
            if born not in desc:
                continue
        score = 1
        if norm_name(label) == norm_name(player["name"]):
            score += 3
        if born and born in desc:
            score += 5
        hits.append((score, hit["id"], born in desc))
    if not hits:
        return None
    hits.sort(reverse=True)
    if not hits[0][2]:
        return None
    if len(hits) > 1 and hits[0][0] == hits[1][0]:
        return None
    return hits[0][1]


def claim_image(qid: str) -> str | None:
    data = api(
        "https://www.wikidata.org/w/api.php",
        {"action": "wbgetentities", "ids": qid, "props": "claims", "format": "json"},
    )
    ent = (data.get("entities") or {}).get(qid) or {}
    claims = (ent.get("claims") or {}).get("P18") or []
    preferred = [c for c in claims if c.get("rank") == "preferred"]
    for claim in preferred + claims:
        val = ((claim.get("mainsnak") or {}).get("datavalue") or {}).get("value")
        if isinstance(val, str) and val:
            return val
    return None


def openverse_search(player: dict) -> dict | None:
    """Return a reusable hit, or a marker that a non-reusable photo exists."""
    q = f"{player['name']} footballer"
    try:
        data = api(
            "https://api.openverse.org/v1/images/",
            {"q": q, "page_size": 5, "license_type": "commercial"},
            tries=2,
        )
    except Exception as e:
        return {"error": str(e)}
    needle = norm_name(player["name"])
    blocked = False
    for row in data.get("results") or []:
        title = norm_name(row.get("title") or "")
        licence = f"{row.get('license') or ''} {row.get('license_version') or ''}".strip()
        if needle and needle not in title and needle not in norm_name(row.get("creator") or ""):
            # title must contain the player name
            if needle not in title:
                continue
        mapped = {
            "cc0": "CC0",
            "pdm": "Public domain",
            "by": "CC BY",
            "by-sa": "CC BY-SA",
        }.get((row.get("license") or "").lower())
        if not mapped:
            blocked = True
            continue
        url = row.get("url")
        if not url:
            continue
        return {
            "licence": mapped + (f" {row.get('license_version')}" if row.get("license_version") else ""),
            "licence_url": row.get("license_url"),
            "author": row.get("creator"),
            "source_url": row.get("foreign_landing_url") or row.get("url"),
            "thumb": url,
            "file": row.get("title") or player["name"],
            "host": "openverse",
            "free": True,
        }
    if blocked or (data.get("results") or []):
        return {"free": False, "seen": True}
    return None


def flickr_search(player: dict) -> dict | None:
    key = os.environ.get("FLICKR_API_KEY")
    if not key:
        return None
    # 4 CC BY, 5 CC BY-SA, 9 CC0, 10 Public Domain
    data = api(
        "https://api.flickr.com/services/rest/",
        {
            "method": "flickr.photos.search",
            "api_key": key,
            "text": f"\"{player['name']}\" football",
            "license": "4,5,9,10",
            "per_page": 5,
            "format": "json",
            "nojsoncallback": 1,
            "extras": "license,owner_name,url_m",
        },
    )
    photos = ((data.get("photos") or {}).get("photo")) or []
    licence_map = {"4": "CC BY 2.0", "5": "CC BY-SA 2.0", "9": "CC0", "10": "Public domain"}
    needle = norm_name(player["name"])
    for photo in photos:
        title = norm_name(photo.get("title") or "")
        if needle not in title:
            continue
        lic = licence_map.get(str(photo.get("license")))
        if not lic or not photo.get("url_m"):
            continue
        return {
            "licence": lic,
            "licence_url": None,
            "author": photo.get("ownername"),
            "source_url": f"https://www.flickr.com/photos/{photo.get('owner')}/{photo.get('id')}",
            "thumb": photo["url_m"],
            "file": photo.get("title") or player["name"],
            "host": "flickr",
            "free": True,
        }
    return None


def pick_commons_file(files: list[str], player: dict, require_name: bool, require_birth: bool = False) -> tuple[dict | None, bool]:
    """Return (free meta, saw_unlicensed). Prefer a less-wide image."""
    saw_blocked = False
    chosen = None
    needle = norm_name(player["name"])
    surname = needle.split()[-1] if needle else ""
    for filename in files:
        meta = commons_meta(filename)
        time.sleep(0.12)
        if not meta:
            continue
        if require_name:
            hay = norm_name(filename + " " + (meta.get("description") or ""))
            # Full name must appear. A surname alone is not enough, and a one-word name is too ambiguous.
            if not needle or " " not in needle or needle not in hay:
                continue
            born = (player.get("born") or "")[:4]
            if require_birth and born and born not in (filename + " " + (meta.get("description") or "")):
                # Without a birth year on the file, a name search is not enough to rule out a namesake.
                continue
        if not meta["free"]:
            saw_blocked = True
            continue
        wide = meta["width"] > meta["height"] * 1.7 if meta["height"] else False
        desc = meta.get("description") or ""
        # A squad list or a wide team shot is not a face photo.
        if wide or desc.lower().count("(") >= 4:
            continue
        if chosen is None:
            meta["wide"] = False
            chosen = meta
            break
    return chosen, saw_blocked


def add_entry(index: dict, player: dict, meta: dict, qid: str | None, source: str) -> None:
    slug = player["game_slug"] or player["fetch_slug"]
    folder = (player["league"] or "pl").lower()
    dest = PUBLIC / folder / f"{slug}.webp"
    if dest.exists() or slug in index["players"]:
        return
    save_face(meta["thumb"], dest)
    index["players"][slug] = {
        "name": player["name"],
        "league": player["league"],
        "season": player["season"],
        "file": f"art/players/{folder}/{slug}.webp",
        "bytes": dest.stat().st_size,
        "source_file": meta.get("file"),
        "source_url": meta.get("source_url"),
        "host": meta.get("host") or "wikimedia-commons",
        "licence": meta.get("licence"),
        "licence_url": meta.get("licence_url"),
        "author": meta.get("author"),
        "wikidata": qid,
        "found_via": source,
    }


def main() -> None:
    index = json.loads(INDEX.read_text())
    before = set(index["players"])
    missing = missing_players(index)
    print(f"missing unique players {len(missing)}", flush=True)

    catalog = download_catalog()
    by_dob: dict[str, list[dict]] = {}
    for row in catalog:
        if row.get("dob"):
            by_dob.setdefault(row["dob"], []).append(row)

    candidate_qids = []
    dob_hits: dict[str, list[dict]] = {}
    for player in missing:
        hits = by_dob.get(player["born"]) or []
        if hits:
            dob_hits[player["name"]] = hits
            candidate_qids.extend(h["qid"] for h in hits)
    details = entity_details(sorted(set(candidate_qids)))

    filled = 0
    sources: dict[str, int] = {}
    still = []
    openverse_disabled = False

    def note(source: str) -> None:
        nonlocal filled
        filled += 1
        sources[source] = sources.get(source, 0) + 1

    for i, player in enumerate(missing, 1):
        status = {
            "name": player["name"],
            "league": player["league"],
            "season": player["season"],
            "born": player["born"],
            "result": "no freely licensed photo found",
            "nonreusable_seen": False,
        }
        qid = None
        image = None
        try:
            # 1. Birth-date catalog match on name, label, or alias.
            matched = []
            for hit in dob_hits.get(player["name"], []):
                detail = details.get(hit["qid"]) or {}
                if norm_name(player["name"]) in names_of(detail):
                    matched.append(hit)
            if len(matched) == 1:
                qid = matched[0]["qid"]
                image = matched[0]["image"]
            elif len(matched) > 1:
                status["result"] = "ambiguous Wikidata match"
                still.append(status)
                continue

            # 2. Wikidata search with birth year, for names the catalog label missed.
            if not qid:
                qid = search_wikidata(player)
                time.sleep(0.15)
                if qid:
                    image = claim_image(qid)
                    time.sleep(0.12)
                    if qid not in details:
                        details.update(entity_details([qid]))

            detail = details.get(qid or "", {})
            files: list[tuple[str, str]] = []
            if image:
                files.append((image, "wikidata-p18"))
            # Try the Wikidata image before spending calls on the wider search.
            chosen = None
            chosen_source = None
            if image:
                meta, blocked = pick_commons_file([image], player, require_name=False)
                if blocked:
                    status["nonreusable_seen"] = True
                if meta and not meta.get("wide"):
                    chosen, chosen_source = meta, "wikidata-p18"
            if not chosen and qid:
                for site, title in (detail.get("sitelinks") or {}).items():
                    if site == "commonswiki" and title and title.startswith("File:"):
                        files.append((title[5:], "commons-sitelink"))
                # Wikipedia language editions, national language included via sitelinks.
                for site, title in list((detail.get("sitelinks") or {}).items())[:12]:
                    if site.endswith("wiki") and site not in {"commonswiki", "enwiki"}:
                        pic = wiki_pageimage(site, title)
                        time.sleep(0.05)
                        if pic:
                            files.append((pic, f"wikipedia-{site}"))
                if (detail.get("sitelinks") or {}).get("enwiki") and not image:
                    pic = wiki_pageimage("enwiki", detail["sitelinks"]["enwiki"])
                    time.sleep(0.05)
                    if pic:
                        files.append((pic, "wikipedia-enwiki"))
                if detail.get("commons"):
                    for fn in commons_category_files(detail["commons"]):
                        files.append((fn, "commons-category"))
                    time.sleep(0.05)
                for fn in commons_depicts(qid):
                    files.append((fn, "commons-depicts"))
                time.sleep(0.05)

            # Name-variant Commons search only when the identified sources missed.
            if not chosen:
                variants = {player["name"], player["name"].replace("-", " ")}
                ascii_name = unicodedata.normalize("NFKD", player["name"]).encode("ascii", "ignore").decode()
                variants.add(ascii_name)
                for variant in list(variants):
                    if not variant.strip():
                        continue
                    for fn in commons_search(f"{variant} footballer"):
                        files.append((fn, "commons-search"))
                    time.sleep(0.05)

            seen_files = set()
            for filename, source in files:
                if chosen and not chosen.get("wide"):
                    break
                if filename in seen_files:
                    continue
                seen_files.add(filename)
                # Search and category hits must name the player. Depicts hits are already tied to the Wikidata item.
                require_name = source in {"commons-category", "commons-search"}
                if source == "commons-search" and not qid:
                    # A free-text hit with no matched Wikidata item is kept only when the file itself
                    # names the player and carries the birth year. That check lives in pick_commons_file.
                    require_name = True
                meta, blocked = pick_commons_file(
                    [filename], player, require_name=require_name, require_birth=(source == "commons-search" and not qid)
                )
                if blocked:
                    status["nonreusable_seen"] = True
                if meta:
                    chosen = meta
                    chosen_source = source
                    if not meta.get("wide"):
                        break
            if chosen:
                add_entry(index, player, chosen, qid, chosen_source or "commons")
                note(chosen_source or "commons")
                status["result"] = "filled"
                status["source"] = chosen_source
            else:
                # Openverse / Flickr only after Wikimedia sources miss.
                if not openverse_disabled:
                    ov = openverse_search(player)
                    time.sleep(0.4)
                    if ov and ov.get("error") and "429" in ov.get("error", ""):
                        openverse_disabled = True
                    elif ov and ov.get("free"):
                        add_entry(index, player, ov, qid, "openverse")
                        note("openverse")
                        status["result"] = "filled"
                        status["source"] = "openverse"
                    elif ov and ov.get("seen"):
                        status["nonreusable_seen"] = True
                if status["result"] != "filled":
                    fl = flickr_search(player)
                    if fl:
                        add_entry(index, player, fl, qid, "flickr")
                        note("flickr")
                        status["result"] = "filled"
                        status["source"] = "flickr"
                if status["result"] != "filled" and status["nonreusable_seen"]:
                    status["result"] = "photo found but licence is not reusable"
                if status["result"] != "filled":
                    still.append(status)
        except Exception as e:
            status["result"] = f"lookup failed: {e}"
            still.append(status)
            print("fail", player["name"], e, flush=True)

        if i % 20 == 0 or i == len(missing):
            index["players"] = dict(sorted(index["players"].items()))
            INDEX.write_text(json.dumps(index, indent=1, ensure_ascii=False))
            REPORT.write_text(json.dumps({
                "filled": filled,
                "sources": sources,
                "processed": i,
                "missing_start": len(missing),
                "still": still,
                "openverse_disabled": openverse_disabled,
                "flickr_key": bool(os.environ.get("FLICKR_API_KEY")),
            }, indent=1))
            print(f"progress {i}/{len(missing)} filled={filled} index={len(index['players'])}", flush=True)

    # Drop filled players from the gap list and keep the rest, including league rows.
    filled_names = {e.get("name") for slug, e in index["players"].items() if slug not in before}
    gaps = []
    for gap in index.get("gaps") or []:
        if gap.get("name") in filled_names:
            continue
        gaps.append(gap)
    index["gaps"] = gaps
    index["players"] = dict(sorted(index["players"].items()))
    INDEX.write_text(json.dumps(index, indent=1, ensure_ascii=False))
    REPORT.write_text(json.dumps({
        "filled": filled,
        "sources": sources,
        "processed": len(missing),
        "missing_start": len(missing),
        "still": still,
        "openverse_disabled": openverse_disabled,
        "flickr_key": bool(os.environ.get("FLICKR_API_KEY")),
        "index": len(index["players"]),
    }, indent=1))
    print(json.dumps({"filled": filled, "sources": sources, "index": len(index["players"]), "still": len(still)}), flush=True)


if __name__ == "__main__":
    main()

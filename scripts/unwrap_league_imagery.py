#!/usr/bin/env python3
"""Extract the exact WebP bytes from client/public/art/leagues/*.svg wrappers.

The wrappers exist only because Muse's GitHub connector cannot push binary
files. With direct git access, run this, commit the .webp files, point
client/src/data/league-imagery.json `file` fields back to .webp, and delete
the .svg wrappers.
"""
import base64
import pathlib
import re
import sys

root = pathlib.Path(__file__).resolve().parent.parent / "client/public/art/leagues"
for svg in sorted(root.glob("*.svg")):
    m = re.search(r"data:image/webp;base64,([A-Za-z0-9+/=]+)", svg.read_text())
    if not m:
        sys.exit(f"no embedded webp in {svg}")
    out = svg.with_suffix(".webp")
    out.write_bytes(base64.b64decode(m.group(1)))
    print(out, out.stat().st_size)

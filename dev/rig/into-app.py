#!/usr/bin/env python3
"""Puts the climbing rig into crux.html: climb.js, climb-draw.js the table of pieces from cut_climb.py and the hats' from cut_looks.py, between the CLIMB-RIG marks. So the dev page and the app always run the same climb.
   python3 dev/rig/into-app.py          writes it
   python3 dev/rig/into-app.py --check  only says whether crux.html is up to date (exit 1 when not)"""
import os, sys
D = os.path.dirname(os.path.abspath(__file__)); APP = os.path.join(D, "../../crux.html")
def text(p): return open(p, encoding="utf-8", newline="").read()
A, B = "  /* CLIMB-RIG BEGIN: written by dev/rig/into-app.py from dev/rig/climb.js and climb-draw.js. Change it there. */\n", "  /* CLIMB-RIG END */\n"
page = text(APP); i, j = page.index(A), page.index(B)
rig = "  var BEND_INFO = " + text(os.path.join(D, "parts-climb/app.json")) + ";\n  var BEND_HATS = " + text(os.path.join(D, "parts-climb/hats.json")) + ";\n" + "".join("".join("  " + l if l.strip() else l for l in text(os.path.join(D, f)).splitlines(True)) for f in ("climb.js", "climb-draw.js"))
new = page[:i] + A + rig + page[j:]
if "--check" in sys.argv: print("up to date" if new == page else "crux.html is behind dev/rig"); sys.exit(new != page)
open(APP, "w", encoding="utf-8", newline="").write(new); print("written")

#!/usr/bin/env python3
"""python3 dev/rig/bundle.py out.html [climb] : dev/bend-lab.html (or dev/bend-climb-lab.html) as one file with its pictures inside, to open on a phone."""
import base64, io, json, os, sys
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(D, "../../assets"); NP = os.path.join(A, "mascot/climber/variants/nopack")
def uri(p):
    b = io.BytesIO(); Image.open(p).save(b, "WEBP", quality=92, method=6); return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
def text(p): return open(os.path.join(D, p), encoding="utf-8").read()
climb = sys.argv[2:] == ["climb"]; parts, page, rig, name = ("parts-back", "bend-climb-lab", "climb.js", "CLIMB_DATA") if climb else ("parts", "bend-lab", "rig.js", "BEND_DATA")
P = json.loads(text(parts + "/parts.json")); data = {"parts": P, "img": {n: uri(os.path.join(D, parts, n + ".png")) for n in P["parts"]}}
if climb:
    data["wall"] = {n: uri(os.path.join(A, "wall", n + ".png")) for n in ("wall2", "r2_hold_red", "r2_hold_yellow", "r2_hold_mint", "r2_hold_navy", "r2_hold_wood", "h2_crimp", "h_foot")}
else:
    old = ["idle/idle-0%d" % i for i in (1, 2, 3, 4)] + ["blink/blink-01", "blink/blink-02"] + ["move/move-fist-pump-%d" % i for i in (1, 2, 3)]
    data["old"] = {n: uri(os.path.join(NP, n + ".png")) for n in old}
h = text("../" + page + ".html")
for f in ("mesh.js", rig):
    tag = '<script src="rig/%s"></script>' % f; assert tag in h
    h = h.replace(tag, ("<script>window.%s=%s;</script>\n" % (name, json.dumps(data)) if f == rig else "") + "<script>" + text(f) + "</script>")
open(sys.argv[1], "w", encoding="utf-8").write(h); print(len(h)//1024, "KB")

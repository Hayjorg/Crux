#!/usr/bin/env python3
"""python3 dev/rig/bundle.py out.html : dev/bend-lab.html as one file with its pictures inside, to open on a phone."""
import base64, io, json, os, sys
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(D, "../../assets"); NP = os.path.join(A, "mascot/climber/variants/nopack")
def uri(p):
    b = io.BytesIO(); Image.open(p).save(b, "WEBP", quality=92, method=6); return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
def text(p): return open(os.path.join(D, p), encoding="utf-8").read()
parts, page, rig, name = "parts", "bend-lab", "rig.js", "BEND_DATA"
P = json.loads(text(parts + "/parts.json")); data = {"parts": P, "img": {n: uri(os.path.join(D, parts, n + ".png")) for n in P["parts"]}}
old = ["idle/idle-0%d" % i for i in (1, 2, 3, 4)] + ["blink/blink-01", "blink/blink-02"] + ["move/move-fist-pump-%d" % i for i in (1, 2, 3)]
data["old"] = {n: uri(os.path.join(NP, n + ".png")) for n in old}
h = text("../" + page + ".html")
for f in ("mesh.js", rig):
    tag = '<script src="rig/%s"></script>' % f; assert tag in h
    h = h.replace(tag, ("<script>window.%s=%s;</script>\n" % (name, json.dumps(data)) if f == rig else "") + "<script>" + text(f) + "</script>")
open(sys.argv[1], "w", encoding="utf-8").write(h); print(len(h)//1024, "KB")

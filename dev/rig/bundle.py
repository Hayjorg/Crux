#!/usr/bin/env python3
"""python3 dev/rig/bundle.py out.html : dev/bend-lab.html as one file with its pictures inside, to open on a phone."""
import base64, io, json, os, re, sys
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); NP = os.path.join(D, "../../assets/mascot/climber/variants/nopack")
def uri(p):
    b = io.BytesIO(); Image.open(p).save(b, "WEBP", quality=92, method=6); return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
P = json.load(open(os.path.join(D, "parts/parts.json")))
old = ["idle/idle-0%d" % i for i in (1, 2, 3, 4)] + ["blink/blink-01", "blink/blink-02"] + ["move/move-fist-pump-%d" % i for i in (1, 2, 3)]
data = {"parts": P, "img": {n: uri(os.path.join(D, "parts", n + ".png")) for n in P["parts"]}, "old": {n: uri(os.path.join(NP, n + ".png")) for n in old}}
h = open(os.path.join(D, "../bend-lab.html"), encoding="utf-8").read()
h = h.replace('<script src="rig/rig.js"></script>', "<script>window.BEND_DATA=" + json.dumps(data) + ";</script>\n<script>" + open(os.path.join(D, "rig.js"), encoding="utf-8").read() + "</script>")
open(sys.argv[1], "w", encoding="utf-8").write(h); print(len(h)//1024, "KB")

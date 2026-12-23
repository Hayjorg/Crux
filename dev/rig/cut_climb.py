#!/usr/bin/env python3
"""Pieces for dev/climb-rework.html: takes what cut_back.py cut (dev/rig/parts-back/) and splits the body at the belt, so the shirt can slide over the shorts,
and cuts each shorts leg as a full tube from the hip to the cuff, so a raised thigh stays inside its shorts. python3 dev/rig/cut_climb.py -> dev/rig/parts-climb/"""
import json, os, shutil
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, "parts-back"); OUT = os.path.join(HERE, "parts-climb"); W, H = 640, 960
os.makedirs(OUT, exist_ok=True); info = json.load(open(os.path.join(SRC, "parts.json"))); parts = {}
def full(name):
    p = info["parts"][name]; a = np.zeros((H, W, 4), np.float32); a[p["y"]:p["y"]+p["h"], p["x"]:p["x"]+p["w"]] = np.asarray(Image.open(os.path.join(SRC, name+".png")).convert("RGBA")); return a
def save(name, a):
    ys, xs = np.where(a[..., 3] > 1); y0, y1, x0, x1 = max(0, ys.min()-3), ys.max()+4, max(0, xs.min()-3), xs.max()+4
    Image.fromarray(a[y0:y1, x0:x1].clip(0, 255).round().astype(np.uint8)).save(os.path.join(OUT, name+".png")); parts[name] = [int(x0), int(y0), int(x1-x0), int(y1-y0)]
def poly(pts, k=4):
    m = Image.new("L", (W*k, H*k), 0); ImageDraw.Draw(m).polygon([(x*k, y*k) for x, y in pts], fill=255); return np.asarray(m.resize((W, H), Image.BOX)).astype(np.float32)/255
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
for n in ("head", "bag", "handL", "handR", "armL", "armR", "legL", "legR", "sleeveL", "sleeveR", "shoeL", "shoeR"):
    shutil.copy(os.path.join(SRC, n+".png"), OUT); p = info["parts"][n]; parts[n] = [p["x"], p["y"], p["w"], p["h"]]

body = full("body"); hem = 543.5+9*(1-((xx-320)/90)**2)                     # the painted lower edge of the shirt
shirt = body.copy(); shirt[..., 3] *= np.clip(hem-yy+0.5, 0, 1); save("shirt", shirt)
low = body.copy()
for y in range(515, 562): m = yy[y] < hem[y]+3; src = np.minimum(H-1, (hem[y]+4).astype(int)); low[y][m] = (low[src, np.arange(W)]*[0.55, 0.55, 0.55, 1])[m]   # belt carried on up inside the shirt, in its shade
low[..., 3] *= (yy > 518); save("pelvis", low)

# the shorts leg, from the side with no chalk bag, as the right leg
im = np.asarray(Image.open(os.path.join(HERE, "../../assets/mascot/climber/variants/nopack/climb/climb-hang-two.png")).convert("RGBA")).astype(np.float32)[:, ::-1]
im = np.roll(im, 1, 1); t = im.copy(); top = 584
for y in range(520, top): t[y] = t[top+min(top-y, 40-abs((top-y) % 80-40))]     # up inside the hip: the same cloth, mirrored
ang = np.linspace(np.pi, 2*np.pi, 30); dome = [(366+44*np.cos(a), 580+40*np.sin(a)) for a in ang]
leg = poly(dome+[(410, 600), (411, 630), (416, 640), (418, 650), (410, 654.5), (396, 656.5), (370, 656), (345, 657), (331, 658), (323, 652), (323, 640), (322, 628), (322, 600)])
t[..., 3] = 255*leg*np.where(yy < top, 1, t[..., 3]/255)
r = ((xx-370.5)/46.5)**2+((yy-654)/12.5)**2; b = np.zeros_like(t); b[..., :3] = t[640, 360, :3]*0.30; b[..., 3] = 255*np.clip((1-r)*7, 0, 1)*(yy > 640); save("cuff", b)      # the far inside of the cuff, behind the leg
edge = np.clip((44-np.abs(xx-366))/12, 0, 1); t[..., :3] *= np.where(yy < 632, 0.62+0.38*edge, 1)[..., None]                 # the tube turns away at its sides
save("short", t)
json.dump({"parts": parts, "half": info["half"]}, open(os.path.join(OUT, "parts.json"), "w")); print(parts)

#!/usr/bin/env python3
"""Pieces for dev/climb-rework.html: takes what cut_back.py cut (dev/rig/parts-back/) and splits the body at the belt, so the shirt can slide over the shorts,
and cuts each shorts leg as a full tube from the hip to the cuff, so a raised thigh stays inside its shorts. python3 dev/rig/cut_climb.py -> dev/rig/parts-climb/"""
import json, os, shutil
import cv2, numpy as np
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
for n in ("head", "bag", "handL", "handR", "armL", "armR", "legL", "legR", "shoeL", "shoeR", "pack"):
    shutil.copy(os.path.join(SRC, n+".png"), OUT); p = info["parts"][n]; parts[n] = [p["x"], p["y"], p["w"], p["h"]]

body = full("body"); hem = 543.5+9*(1-((xx-320)/90)**2)                     # the painted lower edge of the shirt
shirt = body.copy(); shirt[..., 3] *= np.clip(hem-yy+0.5, 0, 1)

# the cloth itself comes from the painted pull (a whole shirt seen from behind, sleeve and all); only the shape stays the rig's
CLIMB = os.path.join(HERE, "../../assets/mascot/climber/variants/nopack/climb/")
def painted(n): return np.asarray(Image.open(CLIMB+n+".png").convert("RGB")).astype(np.float32)
def pick(a, x, y): return cv2.remap(a, x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC).clip(0, 255)
pull = painted("climb-pull"); hemS = lambda x: 616.5-11*((x-328)/68)**2
px, py = xx-47, yy+hemS(xx-47)-hemS(xx); ring = np.clip(np.minimum(np.minimum(xx-331, 385-xx)/3, (yy-594)/4), 0, 1)[..., None]; pull = pull*(1-ring)+pick(pull, px, py)*ring    # no chalk bag ring over the hem
L = [(455, 262), (464, 250), (478, 246), (500, 247), (520, 253), (540, 262), (550, 264), (565, 268), (575, 270), (585, 264), (595, 261), (605, 268), (620, 275)]; R = [(455, 396), (464, 408), (478, 398), (500, 390), (520, 391), (540, 398), (550, 404), (565, 400), (575, 398), (585, 405), (595, 409), (605, 407), (620, 400)]
shirt[..., 3] = np.maximum(shirt[..., 3], 255*poly([(229, 398), (235, 380), (239, 360), (250, 346), (266, 339), (374, 339), (390, 346), (401, 360), (405, 380), (411, 398)]))     # shoulders wide enough to meet the sleeves
row = shirt[..., 3] > 128; x0 = np.where(row.any(1), row.argmax(1), 230)[:, None].astype(np.float32); x1 = np.where(row.any(1), W-1-row[:, ::-1].argmax(1), 410)[:, None].astype(np.float32); u = (xx-x0)/(x1-x0)
sy = np.where(yy < 389, 478-(389-yy)*1.05, 478+(yy-389)/(hem-389)*138); lx, rx = [np.interp(sy, *zip(*e)) for e in (L, R)]; sx = lx+1.5+u*(rx-lx-3)
sy = np.where(yy < 389, sy, 478+(yy-389)/(hem-389)*(hemS(sx)-0.8-478)); cloth = pick(pull, sx, sy)
yoke = np.clip((np.abs(xx-320)-np.where(yy < 368, 40, 56))/10, 0, 1)[..., None]*(yy < 392)[..., None]; ys = 478+np.abs(389-yy)*0.8; lx, rx = [np.interp(ys, *zip(*e)) for e in (L, R)]; cloth = cloth*(1-yoke)+pick(pull, lx+5+u*(rx-lx-10), ys)*yoke; mid = (row & (yy > 400) & (yy < 530) & (u > 0.2) & (u < 0.8))
tone = shirt[mid][:, :3].mean(0); cloth = (cloth*(tone/cloth[mid].mean(0))).clip(0, 255); k = np.maximum(np.clip((yy-368)/6, 0, 1)[..., None], yoke); shirt[..., :3] = shirt[..., :3]*(1-k)+cloth*k; save("shirt", shirt)
def curve(pts, t): # evenly spaced points on a smooth line through pts
    pts = np.array(pts, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]; q = np.linspace(0, d[-1], 200); c = np.stack([np.convolve(np.pad(np.interp(q, d, pts[:, i]), 12, "reflect", reflect_type="odd"), np.ones(25)/25, "valid") for i in (0, 1)], 1); return np.stack([np.interp(t*199, np.arange(200), c[:, i]) for i in (0, 1)], -1)
v, u = np.mgrid[0:128, 0:120]; v = (v+0.5)/128; u = (u+0.5)/120; TOP = [(411, 471.5), (421, 477.5), (432, 488), (443, 500.5), (453, 507.5)]; LOW = [(393, 532), (399, 542), (406, 550), (414, 557.5)]; SEAM = [(411, 471.5), (400, 479), (393, 491), (391, 508), (391.5, 522), (393, 532)]; HEM = [(453, 507.5), (456.5, 514), (455, 525), (447, 540), (432, 553), (414, 557.5)]
P = curve(TOP, v)*(1-u)[..., None]+curve(LOW, v)*u[..., None]+curve(SEAM, u)*(1-v)[..., None]+curve(HEM, u)*v[..., None]
for q, m in ((TOP[0], (1-u)*(1-v)), (LOW[0], u*(1-v)), (TOP[-1], (1-u)*v), (LOW[-1], u*v)): P -= m[..., None]*np.array(q)
sl = pick(pull, P[..., 0], P[..., 1]); across = sl.mean((0, 2)); across = np.convolve(np.pad(across, 12, "edge"), np.ones(25)/25, "valid"); sl *= ((across.mean()/across)**0.6)[None, :, None]     # lit evenly: the arm turns, the light doesn't
sl *= tone/sl.mean((0, 1))*0.99
sl *= (0.62+0.38*np.clip((1-np.abs(u*2-1))*5, 0, 1)**0.7)[..., None]
for n in ("sleeveL", "sleeveR"): Image.fromarray(sl.clip(0, 255).round().astype(np.uint8)).convert("RGBA").save(os.path.join(OUT, n+".png")); parts[n] = [0, 0, 60, 64]
low = body.copy()
for y in range(515, 562): m = yy[y] < hem[y]+3; src = np.minimum(H-1, (hem[y]+4).astype(int)); low[y][m] = (low[src, np.arange(W)]*[0.55, 0.55, 0.55, 1])[m]   # belt carried on up inside the shirt, in its shade
low[..., 3] *= (yy > 518); save("pelvis", low)

# the shorts leg, from the side with no chalk bag, as the right leg
im = np.asarray(Image.open(CLIMB+"climb-hang-two.png").convert("RGBA")).astype(np.float32)[:, ::-1]
im = np.roll(im, 1, 1); t = im.copy(); top = 584
for y in range(520, top): t[y] = t[top+min(top-y, 40-abs((top-y) % 80-40))]     # up inside the hip: the same cloth, mirrored
ang = np.linspace(np.pi, 2*np.pi, 30); dome = [(366+44*np.cos(a), 580+40*np.sin(a)) for a in ang]
leg = poly(dome+[(410, 600), (411, 630), (416, 640), (418, 650), (410, 654.5), (396, 656.5), (370, 656), (345, 657), (331, 658), (323, 652), (323, 640), (322, 628), (322, 600)])
t[..., 3] = 255*leg*np.where(yy < top, 1, t[..., 3]/255)
r = ((xx-370.5)/46.5)**2+((yy-654)/12.5)**2; b = np.zeros_like(t); b[..., :3] = t[640, 360, :3]*0.30; b[..., 3] = 255*np.clip((1-r)*7, 0, 1)*(yy > 640); save("cuff", b)      # the far inside of the cuff, behind the leg
edge = np.clip((44-np.abs(xx-366))/12, 0, 1); t[..., :3] *= np.where(yy < 632, 0.62+0.38*edge, 1)[..., None]                 # the tube turns away at its sides
save("short", t)
if os.path.isdir(os.path.join(HERE, "painted")): import cut_painted; cut_painted.paint(parts)      # new cloth, painted for these pieces (cut_looks.py, cutting another climber, goes without)
import cut_front; cut_front.cut(parts); edge = parts.pop("edge")          # the front of him, for the turn
json.dump({"parts": parts, "edge": edge, "half": info["half"]}, open(os.path.join(OUT, "parts.json"), "w")); print(parts)

# one picture for the app, and the table that goes with it (BEND_INFO in crux.html): piece: [x, y on the sheet, its size there, x, y on the painting, w, h]
from PIL import Image as I
pics = {k: I.open(os.path.join(OUT, k+".png")).convert("RGBA") for k in parts}; pics["sleeveR"] = pics["sleeveL"]; order = sorted(k for k in pics if k != "sleeveR"); order.sort(key=lambda k: -pics[k].height); AW, G = 1000, 6; x = y = G; row = 0; at = {}
for k in order:
    w, h = pics[k].size
    if x+w+G > AW: x, y, row = G, y+row+G, 0
    at[k] = (x, y); x += w+G; row = max(row, h)
sheet = I.new("RGBA", (AW, y+row+G)); at["sleeveR"] = at["sleeveL"]
for k in order: sheet.paste(pics[k], at[k])
sheet.save(os.path.join(HERE, "../../assets/mascot/climber/bend/back.webp"), quality=93, method=6, exact=True)
table = {"sheet": {k: [*at[k], *pics[k].size] for k in sorted(parts)}, "parts": {k: parts[k] for k in sorted(parts)}, "edge": edge, "half": {k: info["half"][k] for k in ("armR", "legR")}}
open(os.path.join(OUT, "app.json"), "w").write(json.dumps(table, separators=(",", ":"))); print(sheet.size)

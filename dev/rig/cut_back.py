#!/usr/bin/env python3
"""Cuts the no-backpack climber's two-hand hang (climb-hang-two, seen from behind) into the parts the BEND CLIMBER block in crux.html bends.
python3 dev/rig/cut_back.py -> dev/rig/parts-back/. One painting, plus the shoe from climb-reach-left. Each limb is straightened into a strip with its painted width kept."""
import json, os
import numpy as np, cv2
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "parts-back"); W, H = 640, 960
im = np.asarray(Image.open(os.path.join(HERE, "../../assets/mascot/climber/variants/nopack/climb/climb-hang-two.png")).convert("RGBA")).astype(np.float32)
os.makedirs(OUT, exist_ok=True)
A = im[..., 3]/255; rgb = im[..., :3].copy()
solid = (A > 0.97).astype(np.uint8)          # colour under the soft outline comes from just inside it
_, lab = cv2.distanceTransformWithLabels(1-solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.where(solid); idx = np.zeros(lab.max()+1, int); idx[lab[ys, xs]] = np.arange(len(ys))
rgb = np.where((A < 0.97)[..., None], rgb[ys[idx[lab]], xs[idx[lab]]], rgb)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def poly(pts):
    k = 4; m = Image.new("L", (W*k, H*k), 0); ImageDraw.Draw(m).polygon([(x*k, y*k) for x, y in pts], fill=255)
    return np.asarray(m.resize((W, H), Image.BOX)).astype(np.float32)/255
def smooth(points, n=12):
    p = np.array(points, float); out = []
    for i in range(len(p)):
        a, b, c, d = p[i-1], p[i], p[(i+1) % len(p)], p[(i+2) % len(p)]
        for t in np.arange(n)/n: out.append(tuple(0.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)))
    return out
parts, prof = {}, {}
def save(name, c, a, pad=3):
    a = np.clip(a, 0, 1); ys, xs = np.where(a > 0.004); y0, y1, x0, x1 = max(ys.min()-pad, 0), min(ys.max()+pad+1, a.shape[0]), max(xs.min()-pad, 0), min(xs.max()+pad+1, a.shape[1])
    Image.fromarray(np.dstack([np.clip(c, 0, 255), a*255])[y0:y1, x0:x1].round().astype(np.uint8)).save(os.path.join(OUT, name+".png"))
    parts[name] = {"x": int(x0), "y": int(y0), "w": int(x1-x0), "h": int(y1-y0)}
def strip(name, c, ys, mid, half, shape, wide=60):
    """Straighten a limb: one texture row per picture row, stretched to the same width. `shape` is the limb's half-width, kept for drawing."""
    u = (np.arange(wide)+0.5)/wide*2-1
    mx = (mid[:, None]+half[:, None]*0.97*u[None]).astype(np.float32); my = np.repeat(ys[:, None], wide, 1).astype(np.float32)
    t = cv2.remap(c.astype(np.float32), mx, my, cv2.INTER_CUBIC)
    save(name, t, np.ones(t.shape[:2]), 0)
    prof[name] = [round(float(v), 2) for v in np.interp(np.linspace(0, len(ys)-1, 24), np.arange(len(ys)), shape)]

HEAD = smooth([(320, 119), (290, 120.5), (275, 124), (240, 135), (210, 158), (188, 190), (172, 225), (167.5, 258), (172, 290), (184, 317), (205, 336), (235, 350), (270, 359.5), (320, 363.5), (365, 360), (405, 351), (437, 334), (458, 312), (470, 280), (471.5, 250), (464, 222), (450, 188), (425, 156), (395, 134), (364, 124.5), (350, 120.5)])
m_head = poly(HEAD); save("head", rgb, A*m_head)
BAG = smooth([(373, 531), (378, 523), (389, 520), (392, 516), (400, 514.5), (410, 517), (414, 521), (428, 524), (437, 530), (437, 538), (434, 545), (437, 570), (439.5, 596), (434, 606), (420, 613), (402, 615.5), (384, 612), (370, 606), (364.5, 598), (367, 575), (372, 545)])
m_bag = poly(BAG); save("bag", rgb, A*m_bag)

# the picture without its chalk bag: the right hip is the left hip mirrored
m2 = cv2.GaussianBlur(cv2.dilate(m_bag, np.ones((7, 7))), (0, 0), 1)[..., None]
M = np.float32([[-1, 0, 640], [0, 1, 0]]); flip = lambda p: cv2.warpAffine(p, M, (W, H), flags=cv2.INTER_LINEAR)
clean = rgb*(1-m2)+flip(rgb)*m2; cleanA = np.where(m2[..., 0] > 0.01, np.maximum(flip(A)*m2[..., 0], A*(1-m2[..., 0])), A)

# body: tee without sleeves, belt, and the seat of the shorts
body = clean.copy()
for y in range(300, 366):                     # tee and neck carry on up behind the head
    s = 366+(366-y) % 30; body[y] = np.where((np.abs(xx[y]-320) < 36)[:, None], rgb[370+(366-y) % 7]*0.85, body[s])
hem = smooth([(318, 320), (258, 330), (251, 362), (236, 384), (227, 402), (226, 420), (231, 450), (232, 480), (228, 505), (231, 520), (227, 535), (231, 550), (230, 580), (229, 598), (240, 611), (275, 619), (300, 623), (320, 626),
              (340, 623), (365, 619), (400, 611), (411, 598), (410, 580), (409, 550), (413, 535), (409, 520), (412, 505), (408, 480), (409, 450), (414, 420), (413, 402), (404, 384), (389, 362), (382, 330)], 6)
m_body = poly(hem)
ba = m_body*np.where((yy < 366) | (cv2.dilate(m_bag, np.ones((13, 13))) > 0), 1, cleanA)
rim = np.clip(1-cv2.GaussianBlur(m_body, (0, 0), 1.4), 0, 1)*(yy < 425)
save("body", body*(1-0.35*np.clip(rim*1.6, 0, 1))[..., None], ba)

# shoe: the side-on one from the reaching picture (the hang's shoes dangle toes-down and can't look like they stand on anything)
s2 = np.asarray(Image.open(os.path.join(HERE, "../../assets/mascot/climber/variants/nopack/climb/climb-reach-left.png")).convert("RGBA")).astype(np.float32)
SHOE = s2[..., :3]; SHOE_A = s2[..., 3]/255*poly(smooth([(455.5, 565), (456.5, 557), (462, 553), (471, 553), (479, 556), (483, 562), (490, 564), (497, 562.5), (501, 557), (502.5, 546), (501, 535), (501.5, 527), (508, 522), (515, 523), (525, 517), (535, 516), (546, 519), (557, 529),
    (563, 540), (565, 552), (562, 565), (554, 576), (541, 586), (534, 594), (526, 608), (518, 619), (506, 628), (492, 633), (480, 634), (469, 628), (465, 617), (461, 600), (460, 580), (455, 573)], 6))

for side, P, a, c in (("R", rgb, A, clean), ("L", flip(rgb), flip(A), flip(rgb))):   # the left side is cut from the mirrored picture
    f = (lambda p: p) if side == "R" else flip
    hd = f(m_head)
    ys_ = np.arange(104, 332).astype(np.float32); ky = [104, 112, 140, 165, 190, 205, 225, 250, 280, 305, 332]
    edge = lambda y: float(470+np.argmax(a[int(y), 470:540] < 0.5))
    out_ = np.array([edge(y) for y in ky[:-1]]+[472.0]); half = np.array([23, 23, 27.5, 30, 28.5, 27, 25.5, 25, 25, 25, 25.0])
    mid = out_-half
    # paint only from the forearm (nothing covers it), run back and forth up the limb; the painted width is kept
    hh = cv2.GaussianBlur(np.interp(ys_, ky, half).astype(np.float32)[None], (0, 0), 5)[0]
    sy = (117+np.abs((ys_-117+67) % 134-67)).astype(np.float32); sy[ys_ < 117] = ys_[ys_ < 117]
    strip("arm"+side, P, sy, np.interp(sy, ky, mid), np.interp(sy, ys_, hh), hh)
    HAND = smooth([(441, 78), (442, 66), (448, 60), (447, 48), (454, 37), (466, 33), (476, 38), (489, 35.5), (501, 44), (510, 45), (519, 52), (522, 60), (526, 68), (523, 77), (517, 80), (516, 92), (509, 102), (503, 110), (480, 116), (457, 109), (447, 98), (442, 88)])
    hm = poly(HAND)*a*np.clip((115-yy)/9, 0, 1)
    save("hand"+side, P, hm)
    M3 = cv2.getPerspectiveTransform(np.float32([(400, 367), (421, 417), (470, 368), (452, 320)]), np.float32([(0, 0), (60, 0), (60, 64), (0, 64)]))
    sl = cv2.warpPerspective(P, M3, (60, 64), flags=cv2.INTER_AREA); hid = cv2.warpPerspective(np.maximum(hd, 1-a), M3, (60, 64)) > 0.02
    sl = cv2.inpaint(np.clip(sl, 0, 255).astype(np.uint8), cv2.dilate(hid.astype(np.uint8), np.ones((3, 3)))*255, 4, cv2.INPAINT_TELEA).astype(np.float32)
    v = (np.arange(60)+0.5)/60*2-1; sl *= (0.55+0.45*np.clip((1-np.abs(v))*30/2, 0, 1))[None, :, None]
    save("sleeve"+side, sl, np.ones((64, 60)), 0)
    # leg: skin from the cuff to the ankle, carried up inside the shorts
    ys_ = np.arange(668, 797).astype(np.float32); l = np.array([330+np.argmax(a[int(y), 330:380] > 0.5) for y in ys_], np.float32); r = np.array([380+np.argmax(a[int(y), 380:430] < 0.5) for y in ys_], np.float32)
    l[ys_ > 776] = l[ys_ <= 776][-1]; r[ys_ > 782] = r[ys_ <= 782][-1]
    g = lambda q: cv2.GaussianBlur(q[None], (0, 0), 3, borderType=cv2.BORDER_REPLICATE)[0]
    mid, half = g((l+r)/2), g((r-l)/2)
    up = 88; ref = 668+np.abs((np.arange(up)[::-1]) % 60-30)      # mirrored rows
    Y = np.concatenate([ref, ys_]).astype(np.float32); mm = np.interp(Y, ys_, mid); hh = np.interp(Y, ys_, half)
    shoe_y = np.where(Y > 764, 1528-Y, Y).astype(np.float32)      # nothing of the shoe in the skin
    strip("leg"+side, P, shoe_y, np.interp(shoe_y, ys_, mid), np.interp(shoe_y, ys_, half), np.concatenate([np.linspace(30, half[0], up), half]))
    save("shoe"+side, SHOE, SHOE_A)
    # the shoe as the hang itself shows it, sole towards us: worn when he hangs from both hands
    save("heel"+side, P, a*poly([(200+x/3, 560+y/3) for x, y in [(396, 790), (402, 742), (426, 698), (462, 668), (468, 640), (478, 626), (528, 626), (538, 640), (542, 670), (578, 692), (606, 740), (632, 850), (650, 940), (600, 1050), (420, 1050), (394, 950), (408, 880), (390, 830)]]))
    # shorts leg (always from the side without the bag)
    q = flip(rgb); qa = flip(A)
    TH = [(321, 583), (410, 583), (411, 630), (416, 640), (418.5, 652), (412, 663), (397, 668), (370, 669), (340, 669), (326, 664), (322, 650), (323, 640), (321, 628)]
    leghole = poly([(333, 656), (345, 655), (370, 654), (396, 656), (397, 680), (332, 680)])
    save("short"+side, q, poly(TH)*qa*(1-leghole))
# the default look's backpack, from its own painting of the same pose: worn over the tee, under the head and the chalk bag
d = np.asarray(Image.open(os.path.join(HERE, "../../assets/mascot/climber/default/climb/climb-hang-two.png")).convert("RGBA")).astype(np.float32)
PACK = [(160+x/1.8806, 300+y/1.8826) for x, y in [(163, 60), (222, 60), (226, 120), (236, 176), (262, 171), (330, 168), (362, 174), (372, 130), (386, 60), (438, 60), (437, 108), (424, 150), (413, 196), (420, 225), (423, 310), (428, 395), (426, 418), (404, 428),
    (398, 470), (390, 520), (384, 552), (330, 564), (240, 562), (236, 588), (202, 588), (198, 562), (152, 556), (142, 530), (100, 520), (96, 480), (94, 418), (102, 402), (98, 366), (92, 362), (92, 330), (100, 326), (106, 302), (124, 290), (134, 232), (160, 204), (190, 192), (180, 150), (170, 108)]]
pm = poly(PACK); gc = np.where(pm > 0.5, cv2.GC_PR_FGD, cv2.GC_BGD).astype(np.uint8); gc[cv2.erode(pm, np.ones((19, 19))) > 0.9] = cv2.GC_FGD; gc[d[..., 3] < 200] = cv2.GC_BGD
bgd = np.array([210, 190, 160]); flat = np.where(d[..., 3:] > 200, d[..., :3], bgd).astype(np.uint8)
cv2.grabCut(cv2.cvtColor(flat, cv2.COLOR_RGB2BGR), gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
pk = cv2.morphologyEx(np.isin(gc, (1, 3)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5))); pk = cv2.erode(cv2.morphologyEx(pk, cv2.MORPH_CLOSE, np.ones((9, 9))), np.ones((3, 3))).astype(np.float32)
save("pack", d[..., :3], cv2.GaussianBlur(pk, (0, 0), 0.9))
json.dump({"size": [W, H], "parts": parts, "half": prof}, open(os.path.join(OUT, "parts.json"), "w"), indent=1); print({k: (v["x"], v["y"], v["w"], v["h"]) for k, v in parts.items()})

# one picture for the app (assets/mascot/climber/bend/back.webp) and the table that goes with it (BEND_CUT in crux.html)
order = sorted(parts, key=lambda k: -parts[k]["h"]); AW, G = 760, 6; x = y = G; row = 0; at = {}
for k in order:
    w, h = parts[k]["w"], parts[k]["h"]
    if x+w+G > AW: x, y, row = G, y+row+G, 0
    at[k] = (x, y); x += w+G; row = max(row, h)
sheet = Image.new("RGBA", (AW, y+row+G))
for k in order: sheet.paste(Image.open(os.path.join(OUT, k+".png")), at[k])
os.makedirs(os.path.join(HERE, "../../assets/mascot/climber/bend"), exist_ok=True); sheet.save(os.path.join(HERE, "../../assets/mascot/climber/bend/back.webp"), quality=93, method=6, exact=True)
table = "{ "+", ".join("%s:[%s]" % (k, ",".join(str(v) for v in (*at[k], parts[k]["x"], parts[k]["y"], parts[k]["w"], parts[k]["h"]))) for k in sorted(parts))+" }"
print("BEND_CUT =", table); print("BEND_HALF =", json.dumps({"arm": prof["armR"], "leg": prof["legR"]}).replace(" ", "")); print(sheet.size)

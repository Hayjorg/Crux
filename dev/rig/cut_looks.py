#!/usr/bin/env python3
"""The bending climber's other looks and his clothes, all laid out exactly like assets/mascot/climber/bend/back.webp, so the app needs one table for everything.
  look-slate.webp, look-moss.webp, look-sandstone.webp   a whole climber each: the same cuts, made from that climber's own paintings (what his backpack hides is the default's cloth in his colours)
  wear-shirt.webp, wear-shorts.webp (greys), wear-blue.webp (shoes), wear-teal.webp (chalk bag)   laid over a climber, in the colours of the assets/outfit layers, so the app tints them the same way
  hat-teal-knit.webp, hat-painted-beanie.webp, hat-headlamp.webp   back, front and side of a hat, with their own table (hats.json -> BEND_HATS)
python3 dev/rig/cut_climb.py && python3 dev/rig/cut_looks.py, then into-app.py"""
import json, os, shutil, subprocess, sys, tempfile
import cv2, numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); ASSETS = os.path.join(HERE, "../../assets"); ART = os.path.join(ASSETS, "mascot/climber"); BEND = os.path.join(ART, "bend"); PARTS = os.path.join(HERE, "parts-climb")
APP = json.load(open(os.path.join(PARTS, "app.json"))); SHEET, BOX = APP["sheet"], APP["parts"]
def rgba(p): return np.asarray(Image.open(p).convert("RGBA")).astype(np.float32)
def write(name, a, q=90): Image.fromarray(a.clip(0, 255).round().astype(np.uint8)).save(os.path.join(BEND, name+".webp"), quality=q, method=6); print(name, os.path.getsize(os.path.join(BEND, name+".webp"))//1024, "KB")
def lum(a): return a[..., :3]@np.float32([0.3, 0.59, 0.11])
def soft(m, s=0.8): return cv2.GaussianBlur(m.astype(np.float32), (0, 0), s)
def poly(shape, pts, k=4):
    m = Image.new("L", (shape[1]*k, shape[0]*k), 0); ImageDraw.Draw(m).polygon([(x*k, y*k) for x, y in pts], fill=255); return np.asarray(m.resize((shape[1], shape[0]), Image.BOX)).astype(np.float32)/255
def under(shape, line): xs = np.arange(shape[1]); return np.clip(np.arange(shape[0])[:, None]-np.interp(xs, *zip(*line))[None]+0.5, 0, 1).astype(np.float32)
def fill(c, good): # colour from the nearest good pixel
    _, lab = cv2.distanceTransformWithLabels((~good).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); ys, xs = np.where(good); ix = np.zeros(lab.max()+1, int); ix[lab[ys, xs]] = np.arange(len(ys)); return np.where(good[..., None], c, c[ys[ix[lab]], xs[ix[lab]]])
back = rgba(os.path.join(BEND, "back.webp")); base = {}
for n, (x, y, w, h) in SHEET.items(): base[n] = back[y:y+h, x:x+w].copy()
def sheet(pieces, q=90, name=None):
    out = np.zeros_like(back)
    for n, a in pieces.items(): x, y, w, h = SHEET[n]; out[y:y+h, x:x+w] = a
    write(name, out, q)

# ---- which pixels of each piece are shirt, shorts, shoe colour, bag colour
shirt, shorts, shoe, bag = {}, {}, {}, {}
s = base["shirt"].shape; shirt["shirt"] = 1-poly(s, [(60, -5), (136, -5), (136, 47), (127, 54), (112, 58), (95, 59.5), (80, 58), (68, 54), (60, 47)])
s = base["fshirt"].shape; neck = lambda sh: 1-poly(sh, [(58, 30), (72, 41), (90, 54), (106, 66), (118, 70), (130, 67), (137, 57), (139, 28)]); shirt["fshirt"] = under(s, [(0, 29), (70, 31), (140, 28), (170, 24), (189, 24)])*neck(s)
a = base["fshirtP"]; pale = np.clip((cv2.GaussianBlur(lum(a), (0, 0), 1.2)-88)/50, 0, 1); shirt["fshirtP"] = soft(pale*under(s, [(0, 29), (70, 31), (140, 28), (189, 24)])*neck(s), 0.6)
shirt["sleeveL"] = np.ones(base["sleeveL"].shape[:2], np.float32)
s = base["pelvis"].shape; low = [(0, 32), (12, 33), (40, 37), (70, 39), (120, 39), (150, 36), (180, 32), (190, 31)]; shirt["pelvis"] = 1-under(s, low); shorts["pelvis"] = under(s, [(0, 50), (12, 52), (35, 58), (60, 60), (130, 60), (155, 57), (178, 51), (190, 50)])
a = base["fpelvis"]; shirt["fpelvis"] = soft(np.clip((cv2.GaussianBlur(lum(a), (0, 0), 1.5)-85)/50, 0, 1)*(1-under(s, [(0, 14), (30, 19), (60, 25), (130, 24), (160, 14), (190, 10)]))*(np.abs(np.arange(190)-95) < 80), 0.8)
shorts["fpelvis"] = under(s, [(0, 53), (20, 55), (70, 61), (90, 65), (125, 65), (150, 62), (190, 53)]); shorts["short"] = np.ones(base["short"].shape[:2], np.float32); shorts["cuff"] = np.ones(base["cuff"].shape[:2], np.float32)
orange = lambda a, lo: soft(np.clip((a[..., 0]-a[..., 2]-lo)/35, 0, 1), 0.5)
for n in ("shoeL", "shoeR", "fshoe"): shoe[n] = orange(base[n], 75)
s = base["bag"].shape; bag["bag"] = orange(base["bag"], 70)*under(s, [(0, 28), (20, 31), (40, 33), (82, 28)])

# ---- the clothes: how the outfit layers changed the climber's colours, learned from the pictures that have both, and done to the pieces
def pairs(art, frames, keep):
    X, Y = [], []
    for f in frames:
        b, l = rgba(os.path.join(ART, "default", f)), rgba(os.path.join(ASSETS, "outfit", art, f)); m = (l[..., 3] > 250) & (b[..., 3] > 250) & keep(b); X.append(b[m][:, :3]); Y.append(l[m][:, :3])
    return np.concatenate(X), np.concatenate(Y)
FR = ["jump/jump-02.png", "idle/idle-01.png", "climb/climb-reach-left.png"]
def greys(art, masks): # as light and as lively as the painted layer, whatever light the piece was painted in
    Y = lum(pairs(art, FR, lambda b: np.ones(b.shape[:2], bool))[1]); out = {}
    for n, m in masks.items():
        l = lum(base[n]); k = l[(m > 0.95) & (base[n][..., 3] > 250)]; dim = 0.32 if n == "cuff" or (n == "pelvis" and art == "shirt") else 1
        g = Y.mean()*dim+(l-k.mean())*min(1.2, Y.std()/max(k.std(), 1))*dim; g = np.where(g > 176, 176+(g-176)*0.3, g).clip(6, 205); out[n] = np.dstack([g, g, g, m*base[n][..., 3]])
    return out
def dyes(art, masks): # every orange goes to the colour it went to in the painted layers
    X, Y = pairs(art, FR, lambda b: b[..., 0]-b[..., 2] > 80); f = lambda c: np.concatenate([np.ones(c.shape[:-1]+(1,)), c/255, (c/255)**2], -1); k = np.linalg.lstsq(f(X), Y, rcond=None)[0]; lo, hi = np.percentile(Y, 1, axis=0), np.percentile(Y, 99.5, axis=0)
    return {n: np.dstack([(f(base[n][..., :3])@k).clip(lo*0.55, hi), m*base[n][..., 3]]) for n, m in masks.items()}
for art, how, masks in (("shirt", greys, shirt), ("shorts", greys, shorts), ("blue", dyes, shoe), ("teal", dyes, bag)): sheet(how(art, masks), 88, "wear-"+art)

# ---- hats: from behind (the layer on climb-hang-two, whose head is the back head), from the front (jump-02, moved as cut_front.py moves that head) and a plain stretch for the sides
yy, xx = np.mgrid[0:960, 0:640].astype(np.float32); HATS = ("teal-knit", "painted-beanie", "headlamp"); pics, edges = {}, {}
for art in HATS:
    b, f = [rgba(os.path.join(ASSETS, "outfit", art, p)) for p in ("climb/climb-hang-two.png", "jump/jump-02.png")]; b, f = [np.dstack([fill(q[..., :3], q[..., 3] > 200), q[..., 3]]) for q in (b, f)]; f = cv2.warpAffine(f, np.float32([[1, 0, -30], [0, 1, -47]]), (640, 960)); pics[art] = {"hat": b, "fhat": f}; edges[art] = {}
    for n, q, h in (("hat", b, "head"), ("fhat", f, "fhead")):                 # his outline with the hat on, row by row
        m = np.zeros((960, 640), bool); X, Y, w, hh = BOX[h]; m[Y:Y+hh, X:X+w] = base[h][..., 3] > 128; m |= q[..., 3] > 128; r = np.where(m.any(1))[0]; t = np.linspace(r[0], r[-1], 41).round().astype(int)
        edges[art][n] = [int(r[0]), int(r[-1]), [[int(m[i].argmax()), int(640-m[i][::-1].argmax())] for i in t]]
    y0, y1, e = edges[art]["hat"]; e = np.array(e, float); at = np.linspace(y0, y1, 41); L = lambda y: np.interp(y, at, e[:, 0]); R = lambda y: np.interp(y, at, e[:, 1]); u = np.sin(np.radians(np.linspace(-46, 46, 150) if art == "painted-beanie" else np.linspace(17, 52, 150))); rows = np.arange(960)
    brim = np.array([[np.where(b[:, int((L(y)+R(y))/2+v*(R(y)-L(y))/2)-1 if v < 1 else 0, 3] > 128)[0].max() for y in (230,)][0] if b[:, int((L(230)+R(230))/2+v*(R(230)-L(230))/2)-1, 3].max() > 128 else np.nan for v in np.r_[u, 0.90]]); shift = brim[:-1]-brim[-1]; brim0 = brim[-1]
    Y = rows[:, None]+shift[None]*np.clip((rows[:, None]-brim0+110)/70, 0, 1); X = (L(Y)+R(Y))/2+u[None]*(R(Y)-L(Y))/2; s = cv2.remap(b, X.astype(np.float32), Y.astype(np.float32), cv2.INTER_CUBIC).clip(0, 255); x = np.linspace(0, 1, 150); fe = np.clip(np.minimum(x, 1-x)/0.22, 0, 1); s[..., 3] *= fe*fe*(3-2*fe); pics[art]["hatside"] = s
at, box, x = {}, {}, 4
for n in ("hat", "fhat", "hatside"):
    m = np.max([pics[a][n][..., 3] for a in HATS], 0) > 1; ys, xs = np.where(m); box[n] = [int(xs.min())-2, int(ys.min())-3, int(np.ptp(xs))+5, int(np.ptp(ys))+7]
    if n == "hatside": box[n][0], box[n][2] = 0, 150
    at[n] = [x, 4, box[n][2], box[n][3]]; x += box[n][2]+6
for a in HATS:
    out = np.zeros((max(v[3] for v in at.values())+8, x, 4), np.float32)
    for n in at: (X, Y, w, h), (q, r, _, _) = box[n], at[n]; out[r:r+h, q:q+w] = pics[a][n][Y:Y+h, X:X+w]
    write("hat-"+a, out, 90)
open(os.path.join(PARTS, "hats.json"), "w").write(json.dumps({"size": [out.shape[1], out.shape[0]], "sheet": at, "parts": box, "edge": edges}, separators=(",", ":")))
if "hats" in sys.argv: sys.exit()

# ---- the other climbers
def cuts(v): # the same cuts from his own paintings
    d = tempfile.mkdtemp(); os.makedirs(d+"/dev/rig"); os.makedirs(d+"/assets/mascot/climber/bend"); os.makedirs(d+"/assets/mascot/climber/variants")
    for f in ("cut_back.py", "cut_climb.py", "cut_front.py"): shutil.copy(os.path.join(HERE, f), d+"/dev/rig")
    for to in ("default", "variants/nopack"): shutil.copytree(os.path.join(ART, "variants", v), d+"/assets/mascot/climber/"+to)
    for f in ("cut_back.py", "cut_climb.py"): subprocess.run([sys.executable, d+"/dev/rig/"+f], check=True, stdout=subprocess.DEVNULL)
    boxes = json.load(open(d+"/dev/rig/parts-climb/app.json"))["parts"]; out = {}
    for n, (x, y, w, h) in BOX.items():                                       # onto the default's place and outline
        a = rgba(d+"/dev/rig/parts-climb/"+n+".png"); X, Y, _, _ = boxes[n]; H, W = base[n].shape[:2]; c = np.zeros((H, W, 4), np.float32); dx, dy = (X-x, Y-y) if n[:3] not in ("arm", "leg", "sle", "ski") else (0, 0)
        x0, y0 = max(0, dx), max(0, dy); q = a[max(0, -dy):, max(0, -dx):][:H-y0, :W-x0]; c[y0:y0+q.shape[0], x0:x0+q.shape[1]] = q; good = c[..., 3] > (250 if n != "skin" else 40)
        if n in ("head", "fhead"): good &= cv2.erode((c[..., 3] > 250).astype(np.uint8), np.ones((3, 3))).astype(bool); good = tidy(v, n, c, good)
        out[n] = np.dstack([fill(c[..., :3], good), base[n][..., 3]])
    shutil.rmtree(d); return out
def tidy(v, n, c, good): # the arms and the neck next to his head are another colour than it is
    if v == "sandstone": return good
    r, b = cv2.GaussianBlur(c[..., 0], (0, 0), 1), cv2.GaussianBlur(c[..., 2], (0, 0), 1); g = cv2.GaussianBlur(c[..., 1], (0, 0), 1); tan = ((r > b+12) & (r > g+4)).astype(np.uint8); H, W = tan.shape
    eyes = np.zeros((H, W), np.uint8)
    if n == "fhead": eyes[80:190, 90:320] = 1
    return good & ~(cv2.dilate(tan*(1-eyes), np.ones((5, 5))).astype(bool))
def recolour(src, m, ref_from, ref_to): # the default's cloth in the light and colour of his
    f, t = ref_from.reshape(-1, 3), ref_to.reshape(-1, 3); lf, lt = lum(f), lum(t); g = min(1.5, (lt.std()/lt.mean())/(lf.std()/lf.mean())); c = t.mean(0)*((lum(src)/lf.mean()).clip(0.05, 3)**g)[..., None]; m = m[..., None]; return np.dstack([src[..., :3]*(1-m)+c*m, src[..., 3]])
for v in ("slate", "moss", "sandstone"):
    p = cuts(v); m = shirt["fshirtP"] > 0.95; sf, st = base["fshirtP"][m][:, :3], p["fshirtP"][m][:, :3]; k = np.s_[75:112, 14:88]; tf, tt = base["short"][k][..., :3], p["short"][k][..., :3]
    p["shirt"] = recolour(base["shirt"], shirt["shirt"], sf, st); p["sleeveL"] = p["sleeveR"] = recolour(base["sleeveL"], shirt["sleeveL"], sf, st); p["short"] = recolour(base["short"], shorts["short"], tf, tt)
    p["pelvis"] = recolour(base["pelvis"], shorts["pelvis"], tf, tt); d = shirt["pelvis"][..., None]; p["pelvis"][..., :3] = p["pelvis"][..., :3]*(1-d)+(base["pelvis"][..., :3]*st.mean(0)/sf.mean(0))*d
    if v == "sandstone": a = p["shirt"]; nk = (1-shirt["shirt"])[..., None]; a[..., :3] = a[..., :3]*(1-nk)+p["armL"][..., :3].mean((0, 1))*lum(base["shirt"])[..., None]/lum(base["armL"]).mean()*nk
    del p["fshirt"]                                                          # they always wear their pack
    sheet(p, 90, "look-"+v)

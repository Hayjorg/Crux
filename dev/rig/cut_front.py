#!/usr/bin/env python3
"""The front of the climber, for the turn between facing us and facing the wall: head, shirt, belt and shoe, cut from the painted jump drawings and laid out in the frame of the back pieces
(head round x 320, shirt and shorts where cut_climb.py has them), so one wrap round the body takes both. Run by cut_climb.py: python3 dev/rig/cut_front.py alone writes dev/rig/parts-climb/f*.png"""
import os
import cv2, numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "parts-climb"); ART = os.path.join(HERE, "../../assets/mascot/climber/"); W, H = 640, 960
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
def load(p):
    a = np.asarray(Image.open(ART+p).convert("RGBA")).astype(np.float32); s = (a[..., 3] > 247).astype(np.uint8); _, lab = cv2.distanceTransformWithLabels(1-s, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.where(s); ix = np.zeros(lab.max()+1, int); ix[lab[ys, xs]] = np.arange(len(ys)); a[..., :3] = np.where((a[..., 3] < 247)[..., None], a[ys[ix[lab]], xs[ix[lab]], :3], a[..., :3]); return a
def poly(pts, k=4):
    m = Image.new("L", (W*k, H*k), 0); ImageDraw.Draw(m).polygon([(x*k, y*k) for x, y in pts], fill=255); return np.asarray(m.resize((W, H), Image.BOX)).astype(np.float32)/255
def smooth(p, n=10):
    p = np.array(p, float); o = []
    for i in range(len(p)):
        a, b, c, d = p[i-1], p[i], p[(i+1) % len(p)], p[(i+2) % len(p)]
        for t in np.arange(n)/n: o.append(tuple(0.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)))
    return o
def remap(a, x, y): return cv2.remap(a, x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT).clip(0, 255)
def lerp(v, pts): return np.interp(v, *zip(*pts))
def cut(parts):
    def save(name, a):
        ys, xs = np.where(a[..., 3] > 1); y0, y1, x0, x1 = max(0, ys.min()-3), ys.max()+4, max(0, xs.min()-3), xs.max()+4
        Image.fromarray(a[y0:y1, x0:x1].clip(0, 255).round().astype(np.uint8)).save(os.path.join(OUT, name+".png")); parts[name] = [int(x0), int(y0), int(x1-x0), int(y1-y0)]
    bare2, bare3 = load("variants/nopack/jump/jump-02.png"), load("variants/nopack/jump/jump-03.png"); pack3 = load("default/jump/jump-03.png")
    # head: everything above the shirt; its lower edge is the painted one. The neck (x 350, y 410 in the drawing) goes to where the back head sits on its neck
    chin = [(150, 356), (158, 372), (175, 385), (200, 395), (240, 404), (290, 409.5), (330, 411), (370, 408), (410, 401), (440, 390), (460, 375), (472, 356)]
    m = np.clip(np.interp(xx, *zip(*chin))-yy+0.5, 0, 1); h = bare2.copy(); h[..., 3] *= m; save("fhead", remap(h, xx+30, yy+47))
    # shirt: between the sleeves, rows stretched to the back shirt's
    def shirt(src, name):
        L = [(452, 312), (460, 292), (470, 281), (485, 268), (500, 262), (530, 254), (560, 248), (600, 245)]; R = [(452, 372), (460, 384), (470, 394), (485, 399), (500, 401), (530, 402), (560, 406), (600, 409)]
        y = lerp(yy, [(330, 452), (372, 474), (552, 595)]); l, r = lerp(y, L), lerp(y, R); u = (xx-229)/182
        fold = 390 if name == "fshirtP" else 399; low = np.clip((yy-(424 if name == "fshirtP" else 408)-np.maximum(0, xx-fold)*0.3)/9, 0, 1)[..., None]; a = remap(src, l+u*(r-l), y); um = (2*fold-xx-229)/182; a = np.where((xx > fold)[..., None], a*(1-low)+remap(src, l+um*(r-l), y)*low, a)   # his side is shirt: no strap and no arm there, that would smear over it as he turns
        if name == "fshirtP":       # behind the strap his own arm is painted: cloth goes there instead, from the other side of the strap (the arm is a piece of its own)
            back = np.interp(yy, [366, 385, 400, 420, 440, 460, 480, 498, 515, 534, 552], [224, 238, 251, 259, 263, 262, 257, 249, 240, 231, 222]); m = np.clip(back-xx, 0, 1)[..., None]; a = a*(1-m)+remap(a, 300+(back-xx)*0.8, np.clip(yy, 400, 528))*m
        hem = 552-9*((xx-320)/91)**2
        shape = poly([(262, 339), (378, 339), (394, 350), (403, 366), (409, 390), (411, 420), (411, 562), (229, 562), (229, 420), (231, 390), (237, 366), (246, 350)]); a[..., 3] = 255*shape*np.clip(hem-yy+0.5, 0, 1); save(name, a)
    shirt(bare3, "fshirt"); shirt(pack3, "fshirtP")
    # what shows of the backpack beside him from the front (the rope and the pockets), from the standing drawing. Under his arm it goes on, darker, to where the shirt hides it. His neck (345, 475 there) goes to 320, 351
    d = load("default/idle/idle-01.png"); m = poly([(150, 480), (190, 462), (252, 462), (243, 496), (226, 520), (218, 548), (214, 585), (226, 606), (246, 612), (246, 640), (238, 692), (150, 700)])*d[..., 3]/255
    q = (m*255).round().astype(np.uint8); ys = np.where((m > 0.6).any(1))[0]; f = d.copy(); f[..., 3] = q
    for r in ys:
        e = np.where(m[r] > 0.6)[0].max()-3; n = 290-e; t = np.arange(n)/n; f[r, e:290, :3] = f[r, np.clip(e-np.arange(n)//2, 0, W-1), :3]*(1-0.6*np.clip(t*3, 0, 1))[:, None]; f[r, e:290, 3] = 255
    f[..., 3] = cv2.GaussianBlur(f[..., 3], (3, 3), 0); save("fpack", remap(f, 345+(xx-320)/1.2, 475+(yy-351)/1.2))
    # belt and the front of the shorts: from the drawing's own right side and its middle; what the chalk bag hides is the right side again
    y = lerp(yy, [(518, 557), (552, 566), (578, 587), (626, 652)]); u = (xx-229)/182; x = 296+u*118; side = np.clip((0.30-u)/0.06, 0, 1)[..., None]
    a = remap(bare2, x, y)*(1-side)+remap(bare2, 412-u*110, y)*side; p = np.asarray(Image.open(os.path.join(OUT, "pelvis.png")).convert("RGBA")).astype(np.float32); b = parts["pelvis"]; al = np.zeros((H, W), np.float32); al[b[1]:b[1]+b[3], b[0]:b[0]+b[2]] = p[..., 3]
    a[..., 3] = al; save("fpelvis", a)
    # shoe, toes towards us, ankle at 484, 553 as the side-on one has it
    s = bare2.copy(); s[..., 3] *= poly(smooth([(300, 716), (312, 700), (326, 699), (342, 716), (360, 727), (384, 722), (399, 722), (404, 745), (412, 775), (420, 805), (417, 828), (400, 840), (380, 838), (356, 824), (335, 800), (316, 770), (302, 745)]))
    save("fshoe", remap(s, xx-484+360, yy-553+722))
    # plain skin for the sides of the head, that neither drawing shows square on
    hd = np.asarray(Image.open(os.path.join(OUT, "head.png")).convert("RGB")).astype(np.float32); b = parts["head"]; hh = hd.shape[0]; edge = {}
    for n in ("head", "fhead"): # the outline of both heads, row by row
        a = np.asarray(Image.open(os.path.join(OUT, n+".png")).convert("RGBA"))[..., 3] > 128; q = parts[n]; r = np.where(a.any(1))[0]; t = np.linspace(r[0], r[-1], 41).round().astype(int)
        edge[n] = [q[1]+int(r[0]), q[1]+int(r[-1]), [[int(q[0]+a[i].argmax()), int(q[0]+q[2]-a[i][::-1].argmax())] for i in t]]
    def flat(p, by): return p*(p.mean((0, 1))/cv2.GaussianBlur(p, (0, 0), by))
    src = flat(hd[62:198, 206:286], 16)                                        # clean clay from beside the stripe, its light evened out
    def quilt(h, w, B=44, lap=16): # more of the same clay: overlapping pieces of it, each cut along the line where it differs least from what is there, so no seam and no mirrored streaks show
        rng = np.random.default_rng(7); o = np.zeros((h+B, w+B, 3), np.float32); st = B-lap
        def seam(e): # e: rows x lap of difference -> 1 where the new piece goes
            c = e.copy()
            for y in range(1, len(c)): c[y] += np.minimum(np.minimum(c[y-1], np.r_[1e9, c[y-1, :-1]]), np.r_[c[y-1, 1:], 1e9])
            x = int(c[-1].argmin()); m = np.zeros_like(e)
            for y in range(len(c)-1, -1, -1):
                m[y, x:] = 1
                if y: a = max(0, x-1); x = a+int(c[y-1, a:x+2].argmin())
            return m
        for y in range(0, h, st):
            for x in range(0, w, st):
                old = o[y:y+B, x:x+B]; hv = np.zeros((B, B), np.float32); hv[:lap] = y > 0; hv[:, :lap] = np.maximum(hv[:, :lap], x > 0); best = []
                for _ in range(260):
                    q, r = rng.integers(0, src.shape[0]-B+1), rng.integers(0, src.shape[1]-B+1); n = src[q:q+B, r:r+B]; best.append((float((((n-old)**2).sum(2)*hv).sum()), q, r))
                    if not hv.any(): break
                _, q, r = min(best); n = src[q:q+B, r:r+B]; d = ((n-old)**2).sum(2); m = np.ones((B, B), np.float32)
                if x: m[:, :lap] = np.minimum(m[:, :lap], seam(d[:, :lap]))
                if y: m[:lap] = np.minimum(m[:lap], seam(d[:lap].T).T)
                m = cv2.GaussianBlur(m, (0, 0), 0.8)[..., None] if x or y else m[..., None]; o[y:y+B, x:x+B] = old*(1-m)+n*m
        return o[:h, :w]
    sk = quilt(hh, 150); m = cv2.GaussianBlur(sk, (0, 0), 9); sk = m+(sk-m)*1.6   # as crisp as the clay next to it once it is drawn small
    lit = hd[24:196, 212:250].mean(1); lit = cv2.GaussianBlur(np.pad(lit, ((24, hh-196), (0, 0)), "edge")[:, None], (0, 0), 14)[:, 0]; lit = lit*(1-0.24*np.clip((np.arange(hh)-178)/70, 0, 1)**1.6)[:, None]; sk = (sk*(lit/lit[60:180].mean(0))[:, None]).clip(0, 255) # light and shade from crown to chin as the back of the head has it
    x = np.linspace(0, 1, 150); fe = np.clip(np.minimum(x, 1-x)/0.22, 0, 1); fe = fe*fe*(3-2*fe)
    k = np.clip((9-np.arange(hh)+3)/3, 0, 1)[:, None, None]; sk = sk*(1-k)+cv2.resize(hd[70:160, 122:194], (150, 90))[np.arange(hh) % 90]*k*0.9      # the stripe goes on over the top of the head
    Image.fromarray(np.dstack([sk, np.repeat(255*fe[None], hh, 0)]).round().astype(np.uint8)).save(os.path.join(OUT, "skin.png")); parts["skin"] = [0, b[1], 150, hh]; parts["edge"] = edge
    return parts
if __name__ == "__main__":
    import json; print(cut(json.load(open(os.path.join(OUT, "parts.json")))["parts"]))

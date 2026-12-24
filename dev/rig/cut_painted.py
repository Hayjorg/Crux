#!/usr/bin/env python3
"""Cloth for the climber from paintings made for it (dev/rig/painted/): the shirt's back, one sleeve, the belt and the seat, and a shorts leg. Only the paint is new: every piece keeps the outline and the
place cut_climb.py gave it, so nothing about how he moves changes. Run by cut_climb.py."""
import os
import cv2, numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, "parts-climb")
def load(n):
    a = np.asarray(Image.open(os.path.join(HERE, "painted", n+".png")).convert("RGBA")).astype(np.float32); s = (a[..., 3] > 247).astype(np.uint8); _, lab = cv2.distanceTransformWithLabels(1-s, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.where(s); ix = np.zeros(lab.max()+1, int); ix[lab[ys, xs]] = np.arange(len(ys)); return a[ys[ix[lab]], xs[ix[lab]], :3]
def pick(a, x, y): return cv2.remap(cv2.GaussianBlur(a, (0, 0), 0.7), x.astype(np.float32), y.astype(np.float32), cv2.INTER_CUBIC).clip(0, 255)
def at(v, pts): return np.interp(v, *zip(*pts))
def curve(pts, t):
    pts = np.array(pts, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]; return np.stack([np.interp(t*d[-1], d, pts[:, i]) for i in (0, 1)], -1)
def patch(u, v, top, low, start, end): # a four-sided patch of the painting: top and low run along v, start and end across u
    P = curve(top, v)*(1-u)[..., None]+curve(low, v)*u[..., None]+curve(start, u)*(1-v)[..., None]+curve(end, u)*v[..., None]
    for q, m in ((top[0], (1-u)*(1-v)), (low[0], u*(1-v)), (top[-1], (1-u)*v), (low[-1], u*v)): P = P-m[..., None]*np.array(q)
    return P
def paint(parts):
    def piece(n): a = np.asarray(Image.open(os.path.join(OUT, n+".png")).convert("RGBA")).astype(np.float32); X, Y, _, _ = parts[n]; yy, xx = np.mgrid[Y:Y+a.shape[0], X:X+a.shape[1]].astype(np.float32); return a, xx, yy
    def save(n, a): Image.fromarray(a.clip(0, 255).round().astype(np.uint8)).save(os.path.join(OUT, n+".png"))
    def tone(new, old, m): return new*(old[m][:, :3].mean(0)/new[m].mean(0))
    torso, arm = load("torso"), load("arm")
    # shirt: between the sleeve seams and down to its hem; his neck above the collar stays
    a, xx, yy = piece("shirt"); hem = 543.5+9*(1-((xx-320)/90)**2); on = a[..., 3] > 128; w = np.arange(on.shape[1]); x0 = np.where(on.any(1), on.argmax(1), 7)[:, None]; x1 = np.where(on.any(1), on.shape[1]-1-on[:, ::-1].argmax(1), 189)[:, None]; u = ((w[None]-x0)/(x1-x0)).clip(0, 1)
    end = 822-10*(u*2-1)**2; y = np.where(yy < 389, 565+(yy-389)*1.6, 565+(yy-389)/(hem-389)*(end-565)).clip(524, 822)
    L = [(515, 412), (560, 406), (600, 390), (640, 368), (660, 365), (700, 375), (740, 374), (775, 376), (795, 367), (822, 374)]; R = [(515, 614), (560, 621), (600, 634), (640, 650), (660, 653), (700, 648), (740, 651), (775, 654), (795, 663), (822, 652)]
    l, r = at(y, L), at(y, R); x = l+u*(r-l); c = pick(torso, x, y); wide = np.where(yy < 389, 565+(yy-389)*1.6, 600); neck = np.clip((541-24*((x-513)/72)**2-wide)/3+0.5, 0, 1)*(np.abs(x-513) < 86)
    m = on & (yy > 400) & (yy < 535); c = tone(c, a, m); a[..., :3] = a[..., :3]*neck[..., None]+c*(1-neck[..., None]); save("shirt", a); cloth = c[m].mean(0)
    # sleeve
    v, u = np.mgrid[0:128, 0:120]; v = (v+0.5)/128; u = (u+0.5)/120
    P = patch(u, v, [(742, 762), (600, 776), (500, 798), (458, 802)], [(700, 1003), (600, 994), (540, 1000), (497, 1006)], [(742, 762), (752, 800), (745, 880), (718, 970), (700, 1003)], [(458, 802), (482, 850), (496, 930), (499, 980), (497, 1006)])
    s = pick(arm, P[..., 0], P[..., 1]); s *= cloth/s.mean((0, 1))*0.99; s *= (0.70+0.30*np.clip((1-np.abs(u*2-1))*5, 0, 1)**0.7)[..., None]
    for n in ("sleeveL", "sleeveR"): Image.fromarray(s.clip(0, 255).round().astype(np.uint8)).convert("RGBA").save(os.path.join(OUT, n+".png"))
    # belt and seat; the shirt carried on up inside stays
    a, xx, yy = piece("pelvis"); u = ((xx-229)/182).clip(0, 1); top = 516+at(u, [(0, 33), (0.2, 37), (0.38, 39), (0.62, 39), (0.8, 36), (1, 31.5)]); y = np.where(yy < 575, 824+(yy-top)/(575-top)*44, 868+(yy-575)/52*92)-6*(u*2-1)**2
    l, r = at(y, [(815, 370), (862, 374), (900, 368), (960, 366)]), at(y, [(815, 660), (862, 656), (900, 664), (960, 668)]); c = pick(torso, l+u*(r-l), y.clip(822, 958)); m = (yy > 580) & (a[..., 3] > 250); c = tone(c, a, m); k = np.clip(yy-top+0.5, 0, 1)[..., None]; a[..., :3] = a[..., :3]*(1-k)+c*k; save("pelvis", a)
    # shorts leg
    a, xx, yy = piece("short"); u = ((xx-322)/89).clip(0, 1); v = ((yy-539)/(at(u, [(0, 653), (0.3, 657), (0.85, 656), (1, 651)])-539)).clip(0, 1)
    P = patch(v, u, [(522, 866), (590, 866), (658, 864)], [(574, 1030), (612, 996), (664, 968), (714, 956)], [(522, 866), (524, 955), (546, 1000), (574, 1030)], [(658, 864), (688, 922), (712, 943), (714, 956)])
    c = pick(torso, P[..., 0], P[..., 1]); m = a[..., 3] > 250; c = tone(c, a, m); e = np.clip((44-np.abs(xx-366))/12, 0, 1); a[..., :3] = c*np.where(yy < 632, 0.75+0.25*e, 1)[..., None]; save("short", a)

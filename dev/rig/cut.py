#!/usr/bin/env python3
"""Cuts the no-backpack climber's idle-01 painting into the parts dev/rig/rig.js bends.

Run from anywhere: python3 dev/rig/cut.py  (needs numpy, Pillow, opencv-python)
Writes dev/rig/parts/*.png and dev/rig/parts/parts.json. All coordinates are pixels on the 640x960 canvas.

Everything on screen comes from idle-01, except what idle-01 hides: the sleeve of the raised arm and the open mouth are lifted from move-fist-pump-2 (same climber, same set of paintings).
"""
import json, os
import numpy as np, cv2
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "../../assets/mascot/climber/variants/nopack")
OUT = os.path.join(HERE, "parts")
W, H = 640, 960

def load(name):
    return np.asarray(Image.open(os.path.join(SRC, name)).convert("RGBA")).astype(np.float32)

def poly(points, soft=0):
    """Anti-aliased polygon mask, 0..1."""
    k = 4
    im = Image.new("L", (W*k, H*k), 0)
    ImageDraw.Draw(im).polygon([(x*k, y*k) for x, y in points], fill=255)
    m = np.asarray(im.resize((W, H), Image.BOX)).astype(np.float32)/255
    return cv2.GaussianBlur(m, (0, 0), soft) if soft else m

def smooth(points, n=12):
    """Closed Catmull-Rom curve through the points, so cuts are curves and not corners."""
    p = np.array(points, float); out = []
    for i in range(len(p)):
        a, b, c, d = p[i-1], p[i], p[(i+1) % len(p)], p[(i+2) % len(p)]
        for t in np.arange(n)/n:
            out.append(tuple(0.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)))
    return out

def clone(rgb, mask, shift):
    """Cover `mask` with paint from the same picture `shift` (dx, dy) away, blended in so no edge or smear shows."""
    m = (mask > 0.01).astype(np.uint8)*255
    pic = np.clip(rgb, 0, 255).astype(np.uint8)
    x, y, w, h = cv2.boundingRect(m)
    return cv2.seamlessClone(np.roll(pic, (-shift[1], -shift[0]), (0, 1)), pic, m, (x+w//2, y+h//2), cv2.NORMAL_CLONE).astype(np.float32)

parts = {}
def save(name, rgb, alpha, pad=3):
    a = np.clip(alpha, 0, 1)
    ys, xs = np.where(a > 0.004)
    x0, y0 = max(xs.min()-pad, 0), max(ys.min()-pad, 0)
    x1, y1 = min(xs.max()+pad+1, a.shape[1]), min(ys.max()+pad+1, a.shape[0])
    im = np.dstack([np.clip(rgb, 0, 255), a*255])[y0:y1, x0:x1].round().astype(np.uint8)
    Image.fromarray(im).save(os.path.join(OUT, name + ".png"))
    parts[name] = {"x": int(x0), "y": int(y0), "w": int(x1-x0), "h": int(y1-y0)}

def rectify(rgba, quad, w, h):
    """Quad (start-left, start-right, end-right, end-left) -> w x h picture."""
    M = cv2.getPerspectiveTransform(np.float32(quad), np.float32([(0, 0), (w, 0), (w, h), (0, h)]))
    return cv2.warpPerspective(rgba, M, (w, h), flags=cv2.INTER_AREA)

os.makedirs(OUT, exist_ok=True)
idle = load("idle/idle-01.png"); pump = load("move/move-fist-pump-2.png")
A = idle[..., 3]/255
rgb = idle[..., :3].copy()
# bleed colour under the soft outer edge, so cut parts never show a pale fringe
solid = (A > 0.97).astype(np.uint8)
dist, lab = cv2.distanceTransformWithLabels(1-solid, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
ys, xs = np.where(solid); idx = np.zeros(lab.max()+1, int); idx[lab[ys, xs]] = np.arange(len(ys))
near = rgb[ys[idx[lab]], xs[idx[lab]]]
rgb = np.where((A < 0.97)[..., None], near, rgb)

# ---------------------------------------------------------------- outlines, read off the painting
HEAD = [(0, 0), (640, 0), (640, 440), (440, 456), (430, 460), (400, 467), (385, 469.5), (370, 470.5), (330, 471.5), (290, 471), (250, 471), (200, 465), (0, 440)]
FIST = smooth([(410.5, 532), (415, 524), (427, 519.5), (440, 519.5), (450, 524), (457, 534), (460.5, 547), (462, 560), (457, 573), (445, 580.5), (431, 578.5), (421, 571), (419, 561), (414, 551)])
ARM_L = smooth([(282, 484), (268, 478), (240, 494), (215, 530), (200, 560), (205, 590), (225, 608), (250, 606), (272, 599), (288, 590), (303, 586), (315, 583.5), (326, 578), (330.5, 566),
                (334, 553), (333.5, 538), (326, 526), (312, 522.5), (299, 526), (290.5, 530), (290, 518), (288.5, 500)])
BAG = smooth([(249, 628), (253, 619), (265, 615.5), (285, 618), (310, 621), (320, 628), (321.5, 638), (318.5, 650), (318, 690), (315, 706), (300, 715), (276, 716.8), (252, 714), (238, 707), (234, 695), (241, 662), (249, 641)])

m_head, m_fist, m_armL, m_bag = poly(HEAD), poly(FIST), poly(ARM_L), poly(BAG)
hem_l = [(230, 712), (252, 716.3), (276, 718), (296, 723), (312, 727.5), (345, 727.5)]
hem_r = [(345, 727.5), (352, 722), (362, 723.5), (380, 723.8), (400, 722), (418, 718.7), (460, 700)]
LEG_L = hem_l + [(345, 860), (180, 860), (180, 712)]
LEG_R = hem_r + [(520, 700), (520, 860), (341, 860)]
m_legL, m_legR = poly(LEG_L), poly(LEG_R)

# ---------------------------------------------------------------- head (eyes are painted out; the renderer draws them)
eyes = np.zeros((H, W), np.float32)
EYES = [(285, 389.8, 15.8, 30.2), (439.2, 376, 11.3, 30.2)]  # centre x, y, half width, half height
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
faceless = rgb
for (cx, cy, rx, ry), shift in zip(EYES, ((-52, -14), (-6, -78))):
    faceless = clone(faceless, ((xx-cx)/(rx+11))**2 + ((yy-cy)/(ry+11))**2 < 1, shift)
save("head", faceless, A*m_head)

# ---------------------------------------------------------------- torso: tee, neck, belt, shorts, with the hidden bits filled in
t = rgb.copy()
tee_hole = cv2.dilate(np.maximum(m_armL, m_fist), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (23, 23)))
tee_hole = np.maximum(tee_hole, poly([(409, 486), (480, 500), (480, 618), (430, 612), (426, 592), (414, 565), (406, 530)]))
tee_only = poly([(240, 474), (430, 474), (430, 610), (400, 613), (330, 616), (262, 612), (240, 600)])
tee_hole *= tee_only
t[(A < 0.5) & (yy < 620)] = rgb[500:600, 345:395].reshape(-1, 3).mean(0)
t[(A < 0.9) & (yy >= 640)] = (52, 42, 36)
t[:, :262] = rgb[500:600, 345:395].reshape(-1, 3).mean(0)
light = rgb[500:600, 345:395].reshape(-1, 3).mean(0)
def weave(x0, y0, x1, y1, soft=9):
    """Paint texture without its light: a clean patch, mirrored over the whole canvas."""
    p = rgb[y0:y1, x0:x1]; p = p - cv2.GaussianBlur(p, (0, 0), soft, borderType=cv2.BORDER_REFLECT)
    h, w = y1-y0, x1-x0
    iy = np.abs((np.arange(H)+7) % (2*h-2) - (h-1)); ix = np.abs((np.arange(W)+11) % (2*w-2) - (w-1))
    return p[iy][:, ix]
tee_weave = weave(345, 514, 391, 600)
def tee_fill(t, hole):  # tee colour and light, with texture from the open part of the shirt
    src = tee_weave + light
    k = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 2.5)[..., None]
    return t*(1-k) + src*k
shade = 1 - 0.16*np.clip((330-xx)/70, 0, 1) - 0.10*np.clip((yy-560)/50, 0, 1)
light = light*shade[..., None]
t = tee_fill(t, tee_hole)
# behind the chalk bag: the shorts and belt carry on (mirrored about the bag's right edge)
bag_grow = cv2.dilate(m_bag, np.ones((3, 3)))
bag_grow *= (yy > 612)
mir = t[:, np.clip(646-np.arange(W), 0, W-1)]
zig = 323 + np.abs((np.arange(W) % 70) - 35)      # belt rows: skip the buckle, he only has one
mir[:648] = t[:648][:, zig]
low = (bag_grow > 0.01) & (yy > 621)
t = np.where(low[..., None], mir*0.82, t)
t = np.where(((bag_grow > 0.01) & (yy <= 621))[..., None], np.array([44, 34, 27.]), t)
# neck carries on up behind the head
neck = rgb[474:490, 334:368]
for y in range(425, 473):
    k = abs((y-425) % 30 - 15)
    t[y, 312:374] = neck[k][np.abs((np.arange(62) % 66) - 33)]*0.72
TORSO = [(312, 425), (372, 425), (374, 470), (385, 471), (398, 476), (406, 482), (411, 490), (412.5, 500), (412, 515), (411.5, 530), (412.5, 550), (416, 568), (421.5, 584), (427, 595), (428.5, 604), (425, 613),
         (427.5, 622), (429.5, 634), (426, 638), (434, 655), (441, 680), (447.5, 704), (441, 711), (420, 719), (400, 722.5), (380, 724), (362, 723.8), (352, 721), (350, 710), (348, 701), (344, 712), (341.5, 724), (336, 727.5),
         (312, 727), (296, 723), (276, 719), (258, 716), (243, 709), (243, 698), (253, 655), (264, 622), (262, 606), (264, 590), (270, 560), (276, 530), (277, 500), (277, 484), (285, 474), (300, 470), (312, 470)]
m_t = poly(TORSO)
own = A*(1-np.clip(m_armL+m_fist+m_bag+m_head, 0, 1))
filled = np.clip(np.maximum(tee_hole*tee_only, bag_grow) + (yy < 474)*(xx > 310)*(xx < 376), 0, 1)
alpha_t = m_t*np.maximum(filled, A)
edge = np.clip(1-cv2.GaussianBlur(m_t, (0, 0), 1.6), 0, 1)*(filled > 0.01)   # a painted-looking dark rim on the new edges
t = t*(1-0.75*np.clip(edge*1.5, 0, 1)[..., None])
save("torso", t, alpha_t)

# ---------------------------------------------------------------- shoes: everything below the hem that isn't skin
def shoe(name, mask, seed):
    lum = rgb.mean(2); sat = rgb.max(2)-rgb.min(2)
    skin = ((lum > 92) & (rgb[..., 2] > 52) & (yy < 779) & (mask > 0.5)).astype(np.uint8)
    n, lab = cv2.connectedComponents(cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)))
    sk = (lab == lab[seed[1], seed[0]]).astype(np.uint8)
    sk = cv2.morphologyEx(sk, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    sk = np.maximum(sk, ((yy < 750) & (mask > 0)).astype(np.uint8))
    sk = cv2.GaussianBlur(cv2.dilate(sk, np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 0.7)
    save(name, rgb, A*mask*(1-sk))
shoe("shoeL", m_legL*(xx < 330), (272, 745))
shoe("shoeR", m_legR*(yy > 726), (385, 745))

# ---------------------------------------------------------------- chalk bag, left arm, fist
save("bag", rgb, A*m_bag)
save("armL", rgb, A*m_armL)
# the fist's wrist side fades out so it melts into the arm
fade = np.clip(((560-yy)*0.62 + (456-xx)*0.78 + 13)/9, 0, 1)
save("fist", rgb, A*m_fist*np.maximum(fade, 0))

# contact shadow the arms paint on the tee: how much darker the painting is than the filled-in tee
ratio = np.clip(1 - rgb.mean(2)/np.maximum(t.mean(2), 1), 0, 0.75)
ratio = cv2.GaussianBlur(ratio, (0, 0), 0.8)
ring = lambda m: np.clip(cv2.GaussianBlur(cv2.dilate(m, np.ones((13, 13))), (0, 0), 1.5) , 0, 1)
black = np.zeros_like(rgb) + np.array([40, 22, 10.])
under = tee_only*m_t
for nm, m in (("shadowL", m_armL), ("shadowR", m_fist)):
    a = np.where(m > 0.5, 0.45, ratio)*ring(m)*under
    save(nm, black, a)

# ---------------------------------------------------------------- from move-fist-pump-2: bare arm, sleeve, mouth
def tint_to(patch, target, amount=1.0):
    return patch*(1-amount) + amount*(patch*(np.array(target)/np.maximum(patch.reshape(-1, 3).mean(0), 1)))
def limb(name, patch, ref, w, reps, right=0.10):
    """A straight piece of bare skin -> a long texture for a bending arm or leg, lit as a round limb."""
    patch = patch.astype(np.float32)
    patch = patch/cv2.GaussianBlur(patch, (0, 0), 14).mean(2, keepdims=True)*ref.mean()
    patch = tint_to(patch, ref)
    long_ = np.vstack([patch if i % 2 else patch[::-1] for i in range(reps)])   # mirrored, so the texture never jumps
    u = (np.arange(w)+0.5)/w*2-1
    lit = 1.05 - 0.42*np.clip(np.abs(u)-0.35, 0, 1)**2/0.42 - right*u
    rim = np.clip((1-np.abs(u))*w/2/1.6, 0, 1)
    save(name, long_*(lit*(0.35+0.65*rim))[None, :, None], np.ones(long_.shape[:2]), 0)
skin_ref = rgb[553:591, 226:290].reshape(-1, 3).mean(0)
bare = np.asarray(Image.fromarray(np.clip(rgb[553:591, 226:290], 0, 255).astype(np.uint8)).rotate(90, expand=True).resize((52, 86), Image.BICUBIC))
limb("arm", bare, skin_ref, 52, 2)
# legs use the same bare skin, coloured like each shin

limb("shinL", bare, rgb[735:750, 262:295].reshape(-1, 3).mean(0), 52, 2, -0.02)
limb("shinR", bare, rgb[735:755, 366:405].reshape(-1, 3).mean(0), 52, 2, -0.04)

sl = rectify(pump[..., :3], [(374, 459), (409, 508), (450, 478), (415, 430)], 60, 50)
ref = rgb[484:512, 292:312].reshape(-1, 3).mean(0)
sl = tint_to(sl, ref*0.97, 0.9)
v = (np.arange(60)+0.5)/60*2-1
sl_a = np.ones((50, 60), np.float32)
rim = np.clip((1-np.abs(v))*30/1.6, 0, 1)
sl = sl*(0.4+0.6*rim)[None, :, None]
save("sleeve", sl, sl_a, 0)

mm = pump[..., :3]
MOUTH = smooth([(306, 393), (330, 388), (352, 380), (364, 376.5), (367, 388), (366, 402), (358, 420), (344, 431), (328, 434), (312, 431), (307, 421), (303, 408), (302, 397)])
save("mouth", mm, poly(MOUTH)*(pump[..., 3]/255))

json.dump({"size": [W, H], "eyes": EYES, "parts": parts}, open(os.path.join(OUT, "parts.json"), "w"), indent=1)
print({k: (v["w"], v["h"]) for k, v in parts.items()})

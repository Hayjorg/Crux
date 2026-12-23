"""Makes assets/decor/hangboard-mount.webp: what the hangboard is bolted to. Two posts coming down from the ceiling and a plank backing
with steel plates, cut from the timber in the Home Wall painting so it matches the rooms. The hangboard's own picture sits on the backing:
the numbers next to .decor-mount in crux.html come from the sizes here.

  python3 dev/hangboard-mount.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets")
W, H = 500, 1300                 # canvas
BOARD = (30, 440, 143)           # the hangboard on it: left, width, height
PAD = 20                         # backing showing above and below the hangboard
TOP = H - 6 - (BOARD[2] + 2 * PAD)
bg = Image.open(os.path.join(ROOT, "rooms/homewall/background.jpg")).convert("RGB")
post = bg.crop((734, 440, 762, 940))      # a clean length of timber post, lit from the left


def shade(im, g):
    return Image.fromarray(np.clip(np.asarray(im).astype(np.float32) * np.array(g), 0, 255).astype(np.uint8))


def length(w, h, flip=False):
    a = post.resize((w, int(post.height * w / post.width)), Image.LANCZOS)
    a = a.transpose(Image.FLIP_TOP_BOTTOM) if flip else a
    out, y, k = Image.new("RGB", (w, h)), 0, 0
    while y < h:
        out.paste(a if k % 2 == 0 else a.transpose(Image.FLIP_TOP_BOTTOM), (0, y))
        y += a.height
        k += 1
    return out


def edges(im, light=.35, dark=.55):
    a = np.asarray(im).astype(np.float32)
    h, w = a.shape[:2]
    x = np.arange(w)[None, :, None]
    y = np.arange(h)[:, None, None]
    lit = np.clip(1 - np.minimum(x, y) / 3, 0, 1) * light
    low = np.clip(1 - np.minimum(w - 1 - x, h - 1 - y) / 4, 0, 1) * dark
    return Image.fromarray(np.clip(a * (1 + lit) * (1 - low), 0, 255).astype(np.uint8))


def soft(img, box, blur, alpha, dy=0):
    s = Image.new("L", img.size, 0)
    ImageDraw.Draw(s).rectangle([box[0], box[1] + dy, box[2], box[3] + dy], fill=int(255 * alpha))
    s = s.filter(ImageFilter.GaussianBlur(blur))
    a = img.split()[3]
    img.paste(Image.new("RGB", img.size, (16, 9, 4)), (0, 0), Image.composite(s, Image.new("L", img.size, 0), a.point(lambda v: 255 if v else 0)))
    img.putalpha(a)


def bolt(d, x, y, r=5):
    d.ellipse([x - r - 1, y - r, x + r + 1, y + r + 2], fill=(14, 10, 8, 200))
    d.ellipse([x - r, y - r, x + r, y + r], fill=(74, 70, 68, 255))
    d.ellipse([x - r + 1.5, y - r + 1, x + r - 2.5, y + r - 3], fill=(126, 120, 114, 255))
    d.ellipse([x - 1.8, y - 1.8, x + 1.8, y + 1.8], fill=(26, 22, 20, 255))


out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
PW = 46
for i, x in enumerate((116, W - 116 - PW)):
    out.paste(edges(shade(length(PW, TOP + 40, i == 1), (.62, .60, .60)), .3, .5), (x, 0))
soft(out, (0, TOP - 6, W, TOP + 6), 9, .75)
h = H - 6 - TOP
n = 3
for i in range(n):
    y0, y1 = TOP + h * i // n, TOP + h * (i + 1) // n
    plank = length(y1 - y0, W, i % 2 == 1).rotate(90, expand=True)
    out.paste(edges(shade(plank, [(.52, .47, .44), (.47, .42, .40), (.50, .45, .42)][i]), .3, .5), (0, y0))
soft(out, (BOARD[0], TOP + PAD, BOARD[0] + BOARD[1], TOP + PAD + BOARD[2]), 8, .8, 5)
d = ImageDraw.Draw(out)
for x in (116, W - 116 - PW):
    steel = Image.new("RGB", (PW + 12, 64), (62, 58, 56))
    noise = np.random.default_rng(3).normal(0, 5, (64, PW + 12, 1))
    steel = Image.fromarray(np.clip(np.asarray(steel) + noise + np.linspace(14, -12, 64)[:, None, None], 0, 255).astype(np.uint8))
    soft(out, (x - 8, TOP - 46, x + PW + 8, TOP + 20), 4, .6, 3)
    out.paste(edges(steel, .5, .5), (x - 6, TOP - 46))
    for yy in (TOP - 34, TOP + 4):
        for xx in (x + 8, x + PW - 8):
            bolt(d, xx, yy)
for x in (14, W - 14):
    for y in (TOP + 16, H - 22):
        bolt(d, x, y, 4)
out.save(os.path.join(ROOT, "decor/hangboard-mount.webp"), quality=88, method=6)
print(out.size, "backing starts at", TOP)

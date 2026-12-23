#!/usr/bin/env python3
"""Clean the colour left over from the pets' generation backdrop out of their sprite sheets (assets/pets/*.sheet.webp).

The dogs, the cat and the squirrel were cut from a teal backdrop that tinted their undersides; the green bird's flying sheet
kept scraps of a pink one above the wings. Frame positions, sizes and (for the four-legged pets) alpha are unchanged.

  python3 dev/pet-despill.py            # rewrite every sheet it applies to (safe to run twice)
  python3 dev/pet-despill.py cat-walk   # just the named sheets
Needs Pillow and numpy."""
import glob, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image

PETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "pets")
TEAL = ("maggie", "pablo", "cat", "squirrel")
PINK = ("green-fly",)

def despill(rgb):
    """Teal = green and blue both above red. Bring them down to a warm neutral and give half the lost light back."""
    r, g, b = (rgb[..., i].astype(np.float32) for i in range(3))
    spill = np.maximum(0, np.minimum(g - r * 1.02, b - r * 0.98))
    hit = spill > 1
    lift = np.where(hit, spill * 0.5, 0)
    out = np.stack([r + lift, np.where(hit, np.minimum(g, r), g) + lift, np.where(hit, np.minimum(b, r * 0.95), b) + lift], -1)
    return np.clip(out + 0.5, 0, 255).astype(np.uint8), int(hit.sum())

def unpink(a):
    """Pink scraps, then the crumbs left with hardly anything opaque around them."""
    r, g, b = (a[..., i].astype(np.int16) for i in range(3))
    before = a[..., 3] > 0
    alpha = np.where((r > g + 6) & (b > g - 14) & (r > 95), 0, a[..., 3])
    k = 5
    pad = np.pad((alpha > 40).astype(np.int32), k // 2).cumsum(0).cumsum(1)
    pad = np.pad(pad, ((1, 0), (1, 0)))
    near = pad[k:, k:] - pad[:-k, k:] - pad[k:, :-k] + pad[:-k, :-k]
    a[..., 3] = np.where(near < 11, 0, alpha)
    return int((before & (a[..., 3] == 0)).sum())

def clean(path):
    name = os.path.basename(path)[:-len(".sheet.webp")]
    a = np.array(Image.open(path).convert("RGBA"))
    seen = a[..., 3] > 8
    if name.split("-")[0] in TEAL:
        a[..., :3], n = despill(a[..., :3])
    elif name in PINK:
        n = unpink(a)
    else:
        return None
    if n < 0.002 * seen.sum():
        return name, n, "already clean"
    Image.fromarray(a).save(path, "WEBP", quality=88, alpha_quality=95, method=4)
    return name, n, "cleaned"

if __name__ == "__main__":
    files = sorted(glob.glob(os.path.join(PETS, "*.sheet.webp")))
    if sys.argv[1:]:
        files = [f for f in files if os.path.basename(f)[:-len(".sheet.webp")] in sys.argv[1:]]
    with Pool() as pool:
        for row in pool.imap(clean, files):
            if row:
                print("%-18s %7d px  %s" % row)

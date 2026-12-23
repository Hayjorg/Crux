"""Hold every pet clip to one light.

The clips were made by a video model that drifts: each one got a little brighter towards its last frame, so the light dropped back with a
blink every time a clip looped or changed. Each frame is compared with the clip's first one over the parts of the pet that are there in
both (a median, so a moving paw doesn't count), the drift is smoothed over a few frames, and taken off.

  python3 dev/pet-steady.py SHEET.webp ...            against its own first frame
  python3 dev/pet-steady.py --report SHEET.webp ...   only prints the drift
  python3 dev/pet-steady.py --pane OLD.webp SHEET.webp   first cuts out the see-through pane of backdrop left between the legs of a
      walking pet. OLD is the sheet from before pet-despill.py (git show 4148801:assets/pets/...), where that pane is still teal.
Loose black scraps of the old floor shadow under the feet are dropped as well (they came and went like a flicker).
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, gaussian_filter, label

N, COLS, ROWS = 48, 8, 6


def cells(a):
    h, w = a.shape[0] // ROWS, a.shape[1] // COLS
    return [a[i // COLS * h:(i // COLS + 1) * h, i % COLS * w:(i % COLS + 1) * w] for i in range(N)]


def drift(cs):
    """Per frame and channel: how much lighter than the first frame, as a factor."""
    f = [np.asarray(Image.fromarray(c).resize((c.shape[1] // 2, c.shape[0] // 2), Image.BOX)).astype(np.float32) for c in cs]
    ok = [(c[..., 3] > 250) & (c[..., :3].max(-1) > 40) & (c[..., :3].max(-1) < 246) for c in f]
    raw = np.full((N, 3), np.nan, np.float32)
    raw[0] = 1
    for i in range(1, N):
        m = ok[0] & ok[i]
        r = f[i][..., :3] / np.maximum(f[0][..., :3], 1)
        same = m & (np.abs(r.mean(-1) - 1.02) < .14)  # the same bit of fur in both, not a paw that moved in
        if same.sum() > .3 * ok[0].sum():
            raw[i] = np.median(r[same], 0)
    at = np.where(~np.isnan(raw[:, 0]))[0]  # frames where he moved too much to tell are filled in between
    out = np.stack([np.interp(np.arange(N), at, raw[at, c]) for c in range(3)], 1)
    k = np.array([1, 2, 3, 2, 1], np.float32) / 9
    pad = np.pad(out, ((2, 2), (0, 0)), "edge")
    sm = np.stack([np.convolve(pad[:, c], k, "valid") for c in range(3)], 1)
    grey = sm.mean(1, keepdims=True)
    return np.clip(grey + (sm - grey) * .5, .95, 1.08)  # mostly one brightness, half of any colour cast


def scraps(c):
    """Small dark bits that touch nothing, in the bottom fifth."""
    lab, n = label(c[..., 3] > 40)
    if n < 2:
        return
    area = np.bincount(lab.ravel())
    body = area[1:].max()
    for i in range(1, n + 1):
        m = lab == i
        if area[i] < .02 * body and c[m][:, :3].max(-1).mean() < 60 and np.where(m.any(1))[0][0] > .78 * c.shape[0]:
            c[..., 3][binary_dilation(m, iterations=2) & ((lab == i) | (lab == 0))] = 0


def pane(c, old, cat):
    o = old.astype(np.float32)
    ys = np.where((old[..., 3] > 128).any(1))[0]
    teal = (old[..., 3] > 60) & (o[..., 1] - o[..., 0] > 22) & (o[..., 2] - o[..., 0] > 18) & (o[..., 1] > 70)
    teal[:int(ys[0] + .66 * (ys[-1] - ys[0]))] = False
    if cat:  # his white bib took on nearly the same teal: only the gap behind the near hind leg
        xs = np.where((old[..., 3] > 128).any(0))[0]
        teal[:, int(xs[0] + .33 * (xs[-1] - xs[0])):] = False
    lab, n = label(teal)
    keep = np.zeros_like(teal)
    for i in range(1, n + 1):
        m = lab == i
        keep |= m if m.sum() > 45 else False
    soft = gaussian_filter(binary_dilation(keep, iterations=1).astype(np.float32), .7)
    c[..., 3] = (c[..., 3] * (1 - np.clip(soft * 1.4, 0, 1))).astype(np.uint8)


def main(args):
    if args and args[0] == "--pane":
        a = np.asarray(Image.open(args[2]).convert("RGBA")).copy()
        for c, o in zip(cells(a), cells(np.asarray(Image.open(args[1]).convert("RGBA")))):
            pane(c, o, "cat-" in args[2])
        Image.fromarray(a).save(args[2], quality=92, method=4)
        return
    rep = args and args[0] == "--report"
    for p in args[1:] if rep else args:
        a = np.asarray(Image.open(p).convert("RGBA")).copy()
        cs = cells(a)
        d = drift(cs)
        print("%-32s last/first %+.1f%%  biggest %+.1f%%" % (p.split("/")[-1], (d[-1].mean() - 1) * 100, (np.abs(d.mean(1) - 1)).max() * 100))
        if rep:
            continue
        for c, g in zip(cs, d):
            c[..., :3] = np.clip(c[..., :3] / g + .5, 0, 255).astype(np.uint8)  # the cells are views into `a`
            scraps(c)
        Image.fromarray(a).save(p, quality=88, method=4)


if __name__ == "__main__":
    main(sys.argv[1:])

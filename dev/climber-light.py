"""Even out the light painted on the climber's head.

The front-facing drawings carry a cool blue light on one cheek and a warm one on the other. He is mirrored when he turns round, so that light
jumped to the other side of his head, and it came and went against the back-view climbing frames, which have none. This keeps the shape,
the texture, the stripe and the eyes, and only evens the slow, wide part of the colour: the blue goes to his own skin tone and the
left/right brightness gap is halved. Every head also ends on the same overall brightness, so a change of drawing isn't a change of light.
With --match the shirt, shorts and limbs of a drawing are brought to the common tone too (the no-backpack climbing frames were painted one by one).

  python3 dev/climber-light.py FRAME.png ...          rewrites the 640 x 960 frames in place
  python3 dev/climber-light.py --match FRAME.png ...  the same, plus shirt, shorts and limbs
  python3 dev/climber-light.py --face IDLE.png FACE.png ...  eye overlays, with the correction measured on their idle drawing (before it is changed)
  python3 dev/climber-light.py --sheet SHEET.webp ... the same for 8 x 6 move sheets (cell by cell)
Run it once per file: a second run halves the gap again.
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

SKIN = np.array([221., 173., 123.])  # the mean skin of idle-01's head
LUM = np.array([.3, .59, .11])
HEAD_L = 182.  # the mean brightness of idle-01's head
TONES = {"skin": (241, 184, 126), "tee": (250, 221, 188), "dark": (76, 62, 54)}  # medians the no-backpack drawings are brought to


def head_box(a):
    """Rows of the head: from its top to the neck. The head is the widest thing in the upper body."""
    ys = np.where((a > .5).any(1))[0]
    return ys[0], ys[0] + int((ys[-1] - ys[0]) * .40)


def even(rgba, src=None):
    """src: the drawing to measure on, when `rgba` is only an overlay for it."""
    return even_px(rgba) if src is None else even_px(src, rgba)


def even_px(rgba, over=None):
    im = rgba.astype(np.float32)
    al = im[..., 3] / 255
    rgb = im[..., :3]
    H, W = al.shape
    top, bot = head_box(al)
    mx, mn = rgb.max(-1), rgb.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1)
    orange = (sat > .66) & (rgb[..., 0] > rgb[..., 2])
    skin = (al > .5) & (rgb @ LUM > 96) & ~orange
    row = np.arange(H, dtype=np.float32)[:, None]
    zone = np.clip((bot - row) / (.03 * H), 0, 1) * np.ones((1, W), np.float32)
    s = .035 * (np.where((al > .5).any(1))[0][-1] - top)
    m = (skin & (zone > 0)).astype(np.float32)
    w = gaussian_filter(m, s)
    wide = np.stack([gaussian_filter(rgb[..., k] * m, s) for k in range(3)], -1) / np.maximum(w, 1e-3)[..., None]
    L = wide @ LUM
    med = float(np.median(L[(m > 0) & (zone >= 1)]))
    if over is not None:
        rgb = over[..., :3].astype(np.float32)  # same place, same light, the overlay's own pixels
    want = SKIN / (SKIN @ LUM) * np.sqrt(L * HEAD_L / med * HEAD_L)[..., None]
    gain = np.clip(want / np.maximum(wide, 1), .72, 1.4)
    # fully on skin, fading out over the dark stripe and the eyes so they keep their own colour
    k = np.clip((rgb @ LUM - 70) / 45, 0, 1) * zone * np.clip(w / .05, 0, 1)
    k = gaussian_filter(k, .8)[..., None]
    out = rgb * (1 + (gain - 1) * k)
    # the leftover blue flecks: a pixel bluer than any of his skin goes to the skin tone at its own brightness
    blue = np.clip((out[..., 2] / np.maximum(out[..., 0], 1) - .66) / .16, 0, 1) * k[..., 0]
    warm = SKIN / (SKIN @ LUM) * (out @ LUM)[..., None]
    out += (warm - out) * blue[..., None]
    r = (rgba if over is None else over).copy()
    r[..., :3] = np.clip(out + .5, 0, 255).astype(np.uint8)
    if over is None:
        r[al == 0] = rgba[al == 0]
    return r


def match(rgba):
    im = rgba.astype(np.float32); rgb = im[..., :3]; o = im[..., 3] > 250
    mx, mn = rgb.max(-1), rgb.min(-1); sat = (mx - mn) / np.maximum(mx, 1)
    warm = (rgb[..., 0] >= rgb[..., 1]) & (rgb[..., 1] >= rgb[..., 2])
    core = {"skin": o & warm & (mx > 185) & (sat > .32) & (sat < .62), "tee": o & warm & (mx > 170) & (sat < .27), "dark": o & (mx < 110) & (mx > 40) & (sat < .35)}
    num, den = np.zeros_like(rgb), np.full(mx.shape, 1e-3, np.float32)
    for name, m in core.items():
        if m.sum() < 800:
            continue
        g = np.clip(np.array(TONES[name]) / np.median(rgb[m], 0), .8, 1.25)
        w = gaussian_filter(m.astype(np.float32), 3)
        num += w[..., None] * g; den += w
    g = (num + 1e-3) / den[..., None]
    r = rgba.copy(); r[..., :3] = np.clip(rgb * g + .5, 0, 255).astype(np.uint8)
    return r


def main(args):
    if args and args[0] == "--face":
        src = np.asarray(Image.open(args[1]).convert("RGBA"))
        for p in args[2:]:
            Image.fromarray(even(np.asarray(Image.open(p).convert("RGBA")), src)).save(p)
        return
    both = bool(args) and args[0] == "--match"
    args = args[1:] if both else args
    if args and args[0] == "--sheet":
        for p in args[1:]:
            a = np.asarray(Image.open(p).convert("RGBA")).copy()
            h, w = a.shape[0] // 6, a.shape[1] // 8
            for i in range(48):
                y, x = i // 8 * h, i % 8 * w
                a[y:y + h, x:x + w] = even(a[y:y + h, x:x + w])
            Image.fromarray(a).save(p, quality=90, method=4)
        return
    for p in args:
        a = np.asarray(Image.open(p).convert("RGBA"))
        Image.fromarray(even(match(a) if both else a)).save(p)


if __name__ == "__main__":
    main(sys.argv[1:])

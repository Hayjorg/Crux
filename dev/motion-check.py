#!/usr/bin/env python3
"""Motion checker: does a clip move smoothly, or does it hold still and pop?

  python3 dev/motion-check.py clip.mp4 [more clips] [--out chart.png] [--crop x,y,w,h] [--from s] [--to s]

Needs numpy and opencv-python (matplotlib for the chart). Free, runs on this computer, sends nothing anywhere.
Works on any screen recording with a steady camera, so a clip of a game you like can be put beside ours.

For every frame it follows the paint (optical flow) and reports:
  moving      how much of the time something moves at all. Swapped pictures sit still between swaps.
  pops        frames that jump: a big change with next to nothing moving just before or just after it.
  biggest step  the furthest any part travels in one frame, in % of the clip's height.
  jerkiness   how unevenly the speed changes from frame to frame, 0 = perfectly even, 1 = stop-start.
"""
import argparse, json
import numpy as np, cv2

def read(path, crop, t0, t1, height=400):
    cap = cv2.VideoCapture(path)
    if not cap.isOpened(): raise SystemExit("Can't open " + path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 60; frames = []; i = 0
    while True:
        ok, f = cap.read()
        if not ok: break
        t = i/fps; i += 1
        if t < t0 or (t1 and t > t1): continue
        if crop: x, y, w, h = crop; f = f[y:y+h, x:x+w]
        s = height/f.shape[0]
        frames.append(cv2.cvtColor(cv2.resize(f, (int(f.shape[1]*s), height), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY))
    if len(frames) < 4: raise SystemExit("Too short: " + path)
    return frames, fps

def check(path, crop=None, t0=0, t1=None):
    fr, fps = read(path, crop, t0, t1)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    step = []; change = []
    for a, b in zip(fr, fr[1:]):
        d = cv2.absdiff(a, b); hit = cv2.GaussianBlur(d, (0, 0), 1.2) > 5        # ignores video noise
        change.append(float(hit.mean()*100))
        if hit.sum() < 12: step.append(0.0); continue
        fl = dis.calc(a, b, None); step.append(float(np.percentile(np.hypot(fl[..., 0], fl[..., 1])[hit], 95))/a.shape[0]*100)
    step = np.array(step); change = np.array(change); n = len(step)
    pops = []
    for i in range(n):
        near = [change[j] for j in (i-2, i-1, i+1, i+2) if 0 <= j < n]
        if change[i] > 1.0 and change[i] > 4*max(np.median(near), 0.2): pops.append(i)
    w = max(1, round(fps*0.1)); busy = np.array([(cv2.GaussianBlur(cv2.absdiff(a, b), (0, 0), 1.2) > 3).mean() > 1e-3 for a, b in zip(fr, fr[w:])])  # over 0.1 s, so slow breathing counts
    jerk = float(np.abs(np.diff(step)).sum()/max(2*step.sum(), 1e-6))
    return {"clip": path, "fps": round(fps, 2), "seconds": round(len(fr)/fps, 2), "moving_pct": round(100*busy.mean(), 1), "pops": len(pops),
            "pops_at_s": [round(t0+(i+1)/fps, 2) for i in pops], "biggest_step_pct": round(float(step.max()), 2), "jerkiness": round(jerk, 3)}, step, pops, fps

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("clips", nargs="+"); ap.add_argument("--out"); ap.add_argument("--crop"); ap.add_argument("--from", dest="t0", type=float, default=0); ap.add_argument("--to", dest="t1", type=float)
    a = ap.parse_args(); crop = [int(v) for v in a.crop.split(",")] if a.crop else None
    res = [check(c, crop, a.t0, a.t1) for c in a.clips]
    for r in res: print(json.dumps(r[0]))
    if a.out:
        import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
        fig, ax = plt.subplots(len(res), 1, figsize=(10, 2.6*len(res)), sharex=True, sharey=True, squeeze=False)
        for (r, step, pops, fps), x in zip(res, ax[:, 0]):
            t = a.t0 + (np.arange(len(step))+1)/fps; x.plot(t, step, color="#33281f", lw=1.3); x.plot(t[pops], step[pops], "o", color="#d9531f", ms=6)
            x.set_title(f"{r['clip'].split('/')[-1]}: moving {r['moving_pct']}% of the time, {r['pops']} pops, jerkiness {r['jerkiness']}", loc="left", fontsize=11); x.set_ylabel("step per frame, %")
            for s in ("top", "right"): x.spines[s].set_visible(False)
        ax[-1, 0].set_xlabel("seconds"); fig.tight_layout(); fig.savefig(a.out, dpi=130)

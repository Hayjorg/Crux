"""Joints per frame -> the climb itself: hip path, which hand or foot moves when, and where it goes.
python3 moves.py joints.json climb.json
Units: 1 = his torso (shoulder line to hip line). x right, z up, 0,0 = hips at the start. Seconds from the start of the clip."""
import json, sys
import numpy as np
from scipy.ndimage import gaussian_filter1d as smooth
D = json.load(open(sys.argv[1])); fps = D['clip_fps']; n = D['frames']; t = np.arange(n)/fps
q = {k: np.array(v) for k, v in D['joints'].items()}; conf = {k: np.array(v) for k, v in D['conf'].items()}
hips = (q['l_hip']+q['r_hip'])/2; sh = (q['l_shoulder']+q['r_shoulder'])/2
unit = np.percentile(np.linalg.norm(sh-hips, axis=1), 80); o = hips[:max(3,int(fps*.2))].mean(0)
def U(p): return (p-o)/unit*[1,-1]
LIMB = dict(left_hand='l_wrist', right_hand='r_wrist', left_foot='l_ankle', right_foot='r_ankle')
FAST, SLOW, MIN = .55, .25, .18      # torsos a second to call it moving, to find its edges, shortest move kept (torsos)
moves, holds = [], {}
for limb, j in LIMB.items():
    p = U(q[j]); sp = smooth(np.linalg.norm(np.gradient(p, axis=0), axis=1)*fps, fps*.05)
    runs = []; i = 0
    while i < n:
        if sp[i] > FAST:
            a = b = i
            while a > 0 and sp[a-1] > SLOW and sp[a-1] <= sp[a]*1.6: a -= 1
            while b < n-1 and sp[b+1] > SLOW: b += 1
            if runs and a-runs[-1][1] < fps*.12: runs[-1][1] = b
            else: runs.append([a, b])
            i = b+1
        else: i += 1
    edges = [0]+[x for r in runs for x in r]+[n-1]; rest = [(edges[k], edges[k+1]) for k in range(0, len(edges), 2)]
    pos = [np.median(p[a:b+1], 0) for a, b in rest]; keep = [0]
    H = [dict(t0=rest[0][0], t1=rest[0][1], pos=pos[0])]
    for k, (a, b) in enumerate(runs):
        d = np.linalg.norm(pos[k+1]-H[-1]['pos'])
        if d < MIN:                  # a wobble or a hand that came back to the same hold
            out = np.linalg.norm(p[a:b+1]-H[-1]['pos'], axis=1).max()
            if out > .5: moves.append(dict(limb=limb, kind='back_to_same_hold', lift=t[a], land=t[b]))
            H[-1]['t1'] = rest[k+1][1]; continue
        if b >= n-1-fps*.15: continue          # the clip ends before this one lands
        # tighten: from the last moment he is still on the old hold to the first moment he is on the new one
        A, B = H[-1]['pos'], pos[k+1]; w = (p[a:b+1]-A)@(B-A)/d**2
        mid = int(np.argmax(w > .5)); on = np.where(w[:mid+1] < .08)[0]; at = np.where(w[mid:] > .92)[0]
        a, b = a+(on[-1] if len(on) else 0), a+mid+(at[0] if len(at) else len(w)-1-mid)
        s = np.linalg.norm(np.gradient(p[a:b+1], axis=0), axis=1) if b > a else [0]
        moves.append(dict(limb=limb, kind='move', lift=t[a], land=t[b], start=H[-1]['pos'].round(3).tolist(), end=pos[k+1].round(3).tolist(),
                          fastest_at=round(float(np.argmax(s)/max(1, b-a)), 2), sure=round(float(conf[j][a:b+1].mean()), 2)))
        H[-1]['t1'] = a; H.append(dict(t0=b, t1=rest[k+1][1], pos=pos[k+1]))
    holds[limb] = [dict(t0=round(float(t[h['t0']]), 3), t1=round(float(t[h['t1']]), 3), pos=h['pos'].round(3).tolist()) for h in H]
moves.sort(key=lambda m: m['lift']); hip = U(hips); vz = smooth(np.gradient(hip[:,1])*fps, fps*.06)
for m in moves:
    m['lift'] = round(float(m['lift']), 3); m['land'] = round(float(m['land']), 3)
    if 'hand' in m['limb'] and m['kind'] == 'move':   # when the legs drive: the hips' fastest rise around the reach
        a, b = int(max(0, (m['lift']-.7)*fps)), int(min(n, (m['land']+.15)*fps)); k = a+int(np.argmax(vz[a:b]))
        m['hips_fastest'] = round(float(t[k]), 3); m['hips_rise'] = round(float(hip[a:b,1].max()-hip[a:b,1].min()), 3)
hands = [m for m in moves if 'hand' in m['limb'] and m['kind'] == 'move']
seen = [m['land']-m['lift'] for m in hands if m['sure'] >= .4]
for m in hands:                          # a hand hidden by the body: the landing shows, the start doesn't, so use his usual reach time
    if m['sure'] < .4 and seen: m['lift'] = round(max(m['lift'], m['land']-float(np.median(seen))), 3); m['lift_guessed'] = True
size = lambda m: np.linalg.norm(np.subtract(m['end'], m['start']))
for i, a in enumerate(hands):            # both hands off at once is a dyno or a tracking slip: look at the clip, then drop the flag or the move
    for b in hands[i+1:]:
        if a['limb'] != b['limb'] and min(a['land'], b['land']) > max(a['lift'], b['lift']): min(a, b, key=size)['check'] = 'both hands off at once'
moves.sort(key=lambda m: m['lift'])
lean = np.degrees(np.arctan2(*(U(sh)-hip).T))
json.dump(dict(version=1, unit='torso', fps=fps, seconds=round(float(t[-1]), 3), moves=moves, holds=holds,
    hips=hip.round(4).tolist(), shoulders=U(sh).round(4).tolist(), lean_deg=smooth(lean, 1).round(2).tolist()), open(sys.argv[2], 'w'), indent=None)
for m in moves: print(f"{m['lift']:6.2f} to {m['land']:5.2f}s  {m['limb']:<11}", m['kind'] if m['kind'] != 'move' else f"{np.subtract(m['end'], m['start']).round(2).tolist()}  sure {m['sure']}" + (f"  hips drive at {m['hips_fastest']}" if 'hips_fastest' in m else '') + ('  start guessed, hand hidden' if m.get('lift_guessed') else '') + ('  CHECK: '+m['check'] if m.get('check') else ''))

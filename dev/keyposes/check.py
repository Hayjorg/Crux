"""python3 check.py painted_dir [id ...] : is a new painting the same climber? Compares it with its guide and with the art already in the app.
Writes painted_dir/fitted/<id>.png (cut out, 1024 x 1536), its 640 x 960 copy <id>-640.png, and check.jpg to look at. Exit 1 if anything fails.
Passing means size, place, proportions, color and texture agree. It can't tell a sixth finger, so look at check.jpg too."""
import sys, os, json
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, '../../assets/mascot/climber/variants/nopack/climb/climb-%s.png')
def small(a): return cv2.resize(a, (640, 960), interpolation=cv2.INTER_AREA)
def cut(a):
    """RGBA in, RGBA out: uses the picture's own transparency, or takes away a plain background from the edges inwards."""
    if a.ndim == 2: a = cv2.cvtColor(a, cv2.COLOR_GRAY2BGR)
    if a.shape[2] == 4 and (a[..., 3] < 20).mean() > .15: return a, 'own transparency'
    b = a[..., :3].copy(); h, w = b.shape[:2]; m = np.zeros((h+2, w+2), 'u1')
    edge = np.concatenate([b[0], b[-1], b[:, 0], b[:, -1]]).astype(float)
    if edge.std(0).max() > 14: return np.dstack([b, np.full((h, w), 255, 'u1')]), 'BACKGROUND NOT PLAIN'
    for x, y in [(x, y) for x in range(0, w, 16) for y in (0, h-1)]+[(x, y) for y in range(0, h, 16) for x in (0, w-1)]:
        if not m[y+1, x+1]: cv2.floodFill(b, m, (x, y), 0, (9,)*3, (9,)*3, 4 | cv2.FLOODFILL_MASK_ONLY | (255 << 8))
    al = cv2.GaussianBlur(cv2.erode(255-m[1:-1, 1:-1], np.ones((3, 3), 'u1')), (3, 3), 0); return np.dstack([a[..., :3], al]), 'plain background removed'
def head(al, box):   # the biggest ball that fits inside him in the part of the picture where his head belongs
    x0, y0, x1, y1 = [int(v) for v in box]; m = np.zeros_like(al); m[max(0, y0-30):y1-8, max(0, x0-30):x1+30] = 1
    return float(cv2.distanceTransform(((al > 128)*m).astype('u1'), cv2.DIST_L2, 5).max())
def lab(a): return cv2.cvtColor(a[..., :3].astype('f4')/255, cv2.COLOR_BGR2LAB)
CEN = dict(skin=(75, 11, 30), shirt=(80, 4, 14), dark=(30, 6, 9), orange=(58, 38, 52))
def colors(a):
    v = lab(cv2.GaussianBlur(a[..., :3], (0, 0), 5))[cv2.erode((a[..., 3] > 250).astype('u1'), np.ones((9, 9), 'u1')) > 0]
    k = np.stack([((v-np.array(c))**2*[.35, 1, 1]).sum(1) for c in CEN.values()]).argmin(0)
    return {n: (v[k == i].mean(0), float((k == i).mean())) for i, n in enumerate(CEN) if (k == i).sum() > 400}
def grain(a):   # how much fine clay texture there is, in light against dark
    L = lab(a)[..., 0]; d = L-cv2.GaussianBlur(L, (0, 0), 3); m = cv2.erode((a[..., 3] > 250).astype('u1'), np.ones((15, 15), 'u1')) > 0; return float(d[m].std())
def fit(al, gu):   # overlap with the guide, and the change of size and place that would line them up best
    A, B = [cv2.resize((x > 128).astype('f4'), (160, 240), interpolation=cv2.INTER_AREA) for x in (al, gu)]; best = (0,)
    iou = lambda X: float(np.minimum(X, B).sum()/np.maximum(X, B).sum())
    for s in np.arange(.8, 1.26, .025):
        M = np.float32([[s, 0, 80*(1-s)], [0, s, 120*(1-s)]]); X = cv2.warpAffine(A, M, (160, 240)); F = np.fft.irfft2(np.fft.rfft2(B)*np.conj(np.fft.rfft2(X)), B.shape); y, x = np.unravel_index(F.argmax(), F.shape)
        y, x = (y+120) % 240-120, (x+80) % 160-80; M[:, 2] += (x, y); v = iou(cv2.warpAffine(A, M, (160, 240)))
        if v > best[0]: best = (v, float(s), int(x*4), int(y*4))
    return iou(A), best
REF = [cv2.imread(ART % n, -1) for n in ('reach-left', 'reach-right', 'hang-two', 'mid-reach-left-v2', 'mid-reach-right-v2')]
RC = [colors(r) for r in REF]; RG = [grain(r) for r in REF]
HAS = {'piece-torso': ('shirt', 'dark'), 'piece-shoes': ('orange', 'dark'), 'piece-arm': ('skin', 'shirt')}
def brass(a, hips):   # his belt seen from behind has no buckle: counts gold pixels along the belt
    x, y = np.mean(hips, 0)[:2].astype(int); r = a[max(0, y-95):y+15, max(0, x-75):x+75]; v = lab(cv2.GaussianBlur(r[..., :3], (0, 0), 1.5)); L, A, B = v[..., 0], v[..., 1], v[..., 2]
    return int(((r[..., 3] > 200) & (L > 34) & (L < 68) & (A > 4) & (A < 26) & (B > 36)).sum())
def check(img, guide, box=None, has=tuple(CEN), hips=None):
    big, how = cut(img); a = small(big); g = small(guide); al = a[..., 3]; out = []; add = lambda ok, t: out.append((bool(ok), t))
    add('NOT' not in how, 'background: '+how); add(abs(img.shape[0]/img.shape[1]-1.5) < .02 and img.shape[1] >= 1000, 'canvas %d x %d' % (img.shape[1], img.shape[0]))
    add(max(al[0].max(), al[-1].max(), al[:, 0].max(), al[:, -1].max()) < 128, 'nothing cut off at the edge')
    n, lb, st, _ = cv2.connectedComponentsWithStats((al > 128).astype('u1')); parts = sum(st[1:, 4] > 300); add(parts == (1 if box else parts), '%d separate part(s)' % parts)
    raw, b = fit(al, g[..., 3]); add(b[0] > .78, 'pose overlap with the guide %.2f (%.2f as it came)' % (b[0], raw)); add(abs(b[1]-1) <= .051 and max(abs(b[2]), abs(b[3])) <= 24, 'size x%.2f, moved %d, %d px would line it up' % b[1:])
    if box: h = head(al, box)/head(g[..., 3], box); add(abs(h-1) < .06, 'head size x%.2f' % h)
    C = colors(a)
    for k in has:
        if k not in C: add(False, 'no %s color found' % k); continue
        v = C[k][0]
        d = min(float(np.linalg.norm(v-r[k][0])) for r in RC if k in r); add(d < (6 if box else 9), '%s color off by %.1f' % (k, d))
    if hips: n = brass(a, hips); add(n < 240, 'no buckle on his back (%d gold pixels)' % n)
    gr = grain(a); add(min(RG)*.7 < gr < max(RG)*1.4, 'clay texture %.1f (current art %.1f to %.1f)' % (gr, min(RG), max(RG))); return out, big, a, g
def on(a, bg=(120, 120, 120)): k = a[..., 3:]/255.; return (a[..., :3]*k+np.array(bg)*(1-k)).astype('u1')
if __name__ == '__main__':
    D = sys.argv[1]; ids = sys.argv[2:] or [l.strip() for l in open(os.path.join(HERE, 'jobs/order.txt')) if os.path.exists(os.path.join(D, l.strip()+'.png'))]; bad = 0; rows = []; os.makedirs(os.path.join(D, 'fitted'), exist_ok=True)
    for i in ids:
        J = json.load(open(os.path.join(HERE, 'jobs', i, 'pose.json'))); gu = cv2.imread(os.path.join(HERE, 'jobs', i, 'shape.png'), 0); gu = np.dstack([gu]*4); out, big, a, g = check(cv2.imread(os.path.join(D, i+'.png'), -1), gu, J['head'] if i.startswith('pose') else None, HAS.get(i, tuple(CEN)), J['joints']['hip'] if i not in ('piece-shoes', 'piece-arm') else None); f = [t for ok, t in out if not ok]; bad += bool(f)
        print(('FAIL ' if f else 'PASS ')+i); [print('   '+('ok   ' if ok else 'FAIL ')+t) for ok, t in out]
        cv2.imwrite(os.path.join(D, 'fitted', i+'.png'), cv2.resize(big, (1024, 1536), interpolation=cv2.INTER_AREA)); cv2.imwrite(os.path.join(D, 'fitted', i+'-640.png'), a)
        e = cv2.Canny((g[..., 3] > 128).astype('u1')*255, 50, 100); ov = on(a); ov[cv2.dilate(e, np.ones((2, 2), 'u1')) > 0] = (255, 80, 0); rows.append(np.hstack([on(REF[0]), on(a), ov]))
    if rows: cv2.imwrite(os.path.join(D, 'fitted', 'check.jpg'), np.vstack(rows))
    sys.exit(1 if bad else 0)

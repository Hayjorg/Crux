"""python3 dev/buckle-off.py : takes the belt buckle off the climber's back in the drawings that had one (Hayden, 2026-12-23). Needs numpy, pillow, opencv.
Run once on the original pictures (git has them). Belt, shirt hem and shorts from just beside the buckle are laid over its frame; outlines (alpha) never change."""
import os
import numpy as np, cv2
from PIL import Image
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/mascot/climber/')
# frame: the buckle's outside. top, bottom: the belt's edges as (x, y) points. left/right: how far to the side to copy from. holes: belt holes to close.
# mid: where left hands over to right. below: take the shorts under the belt from one side only
HANG = dict(frame=[(295, 548), (340, 548), (340, 585), (295, 585)], top=[(252, 555.6), (272, 559), (299, 558), (336, 557.8), (361, 554)], bottom=[(252, 569), (270, 572), (299, 575.5), (334, 574.4), (361, 571)], left=-23, right=20, mid=321, holes=[])
MID = dict(frame=[(302, 514), (340, 516), (339, 548), (301, 546)], top=[(280, 517), (307, 521), (337, 521.6), (365, 521.6)], bottom=[(279, 535.5), (306, 540), (337, 540.4), (363, 540.4)], left=-20, right=20, holes=[])
CHALK = dict(frame=[(382, 549), (411, 539), (421, 567), (390, 578)], top=[(351, 557), (385, 552.8), (415, 545.5), (430, 539.5), (441, 530.5), (448, 525)], bottom=[(350, 575), (385, 571.6), (418, 562.8), (437, 555), (450, 543)],
             left=-21, right=21, holes=[(374, 565, 4), (428, 550, 4), (439, 543, 3), (446, 537, 3)])
PACK = dict(frame=[(384, 548), (412, 540), (420, 567), (391, 578)], top=[(359, 557), (386, 554.5), (418, 545), (439, 537)], bottom=[(361, 575), (388, 571), (419, 564), (443, 555)], left=-21, right=21, below='right', holes=[(378, 564, 4), (428, 550, 4), (440, 545, 3)])
SAND = dict(frame=[(387, 547), (415, 537), (426, 566), (394, 578)], top=[(363, 558.8), (390, 554), (422, 544.3), (445, 536.8)], bottom=[(365, 576.8), (394, 572.8), (421, 565), (449, 553.4)], left=-21, right=21, holes=[(379, 564, 4), (434, 549, 4), (443, 545, 3)])
JOBS = {'variants/nopack/climb/climb-hang-two': HANG, 'variants/nopack/climb/climb-mid-reach-left-v2': MID, 'variants/nopack/climb/climb-chalk-up': CHALK, 'default/climb/climb-chalk-up': PACK,
        'variants/slate/climb/climb-chalk-up': PACK, 'variants/moss/climb/climb-chalk-up': PACK, 'variants/sandstone/climb/climb-chalk-up': SAND}
def fix(a, j):
    h, w = a.shape[:2]; c = a[..., :3].copy()
    if j['holes']:
        m = np.zeros((h, w), 'u1'); [cv2.circle(m, (x, y), r, 255, -1) for x, y, r in j['holes']]; c = cv2.inpaint(c, m, 3, cv2.INPAINT_TELEA)
    m = np.zeros((h, w), 'u1'); cv2.fillPoly(m, [np.array(j['frame'])], 255); X, Y = np.meshgrid(np.arange(w, dtype='f4'), np.arange(h, dtype='f4'))
    edge = {k: np.poly1d(np.polyfit(*np.array(j[k]).T, 3 if len(j[k]) > 4 else 2)) for k in ('top', 'bottom')}
    def beside(dx):    # the same height on the belt, a bit further along it
        t, b, t2, b2 = [edge[k](X+d) for d in (0, dx) for k in ('top', 'bottom')]; s = (Y-t)/(b-t)
        y = np.where(s < 0, t2+Y-t, np.where(s > 1, b2+Y-b, t2+s*(b2-t2))); return cv2.remap(c, X+dx, y.astype('f4'), cv2.INTER_CUBIC)
    mid = j.get('mid', np.mean(j['frame'], 0)[0]); u = np.clip((X-mid)/8+.5, 0, 1)
    if j.get('below'): u = np.maximum(u, np.clip((Y-edge['bottom'](X))/2, 0, 1))
    u = u[..., None]
    new = beside(j['left'])*(1-u)+beside(j['right'])*u; k = cv2.GaussianBlur(m, (0, 0), 1.5)[..., None]/255.
    return np.dstack([(c*(1-k)+new*k).round().astype('u1'), a[..., 3]])
if __name__ == '__main__':
    for n, j in JOBS.items():
        p = D+n+'.png'; im = Image.open(p); a = np.array(im.convert('RGBA')); b = fix(a, j)
        if im.mode == 'P':              # stay in the picture's own 256 colors
            t = im.info.get('transparency', b''); pal = np.array(im.getpalette()[:768]).reshape(-1, 3); al = np.full(len(pal), 255); al[:len(t)] = list(t); ix = np.array(im)
            y, x = np.where((a != b).any(2)); d = ((pal[None].astype(int)-b[y, x, None, :3])**2).sum(2)+(al[None] != b[y, x, 3:4])*10**6; ix[y, x] = d.argmin(1)
            o = Image.fromarray(ix, 'P'); o.putpalette(im.getpalette()); o.save(p, transparency=t)
        else: Image.fromarray(b).save(p)
        print(n)
    # the recoloured shorts had a sliver painted over the buckle's lower edge: take it off the belt
    p = os.path.join(D, '../../outfit/shorts/climb/climb-chalk-up.png'); im = Image.open(p); a = np.array(im.convert('RGBA')); X, Y = np.meshgrid(np.arange(640), np.arange(960))
    b = np.poly1d(np.polyfit(*np.array(PACK['bottom']).T, 2)); hit = (X > 372) & (X < 428) & (Y < b(X)+.5) & (Y > 535) & (a[..., 3] > 0); t = im.info.get('transparency', b'')
    if im.mode == 'P' and 0 in list(t): ix = np.array(im); ix[hit] = list(t).index(0); o = Image.fromarray(ix, 'P'); o.putpalette(im.getpalette()); o.save(p, transparency=t)
    else: a[hit] = 0; Image.fromarray(a).save(p)
    print('shorts/climb/climb-chalk-up', im.mode, int(hit.sum()), 'pixels')

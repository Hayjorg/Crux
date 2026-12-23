"""python3 guide.py joints.json body.pkl out_dir [id,id] : one guide picture and one joints file per entry in poses.json.
The figure, its materials and lights come from ../clay3d/draw.py. The camera is flat (no perspective), so 1 painting pixel is 1 pixel at 640 x 960."""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); JO, SIM_, OUT = sys.argv[1:4]; ONLY = sys.argv[4].split(',') if len(sys.argv) > 4 else None
os.environ['CLAY_SIM'] = SIM_; sys.argv = ['draw', 'cut', '[]', '1024', '1536', '10', 'x', 'back']
exec(open(os.path.join(HERE, '..', 'clay3d', 'draw.py')).read().split('\nimport time\n')[0])
JJ = json.load(open(JO)); L = json.load(open(os.path.join(HERE, 'poses.json'))); os.makedirs(OUT, exist_ok=True)
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 9.6; sc.cycles.use_adaptive_sampling = False
def rec(o): return [o]+[x for c in o.children for x in rec(c)]
def show(objs, on):
    for o in objs:
        for x in rec(o): x.hide_render = not on
def shoe_at(s, an, yaw, tilt, pitch):   # yaw: 0 = straight at the wall, 90 = side-on, toes out
    SHOE[s].matrix_world = Matrix.Translation(an)@Matrix.Rotation(-tilt, 4, 'Y')@Matrix.Rotation(-s*math.radians(yaw), 4, 'Z')@Matrix.Rotation(pitch, 4, 'X')
for q in L['pictures']+L['calibrate']:
    if ONLY and q['id'] not in ONLY: continue
    i = min(range(len(JJ)), key=lambda k: abs(JJ[k]['m']-q['m'])); F, O, P, J = FR[i], SQ[i], JJ[i]['P'], JJ[i]['J']; only = q.get('only'); hide = q.get('hide', [])
    for k, G in O.items(): DEF[k].data.vertices.foreach_set('co', G.astype('f').ravel()); DEF[k].data.update()
    HEAD.matrix_world = T(F['HR']*1.04, F['neck']+F['HR']@np.array([0, 0, .0]))     # the painted head is a little bigger than the 3D one
    for n, s in ((0, -1), (1, 1)):
        j = F['J'][s]; fa = nrm(j['wr']-j['el']); g = j['grip']; z = nrm(fa*.6+np.array([0, 0, 1.])*.55*g+fa*.4*(1-g)); y = np.array([0, 1., 0]); y = nrm(y-z*np.dot(y, z)); HAND[s].matrix_world = T(basis(np.cross(y, z), y, z), j['wr'])
        shoe_at(s, j['an'], 72, -J['toe'][n]*.15, 0)
    PR = F['PR']; BAG.matrix_world = Matrix.Translation(F['p']+PR@np.array([.62, -.72, .36])); BK.hide_render = True     # the buckle is on his front, which we never see
    parts = dict(head=[HEAD], legs=[DEF['leg1'], DEF['leg-1'], SHOE[1], SHOE[-1]], arms=[DEF['arm1'], DEF['arm-1'], HAND[1], HAND[-1]], bag=[BAG], neck=[DEF['neck']], shoes=[SHOE[1], SHOE[-1]], arm=[DEF['arm-1'], DEF['slv-1'], HAND[-1]])
    everything = list(DEF.values())+[HEAD, BAG]+list(HAND.values())+list(SHOE.values())
    show(everything, only is None); [show(parts[h], False) for h in hide]
    if only: show(parts[only], True)
    if only == 'shoes':
        for x in SHOE[1].children[-2:]+SHOE[-1].children[-2:]: x.hide_render = True      # the straps are open loops from behind
    if only == 'shoes':                       # planted, seen from behind, heels towards us, twice the size so the detail is there to cut from
        for s in (1, -1): shoe_at(s, F['p']+np.array([s*.55, 0, 0]), 14, 0, 0)
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); pts = []
    for o in everything:
        for x in rec(o):
            if not x.hide_render: v = np.empty(len(x.data.vertices)*3, 'f'); x.data.vertices.foreach_get('co', v); m = np.array(x.matrix_world); pts.append(v.reshape(-1, 3)@m[:3, :3].T+m[:3, 3])
    pts = np.concatenate(pts); lo, hi = pts.min(0).astype(float), pts.max(0).astype(float); c = (lo+hi)/2; zoom = {None: 1, 'shoes': 2.6, 'arm': 1.8}[only]
    cam.data.ortho_scale = 9.6/zoom; cam.location = (c[0], -30, c[2]); cam.rotation_euler = (math.pi/2, 0, 0)
    for l, o in zip(Ls, ((-6, -7, 10), (8, -7, 3), (5, -2.2, 9))): l.location = (o[0], o[1], o[2]+c[2]-1)
    sc.render.filepath = os.path.join(OUT, q['id']+'-guide.png'); bpy.ops.render.render(write_still=True)
    off = [320-c[0]*100*zoom, 480+c[2]*100*zoom]                   # picture = coordinate * zoom + offset
    pic = lambda p: [round(p[0]*zoom+off[0], 1), round(p[1]*zoom+off[1], 1)]+[round(v, 3) for v in p[2:]]
    hm = np.array(HEAD.matrix_world); hv = np.empty(len(HEAD.data.vertices)*3, 'f'); HEAD.data.vertices.foreach_get('co', hv); hv = (hv.reshape(-1, 3)@hm[:3, :3].T+hm[:3, 3]).astype(float)*100*zoom
    headbox = [hv[:, 0].min()+off[0], off[1]-hv[:, 2].max(), hv[:, 0].max()+off[0], off[1]-hv[:, 2].min()]
    json.dump(dict(id=q['id'], m=JJ[i]['m'], rig_commit='3fa85ca', size=[640, 960], zoom=zoom, offset=[round(v, 2) for v in off],
        pose={k: P[k] for k in ('x', 'y', 'z', 'cx', 'cy', 'hipTilt', 'chestTilt', 'headTurn', 'look', 'footFree', 'handFree', 'foot', 'hand')},
        joints={k: [pic(p) for p in J[k]] for k in ('hip', 'knee', 'ankle', 'shoulder', 'elbow', 'wrist', 'hand')}, toe=J['toe'],
        figure=[round(v, 1) for v in ((lo[0]*100*zoom+off[0]), (-hi[2]*100*zoom+off[1]), (hi[0]*100*zoom+off[0]), (-lo[2]*100*zoom+off[1]))],
        head=[round(v, 1) for v in headbox], note='index 0 = left side, 1 = right side; picture pixels at 640 x 960; a third number is depth or tilt as climb.js gives it'), open(os.path.join(OUT, q['id']+'.json'), 'w'), indent=1)
    print(q['id'], flush=True)

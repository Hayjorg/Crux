import bpy, numpy as np, pickle, sys, math, bmesh
import os, tempfile
SIM=os.environ.get("CLAY_SIM", os.path.join(tempfile.gettempdir(),"clay-sim.pkl"))
from mathutils import Matrix, Vector, noise
a=sys.argv; mode=a[1]; frames=eval(a[2]); W,Hh,SPP=int(a[3]),int(a[4]),int(a[5]); outp=a[6]; view=a[7] if len(a)>7 else 'back'
FR,SQ,HOLDS=(*pickle.load(open(SIM,'rb')),None)[:3]
UP=.62
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def srgb(h): c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return [x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
def clay(name,col,scale=5.2,crease=.55,var=.16,line=None,wood=False,sss=.0,bump=.35):
    m=bpy.data.materials.new(name); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; b=N['Principled BSDF']
    at=N.new('ShaderNodeAttribute'); at.attribute_name='rest'
    nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=2.2; L.new(at.outputs['Vector'],nz.inputs['Vector'])
    mx=N.new('ShaderNodeVectorMath'); mx.operation='MULTIPLY_ADD'; mx.inputs[1].default_value=(.22,)*3; L.new(nz.outputs['Color'],mx.inputs[0]); L.new(at.outputs['Vector'],mx.inputs[2])
    v1=N.new('ShaderNodeTexVoronoi'); v1.inputs['Scale'].default_value=scale; v1.feature='F1'; L.new(mx.outputs[0],v1.inputs['Vector'])
    v2=N.new('ShaderNodeTexVoronoi'); v2.inputs['Scale'].default_value=scale; v2.feature='DISTANCE_TO_EDGE'; L.new(mx.outputs[0],v2.inputs['Vector'])
    ed=N.new('ShaderNodeMapRange'); ed.inputs[1].default_value=0; ed.inputs[2].default_value=.07; L.new(v2.outputs['Distance'],ed.inputs[0])
    hs=N.new('ShaderNodeHueSaturation'); hs.inputs['Color'].default_value=srgb(col)
    sp=N.new('ShaderNodeSeparateColor'); L.new(v1.outputs['Color'],sp.inputs[0])
    mr=N.new('ShaderNodeMapRange'); mr.inputs[3].default_value=1-var; mr.inputs[4].default_value=1+var; L.new(sp.outputs[0],mr.inputs[0]); L.new(mr.outputs[0],hs.inputs['Value'])
    mh=N.new('ShaderNodeMapRange'); mh.inputs[3].default_value=.488; mh.inputs[4].default_value=.512; L.new(sp.outputs[1],mh.inputs[0]); L.new(mh.outputs[0],hs.inputs['Hue'])
    mix=N.new('ShaderNodeMix'); mix.data_type='RGBA'; L.new(ed.outputs[0],mix.inputs[0]); mix.inputs[6].default_value=srgb(line or col); L.new(hs.outputs[0],mix.inputs[7])
    L.new(mix.outputs[2],b.inputs['Base Color'])
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.03; L.new(ed.outputs[0],bp.inputs['Height'])
    n2=N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=28; L.new(at.outputs['Vector'],n2.inputs['Vector'])
    b2=N.new('ShaderNodeBump'); b2.inputs['Strength'].default_value=.25; b2.inputs['Distance'].default_value=.02; L.new(n2.outputs[0],b2.inputs['Height']); L.new(bp.outputs[0],b2.inputs['Normal'])
    L.new(b2.outputs[0],b.inputs['Normal']); b.inputs['Roughness'].default_value=.78; b.inputs['Specular IOR Level'].default_value=.25
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.12,.05,.03)
    return m
skin=clay('skin','E6B586',4.6,line='EFC999',var=.10); dark=clay('dark','4C382D',4.6,line='7A5038',var=.22)
tee=clay('tee','EBDCC3',6.5,line='D9C4A4',var=.05,bump=.2); shorts=clay('shorts','574840',5.2,line='7F6150',var=.18)
org=clay('org','E98A22',5.0,line='F5B65A',var=.12); sole=clay('sole','43342B',5.0,line='6B5140',var=.2); cream=clay('cream','E8DAC2',6,var=.05)
brass=clay('brass','B07A28',9,var=.1); black=clay('black','15100C',9,var=.1); blackg=black
bagm=clay('bag','E8712A',5.5,line='F3A25F',var=.14)
def two(a_,b_):
    # head: skin with the dark stripe, cut clean by position
    m=a_.copy(); N=m.node_tree.nodes; L=m.node_tree.links; mixs=[n for n in N if n.type=='MIX'][0]; bs=N['Principled BSDF']
    v=[n for n in N if n.type=='TEX_VORONOI' and n.feature=='F1'][0]; ed=mixs.inputs[0].links[0].from_node
    at=[n for n in N if n.type=='ATTRIBUTE'][0]; sx=N.new('ShaderNodeSeparateXYZ'); L.new(at.outputs['Vector'],sx.inputs[0]); ab=N.new('ShaderNodeMath'); ab.operation='ABSOLUTE'; L.new(sx.outputs[0],ab.inputs[0]); lt=N.new('ShaderNodeMath'); lt.operation='LESS_THAN'; lt.inputs[1].default_value=.42; L.new(ab.outputs[0],lt.inputs[0])
    hs=N.new('ShaderNodeHueSaturation'); hs.inputs['Color'].default_value=srgb('4C382D'); mr=[n for n in N if n.type=='MAP_RANGE' and abs(n.inputs[3].default_value-.9)<.01][0]; L.new(mr.outputs[0],hs.inputs['Value'])
    m2=N.new('ShaderNodeMix'); m2.data_type='RGBA'; L.new(ed.outputs[0],m2.inputs[0]); m2.inputs[6].default_value=srgb('74492F'); L.new(hs.outputs[0],m2.inputs[7])
    m3=N.new('ShaderNodeMix'); m3.data_type='RGBA'; L.new(lt.outputs[0],m3.inputs[0]); L.new(mixs.outputs[2],m3.inputs[6]); L.new(m2.outputs[2],m3.inputs[7]); L.new(m3.outputs[2],bs.inputs['Base Color']); return m
headm=two(skin,dark)
def setrest(me,co): 
    at=me.attributes.new('rest','FLOAT_VECTOR','POINT'); at.data.foreach_set('vector',np.asarray(co,'f').ravel())
def mesh(name,co,faces,mats,mi=None):
    me=bpy.data.meshes.new(name); me.from_pydata(np.asarray(co).tolist(),[],faces); 
    for m in mats: me.materials.append(m)
    if mi is not None: me.polygons.foreach_set('material_index',mi)
    me.polygons.foreach_set('use_smooth',[True]*len(faces)); setrest(me,co); me.update()
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
def grid(name,G,mat,cap=(0,0)):
    n,m,_=G.shape; f=[(i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j) for i in range(n-1) for j in range(m)]
    if cap[0]: f.append(tuple(range(m))[::-1])
    if cap[1]: f.append(tuple(range((n-1)*m,n*m)))
    return mesh(name,G.reshape(-1,3),f,[mat])
def blob(name,balls,mat,res=.055,sm=6):
    # union of ellipsoids -> remeshed clay lump
    bm=bmesh.new()
    for c,r,R in balls:
        M=Matrix.Translation(c)@(R or Matrix.Identity(4))@Matrix.Diagonal((*r,1)); bmesh.ops.create_icosphere(bm,subdivisions=4,radius=1,matrix=M)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
    d=o.modifiers.new('r','REMESH'); d.mode='VOXEL'; d.voxel_size=res; s=o.modifiers.new('s','SMOOTH'); s.iterations=sm; s.factor=.5
    ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m2=bpy.data.meshes.new_from_object(ev); o.modifiers.clear(); o.data=m2; m2.materials.clear(); 
    co=np.zeros(len(m2.vertices)*3,'f'); m2.vertices.foreach_get('co',co); setrest(m2,co); m2.polygons.foreach_set('use_smooth',[True]*len(m2.polygons))
    for m in (mat if isinstance(mat,list) else [mat]): m2.materials.append(m)
    return o
E4=lambda a,ax: Matrix.Rotation(a,4,ax)
# head: dome, local origin = neck top
def head():
    n,m=80,160; co=[];f=[]
    for i in range(n+1):
        ph=math.pi*i/n; z=math.cos(ph); r=math.sin(ph)
        for j in range(m):
            t=2*math.pi*j/m; e=.86; 
            zz=(1.34*z if z>0 else 1.05*math.copysign(abs(z)**.9,z)); rr=r**.92*(1+(.06*(-z) if z<0 else 0))
            co.append((1.52*rr*math.cos(t),1.34*rr*math.sin(t),zz+.98))
    for i in range(n):
        for j in range(m): f.append((i*m+j,(i+1)*m+j,(i+1)*m+(j+1)%m,i*m+(j+1)%m))
    co=np.array(co); mi=None
    s=np.exp(-((np.abs(co[:,0])-.42)/.035)**2); c0=co.copy(); co*=1; co[:,:]-= (co-np.array([0,0,.98]))*(s*.018)[:,None]
    co+= (co-np.array([0,0,.98]))*((np.abs(co[:,0])<.42)*.008)[:,None]
    h=mesh('head',co,f,[headm],mi)
    for x in (-.74,.74):
        e=blob('eye',[((x,1.17,.92),(.155,.10,.25),E4(-x*.55,'Z'))],black,.03,2); e.parent=h
    return h
HEAD=head()
def hand(s):
    b=[((0,.05,.22),(.27,.23,.27),None)]
    for i,x in enumerate((-.25,-.085,.085,.25)): b+= [((x,.20,.44-.03*abs(i-1.5)),(.105,.17,.115),None),((x,.33,.35),(.10,.12,.12),None)]
    b+= [((-s*.27,.14,.20),(.11,.17,.12),E4(s*.5,'Y')),((0,0,0),(.235,.235,.2),None)]
    return blob('hand',b,skin,.035,5)
HAND={s:hand(s) for s in (1,-1)}
def shoe(s):
    # local: ankle at origin, toe +y, sole -z
    o=[]
    o.append(blob('up',[((0,-.02,-.12),(.30,.33,.30),None),((0,.38,-.24),(.31,.44,.21),E4(-.12,'X')),((s*.02,.68,-.29),(.29,.25,.155),None)],org,.04,6))
    o.append(blob('sole',[((0,-.06,-.39),(.33,.34,.115),None),((s*.01,.36,-.40),(.31,.46,.105),None),((s*.03,.68,-.39),(.335,.31,.125),None)],sole,.04,5))
    o.append(blob('heel',[((0,-.25,-.26),(.22,.12,.12),None),((0,-.34,.02),(.075,.05,.13),None)],sole,.03,4))
    th=np.linspace(0,2*math.pi,48,endpoint=False); G=[]
    for q in np.linspace(0,2*math.pi,13): G.append(np.stack([(.275+.05*math.cos(q))*np.cos(th),(.275+.05*math.cos(q))*np.sin(th)-.01,np.full(48,.05+.055*math.sin(q))],1))
    o.append(grid('collar',np.array(G),sole))
    for y,z in ((.30,-.05),(.52,-.13)):
        G=[]; 
        for w in np.linspace(-.05,.05,5): G.append(np.stack([.335*np.cos(th),np.full(48,y+w),z-.17+.24*np.sin(th)*(1-(w/.09)**2*.12)],1))
        o.append(grid('strap',np.array(G),sole))
    for x in o[1:]: x.parent=o[0]
    return o[0]
SHOE={s:shoe(s) for s in (1,-1)}
def bag():
    th=np.linspace(0,2*math.pi,48,endpoint=False); G=[]
    for z,r in ((-.92,.02),(-.92,.24),(-.86,.33),(-.6,.36),(-.3,.335),(-.05,.30),(-.02,.24),(-.35,.2)): G.append(np.stack([r*np.cos(th),r*.85*np.sin(th),np.full(48,z)],1))
    G=np.array(G); u=np.linspace(0,7,40); G=np.stack([[ [np.interp(k,range(8),G[:,j,c]) for c in range(3)] for j in range(48)] for k in u]); b=grid('bag',G,bagm)
    R=[]
    for q in np.linspace(0,2*math.pi,13): R.append(np.stack([(.31+.075*math.cos(q))*np.cos(th),(.27+.075*math.cos(q))*np.sin(th),np.full(48,-.03+.07*math.sin(q))],1))
    r=grid('rim',np.array(R),cream); r.parent=b
    # zigzag: two little mountains
    pts=[(-.30,-.60),(-.13,-.38),(-.02,-.56),(.12,-.36),(.30,-.62)]
    for p,q in zip(pts,pts[1:]):
        for k in np.linspace(0,1,7):
            x=p[0]+(q[0]-p[0])*k; z=p[1]+(q[1]-p[1])*k; y=-.85*math.sqrt(max(0,.355**2-x*x))
            bb=blob('z',[((x,y,z),(.055,.03,.055),None)],cream,.02,1); bb.parent=b
    bb=blob('tab',[((0,.05,.12),(.085,.06,.17),None)],sole,.03,3); bb.parent=b
    return b
BAG=bag()
BK=blob('buckle',[((x,0,0),(.035,.04,.13),None) for x in (-.15,.15)]+[((x,0,z),(.05,.04,.035),None) for z in (-.12,.12) for x in (-.12,-.06,0,.06,.12)],brass,.02,2)
DEF={}
mats=dict(arm=skin,slv=tee,leg=skin,sho=shorts,hem=shorts,seat=shorts,tee=tee,belt=dark,neck=skin)
for k,G in SQ[0].items():
    DEF[k]=grid(k,G,mats[k.rstrip('-1')],cap=(1,0) if k=='tee' else (0,0))
    if k[:3] in('sho','slv','tee'):
        s=DEF[k].modifiers.new('t','SOLIDIFY'); s.thickness=.06; s.offset=-1
    s=DEF[k].modifiers.new('ss','SUBSURF'); s.levels=1; s.render_levels=1
# wall and holds
hold_h=lambda s,k:(s*(1.62+.12*math.sin(k*2.1)),0,4.2+UP*k); hold_f=lambda s,k:(s*(.98+.14*math.sin(k*1.7+1)),0,-2.62+UP*k)
if mode=='wall':
    m=bpy.data.materials.new('ply'); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; b=N['Principled BSDF']; tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(.10,.10,2.6); n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1.6; n.inputs['Detail'].default_value=6; n.inputs['Distortion'].default_value=.35
    r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.72; r.color_ramp.elements[0].color=srgb('C18A52'); r.color_ramp.elements[1].color=srgb('DBA668')
    L.new(tc.outputs['Object'],mp.inputs[0]); L.new(mp.outputs[0],n.inputs['Vector']); L.new(n.outputs[0],r.inputs[0]); L.new(r.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.7
    bpy.ops.mesh.primitive_plane_add(size=60,location=(0,.02,3),rotation=(math.pi/2,0,0)); bpy.context.object.data.materials.append(m)
    cols=['C9402F','3F7FA8','6FA03A','E2B33C','7C5A9C','D8CDB8','D9772B']; ms=[clay('h%d'%i,c,3.5,var=.08) for i,c in enumerate(cols)]
    rng=np.random.default_rng(4)
    for x in np.arange(-6,6.1,1.0):
        for z in np.arange(-6,14,1.0):
            if abs(x)<7: 
                bpy.ops.mesh.primitive_cylinder_add(radius=.045,depth=.02,location=(x+.5,.005,z+.15),rotation=(math.pi/2,0,0),vertices=12); bpy.context.object.data.materials.append(black)
    def hand_hold(x,z,c): z-=.02; blob('H',[((x,-.10,z-.05),(.36,.30,.17),None),((x+.12,-.12,z-.10),(.25,.27,.15),None),((x-.14,-.08,z-.12),(.22,.2,.16),None)],ms[c%7],.05,6)
    def foot_hold(x,z,c): blob('F',[((x,-.08,z-.20),(.22,.24,.12),None),((x+.08,-.05,z-.24),(.17,.18,.12),None)],ms[c%7],.05,5)
    if HOLDS:
        for i,(l,x,z) in enumerate(HOLDS): (hand_hold if l=='hand' else foot_hold)(x,z,i*3)
    else:
        for s in (1,-1):
            for k in range(-3,14):
                if k%2==(1 if s==1 else 0):
                    x,_,z=hold_h(s,k); hand_hold(x,z,k*3+s)
                    x,_,z=hold_f(s,k); foot_hold(x,z,k*5+s+3)
def light(loc,e,size,col,t=(0,-1,1)):
    d=bpy.data.lights.new('l','AREA'); d.energy=e; d.size=size; d.color=col; o=bpy.data.objects.new('l',d); o.location=loc; o.rotation_euler=(Vector(t)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o); return o
Ls=[light((-6,-7,10),1050,4,(1,.86,.68)),light((8,-7,3),260,6,(1,.80,.62)),light((5,-2.2,9),320,2,(1,.75,.5))]
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.95,.82,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=.38
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.lens=70
sc.render.engine='CYCLES'; sc.cycles.samples=SPP; sc.cycles.use_denoising=True; sc.cycles.max_bounces=4; sc.cycles.diffuse_bounces=2; sc.cycles.use_adaptive_sampling=True; sc.render.use_persistent_data=True
sc.render.resolution_x=W; sc.render.resolution_y=Hh; sc.view_settings.view_transform='Standard'; sc.render.film_transparent=(mode!='wall'); sc.render.image_settings.file_format='PNG'; sc.render.image_settings.compression=15
def T(R,p): 
    M=Matrix.Identity(4)
    for i in range(3):
        for j in range(3): M[i][j]=R[i][j]
        M[i][3]=p[i]
    return M
def basis(x,y,z): return np.stack([x,y,z],1)
nrm=lambda v:v/np.linalg.norm(v)
# hold still background light; camera follows the hips slowly
zs=np.array([f['p'][2] for f in FR]); k=np.hanning(61); k/=k.sum(); zs=np.convolve(np.pad(zs,30,'edge'),k,'valid')
import time
for n,i in enumerate(frames):
    F=FR[i]; O=SQ[i]
    for kx,G in O.items(): DEF[kx].data.vertices.foreach_set('co',G.astype('f').ravel()); DEF[kx].data.update()
    HEAD.matrix_world=T(F['HR'],F['neck']+F['HR']@np.array([0,0,.02]))
    for s in (1,-1):
        J=F['J'][s]; fa=nrm(J['wr']-J['el']); g=J['grip']
        z=nrm(fa*.6+np.array([0,0,1.])*.55*g+fa*.4*(1-g)); y=np.array([0,1.,0]); y=nrm(y-z*np.dot(y,z)); x=np.cross(y,z); HAND[s].matrix_world=T(basis(x,y,z),J['wr'])
        a_=J['toe']; shn=nrm(J['kn']-J['an']); yaw=-s*(-.32); y=np.array([math.sin(s*.34),math.cos(.34),.10-a_*.9]); y=nrm(y); z=nrm(shn*.35+np.array([0,-.12,1.])); z=nrm(z-y*np.dot(z,y)); SHOE[s].matrix_world=T(basis(np.cross(y,z),y,z),J['an'])
    PR=F['PR']; bp=F['p']+PR@np.array([.80,-.62,.42]); b=F['bag']; BAG.matrix_world=Matrix.Translation(bp)@Matrix.Rotation(-b[0]-.05,4,'Y')@Matrix.Rotation(b[1],4,'X')@T(PR,(0,0,0))
    BK.matrix_world=T(PR,F['p']+PR@np.array([0,-.675,.53]))
    c=Vector((0,-.9,zs[i]+1.05)); d={'back':Vector((-2.2,-23,1.6)),'side':Vector((-17,-15,1)),'app':Vector((0,-24,.5)),'front':Vector((9,18,2))}[view]; cam.location=c+d; cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.lens=66 if Hh>W else 40
    for l,o in zip(Ls,((-6,-7,10),(8,-7,3),(5,-2.2,9))): l.location=(o[0],o[1],o[2]+zs[i])
    sc.render.filepath=outp%i; t=time.time(); bpy.ops.render.render(write_still=True); print('T',i,time.time()-t,flush=True)

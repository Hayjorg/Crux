import bpy, numpy as np, sys, math
import os, tempfile
SIM=os.environ.get("CLAY_SIM", os.path.join(tempfile.gettempdir(),"clay-sim.pkl"))
from math import pi
V=lambda *a: np.array(a,float)
nrm=lambda v: v/(np.linalg.norm(v)+1e-9)
FPS=30
# ---------------------------------------------------------------- motion
def ss(u): u=np.clip(u,0,1); return u*u*u*(u*(6*u-15)+10)
UP=.62; CYC=1.55; N=6; T0=.5
def hold_h(s,k): return V(s*(1.62+.12*math.sin(k*2.1)), 0, 4.2+UP*k)      # hand holds
def hold_f(s,k): return V(s*(.98+.14*math.sin(k*1.7+1)),0,-2.62+UP*k)       # foot holds
# move k: side s (reach) = +1 even / -1 odd ; the opposite foot steps up and pushes
def track(keys,t):
    v=np.array(keys[0][1],float)
    for (ta,tb,val,pv) in keys[1:]:
        v=v+(np.array(val,float)-np.array(pv,float))*ss((t-ta)/(tb-ta))
    return v
def build():
    hands={1:[(0,hold_h(1,-1))],-1:[(0,hold_h(-1,0))]}   # events (t0,t1,from,to)
    feet={1:[(0,hold_f(1,1))],-1:[(0,hold_f(-1,0))]}
    H=[(0,V(0,0,0))]; ev=[]
    kh={1:-1,-1:0}; kf={1:1,-1:0}
    for m in range(N):
        s=1 if m%2==0 else -1; t=T0+m*CYC
        ev.append((m,s,t))
    return ev
ev=build()
def limb_state():
    kh={1:-1,-1:0}; kf={1:1,-1:0}; E=[]
    for m,s,t in ev:
        f=-s; a=kf[f]; kf[f]=a+2; b=kh[s]; kh[s]=b+2
        E.append(dict(m=m,s=s,t=t,foot=(f,a,a+2),hand=(s,b,b+2)))
    return E
EV=limb_state()
def pose_raw(t):
    # pelvis: shift off the stepping foot, over it once planted, sink, then drive
    p=V(0,-1.18,-.42); tw=0; roll=0; look=V(0,0); reach={1:0,-1:0}
    hand={1:hold_h(1,-1),-1:hold_h(-1,0)}; foot={1:hold_f(1,1),-1:hold_f(-1,0)}
    grip={1:1.,-1:1.}; toe={1:0.,-1:0.}
    x=0.12; 
    for e in EV:
        u=(t-e['t'])/CYC; f,fa,fb=e['foot']; s,ha,hb=e['hand']
        if u<=0: continue
        # weight goes to the still foot (side s), then across over the new foot (side f)
        x+= (s*.30-x)*ss(u/.22); x+=(f*.36-x)*ss((u-.24)/.36)
        p[2]+= UP*ss((u-.40)/.42) -.13*ss((u-.22)/.18)*(1-ss((u-.40)/.2))
        p[1]+= -.13*math.sin(pi*np.clip(u/.36,0,1)) +.20*math.sin(pi*np.clip((u-.38)/.62,0,1))
        tw  += s*.34*math.sin(pi*np.clip((u-.34)/.66,0,1))**1.0
        roll+= s*.15*math.sin(pi*np.clip((u-.38)/.62,0,1)) - s*.05*math.sin(pi*np.clip(u/.38,0,1))
        w=ss((u-.05)/.30); 
        if u<1.2: look=look+V(s*.42,.30)*(ss((u-.12)/.25)-ss((u-.92)/.30))-V(-f*.25,.42)*(ss((u+.08)/.12)-ss((u-.14)/.2))
        A,B=hold_f(f,fa),hold_f(f,fb); foot[f]=A+(B-A)*w+V(f*.20,-.42,.12)*math.sin(pi*np.clip((u-.05)/.30,0,1))
        toe[f]=.55*math.sin(pi*np.clip((u-.03)/.32,0,1))
        w=ss((u-.50)/.30); A,B=hold_h(s,ha),hold_h(s,hb)
        hand[s]=A+(B-A)*w+V(s*.16,-.46,.10)*math.sin(pi*np.clip((u-.50)/.30,0,1))
        grip[s]=1-math.sin(pi*np.clip((u-.47)/.36,0,1))**.7
        reach[s]+=ss((u-.44)/.32)-ss((u-.95)/.5)
    p[0]=x
    return dict(p=p,tw=tw,roll=roll,look=look,hand=hand,foot=foot,grip=grip,toe=toe,reach=reach)
TT=T0+N*CYC+.9; SUB=4; HOLDS=None
if os.environ.get("CLAY_MOVES"):      # a real climb from ../climb-track/moves.py drives him instead of the planned one
    import json
    D=json.load(open(os.environ["CLAY_MOVES"])); K=2.0; ft=np.arange(len(D['hips']))/D['fps']
    HP=np.array(D['hips'])*K; HP[:,0]-=np.median(HP[:,0]); LE=np.radians(D['lean_deg']); x0=np.median(np.array(D['hips'])[:,0])*K
    MV=[m for m in D['moves'] if m['kind']=='move' and not m.get('check')]; SD=dict(left=-1,right=1); LIM=[(l,s) for l in('hand','foot') for s in SD]
    start={k:D['holds'][k[1]+'_'+k[0]][0]['pos'] for k in LIM}; EVT={k:[m for m in MV if m['limb']==k[1]+'_'+k[0]] for k in LIM}
    # his legs and arms are shorter than a person's: slide all hand holds and all foot holds by one amount each (up/down, and
    # out to the side because his head and shoulders are wide), so step sizes and order stay real
    WIDE=dict(hand=.68,foot=.36)
    def raw(k,t):
        p=np.array(start[k],float); u=0
        for m in EVT[k]:
            if t>=m['lift']: q=(t-m['lift'])/max(.12,m['land']-m['lift']); p=p+(np.array(m['end'])-p)*ss(q); u=min(max(q,0),1)
        return p*K-[x0-SD[k[1]]*WIDE[k[0]],0],(u if u<1 else 0)
    hipz=lambda t: V(np.interp(t,ft,HP[:,0]),np.interp(t,ft,HP[:,1]))
    ts=np.arange(0,ft[-1],.1); OFF={}
    for l,far in(('hand',4.5),('foot',-2.95)):
        dz=[raw((l,s),t)[0][1]-hipz(t)[1] for t in ts for s in SD if raw((l,s),t)[1]==0]; OFF[l]=far-(np.percentile(dz,97) if l=='hand' else np.percentile(dz,3))
    def pose_raw(t):
        h=hipz(t); p=V(h[0],-1.18,h[1]); tw=0; hand,foot,grip,toe,reach={}, {}, {}, {}, {}
        for (l,sd) in LIM:
            s=SD[sd]; q,u=raw((l,sd),t); b=math.sin(pi*u); z=V(q[0],0,q[1]+OFF[l])
            if l=='hand': hand[s]=z+V(s*.16,-.46,.1)*b; grip[s]=1-b**.7 if b>0 else 1.; tw+=s*.3*b; reach[s]=b
            else: foot[s]=z+V(s*.2,-.42,.12)*b; toe[s]=.55*b; p[1]-=.10*b
        for _ in range(12):           # a planted hand or foot never lets go: the hips give way instead
            for s in(1,-1):
                for a,c,L in((p+V(s*.46,0,0),foot[s]+V(-s*.10,-.92,.36),2.40),(p+V(s*.86,-.06,2.0),hand[s]+V(-s*.02,-.34,-.30),2.74)):
                    d=a-c; n=np.linalg.norm(d)
                    if n>L: g=d*(L/n-1)*.6; p=p+V(g[0],g[1]*.3,g[2])
        nx=[m for m in MV if 0<m['land']-t<.75]; lk=V(0,0)
        if nx: q=(np.array(nx[0]['end'])*K-[x0,0])-h; lk=V(np.clip(q[0]*.35,-.5,.5),.32 if 'hand' in nx[0]['limb'] else -.42)
        return dict(p=p,tw=tw,roll=float(np.interp(t,ft,LE)),look=lk,hand=hand,foot=foot,grip=grip,toe=toe,reach=reach)
    TT=ft[-1]; HOLDS=[(l,)+tuple(np.array(q)*K-[x0-SD[s]*WIDE[l],-OFF[l]]) for l,s in LIM for q in [start[(l,s)]]+[m['end'] for m in EVT[(l,s)]]]
NF=int(TT*FPS)
class Spring:
    def __init__(s,x,f,z): s.x=np.array(x,float); s.v=s.x*0; s.w=2*pi*f; s.z=z
    def step(s,g,dt):
        n=max(1,int(dt*s.w/.2)+1); h=dt/n
        for _ in range(n):
            s.v+=(s.w**2*(g-s.x)-2*s.z*s.w*s.v)*h; s.x=s.x+s.v*h
        return s.x.copy()
def rotz(a): c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1.]])
def roty(a): c,s=math.cos(a),math.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c.real]])
def rotx(a): c,s=math.cos(a),math.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ik(a,b,l1,l2,pole):
    d=b-a; L=np.linalg.norm(d); M=(l1+l2)*.985
    if L>M: b=a+d*M/L; d=b-a; L=M
    L=max(L,.35); u=d/ (np.linalg.norm(d)+1e-9)
    c=(l1*l1+L*L-l2*l2)/(2*l1*L); h=l1*math.sqrt(max(0,1-c*c))
    q=pole-u*np.dot(pole,u); return a+u*l1*c+nrm(q)*h, b
A1,A2,L1,L2=1.42,1.42,1.25,1.22
def solve():
    r=pose_raw(0); sp=dict(p=Spring(r['p'],3.4,.8),tw=Spring([0,0],2.6,.62),look=Spring([0,0],2.1,.7),bag=Spring([0,0],1.5,.16))
    out=[]; pv=None; vv=V(0,0,0)
    for i in range(-20*SUB,NF*SUB):
        t=max(0,i/(FPS*SUB)); dt=1/(FPS*SUB); r=pose_raw(t)
        br=.018*math.sin(2*pi*t/2.6)
        p=sp['p'].step(r['p']+V(0,0,br),dt); tw,roll=sp['tw'].step(np.array([r['tw'],r['roll']]),dt); lk=sp['look'].step(r['look'],dt)
        v=(p-(pv if pv is not None else p))/dt; a=(v-vv)/dt; pv=p; vv=v
        bag=sp['bag'].step(np.clip(np.array([-a[0],-a[1]])*.03,-.8,.8),dt)
        if i%SUB or i<0: continue
        PR=rotz(tw*.45)@roty(roll*-.5)@rotx(-.10)
        CR=rotz(tw)@roty(roll)@rotx(-.02)
        ch=p+PR@V(0,0,.9)+CR@V(0,-.06,1.05)            # shoulder-line centre
        J={}
        for s in (1,-1):
            sh=ch+CR@V(s*(.86+.05*r['reach'][s]),0,.05+.24*r['reach'][s])
            wr=r['hand'][s]+V(-s*.02,-.34,-.30)
            el,wr=ik(sh,wr,A1,A2,nrm(V(s*.8,-.6,-1.3)))
            hp=p+PR@V(s*.46,0,0); an=r['foot'][s]+V(-s*.10,-.92,.36)
            kn,an=ik(hp,an,L1,L2,nrm(V(s*1.15,.85,.35)))
            J[s]=dict(sh=sh,el=el,wr=wr,hp=hp,kn=kn,an=an,toe=r['toe'][s],grip=r['grip'][s])
        neck=ch+CR@V(0,-.05,.32)
        HR=rotz(tw*.5-lk[0]*.6)@roty(roll*.4+lk[0]*.25)@rotx(-.16+lk[1]*.55)
        out.append(dict(p=p,PR=PR,CR=CR,ch=ch,neck=neck,HR=HR,J=J,bag=bag.copy(),t=t))
    return out
FR=solve()
# ---------------------------------------------------------------- swept tubes
def smooth_path(P,rad,n):
    pts=[P[0]]
    for i in range(1,len(P)-1):
        a,b,c=P[i-1],P[i],P[i+1]; ra=min(rad,(.8 if i==1 and len(P)==3 else .48)*np.linalg.norm(a-b)); rc=min(rad,(.8 if len(P)==3 else .48)*np.linalg.norm(c-b))
        A=b+nrm(a-b)*ra; C=b+nrm(c-b)*rc
        B=b+(b-(A+C)/2)*.25
        for u in np.linspace(0,1,14): pts.append((1-u)**2*A+2*u*(1-u)*B+u*u*C)
    pts.append(P[-1]); pts=np.array(pts); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
    q=np.linspace(0,d[-1],n); return np.stack([np.interp(q,d,pts[:,k]) for k in range(3)],1)
def frames(C,ref):
    T=np.gradient(C,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    X=np.zeros_like(C); x=nrm(ref-T[0]*np.dot(ref,T[0]))
    for i in range(len(C)):
        x=nrm(x-T[i]*np.dot(x,T[i])); X[i]=x
    return X,np.cross(T,X),T
def tube(C,ra,rb,ref,m):
    X,Y,T=frames(C,ref); th=np.linspace(0,2*pi,m,endpoint=False)
    return C[:,None]+X[:,None]*(np.cos(th)[None,:,None]*np.asarray(ra).reshape(-1,1,1))+Y[:,None]*(np.sin(th)[None,:,None]*np.asarray(rb).reshape(-1,1,1))
def prof(xs,ys,n):
    u=np.linspace(0,1,n); from numpy import interp
    y=interp(u,xs,ys); k=np.array([1,2,3,2,1.])/9
    for _ in range(3): y=np.convolve(np.pad(y,2,'edge'),k,'valid')
    return y
def capsdist(P,C,r):
    # push points P out of a chain of balls C (radii r)
    A,B=C[:-1],C[1:]; ab=B-A; L=(ab**2).sum(1)
    d=P[:,None]-A[None]; u=np.clip((d*ab).sum(2)/L,0,1); q=A[None]+u[...,None]*ab; rr=r[:-1]+(r[1:]-r[:-1])*u
    w=P[:,None]-q; D=np.linalg.norm(w,axis=2); pen=rr-D; j=pen.argmax(1); k=np.arange(len(P))
    pe=np.maximum(pen[k,j],0); return P+w[k,j]/(D[k,j][:,None]+1e-9)*pe[:,None]
class Cloth:   # position-based cloth on a ring grid
    def __init__(s,rest,pin,follow,bend=.25):
        s.x=rest.copy(); s.o=rest.copy(); s.pin=pin; s.f=follow; s.bend=bend
        s.R=lambda G:(np.linalg.norm(np.roll(G,-1,1)-G,axis=2),np.linalg.norm(G[1:]-G[:-1],axis=2),np.linalg.norm(G[2:]-G[:-2],axis=2))
        s.l=s.R(rest)
    def step(s,goal,cols,sub=6,it=5):
        g0=getattr(s,'g',goal); s.g=goal
        for k in range(sub):
            G=g0+(goal-g0)*(k+1)/sub
            v=(s.x-s.o)*.965; s.o=s.x.copy(); s.x=s.x+v+V(0,0,-14.)*(1/(FPS*sub))**2
            s.x+= (G-s.x)*s.f[:,None,None]
            for _ in range(it):
                x=s.x
                d=np.roll(x,-1,1)-x; L=np.linalg.norm(d,axis=2,keepdims=True); c=d*(1-s.l[0][...,None]/L)*.25; x=x+c-np.roll(c,1,1)
                d=x[1:]-x[:-1]; L=np.linalg.norm(d,axis=2,keepdims=True); c=d*(1-s.l[1][...,None]/L)*.3; x=x.copy(); x[:-1]+=c; x[1:]-=c
                d=x[2:]-x[:-2]; L=np.linalg.norm(d,axis=2,keepdims=True); c=d*(1-s.l[2][...,None]/L)*.3*s.bend; x[:-2]+=c; x[2:]-=c
                sh=x.shape; P=x.reshape(-1,3)
                for C,r in cols: P=capsdist(P,C,r)
                x=P.reshape(sh); x[:s.pin]=G[:s.pin]; s.x=x
        return s.x.copy()
M=36
arm_r=prof([0,.25,.5,.68,.9,1],[.27,.29,.27,.31,.25,.235],44)
leg_r=prof([0,.3,.5,.72,.93,1],[.42,.38,.33,.35,.26,.25],44)
def bodyverts():
    seq=[]; cl={}
    for i,F in enumerate(FR):
        o={}; J=F['J']; X=F['PR']@V(1,0,0); CX=F['CR']@V(1,0,0)
        cols={}
        for s in (1,-1):
            j=J[s]
            C=smooth_path([j['sh'],j['el'],j['wr']],.55,44); o['arm%d'%s]=tube(C,arm_r,arm_r,CX,M)
            sl=C[:15]; X0,Y0,T0_=frames(C,CX); base=np.concatenate([[F['ch']+F['CR']@V(s*.35,0,-.12)],[F['ch']+F['CR']@V(s*.62,0,-.04)],C[1:15]])
            base=smooth_path(list(base[[0,1,4]])+[base[-1]],.45,16)
            o['slv%d'%s]=tube(base,prof([0,.35,.7,1],[.44,.47,.43,.43],16),prof([0,.35,.7,1],[.40,.45,.43,.43],16),CX,M)
            C=smooth_path([j['hp'],j['kn'],j['an']],.6,44); o['leg%d'%s]=tube(C,leg_r,leg_r,X,M); cols[s]=C
        pv=F['p']; belt=pv+F['PR']@V(0,0,.52)
        # pelvis of the shorts, then one leg each (cloth)
        S=np.array([pv+F['PR']@V(0,0,z) for z in np.linspace(.62,-.36,12)])
        o['seat']=tube(S,prof([0,.25,.6,.85,1],[.90,.93,.95,.80,.30],12),prof([0,.25,.6,.85,1],[.56,.62,.66,.55,.22],12),X,M)
        for s in (1,-1):
            C=cols[s]; j=J[s]; d=nrm(j['kn']-j['hp']); C2=np.concatenate([[j['hp']+F['PR']@V(-s*.02,0,.18)],C[1:17]]); C2=smooth_path([C2[0],C2[4],C2[-1]],.35,15)
            g=tube(C2,prof([0,.3,1],[.47,.50,.53],15),prof([0,.3,1],[.50,.51,.53],15),X,M)
            if i==0: cl[s]=Cloth(g,4,np.r_[np.ones(4),np.linspace(.22,.015,11)])
            o['sho%d'%s]=cl[s].step(g,[(C,leg_r+.045),(cols[-s],leg_r+.09)],sub=30 if i==0 else 6)
        mid=pv+F['PR']@V(0,0,1.0)
        S=smooth_path([pv+F['PR']@V(0,0,.50),mid,F['ch']+F['CR']@V(0,0,-.2),F['neck']+F['CR']@V(0,0,.0)],.6,26)[::-1]
        g=tube(S,prof([0,.10,.22,.4,.7,.9,1],[.34,.60,.90,.95,.92,.99,1.03],26),prof([0,.10,.22,.4,.7,.9,1],[.32,.46,.58,.63,.64,.72,.75],26),CX*.5+X*.5,48)
        if i==0: cl['t']=Cloth(g,7,np.r_[np.ones(7),.025+.6*np.linspace(1,0,19)**2.5],.2)
        BC=np.array([pv+F['PR']@V(x,0,.35) for x in (-.36,.36)]+[mid+F['PR']@V(x,0,.1) for x in (.3,-.3)])
        o['tee']=cl['t'].step(g,[(BC,np.array([.50,.50,.50,.50]))],sub=30 if i==0 else 6)
        B=np.array([pv+F['PR']@V(0,0,z) for z in np.linspace(.30,.50,5)]); o['belt']=tube(B,[.93,.985,.99,.985,.93],[.60,.665,.67,.665,.60],X,48)
        o['neck']=tube(np.linspace(F['neck']+F['CR']@V(0,0,-.35),F['neck']+F['HR']@V(0,0,.45),8),np.full(8,.33),np.full(8,.33),CX,M)
        # hem rolls follow the cloth
        for s in (1,-1):
            G=o['sho%d'%s]; c=G.mean(1,keepdims=True); e=[]
            for k,(row,q) in enumerate([(-4,1.0),(-4,1.075),(-3,1.10),(-2,1.10),(-1,1.09),(-1,1.0)]): e.append(c[row]+(G[row]-c[row])*q)
            o['hem%d'%s]=np.array(e)
        seq.append(o)
    return seq
if __name__=='__main__':
    import pickle; S=bodyverts(); pickle.dump((FR,S,HOLDS),open(SIM,'wb')); print(len(S))

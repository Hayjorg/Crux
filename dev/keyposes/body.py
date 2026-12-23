"""python3 body.py joints.json body.pkl : puts the 3D figure (../clay3d) into the painted climb's own joints. 1 unit = 100 painting pixels."""
import sys, json, pickle, os
import numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'clay3d')); sys.dont_write_bytecode = True
import climb as K
V, D = K.V, np.pi/180
def p3(p, z=None): return V(p[0], -(p[2] if z is None else z), -p[1])/100
FR = []
for f in json.load(open(SRC)):
    P, J = f['P'], f['J']; PR = K.roty(P['hipTilt']*D); CR = K.roty(P['chestTilt']*D); L = {}
    for i, s in ((0, -1), (1, 1)):
        L[s] = dict(sh=p3(J['shoulder'][i]), el=p3(J['elbow'][i]), wr=p3(J['wrist'][i], P['hand'][i][2]+6), hp=p3(J['hip'][i], P['z']), kn=p3(J['knee'][i]), an=p3(J['ankle'][i]),
                    toe=.5*P['footFree'][i], grip=1-.8*P['handFree'][i])
    ch = V(P['cx'], -46, -P['cy'])/100; neck = ch+CR@V(0, -.05, .22)
    HR = K.rotz(-P['headTurn']*.18)@K.roty(P['chestTilt']*D*.5+P['headTurn']*.05)@K.rotx(-.10+.12*P['look'])
    FR.append(dict(p=V(P['x'], -P['z'], -P['y'])/100, PR=PR, CR=CR, ch=ch, neck=neck, HR=HR, J=L, bag=np.zeros(2), t=0, m=f['m']))
K.FR = FR; pickle.dump((FR, K.bodyverts(), None), open(OUT, 'wb')); print(len(FR), 'poses')

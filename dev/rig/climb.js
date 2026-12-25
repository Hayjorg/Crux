/* One plain climb, worked out as a body: dev/climb-rework.html (not in the app).
   The two rest poses are read off the painted climb-reach-left / climb-reach-right: straight under the hips on one foot, the other knee high and out to the side, one arm up, one hand at the shoulder.
   Legs and arms are solved in three dimensions (z = away from the wall) and then drawn flat, so a knee turns out and shortens the way a real one does, and never folds in under him.
   Units are pixels of the 640 x 960 paintings; y goes down. pose(m) is a pure function of m, the number of moves made. Cloth has its own weight: step(dt). */
(function(){
  "use strict";
  var D = Math.PI/180, RUNG = 160, FOOT = 104, HAND = 188;
  var THIGH = 121, SHIN = 92, STAND = 202, UPPER = 112, FORE = 116;
  function mix(a, b, t){ return a+(b-a)*t; }
  function clamp(v, a, b){ return v<a ? a : v>b ? b : v; }
  function ss(a, b, v){ v = clamp((v-a)/(b-a), 0, 1); return v*v*v*(v*(6*v-15)+10); }
  function rot(p, c, a){ var x = p[0]-c[0], y = p[1]-c[1], k = Math.cos(a), s = Math.sin(a); return [c[0]+x*k-y*s, c[1]+x*s+y*k]; }
  function track(keys){ // smooth through every key, never past one
    var n = keys.length, d = [], m = [], i;
    for(i=0;i<n-1;i++) d.push((keys[i+1][1]-keys[i][1])/(keys[i+1][0]-keys[i][0]));
    for(i=0;i<n;i++){ if(i===0 || i===n-1 || d[i-1]*d[i]<=0) m.push(0); else { var h0 = keys[i][0]-keys[i-1][0], h1 = keys[i+1][0]-keys[i][0], a = 2*h1+h0, b = h1+2*h0; m.push((a+b)/(a/d[i-1]+b/d[i])); } }
    return function(t){ if(t<=keys[0][0]) return keys[0][1]; if(t>=keys[n-1][0]) return keys[n-1][1]; var k = 0; while(t>keys[k+1][0]) k++; var h = keys[k+1][0]-keys[k][0], u = (t-keys[k][0])/h, v = u*u, w = v*u; return (2*w-3*v+1)*keys[k][1]+(w-2*v+u)*h*m[k]+(3*v-2*w)*keys[k+1][1]+(w-v)*h*m[k+1]; };
  }
  // The holds: rung n has a foothold and a handhold. Left foot and left... each side uses every second rung.
  function side(n){ return ((n%2)+2)%2 ? -1 : 1; }                      // the side of rung n's foothold
  // way(n) -> [x, y] puts rung n somewhere else than the plain ladder (the app does that so a hand ends on a hold you tapped); left out, it is the plain ladder.
  function ladder(n){ return [0, -n*RUNG]; }
  // A rung may also carry f and h: its own foothold and handhold, anywhere near (the app's walls, where the holds sit as they sit).
  function foothold(n, way){ var r = (way||ladder)(n); return r.f ? [r.f[0], r.f[1]] : [r[0]+side(n)*FOOT, r[1]]; }                 // where the ankle is when that foot stands
  function handhold(n, way){ var r = (way||ladder)(n); return r.h ? [r.h[0], r.h[1]] : [r[0]-side(n)*HAND, r[1]+RUNG-STAND-465]; }
  // In one move: over the foot first, then that leg pushes, the hand goes as he comes up, and the free foot follows last.
  var OVER = track([[0, 0], [0.06, -0.05], [0.40, 0.92], [0.56, 1.06], [0.80, 1], [1, 1]]);
  var UP = track([[0, 0], [0.12, -0.05], [0.24, 0.16], [0.50, 0.99], [0.60, 1.035], [0.80, 1], [1, 1]]);
  // The free foot: how far below the hips it is, and how far out from the middle of the wall. It stays in its own lane: the leg trails long while the other one pushes, then the knee comes up and out and the foot steps high.
  var DROP = track([[0, 202], [0.12, 201], [0.30, 184], [0.46, 160], [0.62, 112], [0.80, 32], [0.90, 42], [1, 42]]), LANE = track([[0, 104], [0.12, 103], [0.44, 74], [0.64, 104], [0.78, 122], [0.90, 104], [1, 104]]);
  function limb3(a, b, A, B, pole){ // the joint between a and b in space, turned towards pole
    var d = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], L = Math.hypot(d[0], d[1], d[2])||1e-6, l = Math.min(L, (A+B)*0.997); d = d.map(function(v){ return v/L; });
    var along = (A*A+l*l-B*B)/(2*l), off = Math.sqrt(Math.max(0, A*A-along*along)), dot = pole[0]*d[0]+pole[1]*d[1]+pole[2]*d[2], q = pole.map(function(v, i){ return v-dot*d[i]; }), n = Math.hypot(q[0], q[1], q[2])||1e-6, st = L/l;
    return { j:[0, 1, 2].map(function(i){ return a[i]+d[i]*along*st+q[i]/n*off; }), over:L/(A+B) };
  }
  // How a move is made (way.style(n): the move that leaves stance n). from, to: when the hand travels; bow: how wide it swings; dip, stretch: how far he sinks before it and tops out after; twist: the chest; out: how far the trailing leg swings out; late: the foot lands later; cut: both feet come off and swing back on.
  var STYLE = {
    reach:   { from:0.30, to:0.67, bow:52, dip:6,  stretch:10, twist:9,  out:0,  late:0,    cut:0, pace:1 },
    flag:    { from:0.32, to:0.68, bow:44, dip:8,  stretch:12, twist:15, out:62, late:0.05, cut:0, pace:0.94 }, // the free leg goes out straight to the side and keeps the balance
    snatch:  { from:0.40, to:0.66, bow:34, dip:22, stretch:20, twist:7,  out:18, late:0.02, cut:0, pace:1.18 }, // sinks, then goes for it
    twist:   { from:0.30, to:0.68, bow:30, dip:4,  stretch:16, twist:24, out:-18,late:0,    cut:0, pace:0.92 }, // the hip in to the wall, the long arm
    cross:   { from:0.28, to:0.68, bow:12, dip:8,  stretch:8,  twist:22, out:24, late:0.04, cut:0, pace:0.86 }, // the hand passes in front of the other one
    match:   { from:0.24, to:0.56, bow:26, dip:2,  stretch:2,  twist:3,  out:0,  late:0,    cut:0, pace:0.92 }, // the second hand joins the first
    long:    { from:0.34, to:0.76, bow:30, dip:6,  stretch:26, twist:20, out:34, late:0.05, cut:0, pace:0.84 }, // as far as his arm goes, slowly, with his feet still on
    jump:    { from:0.40, to:0.62, bow:26, dip:34, stretch:34, twist:4,  out:40, late:0.05, cut:1, pace:1.22 }  // both feet leave the wall
  };
  function rest3(a, b){ var v = a-b+8; return v<=0 ? 0 : v<16 ? v*v/32 : v-8; } // how far a limb is past its length, starting softly
  function fit(P){ // holds that sit anywhere: hips and chest go where every arm and leg that is on a hold can reach it. One on its way gets more and more slack, so the body never snaps when it lets go or lands
    for(var q=0; q<16; q++){
      var J = solve(P), dx = 0, dy = 0;
      [0, 1].forEach(function(i){
        var a = J.shoulder[i], w = J.wrist[i], ax = w[0]-a[0], ay = w[1]-a[1], d = Math.hypot(ax, ay, P.hand[i][2]+6-46)||1, e = rest3(d, 219+50*(P.handSlack||P.handFree)[i]); dx += ax/d*e; dy += ay/d*e;
        var h = J.hip[i], f = J.want[i], lx = f[0]-h[0], ly = f[1]-h[1], l = Math.hypot(lx, ly)||1, ff = (P.footSlack||P.footFree)[i], g = rest3(l, J.most[i]*0.985+110*ff+250*Math.pow(ff, 6)); dx += lx/l*g; dy += ly/l*g;
      });
      P.x += dx*0.30; P.y += dy*0.30; P.cx += dx*0.37; P.cy += dy*0.31;
    }
    return P;
  }
  function flow(P, way){ // the body between the fits just before and just after, so it glides. What a hand or foot holds stays in reach: the middle of places within reach is within reach
    var e = way.ends ? way.ends() : [-1e9, 1e9], t = [0, 0, 0, 0], sum = 0;
    for(var q=-3; q<=3; q++){ var w = 4-Math.abs(q), F = fit(plain(clamp(P.m+q*0.017, e[0], e[1]), way)); t[0] += F.x*w; t[1] += F.y*w; t[2] += F.cx*w; t[3] += F.cy*w; sum += w; }
    P.x = t[0]/sum; P.y = t[1]/sum; P.cx = t[2]/sum; P.cy = t[3]/sum; return P;
  }
  function free(P){
    var K = solve(P); [0, 1].forEach(function(i){ // a hand on its way goes round the outside of his shoulder, not through it
      var sd = i ? 1 : -1, x = sd*(P.hand[i][0]-K.shoulder[i][0]), y = P.hand[i][1]+46-K.shoulder[i][1], need = Math.sqrt(Math.max(0, 62*62-y*y))-x; if(need>0) P.hand[i][0] += sd*need*ss(-130, 130, x)*P.handFree[i];
    });
    K = solve(P); [0, 1].forEach(function(i){ // and no further out than his arm is long
      var a = K.shoulder[i], w = K.wrist[i], ax = w[0]-a[0], ay = w[1]-a[1], d = Math.hypot(ax, ay, P.hand[i][2]+6-46)||1, e = P.handFree[i] ? rest3(d, 219)/d : 0; P.hand[i][0] -= ax*e; P.hand[i][1] -= ay*e;
    });
    return P;
  }
  function pose(m, way){ var P = plain(m, way); return way && way.fit ? free(way.quick ? fit(P) : flow(P, way)) : P; }
  function gaze(n, way){ // how far his head turns to see the hold the move from stance n goes for (radians, right is more)
    var a = handhold(n+1, way), b = handhold(n+2, way), dx = b[0]-(way||ladder)(n+1)[0]*0.5-a[0]*0.5; return 0.62*dx/(Math.abs(dx)+150);
  }
  function plain(m, way){
    var n = Math.floor(m), u = m-n, s = -side(n), T = STYLE[way && way.style && way.style(n)] || STYLE.reach;                        // s: the side of the high foot, the leg that pushes. The other foot stands on rung n
    s = side(n+1);
    var up = UP(u), over = OVER(u), r0 = (way||ladder)(n), r1 = (way||ladder)(n+1), bx = mix(r0[0], r1[0], over), x = bx+s*mix(-50, 50, over), y = r0[1]-STAND-(r0[1]-r1[1])*up, crouch = 1-Math.abs(2*clamp(up, 0, 1)-1);
    var P = { x:x, y:y, z:mix(52, 74, Math.sin(Math.PI*clamp(up, 0, 1))), foot:[], hand:[], footFree:[0, 0], handFree:[0, 0], footSlack:[0, 0], handSlack:[0, 0], m:m };
    var hipTilt = -s*9*mix(1, -1, ss(0.12, 0.92, u))+s*4*Math.sin(Math.PI*ss(0.30, 0.72, u)), chest = s*mix(5, -5, ss(0.20, 0.74, u))+s*4*Math.sin(Math.PI*ss(0.02, 0.38, u))-s*T.twist*Math.sin(Math.PI*ss(0.36, 0.84, u));   // degrees
    P.hipTilt = hipTilt; P.chestTilt = chest;
    P.cx = bx+(x-bx)*0.34 + s*13*Math.sin(Math.PI*ss(0.1, 0.8, u)); P.cy = y-203+6*Math.sin(Math.PI*ss(0.02, 0.42, u))-10*Math.sin(Math.PI*ss(0.38, 0.80, u)); var more = (T.dip-6)*Math.sin(Math.PI*ss(0.04, 0.46, u))-(T.stretch-10)*Math.sin(Math.PI*ss(0.38, 0.86, u)); P.y += more*0.8; P.cy += more; y += more*0.8;
    var hi = s>0 ? 1 : 0, lo = 1-hi, i;
    // feet: the pushing foot never moves
    P.foot[hi] = foothold(n+1, way).concat(24);
    var f0 = foothold(n, way), f1 = foothold(n+2, way), b = ss(0.10, 0.90, u), air = Math.sin(Math.PI*clamp((u-0.10)/0.80, 0, 1)), off = ss(0.06, 0.26, u), on = ss(0.76+T.late, 0.90+T.late, u);
    var free = [mix(f0[0], f1[0], b)-s*(LANE(u)-FOOT+T.out*Math.sin(Math.PI*ss(0.14, 0.84, u))), y+DROP(u)-Math.abs(T.out)*0.35*Math.sin(Math.PI*ss(0.14, 0.84, u))+(f1[1]-r1[1]+STAND-42)*ss(0.45, 0.9, u)];        // hung from the hips on the way, on its hold at both ends
    P.foot[lo] = [mix(mix(f0[0], free[0], off), f1[0], on), mix(mix(f0[1], free[1], off), f1[1], on), 24+40*Math.max(0, air)]; P.footFree[lo] = u>0.10 && u<0.90+T.late ? ss(0.10, 0.30, u)*(1-ss(0.76+T.late, 0.90+T.late, u)) : 0;
    P.footSlack[lo] = ss(0.16, 0.32, u)*(1-ss(0.70+T.late, 0.84+T.late, u));
    if(T.cut){ P.footSlack[hi] = ss(0.50, 0.66, u)*(1-ss(0.72, 0.86, u)); var cut = Math.sin(Math.PI*ss(0.44, 0.92, u)); P.foot[hi][0] += s*30*cut; P.foot[hi][1] += 46*cut; P.foot[hi][2] += 34*cut; P.footFree[hi] = Math.min(1, cut*1.4); }
    // hands: one holds, the low one lets go as he comes up and reaches past
    P.hand[lo] = handhold(n+1, way).concat(8);
    var h0 = handhold(n, way), h1 = handhold(n+2, way), wide = clamp((Math.hypot(h1[0]-h0[0], h1[1]-h0[1])-330)/900, 0, 0.14), t0 = T.from-wide*0.7, t1 = T.to+wide, slow = Math.max(0, Math.hypot(h1[0]-h0[0], h1[1]-h0[1])/780-(t1-t0)), r = 0, bow = 0; t0 -= slow*0.75; t1 += slow*0.25;       // a hand is never faster than a hand can be
    r = ss(t0, t1, u); bow = Math.sin(Math.PI*r);
    P.hand[hi] = [mix(h0[0], h1[0], r)+s*(T.bow+420*wide)*Math.pow(bow, 1.2), mix(h0[1], h1[1], r)-14*Math.sin(Math.PI*ss(t0+0.20, t1, u)), 8+58*bow]; P.handFree[hi] = u>t0 && u<t1 ? Math.min(1, bow*1.5) : 0;
    P.handSlack[hi] = ss(t0+0.05, t0+0.11, u)*(1-ss(t1-0.12, t1-0.05, u));                     // the body goes along a little before a hold is let go or caught
    P.peek = mix(mix(gaze(n-1, way)*0.4, gaze(n, way), ss(0, 0.26, u)), gaze(n, way)*0.4, ss(0.70, 1, u));                     // the head goes first: he looks at the next hold before the body starts, and keeps his eyes on it until the hand is there
    P.headTurn = s*mix(-1, 1, ss(0, 0.30, u)); P.look = Math.sin(Math.PI*ss(0, 0.80, u)); P.effort = crouch; P.s = s; P.u = u;
    return P;
  }
  // From a pose to joints. Everything a drawing needs, on the page.
  // Turned about his own upright axis: P.yh, P.yc, P.yp (head, chest, hips; radians). 0 = his back to us, PI = facing us, growing = his face comes round by the right of the picture. Hands and feet are always given as seen.
  function spin(a, d, t){ var c = Math.cos(t), s = Math.sin(t); return [a*c-d*s, a*s+d*c]; }            // a: to his right, d: out of his back -> across the picture, towards us
  function solve(P){
    var J = { hip:[], knee:[], ankle:[], shoulder:[], elbow:[], wrist:[], hand:[], toe:[], az:[], lz:[], want:[], most:[], over:0 }, C = [P.cx, P.cy], H = [P.x, P.y];
    [-1, 1].forEach(function(sd, i){
      var yp = P.yp||0, yc = P.yc||0, hp = rot([P.x+sd*41, P.y-4], H, P.hipTilt*D), hq = spin(hp[0]-P.x, 0, yp), hz = P.z+hq[1], sp = sd*Math.cos(yp), sc = sd*Math.cos(yc), f0 = P.foot[i], rise = clamp((f0[1]-hp[1])/205, 0, 1), stand = sd*mix(-6, 16, rise)*D, air = P.footFree[i]; hp = [P.x+hq[0], hp[1]];
      var ball = [f0[0]+sd*60, f0[1]+34], an = rot(f0, ball, stand*(1-air)), ft = [an[0], an[1], f0[2]], z = hz-f0[2], reach = Math.hypot(an[0]-hp[0], an[1]-hp[1]), most = Math.sqrt(Math.pow((THIGH+SHIN)*0.975, 2)-z*z), from = most*0.93; J.want.push(an); J.most.push(most);
      if(reach>from){ var near = from+(most-from)*(1-Math.exp((from-reach)/(most-from))); ft[0] = hp[0]+(an[0]-hp[0])*near/reach; ft[1] = hp[1]+(an[1]-hp[1])*near/reach; }      // a leg nears straight slowly and never snaps
      J.toe.push(yp ? stand*(1-air)+sp*(16+30*air)*D*air : stand+sd*30*D*air);      // a standing shoe turns on its toe; one in the air hangs
      var pq = spin(sd*(yp ? 1-0.75*(1-(P.out==null ? 1 : P.out)) : 1), yp ? mix(-0.9, 0.38, P.out==null ? 1 : P.out) : 0.38, yp), pole = [pq[0], mix(-0.55, 0.05, rise), pq[1]], k = limb3([hp[0], hp[1], hz], ft, THIGH, SHIN, pole), tuck = 1-ss(35, 112, Math.hypot(ft[0]-hp[0], ft[1]-hp[1], ft[2]-hz)); // a foot that passes close to the hip: the knee stays up and out to the side instead of whipping round
      if(!yp && tuck) [sd*82, -38, 32].forEach(function(v, q){ k.j[q] = mix(k.j[q], ([hp[0], hp[1], hz][q]+ft[q])/2+v, tuck); }); J.hip.push(hp); J.knee.push(k.j); J.ankle.push(ft); J.over = Math.max(J.over, k.over);
      var hd = P.hand[i], sh0 = rot([P.cx+sd*92, P.cy+2], C, P.chestTilt*D), high = clamp((sh0[1]-hd[1]-60)/180, 0, 1.15), so = spin(sh0[0]-P.cx-sd*6*high, -12, yc), sh = [P.cx+(yc ? so[0] : sh0[0]-P.cx-sd*6*high), sh0[1]-34*high*high, yc ? 58+so[1] : 46];   // an arm that goes up takes its shoulder with it
      var above = Math.max(30, sh[1]-hd[1]), tilt = yc ? clamp(Math.atan2(hd[0]-sh[0], above)*0.55, sc>0 ? -0.2 : -0.62, sc>0 ? 0.62 : 0.2)*mix(1, 1.5, 1-Math.abs(sc))+sc*0.18*P.handFree[i] : sd*clamp(Math.atan2(sd*(hd[0]-sh[0]), above)*0.55, -0.2, 0.62)+sd*0.18*P.handFree[i], w = rot([hd[0], hd[1]+46], hd, tilt);
      var fold = 1-ss(25, 230, Math.hypot(w[0]-sh[0], w[1]-sh[1]));      // a hand that passes close to the shoulder: the elbow stays out to the side instead of flipping over
      var e = limb3(sh, [w[0], w[1], hd[2]+6], UPPER, FORE, [spin(sd*0.75, 0.55, yc)[0], 0.9, spin(sd*0.75, 0.55, yc)[1]]); if(!yc && fold) [sd*82, 72, 34].forEach(function(v, q){ e.j[q] = mix(e.j[q], (sh[q]+(q<2 ? w[q] : hd[2]+6))/2+v, fold); }); J.shoulder.push(sh); J.elbow.push(e.j); J.wrist.push(w); J.hand.push([hd[0], hd[1], tilt]); J.over = Math.max(J.over, e.over); J.az.push((sh[2]+e.j[2]+hd[2])/3); J.lz.push((hz+k.j[2]+ft[2])/3);
    });
    return J;
  }
  window.CLIMB = { STYLE:STYLE, fit:fit, settle:function(P){ return free(fit(P)); }, pose:pose, solve:solve, spin:spin, foothold:foothold, handhold:handhold, side:side, mix:mix, clamp:clamp, ss:ss, rot:rot, RUNG:RUNG, FOOT:FOOT, HAND:HAND, STAND:STAND, ABOVE:STAND+465-RUNG, track:track, D:D };
})();

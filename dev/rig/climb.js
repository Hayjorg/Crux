/* Bending climber on the wall (test, dev only). One painting from behind (climb-hang-two), cut by cut_back.py.

   The whole climb is one function of `s`, "how many hand moves up the wall he is" (2.35 = a third of the way into the
   third move). pose(s) is smooth in s, forwards and backwards, so he can be dragged, stopped or reversed anywhere and
   there is never a pose to switch to. Hands and feet that hold the wall are fixed to their holds in wall coordinates;
   the body moves between them and the elbows and knees are worked out from that.

   One move, u = 0..1 (the left hand reaches on even moves, the right on odd; the opposite foot steps up first):
     0 - .24   that foot lands on its new, higher hold, knee out to the side; the hips sink a touch
     .24 - .70 he drives up off it, over that foot; the old foot peels off behind
     .37 - .60 the free hand snaps up to the next hold, arriving just before the body stops rising
     .70 - 1   he settles onto straight arms */
function CruxClimb(canvas, parts, images){
  "use strict";
  var m = CruxMesh(canvas, parts, images), clamp = m.clamp, mix = m.mix, ss = m.ss, rot = m.rot, track = m.track, PI = Math.PI, D = PI/180, PT = parts.parts;
  var RISE = 112;                                   // px the body climbs per move, on the 640x960 painting
  var S = [424, 392], HIP = [366, 592], CX = 320, HANDX = 176, FOOTX = 84, REST = 512;     // REST: the hips' x-axis row used as the body's origin
  var UP = track([[0, 0], [0.20, -0.045], [0.64, 0.97], [0.76, 1.03], [1, 1]]);            // how far through the rise
  var GRAB = track([[0.37, 0], [0.56, 0.985], [0.62, 1]]), F0 = 0.30, F1 = 1.23;           // foot leaves in one move, lands in the next
  var STEP = track([[0, 0], [0.42, 0.40], [0.80, 1.035], [1, 1]]);
  function hash(n){ var x = Math.sin(n*127.1+31.7)*43758.5453; return x-Math.floor(x); }
  // wall coordinates: x from the middle of the wall, y up (px) from where the hips start
  function handHold(side, n){ return { x:side*(HANDX + (hash(n*2+(side>0?1:0))-0.5)*30), y:n*2*RISE + (side<0 ? 0 : -RISE) + 432 + (hash(n+77)-0.5)*10 }; }
  function footHold(side, n){ return { x:side*(FOOTX + (hash(n*3+(side>0?9:4))-0.5)*22), y:n*2*RISE + (side>0 ? 0 : -RISE) - 310 + (hash(n+177)-0.5)*8 }; }
  function wave(s, at, sharp){ var a = PI*(s-at); return Math.cos(a) + (sharp||0)*Math.cos(3*a); }    // swaps sign every move, so left and right mirror
  function hand(side, s){ // left lands hold n at s = 2n-1+.6 -> even moves; right on odd moves
    var t = side<0 ? s : s-1, k = Math.floor(t/2), u = t-2*k, a = handHold(side, side<0 ? k : k+1), b = handHold(side, side<0 ? k+1 : k+2), e = GRAB(u), arc = Math.sin(PI*e);
    return { x:mix(a.x, b.x, e)+side*16*arc, y:mix(a.y, b.y, e), free:u<1 ? arc : 0 };
  }
  function foot(side, s){ // the right foot steps up on even moves; it leaves its hold late in the odd move before
    var t = (side>0 ? s : s-1)+1, k = Math.floor((t-F0)/2), v = t-2*k, n = side>0 ? k : k+1, a = footHold(side, n), b = footHold(side, n+1), w = clamp((v-F0)/(F1-F0), 0, 1), e = STEP(w), arc = Math.sin(PI*w);
    return { x:mix(a.x, b.x, e)+side*20*arc*arc, y:mix(a.y, b.y, e), free:w>0 && w<1 ? arc : 0 };
  }
  function pose(s){
    var k = Math.floor(s), u = s-k, P = { s:s, y:(k+UP(u))*RISE };
    P.x = 17*wave(s, 0.60, -0.06); P.roll = 7.5*wave(s, 0.60, 0.05); P.hips = -6*wave(s, 0.30);         // over the standing foot, reaching shoulder high, hips counter-turn
    P.yaw = -0.55*wave(s, 0.42); P.nod = 0.42*Math.cos(2*PI*(s-0.04)); P.headRoll = 3.2*wave(s, 0.50);  // eyes to the foot hold, then up to the next hand hold
    P.hand = [hand(-1, s), hand(1, s)]; P.foot = [foot(-1, s), foot(1, s)];
    return P;
  }

  // ---------------------------------------------------------------- springs and breath on top of pose(s)
  var s = 0, want = 0, sv = 0, auto = 0, time = 0, P = pose(0), bag = m.spring(1.7, 0.2), headLag = m.spring(2.4, 0.5), tired = 0, last = { x:P.x, y:P.y, vx:0, vy:0 }, ax = 0, L = {};
  function tick(dt){
    time += dt;
    if(auto) want += auto*dt; 
    sv += ((want-s)*110 - 21*sv)*dt; s += sv*dt;            // follows the finger like a weight on a stiff spring
    P = pose(s);
    var vx = (P.x-last.x)/dt, vy = (P.y-last.y)/dt; ax = (vx-last.vx)/dt; last = { x:P.x, y:P.y, vx:vx, vy:vy };
    P.bag = m.pull(bag, clamp(-P.roll*0.9 - vx*0.05 + vy*0.018, -16, 16), dt);
    P.lag = m.pull(headLag, clamp(-vy*0.022, -11, 11), dt);
    var b = time % 3.6; P.breath = b<1.4 ? 0.5-0.5*Math.cos(PI*b/1.4) : b<3.2 ? 0.5+0.5*Math.cos(PI*(b-1.4)/1.8) : 0;
  }
  // ---------------------------------------------------------------- painting px -> view px (y down, hips' height P.y)
  var cam = 0;
  function wall(h){ return [CX+h.x, 592 - (h.y-cam)]; }
  function body(x, y){
    var w = ss(600, 400, y), chest = ss(600, 520, y)*ss(350, 420, y), lift = [L.liftL||0, L.liftR||0];
    x = CX + (x-CX)*(1+P.breath*0.018*chest); y -= P.breath*2.6*w;
    y -= lift[0]*ss(330, 240, x)*ss(500, 400, y) + lift[1]*ss(310, 400, x)*ss(500, 400, y);
    var a = mix(P.hips, P.roll, w)*D, q = rot(x, y, CX, 560, a);
    return [q[0]+P.x, q[1]-(P.y-cam)];
  }
  function ik(a, b, A, B, bendSide, flat, out){ // elbow or knee; `flat` < 1 when the joint points partly at the wall
    var dx = b[0]-a[0], dy = b[1]-a[1], d = Math.hypot(dx, dy), st = d>(A+B)*0.995 ? d/((A+B)*0.995) : 1; A *= st; B *= st;
    var along = clamp((A*A+d*d-B*B)/(2*d), -A, A), off = Math.sqrt(Math.max(0, A*A-along*along))*flat*bendSide, nx = -dy/d, ny = dx/d;
    // hip and foot close together: the line between them says little, so the knee is simply sent outwards
    if(out){ var w = ss(160, 50, d), n; nx = mix(nx*bendSide, out, w); ny = mix(ny*bendSide, -0.12, w); n = Math.hypot(nx, ny) || 1; nx *= bendSide/n; ny *= bendSide/n; }
    return { j:[a[0]+dx/d*along+nx*off, a[1]+dy/d*along+ny*off], stretch:st };
  }
  function shape(name, rev){ var p = parts.half[name], n = p.length-1; return function(v){ v = clamp(rev ? 1-v : v, 0, 1)*n; var i = Math.min(n-1, Math.floor(v)); return mix(p[i], p[i+1], v-i); }; }
  var prof = {}; ["armL", "armR", "legL", "legR"].forEach(function(n){ prof[n] = shape(n, n[0]==="a"); });
  function draw(view, camera){
    cam = camera==null ? P.y : camera; m.begin(view);
    var sides = [-1, 1], arms = [], legs = [], worst = 1;
    L.liftL = L.liftR = 0;
    sides.forEach(function(sd, i){
      var h = wall(P.hand[i]), S0 = body(CX+sd*(S[0]-CX), S[1]), up = ss(40, 290, S0[1]-h[1]); L[i ? "liftR" : "liftL"] = -12+17*up;       // a low hand lets the shoulder drop
      var sh = body(CX+sd*(S[0]-CX), S[1]), lean = Math.atan2(h[0]-sh[0], sh[1]-h[1]), tilt = lean*0.55 + (P.hand[i].free ? sd*0.10*P.hand[i].free : 0);
      var wr = rot(h[0], h[1]+50, h[0], h[1], tilt), k = ik(sh, wr, 146, 142, -sd*-1, 0.80);
      arms.push({ sh:sh, h:h, wr:wr, el:k.j, tilt:tilt }); worst = Math.max(worst, k.stretch);
      var f = wall(P.foot[i]), hp = body(CX+sd*(HIP[0]-CX), HIP[1]);
      var high = ss(270, 170, f[1]-hp[1]), ft = sd*(-4 - 20*high)*D, an = rot(f[0]-sd*3, f[1]-96, f[0], f[1], ft), q = ik(hp, an, 104, 103, -sd, 0.90, sd);
      legs.push({ hp:hp, an:an, kn:q.j, ft:ft, f:f }); worst = Math.max(worst, q.stretch);
    });
    L.stretch = worst;
    sides.forEach(function(sd, i){
      var n = i ? "R" : "L", a = arms[i], X = function(x){ return sd>0 ? x : 640-x; };
      m.limb("arm"+n, m.ribbon(a.sh, a.el, a.wr, prof["arm"+n], 46, 0), 1, 0);
      m.part("hand"+n, function(x, y){ var q = rot(X(x), y, X(482), 50, a.tilt); return [q[0]+a.h[0]-X(482), q[1]+a.h[1]-50]; });
      var ang = Math.atan2(a.el[1]-a.sh[1], a.el[0]-a.sh[0]), dx = Math.cos(ang), dy = Math.sin(ang), b = PT["sleeve"+n];
      m.part("sleeve"+n, function(x, y){ var u = ((x-b.x)/b.w*2-1)*sd, v = (y-b.y)/b.h, al = mix(-22, 57, v)+4*(1-u*u)*v, w = u*mix(29, 30.5, v)*Math.sqrt(1-Math.pow(1-clamp(v*1.9+0.1, 0, 1), 2)); return [a.sh[0]+dx*al-dy*w, a.sh[1]+dy*al+dx*w]; });
    });
    sides.forEach(function(sd, i){
      var n = i ? "R" : "L", g = legs[i], X = function(x){ return sd>0 ? x : 640-x; };
      m.limb("leg"+n, m.ribbon(g.hp, g.kn, [g.an[0]+Math.sin(g.ft)*-8, g.an[1]+8], prof["leg"+n], 42, 4), 0, 1);
      m.part("shoe"+n, function(x, y){ var q = rot(X(x), y, X(372), 890, g.ft); return [q[0]+g.f[0]-X(372), q[1]+g.f[1]-890]; });
      var turn = Math.atan2(g.kn[1]-g.hp[1], g.kn[0]-g.hp[0])-PI/2; if(turn < -PI) turn += 2*PI; var open = clamp(Math.abs(turn)/1.6, 0, 1);
      m.part("short"+n, function(x, y){ var px = X(x)-X(HIP[0]), py = y-HIP[1], k = ss(-10, 34, py), q = rot(px*mix(1, 0.86, open*k), py*(1-0.10*open), 0, 0, turn*mix(0.55, 1, k)); return [q[0]+g.hp[0], q[1]+g.hp[1]]; });
    });
    m.part("body", body);
    var pin = body(402, 540);
    m.part("bag", function(x, y){ var q = rot(x, y, 402, 524, (P.bag+P.hips*0.6)*D); return [q[0]+pin[0]-402, q[1]+pin[1]-540]; });
    m.part("head", function(x, y){
      var u = (x-CX)/156, v = (y-242)/124, dome = Math.sqrt(Math.max(0, 1-Math.min(1, (u*u+v*v)*0.94))); x += P.yaw*30*dome; y += P.nod*20*dome;
      var q = rot(x, y, CX, 372, (P.roll*0.35+P.headRoll)*D), c = body(CX, 372); return [q[0]+c[0]-CX, q[1]+c[1]-372-P.lag*0.5-5];
    });
  }
  var left = 0, H = 1/240; tick(1e-4);
  return { RISE:RISE, step:function(dt){ left += Math.min(dt, 0.1); while(left>=H){ tick(H); left -= H; } }, draw:draw,
    climb:function(v){ if(auto && !v) want = Math.ceil(want-0.3); auto = v; }, move:function(d){ auto = 0; want += d; }, settle:function(){ want = Math.round(want); }, set:function(v){ s = want = v; sv = 0; P = pose(v); last = { x:P.x, y:P.y, vx:0, vy:0 }; },
    pose:pose, holds:{ hand:handHold, foot:footHold }, state:function(){ return { s:s, y:P.y, auto:auto, stretch:L.stretch, pose:P, speed:sv }; } };
}

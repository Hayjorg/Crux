/* Bending climber on the wall (test, dev only). One painting from behind (climb-hang-two) plus one shoe, cut by cut_back.py.

   The whole climb is one function of `s`, "how many hand moves up the wall he is" (2.35 = a third of the way into the
   third move). pose(s) is smooth in s, forwards and backwards, so he can be dragged, stopped or reversed anywhere and
   there is never a pose to switch to. Hands and feet that hold the wall are fixed to their holds in wall coordinates;
   the body moves between them and the elbows and knees are worked out from that.

   One move, u = 0..1, the way people climb a ladder of holds (left hand on even moves, right on odd):
     at rest   he hangs off long arms, stands on one nearly straight leg, the other foot already up on its next hold, knee out
     0 - .45   the hips slide across until they are over the high foot; only then does that leg push; the old foot peels off
     .16 - .56 the leg stands up; the free leg hangs out to the side as a counterweight
     .30 - .56 the opposite hand goes at the top of the push and gets there just before the body starts to sink
     .56 - 1   he sinks onto straight arms, and the free foot steps up to its next hold */
function CruxClimb(canvas, parts, images){
  "use strict";
  var m = CruxMesh(canvas, parts, images), clamp = m.clamp, mix = m.mix, ss = m.ss, rot = m.rot, track = m.track, PI = Math.PI, D = PI/180, PT = parts.parts;
  var RISE = 84;                                    // px the body climbs per move, on the 640x960 painting
  var S = [424, 392], HIP = [360, 592], CX = 320, HANDX = 192, FOOTX = 136, HAND0 = 449, FOOT0 = -334;
  var BALL = [535, 590], ANKLE = [483, 556];        // on the shoe's own painting: what stands on the hold, and where the shin goes in
  var UP = track([[0, 0], [0.18, -0.09], [0.53, 1.12], [0.80, 0.97], [1, 1]]);            // how far through the rise
  var OVER = track([[0, 1], [0.08, 1.05], [0.44, -1.02], [0.60, -1.14], [1, -1]]);         // hips: from over the old foot to over the new one
  var LEAN = track([[0, -0.5], [0.20, -0.6], [0.55, 1.15], [1, 0.5]]);                     // chest: towards the hand that reaches
  var DROP = track([[0, 1], [0.24, 0.5], [0.52, 1.15], [0.95, -1], [1, -1]]);              // pelvis: the free leg's side hangs, then lifts with the step
  var GRAB = track([[0.30, 0], [0.49, 0.97], [0.56, 1]]), F0 = 0.12, F1 = 0.93;            // the hand's trip; the foot's trip
  var STEP = track([[0, 0], [0.45, 0.22], [0.84, 1.03], [1, 1]]);
  function hash(n){ var x = Math.sin(n*127.1+31.7)*43758.5453; return x-Math.floor(x); }
  // wall coordinates: x from the middle of the wall, y up (px) from where the hips start
  function handHold(side, n){ return { x:side*(HANDX + (hash(n*2+(side>0?1:0))-0.5)*26), y:n*2*RISE + (side<0 ? 0 : -RISE) + HAND0 + (hash(n+77)-0.5)*8 }; }
  function footHold(side, n){ return { x:side*(FOOTX + (hash(n*3+(side>0?9:4))-0.5)*16), y:n*2*RISE + (side>0 ? 0 : -RISE) + FOOT0 + (hash(n+177)-0.5)*6 }; }
  function hand(side, s){ // left lands on even moves, right on odd
    var t = side<0 ? s : s-1, k = Math.floor(t/2), u = t-2*k, a = handHold(side, side<0 ? k : k+1), b = handHold(side, side<0 ? k+1 : k+2), e = GRAB(u), arc = Math.sin(PI*e);
    return { x:mix(a.x, b.x, e)+side*14*arc, y:mix(a.y, b.y, e)+10*Math.sin(PI*e*e), free:u<1 ? arc : 0 };
  }
  function foot(side, s){ // the right foot steps on odd moves, the left on even
    var t = (side>0 ? s : s-1)+1, k = Math.floor((t-F0)/2), v = t-2*k, n = side>0 ? k : k+1, a = footHold(side, n), b = footHold(side, n+1), w = clamp((v-F0)/(F1-F0), 0, 1), e = STEP(w), arc = Math.sin(PI*w);
    return { x:mix(a.x, b.x, e)+side*22*arc*arc, y:mix(a.y, b.y, e), free:w>0 && w<1 ? ss(0, 0.22, w)*ss(1, 0.80, w) : 0 };
  }
  function pose(s){
    var k = Math.floor(s), u = s-k, sg = (k % 2+2) % 2 ? 1 : -1, P = { s:s, y:(k+UP(u))*RISE };     // sg: the side that reaches
    P.x = 46*sg*OVER(u); P.lean = 40*sg*LEAN(u); P.roll = -8.5*sg*LEAN(u); P.hips = 4.5*sg*DROP(u);
    P.yaw = 0.55*sg*LEAN(u); P.nod = 0.35*Math.cos(2*PI*(s-0.90)); P.headRoll = 2.5*sg*LEAN(u);     // eyes to the foot hold, then up to the next hand hold
    P.hand = [hand(-1, s), hand(1, s)]; P.foot = [foot(-1, s), foot(1, s)];
    return P;
  }

  // ---------------------------------------------------------------- springs and breath on top of pose(s)
  var s = 0, want = 0, sv = 0, auto = 0, stop = null, time = 0, P = pose(0), bag = m.spring(1.7, 0.2), headLag = m.spring(2.4, 0.5), tired = 0, last = { x:P.x, y:P.y, vx:0, vy:0 }, ax = 0, L = {};
  function tick(dt){
    time += dt;
    if(auto){ want += auto*dt; if(stop!==null && want>=stop){ want = stop; auto = 0; stop = null; } }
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
    var q = rot(x, y, CX, 585, P.hips*D*(1-w)); q = rot(q[0], q[1], CX, 400, P.roll*D*w);
    return [q[0]+P.x+P.lean*ss(600, 385, y), q[1]-(P.y-cam)];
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
      var f = wall(P.foot[i]), hp = body(CX+sd*(HIP[0]-CX), HIP[1]), fr = P.foot[i].free;
      var ft = sd*D*mix(mix(4, 20, ss(130, 230, f[1]-hp[1])), 40, fr), ax = f[0]+sd*(ANKLE[0]-BALL[0]), an = rot(ax, f[1]+ANKLE[1]-BALL[1], f[0], f[1], ft);
      var dx = an[0]-hp[0], dy = an[1]-hp[1], d = Math.hypot(dx, dy), lim = d>186 ? 186+17*(1-Math.exp((186-d)/17)) : d, g = mix(1, lim/d, fr);   // a leg off the wall trails, it never stretches
      an = [hp[0]+dx*g, hp[1]+dy*g];
      var q = ik(hp, an, 104, 103, -sd, 0.94, sd); legs.push({ hp:hp, an:an, kn:q.j, ft:ft }); worst = Math.max(worst, q.stretch);
    });
    L.stretch = worst;
    sides.forEach(function(sd, i){
      var n = i ? "R" : "L", a = arms[i], X = function(x){ return sd>0 ? x : 640-x; };
      m.limb("arm"+n, m.ribbon(a.sh, a.el, a.wr, prof["arm"+n], 30, 3), 1, 0);
      m.part("hand"+n, function(x, y){ var q = rot(X(x), y, X(482), 50, a.tilt); return [q[0]+a.h[0]-X(482), q[1]+a.h[1]-50]; });
      var ang = Math.atan2(a.el[1]-a.sh[1], a.el[0]-a.sh[0]), dx = Math.cos(ang), dy = Math.sin(ang), b = PT["sleeve"+n];
      m.part("sleeve"+n, function(x, y){ var u = ((x-b.x)/b.w*2-1)*sd, v = (y-b.y)/b.h, al = mix(-30, 57, v)+4*(1-u*u)*v, w = u*mix(39, 30.5, ss(0.1, 0.9, v))*Math.sqrt(1-Math.pow(1-clamp(v*1.9+0.1, 0, 1), 2)); return [a.sh[0]+dx*al-dy*w, a.sh[1]+dy*al+dx*w]; });
    });
    sides.forEach(function(sd, i){
      var n = i ? "R" : "L", g = legs[i], X = function(x){ return sd>0 ? x : 640-x; };
      var sl = Math.hypot(g.an[0]-g.kn[0], g.an[1]-g.kn[1]) || 1;      // the shin carries on into the shoe
      m.limb("leg"+n, m.ribbon(g.hp, g.kn, [g.an[0]+(g.an[0]-g.kn[0])/sl*13, g.an[1]+(g.an[1]-g.kn[1])/sl*13], prof["leg"+n], 34, 5), 0, 1);
      m.part("shoe"+n, function(x, y){ var q = rot(X(x), y, X(ANKLE[0]), ANKLE[1], g.ft); return [q[0]+g.an[0]-X(ANKLE[0]), q[1]+g.an[1]-ANKLE[1]]; });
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
    climb:function(v){ stop = null; if(v) auto = v; else if(auto) stop = Math.ceil(want-0.08); }, move:function(d){ auto = 0; stop = null; want += d; }, settle:function(){ want = Math.round(want); }, set:function(v){ s = want = v; sv = 0; P = pose(v); last = { x:P.x, y:P.y, vx:0, vy:0 }; },
    pose:pose, holds:{ hand:handHold, foot:footHold }, state:function(){ return { s:s, y:P.y, auto:auto, stretch:L.stretch, pose:P, speed:sv }; } };
}

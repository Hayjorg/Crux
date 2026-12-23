/* Bending climber (test, dev only). One painting (idle-01), cut into parts by cut.py, moved by bones and drawn
   as bending meshes with WebGL2. No library, no frames to swap. Needs mesh.js. All coordinates are px on the 640x960 canvas.

   var c = CruxRig(canvas, partsJson, {name: Image});   c.step(seconds); c.draw();   c.pump();  c.state()

   How a pose is made: update() works out a flat pose `P` (hip height, elbow angle, lid height ...) from
   breathing + the running move + springs. draw() turns `P` into meshes. Nothing ever cuts from one pose to another,
   because there is only one pose and every number in it moves continuously. */
function CruxRig(canvas, parts, images){
  "use strict";
  var m = CruxMesh(canvas, parts, images), clamp = m.clamp, mix = m.mix, ss = m.ss, rot = m.rot, track = m.track, spring = m.spring, pull = m.pull, ribbon = m.ribbon, send = m.send, part = m.part, limb = m.limb;
  var PI = Math.PI, W = parts.size[0], H = parts.size[1], PT = parts.parts;

  // ---------------------------------------------------------------- the move: a jumping fist pump
  // hip: px the hips are below standing height (+ is down). The three phases share position AND speed where they meet:
  // a crouch, a push that leaves the floor at V px/s, a ballistic hop, then a landing the knees soak up like a spring.
  var T_PUSH = 0.50, T_OFF = 0.66, V = 560, G = 2700, T_LAND = T_OFF + 2*V/G, T_END = 2.35, HIP_OFF = -7, HIP_LOW = 54;
  var crouch = track([[0, 0], [0.34, HIP_LOW*0.93], [T_PUSH, HIP_LOW]]);
  function moveHip(t){
    if(t<=0) return 0;
    if(t<T_PUSH) return crouch(t);
    if(t<T_OFF){ // Hermite: from still at the bottom to full speed as the shoes leave
      var h = T_OFF-T_PUSH, u = (t-T_PUSH)/h, u2 = u*u, u3 = u2*u;
      return (2*u3-3*u2+1)*HIP_LOW + (3*u2-2*u3)*HIP_OFF + (u3-u2)*h*-V;
    }
    if(t<T_LAND){ var s = t-T_OFF; return HIP_OFF - V*s + 0.5*G*s*s; }
    var q = t-T_LAND, w = 8.6, z = 0.66, wd = w*Math.sqrt(1-z*z), e = Math.exp(-z*w*q);
    return e*(HIP_OFF*Math.cos(wd*q) + (V + z*w*HIP_OFF)/wd*Math.sin(wd*q));
  }
  function moveAir(t){ // px the shoes are off the floor
    if(t<=T_OFF || t>=T_LAND) return 0;
    var s = t-T_OFF, up = V*s - 0.5*G*s*s, k = (t-T_OFF)/(T_LAND-T_OFF);
    return up + 13*Math.pow(Math.sin(PI*k), 2);           // knees tuck a little at the top
  }
  var M = {
    upA:  track([[0, 0], [0.40, 20], [T_PUSH, 24], [0.60, -20], [0.72, -112], [0.80, -121], [1.12, -117], [1.42, -96], [1.72, -28], [1.98, 0]]),   // upper arm turn, deg
    upL:  track([[0, 0], [0.42, -4], [0.60, 6], [0.74, 20], [1.15, 18], [1.60, 4], [1.98, 0]]),                          // upper arm length
    foA:  track([[0, 0], [0.42, 16], [T_PUSH, 18], [0.62, 34], [0.74, 57], [0.82, 60], [1.12, 57], [1.40, 55], [1.56, 48], [1.78, 16], [2.02, 0]]),     // forearm turn, deg
    foL:  track([[0, 0], [0.42, 8], [0.60, 44], [0.74, 84], [1.12, 80], [1.42, 52], [1.74, 14], [2.02, 0]]),
    fist: track([[0, 0], [0.42, -10], [0.62, 14], [0.76, 44], [1.12, 42], [1.50, 16], [1.98, 0]]),
    armL: track([[0, 0], [0.40, 9], [T_PUSH, 10], [0.70, -13], [0.95, -9], [1.16, 7], [1.55, -2], [1.98, 0]]),
    elbL: track([[0, 0], [0.42, -10], [0.70, 13], [0.95, 9], [1.20, -7], [1.60, 2], [1.98, 0]]),
    lean: track([[0, 0], [0.40, 5.5], [T_PUSH, 6], [0.72, -6.5], [0.98, -4], [1.24, 3.5], [1.62, 0.6], [2.0, 0]]),       // + leans to the right of the screen
    slide:track([[0, 0], [0.40, -5], [T_PUSH, -5], [0.74, 4], [1.05, 3], [1.35, -1], [1.9, 0]]),
    shR:  track([[0, 0], [0.42, -4], [0.72, 19], [1.12, 16], [1.60, 3], [1.98, 0]]),
    yaw:  track([[0, 0], [0.40, 0.34], [T_PUSH, 0.36], [0.74, -0.30], [1.10, -0.22], [1.60, 0.10], [2.1, 0]]),
    pitch:track([[0, 0], [0.40, 0.55], [T_PUSH, 0.6], [0.74, -0.62], [1.02, -0.4], [1.26, 0.3], [1.7, 0]]),
    lid:  track([[0, 0], [0.30, 0.30], [T_PUSH, 0.42], [0.60, 0.2], [0.72, 0]]),                                         // determined squint on the way down
    happy:track([[0.56, 0], [0.74, 1], [1.50, 1], [1.78, 0]]),
    mouth:track([[0.54, 0], [0.74, 1], [1.10, 0.92], [1.42, 0.7], [1.72, 0]]),
    toe:  track([[0.50, 0], [T_OFF, 1], [0.86, 0.75], [T_LAND-0.02, 0.32], [T_LAND+0.09, 0]])                             // toes point down in the air
  };

  // ---------------------------------------------------------------- time
  var time = 0, move = -1, P = {}, rnd = 7;
  var sHead = spring(2.6, 0.42), sHeadY = spring(3.4, 0.45), sBag = spring(1.9, 0.22), sHem = spring(3.0, 0.32), sYaw = spring(1.15, 0.95), sPitch = spring(1.1, 0.95), sSway = spring(0.42, 1);
  var look = { x:0, y:0, next:2.4 }, sway = { x:0, next:4 }, blink = { at:1.7, t:-1 }, last = { hip:0, vx:0, x:0 };
  function rand(){ rnd = (rnd*16807) % 2147483647; return rnd/2147483647; }
  // breath 0..1: in over 1.5 s, out over 1.9 s, a short rest. A sine-shaped fill, not a clock-like loop.
  function breathAt(t){ t = t % 3.9; return t<1.5 ? 0.5-0.5*Math.cos(PI*t/1.5) : t<3.5 ? 0.5+0.5*Math.cos(PI*Math.pow((t-1.5)/2, 0.86)) : 0; }
  function tick(dt){
    time += dt;
    if(move>=0){ move += dt; if(move>=T_END) move = -1; }
    var t = move<0 ? 0 : move, busy = move>=0 && move<1.9;
    if(time>look.next){ // glance somewhere, or back at you
      look.x = look.x ? 0 : (rand()*2-1)*0.5; look.y = look.x ? (rand()*2-1)*0.22 : 0; look.next = time + 1.8 + rand()*2.6;
      if(rand()<0.6 && blink.t<0 && !busy) blink.t = 0;       // people blink when they look away
    }
    if(time>sway.next){ sway.x = (rand()*2-1); sway.next = time + 3 + rand()*3; }
    if(time>blink.at && !busy){ if(blink.t<0) blink.t = 0; blink.at = time + 2.6 + rand()*3.2; }
    if(blink.t>=0){ blink.t += dt; if(blink.t>0.30) blink.t = -1; }
    var b = breathAt(time), b2 = breathAt(time+3.9-0.16), calm = 1;
    var hip = moveHip(t), x = M.slide(t) + pull(sSway, busy ? 0 : sway.x*4, dt);
    var vh = (hip-last.hip)/dt, vx = (x-last.x)/dt, ax = (vx-last.vx)/dt; last.hip = hip; last.x = x; last.vx = vx;
    var lean = M.lean(t) - sSway.x*0.25;
    P = { t:t, hip:hip, x:x, lean:lean, breath:b*calm, breathHead:b2, air:moveAir(t), toe:M.toe(t),
      headA: pull(sHead, lean*0.35 + sSway.x*0.35, dt)*1, headY: pull(sHeadY, clamp(-vh*0.020, -13, 13), dt),
      bag: pull(sBag, -lean*1.1 - sSway.v*0.10 + clamp(vh*0.022, -13, 13), dt), hem: pull(sHem, clamp(-vh*0.012, -7, 7), dt),
      yaw: pull(sYaw, busy ? 0 : look.x, dt) + M.yaw(t), pitch: pull(sPitch, busy ? 0 : look.y, dt) + M.pitch(t),
      upA:M.upA(t), upL:M.upL(t), foA:M.foA(t), foL:M.foL(t), fist:M.fist(t), armL:M.armL(t), elbL:M.elbL(t), shR:M.shR(t),
      lid:Math.max(M.lid(t), blink.t<0 ? 0 : (blink.t<0.10 ? ss(0, 0.10, blink.t) : 1-ss(0.13, 0.30, blink.t))), happy:M.happy(t), mouth:M.mouth(t) };
  }

  // ---------------------------------------------------------------- bones -> places
  var CX = 345, PELVIS = 640, D = PI/180;
  function body(x, y){ // a point of the torso, wherever the hips, spine, breath and shoulders put it
    var w = ss(645, 480, y), chest = ss(622, 560, y)*(1-0.5*ss(505, 470, y)), sq = clamp(P.hip, -10, 60);
    x = CX + (x-CX)*(1 + P.breath*0.022*chest + sq*0.0009*w);
    y -= P.breath*3.4*w - sq*0.10*w;
    y -= P.shR*ss(348, 408, x)*ss(560, 490, y);                                       // right shoulder lifts with the arm
    var q = rot(x, y, CX, PELVIS, P.lean*D*w*(0.55+0.45*w));
    return [q[0] + P.x, q[1] + P.hip];
  }
  function torsoPt(x, y, L, R){ // shorts: each leg of the shorts follows its own thigh
    var q = body(x, y), k = ss(642, 700, y);
    if(k>0){
      // cloth stretches wide above the crotch, not at the gap
      var sw = mix(26, 5, ss(684, 706, y)), side = ss(346.5-sw, 346.5+sw, x), leg = [L, R];
      var out = [0, 0];
      for(var i=0;i<2;i++){
        var g = leg[i], w = i ? side : 1-side, hx = i ? 392 : 303, r = rot(x, y, hx, 640, g.turn*(i ? 0.74 : 0.78)*k);
        var dx = r[0]-hx, dy = r[1]-640, s = 1 - g.bend*(i ? 0.30 : 0.20)*k;                       // cloth rides up as the knee bends
        out[0] += w*(hx + dx*s + P.x); out[1] += w*(640 + dy*s + P.hip + P.hem*k*0.5);
      }
      q = out;
    }
    return q;
  }
  function leg(side){
    var L = side===0, hx = L ? 303 : 385, hy = 640, ax = L ? 270 : 385, ay = 776, toeX = L ? 256 : 452, toeY = 833;
    var tr = (L ? -5 : 13)*D*P.toe, a = rot(ax, ay, toeX, toeY, tr);                   // heel up, toes down
    var ankle = [a[0] + P.x*ss(0, 30, P.air), a[1] - P.air], hip = [hx + P.x, hy + P.hip];
    var A = 73, B = 66, dx = ankle[0]-hip[0], dy = ankle[1]-hip[1], d = Math.hypot(dx, dy), max = A+B-0.6, st = 1;
    if(d>max){ st = d/max; A *= st; B *= st; }
    var c = clamp((A*A + d*d - B*B)/(2*A*d), -1, 1), base = Math.atan2(dy, dx), th = base + (L ? 1 : -1)*Math.acos(c);
    var knee = [hip[0] + Math.cos(th)*A, hip[1] + Math.sin(th)*A], kt = clamp(((knee[0]-hip[0])*dx+(knee[1]-hip[1])*dy)/(d*d), 0, 1);
    var fx = hip[0]+dx*kt, fy = hip[1]+dy*kt; knee[0] = fx+(knee[0]-fx)*0.80; knee[1] = fy+(knee[1]-fy)*0.80;   // knees point a little towards you, so they reach less far sideways
    th = Math.atan2(knee[1]-hip[1], knee[0]-hip[0]);
    var rest = leg.rest ? leg.rest[side] : 0;
    return { hip:hip, knee:knee, ankle:ankle, turn:th-rest, th:th, bend:clamp((139-d)/62, 0, 1), rot:tr, toe:[toeX, toeY], dx:P.x*ss(0, 30, P.air), dy:-P.air };
  }
  var HEADC = [268, 352], NECK = [340, 474];
  function headPt(x, y){ // a dome that can turn: the middle slides, the outline stays
    var u = (x-HEADC[0]-50)/170, v = (y-HEADC[1])/122, dome = Math.sqrt(Math.max(0, 1-Math.min(1, u*u*0.92+v*v*0.92)));
    x += P.yaw*34*dome; y += P.pitch*24*dome;
    var sq = clamp(P.headY*0.0028, -0.045, 0.045);                                     // a touch of squash and stretch
    x = NECK[0] + (x-NECK[0])*(1-sq*0.7); y = NECK[1] + (y-NECK[1])*(1+sq);
    var n = body(NECK[0], NECK[1]), r = rot(x, y, NECK[0], NECK[1], (P.headA + P.lean*0.5)*D);
    return [r[0] + n[0]-NECK[0], r[1] + n[1]-NECK[1] - P.breathHead*0.9 - Math.max(P.headY, -7)*0.55];
  }
  function armRight(){
    var s = body(403, 506), ua = (57 + P.upA + P.lean*0.6)*D, ul = 79 + P.upL, fa = (-117 + P.foA + P.lean*0.6)*D, fl = 38 + P.foL;
    var e = [s[0] + Math.cos(ua)*ul, s[1] + Math.sin(ua)*ul - P.breath*1.2], f = [e[0] + Math.cos(fa)*fl, e[1] + Math.sin(fa)*fl];
    return { s:s, e:e, f:f, ua:ua, fr:(P.fist + P.lean*0.6)*D };
  }
  function draw(view){
    view = view || [0, 0, W, H];
    m.begin(view, [P.lid*(1-P.happy), P.happy, 0]);
    var L = leg(0), R = leg(1), a = armRight();
    // floor shadow: smaller and lighter the higher he is
    var k = 1/(1+P.air*0.011), sw = 176*(0.86+0.14*k)*k+P.hip*0.3, sx = 342+P.x*0.6, sy = 834;
    send("head", new Float32Array([sx-sw, sy-24*k, 0, 0, 1, sx+sw, sy-24*k, 1, 0, 1, sx-sw, sy+24*k, 0, 1, 1, sx+sw, sy+24*k, 1, 1, 1]), new Uint16Array([0, 1, 2, 1, 3, 2]), 0.35+0.65*k, 2);
    // right arm: bare skin, then the sleeve over it (both behind the tee and the head; the fist is in front)
    var arm = ribbon(a.s, a.e, a.f, function(v){ var d = ss(-60, 0, P.upA); return mix(mix(20, 11, d), mix(25.5, 22, v), ss(mix(0.02, 0.22, d), mix(0.2, 0.5, d), v)); }, 30, 0);
    limb("arm", arm, 0.0, clamp(arm.len/190, 0.55, 1), function(v, m){ return mix(1, 0.80, ss(0.35, 0.9, clamp(P.foL/60, 0, 1)<1 ? (1-clamp(P.foL/60, 0, 1)) : 0)*ss(0.3, 0.6, v)); });
    // hanging, the sleeve lies flat on the arm; raised, it opens
    var down = ss(-60, 0, P.upA), slL = mix(44, 46, down), dir = [Math.cos(a.ua), Math.sin(a.ua)];
    part("sleeve", function(x, y){ var b = PT.sleeve, u = (x-b.x)/b.w*2-1, v = (y-b.y)/b.h, al = mix(-12, slL, v) + 3.2*(1-u*u)*v, w = (u<0 ? mix(30.5, 19, down) : mix(30.5, 24, down))*u*Math.sqrt(1-Math.pow(1-clamp(v*1.7+0.12, 0, 1), 2)); // u=-1 is the top edge when raised
      return [a.s[0]+dir[0]*al - dir[1]*w*-1*-1, a.s[1]+dir[1]*al + dir[0]*w]; });
    // legs, then shoes over the ankles
    [[L, "shinL", "shoeL"], [R, "shinR", "shoeR"]].forEach(function(l, i){
      var g = l[0], hemV = mix(0.60, 0.46, g.bend);
      var ic = i ? [377, 769] : [268, 765], iq = rot(ic[0], ic[1], g.toe[0], g.toe[1], g.rot), ix = iq[0]+g.dx, iy = iq[1]+g.dy;   // the dark inside of the shoe
      send("head", new Float32Array([ix-23, iy-12, 0, 0, 1, ix+23, iy-12, 1, 0, 1, ix-23, iy+12, 0, 1, 1, ix+23, iy+12, 1, 1, 1]), new Uint16Array([0, 1, 2, 1, 3, 2]), 1, 3);
      limb(l[1], ribbon(g.hip, g.knee, [g.ankle[0], g.ankle[1]+5], function(v){ return v<0.5 ? mix(21, 28, v*2) : mix(28, 21.5, ss(0.5, 1, v)); }, 44, 3.5), 0.02, 0.98, function(v){ return mix(0.66, 1, ss(hemV-0.05, hemV+0.13, v)); });
      part(l[2], function(x, y){ var q = rot(x, y, g.toe[0], g.toe[1], g.rot); return [q[0]+g.dx, q[1]+g.dy]; });
    });
    function T(x, y){ return torsoPt(x, y, L, R); }
    part("torso", T);
    // chalk bag hangs from the belt and swings late
    var pin = torsoPt(286, 632, L, R);
    part("bag", function(x, y){ var q = rot(x, y, 286, 628, (P.bag + P.lean*0.2)*D); return [q[0]+pin[0]-286, q[1]+pin[1]-632]; });
    // left arm, bent at the elbow with a soft weight, over its shadow
    var sh = body(280, 500);
    function AL(x, y){
      var w = ss(236, 268, x + (y-560)*0.25)*ss(505, 560, y), q = rot(x, y, 234, 574, P.elbL*D*w);
      q = rot(q[0], q[1], 280, 500, (P.armL + P.lean*0.8)*D*ss(486, 530, y + (285-x)*0.3)); return [q[0]+sh[0]-280 - P.breath*0.9*ss(500, 570, y), q[1]+sh[1]-500];
    }
    part("shadowL", function(x, y){ return AL(x, y); });
    part("armL", AL);
    part("shadowR", T, 1-ss(4, 26, Math.abs(P.upA)));
    part("head", headPt, 1, 1);
    if(P.mouth>0.004){ // the grin opens from a thin line, on the turning head
      var b = PT.mouth, mc = headPt(374, 424);
      part("mouth", function(x, y){ var u = x-(b.x+b.w/2), v = y-(b.y+16), q = rot(u*mix(0.72, 0.94, P.mouth), v*P.mouth*0.94, 0, 0, 9*D); return headPt(374+q[0], 416+q[1]); }, ss(0, 0.12, P.mouth));
    }
    part("fist", function(x, y){ var q = rot(x, y, 437, 549, a.fr); return [q[0]+a.f[0]-437, q[1]+a.f[1]-549]; });
  }

  // rest angles of the thighs, so the shorts sit exactly as painted when he stands
  tick(1e-4); P.hip = 0; P.x = 0; P.air = 0; P.toe = 0; var r0 = leg(0).th, r1 = leg(1).th; leg.rest = [r0, r1];
  var left = 0, STEP = 1/240;
  return {
    step:function(dt){ left += Math.min(dt, 0.1); while(left>=STEP){ tick(STEP); left -= STEP; } },
    draw:draw, pump:function(){ if(move<0) move = 0; }, state:function(){ return { time:time, move:move, pose:P }; },
    LENGTH:T_END, track:track, ribbon:ribbon
  };
}

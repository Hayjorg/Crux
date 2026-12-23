/* Bending climber (test, dev only). One painting (idle-01), cut into parts by cut.py, moved by bones and drawn
   as bending meshes with WebGL2. No library, no frames to swap. All coordinates are px on the 640x960 canvas.

   var c = CruxRig(canvas, partsJson, {name: Image});   c.step(seconds); c.draw();   c.pump();  c.state()

   How a pose is made: update() works out a flat pose `P` (hip height, elbow angle, lid height ...) from
   breathing + the running move + springs. draw() turns `P` into meshes. Nothing ever cuts from one pose to another,
   because there is only one pose and every number in it moves continuously. */
function CruxRig(canvas, parts, images){
  "use strict";
  var gl = canvas.getContext("webgl2", { alpha:true, premultipliedAlpha:true, antialias:true, preserveDrawingBuffer:true });
  if(!gl) throw new Error("WebGL2 is not available");
  var PI = Math.PI, W = parts.size[0], H = parts.size[1], PT = parts.parts;

  // ---------------------------------------------------------------- small maths
  function clamp(v, a, b){ return v<a ? a : v>b ? b : v; }
  function mix(a, b, t){ return a + (b-a)*t; }
  function ss(a, b, v){ v = clamp((v-a)/(b-a), 0, 1); return v*v*(3-2*v); }
  function rot(x, y, cx, cy, a){ var c = Math.cos(a), s = Math.sin(a); x -= cx; y -= cy; return [cx + x*c - y*s, cy + x*s + y*c]; }
  // Smooth curve through keys [[t, value], ...]. Speed is continuous everywhere and it never overshoots a key.
  function track(keys){
    var n = keys.length, d = [], m = [];
    for(var i=0;i<n-1;i++) d.push((keys[i+1][1]-keys[i][1])/(keys[i+1][0]-keys[i][0]));
    for(i=0;i<n;i++){
      if(i===0 || i===n-1 || d[i-1]*d[i]<=0) m.push(0);
      else { var h0 = keys[i][0]-keys[i-1][0], h1 = keys[i+1][0]-keys[i][0], w1 = 2*h1+h0, w2 = h1+2*h0; m.push((w1+w2)/(w1/d[i-1]+w2/d[i])); }
    }
    return function(t){
      if(t<=keys[0][0]) return keys[0][1];
      if(t>=keys[n-1][0]) return keys[n-1][1];
      var k = 0; while(t>keys[k+1][0]) k++;
      var h = keys[k+1][0]-keys[k][0], u = (t-keys[k][0])/h, u2 = u*u, u3 = u2*u;
      return (2*u3-3*u2+1)*keys[k][1] + (u3-2*u2+u)*h*m[k] + (3*u2-2*u3)*keys[k+1][1] + (u3-u2)*h*m[k+1];
    };
  }
  function spring(freq, damp){ return { x:0, v:0, w:freq*2*PI, z:damp }; }
  function pull(s, target, dt){ s.v += (s.w*s.w*(target-s.x) - 2*s.z*s.w*s.v)*dt; s.x += s.v*dt; return s.x; }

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
  // A limb as one ribbon: hip -> knee -> ankle with the joint rounded off. On the inside of a bend the ribbon is never
  // wider than the bend is round, so skin can't fold over itself (the crushed look); the outside fans out in one piece
  // of texture, so it can't split. The knee also pushes out slightly, as a real one does.
  function ribbon(a, j, b, half, cut, joint){
    var la = Math.hypot(j[0]-a[0], j[1]-a[1]), lb = Math.hypot(b[0]-j[0], b[1]-j[1]);
    var ca = Math.min(cut, la*0.62), cb = Math.min(cut, lb*0.62);
    var p0 = [j[0]+(a[0]-j[0])*ca/la, j[1]+(a[1]-j[1])*ca/la], p2 = [j[0]+(b[0]-j[0])*cb/lb, j[1]+(b[1]-j[1])*cb/lb];
    var pts = [], N = 10, K = 26, i, u;
    for(i=0;i<N;i++) pts.push([mix(a[0], p0[0], i/N), mix(a[1], p0[1], i/N), 0]);
    for(i=0;i<=K;i++){ u = i/K; pts.push([(1-u)*(1-u)*p0[0]+2*u*(1-u)*j[0]+u*u*p2[0], (1-u)*(1-u)*p0[1]+2*u*(1-u)*j[1]+u*u*p2[1], Math.sin(PI*u)]); }
    for(i=1;i<=N;i++) pts.push([mix(p2[0], b[0], i/N), mix(p2[1], b[1], i/N), 0]);
    var n = pts.length, len = 0, out = { l:[], r:[], v:[], mid:[] }, lastA = 0, tx, ty, cum = [0];
    for(i=1;i<n;i++){ len += Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]); cum.push(len); }
    var turnAll = Math.atan2((j[0]-a[0])*(b[1]-j[1])-(j[1]-a[1])*(b[0]-j[0]), (j[0]-a[0])*(b[0]-j[0])+(j[1]-a[1])*(b[1]-j[1]));
    for(i=0;i<n;i++){
      var p = pts[Math.max(0, i-1)], q = pts[Math.min(n-1, i+1)], seg = Math.hypot(q[0]-p[0], q[1]-p[1]) || 1e-6; tx = (q[0]-p[0])/seg; ty = (q[1]-p[1])/seg;
      var cu = pts[i], v1x = cu[0]-p[0], v1y = cu[1]-p[1], v2x = q[0]-cu[0], v2y = q[1]-cu[1], cr = Math.atan2(v1x*v2y-v1y*v2x, v1x*v2x+v1y*v2y);
      var R = Math.abs(cr)>1e-4 && i>0 && i<n-1 ? (seg/2)/Math.abs(cr) : 1e6, h = half(cum[i]/len), hin = Math.min(h, R*0.94), hout = h + (joint||0)*pts[i][2]*Math.min(1, Math.abs(turnAll)/1.6);
      // left of travel = (ty,-tx); a positive turn curls to the right
      var hl = turnAll>0 ? hout : hin, hr = turnAll>0 ? hin : hout;
      var ang = Math.atan2(ty, tx), da = i ? Math.atan2(Math.sin(ang-lastA), Math.cos(ang-lastA)) : 0, fan = Math.max(1, Math.ceil(Math.abs(da)/0.12));
      for(var f=1;f<=fan;f++){ // a tight fold gets a fan of extra steps, so its outside stays a round cap
        var an = ang - da*(1-f/fan), c = Math.cos(an), s = Math.sin(an);
        out.l.push([cu[0]+s*hl, cu[1]-c*hl]); out.r.push([cu[0]-s*hr, cu[1]+c*hr]); out.v.push(cum[i]/len); out.mid.push(cu);
      }
      lastA = ang;
    }
    // texture position follows the skin actually on show, so paint isn't smeared round a bend
    var sum = 0, at = [0]; n = out.l.length;
    for(i=1;i<n;i++){ sum += (Math.hypot(out.l[i][0]-out.l[i-1][0], out.l[i][1]-out.l[i-1][1]) + Math.hypot(out.r[i][0]-out.r[i-1][0], out.r[i][1]-out.r[i-1][1]))/2; at.push(sum); }
    out.uv = at.map(function(s){ return s/sum; }); out.len = sum; return out;
  }

  // ---------------------------------------------------------------- drawing
  var VS = "#version 300 es\nin vec2 p; in vec2 uv; in float sh; uniform vec4 view; out vec2 t; out float s;"+
    "void main(){ t=uv; s=sh; gl_Position=vec4((p.x-view.x)/view.z*2.0-1.0, 1.0-(p.y-view.y)/view.w*2.0, 0.0, 1.0); }";
  var FS = "#version 300 es\nprecision highp float; in vec2 t; in float s; uniform sampler2D tex; uniform float alpha; uniform int mode; uniform vec4 org; uniform vec4 eye[2]; uniform vec3 lids; out vec4 o;\n"+
    // Eyes are drawn, not painted frames: the space between an upper and a lower lid curve. Open = the painting's oval,
    // blink = the upper lid comes down, happy = the lower lid pushes up past the middle into an arch.
    "vec4 eyeAt(vec4 c, vec2 q, vec4 e){ vec2 d=q-e.xy; d.x-=0.05*d.y; float w=e.z*(1.0+0.30*lids.y); float k=d.x/w;\n"+
    " float arc=sqrt(max(0.0,1.0-k*k)); float top=mix(mix(-e.w, e.w*0.62, lids.x)*arc, -e.w*1.06*arc+e.w*0.36, lids.y); float bot=mix(mix(e.w, e.w*0.80, lids.x)*arc, -e.w*0.10*arc+e.w*0.36, lids.y);\n"+
    " float in2=sqrt(max(0.0,1.0-k*k/0.46)); bot=mix(bot, e.w*(0.34-0.60*in2), lids.y);\n"+
    " float side=(1.0-abs(k))*w; float f=min(min(d.y-top, bot-d.y), side*2.2); f/=max(1.0,length(vec2(dFdx(f),dFdy(f)))/length(vec2(dFdx(q.x),dFdy(q.y)))*1.42); float px=0.8;\n"+
    " float rim=smoothstep(-3.6,-0.4,f)*step(-6.0,side); vec3 rc=mix(vec3(1.0,0.93,0.76), vec3(0.62,0.39,0.23), smoothstep(-0.5,0.7,k*0.9-d.y/e.w*0.7));\n"+
    " c.rgb=mix(c.rgb, rc, rim*0.72); vec3 ink=mix(vec3(0.105,0.052,0.025), vec3(0.02,0.01,0.006), smoothstep(0.2,0.95,k)); c.rgb=mix(c.rgb, ink, smoothstep(-px,px,f)); return c; }\n"+
    "void main(){ vec4 c=texture(tex,t); if(c.a>0.0) c.rgb/=c.a; if(mode==1){ vec2 q=org.xy+t*org.zw; c=eyeAt(c,q,eye[0]); c=eyeAt(c,q,eye[1]); }\n"+
    " if(mode==2){ float r=length(t-0.5)*2.0; float a=r<0.55?mix(0.42,0.17,r/0.55):mix(0.17,0.0,(r-0.55)/0.45); c=vec4(0.08,0.055,0.03,max(a,0.0)); }\n"+
    " if(mode==3){ float r=length(t-0.5)*2.0; c=vec4(0.13,0.10,0.085,1.0-smoothstep(0.9,1.0,r)); }\n"+
    " float a=c.a*alpha; o=vec4(c.rgb*s*a,a); }";
  function shader(type, src){ var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  var pr = gl.createProgram(); gl.attachShader(pr, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  var U = {}; ["view", "alpha", "mode", "org", "eye", "lids", "tex"].forEach(function(n){ U[n] = gl.getUniformLocation(pr, n); });
  var vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  [["p", 2, 0], ["uv", 2, 8], ["sh", 1, 16]].forEach(function(a){ var l = gl.getAttribLocation(pr, a[0]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, a[1], gl.FLOAT, false, 20, a[2]); });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  var tex = {}, grids = {};
  Object.keys(PT).forEach(function(n){
    var t = tex[n] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, images[n]); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var cell = n==="torso" ? 4 : 8, nx = Math.max(2, Math.ceil(PT[n].w/cell)), ny = Math.max(2, Math.ceil(PT[n].h/cell)), ix = [];
    for(var j=0;j<ny;j++) for(var i=0;i<nx;i++){ var a = j*(nx+1)+i; ix.push(a, a+1, a+nx+1, a+1, a+nx+2, a+nx+1); }
    grids[n] = { nx:nx, ny:ny, ix:new Uint16Array(ix), v:new Float32Array((nx+1)*(ny+1)*5) };
  });
  gl.uniform4fv(U.eye, [].concat(parts.eyes[0], parts.eyes[1]));
  function send(name, v, ix, alpha, mode){
    gl.bindTexture(gl.TEXTURE_2D, tex[name]); gl.uniform1f(U.alpha, alpha==null ? 1 : alpha); gl.uniform1i(U.mode, mode||0);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.DYNAMIC_DRAW); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
  }
  function part(name, fn, alpha, mode){ // bend a whole part with fn(x, y) -> [x, y]
    var g = grids[name], b = PT[name], k = 0;
    for(var j=0;j<=g.ny;j++) for(var i=0;i<=g.nx;i++){
      var u = i/g.nx, v = j/g.ny, q = fn(b.x+u*b.w, b.y+v*b.h);
      g.v[k++] = q[0]; g.v[k++] = q[1]; g.v[k++] = u; g.v[k++] = v; g.v[k++] = 1;
    }
    if(mode===1) gl.uniform4f(U.org, b.x, b.y, b.w, b.h);
    send(name, g.v, g.ix, alpha, mode);
  }
  function limb(name, r, v0, v1, shade){
    var n = r.v.length, v = new Float32Array(n*3*5), ix = [], k = 0;
    for(var i=0;i<n;i++){
      var vv = mix(v0, v1, r.uv[i]), s = shade ? shade(r.v[i], r.mid[i]) : 1, row = [r.l[i], r.mid[i], r.r[i]];
      for(var c=0;c<3;c++){ v[k++] = row[c][0]; v[k++] = row[c][1]; v[k++] = 1-c/2; v[k++] = vv; v[k++] = s; }
      if(i){ for(c=0;c<2;c++){ var a = (i-1)*3+c; ix.push(a, a+1, a+3, a+1, a+4, a+3); } }
    }
    send(name, v, new Uint16Array(ix));
  }
  function draw(view){
    view = view || [0, 0, W, H];
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4fv(U.view, view); gl.uniform3f(U.lids, P.lid*(1-P.happy), P.happy, 0);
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

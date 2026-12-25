/* Draws a climb.js pose with the painted pieces from cut_climb.py, and gives the clothes their own weight. new ClimbDraw(canvas, pieces, half).draw(pose, map, light) ; .step(pose, dt) moves the cloth on. */
(function(){
  "use strict";
  var C = window.CLIMB, mix = C.mix, clamp = C.clamp, ss = C.ss, rot = C.rot, D = C.D, PI = Math.PI;
  function near(a, b){ while(b-a>PI) b -= 2*PI; while(b-a<-PI) b += 2*PI; return b; }
  function ribbon(a, j, b, half, cut, bulge){ // a limb in one piece, its joint rounded off. The inside of the bend is never wider than the bend is round, so it can't crush; the outside is one skin, so it can't split
    var la = Math.hypot(j[0]-a[0], j[1]-a[1])||1e-6, lb = Math.hypot(b[0]-j[0], b[1]-j[1])||1e-6, ca = Math.min(cut, la*0.6), cb = Math.min(cut, lb*0.6), i, u, pts = [], cum = [0], len = 0;
    var p0 = [j[0]+(a[0]-j[0])*ca/la, j[1]+(a[1]-j[1])*ca/la], p2 = [j[0]+(b[0]-j[0])*cb/lb, j[1]+(b[1]-j[1])*cb/lb];
    for(i=0;i<8;i++) pts.push([mix(a[0], p0[0], i/8), mix(a[1], p0[1], i/8), 0]);
    for(i=0;i<=20;i++){ u = i/20; pts.push([(1-u)*(1-u)*p0[0]+2*u*(1-u)*j[0]+u*u*p2[0], (1-u)*(1-u)*p0[1]+2*u*(1-u)*j[1]+u*u*p2[1], Math.sin(PI*u)]); }
    for(i=1;i<=8;i++) pts.push([mix(p2[0], b[0], i/8), mix(p2[1], b[1], i/8), 0]);
    var n = pts.length, out = [], last = 0, turn = Math.atan2((j[0]-a[0])*(b[1]-j[1])-(j[1]-a[1])*(b[0]-j[0]), (j[0]-a[0])*(b[0]-j[0])+(j[1]-a[1])*(b[1]-j[1]));
    for(i=1;i<n;i++){ len += Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]); cum.push(len); }
    for(i=0;i<n;i++){
      var p = pts[Math.max(0, i-1)], q = pts[Math.min(n-1, i+1)], c = pts[i], ang = Math.atan2(q[1]-p[1], q[0]-p[0]), seg = Math.hypot(q[0]-p[0], q[1]-p[1]), cr = Math.atan2((c[0]-p[0])*(q[1]-c[1])-(c[1]-p[1])*(q[0]-c[0]), (c[0]-p[0])*(q[0]-c[0])+(c[1]-p[1])*(q[1]-c[1]));
      var R = Math.abs(cr)>1e-4 && i && i<n-1 ? seg/2/Math.abs(cr) : 1e6, h = half(cum[i]/len), hin = Math.min(h, R*0.94), ho = h+bulge*c[2]*Math.min(1, Math.abs(turn)/1.6), da = i ? near(0, ang-last) : 0, fan = Math.max(1, Math.ceil(Math.abs(da)/0.14));
      for(var f=1;f<=fan;f++){ var an = ang-da*(1-f/fan), k = Math.cos(an), s = Math.sin(an), l = turn>0 ? ho : hin, r = turn>0 ? hin : ho; out.push({ l:[c[0]+s*l, c[1]-k*l], r:[c[0]-s*r, c[1]+k*r], c:[c[0], c[1]], v:cum[i]/len, fold:c[2]*Math.min(1, Math.abs(turn)/2), turn:turn }); }
      last = ang;
    }
    var sum = 0; out[0].uv = 0; for(i=1;i<out.length;i++){ sum += (Math.hypot(out[i].l[0]-out[i-1].l[0], out[i].l[1]-out[i-1].l[1])+Math.hypot(out[i].r[0]-out[i-1].r[0], out[i].r[1]-out[i-1].r[1]))/2; out[i].uv = sum; }
    out.forEach(function(o){ o.uv /= sum; }); return out;
  }
  window.ClimbDraw = function(canvas, img, info){
    var gl = canvas.getContext("webgl2", { alpha:true, premultipliedAlpha:true, antialias:true, preserveDrawingBuffer:info.keep!==false }), self = this, list = [], W = canvas.width, H = canvas.height;
    if(!gl) throw new Error("no WebGL2");
    function program(vs, fs){ var pr = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function(a){ var s = gl.createShader(a[0]); gl.shaderSource(s, "#version 300 es\nprecision highp float;\n"+a[1]); gl.compileShader(s); if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(pr, s); });
      ["p", "uv", "sh"].forEach(function(n, i){ gl.bindAttribLocation(pr, i, n); }); gl.linkProgram(pr); var at = {}; return { pr:pr, u:function(n){ return n in at ? at[n] : (at[n] = gl.getUniformLocation(pr, n)); } }; }
    var main = program("in vec2 p; in vec2 uv; in float sh; uniform vec2 res; out vec2 t; out float s; void main(){ t=uv; s=sh; gl_Position=vec4(p.x/res.x*2.0-1.0, 1.0-p.y/res.y*2.0, 0.0, 1.0); }",
      "in vec2 t; in float s; uniform sampler2D tex, sil; uniform vec2 res, to; uniform vec4 key; uniform vec3 amb; uniform int mode; uniform float al; out vec4 o; float at(vec2 f){ return texture(sil,f).a; }\n"+
      "void main(){ vec4 c=texture(tex,t,-0.6)*al; if(mode==1){ o=vec4(0.0,0.0,0.0,c.a); return; } vec2 f=gl_FragCoord.xy/res; float lit=1.0-(at(f+to)+at(f+to*0.5))*0.5, dim=1.0-(at(f-to)+at(f-to*0.55))*0.5;\n"+
      " vec3 shade=mix(vec3(s*0.92,s*0.80,s*0.66),vec3(1.0),clamp(s,0.0,1.0)); vec3 k=c.rgb*shade*amb*(1.0-0.34*dim*(1.0-lit)); k+=(c.rgb*0.85+c.a*0.06)*key.rgb*key.a*lit*s; o=vec4(min(k,vec3(c.a)),c.a); }");
    var cast = program("in vec2 p; out vec2 f; void main(){ f=p*0.5+0.5; gl_Position=vec4(p,0.0,1.0); }", "in vec2 f; uniform sampler2D sil; uniform vec2 off, rad; uniform float a; out vec4 o; void main(){ float s=0.0, w=0.0; for(int y=-3;y<=3;y++) for(int x=-3;x<=3;x++){ vec2 d=vec2(float(x),float(y))/3.0; float g=exp(-dot(d,d)*1.6); s+=g*texture(sil,f+off+d*rad).a; w+=g; } s=s/w*a; o=vec4(vec3(0.09,0.05,0.025)*s,s); }");
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    [[2, 0], [2, 8], [1, 16]].forEach(function(a, i){ gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[0], gl.FLOAT, false, 20, a[1]); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    var tex = {}, fb = gl.createFramebuffer(), silT = gl.createTexture(), sw = W>>2, sh = H>>2;
    function setup(t, min){ [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function(q){ gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); }); }
    function paint(img){ Object.keys(img).forEach(function(n){ gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[n] = tex[n] || gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img[n]); gl.generateMipmap(gl.TEXTURE_2D); setup(0, gl.LINEAR_MIPMAP_LINEAR); }); }
    var hat = null; this.dress = function(img, h){ paint(img); hat = h || null; if(hat){ paint(hat.img); ["hat", "fhat", "hatside"].forEach(function(n){ info.parts[n] = hat.parts[n]; }); info.edge.hat = hat.edge.hat; info.edge.fhat = hat.edge.fhat; } }; // other clothes, another climber: same pieces, new paint
    paint(img);
    function sized(){ W = canvas.width; H = canvas.height; sw = Math.max(1, W>>2); sh = Math.max(1, H>>2); gl.bindTexture(gl.TEXTURE_2D, silT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); setup(0, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, silT, 0); }
    sized();
    var map, alpha = 1;
    function mesh(name, rows, fn){ // rows x cols grid; fn(i, j) -> [x, y, u, v, shade]
      var v = [], ix = [], gone = [], nc = rows[1], i, j; for(i=0;i<=rows[0];i++) for(j=0;j<=nc;j++){ var q = fn(i, j), m = map(q[0], q[1]), a = i*(nc+1)+j; v.push(m[0], m[1], q[2], q[3], q[4]); gone[a] = q[5]; if(i && j && !(gone[a] && gone[a-1] && gone[a-nc-1] && gone[a-nc-2])){ ix.push(a, a-1, a-nc-1, a-1, a-nc-2, a-nc-1); } }
      list.push([name, new Float32Array(v), new Uint16Array(ix), alpha]);
    }
    function part(name, fn, fine, al){ var b = info.parts[name], ny = Math.ceil(b[3]/(fine || 9)), nx = Math.ceil(b[2]/(fine || 9)); if(al!=null) alpha = al; mesh(name, [ny, nx], function(i, j){ var u = j/nx, v = i/ny, q = fn(b[0]+u*b[2], b[1]+v*b[3]); return [q[0], q[1], u, v, q[2]==null ? 1 : q[2], q[3]]; }); alpha = 1; }
    function limb(name, r, v0, v1, shade){ var N = 8; mesh(name, [r.length-1, N], function(i, j){ var o = r[i], t = j/N*2-1, a = t<0 ? o.l : o.r, k = Math.abs(t), e = 1-0.42*Math.pow(k, 3.2), inside = (t<0)===(o.turn<0) ? o.fold*k*0.30 : 0; return [mix(o.c[0], a[0], k), mix(o.c[1], a[1], k), 1-j/N, mix(v0, v1, o.uv), shade(o.v)*(e-inside)]; }); }
    function half(name){ var p = info.half[name], n = p.length-1; return function(v){ v = clamp(v, 0, 1)*n; var i = Math.min(n-1, Math.floor(v)); return mix(p[i], p[i+1], v-i); }; }
    var hArm = half("armR"), hLeg = half("legR");

    /* ---- cloth: each piece is a small weight on a spring, pulled by the part under it ---- */
    var S = null;
    function spring(o, k, target, w, z, dt){ var a = w*w*(target-o[k])-2*z*w*o[k+"v"]; o[k+"v"] += a*dt; o[k] += o[k+"v"]*dt; }
    function angles(J){ return { th:[0, 1].map(function(i){ return Math.atan2(J.knee[i][1]-J.hip[i][1], J.knee[i][0]-J.hip[i][0]); }), ar:[0, 1].map(function(i){ return Math.atan2(J.elbow[i][1]-J.shoulder[i][1], J.elbow[i][0]-J.shoulder[i][0]); }) }; }
    this.step = function(P, dt){
      var J = C.solve(P), A = angles(J), i;
      if(!S){ S = { x:P.x, xv:0, y:P.y, yv:0, bag:0, bagv:0, hy:P.y, hyv:0, px:P.x, pv:0 }; for(i=0;i<2;i++){ S["t"+i] = A.th[i]; S["t"+i+"v"] = 0; S["s"+i] = A.ar[i]; S["s"+i+"v"] = 0; } }
      var n = Math.max(1, Math.ceil(dt/0.004)), h = dt/n, vx = (P.x-S.px)/Math.max(dt, 1e-6), ax = clamp((vx-S.pv)/Math.max(dt, 1e-6), -4000, 4000); S.px = P.x; S.pv = vx;
      while(n--){ spring(S, "x", P.x, 21, 0.42, h); spring(S, "y", P.y, 24, 0.45, h); spring(S, "hy", P.y, 34, 0.7, h); spring(S, "bag", -P.hipTilt*D*0.8-ax*0.00016, 11, 0.20, h); for(i=0;i<2;i++){ spring(S, "t"+i, near(S["t"+i], A.th[i]), 19, 0.40, h); spring(S, "s"+i, near(S["s"+i], A.ar[i]), 20, 0.42, h); } }
    };
    this.still = function(P){ S = null; self.step(P, 1e-3); };

    /* ---- the turn: his head and body are round. A painting is laid on the round thing it was painted from, the thing is turned, and what faces away is folded in behind the edge ---- */
    var FRONT = 160*D, DEEP = 0.74;                                              // the front drawings look a little to the right; how deep he is for his width
    function yaw(t){ t = t%(2*PI); return t<0 ? t+2*PI : t; }
    function edge(t, sw){ return [Math.hypot(Math.cos(t), sw*Math.sin(t)), Math.atan2(sw*Math.sin(t), Math.cos(t))]; } // half as wide as he looks, and how far round the middle of the picture is
    function facing(t){ var d = Math.abs(t-FRONT); return ss(95*D, 12*D, d); }    // 1: the front drawing's own outline, 0: the back's
    function skirt(t){ return ss(FRONT, FRONT+22*D, t)*32*D; }                    // turning on to the left, the front drawing has to reach a little further round than it was painted
    function wrap(t, half, front){ // painting -> painting, for body and shorts
      var e = edge(t, DEEP), low = edge(t, DEEP*0.66), o = front ? edge(FRONT, DEEP)[1] : 0, more = front ? skirt(t) : 0;
      return function(x, y){ var u = clamp((x-320)/half/0.97, -1, 1), a = o+Math.asin(u)+more*ss(0.86, 1, u)-e[1], c = Math.cos(a), s = c>0 ? Math.sin(a) : Math.sin(a)<0 ? -1 : 1, q = Math.min(1, 1.6*Math.abs(Math.sin(t))); return [320+half*mix(e[0], low[0], ss(566, 604, y))*(1-q*(0.34*ss(392, 340, y)+0.10*ss(515, 556, y)*ss(600, 566, y)-0.05*ss(400, 480, y)*ss(556, 500, y)))*s, y, 1-0.30*q*Math.pow(Math.abs(s), 5), c<=0]; };
    }
    function rim(n, y){ var e = info.edge[n], v = clamp((y-e[0])/(e[1]-e[0]), 0, 1)*40, i = Math.min(39, Math.floor(v)), a = e[2][i], b = e[2][i+1]; return [mix(a[0], b[0], v-i), mix(a[1], b[1], v-i), v/40]; }
    function skull(t, name){ // the same for the head, whose two paintings have outlines of their own, and for a hat, which goes round it the same way
      var hatted = /hat/.test(name), bk = hatted ? "hat" : "head", fr = hatted ? "fhat" : "fhead", f = facing(t), B = info.edge[bk], F = info.edge[fr], more = skirt(t), side = name==="skin" || name==="hatside" ? (t<PI ? 80*D : 264*D) : 0;
      return function(x, y){
        var v, a, u; if(side){ v = clamp((y-B[0])/(B[1]-B[0]), 0, 1); a = side+(t<PI ? 1 : -1)*(x/150*2-1)*50*D; } else { var r = rim(name, y); v = r[2]; u = clamp((x-(r[0]+r[1])/2)/Math.max(1, (r[1]-r[0])/2*0.965), -1, 1); a = Math.asin(u); if(name===fr) a += FRONT+more*ss(0.90, 1, u); }
        var yb = mix(B[0], B[1], v), yf = mix(F[0], F[1], v), b = rim(bk, yb), g = rim(fr, yf), l = mix(b[0], g[0], f), h = mix(b[1], g[1], f), c = Math.cos(a-t), s = c>0 ? Math.sin(a-t) : Math.sin(a-t)<0 ? -1 : 1, over = side ? 0 : y-(name===bk ? yb : yf);
        return [(l+h)/2+(h-l)/2*s, mix(yb, yf, f)+over, 1-0.26*Math.min(1, 1.6*Math.abs(Math.sin(t)))*Math.pow(Math.abs(s), 5), c<=0];
      };
    }

    function pieces(P){
      var turned = P.yh || P.yc || P.yp, peek = -84*Math.sin(P.peek||0)*(1-Math.min(1, 3*Math.abs(Math.sin((P.yh||0)/2)))), tH = yaw(P.yh||0), tC = yaw(P.yc||0), tP = yaw(P.yp||0), front = Math.cos(tC)<0;
      var J = C.solve(P), A = angles(J), lag = [clamp(S.x-P.x, -17, 17), clamp(S.y-P.y, -13, 13)], HB = [P.x, P.y], CH = [P.cx, P.cy], sides = [-1, 1], late = []; list.length = 0;
      var lift = sides.map(function(sd, i){ return rot([P.cx+sd*92, P.cy+2], CH, P.chestTilt*D)[1]-J.shoulder[i][1]; }); if(turned){ var fl = (1-Math.cos(tC))/2, wideOn = Math.cos(tC)*Math.cos(tC); lift = [mix(lift[0], lift[1], fl)*wideOn, mix(lift[1], lift[0], fl)*wideOn]; }
      function pelvis(x, y){ return rot([P.x+x-320, P.y+y-592], HB, P.hipTilt*D); }
      function shirt(x, y){
        var w = ss(575, 415, y), sd = x>320 ? 1 : 0, out = ss(38, 92, Math.abs(x-320)), a = pelvis(x, y+7*ss(480, 550, y)), b = rot([P.cx+x-320, P.cy+y-389], CH, P.chestTilt*D), hem = Math.pow(1-w, 1.3);
        var up = lift[sd]*out*mix(0.10, 1, ss(530, 385, y)), loose = 1+hem*0.35*Math.sin((x-250)*0.05); return [mix(a[0], b[0], w)+lag[0]*hem*loose, mix(a[1], b[1], w)-up+lag[1]*hem*loose, 1-0.30*ss(408, 352, y)*ss(185, 60, Math.abs(x-320))];
      }
      function arm(sd, i){ // behind everything, unless he is turned
        var n = i ? "R" : "L", s = J.shoulder[i], e = J.elbow[i], w = J.wrist[i], h = J.hand[i], b = info.parts["sleeve"+n]; function X(x){ return sd>0 ? x : 640-x; }
        var skin = ribbon(s, e, w, function(v){ return hArm(1-v); }, 34, 4), dim = function(v){ return 0.52+0.48*ss(0.30, 0.45, v); }, flat = Math.hypot(e[0]-s[0], e[1]-s[1]), real = turned ? Math.hypot(flat, e[2]-s[2])||1 : flat, end = turned ? Math.sqrt(Math.max(0, 1-flat*flat/real/real)) : 0; // end: how much we look into the sleeve
        limb("arm"+n, skin, 1, 0, dim); hand();
        var a0 = A.ar[i], a1 = mix(a0, near(a0, S["s"+i]), 0.8), len = turned ? flat : clamp(flat, 62, 112);
        part("sleeve"+n, function(x, y){ var u = ((x-b[0])/b[2]*2-1)*sd, v = (y-b[1])/b[3], a = mix(a0, a1, v), al = mix(-32, len*0.60, v)+4*(1-u*u)*v+30*end*Math.sqrt(1-u*u)*v, wd = u*mix(38, 34.5, ss(0.05, 0.9, v))*Math.sqrt(1-Math.pow(1-clamp(v*1.9+0.1, 0, 1), 2)), sag = 5*v*v*Math.abs(Math.cos(a)); return [s[0]+Math.cos(a)*al-Math.sin(a)*wd, s[1]+Math.sin(a)*al+Math.cos(a)*wd+sag]; });
        function hand(){ part("hand"+n, function(x, y){ var q = rot([X(x), y], [X(482), 50], h[2]); return [q[0]+h[0]-X(482), q[1]+h[1]-50]; }); }
        function fore(){ limb("arm"+n, skin.filter(function(o){ return o.v>0.40; }), 1, 0, dim); hand(); }
        if(!turned || P.hand[i][2]+6-e[2]<mix(90, 10, ss(0, 45*D, Math.acos(Math.cos(tC))))) return; // a forearm that comes towards us is in front of the sleeve, and of his head when it is that near
        if(P.hand[i][2]>P.z+115) late.push(fore); else fore();
      }
      var near2 = P.z-6; sides.forEach(function(sd, i){ if(!turned || J.az[i]<near2) arm(sd, i); }); if(turned && front && self.pack) pack();
      var order = turned && Math.abs(J.lz[0]-J.lz[1])>6 ? (J.lz[0]<J.lz[1] ? [0, 1] : [1, 0]) : P.s>0 ? [0, 1] : [1, 0]; // the high leg is in front, or the near one
      order.forEach(function(i){
        var sd = sides[i], n = i ? "R" : "L", hp = J.hip[i], k = J.knee[i], an = J.ankle[i], sl = Math.hypot(an[0]-k[0], an[1]-k[1])||1; function X(x){ return sd>0 ? x : 640-x; }
        // the shorts leg: starts at the hip with the thigh, its hem comes along late, hangs a little on the low side, and is pushed out by the knee
        var t0 = A.th[i], t1 = mix(t0, near(t0, S["t"+i]), 0.85), L = Math.hypot(k[0]-hp[0], k[1]-hp[1]), al = clamp(L/121, 0.55, 1.1)*1.10, level = Math.abs(Math.cos(t0));
        function cloth(x, y){ var px = -(X(x)-X(366))*1, py = y-580, v = clamp(py/88, 0, 1), a = mix(t0, t1, v*v), wd = px*mix(1, 1.06, v), l = py*(py>0 ? al : 1), low = ss(0, 1, 0.5+wd*Math.cos(a)/90), sag = v*v*(level*(3+8*low)+clamp((S["t"+i+"v"])*-0.5*Math.cos(t0), -5, 5)); return [hp[0]+Math.cos(a)*l-Math.sin(a)*wd, hp[1]+Math.sin(a)*l+Math.cos(a)*wd+sag]; }
        part("cuff", cloth);
        limb("leg"+n, ribbon(hp, k, [an[0]+(an[0]-k[0])/sl*12, an[1]+(an[1]-k[1])/sl*12], hLeg, 40, 4), 0, 1, function(v){ return (0.60+0.40*ss(0.36, 0.56, v))*(1-0.14*ss(0.88, 1, v)); });
        if(turned){ // a shoe seen from where we are: toes towards us, or side on and as long as it looks
          var o = (P.out==null ? 1 : P.out), away = tP+Math.sin(tP)*0-sd*mix(12, 90, o)*D, tx = -Math.sin(away)*1, tz = -Math.cos(away), way = tx<0 ? -1 : 1, front2 = tz>0.55, wide = front2 ? (sd<0 ? 1 : -1)*mix(1, 0.86, Math.abs(tx)) : way*Math.max(0.62, Math.abs(tx)), piece = front2 ? "fshoe" : "shoeR";
          part(piece, function(x, y){ var q = rot([(x-484)*wide, y-553], [0, 0], front2 ? J.toe[i]*0.4+wide*4*D : way*(o>0.98 ? Math.abs(J.toe[i]) : mix(14*D, Math.abs(J.toe[i]), o))); return [q[0]+an[0], q[1]+an[1]]; });
        } else part("shoe"+n, function(x, y){ var q = rot([X(x), y], [X(484), 553], J.toe[i]); return [q[0]+an[0]-X(484), q[1]+an[1]-553]; });
        part("short", cloth);
      });
      function round(name, fn, t, isFront){ if(!turned){ if(!isFront) part(name, fn); return; } if(isFront ? t<20*D || t>335*D : t>158*D && t<182*D) return; var w = wrap(t, 91, isFront); part(name, function(x, y){ var q = w(x, y), r = fn(q[0], q[1]); return [r[0], r[1], q[2]*(r[2]==null ? 1 : r[2]), q[3]]; }, 5); }
      function pack(){ if(turned) packs(); else part("pack", packAt); }
      function packAt(x, y){ var a = pelvis(x, y), b = rot([P.cx+x-320, P.cy+y-389], CH, P.chestTilt*D), w = ss(640, 440, y)*0.75+0.25; return [mix(a[0], b[0], w)+lag[0]*0.25*(1-w), mix(a[1], b[1], w)+lag[1]*0.3]; }
      function packs(){ // one box on his back: its painted face, the side that shows, and the straps, which stay on his shoulders
        var c = Math.cos(tC), s = Math.sin(tC), top = info.parts.pack[1], high = info.parts.pack[3], sd = s>0 ? 1 : -1, stands = tC<FRONT ? ss(FRONT, FRONT-45*D, tC) : ss(FRONT, FRONT+30*D, tC);
        function at(a, d, y){ return packAt(320+a*c-d*s, y); }
        function far(y){ var v = (y-top)/high; function dent(q, w){ return Math.exp(-Math.pow((v-q)/w, 2)); } return 60+84*stands*(1-0.12*dent(0.335, 0.05)-0.09*dent(0.64, 0.05)-0.10*dent(1, 0.08))*Math.sqrt(ss(0.10, 0.34, v)); } // how far its face stands off his back: the lid, the bag, the lower pockets
        function rim(y){ return sd>0 ? mix(60, 44, ss(524, 566, y)) : mix(-82, -100, ss(400, 470, y)); }
        function grid(y0, y1, fine, fn){ var ny = Math.ceil((y1-y0)/7), nx = fine; mesh("pack", [ny, nx], function(i, j){ var y = mix(y0, y1, i/ny), q = fn(j/nx, y); return [q[0], q[1], q[2], (y-top)/high, q[3]]; }); }
        if(front){ // from the front: the rope beside him. It goes in behind the box, or behind him
          var out = rim(440)*c-far(440)*s, go = tC<FRONT ? ss(FRONT, 112*D, tC) : ss(FRONT, 200*D, tC), k = mix(1, tC<FRONT ? -(out+14)/233 : 0.34, go); if(tC>110*D && tC<202*D) part("fpack", function(x, y){ var q = packAt(320+(x-320)*k, y+(tC<FRONT ? 14*go : 0)); return [q[0], q[1], 1, x>196 && y>598]; });
        }
        if(!front) grid(top, 396, 16, function(u, y){ var q = at(u*190-114, mix(22, 60, ss(top, 392, y)), y); return [q[0], q[1], u, 0.9]; });
        if(Math.abs(s)>0.03) grid(386, top+high, 10, function(u, y){ var over = Math.max(0, u-0.8)*5, w = Math.min(1, u/0.8), q = at(rim(y)-sd*34*over, mix(front ? 16 : 56, far(y)-14, w), y); return [q[0], q[1], 0.79-0.17*Math.abs(u*2-1), mix(0.66, 0.88, w)]; }); // it goes on a little behind the face, whose painted edge is uneven
        if(c>0.02) grid(386, top+high, 20, function(u, y){ var q = at(u*190-114, far(y)-16*Math.pow(Math.abs(u*2-1), 3), y); return [q[0], q[1], u, 1]; });
      }
      function bag(){ var bz = CLIMB.spin(82, 12, tP), pin = turned ? pelvis(320+bz[0], 548) : pelvis(402, 548); part("bag", function(x, y){ var q = rot([x, y], [402, 524], S.bag+P.hipTilt*D*0.5); return [q[0]+pin[0]-402, q[1]+pin[1]-548]; }); }
      var bagNear = !turned || CLIMB.spin(82, 12, tP)[1]>-12; if(!bagNear) { var legs = list; list = []; bag(); list = list.concat(legs); }
      round("pelvis", pelvis, tP); round("fpelvis", pelvis, tP, true); round("shirt", shirt, tC); round(self.pack ? "fshirtP" : "fshirt", shirt, tC, true); if(self.pack && !(turned && front)) pack();
      if(bagNear) bag(); if(turned) sides.forEach(function(sd, i){ if(J.az[i]>=near2) arm(sd, i); });
      var hc = rot([P.cx, P.cy-17], CH, P.chestTilt*D), roll = (P.headTurn*3.5+P.chestTilt*0.35)*D, dy = clamp((S.hy-P.y)*0.35, -6, 6);
      // peek: he looks round at the next hold. The back of the head slides round inside its own outline, so no seam shows
      function face(x, y){ var u = (x-320)/156, v = (y-242)/124, ball = Math.max(0, 1-u*u-v*v), dome = Math.sqrt(Math.max(0, 1-Math.min(1, (u*u+v*v)*0.94))); var q = rot([x+P.headTurn*22*dome+peek*ball, y+P.look*16*dome], [320, 372], roll); return [q[0]+hc[0]-320, q[1]+hc[1]-372+dy]; }
      if(!turned){ part("head", face); if(hat) part("hat", face); } else {
        var on = function(name, al){ var w = skull(tH, name); part(name, function(x, y){ var q = w(x, y), r = face(q[0], q[1]); return [r[0], r[1], q[2], q[3]]; }, 5, al); };
        [["head", "fhead", "skin"], ["hat", "fhat", "hatside"]].forEach(function(n){ if(n[0]==="hat" && !hat) return; if(tH<158*D || tH>182*D) on(n[0]); if(tH>20*D && tH<338*D) on(n[1]); var plain = tH<PI ? ss(10*D, 42*D, tH)*ss(156*D, 118*D, tH) : ss(166*D, 192*D, tH)*ss(350*D, 318*D, tH); if(plain>0.01) on(n[2], plain); });
      }
      late.forEach(function(f){ f(); });
      return J;
    }
    function put(v, ix){ gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.DYNAMIC_DRAW); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); }
    this.draw = function(P, toPage, light, scale){
      map = toPage; if(canvas.width!==W || canvas.height!==H) sized(); if(!S) self.still(P); var J = pieces(P);
      function all(){ list.forEach(function(q){ gl.bindTexture(gl.TEXTURE_2D, tex[q[0]]); gl.uniform1f(main.u("al"), q[3]); put(q[1], q[2]); }); }
      gl.useProgram(main.pr); gl.uniform2f(main.u("res"), W, H); gl.uniform1i(main.u("tex"), 0); gl.uniform1i(main.u("sil"), 1);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, sw, sh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1i(main.u("mode"), 1); all();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, silT); gl.activeTexture(gl.TEXTURE0);
      if(light.shadow){ gl.useProgram(cast.pr); gl.uniform1i(cast.u("sil"), 1); gl.uniform2f(cast.u("off"), light.dir[0]*30*scale/W, -light.dir[1]*30*scale/H); gl.uniform2f(cast.u("rad"), 30*scale/W, 30*scale/H); gl.uniform1f(cast.u("a"), light.shadow); put(new Float32Array([-1,-1,0,0,1, 1,-1,0,0,1, -1,1,0,0,1, 1,1,0,0,1]), new Uint16Array([0,1,2,1,3,2])); }
      gl.useProgram(main.pr); gl.uniform1i(main.u("mode"), 0); gl.uniform2f(main.u("res"), W, H); gl.uniform2f(main.u("to"), light.dir[0]*14*scale/W, -light.dir[1]*14*scale/H); gl.uniform4f(main.u("key"), light.key[0], light.key[1], light.key[2], light.pow); gl.uniform3f(main.u("amb"), light.amb[0], light.amb[1], light.amb[2]); all();
      return J;
    };
  };
})();

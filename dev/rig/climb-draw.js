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
      "in vec2 t; in float s; uniform sampler2D tex, sil; uniform vec2 res, to; uniform vec4 key; uniform vec3 amb; uniform int mode; out vec4 o; float at(vec2 f){ return texture(sil,f).a; }\n"+
      "void main(){ vec4 c=texture(tex,t,-0.6); if(mode==1){ o=vec4(0.0,0.0,0.0,c.a); return; } vec2 f=gl_FragCoord.xy/res; float lit=1.0-(at(f+to)+at(f+to*0.5))*0.5, dim=1.0-(at(f-to)+at(f-to*0.55))*0.5;\n"+
      " vec3 shade=mix(vec3(s*0.92,s*0.80,s*0.66),vec3(1.0),clamp(s,0.0,1.0)); vec3 k=c.rgb*shade*amb*(1.0-0.34*dim*(1.0-lit)); k+=(c.rgb*0.85+c.a*0.06)*key.rgb*key.a*lit*s; o=vec4(min(k,vec3(c.a)),c.a); }");
    var cast = program("in vec2 p; out vec2 f; void main(){ f=p*0.5+0.5; gl_Position=vec4(p,0.0,1.0); }", "in vec2 f; uniform sampler2D sil; uniform vec2 off, rad; uniform float a; out vec4 o; void main(){ float s=0.0, w=0.0; for(int y=-3;y<=3;y++) for(int x=-3;x<=3;x++){ vec2 d=vec2(float(x),float(y))/3.0; float g=exp(-dot(d,d)*1.6); s+=g*texture(sil,f+off+d*rad).a; w+=g; } s=s/w*a; o=vec4(vec3(0.09,0.05,0.025)*s,s); }");
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    [[2, 0], [2, 8], [1, 16]].forEach(function(a, i){ gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[0], gl.FLOAT, false, 20, a[1]); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    var tex = {}, fb = gl.createFramebuffer(), silT = gl.createTexture(), sw = W>>2, sh = H>>2;
    function setup(t, min){ [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(function(q){ gl.texParameteri(gl.TEXTURE_2D, q[0], q[1]); }); }
    Object.keys(img).forEach(function(n){ gl.bindTexture(gl.TEXTURE_2D, tex[n] = gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img[n]); gl.generateMipmap(gl.TEXTURE_2D); setup(0, gl.LINEAR_MIPMAP_LINEAR); });
    function sized(){ W = canvas.width; H = canvas.height; sw = Math.max(1, W>>2); sh = Math.max(1, H>>2); gl.bindTexture(gl.TEXTURE_2D, silT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); setup(0, gl.LINEAR); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, silT, 0); }
    sized();
    var map;
    function mesh(name, rows, fn){ // rows x cols grid; fn(i, j) -> [x, y, u, v, shade]
      var v = [], ix = [], nc = rows[1], i, j; for(i=0;i<=rows[0];i++) for(j=0;j<=nc;j++){ var q = fn(i, j), m = map(q[0], q[1]); v.push(m[0], m[1], q[2], q[3], q[4]); if(i && j){ var a = i*(nc+1)+j; ix.push(a, a-1, a-nc-1, a-1, a-nc-2, a-nc-1); } }
      list.push([name, new Float32Array(v), new Uint16Array(ix)]);
    }
    function part(name, fn){ var b = info.parts[name], ny = Math.ceil(b[3]/9), nx = Math.ceil(b[2]/9); mesh(name, [ny, nx], function(i, j){ var u = j/nx, v = i/ny, q = fn(b[0]+u*b[2], b[1]+v*b[3]); return [q[0], q[1], u, v, q[2]==null ? 1 : q[2]]; }); }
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

    function pieces(P){
      var J = C.solve(P), A = angles(J), lag = [clamp(S.x-P.x, -17, 17), clamp(S.y-P.y, -13, 13)], HB = [P.x, P.y], CH = [P.cx, P.cy], sides = [-1, 1]; list.length = 0;
      var lift = sides.map(function(sd, i){ return rot([P.cx+sd*92, P.cy+2], CH, P.chestTilt*D)[1]-J.shoulder[i][1]; });
      function pelvis(x, y){ return rot([P.x+x-320, P.y+y-592], HB, P.hipTilt*D); }
      function shirt(x, y){
        var w = ss(575, 415, y), sd = x>320 ? 1 : 0, out = ss(38, 92, Math.abs(x-320)), a = pelvis(x, y+7*ss(480, 550, y)), b = rot([P.cx+x-320, P.cy+y-389], CH, P.chestTilt*D), hem = Math.pow(1-w, 1.3);
        var up = lift[sd]*out*mix(0.10, 1, ss(530, 385, y)), loose = 1+hem*0.35*Math.sin((x-250)*0.05); return [mix(a[0], b[0], w)+lag[0]*hem*loose, mix(a[1], b[1], w)-up+lag[1]*hem*loose, 1-0.30*ss(408, 352, y)*ss(185, 60, Math.abs(x-320))];
      }
      sides.forEach(function(sd, i){ // arms, behind everything
        var n = i ? "R" : "L", s = J.shoulder[i], e = J.elbow[i], w = J.wrist[i], h = J.hand[i], b = info.parts["sleeve"+n]; function X(x){ return sd>0 ? x : 640-x; }
        limb("arm"+n, ribbon(s, e, w, function(v){ return hArm(1-v); }, 34, 4), 1, 0, function(v){ return 0.52+0.48*ss(0.30, 0.45, v); });
        part("hand"+n, function(x, y){ var q = rot([X(x), y], [X(482), 50], h[2]); return [q[0]+h[0]-X(482), q[1]+h[1]-50]; });
        var a0 = A.ar[i], a1 = mix(a0, near(a0, S["s"+i]), 0.8), len = clamp(Math.hypot(e[0]-s[0], e[1]-s[1]), 62, 112);
        part("sleeve"+n, function(x, y){ var u = ((x-b[0])/b[2]*2-1)*sd, v = (y-b[1])/b[3], a = mix(a0, a1, v), al = mix(-32, len*0.60, v)+4*(1-u*u)*v, wd = u*mix(38, 34.5, ss(0.05, 0.9, v))*Math.sqrt(1-Math.pow(1-clamp(v*1.9+0.1, 0, 1), 2)), sag = 5*v*v*Math.abs(Math.cos(a)); return [s[0]+Math.cos(a)*al-Math.sin(a)*wd, s[1]+Math.sin(a)*al+Math.cos(a)*wd+sag]; });
      });
      var order = P.s>0 ? [0, 1] : [1, 0]; // the high leg is in front
      order.forEach(function(i){
        var sd = sides[i], n = i ? "R" : "L", hp = J.hip[i], k = J.knee[i], an = J.ankle[i], sl = Math.hypot(an[0]-k[0], an[1]-k[1])||1; function X(x){ return sd>0 ? x : 640-x; }
        // the shorts leg: starts at the hip with the thigh, its hem comes along late, hangs a little on the low side, and is pushed out by the knee
        var t0 = A.th[i], t1 = mix(t0, near(t0, S["t"+i]), 0.85), L = Math.hypot(k[0]-hp[0], k[1]-hp[1]), al = clamp(L/121, 0.55, 1.1)*1.10, level = Math.abs(Math.cos(t0));
        function cloth(x, y){ var px = -(X(x)-X(366))*1, py = y-580, v = clamp(py/88, 0, 1), a = mix(t0, t1, v*v), wd = px*mix(1, 1.06, v), l = py*(py>0 ? al : 1), low = ss(0, 1, 0.5+wd*Math.cos(a)/90), sag = v*v*(level*(3+8*low)+clamp((S["t"+i+"v"])*-0.5*Math.cos(t0), -5, 5)); return [hp[0]+Math.cos(a)*l-Math.sin(a)*wd, hp[1]+Math.sin(a)*l+Math.cos(a)*wd+sag]; }
        part("cuff", cloth);
        limb("leg"+n, ribbon(hp, k, [an[0]+(an[0]-k[0])/sl*12, an[1]+(an[1]-k[1])/sl*12], hLeg, 40, 4), 0, 1, function(v){ return (0.60+0.40*ss(0.36, 0.56, v))*(1-0.14*ss(0.88, 1, v)); });
        part("shoe"+n, function(x, y){ var q = rot([X(x), y], [X(484), 553], J.toe[i]); return [q[0]+an[0]-X(484), q[1]+an[1]-553]; });
        part("short", cloth);
      });
      part("pelvis", pelvis); part("shirt", shirt); if(self.pack) part("pack", function(x, y){ var a = pelvis(x, y), b = rot([P.cx+x-320, P.cy+y-389], CH, P.chestTilt*D), w = ss(640, 440, y)*0.75+0.25; return [mix(a[0], b[0], w)+lag[0]*0.25*(1-w), mix(a[1], b[1], w)+lag[1]*0.3]; });
      var pin = pelvis(402, 548); part("bag", function(x, y){ var q = rot([x, y], [402, 524], S.bag+P.hipTilt*D*0.5); return [q[0]+pin[0]-402, q[1]+pin[1]-548]; });
      var hc = rot([P.cx, P.cy-17], CH, P.chestTilt*D), roll = (P.headTurn*3.5+P.chestTilt*0.35)*D, dy = clamp((S.hy-P.y)*0.35, -6, 6);
      part("head", function(x, y){ var u = (x-320)/156, v = (y-242)/124, dome = Math.sqrt(Math.max(0, 1-Math.min(1, (u*u+v*v)*0.94))); var q = rot([x+P.headTurn*22*dome, y+P.look*16*dome], [320, 372], roll); return [q[0]+hc[0]-320, q[1]+hc[1]-372+dy]; });
      return J;
    }
    function put(v, ix){ gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.DYNAMIC_DRAW); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); }
    this.draw = function(P, toPage, light, scale){
      map = toPage; if(canvas.width!==W || canvas.height!==H) sized(); if(!S) self.still(P); var J = pieces(P);
      function all(){ list.forEach(function(q){ gl.bindTexture(gl.TEXTURE_2D, tex[q[0]]); put(q[1], q[2]); }); }
      gl.useProgram(main.pr); gl.uniform2f(main.u("res"), W, H); gl.uniform1i(main.u("tex"), 0); gl.uniform1i(main.u("sil"), 1);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, sw, sh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1i(main.u("mode"), 1); all();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, silT); gl.activeTexture(gl.TEXTURE0);
      if(light.shadow){ gl.useProgram(cast.pr); gl.uniform1i(cast.u("sil"), 1); gl.uniform2f(cast.u("off"), light.dir[0]*30*scale/W, -light.dir[1]*30*scale/H); gl.uniform2f(cast.u("rad"), 30*scale/W, 30*scale/H); gl.uniform1f(cast.u("a"), light.shadow); put(new Float32Array([-1,-1,0,0,1, 1,-1,0,0,1, -1,1,0,0,1, 1,1,0,0,1]), new Uint16Array([0,1,2,1,3,2])); }
      gl.useProgram(main.pr); gl.uniform1i(main.u("mode"), 0); gl.uniform2f(main.u("res"), W, H); gl.uniform2f(main.u("to"), light.dir[0]*14*scale/W, -light.dir[1]*14*scale/H); gl.uniform4f(main.u("key"), light.key[0], light.key[1], light.key[2], light.pow); gl.uniform3f(main.u("amb"), light.amb[0], light.amb[1], light.amb[2]); all();
      return J;
    };
  };
})();

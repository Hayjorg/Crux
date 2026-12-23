/* Bend studio, the engine (dev only, no library): turns one painting into parts that bend.
   A rig is plain data: { picture, crop, parts:[...], moves:{...} }, see README.md.
   A part is an outline cut from the painting plus a chain of joints. Its skin follows one smooth curve through the chain:
   the turn at a joint is spread over a short stretch, and the inside of a bend is never wider than the bend is round, so skin doesn't fold or split. */
function BendRig(canvas, image, rig){
  "use strict";
  var W = image.width, H = image.height, D = Math.PI/180, CELL = 7;
  var gl = canvas.getContext("webgl2", { alpha:true, premultipliedAlpha:true, antialias:true, preserveDrawingBuffer:true });
  if(!gl) throw new Error("This browser has no WebGL2, which the studio needs.");
  function clamp(v, a, b){ return v<a ? a : v>b ? b : v; }
  function mix(a, b, t){ return a+(b-a)*t; }
  function ss(a, b, v){ v = clamp((v-a)/((b-a)||1e-6), 0, 1); return v*v*(3-2*v); }
  function turn(v, a){ var c = Math.cos(a), s = Math.sin(a); return [v[0]*c-v[1]*s, v[0]*s+v[1]*c]; }

  // ---------------------------------------------------------------- cutting: who owns each pixel, and what was hidden behind
  var src = (function(){ var c = document.createElement("canvas"); c.width = W; c.height = H; var x = c.getContext("2d", { willReadFrequently:true }); x.drawImage(image, 0, 0); return x.getImageData(0, 0, W, H).data; })();
  function outline(poly){ // a soft-edged mask of an outline; no outline = the whole picture
    var m = new Uint8ClampedArray(W*H); if(!poly || poly.length<3){ m.fill(255); return m; }
    var c = document.createElement("canvas"); c.width = W; c.height = H; var x = c.getContext("2d", { willReadFrequently:true }); x.beginPath(); poly.forEach(function(p, i){ x[i ? "lineTo" : "moveTo"](p[0], p[1]); }); x.closePath(); x.fill();
    var d = x.getImageData(0, 0, W, H).data; for(var i=0;i<m.length;i++) m[i] = d[i*4+3]; return m;
  }
  function fillHidden(px, hide, see){ // px: rgba; hide: pixels to invent; see: pixels to learn from. Soft colour from all round, plus the paint's own grain mirrored in from the nearest edge
    var levels = [], w = W, h = H, n = w*h, a = new Float32Array(n*4), i, j, x, y;
    for(i=0;i<n;i++) if(see[i]){ a[i*4] = px[i*4]; a[i*4+1] = px[i*4+1]; a[i*4+2] = px[i*4+2]; a[i*4+3] = 1; }
    levels.push([a, w, h]);
    while(w>2 && h>2){ var nw = w+1>>1, nh = h+1>>1, b = new Float32Array(nw*nh*4), p = levels[levels.length-1][0]; for(y=0;y<h;y++) for(x=0;x<w;x++){ i = (y*w+x)*4; j = ((y>>1)*nw+(x>>1))*4; b[j] += p[i]; b[j+1] += p[i+1]; b[j+2] += p[i+2]; b[j+3] += p[i+3]; }
      for(i=0;i<b.length;i+=4) if(b[i+3]>1){ b[i] /= b[i+3]; b[i+1] /= b[i+3]; b[i+2] /= b[i+3]; b[i+3] = 1; } levels.push([b, nw, nh]); w = nw; h = nh; }
    var up = null, uw = 0, uh = 0, low = null;
    for(var L=levels.length-1; L>=0; L--){ var l = levels[L], o = new Float32Array(l[1]*l[2]*3);
      for(y=0;y<l[2];y++) for(x=0;x<l[1];x++){ i = y*l[1]+x; var k = l[0][i*4+3], f0 = 0, f1 = 0, f2 = 0;
        if(up){ var ux = clamp((x+0.5)/2-0.5, 0, uw-1), uy = clamp((y+0.5)/2-0.5, 0, uh-1), x0 = ux|0, y0 = uy|0, x1 = Math.min(uw-1, x0+1), y1 = Math.min(uh-1, y0+1), tx = ux-x0, ty = uy-y0, A = (y0*uw+x0)*3, B = (y0*uw+x1)*3, C = (y1*uw+x0)*3, E = (y1*uw+x1)*3, wa = (1-tx)*(1-ty), wb = tx*(1-ty), wc = (1-tx)*ty, we = tx*ty;
          f0 = up[A]*wa+up[B]*wb+up[C]*wc+up[E]*we; f1 = up[A+1]*wa+up[B+1]*wb+up[C+1]*wc+up[E+1]*we; f2 = up[A+2]*wa+up[B+2]*wb+up[C+2]*wc+up[E+2]*we; }
        var keep = L<3 ? 0 : k; if(!up) keep = k ? 1 : 0; // below 8 px the base stays soft: that's the grain
        o[i*3] = mix(f0, k ? l[0][i*4]/Math.min(1, k) : f0, keep); o[i*3+1] = mix(f1, k ? l[0][i*4+1]/Math.min(1, k) : f1, keep); o[i*3+2] = mix(f2, k ? l[0][i*4+2]/Math.min(1, k) : f2, keep); }
      up = o; uw = l[1]; uh = l[2]; low = o; }
    var near = new Int32Array(W*H).fill(-1); for(i=0;i<W*H;i++) if(see[i]) near[i] = i;
    function pass(x, y, dx, dy){ var xx = x+dx, yy = y+dy; if(xx<0 || yy<0 || xx>=W || yy>=H) return; var m = near[yy*W+xx]; if(m<0) return; var q = y*W+x, c = near[q], d = (m%W-x)*(m%W-x)+((m/W|0)-y)*((m/W|0)-y); if(c<0 || d<(c%W-x)*(c%W-x)+((c/W|0)-y)*((c/W|0)-y)) near[q] = m; }
    for(y=0;y<H;y++){ for(x=0;x<W;x++){ pass(x, y, -1, 0); pass(x, y, 0, -1); pass(x, y, -1, -1); pass(x, y, 1, -1); } for(x=W-1;x>=0;x--) pass(x, y, 1, 0); }
    for(y=H-1;y>=0;y--){ for(x=W-1;x>=0;x--){ pass(x, y, 1, 0); pass(x, y, 0, 1); pass(x, y, 1, 1); pass(x, y, -1, 1); } for(x=0;x<W;x++) pass(x, y, -1, 0); }
    for(i=0;i<W*H;i++) if(hide[i]){ var m = near[i], g = [0, 0, 0]; if(m>=0){ var mx = 2*(m%W)-i%W, my = 2*(m/W|0)-(i/W|0), q = mx>=0 && my>=0 && mx<W && my<H && see[my*W+mx] ? my*W+mx : m; g = [px[q*4]-low[q*3], px[q*4+1]-low[q*3+1], px[q*4+2]-low[q*3+2]]; }
      px[i*4] = low[i*3]+g[0]*0.8; px[i*4+1] = low[i*3+1]+g[1]*0.8; px[i*4+2] = low[i*3+2]+g[2]*0.8; px[i*4+3] = 255; }
  }

  // ---------------------------------------------------------------- drawing
  function shader(t, s){ var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
  var pr = gl.createProgram(); gl.attachShader(pr, shader(gl.VERTEX_SHADER, "#version 300 es\nin vec4 p; uniform vec4 view; out vec2 t; void main(){ t=p.zw; gl_Position=vec4((p.x-view.x)/view.z*2.0-1.0, 1.0-(p.y-view.y)/view.w*2.0, 0.0, 1.0); }"));
  gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, "#version 300 es\nprecision highp float; in vec2 t; uniform sampler2D tex; uniform float a; out vec4 o; void main(){ o=texture(tex,t)*a; }")); gl.linkProgram(pr); gl.useProgram(pr);
  var uView = gl.getUniformLocation(pr, "view"), uA = gl.getUniformLocation(pr, "a"), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  var at = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 16, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

  // ---------------------------------------------------------------- parts
  var parts = [], by = {}, order = [];
  function chainOf(p){ // joints, or a short stand-in while a part has none yet
    var j = (p.joints||[]).slice(); if(!j.length){ var x0 = W, x1 = 0, y0 = H, y1 = 0; (p.poly && p.poly.length ? p.poly : [[0, 0], [W, H]]).forEach(function(q){ x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); j = [[(x0+x1)/2, y1], [(x0+x1)/2, y0]]; }
    if(j.length===1) j.push([j[0][0], j[0][1]-40]); return j;
  }
  function build(){ // cut again: after an outline or the order changed
    parts.forEach(function(q){ gl.deleteTexture(q.tex); }); parts = []; by = {};
    var n = W*H, over = new Uint8Array(n), masks = rig.parts.map(function(p){ return p.hidden ? new Uint8ClampedArray(n) : outline(p.poly); });
    rig.parts.forEach(function(p, k){ if(!(p.poly && p.poly.length>2)) masks.forEach(function(m, j){ if(j!==k && rig.parts[j].poly && rig.parts[j].poly.length>2) for(var i=0;i<n;i++) if(m[i]) masks[k][i] = Math.min(masks[k][i], 255-m[i]); }); }); // a part with no outline is everything left over
    for(var k=rig.parts.length-1;k>=0;k--){
      var p = rig.parts[k], m = masks[k], px = new Uint8ClampedArray(n*4), hide = new Uint8Array(n), see = new Uint8Array(n), any = false, whole = !p.poly || p.poly.length<3, i, x, y, x0 = W, x1 = 0, y0 = H, y1 = 0;
      for(i=0;i<n;i++) if(m[i]){ var own = over[i]<128, al = src[i*4+3]*m[i]/255; px[i*4] = src[i*4]; px[i*4+1] = src[i*4+1]; px[i*4+2] = src[i*4+2];
        if(own){ px[i*4+3] = whole ? al*(1-over[i]/255) : al; if(src[i*4+3]>200 && over[i]===0) see[i] = 1; } else if(!whole && src[i*4+3]>60){ hide[i] = 1; any = true; } }
      if(any) fillHidden(px, hide, see);
      if(any) for(i=0;i<n;i++) if(hide[i]) px[i*4+3] = m[i];
      for(i=0;i<n;i++) if(m[i]>over[i] && src[i*4+3]>60) over[i] = m[i];
      for(y=0;y<H;y++) for(x=0;x<W;x++) if(px[(y*W+x)*4+3]>3){ if(x<x0) x0 = x; if(x>x1) x1 = x; if(y<y0) y0 = y; if(y>y1) y1 = y; }
      if(x1<x0){ x0 = y0 = 0; x1 = y1 = 1; } x0 = Math.max(0, x0-2); y0 = Math.max(0, y0-2); x1 = Math.min(W, x1+3); y1 = Math.min(H, y1+3);
      var w = x1-x0, h = y1-y0, cut = new ImageData(w, h); for(y=0;y<h;y++) cut.data.set(px.subarray(((y+y0)*W+x0)*4, ((y+y0)*W+x1)*4), y*w*4);
      var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cut); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var nx = Math.max(1, Math.ceil(w/CELL)), ny = Math.max(1, Math.ceil(h/CELL)), pt = [], ix = [], id = new Int32Array((nx+1)*(ny+1)).fill(-1), corner = function(a, b){ var q = b*(nx+1)+a; if(id[q]<0){ id[q] = pt.length; pt.push([x0+a/nx*w, y0+b/ny*h, a/nx, b/ny]); } return id[q]; };
      for(var b=0;b<ny;b++) for(var a=0;a<nx;a++){ var full = false; for(y=Math.floor(b/ny*h); y<=Math.min(h-1, Math.ceil((b+1)/ny*h)) && !full; y++) for(x=Math.floor(a/nx*w); x<=Math.min(w-1, Math.ceil((a+1)/nx*w)); x++) if(cut.data[(y*w+x)*4+3]>3){ full = true; break; } if(!full) continue;
        var A = corner(a, b), B = corner(a+1, b), C = corner(a, b+1), E = corner(a+1, b+1); ix.push(A, B, C, B, E, C); }
      parts.unshift(by[p.name] = { p:p, tex:t, pts:pt, ix:new Uint16Array(ix), v:new Float32Array(pt.length*4), cut:cut, box:[x0, y0, w, h] });
    }
    place();
  }
  function project(q, x, y){ // where a point sits along the chain (s) and off it
    var best = 1e9, list = [], c = q.ch, i; for(i=0;i<c.length-1;i++){ var ax = c[i][0], ay = c[i][1], dx = c[i+1][0]-ax, dy = c[i+1][1]-ay, l = Math.hypot(dx, dy)||1e-6, u = ((x-ax)*dx+(y-ay)*dy)/l; if(i>0) u = Math.max(0, u); if(i<c.length-2) u = Math.min(l, u); var d = Math.hypot(x-ax-dx/l*u, y-ay-dy/l*u); list.push([q.sj[i]+u, d]); best = Math.min(best, d); }
    var s = 0, w = 0; list.forEach(function(e){ var k = Math.exp(-(e[1]-best)/5); s += e[0]*k; w += k; }); return s/w;
  }
  function rest(q, s){ var c = q.ch, i = 0; while(i<c.length-2 && s>q.sj[i+1]) i++; var l = q.sj[i+1]-q.sj[i] || 1e-6, u = (s-q.sj[i])/l; return [mix(c[i][0], c[i+1][0], u), mix(c[i][1], c[i+1][1], u), (c[i+1][0]-c[i][0])/l, (c[i+1][1]-c[i][1])/l]; }
  function place(){ // after joints, softness or attachments changed
    parts.forEach(function(q){
      var c = q.ch = chainOf(q.p), sj = q.sj = [0]; for(var i=1;i<c.length;i++) sj.push(sj[i-1]+(Math.hypot(c[i][0]-c[i-1][0], c[i][1]-c[i-1][1])||1)); q.L = sj[sj.length-1]; q.soft = q.p.soft==null ? 16 : +q.p.soft;
      q.up = q.p.on && by[q.p.on] && q.p.on!==q.p.name ? by[q.p.on] : null; q.spin = { x:0, v:0 };
      q.sv = q.pts.map(function(p){ return project(q, p[0], p[1]); }); var lo = -q.soft-2, hi = q.L+2; q.sv.forEach(function(s){ lo = Math.min(lo, s); hi = Math.max(hi, s); }); q.lo = lo; q.hi = hi; q.n = Math.max(24, Math.min(160, Math.ceil((hi-lo)/3))); q.C = new Float32Array((q.n+1)*4); q.R0 = []; for(i=0;i<=q.n;i++) q.R0.push(rest(q, mix(lo, hi, i/q.n)));
    });
    order = []; var seen = {}; function add(q){ if(seen[q.p.name]) return; seen[q.p.name] = 1; if(q.up) add(q.up); order.push(q); } parts.forEach(add);
  }

  // ---------------------------------------------------------------- posing
  function bendCurve(q, a, st){ // the chain's curve for these turns (radians); st: how much longer than painted
    var x = 0, y = 0, ds = (q.hi-q.lo)/q.n, i, k, C = q.C, prev = 0, zero = clamp(Math.round((-q.soft-q.lo)/ds), 0, q.n);
    for(i=0;i<=q.n;i++){ var s = q.lo+i*ds, f = 0; for(k=0;k<q.ch.length-1;k++) if(a[k]) f += a[k]*ss(q.sj[k]-q.soft, q.sj[k]+q.soft, s);
      if(i){ var r = q.R0[i], o = q.R0[i-1], g = mix(1, st, ss(-q.soft, q.soft, s)), v = turn([(r[0]-o[0])*g, (r[1]-o[1])*g], (f+prev)/2); x += v[0]; y += v[1]; } C[i*4] = x; C[i*4+1] = y; C[i*4+2] = f; C[i*4+3] = i ? (f-prev)/ds : 0; prev = f; }
    var ox = q.R0[zero][0]-C[zero*4], oy = q.R0[zero][1]-C[zero*4+1]; for(i=0;i<=q.n;i++){ C[i*4] += ox; C[i*4+1] += oy; }
  }
  function own(q, x, y, s){ // the part's own bend, before what it is attached to
    var u = clamp((s-q.lo)/(q.hi-q.lo)*q.n, 0, q.n-1e-4), i = u|0, t = u-i, C = q.C, A = i*4, B = A+4, R = q.R0[i], S = q.R0[i+1], cx = mix(C[A], C[B], t), cy = mix(C[A+1], C[B+1], t), f = mix(C[A+2], C[B+2], t), cu = mix(C[A+3], C[B+3], t), ox = x-mix(R[0], S[0], t), oy = y-mix(R[1], S[1], t), tx = R[2], ty = R[3], al = ox*tx+oy*ty, d = -ox*ty+oy*tx;
    var in_ = cu*d; if(in_>0.45){ d *= (0.45+0.5*(1-Math.exp(-(in_-0.45)/0.5)))/in_; } // the inside of a bend: squeezed, never folded
    var v = turn([tx*al-ty*d, ty*al+tx*d], f); return [cx+v[0]/(q.fat), cy+v[1]/(q.fat)];
  }
  function warp(q, x, y, s){ // where a point of a part ends up
    if(s==null) s = project(q, x, y); var o = own(q, x, y, s), F = q.F; if(!q.up) return [F[0]+(o[0]-F[2])*F[4]-(o[1]-F[3])*F[5], F[1]+(o[0]-F[2])*F[5]+(o[1]-F[3])*F[4]];
    var w = ss(-q.soft, q.soft, s), r = [F[0]+(o[0]-F[2])*F[4]-(o[1]-F[3])*F[5], F[1]+(o[0]-F[2])*F[5]+(o[1]-F[3])*F[4]]; if(w>=1) return r; var g = warp(q.up, o[0], o[1]); return [mix(g[0], r[0], w), mix(g[1], r[1], w)];
  }
  function solve(pose, dt){ // pose: { root:[x, y, turn], part:{ a:[degrees...], s:stretch, e:[x, y] } }; dt: seconds since the last frame, for the loose parts (0 = still)
    var R = pose.root || [0, 0, 0];
    order.forEach(function(q){
      var o = pose[q.p.name] || {}, a = q.ch.map(function(_, k){ return ((o.a||[])[k]||0)*D; }), st = o.s || 1, J = q.ch[0]; q.fat = Math.sqrt(st);
      if(q.up){ var g = warp(q.up, J[0], J[1]), h = warp(q.up, J[0]+1, J[1]), an = Math.atan2(h[1]-g[1], h[0]-g[0]); q.F = [g[0], g[1], J[0], J[1], Math.cos(an), Math.sin(an), an]; }
      else q.F = [J[0]+R[0], J[1]+R[1], J[0], J[1], Math.cos(R[2]*D), Math.sin(R[2]*D), R[2]*D];
      if(q.p.loose){ // hangs loose: lags behind what it is attached to
        var sp = q.spin, F = q.F, down = q.L*0.7+20; if(dt>0 && q.was){ var vx = (F[0]-q.was[0])/dt, vy = (F[1]-q.was[1])/dt, dir = turn([rest(q, 0)[2], rest(q, 0)[3]], F[6]+sp.x), side = (-vx*-dir[1]-vy*dir[0])/down, n = Math.ceil(dt*240), hh = dt/n, w = 9, va = (F[6]-q.was[2])/dt; while(n--){ sp.v += (-w*w*sp.x-2*0.22*w*sp.v+w*w*0.16*(clamp(side, -6, 6)-va)*q.p.loose)*hh; sp.x += sp.v*hh; } sp.x = clamp(sp.x, -0.9, 0.9); } else if(!dt){ sp.x = sp.v = 0; }
        q.was = [F[0], F[1], F[6]]; for(var k=0;k<q.ch.length-1;k++) a[k] += sp.x*(k ? 0.5 : 0.6); }
      if(q.p.planted && q.ch.length>2){ // the end (joint 3) stays where it was painted, plus o.e
        var E = q.ch[2], tx = E[0]+((o.e||[])[0]||0)-q.F[0], ty = E[1]+((o.e||[])[1]||0)-q.F[1], v = turn([tx, ty], -q.F[6]), T = [v[0]+J[0], v[1]+J[1]], l1 = q.sj[1], l2 = q.sj[2]-l1, reach = (l1+l2)*0.998, dx = T[0]-J[0], dy = T[1]-J[1], d = Math.hypot(dx, dy)||1e-6; if(d>reach){ T = [J[0]+dx/d*reach, J[1]+dy/d*reach]; d = reach; }
        var B = q.ch[1], bend = q.p.knee || (((E[0]-J[0])*(B[1]-J[1])-(E[1]-J[1])*(B[0]-J[0]))>0 ? -1 : 1), c1 = Math.acos(clamp((l1*l1+d*d-l2*l2)/(2*l1*d), -1, 1)), c2 = Math.acos(clamp((l1*l1+l2*l2-d*d)/(2*l1*l2), -1, 1)), r1 = Math.atan2(B[1]-J[1], B[0]-J[0]), r2 = Math.atan2(E[1]-B[1], E[0]-B[0]), n1 = Math.atan2(T[1]-J[1], T[0]-J[0])+c1*bend, n2 = n1-(Math.PI-c2)*bend;
        a[0] = norm(n1-r1); a[1] = norm(n2-r2-a[0]);
        for(var it=0; it<5; it++){ var P = endAt(q, a, st), ex = T[0]-P[0], ey = T[1]-P[1]; if(Math.hypot(ex, ey)<0.05) break; var a0 = a[0], a1 = a[1], e = 0.01; a[0] = a0+e; var X = endAt(q, a, st); a[0] = a0; a[1] = a1+e; var Y = endAt(q, a, st), j11 = (X[0]-P[0])/e, j21 = (X[1]-P[1])/e, j12 = (Y[0]-P[0])/e, j22 = (Y[1]-P[1])/e, det = j11*j22-j12*j21; det += (det<0 ? -1 : 1)*60; a[0] = a0+clamp((ex*j22-ey*j12)/det, -0.3, 0.3); a[1] = a1+clamp((ey*j11-ex*j21)/det, -0.3, 0.3); }
        if(q.ch.length>3) a[2] = -(q.F[6]+a[0]+a[1])+((o.a||[])[2]||0)*D; // the foot stays level
      }
      q.a = a; q.st = st; bendCurve(q, a, st);
    });
  }
  function norm(a){ return Math.atan2(Math.sin(a), Math.cos(a)); }
  function endAt(q, a, st){ bendCurve(q, a, st); return own(q, q.ch[2][0], q.ch[2][1], q.sj[2]); }
  function mesh(){ parts.forEach(function(q){ for(var i=0;i<q.pts.length;i++){ var p = q.pts[i], w = warp(q, p[0], p[1], q.sv[i]); q.v[i*4] = w[0]; q.v[i*4+1] = w[1]; q.v[i*4+2] = p[2]; q.v[i*4+3] = p[3]; } }); }
  function draw(view, only){ // view: [x, y, w, h] of the painting shown in the canvas; only: a part to stand out
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform4fv(uView, view); mesh();
    parts.forEach(function(q){ if(q.p.hidden) return; gl.uniform1f(uA, only && only!==q.p.name ? 0.25 : 1); gl.bindTexture(gl.TEXTURE_2D, q.tex); gl.bufferData(gl.ARRAY_BUFFER, q.v, gl.DYNAMIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, q.ix, gl.DYNAMIC_DRAW); gl.drawElements(gl.TRIANGLES, q.ix.length, gl.UNSIGNED_SHORT, 0); });
  }
  function joints(name){ var q = by[name]; return q ? q.ch.map(function(c, i){ return warp(q, c[0], c[1], q.sj[i]); }) : []; }

  // ---------------------------------------------------------------- moves: keys joined by curves that never overshoot
  function track(k){ var n = k.length, d = [], m = [], i; if(n===1) return function(){ return k[0][1]; }; for(i=0;i<n-1;i++) d.push((k[i+1][1]-k[i][1])/((k[i+1][0]-k[i][0])||1e-6));
    for(i=0;i<n;i++){ if(i===0 || i===n-1 || d[i-1]*d[i]<=0) m.push(0); else { var h0 = k[i][0]-k[i-1][0], h1 = k[i+1][0]-k[i][0], a = 2*h1+h0, b = h1+2*h0; m.push((a+b)/(a/d[i-1]+b/d[i])); } }
    return function(t){ if(t<=k[0][0]) return k[0][1]; if(t>=k[n-1][0]) return k[n-1][1]; var j = 0; while(t>k[j+1][0]) j++; var h = k[j+1][0]-k[j][0], u = (t-k[j][0])/h, u2 = u*u, u3 = u2*u; return (2*u3-3*u2+1)*k[j][1]+(u3-2*u2+u)*h*m[j]+(3*u2-2*u3)*k[j+1][1]+(u3-u2)*h*m[j+1]; }; }
  function mover(move){ // move: { dur, loop, keys:[{ t, pose }] } -> pose at time t
    var keys = move.keys.slice().sort(function(a, b){ return a.t-b.t; }), T = {}; if(!keys.length) return function(){ return {}; };
    if(move.loop && keys[0].t<=0.001 && keys[keys.length-1].t<move.dur-0.001) keys.push({ t:move.dur, pose:keys[0].pose }); // a loop comes back to its first key
    function add(path, get, zero){ var used = keys.some(function(k){ return get(k.pose)!=null; }); if(used) T[path] = track(keys.map(function(k){ var v = get(k.pose); return [k.t, v==null ? zero : v]; })); }
    [0, 1, 2].forEach(function(i){ add("root/r/"+i, function(p){ return p.root && p.root[i]; }, 0); });
    parts.forEach(function(q){ var n = q.p.name; q.ch.forEach(function(_, i){ add(n+"/a/"+i, function(p){ return p[n] && p[n].a && p[n].a[i]; }, 0); }); add(n+"/s/0", function(p){ return p[n] && p[n].s; }, 1); [0, 1].forEach(function(i){ add(n+"/e/"+i, function(p){ return p[n] && p[n].e && p[n].e[i]; }, 0); }); });
    var names = Object.keys(T).map(function(k){ var c = k.split("/"), i = c.pop(), f = c.pop(); return [c.join("/"), f, +i, T[k]]; });
    return function(t){ var P = { root:[0, 0, 0] }; names.forEach(function(n){ var v = n[3](t); if(n[1]==="r") P.root[n[2]] = v; else { var o = P[n[0]] = P[n[0]] || {}; if(n[1]==="s") o.s = v; else (o[n[1]] = o[n[1]] || (n[1]==="e" ? [0, 0] : []))[n[2]] = v; } }); return P; };
  }
  function check(move, fps){ // does it move smoothly and does the skin hold? Reads the exact shape every frame, so it is stricter than looking at a clip
    fps = fps || 60; var at_ = mover(move), n = Math.max(2, Math.round(move.dur*fps)), last = null, steps = [], res = { frames:n, folds:0, stretch:1, foldPart:"", stretchPart:"", pops:[], step:0, stepPart:"", join:0 }, first = null, base = {};
    solve({}, 0); mesh(); parts.forEach(function(q){ base[q.p.name] = Float32Array.from(q.v); });
    if(move.loop) for(var w=0; w<n; w++) solve(at_(w/fps), 1/fps); // let loose parts settle into the loop
    else solve(at_(0), 0);
    for(var i=0;i<=n;i++){ solve(at_(Math.min(move.dur, i/fps)), i || move.loop ? 1/fps : 0); mesh(); var big = 0, who = "", now = parts.map(function(q){ return Float32Array.from(q.v); });
      parts.forEach(function(q, k){ var v = q.v, b = base[q.p.name], bad = 0, e, j; if(last) for(j=0;j<v.length;j+=4){ var d = Math.hypot(v[j]-last[k][j], v[j+1]-last[k][j+1]); if(d>big){ big = d; who = q.p.name; } }
        if(i%3===0){ for(j=0;j<q.ix.length;j+=3){ var A = q.ix[j]*4, B = q.ix[j+1]*4, C = q.ix[j+2]*4, area = (v[B]-v[A])*(v[C+1]-v[A+1])-(v[B+1]-v[A+1])*(v[C]-v[A]); if(area<0) bad++; e = Math.hypot(v[B]-v[A], v[B+1]-v[A+1])/(Math.hypot(b[B]-b[A], b[B+1]-b[A+1])||1); if(e>res.stretch){ res.stretch = e; res.stretchPart = q.p.name; } } bad = bad/(q.ix.length/3||1)*100; if(bad>res.folds){ res.folds = bad; res.foldPart = q.p.name; } } });
      if(last){ steps.push(big/H*100); if(steps[steps.length-1]>res.step){ res.step = steps[steps.length-1]; res.stepPart = who; } } else first = now; last = now; }
    steps.forEach(function(s, i){ var near = [i-2, i-1, i+1, i+2].filter(function(j){ return j>=0 && j<steps.length; }).map(function(j){ return steps[j]; }).sort(function(a, b){ return a-b; }); var m = near[near.length>>1]; if(s>0.35 && s>2.6*Math.max(m, 0.08)) res.pops.push((i+1)/fps); });
    if(move.loop) parts.forEach(function(q, k){ for(var j=0;j<q.v.length;j+=4) res.join = Math.max(res.join, Math.hypot(last[k][j]-first[k][j], last[k][j+1]-first[k][j+1])/H*100); });
    res.steps = steps; solve({}, 0); return res;
  }
  build();
  return { W:W, H:H, build:build, place:place, solve:solve, draw:draw, joints:joints, mover:mover, check:check, warp:function(n, x, y){ return warp(by[n], x, y); }, part:function(n){ return by[n]; }, parts:function(){ return parts; } };
}

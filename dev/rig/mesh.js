/* Shared by the bending climbers (dev only): small maths, the bending-limb ribbon, and a tiny WebGL2 mesh drawer. */
function CruxMesh(canvas, parts, images){
  "use strict";
  var gl = canvas.getContext("webgl2", { alpha:true, premultipliedAlpha:true, antialias:true, preserveDrawingBuffer:true });
  if(!gl) throw new Error("WebGL2 is not available");
  var PI = Math.PI, PT = parts.parts;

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
  if(parts.eyes) gl.uniform4fv(U.eye, [].concat(parts.eyes[0], parts.eyes[1]));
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
  function begin(view, lids){
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4fv(U.view, view); gl.uniform3fv(U.lids, lids || [0, 0, 0]);
  }
  return { clamp:clamp, mix:mix, ss:ss, rot:rot, track:track, spring:spring, pull:pull, ribbon:ribbon, send:send, part:part, limb:limb, begin:begin };
}

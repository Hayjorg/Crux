// node dev/rig/film-climb.js out.mp4 : films dev/climb-rework.html one exact 1/60 s step at a time: the whole climb, then close up, then close up in slow motion. Needs Playwright and ffmpeg.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '../..'), out = path.resolve(process.argv[2] || 'climb.mp4');
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', { '.html':'text/html', '.js':'text/javascript', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg' }[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const b = await chromium.launch({ args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage(); pg.on('pageerror', e => console.log('page error:', e.message));
  await pg.goto(`http://localhost:${srv.address().port}/dev/climb-rework.html`); await pg.waitForFunction(() => window.lab);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio:['pipe', 'inherit', 'inherit'] });
  const MOVE = 1.15, REST = 0.10; let time = 0;
  const run = async (from, to, before, after, speed, close, label) => {
    const secs = before+(to-from)*(MOVE+REST)+after; let cam = null;
    for (let i = 0; i < Math.round(secs*60/speed); i++) {
      const t = i/60*speed, q = Math.min((to-from), Math.max(0, (t-before)/(MOVE+REST))), n = Math.floor(q), m = from+n+Math.min(1, (q-n)*(MOVE+REST)/MOVE); time += speed/60;
      const u = await pg.evaluate(([m, dt, time, close, label, first]) => { const L = lab, V = L.view;
        if (close) { const P = CLIMB.pose(m), z = 2.1, k = 0.44, a = 9*Math.PI/180, x = 165+P.x*0.3*k*Math.cos(a)-(P.y-120)*k*Math.sin(a), y = 985+(P.y-120)*k*Math.cos(a); window.cam = first ? [x, y] : [cam[0]+(x-cam[0])*Math.min(1, dt*5), cam[1]+(y-cam[1])*Math.min(1, dt*5)]; V[2] = z; V[0] = Math.max(0, cam[0]-L.W/2/z); V[1] = cam[1]-L.H/2/z; }
        else { V[0] = 0; V[1] = 40; V[2] = 1.125; }
        if (first) L.set(m); L.scene(-1, 7); L.step(m, dt, time);
        const c = window.shotC || (window.shotC = document.createElement('canvas')); c.width = L.W; c.height = L.H; const g = c.getContext('2d'); g.drawImage(L.bg, 0, 0); g.drawImage(L.gl, 0, 0);
        if (label) { g.font = '600 26px sans-serif'; g.fillStyle = 'rgba(30,18,8,.7)'; const w = g.measureText(label).width; g.fillRect(20, L.H-64, w+28, 44); g.fillStyle = '#fff'; g.fillText(label, 34, L.H-33); }
        return c.toDataURL('image/jpeg', 0.94).split(',')[1]; }, [m, speed/60, time, close, label, i === 0]);
      await new Promise(ok => ff.stdin.write(Buffer.from(u, 'base64'), ok));
    } };
  await run(0, 5, 0.7, 0.9, 1, false, '');
  await run(1, 4, 0.3, 0.4, 1, true, 'close up');
  await run(1, 3, 0.1, 0.2, 0.35, true, 'slow motion');
  await new Promise(ok => { ff.on('close', ok); ff.stdin.end(); }); await b.close(); srv.close();
})();

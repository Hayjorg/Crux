// node dev/rig/film_climb.js outdir : films dev/bend-climb-lab.html one exact 1/60 s step at a time. Writes new.mp4 (climbing with a
// still camera, for motion-check.py) and frames/ (JPEGs with the camera following: normal speed, then slow). Needs Playwright and ffmpeg.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '../..'), out = path.resolve(process.argv[2] || '.');
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', { '.html':'text/html', '.js':'text/javascript', '.json':'application/json', '.png':'image/png' }[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(ok => srv.listen(0, ok)); fs.rmSync(out+'/frames', { recursive:true, force:true }); fs.mkdirSync(out+'/frames', { recursive:true });
  const b = await chromium.launch({ args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async w => { const pg = await b.newPage(); pg.on('pageerror', e => console.log('page error:', e.message)); await pg.addInitScript(() => { window.BEND_FIXED = true; });
    await pg.goto(`http://localhost:${srv.address().port}/dev/bend-climb-lab.html`); await pg.waitForFunction(() => window.climbLab); await pg.evaluate(w => climbLab.size(w), w); return pg; };
  const shot = (pg, dt, act) => pg.evaluate(([dt, act]) => { if (act !== null) climbLab.rig.climb(act); climbLab.step(dt); climbLab.draw(); return climbLab.canvas.toDataURL('image/jpeg', 0.93).split(',')[1]; }, [dt, act]);
  const still = (async () => { const pg = await open(460), p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', path.join(out, 'new.mp4')], { stdio:['pipe', 'inherit', 'inherit'] });
    await pg.evaluate(() => { climbLab.view.splice(0, 4, -80, -300, 800, 1200); climbLab.size(460); climbLab.fixCamera(200); });
    for (let i = 0; i < 390; i++) await new Promise(async ok => p.stdin.write(Buffer.from(await shot(pg, 1/60, i === 50 ? 0.85 : i === 310 ? 0 : null), 'base64'), ok));
    await new Promise(ok => { p.on('close', ok); p.stdin.end(); }); })();
  const follow = (async () => { const pg = await open(620); await pg.evaluate(() => { climbLab.view.splice(0, 4, -20, -45, 680, 900); climbLab.size(620); });
    for (let i = 0; i < 700; i++) fs.writeFileSync(`${out}/frames/${String(i).padStart(4, '0')}.jpg`, Buffer.from(await shot(pg, i < 420 ? 1/60 : 0.3/60, i === 40 ? 0.85 : i === 330 ? 0 : i === 420 ? 0.85 : null), 'base64')); })();
  await Promise.all([still, follow]); await b.close(); srv.close();
})();

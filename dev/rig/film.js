// node dev/rig/film.js outdir : films dev/bend-lab.html one exact 1/60 s step at a time, so the clip shows the real motion
// and not this computer's speed. Writes compare.mp4 (both, normal then slow, then the knees) and old.mp4 / new.mp4
// (each side alone, normal speed) for motion-check.py. Needs Playwright and ffmpeg.
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '../..'), out = path.resolve(process.argv[2] || '.');
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', { '.html':'text/html', '.js':'text/javascript', '.json':'application/json', '.png':'image/png' }[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); });
const enc = (name, crf) => { const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', crf, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, name)], { stdio:['pipe', 'inherit', 'inherit'] });
  return { write:b => new Promise(ok => p.stdin.write(b, ok)), end:() => new Promise(ok => { p.on('close', ok); p.stdin.end(); }) }; };
(async () => {
  await new Promise(ok => srv.listen(0, ok));
  const b = await chromium.launch({ args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage();
  pg.on('pageerror', e => console.log('page error:', e.message));
  await pg.addInitScript(() => { window.BEND_FIXED = true; });
  await pg.goto(`http://localhost:${srv.address().port}/dev/bend-lab.html`); await pg.waitForFunction(() => window.bendLab);
  await pg.evaluate(() => {
    const L = bendLab, o = document.getElementById('old'), n = document.getElementById('new'), s = document.createElement('canvas'); s.width = 1136; s.height = 880; const x = s.getContext('2d');
    const one = document.createElement('canvas'); one.width = 560; one.height = 800; const y = one.getContext('2d');
    window.shoot = (label, singles) => { L.draw(); x.fillStyle = '#cfc3af'; x.fillRect(0, 0, 1136, 880);
      [[o, 4, 'In the app today'], [n, 572, 'Bending test']].forEach(([c, X, t]) => { x.fillStyle = '#ded3c1'; x.fillRect(X, 4, 560, 872); x.drawImage(c, X, 66); x.fillStyle = '#33281f'; x.font = '600 30px sans-serif'; x.fillText(t, X+20, 46); });
      if (label) { x.font = '500 24px sans-serif'; x.fillStyle = '#8a4a12'; x.fillText(label, 960, 45); }
      const r = [s.toDataURL('image/jpeg', 0.95).split(',')[1]];
      if (singles) for (const c of [o, n]) { y.fillStyle = '#ded3c1'; y.fillRect(0, 0, 560, 800); y.drawImage(c, 0, 0); r.push(one.toDataURL('image/jpeg', 0.95).split(',')[1]); }
      return r; };
  });
  const main = enc('compare.mp4', '19'), so = enc('old.mp4', '14'), sn = enc('new.mp4', '14');
  const run = async (secs, speed, label, pumpAt, singles, view) => { if (view) await pg.evaluate(v => v.forEach((a, i) => bendLab.view[i] = a), view);
    for (let i = 0; i < Math.round(secs*60); i++) { const r = await pg.evaluate(([d, l, p, s]) => { if (p) bendLab.pump(); bendLab.step(d); return shoot(l, s); }, [speed/60, label, pumpAt !== null && i === Math.round(pumpAt*60), singles]);
      await main.write(Buffer.from(r[0], 'base64')); if (singles) { await so.write(Buffer.from(r[1], 'base64')); await sn.write(Buffer.from(r[2], 'base64')); } } };
  await run(7.6, 1, '', 4.2, true);
  await run(6.8, 0.3, 'slow motion', 0.2, false);
  await run(1.2, 1, '', null, false);
  await run(5.6, 0.3, 'knees, slow', 0.1, false, [190, 478, 310, 443]);
  await main.end(); await so.end(); await sn.end(); await b.close(); srv.close();
})();

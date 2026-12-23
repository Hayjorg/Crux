// node shot.js out.png t1,t2,... : a contact sheet of the move at those seconds (-1 = standing). Needs Playwright.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
(async () => {
  const dir = __dirname, P = JSON.parse(fs.readFileSync(dir+'/parts/parts.json')), imgs = {};
  for (const n in P.parts) imgs[n] = 'data:image/png;base64,'+fs.readFileSync(`${dir}/parts/${n}.png`).toString('base64');
  const b = await chromium.launch({ args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage();
  pg.on('console', m => console.log(m.text())); pg.on('pageerror', e => console.log('ERR', e.message));
  await pg.setContent('<canvas id=c width=640 height=960></canvas>'); await pg.addScriptTag({ path:dir+'/mesh.js' }); await pg.addScriptTag({ path:dir+'/rig.js' });
  const url = await pg.evaluate(async ({ P, imgs, ts, cols, crop }) => {
    const I = {}; for (const n in imgs) { I[n] = new Image(); I[n].src = imgs[n]; await I[n].decode(); }
    const c = document.getElementById('c'), rig = CruxRig(c, P, I), rows = Math.ceil(ts.length/cols), s = document.createElement('canvas');
    const [X, Y, W, H] = crop; s.width = cols*W; s.height = rows*H; const x = s.getContext('2d'); x.fillStyle = '#c9bda9'; x.fillRect(0, 0, s.width, s.height);
    let now = 0; rig.step(0.5); let first = true;
    ts.forEach((t, i) => { if (t >= 0) { if (first) { rig.pump(); first = false; } while (now < t) { const d = Math.min(1/120, t-now); rig.step(d); now += d; } }
      rig.draw(); x.drawImage(c, X, Y, W, H, (i%cols)*W, Math.floor(i/cols)*H, W, H); x.fillStyle = '#333'; x.font = '18px sans-serif'; x.fillText(t, (i%cols)*W+6, Math.floor(i/cols)*H+20); });
    return s.toDataURL('image/png');
  }, { P, imgs, ts:process.argv[3].split(',').map(Number), cols:+(process.argv[4]||4), crop:(process.argv[5]||'60,120,520,740').split(',').map(Number) });
  fs.writeFileSync(process.argv[2], Buffer.from(url.split(',')[1], 'base64')); await b.close();
})();

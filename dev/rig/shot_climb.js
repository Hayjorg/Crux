// node shot_climb.js out.png s1,s2,... [cols] : contact sheet of the wall climb at those points of the climb. Needs Playwright.
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const dir = __dirname, P = JSON.parse(fs.readFileSync(dir+'/parts-back/parts.json')), imgs = {};
  for (const n in P.parts) imgs[n] = 'data:image/png;base64,'+fs.readFileSync(`${dir}/parts-back/${n}.png`).toString('base64');
  const b = await chromium.launch({ args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage();
  pg.on('pageerror', e => console.log('ERR', e.message)); await pg.setContent('<canvas id=c width=640 height=1000></canvas>');
  for (const f of ['mesh.js', 'climb.js']) await pg.addScriptTag({ path:dir+'/'+f });
  const r = await pg.evaluate(async ({ P, imgs, ts, cols }) => {
    const I = {}; for (const n in imgs) { I[n] = new Image(); I[n].src = imgs[n]; await I[n].decode(); }
    const c = document.getElementById('c'), rig = CruxClimb(c, P, I), rows = Math.ceil(ts.length/cols), W = 480, H = 750, s = document.createElement('canvas'); s.width = cols*W; s.height = rows*H;
    const x = s.getContext('2d'), out = []; x.fillStyle = '#c9b59a'; x.fillRect(0, 0, s.width, s.height);
    ts.forEach((t, i) => { rig.set(t); rig.step(1/60); const cam = Math.round(t)*rig.RISE; rig.draw([-20, -40, 680, 1062], cam); const X = (i%cols)*W, Y = Math.floor(i/cols)*H, k = W/680;
      x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip();
      for (let n = -3; n < 8; n++) for (const sd of [-1, 1]) for (const [kind, col] of [['hand', '#b5462f'], ['foot', '#3f6f8f']]) { const h = rig.holds[kind](sd, n), px = X+(320+h.x+20)*k, py = Y+(592-(h.y-cam)+40)*k; x.fillStyle = col; x.beginPath(); x.ellipse(px, py+6, 26, 13, 0, 0, 7); x.fill(); }
      x.drawImage(c, X, Y, W, H); x.restore(); x.fillStyle = '#222'; x.font = '18px sans-serif'; x.fillText(t, X+8, Y+22); out.push(+rig.state().stretch.toFixed(3)); });
    return [s.toDataURL('image/png'), out];
  }, { P, imgs, ts:process.argv[3].split(',').map(Number), cols:+(process.argv[4]||4) });
  fs.writeFileSync(process.argv[2], Buffer.from(r[0].split(',')[1], 'base64')); console.log('limb stretch', r[1].join(' ')); await b.close();
})();

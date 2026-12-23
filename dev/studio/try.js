// node dev/studio/try.js : opens every rig in dev/studio/rigs in the studio and runs the motion check on each of its moves. Needs Playwright with Chromium.
var chromium = require("playwright").chromium, spawn = require("child_process").spawn, fs = require("fs"), path = require("path"), PORT = 8798;
(async function(){
  var srv = spawn(process.execPath, [path.join(__dirname, "../serve.js"), String(PORT)]), bad = 0; await new Promise(function(r){ setTimeout(r, 600); });
  var b = await chromium.launch({ args:["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  try {
    for(var f of fs.readdirSync(path.join(__dirname, "rigs"))){ var name = f.replace(".json", ""), pg = await b.newPage(); pg.on("pageerror", function(e){ bad++; console.log("page error:", e.message); });
      await pg.goto("http://localhost:"+PORT+"/dev/bend-studio.html?rig="+name); await pg.waitForFunction(function(){ return window.studio && window.studio.rig(); });
      var out = await pg.evaluate(function(){ return Object.keys(studio.rig().moves).map(function(m){ studio.set({ move:m, t:0 }); var c = studio.check(); delete c.steps; c.move = m; return c; }); });
      out.forEach(function(c){ var ok = !c.pops.length && c.folds<1.5 && c.stretch<1.9 && c.join<0.5; if(!ok) bad++; console.log((ok ? "good  " : "LOOK  ")+name+" / "+c.move+": "+c.pops.length+" jumps, folded "+c.folds.toFixed(1)+"%"+(c.foldPart ? " ("+c.foldPart+")" : "")+", stretched "+c.stretch.toFixed(2)+"x ("+c.stretchPart+"), fastest "+c.step.toFixed(1)+"% a frame"); }); await pg.close(); }
  } finally { await b.close(); srv.kill(); } process.exit(bad ? 1 : 0);
})();

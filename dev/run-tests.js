// Runs dev/tests.html in a headless Chrome (or Edge) and exits 0 when every check passes.
// No packages to install: Node 22 or newer and a Chrome-family browser are enough.
//   node dev/run-tests.js                 the whole suite
//   node dev/run-tests.js "Home perch"    only the tests whose name contains this
// Set CHROME=/path/to/browser if it is somewhere unusual.
var fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), cp = require("child_process");
var ONLY = process.argv[2] || "", LIMIT_MS = 50 * 60 * 1000;
if(typeof WebSocket !== "function"){ console.error("Needs Node 22 or newer (this is " + process.version + ")."); process.exit(2); }

function findBrowser(){
  var pf = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean);
  var list = [process.env.CHROME, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  pf.forEach(function(d){ list.push(path.join(d, "Google/Chrome/Application/chrome.exe"), path.join(d, "Microsoft/Edge/Application/msedge.exe")); });
  return list.filter(Boolean).find(function(p){ return fs.existsSync(p); });
}
function freePort(){ return new Promise(function(ok){ var s = net.createServer(); s.listen(0, "127.0.0.1", function(){ var p = s.address().port; s.close(function(){ ok(p); }); }); }); }
function sleep(ms){ return new Promise(function(ok){ setTimeout(ok, ms); }); }
async function waitFor(fn, what){ for(var i = 0; i < 150; i++){ try{ var v = await fn(); if(v) return v; }catch(e){} await sleep(100); } throw new Error("timed out waiting for " + what); }

(async function(){
  var browser = findBrowser();
  if(!browser) throw new Error("No Chrome or Edge found. Set CHROME=/path/to/it.");
  var port = await freePort(), profile = fs.mkdtempSync(path.join(os.tmpdir(), "crux-tests-")), server, chrome, ws;
  try{
    server = cp.spawn(process.execPath, [path.join(__dirname, "serve.js"), String(port)], { stdio:"ignore" });
    await waitFor(async function(){ return (await fetch("http://localhost:" + port + "/dev/tests.html")).ok; }, "the local server");
    var args = ["--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile, "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--window-size=1100,900", "about:blank"];
    // Build machines have no graphics card: draw WebGL (the climber on the wall) in software.
    // --disable-gpu-compositing: without it the whole page is also composited through that software GPU, which held the app to about
    // 27 frames a second (13 in busy scenes) and made the motion tests fail at random; Chrome's own software compositor gives a steady 60
    // (measured on GitHub's ubuntu-latest, 2026-12-27). WebGL itself still runs on SwiftShader.
    if(process.env.CI) args.unshift("--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-gpu-compositing");
    chrome = cp.spawn(browser, args, { stdio:"ignore" });
    var debugPort = await waitFor(function(){ return fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; }, "the browser");
    var page = await waitFor(async function(){ return (await (await fetch("http://127.0.0.1:" + debugPort + "/json/list")).json()).find(function(t){ return t.type === "page"; }); }, "a tab");
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise(function(ok, no){ ws.onopen = ok; ws.onerror = no; });
    var id = 0, waiting = {};
    ws.onmessage = function(m){ var d = JSON.parse(m.data); if(waiting[d.id]){ waiting[d.id](d); delete waiting[d.id]; } };
    ws.onclose = function(){ console.error("The browser closed early."); process.exit(1); };
    function send(method, params){ return new Promise(function(ok){ waiting[++id] = ok; ws.send(JSON.stringify({ id:id, method:method, params:params })); }); }
    async function evaluate(expression){ var r = await send("Runtime.evaluate", { expression:expression, returnByValue:true }); return r.result && r.result.result && r.result.result.value; }
    await send("Page.navigate", { url:"http://localhost:" + port + "/dev/tests.html" + (ONLY ? "?only=" + encodeURIComponent(ONLY) : "") });
    var seen = 0, start = Date.now(), title = "";
    while(Date.now() - start < LIMIT_MS){
      await sleep(2000);
      var rows = await evaluate("[].slice.call(document.querySelectorAll('#results li:not(.run)'), " + seen + ").map(function(li){ return [li.className, li.querySelector('.name').textContent, li.querySelector('.detail').textContent]; })") || [];
      rows.forEach(function(r){ if(r[0] !== "pass") console.log(r[0].toUpperCase() + "  " + r[1] + (r[2] ? "\n      " + r[2] : "")); });
      if(Math.floor((seen + rows.length) / 50) > Math.floor(seen / 50)) console.log("... " + (seen + rows.length) + " checks done");
      seen += rows.length;
      title = await evaluate("document.title") || "";
      if(/Crux tests: (PASS|FAIL)/.test(title)) break;
    }
    console.log(title || "no result");
    process.exitCode = /Crux tests: PASS/.test(title) ? 0 : 1;
  } finally {
    if(ws){ ws.onclose = null; ws.close(); }
    if(chrome) chrome.kill();
    if(server) server.kill();
    await sleep(500);
    try{ fs.rmSync(profile, { recursive:true, force:true }); }catch(e){}
  }
})().catch(function(e){ console.error(e.message || e); process.exit(1); });

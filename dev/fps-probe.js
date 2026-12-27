// TEMPORARY (branch probe/ci-frame-rate only): how many display frames a second does headless Chrome give the app on this machine, per flag set?
var fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), cp = require("child_process");
function sleep(ms){ return new Promise(function(ok){ setTimeout(ok, ms); }); }
function freePort(){ return new Promise(function(ok){ var s = net.createServer(); s.listen(0, "127.0.0.1", function(){ var p = s.address().port; s.close(function(){ ok(p); }); }); }); }
async function waitFor(fn){ for(var i = 0; i < 150; i++){ try{ var v = await fn(); if(v) return v; }catch(e){} await sleep(100); } throw new Error("timeout"); }
var BASE = ["--headless=new", "--remote-debugging-port=0", "--no-first-run", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--window-size=1100,900", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
var BG = ["--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding"];
var SETS = { current:[], antiThrottle:BG, antiThrottleNoVsync:BG.concat(["--disable-gpu-vsync", "--disable-frame-rate-limit"]), noGpuCompositing:BG.concat(["--disable-gpu-compositing"]) };
(async function(){
  var port = await freePort(), server = cp.spawn(process.execPath, [path.join(__dirname, "serve.js"), String(port)], { stdio:"ignore" });
  await waitFor(async function(){ return (await fetch("http://localhost:" + port + "/crux.html")).ok; });
  console.log("cores", os.cpus().length, os.cpus()[0].model);
  for(var name in SETS){ for(var url of ["/crux.html", "/dev/tests.html?only=Smooth%20motion"]){
    var profile = fs.mkdtempSync(path.join(os.tmpdir(), "fps-")), chrome = cp.spawn("/usr/bin/google-chrome", BASE.concat(SETS[name], ["--user-data-dir=" + profile, "about:blank"]), { stdio:"ignore" });
    try{
      var dp = await waitFor(function(){ return fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; });
      var page = await waitFor(async function(){ return (await (await fetch("http://127.0.0.1:" + dp + "/json/list")).json()).find(function(t){ return t.type === "page"; }); });
      var ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(function(ok){ ws.onopen = ok; });
      var id = 0, wait = {}; ws.onmessage = function(m){ var d = JSON.parse(m.data); if(wait[d.id]){ wait[d.id](d); delete wait[d.id]; } };
      function send(method, params){ return new Promise(function(ok){ wait[++id] = ok; ws.send(JSON.stringify({ id:id, method:method, params:params })); }); }
      await send("Page.navigate", { url:"http://localhost:" + port + url }); await sleep(url.indexOf("tests")>0 ? 12000 : 4000);
      var r = await send("Runtime.evaluate", { awaitPromise:true, returnByValue:true, expression:"new Promise(function(ok){ var n=0,t0=performance.now(),gaps=[],last=t0; function f(t){ n++; gaps.push(t-last); last=t; if(t-t0<3000) requestAnimationFrame(f); else { gaps.sort(function(a,b){return a-b;}); ok({ fps:Math.round(n/((t-t0)/1000)), median:Math.round(gaps[gaps.length>>1]), p95:Math.round(gaps[Math.floor(gaps.length*0.95)]), vis:document.visibilityState }); } } requestAnimationFrame(f); })" });
      console.log(name.padEnd(22), url.padEnd(38), JSON.stringify(r.result && r.result.result && r.result.result.value));
      ws.close();
    } catch(e){ console.log(name, url, "error", e.message); }
    chrome.kill(); await sleep(500);
  } }
  server.kill();
})();

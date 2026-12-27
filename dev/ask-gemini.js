// A second opinion from the free Gemini API, from any terminal. No packages: Node 18+.
//   node dev/ask-gemini.js "question"
//   node dev/ask-gemini.js "review this for layout bugs" shot.png dev/serve.js
//   node dev/ask-gemini.js --models            list the models this key can use
// Options: --model <name>   (default: GEMINI_MODEL, else gemini-flash-latest)
// The key is read from GEMINI_API_KEY, or from ~/.gemini/.env. It is never printed.
// Free tier: Google may use what you send to improve its products. Public code only; no personal data.
var fs = require("fs"), os = require("os"), path = require("path");
var API = "https://generativelanguage.googleapis.com/v1beta/";
var IMAGES = { ".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".webp":"image/webp" };
var FALLBACKS = ["gemini-3-flash-preview", "gemini-2.5-flash", "gemini-flash-lite-latest"];
var SECRET = /(^|[\\/])(\.env[^\\/]*|.*\.(pem|key|p12)|auth\.json|credentials[^\\/]*|crux-backup[^\\/]*)$/i;

function die(msg){ console.error(msg); process.exit(1); }
function key(){
  if(process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  try{
    var m = /^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*["']?([^"'\r\n]+)/m.exec(fs.readFileSync(path.join(os.homedir(), ".gemini", ".env"), "utf8"));
    if(m) return m[1].trim();
  }catch(e){}
  die("No GEMINI_API_KEY in the environment or ~/.gemini/.env (get a free one at aistudio.google.com).");
}
async function call(url, body){
  for(var t = 0; ; t++){
    var res;
    try{ res = await fetch(API + url, { method:body ? "POST" : "GET", headers:{ "x-goog-api-key":key(), "content-type":"application/json" }, body:body && JSON.stringify(body), signal:AbortSignal.timeout(150000) }); }
    catch(err){ var slow = new Error("Gemini didn't answer: " + (err.cause && err.cause.message || err.message)); slow.busy = true; throw slow; }
    if(res.ok) return res.json();
    var text = await res.text();
    if((res.status === 429 || res.status >= 500) && t < 2){ await new Promise(function(ok){ setTimeout(ok, 20000 * (t + 1)); }); continue; }
    var msg = text; try{ msg = JSON.parse(text).error.message; }catch(e){}
    var e = new Error("Gemini " + res.status + ": " + msg.slice(0, 400)); e.busy = res.status === 429 || res.status >= 500; throw e;
  }
}
(async function(){
  var args = process.argv.slice(2), model = process.env.GEMINI_MODEL || "gemini-flash-latest";
  if(args[0] === "--models"){
    var list = await call("models?pageSize=200");
    return console.log(list.models.filter(function(m){ return (m.supportedGenerationMethods || []).indexOf("generateContent") > -1; }).map(function(m){ return m.name.replace("models/", ""); }).join("\n"));
  }
  var i = args.indexOf("--model");
  if(i > -1){ model = args[i + 1]; args.splice(i, 2); }
  if(!args.length) die('Usage: node dev/ask-gemini.js [--model name] "question" [files...]');
  var parts = [{ text:args[0] }];
  args.slice(1).forEach(function(f){
    if(SECRET.test(path.resolve(f))) die("Not sending " + f + ": it looks like a secret or a save file.");
    var type = IMAGES[path.extname(f).toLowerCase()];
    if(type) parts.push({ inline_data:{ mime_type:type, data:fs.readFileSync(f).toString("base64") } });
    else parts.push({ text:"\n--- file: " + path.basename(f) + " ---\n" + fs.readFileSync(f, "utf8") });
  });
  var out;
  // A busy or used-up model falls back to the next one instead of failing the job.
  var tries = [model].concat(FALLBACKS.filter(function(m){ return m !== model; }));
  for(var n = 0; ; n++){
    try{ out = await call("models/" + encodeURIComponent(tries[n]) + ":generateContent", { contents:[{ role:"user", parts:parts }] }); model = tries[n]; break; }
    catch(e){ if(!e.busy || n === tries.length - 1) throw e; console.error("[" + tries[n] + " is busy; trying " + tries[n + 1] + "]"); }
  }
  var cand = (out.candidates || [])[0];
  var answer = cand && cand.content && (cand.content.parts || []).map(function(p){ return p.text || ""; }).join("");
  if(!answer) die("No answer (" + ((cand && cand.finishReason) || "blocked") + ").");
  console.log(answer);
  if(out.usageMetadata) console.error("[" + model + ", " + out.usageMetadata.totalTokenCount + " tokens, free tier]");
})().catch(function(e){ die(e.message || String(e)); });

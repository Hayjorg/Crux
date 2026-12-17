// Local static server for Crux that also answers /_blob/<id> like the published page does.
// dev/tests.html runs the app in a srcdoc frame, where it asks for uploaded copies (/_blob/<id>);
// a plain static server 404s those. Here each id is served from its file in assets/, read from crux.html.
// Run: node dev/serve.js [port]   (default 8765, this machine only)
var http = require("http"), fs = require("fs"), path = require("path");
var ROOT = path.resolve(__dirname, ".."), PORT = Number(process.argv[2]) || 8765;
var TYPES = { ".html":"text/html; charset=utf-8", ".js":"text/javascript", ".css":"text/css", ".json":"application/json", ".webmanifest":"application/manifest+json", ".png":"image/png", ".jpg":"image/jpeg", ".webp":"image/webp", ".svg":"image/svg+xml" };
var blobs = {}, stamp = 0;
function blobFiles(){ // re-read when crux.html changes
  var file = path.join(ROOT, "crux.html"), t = fs.statSync(file).mtimeMs;
  if(t===stamp) return blobs;
  var src = fs.readFileSync(file, "utf8"), m, call = /asset\("([^"]+)",\s*"([0-9a-f]{32})"/g;
  blobs = {}; stamp = t;
  while((m = call.exec(src))) blobs[m[2]] = m[1];
  [["CLIMBER_VARIANT_BLOB", "mascot/climber/variants/"], ["OUTFIT_BLOB", "outfit/"]].forEach(function(mp){
    var i = src.indexOf("var "+mp[0]+" = {"); if(i<0) return;
    var body = src.slice(i, src.indexOf("};", i)), row = /"([a-z0-9\/-]+)":\s*"([0-9a-f]{32})"/g;
    while((m = row.exec(body))) blobs[m[2]] = mp[1]+m[1]+".png";
  });
  return blobs;
}
http.createServer(function(req, res){
  var p, b; try{ p = decodeURIComponent(req.url.split(/[?#]/)[0]); }catch(e){ res.writeHead(400); return res.end(); }
  if((b = /^\/_blob\/([0-9a-f]{32})$/.exec(p))) p = "/assets/"+(blobFiles()[b[1]] || "unknown-blob-id");
  var file = path.resolve(ROOT, "."+path.posix.normalize(p));
  if(file.indexOf(ROOT+path.sep)!==0){ res.writeHead(403); return res.end(); }
  fs.readFile(file, function(err, data){
    if(err){ res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type":TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control":"no-store" }); res.end(data);
  });
}).listen(PORT, "localhost", function(){ console.log("Crux: http://localhost:"+PORT+"/crux.html  tests: http://localhost:"+PORT+"/dev/tests.html"); });

// Hands a folder of small jobs to Codex, one branch and worktree each, then leaves them for review.
// Mac or Windows, Node 18+, git and a signed-in Codex CLI. Nothing is committed, pushed or merged.
//   node dev/codex-queue.js <jobs-folder> [--repo <path>] [--base origin/main] [--parallel 3]
// Each job is <name>.md in the folder: a plain description of ONE change. It becomes branch job/<name>.
// An optional _rules.md in the same folder is put in front of every job.
// Results land in <jobs-folder>/out/: <name>.txt (Codex's summary), <name>.log, and summary.md.
var fs = require("fs"), path = require("path"), cp = require("child_process");
var args = process.argv.slice(2), opt = { repo:".", base:"origin/main", parallel:"3" }, jobsDir = null;
for(var i = 0; i < args.length; i++){ var m = /^--(repo|base|parallel)$/.exec(args[i]); if(m) opt[m[1]] = args[++i]; else jobsDir = args[i]; }
if(!jobsDir || !fs.existsSync(jobsDir)){ console.error("Usage: node dev/codex-queue.js <jobs-folder> [--repo path] [--base ref] [--parallel n]"); process.exit(2); }
jobsDir = path.resolve(jobsDir);
var repo = path.resolve(opt.repo), out = path.join(jobsDir, "out"), trees = path.join(out, "worktrees");
fs.mkdirSync(trees, { recursive:true });
function git(dir, a){ return cp.execFileSync("git", ["-C", dir].concat(a), { encoding:"utf8", stdio:["ignore","pipe","pipe"] }).trim(); }
var rulesFile = path.join(jobsDir, "_rules.md");
var rules = fs.existsSync(rulesFile) ? fs.readFileSync(rulesFile, "utf8") :
  "Make ONE small change. Read AGENTS.md first if there is one. Smallest diff that works, existing code style, no refactors, no git commands.\nAdd or update a focused test if the project has tests. End with 3 short lines: what changed, what was tested, anything uncertain.";
var queue = fs.readdirSync(jobsDir).filter(function(f){ return /\.md$/.test(f) && f[0] !== "_"; }).sort().map(function(f){ return f.slice(0, -3); });
var results = [], limited = false;

function run(name){
  return new Promise(function(done){
    var tree = path.join(trees, name), branch = "job/" + name, log = path.join(out, name + ".log"), last = path.join(out, name + ".txt");
    try{ git(repo, ["worktree", "add", "-q", "-b", branch, tree, opt.base]); }
    catch(e){ results.push([name, "skipped", "branch or folder already exists"]); return done(); }
    var fd = fs.openSync(log, "w");
    // The job goes in on stdin, so long prompts and quotes survive on every system.
    var bin = process.env.CODEX || "codex";
    // One command string because Windows needs a shell to start codex.cmd; only our own quoted paths go in it.
    var child = cp.spawn('"' + bin + '" exec -s workspace-write --ephemeral -C "' + tree + '" -o "' + last + '" -', { shell:true, stdio:["pipe", fd, fd] });
    child.stdin.end(rules + "\n\nTHE JOB:\n" + fs.readFileSync(path.join(jobsDir, name + ".md"), "utf8"));
    child.on("close", function(code){
      fs.closeSync(fd);
      var changed = git(tree, ["status", "--porcelain"]).split("\n").filter(Boolean).length;
      var capped = code !== 0 && /usage limit/i.test(fs.readFileSync(log, "utf8"));
      if(capped) limited = true;
      results.push([name, capped ? "stopped: Codex usage limit" : code === 0 ? "finished" : "failed (" + code + ")", changed + " file(s) changed"]);
      if(!changed){ try{ git(repo, ["worktree", "remove", tree]); git(repo, ["branch", "-d", branch]); }catch(e){} }
      console.log(name + ": " + results[results.length - 1].slice(1).join(", "));
      done();
    });
  });
}
(async function(){
  async function lane(){ while(queue.length && !limited) await run(queue.shift()); }
  var lanes = []; for(var n = 0; n < Math.max(1, Number(opt.parallel) || 1); n++) lanes.push(lane());
  await Promise.all(lanes);
  queue.forEach(function(name){ results.push([name, "not started", "queue stopped at the usage limit"]); });
  var md = "# Queue results\n\n| Job | Result | Notes |\n|---|---|---|\n" + results.map(function(r){ return "| " + r.join(" | ") + " |"; }).join("\n") +
    "\n\nNext: review each worktree in out/worktrees, run the tests, commit, open one PR per job. Nothing was committed or pushed.\n";
  fs.writeFileSync(path.join(out, "summary.md"), md);
  console.log("Summary: " + path.join(out, "summary.md"));
})();

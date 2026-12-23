// node joints.js path/to/dev/rig/climb.js joints.json : every joint of the plain climb, in painting pixels, 60 steps a move
const vm = require("vm"), fs = require("fs"); global.window = {};
vm.runInThisContext(fs.readFileSync(process.argv[2], "utf8"));
const C = window.CLIMB, out = [];
for(let i=-30;i<=150;i++){ const m = i/60, P = C.pose(m), J = C.solve(P); out.push({ m, P, J }); }
fs.writeFileSync(process.argv[3], JSON.stringify(out));

// Summit Stack human-like bot (not shipped). node dev/stack-bot.js [seeds]
// Plays the PURE rules from crux.html (between /*STACK-PURE-BEGIN*/ and /*STACK-PURE-END*/) with a noisy timing model.
// Bands (crux-game-bot): beginner sigma 140 ms bias +60 lapse 8 %, average 90/+25/5 %, strong 50/0/3 %; sigma grows 15 % over 45 s.
// The bot aims at the centre of the top block every time (no counterweight tactics), so a strong human can beat the strong band.
var fs = require("fs"), path = require("path");
var src = fs.readFileSync(process.env.STACK_SRC || path.join(__dirname, "..", "crux.html"), "utf8");
var a = src.indexOf("/*STACK-PURE-BEGIN*/"), b = src.indexOf("/*STACK-PURE-END*/");
if(a<0 || b<0) throw new Error("pure markers missing");
var R = new Function(src.slice(a, b)+";return {stackCross:stackCross,stackSurge:stackSurge,stackPlace:stackPlace,stackPos:stackPos,stackWindowMs:stackWindowMs,C:{base:SS_BASE,floor:SS_FLOOR,summit:SS_SUMMIT,drop:SS_DROP_MS,fall:SS_FALL_MS,hold:SS_TOPPLE_HOLD,enter:SS_ENTER_MS}};")();
function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(r){ var u = 1-r(), v = r(); return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v); }
var BANDS = { beginner:{sigma:140,bias:60,lapse:0.08}, average:{sigma:90,bias:25,lapse:0.05}, strong:{sigma:50,bias:0,lapse:0.03}, expert:{sigma:30,bias:0,lapse:0.02} };
var ROUND = 45000, ENTER = R.C.enter, CENTER = 180, AIM = 300;   // AIM: a human needs ~300 ms after a block appears before the first tap that counts
function play(band, seed){
  var B = BANDS[band], r = mulberry32(seed*2654435761>>>0), t = 0;
  var tiers = [{c:CENTER, w:R.C.base, pts:0}];           // [0] is the ledge
  var score = 0, peak = 0, peakN = 0, perfects = 0, summit = false, taps = 0, topples = 0, lostBlocks = 0, tallest = 0;
  var steps = []; // per drop {n, miss (any loss), perfect, clean, width}
  var side = r()<0.5 ? -1 : 1;
  while(t < ROUND){
    var n = tiers.length-1, top = tiers[n], topC = top.c, topW = top.w;
    var cross = R.stackCross(n+1), k = R.stackSurge(n+1); side = -side; var ph = r()*0.5, t0 = t;
    var ideal = t0+ENTER+AIM, lim = t0+4*cross;
    for(var x=ideal; x<lim; x+=2){ if(Math.abs(CENTER+R.stackPos(x-t0, cross, ph, side, k)-topC) < 1.5){ ideal = x; break; } }
    var fat = 1+0.15*Math.min(1, t/ROUND), tap;
    if(r() < B.lapse) tap = t0 + ENTER + AIM + r()*2*cross;                  // attention lapse: taps at some arbitrary moment
    else tap = ideal + B.bias + gauss(r)*B.sigma*fat;
    tap = Math.max(t0+ENTER+AIM*0.5, tap);
    if(tap >= ROUND) break;
    taps++;
    var cx = CENTER+R.stackPos(tap-t0, cross, ph, side, k), pl = R.stackPlace(n+1, tiers.map(function(q){ return {c:q.c,w:q.w}; }), cx);
    steps.push({ n:n+1, miss:pl.fail>=0, perfect:pl.d.perfect && pl.fail<0, clean:pl.fail<0 && Math.abs(cx-topC) <= topW*0.15, width:topW });
    if(pl.fail>=0){
      topples++;
      if(pl.clean){ t = tap+R.C.drop+R.C.fall; }
      else {
        var placed = tiers.concat([{c:pl.placed.c, w:pl.placed.w, pts:1}]);
        var gone = placed.splice(pl.fail); gone.forEach(function(q){ score -= q.pts; }); score += 0; // the new block never counted
        // old blocks lost (the new block carried no points yet): subtract points of the old ones only
        score = 0; placed.forEach(function(q){ score += q.pts; });
        lostBlocks += pl.lost; tiers = placed; t = tap+R.C.drop+R.C.hold;
      }
    } else {
      var pts = pl.d.perfect ? 2 : 1; tiers.push({c:pl.placed.c, w:pl.placed.w, pts:pts});
      score += pts; if(pl.d.perfect) perfects++;
      peak = Math.max(peak, score); peakN = Math.max(peakN, tiers.length-1); if(tiers.length-1>=R.C.summit) summit = true;
      t = tap+R.C.drop;
    }
  }
  return { steps:steps, peak:peak, peakN:peakN, perfects:perfects, summit:summit, taps:taps, topples:topples, lostBlocks:lostBlocks };
}
if(require.main===module){
  var seeds = +process.argv[2] || 500;
  var bandsOf = [["blocks 1-6",1,6],["blocks 7-14",7,14],["blocks 15-21",15,21],["blocks 22+ (top speed)",22,999]];
  console.log("Summit Stack bot, "+seeds+" seeds per band. keep = drop did not topple anything; clean = keep and within 15 % of width off-centre; perfect = <= 6 px");
  var minWin = 1e9; for(var nn=1;nn<=60;nn++) minWin = Math.min(minWin, R.stackWindowMs(nn, R.C.floor));
  console.log("narrowest reaction window (floor width, full surge): "+minWin.toFixed(0)+" ms");
  console.log("band      | step                  | drops | keep % | clean % | perfect %");
  Object.keys(BANDS).forEach(function(band){
    var rounds = []; for(var s=1;s<=seeds;s++) rounds.push(play(band, s));
    bandsOf.forEach(function(st){
      var d = 0, k = 0, c = 0, p = 0;
      rounds.forEach(function(rd){ rd.steps.forEach(function(x){ if(x.n>=st[1] && x.n<=st[2]){ d++; if(!x.miss) k++; if(x.clean) c++; if(x.perfect) p++; } }); });
      console.log(band.padEnd(9)+" | "+st[0].padEnd(21)+" | "+String(d).padStart(5)+" | "+(d?(100*k/d).toFixed(1):"-").padStart(6)+" | "+(d?(100*c/d).toFixed(1):"-").padStart(7)+" | "+(d?(100*p/d).toFixed(1):"-").padStart(8));
    });
    var tot = 0, mis = 0, rs = 0, pn = 0; rounds.forEach(function(rd){ rd.steps.forEach(function(x){ tot++; if(x.miss) mis++; }); rs += rd.peak; pn += rd.peakN; });
    var peaks = rounds.map(function(x){ return x.peak; }).sort(function(a,b){ return a-b; }), pns = rounds.map(function(x){ return x.peakN; }).sort(function(a,b){ return a-b; });
    console.log("  -> "+band+": keep "+(100*(1-mis/tot)).toFixed(1)+"%, topples/round "+(mis/seeds).toFixed(2)+", mean peak score "+(rs/seeds).toFixed(1)+" (median "+peaks[peaks.length>>1]+", p90 "+peaks[Math.floor(peaks.length*0.9)]+", max "+peaks[peaks.length-1]+
      "), tallest blocks mean "+(pn/seeds).toFixed(1)+" median "+pns[pns.length>>1]+" p90 "+pns[Math.floor(pns.length*0.9)]+", reach summit "+(100*rounds.filter(function(x){ return x.summit; }).length/seeds).toFixed(1)+"%");
  });
}
module.exports = { play:play, BANDS:BANDS };

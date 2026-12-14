// 配图结构化测量 + 明暗全量截图：node scripts/fig-audit.mjs
// 判据见 review/配图审查-2026-12-08.md：A 越界/截断、标签重叠、压线遮挡、暗色低对比；B 等效字号过小
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9300 + Math.floor(Math.random() * 400);
const OUT = path.resolve(".cache/配图审查-2026-12-08");
fs.mkdirSync(OUT, { recursive: true });
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=" + PORT, "--user-data-dir=" + path.resolve(".cache", ".chrome-figaudit-" + process.pid), "--window-size=1440,1200", "about:blank"], { stdio: "ignore" });
let target;
for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); const l = await r.json(); target = l.find((t) => t.type === "page"); if (target) break; } catch (e) {} await sleep(250); }
if (!target) { console.error("Chrome 未就绪"); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let seq = 0; const pend = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true }); if (r.exceptionDetails) console.error("EVAL ERROR", JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result && r.result.value; };

await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1200, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: URL });
for (let i = 0; i < 80; i++) { if (await ev("document.readyState") === "complete") break; await sleep(100); }
await sleep(400);
await ev("(function(){ document.documentElement.style.scrollBehavior='auto'; return 1; })()");

const list = await ev(`Array.prototype.map.call(document.querySelectorAll('figure.fig'), function(f,i){ return {i:i, no:Number(f.getAttribute('data-fig'))}; })`);
console.log("figures:", list.length);

// 页面内测量：越界 / 重叠 / 遮挡 / 字号 / 颜色 / 文本
const MEASURE = `(function(idx){
  var f = document.querySelectorAll('figure.fig')[idx];
  f.scrollIntoView({block:'center', behavior:'instant'});
  var svg = f.querySelector('.canvas svg');
  var cap = f.querySelector('figcaption');
  var sr = svg.getBoundingClientRect();
  var vb = svg.viewBox.baseVal;
  var scale = sr.width / vb.width;
  var texts = Array.prototype.slice.call(svg.querySelectorAll('text'));
  var items = texts.map(function(t){
    var r = t.getBoundingClientRect();
    var cs = getComputedStyle(t);
    var ctm = t.getScreenCTM();
    var es = ctm ? Math.hypot(ctm.a, ctm.b) : scale; // 内层 transform（如图 8 帧内 scale(0.3)、图 9 裁切）会改变实际显示比例；旋转文本用 x 轴向量长度，ctm.a 对 90° 旋转会归零
    return {
      el: t,
      txt: (t.textContent||'').trim().replace(/\\s+/g,' ').slice(0,40),
      cls: t.getAttribute('class')||'',
      x: Math.round((r.left - sr.left)/scale*10)/10,
      y: Math.round((r.top - sr.top)/scale*10)/10,
      w: Math.round(r.width/scale*10)/10,
      h: Math.round(r.height/scale*10)/10,
      cx: r.left + r.width/2, cy: r.top + r.height/2,
      fs: Math.round(parseFloat(cs.fontSize)*es*10)/10,
      fill: cs.fill, stroke: cs.stroke, sw: cs.strokeWidth, po: cs.paintOrder, op: cs.opacity
    };
  });
  var over = items.filter(function(i){ return i.x < -0.5 || i.y < -0.5 || (i.x+i.w) > vb.width+0.5 || (i.y+i.h) > vb.height+0.5; })
    .map(function(i){ return {txt:i.txt, cls:i.cls, x:i.x, y:i.y, w:i.w, h:i.h}; });
  var overlap = [];
  for (var a=0;a<items.length;a++) for (var b=a+1;b<items.length;b++){
    var A=items[a],B=items[b];
    var iw=Math.min(A.x+A.w,B.x+B.w)-Math.max(A.x,B.x);
    var ih=Math.min(A.y+A.h,B.y+B.h)-Math.max(A.y,B.y);
    if (iw>0&&ih>0){ var inter=iw*ih; var mn=Math.min(A.w*A.h,B.w*B.h); if (mn>0 && inter/mn>0.2) overlap.push({a:A.txt,b:B.txt,ratio:Math.round(inter/mn*100)/100,x:Math.round(Math.max(A.x,B.x)),y:Math.round(Math.max(A.y,B.y))}); }
  }
  var occluded = [];
  items.forEach(function(i){
    var pts=[[i.cx,i.cy],[i.cx-i.w*0.25,i.cy],[i.cx+i.w*0.25,i.cy],[i.cx,i.cy-i.h*0.2],[i.cx,i.cy+i.h*0.2]];
    var hitOther=0, by=null;
    pts.forEach(function(p){
      var el=document.elementFromPoint(p[0],p[1]);
      if(!el) return;
      if(el===i.el||i.el.contains(el)) return;
      if (el.tagName==='text'||el.tagName==='tspan') return; // 文本叠文本已由 overlap 覆盖
      hitOther++; by=el.tagName+'.'+(el.getAttribute('class')||'');
    });
    if (hitOther>=5) occluded.push({txt:i.txt, cls:i.cls, x:i.x, y:i.y, by:by});
    // 实际背景：取几何上包含文字中心的图形元素中，与字色对比最大者（含纸色兜底）
    var shapes = svg.querySelectorAll('rect,circle,ellipse,polygon');
    var bestC = 0, bestBg = null;
    var paperHex = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
    function toRgb(x){ if(!x) return null; if(x[0]==='#'){ var h=x.slice(1); if(h.length===3) h=h.split('').map(function(c){return c+c;}).join(''); return 'rgb('+parseInt(h.slice(0,2),16)+','+parseInt(h.slice(2,4),16)+','+parseInt(h.slice(4,6),16)+')'; } return x; }
    function lumOf(rgb){ if(!rgb) return null; var i1=rgb.indexOf('('), i2=rgb.indexOf(')'); if(i1<0||i2<0) return null; var p=rgb.slice(i1+1,i2).split(',').map(function(v){return parseFloat(v);}); if(p.length<3) return null; function f(c){var s=c/255;return s<=0.03928?s/12.92:Math.pow((s+0.055)/1.055,2.4);} return 0.2126*f(p[0])+0.7152*f(p[1])+0.0722*f(p[2]); }
    function ct(a,b){ var x=lumOf(a),y=lumOf(b); if(x===null||y===null) return 0; var hi=Math.max(x,y),lo=Math.min(x,y); return (hi+0.05)/(lo+0.05); }
    var pC = ct(i.fill, toRgb(paperHex)); if (pC > bestC) { bestC = pC; bestBg = 'paper'; }
    for (var k=0;k<shapes.length;k++){
      var sh = shapes[k];
      var srt = sh.getBoundingClientRect();
      if (!(i.cx >= srt.left && i.cx <= srt.right && i.cy >= srt.top && i.cy <= srt.bottom)) continue;
      var cs2 = getComputedStyle(sh);
      var fl = cs2.fill;
      if (!fl || fl==='none' || parseFloat(cs2.fillOpacity) === 0) continue;
      var c2 = ct(i.fill, fl);
      if (c2 > bestC) { bestC = c2; bestBg = sh.tagName+'.'+(sh.getAttribute('class')||'')+' '+fl; }
    }
    i.bg = bestBg;
    i.bgContrast = Math.round(bestC*100)/100;
    i._dbg = { paperHex: paperHex, shapes: shapes.length, bestC: bestC };
  });
  items.forEach(function(i){ i.el = null; });
  var minfs = items.length ? Math.min.apply(null, items.map(function(i){return i.fs;})) : null;
  var small = items.filter(function(i){ return i.fs < 9; }).map(function(i){ return {txt:i.txt, cls:i.cls, fs:i.fs, x:i.x, y:i.y}; });
  var fills = {};
  Array.prototype.slice.call(svg.querySelectorAll('rect,path,circle,line,polygon,polyline')).forEach(function(el){
    var fl = getComputedStyle(el).fill; if (!fl || fl==='none') return;
    fills[fl] = (fills[fl]||0)+1;
  });
  var legend = items.filter(function(i){ return /legend|lg-|图例/.test(i.cls+i.txt); }).map(function(i){ return i.txt; });
  return {
    no: Number(f.getAttribute('data-fig')),
    aria: svg.getAttribute('aria-label')||'',
    caption: cap ? cap.textContent.trim() : '',
    vb: [vb.x, vb.y, vb.width, vb.height],
    render: [Math.round(sr.width), Math.round(sr.height)],
    textCount: items.length,
    texts: items.map(function(i){ return {txt:i.txt, cls:i.cls, x:i.x, y:i.y, w:i.w, h:i.h, fs:i.fs, fill:i.fill, stroke:i.stroke, po:i.po, op:i.op, bg:i.bg||null, bc:i.bgContrast||0, dbg:i._dbg||null}; }),
    over: over, overlap: overlap, occluded: occluded,
    minFont: minfs, small: small,
    fills: fills, legend: legend,
    paper: getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()
  };
})`;

const setTheme = (t) => ev(`(function(){ document.documentElement.setAttribute('data-theme','${t}'); document.body.setAttribute('data-theme','${t}'); return document.documentElement.getAttribute('data-theme'); })()`);

const result = { light: [], dark: [] };
for (const theme of ["light", "dark"]) {
  await setTheme(theme); await sleep(600);
  for (const item of list) {
    await setTheme(theme);
    await ev(`document.querySelectorAll('figure.fig')[${item.i}].scrollIntoView({block:'center',behavior:'instant'})`);
    await sleep(120);
    const m = await ev(`${MEASURE}(${item.i})`);
    result[theme].push(m);
    const clip = await ev(`(function(){ var f=document.querySelectorAll('figure.fig')[${item.i}]; var b=f.getBoundingClientRect(); return {x:Math.round(b.left+window.scrollX), y:Math.round(b.top+window.scrollY), width:Math.round(b.width), height:Math.round(b.height)}; })()`);
    const s = await send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 }, captureBeyondViewport: true });
    fs.writeFileSync(path.join(OUT, `fig-${String(m.no).padStart(2, "0")}-${theme}.png`), Buffer.from(s.data, "base64"));
  }
  console.log(theme, "measured", result[theme].length);
}

// —— 阈值汇总 ——
function lum(rgb) {
  const m = rgb.match(/rgba?\(([^)]+)\)/); if (!m) return null;
  const p = m[1].split(",").map((v) => parseFloat(v));
  const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(p[0]) + 0.7152 * f(p[1]) + 0.0722 * f(p[2]);
}
function hexToRgb(h) { const m = h.replace("#", ""); const n = m.length === 3 ? m.split("").map((c) => c + c).join("") : m; return `rgb(${parseInt(n.slice(0, 2), 16)},${parseInt(n.slice(2, 4), 16)},${parseInt(n.slice(4, 6), 16)})`; }
function contrast(fg, bg) { const a = lum(fg), b = lum(bg); if (a === null || b === null) return null; const hi = Math.max(a, b), lo = Math.min(a, b); return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100; }

const report = [];
for (const theme of ["light", "dark"]) {
  for (const m of result[theme]) {
    const bg = hexToRgb(m.paper || "#ffffff");
    const lowContrast = [];
    for (const t of m.texts) {
      const c = Math.max(contrast(t.fill, bg) || 0, t.bc || 0);
      const hasStroke = t.stroke && t.stroke !== "none" && t.po && t.po.indexOf("stroke") === 0;
      if (c < 3 && !hasStroke) lowContrast.push({ txt: t.txt, cls: t.cls, fill: t.fill, ratio: c, x: t.x, y: t.y });
    }
    report.push({
      theme, no: m.no, aria: m.aria, caption: m.caption.slice(0, 80),
      textCount: m.textCount, minFont: m.minFont,
      over: m.over, overlap: m.overlap, occluded: m.occluded,
      lowContrast, small: m.small,
      fills: Object.keys(m.fills).length, legend: m.legend,
      render: m.render, vb: m.vb
    });
  }
}
fs.writeFileSync(path.join(OUT, "audit.json"), JSON.stringify({ result, report }, null, 2));

const lines = [];
for (const r of report) {
  const flags = [];
  if (r.over.length) flags.push(`越界${r.over.length}`);
  if (r.overlap.length) flags.push(`重叠${r.overlap.length}`);
  if (r.occluded.length) flags.push(`遮挡${r.occluded.length}`);
  if (r.lowContrast.length) flags.push(`低对比${r.lowContrast.length}`);
  if (r.small.length) flags.push(`小字${r.small.length}`);
  lines.push(`${r.theme.padEnd(5)} 图${String(r.no).padStart(2, "0")} 文本${String(r.textCount).padStart(3)} 最小字号${String(r.minFont).padStart(5)} 颜色${String(r.fills).padStart(2)} 图例${String(r.legend.length).padStart(2)} ${flags.length ? "⚠ " + flags.join(" ") : "ok"}`);
}
fs.writeFileSync(path.join(OUT, "audit.txt"), lines.join("\n"));
console.log(lines.join("\n"));

ws.close(); proc.kill(); process.exit(0);

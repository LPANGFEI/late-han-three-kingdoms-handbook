// 明暗主题对比度核对：node test/contrast-check.mjs
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9341;
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(CHROME, ["--headless=new", "--disable-gpu", "--remote-debugging-port=" + PORT, "--user-data-dir=" + process.cwd() + "/.chrome-contrast", "--window-size=1440,1000", "about:blank"], { stdio: "ignore" });
let target;
for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); const l = await r.json(); target = l.find((t) => t.type === "page"); if (target) break; } catch (e) {} await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let seq = 0; const pend = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true }); return r.result && r.result.value; };

await send("Page.enable"); await send("Runtime.enable");
await send("Page.navigate", { url: URL }); await sleep(1500);

const expr = `(() => {
  function parse(c) { var m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return {r:0,g:0,b:0,a:0}; var p = m[1].split(",").map(function(x){return parseFloat(x)}); return {r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1}; }
  function over(fg, bg) { var a = fg.a; return { r: fg.r*a + bg.r*(1-a), g: fg.g*a + bg.g*(1-a), b: fg.b*a + bg.b*(1-a), a: 1 }; }
  function effBg(el) {
    var stack = [], n = el;
    while (n && n.nodeType === 1) { var c = parse(getComputedStyle(n).backgroundColor); if (c.a > 0) stack.push(c); n = n.parentElement; }
    var base = { r: 255, g: 255, b: 255, a: 1 };
    for (var i = stack.length - 1; i >= 0; i--) { var c = stack[i]; base = { r: c.r*c.a + base.r*(1-c.a), g: c.g*c.a + base.g*(1-c.a), b: c.b*c.a + base.b*(1-c.a), a: 1 }; }
    return base;
  }
  function probe(sel) {
    var el = document.querySelector(sel); if (!el) return null;
    var cs = getComputedStyle(el); var fg = parse(cs.color); var bg = effBg(el);
    var alpha = fg.a; if (alpha < 1) fg = over(fg, bg);
    return { sel: sel, fg: [Math.round(fg.r), Math.round(fg.g), Math.round(fg.b)], bg: [Math.round(bg.r), Math.round(bg.g), Math.round(bg.b)], size: parseFloat(cs.fontSize), weight: cs.fontWeight };
  }
  var sels = ["body", ".hero .samples a", ".sec a", ".entry .src", "figure.fig figcaption", ".tag-yan", ".tag-ming", ".depth-详", ".depth-中", ".depth-略", ".entry-head .srcbook", ".chip.on", ".tbtn[aria-pressed='true']", ".sec th", ".sec h4", ".group-title", ".vol-head .num", ".timeline .t", ".brand > span:last-child"];
  return sels.map(probe);
})()`;

const out = {};
for (const theme of ["light", "dark"]) {
  await ev(`document.documentElement.setAttribute('data-theme','${theme}'); var t=document.getElementById('btn-theme'); if(t) t.setAttribute('aria-pressed', String('${theme}'==='dark')); var d=document.getElementById('btn-dense'); if(d) d.setAttribute('aria-pressed', String('${theme}'==='dark'));`); await sleep(250);
  out[theme] = await ev(expr);
}

function lum(c) { const v = c.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4))); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

for (const theme of ["light", "dark"]) {
  console.log(`\n== ${theme} ==`);
  for (const p of out[theme]) {
    if (!p) { console.log("missing"); continue; }
    const cr = ratio(p.fg, p.bg);
    const large = p.size >= 24 || (p.size >= 18.66 && Number(p.weight) >= 700);
    const need = large ? 3.0 : 4.5;
    console.log(`${p.sel.padEnd(30)} ${p.size}px  ${cr.toFixed(2)}:1  ${cr >= need ? "PASS" : "FAIL(<" + need + ")"}`);
  }
}
ws.close(); proc.kill(); process.exit(0);

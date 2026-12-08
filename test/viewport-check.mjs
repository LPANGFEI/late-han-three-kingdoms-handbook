// 多视口配图回归：页面无横向溢出、38 图均有渲染尺寸、图注不被裁
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9300 + Math.floor(Math.random() * 400);
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const VIEWPORTS = [
  [390, 844, true],
  [768, 1024, true],
  [1280, 800, false],
  [1440, 1050, false]
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars",
  "--remote-debugging-port=" + PORT, "--user-data-dir=" + path.resolve(".cache", ".chrome-vp-" + process.pid),
  "--window-size=1440,1050", "about:blank"], { stdio: "ignore" });

let page;
for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); page = (await r.json()).find((t) => t.type === "page"); if (page) break; } catch (e) {} await sleep(250); }
if (!page) { console.error("FAIL chrome not ready"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let seq = 0; const pend = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };

await send("Page.enable"); await send("Runtime.enable");
const results = [];
const check = (name, ok, detail) => results.push(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " · " + detail : ""}`);

for (const [w, h, mobile] of VIEWPORTS) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
  await send("Page.navigate", { url: URL });
  for (let i = 0; i < 60; i++) { if (await ev("document.readyState") === "complete") break; await sleep(100); }
  await sleep(220);
  await ev("document.documentElement.style.scrollBehavior='auto'");
  const doc = await ev("JSON.stringify({sw:document.documentElement.scrollWidth, iw:window.innerWidth})");
  const d = JSON.parse(doc);
  check(`${w}×${h} 页面无横向溢出`, d.sw <= d.iw + 2, `scrollWidth=${d.sw} innerWidth=${d.iw}`);
  const figs = JSON.parse(await ev(`JSON.stringify(Array.prototype.map.call(document.querySelectorAll('figure.fig'), function(f,i){ var s=f.querySelector('.canvas svg'); var b=s?s.getBoundingClientRect():null; var c=f.querySelector('figcaption'); var cb=c?c.getBoundingClientRect():null; return {i:i, w:b?Math.round(b.width):0, h:b?Math.round(b.height):0, capH:cb?Math.round(cb.height):0}; }))`));
  const zero = figs.filter((f) => !f.w || !f.h);
  check(`${w}×${h} 38 图均有渲染尺寸`, figs.length === 38 && zero.length === 0, `figs=${figs.length} zero=${zero.length}`);
  const noCap = figs.filter((f) => !f.capH);
  check(`${w}×${h} 图注未被裁`, noCap.length === 0, `noCaption=${noCap.length}`);
}

console.log(results.join("\n"));
const fail = results.filter((r) => r.startsWith("FAIL"));
console.log(fail.length ? "FAILED " + fail.length : "ALL PASS");
ws.close(); proc.kill();
process.exit(fail.length ? 1 : 0);

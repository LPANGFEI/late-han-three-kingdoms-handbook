// 视觉方案截图：node test/shots-theme.mjs
// 输出 .cache/视觉方案-2026-12-06/after-*.png
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9351;
const OUT = path.resolve(".cache/视觉方案-2026-12-06");
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=" + PORT, "--user-data-dir=" + process.cwd() + "/.chrome-shots-theme2", "--window-size=1440,1050", "about:blank"], { stdio: "ignore" });
let target;
for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); const l = await r.json(); target = l.find((t) => t.type === "page"); if (target) break; } catch (e) {} await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let seq = 0; const pend = new Map();
ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true }); return r.result && r.result.value; };
const shot = async (name) => { const s = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(OUT, name), Buffer.from(s.data, "base64")); console.log("saved", name); };
const scrollTo = async (id) => {
  await ev(`(() => { document.documentElement.style.scrollBehavior='auto'; const t=document.getElementById('${id}'); const off=document.querySelector('.topbar').offsetHeight + 12; window.scrollTo(0, t.getBoundingClientRect().top + window.pageYOffset - off); })()`);
  await sleep(450);
};
const setTheme = async (t) => { await ev(`document.documentElement.setAttribute('data-theme','${t}'); var b=document.getElementById('btn-theme'); if(b) b.setAttribute('aria-pressed', String('${t}'==='dark'));`); await sleep(250); };

await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1050, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: URL }); await sleep(1800);

const searchShot = async (theme) => {
  await ev("window.scrollTo(0,0)");
  await ev("(function(){var q=document.getElementById('q');q.focus();q.value='刺史';q.dispatchEvent(new Event('input',{bubbles:true}));})()");
  await sleep(450);
  await shot(`after-search-${theme}.png`);
  await ev("(function(){var q=document.getElementById('q'); q.value=''; q.dispatchEvent(new Event('input',{bubbles:true})); q.blur(); document.getElementById('results').classList.remove('on');})()");
};
const zoomShot = async (theme) => {
  await ev("document.querySelector('figure.fig .canvas').click()");
  await sleep(450);
  await shot(`after-zoom-${theme}.png`);
  await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  await sleep(350);
};

await setTheme("light");
await scrollTo("s01-1"); await shot("after-s01-1-light.png");
await scrollTo("s03-2"); await shot("after-s03-2-light.png");
await scrollTo("s01-2"); await shot("after-timeline-light.png");
await searchShot("light");
await zoomShot("light");
await setTheme("dark");
await scrollTo("s01-1"); await shot("after-s01-1-dark.png");
await scrollTo("s03-2"); await shot("after-s03-2-dark.png");
await scrollTo("s01-2"); await shot("after-timeline-dark.png");
await searchShot("dark");
await zoomShot("dark");

// 打印样式（亮色变量）
await setTheme("light");
await send("Emulation.setEmulatedMedia", { media: "print" });
await ev("window.scrollTo(0,0)"); await sleep(500);
await shot("after-print.png");
const pdf = await send("Page.printToPDF", { printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.4, marginBottom: 0.4, marginLeft: 0.4, marginRight: 0.4 });
fs.writeFileSync(path.join(OUT, "after-print.pdf"), Buffer.from(pdf.data, "base64"));
console.log("saved after-print.pdf");
await send("Emulation.setEmulatedMedia", { media: "" });

// 移动端
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send("Page.reload", { ignoreCache: true }); await sleep(1500);
await setTheme("light");
await ev("window.scrollTo(0,0)"); await sleep(400);
await shot("after-mobile-top-light.png");
await ev("document.getElementById('btn-menu').click()"); await sleep(450);
await shot("after-mobile-drawer-light.png");
await ev("document.getElementById('scrim').click()"); await sleep(300);
await setTheme("dark");
await ev("window.scrollTo(0,0)"); await sleep(400);
await shot("after-mobile-top-dark.png");
await ev("document.getElementById('btn-menu').click()"); await sleep(450);
await shot("after-mobile-drawer-dark.png");

ws.close(); proc.kill(); process.exit(0);

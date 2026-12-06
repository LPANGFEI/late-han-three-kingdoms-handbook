// 逐图截图检查：node test/fig-shots.mjs
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9300 + Math.floor(Math.random() * 300);
const OUT = path.resolve(".cache/视觉方案-2026-12-06/svg-check");
fs.mkdirSync(OUT, { recursive: true });
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=" + PORT, "--user-data-dir=" + path.resolve(".cache", ".chrome-figshots-" + process.pid), "--window-size=1440,1400", "about:blank"], { stdio: "ignore" });
let target;
for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); const l = await r.json(); target = l.find((t) => t.type === "page"); if (target) break; } catch (e) {} await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let seq = 0; const pend = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true }); return r.result && r.result.value; };

await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1400, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: URL }); await sleep(1800);

const figs = await ev(`Array.prototype.map.call(document.querySelectorAll("figure.fig"), function(f,i){ var c=f.querySelector("figcaption"); var cv=f.querySelector(".canvas"); var no=f.getAttribute("data-fig"); if(!no && c){ var m=c.textContent.match(/图\s*(\d+)/); if(m) no=m[1]; } return {i:i, no:no?Number(no):i+1, cap:(c?c.textContent:"").slice(0,40), svg:(cv&&cv.querySelector("svg")?cv.querySelector("svg").getAttribute("aria-label"):""), h:Math.round(f.getBoundingClientRect().height)}; })`);
fs.writeFileSync(path.join(OUT, "figs.json"), JSON.stringify(figs, null, 2));
console.log("figures:", figs.length);

const capture = async (theme) => {
  await ev(`(() => {
    document.querySelectorAll('*').forEach(function(el){ if (el.style) el.style.transition = 'none'; });
    document.documentElement.setAttribute('data-theme','${theme}');
    document.body.setAttribute('data-theme','${theme}');
    window.scrollTo(0,0);
    return document.documentElement.getAttribute('data-theme');
  })()`);
  await sleep(600);
  for (const f of figs) {
    // 每张图前重设主题，防止滚动/重绘过程中主题被重置或过渡未完成
    await ev(`(() => {
      document.documentElement.setAttribute('data-theme','${theme}');
      document.body.setAttribute('data-theme','${theme}');
      var f=document.querySelectorAll("figure.fig")[${f.i}];
      f.scrollIntoView({block:"center"});
      return getComputedStyle(document.documentElement).getPropertyValue('--paper');
    })()`);
    await sleep(300);
    const clip = await ev(`(() => { var f=document.querySelectorAll("figure.fig")[${f.i}]; var b=f.getBoundingClientRect(); return {x:Math.round(b.left + window.scrollX), y:Math.round(b.top + window.scrollY), width:Math.round(b.width), height:Math.round(b.height)}; })()`);
    await sleep(250);
    const s = await send("Page.captureScreenshot", { format: "png", clip: { x: clip.x, y: clip.y, width: clip.width, height: clip.height, scale: 1 }, captureBeyondViewport: true });
    const n = `fig-${String(f.no).padStart(2, "0")}-${theme}.png`;
    fs.writeFileSync(path.join(OUT, n), Buffer.from(s.data, "base64"));
    console.log(n, f.h);
  }
};
await capture("light");
await capture("dark");
ws.close(); proc.kill(); process.exit(0);

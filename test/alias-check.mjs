// 别名搜索抽查：node test/alias-check.mjs
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9360;
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(CHROME, ["--headless=new", "--disable-gpu", "--remote-debugging-port=" + PORT, "--user-data-dir=" + process.cwd() + "/.chrome-alias", "--window-size=1440,1000", "about:blank"], { stdio: "ignore" });
let target;
for (let i = 0; i < 40; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/json/list`); const l = await r.json(); target = l.find((t) => t.type === "page"); if (target) break; } catch (e) {} await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let seq = 0; const pend = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } });
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pend.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true }); return r.result && r.result.value; };
await send("Page.enable"); await send("Runtime.enable");
await send("Page.navigate", { url: URL });
for (let i = 0; i < 40; i++) { if (await ev("document.readyState==='complete' && !!document.getElementById('q') && !!document.getElementById('search-data')")) break; await sleep(250); }
await sleep(1200);
const checks = [["钟稚叔","钟毓"],["管公明","管辂"],["吴子远","吴懿"],["孙子远","孙峻"],["孙子通","孙綝"],["孙子明","孙亮"],["孙子烈","孙休"],["司马子初","司马望"]];
let fail = 0;
for (const [q, expect] of checks) {
  await ev(`(function(){var q=document.getElementById('q');q.focus();q.value='${q}';q.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  await sleep(300);
  const got = await ev("(function(){var r=document.querySelector('#results .rit .rt');return r?r.textContent:'';})()");
  const ok = got.startsWith(expect);
  if (!ok) fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${q} -> ${got || "(无结果)"} (期望 ${expect})`);
  await ev("(function(){var q=document.getElementById('q');q.value='';q.dispatchEvent(new Event('input',{bubbles:true}));})()");
  await sleep(120);
}
ws.close(); proc.kill(); console.log(fail ? `FAILED ${fail}` : "ALL PASS"); process.exit(fail ? 1 : 0);

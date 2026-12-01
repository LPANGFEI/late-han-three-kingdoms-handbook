// 卷五修复视觉验证：攻城六法图 + 夷陵图（马鞍山移位）深浅色截图
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9334;
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(".cache", { recursive: true });

const proc = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + process.cwd() + "/.chrome-test",
  "--window-size=1200,1000", "about:blank"
], { stdio: "ignore" });

async function getTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page;
    } catch (e) {}
    await sleep(250);
  }
  throw new Error("chrome not ready");
}
const target = await getTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res) => ws.addEventListener("open", res));
let seq = 0; const pending = new Map();
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const { resolve, reject } = pending.get(m.id); pending.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result); }
});
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };

await send("Page.enable"); await send("Runtime.enable");
await send("Page.navigate", { url: URL }); await sleep(1500);

const report = {};
report.jsErrors = await evaluate("window.__err || null");
// 马鞍山新坐标与相邻标签位置，检查是否重叠
report.maanshan = await evaluate(`(() => {
  const svg = [...document.querySelectorAll('svg')].find(s => (s.getAttribute('aria-label')||'').includes('夷陵'));
  if (!svg) return 'SVG NOT FOUND';
  const texts = [...svg.querySelectorAll('text')].map(t => ({ txt: t.textContent.trim(), x: t.getAttribute('x'), y: t.getAttribute('y') })).filter(t => ['马鞍山','夷陵','猇亭','秭归','白帝城'].includes(t.txt));
  return texts;
})()`);

async function shotFig(ariaPart, file) {
  await evaluate(`(() => { document.documentElement.style.scrollBehavior='auto'; const svg = [...document.querySelectorAll('svg')].find(s => (s.getAttribute('aria-label')||'').includes(${JSON.stringify(ariaPart)})); if (svg) svg.scrollIntoView({block:'center', behavior:'instant'}); })()`);
  await sleep(700);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(file, Buffer.from(shot.data, "base64"));
}
// 浅色（先复位浅色主题）
await evaluate("if(document.documentElement.getAttribute('data-theme')==='dark')document.getElementById('btn-theme').click()"); await sleep(300);
await shotFig("攻城六法", ".cache/v05-gongcheng-light.png");
await shotFig("夷陵", ".cache/v05-yiling-light.png");
// 深色
await evaluate("document.getElementById('btn-theme').click()"); await sleep(300);
await shotFig("攻城六法", ".cache/v05-gongcheng-dark.png");
await shotFig("夷陵", ".cache/v05-yiling-dark.png");

console.log(JSON.stringify(report, null, 2));
ws.close(); proc.kill(); process.exit(0);
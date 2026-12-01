// 临时验收脚本：用 CDP 驱动无头 Chrome，验证滚动定位与交互
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9333;
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + process.cwd() + "/.chrome-test",
  "--window-size=1440,1200",
  "about:blank"
], { stdio: "ignore" });

async function getTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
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

let seq = 0;
const pending = new Map();
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
});
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

const evaluate = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Page.navigate", { url: URL });
await sleep(1500);

const report = {};
report.title = await evaluate("document.title");
report.entries = await evaluate("document.querySelectorAll('.entry').length");
report.sections = await evaluate("document.querySelectorAll('.sec').length");
report.volumes = await evaluate("document.querySelectorAll('.vol').length");
report.searchItems = await evaluate("JSON.parse(document.getElementById('search-data').textContent).length");
report.jsErrors = await evaluate("window.__err || null");

// 1) 直接改 hash，检查是否滚到条目
await evaluate("location.hash = '#o-cishi'");
await sleep(900);
report.scrollAfterHash = await evaluate("Math.round(window.scrollY)");
report.cishiTop = await evaluate("Math.round(document.getElementById('o-cishi').getBoundingClientRect().top)");

// 2) 搜索
await evaluate(`(() => { const q = document.getElementById('q'); q.value = '文若'; q.dispatchEvent(new Event('input', {bubbles:true})); })()`);
await sleep(300);
report.searchFirst = await evaluate("(document.querySelector('#results .rit')||{}).textContent || 'EMPTY'");
report.searchCount = await evaluate("document.querySelectorAll('#results .rit').length");

report.v05Searches = {};
for (const term of ["士家","乌巢","郝昭","邓艾","马谡","官渡之战","赤壁之战","潼关之战","汉中之战","合肥之战","襄樊之战","夷陵之战","街亭之战","灭蜀","灭吴"]) {
  await evaluate(`(() => { const q = document.getElementById('q'); q.value = ${JSON.stringify(term)}; q.dispatchEvent(new Event('input', {bubbles:true})); })()`);
  await sleep(250);
  report.v05Searches[term] = await evaluate("(document.querySelector('#results .rit')||{}).textContent || 'EMPTY'");
}

// 3) 清空 + 主题切换
await evaluate(`(() => { const q = document.getElementById('q'); q.value=''; q.dispatchEvent(new Event('input',{bubbles:true})); document.getElementById('btn-theme').click(); document.getElementById('btn-dense').click(); })()`);
await sleep(300);
report.theme = await evaluate("document.documentElement.getAttribute('data-theme')");
report.density = await evaluate("document.documentElement.getAttribute('data-density')");

// 4) 深色 + 条目区截图
await evaluate("location.hash = '#o-cishi'");
await sleep(800);
const shot = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync("shot-dark-entry.png", Buffer.from(shot.data, "base64"));

// 5) 官方图形区截图（浅色）
await evaluate("document.getElementById('btn-theme').click(); document.getElementById('btn-dense').click(); location.hash = '#s02-1'");
await sleep(900);
const shot2 = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync("shot-figure.png", Buffer.from(shot2.data, "base64"));

// 6) 年表区
await evaluate("location.hash = '#s01-2'");
await sleep(900);
const shot3 = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync("shot-timeline.png", Buffer.from(shot3.data, "base64"));

// 7) 正文关键词搜索
await evaluate(`(() => { const q = document.getElementById('q'); q.value='党锢'; q.dispatchEvent(new Event('input',{bubbles:true})); })()`);
await sleep(300);
report.searchDanggu = await evaluate("document.querySelectorAll('#results .rit').length");
report.searchDangguFirst = await evaluate("(document.querySelector('#results .rit')||{}).textContent || 'EMPTY'");

// 8) 移动端
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await evaluate("location.hash = '#p-xuchang'");
await sleep(900);
const shot4 = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync("shot-mobile.png", Buffer.from(shot4.data, "base64"));

console.log(JSON.stringify(report, null, 2));
ws.close();
proc.kill();
process.exit(0);

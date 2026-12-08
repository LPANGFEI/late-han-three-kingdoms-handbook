// 移动端定位与交互回归：顶栏高度、抽屉、锚点、筛选复位
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9342;
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const proc = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + process.cwd() + "/.chrome-mobile",
  "--window-size=390,844",
  "about:blank"
], { stdio: "ignore" });

async function getTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const page = (await r.json()).find((t) => t.type === "page");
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
const ev = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send("Page.navigate", { url: URL });
for (let i = 0; i < 60; i++) { if (await ev("document.readyState") === "complete") break; await sleep(100); }
await sleep(250);

const results = [];
const check = (name, ok, detail) => results.push(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " · " + detail : ""}`);

const topbarH = await ev("document.querySelector('.topbar').offsetHeight");
check("顶栏高度<=115", topbarH <= 115, String(topbarH));
check("--topbar-h同步", Math.abs((await ev("parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-h'))")) - topbarH) <= 1, String(topbarH));

await ev("document.getElementById('btn-menu').click(); 1");
await sleep(350);
const drawerTop = await ev("document.querySelector('.sidebar').getBoundingClientRect().top");
const drawerOpen = await ev("document.querySelector('.sidebar').classList.contains('open')");
const scrimOn = await ev("document.getElementById('scrim').classList.contains('on')");
const bodyLocked = await ev("document.body.classList.contains('nav-open')");
check("抽屉在顶栏下", drawerOpen && drawerTop >= topbarH - 1, `top=${Math.round(drawerTop)} topbar=${topbarH}`);
check("遮罩与锁滚动", scrimOn && bodyLocked);
await ev("document.getElementById('scrim').click(); 1");
await sleep(300);
check("遮罩关闭抽屉", !(await ev("document.querySelector('.sidebar').classList.contains('open')")) && !(await ev("document.body.classList.contains('nav-open')")));

await ev("document.querySelector('.chip[data-depth=\"详\"]').click(); 1");
await ev("location.hash='#s07-1'; 1");
await sleep(700);
const filterReset = await ev("document.documentElement.getAttribute('data-filter')");
const s07Top = await ev("document.querySelector('#s07-1 h3').getBoundingClientRect().top");
check("筛选命中隐藏卷自动回全部", filterReset === "全部", filterReset);
check("隐藏卷章节落位", s07Top >= topbarH - 2 && s07Top < topbarH + 80, `top=${Math.round(s07Top)}`);

await ev("location.hash='#s06-6'; 1");
await sleep(700);
const s66Top = await ev("document.querySelector('#s06-6 h3').getBoundingClientRect().top");
check("6.6 标题不被顶栏遮", s66Top >= topbarH - 2, `top=${Math.round(s66Top)}`);

await ev("location.hash='#n-xunyu'; 1");
await sleep(700);
const entryTop = await ev("document.querySelector('#n-xunyu').getBoundingClientRect().top");
check("条目落位不被顶栏遮", entryTop >= topbarH - 2, `top=${Math.round(entryTop)}`);

check("图锚点 fig-22", await ev("!!document.getElementById('fig-22')"));
await ev(`(() => { const q = document.getElementById('q'); q.value = '赵忠'; q.dispatchEvent(new Event('input', {bubbles:true})); })()`);
await sleep(300);
const zzHref = await ev("(document.querySelector('#results .rit')||{}).getAttribute && document.querySelector('#results .rit').getAttribute('href')");
check("6.6b 搜索命中", zzHref === "#r66b-001", String(zzHref));
check("6.6b 行锚点", await ev("!!document.getElementById('r66b-001')"));
check("6.6 吸顶表头", (await ev("getComputedStyle(document.querySelector('#s06-6 thead th')).position")) === "sticky");
check("6.6 表内滚动", (await ev("getComputedStyle(document.querySelector('#s06-6 .table-wrap')).maxHeight")) !== "none");

await ev("document.querySelector('#s02-1 .fig .canvas').dispatchEvent(new MouseEvent('click',{bubbles:true})); 1");
await sleep(200);
check("图放大开启", await ev("document.querySelector('#s02-1 .fig').classList.contains('zoomed') && !!document.querySelector('#s02-1 .fig-close')"));
await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); 1");
await sleep(200);
check("图放大 ESC 关闭", !(await ev("document.querySelector('#s02-1 .fig').classList.contains('zoomed')")));

await ev("document.querySelector('.nav-toggle').click(); 1");
check("侧栏折叠", await ev("document.querySelector('.nav-vol').classList.contains('collapsed')"));
await ev("document.querySelector('.nav-toggle').click(); 1");

console.log(results.join("\n"));
console.log(results.every((r) => r.startsWith("PASS")) ? "ALL PASS" : "HAS FAIL");
ws.close();
proc.kill();
process.exit(results.every((r) => r.startsWith("PASS")) ? 0 : 1);

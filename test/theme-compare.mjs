// 配色方案对比截图：同版式、同滚动位置，仅换主题变量
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9351;
const DIR = path.resolve(".cache/视觉方案-2026-12-06");
fs.mkdirSync(DIR, { recursive: true });
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const palettes = [
  {
    id: "00-现状",
    name: "现状（暖黄宣纸）",
    vars: {},
    extra: "",
  },
  {
    id: "01-雾白青瓷",
    name: "方案一 · 雾白青瓷",
    vars: {
      "--paper": "#F4F7F6",
      "--paper-light": "#FFFFFF",
      "--paper-deep": "#E8EFEC",
      "--ink": "#1B2421",
      "--ink-soft": "#43534E",
      "--ink-faint": "#6C7C77",
      "--cinnabar": "#B6453A",
      "--cinnabar-dark": "#8F332A",
      "--gold": "#A97F4B",
      "--jade": "#2E6B5E",
      "--line": "rgba(27,36,33,0.10)",
      "--line-strong": "rgba(27,36,33,0.20)",
      "--shadow": "0 14px 40px rgba(20,40,35,0.08)",
    },
    extra: "",
  },
  {
    id: "02-暖白极简",
    name: "方案二 · 暖白极简",
    vars: {
      "--paper": "#F7F8F5",
      "--paper-light": "#FFFFFF",
      "--paper-deep": "#EDEFE9",
      "--ink": "#1F2220",
      "--ink-soft": "#4A4F4B",
      // 候选 #757B76 因 AA 不足已弃用（暖白底 4.06:1），成品改用 #666C67
      "--ink-faint": "#666C67",
      "--cinnabar": "#B4453A",
      "--cinnabar-dark": "#8E332B",
      "--gold": "#A87A45",
      "--jade": "#40607E",
      "--line": "rgba(31,34,32,0.10)",
      "--line-strong": "rgba(31,34,32,0.20)",
      "--shadow": "0 10px 30px rgba(30,35,30,0.07)",
    },
    extra: `a { color: #33587A; border-bottom-color: rgba(51,88,122,0.30); }`,
  },
  {
    id: "03-宣纸减黄",
    name: "方案三 · 宣纸减黄",
    vars: {
      "--paper": "#FAF9F5",
      "--paper-light": "#FFFFFF",
      "--paper-deep": "#F0EDE4",
      "--ink": "#1D1B17",
      "--ink-soft": "#4F4A40",
      "--ink-faint": "#7D7566",
      "--cinnabar": "#A13A2C",
      "--cinnabar-dark": "#76271F",
      "--gold": "#B58A4C",
      "--jade": "#35594D",
      "--line": "rgba(57,48,35,0.13)",
      "--line-strong": "rgba(57,48,35,0.25)",
      "--shadow": "0 12px 34px rgba(49,37,20,0.07)",
    },
    extra: "",
  },
];

const proc = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  "--remote-debugging-port=" + PORT,
  "--user-data-dir=" + process.cwd() + "/.chrome-theme",
  "--window-size=1440,1050",
  "about:blank",
], { stdio: "ignore" });

let target;
for (let i = 0; i < 40; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    const l = await r.json();
    target = l.find((t) => t.type === "page");
    if (target) break;
  } catch (e) {}
  await sleep(250);
}
if (!target) throw new Error("chrome not ready");

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let seq = 0;
const pend = new Map();
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) {
    const p = pend.get(m.id);
    pend.delete(m.id);
    m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
  }
});
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq;
  pend.set(id, { resolve: res, reject: rej });
  ws.send(JSON.stringify({ id, method, params }));
});
const ev = async (e) => {
  const r = await send("Runtime.evaluate", { expression: e, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result && r.result.value;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Page.navigate", { url: URL });
await sleep(1800);

const applyPalette = async (p) => {
  const vars = Object.entries(p.vars)
    .map(([k, v]) => `${k}:${v} !important;`)
    .join("");
  const css = `
    :root { ${vars} }
    body {
      background:
        radial-gradient(1100px 560px at 8% -8%, color-mix(in srgb, var(--jade) 7%, transparent), transparent 62%),
        radial-gradient(900px 480px at 108% 0%, color-mix(in srgb, var(--cinnabar) 5%, transparent), transparent 58%),
        var(--paper) !important;
    }
    a { border-bottom-color: color-mix(in srgb, var(--cinnabar-dark) 28%, transparent); }
    .sec th { background: color-mix(in srgb, var(--gold) 11%, transparent); }
    .entry { box-shadow: 0 2px 10px color-mix(in srgb, var(--ink) 5%, transparent); }
    ${p.extra}
  `;
  await ev(`(() => {
    let s = document.getElementById('theme-compare-style');
    if (!s) { s = document.createElement('style'); s.id = 'theme-compare-style'; document.head.appendChild(s); }
    s.textContent = ${JSON.stringify(css)};
    document.documentElement.setAttribute('data-theme','light');
  })()`);
  await sleep(250);
};

const scrollTo = async (anchor) => {
  await ev(`(() => { document.documentElement.style.scrollBehavior='auto'; const t=document.getElementById('${anchor}'); const off=document.querySelector('.topbar').offsetHeight + 12; const y=t.getBoundingClientRect().top + window.pageYOffset - off; window.scrollTo(0, y); })()`);
  await sleep(350);
};

const shots = [];
for (const p of palettes) {
  await applyPalette(p);
  for (const anchor of ["s01-1", "s03-2"]) {
    await scrollTo(anchor);
    const shot = await send("Page.captureScreenshot", { format: "png" });
    const file = path.join(DIR, `${p.id}-${anchor}.png`);
    fs.writeFileSync(file, Buffer.from(shot.data, "base64"));
    shots.push({ palette: p, anchor, file });
    console.log("saved", file);
  }
}

// 生成 2x2 对比图（每个锚点一张）
for (const anchor of ["s01-1", "s03-2"]) {
  const items = shots.filter((s) => s.anchor === anchor);
  const html = `<!doctype html><meta charset="utf-8">
  <style>
    body{margin:0;background:#222;font-family:"Microsoft YaHei",sans-serif;}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:10px;}
    .cell{background:#111;border-radius:6px;overflow:hidden;position:relative;}
    .cell img{display:block;width:100%;}
    .lab{position:absolute;left:10px;top:8px;background:rgba(0,0,0,.68);color:#fff;font-size:17px;padding:3px 10px;border-radius:4px;letter-spacing:.05em;}
  </style>
  <div class="grid">
  ${items.map((s) => `<div class="cell"><img src="${path.basename(s.file)}"><div class="lab">${s.palette.name}</div></div>`).join("")}
  </div>`;
  const htmlFile = path.join(DIR, `对比-${anchor}.html`);
  fs.writeFileSync(htmlFile, html);
  await send("Emulation.setDeviceMetricsOverride", { width: 2400, height: 1640, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: pathToFileURL(htmlFile).href });
  await sleep(700);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const out = path.join(DIR, `对比-${anchor}.png`);
  fs.writeFileSync(out, Buffer.from(shot.data, "base64"));
  console.log("saved", out);
}

ws.close();
proc.kill();
process.exit(0);

// 用法：node test/shots.mjs "#s02-1" "#s06-4" ...
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9337;
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(CHROME, ["--headless=new","--disable-gpu","--hide-scrollbars","--remote-debugging-port="+PORT,"--user-data-dir="+process.cwd()+"/.chrome-shots","--window-size=1440,1100","about:blank"], { stdio: "ignore" });
let target;
for (let i=0;i<40;i++){ try{ const r=await fetch(`http://127.0.0.1:${PORT}/json/list`); const l=await r.json(); target=l.find(t=>t.type==="page"); if(target) break; }catch(e){} await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r=>ws.addEventListener("open",r));
let seq=0; const pend=new Map();
ws.addEventListener("message",ev=>{const m=JSON.parse(ev.data); if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);}});
const send=(method,params={})=>new Promise((res,rej)=>{const id=++seq;pend.set(id,{resolve:res,reject:rej});ws.send(JSON.stringify({id,method,params}));});
const ev=async(e)=>{const r=await send("Runtime.evaluate",{expression:e,returnByValue:true}); return r.result && r.result.value;};
const offArg = process.argv.find(a=>a.startsWith("--y="));
const OFFSET = offArg ? Number(offArg.slice(4)) : 0;
const DARK = process.argv.includes("--dark");
const PRINT = process.argv.includes("--print");
const wArg = process.argv.find(a=>a.startsWith("--w="));
const hArg = process.argv.find(a=>a.startsWith("--h="));
const W = wArg ? Number(wArg.slice(4)) : 0;
const H = hArg ? Number(hArg.slice(4)) : 0;
await send("Page.enable"); await send("Runtime.enable");
if (W && H) await send("Emulation.setDeviceMetricsOverride",{width:W,height:H,deviceScaleFactor:1,mobile:true});
await send("Page.navigate",{url:URL}); await sleep(1600);
if (PRINT) await send("Emulation.setEmulatedMedia",{media:"print"});
if (DARK) await ev("document.documentElement.setAttribute('data-theme','dark'); document.querySelector('#btn-theme').setAttribute('aria-pressed',true)");
if (process.argv.includes("--on")) { await ev("document.querySelectorAll('.fig-toggle').forEach(function(b){b.click();})"); }
for (const anchor of process.argv.slice(2).filter((a) => a.startsWith("#"))) {
  await ev(`(() => { document.documentElement.style.scrollBehavior='auto'; const t=document.getElementById('${anchor.slice(1)}'); const off=document.querySelector('.topbar').offsetHeight + 12; const y=t.getBoundingClientRect().top + window.pageYOffset - off + ${OFFSET}; window.scrollTo(0, y); })()`);
  await ev("document.querySelectorAll('details.roster').forEach(function(d){d.open=true;})");
  await sleep(400);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  const name = "shot" + anchor.replace(/[#]/g, "-") + ".png";
  fs.writeFileSync(name, Buffer.from(shot.data, "base64"));
  console.log("saved", name, "scrollY=", await ev("Math.round(window.scrollY)"));
}
ws.close(); proc.kill(); process.exit(0);

// 卷四验收：搜索、锚点、条目数
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PORT = 9341;
const URL = pathToFileURL(path.resolve("dist/汉末三国手册.html")).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(CHROME, ["--headless=new","--disable-gpu","--hide-scrollbars","--remote-debugging-port="+PORT,"--user-data-dir="+process.cwd()+"/.chrome-geo","--window-size=1440,1200","about:blank"], { stdio: "ignore" });
let target;
for (let i=0;i<40;i++){ try{ const r=await fetch(`http://127.0.0.1:${PORT}/json/list`); const l=await r.json(); target=l.find(t=>t.type==="page"); if(target) break; }catch(e){} await sleep(250); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r=>ws.addEventListener("open",r));
let seq=0; const pend=new Map();
ws.addEventListener("message",ev=>{const m=JSON.parse(ev.data); if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);}});
const send=(method,params={})=>new Promise((res,rej)=>{const id=++seq;pend.set(id,{resolve:res,reject:rej});ws.send(JSON.stringify({id,method,params}));});
const ev=async(e)=>{const r=await send("Runtime.evaluate",{expression:e,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value;};
await send("Page.enable"); await send("Runtime.enable"); await send("Page.navigate",{url:URL}); await sleep(1600);
const out={};
out.entries=await ev("document.querySelectorAll('.entry').length");
out.groups=await ev("[...document.querySelectorAll('#s04-3 .group-title')].map(x=>x.textContent)");
out.t43Rows=await ev("document.querySelectorAll('#t43-list ~ table tr, table').length");
for (const term of ["陇县","历阳","郯","雒","白狼山","邓城","平阳","许都","甘陵","廮陶","居延","白陉"]) {
  await ev(`(() => { const q=document.getElementById('q'); q.value=${JSON.stringify(term)}; q.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await sleep(250);
  out["q:"+term]=await ev("[...document.querySelectorAll('#results .rit')].slice(0,3).map(x=>x.textContent.trim())");
}
for (const id of ["zhou-today","t43-list"]) {
  await ev(`(() => { const q=document.getElementById('q'); q.value=''; q.dispatchEvent(new Event('input',{bubbles:true})); document.documentElement.style.scrollBehavior='auto'; location.hash='#${id}'; })()`);
  await sleep(700);
  out["anchor:"+id]=await ev(`Math.round(document.getElementById('${id}').getBoundingClientRect().top)`);
}
out.jsErrors=await ev("window.__err || null");
console.log(JSON.stringify(out,null,1));
ws.close(); proc.kill(); process.exit(0);

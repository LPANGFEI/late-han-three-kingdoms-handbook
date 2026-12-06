// 全量一致性审查（核心）：结构、互引、名录、年份、年表。
// 用法：node scripts/audit-consistency.mjs
// 输出：stdout 摘要；明细写入 .cache/c-claims.txt、c-shorty.txt、c-death.txt（.cache 不入库）。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SNAP = path.join(ROOT, "src");
const DATA = path.join(SNAP, "data");
const CONTENT = path.join(SNAP, "content");
const ASSETS = path.join(SNAP, "assets");

const readJSON = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const readTxt = (p) => fs.readFileSync(p, "utf8");
fs.mkdirSync(path.join(ROOT, ".cache"), { recursive: true });

const outline = readJSON(path.join(DATA, "outline.json"));
const core = readJSON(path.join(DATA, "core-roster.json"));
const files = fs.readdirSync(DATA).filter((f) => f.endsWith(".json") && f !== "outline.json" && f !== "core-roster.json");
const byFile = {};
let entries = [];
for (const f of files) { const arr = readJSON(path.join(DATA, f)); byFile[f] = arr; entries = entries.concat(arr); }

const R = [];
const log = (s = "") => R.push(s);

/* ============ A 结构 ============ */
log("## A 结构");
const byId = new Map(); const dupIds = [];
for (const e of entries) { if (byId.has(e.id)) dupIds.push(e.id); byId.set(e.id, e); }
const sections = new Map(); const dupSec = []; const secNums = new Map(); const dupNum = [];
for (const v of outline.volumes) for (const s of v.sections) {
  if (sections.has(s.id)) dupSec.push(s.id);
  sections.set(s.id, s);
  if (secNums.has(s.num)) dupNum.push(s.num + ":" + s.id + "/" + secNums.get(s.num).id);
  secNums.set(s.num, s);
}
log(`A1 条目 ${entries.length}；重复id：${dupIds.join(",") || "无"}；重复节id：${dupSec.join(",") || "无"}；重复节号：${dupNum.join(",") || "无"}`);
const typeCnt = {};
for (const e of entries) typeCnt[e.type] = (typeCnt[e.type] || 0) + 1;
log(`A2 类型：${JSON.stringify(typeCnt)}`);
const secCnt = {};
for (const e of entries) secCnt[e.section] = (secCnt[e.section] || 0) + 1;
log(`A3 各节条目：${Object.entries(secCnt).map(([k, v]) => k + "=" + v).join(" ")}`);
log(`A4 各文件：${files.map((f) => `${f}=${byFile[f].length}[${[...new Set(byFile[f].map((e) => e.section))].join("/")}]`).join(" ")}`);
const badSec = entries.filter((e) => !sections.has(e.section)).map((e) => e.id);
const badRel = [];
for (const e of entries) if (e.related) for (const r of e.related) if (!byId.has(r)) badRel.push(`${e.id}->${r}`);
log(`A5 坏 section：${badSec.join(",") || "无"}；坏 related：${badRel.join(",") || "无"}`);
const aliasMap = new Map(); const aliasConf = [];
for (const e of entries) for (const n of [e.title, ...(e.aliases || [])]) {
  if (!n) continue;
  if (aliasMap.has(n) && aliasMap.get(n) !== e.id) aliasConf.push(`「${n}」${aliasMap.get(n)}/${e.id}`);
  else aliasMap.set(n, e.id);
}
log(`A6 别名冲突：${aliasConf.join("；") || "无"}`);

/* 文件引用 */
const referenced = new Set();
for (const v of outline.volumes) for (const s of v.sections) for (const k of ["file", "after", "after2", "svg", "svg2"]) if (s[k]) referenced.add(s[k]);
const mdFiles = fs.readdirSync(CONTENT);
const orphanMd = mdFiles.filter((f) => !referenced.has(f));
const assetFiles = fs.readdirSync(ASSETS);
const orphanAsset = assetFiles.filter((f) => !referenced.has(f) && !entries.some((e) => e.svg === f));
log(`A7 闲置md：${orphanMd.join(",") || "无"}；闲置asset：${orphanAsset.join(",") || "无"}`);

/* ============ B 互引 ============ */
log("\n## B 互引");
const anchorOk = new Set([...byId.keys(), ...sections.keys(), ...outline.volumes.map((v) => v.id)]);
for (const v of outline.volumes) for (const s of v.sections) {
  if (s.figNo) anchorOk.add(`fig-${s.figNo}`);
  if (s.figNo2) anchorOk.add(`fig-${s.figNo2}`);
}
for (const f of files) for (const e of byFile[f]) if (e.figNo) anchorOk.add(`fig-${e.figNo}`);
const htmlIds = new Set();
for (const f of mdFiles) {
  if (!f.endsWith(".md")) continue;
  const t = readTxt(path.join(CONTENT, f));
  for (const m of t.matchAll(/id="([\w-]+)"/g)) htmlIds.add(m[1]);
  for (const m of t.matchAll(/\{#([\w-]+)\}/g)) htmlIds.add(m[1]);
}
for (const id of htmlIds) anchorOk.add(id);
const badLinks = [];
for (const f of mdFiles) {
  if (!f.endsWith(".md")) continue;
  const t = readTxt(path.join(CONTENT, f));
  for (const m of t.matchAll(/\]\(#([\w-]+)\)/g)) if (!anchorOk.has(m[1])) badLinks.push(`${f}:#${m[1]}`);
  for (const m of t.matchAll(/\[\[([\w-]+)\|/g)) if (!anchorOk.has(m[1])) badLinks.push(`${f}:[[${m[1]}]]`);
}
log(`B1 md 坏内链：${badLinks.join("；") || "无"}`);
const badJsonLinks = [];
const jsonTextFields = [];
for (const f of files) for (const e of byFile[f]) {
  const strs = [e.lede, ...(e.points || []), ...(e.caveats || []).map((c) => c.text), e.source, e.caption];
  for (const t of strs) { if (!t) continue; jsonTextFields.push({ file: f, id: e.id, text: t }); }
  for (const t of strs) {
    if (!t) continue;
    for (const m of t.matchAll(/\[\[([\w-]+)\|/g)) if (!anchorOk.has(m[1])) badJsonLinks.push(`${e.id}->[[${m[1]}]]`);
  }
}
log(`B2 JSON 坏内链：${badJsonLinks.join("；") || "无"}`);

/* “见 X.X” 引用 */
const numSet = new Set([...secNums.keys()]);
const badSecRefs = [];
const allTexts = [];
for (const f of mdFiles) if (f.endsWith(".md")) allTexts.push({ src: f, t: readTxt(path.join(CONTENT, f)) });
for (const jf of jsonTextFields) allTexts.push({ src: jf.id, t: jf.text });
allTexts.push({ src: "outline", t: JSON.stringify(outline) });
for (const { src, t } of allTexts) {
  for (const m of t.matchAll(/见\s*(?:第)?([0-9]{1,2}\.[0-9]{1,2}|A\.[0-9])/g)) {
    if (!numSet.has(m[1])) badSecRefs.push(`${src}: 见 ${m[1]}`);
  }
}
log(`B3 “见X.X”失效：${badSecRefs.join("；") || "无"}`);

/* ============ C 数字声明 ============ */
log("\n## C 数字");
const claimScan = [];
const claimSources = [
  { src: "outline", t: readTxt(path.join(DATA, "outline.json")) .replace(/\\n/g, " ") },
  ...mdFiles.filter((f) => f.endsWith(".md")).map((f) => ({ src: f, t: readTxt(path.join(CONTENT, f)) })),
  ...jsonTextFields.map((j) => ({ src: j.id, t: j.text })),
];
const numPat = /[0-9０-９一二三四五六七八九十百千]{1,6}\s?(?:条|人|州|郡国|郡|县|关隘|战|役|幅|张|表|卡|行|万字|万|位|名|处|组|卷|节|篇|家|路|次)/g;
const seen = new Set();
for (const { src, t } of claimSources) {
  for (const m of t.matchAll(numPat)) {
    const s = m[0].replace(/\s/g, "");
    if (/^(一|二|三|四|五|六|七|八|九|十|百|千)+$/.test(s)) continue;
    const ctx = t.slice(Math.max(0, m.index - 26), m.index + m[0].length + 10).replace(/\n/g, " ");
    const key = src + "|" + ctx;
    if (seen.has(key)) continue;
    seen.add(key);
    claimScan.push(`${src} :: …${ctx}…`);
  }
}
log(`C1 数字声明扫描 ${claimScan.length} 处（详见输出文件 c-claims.txt）`);
fs.writeFileSync(path.join(ROOT, ".cache/c-claims.txt"), claimScan.join("\n"), "utf8");

/* 实际数 */
const t66 = readTxt(path.join(CONTENT, "t66-roster.md"));
const rosterRows = [];
for (const line of t66.split(/\r?\n/)) {
  if (!/^\|/.test(line)) continue;
  if (/^\|\s*-+/.test(line) || /^\| 姓名/.test(line)) continue;
  const cells = line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  const m = cells[0].match(/^\[([^\]]+)\]\(#([\w-]+)\)$/);
  rosterRows.push({ name: m ? m[1] : cells[0], anchor: m ? m[2] : null, zi: cells[1], camp: cells[2], death: cells[3], blurb: cells[4] });
}
const campCnt = {};
for (const r of rosterRows) campCnt[r.camp] = (campCnt[r.camp] || 0) + 1;
const anchored = rosterRows.filter((r) => r.anchor).length;
log(`C2 名录：${rosterRows.length} 行；带锚 ${anchored}；无锚 ${rosterRows.length - anchored}；阵营：${JSON.stringify(campCnt)}`);
const badAnchor = rosterRows.filter((r) => r.anchor && !byId.has(r.anchor)).map((r) => `${r.name}->${r.anchor}`);
const anchorMismatch = rosterRows.filter((r) => r.anchor && byId.has(r.anchor) && byId.get(r.anchor).title !== r.name).map((r) => `${r.name}->${byId.get(r.anchor).title}`);
log(`C3 名录坏锚：${badAnchor.join(",") || "无"}；指向他人：${anchorMismatch.join(",") || "无"}`);
const rowDup = []; const rowNames = new Set();
for (const r of rosterRows) { if (rowNames.has(r.name)) rowDup.push(r.name); rowNames.add(r.name); }
log(`C4 名录重名：${rowDup.join(",") || "无"}`);

/* 6.4 vs core */
const e64 = entries.filter((e) => e.section === "s06-4");
const e65 = entries.filter((e) => e.section === "s06-5");
const coreNames = []; for (const g of core.groups) for (const p of g.people) coreNames.push(p[0]);
const e64t = new Set(e64.map((e) => e.title));
log(`C5 6.4=${e64.length} 条；名单=${coreNames.length}；名单缺条目：${coreNames.filter((n) => !e64t.has(n)).join("、") || "无"}；条目不在名单：${e64.filter((e) => !coreNames.includes(e.title)).map((e) => e.title).join("、") || "无"}`);

/* 6.5 vs 历史名单（143 条规划稿）：只校验计划内人物是否仍在册，扩写新增不报错 */
const md65 = readTxt(path.join(ROOT, "review/6.5名单.md"));
const plan = {}; let curGroup = null;
for (const line of md65.split(/\r?\n/)) {
  const h = line.match(/^## (.+?)（(\d+)）\s*$/);
  if (h) { curGroup = h[1]; plan[curGroup] = []; continue; }
  if (curGroup && line.trim() && !line.startsWith("#") && !line.startsWith("口径") && !line.startsWith("合计")) {
    plan[curGroup] = line.trim().replace(/。$/, "").split("、").map((s) => s.trim()).filter(Boolean);
  }
}
const planAll = Object.values(plan).flat();
const e65t = e65.map((e) => e.title);
const planMissing = planAll.filter((n) => !e65t.includes(n));
const planAdded = e65t.filter((n) => !planAll.includes(n));
log(`C6 6.5=${e65.length} 条；历史名单=${planAll.length}（规划稿）；名单缺：${planMissing.join("、") || "无"}；较历史名单新增：${planAdded.length}（常态，不报错）`);
const dupName65 = []; const nm = new Set();
for (const e of [...e64, ...e65]) { if (nm.has(e.title)) dupName65.push(e.title); nm.add(e.title); }
log(`C7 6.4+6.5 重名：${dupName65.join("、") || "无"}`);

/* 名录卒年 vs titleFull / lede */
const deathMis = [];
for (const r of rosterRows) {
  if (!r.anchor || !byId.has(r.anchor)) continue;
  const e = byId.get(r.anchor);
  const tf = e.titleFull || "";
  const m = tf.match(/（[^）]*?[—\-–－]([0-9]{2,3})）/);
  if (!m) continue;
  const ty = m[1];
  const ry = (r.death.match(/[0-9]{2,3}/) || [])[0];
  if (ry && ry !== ty) deathMis.push(`${r.name}: 名录「${r.death}」vs 条目「${tf}」`);
  if (!ry && r.death !== "—") deathMis.push(`${r.name}: 名录「${r.death}」vs 条目「${tf}」`);
}
log(`C8 名录卒年≠titleFull：${deathMis.join("；") || "无"}`);
const ledeMis = [];
const deathKW = "(卒|被杀|遇害|赐死|自杀|病死|伏诛|被斩|下狱死|薨|崩)";
for (const r of rosterRows) {
  if (!r.anchor || !byId.has(r.anchor)) continue;
  const ry = (r.death.match(/[0-9]{2,3}/) || [])[0];
  if (!ry) continue;
  const e = byId.get(r.anchor);
  for (const field of [e.lede || "", ...(e.points || [])]) {
    const pats = [
      new RegExp(r.name + "[^。；\\n0-9]{0,6}([0-9]{3})\\s*年[^。；\\n]{0,8}?" + deathKW),
      new RegExp("([0-9]{3})\\s*年[^。；\\n0-9]{0,8}?" + r.name + "[^。；\\n]{0,6}?" + deathKW),
    ];
    for (const p of pats) {
      const m = field.match(p);
      if (m && m[1] !== ry) ledeMis.push(`${r.name}(名录${ry}): ${m[1]} «${field.slice(0, 52)}…»`);
    }
  }
}
log(`C9 名录卒年 vs lede/points：${[...new Set(ledeMis)].join("；") || "无"}`);

/* ============ D 年份 ============ */
log("\n## D 年份");
const eras = {
  // 汉
  "建武": 25, "永平": 58,
  "延熹": 158, "永康(汉)": 167, "建宁": 168, "熹平": 172, "光和": 178, "中平": 184,
  "光熹": 189, "昭宁": 189, "永汉": 189, "初平": 190, "兴平": 194, "建安": 196, "延康": 220,
  // 魏
  "黄初": 220, "太和": 227, "青龙": 233, "景初": 237, "正始": 240, "嘉平": 249, "正元": 254,
  "甘露(魏)": 256, "景元": 260, "咸熙": 264,
  // 蜀
  "章武": 221, "建兴(蜀)": 223, "延熙": 238, "景耀": 258, "炎兴": 263,
  // 吴
  "黄武": 222, "黄龙": 229, "嘉禾": 232, "赤乌": 238, "太元(吴)": 251, "神凤": 252,
  "建兴(吴)": 252, "五凤": 254, "太平": 256, "永安(吴)": 258, "元兴": 264, "甘露(吴)": 265,
  "宝鼎": 266, "建衡": 269, "凤凰": 272, "天册": 275, "天玺": 276, "天纪": 277,
  "元兴(汉)": 105,
  // 晋
  // 本书以 266 为泰始元年；泰始 N 年＝265＋N，较《晋书》传统纪年（265 为元年）晚一年；引文保留原书纪年时加注
  "泰始": 266, "咸宁": 275, "太康": 280, "太熙": 290, "永熙": 290, "永平(晋)": 291,
  "元康": 291, "永康(晋)": 300, "永宁": 301, "太安": 302, "永安(晋)": 304, "建武(晋)": 304,
  "光熙": 306, "永嘉": 307, "建兴(晋)": 313,
};
const eraNames = {};
for (const [k, v] of Object.entries(eras)) {
  const base = k.replace(/\(.+\)$/, "");
  (eraNames[base] = eraNames[base] || []).push(...[].concat(v));
}
const cn = { "元": 1, "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
function cnNum(s) {
  if (s === "元") return 1;
  if (/^[一二三四五六七八九]$/.test(s)) return cn[s];
  if (s === "十") return 10;
  const m = s.match(/^([一二三四五六七八九])?十([一二三四五六七八九])?$/);
  if (m) return (m[1] ? cn[m[1]] : 1) * 10 + (m[2] ? cn[m[2]] : 0);
  return NaN;
}
const eraIssue = [];
const eraChecked = [];
for (const { src, t } of claimSources) {
  for (const m of t.matchAll(/([\u4e00-\u9fa5]{2})(元|[一二三四五六七八九十]{1,3})年（\s*(公元|公元前)?\s*([0-9]{2,4})\s*年/g)) {
    const era = m[1], yn = cnNum(m[2]), bc = m[3] === "公元前", gy = parseInt(m[4], 10);
    if (!eraNames[era]) continue;
    const cands = [].concat(...eraNames[era].map((s) => (bc ? 1 - (s + yn - 1) : s + yn - 1)));
    // 公元前换算：年号本身在公元后，忽略 BC 情形
    eraChecked.push(`${src}:${era}${m[2]}年→${gy}`);
    if (!cands.includes(gy)) eraIssue.push(`${src}: ${era}${m[2]}年（公元 ${gy} 年）应为 ${cands.join("/")}`);
  }
}
log(`D1 年号括注核验 ${eraChecked.length} 处；不符：${eraIssue.join("；") || "无"}`);

/* 短式年份（缺“公元”） */
const shortYear = [];
for (const { src, t } of claimSources) {
  for (const m of t.matchAll(/[（(]\s*([0-9]{3})\s*年?\s*[）)]/g)) {
    const y = Number(m[1]);
    if (y < 146 || y > 280) continue;
    shortYear.push(`${src}: （${m[1]}） «${t.slice(Math.max(0, m.index - 22), m.index + m[0].length + 4).replace(/\n/g, " ")}»`);
  }
}
log(`D2 短式（无公元）年份括注 ${shortYear.length} 处（详见 c-shorty.txt）`);
fs.writeFileSync(path.join(ROOT, ".cache/c-shorty.txt"), shortYear.join("\n"), "utf8");

/* 人名死亡年跨文件 */
const nameDeath = new Map();
for (const e of entries) {
  if (e.type !== "person") continue;
  const tf = e.titleFull || "";
  const m = tf.match(/[（(][^）)]*?[—\-–－]([0-9]{2,3})[）)]/);
  if (m) nameDeath.set(e.title, m[1]);
}
const deathCtx = [];
const objVerb = /(?:破|斩|杀|败|降|诛|围|攻|讨|击|禽|获|废|黜)(?:于)?\s*$/;
for (const [name, dy] of nameDeath) {
  for (const { src, t } of allTexts) {
    if (src === "outline" || src === "t66-roster.md") continue;
    const pats = [
      new RegExp(name + "[^。；\\n0-9]{0,6}([0-9]{3})\\s*年[^。；\\n]{0,8}?" + deathKW, "g"),
      new RegExp("([0-9]{3})\\s*年[^。；\\n0-9]{0,8}?" + name + "[^。；\\n]{0,6}?" + deathKW, "g"),
    ];
    for (const p of pats) {
      for (const m of t.matchAll(p)) {
        if (m[1] === dy) continue;
        const nameIdx = m[0].indexOf(name);
        const pre = nameIdx >= 0
          ? m[0].slice(Math.max(0, nameIdx - 4), nameIdx)
          : t.slice(Math.max(0, m.index - 4), m.index);
        if (objVerb.test(pre)) continue;
        deathCtx.push(`${name}(卒${dy}) ${src}: «${t.slice(Math.max(0, m.index - 12), m.index + 52).replace(/\n/g, " ")}»`);
      }
    }
  }
}
const deathUniq = [...new Set(deathCtx)];
log(`D3 死亡年疑似冲突 ${deathUniq.length} 处（详见 c-death.txt）`);
fs.writeFileSync(path.join(ROOT, ".cache/c-death.txt"), deathUniq.join("\n"), "utf8");

/* 年表连续性 */
const ch = readJSON(path.join(DATA, "chronology-v12.json"));
const d4bad = [];
const bySec = {};
for (const e of ch) (bySec[e.section] = bySec[e.section] || []).push(e);
for (const [sec, arr] of Object.entries(bySec)) {
  const years = arr.map((e) => (e.title.match(/^(\d{2,3})年/) || [])[1]).filter(Boolean).map(Number);
  const sorted = [...years].every((y, i) => i === 0 || y >= years[i - 1]);
  const uniq = [...new Set(years)];
  const range = { "s12-1": [146, 183], "s12-2": [184, 220], "s12-3": [221, 263], "s12-4": [264, 280] }[sec];
  let missing = [];
  if (range) for (let y = range[0]; y <= range[1]; y++) if (!uniq.includes(y)) missing.push(y);
  log(`D4 ${sec}：${arr.length} 条，年 ${Math.min(...years)}—${Math.max(...years)}，有序=${sorted}，缺口：${missing.join(",") || "无"}`);
  if (!sorted) d4bad.push(`${sec} 年份无序`);
  if (missing.length) d4bad.push(`${sec} 缺口 ${missing.join(",")}`);
}

/* ============ E 字数 ============ */
log("\n## E 字数");
let chars = 0;
for (const e of entries) {
  const t = [e.titleFull || "", e.lede || "", ...(e.points || []), ...(e.caveats || []).map((c) => c.text), e.source || "", e.quote ? (e.quote.text || "") : ""].join("");
  chars += (t.match(/[\u4e00-\u9fff]/g) || []).length;
}
let mdChars = 0;
for (const f of mdFiles) if (f.endsWith(".md")) { const t = readTxt(path.join(CONTENT, f)); mdChars += (t.match(/[\u4e00-\u9fff]/g) || []).length; }
log(`E1 条目汉字 ${(chars / 10000).toFixed(2)} 万；md 汉字 ${(mdChars / 10000).toFixed(2)} 万；合计 ${((chars + mdChars) / 10000).toFixed(2)} 万`);

/* ============ F 硬性失败 ============ */
// A7 闲置资产、D2 短式年份、D3 疑似冲突为扫描项，基线非零，不计硬失败
const fails = [];
const need0 = (name, arr) => { if (arr.length) fails.push(`${name}：${arr.join("；")}`); };
need0("A1 重复id", dupIds);
need0("A1 重复节id", dupSec);
need0("A1 重复节号", dupNum);
need0("A5 坏 section", badSec);
need0("A5 坏 related", badRel);
need0("A6 别名冲突", aliasConf);
need0("B1 md 坏内链", badLinks);
need0("B2 JSON 坏内链", badJsonLinks);
need0("B3 “见X.X”失效", badSecRefs);
need0("C3 名录坏锚", badAnchor);
need0("C3 名录指向他人", anchorMismatch);
need0("C4 名录重名", rowDup);
need0("C5 名单缺条目", coreNames.filter((n) => !e64t.has(n)));
need0("C5 条目不在名单", e64.filter((e) => !coreNames.includes(e.title)).map((e) => e.title));
need0("C6 名单缺", planMissing);
need0("C7 6.4+6.5 重名", dupName65);
need0("C8 名录卒年≠titleFull", deathMis);
need0("C9 卒年冲突", [...new Set(ledeMis)]);
need0("D1 年号不符", eraIssue);
need0("D4 年表", d4bad);
log("\n## F 硬性失败");
log(fails.length ? fails.join("\n") : "无");

console.log(R.join("\n"));
if (fails.length) process.exitCode = 1;

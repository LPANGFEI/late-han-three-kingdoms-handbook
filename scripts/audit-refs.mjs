// 全量一致性审查（引用与声明）：数据分片映射、锚点、11.3 组引用、嵌表行数、数字声明扫描。
// 0.1/0.2 不一致时以退出码 1 结束。
// 用法：node scripts/audit-refs.mjs
// 输出：stdout。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "src/data");
const CONTENT = path.join(ROOT, "src/content");
const ASSETS = path.join(ROOT, "src/assets");
const readJSON = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const readTxt = (p) => fs.readFileSync(p, "utf8");

const outline = readJSON(path.join(DATA, "outline.json"));
const files = fs.readdirSync(DATA).filter((f) => f.endsWith(".json") && f !== "outline.json" && f !== "core-roster.json");
const byFile = {};
let entries = [];
for (const f of files) { const arr = readJSON(path.join(DATA, f)); byFile[f] = arr; entries = entries.concat(arr); }
const byId = new Map(entries.map((e) => [e.id, e]));
const sections = new Map();
const secNums = new Map();
for (const v of outline.volumes) for (const s of v.sections) { sections.set(s.id, s); secNums.set(s.num, s); }
const mdFiles = fs.readdirSync(CONTENT).filter((f) => f.endsWith(".md"));
const md = {}; for (const f of mdFiles) md[f] = readTxt(path.join(CONTENT, f));
const R = []; const log = (s = "") => R.push(s);

/* 0. 数据分片与 README 映射表双向一致（映射表是批次名语义的唯一出处） */
const dataReadme = readTxt(path.join(DATA, "README.md"));
const mapped = new Set([...dataReadme.matchAll(/^\|\s*([\w.-]+\.json)\s*\|/gm)].map((m) => m[1]));
const unmapped = files.filter((f) => !mapped.has(f));
const ghost = [...mapped].filter((f) => !fs.existsSync(path.join(DATA, f)));
log(`## 0 数据分片映射`);
log(`0.1 未入 README 映射表：${unmapped.join("、") || "无"}`);
log(`0.2 映射表指向不存在文件：${ghost.join("、") || "无"}`);
if (unmapped.length || ghost.length) process.exitCode = 1;

/* 1. 所有锚点：{#id} 标题锚 + id="..." */
const anchorDefs = new Map();
const dupeAnchor = [];
for (const f of mdFiles) {
  for (const m of md[f].matchAll(/\{#([\w-]+)\}/g)) {
    if (anchorDefs.has(m[1])) dupeAnchor.push(`${m[1]} (${anchorDefs.get(m[1])}/${f})`);
    else anchorDefs.set(m[1], f);
  }
  for (const m of md[f].matchAll(/id="([\w-]+)"/g)) {
    if (anchorDefs.has(m[1])) dupeAnchor.push(`${m[1]} (${anchorDefs.get(m[1])}/${f})`);
    else anchorDefs.set(m[1], f);
  }
}
log(`## 1 锚点`);
log(`1.1 md 锚点定义 ${anchorDefs.size} 个；重复定义：${dupeAnchor.join("；") || "无"}`);
const anchorOk = new Set([...byId.keys(), ...sections.keys(), ...outline.volumes.map((v) => v.id), ...anchorDefs.keys()]);
for (const v of outline.volumes) for (const s of v.sections) {
  if (s.figNo) anchorOk.add(`fig-${s.figNo}`);
  if (s.figNo2) anchorOk.add(`fig-${s.figNo2}`);
}
for (const f of files) for (const e of byFile[f]) if (e.figNo) anchorOk.add(`fig-${e.figNo}`);

/* 2. md 与 JSON 中所有 #锚 链接（] (#id) 形式） */
const badMd = [];
for (const f of mdFiles) for (const m of md[f].matchAll(/\]\(#([\w-]+)\)/g)) if (!anchorOk.has(m[1])) badMd.push(`${f} #${m[1]}`);
const jsonTexts = [];
for (const f of files) for (const e of byFile[f]) {
  const fields = { lede: e.lede, yanyi: e.yanyi, source: e.source, caption: e.caption };
  for (const p of e.points || []) fields["point"] = (fields["point"] || "") + " " + p;
  for (const c of e.caveats || []) fields["caveat"] = (fields["caveat"] || "") + " " + c.text;
  for (const [k, t] of Object.entries(fields)) if (t) jsonTexts.push({ id: e.id, field: k, t });
}
const badJson = []; const badJsonWiki = [];
for (const { id, field, t } of jsonTexts) {
  for (const m of t.matchAll(/\]\(#([\w-]+)\)/g)) if (!anchorOk.has(m[1])) badJson.push(`${id}.${field} #${m[1]}`);
  for (const m of t.matchAll(/\[\[([\w-]+)\|/g)) if (!anchorOk.has(m[1])) badJsonWiki.push(`${id}.${field} [[${m[1]}]]`);
}
log(`1.2 md 坏链接：${badMd.join("；") || "无"}`);
log(`1.3 JSON 坏链接：${badJson.join("；") || "无"}；坏 [[wiki]]：${badJsonWiki.join("；") || "无"}`);

/* 3. 11.3 组引用：条目 yanyi 里“见 11.3 X-XX”或 #y-* 指向的组是否存在 */
const yGroups = new Map();
for (const m of md["v11-3.md"].matchAll(/^## (.+?) \{#(y-[\w-]+)\}/gm)) yGroups.set(m[2], m[1]);
log(`1.4 11.3 组：${yGroups.size} 个（人/战/事/表？）`);
const yRefs = [];
for (const { id, field, t } of jsonTexts) {
  for (const m of t.matchAll(/#(y-[\w-]+)/g)) if (!yGroups.has(m[1])) yRefs.push(`${id}.${field} #${m[1]}`);
  for (const m of t.matchAll(/11\.3\s*(人|战|事)-(\d{2})/g)) {
    const yPrefix = { 人: "y-r", 战: "y-z", 事: "y-s" };
    const cand = yPrefix[m[1]] + m[2];
    if (!cand) yRefs.push(`${id}.${field} 11.3 ${m[1]}-${m[2]} 未找到`);
  }
}
log(`1.5 条目引 11.3 坏组：${yRefs.join("；") || "无"}`);

/* 4. 嵌表：各 md 中 markdown 表数量 */
log(`## 2 嵌表（md 内以 | 开头连续行成表）`);
const tableCnt = {}; const tableTitles = {};
for (const f of mdFiles) {
  const lines = md[f].replace(/\r\n/g, "\n").split("\n");
  let n = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^\|/.test(lines[i].trim()) && !/^\|/.test((lines[i - 1] || "").trim())) n++;
  }
  if (n) { tableCnt[f] = n; }
}
log(`2.1 各文件表数：${Object.entries(tableCnt).map(([f, n]) => `${f}=${n}`).join(" ")}`);
const totalTables = Object.values(tableCnt).reduce((a, b) => a + b, 0);
log(`2.2 md 表合计 ${totalTables}（含 t*.md 独立表与 6.6 roster 表）`);

/* 5. t42/t43 行数 */
function rowCnt(f) {
  const lines = md[f].split(/\r?\n/);
  let n = 0, inT = false;
  for (const l of lines) {
    if (!/^\|/.test(l.trim())) { inT = false; continue; }
    if (!inT) { inT = true; continue; }
    if (/^\|[\s:\-|]+\|$/.test(l.trim())) continue;
    n++;
  }
  return n;
}
log(`2.3 t42 行=${rowCnt("t42-junguo.md")}；t43 行=${rowCnt("t43-list.md")}；t66 行=${rowCnt("t66-roster.md")}；t56 行=${rowCnt("t56-battles.md")}`);

/* 6. 类型与分布 */
const typeCnt = {}; for (const e of entries) typeCnt[e.type] = (typeCnt[e.type] || 0) + 1;
const secCnt = {}; for (const e of entries) secCnt[e.section] = (secCnt[e.section] || 0) + 1;
log(`## 3 数据`);
log(`3.1 类型：${JSON.stringify(typeCnt)}；条目 ${entries.length}`);
log(`3.2 各节：${Object.entries(secCnt).map(([k, v]) => k + "=" + v).join(" ")}`);
const cardEnts = entries.filter((e) => e.type === "card");
const cardBySec = {}; for (const e of cardEnts) cardBySec[e.section] = (cardBySec[e.section] || 0) + 1;
log(`3.3 卡片分布：${JSON.stringify(cardBySec)}`);

/* 7. 声明扫描：从 outline + md 提取 数量+量词 */
log(`## 4 数字声明（outline、1.1、卷首）`);
const claimPat = /[0-9一二三四五六七八九十百千]{1,6}\s?(?:条|人|州|郡国|郡|县|关隘|战役|篇|幅|张|嵌表|表|卡|行|组|位|节|卷|万字|万)/g;
const claims = [];
const sources = [
  { src: "outline.json", t: JSON.stringify(outline) },
  ...mdFiles.map((f) => ({ src: f, t: md[f] })),
];
for (const { src, t } of sources) {
  for (const m of t.matchAll(claimPat)) {
    if (/^(一|二|三|四|五|六|七|八|九|十|百|千)+$/.test(m[0].replace(/\s/g, ""))) continue;
    const ctx = t.slice(Math.max(0, m.index - 24), m.index + m[0].length + 8).replace(/\\n|\n/g, " ");
    claims.push(`${src} «…${ctx}…»`);
  }
}
const uniq = [...new Set(claims)];
log(uniq.join("\n"));
console.log(R.join("\n"));
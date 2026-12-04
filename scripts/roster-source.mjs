// 给 6.6 人名索引加「史源」列：取人物条目 source 的首书。
// 用法：node scripts/roster-source.mjs
// 只改 src/content/t66-roster.md；无专条人物标「—」。

import fs from "node:fs";

const DATA = "src/data";
const ROSTER = "src/content/t66-roster.md";

const entries = [];
for (const f of fs.readdirSync(DATA).filter((x) => /^people.*\.json$/.test(x))) {
  const arr = JSON.parse(fs.readFileSync(`${DATA}/${f}`, "utf8"));
  if (Array.isArray(arr)) entries.push(...arr);
}
const byId = new Map(entries.map((e) => [e.id, e]));

const bookOf = (source) => {
  const m = String(source || "").match(/《([^》]+)》/);
  return m ? m[1].split("·")[0].trim() : "";
};

const lines = fs.readFileSync(ROSTER, "utf8").replace(/\r\n/g, "\n").split("\n");
if (lines.some((l) => /^\|\s*姓名\s*\|.*史源/.test(l))) {
  console.log("roster already has 史源 column; skip");
  process.exit(0);
}
let section = null;
let changed = 0;
const warnings = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];

  if (line.startsWith("### 6.6a")) { section = "a"; continue; }
  if (line.startsWith("### 6.6b")) { section = "b"; continue; }
  if (!section || !line.startsWith("|")) continue;

  if (/^\|\s*姓名\s*\|/.test(line)) {
    lines[i] = "| 姓名 | 字 | 阵营 | 卒年 | 史源 | 一句定位 |";
    if (lines[i + 1] && /^\|[\s:\-|]+\|$/.test(lines[i + 1])) {
      lines[i + 1] = "|---|---|---|---|---|---|";
    }
    continue;
  }
  if (/^\|[\s:\-|]+\|$/.test(line)) continue;

  const cells = line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  if (cells.length !== 5) {
    warnings.push(`第 ${i + 1} 行列数 ${cells.length}：${line.slice(0, 60)}`);
    continue;
  }

  const link = cells[0].match(/^\[([^\]]+)\]\(#([\w-]+)\)$/);
  let book = "—";
  if (link) {
    const e = byId.get(link[2]);
    const b = e ? bookOf(e.source) : "";
    if (b) book = `《${b}》`;
    else warnings.push(`${link[1]} 有链无条目或无 source`);
  }

  lines[i] = `| ${cells.slice(0, 4).join(" | ")} | ${book} | ${cells[4]} |`;
  changed++;
}

const intro = "6.4 核心小传、6.5 重要条目共 296 人有专条，另 49 位无专条人物；拆两表，表内按阵营排列，字号、卒年以条目或通行说法为准；详传点姓名跳转。";
const introNew = "6.4 核心小传、6.5 重要条目共 296 人有专条，另 49 位无专条人物；拆两表，表内按阵营排列，字号、卒年以条目或通行说法为准；史源取条目主传首书，无专条者标「—」；详传点姓名跳转。";
const idx = lines.indexOf(intro);
if (idx >= 0) {
  lines[idx] = introNew;
  lines.splice(idx + 1, 0, "", "史源只取首书：《三国志》《后汉书》《晋书》之外，医书、类书、画史等文献照标；演义虚构人物见 11.3，标「演」。");
}

fs.writeFileSync(ROSTER, lines.join("\n"));
console.log(`roster rows updated: ${changed}`);
if (warnings.length) console.log("warnings:\n" + warnings.join("\n"));

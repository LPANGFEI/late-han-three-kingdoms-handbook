import fs from "node:fs";

const D = "src/data";
const files = fs.readdirSync(D).filter((f) => f.endsWith(".json") && f !== "outline.json" && f !== "core-roster.json");
let entries = [];
for (const f of files) entries = entries.concat(JSON.parse(fs.readFileSync(`${D}/${f}`, "utf8")));
const outline = JSON.parse(fs.readFileSync(`${D}/outline.json`, "utf8"));
const html = fs.readFileSync("dist/汉末三国手册.html", "utf8");
const ids = new Set([...html.matchAll(/id="([a-z0-9-]+)"/g)].map((m) => m[1]));
const byId = new Map(entries.map((e) => [e.id, e]));
const results = [];
const check = (name, ok, detail) => results.push(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " · " + detail : ""}`);

let secs = 0;
for (const v of outline.volumes) secs += v.sections.length;
check("节数67", secs === 67, String(secs));
check("条目717", entries.length === 717, String(entries.length));
let figs = 0;
for (const v of outline.volumes) for (const s of v.sections) { if (s.svg) figs++; if (s.svg2) figs++; }
for (const e of entries) if (e.svg) figs++;
check("图29", figs === 29, String(figs));
check("索引784", (html.match(/"k":"章节"/g) || []).length + (html.match(/"k":"条目"/g) || []).length === 784);

// 锚点全量
const badAnchors = [];
for (const f of fs.readdirSync("src/content").filter((x) => x.endsWith(".md"))) {
  const t = fs.readFileSync(`src/content/${f}`, "utf8");
  for (const m of t.matchAll(/\]\(#([a-z0-9-]+)\)/g)) if (!ids.has(m[1])) badAnchors.push(`${f}→${m[1]}`);
  for (const m of t.matchAll(/\[\[([a-z0-9-]+)(?:\|[^\]]*)?\]\]/g)) if (!byId.has(m[1])) badAnchors.push(`${f}→[[${m[1]}]]`);
}
check("锚点0悬空", badAnchors.length === 0, badAnchors.join(","));

// related
const badRel = [];
for (const e of entries) for (const r of e.related || []) if (!byId.has(r)) badRel.push(`${e.id}→${r}`);
check("related0悬空", badRel.length === 0, badRel.join(","));

// 别名冲突
const aliasMap = new Map();
const conflicts = [];
for (const e of entries) for (const n of [e.title, ...(e.aliases || [])]) {
  if (!n) continue;
  if (aliasMap.has(n) && aliasMap.get(n) !== e.id) conflicts.push(n);
  else aliasMap.set(n, e.id);
}
check("别名0冲突", conflicts.length === 0, conflicts.join(","));

// t66
const t = fs.readFileSync("src/content/t66-roster.md", "utf8");
const rows = t.split("\n").filter((l) => /^\|/.test(l) && !/姓名|---/.test(l));
const linked = rows.filter((l) => /\]\(#/.test(l));
check("t66 345行", rows.length === 345, String(rows.length));
check("t66 296链接", linked.length === 296, String(linked.length));
check("t66 两表", t.includes("### 6.6a") && t.includes("### 6.6b"));

// 6.5
const p65 = entries.filter((e) => e.section === "s06-5");
check("6.5 205条", p65.length === 205, String(p65.length));
const sorted = p65.slice().sort((a, b) => a.order - b.order);
let groupRepeat = 0, last = null;
const seen = new Set();
for (const e of sorted) {
  if (e.group !== last) { if (seen.has(e.group)) groupRepeat++; seen.add(e.group); last = e.group; }
}
check("6.5组标题不重复", groupRepeat === 0, String(groupRepeat));
check("6.5全员有group", p65.every((e) => e.group));

// 官制数
const offices = entries.filter((e) => e.type === "office").length;
check("官制78", offices === 78, String(offices));

// hero
const heroM = html.match(/正文约 ([0-9.]+) 万字/);
check("hero动态字数", !!heroM, heroM ? heroM[1] + "万" : "missing");

// 交叉链
check("7.1↔7.7", fs.readFileSync("src/content/v07-1.md", "utf8").includes("#s07-7") && fs.readFileSync("src/content/v07-7.md", "utf8").includes("#s07-1"));
check("8.1↔8.9", fs.readFileSync("src/content/v08-1.md", "utf8").includes("#s08-9") && fs.readFileSync("src/content/v08-9.md", "utf8").includes("#s08-1"));
check("10.2↔7.8", byId.get("c-chengwei").related.includes("c-jieri") && byId.get("c-xiangli").related.includes("c-hunfu"));
check("6.1↔7.8", fs.readFileSync("src/content/v06-1.md", "utf8").includes("#s07-8"));

console.log(results.join("\n"));
console.log(results.every((r) => r.startsWith("PASS")) ? "ALL PASS" : "HAS FAIL");
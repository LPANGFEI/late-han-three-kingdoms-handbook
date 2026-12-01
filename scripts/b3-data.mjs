import fs from "node:fs";

const D = "src/data";
const campOf = (kind) => {
  if (/^(汉廷|群雄|汉末|汉献帝|汉臣)/.test(kind)) return ["汉廷", 1000];
  if (/^曹魏/.test(kind)) return ["曹魏", 2000];
  if (/^蜀汉/.test(kind)) return ["蜀汉", 3000];
  if (/^(孙吴|东吴)/.test(kind)) return ["孙吴", 4000];
  if (/^晋/.test(kind)) return ["晋", 5000];
  if (/^边地/.test(kind)) return ["边地", 6000];
  throw new Error("未映射 kind: " + kind);
};

/* 1. 全部 6.5 条目加 group */
let total = 0;
for (const f of fs.readdirSync(D).filter((x) => x.startsWith("people-65"))) {
  const arr = JSON.parse(fs.readFileSync(`${D}/${f}`, "utf8"));
  for (const e of arr) { e.group = campOf(e.kind)[0]; total++; }
  fs.writeFileSync(`${D}/${f}`, JSON.stringify(arr, null, 2) + "\n");
}
console.log("6.5 group 覆盖:", total);

/* 2. t66：6 转链 + 14 新行 + 拆两表 */
const persons = [];
for (const f of fs.readdirSync(D).filter((x) => x.startsWith("people"))) {
  persons.push(...JSON.parse(fs.readFileSync(`${D}/${f}`, "utf8")));
}
const pbyId = new Map(persons.map((p) => [p.id, p]));
let t = fs.readFileSync("src/content/t66-roster.md", "utf8");
let lines = t.split("\n");
const convert = ["m-liufeng", "m-sunliang", "m-sunxiu", "m-fuqian", "m-zhenghun", "m-liufu"];
for (const id of convert) {
  const p = pbyId.get(id);
  const i = lines.findIndex((l) => l.startsWith("|") && l.split("|")[1].trim() === p.title);
  if (i < 0) throw new Error("无行: " + p.title);
  const cells = lines[i].split("|");
  cells[1] = ` [${p.title}](#${id}) `;
  lines[i] = cells.join("|");
}
const stripWiki = (s) => s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1").replace(/\[\[([^\]]*)\]\]/g, "$1");
const newRowIds = ["m-guyong", "m-buzhi", "m-haozhao", "m-huoyi", "m-luoxian", "m-taohuang", "m-majun", "m-puyuan", "m-hanji", "m-liuhui", "m-huangfumi", "m-wangshuhe", "m-dukui", "m-caobuxing"];
for (const id of newRowIds) {
  const p = pbyId.get(id);
  const [camp] = campOf(p.kind);
  const zi = p.aliases && p.aliases[0] ? p.aliases[0] : "—";
  const deathM = (p.titleFull || "").match(/—\s*([^）]+)）/);
  let death = "—";
  if (deathM && !/不详/.test(deathM[1])) death = deathM[1].trim();
  let lede = stripWiki(p.lede || "");
  const cut = lede.search(/[。；]/);
  if (cut > 0 && cut <= 60) lede = lede.slice(0, cut);
  else if (lede.length > 60) lede = lede.slice(0, 58) + "…";
  lines.push(`| [${p.title}](#${id}) | ${zi} | ${camp} | ${death} | ${lede} |`);
}
const dataRows = lines.filter((l) => /^\|/.test(l) && !/姓名|---/.test(l));
const campOrder = ["汉廷", "曹魏", "蜀汉", "孙吴", "晋", "边地"];
const sortByCamp = (rows) => rows.slice().sort((a, b) => campOrder.indexOf(a.split("|")[3].trim()) - campOrder.indexOf(b.split("|")[3].trim()));
const linked = sortByCamp(dataRows.filter((l) => /\]\(#/.test(l)));
const unlinked = sortByCamp(dataRows.filter((l) => !/\]\(#/.test(l)));
console.log("两表:", linked.length, unlinked.length, "合计", linked.length + unlinked.length);
const header = "| 姓名 | 字 | 阵营 | 卒年 | 一句定位 |\n|---|---|---|---|---|";
const out = `## 人名索引（${linked.length + unlinked.length} 人）

6.4 核心小传、6.5 重要条目共 ${linked.length} 人有专条，另 ${unlinked.length} 位无专条人物；拆两表，表内按阵营排列，字号、卒年以条目或通行说法为准；详传点姓名跳转。

### 6.6a 有专条（${linked.length}）

${header}
${linked.join("\n")}

### 6.6b 无专条（${unlinked.length}）

${header}
${unlinked.join("\n")}
`;
fs.writeFileSync("src/content/t66-roster.md", out);

/* 3. 卡片 related 补人物链 */
const addRel = (file, id, rels) => {
  const arr = JSON.parse(fs.readFileSync(`${D}/${file}`, "utf8"));
  const e = arr.find((x) => x.id === id);
  e.related = [...new Set([...(e.related || []), ...rels])];
  fs.writeFileSync(`${D}/${file}`, JSON.stringify(arr, null, 2) + "\n");
};
addRel("cards-v07.json", "c-beitang", ["m-zhenghun", "m-liufu"]);
addRel("cards-v07.json", "c-yetie", ["m-hanji"]);
addRel("cards-v08.json", "c-fanche", ["m-majun"]);
addRel("cards-v08.json", "c-bailian", ["m-puyuan"]);
addRel("cards-v08.json", "c-jiuzhang", ["m-liuhui"]);
addRel("cards-v08.json", "c-maijing", ["m-huangfumi", "m-wangshuhe"]);
addRel("cards-v08.json", "c-yayue", ["m-dukui"]);
addRel("cards-v08.json", "c-huihua", ["m-caobuxing"]);
addRel("cards-v10.json", "c-anli-shu", ["m-liufeng"]);

/* 4. 5.6 战役分组 */
const battles = JSON.parse(fs.readFileSync(`${D}/battles.json`, "utf8"));
for (const b of battles) b.group = (b.order || 0) <= 10 ? "战略战役" : "著名战事";
fs.writeFileSync(`${D}/battles.json`, JSON.stringify(battles, null, 2) + "\n");

/* 5. outline 3.2 file + 1.1 人物行 */
const o = JSON.parse(fs.readFileSync(`${D}/outline.json`, "utf8"));
for (const v of o.volumes) for (const s of v.sections) {
  if (s.id === "s03-2") s.file = "v03-2.md";
}
fs.writeFileSync(`${D}/outline.json`, JSON.stringify(o, null, 2) + "\n");
console.log("done");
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

/* 1. 6.5 order 块重排 */
const pfiles = fs.readdirSync(D).filter((f) => f.startsWith("people-65"));
const buckets = new Map();
for (const f of pfiles) {
  const arr = JSON.parse(fs.readFileSync(`${D}/${f}`, "utf8"));
  for (const e of arr) {
    const [camp, base] = campOf(e.kind);
    if (!buckets.has(camp)) buckets.set(camp, []);
    buckets.get(camp).push({ e, f, base });
  }
}
const byFile = new Map();
for (const [camp, items] of buckets) {
  items.sort((a, b) => (a.e.order || 0) - (b.e.order || 0));
  items.forEach((it, i) => {
    it.e.order = it.base + i;
    if (!byFile.has(it.f)) byFile.set(it.f, []);
    byFile.get(it.f).push(it.e);
  });
  console.log(`order块 ${camp}: ${items.length} 条 (${items[0].base}—${items[items.length - 1].base + items.length - 1})`);
}
for (const [f, arr] of byFile) {
  const orig = JSON.parse(fs.readFileSync(`${D}/${f}`, "utf8"));
  const map = new Map(arr.map((e) => [e.id, e]));
  const next = orig.map((e) => map.get(e.id) || e);
  fs.writeFileSync(`${D}/${f}`, JSON.stringify(next, null, 2) + "\n");
}

/* 2. 刘封别名移除 */
const cards = JSON.parse(fs.readFileSync(`${D}/cards-v10.json`, "utf8"));
const anli = cards.find((c) => c.id === "c-anli-shu");
const before = anli.aliases.length;
anli.aliases = anli.aliases.filter((a) => a !== "刘封");
fs.writeFileSync(`${D}/cards-v10.json`, JSON.stringify(cards, null, 2) + "\n");
console.log(`c-anli-shu aliases ${before}→${anli.aliases.length}`);

/* 3. outline brief */
const outline = JSON.parse(fs.readFileSync(`${D}/outline.json`, "utf8"));
for (const v of outline.volumes) for (const s of v.sections) {
  if (s.id === "s06-5") s.brief = "约 100—200 字一条，覆盖各阵营骨干与地方实力派；199 条，按汉廷/曹魏/蜀汉/孙吴/晋/边地六阵营分组。";
  if (s.id === "s06-6") s.brief = "341 行索引：有专条 290 人（6.4 小传与 6.5 条目）姓名可跳详传，另 51 位无专条人物；拆 6.6a/6.6b 两表，表内按阵营排列。";
}
fs.writeFileSync(`${D}/outline.json`, JSON.stringify(outline, null, 2) + "\n");

/* 4. t66：8 转链接 + 28 新行 */
const persons = [];
for (const f of fs.readdirSync(D).filter((x) => x.startsWith("people"))) {
  persons.push(...JSON.parse(fs.readFileSync(`${D}/${f}`, "utf8")));
}
const pbyId = new Map(persons.map((p) => [p.id, p]));
let t = fs.readFileSync("src/content/t66-roster.md", "utf8");
const linkedIds = new Set([...t.matchAll(/\]\(#([a-z0-9-]+)\)/g)].map((m) => m[1]));
const missing = persons.filter((p) => !linkedIds.has(p.id));
console.log("缺链人物:", missing.length);

const convertIds = ["m-fuhouhou", "m-guanping", "m-guanxing", "m-zhangsong", "m-zhugenzhan", "m-zhugeshang", "m-mengda", "m-caimao"];
let lines = t.split("\n");
let converted = 0;
for (const id of convertIds) {
  const p = pbyId.get(id);
  const i = lines.findIndex((l) => l.startsWith("|") && l.split("|")[1].trim() === p.title);
  if (i < 0) throw new Error("找不到行: " + p.title);
  const cells = lines[i].split("|");
  cells[1] = ` [${p.title}](#${id}) `;
  lines[i] = cells.join("|");
  converted++;
}
console.log("转链接:", converted);

const stripWiki = (s) => s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1").replace(/\[\[([^\]]*)\]\]/g, "$1");
const newRows = new Map();
for (const p of missing) {
  if (convertIds.includes(p.id)) continue;
  const [camp] = campOf(p.kind);
  const text = stripWiki([p.lede || "", ...(p.points || [])].join(" "));
  const ziM = text.match(/字([一-鿿]{1,4})[，。；]/);
  const zi = ziM ? ziM[1] : "—";
  const deathM = (p.titleFull || "").match(/—\s*([^）]+)）/);
  let death = "—";
  if (deathM && !/不详/.test(deathM[1])) death = deathM[1].trim();
  let lede = stripWiki(p.lede || "");
  const cut = lede.search(/[。；]/);
  if (cut > 0 && cut <= 60) lede = lede.slice(0, cut);
  else if (lede.length > 60) lede = lede.slice(0, 58) + "…";
  const row = `| [${p.title}](#${p.id}) | ${zi} | ${camp} | ${death} | ${lede} |`;
  if (!newRows.has(camp)) newRows.set(camp, []);
  newRows.get(camp).push(row);
}
let added = 0;
for (const [camp, rows] of newRows) {
  let last = -1;
  lines.forEach((l, i) => {
    if (l.startsWith("|") && !/姓名|---/.test(l) && l.split("|")[3].trim() === camp) last = i;
  });
  if (last < 0) throw new Error("无阵营块: " + camp);
  lines.splice(last + 1, 0, ...rows);
  added += rows.length;
  console.log(`新增 ${camp}: ${rows.length} 行`);
}
console.log("新增合计:", added);
t = lines.join("\n");
t = t.replace("## 人名索引（299 人）", "## 人名索引（327 人）");
t = t.replace("6.4 核心小传、6.5 重要条目共 234 人，另补 65 位无专条人物", "6.4 核心小传、6.5 重要条目共 270 人，另补 57 位无专条人物");
fs.writeFileSync("src/content/t66-roster.md", t);

const dataRows = t.split("\n").filter((l) => /^\|/.test(l) && !/姓名|---/.test(l));
const linked = dataRows.filter((l) => /\]\(#/.test(l));
console.log(`t66 终态: ${dataRows.length} 行, 链接 ${linked.length}, 无链接 ${dataRows.length - linked.length}`);
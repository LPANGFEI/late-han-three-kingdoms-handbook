import fs from "node:fs";

const D = "src/data";
const norm = (s) => s.replace(/[\s​‌‍「」『』，。；：、！？·—－-]/g, "");
const srcFiles = fs.readdirSync(".cache/sources").filter((f) => f.endsWith(".txt"));
const srcNorm = srcFiles.map((f) => [f, norm(fs.readFileSync(`.cache/sources/${f}`, "utf8"))]);

const entries = [];
for (const f of fs.readdirSync(D).filter((x) => x.endsWith(".json") && x !== "outline.json" && x !== "core-roster.json")) {
  entries.push(...JSON.parse(fs.readFileSync(`${D}/${f}`, "utf8")));
}
const newIds = new Set([
  ...JSON.parse(fs.readFileSync(`${D}/cards-v07.json`, "utf8")).map((e) => e.id),
  ...JSON.parse(fs.readFileSync(`${D}/cards-v08.json`, "utf8")).map((e) => e.id),
  ...JSON.parse(fs.readFileSync(`${D}/cards-v03.json`, "utf8")).map((e) => e.id),
  ...JSON.parse(fs.readFileSync(`${D}/cards-v05.json`, "utf8")).map((e) => e.id),
  ...JSON.parse(fs.readFileSync(`${D}/people-65-b3.json`, "utf8")).map((e) => e.id),
  "c-guanfu","m-bimihu","m-luji","m-yanyan","m-zhangren","m-zhangrang",
]);

console.log("== 引文核对（quote.text 对缓存原文） ==");
for (const e of entries) {
  if (!newIds.has(e.id) || !e.quote || !e.quote.text) continue;
  const q = norm(e.quote.text);
  const hit = srcNorm.find(([f, t]) => t.includes(q));
  console.log(hit ? `PASS ${e.id} ← ${hit[0]}` : `FAIL ${e.id} 引文未在缓存原文命中：${e.quote.text.slice(0, 30)}…`);
}

console.log("== t66 新行对条目（字/卒年/阵营） ==");
const campOf = (kind) => /^(汉廷|群雄|汉末|汉献帝|汉臣)/.test(kind) ? "汉廷" : /^曹魏/.test(kind) ? "曹魏" : /^蜀汉/.test(kind) ? "蜀汉" : /^(孙吴|东吴)/.test(kind) ? "孙吴" : /^晋/.test(kind) ? "晋" : "边地";
const pbyId = new Map(entries.filter((e) => e.type === "person").map((e) => [e.id, e]));
const t = fs.readFileSync("src/content/t66-roster.md", "utf8");
let bad = 0;
for (const l of t.split("\n")) {
  const m = l.match(/^\| \[([^\]]+)\]\(#([a-z0-9-]+)\) \| ([^|]*) \| ([^|]*) \| ([^|]*) \|/);
  if (!m) continue;
  const p = pbyId.get(m[2]);
  if (!p || !newIds.has(p.id)) continue;
  const zi = m[3].trim(), camp = m[4].trim(), death = m[5].trim();
  const ziM = ([p.lede||"",...(p.points||[])].join(" ")).match(/(?<!以)字([一-鿿]{1,4})[，。；]/); const expZi = ziM ? ziM[1] : "—";
  const dm = (p.titleFull || "").match(/—\s*([^）]+)）/);
  const expDeath = dm && !/不详/.test(dm[1]) ? dm[1].trim() : "—";
  const expCamp = campOf(p.kind);
  if (zi !== expZi || camp !== expCamp || death !== expDeath) { bad++; console.log(`FAIL ${p.id}: 行(${zi}/${camp}/${death}) 条目(${expZi}/${expCamp}/${expDeath})`); }
}
console.log(bad === 0 ? "PASS t66 新行全部与条目一致" : `FAIL ${bad} 行不一致`);

console.log("== 年界抽查（卒年 vs 通行） ==");
const expect = { "m-guyong": "243", "m-buzhi": "247", "m-sunliang": "260", "m-sunxiu": "264", "m-haozhao": "229", "m-luoxian": "270", "m-fuqian": "263", "m-hanji": "238", "m-liufeng": "220", "m-huangfumi": "282", "m-liufu": "208" };
for (const [id, y] of Object.entries(expect)) {
  const p = pbyId.get(id);
  const ok = (p.titleFull || "").includes("—" + y + "）");
  console.log(ok ? `PASS ${id} ${y}` : `FAIL ${id} ${p.titleFull}`);
}
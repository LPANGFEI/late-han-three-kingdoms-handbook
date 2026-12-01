import fs from "node:fs";

const D = "src/data";
const persons = [];
for (const f of fs.readdirSync(D).filter((x) => x.startsWith("people"))) {
  persons.push(...JSON.parse(fs.readFileSync(`${D}/${f}`, "utf8")));
}
const pbyId = new Map(persons.map((p) => [p.id, p]));
const ids = ["m-huaxiong", "m-jiling", "m-miheng", "m-zuoci", "m-zhangzhongjing", "m-huangchengyan", "m-zhangchunhua", "m-xinxianying", "m-guanxing", "m-zhangbao", "m-madai", "m-qiaozhou", "m-huanghao", "m-zhugeshang", "m-chendao", "m-xiangchong", "m-ganfuren", "m-mifuren", "m-xushu", "m-huatuo", "m-pangde", "m-zhangyun", "m-guonvwang", "m-bianfuren", "m-guanlu", "m-mifang", "m-daqiao", "m-xiaoqiao"];

const stripWiki = (s) => s.replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, "$1").replace(/\[\[([^\]]*)\]\]/g, "$1");
function position(p) {
  let s = stripWiki(p.lede || "");
  s = s.replace(/^(名[一-鿿]{1,4}，)?字[一-鿿]{1,4}[，。]/, "");
  s = s.replace(/^[一-鿿]{2,6}人[，。]/, "");
  let parts = s.split(/(?<=[。；])/).filter((x) => x.trim());
  if (parts[0] && (parts[0].length < 8 || /容貌|嗜酒/.test(parts[0])) && parts[1]) {
    parts[0] = parts[0].replace(/[。；]$/, "") + "，" + parts[1];
    parts.splice(1, 1);
  }
  let out = parts[0] || s;
  const cut = out.search(/[。；]/);
  if (cut > 0 && cut <= 60) out = out.slice(0, cut);
  else if (out.length > 60) {
    const c2 = out.slice(0, 60).search(/[，、][^，、]*$/);
    out = (c2 > 20 ? out.slice(0, c2) : out.slice(0, 58)) + "…";
  }
  return out.replace(/[。；]$/, "");
}

let t = fs.readFileSync("src/content/t66-roster.md", "utf8");
const lines = t.split("\n");
let fixed = 0;
for (const id of ids) {
  const p = pbyId.get(id);
  const i = lines.findIndex((l) => l.includes(`](#${id})`));
  if (i < 0) throw new Error("无行: " + id);
  const cells = lines[i].split("|");
  const pos = position(p);
  cells[5] = ` ${pos} `;
  lines[i] = cells.join("|");
  fixed++;
  console.log(`${p.title}: ${pos}`);
}
fs.writeFileSync("src/content/t66-roster.md", lines.join("\n"));
console.log("修正行:", fixed);
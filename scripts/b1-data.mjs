import fs from "node:fs";

/* outline：v07 加三节＋组标题 */
const outline = JSON.parse(fs.readFileSync("src/data/outline.json", "utf8"));
const v07 = outline.volumes.find((v) => v.id === "v07");
const groups = { "s07-1": "经济 · 土地财政钱币", "s07-2": "经济 · 土地财政钱币", "s07-3": "经济 · 土地财政钱币", "s07-4": "土地与人口", "s07-5": "土地与人口" };
for (const s of v07.sections) if (groups[s.id]) s.group = groups[s.id];
v07.sections.push(
  { id: "s07-6", num: "7.6", title: "农业生产与水利", kind: "entries", group: "生产生活", file: "v07-6.md", brief: "耕作、水利、仓储决定战争续航：代田区种、耧车牛耕的技术底子，陂塘渠堰的淮南河北主战场，邸阁军仓的节点攻防。" },
  { id: "s07-7", num: "7.7", title: "手工业与商业", kind: "entries", group: "生产生活", file: "v07-7.md", brief: "盐铁冶铸与织锦的生产面：司金、司盐、锦官三套官署，水排与绫机的效率升级，市制与关津商税；财政面见 7.1，技术原理见 8.8。" },
  { id: "s07-8", num: "7.8", title: "日常生活与社会风俗", kind: "entries", group: "生产生活", file: "v07-8.md", brief: "编户庶民的衣食住行、岁时傩仪、家庭乡里与宴饮娱乐；官服礼制见 10.1，婚礼仪节见 10.2，百戏表演见 8.9。" }
);
fs.writeFileSync("src/data/outline.json", JSON.stringify(outline, null, 2) + "\n");

/* cards-v10：官服卡承接＋两卡去重 */
const cards = JSON.parse(fs.readFileSync("src/data/cards-v10.json", "utf8"));
const hunfu = cards.find((c) => c.id === "c-hunfu");
const chengwei = cards.find((c) => c.id === "c-chengwei");
const guanfuPoints = hunfu.points.slice(1);
const guanfu = {
  id: "c-guanfu", type: "card", kind: "礼制", title: "官服制度",
  aliases: ["进贤冠", "法冠", "獬豸冠", "貂蝉冠", "通天冠", "冕旒", "绶", "十二章", "刚卯"],
  depth: "中", volume: "v10", section: "s10-1", order: 10,
  lede: "祭服朝服以冠冕绶章分等：进贤冠梁数、冕旒玉数、绶之首数采色，都是品秩的可视化；佩双印刻刚卯以逐疫。",
  points: guanfuPoints,
  source: "《后汉书·舆服志下》；《晋书·舆服志》（通行）",
  related: ["c-jinze", "c-hunfu"]
};
cards.push(guanfu);
hunfu.title = "婚俗";
hunfu.aliases = ["婚俗", "婚姻"];
hunfu.points = hunfu.points.slice(0, 1);
hunfu.source = "《后汉书·列女传》、《三国志》诸传（通行）；服饰制度移 10.1 官服制度卡";
hunfu.related = ["c-guanfu"];
chengwei.title = "称谓与避讳";
chengwei.aliases = ["称谓", "避讳", "表字"];
chengwei.points = chengwei.points.slice(0, 3);
chengwei.source = "《后汉书》诸传、《三国志》裴注（通行）；岁时饮食移 7.8，案户鸠杖移 7.8 家庭乡里卡";
chengwei.related = ["c-jieri", "c-yinshi", "c-xiangli"];
fs.writeFileSync("src/data/cards-v10.json", JSON.stringify(cards, null, 2) + "\n");

/* 10.2 brief 同步 */
for (const v of outline.volumes) for (const s of v.sections) {
  if (s.id === "s10-2") s.brief = "八张卡：郊祀宗庙社稷、丧礼全流程、五服与丧期、居丧风气与薄葬、冠礼昏礼仪节、婚俗、朝会宴飨殊礼、称谓与避讳。";
}
fs.writeFileSync("src/data/outline.json", JSON.stringify(outline, null, 2) + "\n");
console.log("outline v07 节数:", v07.sections.length, "| cards-v10:", cards.length, "| 官服卡 points:", guanfuPoints.length);
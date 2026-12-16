// 配图审查工作台唯一生成源（输出 docs/配图审查工作台-2026-12-12.html）
// 运行（仓库根）：node scripts/gen-fig-audit-page-49.mjs
// NOTES/FIXED 与图 1—49 增补清单在本脚本内维护；改工作台请改本脚本后重生成，勿整页手改。
// 测量数据读自 .cache/配图审查-2026-12-08/audit.json 与 .cache/fig39-audit/audit.json（缺文件时数值回落为 0/null）。
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(".");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const outline = JSON.parse(read("src/data/outline.json"));
const battles = JSON.parse(read("src/data/battles.json"));
const volById = new Map(outline.volumes.map((v) => [v.id, v]));
const secById = new Map();
for (const v of outline.volumes) for (const s of v.sections) secById.set(s.id, { ...s, vol: v });

const audit = JSON.parse(read(".cache/配图审查-2026-12-08/audit.json"));
const light = new Map(audit.report.filter((r) => r.theme === "light").map((r) => [r.no, r]));
// 12-14 全量审计已覆盖图 39—49，数值统一取本文件；不再用 12-09 的 fig39-audit 覆盖

function scopeSvg(raw, no) {
  if (!no) return raw;
  const scope = `figure[data-fig="${no}"]`;
  return raw.replace(/<style>([\s\S]*?)<\/style>/g, (m, css) => {
    const scoped = css.replace(/(^|\})([^{}]+)\{/g, (mm, brace, sels) => {
      const list = sels.split(",").map((s) => s.trim()).filter(Boolean);
      return `${brace}\n      ${list.map((s) => `${scope} ${s}`).join(",\n      ")} {`;
    });
    return `<style>${scoped}</style>`;
  });
}

// 已修 = A 类修复或 12-09/12-12 的重叠/重做；通过 = 无需改动
const FIXED = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 24, 31, 33, 34, 44, 45, 46, 47, 48, 49]);
const NOTES = {
  1: ["B1 B2 C1 C2 C3", "吴条长注记拆两行右对齐至条左空白（221/222/229/280 保留）；保留 222—229 深色段与 229 虚线并标「未称帝」；说明字 10→11.5px，最小 9.3px；补 166—266 年参考线；读法注改为「本卷存续区间，汉条自 146 截起」。"],
  2: ["12-12 复审", "补何进 184—189 外戚条（与十常侍并立）；引语改「我公」；窦武改正月—九月、梁冀改自杀、五侯年份右对齐；年份字号 11→12px（最小 9.3px）；图例补深红窄条、168 换手注记。原 12-08 B2「数据留白」结论修正。"],
  3: ["A1", "跨图 .flow 类名污染致后果链标题不可见 → build.mjs 作用域化修复。12-12 复审：结构框「非常设治所」改「非行政层级」，与刺史卡「治所渐固定」统一；「州兵」改「州牧之兵」；出处改《刘二牧传》；补「首批三牧皆以本秩居职」「监察二千石守相」「至 189」；.k/.boxsub 12px（最小 9.3px）。"],
  6: ["A1 A2 B1 B2 C1 C2 C3 C4", "12-12 复审：童谣引文改「察孝廉，父别居」；132 年考试改「公府试（试家法 / 课笺奏）」；「举主死」改「府主死」；「报司徒府与吏部」改「报司徒府」；任子补「二千石以上」、袁杨句改「起点远高于寒门」；字号 11→12px（最小 9.3px）；出处补《抱朴子》《晋书·宣帝纪》《汉书·哀帝纪》注《和帝纪》《胡广传》；t36 对照表与 o-chaju/o-bichu/o-renzi/o-zhongzheng 同文同步。"],
  4: ["12-12 复审", "军职补「四方」将军，中郎将与校尉恢复正序，乡亭里补「亭长」；注文「尚书台魏晋渐掌实权」改为「渐从少府独立，成为外朝宰相机构」；军职行重排（四征组框 260→300、杂号 170→150）并把下拉线接入虚框框心；单图复测文本 38、四项问题 0、最小 9.3px。"],
  5: ["12-12 复审", "都督·大都督混标的「黄初三年（222）始置」收口为「始置都督诸州军事」（曹魏大都督为太和四年 230 加号，见 3.4 都督条）；四安「魏初置」照《晋书·职官志》原文改「起于魏初」；重号三卡、四征组、中郎将行对齐 660 宽主列（原左偏 40／20px），聚线与箭头归 390 主轴；箭头改用图内 ar2 marker，不再依赖图 4 的 #ar。单图复测越界／重叠／遮挡／低对比 0，最小 9.3px。"],
  7: ["A4 B1 B4", "图 7 六轮重做：十三州界按《郡国志》郡国隶属 Voronoi 重划，州部无缝无重叠；Natural Earth 晕渲底图；州名 18px 自动选位。12-12 按「空白审计」结论不裁视窗（实测汉境陆地已占图框 62%、可裁的只有 37% 海面），改为补西域（含「汉西域长史屯龟兹」小注）、羌中、鲜卑、乌桓、夫余、高句丽六条域外注记，并把注文拆成四行、补「州块底色延伸至未设郡县处，不代表州界辖境」，viewBox 858→878。12-14 邺点按邺城遗址坐标改正（578.5,259.8→575.4,262.8，约 17 km，仍在冀州块内）；州界生成器未入库故不重划（单点位移对公共边影响上限 ≈2.2 单位）。12-14 补日本列岛海岸环（NE 50m，与现有九州环同源验证 bbox 差 0.57 单位）并加「倭」域外注记；文本 63→64。旧 A4/B1/B4 项已由新版覆盖。12-16 复审落改（A1 A2）：补豫州治「谯」红点＋标签（604.2,310.1；《郡国志》沛国谯「刺史治」，4.1 表／4.2 豫州条治谯，12-09 重绘漏），文本 64→65；域外小注「汉西域长史屯龟兹」改「汉西域长史屯柳中」（班勇屯柳中，居龟兹者为都护班超）。"],
  8: ["A2 B8 12-15/16 复审", "图 8 重做：六帧改用图 7 同源底图与十三州州块，州级着色与色带沿用旧口径，州名 8.4px；旧 A2/B8 项已由新版覆盖。12-14 随图 7 补日本海岸环重生成（sl-land 70→84 环），复测四项 0、最小 9.3px。12-15 复审：亡国虚线原为直接描边州域多面子路径，郡国拼缝与扬／交公共边透出内线；改预生成并集外轮廓（263 益州 1 环 30 点、280 扬＋交＋荆南 1 环 32 点）并移到州界之上、加粗至 6／18-11；图例补「色带：同州内另一势力控制带（示意）」；单图明暗复测四项 0、文本 109、最小 9.3px。12-16 再审：280 吴亡改亡后口径（扬／交／荆南全归晋，删荆南吴带，虚线只示吴旧境）；200／208／219／263 色带改真两色（州底色在带区遮罩挖空，带按势力本色同透明度铺地形，219 荆东带避开荆北带），图例改双色并排、注文逐帧列明归属；色带切界补 3px 墨软描边（.55），208 荆东条等小带可辨；复测四项 0、文本 109、最小 9.3px。12-16 复审落改（A3—A8 B1—B2 C1）：色带矩形改多边形——淮南带（寿春—合肥，避开历阳／建业／吴郡）用于 200／208／219／263 扬；208 刘备带改江夏（x572—614,y348—410；原 x617—660 仅切荆州东南角），注文回补「刘琦·刘备」；219 荆东吴带扩至江夏／长沙／桂阳，荆北曹带收到 y372 并以 x566 分界；263 荆北带收至 y316—372、淮南带同形；280 吴旧境并集轮廓北界 y426→372（含南郡）；注文改 4 行（补徐州归曹、263 交趾吕兴附魏），外框 760→780、viewBox 790→810，末行不再压框线；文本 109→110。"],
  9: ["A3", "图内「共 78 处」改为 89；12-09 又修「秦岭×散关」重叠（y 322→312）。12-13 与图 11 对账：r5 河北弧线四节点按同一坐标基准平移（黎阳 579.6,272.4→578.23,275.69、白马 581.1,277→578.95,277.92、延津 576.5,281.4→571.89,283.67、官渡 571.4,290→568.27,294.54，白马／延津东西次序原已正确）；注文补「水系为今道，东汉黄河经黎阳—白马一线北去，见图 11」。改动落在基坐标备份与 gen-tongdao 生成源，再跑 build9 重生成；复测四项 0、文本 66、最小 9.3px。12-14 邺节点随图 7 同位（基坐标 575.4,262.8，烘后 600.8,301.6），r5 三线端点与注记同步；底图海岸随图 7 补日本环（视窗外，inset 不受影响），复测无回归。12-16 复审落改（B4 C2）：三节点按 LCC 投影回正——涿 (651.4,154.6)→(639,156.2)、白狼山 (780,76.2)→(755.6,83.2)（建昌比定）、祁山 (271.4,407)→(284.4,401.1)（礼县祁山堡），⑤／③ 路线与标签同步；⑤ 补「中山」节点 (610.7,200.9)＋标签，冀州州名 (605,202)→(634,246) 让位，图例⑤改「蓟 · 涿 · 中山 · 邺」；文本 66→67。"],
  10: ["A1 B1 B2 B3 B4 B5 C1", "12-13 复审：水攻卡战例行拆两行，修出卡出框（右缘 1035.7，旧审计越界判据只看 viewBox 故漏报）；发石车示意配重块改拽索（汉末霹雳车为拽索式，配重式元代才入中国）；水攻破法「风向」改「地势」，v05-3 同步；地道 ctag 改「穿地过城，自城内踊出」、示意升点移城内、横堑改截地道；六法成员统一为图／表口径（v05-3 开头与表同步），图注改「火攻等变体」；字号 ctag 10→12、txt 11→12（最小 9.7px）。单图复测文本 35、四项问题 0。"],
  11: ["12-13 重投 12-16 复审", "按图 7 同投影真坐标重绘：白马／延津东西归位、河水改走黎阳—白马之间（黎阳河北、白马河南）、酸枣移到乌巢西北；「曹操退守」方向错的箭头改 官渡→许 灰虚线标「议还许，荀彧止之」；救援线起点由许改官渡并经延津佯渡。补 ①—⑤ 月份编号、阳武、袁绍主营、四十里度量线、粮道与太行走向；viewBox 620→1040×926，图框对齐图 7／图 9，加汉境 inset＋50 km 比例尺＋图例五条／注文三行。小字抬到 13—13.5px（条目图屏显比 0.767），单图复测四项 0、最小 9.6px。坐标依据见 review/图11-坐标表-2026-12-13.md。12-14 邺点随图 7 改正（画布 452.8,103.8，袁军路线起点同步），遗址坐标反解偏差 17 km→0。12-16 复审（史实 B 类 3 条）：图例④ 收口「绍进保阳武」在四月末（八月为「连营稍前、依沙塠为屯，东西数十里」）；③ 引文补「者」（原文「若将渡兵向其后者」）；注文改「方位今地据李贤注，事件形势据《三国志》武帝纪、袁绍传」并补袁绍主营推算说明；① 补「备将关羽屯下邳，羽降」。结构：图例改七行逐行对应线型（补袁军粮道一行），最小字号 9.6→10.0px，删未用 .gd-arrow，文本 56。地图效果（对照图 7／8／9）：加 Natural Earth 10m Gray Shaded Relief（21600×10800 源，视窗裁切 1600×1088，与图 7 底图同档提亮）、河水／蒗荡渠（鸿沟）／淇水注记、冀州・兖州・司隶・豫州州名淡注（不绘州界：图 7 Voronoi 州界在本尺度会把官渡划进兖州侧）；viewBox 1040×984。暗色沿用全局 terrain 滤镜，单图明暗复测四项 0。追加（同日二审）：右上加「决战区放大」子图（延津—乌巢—官渡 1.95×，主图虚线框示范围，几何由同一套路线／水系变换、标注重排）；州名淡注 opacity .38→.55、19→20px，兖州移 (560,198) 让位子图、河水注记西移；文本 71，单图明暗复测四项 0。再修（同日三审）：NE 10m 在 5° 视窗约 300×160 原生像素、放大 3.4× 偏糊，改由 AWS Terrain Tiles（terrarium，SRTM 系公开高程，z=10 约 125 m/px）自算山体阴影（2000×1360，315°／45°，xf 1.6，灰阶 1%—99% 分位对齐 208—252，均值 234.8＝图 7 同档），make-terrain-dem.py 生成；注文首句改「据公开高程（AWS Terrain Tiles，SRTM 系）自算山体阴影」；放大子图「酸枣」标签再左移（dx −10→−32）避开红实线。"],
  12: ["12-17 重做", "原「不按比例」手绘示意改为图 7 同投影真坐标真地图（LCC，视窗 图 7 坐标 x 533.5—620.46、y 365—424.13，K=11.5，viewBox 1040×620→1040×1004）：DEM 山体阴影（AWS Terrain Tiles z=10 自算 2000×1360，均值 235.1＝图 7 同档；make-terrain-dem12.py）＋NE 50m 江河、10m 湖沼（今道）＋荆州·扬州州名淡注。主图 ① 刘备败走当阳—汉津—夏口—樊口（绿虚线，--map-liubiao；原 route-green 与蓝同色辨不出）、② 曹军自江陵东下至赤壁（红）、③ 周瑜程普自柴桑西上（蓝）、④ 初战对峙、⑤ 黄盖火攻（金）、⑥ 曹军华容道北还（红虚线）六段编号＋逐行图例七行；左上汉境全域 inset 红框、左下 50 km 比例尺、右下「决战区放大」子图（乌林—赤壁 2.09×，含洪湖、陆溪口、蒲圻、嘉鱼、火攻箭头、江水带）、注文五行。史实落改：删「建业」（208 年尚无此名：211 徙治秣陵、212 城石头改称建业）；江陵（江北）、柴桑（江南）旧图岸位错与幕阜山画在江北随真坐标消解（幕阜山主峰今平江，113.75°E,28.98°N）；补巴丘（《武帝纪》至巴丘，遣张憙救合肥）、汉津（《先主传》斜趋汉津，适与羽船会）、华容道（《山阳公载记》引军从华容道步归）；引文改原文「时风盛猛，悉延烧岸上营落」「初一交战，公军败退，引次江北」，删非史文「火船冲阵」；赤壁故址从 11.3 口径（通行蒲圻，另有嘉鱼、武昌等说，黄州为文赤壁）。正文 e-chibi：caption 改「周瑜自柴桑西上、刘备自樊口来会」，points 按原文口径重写（四患、船舰首尾相接、华容道、程普领江夏太守、岁余），caveats 2→3 条（补 刘备驻地夏口／樊口 异说、华容道治所异说），source 补 先主传、山阳公载记。单图 fig-audit 明暗两态：文本 59、最小字号 10.0px、越界／重叠／遮挡／低对比／小字 0；文件 315.2 KB。"],
  13: ["A6", "徐晃救樊移至箭头右侧；12-09 又修「徐晃×新野」重叠（y 122→110）。"],
  14: ["A7", "刘备连营东进移到绿实线下方 (330,368)。"],
  16: ["12-09 补修", "「秦岭×阳平关」相交 21%，山名上移 8px；12-08 曾判不叠。"],
  17: ["A5 B1", "图例与注释重叠已修（注释 y=616）。"],
  18: ["B1 B6", "12-14 清尾：ps／sm／el 10.5→11.5px（实显 8.5→9.3px，21 处小字清零）；卡内文本右缘距卡右缘 ≥36px；PDF p100 图后留白属既有 print 规则，不改。"],
  19: ["", "通过。"],
  20: ["B2", "右缘止点 972.5（50万刻度字）／框 1020，右留白 47.5、左缘 42.8（左右差约 2.4% 框宽）；对数轴止于最大数据点，12-08 判数据留白，12-14 复测维持不改；另 5 处 gj-sub 8.9px 未动。"],
  24: ["12-13 重做", "原「中心框＋方向连线」示意图改为图 7 同源纯矢量底图（Natural Earth 50m 海岸线与水系，Lambert 等角圆锥投影，标准纬线 18°N／51°N、中央经线 105°E，未作地形晕渲），视窗西移北移至于阗、疏勒、挹娄；十一组族群按真实经纬度落点，图下改编号条目，原全部要点保留，并补 263 吕兴附魏、244 一作 246、白狼山一作 206、辽东约 189—238，出处补《士燮传》《吕岱传》《诸葛恪传》《陆逊传》《公孙度传》《诸葛亮传》《李恢传》《马忠传》《晋书·宣帝纪》。原乌桓居中、鲜卑在右与实际方位相反的硬错随真实落点消解；正文字号 10.5→12px（最小 9.7px）。单图复测越界／重叠／遮挡／低对比 0。12-14 底图补齐日本本州、四国、北海道（与图 7 同源），图注「缺日本」句改为「含日本列岛」。12-17 卡 5「219 徙氐五万余落入关中」照《张既传》改「219 徙氐五万余落出居扶风、天水界」，与 9.2 正文及表格统一（文本 126 不变，最小 9.7px，复测四项 0）。"],
  30: ["B1", "实测 9.3px、小字 0（12-08 旧记 7.7px 为修复前基线，已不成立）；12-14 更正注记，不改图。"],
  31: ["A8", "张辽追击上移 y=330，离开围城虚线。"],
  32: ["复核撤销", "215 曹操入汉中未被箭头穿过，不修。"],
  33: ["A9", "马超营左移 x=424，离开红色路线。"],
  34: ["12-16 重做", "原双联示意图改为图 7 同源真地图上下双幅（上西域三道、下倭路线）＋右下逐站表；NE 50m 海岸/水系/湖泊＋10m 灰阶晕渲、同 LCC 投影。史实落改：南道去疏勒，经婼羌、越葱岭、经县度入大月氏；中道西端改疏勒·葱岭（大宛、安息为自是以西），乌孙、康居改挂车师后部北新道；新道画至转西合龟兹；补故楼兰、三陇沙·龙堆、瀚海、韩国、可七万余户、水行/陆行分线、九州说注。字号 10.5→12px（最小 9.7px）；单图明暗复测四项 0、文本 102。"],
  36: ["B1", "生卒轴人名 6.4px（82 处），桌面可读、窄屏 PDF 吃力。"],
  38: ["", "通过。"],
  39: ["新增", "12-09 新增战役图（长坂），明暗复测 0/0/0。"],
  40: ["新增", "12-09 新增战役图（宛城），明暗复测 0/0/0。"],
  41: ["新增", "12-09 新增战役图（下邳），明暗复测 0/0/0。"],
  42: ["新增", "12-09 新增战役图（五丈原），明暗复测 0/0/0。"],
  43: ["新增", "12-09 新增战役图（濮阳），明暗复测 0/0/0。"],
  44: ["新增", "12-09 新增（白狼山）；初测「决战地×note」重叠已改图注，复测 0/0/0。"],
  45: ["新增 12-14", "12-09 新增（淮南三叛）；初测 2 处标签重叠已于 12-09 移位。12-14 清尾：副标题×洛阳 em 框 9.1%（墨迹实测不相交）→ 洛阳下移 19、水军线起点随动；「文钦奔吴 · 吴援不进」右缘 1029.9 出框 → 右对齐 x=1010（距框 6.9px）；city-small／图例题 11→12px（实显 9.2px，11 处小字清零）；复测四项 0。"],
  46: ["新增", "12-09 新增（兴势）；初测副标题×长安重叠，长安下移，复测 0/0/0。"],
  47: ["新增", "12-09 新增（东兴）；初测 2 处图例×note 重叠已压缩间距，复测 0/0/0。"],
  48: ["新增", "12-09 新增（洮西、段谷）；初测图例×note 重叠已改图注，复测 0/0/0。"],
  49: ["新增", "12-09 新增（合肥新城）；初测 3 处重叠已移寿春、压缩图例，复测 0/0/0。"],
};

const figs = [];
for (const v of outline.volumes) for (const s of v.sections) {
  if (s.svg) figs.push({ no: s.figNo, svg: s.svg, caption: s.caption || "", sec: s, vol: v });
  if (s.svg2) figs.push({ no: s.figNo2, svg: s.svg2, caption: s.caption2 || "", sec: s, vol: v });
}
for (const e of battles) if (e.svg) figs.push({ no: e.figNo, svg: e.svg, caption: e.caption || "", entry: e, sec: secById.get(e.section) || {}, vol: volById.get(e.volume) });
figs.sort((a, b) => a.no - b.no);

// 当前版测量覆盖：图 7/8 重做、图 9/11/13/16 重叠修复
const ZERO = new Set([1, 2, 7, 8, 9, 10, 11, 12, 13, 16, 24, 34]);
const MINFS = { 1: 9.3, 2: 9.3, 4: 9.3, 5: 9.3, 6: 9.3, 7: 8.5, 8: 9.3, 9: 9.3, 10: 9.7, 11: 10, 12: 10, 18: 9.3, 24: 9.7, 34: 9.7, 45: 9.2 };

for (const f of figs) {
  f.raw = scopeSvg(read("src/assets/" + f.svg), f.no);
  f.state = FIXED.has(f.no) ? "已修" : "通过";
  const n = NOTES[f.no] || ["", "通过。"];
  f.codes = n[0];
  f.note = n[1];
  const vol = f.vol || {};
  f.where = `${vol.label || ""} ${vol.title || ""} ／ ${f.sec.num || ""} ${f.sec.title || ""}`.trim();
  if (f.entry) f.where += ` ／ ${f.entry.title}`;
  const r = light.get(f.no);
  f.over = ZERO.has(f.no) ? 0 : r ? r.over.length : 0;
  f.overlap = ZERO.has(f.no) ? 0 : r ? r.overlap.length : 0;
  f.minFont = MINFS[f.no] ?? (r ? r.minFont : null);
}

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const css = read("src/assets/style.css");
const fixed = figs.filter((f) => f.state === "已修").length;
const pass = figs.filter((f) => f.state === "通过").length;
const todo = figs.filter((f) => f.state === "待办").length;

const card = (f) => `
<section class="fr-card" data-state="${esc(f.state)}" data-search="${esc([f.no, f.svg, f.caption, f.where, f.codes, f.note].join(" ").toLowerCase())}">
  <div class="fr-head">
    <span class="fr-no">图 ${f.no}</span>
    <span class="fr-badge ${f.state === "已修" ? "is-fixed" : f.state === "待办" ? "is-todo" : "is-pass"}">${esc(f.state)}</span>
    <span class="fr-codes">${esc(f.codes || "")}</span>
    <span class="fr-file">${esc(f.svg)}</span>
  </div>
  <figure class="fig" data-fig="${f.no}" id="fig-${f.no}"><div class="canvas">${f.raw}</div>
    <figcaption><span class="fig-no">图 ${f.no}</span>${esc(f.caption)}</figcaption>
  </figure>
  <dl class="fr-meta">
    <dt>结论</dt><dd>${esc(f.note)}</dd>
    <dt>位置</dt><dd>${esc(f.where)} <code class="fr-anchor">#fig-${f.no}</code></dd>
    <dt>测量</dt><dd>越界 ${f.over} · 重叠 ${f.overlap} · 最小字号 ${f.minFont ?? "—"}px</dd>
  </dl>
</section>`;

const html = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>汉末三国手册 · 配图审查工作台（2026-12-12）</title>
<style>
${css}
.fr-wrap { max-width: 1180px; margin: 0 auto; padding: 28px 28px 90px; }
.fr-wrap h1 { font-family: var(--display); font-size: 30px; margin: 0 0 6px; letter-spacing: .04em; }
.fr-sub { color: var(--ink-faint); font-size: 14px; margin: 0 0 18px; }
.fr-stats { display: flex; flex-wrap: wrap; gap: 10px; margin: 0 0 18px; }
.fr-stat { background: var(--paper-light); border: 1px solid var(--line); border-radius: var(--radius); padding: 10px 14px; box-shadow: var(--shadow-card); }
.fr-stat b { font-family: var(--display); font-size: 22px; color: var(--cinnabar-text); display: block; line-height: 1.3; }
.fr-stat span { font-size: 12.5px; color: var(--ink-faint); }
.fr-toolbar { position: sticky; top: 0; z-index: 40; display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
  background: color-mix(in srgb, var(--paper) 92%, transparent); backdrop-filter: blur(10px);
  padding: 10px 0 12px; border-bottom: 1px solid var(--line); margin-bottom: 18px; }
.fr-toolbar input { flex: 1 1 220px; padding: 7px 12px; font-family: var(--serif); font-size: 14px; color: var(--ink);
  background: var(--paper-light); border: 1px solid var(--line-strong); border-radius: 8px; }
.fr-btn { font-family: var(--sans); font-size: 12.5px; padding: 5px 12px; border-radius: 20px; cursor: pointer;
  border: 1px solid var(--line-strong); background: transparent; color: var(--ink-soft); }
.fr-btn[aria-pressed="true"] { background: var(--jade); border-color: var(--jade); color: var(--on-jade); }
.fr-card { background: var(--paper-light); border: 1px solid var(--line); border-radius: var(--radius);
  box-shadow: var(--shadow-card); padding: 16px 18px 14px; margin: 0 0 20px; }
.fr-head { display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; margin-bottom: 4px; }
.fr-no { font-family: var(--display); font-size: 20px; color: var(--cinnabar-text); }
.fr-badge { font-family: var(--sans); font-size: 12px; padding: 2px 9px; border-radius: 20px; border: 1px solid var(--line); }
.fr-badge.is-fixed { background: var(--gold-wash); color: var(--gold-text); }
.fr-badge.is-pass { background: var(--jade-wash); color: var(--jade-text); }
.fr-badge.is-todo { background: var(--cinnabar-wash); color: var(--cinnabar-text); }
.fr-codes { font-family: ui-monospace, Consolas, monospace; font-size: 11.5px; color: var(--ink-faint); }
.fr-file { font-family: ui-monospace, Consolas, monospace; font-size: 12px; color: var(--ink-faint); margin-left: auto; }
.fr-card figure.fig { margin: 10px 0 12px; }
.fr-card figure.fig svg { min-width: 0; }
dl.fr-meta { display: grid; grid-template-columns: 64px 1fr; gap: 4px 12px; margin: 0; font-size: 14px; }
dl.fr-meta dt { font-family: var(--sans); font-size: 12px; color: var(--ink-faint); padding-top: 2px; }
dl.fr-meta dd { margin: 0; color: var(--ink-soft); }
code.fr-anchor { font-family: ui-monospace, Consolas, monospace; font-size: 12px; color: var(--ink-faint); background: var(--neutral-wash); padding: 1px 6px; border-radius: 4px; }
.fr-empty { display: none; text-align: center; color: var(--ink-faint); padding: 40px 0; }
.fr-abc { background: var(--paper-light); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: var(--shadow-card); padding: 16px 20px; margin: 0 0 22px; }
.fr-abc h2 { font-family: var(--display); font-size: 20px; margin: 0 0 8px; }
.fr-abc ol { margin: 0; padding-left: 22px; }
.fr-abc li { margin: 4px 0; font-size: 14px; color: var(--ink-soft); }
</style>
</head>
<body>
<div class="fr-wrap">
  <h1>配图审查工作台 · 2026-12-12</h1>
  <p class="fr-sub">49 幅内嵌 SVG（图 1—49）全量快照：12-08 全量审查的 A 类 10 项、B 类 8 项、C 类 4 条全部处理；12-09 新增战役图 39—49（9 处初测重叠已自修）并修既有图 9／11／13／16 的 4 处重叠；12-10 图 7 按《郡国志》重划十三州界，12-12 图 8 改用图 7 同源底图、图 1 收口吴条注记与字号/参考线、图 2 复审补何进条、图 3 复审统一治所口径与字号、图 4 复审补四方将军与亭长并统一军职序列、图 5 复审收口都督标注与级别卡对齐、图 6 复审修订选举引文与考试方式、12-13 图 10 复审统一攻城六法与器械形制、图 11 按图 7 同投影真坐标重投、图 24 改用图 7 同源纯矢量底图并按真实经纬度落点、12-14 图 7 邺点按邺城遗址坐标改正（图 9／11 随动）并补日本列岛海岸（图 8／9／24 随动）＋图 18／45 清尾；12-15 图 8 亡国虚线改并集外轮廓（280 含荆南色带）并补色带图例；12-16 图 8 色带改真两色、280 吴亡改亡后口径、色带切界补描边；12-17 图 12 赤壁之战按图 7 同投影真坐标重做（DEM 晕渲、汉境 inset、决战区放大、六段图例）并同步 e-chibi 正文。预览按 build.mjs 同样规则做 CSS 作用域化。历史快照见 <a href="配图审查工作台-2026-12-08.html">配图审查工作台-2026-12-08</a>。</p>
  <div class="fr-stats">
    <div class="fr-stat"><b>49</b><span>配图总数</span></div>
    <div class="fr-stat"><b>${fixed}</b><span>已修</span></div>
    <div class="fr-stat"><b>${pass}</b><span>通过</span></div>
    <div class="fr-stat"><b>${todo}</b><span>待办</span></div>
    <div class="fr-stat"><b>10</b><span>A 类已修（12-08）</span></div>
    <div class="fr-stat"><b>8</b><span>B 类已处理（12-08）</span></div>
    <div class="fr-stat"><b>4</b><span>C 类已落地（12-08）</span></div>
  </div>
  <div class="fr-abc">
    <h2>12-08 A 类硬错修复（历史）</h2>
    <ol>
      <li>A1 图 3：跨图同名类污染（.flow 被别图改为 fill:none）致 4 行标题不可见 → build.mjs 给每张 SVG 的 style 加 figure[data-fig] 作用域；连带补 regimes/shili 缺失的 .framex 定义。</li>
      <li>A2 图 8：底部注释越界被裁 → 拆两行（12-12 整图重做后由新版覆盖）。</li>
      <li>A3 图 9：图内「78 处」与图注「89 处」冲突 → 改为 89（dist 实测 4.3 为 89 条）。</li>
      <li>A4 图 7：今省标注与城名叠字 → 标注移州块顶部右侧（12-10 整图重做后由新版覆盖）。</li>
      <li>A5 图 17：图例与注释行重叠 → 注释下移。</li>
      <li>A6 图 13：徐晃救樊压箭头 → 移至箭头右侧。</li>
      <li>A7 图 14：刘备连营东进压虚线 → 移到实线下方。</li>
      <li>A8 图 31：张辽追击坐虚线上 → 上移。</li>
      <li>A9 图 33：马超营被红线穿过 → 左移。</li>
      <li>A10 图 34：千余户×海路叠字 → 分离。</li>
    </ol>
    <h2 style="margin-top:14px">B / C 类处理（历史）</h2>
    <ol>
      <li>B1 字号：图 36 两轮重排 6.4→8.1px、图 18 提到 8.5px；全图最小 8.1px。</li><li>B2 图 2/20 留白经实测为数据留白，撤回不改（图 2 于 12-12 复审修正：留白主因漏画何进 184—189 条）。</li><li>B3 图 1 吴条注记左移；B4 图 7 兖州下移；B5 图 34 海路再分离。</li><li>B6 print 加 max-height 185mm；图 18 分页留白为自然断页。B7 新增 390/768/1280/1440 四档视口检查并并入 verify。</li><li>B8/C4 inline 字号全部收敛到类（shili 79 处、gongcheng、tongdao、zhoujun）。</li><li>C1 最小字号下限 8px 落地；C2 核对为数据留白；C3 核对各彩色图均有图例或直接标注。</li>
    </ol>
    <h2 style="margin-top:14px">12-09 至 12-16 增补</h2>
    <ol>
      <li>12-09 新增图 39—49（11 幅战役图）；首轮测量 9 处文本框重叠逐处处理后，明暗复测越界／重叠／遮挡／低对比均为 0，最小字号 8.4px。</li>
      <li>12-09 既有图 4 处重叠：图 9 秦岭×散关、图 11 鸿沟×酸枣（12-08 误判）、图 13 徐晃×新野、图 16 秦岭×阳平关，均移动文字，不动底图。</li>
      <li>12-10 图 7 六轮重做：Natural Earth 晕渲底图，十三州界按《后汉书·郡国志》郡国隶属 Voronoi 重划，州部无缝无重叠；州名自动选位。</li>
      <li>12-12 图 8 重做：六帧改用图 7 同源底图与十三州州块，州级着色与色带沿用旧口径；图 8 单图复测越界／重叠／遮挡／低对比 0，州名实显 8.4px。</li>
      <li>12-12 图 1 收口：吴条长注记拆两行右对齐至条左空白，保留 222—229 深色段与 229 虚线并标「未称帝」；说明字 10→11.5px（最小 9.3px）；补 166—266 年参考线；读法注改为「本卷存续区间，汉条自 146 截起」。</li>
      <li>12-12 图 2 复审：补何进 184—189 外戚条（与十常侍并立），修引语「我公」、窦武正月—九月、梁冀改「自杀」、五侯年份右对齐；年份字号 11→12px（最小 9.3px），图例补深红窄条，168 换手加注记。原 B2「数据留白」结论修正。</li>
      <li>12-12 图 3 复审：刺史卡与结构框治所口径统一（「非常设治所」→「非行政层级」）；「州兵」改「州牧之兵」；出处篇名改《刘二牧传》；补「首批三牧皆以本秩居职」「监察二千石守相」「至 189」；.k／.boxsub 11→12px，最小 9.3px。</li>
      <li>12-12 图 4 复审：军职补「四方」将军，中郎将与校尉恢复正序，乡亭里补「亭长」；注文「尚书台魏晋渐掌实权」改为「渐从少府独立，成为外朝宰相机构」；军职行重排（四征组框 260→300、杂号 170→150）并把下拉线接入虚框框心；单图复测文本 38、四项问题 0、最小 9.3px。</li>
      <li>12-12 图 5 复审：都督·大都督混标的「黄初三年（222）始置」收口为「始置都督诸州军事」（曹魏大都督为太和四年 230 加号，见 3.4 都督条）；四安「魏初置」照《晋书·职官志》原文改「起于魏初」；重号三卡、四征组、中郎将行对齐 660 宽主列（原左偏 40／20px），聚线与箭头归 390 主轴；箭头改用图内 ar2 marker，不再依赖图 4 的 #ar。单图复测越界／重叠／遮挡／低对比 0，最小 9.3px。</li>
      <li>12-12 图 6 复审：童谣引文改「察孝廉，父别居」；132 年考试改「公府试（试家法／课笺奏）」；「举主死」改「府主死」、「报司徒府与吏部」改「报司徒府」；任子补「二千石以上」，袁杨句改「起点远高于寒门」；字号 11→12px（最小 9.3px）；出处补《抱朴子》等；t36 与 o-chaju/o-bichu/o-renzi/o-zhongzheng 同文同步。</li>
      <li>12-12 fig-audit 字号口径由 fontSize×(renderW/vbW) 改为按 getScreenCTM().a，修正前一轮不感知内层 transform 的算法；全仓只有图 8 用 scale()，故只有它基线变动。</li>
      <li>12-12 图 9 五轮：修 td-border／td-frontier 类名失配（州界与边塞线此前完全不显示）→ 补黄河·长江·淮水水道名、海域注记与 200 km 比例尺 → 视窗按仿射烘入坐标放大至 2.0 倍（内容占图框 14%→50%）→ 州块与界线套 td-land 陆地遮罩切掉海上假分界 → 加汉境全域 inset。终态 442.5 KB／文本 66／四项问题 0／最小 9.3px。</li>
      <li>12-12 图 8 两轮：补 sl-land 陆地遮罩（抽稀到 1085 点）去掉渤海与长江口外的假分界与色溢；六帧视窗由 scale(0.3) 提到 0.36（放大 1.2×），sl-name 还原 34px、sl-psub 10.5→11.5px，复测最小 9.3px、小字 0。375.8 KB。</li>
      <li>12-12 图 7 空白审计：实测汉境陆地占图框 62%、海 37%、陆缘无可裁，故不裁视窗，改补西域（含「汉西域长史屯龟兹」小注）、羌中、鲜卑、乌桓、夫余、高句丽六条域外注记，注文拆四行并补「州块底色延伸至未设郡县处，不代表州界辖境」；viewBox 858→878，文本 55→63。</li>
      <li>12-13 图 11 复审并重投：官渡之战改按图 7 同投影真坐标绘制（局部标定 RMS 15.2 km，1 单位 0.434 km），A 类五条方位错全部消解，并补 ①—⑤ 月份编号、阳武、袁绍主营、四十里度量线与汉境 inset；4.3 KB→33.7 KB、viewBox 620→1040×926。同批把图 9 的 r5 四节点按同一基准校正，并在注文注明其水系为今道。</li>
      <li>12-13 图 10 复审：水攻战例行拆两行修出卡出框；发石车示意配重改拽索；水攻破法「风向」改「地势」；地道改「穿地过城，自城内踊出」口径、示意升点移城内；六法成员与图／表统一（v05-3 同步）；字号 10/11→12px（最小 9.7px），单图复测四项问题 0。</li>
      <li>12-13 图 24 重做：原「中心框＋方向连线」示意图改为图 7 同源纯矢量底图（Natural Earth 50m 海岸线与水系，LCC 18°N／51°N／105°E，未作晕渲），视窗西移北移至于阗、疏勒、挹娄；十一组族群按真实经纬度落点，图下改编号条目并保留原全部要点；乌桓/鲜卑左右方位与实际相反的硬错消解，字号 10.5→12px（最小 9.7px）。6.8 KB→111.7 KB、viewBox 1040×640→1040×1130、文本 53→126、四项问题 0。底图海岸线缺日本本州、四国、北海道（与图 7 同源同缺）。</li>
      <li>12-14 图 7 邺点按邺城遗址坐标改正（Q1274372，578.5,259.8→575.4,262.8，约 17 km，仍在冀州块内）；州界为 105 郡国治所 Voronoi 一次性烘焙、生成器未入库，不重划（单点位移对公共边影响上限 ≈2.2 单位，低于图面近似复原口径）；图 9 邺节点与 r5 线端点、图 11 邺点与袁军路线起点随动，图 8／24 无邺点核对无改动。</li>
      <li>12-14 图 18／45 清尾：图 18 ps／sm／el 10.5→11.5px（实显 9.3px，21 处小字清零）；图 45 洛阳下移让开副标题、出框行「文钦奔吴 · 吴援不进」右对齐 x=1010（原右缘 1029.9＞框 1020）、city-small／图例题 11→12px（实显 9.2px，11 处小字清零）；图 30 实测 9.3px 小字 0、图 20 右留白判数据留白，均只更正注记。</li>
      <li>12-14 图 7 补日本列岛海岸：NE 50m 同源验证（九州 bbox 差 0.57 单位）后按原简化容差 ≈0.8 追加本州（133 点）、四国（27 点）、北海道（57 点）及九个附属小岛，共 14 环 +6.5 KB；y≥20 与 x≤1020 由图框裁切；加「倭」域外注记；图 8 重生成（sl-land 70→84 环）、图 9 底图跟随（视窗外零变化）、图 24 按新底图重生成并删「缺日本」注记；outline s09-1 disclaim 同步。</li>
      <li>12-15 图 8 亡国虚线重做：原虚线直接描边州域多面子路径，郡国拼缝与扬／交公共边被一并描出，且 280 只框扬＋交、未含荆南色带；改为边抵消生成并集外轮廓（263 益州 1 环 30 点、280 扬＋交＋荆南 1 环 32 点，字体渲染验证无内线），虚线移到州界之上并加粗为 6／18-11；图例补「色带：同州内另一势力控制带（示意）」；单图明暗复测越界／重叠／遮挡／低对比 0、文本 109、最小 9.3px。</li>
      <li>12-16 图 8 色带与吴亡口径：280 吴亡改为亡后口径（扬／交／荆南填晋色、删荆南吴带、虚线示吴旧境），与 263 蜀亡（益州入魏）一致；200／208／219／263 色带由「第二势力 55% 叠州底色」改为遮罩挖空后按势力本色同透明度直铺（219 荆东带避让荆北带），图例改双色并排块，注文改「200/208/219 扬北曹操，208 荆东刘备，219 荆北曹操、荆东孙权，263 荆北·淮南魏；280 归晋，虚线示吴旧境」；色带切界补 3px 墨软描边（.55），208 荆东条等小带可辨；单图明暗复测四项 0、文本 109、最小 9.3px。</li>
      <li>12-16 图 34 重做：原双联示意图改为图 7 同源真地图上下双幅——上幅西域三道（NE 50m 海岸/水系/湖泊＋10m 灰阶晕渲，同 LCC 投影），下幅倭路线（同底图）＋右下逐站表。史实 A 类 3 项（南道去疏勒、中道西端改疏勒·葱岭、乌孙康居改挂车师后部北新道、新道画至合龟兹）与 B 类缺项（婼羌、葱岭、县度、故楼兰、瀚海、韩国、可七万余户、水行/陆行分线、九州说注）全修；字号 10.5→12px（最小 9.7px），viewBox 1040×620→1040×1062；单图明暗复测四项 0、文本 102。</li>
      <li>12-16 图 7／8／9 复审落改：图 7 补豫州治「谯」并改「汉西域长史屯柳中」（文本 64→65）；图 8 色带改多边形（淮南带避开建业／吴郡，208 江夏带、219 荆东三郡带、263 荆北 y≤372，280 吴旧境虚线含南郡），注文 4 行回补刘琦／徐州／交趾吕兴并修压框（viewBox 790→810，文本 109→110）；图 9 涿／白狼山／祁山投影回正、补中山节点（文本 66→67）。</li>
      <li>12-17 图 24 卡 5 口径统一：卡 5「219 徙氐五万余落入关中」改「219 徙氐五万余落出居扶风、天水界」，9.2 表格同步改「徙五万余落出居扶风、天水界」，与 9.2 正文所引《张既传》一致（天水属陇右，「入关中」不确）；文本 126 不变，复测越界／重叠／遮挡／低对比 0。</li>
      <li>12-17 图 12 赤壁之战重做：原手绘示意改为图 7 同投影真坐标真地图——DEM 山体阴影（AWS Terrain Tiles z=10 自算）、NE 50m 江河/10m 湖沼、州名淡注；六段编号 ①—⑥（刘备败走绿虚线、曹军东下红、周瑜西上蓝、初战对峙、黄盖火攻金、华容道北还红虚线）＋逐行图例七行、汉境 inset、50 km 比例尺、右下「决战区放大」子图（约 2 倍）、注文五行；viewBox 1040×620→1040×1004。史实：删 208 年尚无的「建业」，江陵／柴桑／幕阜山岸位归正，补巴丘·汉津·华容道，「火船冲阵」改原文「时风盛猛，悉延烧岸上营落」，赤壁故址从 11.3 口径；e-chibi caption／points／caveats 同步。单图明暗复测四项 0、文本 59、最小字号 10.0px。</li>
    </ol>
  </div>
  <div class="fr-toolbar">
    <input id="q" type="search" placeholder="搜图号 / 标题 / 文件 / 问题码…">
    <button class="fr-btn" data-state="all" aria-pressed="true">全部</button>
    <button class="fr-btn" data-state="已修" aria-pressed="false">已修</button>
    <button class="fr-btn" data-state="通过" aria-pressed="false">通过</button>
    <button class="fr-btn" id="theme" aria-pressed="false">暗色</button>
  </div>
  <div id="list">
    ${figs.map(card).join("\n")}
  </div>
  <p class="fr-empty" id="empty">没有匹配的图。</p>
</div>
<script>
(function () {
  var q = document.getElementById('q');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.fr-card'));
  var btns = Array.prototype.slice.call(document.querySelectorAll('.fr-btn[data-state]'));
  var st = 'all';
  function apply() {
    var kw = q.value.trim().toLowerCase();
    var n = 0;
    cards.forEach(function (c) {
      var ok = (st === 'all' || c.dataset.state === st) && (!kw || c.dataset.search.indexOf(kw) !== -1);
      c.style.display = ok ? '' : 'none';
      if (ok) n++;
    });
    document.getElementById('empty').style.display = n ? 'none' : 'block';
  }
  q.addEventListener('input', apply);
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      st = b.dataset.state;
      btns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      apply();
    });
  });
  var tb = document.getElementById('theme');
  tb.addEventListener('click', function () {
    var dark = document.documentElement.getAttribute('data-theme') !== 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    tb.setAttribute('aria-pressed', String(dark));
    tb.textContent = dark ? '亮色' : '暗色';
  });
})();
</script>
</body>
</html>
`;
const out = path.join(ROOT, "docs/配图审查工作台-2026-12-12.html");
fs.writeFileSync(out, html);
console.log("written", out, (Buffer.byteLength(html) / 1024).toFixed(1) + " KB", "figs", figs.length, "fixed", fixed, "pass", pass);

// docs-sync 全库对账（只读）：node scripts/docs-sync.mjs [--allow-dirty]
import fs from "node:fs";
import path from "node:path";

const ALLOW_DIRTY = process.argv.includes("--allow-dirty");

const fail = [];
const warn = [];
const ok = (m) => console.log("PASS " + m);
const bad = (m) => { fail.push(m); console.log("FAIL " + m); };
const wrn = (m) => { warn.push(m); console.log("WARN " + m); };

// ── 基础数据 ──────────────────────────────────────────────
const outline = JSON.parse(fs.readFileSync("src/data/outline.json", "utf8"));
const battles = JSON.parse(fs.readFileSync("src/data/battles.json", "utf8"));
const battleArr = Array.isArray(battles) ? battles : (battles.entries || []);
const chron = JSON.parse(fs.readFileSync("src/data/chronology-v12.json", "utf8"));
const chronArr = Array.isArray(chron) ? chron : Object.values(chron).flat().filter((x) => x && x.id);
const figs = [];
for (const v of outline.volumes || []) for (const s of v.sections || []) {
  if (s.figNo !== undefined) figs.push({ no: s.figNo, svg: s.svg, title: s.title });
  if (s.figNo2 !== undefined) figs.push({ no: s.figNo2, svg: s.svg2, title: s.caption2 || s.title });
}
for (const e of battleArr) if (e.figNo) figs.push({ no: e.figNo, svg: e.svg, title: e.title });

// 1) 图号完整性 1—49
const nums = figs.map((f) => f.no).sort((a, b) => a - b);
const missing = [];
for (let i = 1; i <= 49; i++) if (!nums.includes(i)) missing.push(i);
missing.length ? bad("图号缺 " + missing.join(",")) : ok("图号 1—49 齐全（" + figs.length + " 幅）");
const dup = nums.filter((n, i) => i > 0 && nums[i - 1] === n);
dup.length ? bad("图号重复 " + dup.join(",")) : ok("图号无重复");
for (const f of figs) if (!fs.existsSync("src/assets/" + f.svg)) bad("缺少文件 " + f.svg);

// 2) 版本链
const ver = outline.version;
const readme = fs.readFileSync("README.md", "utf8");
readme.includes("当前版本：" + ver) ? ok("README 版本 = " + ver) : bad("README 版本与 outline 不一致");
const expMain = fs.readFileSync("export/汉末三国手册.md", "utf8");
expMain.includes(ver) ? ok("export 主册版本 = " + ver) : bad("export 主册缺版本 " + ver);
const dist = fs.readFileSync("dist/汉末三国手册.html", "utf8");
dist.includes(ver) ? ok("dist 版本 = " + ver) : bad("dist 缺版本 " + ver);

// 3) README 计数声明
const claims = [["903 条", 903], ["68 节", 68], ["12 个板块", 12], ["49 幅", 49], ["1048 项", 1048], ["135 条大事年表", chronArr.length]];
for (const [label, actual] of claims) {
  if (!readme.includes(String(label).split(" ")[0]) && !readme.includes(label)) wrn("README 未见声明「" + label + "」");
}
chronArr.length === 135 ? ok("年表条数 = 135") : bad("年表条数 " + chronArr.length + " ≠ 135");
battleArr.length === 21 ? ok("战役复盘 = 21 场") : wrn("battles 条数 " + battleArr.length + "（README 称 21 场）");

// 4) v01-3 图目录
const v013 = fs.readFileSync("src/content/v01-3.md", "utf8");
const rows = [...v013.matchAll(/^\| 图 (\d+) \|/gm)].map((m) => Number(m[1]));
rows.length === 49 ? ok("v01-3 图目录 49 行") : bad("v01-3 图目录 " + rows.length + " 行 ≠ 49");
const rowSet = new Set(rows);
for (let i = 1; i <= 49; i++) if (!rowSet.has(i)) bad("v01-3 缺图 " + i);

// 5) 工作台
const wb = fs.readFileSync("docs/配图审查工作台-2026-12-12.html", "utf8");
if (!fs.existsSync(".cache/配图审查-2026-12-08/audit.json")) { console.error("缺少本地审计基线 .cache/配图审查-2026-12-08/audit.json（fig-audit 产物不入库）；请先恢复缓存或重跑审计。"); process.exit(2); }
const audit = JSON.parse(fs.readFileSync(".cache/配图审查-2026-12-08/audit.json", "utf8"));
const light = new Map(audit.report.filter((r) => r.theme === "light").map((r) => [r.no, r]));
const genSrc = fs.readFileSync("scripts/gen-fig-audit-page-49.mjs", "utf8");
const mf = genSrc.match(/const MINFS = \{([^}]*)\}/)[1];
const MINFS = {};
for (const m of mf.matchAll(/(\d+):\s*([\d.]+)/g)) MINFS[+m[1]] = +m[2];
const FIXEDm = genSrc.match(/const FIXED = new Set\(\[([^\]]*)\]\)/)[1];
const FIXED = new Set(FIXEDm.split(",").map((s) => Number(s.trim())).filter(Boolean));
const states = [...wb.matchAll(/class="fr-card" data-state="([^"]*)"/g)].map((m) => m[1]);
const nFixed = states.filter((s) => s === "已修").length, nPass = states.filter((s) => s === "通过").length;
nFixed === FIXED.size ? ok("工作台已修 " + nFixed + " = FIXED " + FIXED.size) : bad("工作台已修 " + nFixed + " ≠ FIXED " + FIXED.size);
nFixed + nPass === 49 ? ok("工作台卡片 49") : bad("工作台卡片 " + (nFixed + nPass));
for (let n = 1; n <= 49; n++) {
  const i = wb.indexOf('data-search="' + n + " ");
  const j = wb.indexOf("</section>", i);
  const seg = wb.slice(i, j);
  const m = seg.match(/测量<\/dt><dd>越界 (\d+) · 重叠 (\d+) · 最小字号 ([\d.]+)px/);
  if (!m) { bad("工作台图 " + n + " 测量行缺失"); continue; }
  const r = light.get(n);
  const expMin = MINFS[n] ?? (r ? r.minFont : null);
  if (expMin !== null && Math.abs(parseFloat(m[3]) - expMin) > 0.05) bad("工作台图 " + n + " 最小字号 " + m[3] + " ≠ 期望 " + expMin);
}
ok("工作台 49 行最小字号核对完成");
// 内嵌块一致性（scopeSvg）
const buildSrc = fs.readFileSync("build.mjs", "utf8");
const scopeSvg = eval("(" + buildSrc.match(/function scopeSvg\([\s\S]*?\n\}/)[0] + ")");
let wbBad = 0;
for (const f of figs) {
  const scoped = scopeSvg(fs.readFileSync("src/assets/" + f.svg, "utf8"), f.no).trim();
  const i = wb.indexOf('data-fig="' + f.no + '" id="fig-' + f.no + '"');
  const j = wb.indexOf("</svg>", i);
  const emb = wb.slice(wb.lastIndexOf("<svg", j), j + 6);
  if (emb !== scoped) { wbBad++; bad("工作台图 " + f.no + " 内嵌块与 scopeSvg(src) 不一致"); }
}
if (!wbBad) ok("工作台 49 幅内嵌块逐字一致");

// 6) 地图清单
const list = fs.readFileSync("docs/汉末三国手册-地图类配图清单.html", "utf8");
const mapIds = [...list.matchAll(/<article class="ml-card" id="map-(\d+)">/g)].map((m) => Number(m[1]));
mapIds.length === 26 ? ok("地图清单 26 卡") : bad("地图清单 " + mapIds.length + " 卡 ≠ 26");
let listBad = 0;
for (const no of mapIds) {
  const i = list.indexOf('<article class="ml-card" id="map-' + no + '">');
  const seg = list.slice(i, list.indexOf("</article>", i));
  const f = figs.find((x) => x.no === no);
  if (!f) { bad("清单图 " + no + " 无 outline 映射"); continue; }
  const src = fs.readFileSync("src/assets/" + f.svg, "utf8").trim();
  const scoped = scopeSvg(fs.readFileSync("src/assets/" + f.svg, "utf8"), no).trim();
  const j = seg.indexOf("</svg>");
  const emb = seg.slice(seg.lastIndexOf("<svg", j), j + 6);
  if (emb !== scoped) { listBad++; bad("清单图 " + no + " 内嵌块与 scopeSvg(src) 不一致"); }
  const kb = (fs.statSync("src/assets/" + f.svg).size / 1024).toFixed(1);
  const mkb = seg.match(/· ([\d.]+) KB/);
  if (!mkb || mkb[1] !== kb) { listBad++; bad("清单图 " + no + " KB " + (mkb && mkb[1]) + " ≠ 实算 " + kb); }
  const mm = seg.match(/文本 (\d+) · 最小字号 ([\d.]+)px · 图例 (\d+) · 问题 (\d+)/);
  const r = light.get(no);
  if (mm && r) {
    if (Number(mm[1]) !== r.textCount) { listBad++; bad("清单图 " + no + " 文本 " + mm[1] + " ≠ 审计 " + r.textCount); }
    const expMin = MINFS[no] ?? r.minFont;
    if (Math.abs(parseFloat(mm[2]) - expMin) > 0.05) { listBad++; bad("清单图 " + no + " 最小字号 " + mm[2] + " ≠ 期望 " + expMin); }
    if (Number(mm[3]) !== (r.legend || []).length) wrn("清单图 " + no + " 图例 " + mm[3] + " vs 审计 " + (r.legend || []).length);
    if (mm[4] !== "0") bad("清单图 " + no + " 问题数 " + mm[4]);
  } else if (!mm) wrn("清单图 " + no + " 测量串未匹配");
  // 目录表行画布
  const vb = src.match(/viewBox="0 0 ([\d]+) ([\d]+)"/);
  if (vb) {
    const rowI = list.indexOf('<td><a href="#map-' + no + '">图 ' + no + "</a></td>");
    if (rowI > 0) {
      const rowEnd = list.indexOf("</tr>", rowI);
      const rowTxt = list.slice(rowI, rowEnd);
      if (!rowTxt.includes("<td>" + vb[1] + " " + vb[2] + "</td>")) { listBad++; bad("清单图 " + no + " 目录画布 ≠ viewBox " + vb[1] + " " + vb[2]); }
    } else wrn("清单图 " + no + " 目录行缺失");
  }
}
if (!listBad) ok("清单 26 卡内嵌/KB/文本/画布一致");
// 页头合计
const files = [...list.matchAll(/<code>src\/assets\/([\w.-]+\.svg)<\/code>/g)].map((m) => m[1]);
const uniq = [...new Set(files)];
const total = (uniq.reduce((s, f) => s + fs.statSync("src/assets/" + f).size, 0) / 1024).toFixed(1);
const pill = list.match(/SVG 合计 <b>([\d.]+) KB<\/b>/);
pill && pill[1] === total ? ok("清单页头合计 " + total + " KB（" + uniq.length + " 文件）") : bad("清单合计 " + (pill && pill[1]) + " ≠ 实算 " + total);

// 7) 跨文档口径
const wbNotes = wb;
if (/未含日本|缺日本/.test(v013)) bad("v01-3 出现缺日本旧句");
else ok("v01-3 无缺日本旧句");
const disclaim = (outline.volumes || []).flatMap((v) => v.sections || []).find((s) => s.id === "s09-1");
if (disclaim && disclaim.disclaim && disclaim.disclaim.includes("含日本列岛")) ok("outline s09-1 disclaim 含日本列岛");
else bad("outline s09-1 disclaim 未更新");
if (list.includes("底图海岸线含日本列岛")) ok("清单含日本列岛口径"); else bad("清单缺含日本列岛口径");
if (!/底图未含日本|底图海岸线未含日本/.test(list)) ok("清单无未含日本旧句"); else bad("清单残留未含日本旧句");
// 声东击西残留（srs/export 已于批次核对；此处查 docs 工作台与正文）
if (!wb.includes("声东击西")) ok("工作台无声东击西"); else wrn("工作台提及声东击西（检查是否记录性）");
// 老注记残留
for (const pat of ["最小字号 7.3px", "最小字号 7.7px", "右侧留白偏多"]) {
  if (wb.includes(pat)) bad("工作台残留旧注记「" + pat + "」"); else ok("工作台无旧注记「" + pat + "」");
}
// 42) 12-08 快照未动
const { execSync } = await import("node:child_process");
const st = execSync("git status --porcelain", { encoding: "utf8" }).trim();
if (st === "") ok("工作区干净");
else if (ALLOW_DIRTY) ok("工作区有未提交改动（--allow-dirty 放行）：\n" + st);
else bad("工作区有未提交改动：\n" + st);

console.log("\n===== 汇总 =====");
console.log("FAIL:", fail.length, " WARN:", warn.length);
if (fail.length) fail.forEach((f) => console.log("  × " + f));
if (warn.length) warn.forEach((w) => console.log("  ! " + w));

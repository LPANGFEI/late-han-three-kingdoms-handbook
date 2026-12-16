// 图 12 赤壁之战生成源：图 7 同源 LCC 真坐标（复刻图 11 结构：主图 + 汉境 inset + 决战区放大 + 逐行图例 + 注文）
// 用法（仓库根）：
//   .cache/t12/ne_50m_rivers.geojson  ← https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_rivers_lake_centerlines.geojson
//   .cache/t12/ne_10m_lakes.geojson   ← https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson
//   python scripts/fig12-terrain-dem.py   （下载 AWS terrain tiles 并生成 .cache/t12/terrain-j12.jpg）
//   node scripts/gen-fig12.mjs && node build.mjs
// 汉境轮廓取 src/assets/figure-tongdao.svg 的 td-inset-han。输出 src/assets/battle-chibi.svg。
import fs from "node:fs";

const D2R = Math.PI / 180;
const LCC = { p1: 18, p2: 51, l0: 105, s: 1274.234, tx: 413.682, ty: -1445.549 };
const NL = Math.log(Math.cos(LCC.p1 * D2R) / Math.cos(LCC.p2 * D2R)) / Math.log(Math.tan(Math.PI / 4 + LCC.p2 * D2R / 2) / Math.tan(Math.PI / 4 + LCC.p1 * D2R / 2));
const FL = (Math.cos(LCC.p1 * D2R) * Math.pow(Math.tan(Math.PI / 4 + LCC.p1 * D2R / 2), NL)) / NL;
const proj = (lon, lat) => {
  const rho = FL / Math.pow(Math.tan(Math.PI / 4 + (lat * D2R) / 2), NL);
  const th = NL * ((lon - LCC.l0) * D2R);
  return [LCC.s * rho * Math.sin(th) + LCC.tx, LCC.s * rho * Math.cos(th) + LCC.ty];
};

// ── 画布窗口（图 7 像素坐标 → 画布）：x 533.5—620.46、y 365—424.13，K=11.5 画布单位/图 7 单位 ──
const K = 11.5, X0 = 533.5, Y0 = 365.0;
const X1 = X0 + 1000 / K, Y1 = Y0 + 680 / K;
const FX = 20, FY = 20, FW = 1000, FH = 680;
const R = (n) => { const v = Math.round(n * 10) / 10; return String(Object.is(v, -0) ? 0 : v); };
const C = (p) => [FX + K * (p[0] - X0), FY + K * (p[1] - Y0)];        // 图 7 坐标 → 画布
const LL = (lon, lat) => C(proj(lon, lat));                           // 经纬度 → 画布
const d = (pts) => "M" + pts.map((p) => R(p[0]) + " " + R(p[1])).join("L");

// ── 1 km / 画布单位（视窗中部） ──
const kmOf = (a, b) => { const [lo1, la1] = a, [lo2, la2] = b; const r = Math.PI / 180; const dφ = (la2 - la1) * r, dλ = (lo2 - lo1) * r; const h = Math.sin(dφ / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dλ / 2) ** 2; return 6371 * 2 * Math.asin(Math.sqrt(h)); };
const _a = proj(113, 30), _b = proj(113.1, 30);
const kmPerUnit = kmOf([113, 30], [113.1, 30]) / Math.hypot(_b[0] - _a[0], _b[1] - _a[1]) / K;

// ── 数据文件 ──
const TERRAIN = fs.readFileSync(".cache/t12/terrain-j12.jpg").toString("base64");
const riv = JSON.parse(fs.readFileSync(".cache/t12/ne_50m_rivers.geojson", "utf8"));
const lakes = JSON.parse(fs.readFileSync(".cache/t12/ne_10m_lakes.geojson", "utf8"));
const td = fs.readFileSync("src/assets/figure-tongdao.svg", "utf8");
const hanD = td.match(/<path d="([^"]+)" class="td-inset-han"\/>/)[1];

// ── 几何裁剪（图 7 坐标空间） ──
const BOX = [X0, Y0, X1, Y1];
function clipSeg(a, b, box) {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const tests = [[-dx, a[0] - box[0]], [dx, box[2] - a[0]], [-dy, a[1] - box[1]], [dy, box[3] - a[1]]];
  for (const [pp, qq] of tests) {
    if (pp === 0) { if (qq < 0) return null; continue; }
    const r = qq / pp;
    if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
    else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}
function clipLine(pts, box) {
  const out = []; let cur = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const s = clipSeg(pts[i], pts[i + 1], box);
    if (!s) { if (cur) { out.push(cur); cur = null; } continue; }
    if (cur && Math.hypot(cur[cur.length - 1][0] - s[0][0], cur[cur.length - 1][1] - s[0][1]) < 1e-6) cur.push(s[1]);
    else { if (cur) out.push(cur); cur = [s[0], s[1]]; }
  }
  if (cur) out.push(cur);
  return out.filter((r) => r.length >= 2);
}
function clipPoly(ring, box) {
  const edges = [
    { ok: (p) => p[0] >= box[0], at: (a, b) => { const t = (box[0] - a[0]) / (b[0] - a[0]); return [box[0], a[1] + t * (b[1] - a[1])]; } },
    { ok: (p) => p[0] <= box[2], at: (a, b) => { const t = (box[2] - a[0]) / (b[0] - a[0]); return [box[2], a[1] + t * (b[1] - a[1])]; } },
    { ok: (p) => p[1] >= box[1], at: (a, b) => { const t = (box[1] - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), box[1]]; } },
    { ok: (p) => p[1] <= box[3], at: (a, b) => { const t = (box[3] - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), box[3]]; } },
  ];
  let out = ring.slice();
  for (const e of edges) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
      const ci = e.ok(cur), pi = e.ok(prev);
      if (ci) { if (!pi) out.push(e.at(prev, cur)); out.push(cur); }
      else if (pi) out.push(e.at(prev, cur));
    }
    if (!out.length) return [];
  }
  return out;
}

// ── 水系：长江（Chang Jiang + Yangtze）、汉水（Han）；余为细支流 ──
function linesOf(nameFilter) {
  const arr = [];
  for (const f of riv.features) {
    if (!nameFilter(f.properties.name || "")) continue;
    const g = f.geometry; if (!g) continue;
    const ls = g.type === "LineString" ? [g.coordinates] : g.coordinates;
    for (const line of ls) arr.push(line.map(([lo, la]) => proj(lo, la)));
  }
  return arr;
}
const inWin = (p) => p[0] > X0 - 3 && p[0] < X1 + 3 && p[1] > Y0 - 3 && p[1] < Y1 + 3;
const CJ_LINES = linesOf((n) => n === "Chang Jiang").filter((l) => l.some(inWin));
const YZ_LINES = linesOf((n) => n === "Yangtze").filter((l) => l.some(inWin));
const HAN_LINES = linesOf((n) => n === "Han").filter((l) => l.some(inWin));
const CREEK_LINES = linesOf((n) => !["Chang Jiang", "Yangtze", "Han"].includes(n)).filter((l) => l.some(inWin));
const CJ = CJ_LINES[0], HAN = HAN_LINES[0];
const YZS = YZ_LINES.slice().sort((a, b) => a[0][0] - b[0][0]);   // 西→东：line0(565.1→621.6) / 桥(2 点) / line2(621.6→东界)
const YZ = YZS.find((l) => Math.abs(l[0][0] - 565.1) < 0.3);       // 赤壁—柴桑一段

// 湖泊： intersecting 视窗（名称或无名）；跳过过小的碎环
const LAKE_RINGS = [];
for (const f of lakes.features) {
  const g = f.geometry; if (!g) continue;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  for (const poly of polys) {
    const ring = poly[0].map(([lo, la]) => proj(lo, la));
    if (!ring.some(inWin)) continue;
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    if (w * h < 0.02) continue; // 碎小水面
    LAKE_RINGS.push({ name: f.properties.name || "", ring });
  }
}

// ── 点位（图 7 坐标） ──
const P = {
  jiangling: [546.6, 390.1],                                   // 图 7 城点
  chaisang: [617.8, 397.5],                                    // 图 7 城点
  dangyang: proj(111.782, 30.824),
  hanjin: proj(112.583, 30.712),
  baqiu: [565.1, 408.0],                                       // 城陵矶（巴丘，长江河湾）
  xiakou: proj(114.26, 30.57),                                 // 汉水入江口
  fankou: proj(114.813, 30.411),
  chibi: proj(113.627, 29.874),
  wulin: proj(113.598, 29.913),
  luxi: proj(113.683, 29.916),
  puqi: proj(113.895, 29.728),
  jiayu: proj(113.934, 29.972),
  honghu: proj(113.471, 29.829),
  zhoulaozui: proj(112.978, 30.036),
  mufu: proj(113.75, 28.98),
};

// ── 路线（图 7 坐标） ──
const interp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// ② 曹军东下：江陵 → 江面东下（CJ 104..140，过巴丘河湾）→ Yangtze 0..3 → 赤壁河段
const R_CAO = [P.jiangling, ...CJ.slice(104, 141), ...YZ.slice(0, 4), interp(YZ[3], YZ[4], 0.62)];
// ③ 周瑜程普西上：柴桑 → 沿江而西（Yangtze 36..4）→ 赤壁
const R_ZHOU = [P.chaisang, ...YZ.slice(4, 37).reverse(), P.chibi];
// ① 刘备败走：当阳 → 汉津 → 汉水（Han 29..56）→ 夏口 → 江面（阳爻南侧偏出 5px）→ 樊口
const SHIFT = 0.45; // 图 7 单位（≈11.5 画布单位中的 ~5px）
const R_LIU = [P.dangyang, P.hanjin, ...HAN.slice(29, 57), ...YZ.slice(17, 24).map((p) => [p[0], p[1] + SHIFT]), P.fankou];
// ⑥ 曹军北还：乌林 → 华容道（周老嘴一带）→ 江陵
const R_TUI = [P.wulin, [568.5, 396.6], [564.5, 395.6], P.zhoulaozui, [557.5, 395.0], [553.5, 394.0], [550.5, 392.5], P.jiangling];
// ⑤ 黄盖火攻（放大子图内）：赤壁 → 乌林
const R_FIRE = [interp(P.chibi, P.wulin, 0.18), interp(P.chibi, P.wulin, 0.78)];

// ── 决战区放大（右下子图） ──
const Z = 24, ZC = [573.6, 399.2], ZI = { x: 684, y: 462, w: 316, h: 220 };
const ZW = ZI.w / Z, ZH = ZI.h / Z;
const ZX0 = ZC[0] - ZW / 2, ZY0 = ZC[1] - ZH / 2;
const ZBOX = [ZX0, ZY0, ZX0 + ZW, ZY0 + ZH];
const zp = (p) => [ZI.x + (p[0] - ZX0) * Z, ZI.y + (p[1] - ZY0) * Z];
const zd = (pts) => "M" + pts.map((p) => zp(p)).map((q) => R(q[0]) + " " + R(q[1])).join("L");
const zCase = (pts) => `        <path d="${zd(pts)}" class="cb-zcase"/>`;
const zLine = (pts, cls, marker) => `        <path d="${zd(pts)}" class="${cls}"${marker ? ` marker-end="url(#${marker})"` : ""}/>`;

// ── 注记工具 ──
const badge = (x, y, n, cls) => `      <text x="${R(x)}" y="${R(y)}" class="cb-badge ${cls}" text-anchor="middle">${n}</text>`;
const city = (p, name, { key = false, dx = 11, dy = 4.5, anchor = "start", sub = "", minor = false, cls = "" } = {}) => {
  const q = C(p);
  const lcls = minor ? "cb-lab cb-minor" : "cb-lab" + (key ? " key" : "");
  return `      <circle cx="${R(q[0])}" cy="${R(q[1])}" r="${key ? 4.6 : minor ? 3 : 3.8}" class="${key ? "city-key" : minor ? "cb-node" : "city"}"/>\n` +
    `      <text x="${R(q[0] + dx)}" y="${R(q[1] + dy)}" class="${lcls}" text-anchor="${anchor}">${name}</text>` +
    (sub ? `\n      <text x="${R(q[0] + dx)}" y="${R(q[1] + dy + 15)}" class="cb-sub" text-anchor="${anchor}">${sub}</text>` : "");
};
const zcity = (p, name, { key = false, dx = 11, dy = 4.5, anchor = "start", sub = "", subDy = 15, minor = false } = {}) => {
  const q = zp(p);
  const lcls = minor ? "cb-lab cb-minor" : "cb-lab" + (key ? " key" : "");
  return `        <circle cx="${R(q[0])}" cy="${R(q[1])}" r="${key ? 5 : minor ? 3.4 : 4}" class="${key ? "city-key" : minor ? "cb-node" : "city"}"/>\n` +
    `        <text x="${R(q[0] + dx)}" y="${R(q[1] + dy)}" class="${lcls}" text-anchor="${anchor}">${name}</text>` +
    (sub ? `\n        <text x="${R(q[0] + dx)}" y="${R(q[1] + dy + subDy)}" class="cb-sub" text-anchor="${anchor}">${sub}</text>` : "");
};

// ── 几何输出：河流 / 湖泊 ──
const riverPath = (lines, cls) => lines.flatMap((l) => clipLine(l, BOX)).map((r) => C(r.map((p) => p))).map((pts) => `      <path d="${d(pts)}" class="${cls}"/>`).join("\n");
const lakePath = () => {
  const out = [];
  for (const lk of LAKE_RINGS) {
    const cp = clipPoly(lk.ring, BOX);
    if (cp.length < 3) continue;
    out.push(`      <path d="${d(cp.map(C))}Z" class="cb-lake"/>`);
  }
  return out.join("\n");
};
const zLakePath = () => {
  const out = [];
  for (const lk of LAKE_RINGS) {
    const cp = clipPoly(lk.ring, ZBOX);
    if (cp.length < 3) continue;
    out.push(`        <path d="M${cp.map(zp).map((q) => R(q[0]) + " " + R(q[1])).join("L")}Z" class="cb-lake"/>`);
  }
  return out.join("\n");
};
const zRiverPath = () => {
  const segs = [];
  for (const line of [CJ, ...YZS, ...CREEK_LINES]) if (line) segs.push(...clipLine(line, ZBOX));
  return segs.map((s) => `        <path d="M${s.map(zp).map((q) => R(q[0]) + " " + R(q[1])).join("L")}" class="cb-zriver"/>`).join("\n");
};

// ── 汉境 inset ──
const IX = 34, IY = 34, S = 0.15;
const winX = IX + S * (X0 - 20), winY = IY + S * (Y0 - 20);
const boxW = S * (1000 / K), boxH = S * (680 / K);

// ── 缩放比例尺 ──
const scaleLen = 50 / kmPerUnit;

// ── 决战区放大框（主图） ──
const zb0 = C([ZX0, ZY0]), zb1 = C([ZX0 + ZW, ZY0 + ZH]);

// ── 图例与注文 ──
const legendRows = [
  { k: "green", t: "① 九月 刘备败走：当阳长坂 → 汉津（会关羽船）→ 济沔至夏口，进屯樊口（《先主传》《江表传》）" },
  { k: "red", t: "② 十二月 曹军东下：江陵 → 巴丘（遣张憙救合肥）→ 赤壁；公至赤壁，与备战，不利（《武帝纪》）" },
  { k: "blue", t: "③ 周瑜、程普西上：柴桑 → 樊口（刘备来会）→ 赤壁，与备并力逆曹公（《吴主传》《周瑜传》）" },
  { k: "dot", t: "④ 初战对峙：初一交战，公军败退，引次江北（屯乌林）；瑜等在南岸（赤壁）（《周瑜传》）" },
  { k: "gold", t: "⑤ 黄盖火攻：蒙冲斗舰数十艘，实以薪草膏油；同时发火，时风盛猛，悉延烧岸上营落（《周瑜传》）" },
  { k: "reddash", t: "⑥ 曹军北还：乌林 → 华容道 → 江陵；还保南郡，留曹仁等守江陵，公径自北归（《周瑜传》、裴注《山阳公载记》）" },
  { k: "hint", t: "红＝曹军，蓝＝周瑜程普，绿＝刘备军，金＝火攻；虚线为败走；点只表位置，不表规模" },
];
const NOTES = [
  "底图与图 7、图 9 同投影：地形晕渲据公开高程（AWS Terrain Tiles，SRTM 系）自算山体阴影；水系为今道；州名仅示州域大势，不绘州界。",
  "江陵、柴桑取图 7 城点；赤壁取今赤壁市赤壁镇、乌林取今洪湖市乌林镇（通行说）；余按今地经纬落位，近似复原，误差 ±15 km 级，非考古实测。",
  "汉津取今沙洋汉水渡口，夏口取汉水入江口，巴丘取今岳阳；华容道走向与古华容县治所有异说；赤壁故址通行蒲圻说，另有嘉鱼、武昌等说，黄州为文赤壁。",
  "事件与引文据《三国志》武帝纪、先主传、吴主传、周瑜传、诸葛亮传及裴注引《江表传》《山阳公载记》；月分从《武帝纪》系十二月（《献帝纪》系冬）。",
  "「时风盛猛」取《周瑜传》正文，「东南风急」见裴注《江表传》；曹军船舰「首尾相接」见《周瑜传》黄盖语；异说与演义对照见 5.6 条目与 11.3。",
];

// ── 组装 SVG ──
const svg = `<svg viewBox="0 0 1040 ${1004}" role="img" aria-label="赤壁之战真坐标复原图：曹操自江陵东下至赤壁、乌林，刘备败走当阳长坂经汉津至夏口、樊口，周瑜程普自柴桑西上，黄盖火攻乌林，曹军由华容道北还江陵">
  <defs>
    <clipPath id="cb-clip"><rect x="20" y="20" width="1000" height="680" rx="10"/></clipPath>
    <clipPath id="cb-inset-clip"><rect x="${IX}" y="${IY}" width="${R(S * 1000)}" height="${R(S * 680)}" rx="4"/></clipPath>
    <clipPath id="cb-z-clip"><rect x="${ZI.x}" y="${ZI.y}" width="${ZI.w}" height="${ZI.h}" rx="6"/></clipPath>
    <marker id="cb-red" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--cinnabar, #B4453A)"/></marker>
    <marker id="cb-blue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--fig-blue, #3F5F7D)"/></marker>
    <marker id="cb-green" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--map-liubiao, #8A9A6B)"/></marker>
    <marker id="cb-gold" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--gold, #A87A45)"/></marker>
    <marker id="cb-red-s" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--cinnabar, #B4453A)"/></marker>
    <marker id="cb-blue-s" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--fig-blue, #3F5F7D)"/></marker>
    <marker id="cb-gold-s" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7.5" markerHeight="7.5" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--gold, #A87A45)"/></marker>
    <style>
      .cb-lg-title { font-family: var(--sans); font-size: 13.5px; fill: var(--cinnabar-text, #8E332B); letter-spacing: .18em; }
      .cb-lg-text { font-family: var(--sans); font-size: 13.5px; fill: var(--ink-soft); }
      .cb-note { font-family: var(--sans); font-size: 13px; fill: var(--ink-faint); }
      .cb-river { fill: none; stroke: var(--fig-water, #42708C); stroke-width: 3.4; opacity: .46; stroke-linecap: round; stroke-linejoin: round; }
      .cb-creek { fill: none; stroke: var(--fig-water, #42708C); stroke-width: 1.6; opacity: .28; stroke-linecap: round; stroke-linejoin: round; }
      .cb-lake { fill: var(--fig-water, #42708C); fill-opacity: .16; stroke: var(--fig-water, #42708C); stroke-width: 1.2; stroke-opacity: .4; stroke-linejoin: round; }
      .cb-rlab { font-family: var(--serif); font-size: 13.5px; fill: var(--fig-water, #42708C); opacity: .9; letter-spacing: .1em;
                 paint-order: stroke; stroke: var(--paper); stroke-width: 2.6px; stroke-linejoin: round; }
      .cb-case { fill: none; stroke: var(--paper); stroke-width: 6.4; opacity: .5; stroke-linecap: round; stroke-linejoin: round; }
      .cb-zcase { fill: none; stroke: var(--paper); stroke-width: 8.5; opacity: .5; stroke-linecap: round; stroke-linejoin: round; }
      .cb-zriver { fill: none; stroke: var(--fig-water, #42708C); stroke-width: 6.4; opacity: .42; stroke-linecap: round; stroke-linejoin: round; }
      .cb-liu { fill: none; stroke: var(--map-liubiao, #8A9A6B); stroke-width: 2.6; stroke-linecap: round; }
      .cb-lab { font-family: var(--serif); font-size: 15.5px; fill: var(--ink);
                paint-order: stroke; stroke: var(--paper); stroke-width: 3.2px; stroke-linejoin: round; }
      .cb-lab.key { font-weight: 600; font-size: 16.5px; fill: var(--cinnabar-text, #8E332B); }
      .cb-lab.cb-minor { font-size: 13.5px; fill: var(--ink-soft); }
      .cb-sub { font-family: var(--sans); font-size: 13px; fill: var(--ink-faint); font-weight: 400; letter-spacing: .02em;
                paint-order: stroke; stroke: var(--paper); stroke-width: 2.6px; stroke-linejoin: round; }
      .cb-node { fill: var(--ink-faint, #6B6F6C); }
      .cb-badge { font-family: var(--sans); font-size: 14px; font-weight: 700;
                  paint-order: stroke; stroke: var(--paper); stroke-width: 3.4px; stroke-linejoin: round; }
      .cb-badge.b-blue { fill: var(--fig-blue, #3F5F7D); }
      .cb-badge.b-red { fill: var(--cinnabar-text, #8E332B); }
      .cb-badge.b-green { fill: var(--jade-text, #33526B); }
      .cb-badge.b-liu { fill: var(--map-liubiao-line, #637F59); }
      .cb-badge.b-gold { fill: var(--gold-text, #7A5A2E); }
      .cb-mtnlab { font-family: var(--sans); font-size: 13.5px; fill: var(--fig-mtn, #7A7264); opacity: .85; letter-spacing: .16em;
                   paint-order: stroke; stroke: var(--paper); stroke-width: 2.4px; stroke-linejoin: round; }
      .cb-dir { font-family: var(--sans); font-size: 13.5px; fill: var(--ink-faint, #6B6F6C);
                paint-order: stroke; stroke: var(--paper); stroke-width: 2.6px; stroke-linejoin: round; }
      .cb-inset-bg { fill: var(--paper); fill-opacity: .85; stroke: var(--line-strong, rgba(31,34,32,.20)); stroke-width: 1; }
      .cb-inset-han { fill: var(--ink); fill-opacity: .10; stroke: var(--ink-soft, #4A4E4B); stroke-width: 1.1; stroke-linejoin: round; }
      .cb-inset-win { fill: var(--cinnabar, #B4453A); fill-opacity: .14; stroke: var(--cinnabar, #B4453A); stroke-width: 1.4; }
      .cb-inset-cap { font-family: var(--sans); font-size: 13px; fill: var(--ink-faint); }
      .cb-scale { font-family: var(--sans); font-size: 13px; fill: var(--ink-faint); }
      .cb-date { font-family: var(--sans); font-size: 13.5px; fill: var(--ink-faint); letter-spacing: .08em; }
      .cb-zname { font-family: var(--display, serif); font-size: 20px; fill: var(--ink); opacity: .55; letter-spacing: .22em;
                  paint-order: stroke; stroke: var(--paper); stroke-width: 2.6px; stroke-linejoin: round; }
      .cb-zoom-bg { fill: var(--paper); fill-opacity: .97; stroke: var(--line-strong, rgba(31,34,32,.20)); stroke-width: 1.1; }
      .cb-zoom-win { fill: none; stroke: var(--line-strong, rgba(31,34,32,.26)); stroke-width: 1.1; }
      .cb-z-title { font-family: var(--sans); font-size: 13.5px; fill: var(--cinnabar-text, #8E332B); letter-spacing: .16em; }
      .cb-z-sub2 { font-family: var(--sans); font-size: 13px; fill: var(--ink-faint); letter-spacing: .04em; }
      .cb-zbox { fill: none; stroke: var(--ink-faint, #6B6F6C); stroke-width: 1.1; stroke-dasharray: 6 4; opacity: .5; }
    </style>
  </defs>

  <g class="bmap">
    <rect x="20" y="20" width="1000" height="680" rx="10" class="frame"/>
    <g clip-path="url(#cb-clip)">

      <!-- 地形晕渲（图 7 同投影：AWS Terrain Tiles 自算山体阴影） -->
      <image class="terrain" x="20" y="20" width="1000" height="680" preserveAspectRatio="none" href="data:image/jpeg;base64,${TERRAIN}"/>

      <!-- 州名：只标大势，不绘州界 -->
      <text x="322" y="98" class="cb-zname" text-anchor="middle">荆州</text>
      <text x="884" y="262" class="cb-zname" text-anchor="middle">扬州</text>

      <!-- 湖沼、江汉（Natural Earth 50m 河、10m 湖，今道） -->
${lakePath()}
${riverPath(CREEK_LINES, "cb-creek")}
${riverPath([CJ], "cb-river")}
${riverPath(YZS, "cb-river")}
${riverPath([HAN], "cb-river")}
      <text x="283" y="430" class="cb-rlab" text-anchor="middle">长　江</text>
      <text x="336" y="243" class="cb-rlab" text-anchor="middle">汉　水</text>
      <text x="268" y="668" class="cb-rlab" text-anchor="middle">洞庭湖</text>
      <text x="527" y="624" class="cb-mtnlab" text-anchor="middle">幕　阜　山</text>

      <!-- 决战区放大框（对应右下子图，约 2 倍） -->
      <rect x="${R(zb0[0])}" y="${R(zb0[1])}" width="${R(zb1[0] - zb0[0])}" height="${R(zb1[1] - zb0[1])}" rx="6" class="cb-zbox"/>

      <!-- ① 刘备败走（绿虚线）：当阳 → 汉津 → 汉水 → 夏口 → 樊口 -->
      <path d="${d(R_LIU.map(C))}" class="cb-case"/>
      <path d="${d(R_LIU.map(C))}" class="cb-liu route-dash" marker-end="url(#cb-green)"/>
      ${badge(150, 191, "①", "b-liu")}

      <!-- ② 曹军东下（红实线）：江陵 → 巴丘 → 赤壁 -->
      <path d="${d(R_CAO.map(C))}" class="cb-case"/>
      <path d="${d(R_CAO.map(C))}" class="route-red" marker-end="url(#cb-red)"/>
      ${badge(186, 370, "②", "b-red")}

      <!-- ③ 周瑜、程普西上（蓝实线）：柴桑 → 樊口 → 夏口 → 赤壁 -->
      <path d="${d(R_ZHOU.map(C))}" class="cb-case"/>
      <path d="${d(R_ZHOU.map(C))}" class="route-blue" marker-end="url(#cb-blue)"/>
      ${badge(814, 282, "③", "b-blue")}

      <!-- ⑥ 曹军北还（红虚线）：乌林 → 华容道 → 江陵 -->
      <path d="${d(R_TUI.map(C))}" class="cb-case"/>
      <path d="${d(R_TUI.map(C))}" class="route-red route-dash" marker-end="url(#cb-red)"/>
      ${badge(430, 360, "⑥", "b-red")}
      <text x="416" y="402" class="cb-dir" text-anchor="end">华容道 · 遇泥泞，羸兵负草填之</text>

      <!-- 城邑 -->
${city(P.dangyang, "当阳", { dx: 13, dy: 20, sub: "长坂 · 刘备败走", subDy: 16 })}
${city(P.hanjin, "汉津", { minor: true, dx: 0, dy: -9, anchor: "middle" })}
${city(P.jiangling, "江陵", { key: true, dx: -12, dy: 5, anchor: "end", sub: "南郡治 · 曹军后方" })}
${city(P.baqiu, "巴丘", { minor: true, dx: 11, dy: 5, sub: "今岳阳" })}
${city(P.xiakou, "夏口", { dx: 11, dy: 5, sub: "汉水入江 · 刘琦屯" })}
${city(P.fankou, "樊口", { dx: 12, dy: 5, sub: "鄂县 · 刘备屯" })}
${city(P.chaisang, "柴桑", { key: true, dx: -12, dy: 8, anchor: "end", sub: "孙权屯 · 周瑜西上" })}

      <!-- 决战地点（主图；细部见右下放大） -->
      <circle cx="${R(C(P.wulin)[0])}" cy="${R(C(P.wulin)[1])}" r="4" class="city"/>
      <circle cx="${R(C(P.chibi)[0])}" cy="${R(C(P.chibi)[1])}" r="4.6" class="city-key"/>
      <text x="${R(C(P.wulin)[0] - 11)}" y="${R(C(P.wulin)[1] - 3)}" class="cb-lab" text-anchor="end">乌林</text>
      <text x="${R(C(P.chibi)[0] + 12)}" y="${R(C(P.chibi)[1] + 14)}" class="cb-lab key" text-anchor="start">赤壁</text>
      <text x="${R(C(P.chibi)[0] + 12)}" y="${R(C(P.chibi)[1] + 29)}" class="cb-sub" text-anchor="start">决战 · 见右下放大</text>

      <text x="1010" y="44" class="cb-date" text-anchor="end">建安十三年（208）· 真坐标复原</text>
    </g>
    <rect x="20" y="20" width="1000" height="680" rx="10" fill="none" stroke="var(--line-strong)" stroke-width="1.4"/>

    <!-- 汉境全域定位 -->
    <g class="cb-inset">
      <rect x="${IX}" y="${IY}" width="${R(S * 1000)}" height="${R(S * 680)}" rx="4" class="cb-inset-bg"/>
      <g clip-path="url(#cb-inset-clip)">
        <path d="${hanD}" class="cb-inset-han"/>
        <rect x="${R(winX)}" y="${R(winY)}" width="${R(boxW)}" height="${R(boxH)}" class="cb-inset-win"/>
      </g>
      <text x="${IX}" y="152" class="cb-inset-cap">汉境全域 · 红框为本图</text>
    </g>

    <!-- 决战区放大（右下）：几何为同一套河道／路线按 ${Z / K < 0 ? "" : (Z / K).toFixed(1)}× 直线放大，标注重排 -->
    <g class="cb-zoom">
      <rect x="672" y="436" width="340" height="260" rx="8" class="cb-zoom-bg"/>
      <text x="684" y="454" class="cb-z-title">决战区放大</text>
      <text x="1000" y="454" class="cb-z-sub2" text-anchor="end">乌林—赤壁 · 约 2 倍</text>
      <g clip-path="url(#cb-z-clip)">
${zLakePath()}
${zCase(R_CAO)}
${zCase(R_ZHOU)}
${zCase(R_TUI)}
${zCase(R_FIRE)}
${zRiverPath()}
${zLine(R_CAO, "route-red", "cb-red-s")}
${zLine(R_ZHOU, "route-blue", "cb-blue-s")}
${zLine(R_TUI, "route-red route-dash", "cb-red-s")}
${zLine(R_FIRE, "route-gold", "cb-gold-s")}
${zcity(P.wulin, "乌林", { key: true, dx: -12, dy: 4, anchor: "end", sub: "北岸 · 曹军屯船处", subDy: 15 })}
${zcity(P.chibi, "赤壁", { key: true, dx: 12, dy: 5, sub: "南岸 · 决战", subDy: 15 })}
${zcity(P.luxi, "陆溪口", { minor: true, dx: 12, dy: 4 })}
${zcity(P.puqi, "蒲圻", { minor: true, dx: -11, dy: 4, anchor: "end", sub: "今赤壁市", subDy: 15 })}
${zcity(P.jiayu, "嘉鱼", { minor: true, dx: -8, dy: 22, anchor: "end" })}
        <text x="716" y="600" class="cb-rlab" text-anchor="middle">洪湖</text>
        <text x="696" y="480" class="cb-dir" text-anchor="start">初一交战，公军败退，引次江北</text>
        <text x="696" y="667" class="cb-dir" text-anchor="start">时风盛猛，悉延烧岸上营落（《周瑜传》）</text>
        <text x="824" y="515" class="cb-badge b-red" text-anchor="middle">④</text>
        <text x="838" y="528" class="cb-badge b-gold" text-anchor="middle">⑤</text>
      </g>
      <rect x="${ZI.x}" y="${ZI.y}" width="${ZI.w}" height="${ZI.h}" rx="6" class="cb-zoom-win"/>
    </g>

    <!-- 比例尺 -->
    <rect x="46" y="652" width="${R(scaleLen + 46)}" height="32" rx="5" fill="var(--paper)" opacity=".78"/>
    <g transform="translate(58 664)">
      <line x1="0" y1="0" x2="${R(scaleLen)}" y2="0" stroke="var(--ink-soft)" stroke-width="1.4"/>
      <line x1="0" y1="-3" x2="0" y2="3" stroke="var(--ink-soft)" stroke-width="1.4"/>
      <line x1="${R(scaleLen)}" y1="-3" x2="${R(scaleLen)}" y2="3" stroke="var(--ink-soft)" stroke-width="1.4"/>
      <text x="0" y="14" class="cb-scale">0</text><text x="${R(scaleLen)}" y="14" class="cb-scale" text-anchor="middle">50 km</text>
    </g>

    <!-- 图例：逐行对应线型 -->
    <text x="40" y="720" class="cb-lg-title">图例</text>
${legendRows.map((r, i) => {
  const y = 738 + i * 22;
  let s;
  if (r.k === "red") s = `<line x1="40" y1="${y}" x2="86" y2="${y}" class="route-red" marker-end="url(#cb-red)"/>`;
  else if (r.k === "blue") s = `<line x1="40" y1="${y}" x2="86" y2="${y}" class="route-blue" marker-end="url(#cb-blue)"/>`;
  else if (r.k === "green") s = `<path d="M40 ${y} L86 ${y}" class="cb-liu route-dash" marker-end="url(#cb-green)"/>`;
  else if (r.k === "gold") s = `<line x1="40" y1="${y}" x2="86" y2="${y}" class="route-gold" marker-end="url(#cb-gold)"/>`;
  else if (r.k === "reddash") s = `<path d="M40 ${y} L86 ${y}" class="route-red route-dash" marker-end="url(#cb-red)"/>`;
  else if (r.k === "dot") s = `<circle cx="63" cy="${y}" r="4.6" class="city-key"/>`;
  else s = `<line x1="40" y1="${y}" x2="86" y2="${y}" stroke="var(--ink-faint, #6B6F6C)" stroke-width="1.6" opacity=".55"/>`;
  return `${s}\n    <text x="96" y="${y + 4}" class="cb-lg-text">${r.t}</text>`;
}).join("\n")}

${NOTES.map((n, i) => `    <text x="40" y="${910 + i * 20}" class="cb-note">${n}</text>`).join("\n")}
  </g>
</svg>
`;

fs.writeFileSync("src/assets/battle-chibi.svg", svg);
console.log("wrote src/assets/battle-chibi.svg", (Buffer.byteLength(svg) / 1024).toFixed(1) + " KB", "| km/unit", kmPerUnit.toFixed(3), "| scaleLen", scaleLen.toFixed(1), "| lakes", LAKE_RINGS.length);

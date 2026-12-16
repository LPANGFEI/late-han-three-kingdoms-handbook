// 图 34 生成源：西域三道与倭路线（上下双幅真地图；图 7 同源 LCC 投影 + NE 50m 底图 + NE 10m 灰阶晕渲）
// 用法（仓库根）：先准备缓存数据，再重采样晕渲，最后生成本 SVG：
//   .cache/f34/ne_50m_{land,lakes,rivers_lake_centerlines}.geojson  ← https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/
//   .cache/ne50-coast.geojson、.cache/f34/GRAY_HR_SR_OB_DR.tif      ← Natural Earth 50m coastline / 10m Gray Shaded Relief（naciscdn.org）
//   python scripts/fig34-relief-warp.py .cache/f34/relief-A.jpg 1500 528 -296 306 20 232
//   python scripts/fig34-relief-warp.py .cache/f34/relief-B.jpg 840 630 710 896.6667 160 300
//   node scripts/gen-fig34.mjs && node build.mjs
// 测量：scripts/fig-audit.mjs 按 data-fig=34 单图复测（明暗两态）；同步落点见 review/配图审查-2026-12-09.md 第三十二节。
import fs from "node:fs";

const OUT = "src/assets/figure-xiyu-wo.svg";
const B64_A = fs.readFileSync(".cache/f34/relief-A.jpg").toString("base64");
const B64_B = fs.readFileSync(".cache/f34/relief-B.jpg").toString("base64");

// ── 图 7 投影（同 build24）──────────────────────────────────────
const D2R = Math.PI / 180;
const LCC = { p1: 18, p2: 51, l0: 105, s: 1274.234, tx: 413.682, ty: -1445.549 };
const n = Math.log(Math.cos(LCC.p1 * D2R) / Math.cos(LCC.p2 * D2R)) / Math.log(Math.tan(Math.PI / 4 + LCC.p2 * D2R / 2) / Math.tan(Math.PI / 4 + LCC.p1 * D2R / 2));
const F = (Math.cos(LCC.p1 * D2R) * Math.pow(Math.tan(Math.PI / 4 + LCC.p1 * D2R / 2), n)) / n;
function proj(lon, lat) {
  const rho = F / Math.pow(Math.tan(Math.PI / 4 + (lat * D2R) / 2), n);
  const th = n * ((lon - LCC.l0) * D2R);
  return [LCC.s * rho * Math.sin(th) + LCC.tx, LCC.s * rho * Math.cos(th) + LCC.ty];
}
const R1 = (v) => { const x = Math.round(v * 10) / 10; return String(Object.is(x, -0) ? 0 : x); };
const R0 = (v) => String(Math.round(v));

// ── 面板窗口（图 7 像素坐标 → 画布）────────────────────────────
function mkPanel(p) {
  const kx = p.fw / (p.x1 - p.x0), ky = p.fh / (p.y1 - p.y0);
  if (Math.abs(kx - ky) > 0.004) throw new Error("面板纵横比失配 " + JSON.stringify({ ...p, kx, ky }));
  p.K = kx;
  p.X = (x) => p.fx + (x - p.x0) * p.K;
  p.Y = (y) => p.fy + (y - p.y0) * p.K;
  p.C = (lon, lat) => { const [x, y] = proj(lon, lat); return [p.X(x), p.Y(y)]; };
  return p;
}
const PA = mkPanel({ fx: 20, fy: 86, fw: 1000, fh: 352, x0: -296, x1: 306, y0: 20, y1: 232 });     // 西域三道
const PB = mkPanel({ fx: 20, fy: 456, fw: 560, fh: 420, x0: 710, x1: 896.6667, y0: 160, y1: 300 }); // 倭路线

// ── 几何工具 ──────────────────────────────────────────────────
function dp(pts, tol) {
  const closed = pts.length > 2 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
  const core = closed ? pts.slice(0, -1) : pts;
  if (core.length <= 2) return pts.slice();
  const keep = new Array(core.length).fill(false);
  keep[0] = keep[core.length - 1] = true;
  const stack = [[0, core.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [x1, y1] = core[a], [x2, y2] = core[b];
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-9;
    let mi = -1, md = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = core[i];
      const d = Math.abs(dy * px - dx * py + x2 * y1 - y2 * x1) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol) { keep[mi] = true; stack.push([a, mi], [mi, b]); }
  }
  const out = core.filter((_, i) => keep[i]);
  if (closed) out.push(out[0]);
  return out;
}
function clipSH(pts, p) {
  let ring = pts.slice();
  if (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]) ring.pop();
  const edges = [
    { ok: ([x, y]) => x >= p.x0, at: (a, b) => { const t = (p.x0 - a[0]) / (b[0] - a[0]); return [p.x0, a[1] + t * (b[1] - a[1])]; } },
    { ok: ([x, y]) => x <= p.x1, at: (a, b) => { const t = (p.x1 - a[0]) / (b[0] - a[0]); return [p.x1, a[1] + t * (b[1] - a[1])]; } },
    { ok: ([x, y]) => y >= p.y0, at: (a, b) => { const t = (p.y0 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), p.y0]; } },
    { ok: ([x, y]) => y <= p.y1, at: (a, b) => { const t = (p.y1 - a[1]) / (b[1] - a[1]); return [a[0] + t * (b[0] - a[0]), p.y1]; } },
  ];
  let out = ring;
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
function clipSeg(a, b, p) {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const tests = [[-dx, a[0] - p.x0], [dx, p.x1 - a[0]], [-dy, a[1] - p.y0], [dy, p.y1 - a[1]]];
  for (const [pp, qq] of tests) {
    if (pp === 0) { if (qq < 0) return null; continue; }
    const r = qq / pp;
    if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
    else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
}
function clipLine(pts, p) {
  const out = []; let cur = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const s = clipSeg(pts[i], pts[i + 1], p);
    if (!s) { if (cur) { out.push(cur); cur = null; } continue; }
    if (cur && Math.hypot(cur[cur.length - 1][0] - s[0][0], cur[cur.length - 1][1] - s[0][1]) < 1e-6) cur.push(s[1]);
    else { if (cur) out.push(cur); cur = [s[0], s[1]]; }
  }
  if (cur) out.push(cur);
  return out.filter((r) => r.length >= 2);
}

// ── 底图抽层 ──────────────────────────────────────────────────
const land = JSON.parse(fs.readFileSync(".cache/f34/ne_50m_land.geojson", "utf8"));
const coast = JSON.parse(fs.readFileSync(".cache/ne50-coast.geojson", "utf8"));
const lakes = JSON.parse(fs.readFileSync(".cache/f34/ne_50m_lakes.geojson", "utf8"));
const rivers = JSON.parse(fs.readFileSync(".cache/f34/ne_50m_rivers_lake_centerlines.geojson", "utf8"));

const linesOf = (f) => {
  const g = f.geometry; if (!g) return [];
  if (g.type === "LineString") return [g.coordinates];
  if (g.type === "MultiLineString") return g.coordinates;
  return [];
};
const polysOf = (f) => {
  const g = f.geometry; if (!g) return [];
  if (g.type === "Polygon") return [g.coordinates];
  if (g.type === "MultiPolygon") return g.coordinates;
  return [];
};

function buildBase(p) {
  // 陆地（裁剪环 → 画布 → 抽稀）
  const landRings = [];
  for (const f of land.features) for (const poly of polysOf(f)) {
    const px = poly[0].map(([lo, la]) => proj(lo, la));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of px) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < p.x0 || x0 > p.x1 || y1 < p.y0 || y0 > p.y1) continue;
    const cl = clipSH(px, p);
    if (cl.length < 3) continue;
    let cv = cl.map(([x, y]) => [p.X(x), p.Y(y)]);
    cv.push(cv[0]);
    cv = dp(cv, 0.32);
    if (cv.length >= 4) landRings.push(cv);
  }
  const ringD = landRings.map((r) => "M" + r.slice(0, -1).map(([x, y]) => R1(x) + " " + R1(y)).join("L") + "Z").join("");
  // 海岸线
  const dRuns = (feats, tol, minPts = 2) => {
    const parts = [];
    for (const f of feats) for (const ln of linesOf(f)) {
      const px = ln.map(([lo, la]) => proj(lo, la));
      for (const run of clipLine(px, p)) {
        let cv = dp(run.map(([x, y]) => [p.X(x), p.Y(y)]), tol);
        if (cv.length >= minPts) parts.push("M" + cv.map(([x, y]) => R1(x) + " " + R1(y)).join("L"));
      }
    }
    return parts.join("");
  };
  const coastD = dRuns(coast.features, 0.28);
  // 湖泊
  const lakeParts = [];
  for (const f of lakes.features) for (const poly of polysOf(f)) {
    const px = poly[0].map(([lo, la]) => proj(lo, la));
    if (px.length < 3) continue;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of px) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < p.x0 || x0 > p.x1 || y1 < p.y0 || y0 > p.y1) continue;
    const cl = clipSH(px, p);
    if (cl.length < 3) continue;
    let cv = cl.map(([x, y]) => [p.X(x), p.Y(y)]);
    cv.push(cv[0]);
    cv = dp(cv, 0.22);
    if (cv.length >= 4) lakeParts.push("M" + cv.slice(0, -1).map(([x, y]) => R1(x) + " " + R1(y)).join("L") + "Z");
  }
  // 河流（分主次）
  const rivMain = [], rivSub = [];
  for (const f of rivers.features) {
    const rank = +(f.properties.scalerank || 9);
    const target = rank <= 3 ? rivMain : rivSub;
    for (const ln of linesOf(f)) {
      const px = ln.map(([lo, la]) => proj(lo, la));
      for (const run of clipLine(px, p)) {
        let cv = dp(run.map(([x, y]) => [p.X(x), p.Y(y)]), 0.35);
        if (cv.length >= 2) target.push("M" + cv.map(([x, y]) => R1(x) + " " + R1(y)).join("L"));
      }
    }
  }
  return { ringD, coastD, lakeD: lakeParts.join(""), riverD: rivMain.join(""), river2D: rivSub.join(""), landRings };
}
const BA = buildBase(PA), BB = buildBase(PB);

// ── 路径/标注工具 ─────────────────────────────────────────────
function catmull(pts, k = 0.18) {
  if (pts.length < 2) return "";
  let d = `M${R1(pts[0][0])} ${R1(pts[0][1])}`;
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k];
    const c2 = [p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k];
    d += `C${R1(c1[0])} ${R1(c1[1])} ${R1(c2[0])} ${R1(c2[1])} ${R1(p2[0])} ${R1(p2[1])}`;
  }
  return d;
}
const routeA = (pts, k = 0.18) => catmull(pts.map(([lo, la]) => PA.C(lo, la)), k);
const routeB = (pts, k = 0.18) => catmull(pts.map(([lo, la]) => PB.C(lo, la)), k);
function exitLon(panel, lat, canvasX) {
  let a = 30, b = 90;
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    if (panel.C(m, lat)[0] < canvasX) a = m; else b = m;
  }
  return a;
}
function kmPerUnit(lat) {
  const [x1, y1] = proj(105, lat), [x2, y2] = proj(105, lat + 0.01);
  return 1.112 / Math.hypot(x2 - x1, y2 - y1);
}

// ── 西域三道 点位/路线 ────────────────────────────────────────
// 南道：玉门关西出，经婼羌转西，越葱岭，经县度，入大月氏
// 中道：玉门关西出，过三陇沙、龙堆，到故楼兰，转西诣龟兹，至葱岭（自是以西：大宛、安息）
// 新道：玉门关西北出，到车师界戊己校尉所治高昌，转西与中道合龟兹
// 北新道：车师后部转西北，乌孙、康居
const SOUTH = [[93.86, 40.35], [92.55, 39.7], [90.7, 39.15], [88.95, 39.0], [88.17, 39.02], [87.65, 38.55], [85.53, 38.14], [82.72, 37.97], [81.35, 37.4], [79.93, 37.11], [78.1, 37.62], [77.24, 38.42], [76.05, 37.8], [74.95, 37.35], [73.5, 37.3], [71.2, 37.12], [68.9, 36.86], [66.9, 36.76]];
const MID = [[93.86, 40.35], [92.15, 40.82], [90.9, 40.78], [89.82, 40.53], [87.9, 40.95], [86.57, 42.06], [84.9, 41.95], [82.96, 41.72], [80.26, 41.17], [79.1, 40.45], [77.6, 39.85], [75.99, 39.47], [74.4, 38.72], [72.7, 39.55], [71.6, 40.5]];
const NEW = [[93.86, 40.35], [92.95, 41.35], [91.95, 42.2], [90.6, 42.72], [89.19, 42.85], [87.5, 42.8], [85.5, 42.55], [83.95, 42.2], [82.96, 41.72]];
const BX = [[89.25, 44.05], [87.6, 44.15], [85.3, 43.95], [83.0, 43.75], [81.3, 43.3], [78.9, 43.55], [76.3, 43.35], [73.3, 42.75], [71.1, 42.3], [69.3, 41.8]];

const A_DOTS = [
  // lon, lat, r, cls, label, label dx, dy, anchor, sub?
  { ll: [93.86, 40.35], r: 5.4, cls: "city-key", t: "玉门关", dx: 10, dy: -5, an: "start", key: true },
  { ll: [94.66, 40.14], r: 3.6, cls: "city", t: "敦煌", dx: 10, dy: 8, an: "start" },
  { ll: [89.82, 40.53], r: 3.4, cls: "city", t: "故楼兰", dx: 0, dy: -11, an: "middle" },
  { ll: [87.65, 38.55], r: 2.8, cls: "city", t: "婼羌", dx: 0, dy: 15, an: "middle", sm: true },
  { ll: [88.17, 39.02], r: 3.4, cls: "city", t: "鄯善", dx: -4, dy: -9, an: "end" },
  { ll: [85.53, 38.14], r: 2.6, cls: "city", t: "且末", dx: 0, dy: 15, an: "middle", sm: true },
  { ll: [82.72, 37.97], r: 2.6, cls: "city", t: "精绝", dx: 0, dy: 15, an: "middle", sm: true },
  { ll: [79.93, 37.11], r: 4.0, cls: "city", t: "于阗", dx: 0, dy: 18, an: "middle" },
  { ll: [78.1, 37.62], r: 2.6, cls: "city", t: "皮山", dx: -7, dy: 14, an: "end", sm: true },
  { ll: [77.24, 38.42], r: 4.0, cls: "city", t: "莎车", dx: -8, dy: -7, an: "end" },
  { ll: [74.95, 37.35], r: 2.8, cls: "city", t: "县度", dx: 0, dy: 16, an: "middle", sm: true },
  { ll: [66.9, 36.76], r: 4.4, cls: "city", t: "大月氏", dx: 10, dy: 5, an: "start", b: true },
  { ll: [86.57, 42.06], r: 3.4, cls: "city", t: "焉耆", dx: -8, dy: 15, an: "end" },
  { ll: [82.96, 41.72], r: 4.2, cls: "city", t: "龟兹", dx: 0, dy: 19, an: "middle" },
  { ll: [80.26, 41.17], r: 3.4, cls: "city", t: "姑墨 · 温宿", dx: 0, dy: 19, an: "middle" },
  { ll: [75.99, 39.47], r: 4.2, cls: "city", t: "疏勒", dx: -8, dy: 5, an: "end" },
  { ll: [71.6, 40.5], r: 3.4, cls: "city", t: "大宛", dx: 0, dy: -11, an: "middle" },
  { ll: [81.3, 43.3], r: 3.8, cls: "city", t: "乌孙", dx: 0, dy: -10, an: "middle" },
  { ll: [69.3, 41.8], r: 3.8, cls: "city", t: "康居", dx: 0, dy: -10, an: "middle" },
  { ll: [89.19, 42.85], r: 4.0, cls: "city", t: "高昌", dx: 9, dy: -23, an: "start", sub: "戊己校尉所治", sdx: 9, sdy: -6 },
  { ll: [89.25, 44.05], r: 3.4, cls: "city", t: "车师后部 · 于赖城", dx: 0, dy: -12, an: "middle" },
];

// ── 倭路线 点位/路线 ──────────────────────────────────────────
const W0 = [[125.5, 38.0], [124.95, 37.8], [125.35, 37.45], [126.2, 37.15], [126.05, 36.85], [126.1, 36.5], [126.22, 36.15], [126.18, 35.75], [126.02, 35.35], [125.85, 34.92], [125.95, 34.5], [126.3, 34.15], [126.9, 33.95], [127.5, 34.12], [128.0, 34.38], [128.4, 34.65], [128.72, 34.82], [129.0, 35.02], [128.89, 35.23]];
const W1 = [[128.89, 35.23], [129.29, 34.42], [129.7, 33.79], [129.95, 33.45]];           // 水行：狗邪韩→对马→一大→末卢
const W2 = [[129.95, 33.45], [130.20, 33.55], [130.4, 33.59], [130.53, 33.57]];           // 陆行：末卢→伊都→奴→不弥
const W3 = [[130.53, 33.57], [130.72, 33.12], [130.88, 32.8]];                            // 水行：不弥→投马→邪马壹

const B_DOTS = [
  { ll: [125.5, 38.0], r: 5.4, cls: "city-key", t: "带方郡", dx: 11, dy: 4, an: "start", key: true },
  { ll: [128.89, 35.23], r: 3.6, cls: "city", t: "狗邪韩国", dx: 9, dy: -6, an: "start" },
  { ll: [129.29, 34.42], r: 3.4, cls: "city", t: "对马", dx: -9, dy: -3, an: "end" },
  { ll: [129.7, 33.79], r: 3.4, cls: "city", t: "一大国", dx: -8, dy: 17, an: "end" },
  { ll: [129.95, 33.45], r: 3.2, cls: "city", t: "末卢", dx: -14, dy: 18, an: "end" },
  { ll: [130.20, 33.55], r: 3.2, cls: "city", t: "伊都", dx: -6, dy: 22, an: "start" },
  { ll: [130.4, 33.59], r: 3.2, cls: "city", t: "奴", dx: 2, dy: -12, an: "middle" },
  { ll: [130.53, 33.57], r: 3.2, cls: "city", t: "不弥", dx: 9, dy: -8, an: "start" },
  { ll: [130.72, 33.12], r: 4.4, cls: "ring", t: "投马", dx: 11, dy: -2, an: "start" },
  { ll: [130.88, 32.8], r: 6.0, cls: "ring", t: "邪马壹（邪马台）", dx: -4, dy: 18, an: "end", key: true, sub: "女王都 · 可七万余户", sdx: -4, sdy: 33 },
];

// ── 比例尺 ────────────────────────────────────────────────────
const kpuA = kmPerUnit(39.5), kpuB = kmPerUnit(35.5);
const barA = 500 * PA.K / kpuA;   // 500 km 的像素长
const barB = 200 * PB.K / kpuB;

// ── 组装 ──────────────────────────────────────────────────────
let dotsA = "";
for (const d of A_DOTS) {
  const [x, y] = PA.C(d.ll[0], d.ll[1]);
  dotsA += `      <circle cx="${R1(x)}" cy="${R1(y)}" r="${d.r}" class="${d.cls}"/>\n`;
  dotsA += `      <text x="${R1(x + d.dx)}" y="${R1(y + d.dy)}" text-anchor="${d.an}" class="${d.key ? "p-label key" : d.b ? "p-label b" : d.sm ? "p-label sm" : "p-label"}">${d.t}</text>\n`;
  if (d.sub) dotsA += `      <text x="${R1(x + d.sdx)}" y="${R1(y + d.sdy)}" text-anchor="${d.an}" class="p-sub">${d.sub}</text>\n`;
}
let dotsB = "";
for (const d of B_DOTS) {
  const [x, y] = PB.C(d.ll[0], d.ll[1]);
  if (d.cls === "ring") dotsB += `      <circle cx="${R1(x)}" cy="${R1(y)}" r="${d.r}" class="pin-ring"/>\n`;
  else dotsB += `      <circle cx="${R1(x)}" cy="${R1(y)}" r="${d.r}" class="${d.cls}"/>\n`;
  dotsB += `      <text x="${R1(x + d.dx)}" y="${R1(y + d.dy)}" text-anchor="${d.an}" class="${d.key ? "p-label key" : "p-label"}">${d.t}</text>\n`;
  if (d.sub) dotsB += `      <text x="${R1(x + d.sdx)}" y="${R1(y + d.sdy)}" text-anchor="${d.an}" class="p-sub">${d.sub}</text>\n`;
}

// 注记（不挂点）
const [conX, conY] = PA.C(73.7, 38.35);
const [longX, longY] = [806, 280];
const [ansiX, ansiY] = [328, 207];   // 大宛旁注：自是以西
const [hanhaiX, hanhaiY] = [404, 770]; // 对马—一大国间海名，左让
const [hwangX, hwangY] = PB.C(123.9, 36.0);
const [korX, korY] = PB.C(124.0, 37.05);

const TABLE = [
  ["狗邪韩国", "循海岸水行，七千余里", "—"],
  ["对马国", "渡海千余里", "千余户"],
  ["一大国", "渡瀚海千余里", "三千许家"],
  ["末卢国", "渡海千余里", "四千余户"],
  ["伊都国", "东南陆行五百里", "千余户"],
  ["奴国", "东南百里", "二万余户"],
  ["不弥国", "东行百里", "千余家"],
  ["投马国", "水行二十日", "可五万余户"],
  ["邪马壹国", "水行十日、陆行一月", "可七万余户"],
];
let tableSvg = "";
const TX = 620, TY0 = 566, TSTEP = 27;
TABLE.forEach((r, i) => {
  const y = TY0 + i * TSTEP;
  tableSvg += `    <text x="${TX}" y="${y}" class="t-name">${r[0]}</text>\n`;
  tableSvg += `    <text x="${TX + 106}" y="${y}" class="t-trip">${r[1]}</text>\n`;
  tableSvg += `    <text x="1018" y="${y}" text-anchor="end" class="t-num">${r[2]}</text>\n`;
});

const NOTES = [
  "底图：海岸线、湖泊与水系取自 Natural Earth 50m，地形晕渲取自 Natural Earth 10m Gray Shaded Relief（均为公有领域），与图 7 同源；",
  "Lambert 等角圆锥投影（标准纬线 18°N／51°N，中央经线 105°E）；图框是制图裁切，非疆界。",
  "三道据《魏略·西戎传》（前有二道，今有三道；裴注《三国志·魏书·乌丸鲜卑东夷传》）：南道经婼羌、越葱岭、经县度入大月氏；",
  "中道过故楼兰、焉耆、龟兹、疏勒至葱岭，以西通大宛、安息；新道经高昌转西合龟兹；乌孙、康居由车师后部北新道转西北。",
  "倭路线据《魏书·倭人传》：自郡循海岸水行历韩国至狗邪韩国，渡对马、一大国、末卢，东南陆行至伊都、奴、不弥，水行至投马、邪马壹；",
  "自郡至女王国万二千余里。今地对照取通行比定：带方—凤山、狗邪韩国—金海、对马、一大国—壹岐、末卢—唐津、伊都—糸岛、奴—博多、不弥—宇美；",
  "投马、邪马壹比定多歧，位置仅示九州说方位（畿内说见 9.6）；《倭人传》里程方位多与今地不合，路线为走向示意。",
];
const NOTE_Y = 928;
const VH = Math.ceil(NOTE_Y + (NOTES.length - 1) * 18 + 26);

let svg = `<svg viewBox="0 0 1040 ${VH}" role="img" aria-label="西域三道与倭路线图：上图玉门关西出南道中道新道及北新道，下图带方郡渡海至邪马壹，底图与图 7 同源">
  <defs>
    <marker id="xw-gold" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--gold, #A87A45)"/>
    </marker>
    <marker id="xw-blue" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--fig-blue, #3F5F7D)"/>
    </marker>
    <marker id="xw-green" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--jade, #4F7C6A)"/>
    </marker>
    <marker id="xw-red" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--cinnabar, #B4453A)"/>
    </marker>
    <marker id="xw-gray" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto-start-reverse">
      <path d="M0 0 L10 5 L0 10 z" fill="var(--map-border, #8C8474)"/>
    </marker>
    <clipPath id="xw-clipA"><rect x="${PA.fx}" y="${PA.fy}" width="${PA.fw}" height="${PA.fh}" rx="10"/></clipPath>
    <clipPath id="xw-clipB"><rect x="${PB.fx}" y="${PB.fy}" width="${PB.fw}" height="${PB.fh}" rx="10"/></clipPath>
    <path id="xw-landA" d="${BA.ringD}"/>
    <path id="xw-landB" d="${BB.ringD}"/>
    <clipPath id="xw-landClipA"><use href="#xw-landA"/></clipPath>
    <clipPath id="xw-landClipB"><use href="#xw-landB"/></clipPath>
    <style>
      .seabg { fill: var(--map-sea, #F4F6F6); }
      .land { fill: var(--map-land, #F6F4EE); }
      .coast { fill: none; stroke: var(--map-coast, #A9B1AD); stroke-width: .85; stroke-linejoin: round; }
      .lake { fill: var(--map-lake, #DCE9EF); stroke: var(--map-coast, #A9B1AD); stroke-width: .6; stroke-opacity: .7; }
      .river { fill: none; stroke: var(--fig-water, #42708C); stroke-width: 1.7; opacity: .42; stroke-linecap: round; stroke-linejoin: round; }
      .river2 { fill: none; stroke: var(--fig-water, #42708C); stroke-width: 1.0; opacity: .30; stroke-linecap: round; stroke-linejoin: round; }
      .mframe { fill: none; stroke: var(--line-strong); stroke-width: 1.4; }
      .route-gray { fill: none; stroke: var(--map-border, #8C8474); stroke-width: 2.2; stroke-dasharray: 4 4; stroke-linecap: round; opacity: .95; }
      .b-title { font-family: var(--display); font-size: 23px; fill: var(--ink); letter-spacing: .08em;
                 paint-order: stroke; stroke: var(--map-land, #F6F4EE); stroke-width: 4px; stroke-linejoin: round; }
      .b-sub { font-family: var(--sans); font-size: 13px; fill: var(--ink-faint); letter-spacing: .04em;
               paint-order: stroke; stroke: var(--map-land, #F6F4EE); stroke-width: 3.4px; stroke-linejoin: round; }
      .b-note { font-family: var(--sans); font-size: 12px; fill: var(--ink-faint); }
      .b-legend-title { font-family: var(--sans); font-size: 12px; fill: var(--cinnabar-text); letter-spacing: .18em; }
      .b-legend { font-family: var(--sans); font-size: 12.5px; fill: var(--ink-soft); }
      .scale-text { font-family: var(--sans); font-size: 12px; fill: var(--ink-faint);
                    paint-order: stroke; stroke: var(--map-land, #F6F4EE); stroke-width: 2.6px; stroke-linejoin: round; }
      .panel-title { font-family: var(--display); font-size: 18px; fill: var(--ink); letter-spacing: .08em;
                     paint-order: stroke; stroke: var(--map-land, #F6F4EE); stroke-width: 3.6px; stroke-linejoin: round; }
      .panel-sub { font-family: var(--sans); font-size: 12.5px; fill: var(--ink-faint); letter-spacing: .02em;
                   paint-order: stroke; stroke: var(--map-land, #F6F4EE); stroke-width: 3px; stroke-linejoin: round; }
      .p-label { font-family: var(--serif); font-size: 14px; fill: var(--ink); letter-spacing: .02em;
                 paint-order: stroke; stroke: var(--map-land, #F6F4EE); stroke-width: 3.2px; stroke-linejoin: round; }
      .p-label.key { fill: var(--cinnabar-text); font-weight: 600; font-size: 14.5px; }
      .p-label.b { font-weight: 600; }
      .p-label.sm { font-size: 12.5px; fill: var(--ink-soft); }
      .p-sub { font-family: var(--sans); font-size: 12px; fill: var(--ink-faint);
               paint-order: stroke; stroke: var(--map-land, #F6F4EE); stroke-width: 2.6px; stroke-linejoin: round; }
      .mtn-lab { font-family: var(--serif); font-size: 13px; fill: var(--ink-soft); letter-spacing: .3em; opacity: .85;
                 paint-order: stroke; stroke: var(--map-land, #F6F4EE); stroke-width: 2.8px; stroke-linejoin: round; }
      .ann { font-family: var(--sans); font-size: 12px; fill: var(--ink-faint); letter-spacing: .02em;
             paint-order: stroke; stroke: var(--map-land, #F6F4EE); stroke-width: 2.6px; stroke-linejoin: round; }
      .sea-lab { font-family: var(--display); font-size: 13px; fill: var(--fig-water, #42708C); letter-spacing: .3em; opacity: .7; }
      .sea-lab.sm { font-size: 12px; letter-spacing: .16em; opacity: .8; }
      .pin-ring { fill: var(--map-land, #F6F4EE); stroke: var(--cinnabar); stroke-width: 2; }
      .t-title { font-family: var(--display); font-size: 15.5px; fill: var(--ink); letter-spacing: .06em; }
      .t-h { font-family: var(--sans); font-size: 12px; fill: var(--cinnabar-text); letter-spacing: .12em; }
      .t-name { font-family: var(--display); font-size: 13.5px; fill: var(--ink); letter-spacing: .04em; }
      .t-trip { font-family: var(--sans); font-size: 12px; fill: var(--ink-soft); }
      .t-num { font-family: var(--sans); font-size: 12px; fill: var(--ink-faint); }
      .t-rule { stroke: var(--line-strong); stroke-width: 1; opacity: .35; }
    </style>
  </defs>

  <g class="bmap">
    <text x="40" y="50" class="b-title">西域三道与倭路线</text>
    <text x="40" y="72" class="b-sub">玉门关西出三道；带方渡海至邪马壹 · 底图与图 7 同源</text>

    <!-- 上幅：西域三道 -->
    <rect x="${PA.fx}" y="${PA.fy}" width="${PA.fw}" height="${PA.fh}" rx="10" class="seabg"/>
    <g clip-path="url(#xw-clipA)">
      <use href="#xw-landA" class="land"/>
      <g clip-path="url(#xw-landClipA)">
        <image class="terrain" x="${PA.fx}" y="${PA.fy}" width="${PA.fw}" height="${PA.fh}" preserveAspectRatio="none" href="data:image/jpeg;base64,${B64_A}"/>
      </g>
      <path class="coast" d="${BA.coastD}"/>
      <path class="lake" d="${BA.lakeD}"/>
      <path class="river2" d="${BA.river2D}"/>
      <path class="river" d="${BA.riverD}"/>

      <path class="route-gray" d="${routeA(BX, 0.18)}" marker-end="url(#xw-gray)"/>
      <path class="route-green route-dash" d="${routeA(NEW, 0.18)}" marker-end="url(#xw-green)"/>
      <path class="route-blue" d="${routeA(MID, 0.17)}" marker-end="url(#xw-blue)"/>
      <path class="route-gold" d="${routeA(SOUTH, 0.16)}" marker-end="url(#xw-gold)"/>

      <text x="44" y="118" class="panel-title">西域三道</text>
      <text x="44" y="138" class="panel-sub">据《魏略·西戎传》</text>
      <text x="752" y="214" text-anchor="middle" class="ann">车师</text>
      <text x="${R1(longX)}" y="${R1(longY)}" text-anchor="middle" class="ann">三陇沙 · 龙堆</text>
      <text x="${R1(conX)}" y="${R1(conY)}" text-anchor="middle" class="mtn-lab">葱岭</text>
      <text x="${R1(ansiX)}" y="${R1(ansiY)}" class="ann">自是以西：安息、条支、乌弋</text>

${dotsA}
      <g transform="translate(44 ${PA.fy + PA.fh - 30})">
        <line x1="0" y1="0" x2="${R1(barA)}" y2="0" stroke="var(--ink-soft)" stroke-width="1.4"/>
        <line x1="0" y1="-3" x2="0" y2="3" stroke="var(--ink-soft)" stroke-width="1.4"/>
        <line x1="${R1(barA)}" y1="-3" x2="${R1(barA)}" y2="3" stroke="var(--ink-soft)" stroke-width="1.4"/>
        <text x="0" y="15" class="scale-text">0</text>
        <text x="${R1(barA)}" y="15" text-anchor="middle" class="scale-text">500 km</text>
      </g>
    </g>
    <rect x="${PA.fx}" y="${PA.fy}" width="${PA.fw}" height="${PA.fh}" rx="10" class="mframe"/>

    <!-- 下幅：倭路线 -->
    <rect x="${PB.fx}" y="${PB.fy}" width="${PB.fw}" height="${PB.fh}" rx="10" class="seabg"/>
    <g clip-path="url(#xw-clipB)">
      <use href="#xw-landB" class="land"/>
      <g clip-path="url(#xw-landClipB)">
        <image class="terrain" x="${PB.fx}" y="${PB.fy}" width="${PB.fw}" height="${PB.fh}" preserveAspectRatio="none" href="data:image/jpeg;base64,${B64_B}"/>
      </g>
      <path class="coast" d="${BB.coastD}"/>
      <path class="lake" d="${BB.lakeD}"/>
      <path class="river2" d="${BB.river2D}"/>
      <path class="river" d="${BB.riverD}"/>

      <path class="route-red route-dash" d="${routeB(W2, 0.12)}"/>
      <path class="route-red" d="${routeB(W3, 0.16)}"/>
      <path class="route-red" d="${routeB(W1, 0.14)}" marker-end="url(#xw-red)"/>
      <path class="route-red" d="${routeB(W0, 0.14)}" marker-end="url(#xw-red)"/>

      <text x="40" y="490" class="panel-title">倭路线</text>
      <text x="40" y="510" class="panel-sub">据《倭人传》：自郡至女王国，万二千余里</text>
      <text x="${R1(korX)}" y="${R1(korY)}" class="ann">循海岸水行，历韩国</text>
      <text x="${R1(korX)}" y="${R1(korY + 16)}" class="ann">七千余里至狗邪韩国</text>
      <text x="${R1(hanhaiX)}" y="${R1(hanhaiY)}" text-anchor="end" class="sea-lab sm">瀚海</text>
      <text x="${R1(hwangX)}" y="${R1(hwangY)}" class="sea-lab">黄海</text>

${dotsB}
      <g transform="translate(40 ${PB.fy + PB.fh - 32})">
        <line x1="0" y1="0" x2="${R1(barB)}" y2="0" stroke="var(--ink-soft)" stroke-width="1.4"/>
        <line x1="0" y1="-3" x2="0" y2="3" stroke="var(--ink-soft)" stroke-width="1.4"/>
        <line x1="${R1(barB)}" y1="-3" x2="${R1(barB)}" y2="3" stroke="var(--ink-soft)" stroke-width="1.4"/>
        <text x="0" y="15" class="scale-text">0</text>
        <text x="${R1(barB)}" y="15" text-anchor="middle" class="scale-text">200 km</text>
      </g>
    </g>
    <rect x="${PB.fx}" y="${PB.fy}" width="${PB.fw}" height="${PB.fh}" rx="10" class="mframe"/>

    <!-- 右下：倭路线逐站 -->
    <text x="${TX}" y="490" class="t-title">倭路线逐站</text>
    <text x="${TX}" y="510" class="panel-sub" style="stroke:none">带方郡起 · 户数道里据《倭人传》</text>
    <text x="${TX}" y="544" class="t-h">站</text>
    <text x="${TX + 106}" y="544" class="t-h">行程</text>
    <text x="1018" y="544" text-anchor="end" class="t-h">户数</text>
    <line x1="${TX}" y1="552" x2="1018" y2="552" class="t-rule"/>
${tableSvg}
    <line x1="${TX}" y1="${TY0 + TABLE.length * TSTEP - 14}" x2="1018" y2="${TY0 + TABLE.length * TSTEP - 14}" class="t-rule"/>
    <text x="${TX}" y="${TY0 + TABLE.length * TSTEP + 12}" class="t-num">带方郡：循海岸水行，历韩国，七千余里至狗邪韩国（左图红点）。</text>
    <text x="${TX}" y="${TY0 + TABLE.length * TSTEP + 30}" class="t-num">投马、邪马壹：空心圈为比定多歧，仅示方位；一大国一作「支」国。</text>

    <!-- 图例 -->
    <text x="40" y="902" class="b-legend-title">图例</text>
    <line x1="96" y1="898" x2="130" y2="898" class="route-gold" marker-end="url(#xw-gold)"/>
    <text x="138" y="902" class="b-legend">南道</text>
    <line x1="190" y1="898" x2="224" y2="898" class="route-blue" marker-end="url(#xw-blue)"/>
    <text x="232" y="902" class="b-legend">中道</text>
    <line x1="284" y1="898" x2="318" y2="898" class="route-green route-dash" marker-end="url(#xw-green)"/>
    <text x="326" y="902" class="b-legend">新道</text>
    <line x1="378" y1="898" x2="412" y2="898" class="route-gray" marker-end="url(#xw-gray)"/>
    <text x="420" y="902" class="b-legend">北新道</text>
    <line x1="490" y1="898" x2="524" y2="898" class="route-red" marker-end="url(#xw-red)"/>
    <text x="532" y="902" class="b-legend">水行</text>
    <line x1="584" y1="898" x2="618" y2="898" class="route-red route-dash" marker-end="url(#xw-red)"/>
    <text x="626" y="902" class="b-legend">陆行</text>
    <circle cx="688" cy="898" r="5" class="city-key"/>
    <text x="700" y="902" class="b-legend">要地</text>
    <circle cx="756" cy="898" r="4.4" class="pin-ring"/>
    <text x="768" y="902" class="b-legend">比定多歧 · 位置示意</text>
    <circle cx="906" cy="898" r="4" class="city"/>
    <text x="918" y="902" class="b-legend">城国</text>

${NOTES.map((t, i) => `    <text x="40" y="${NOTE_Y + i * 18}" class="b-note">${t}</text>`).join("\n")}
  </g>
</svg>
`;
fs.writeFileSync(OUT, svg);
console.log(`viewBox 0 0 1040 ${VH}; 字节 ${(fs.statSync(OUT).size / 1024).toFixed(1)} KB`);
console.log("K_A", PA.K.toFixed(3), "K_B", PB.K.toFixed(3), "barA", R1(barA), "barB", R1(barB), "kpuA", kpuA.toFixed(2), "kpuB", kpuB.toFixed(2));
console.log("baseA land", BA.ringD.length, "coast", BA.coastD.length, "lake", BA.lakeD.length, "riv", BA.riverD.length, BA.river2D.length);
console.log("baseB land", BB.ringD.length, "coast", BB.coastD.length, "lake", BB.lakeD.length, "riv", BB.riverD.length, BB.river2D.length);
for (const d of A_DOTS) { const [x, y] = PA.C(d.ll[0], d.ll[1]); console.log("A", d.t.padEnd(10), R1(x).padStart(7), R1(y).padStart(7)); }
for (const d of B_DOTS) { const [x, y] = PB.C(d.ll[0], d.ll[1]); console.log("B", d.t.padEnd(10), R1(x).padStart(7), R1(y).padStart(7)); }

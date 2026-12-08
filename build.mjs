import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, "src");
const DIST = path.join(ROOT, "dist");
const DATA = path.join(SRC, "data");
const CONTENT = path.join(SRC, "content");
const ASSETS = path.join(SRC, "assets");

fs.mkdirSync(DIST, { recursive: true });

const read = (p) => fs.readFileSync(p, "utf8");
const readJSON = (p) => JSON.parse(read(p));

/* ================= 读取数据 ================= */
const outline = readJSON(path.join(DATA, "outline.json"));
const entryFiles = fs.readdirSync(DATA).filter((f) => f.endsWith(".json") && f !== "outline.json" && f !== "core-roster.json");
const rosterPath = path.join(DATA, "core-roster.json");
const roster = fs.existsSync(rosterPath) ? readJSON(rosterPath) : null;
let entries = [];
for (const f of entryFiles) entries = entries.concat(readJSON(path.join(DATA, f)));

/* README 版本注入（幂等：无占位后按当前版本行替换） */
const readmePath = path.join(ROOT, "README.md");
if (fs.existsSync(readmePath)) {
  const versionLine = `当前版本：${outline.version}（以 outline.json 为准）`;
  const before = read(readmePath);
  const after = before.includes("<!--VERSION-->")
    ? before.replace("<!--VERSION-->", `${outline.version}（以 outline.json 为准）`)
    : before.replace(/^当前版本：.*$/m, versionLine);
  if (after !== before) fs.writeFileSync(readmePath, after, "utf8");
}

/* ================= 校验 ================= */
const errors = [];
const warns = [];
const byId = new Map();
for (const e of entries) {
  if (!e.id) { errors.push("条目缺少 id：" + JSON.stringify(e).slice(0, 60)); continue; }
  if (byId.has(e.id)) errors.push("重复条目 id：" + e.id);
  byId.set(e.id, e);
}

const sections = new Map();
const volumes = new Map();
for (const v of outline.volumes) {
  volumes.set(v.id, v);
  for (const s of v.sections) {
    if (sections.has(s.id)) errors.push("重复章节 id：" + s.id);
    sections.set(s.id, { ...s, volume: v });
  }
}

for (const e of entries) {
  if (!volumes.has(e.volume)) errors.push(`条目 ${e.id} 指向不存在的卷 ${e.volume}`);
  if (!sections.has(e.section)) errors.push(`条目 ${e.id} 指向不存在的节 ${e.section}`);
  if (e.svg && !fs.existsSync(path.join(ASSETS, e.svg))) errors.push(`条目 ${e.id} 缺少图文件 ${e.svg}`);
  if (e.related) for (const r of e.related) if (!byId.has(r)) errors.push(`条目 ${e.id} 的相关条目 ${r} 不存在`);
}

const aliasMap = new Map();
for (const e of entries) {
  const names = [e.title, ...(e.aliases || [])];
  for (const n of names) {
    if (!n) continue;
    if (aliasMap.has(n) && aliasMap.get(n) !== e.id) warns.push(`别名冲突：「${n}」同时属于 ${aliasMap.get(n)} 与 ${e.id}`);
    else aliasMap.set(n, e.id);
  }
}

for (const v of outline.volumes) {
  for (const s of v.sections) {
    if (s.kind === "prose" && s.file && !fs.existsSync(path.join(CONTENT, s.file))) {
      errors.push(`章节 ${s.id} 缺少正文文件 ${s.file}`);
    }
    if (s.kind === "figure" && s.svg && !fs.existsSync(path.join(ASSETS, s.svg))) {
      errors.push(`章节 ${s.id} 缺少图文件 ${s.svg}`);
    }
    if (s.kind === "figure" && s.svg2 && !fs.existsSync(path.join(ASSETS, s.svg2))) {
      errors.push(`章节 ${s.id} 缺少图文件 ${s.svg2}`);
    }
    if (s.kind === "prose" && s.svg && !fs.existsSync(path.join(ASSETS, s.svg))) {
      errors.push(`章节 ${s.id} 缺少图文件 ${s.svg}`);
    }
    if (s.kind === "prose" && s.svg2 && !fs.existsSync(path.join(ASSETS, s.svg2))) {
      errors.push(`章节 ${s.id} 缺少图文件 ${s.svg2}`);
    }
    if (s.after && !fs.existsSync(path.join(CONTENT, s.after))) {
      errors.push(`章节 ${s.id} 缺少附表文件 ${s.after}`);
    }
    if (s.after2 && !fs.existsSync(path.join(CONTENT, s.after2))) {
      errors.push(`章节 ${s.id} 缺少附表文件 ${s.after2}`);
    }
  }
}

/* ---- 排序与引用校验 ---- */
const orderSeen = new Map();
for (const e of entries) {
  if (typeof e.order !== "number") errors.push(`条目 ${e.id} 缺少数字 order`);
  const k = e.section + "#" + e.order;
  if (orderSeen.has(k)) errors.push(`同节 order 重复：${e.section} #${e.order}（${orderSeen.get(k)} 与 ${e.id}）`);
  else orderSeen.set(k, e.id);
}

const secNums = new Set();
const anchorIds = new Set();
for (const v of outline.volumes) {
  anchorIds.add(v.id);
  for (const s of v.sections) { secNums.add(s.num); anchorIds.add(s.id); }
}
for (const e of entries) anchorIds.add(e.id);
for (const v of outline.volumes) for (const s of v.sections) {
  if (s.figNo) anchorIds.add(`fig-${s.figNo}`);
  if (s.figNo2) anchorIds.add(`fig-${s.figNo2}`);
}
for (const e of entries) if (e.figNo) anchorIds.add(`fig-${e.figNo}`);
const chronoYears = new Set();
for (const e of entries) {
  if (!e.section || !e.section.startsWith("s12")) continue;
  const m = /^(\d{3,4})年/.exec(e.title || "");
  if (m) chronoYears.add(m[1]);
}

const contentFiles = fs.readdirSync(CONTENT).filter((f) => f.endsWith(".md"));
for (const f of contentFiles) {
  const t = read(path.join(CONTENT, f));
  for (const re of [/\{#([\w-]+)\}/g, /id="([\w-]+)"/g]) {
    let m;
    while ((m = re.exec(t))) anchorIds.add(m[1]);
  }
}

const refRe = /见\s*(?:附卷\s*)?(\d+\.\d+|[A-D]\.\d+)(?:\s*[—\-–~]\s*(\d+\.\d+|[A-D]\.\d+))?/g;
const yearRe = /年表\s*(\d{3,4})\s*年条/g;
const hrefRe = /\]\(#([\w-]+)\)/g;
const wikiRe = /\[\[([\w-]+)\|/g;
function scanRefs(txt, where) {
  let m;
  refRe.lastIndex = 0;
  while ((m = refRe.exec(txt))) {
    for (const n of [m[1], m[2]].filter(Boolean)) {
      if (!secNums.has(n)) errors.push(`${where} 引用不存在的节 ${n}`);
    }
  }
  yearRe.lastIndex = 0;
  while ((m = yearRe.exec(txt))) {
    if (!chronoYears.has(m[1])) errors.push(`${where} 引用不存在的年表年份 ${m[1]}`);
  }
  wikiRe.lastIndex = 0;
  while ((m = wikiRe.exec(txt))) {
    if (!anchorIds.has(m[1])) errors.push(`${where} 内链 [[${m[1]}]] 不存在`);
  }
}
for (const f of contentFiles) {
  const t = read(path.join(CONTENT, f));
  scanRefs(t, "content/" + f);
  let m;
  hrefRe.lastIndex = 0;
  while ((m = hrefRe.exec(t))) {
    if (!anchorIds.has(m[1])) errors.push(`content/${f} 锚点 #${m[1]} 不存在`);
  }
}
scanRefs(read(path.join(DATA, "outline.json")), "data/outline.json");
for (const f of entryFiles) scanRefs(read(path.join(DATA, f)), "data/" + f);

/* ================= Markdown ================= */
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function primaryBook(source) {
  const m = String(source || "").match(/《([^》]+)》/);
  return m ? m[1].split("·")[0].trim() : "";
}
const historyBooks = new Set(["三国志", "后汉书", "晋书"]);

function inline(s) {
  let t = esc(s);
  t = t.replace(/\[\[([\w-]+)\|([^\]]+)\]\]/g, (m, id, label) => `<a class="xref" href="#${id}">${label}</a>`);
  t = t.replace(/\[([^\]]+)\]\(#([\w-]+)\)/g, (m, label, id) => `<a href="#${id}">${label}</a>`);
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/`([^`]+)`/g, "<code>$1</code>");
  t = t.replace(/\{\{(演|名虚)\}\}/g, (m, label) => `<span class="tag ${label === "演" ? "tag-yan" : "tag-ming"}">${label}</span>`);
  return t;
}

function withRosterIds(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let inB = false;
  let n = 0;
  return lines.map((line) => {
    const t = line.trim();
    if (/^### 6\.6b/.test(t)) { inB = true; return line; }
    if (inB && /^### /.test(t)) { inB = false; return line; }
    if (!inB || !/^\|/.test(t)) return line;
    const first = t.replace(/^\||\|$/g, "").split("|")[0].trim();
    if (first === "姓名" || /^[\s:—-]+$/.test(first)) return line;
    n++;
    return line.replace(/^(\|\s*[^|]+?)\s*\|/, `$1 {#r66b-${String(n).padStart(3, "0")}} |`);
  }).join("\n");
}

function rosterB() {
  const p = path.join(CONTENT, "t66-roster.md");
  if (!fs.existsSync(p)) return [];
  const lines = read(p).replace(/\r\n/g, "\n").split("\n");
  let inB = false;
  const rows = [];
  for (const line of lines) {
    const t = line.trim();
    if (/^### 6\.6b/.test(t)) { inB = true; continue; }
    if (inB && /^### /.test(t)) break;
    if (!inB || !/^\|/.test(t)) continue;
    const cs = t.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    if (cs[0] === "姓名" || /^[\s:—-]+$/.test(cs[0])) continue;
    rows.push(cs);
  }
  return rows;
}

function mdToHtml(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;
  let list = null;
  let para = [];

  const flushPara = () => {
    if (para.length) { out.push("<p>" + inline(para.join("")) + "</p>"); para = []; }
  };
  const closeList = () => {
    if (list) { out.push(list === "ul" ? "</ul>" : "</ol>"); list = null; }
  };

  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();

    if (!t) { flushPara(); closeList(); i++; continue; }

    const h = t.match(/^(#{2,4})\s+(.*)$/);
    if (h) {
      flushPara(); closeList();
      const level = h[1].length + 2; // ## -> h4
      let text = h[2], id = "";
      const anchor = text.match(/\s*\{#([\w-]+)\}\s*$/);
      if (anchor) { id = anchor[1]; text = text.slice(0, anchor.index); }
      out.push(`<h${level}${id ? ` id="${id}"` : ""}>${inline(text)}</h${level}>`);
      i++; continue;
    }

    if (t.startsWith("<")) { flushPara(); closeList(); out.push(line); i++; continue; }

    if (/^>\s?/.test(t)) {
      flushPara(); closeList();
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) { buf.push(lines[i].trim().replace(/^>\s?/, "")); i++; }
      out.push("<blockquote>" + inline(buf.join(" ")) + "</blockquote>");
      continue;
    }

    if (/^\|/.test(t)) {
      flushPara(); closeList();
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i].trim())) { rows.push(lines[i].trim()); i++; }
      const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const rowId = (cs) => {
        const m = cs[0].match(/\s*\{#([\w-]+)\}\s*$/);
        if (!m) return "";
        cs[0] = cs[0].slice(0, m.index);
        return m[1];
      };
      const head = cells(rows[0]);
      const body = rows.slice(rows[1] && /^\|[\s:\-|]+\|$/.test(rows[1]) ? 2 : 1);
      out.push('<div class="table-wrap"><table><thead><tr>' + head.map((c) => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>" +
        body.map((r) => {
          const cs = cells(r);
          const rid = rowId(cs);
          return `<tr${rid ? ` id="${rid}"` : ""}>` + cs.map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>";
        }).join("") +
        "</tbody></table></div>");
      continue;
    }

    const ul = t.match(/^[-*]\s+(.*)$/);
    if (ul) {
      flushPara();
      if (list !== "ul") { closeList(); out.push("<ul>"); list = "ul"; }
      out.push("<li>" + inline(ul[1]) + "</li>");
      i++; continue;
    }

    const ol = t.match(/^\d+\.\s+(.*)$/);
    if (ol) {
      flushPara();
      if (list !== "ol") { closeList(); out.push("<ol>"); list = "ol"; }
      out.push("<li>" + inline(ol[1]) + "</li>");
      i++; continue;
    }

    closeList();
    para.push(t.replace(/\s{2,}/g, ""));
    i++;
  }
  flushPara(); closeList();
  return out.join("\n");
}

function stripMd(md) {
  return md
    .replace(/<[^>]+>/g, " ")
    .replace(/\[\[([\w-]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\{\{(演|名虚)\}\}/g, "$1")
    .replace(/[#>*`|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/* ================= 渲染 ================= */
const entriesBySection = new Map();
for (const e of entries) {
  if (!entriesBySection.has(e.section)) entriesBySection.set(e.section, []);
  entriesBySection.get(e.section).push(e);
}
for (const arr of entriesBySection.values()) arr.sort((a, b) => (a.order || 0) - (b.order || 0));

const typeLabel = { office: "官制", place: "地名", person: "人物", event: "事件", card: "速查" };

function figAttr(no) { return no ? ` id="fig-${no}" data-fig="${no}"` : ""; }
function figNoTag(no) { return no ? `<span class="fig-no">图 ${no}</span> ` : ""; }
// 内联 SVG 的 <style> 是全局作用域，同名 class 会跨图互相覆盖；统一加 figure 作用域前缀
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
function renderFig(svg, no, caption, disclaim, cls) {
  return `<figure class="fig${cls ? " " + cls : ""}"${figAttr(no)}><div class="canvas">${scopeSvg(read(path.join(ASSETS, svg)), no)}</div>` +
    `<figcaption>${figNoTag(no)}${inline(caption || "")}${disclaim ? ` <span class="disclaim">${inline(disclaim)}</span>` : ""}</figcaption></figure>`;
}

function renderEntry(e) {
  const parts = [];
  parts.push(`<article class="entry" id="${e.id}" data-type="${e.type}" data-depth="${e.depth || "详"}">`);
  parts.push('<header class="entry-head">');
  parts.push(`<h4>${esc(e.titleFull || e.title)}</h4>`);
  parts.push(`<span class="kind">${esc((typeLabel[e.type] || "条目") + (e.kind ? " · " + e.kind : ""))}</span>`);
  if (e.type === "person") {
    const book = primaryBook(e.source);
    if (book) {
      const isHistory = historyBooks.has(book);
      const tip = isHistory ? "史源：条目首书，非唯一出处" : "史源：非正史文献，见出处";
      parts.push(`<span class="srcbook${isHistory ? "" : " alt"}" title="${tip}">《${esc(book)}》</span>`);
    }
  }
  if (e.aliases && e.aliases.length) parts.push(`<span class="alias">别名：${esc(e.aliases.join("、"))}</span>`);
  parts.push("</header>");
  if (e.lede) parts.push(`<p class="lede">${inline(e.lede)}</p>`);
  if (e.svg) parts.push(renderFig(e.svg, e.figNo, e.caption, "", "entry-fig"));
  if (e.points && e.points.length) {
    parts.push('<ul class="points">' + e.points.map((p) => `<li>${inline(p)}</li>`).join("") + "</ul>");
  }
  if (e.yanyi) parts.push(`<div class="caveat yanyi"><b>演</b>：${inline(e.yanyi)}</div>`);
  if (e.caveats) {
    for (const c of e.caveats) parts.push(`<div class="caveat"><b>⚠ ${esc(c.label || "注")}</b>：${inline(c.text)}</div>`);
  }
  if (e.quote && e.quote.text) {
    parts.push('<details class="orig"><summary>原文</summary>' +
      `<blockquote>${inline(e.quote.text)}</blockquote><cite>——${esc(e.quote.cite || "")}</cite></details>`);
  }
  if (e.source) parts.push(`<div class="src"><b>出处</b> ${esc(e.source)}</div>`);
  if (e.related && e.related.length) {
    parts.push(`<div class="src"><b>相关</b> ${e.related.map((r) => {
      const t = byId.get(r);
      return t ? `<a href="#${r}">${esc(t.title)}</a>` : esc(r);
    }).join("、")}</div>`);
  }
  parts.push("</article>");
  return parts.join("\n");
}

function renderRoster(r) {
  const total = r.groups.reduce((n, g) => n + g.people.length, 0);
  const rows = [];
  for (const g of r.groups) {
    rows.push(`<tr class="grp"><th colspan="3">${esc(g.camp)} · ${g.people.length} 人</th></tr>`);
    for (const p of g.people) {
      rows.push(`<tr><td>${esc(p[0])}</td><td>${esc(p[1] || "—")}</td><td>${esc(p[2] || "")}</td></tr>`);
    }
  }
  return `<details class="roster"><summary>核心名单 · ${total} 人（点开）</summary>` +
    `<table><thead><tr><th>姓名</th><th>字</th><th>备注</th></tr></thead><tbody>${rows.join("")}</tbody></table>` +
    `</details>`;
}

function renderEntryList(list) {
  const out = [];
  let lastGroup = null;
  for (const e of list) {
    if (e.group && e.group !== lastGroup) {
      out.push(`<h4 class="group-title">${esc(e.group)}</h4>`);
      lastGroup = e.group;
    }
    out.push(renderEntry(e));
  }
  return out.join("\n");
}

function renderSection(s) {
  const list = entriesBySection.get(s.id) || [];
  const out = [];
  out.push(`<section class="sec" id="${s.id}">`);
  out.push(`<h3><span class="sid">${esc(s.num || "")}</span>${esc(s.title)}</h3>`);

  if (s.kind === "prose") {
    let fig = "";
    if (s.svg) fig = renderFig(s.svg, s.figNo, s.caption, s.disclaim);
    if (fig && s.figPlace !== "after") out.push(fig);
    if (s.file) {
      let md = read(path.join(CONTENT, s.file));
      if (s.id === "s06-6") md = withRosterIds(md);
      out.push(mdToHtml(md));
    } else out.push(`<div class="pending"><b>待填</b> ${inline(s.brief || "")}</div>`);
    if (fig && s.figPlace === "after") out.push(fig);
    if (s.svg2) out.push(renderFig(s.svg2, s.figNo2, s.caption2, s.disclaim2));
    if (s.after) { const ap = path.join(CONTENT, s.after); if (fs.existsSync(ap)) out.push(mdToHtml(read(ap))); }
    if (s.after2) { const ap = path.join(CONTENT, s.after2); if (fs.existsSync(ap)) out.push(mdToHtml(read(ap))); }
    if (list.length) out.push(renderEntryList(list));
  } else if (s.kind === "figure") {
    const svg = scopeSvg(read(path.join(ASSETS, s.svg)), s.figNo);
    out.push(`<figure class="fig"${figAttr(s.figNo)}>`);
    if (s.toggle) out.push(`<div class="fig-tools"><button class="fig-toggle" data-layer="${s.toggle}" aria-pressed="false">今省</button></div>`);
    out.push(`<div class="canvas">${svg}</div>`);
    out.push(`<figcaption>${figNoTag(s.figNo)}${inline(s.caption || "")}${s.disclaim ? ` <span class="disclaim">${inline(s.disclaim)}</span>` : ""}</figcaption>`);
    out.push("</figure>");
    const fig2 = s.svg2 ? renderFig(s.svg2, s.figNo2, s.caption2, s.disclaim2) : "";
    if (fig2 && s.svg2Place !== "after") out.push(fig2);
    if (s.brief) out.push(`<p class="vol-intro">${inline(s.brief)}</p>`);
    if (s.file && fs.existsSync(path.join(CONTENT, s.file))) out.push(mdToHtml(read(path.join(CONTENT, s.file))));
    if (fig2 && s.svg2Place === "after") out.push(fig2);
    if (s.after) { const ap = path.join(CONTENT, s.after); if (fs.existsSync(ap)) out.push(mdToHtml(read(ap))); }
    if (s.after2) { const ap = path.join(CONTENT, s.after2); if (fs.existsSync(ap)) out.push(mdToHtml(read(ap))); }
  } else if (s.kind === "figure-pending") {
    out.push('<figure class="fig"><div class="canvas pending-canvas"><span>图 · 待绘</span><p>' + inline(s.caption || "") + "</p></div></figure>");
    if (s.brief) out.push(`<p class="vol-intro">${inline(s.brief)}</p>`);
  } else if (s.kind === "entries") {
    if (s.svg) out.push(renderFig(s.svg, s.figNo, s.caption, s.disclaim));
    if (s.brief && (list.length || s.file)) out.push(`<p class="vol-intro">${inline(s.brief)}</p>`);
    if (s.file && fs.existsSync(path.join(CONTENT, s.file))) out.push(mdToHtml(read(path.join(CONTENT, s.file))));
    out.push(renderEntryList(list));
    if (s.after) {
      const ap = path.join(CONTENT, s.after);
      if (fs.existsSync(ap)) out.push(mdToHtml(read(ap)));
    }
    if (s.after2) {
      const ap = path.join(CONTENT, s.after2);
      if (fs.existsSync(ap)) out.push(mdToHtml(read(ap)));
    }
    if (s.roster && roster) out.push(renderRoster(roster));
    if (s.planned) {
      out.push(`<div class="pending"><b>扩容位 · ${esc(s.planned)}</b> ${inline(s.brief || "")}</div>`);
    } else if (!list.length) {
      out.push(`<div class="pending"><b>待填</b> ${inline(s.brief || "")}</div>`);
    }
  }
  out.push("</section>");
  return out.join("\n");
}

function renderVolume(v) {
  const out = [];
  out.push(`<div class="vol" id="${v.id}" data-depth="${v.depth}">`);
  out.push(`<header class="vol-head"><span class="num">${esc(v.label)}</span><h2>${esc(v.title)}</h2><span class="depth-tag depth-${v.depth}">${v.depth}写</span></header>`);
  if (v.intro) out.push(`<p class="vol-intro">${inline(v.intro)}</p>`);
  let lastVolGroup = null;
  for (const s of v.sections) {
    if (s.group && s.group !== lastVolGroup) {
      out.push(`<h3 class="vol-group">${esc(s.group)}</h3>`);
      lastVolGroup = s.group;
    }
    out.push(renderSection(s));
  }
  out.push("</div>");
  return out.join("\n");
}

function renderSidebar() {
  const out = ['<div class="filters">'];
  for (const f of ["全部", "详", "中", "略"]) {
    out.push(`<button class="chip${f === "全部" ? " on" : ""}" data-depth="${f}" aria-pressed="${f === "全部" ? "true" : "false"}">${f}</button>`);
  }
  out.push("</div>");
  out.push('<div class="side-title">全书目录</div>');
  for (const v of outline.volumes) {
    out.push(`<div class="nav-vol" data-depth="${v.depth}">`);
    out.push(`<button class="nav-toggle" type="button" aria-expanded="true" aria-label="折叠${esc(v.label)}">▾</button>`);
    out.push(`<a href="#${v.id}"><span class="num">${esc(v.label)}</span>${esc(v.title)}</a>`);
    out.push('<div class="nav-sec">');
    for (const s of v.sections) {
      const n = (entriesBySection.get(s.id) || []).length;
      out.push(`<a href="#${s.id}">${esc(s.num)} ${esc(s.title)}${n ? `<span class="cnt" title="已填条目">${n}</span>` : ""}</a>`);
    }
    out.push("</div></div>");
  }
  return out.join("\n");
}

/* ================= 搜索索引 ================= */
const index = [];
for (const v of outline.volumes) {
  for (const s of v.sections) {
    let text = "";
    if (s.file && fs.existsSync(path.join(CONTENT, s.file))) text = stripMd(read(path.join(CONTENT, s.file))).slice(0, 12000);
    else text = stripMd(s.brief || "");
    if (s.after && fs.existsSync(path.join(CONTENT, s.after))) text += " " + stripMd(read(path.join(CONTENT, s.after))).slice(0, 12000);
    if (s.after2 && fs.existsSync(path.join(CONTENT, s.after2))) text += " " + stripMd(read(path.join(CONTENT, s.after2))).slice(0, 12000);
    index.push({
      id: s.id,
      t: `${s.num} ${s.title}`,
      a: "",
      v: `${v.label} ${v.title}`,
      s: "",
      k: "章节",
      d: text
    });
    for (const e of entriesBySection.get(s.id) || []) {
      index.push({
        id: e.id,
        t: e.titleFull || e.title,
        a: [e.title, ...(e.aliases || [])].join(" "),
        v: `${v.label} ${v.title}`,
        s: `${s.num} ${s.title}`,
        k: "条目",
        d: stripMd([e.lede || "", ...(e.points || []), e.yanyi || "", ...(e.caveats || []).map((c) => c.text), e.source || ""].join(" ")).slice(0, 2000)
      });
    }
    if (s.planned) {
      index.push({ id: s.id + "-plan", t: `${s.num} ${s.title}（待填）`, a: "", v: `${v.label} ${v.title}`, s: "", k: "条目占位", d: stripMd(s.brief || "") });
    }
    if (s.id === "s06-6") {
      rosterB().forEach((r, i) => {
        index.push({
          id: `r66b-${String(i + 1).padStart(3, "0")}`,
          t: r[0],
          a: r[1] === "—" ? "" : r[1],
          v: r[2] || "",
          s: `${s.num} ${s.title}`,
          k: "名录",
          d: [r[2], r[3], r[4], r[5]].filter((x) => x && x !== "—").join(" ")
        });
      });
    }
  }
}

/* ================= 字数统计 ================= */
const hanCount = (s) => (s.match(/[一-鿿]/g) || []).length;
let wordCount = 0;
for (const f of fs.readdirSync(CONTENT)) if (f.endsWith(".md")) wordCount += hanCount(read(path.join(CONTENT, f)));
for (const e of entries) wordCount += hanCount([e.titleFull || e.title, e.lede || "", ...(e.points || []), e.yanyi || "", ...(e.caveats || []).map((c) => c.text), (e.quote && e.quote.text) || "", e.source || ""].join(""));
const wordTag = `正文约 ${(wordCount / 10000).toFixed(1)} 万字`;

/* ================= 组装 ================= */
const css = read(path.join(ASSETS, "style.css"));
const js = read(path.join(ASSETS, "app.js"));
const body = outline.volumes.map(renderVolume).join("\n");
const searchJSON = JSON.stringify(index).replace(/</g, "\\u003c");
const now = new Date();
const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

const html = `<!doctype html>
<html lang="zh-CN" data-theme="light" data-density="cozy" data-filter="全部">
<head>
<meta charset="utf-8">
<script>try{var t=localStorage.getItem("sg.theme"),d=localStorage.getItem("sg.density");if(t)document.documentElement.setAttribute("data-theme",t);if(d)document.documentElement.setAttribute("data-density",d)}catch(e){}</script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(outline.title)} · ${esc(outline.subtitle)}</title>
<meta name="description" content="汉末三国至西晋统一（146—280）的制度、地理、人物与大事手册：条目化、可搜索、标出处。">
<style>
${css}
</style>
</head>
<body>
<header class="topbar">
  <button class="tbtn menu-btn" id="btn-menu" aria-label="目录" aria-expanded="false">目</button>
  <div class="brand"><span class="brand-seal">三</span><b>${esc(outline.title)}</b><span>${esc(outline.version)}</span></div>
  <div class="spacer"></div>
  <div class="search-wrap">
    <input id="q" type="search" aria-label="全书搜索" placeholder="搜官职、地名、人物、表字　按 / 聚焦" autocomplete="off" spellcheck="false">
    <div class="search-pop" id="results"></div>
  </div>
  <div class="tools">
    <button class="tbtn" id="btn-dense" aria-pressed="false" title="切换密度">密</button>
    <button class="tbtn" id="btn-theme" aria-pressed="false" title="切换明暗">夜</button>
  </div>
</header>
<div id="scrim"></div>

<div class="layout">
  <nav class="sidebar" aria-label="全书目录">
${renderSidebar()}
  </nav>
  <main>
    <div class="wrap">
      <section class="hero">
        <div class="kicker">汉末三国 · 146—280</div>
        <h1>${esc(outline.title)}</h1>
        <p class="sub">制度、地理、人物、大事，按“查得到、串得起、可核查”编排的读史与写作底本。</p>
        <div class="meta">
          <span class="tag">${esc(outline.version)}</span>
          <span class="tag">12 板块 · 11 卷正编 + 附卷</span>
          <span class="tag">${wordTag}</span>
          <span class="tag">单文件 · 离线可用</span>
        </div>
        <p class="samples">样章：<a href="#o-cishi">刺史 → 州牧</a> · <a href="#p-xuchang">许昌</a> · <a href="#n-xunyu">荀彧</a></p>
      </section>
${body}
      <footer class="page">
        <p>${esc(outline.title)} · ${esc(outline.version)} · 生成于 ${stamp}</p>
        <p>源文件见本目录 src，运行 node build.mjs 重新生成。史实核查：关键处核原文，一般叙述标通行说法，存疑并列异说。</p>
        <p><a href="https://github.com/LPANGFEI/late-han-three-kingdoms-handbook" target="_blank" rel="noopener">GitHub 仓库 · 源码与更新</a></p>
      </footer>
    </div>
  </main>
</div>

<button class="totop" id="totop" aria-label="回到顶部">顶</button>
<script id="search-data" type="application/json">${searchJSON}</script>
<script>
${js}
</script>
</body>
</html>
`;

const htmlPath = path.join(DIST, "汉末三国手册.html");
fs.writeFileSync(htmlPath, html, "utf8");
fs.copyFileSync(htmlPath, path.join(DIST, "index.html"));

/* ================= Markdown 导出 ================= */
const EXPORT = path.join(ROOT, "export");
fs.mkdirSync(EXPORT, { recursive: true });

function mdPlain(s) {
  return String(s == null ? "" : s)
    .replace(/\[\[([\w-]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[([^\]]+)\]\(#[\w-]+\)/g, "$1")
    .replace(/\{\{(演|名虚)\}\}/g, "「$1」")
    .replace(/<b>([^<]*)<\/b>/g, "**$1**")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/?(span|div|p)[^>]*>/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function contentToMd(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  for (const raw of lines) {
    const t = raw.trim();
    if (!t) { out.push(""); continue; }

    const h = t.match(/^(#{2,4})\s+(.*)$/);
    if (h) {
      const text = h[2].replace(/\s*\{#[\w-]+\}\s*$/, "");
      out.push("#".repeat(h[1].length + 2) + " " + mdPlain(text));
      continue;
    }
    if (/^<p class="scroll-hint"/.test(t)) continue;

    const rh = t.match(/^<h4[^>]*>(.*?)<\/h4>$/);
    if (rh) { out.push("#### " + mdPlain(rh[1])); continue; }

    const tl = t.match(/^<div class="tl-node[^"]*"><span class="y">([^<]+)<\/span><span class="t">([^<]+)<\/span><\/div>$/);
    if (tl) { out.push(`- ${tl[1]} ${tl[2]}`); continue; }

    const det = t.match(/^<details[^>]*><summary>(.*?)<\/summary>$/);
    if (det) { out.push("", `**${mdPlain(det[1])}**`, ""); continue; }

    const cav = t.match(/^<div class="caveat yanyi"><b>([^<]*)<\/b>(.*?)<\/div>$/);
    if (cav) { out.push(`**${cav[1]}**${mdPlain(cav[2])}`); continue; }

    if (/^</.test(t)) {
      const pieces = [];
      const rest = t
        .replace(/<blockquote>(.*?)<\/blockquote>/g, (m, x) => { pieces.push("> " + mdPlain(x)); return ""; })
        .replace(/<cite>(.*?)<\/cite>/g, (m, x) => { pieces.push("> " + mdPlain(x)); return ""; })
        .replace(/<\/?(details|div|p|span)[^>]*>/gi, "")
        .trim();
      if (pieces.length) {
        out.push(...pieces);
        if (rest) out.push(mdPlain(rest));
      } else if (rest) {
        out.push(mdPlain(rest));
      }
      continue;
    }

    out.push(mdPlain(t));
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const contentFileToMd = (file) => {
  const p = path.join(CONTENT, file);
  return fs.existsSync(p) ? contentToMd(read(p)) : "";
};

const figToMd = (svg, caption, disclaim, no) => {
  const cap = [no ? `图 ${no}` : "", caption, disclaim].filter(Boolean).map(mdPlain).filter(Boolean).join(" · ");
  return `![${cap || svg}](../src/assets/${svg})` + (cap ? `\n\n*${cap}*` : "");
};

let exportedSections = 0;
let exportedEntries = 0;

function entryToMd(e) {
  const out = [`#### ${mdPlain(e.titleFull || e.title)}`];
  const meta = [
    typeLabel[e.type] || "条目",
    e.kind || "",
    e.type === "person" && primaryBook(e.source) ? "史源：《" + primaryBook(e.source) + "》" : "",
    e.aliases && e.aliases.length ? "别名：" + e.aliases.join("、") : ""
  ].filter(Boolean).join(" · ");
  out.push(`*${meta}*`);
  if (e.lede) out.push(mdPlain(e.lede));
  if (e.svg) out.push(figToMd(e.svg, e.caption || "", "", e.figNo));
  if (e.points && e.points.length) out.push(e.points.map((p) => "- " + mdPlain(p)).join("\n"));
  if (e.yanyi) out.push(`**演**：${mdPlain(e.yanyi)}`);
  if (e.caveats) for (const c of e.caveats) out.push(`**⚠ ${mdPlain(c.label || "注")}**：${mdPlain(c.text)}`);
  if (e.quote && e.quote.text) {
    const q = String(e.quote.text).split("\n").map((l) => "> " + mdPlain(l)).join("\n");
    out.push("**原文**\n\n" + q + (e.quote.cite ? `\n>\n> ——${mdPlain(e.quote.cite)}` : ""));
  }
  if (e.source) out.push(`**出处**：${mdPlain(e.source)}`);
  if (e.related && e.related.length) {
    out.push(`**相关**：${e.related.map((r) => { const t = byId.get(r); return t ? mdPlain(t.title) : r; }).join("、")}`);
  }
  return out.filter(Boolean).join("\n\n");
}

function entryListToMd(list) {
  const out = [];
  let lastGroup = null;
  for (const e of list) {
    if (e.group && e.group !== lastGroup) { out.push(`**${mdPlain(e.group)}**`); lastGroup = e.group; }
    out.push(entryToMd(e));
    exportedEntries++;
  }
  return out.join("\n\n");
}

function rosterToMd(r) {
  const total = r.groups.reduce((n, g) => n + g.people.length, 0);
  const cell = (v) => String(v == null ? "" : v).replace(/\|/g, "\\|").trim();
  const lines = [`#### 附：核心名单（${total} 人）`, "", "| 阵营 | 姓名 | 字 | 备注 |", "| --- | --- | --- | --- |"];
  for (const g of r.groups) for (const p of g.people) {
    lines.push(`| ${cell(g.camp)} | ${cell(p[0])} | ${cell(p[1] || "—")} | ${cell(p[2] || "")} |`);
  }
  return lines.join("\n");
}

function exportSection(s) {
  exportedSections++;
  const list = entriesBySection.get(s.id) || [];
  const out = [`### ${s.num ? s.num + " " : ""}${s.title}`];

  if (s.kind === "prose") {
    if (s.svg && s.figPlace !== "after") out.push(figToMd(s.svg, s.caption || "", s.disclaim || "", s.figNo));
    out.push(s.file ? contentFileToMd(s.file) : `*待填：${mdPlain(s.brief || "")}*`);
    if (s.svg && s.figPlace === "after") out.push(figToMd(s.svg, s.caption || "", s.disclaim || "", s.figNo));
    if (s.svg2) out.push(figToMd(s.svg2, s.caption2 || "", s.disclaim2 || "", s.figNo2));
    if (s.after) { const t = contentFileToMd(s.after); if (t) out.push(t); }
    if (s.after2) { const t = contentFileToMd(s.after2); if (t) out.push(t); }
    if (list.length) out.push(entryListToMd(list));
  } else if (s.kind === "figure") {
    out.push(figToMd(s.svg, s.caption || "", s.disclaim || "", s.figNo));
    if (s.svg2 && s.svg2Place !== "after") out.push(figToMd(s.svg2, s.caption2 || "", s.disclaim2 || "", s.figNo2));
    if (s.brief) out.push(mdPlain(s.brief));
    if (s.file) { const t = contentFileToMd(s.file); if (t) out.push(t); }
    if (s.svg2 && s.svg2Place === "after") out.push(figToMd(s.svg2, s.caption2 || "", s.disclaim2 || "", s.figNo2));
    if (s.after) { const t = contentFileToMd(s.after); if (t) out.push(t); }
    if (s.after2) { const t = contentFileToMd(s.after2); if (t) out.push(t); }
  } else if (s.kind === "figure-pending") {
    out.push(`*图（待绘）：${mdPlain(s.caption || "")}*`);
    if (s.brief) out.push(mdPlain(s.brief));
  } else if (s.kind === "entries") {
    if (s.svg) out.push(figToMd(s.svg, s.caption || "", s.disclaim || "", s.figNo));
    if (s.brief && (list.length || s.file)) out.push(mdPlain(s.brief));
    if (s.file) { const t = contentFileToMd(s.file); if (t) out.push(t); }
    if (list.length) out.push(entryListToMd(list));
    if (s.after) { const t = contentFileToMd(s.after); if (t) out.push(t); }
    if (s.after2) { const t = contentFileToMd(s.after2); if (t) out.push(t); }
    if (s.roster && roster) out.push(rosterToMd(roster));
    if (s.planned) out.push(`> 扩容位：${mdPlain(s.planned)}${s.brief ? " " + mdPlain(s.brief) : ""}`);
    else if (!list.length) out.push(`*待填：${mdPlain(s.brief || "")}*`);
  }
  return out.filter(Boolean).join("\n\n");
}

function exportVolume(v) {
  const out = [`## ${v.label} ${v.title}`];
  if (v.intro) out.push(mdPlain(v.intro));
  let lastGroup = null;
  for (const s of v.sections) {
    if (s.group && s.group !== lastGroup) { out.push(`**${mdPlain(s.group)}**`); lastGroup = s.group; }
    out.push(exportSection(s));
  }
  return out.join("\n\n");
}

const front = [
  `# ${outline.title}`,
  mdPlain(outline.subtitle),
  `${outline.version} · ${outline.volumes.length} 卷 ${sections.size} 节 · ${entries.length} 条 · ${wordTag}`,
  "在线阅读：https://lpangfei.github.io/late-han-three-kingdoms-handbook/\n仓库：https://github.com/LPANGFEI/late-han-three-kingdoms-handbook",
  "许可：内容 CC BY-NC-SA 4.0；代码 MIT。古籍引文属公有领域。"
];
const volumeMds = outline.volumes.map(exportVolume);
const exportMD = [...front, ...volumeMds].join("\n\n").replace(/\n{3,}/g, "\n\n") + "\n";
const exportPath = path.join(EXPORT, "汉末三国手册.md");
fs.writeFileSync(exportPath, exportMD, "utf8");

const volumeFiles = [];
outline.volumes.forEach((v, i) => {
  const short = v.title.split(/[：:（(]/)[0].replace(/\s+/g, "").trim() || v.id;
  const file = `${v.id}-${short}.md`;
  const body = [
    `# ${outline.title} · ${v.label} ${v.title}`,
    "[← 返回分卷目录](README.md)",
    "",
    volumeMds[i]
  ].join("\n") + "\n";
  fs.writeFileSync(path.join(EXPORT, file), body, "utf8");
  volumeFiles.push({ v, file, count: v.sections.length });
});

const volumeTable = [
  "| 卷 | 标题 | 节数 |",
  "| --- | --- | --- |",
  ...volumeFiles.map(({ v, file, count }) => `| [${v.label}](${file}) | ${v.title} | ${count} |`)
].join("\n");

const exportIndex = [
  `# ${outline.title} · 分卷阅读`,
  mdPlain(outline.subtitle),
  `${outline.version} · ${outline.volumes.length} 卷 ${sections.size} 节 · ${entries.length} 条 · ${wordTag}`,
  "在线阅读（HTML）：https://lpangfei.github.io/late-han-three-kingdoms-handbook/",
  `整本下载：[汉末三国手册.md](汉末三国手册.md)（约 ${(Buffer.byteLength(exportMD, "utf8") / 1024).toFixed(0)}KB；GitHub 单文件仅渲染前 512KB，在线阅读请用分卷）`,
  "许可：内容 CC BY-NC-SA 4.0；代码 MIT。",
  volumeTable
].join("\n\n") + "\n";
fs.writeFileSync(path.join(EXPORT, "README.md"), exportIndex, "utf8");

if (exportedSections !== sections.size) errors.push(`Markdown 导出节数 ${exportedSections} ≠ ${sections.size}`);
if (exportedEntries !== entries.length) errors.push(`Markdown 导出条目数 ${exportedEntries} ≠ ${entries.length}`);

/* ================= 报告 ================= */
console.log("载入条目：" + entries.length + " 条");
console.log("章节：" + sections.size + " 节，" + outline.volumes.length + " 卷");
console.log("搜索索引：" + index.length + " 项");
console.log("输出大小：" + (Buffer.byteLength(html, "utf8") / 1024).toFixed(1) + " KB");
console.log("Markdown 导出：" + (Buffer.byteLength(exportMD, "utf8") / 1024).toFixed(1) + " KB（另分卷 " + volumeFiles.length + " 个）");
for (const w of warns) console.log("⚠ " + w);
if (errors.length) {
  console.error("\\n校验失败：");
  for (const e of errors) console.error(" ✗ " + e);
  process.exit(1);
}
console.log("校验通过。");

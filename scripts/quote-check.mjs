// 引文核对：在 refs/ 本地底本中检索引文，输出命中卷次、未命中或非本底本书目。
// 用法：
//   node scripts/quote-check.mjs --quote "受任于败军之际"
//   node scripts/quote-check.mjs --file review/卷三史实核查表.md
//   node scripts/quote-check.mjs --dir src/content --min 8 --strict
//   node scripts/quote-check.mjs --file x.md --json
// 比较口径：繁转简 + 常见异体归一 + 去标点空白；省略号分段逐段匹配。
// 来源判定：同一行出现《书名》时按书名归属；非本底本书目（如《资治通鉴》）标 SKIP 不计失败。
// 退出码：默认 0；--strict 时有未命中或部分命中则 1。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as OpenCC from "opencc-js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REFS = path.join(ROOT, "refs");
const toSimp = OpenCC.Converter({ from: "t", to: "cn" });
const LABELS = { sanguozhi: "三国志", houhanshu: "后汉书", jinshu: "晋书" };
// 书名 → 底本 key；同书异名并入。未列出的书目视为无底本（SKIP）。
const BOOK_MAP = {
  三国志: "sanguozhi", 三国志注: "sanguozhi",
  后汉书: "houhanshu", 续汉书: "houhanshu",
  晋书: "jinshu",
};
// 常见篇名 → 底本（仅收无异义篇名；有异义的一律不映射，留在 SKIP 由人工判）。
const CHAPTER_MAP = {
  武帝纪: "sanguozhi", 文帝纪: "sanguozhi", 明帝纪: "sanguozhi", 三少帝纪: "sanguozhi",
  先主传: "sanguozhi", 后主传: "sanguozhi", 吴主传: "sanguozhi",
  诸葛亮传: "sanguozhi", 关羽传: "sanguozhi", 张飞传: "sanguozhi", 赵云传: "sanguozhi",
  马超传: "sanguozhi", 黄忠传: "sanguozhi", 庞统传: "sanguozhi", 法正传: "sanguozhi",
  魏延传: "sanguozhi", 姜维传: "sanguozhi", 周瑜传: "sanguozhi", 鲁肃传: "sanguozhi",
  吕蒙传: "sanguozhi", 陆逊传: "sanguozhi", 太史慈传: "sanguozhi", 孙坚传: "sanguozhi",
  孙策传: "sanguozhi", 荀彧传: "sanguozhi", 荀攸传: "sanguozhi", 贾诩传: "sanguozhi",
  郭嘉传: "sanguozhi", 董卓传: "sanguozhi", 袁绍传: "sanguozhi", 刘表传: "sanguozhi",
  吕布传: "sanguozhi", 陶谦传: "sanguozhi", 公孙瓒传: "sanguozhi", 邓艾传: "sanguozhi",
  钟会传: "sanguozhi", 张辽传: "sanguozhi", 徐晃传: "sanguozhi", 张郃传: "sanguozhi",
  于禁传: "sanguozhi", 华佗传: "sanguozhi", 张鲁传: "sanguozhi",
  灵帝纪: "houhanshu", 献帝纪: "houhanshu", 光武帝纪: "houhanshu",
  礼仪志: "houhanshu", 礼仪志上: "houhanshu", 礼仪志中: "houhanshu", 礼仪志下: "houhanshu",
  祭祀志: "houhanshu", 郡国志: "houhanshu", 百官志: "houhanshu",
};

// 常见异体字：opencc t2s 不收的，按「底本写法→通行写法」补齐。非穷举。
const VARIANTS = {
  筭: "算", 眎: "视", 眡: "视", 彊: "强", 敎: "教", 卽: "即", 旣: "既", 迺: "乃",
  谿: "溪", 峯: "峰", 麄: "粗", 麤: "粗", 覩: "睹", 眞: "真", 寳: "宝", 嵗: "岁",
  歳: "岁", 歲: "岁",
  熈: "熙", 徳: "德", 劒: "剑", 劔: "剑", 牀: "床", 冩: "写", 冐: "冒", 囘: "回",
  疎: "疏", 勑: "敕", 啟: "启", 啓: "启", 槩: "概", 藳: "稿", 嫺: "娴",
  甯: "宁", 柰: "奈", 彫: "雕", 鷰: "燕", 輙: "辄", 冣: "最", 効: "效", 敍: "叙",
};
const VAR_RE = new RegExp(`[${Object.keys(VARIANTS).join("")}]`, "g");

function normalize(s) {
  const simp = toSimp(s.normalize("NFKC"));
  return simp
    .replace(VAR_RE, (c) => VARIANTS[c])
    .replace(/[^\u3007\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF0-9A-Za-z]/g, "");
}

function parseArgs(argv) {
  const a = { quotes: [], files: [], dir: null, book: "all", min: 6, json: false, strict: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--quote") a.quotes.push(argv[++i]);
    else if (k === "--file") a.files.push(argv[++i]);
    else if (k === "--dir") a.dir = argv[++i];
    else if (k === "--book") a.book = argv[++i];
    else if (k === "--min") a.min = Number(argv[++i]);
    else if (k === "--json") a.json = true;
    else if (k === "--strict") a.strict = true;
    else throw new Error(`unknown arg: ${k}`);
  }
  return a;
}

function loadBooks(only) {
  const manifest = JSON.parse(fs.readFileSync(path.join(REFS, "MANIFEST.json"), "utf8"));
  const books = [];
  for (const [key, meta] of Object.entries(manifest.books)) {
    if (key === "all" || (only !== "all" && key !== only)) continue;
    const dir = path.join(REFS, key);
    if (!fs.existsSync(dir)) continue;
    const chapters = [];
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".txt")).sort()) {
      const raw = fs.readFileSync(path.join(dir, f), "utf8");
      // 底本正文夹裴松之注〈…〉；去注版用于跨注引文，含注版用于注文引文
      chapters.push({
        id: f.replace(/\.txt$/, ""),
        norm: normalize(raw),
        normMain: normalize(raw.replace(/〈[^〉]*〉/g, "")),
      });
    }
    if (!chapters.length) continue;
    const offsets = [];
    let total = 0;
    for (const c of chapters) { offsets.push(total); total += c.norm.length + 1; }
    books.push({ key, label: LABELS[key] || key, chapters, offsets, all: chapters.map((c) => c.norm).join("\u0001"), allMain: chapters.map((c) => c.normMain).join("\u0001") });
  }
  return books;
}

function chapterAt(book, pos) {
  let lo = 0, hi = book.offsets.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (book.offsets[mid] <= pos) lo = mid; else hi = mid - 1;
  }
  return book.chapters[lo].id;
}

function locate(books, quote) {
  const segs = quote.split(/[……]+|\.{3,}/).map((s) => s.trim()).filter(Boolean);
  const results = [];
  for (const seg of segs) {
    const q = normalize(seg);
    if (!q) continue;
    let hit = null;
    for (const b of books) {
      const pos = b.all.indexOf(q);
      if (pos >= 0) { hit = { book: b.label, chapter: chapterAt(b, pos) }; break; }
      if (b.allMain.includes(q)) {
        const ch = b.chapters.find((c) => c.normMain.includes(q));
        hit = { book: b.label, chapter: ch ? ch.id : "-" };
        break;
      }
    }
    results.push({ seg, hit });
  }
  const found = results.filter((r) => r.hit).length;
  return { results, status: found === results.length ? "OK" : found ? "PARTIAL" : "MISS" };
}

// 已人工核实的叙述/表格短语：不是引文，命中文件+文本时归 SKIP，不计 MISS。
const QUOTE_ALLOWLIST = [
  { file: "src/content/t33-local-staff.md", text: "名号先到、地盘未必在手" },
  { file: "src/content/t72-fenglu.md", text: "月入百二十斛" },
  { file: "src/content/v05-7.md", text: "粮在乌巢、袁军来不及救" },
  { file: "src/content/v05-7.md", text: "几天到、到哪里、带几天粮" },
  { file: "src/content/v05-7.md", text: "敌人有多少、往哪走、粮道在哪、前队与后队隔多远" },
];
const originFile = (origin) => String(origin || "").replace(/\\/g, "/").replace(/:\d+$/, "");
function isAllowlisted(it) {
  const file = originFile(it.origin);
  return QUOTE_ALLOWLIST.some((a) => a.file === file && it.quote === a.text);
}

// 来源判定：取引号前 100 字内最近的《书名》，没有则取引号后 60 字内第一处；
// 非本底本书目（如《资治通鉴》）标 SKIP 不计失败；无书名指示的引号内容计 NOSRC。
const TITLE_RE = /《([^》]{1,30})》/g;
const TITLE_ONE = /《([^》]{1,30})》/;
const titleBase = (t) => t.split(/[·・\s：:]/)[0];
function nearestTitle(line, start, end) {
  const before = line.slice(Math.max(0, start - 100), start);
  let pick = null;
  for (const m of before.matchAll(TITLE_RE)) pick = m[1];
  if (pick) return pick;
  const f = line.slice(end, end + 60).match(TITLE_ONE);
  return f ? f[1] : null;
}

function extractFromText(text, origin, min) {
  const out = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineTitles = [...line.matchAll(TITLE_RE)].map((m) => m[1]);
    const lineKeys = new Set(lineTitles.map((t) => BOOK_MAP[titleBase(t)] || BOOK_MAP[t] || CHAPTER_MAP[titleBase(t)]).filter(Boolean));
    for (const m of line.matchAll(/[「『“]([^」』”]{2,200})[」』”]/g)) {
      const q = m[1].trim();
      if (q.length < min) continue;
      if (/[<>\[\]{}|]|https?:/.test(q)) continue;
      const title = nearestTitle(line, m.index, m.index + m[0].length);
      let key = title ? BOOK_MAP[titleBase(title)] || BOOK_MAP[title] || CHAPTER_MAP[titleBase(title)] : null;
      let foreign = title && !key ? titleBase(title) : null;
      if (!title && lineKeys.size === 1) key = [...lineKeys][0];
      if (!title && !lineKeys.size && lineTitles.length) foreign = titleBase(lineTitles[0]);
      out.push({
        quote: q,
        origin: `${origin}:${i + 1}`,
        cites: key ? [key] : [],
        lineCites: [...lineKeys],
        foreign,
        prose: /[0-9A-Za-z]|某某/.test(q),
      });
    }
  }
  const seen = new Set();
  return out.filter((x) => (seen.has(x.quote) ? false : (seen.add(x.quote), true)));
}

const args = parseArgs(process.argv.slice(2));
const books = loadBooks(args.book);
if (!books.length) {
  console.error("refs/ 下没有可用的底本，先运行 node scripts/fetch-refs.mjs");
  process.exit(2);
}

const items = args.quotes.map((q) => ({ quote: q, origin: "argv" }));
for (const f of args.files) {
  const p = path.resolve(ROOT, f);
  items.push(...extractFromText(fs.readFileSync(p, "utf8"), path.relative(ROOT, p), args.min));
}
if (args.dir) {
  const d = path.resolve(ROOT, args.dir);
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(md|txt|html?)$/i.test(e.name)) items.push(...extractFromText(fs.readFileSync(p, "utf8"), path.relative(ROOT, p), args.min));
    }
  };
  walk(d);
}
if (!items.length) {
  console.error("没有待核引文（--quote/--file/--dir 至少给一个）");
  process.exit(2);
}

const loadedKeys = new Set(books.map((b) => b.key));
const report = items.map((it) => {
  const keys = it.cites || [];
  if (isAllowlisted(it)) return { ...it, status: "SKIP", reason: "允许清单：叙述短语" };
  const loaded = keys.filter((k) => loadedKeys.has(k));
  if (it.prose && it.origin !== "argv") return { ...it, status: "NOSRC" };
  if (!keys.length && it.foreign) return { ...it, status: "SKIP", reason: `无《${it.foreign}》底本` };
  if (!keys.length && it.origin !== "argv") return { ...it, status: "NOSRC" };
  if (keys.length && !loaded.length) return { ...it, status: "SKIP", reason: `未加载${keys.map((k) => LABELS[k]).join("/")}` };
  const scope = loaded.length ? books.filter((b) => loaded.includes(b.key)) : books;
  const res = locate(scope, it.quote);
  // 表格行等场景书名距引文较远：近邻不中时，用整行已识别书目再检索一次
  if (res.status !== "OK" && it.lineCites?.length) {
    const broad = locate(books.filter((b) => it.lineCites.includes(b.key)), it.quote);
    if (broad.status === "OK") return { ...it, ...broad };
  }
  return { ...it, ...res };
});
const count = { OK: 0, PARTIAL: 0, MISS: 0, SKIP: 0, NOSRC: 0 };
for (const r of report) count[r.status]++;

if (args.json) {
  console.log(JSON.stringify({ total: report.length, count, base: books.map((b) => `${b.label}(${b.chapters.length}卷)`), items: report }, null, 2));
} else {
  console.log(`底本：${books.map((b) => `${b.label} ${b.chapters.length} 卷`).join("，")}；引文 ${report.length} 条`);
  for (const r of report) {
    if (r.status === "OK") {
      const h = r.results.map((x) => x.hit).filter(Boolean)[0];
      console.log(`[OK]   ${h.book}/${h.chapter}  ${r.quote}`);
    } else if (r.status === "PARTIAL") {
      const got = r.results.filter((x) => x.hit).map((x) => `${x.hit.book}/${x.hit.chapter}`);
      const miss = r.results.filter((x) => !x.hit).map((x) => x.seg);
      console.log(`[PART] ${got.join(",") || "-"}  缺「${miss.join("…")}」  ${r.origin}  ${r.quote.slice(0, 40)}`);
    } else if (r.status === "SKIP") {
      console.log(`[SKIP] ${r.reason}  ${r.origin}  ${r.quote.slice(0, 40)}`);
    } else if (r.status === "NOSRC") {
      continue;
    } else {
      console.log(`[MISS] ${r.origin}  ${r.quote.slice(0, 60)}`);
    }
  }
  console.log(`汇总：命中 ${count.OK}，部分 ${count.PARTIAL}，未命中 ${count.MISS}，未核 ${count.SKIP}；无书目指示 ${count.NOSRC}（不计失败）`);
}

if (args.strict && count.MISS + count.PARTIAL > 0) process.exitCode = 1;

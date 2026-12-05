// 本地底本抓取：从中文维基文库抓《三国志》《后汉书》《晋书》正文到 refs/。
// 用法：node scripts/fetch-refs.mjs [--book 三國志|後漢書|晉書] [--force] [--limit N]
// 输出：refs/<key>/卷NN.txt + refs/MANIFEST.json + refs/README.md（首次）。
// 说明：正文取 TextExtracts 纯文本（不含导航），再用 opencc-js 繁转简；已抓文件默认跳过，--force 覆盖。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as OpenCC from "opencc-js";

const toSimp = OpenCC.Converter({ from: "t", to: "cn" });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REFS = path.join(ROOT, "refs");
const API = "https://zh.wikisource.org/w/api.php";
const DELAY_MS = 300;
const CONCURRENCY = 4;

const BOOKS = [
  { key: "sanguozhi", page: "三國志", label: "三国志" },
  { key: "houhanshu", page: "後漢書", label: "后汉书" },
  { key: "jinshu", page: "晉書", label: "晋书" },
];

const args = process.argv.slice(2);
const onlyBook = args.includes("--book") ? args[args.indexOf("--book") + 1] : null;
const force = args.includes("--force");
const limit = args.includes("--limit") ? Number(args[args.indexOf("--limit") + 1]) : Infinity;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(params, tries = 5) {
  const url = `${API}?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "sanguo-handbook-refs/1.0 (local proofread)" } });
      if (res.status === 429) { await sleep(6000 * (i + 1)); continue; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = await res.json();
      if (j.error) throw new Error(`API ${j.error.code}: ${j.error.info || ""}`);
      return j;
    } catch (e) {
      if (i === tries - 1) throw e;
      await sleep(2000 * (i + 1));
    }
  }
}

async function listChapters(bookPage) {
  const titles = new Set();
  let cont = {};
  for (;;) {
    const j = await api({ action: "query", prop: "links", titles: bookPage, plnamespace: "0", pllimit: "max", ...cont });
    const p = j.query?.pages?.[0];
    if (!p) throw new Error(`no pages in links response for ${bookPage}`);
    for (const l of p.links || []) titles.add(l.title);
    if (!j.continue) break;
    cont = j.continue;
  }
  const esc = bookPage.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${esc}/卷(\\d+)([上下]?)$`);
  return [...titles]
    .map((t) => {
      const m = t.match(re);
      return m ? { title: t, num: Number(m[1]), part: m[2] || "", id: `卷${String(Number(m[1])).padStart(2, "0")}${m[2] || ""}` } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.num - b.num || a.part.localeCompare(b.part, "zh"));
}

async function fetchChapter(title) {
  const j = await api({ action: "query", prop: "extracts", explaintext: "1", titles: title });
  const text = j.query.pages[0]?.extract;
  if (!text) throw new Error(`no extract: ${title}`);
  return toSimp(text)
    .replace(/^==+\s*.+?\s*==+\s*$/gm, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function run(book) {
  const dir = path.join(REFS, book.key);
  fs.mkdirSync(dir, { recursive: true });
  const chapters = await listChapters(book.page);
  if (!chapters.length) throw new Error(`no chapters for ${book.page}`);
  console.log(`${book.label}：${chapters.length} 卷`);
  const todo = chapters.slice(0, limit === Infinity ? chapters.length : limit);
  const stats = { fetched: 0, skipped: 0, failed: [] };

  let cursor = 0;
  const worker = async () => {
    while (cursor < todo.length) {
      const ch = todo[cursor++];
      const out = path.join(dir, `${ch.id}.txt`);
      if (!force && fs.existsSync(out)) { stats.skipped++; continue; }
      try {
        const text = await fetchChapter(ch.title);
        if (text.length < 500) throw new Error(`too short (${text.length})`);
        fs.writeFileSync(out, text + "\n", "utf8");
        stats.fetched++;
        if (stats.fetched % 10 === 0) console.log(`  ${book.label} ${stats.fetched}/${todo.length}`);
      } catch (e) {
        stats.failed.push(`${ch.title}: ${e.message}`);
        console.error(`  失败 ${ch.title}: ${e.message}`);
      }
      await sleep(DELAY_MS);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  // 网络抖动导致的失败，串行再补一轮
  for (const item of stats.failed.slice()) {
    const title = item.split(": ")[0];
    const ch = chapters.find((c) => c.title === title);
    if (!ch) continue;
    const out = path.join(dir, `${ch.id}.txt`);
    try {
      const text = await fetchChapter(ch.title);
      if (text.length < 500) throw new Error(`too short (${text.length})`);
      fs.writeFileSync(out, text + "\n", "utf8");
      stats.fetched++;
      stats.failed.splice(stats.failed.indexOf(item), 1);
      console.log(`  补抓成功 ${ch.title}`);
    } catch (e) {
      console.error(`  补抓仍失败 ${ch.title}: ${e.message}`);
    }
    await sleep(800);
  }
  return { chapters: todo.length, ...stats };
}

fs.mkdirSync(REFS, { recursive: true });
const results = {};
for (const book of BOOKS) {
  if (onlyBook && book.key !== onlyBook && book.label !== onlyBook) continue;
  results[book.key] = await run(book);
}

const manifestPath = path.join(REFS, "MANIFEST.json");
const old = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : { books: {} };
const books = { ...old.books };
for (const [k, v] of Object.entries(results)) {
  const dir = path.join(REFS, k);
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".txt")) : [];
  const totalChars = files.reduce((n, f) => n + fs.readFileSync(path.join(dir, f), "utf8").length, 0);
  books[k] = { source: "https://zh.wikisource.org", variant: "zh-cn", fetchedAt: new Date().toISOString(), files: files.length, totalChars, lastRun: v };
}
fs.writeFileSync(manifestPath, JSON.stringify({ source: "https://zh.wikisource.org", books }, null, 2) + "\n", "utf8");

const readmePath = path.join(REFS, "README.md");
if (!fs.existsSync(readmePath)) {
  fs.writeFileSync(readmePath, `# refs/ 本地底本

正文抓自中文维基文库（https://zh.wikisource.org），经 TextExtracts 取纯文本后由 opencc-js 繁转简。

- 用途：仅供本仓库引文核对（scripts/quote-check.mjs），不对外分发。
- 原文属公有领域；转录文本按中文维基文库许可（CC BY-SA 4.0，另有 GFDL）署名使用。
- 每个文件对应原书卷次（三國志/卷01 → sanguozhi/卷01.txt），单卷内容为整页正文，可能含编辑性导航文字。
- 已知局限：单一来源，未做异体字归一，未收校勘记；同一句在不同版本间的差异不在本底本覆盖范围。
- 重新抓取：node scripts/fetch-refs.mjs（已有文件默认跳过，--force 覆盖）。
`, "utf8");
}

const failed = Object.entries(results).filter(([, v]) => v.failed.length);
console.log(JSON.stringify(results, null, 2));
if (failed.length) { console.error("存在失败卷，见上"); process.exitCode = 1; }

# 汉末三国手册

制度 · 地理 · 人物 · 大事（146—280）。单文件离线 HTML 手册，双用途：**历史学习资料**与**三国同人写作核查**。

- 12 个板块 68 节（11 卷正编＋附卷）：通览、前史、官制爵位、地理交通、军事、人物谱系、经济社会、文化思想科技、民族边疆、礼制法制外交、史料辨误、大事年表。
- 806 条结构化条目，每条带出处；关键条目附史书原文折叠块与异说标注。
- 29 幅内嵌 SVG 结构图 / 形势图，10 张速查表 + 14 张增补表，人物名录索引（6.6），135 条大事年表。
- 演义内容一律标「演」，11.3 设 36 组演义与史实对照，11.4 列 40 条争议点。
- 全文搜索（`/` 聚焦，含表字与别名）、明暗主题、密度切换、详/中/略筛选、点图放大、侧栏卷折叠、打印自动展开原文；离线可用，无外部依赖。

## 在线阅读

- 在线版：https://lpangfei.github.io/late-han-three-kingdoms-handbook/
- 分卷 Markdown：[export/README.md](export/README.md)
- 整本 Markdown：[export/汉末三国手册.md](export/汉末三国手册.md)（约 0.9 MB；GitHub 单文件仅渲染前 512KB，在线阅读请用分卷）
- 离线单文件：克隆后运行 `node build.mjs` 生成 `dist/汉末三国手册.html`

## 构建

```bash
node build.mjs
```

Node 18+，无第三方依赖。产物为 `dist/汉末三国手册.html`（约 2.5 MB，单文件）。构建同时执行结构与引用校验，任一失败即报错退出。

## 审查

只查内部一致性（结构、互引、名录、年份、声明），不核史实；明细写入 `.cache/`（不入库）。

```bash
node scripts/audit-consistency.mjs
node scripts/audit-refs.mjs
node scripts/b4-verify.mjs
```

audit-refs 在 src/data 分片与 README 映射表不一致时以退出码 1 结束。b4-verify 读取 dist 产物，需先构建。

## 目录结构

```
build.mjs          构建 + 校验脚本
src/
  data/            结构化条目（JSON）与全书目录 outline.json；约定见 src/data/README.md
  content/         通论正文与速查表（Markdown），文件名对应 outline 的 file / after 字段
  assets/          内嵌 SVG、样式与前端脚本
dist/              构建产物（不入库）
export/            整本 Markdown（构建生成，入库）
docs/              任务模型速查卡（HTML/PDF）
review/            史实核查表与一致性检查报告
scripts/           数据生成 / 修复与全量审查脚本
test/              CDP 视觉校验与截图脚本（需本机 Chrome）
.github/           GitHub Pages 部署工作流
LICENSE            内容许可（CC BY-NC-SA 4.0）
LICENSE-CODE       代码许可（MIT）
```

## 史料口径

- 出处分层：条目级出处 + 原文折叠 + 异说标注；关键史实核原文，一般史实标通行说法，存疑列异说。
- 年号换算一律附公元纪年；跨年事件按公元归年。
- 演义桥段不作为史实证据，仅在「演」标记行与 11.3 对照中出现。

## 许可

- 内容（`src/content/`、`src/data/`、`src/assets/*.svg`、`export/`、`review/`）：[CC BY-NC-SA 4.0](LICENSE)。
- 代码（`build.mjs`、`src/assets/app.js`、`src/assets/style.css`、`scripts/`、`test/`）：[MIT](LICENSE-CODE)。
- 史书原文属公有领域；本手册的选材、编排、注释与图表按 CC BY-NC-SA 4.0 授权。

## 版本

版本号记录于 `src/data/outline.json` 的 `version` 字段。每批改动一次提交，提交信息注明版本。
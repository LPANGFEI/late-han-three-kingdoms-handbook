# 汉末三国手册

《汉末三国手册》静态站：`build.mjs` 从 `src/` 合成 `dist/` HTML；`docs/` 放工作台与清单；`scripts/` 为审计脚本；`test/` 为移动端/视口检查。

## 命令

- 全量验收：`npm run verify`（build + 一致性审计 + 引文审计 + b4 + 移动端/视口检查）
- 引文核对：`npm run refs:check`；抓取原文：`npm run refs:fetch`
- 文档对账：`npm run docs:sync`（默认要求工作区干净；批次中可用 `node scripts/docs-sync.mjs --allow-dirty`）
- 视觉回归（按需）：`node ~/.agents/skills/visual-check/scripts/visual-check.mjs`（配置 `.visual-check.json`，基线/差异在 `.cache/visual/`，不入库）

## 提交与部署

- 单人仓库：直接提交 main、不走 PR；提交集中在批次收官。
- push 前全局 pre-push 自动跑 `npm run verify`，失败拦截（单次跳过：`PREPUSH_OFF=1 git push`）。
- push main 自动触发 `pages.yml` 构建部署；推送后核查 run 与线上页（`sh ~/.agents/skills/batch-finish/scripts/deploy-check.sh`）。

## 口径

- 任务书给的数字只是假设，以 build/verify 实际输出为准；计数变更同步 1.1 / README / data README 等落点。
- 史实引文单源不定案，二源复核；评审 A 类清零再验收。
- 改动含 HTML/CSS/配图时，收官加跑视觉回归对照。

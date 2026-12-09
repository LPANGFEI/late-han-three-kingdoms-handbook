# src/data 数据约定与 shard 映射

构建脚本 `build.mjs` 自动加载本目录全部 `*.json`，**除 `outline.json` 与 `core-roster.json` 外，每个文件都必须是条目数组**。新增文件即自动入库，无需注册；但请同步更新下方映射表。

- `outline.json`：全书目录（卷 → 节），含 `version`、每节 `kind`（prose / entries / figure / figure-pending）、`file`（正文 md）、`after`（附表 md）、`svg` / `svg2` 与 `figNo` / `figNo2`、`caption` / `caption2`、`disclaim` / `disclaim2` 等。
- `core-roster.json`：6.6 核心名单数据（对象，非条目数组），按阵营分组。

## 条目字段

必需：`id`（全局唯一）、`type`（office / place / person / event / card）、`volume`、`section`、`order`（数字）、`title`、`lede`、`points`、`source`、`depth`。

可选：`titleFull`、`aliases`、`kind`（类目标签）、`group`（小标题分组）、`svg` + `figNo` + `caption`（条目配图，figNo 即全书图号，须与 1.3 目录一致）、`yanyi`（演义差异行）、`caveats`（⚠ 注）、`quote`（原文折叠）、`related`（相关条目 id）。

## order 与 group 规则

- 同一节内 `order` 必须唯一且为数字；构建按 `order` 升序渲染，`group` 变化时插入小标题。同组条目按 `order` 递增即可，**允许预留空号**（如卡片按 10 步进、6.5 迁组后保留原号），不要求逐 1 连续。
- 6.5 重要人物按势力千位段：汉廷 1000+、曹魏 2000+、蜀汉 3000+、孙吴 4000+、晋 5000+、边地 6000+。跨势力批次（b3、b6）按人物所属势力段插入。
- 4.3 要县关隘允许小数插位（如 `24.1` 插在 24 与 25 之间）。
- 节首总述卡用 `order: 0`（如刺史、许昌）。

## 新条目落点

| 内容 | 文件 |
|---|---|
| 官制（中央/地方/军职/爵位/选举） | `offices-central/local/military/nobility/election.json` |
| 核心人物小传（6.4） | `people-caowei-a/b.json`、`people-han/shu/wu.json`、`people.json` |
| 重要人物条目（6.5） | `people-65-*.json`（按势力或批次） |
| 州郡（4.2）/ 要县关隘（4.3） | `places-zhou.json` / `places-pass1/pass2.json`、`places.json` |
| 战役复盘（5.6） | `battles.json` |
| 大事年表（附卷） | `chronology-v12.json` |
| 争议点（11.4） | `disputes-v11.json` |
| 各卷专题速查卡 | `cards-v03/05/07/08/09/10.json` |

## shard 映射（2026-12-06 快照，903 条）

| 文件 | 节 | 条数 | order 段 | group |
|---|---|---|---|---|
| offices.json | 3.3 | 1 | 0 | — |
| offices-central.json | 3.2 | 24 | 0.5—20.5 | — |
| offices-local.json | 3.3 | 16 | 1—16 | — |
| offices-military.json | 3.4 | 15 | 1—15 | — |
| offices-nobility.json | 3.5 | 12 | 1—12 | — |
| offices-election.json | 3.6 | 12 | 1—12 | — |
| cards-v03.json | 3.3 | 1 | 900 | — |
| places-zhou.json | 4.2 | 13 | 1—13 | — |
| places.json | 4.3 | 1 | 0 | 中原要县 |
| places-pass1.json | 4.3 | 31 | 1—30 | 东西两京道 / 南北并荆道 / 关陇巴蜀谷道 |
| places-pass2.json | 4.3 | 57 | 24.1—60.4 | 关陇巴蜀谷道 / 江淮水道 / 河北与塞外 / 南北并荆道 |
| cards-v05.json | 5.2 | 2 | 910—920 | — |
| battles.json | 5.6 | 21 | 1—21 | 战略战役 / 著名战事 / 魏末变局 / 三国后期 |
| people.json | 6.4 | 1 | 10 | — |
| people-caowei-a.json | 6.4 | 15 | 1—16 | — |
| people-caowei-b.json | 6.4 | 17 | 17—33 | — |
| people-shu.json | 6.4 | 15 | 34—48 | — |
| people-wu.json | 6.4 | 15 | 49—63 | — |
| people-han.json | 6.4 | 28 | 64—91 | — |
| people-65-han.json | 6.5 | 61 | 1000—1071 | 汉廷 |
| people-65-wei.json | 6.5 | 107 | 2000—2125 | 曹魏（另汉廷 1） |
| people-65-shu.json | 6.5 | 63 | 3000—3079 | 蜀汉 |
| people-65-wu.json | 6.5 | 60 | 4000—4066 | 孙吴（另汉廷 1） |
| people-65-jin.json | 6.5 | 24 | 5000—5024 | 晋 |
| people-65-bian.json | 6.5 | 16 | 6000—6015 | 边地 |
| people-65-b3.json | 6.5 | 20 | 2047—5017 | 跨势力批三 |
| people-65-b6.json | 6.5 | 5 | 1039—4035 | 跨势力批六 |
| cards-v07.json | 7.6 / 7.7 / 7.8 | 4 / 7 / 7 | 各 10—40 / 10—70 | — |
| cards-v08.json | 8.8 / 8.9 | 9 / 6 | 10—90 / 10—60 | — |
| cards-v09.json | 9.5 / 9.6 | 5 / 9 | 910—950 / 910—990 | — |
| cards-v10.json | 10.1 / 10.2 / 10.4 / 10.6 | 1 / 8 / 7 / 5 | 10 / 1—8 / 1—7 / 1—5 | — |
| disputes-v11.json | 11.4 | 47 | 1—47 | 生卒与年寿 / 事件与数字 / 死因与事状 / 文本与世系 / 地理与地点 / 故事与名物 |
| chronology-v12.json | A.1—A.4 | 38 / 37 / 43 / 17 | 各段 1 起 | 按朝代分期 |

## 构建校验（失败即报错）

`node scripts/audit-refs.mjs` 的 0.1/0.2 校验下方映射表与目录双向一致：新增分片未登记、或登记文件已不存在，均以退出码 1 结束。

id 唯一；volume / section 存在；svg 文件存在；related 目标存在；别名冲突警告；同节 order 唯一且为数字；正文与数据中「见 X.Y」节号存在（含区间、附卷 A.x）；「年表 YYYY 年条」年份存在；`](#id)` 锚点与 `[[id|…]]` 内链目标存在（含 md 内 `{#id}` 与原生 `id=`）。
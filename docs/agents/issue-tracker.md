# 议题追踪器：本地 Markdown（Local Markdown）

本仓库的探索地图、决策票、规格书（Spec）与开发任务均以本地 Markdown 文件形式存放在 `.scratch/` 目录下。

## 基础约定

- 每个主题或探索战役独立占一个目录：`.scratch/<feature-slug>/`
- 最终规格书（Spec）存放路径：`.scratch/<feature-slug>/spec.md`
- 子议题 / 决策票按一票一文件拆分为：`.scratch/<feature-slug>/issues/<NN>-<slug>.md`（从 `01` 开始编号，绝不将多个议题塞进同一个合并文件）
- 补充讨论与评审意见追加在对应文件末尾的 `## Comments` 标题下

## 当技能要求「发布到议题追踪器（publish to the issue tracker）」时

在 `.scratch/<feature-slug>/` 下新建对应的 Markdown 文件（若目录不存在则自动创建）。

## 当技能要求「拉取相关议题（fetch the relevant ticket）」时

直接读取目标路径对应的 Markdown 文件（用户通常会直接给出文件路径或编号）。

## Wayfinder 地图与决策票操作规范

供 `/wayfinder` 技能使用。整张**探索地图**是一个总索引文件，每张**决策票**是其子文件。

- **地图（Map）**：`.scratch/<effort>/map.md`（包含 `## Destination`、`## Notes`、`## Decisions so far`、`## Not yet specified`、`## Out of scope` 五段骨架）。
- **子决策票（Child ticket）**：`.scratch/<effort>/issues/NN-<slug>.md`（从 `01` 起连续编号），正文记录 `## Question`。文件顶部用 `Type:` 字段标明票据类型（`research` / `prototype` / `grilling` / `task`），用 `Status:` 字段标明状态（`open` / `claimed` / `resolved`）。
- **阻塞依赖（Blocking）**：在文件顶部使用 `Blocked by: 01, 02` 标明前置依赖编号；当所列前置票全部为 `resolved` 时，该票解除阻塞。
- **前沿查询（Frontier）**：扫描 `.scratch/<effort>/issues/` 中所有 `Status: open`、无未关闭前置依赖且未被认领的票据，按编号顺序优先推进。
- **认领（Claim）**：开始任何研究或对话前，先把该票顶部设为 `Status: claimed` 并保存。
- **结票（Resolve）**：在票据末尾追加 `## Answer` 写明完整结论与产物链接，将状态改为 `Status: resolved`，随后在 `map.md` 的 `## Decisions so far` 中追加一条单行摘要与文件链接。

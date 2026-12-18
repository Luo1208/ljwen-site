# 议题追踪器：GitHub Issues

本仓库的议题、规格书（Spec）与 Wayfinder 探索地图统一存放在 `Luo1208/ljwen-site` 的 GitHub Issues 中，所有读写操作均通过 `gh` CLI 完成。

> **公开仓库隐私边界**：`Luo1208/ljwen-site` 为公开代码仓。所有 Issue 标题、正文与评论必须严格遵守仓库「零入口脱敏红线」（见 `AGENTS.md` 与 `GLOSSARY.md`）——严禁出现私人邮箱、手机号、服务器公网 IP、SSH/部署配置、本机用户名路径或不便公开的私人笔记。

## 基础操作约定

- **创建议题**：`gh issue create --title "..." --body "..."`（多行正文优先使用 heredoc 或 `--body-file`）。
- **读取议题**：`gh issue view <number> --json number,title,body,labels,comments`。
- **列出议题**：`gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`，按需叠加 `--label` 与 `--state` 过滤。
- **建立父子议题关系（Sub-issues）**：使用 `gh issue create --parent <parent> ...`，或事后执行 `gh issue edit <parent> --add-sub-issue <child>`（需 `gh` 2.94+）。旧版 `gh` 回落至 `gh api --method POST repos/<owner>/<repo>/issues/<parent>/sub_issues -F sub_issue_id=<child-db-id>`（使用数据库数字 ID，见下方阻塞依赖）。若无法使用原生子议题，在子议题正文首行写 `Part of #<parent>`。
- **阻塞依赖（Blocking）**：使用 GitHub 原生议题依赖，以便在 UI 中直接呈现前沿与阻塞图谱。新建或追加依赖：`gh issue create --blocked-by <n>,<n> ...` 或 `gh issue edit <child> --add-blocked-by <blocker>`（需 `gh` 2.94+）。旧版 `gh` 回落至 `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`，其中 `<blocker-db-id>` 是前置议题的**数据库数字 ID**（通过 `gh api repos/<owner>/<repo>/issues/<n> --jq .id` 获取，非 `#number` 或 `node_id`）。无原生依赖能力时，在子议题顶部写 `Blocked by: #<n>, #<n>`。所有前置议题关闭后，该议题即解除阻塞。
- **统计未关闭的前置阻塞数**：`gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by`（仅统计未关闭阻塞，返回 `0` 表示可认领推进）。若用 `gh issue view <n> --json blockedBy`，需手动过滤未关闭项：`--jq '[.blockedBy.nodes[] | select(.state == "OPEN")] | length'`。
- **追加评论**：`gh issue comment <number> --body "..."`。
- **增删标签**：`gh issue edit <number> --add-label "..."` / `--remove-label "..."`。
- **关闭议题**：先用 `gh issue comment <number> --body "..."` 写明结案结论，再执行 `gh issue close <number>`（避免对已关闭议题使用 `gh issue close --comment` 导致评论被静默丢弃）。

在仓库目录内执行 `gh` 会通过 `git remote -v` 自动推断目标仓库。

严禁将议题提交到 `mattpocock/skills` 或任何非本仓库地址。每个会话首次执行 `gh issue create` 前，先运行 `gh repo view --json nameWithOwner` 确认目标为 `Luo1208/ljwen-site`。

## Pull Requests 作为需求入口（PRs as a triage surface）

**PRs as a request surface: no.** _（若未来本仓接收外部 PR 并纳入分诊队列，可改为 `yes`。）_

开启后，PR 按与议题相同的标签和状态流转，使用 `gh pr` 对应命令：

- **读取 PR**：`gh pr view <number>`，随后 `gh pr view <number> --comments` 与 `gh pr diff <number>`。
- **列出外部待分诊 PR**：`gh api --paginate 'repos/{owner}/{repo}/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`。
- **评论 / 标签 / 关闭**：`gh pr comment`、`gh pr edit --add-label` / `--remove-label`、`gh pr close`。

GitHub 的 Issue 与 PR 共用同一编号空间，遇到裸编号 `#42` 时先尝试 `gh pr view 42`，再回落 `gh issue view 42`。

## 当技能要求「发布到议题追踪器（publish to the issue tracker）」时

在 `Luo1208/ljwen-site` 上创建一个 GitHub Issue。

## 当技能要求「拉取相关议题（fetch the relevant ticket）」时

按上方「读取议题」命令拉取对应编号的 GitHub Issue。

## Wayfinding 地图与决策票操作规范（Wayfinding operations）

供 `/wayfinder` 技能使用。整张**探索地图**是一条父 Issue，每张**决策票**是挂载其下的子 Issue。

- **地图（Map）**：单条带 `wayfinder:map` 标签的 Issue（`gh issue create --label wayfinder:map`），正文包含 `## Destination`、`## Notes`、`## Decisions so far`、`## Not yet specified`、`## Out of scope` 五段骨架。
- **子决策票（Child ticket）**：作为 GitHub 子议题挂载到地图 Issue 下（见上方「建立父子议题关系」；若不支持子议题，则在地图正文维护任务列表并在子票顶部写 `Part of #<map>`）。标签仅使用 `wayfinder:<type>`（`research` / `prototype` / `grilling` / `task`）。认领后指派给驱动该票的开发者。
- **阻塞依赖（Blocking）**：采用上方 GitHub 原生议题依赖。
- **前沿查询（Frontier query）**：列出地图下所有未关闭的子议题，剔除存在未关闭前置阻塞（见「统计未关闭的前置阻塞数」）或已有负责人（assignee）的票据；按地图中的顺序优先取第一张。
- **认领（Claim）**：开始任何调研或对话前，先执行 `gh issue edit <n> --add-assignee @me`。
- **结票（Resolve）**：先用 `gh issue comment <n> --body "<answer>"` 记录完整结论与产物链接，再 `gh issue close <n>`，随后在地图 Issue 的 `## Decisions so far` 中追加一条带标题链接的单行摘要。

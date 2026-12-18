# 领域文档读取与维护规范（Domain Docs）

本仓库采用**单上下文（Single-Context）**领域文档布局，供所有工程技能在探索代码库、起草规格书与拆解决策前对齐统一术语和架构边界。

## 探索与编码前必读（Before exploring, read these）

- **根目录 [GLOSSARY.md](../../GLOSSARY.md)**：「空想阁 · LJWen」主站与藏录子站的统一中英文术语表。
- **[docs/adr/](../adr/)**：阅读与当前改动区域相关的架构决策记录（当前生效基线为 [ADR-0001](../adr/0001-personal-site-dual-mode-and-static-hosting.md) 与 [ADR-0002](../adr/0002-v2-3d-study-production-architecture.md)）。
- **根目录 [CODING_STANDARDS.md](../../CODING_STANDARDS.md)**：手记、造物、藏录子站扩展契约、本地字体裁剪与发布门禁规范。

若未来在某个局部范围内相关领域文件尚未建立，**静默推进即可**，不要提前要求铺设空壳文件；术语与架构决策在落定瞬间由 `/domain-modeling` 按需写入。

## 目录结构（File structure）

单上下文仓库布局：

```text
/
├── AGENTS.md
├── CLAUDE.md
├── CODING_STANDARDS.md
├── GLOSSARY.md
├── docs/
│   ├── adr/
│   │   ├── 0001-personal-site-dual-mode-and-static-hosting.md
│   │   └── 0002-v2-3d-study-production-architecture.md
│   └── agents/
│       ├── domain.md
│       └── issue-tracker.md
├── main/
├── subsites/
└── scripts/
```

## 严格沿用术语表词汇（Use the glossary's vocabulary）

凡是在议题标题、规格书、重构方案、页面文案或测试命名中涉及本域概念，必须使用 `GLOSSARY.md` 定义的正式术语（如「沉浸书房模式 HI-FI」「档案阅读模式 LO-FI」「跨界入室」「书房工位」「手记」「造物」「藏录」），严禁滑向术语表明确回避的同义词（如「个人简历页」「普通博客」「降级模式」「极简版」）。

若表达所需概念在 `GLOSSARY.md` 中尚无定义，先审视是否在凭空造词；确属新领域概念时，通过 `/domain-modeling` 及时补充入表。

## 显式标出 ADR 冲突（Flag ADR conflicts）

如果新方案或探索结论与既有 ADR 存在冲突，禁止静默覆盖，必须显式标出冲突点与重审理由，再决定是否新增编号 ADR：

> _与 ADR-0002（实时 3D 书房与 LO-FI 零 3D 分流）存在冲突，但值得重审的原因是……_

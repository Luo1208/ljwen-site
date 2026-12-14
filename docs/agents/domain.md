# 领域文档读取与维护规范（Domain Docs）

本仓库采用**单上下文（Single-Context）**领域文档布局，供所有工程与探索任务在改动代码前对齐统一语义与架构边界。

## 探索与编码前必读

- 根目录术语表：[GLOSSARY.md](../../GLOSSARY.md)
- 编码与扩展手册：[CODING_STANDARDS.md](../../CODING_STANDARDS.md)
- 架构决策记录：[docs/adr/](../adr/)（当前生效主线为 [ADR-0002](../adr/0002-v2-3d-study-production-architecture.md)）

## 目录结构（单上下文）

```text
/
├── AGENTS.md
├── CODING_STANDARDS.md
├── GLOSSARY.md
├── docs/
│   ├── adr/
│   └── agents/
│       ├── domain.md
│       └── issue-tracker.md
├── main/
├── subsites/
└── scripts/
```

## 维护纪律

1. 严格沿用 `GLOSSARY.md` 定义的正式术语，不滑向简历腔或模糊同义词。
2. 任何突破既有 ADR 的重大架构调整，禁止静默覆盖，必须新增编号 ADR 记录决策理由、放弃方案与下游影响。

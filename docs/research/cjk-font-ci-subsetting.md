# 中文字体长期子集化与跨平台 CI 校验方案调研

- **关联议题**：[`#7` 中文字体长期子集化与跨平台 CI 校验方案调研](https://github.com/Luo1208/ljwen-site/issues/7)
- **基线提交**：`24ff07b`（`origin/main`）
- **调研范围**：主站「空想阁 · LJWen」（`main/`）与藏录子站《星轨手记 · OrbitManual》（`subsites/xinggui/`）自托管 WOFF2 字体资产、裁剪脚本与跨平台 CI 流程
- **硬约束**：严格遵守 [ADR-0001](../adr/0001-personal-site-dual-mode-and-static-hosting.md) 与 [ADR-0002](../adr/0002-v2-3d-study-production-architecture.md)——线上运行时 **100% 本地静态自托管、零海外 CDN 请求**，托管于 Caddy 2（TLS 1.3 + `protocols h1 h2`）。

---

## 结论摘要（TL;DR）

1. **中长期分发架构（回应问题 A）**：
   - **当前至 ~15 篇手记（≤ 2,200 汉字）**：清理死字形并消除重复底包后，单文件静态子集尚在可控区间（`Noto Serif SC static400` 约 235–400 KB）。
   - **20–50 篇手记规模（3,000–5,000+ 汉字）**：单文件全站子集会触发双重劣化——`Noto Serif SC` 静态单字重涨至 **612–894 KB**（保留 VF 则飙至 **1,191–1,737 KB**），加上 `Pen (LXGW WenKai)` 后单篇手记首屏需下载 **1.3–2.0 MB+** 字体；且每发一篇新文只要新增 1 个生僻字，整份文件即全量失效，**回访缓存命中率归零**。
   - **推荐演进方案**：采用 **按字频分桶 + 互补 `unicode-range` 中粒度分片（约 10–15 片、单包目标 50–70 KB）+ 内容哈希文件名 + Caddy `Cache-Control: immutable`**。首选项为 Rust 原生工具链 [`cn-font-split` 8.x](https://github.com/KonghaYao/cn-font-split)（需 Node.js `>= 22`，自带 `<blake3>.woff2` 跨平台确定性指纹、简体字频渐进分桶与 `GSUB`/`GPOS` 依赖保护），次选项为基于现有 `fontTools` 的「固定高频常用字桶（不可变缓存）+ 动态长尾桶」。不推荐 Google Fonts 式的 100+ 超细切片（面向全网任意语料设计，个人站会白白付出近 +30% 以上的 WOFF2 压缩损耗与 CSS 声明膨胀）。
2. **Linux GitHub Actions 校验与可复现构建（回应问题 B）**：
   - **职责分层（强烈推荐）**：日常 PR / Push CI **仅执行纯 `cmap` 零缺字确定性校验**（读取仓内已提交 WOFF2，实测扫描主站 + 子站总耗时仅 **244 ms**，零源字体下载）；**源字体重裁**则抽离为跨平台可复现脚本，从上游官方 GitHub 仓库按锁定 commit/tag 与 SHA-256 拉取单文件 TTF（4 套中文字体合计仅 **71.2 MB**，配合 `actions/cache` 缓存），支持本地任意 OS 与 CI `workflow_dispatch` 手动触发重裁并产出干净 PR，**不把 70+ MB 源字体塞进 Git 仓，也不在每次 PR 重复重编 WOFF2**。
   - 面向未来 Markdown 手记迁移：扫描器统一纳入 `.md`/`.mdx`，**废除当前对旧 WOFF2 的单调并集累加**，改用显式白名单覆盖动态/3D 画布文案，并解除 `<= 0xFFFF` 的 BMP 截断。
3. **全仓现状体检（回应问题 C）**：
   - 全仓现有 **18 个 WOFF2 文件（主站 8 个共 1,268.8 KB，子站 10 个共 1,193.8 KB）**，已实测暴露出 **10 项高确定性缺陷与跨平台脆弱点**，最紧迫的包括：`C:\Windows\Fonts` 硬编码且本机已出现 `LXGWWenKai-Regular.ttf` 静默跳过、`brush.woff2`（马善政楷书）完全失管且 `lettering.js` 的「写信给我」已实测缺 `写/给/我` 三字混排、`paper-serif.woff2`（VF）与 `noto-serif-sc-subset.woff2`（静态 400 + 错误 `font-weight: 400 700`）混用导致同行字重分裂、单调并集已累积 **336 个死字形（占主站字集 20.7%）**，以及 `xinggui` 缺少全部 OFL 1.1 许可文件。

---

## 一、问题 A：手记增长至 20–50 篇的字体分发策略权衡

### 1.1 汉字字集增长模型（实测 + 国家语委规范基线）

对当前 `main/src/data/essays.ts` 5 篇手记（每篇正文约 833–1,067 汉字）做逐篇累积去重统计，实测结果如下：

| 累计篇数 | 新增手记 Slug | 篇内汉字数 | 篇内不重复汉字 | 相对前文新增 | 累计不重复汉字 |
| :---: | :--- | :---: | :---: | :---: | :---: |
| 1 | `building-3d-rainy-study-with-ai` | 1,067 | 486 | +486 | 486 |
| 2 | `knowledge-base-hard-foundation` | 1,009 | 425 | +210 | 696 |
| 3 | `domain-and-caddy-self-hosting` | 833 | 411 | +131 | 827 |
| 4 | `invisible-details-of-feel` | 961 | 443 | +100 | 927 |
| 5 | `slop-machine-and-taste` | 1,010 | 490 | +89 | **1,016** |

叠加站点 UI、造物解析、3D 画布与 `BASELINE` 后，主站当前实际源码不重复汉字为 **1,291 字**（不含历史死字形）。

根据国家语言文字工作委员会与教育部颁布的《通用规范汉字表》（2013）及《现代汉语常用字表》（1988）语料统计：前 **2,500 个常用字**覆盖约 **97.97%** 现代汉语运行文本，**一级字表 3,500 字**累计覆盖 **99.48%**。按中文长文 Heaps 律次线性增长外推（推断值）：
- **20 篇手记**（~2 万字，含技术/器物/书影专名）：全站不重复汉字约 **2,200–2,800 字**；
- **50 篇手记**（~5–8 万字，跨领域长文）：全站不重复汉字约 **3,300–4,500+ 字**。

### 1.2 单文件 WOFF2 体积缩放实测（`fontTools` 实跑）

为避免纸面估算，使用本机 `fontTools`（`flavor="woff2"`、`hinting=False`、`layout_features=["kern","liga","tnum","chws","vchw","halt"]`、`recalc_timestamp=False`，与 `main/scripts/subset_fonts.py` 完全一致的压缩参数），对真实源字体 `NotoSerifSC-VF.ttf`（23.97 MB）与 `NotoSansSC-VF.ttf`（16.95 MB）实测不同字集规模与实例化策略的输出体积：

| 汉字规模（+163 非汉字基线） | 对应内容阶段（推算） | `Noto Serif SC` `static400` | `Noto Serif SC` `vf 400–700` | `Noto Serif SC` `vf 200–900` | `Noto Sans SC` `static400` | `Noto Sans SC` `vf 400–700` | `Noto Sans SC` `vf 100–900` | `LXGW WenKai` 静态推算（按实测 212.2 B/cp） |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **400 CJK** | 单页首屏摘要 | **74.0 KB** | 133.5 KB | 140.4 KB | **56.4 KB** | 98.8 KB | 106.4 KB | ~116 KB |
| **1,291 CJK** | 当前 5 篇（去死字后） | **234.9 KB** | 434.2 KB | 453.1 KB | **182.4 KB** | 325.0 KB | 348.2 KB | ~301 KB |
| **2,500 CJK** | ~15–20 篇手记 | **438.0 KB** | 817.1 KB | 848.7 KB | **337.8 KB** | 607.9 KB | 648.3 KB | ~552 KB |
| **3,500 CJK** | ~30–40 篇（一级字表量级） | **612.3 KB** | 1,154.8 KB | 1,191.4 KB | **466.7 KB** | 843.5 KB | 895.4 KB | ~759 KB |
| **5,000 CJK** | 50+ 篇（含生僻/专名） | **894.0 KB** | 1,684.5 KB | 1,736.9 KB | **669.6 KB** | 1,208.4 KB | 1,278.0 KB | ~1,070 KB |

> **关键实测洞见**：
> 1. **局部裁剪可变轴几乎不省体积**：把 `Noto Serif SC` 可变轴从 `200–900` 收窄到 `400–700`（`instantiateVariableFont(font, {"wght": (400, 700)})`），在 3,500 字规模下仅从 `1,191.4 KB` 降到 `1,154.8 KB`（仅省 **3.1%**），仍高达静态单字重 `612.3 KB` 的 **1.89×**。原因是保留任何非零字重区间都必须携带完整 `gvar` 轮廓增量表。
> 2. **静态单字重规模天花板清晰**：到 3,500–5,000 字时，仅 `Noto Serif SC`（正文）+ `LXGW WenKai`（元信息与引文）两套静态单文件即达 **1.37–1.96 MB**；若保留双字重（如 400 + 600）或 VF，单篇手记首屏拉取将突破 **2 MB**，直接威胁移动端 LO-FI 暖棉纸的「零等待首屏」定位。

### 1.3 分片粒度与 WOFF2 Brotli 压缩损耗实测

根据 [W3C WOFF File Format 2.0 规范](https://www.w3.org/TR/WOFF2/)，WOFF2 先对 `glyf`/`loca` 表执行内容感知的流重排预处理，再以单一 Brotli 字典整体熵编码。切分过多小包会重复携带 SFNT 表头与 `name`/`OS/2`/`hhea`/`GSUB`/`GPOS` 元数据，并削弱 Brotli 跨字形共享字典效率。

以下在 3,500 CJK（`Noto Serif SC static400`）规模下实测不同均匀分片数的总体积膨胀：

| 分片数 | 每片 CJK 字数 | 全分片总大小 | 相对单文件压缩损耗 | 单片平均大小 | 分片 0（含非汉字基线） |
| :---: | :---: | :---: | :---: | :---: | :---: |
| **1 片（单文件）** | 3,500 | 612.9 KB | 基准（0%） | 612.9 KB | 612.9 KB |
| **5 片** | 700 | 654.1 KB | **+6.7%** | 130.8 KB | 123.8 KB |
| **10 片** | 350 | 676.5 KB | **+10.4%** | 67.6 KB | 65.8 KB |
| **20 片** | 175 | 710.6 KB | **+15.9%** | 35.5 KB | 39.6 KB |
| **50 片** | 70 | 785.1 KB | **+28.1%** | 15.7 KB | 22.6 KB |

实测曲线清晰标出「甜点区」：**10–15 片（单片 50–70 KB）**，仅付出约 **+10–12%** 的压缩损耗，恰好与 `cn-font-split` 的默认 `chunkSize: 70 * 1024`（70 KB）一致；超过 50 片后压缩损耗快速升至 **+28%+**。

### 1.4 策略四维对比（面向国内直连 Caddy 2 `h1/h2` 托管）

依据 [W3C CSS Fonts Module Level 4](https://www.w3.org/TR/css-fonts-4/#unicode-range-desc)，浏览器仅在页面实际出现命中某条 `@font-face` 的 `unicode-range` 字符时才发起对应 WOFF2 下载；依据 [IETF RFC 9113（HTTP/2）](https://datatracker.ietf.org/doc/html/rfc9113) 与 HPACK（RFC 7541），在单条 TLS 1.3 + HTTP/2 连接上多路复用并发流不会触发 HTTP/1.1 队头阻塞。结合本站 [ADR-0001](../adr/0001-personal-site-dual-mode-and-static-hosting.md) 的香港 CN2 50 Mbps + `protocols h1 h2` 约束，三种方案对比如下：

| 评估维度 | 方案 1：单文件全站子集 | 方案 2：中粒度字频分片（`cn-font-split` / 10–15 片，推荐） | 方案 3：Google Fonts 式 100+ 超细切片 |
| :--- | :--- | :--- | :--- |
| **首屏单篇手记传输（3,500 字站，单篇 ~450 字）** | 必下全站 100%：`Serif` 612 KB + `Pen` ~759 KB ≈ **1.37 MB** | 按常用字频（如 `cn-font-split` 的简体字频 + $i^{1/3}$ 渐进分桶）仅命中前 3–6 个高频片：`Serif` ~200–350 KB + `Pen` ~150–250 KB（单篇实需约 **350–600 KB**，且首屏可见字最早落盘） | 单篇命中 8–15 个小片（~250–450 KB），但每片仅 15–30 KB，压缩损耗 +30% 以上且 CSS 声明本身达 15–30 KB |
| **新增一篇手记后的老访客缓存命中率** | **0%**（新增 1 个生僻字即改写整份文件；若无内容哈希还会与 Caddy `immutable` 冲突致缺字） | **90–99%**（若基于固定源字库按稳定字频表切分并仅保留站点命中的 `<blake3>.woff2` 分片，高频分片哈希跨版本完全不变，配合 Caddy `Cache-Control: public, max-age=31536000, immutable` 零重复传输） | **90–99%**（同上，分片边界固定则高频片永不失效） |
| **国内直连 HTTP/2 复用表现** | 1 个大流，受单包完整到达后才能首次渲染（`font-display: swap` 抖动期长） | 3–6 个 ~50–70 KB 并发流在单条 HTTP/2 连接上复用传输，HPACK 压缩请求头，首屏高频字先到先渲染，尾延迟更平滑 | 一次文章页并发 15–30 个极小请求，易抢占 HTML/JS/图片带宽优先级并触发多轮分批字形闪动（逐字跳变） |
| **OpenType 特性与字形连贯性** | 天然完整保留 `kern`/`liga`/`chws`/`halt` | `cn-font-split` 8.x 基于 Rust + HarfBuzz 显式分析 `GSUB`/`GPOS` 依赖并将强耦合字形锁定在同分片，避免破坏标点挤压与连字 | 需复杂共现聚类算法（Google 论文采用语料主题模型 + 遗传/模因算法）才能降低跨片概率，自建成本极高 |
| **工具链复杂度与维护成本** | 最低（`fontTools` ~100 行 Python）；无需 CSS 模板生成 | **中低**：引入 `cn-font-split` 8.x（Apache-2.0，Rust 预编译二进制经 npm `optionalDependencies` 分发，秒级完成，自动输出压缩区间后的 `result.css` 与 `<blake3>.woff2`，**要求 Node.js `>= 22`**）；或用现有 Python `fontTools` 维护「固定高频 2,500 字分 4 片 + 剩余动态 1–2 片」的极简双层切分 | 极高（需维护 ML 共现矩阵或照搬百余条 Google 分片配置） |
| **对旧手工首屏文件（`paper-entry.txt` / `orbit-entry.txt`）的影响** | 需手工维护才能保首屏，极易漂移 | **彻底淘汰手工词表**：高频分片自动覆盖首屏核心字，且各分片 `unicode-range` 严格互斥、0% 字节重复 | 同左 |

### 1.5 两项补充关键事实

1. **按字族角色作用域裁剪（独立于分片的立竿见影收益）**：
   当前 `main/scripts/subset_fonts.py` 将全站所有 1,627 字（含全部手记长文）一视同仁地塞进 `Noto Serif SC`、`Noto Sans SC` 与 `Pen (LXGW WenKai)` 三份文件。审计 `main/src/styles/real-reader.css`、`main/src/study/paper.css` 与 `main/vite.config.ts` 可知：
   - `Noto Serif SC` 承担正文与标题（需全量手记字集）；
   - `Pen (LXGW WenKai)` 承担元数据、副标题、书房便签、卡片摘要（实际远小于正文全集，若未来限制不用于长文正文则增长极慢）；
   - `Noto Sans SC` 在主站仅用于极少量交互控件、`#proof` 试演条与 404 导航按钮，却白白承载了全部 1,627 汉字（231.4 KB）；
   - `Brush (Ma Shan Zheng)` 仅用于品牌徽标、少量标题与 3D 书房画布字（约 170–220 字）。
   **结论**：即便在接入分片之前，仅区分「全站正文类字族」与「UI/题头受限字族」，就能让 50 篇规模下的总字体预算直接砍掉 1/3 以上。
2. **关于 W3C Incremental Font Transfer (IFT)**：
   经查阅 [W3C IFT 规范](https://www.w3.org/TR/IFT/)，截至 2026 年 10 月 13 日，IFT 仍处于 **Candidate Recommendation Draft（CRD）** 阶段，尚未在桌面与移动端主流浏览器全量默认普及。因此 2026–2028 年自托管中文字体的生产标准解法依然是 CSS Fonts Level 4 `unicode-range` 分片。

---

## 二、问题 B：Linux GitHub Actions 跨平台校验与可复现构建

### 2.1 两种 CI 架构模式对比

| 维度 | 模式 A：PR CI 仅做纯 `cmap` 零缺字确定性校验（必选门禁） | 模式 B：CI 内拉取上游开源字体可复现重裁（按需/手动任务） |
| :--- | :--- | :--- |
| **运行耗时** | **~0.25 s**（实测在当前主站 + 子站扫描源码并核验 5 份 WOFF2 `cmap` 仅 **244 ms**；`pip install fonttools[woff]` 命中 pip cache 后 < 2 s） | 首次冷拉取 4 套源 TTF（71.2 MB）+ 裁剪约 **20–45 s**；命中 `actions/cache` 后约 **5–15 s** |
| **外部网络依赖** | 仅安装 PyPI `fonttools[woff]`（可通过 `setup-python` 缓存或锁文件镜像）；**校验期零字体下载** | 构建期需从 GitHub Releases / Raw 拉取 71.2 MB 源字体（**仍满足线上运行时 100% 零 CDN**） |
| **对 Git 仓库体积的影响** | 零膨胀（不提交源 TTF；只提交裁剪后的 1–2 MB WOFF2 产物） | 同左（源 TTF 存放在 runner 临时目录 + `actions/cache`，绝不入 Git） |
| **缓存淘汰风险** | 无（无大文件缓存依赖） | GitHub Actions 官档规定单仓缓存默认上限 **10 GB**，且 **7 天未被访问自动淘汰**（LRU 驱逐）；个人站发版间隔常超 7 天，频繁 miss 时会回退重新下载 71.2 MB |
| **最适触发时机** | **每次 `push` / `pull_request` 强制执行**（与 `node scripts/check_guardrails.mjs --full` 并列） | **`workflow_dispatch` 手动触发 / 仅当内容变更且缺字校验失败时按需执行**，以及开发者本地跨平台（Windows / macOS / Linux）一键执行 |

**推荐组合（A + B 职责解耦）**：
1. **默认 PR / Push CI（强门禁）**：仅跑零缺字 + 资产一致性校验脚本（`scripts/check_fonts.py`），在 `ubuntu-latest` 上 2 秒内完成，拦截「改了文案/Markdown 却忘了重裁字体」「手工词表漂移」「OFL 许可缺失」「死字形比例超标」四类回归。
2. **跨平台重裁脚本（本地 + 可选 CI `workflow_dispatch`）**：引入声明式源字体清单（如 `scripts/font-sources.json`），锁定上游官方 URL + 精确 commit/tag + **SHA-256 校验和**；本地缓存到 `.cache/fonts/`（已 `.gitignore`），在 GitHub Actions 中通过 `actions/cache@v4`（或 `@v5`）以 `key: font-sources-${{ hashFiles('scripts/font-sources.json') }}` 缓存。开发者无论在 Windows、macOS 还是 Linux，无需手动找系统字体目录，一条命令即可跨平台复现同一套 WOFF2。

### 2.2 上游官方开源源字体锁定清单（全量仅 71.2 MB，全部 OFL-1.1）

经通过 GitHub API 直接核验上游官方仓库，当前主站与子站全部 4 套中文字体均有官方单文件 TTF 直链（**切忌下载 `notofonts/noto-cjk` 的全区多语言 ZIP 压缩包**——`03_NotoSerifCJK-TTF-VF.zip` 高达 234.47 MB、`02_NotoSansCJK-TTF-VF.zip` 高达 264.28 MB；也无需下载 59.90 MB 的 Pan-CJK `NotoSerifCJKsc-VF.ttf`，其 `Subset/` 子目录直接提供 23.96 MB 的简体中文子集 VF）：

| 站内角色 | 官方源仓库与锁定引用 | 单文件路径 / Asset | 精确大小 | 协议与 Web 分发授权 |
| :--- | :--- | :--- | :---: | :--- |
| `Noto Serif SC` | [`notofonts/noto-cjk`](https://github.com/notofonts/noto-cjk/releases/tag/Serif2.003) tag `Serif2.003`（commit `9b0f1436...`） | `Serif/Variable/TTF/Subset/NotoSerifSC-VF.ttf`（或 `google/fonts` `ofl/notoserifsc/NotoSerifSC[wght].ttf`，23.96 MB） | **23.96 MB** (25,125,232 B) | SIL OFL-1.1（允许子集化与自托管） |
| `Noto Sans SC` | [`notofonts/noto-cjk`](https://github.com/notofonts/noto-cjk/releases/tag/Sans2.004) tag `Sans2.004`（commit `523d033d...`） | `Sans/Variable/TTF/Subset/NotoSansSC-VF.ttf`（或 `google/fonts` `ofl/notosanssc/NotoSansSC[wght].ttf`，16.95 MB） | **16.95 MB** (17,773,132 B) | SIL OFL-1.1（允许子集化与自托管） |
| `Pen`（霞鹜文楷） | [`lxgw/LxgwWenKai`](https://github.com/lxgw/LxgwWenKai/releases/tag/v1.530) tag `v1.530` | `LXGWWenKai-Regular.ttf` | **24.73 MB** | SIL OFL-1.1 + 明确 `[ADDITIONAL PERMISSION]` 允许保留字名做 Web 字体子集化与 WOFF2 分发 |
| `Brush`（马善政楷书） | [`google/fonts`](https://github.com/google/fonts) commit `406197b9...` | `ofl/mashanzheng/MaShanZheng-Regular.ttf` | **5.59 MB** (5,857,936 B) | SIL OFL-1.1（补齐当前完全失管的 `brush.woff2`！） |
| **合计** | 4 套中文字体源 | 全部直链下载并做 SHA-256 校验 | **71.23 MB** | 100% 开源合规（须随站点附带 OFL 文本） |

*(注：`Cormorant Garamond` 与 `JetBrains Mono` 为拉丁文小包，分别仅 36.9 KB / 30.6 KB，极少变动，维持仓内静态提交并补齐 OFL 文本即可。)*

### 2.3 跨平台确定性与 Markdown 内容迁移适配要点

1. **字节级可复现性控制**：
   - 使用 `fontTools.subset` 时：在代码内显式设 `opts.recalc_timestamp = False`（避免写入当前时间戳到 `head.modified`），并在锁文件（如 `scripts/requirements-fonts.txt`）固定 `fonttools` 与 `brotli` 的精确版本号（因 [fontTools 官方文档](https://fonttools.readthedocs.io/en/latest/subset/) 指出不同版本 Brotli 编码器对同一 SFNT 可能产出不同字节流）。
   - 若 Phase 2 升级至 `cn-font-split` 8.x：其官方 README 明确承诺同一输入与配置在各 OS 下生成字节一致的分片与 `<blake3>.woff2` 指纹，但 CI 需将 Node.js 设为 `22+`（当前 `main/package.json` 使用 Vite 6、`subsites/xinggui/package.json` 使用 Vite 8，Node 22 LTS 均可兼容）。
2. **面向未来 Markdown（`.md`/`.mdx`）手记的统一扫描契约**：
   - 扫描扩展名扩展为：`*.md`, `*.mdx`, `*.ts`, `*.tsx`, `*.js`, `*.css`, `*.json`, `*.html`（排除 `node_modules/`、`dist/` 与镜像目录 `main/public/xinggui/`）；
   - **停止单调并集累加旧 WOFF2**：删除 `main/scripts/subset_fonts.py` L44–52 读取现有 `.woff2` 合并 `existing_cjk` 的逻辑，改为维护显式、受版本控制的 `scripts/font-baseline.txt`（覆盖 3D 画布动态拼接文案、时钟数字、日期单位与交互提示），避免已删文稿永久残留在字体中；
   - **解除 BMP 截断与窄区间断言**：把当前 `0x20 <= ord(c) <= 0xFFFF` 放宽至 `0x20 <= cp <= 0x10FFFF`（排除代理区 `0xD800–0xDFFF`），并将缺字断言覆盖全部实际需要的 CJK 区间——基本区 (`U+4E00–9FFF`)、扩展 A (`U+3400–4DBF`)、扩展 B+ (`U+20000–2A6DF`)、兼容汉字 (`U+F900–FAFF`)、中日韩标点 (`U+3000–303F`) 及全角标点 (`U+FF00–FFEF`)，并对动态符号缺失发出显式告警或强制失败。

---

## 三、问题 C：全仓字体资产清单与现存跨平台风险点

### 3.1 全仓 WOFF2 资产实测清单（基于 `fontTools.ttLib.TTFont` 逐文件解包）

#### A. 主站 `main/public/fonts/`（8 个 WOFF2，合计 `1,299,224 B` / **1,268.8 KB**；4 个 OFL 文本）

| 文件名 | 大小 (KB) | 轮廓 / VF | 总字形 | `cmap` 码位 | CJK 基本区 | 单码位字节 | 字体内部名称与版本 | OpenType 特性 (`GSUB` / `GPOS`) | 当前生成脚本 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- | :--- |
| `pen.woff2` | 371.2 | `glyf` / 静态 | 1,792 | 1,791 | 1,627 | 212.2 B | LXGW WenKai `v1.530` | `[]` / `chws,halt` | `main/scripts/subset_fonts.py`（缺失时静默跳过） |
| `noto-serif-sc-subset.woff2` | 297.4 | `glyf` / **静态 400** | 1,796 | 1,790 | 1,627 | 170.1 B | Noto Serif SC `v2.02` | `liga` / `halt,kern` | `main/scripts/subset_fonts.py` |
| `noto-sans-sc-subset.woff2` | 231.4 | `glyf` / **静态 400** | 1,795 | 1,790 | 1,627 | 132.4 B | Noto Sans SC `v2.04` | `liga` / `halt,kern` | `main/scripts/subset_fonts.py` |
| `paper-serif.woff2` | 145.6 | `glyf` / **VF 200–900** | 485 | 479 | 374 | 311.2 B | Noto Serif SC `v2.02` | `liga` / `halt,kern` | `main/scripts/entry_assets.py`（未随静态化重跑！） |
| `paper-pen.woff2` | 90.8 | `glyf` / 静态 | 480 | 479 | 374 | 194.2 B | LXGW WenKai `v1.530` | `[]` / `chws,halt` | `main/scripts/entry_assets.py` |
| `brush.woff2` | 64.9 | `glyf` / 静态 | 175 | 171 | 161 | 388.9 B | Ma Shan Zheng `v2.003` | `[]` / `kern` | **无脚本（完全失管）** |
| `cormorant-garamond-latin.woff2` | 36.9 | `glyf` / VF 300–700 | 373 | 229 | 0 | 165.0 B | Cormorant Garamond `v4.001` | `calt,ccmp,dnom,frac,liga,lnum,locl,numr,tnum` / `kern,mark,mkmk` | 预置静态文件（缺 OFL 文本） |
| `jetbrains-mono-latin.woff2` | 30.6 | `glyf` / VF 400–800 | 394 | 229 | 0 | 136.9 B | JetBrains Mono `v2.211` | `calt,ccmp,frac,locl` / `mark` | 预置静态文件（缺 OFL 文本） |

*附带许可文件：`Brush-OFL.txt`、`Pen-OFL.txt`、`noto-serif-sc-OFL.txt`、`noto-sans-sc-OFL.txt`（缺少 Cormorant Garamond 与 JetBrains Mono 的 OFL 文本）。*

#### B. 藏录子站 `subsites/xinggui/public/fonts/`（10 个 WOFF2，合计 `1,222,412 B` / **1,193.8 KB**；**0 个 OFL 文本**）

| 文件名 | 大小 (KB) | 轮廓 / VF | 总字形 | `cmap` 码位 | CJK 基本区 | 单码位字节 | 字体内部名称与版本 | 当前生成脚本 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| `noto-serif-sc-subset.woff2` | 407.0 | `glyf` / **VF 200–900** | 1,291 | 1,285 | 1,131 | 324.3 B | Noto Serif SC `v2.02` | `subsites/xinggui/scripts/subset_fonts.py` |
| `noto-sans-sc-subset.woff2` | 313.8 | `glyf` / **VF 100–900** | 1,290 | 1,285 | 1,131 | 250.1 B | Noto Sans SC `v2.04` | `subsites/xinggui/scripts/subset_fonts.py` |
| `orbit-serif.woff2` | 136.0 | `glyf` / VF 200–900 | 503 | 497 | 343 | 280.1 B | Noto Serif SC `v2.02` | `main/scripts/entry_assets.py` |
| `orbit-sans.woff2` | 103.7 | `glyf` / VF 100–900 | 502 | 497 | 343 | 213.6 B | Noto Sans SC `v2.04` | `main/scripts/entry_assets.py` |
| `catalog-serif.woff2` | 68.3 | `glyf` / VF 200–900 | 177 | 176 | 176 | 397.1 B | Noto Serif SC `v2.02` | `main/scripts/entry_assets.py` |
| `catalog-sans.woff2` | 53.3 | `glyf` / VF 100–900 | 177 | 176 | 176 | 310.4 B | Noto Sans SC `v2.04` | `main/scripts/entry_assets.py` |
| `cormorant-garamond-latin.woff2` | 36.9 | `glyf` / VF 300–700 | 373 | 229 | 0 | 165.0 B | Cormorant Garamond `v4.001` | 预置静态文件 |
| `cormorant-garamond-latin-ext.woff2` | 33.0 | `glyf` / VF 300–700 | 350 | 306 | 0 | 110.3 B | Cormorant Garamond `v4.001` | 预置静态文件 |
| `jetbrains-mono-latin.woff2` | 30.6 | `glyf` / VF 400–800 | 394 | 229 | 0 | 136.9 B | JetBrains Mono `v2.211` | 预置静态文件 |
| `jetbrains-mono-latin-ext.woff2` | 11.3 | `glyf` / VF 400–800 | 261 | 190 | 0 | 61.0 B | JetBrains Mono `v2.211` | 预置静态文件 |

### 3.2 脚本与手工资产依赖关系

| 脚本 / 清单文件 | 实际外部依赖 | 输入 → 输出 | 流水线接入现状 |
| :--- | :--- | :--- | :--- |
| `main/scripts/subset_fonts.py` | Python + `fontTools` + `brotli` + `C:\Windows\Fonts\Noto{Serif,Sans}SC-VF.ttf` + 可选 `LJWEN_WENKAI_TTF` | `main/{index.html,vite.config.ts,src/**,public/audio/vinyl/tracks.json}` + 旧 WOFF2 → `main/public/fonts/{noto-serif-sc-subset,noto-sans-sc-subset,pen}.woff2` | 仅手动运行；未接入 `build-all.ps1` 或守卫脚本 |
| `subsites/xinggui/scripts/subset_fonts.py` | Python + `fontTools` + `brotli` + `C:\Windows\Fonts\Noto{Serif,Sans}SC-VF.ttf` | `subsites/xinggui/{index.html,src/**,scripts/asset_manifest.json}` → `subsites/xinggui/public/fonts/noto-{serif,sans}-sc-subset.woff2` | 仅手动运行；未接入构建与守卫 |
| `main/scripts/entry_assets.py` | Python + `fontTools` + `brotli` + **`Pillow`** + `main/scripts/paper-entry.txt` + `subsites/xinggui/scripts/orbit-entry.txt` | 从**已生成的两站全量 WOFF2** 二次裁剪出 `paper-{pen,serif}`、`orbit-{serif,sans}`、`catalog-{serif,sans}`，写出 `subsites/xinggui/src/entry-fonts.css`，**并顺带把子站 `*.webp` 缩成 512px 预览图** | **完全未在 `CODING_STANDARDS.md` 或 `build-all.ps1` 中提及**，强耦合图片处理与字体处理 |

### 3.3 已实测验证的 10 项跨平台脆弱点与现存缺陷

| 级别 | 编号与风险项 | 实测证据与位置 | 影响 |
| :---: | :--- | :--- | :--- |
| **P0** | **1. 硬编码 Windows 路径 + `pen.woff2` 静默跳过** | `main/scripts/subset_fonts.py` L60–73、`subsites/xinggui/scripts/subset_fonts.py` L45–48 硬编码 `C:\Windows\Fonts\Noto{Serif,Sans}SC-VF.ttf`（无环境变量覆写）；`LXGWWenKai-Regular.ttf` 实测在当前本机 `C:\Windows\Fonts` 即不存在，脚本仅打印 `WARNING` 并以退出码 `0` 静默跳过 `pen.woff2` | Linux CI 100% 无法运行；本地未设 `LJWEN_WENKAI_TTF` 时 `pen.woff2` 会悄悄过时缺字 |
| **P0** | **2. `brush.woff2` 完全失管且已发生实机缺字混排** | `brush.woff2`（Ma Shan Zheng v2.003）用于 `main/src/study/{lettering.js,bench.js,desk.js,paper.css}` 与 `main/src/styles/{real-reader.css,reverie-desk.css}`，无任何脚本生成或校验；实测 `lettering.js:73` 的「写信给我」中 **`写`、`给`、`我` 三字缺失**（`brush.woff2` 仅含 `信`），`罗竣文 · 空想先生` 缺 `·`，`下一站 SUB 1:20` 缺 `S,U,B,:,2,0` | 3D 书房信纸标题与 UI 题头出现毛笔字与文楷同词混排 |
| **P0** | **3. `paper-serif` (VF) 与 `noto-serif-sc-subset` (静态 400) 字重分裂** | `main/scripts/subset_fonts.py` L93 将 `noto-serif-sc-subset.woff2` 实例化为静态 `wght=400`，但 `paper-serif.woff2` 未经同步重跑仍是 `wght 200–900` VF；且 `main/src/styles.css` L8–19 与 `main/vite.config.ts` L31–32 仍声明 `font-weight: 400 700`。依 W3C CSS Fonts 4，静态字声明区间会抑制浏览器合成加粗，而 `real-reader.css` 使用了 `400/500/600/700` 四档字重 | 同一行 `500`/`600` 标题中，命中 `paper-serif` 的 374 字渲染为真实中粗，落入 `noto-serif-sc-subset` 的其余字变为 `400` 常规细体 |
| **P1** | **4. 主站与子站「首屏子集 × 全量底包」严重重复传输** | ① `main/`：`paper-serif`（145.6 KB）+ `paper-pen`（90.8 KB）的 479 码位 **100% 重复**于 `noto-serif-sc-subset` + `pen.woff2`，阅读任意手记页即多下载 **236.4 KB**；且手工清单 `paper-entry.txt` 已缺 `essays.ts` 标题/元信息中的 47 字。② `xinggui/`：`entry_assets.py` 未从底包扣减已拆出的字符，`noto-serif-sc-subset.woff2`（407.0 KB）中 **52.4%（673/1,285 码位）与 `orbit`/`catalog` 重复**，触发底包时单字族累计下载 611 KB | 破坏首屏拆分初衷，长文阅读与子站深页流量倒挂 |
| **P1** | **5. 无哈希固定 URL 与 Caddy `immutable` 缓存冲突** | 全部 WOFF2 均为固定无指纹路径（如 `/fonts/noto-serif-sc-subset.woff2`），重裁字体后 URL 不变 | 若 Caddy 对 `*.woff2` 配置长效 `Cache-Control: immutable`，老访客长期命中旧字库，新文章新增字直接退回系统字体 |
| **P1** | **6. 单调并集累加已产生 20.7% 死字形堆积** | `main/scripts/subset_fonts.py` L44–52 读取旧 WOFF2 并集累加，当前主站三套中文字体均含 1,627 CJK，而源码 + `BASELINE` 仅需 1,291 字，**336 字（20.7%）为历史删稿残留死字形**（占约 182 KB 冗余体积） | 长期写作改稿后体积只增不减 |
| **P1** | **7. 扫描盲区、BMP 截断与非 CJK 符号静默丢失** | 两份脚本均不扫 `.md`/`.mdx`；`<= 0xFFFF` 截断 CJK Ext B+ 与 Emoji；断言只查 `0x4E00–0x9FFF`，实测主站 `BASELINE` 中的 `⅓`、`▸`、`◂` 与源码中的 `⌄` 已在 `noto-serif-sc-subset.woff2` 中静默缺失 | 迁移 Markdown 手记会直接漏字；生僻字与排版符号静默回退 |
| **P2** | **8. `entry-fonts.css` 未做区间合并 + 脚本职责耦合** | `main/scripts/entry_assets.py` L48 把 `unicode-range` 逐码位展开（`U+20,U+21,...` 而非 `U+20-7E`），使 `subsites/xinggui/src/entry-fonts.css` 膨胀到 **18.3 KB**（18,773 B）；且同一脚本混入了 `Pillow` 缩略图生成 | 增加 CSS 体积与维护隐性耦合（改图片要装 `fontTools`，改字体要装 `Pillow`） |
| **P2** | **9. OFL 1.1 许可证随包不完整** | `main/public/fonts/` 缺少 `Cormorant Garamond`、`JetBrains Mono` 的 OFL 文本；`subsites/xinggui/public/fonts/` 缺少**全部** 4 套字体的 OFL 文本 | SIL OFL 1.1 要求随再分发字体附带版权声明与许可文本，存在开源合规瑕疵 |
| **P2** | **10. 子站 VF 冗余开销与未用依赖** | `xinggui` 保留完整 `wght 100–900` / `200–900` VF（仅 1,131 字即占 720.8 KB，且 `entry-fonts.css` 实际仅声明 `400 700` / `400 600`）；此外 `subsites/xinggui/package.json` 含未在任何源码引用的 `@fontsource-variable/geist` | 子站字体包体积比静态化方案大近 2 倍 |

---

## 四、分阶段落地建议（供后续架构决策与实现票承接）

### Phase 1：跨平台确定性基线 + 现存缺陷止血（立即收益，适配 Markdown 迁移）
1. **建立 CI 零缺字硬门禁（`scripts/check_fonts.py`）**：纳入 `.md`/`.mdx` 扫描、解除 BMP 截断、覆盖全部 CJK 扩展与标点区、校验 `brush.woff2` 与 OFL 许可文件存在；接入 GitHub Actions `ubuntu-latest`（耗时 < 1 s，零源字体下载）。
2. **源字体跨平台声明化（`scripts/font-sources.json` + 统一 `scripts/build_fonts.py`）**：废除 `C:\Windows\Fonts` 硬编码与 `pen.woff2` 静默跳过，改为锁定上游官方 4 套单文件 TTF（71.2 MB）+ SHA-256 校验，本地落盘 `.cache/fonts/`、CI `workflow_dispatch` 挂 `actions/cache@v4`；显式设 `recalc_timestamp=False` 并锁定 `fonttools` + `brotli` 版本。
3. **移除单调并集死字形 + 修复字重与重复底包**：
   - 删除读取旧 WOFF2 累加逻辑，改由显式 `scripts/font-baseline.txt` 守护动态/画布文案，立即消除 336 个死字形（省 ~182 KB）；
   - 将 `brush.woff2` 纳入统一构建，补齐 `lettering.js` 缺失字；
   - 统一主站 `Noto Serif SC` 字重策略（若维持静态 `400`，CSS 改为 `font-weight: 400` 恢复正常字重行为并重跑同步 `paper-serif`；若需真粗体标题，可额外输出仅覆盖标题字集的 `600` 小静态子集，远比整份 VF 轻）；
   - 拆分 `main/scripts/entry_assets.py` 中的 Pillow 缩略图逻辑，压缩 `entry-fonts.css` 的连续 `unicode-range` 区间并从底包扣减已拆分码位；
   - 补齐 `main/` 与 `subsites/xinggui/` 全部字体的 OFL-1.1 许可文件，清理无用的 `@fontsource-variable/geist`。

### Phase 2：20–50 篇手记规模化演进（`unicode-range` 中粒度分片 + 不可变缓存）
当全站不重复汉字跨过 **~2,200–2,500 字**（约 15–20 篇手记）门槛时：
1. 对正文主力字族（`Noto Serif SC`、`Pen`）切换为 **基于字频的 10–15 片 `unicode-range` 分片（单包目标 50–70 KB）**，推荐直接采用 [`cn-font-split` 8.x](https://github.com/KonghaYao/cn-font-split)（Rust + HarfBuzz，自动产出互斥 `<blake3>.woff2` 与合并区间后的 CSS，**要求 Node.js `>= 22`**）；
2. 对固定源字库按稳定字频表切分，构建阶段只发布站点（及常用基础包）实际命中的分片文件——确保新增文章时 **90–99% 高频分片哈希不变**；
3. 将字体 URL 通过 Vite 资产管线或构建期哈希指纹纳入内容寻址（如 `/fonts/<name>.<hash>.woff2`），使 Caddy 2 的 `Cache-Control: public, max-age=31536000, immutable` 既安全无旧缓存缺字风险，又最大化回访命中率；
4. 彻底下线手工维护的 `paper-entry.txt` 与 `orbit-entry.txt`，由字频首片自然承担首屏极速渲染。

---

## 五、一手规范与官方仓库参考来源

1. **W3C CSS Fonts Module Level 4**（`@font-face` `unicode-range`、`font-weight` 范围描述符与 `font-synthesis`）：https://www.w3.org/TR/css-fonts-4/
2. **W3C WOFF File Format 2.0**（`glyf`/`loca` 内容感知预处理与 Brotli 整体压缩）：https://www.w3.org/TR/WOFF2/
3. **W3C Incremental Font Transfer (IFT)**（Candidate Recommendation Draft, 2026-10-13）：https://www.w3.org/TR/IFT/
4. **IETF RFC 9113 — HTTP/2**（单连接流多路复用与 HPACK 头部压缩）：https://datatracker.ietf.org/doc/html/rfc9113
5. **fontTools 官方文档 — `fontTools.subset` & `varLib.instancer`**（`--flavor=woff2`、`--layout-features`、`--no-recalc-timestamp`）：https://fonttools.readthedocs.io/en/latest/subset/ 与 https://pypi.org/project/fonttools/
6. **cn-font-split 8.0 官方仓库与文档**（Rust/HarfBuzz 架构、`chunkSize` 70 KB 默认值、`<blake3>.woff2` 跨平台指纹与 Node `>= 22` 要求）：https://github.com/KonghaYao/cn-font-split
7. **Noto CJK 官方发布仓**（`Serif2.003` / `Sans2.004` 与 `Subset/Noto{Serif,Sans}SC-VF.ttf`）：https://github.com/notofonts/noto-cjk/releases
8. **Google Fonts 官方字体仓**（`ofl/notoserifsc`、`ofl/notosanssc`、`ofl/mashanzheng` 与 `upstream_info.md`）：https://github.com/google/fonts
9. **LXGW WenKai（霞鹜文楷）官方发布仓与 OFL-1.1 附加许可**：https://github.com/lxgw/LxgwWenKai/releases/tag/v1.530
10. **GitHub Actions `actions/cache` 官方文档**（10 GB 默认容量上限、7 天未访问淘汰与不可变键匹配）：https://docs.github.com/en/actions/writing-workflows/choosing-what-your-workflow-does/caching-dependencies-to-speed-up-workflows 与 https://github.com/actions/cache
11. **Caddy 2 官方文档**（`file_server`、`header Cache-Control` 与 `protocols h1 h2`）：https://caddyserver.com/docs/caddyfile/options
12. **中华人民共和国教育部 / 国家语委《通用规范汉字表》（2013）**：一级字表 3,500 字（承接《现代汉语常用字表》2,500 常用字 97.97% + 1,000 次常用字 1.51% = 99.48% 语料覆盖率基准）。

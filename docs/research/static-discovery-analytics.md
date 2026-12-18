# 纯静态站点可发现性与零侵入观测方案调研

> **关联议题**：`Luo1208/ljwen-site#8`  
> **适用基线**：[ADR-0001](../adr/0001-personal-site-dual-mode-and-static-hosting.md)（纯静态无状态 Caddy 2 托管、零数据库、国内直连零墙外阻断、零入口脱敏红线）、[ADR-0002](../adr/0002-v2-3d-study-production-architecture.md)（Vite 6 + React 19 + Three.js 动态分割双模式架构）  
> **代码核验基线**：`main/package.json`（`vite@^6.3.5`、`react@^19.1.0`、`react-dom@^19.1.0`）、`main/vite.config.ts`、`main/index.html`、`main/src/App.tsx`、`main/src/components/RealPaperReader.tsx`、`main/scripts/check-production.mjs`

---

## 执行摘要（TL;DR）

在严格守住 ADR-0001（零外域、零数据库、国内直连、5 分钟可重建）与 ADR-0002（LO-FI 0 字节 3D 资产、零闪屏、HI-FI ↔ LO-FI 无重载往返）前提下，调研结论与推荐路线如下：

1. **订阅与索引元数据（零新增依赖，P0 即可落地）**：为 `main/src/data/essays.ts`（及可选 `works.ts`）补齐稳定日期字段 `publishedAt` / `updatedAt`，直接在 `main/vite.config.ts` 现有 `staticRouteStubsPlugin().closeBundle()` 内零依赖生成 `rss.xml` + `atom.xml`、`sitemap.xml`（仅列规范 URL，剔除 `/works/`、`/notes/` 别名与 `?reading=1` 参数路由）、`robots.txt` 及全站绝对 URL `<link rel="canonical">`。
2. **Open Graph / 分享卡片（禁用 SVG，100% 自托管位图）**：所有静态路由 `<head>` 烘焙独立 OG 与 Twitter Card 元标签；`og:image` **必须使用 1200×630 PNG/JPEG**（X、Meta、Discord、Slack、微信等均不渲染 SVG，且 JPEG/PNG 跨端兼容优于 WebP）。短期零依赖直接从现有烘焙图 `reading-lamplit.webp` / `entry_threshold_still.webp` 派生 1–2 张静态 JPEG 分享图；后续如需逐篇标题卡，优先复用仓库已有的 Playwright Chromium 离线脚本或引入 `satori` + `@resvg/resvg-js`（仅作开发期/构建期工具）。需诚实认知：微信内页右上角菜单转发依赖公众号后端 JS-SDK 签名，与纯静态架构互斥，静态 OG 仅能提供跨平台完整卡片与微信兜底。
3. **`档案阅读模式（LO-FI）` 正文静态预渲染**：**根路径 `/` 必须保持双模式空壳**（保护桌面 `ThresholdEntry` 预览与 `< 960px`/WebGL2 动态分流）。对于 LO-FI 洁净路由（`/about/`、`/posts/*`、`/work/*`、`/cabinet/`、`/online/`），相比引入元框架，存在两条零运行时迁移路径：
   - **推荐近期落地（方案 B）**：构建期由纯 TS 模板直接基于 `essays.ts` / `works.ts` 向洁净路由 `#root` 注入与 `.real-reader-root` 一致的语义静态正文 HTML，客户端沿用 `createRoot` 挂载接管——**零新增依赖、零水合崩溃面**，立即解决非 Google 爬虫（百度、AI 爬虫、链接展开器、`curl`、阅读模式）看到空壳的问题。
   - **可选演进（方案 C）**：按 Vite 官方 `vite build --ssr` + React 19 内置 `react-dom/server` (`renderToString`) + `hydrateRoot` 对 LO-FI 洁净路由做真水合，同样零新增 npm 依赖，但须先消除下文实码审计列出的 **6 处浏览器全局与水合失配点**（含 `localStorage` 暗夜主题闪屏、阅读进度书签、`Cabinet.tsx:6`、`readerBridge.ts:98` 等）。
4. **零侵入访问观测**：
   - **首选（如需观测）**：**Caddy 2 源站结构化 JSON 访问日志（源头 `ip_mask` 掩码 + 剥离敏感请求头 + 30 天自动滚动）+ 本地按需经 SSH 离线跑 GoAccess（`--log-format=CADDY`）或微型脚本**。客户端 0 字节、0 Cookie、0 外部域名、不受广告拦截影响、不暴露任何公网后台，且可天然借 `/models/*.glb.gz` 与 `/rss.xml` 请求洞察 HI-FI/LO-FI 分流比与 RSS 订阅量。
   - **次选（若暂无观测诉求）**：维持现状（彻底 0 观测脚本与 0 日志分析）。
   - **不推荐**：**Cloudflare Web Analytics（JS 信标）** 直接违反 ADR-0001 零外链红线及 `main/scripts/check-production.mjs` 的零外域请求硬断言（加载 `static.cloudflareinsights.com` 并上报 `cloudflareinsights.com/cdn-cgi/rum`），免费账户不走 Cloudflare China Network 存在大陆跨境超时风险且易被广告拦截器屏蔽；**Cloudflare Zone HTTP 边缘分析** 仅支持橙云代理模式，与当前香港 CN2 直连的 DNS-only（灰云）架构互斥。

---

## 1. 现状代码基线审计

核查 `main/vite.config.ts`、`main/index.html`、`main/src/lib/readerBridge.ts` 与 `main/src/data/readerContent.ts` 发现以下影响可发现性与预渲染的既有约束：

1. **静态路由与重复 URL 现状**：`main/vite.config.ts:102-135` 目前输出 1 个根 `index.html` + 17 个目录路由 `index.html` + `404.html`，外加独立子站 `/xinggui/index.html`（共 20 个 HTML 产物）。其中：
   - 规范路径共 **17 个**：`/`、`/about/`、`/work/`、5 个 `/work/<slug>/`、`/posts/`、5 个 `/posts/<slug>/`、`/cabinet/`、`/online/`、`/xinggui/`；
   - 存在 **2 个历史别名目录**：`/works/`（同 `/work/`）与 `/notes/`（同 `/posts/`）；
   - `main/src/lib/readerBridge.ts:97-105` 的 `buildReaderUrl()` 生成的是查询参数链接 `/?reading=1&doc=post&slug=...`，导致 `RealPaperReader` 内部 `<a href>` 指向参数版 URL 而非规范目录路径，会稀释爬虫的规范信号与站内权重传递。
2. **数据契约缺少稳定时间戳**：`main/src/data/readerContent.ts:18-37` 中 `Essay` 与 `Work` 接口均无 `publishedAt` / `updatedAt` 字段。这会直接阻塞 RFC 4287（Atom 必填 `<updated>`）及 Google Sitemap `<lastmod>` 的可信度要求。
3. **生产验收的零外域硬门禁**：`main/scripts/check-production.mjs:69,76,96,138,193,220` 在移动端、静态路由与桌面 HI-FI 测试中均硬断言 `assert.deepEqual(external, [], 'External requests forbidden')`，任何客户端第三方外域脚本都会直接触发生产验收失败。

---

## 2. 问题 A：纯静态站点可发现性与预渲染调研

### 2.1 RSS 2.0 / Atom 1.0、`sitemap.xml`、`robots.txt` 与 `canonical`

四项基础设施均属于纯文本/XML 静态产物，**无需任何第三方 npm 包**，直接在 `main/vite.config.ts` 的 `staticRouteStubsPlugin().closeBundle()` 中复用已导入的 `essays`、`works` 数据即可在毫秒级确定性生成。

| 产物 | 权威规范与核心要求 | 针对 `ljwen.com` 的实现约束 |
| :--- | :--- | :--- |
| **Atom 1.0 (`/atom.xml`)** | **RFC 4287**：`<feed>` 与每条 `<entry>` 均**必须**包含唯一 `<id>`（永久 IRI）、`<title>` 与 `<updated>`（RFC 3339 时间戳，如 `2026-04-10T00:00:00+08:00`），且需至少声明一个 `<author>`；支持 `<content type="html">` 全文输出与 `xml:lang="zh-CN"`。 | 须先在 `Essay` 数据契约新增稳定 `publishedAt`（及可选 `updatedAt`），严禁拿构建时 `new Date()` 充数（否则每次发版都会触发阅读器全量重复未读）。`<id>` 固定使用规范链接 `https://ljwen.com/posts/<slug>/`。 |
| **RSS 2.0 (`/rss.xml`)** | **RSS Advisory Board 2.0 规范**：`<channel>` 必填 `<title>`、`<link>`、`<description>`；每条 `<item>` 至少含 `<title>` 或 `<description>`，推荐补 `<guid isPermaLink="true">`、RFC 822 `<pubDate>`、Atom 命名空间 `<atom:link rel="self">` 与 `<content:encoded>` 全文 HTML。 | 与 Atom 共享同一渲染函数（约 60–80 行纯 TS），将段落内 `**bold**` 与 `` `code` `` 转为 `<strong>`/`<code>`，并在含 `plate` 的章节末尾附一行纯文本提示链接回网页交互图版。在 `<head>` 暴露自动发现标签：`<link rel="alternate" type="application/rss+xml" ...>` 与 `application/atom+xml`。 |
| **`sitemap.xml`** | **Sitemaps.org Protocol 0.9** & **Google Search Central**：UTF-8 编码、绝对 URL `<loc>`（单文件上限 50,000 URL / 50 MB）。Google 明确声明**忽略 `<priority>` 与 `<changefreq>`**，仅在 `<lastmod>` 持续且可验证准确时才用于调度重抓。 | **仅收录 17 个规范 URL**（含 `/xinggui/`），**严禁收录** `/works/`、`/notes/`、`/404.html` 及 `?reading=1` 查询变体。有明确 `updatedAt`/`publishedAt` 的手记/造物才写 `<lastmod>`，无稳定日期的聚合页宁缺勿伪造。 |
| **`robots.txt`** | **RFC 9309**：`User-agent: *` + `Allow: /`，并在末尾附 `Sitemap: https://ljwen.com/sitemap.xml`（RFC 9309 §2.2.4 允许非核心扩展记录且不打断规则组）。Google JS SEO 文档强调**切勿屏蔽 `/assets/*.js` 或 CSS**，否则无法渲染页面。 | 若不希望搜索引擎抓取低价值查询参数，可用 `Disallow: /*?reading=` 抑或保持放行并依赖 `<link rel="canonical">` 收敛（后者更安全，避免外链指向 `?reading=1` 时变成“无摘要索引”）。 |
| **`<link rel="canonical">`** | **Google Search Central（整合重复网址）**：必须使用**绝对 HTTPS URL**，规范页指向自身（带尾部斜杠 `/` 与 Caddy 目录语义对齐），别名页指向主规范 URL。 | `/works/index.html` 输出 `canonical` → `https://ljwen.com/work/`（可叠 `<meta name="robots" content="noindex, follow">`）；`/notes/index.html` → `https://ljwen.com/posts/`；根 `index.html` → `https://ljwen.com/`。同时建议将 `buildReaderUrl()` 改为输出洁净路径（如 `/posts/<slug>/`）而非 `/?reading=1&doc=post&slug=...`，令站内链接与规范 URL 统一。 |

> **Caddy 静态托管细节**：Caddy 2 基于 Go 标准库默认能为 `.xml` / `.txt` 返回正确 MIME；需确认线上 `Caddyfile` 缓存策略中，`rss.xml`、`atom.xml`、`sitemap.xml`、`robots.txt` 走短缓存（如 `max-age=3600` 或 `no-cache`），切勿落入静态哈希资源的 `immutable` 长缓存规则。

---

### 2.2 Open Graph / Twitter Card 元标签与 100% 自托管分享图

所有社交与 IM 抓取器（`Twitterbot`、`facebookexternalhit`、`Discordbot`、`Slackbot`、`TelegramBot`、飞书、iMessage 等）**均不执行 JavaScript**，因此必须由 `main/vite.config.ts` 在构建期为每条静态路由写入专属 `<head>` 元标签：

- **必选与推荐标签**（依据 `ogp.me`、X Cards 与 Meta 分享文档）：
  - 基础 OG：`og:type`（首页与栏目页为 `website`，手记详情为 `article`）、`og:site_name`（`空想阁 · LJWen`）、`og:locale`（`zh_CN`）、`og:url`（绝对规范 HTTPS URL）、`og:title`、`og:description`、`og:image`（绝对 HTTPS URL）、`og:image:width`（`1200`）、`og:image:height`（`630`）、`og:image:type`、`og:image:alt`；
  - 文章扩展：`article:published_time`、`article:tag`；
  - Twitter/X：`twitter:card`（`summary_large_image`）、`twitter:title`、`twitter:description`、`twitter:image`、`twitter:image:alt`。

#### 图片格式与平台兼容硬红线

| 格式 | X / Twitter | Meta / WhatsApp | Discord / Slack / Telegram | 微信（外链 / 复制链接） | 结论 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **SVG** | **不支持** | **不支持** | **不支持** | **不支持** | **严禁用于 `og:image`**（不可复用站点 SVG 图标作分享图） |
| **WebP** | 支持 | Facebook 支持；部分 IM/旧版客户端不稳定 | 多数支持 | 兼容性参差 | 站内正文纹理继续用 WebP；**分享图不建议仅给 WebP** |
| **PNG / JPEG** | **推荐**（≤ 5 MB，推荐 2:1 / 1.91:1） | **推荐**（1200×630，≤ 8 MB，建议 < 1 MB） | **全支持** | **最稳妥**（缩略图建议压在 100–300 KB 内） | **首选 1200×630 PNG（文字卡片）或 JPEG（实景光影）** |

> **微信分享卡片边界声明（基于微信开放文档 JS-SDK）**：在微信内置浏览器点右上角「转发给朋友 / 朋友圈」时，微信客户端官方仅认可通过已备案公众号服务端签名调用 `wx.config` + `wx.updateAppMessageShareData({ title, desc, link, imgUrl })` 渲染自定义卡片。这需要动态签名接口与 ICP 备案公众号，**与 ADR-0001 纯静态无状态零后台架构直接冲突**。在不接入微信 JS-SDK 的纯静态前提下，配置规范的 `<title>`、`description` 与绝对 HTTPS JPEG/PNG `og:image` 可覆盖 X、Discord、Slack、Telegram、iMessage、飞书、Notion 等全部标准 Open Graph 平台，并在微信部分直发/复制链接抓取兜底场景下提供规范标题与封面。

#### 自托管静态分享图的三种低依赖生成方案对比

| 方案 | 新增依赖 | 产物与视觉表现 | 维护成本与风险 |
| :--- | :--- | :--- | :--- |
| **方案 1：复用现有 3D 定格图转静态 JPEG（推荐 MVP）** | **0 新增依赖**（一次性由现有 `reading-lamplit.webp` 1440×810 / `entry_threshold_still.webp` 与 `/xinggui/` 截图裁压为 1200×630 JPEG，存入 `main/public/og/`） | 1–2 张高质感暗夜书房实景图 + 每页独立 `og:title` / `og:description`；单张约 90–160 KB。 | 最低；新增手记/造物零额外步骤，完全贴合仓库现有视觉世界。 |
| **方案 2：离线 Playwright Chromium 模板渲染（推荐进阶）** | **0 新增 npm 依赖**（仓库 `main/scripts/check-production.mjs` 已依赖 Playwright Chromium，直接复用） | 将暖棉纸底色、朱砂印章、本地 `noto-serif-sc-subset.woff2` 与 `Cormorant Garamond` 写成 1200×630 HTML 模板，脚本按 `essays.ts`/`works.ts` 截图输出 `main/public/og/<slug>.png`（或 JPEG）。 | 低；与 `subset_fonts.py` 同属“文案变更后按需跑一次”的离线资产生成流程，不拖慢日常 `vite build`，且 100% 复现 OKLCH 字体排印。 |
| **方案 3：`satori` + `@resvg/resvg-js` 构建期生成** | 2 个 devDependencies（含 Rust N-API 原生二进制 `@resvg/resvg-js`） | JSX 子集 → SVG → PNG，可在 `vite build` 内毫秒级批量生成每页分享图。 | 中；Satori 虽已在较新版本支持 WOFF2，但历史封装版本及部分字体解析存在 `Unsupported OpenType signature wOF2` 坑点，且 Satori 仅支持 Flexbox CSS 子集，需额外维护一套布局代码并核验 Linux/Windows 双端字体加载路径。 |

---

### 2.3 `档案阅读模式（LO-FI）` 正文静态预渲染 vs 轻壳路由

#### 为什么不能对根路径 `/` 做预渲染？

查看 `main/index.html:17-92` 与 `main/src/App.tsx:111-126`：
- 根路径 `/` 是动态双模式入口：`<head>` 内联脚本在首帧按 `window.innerWidth < 960` 与 WebGL2 硬件能力实时判定 `data-boot-mode='lofi'` 还是桌面 HI-FI，随后 `index.html:79-92` 的同步内联脚本会在桌面 HI-FI 下向 `<div id="root">` 注入 `<img class="threshold-still-img">` 作为跨界入室零白屏底图。
- 若将 LO-FI 内容预渲染进根 `/index.html` 的 `#root`，桌面端高配硬件首次访问 `/` 时会先闪出纸本文字再被 3D 书房覆盖，直接破坏「跨界入室（Threshold Entry）」与零闪屏体验。
- **硬边界**：无论选择哪种预渲染方案，**仅适用于 LO-FI 洁净目录路由**（`/about/`、`/posts/`、`/posts/<slug>/`、`/work/`、`/work/<slug>/`、`/cabinet/`、`/online/`），**根路径 `/` 必须保持现有双模式微脚本与空壳 `#root`**。

#### `RealPaperReader` 子树实码 SSR / 水合风险审计

针对 `main/src/main.tsx`、`main/src/components/RealPaperReader.tsx` 及其直接依赖树做逐行静态审计，共发现 **7 处实际阻断或水合失配点**：

| # | 源码位置 | 现状实现 | 若走 `renderToString` + `hydrateRoot` 的后果 | 必要改造 |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `main/src/study/desk.js:7,11,12,40` | 由 `main.tsx:7` 顶层导入，模块执行即读写 `location.href`、`history.replaceState`、`document.documentElement`、`window.demo`。 | Node SSR 直接抛 `ReferenceError`。 | SSR 入口须独立（如 `entry-server.tsx`），绕过 `main.tsx` 与 `desk.js`。 |
| 2 | `main/src/components/Cabinet.tsx:6` | 模块顶层 `const available = !!document.querySelector('meta[name="study-site"]...')`。 | 导入即抛 `ReferenceError: document is not defined`。 | 改用 Vite `define` 注入构建期布尔常量（如 `__HAS_XINGGUI__`）或移入组件 `useEffect`。 |
| 3 | `main/src/lib/readerBridge.ts:98` | `buildReaderUrl()` 内部执行 `new URL(window.location.href)`，且在 `RealPaperReader.tsx:160` 渲染期间直接调用。 | Node SSR 抛 `ReferenceError: window is not defined`。 | 改为纯字符串函数（直接拼规范路径 `/posts/${slug}/` 或 `/?reading=1...`，不碰 `window`）。 |
| 4 | `main/src/components/RealPaperReader.tsx:97` | 渲染体内直读 `history.state?.deskDepth ? '回到书房' : '进书房'`。 | Node SSR 抛 `ReferenceError: history is not defined`。 | 改为 `typeof history !== 'undefined'` 并在首帧统一输出 `'进书房'`（洁净直链访问本就无 `deskDepth`）。 |
| 5 | `main/src/components/RealPaperReader.tsx:86-87` 与 `real-reader.css:32-65` | `useState(loadReaderTheme)`、`useState(readAllProgress)` 首次渲染直读 `localStorage`；同时 `.real-reader-root` 默认覆盖亮色 CSS 变量，需 `.is-dark` 才切暗色。 | **双杀**：① 暗夜回访读者在 JS 水合前遭遇亮色暖棉纸闪屏；② `hydrateRoot` 因服务端 `'light'`/`{}` 与客户端 `'dark'`/书签进度不一致触发 React 19 hydration mismatch 报错（含 `is-dark`、`is-pinned`、`已读 XX%`、`aria-pressed`）。 | ① CSS 补充 `html[data-boot-theme='dark'] .real-reader-root` 与 `.is-dark` 共享暗夜变量（JS 加载前即暗夜零闪屏）；② `theme` 与 `progress` 改用 `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)` 或延迟至 `useEffect` 同步。 |
| 6 | `main/src/components/RealPaperReader.tsx:100,118` | 两个 `useLayoutEffect` 钩子。 | `renderToString` 输出 React SSR 告警。 | 改用 `useIsomorphicLayoutEffect`（Node 下回退 `useEffect`）。 |
| 7 | `main/src/components/WorkTools.tsx:48` | `useState(() => prefersReducedMotion())` 首次渲染读取 `window.matchMedia`。 | 开启系统「减弱动态效果」的访客在 `hydrateRoot` 时暂停按钮状态失配。 | 初始态固定 `false`，在 `useEffect` 中同步 `prefersReducedMotion()`。 |

#### 三种静态输出策略横向对比（零框架迁移）

| 维度 | 方案 A：维持轻壳 `<div id="root"></div>` + 完善 `<head>` | 方案 B：构建期纯 TS 语义正文注入 + 现有 `createRoot` 替换 | 方案 C：Vite 官方 `vite build --ssr` + React 19 `renderToString` + `hydrateRoot` |
| :--- | :--- | :--- | :--- |
| **新增依赖** | 0 | 0 | 0（直接使用已安装的 `react-dom/server`） |
| **对 Google 搜索的影响** | Google JS SEO 需经历「抓取 → 排队渲染 → 索引」两波队列，索引延迟高但最终可读 | 首波 HTTP 200 HTML 即含全文，免排渲染队列 | 首波 HTTP 200 HTML 即含全文，免排渲染队列 |
| **对百度 / Bing / AI 爬虫 / `curl` / 浏览器阅读模式的影响** | **空壳（0 字正文）**，抓取失败或仅剩 `<title>`/`description` | **100% 完整语义 HTML 正文与目录** | **100% 完整语义 HTML 正文与目录** |
| **首屏 FCP / CLS 与无 JS 可读性** | 需等 `index-*.js` + `RealPaperReader-*.js` 执行后出字；无 JS 不可读 | 首包即出真实正文（沿用 `.real-reader-root` 样式 + `html[data-boot-theme='dark']` 规则可零闪屏）；`createRoot` 挂载时会整树替换 `#root`（官方 `createRoot` 文档确认），对 `WorkTool`/`EssayPlate` 需预留固定高度容器防 CLS 跳动，且挂载前 ~100–200 ms 的点击不保留 | 首包即出真实 DOM 且 `hydrateRoot` 复用节点零销毁，无替换抖动；但必须 100% 保持上表 7 项 SSR/水合约束，后续新增交互图版/造物若误碰 `window`/`localStorage` 会重新引入水合报错 |
| **构建链路改动** | 仅改 `vite.config.ts` 注入 meta | 仅在 `vite.config.ts` 新增一个纯 TS 字符串渲染函数（~80–120 行） | 增加第二阶段 `vite build --ssr src/entry-server.tsx --outDir dist-ssr` + 预渲染脚本，且需区分 `/` 用 `createRoot`、洁净路由用 `hydrateRoot` |
| **0 字节 3D 资产守卫** | 完全保持 | 完全保持 | 完全保持（SSR 入口仅导入 `RealPaperReader`，绝不接触 `StudySceneEngine`/Three.js） |

**建议判断**：
- **若追求最低维护摩擦与最高鲁棒性（推荐优先采用）**：选择 **方案 B**。原因在于 `essays.ts` 与 `works.ts` 本就是高度结构化的纯 TS 数组（`title`/`subtitle`/`sections[].heading`/`paragraphs[]`），且 `vite.config.ts` 已经直接 import 它们；用不足百行纯 TS 模板为 12+ 条洁净路由输出语义完整的 `.real-reader-root` 静态 HTML（配固定占位高度给交互图版/造物），配合 `real-reader.css` 暗夜选择器修补，既能让所有搜索引擎、AI 爬虫与无 JS 环境即刻拿到完整全文，又彻底免除 `WorkTools`/`EssayPlates` 未来演进时的 React 水合脆弱性。
- **若追求极致无替换首屏并愿意为组件树维持 SSR 纪律**：选择 **方案 C**（遵循 Vite 官方 Pre-rendering 模式与 React 19 `renderToString` + `hydrateRoot`），将上表 7 项一次性修净，并在 `check-production.mjs` 中加注断言捕获控制台任何 `Hydration failed` 告警。

---

## 3. 问题 B：零 Cookie 极简隐私访问观测方案调研

严格对照 ADR-0001 四条铁律：**纯静态无状态源站（5 分钟异地重建）、国内直连零墙外阻断、零入口脱敏红线、生产测试零外域请求**。

### 3.1 四方案横向评估矩阵

| 维度 | 方案 1：彻底 0 观测（现状） | 方案 2：Caddy 2 结构化日志 + 本地离线 GoAccess（**推荐**） | 方案 3a：Cloudflare Web Analytics（手动 JS 信标） | 方案 3b：Cloudflare Zone HTTP 边缘分析 |
| :--- | :--- | :--- | :--- | :--- |
| **客户端额外字节 / 外域** | `0 B` / `0` 域名 | `0 B` / `0` 域名 | 外部加载 `static.cloudflareinsights.com/beacon.min.js` + 上报 `cloudflareinsights.com/cdn-cgi/rum`（**2 个外部域名**） | `0 B` / 但要求全站切橙云代理 |
| **与 ADR-0001 / `check-production.mjs` 兼容** | 完全兼容 | **完全兼容**（`external === []` 门禁 100% 通过） | **直接冲突**（破坏零外链原则与生产脚本零外域断言） | **架构互斥**（见下文说明） |
| **中国大陆直连可达性** | 100% 源站直连 | **100% 源站直连**（零额外网络请求） | **存在跨境慢速/丢包风险**：免费账户不经过 Cloudflare China Network（该网络仅限企业版 + ICP 备案），信标与 RUM 上报走海外 Anycast，晚高峰可能拖慢页面 `load` 事件或丢数据 | **严重劣化**：开橙云代理会绕开香港 CN2 直连，改走 Cloudflare 免费海外 Anycast 节点，且丧失源站 Caddy `protocols h1 h2` 对客户端链路的控制 |
| **广告拦截器抗性** | N/A | **100% 不受影响** | 易被 uBlock Origin / EasyPrivacy / Brave Shields / Firefox ETP 屏蔽，技术访客样本严重偏低 | 100% 不受影响（但不适用本架构） |
| **Cookie 与隐私合规（GDPR / PIPL）** | 零采集 | 0 Cookie；Caddy 原生 `ip_mask` 在落盘前掩码 IP + 删除敏感请求头 + 30 天自动滚动销毁，不存原始 PII | 0 Cookie、0 `localStorage`、不基于 IP/UA 做跨站指纹（官方声明）；但访客浏览器须向第三方美国公司域名发起连接 | 边缘侧聚合；但全站明文流量须在 Cloudflare 边缘解密中转 |
| **可观测维度与盲区** | 完全黑盒 | **可见**：各 URL PV、深链阅读、`/rss.xml` 订阅拉取、HTTP `404` 断链、来源 `Referer`、按 `/models/*.glb.gz` vs `RealPaperReader-*.js` 自然估算 HI-FI/LO-FI 占比。<br>**盲区**：单页内 `history.pushState` 跳转、Web Vitals RUM、NAT/掩码后的精确 UV。 | **可见**：PV、Web Vitals（LCP/INP/CLS）、自动追踪 SPA `pushState`（通过 Soft Navigations / Navigation API / `pushState` patch）。<br>**盲区**：RSS 抓取、真实 `404` 静态资产、被屏蔽或跨境超时的访客。 | 在当前 DNS-only（灰云）模式下**完全无 HTTP 数据**（仅有粗粒度 DNS 解析次数）。 |
| **维护与 5 分钟重建代价** | `0` | 极低：在 `Caddyfile` 一次写入 `log { ... }` 块（约 15 行），**不暴露公网报告页**，本地需要看数据时一条 SSH 管道跑 GoAccess / 统计脚本；重装节点时随 `Caddyfile` 模板一并还原。 | 低（但需维护 HTML 注入与 `check-production.mjs` 白名单豁免，且第三方脚本会 patch `history.pushState`，与本站 `studyReturn`/`deskDepth` 历史状态机存在潜在交互面）。 | 不可用（与既有网络拓扑冲突）。 |

---

### 3.2 关键一手细节核验

#### A. Caddy 2 结构化访问日志的隐私与安全正确姿势

根据 Caddy 2 官方 `log` 指令与 `logging.encoders.filter` 模块文档，以及 GoAccess 官方手册：

1. **必须同时掩码 `remote_ip` 与 `client_ip`**：Caddy v2.7+ 的 JSON 访问日志同时记录 `request>remote_ip`（直连对端 IP）与 `request>client_ip`（解析代理后的客户端 IP）。若只掩码 `client_ip`，`remote_ip` 仍会把完整原始 IP 写入磁盘。正确写法应同时对两者应用 `ip_mask`（如 IPv4 保留前 24 位将 `192.168.1.42` 掩码为 `192.168.1.0`，IPv6 保留前 56 位或更严格的 16 / 32 位），并显式 `delete` `Cookie`、`Authorization`、`X-Forwarded-For` 等请求头：

```caddyfile
ljwen.com {
    # ... 保持既有 TLS / protocols h1 h2 / file_server / Cache-Control 不变 ...

    log {
        output file /var/log/caddy/access.log {
            roll_size 20MiB
            roll_keep 5
            roll_keep_for 720h   # 最长保留 30 天自动清理，无需额外部署 logrotate
        }
        format filter {
            wrap json
            fields {
                request>remote_ip ip_mask {
                    ipv4 24
                    ipv6 56
                }
                request>client_ip ip_mask {
                    ipv4 24
                    ipv6 56
                }
                request>headers>Cookie delete
                request>headers>Authorization delete
                request>headers>X-Forwarded-For delete
            }
        }
    }
}
```

2. **离线按需分析，严禁挂载公网报表页**：
   - GoAccess 原生内置 `--log-format=CADDY` 可直接解析 Caddy JSON 访问日志，支持 `--ignore-crawlers` 剥离常见爬虫流量，并输出单文件静态 HTML 或终端仪表盘。
   - **安全红线**：不要把 GoAccess 报表输出到 `/srv/caddy/site/` 对外发布（哪怕加密码也新增攻击面）。日常部署 `scripts/deploy.ps1` 仍保持完全不碰 `Caddyfile`；仅在屋主想看月度趋势时，从本机通过已有 SSH 别名拉取或管道传输日志在**本地**生成一次性报告（例：`ssh <alias> "cat /var/log/caddy/access.log*" | goaccess - --log-format=CADDY --ignore-crawlers -o ./report.html`），零公网入口、零常驻分析进程、零数据库。
3. **本架构独有的零脚本业务洞察**：由于 ADR-0002 将 HI-FI 与 LO-FI 静态资源严格物理隔离，仅凭 Caddy 访问日志即可免费获得四项高价值信号：
   - **HI-FI vs LO-FI 真实分布**：统计 `/models/*.glb.gz` 与 `/assets/RealPaperReader-*.js` 的命中比；
   - **长文与子站实际直达热度**：统计 `/posts/<slug>/`、`/work/<slug>/` 与 `/xinggui/` 的 HTML 请求；
   - **RSS 订阅者活跃度**：统计 `/rss.xml` 与 `/atom.xml` 的独立拉取节奏（任何前端 JS 统计工具都完全看不到 RSS 读者）；
   - **健康度监控**：直接捕获公网真实 `404` 请求与异常抓取峰值。

#### B. 为什么不推荐 Cloudflare Web Analytics 与 Zone HTTP 边缘分析？

依据 Cloudflare 官方文档核验：
1. **Zone HTTP Traffic Analytics（零 JS 边缘分析）**：Cloudflare 官方明确说明，Zone HTTP Traffic Analytics **仅统计经 Cloudflare 代理（Proxied / 橙云）的流量**，**DNS-Only（灰云）记录不记录任何 HTTP 流量**（仅提供权威 DNS 解析次数）。`ljwen.com` 当前由香港 CN2 源站 Caddy 直接经 ACME HTTP-01 签发 TLS 1.3 并锁死 `protocols h1 h2`，Cloudflare 仅负责 DNSSEC 与邮件路由（灰云模式）。强行开启橙云代理虽可解锁边缘分析，但免费版流量会绕行海外 Anycast，**直接破坏大陆 CN2 直连稳定性**；而使用 Cloudflare China Network 官方明确要求 **Enterprise 套餐 + ICP 备案**，彻底超出个人站点边界。
2. **Cloudflare Web Analytics（手动 JS 信标）**：虽支持 DNS-Only 站点且不设 Cookie/指纹，但存在四项结构性硬伤：
   - 浏览器必须向 `static.cloudflareinsights.com` 请求 `beacon.min.js` 并向 `cloudflareinsights.com/cdn-cgi/rum` 发送 POST/Beacon，**打破 ADR-0001 “100% 本地自托管、零墙外依赖”原则**，并直接与 `main/scripts/check-production.mjs` 的零外部请求门禁冲突；
   - 两处域名均位于 Cloudflare 全球非中国网络，中国大陆直连晚高峰存在挂起拖慢 `load` 事件或上报丢失的问题；
   - 被主流隐私工具与广告拦截器默认拦截，技术类受众统计失真；
   - 其 SPA 追踪兜底机制会 monkey-patch `history.pushState`，为本站依赖 `history.state`（`studyReturn`、`deskDepth`、`readerIndex`）的双模式无重载往返机制增加不可控的第三方运行时介入面。

---

## 4. 建议落地路线图（供后续决策与实施拆分）

| 阶段 | 建议范围 | 新增依赖 | 对既有架构影响 |
| :--- | :--- | :---: | :--- |
| **P0：基础可发现性闭环** | ① `essays.ts` / `works.ts` 补齐稳定 `publishedAt`（及可选 `updatedAt`）；<br>② 扩展 `main/vite.config.ts` `closeBundle()` 生成 `rss.xml`、`atom.xml`、`sitemap.xml`、`robots.txt`；<br>③ 全站 20 个静态 HTML 注入绝对 `<link rel="canonical">`、完整 OG + Twitter Card 元标签，并用现有烘焙图产出 1–2 张 1200×630 自托管 JPEG 分享图；<br>④ 修正 `buildReaderUrl()` 优先输出规范洁净路径，别名路由 `/works/`、`/notes/` 规范指向 `/work/`、`/posts/`。 | **0** | 零破坏；需在 `check-production.mjs` 新增对 `.xml`/`.txt`/OG 标签与零外域的联合校验。 |
| **P1：LO-FI 静态正文预渲染** | 优先采用 **方案 B**（在 `vite.config.ts` 为 LO-FI 洁净路由向 `#root` 注入纯 TS 语义正文静态 HTML + `real-reader.css` 补充 `html[data-boot-theme='dark'] .real-reader-root` 零闪屏规则，根 `/` 保持空壳）；若后续追求零替换无缝水合，再按第 2.3 节审计清单修净 7 处位置切换至 **方案 C**（`vite build --ssr` + `renderToString` + `hydrateRoot`）。 | **0** | 根 `/` HI-FI 零触碰；LO-FI 仍严格 0 字节 Three.js；需确保 `RealPaperReader` 首屏渲染与静态占位无 CLS 跳动。 |
| **P2：可选离线访问观测与定制分享图** | ① 若决定启用访问观测，在源站 `Caddyfile` 一次性追加带 `ip_mask` + 敏感头删除 + 30 天滚动的 `log` 块，并在本地配置按需 SSH + GoAccess 离线分析命令（不改 `deploy.ps1` 日常边界、不开放公网报表）；<br>② 若需每篇手记独立文字封面图，复用仓库已有 Playwright Chromium 编写离线脚本生成 `main/public/og/<slug>.png`。 | **0（前端仓）** / 本地可选安装 `goaccess` | 零客户端代码、零 Cookie、零外域、零公网攻击面。 |

---

## 5. 一手参考来源

- **Atom 1.0 规范（RFC 4287）**：<https://www.rfc-editor.org/rfc/rfc4287>
- **RSS 2.0 官方规范（RSS Advisory Board）**：<https://www.rssboard.org/rss-specification>
- **Sitemaps 协议 0.9**：<https://www.sitemaps.org/protocol.html>
- **Robots 排除协议（RFC 9309）**：<https://www.rfc-editor.org/rfc/rfc9309>
- **Google Search Central — 构建并提交站点地图**：<https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap>
- **Google Search Central — 整合重复网址（Canonical）**：<https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls>
- **Google Search Central — JavaScript SEO 基础知识**：<https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics>
- **Open Graph 协议官方规范**：<https://ogp.me/>
- **X / Twitter Cards（`summary_large_image`）官方文档**：<https://developer.x.com/en/docs/twitter-for-websites/cards/overview/summary-card-with-large-image>
- **Meta Sharing Best Practices for Webmasters**：<https://developers.facebook.com/docs/sharing/webmasters/>
- **微信开放文档 — JS-SDK 说明文档**：<https://developers.weixin.qq.com/doc/offiaccount/OA_Web_Apps/JS-SDK.html>
- **Vercel Satori 官方仓库**：<https://github.com/vercel/satori>
- **resvg-js 官方仓库**：<https://github.com/thx/resvg-js>
- **Vite 官方指南 — Server-Side Rendering（Pre-Rendering / SSG）**：<https://vite.dev/guide/ssr.html>
- **React 19 官方文档 — `renderToString`**：<https://react.dev/reference/react-dom/server/renderToString>
- **React 19 官方文档 — `hydrateRoot`**：<https://react.dev/reference/react-dom/client/hydrateRoot>
- **React 19 官方文档 — `createRoot`**：<https://react.dev/reference/react-dom/client/createRoot>
- **React 19 官方文档 — `useSyncExternalStore`**：<https://react.dev/reference/react/useSyncExternalStore>
- **Cloudflare Web Analytics 官方文档**：<https://developers.cloudflare.com/web-analytics/>
- **Cloudflare Web Analytics FAQ（隐私、SPA 追踪、广告拦截）**：<https://developers.cloudflare.com/web-analytics/faq/>
- **Cloudflare Zone Analytics（HTTP Traffic 代理要求）**：<https://developers.cloudflare.com/analytics/account-and-zone-analytics/zone-analytics/>
- **Cloudflare China Network（Enterprise + ICP 要求）**：<https://developers.cloudflare.com/china-network/>
- **Caddy 2 官方文档 — `log` 指令**：<https://caddyserver.com/docs/caddyfile/directives/log>
- **Caddy 2 官方文档 — `logging.encoders.filter` 模块（`ip_mask` / `delete`）**：<https://caddyserver.com/docs/modules/logging.encoders.filter>
- **GoAccess 官方手册（`--log-format=CADDY` / `--anonymize-ip`）**：<https://goaccess.io/man>

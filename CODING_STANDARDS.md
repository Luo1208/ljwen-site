# 编码、扩展与长期维护规范（CODING_STANDARDS.md）

本手册面向长期演进，定义「空想阁 · LJWen」主站与藏录子站的扩展接口、构建契约与发布验收流程。

---

## 1. 仓库分层与单一事实源（Single Source of Truth）

顶层工作区职责边界见 [AGENTS.md](AGENTS.md)。本节仅规定 Git 追踪边界与跨工程共享准则：

| 路径模式 | 入 Git | 维护约束 |
| :--- | :---: | :--- |
| `main/public/audio/vinyl/*.mp3` | 否 | 本地黑胶音频，随本地工作区迁移与部署 |
| `main/public/<slug>/` | 否 | `build-all.mjs` 从 `subsites/<slug>/dist/` 生成的镜像，一律改源码槽位 |
| `main/blender/*.py`（中间 `.glb`/`.npy` 除外） | 是 | 3D 场景建模与 Cycles 烘焙可复现脚本 |
| `.env.deploy` | 否 | 本地私有 SSH 部署配置（参考 `.env.deploy.example`） |

### 跨工程 `shared/` 单源准则（`/code-review` 必查）

- 逻辑上提到 `shared/` 时，必须删除 `main/` 与 `subsites/*/` 中的同名旧解析/白名单副本并改为直接导入。
- `shared/*.ts` 同时服务主站 TS 5.9、子站 TS 7.0 `tsc -b` 与 Node 24 原生直跑，须保持可擦除语法、显式 `import type` / `export type`、显式 `.ts` 相对后缀与零环境全局对象。
- 凡导入 `shared/` 的 Vite 工程，须在 `vite.config.ts` 声明 `server.fs.allow` 指向仓库根目录（避免 `vite dev` HTTP 403，已由 `scripts/check_guardrails.mjs` 机械拦截）。

---

## 2. 四类高频长期扩展操作指南

### 2.1 新增一篇「手记（Essay）」

1. 在 `main/src/data/essays.ts` 追加一条 `Essay` 记录：
   - `slug` 使用小写 kebab-case 且全局唯一；
   - `sections[].id` 充当段落书签地址（持久化于 `localStorage`），发布后保持稳定；
   - 如需内嵌交互图版，先在 `main/src/data/readerContent.ts` 扩展 `EssayPlateId` 并在 `main/src/components/EssayPlates.tsx` 注册渲染器。
2. 运行字体裁剪（Windows 下用 `py -3.12` 避开其他 venv 遮蔽默认 `python`，需安装 `fonttools` 与 `brotli`）：
   ```powershell
   py -3.12 main/scripts/subset_fonts.py
   ```
3. 执行 `node scripts/build-all.mjs`：`main/vite.config.ts` 会自动为新文章生成静态路由 `/posts/<slug>/index.html`。

### 2.2 新增一件「造物（Work）」

1. 留在当前页就能交互的小工具归「造物」；具备独立多页面与独立风格的世界归「藏录子站」（见 2.3）。
2. 在 `main/src/data/works.ts` 注册元数据与原理解析段落，在 `main/src/components/WorkTools.tsx` 绑定对应 `slug` 的交互沙盘。
3. 运行 `subset_fonts.py` 与 `node scripts/build-all.mjs`，Vite 将自动生成 `/work/<slug>/index.html`。

### 2.3 新增一个「藏录独立子站（Subsite）」

1. 在 `subsites/<new-slug>/` 创建独立前端工程，配置构建 `base: "/<new-slug>/"`（零服务端重写依赖）。
2. 遵循「返回藏录」双向契约（直接导入根级零依赖模块 `shared/cabinetContract.ts`，并在子站 `vite.config.ts` 中放行 `server.fs.allow` 指向仓库根目录）：通过 `parseEntrySource()` 仅解析白名单来源 `?from=desk|paper`；通过主站路由白名单 `isMainSiteUrl()` 校验来源页（仅认主站根路径及主站洁净阅读路径，天然排除各藏录子站与跨源 URL），单页停留时优先 `history.back()` 无重载直返并保留滚动与焦点；跨多页浏览后统一经 `getCabinetFallbackUrl()` 回落：书房来源（`from=desk`）回跳 `/?return=cabinet`（桌面硬件 WebGL2 跳过跨界入室直达显示器「藏录」并清理地址栏为 `/`；移动端或软渲染器 0 字节 3D 落入并规范为 `/cabinet/`），纸本或缺省/非法来源回跳 `/cabinet/`（严禁接受任意外部回跳 URL，严禁在生产复用开发试演参数）。
3. 在主站 `main/src/data/readerContent.ts` 与 `main/src/components/Cabinet.tsx` 登记问题卡片与入口链接，并在 `main/vite.config.ts` 中加入存在性探针与开发代理。
4. `scripts/build-all.mjs` 会**自动扫描 `subsites/*/package.json`** 并将其 `dist/` 干净镜像到 `main/public/<new-slug>/`，无需硬编码子站清单。
5. 调整回跳契约或子站路由时，同步检查并更新 `subsites/<slug>/scripts/verify_subsite.mjs` 与 `subsites/<slug>/PRODUCT.md`。

### 2.4 更新字体、媒体或 3D 资产

- **字体**：绝不引入外部字体 CDN；改完文案后跑 `py -3.12 main/scripts/subset_fonts.py` 与 `py -3.12 subsites/xinggui/scripts/subset_fonts.py`（需 `fonttools` 与 `brotli`），核对 `0 missing CJK glyphs`。
- **纹理/图片**：一律本地 WebP 压制并标明显式 `width`/`height`；不得随意覆写 Cycles 光照贴图（`lm_*`）或环境探针（`env_*`）。
- **大文件控制**：`main/public/models/*.glb` 保持 Meshopt 压缩；构建期自动生成 `.glb.gz` 供浏览器 `DecompressionStream('gzip')` 流式解压。

---

## 3. 质量门禁与发布流程

标准工作流命令见 [AGENTS.md](AGENTS.md)。补充环境说明：

- **Playwright 自动发现**：`main/scripts/check-production.mjs` 与 `subsites/xinggui/scripts/verify_subsite.mjs` 均通过 `scripts/resolve-playwright.mjs` 自动定位 Playwright（顺序：`PLAYWRIGHT_PATH` → 本地 `playwright` → Node 同级 / `npm root -g` 下的 `@playwright/cli`）。
- **子站独立验收**：先起本地静态服托管 `main/dist`，再运行 `node subsites/xinggui/scripts/verify_subsite.mjs`（可用 `XINGGUI_ORIGIN` 指定地址）。
- **隔离 Git worktree 依赖复用**：使用 `node scripts/worktree-deps.mjs --action Link`（Windows 亦兼容 `pwsh -File scripts/worktree-deps.ps1 -Action Link`）挂接主仓 `node_modules`（Windows 用 NTFS junction、macOS/Linux 用目录符号链接），收尾时执行 `--action Unlink` 安全卸载（脚本会拒绝在主工作区运行或删除非符号链接目录）。

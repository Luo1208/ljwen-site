# 编码、扩展与长期维护规范（CODING_STANDARDS.md）

本手册面向长期演进，定义「空想阁 · LJWen」主站与藏录子站的扩展接口、构建契约与发布验收流程。

---

## 1. 仓库分层与单一事实源（Single Source of Truth）

| 目录 | 职责与边界 | 是否入 Git |
| :--- | :--- | :---: |
| `main/` | 主站源码（React 19 + TypeScript + Vite 6 + Three.js 3D 书房 + LO-FI 暖棉纸阅读层） | 是（`node_modules/`、`dist/` 除外） |
| `main/public/audio/vinyl/*.mp3` | 本地黑胶音频文件（随本机工作区迁移与部署，不推公开仓） | 否（`.gitignore` 拦截） |
| `main/public/xinggui/` | 子站构建同步副本，**严禁手工编辑** | 否（由 `build-all.ps1` 自动镜像） |
| `main/blender/*.py` | 3D 场景建模与 Cycles 烘焙可复现脚本 | 是（中间 `.glb`/`.npy` 除外） |
| `shared/` | 仓库根级零依赖共享契约（如 `shared/cabinetContract.ts`，主站、藏录子站与 Node 单元测试同源导入） | 是 |
| `subsites/<slug>/` | 独立专题子站可扩展槽位（当前：`subsites/xinggui/`） | 是（`node_modules/`、`dist/` 除外） |
| `scripts/` | 顶层工程自动化：守卫门禁、全量构建、本地开发、安全部署 | 是 |
| `.env.deploy` | 本地私有 SSH 部署配置（参考 `.env.deploy.example`） | 否（`.gitignore` 拦截） |

---

## 2. 四类高频长期扩展操作指南

### 2.1 新增一篇「手记（Essay）」

1. 在 `main/src/data/essays.ts` 追加一条 `Essay` 记录：
   - `slug` 使用小写 kebab-case 且全局唯一；
   - `sections[].id` 充当段落书签地址（持久化于 `localStorage`），发布后保持稳定；
   - 如需内嵌交互图版，先在 `main/src/data/readerContent.ts` 扩展 `EssayPlateId` 并在 `main/src/components/EssayPlates.tsx` 注册渲染器。
2. 运行字体裁剪（确保新出现的生僻汉字零缺失）：
   ```powershell
   python main/scripts/subset_fonts.py
   ```
3. 执行 `pwsh -File scripts/build-all.ps1`：`main/vite.config.ts` 会自动为新文章生成静态路由 `/posts/<slug>/index.html`。

### 2.2 新增一件「造物（Work）」

1. 留在当前页就能交互的小工具归「造物」；具备独立多页面与独立风格的世界归「藏录子站」（见 2.3）。
2. 在 `main/src/data/works.ts` 注册元数据与原理解析段落，在 `main/src/components/WorkTools.tsx` 绑定对应 `slug` 的交互沙盘。
3. 运行 `subset_fonts.py` 与 `scripts/build-all.ps1`，Vite 将自动生成 `/work/<slug>/index.html`。

### 2.3 新增一个「藏录独立子站（Subsite）」

1. 在 `subsites/<new-slug>/` 创建独立前端工程，配置构建 `base: "/<new-slug>/"`（零服务端重写依赖）。
2. 遵循「返回藏录」双向契约（直接导入根级零依赖模块 `shared/cabinetContract.ts`，并在子站 `vite.config.ts` 中放行 `server.fs.allow` 指向仓库根目录）：通过 `parseEntrySource()` 仅解析白名单来源 `?from=desk|paper`；通过主站路由白名单 `isMainSiteUrl()` 校验来源页（仅认主站根路径及主站洁净阅读路径，天然排除各藏录子站与跨源 URL），单页停留时优先 `history.back()` 无重载直返并保留滚动与焦点；跨多页浏览后统一经 `getCabinetFallbackUrl()` 回落：书房来源（`from=desk`）回跳 `/?return=cabinet`（桌面硬件 WebGL2 跳过跨界入室直达显示器「藏录」并清理地址栏为 `/`；移动端或软渲染器 0 字节 3D 落入并规范为 `/cabinet/`），纸本或缺省/非法来源回跳 `/cabinet/`（严禁接受任意外部回跳 URL，严禁在生产复用开发试演参数）。
3. 在主站 `main/src/data/readerContent.ts` 与 `main/src/components/Cabinet.tsx` 登记问题卡片与入口链接，并在 `main/vite.config.ts` 中加入存在性探针与开发代理。
4. `scripts/build-all.ps1` 会**自动扫描 `subsites/*/package.json`** 并将其 `dist/` 干净镜像到 `main/public/<new-slug>/`，无需硬编码子站清单。

### 2.4 更新字体、媒体或 3D 资产

- **字体**：绝不引入外部字体 CDN；改完文案后跑 `main/scripts/subset_fonts.py` 与 `subsites/xinggui/scripts/subset_fonts.py`，核对 `0 missing CJK glyphs`。
- **纹理/图片**：一律本地 WebP 压制并标明显式 `width`/`height`；不得随意覆写 Cycles 光照贴图（`lm_*`）或环境探针（`env_*`）。
- **大文件控制**：`main/public/models/*.glb` 保持 Meshopt 压缩；构建期自动生成 `.glb.gz` 供浏览器 `DecompressionStream('gzip')` 流式解压。

---

## 3. 质量门禁与发布流程

```powershell
# 1. 日常提交前自动触发（亦可手动执行；加 --full 顺带跑双端 TypeScript 类型检查）
node scripts/check_guardrails.mjs --full

# 2. 全量构建（自动编子站 -> 镜像同步 -> 编主站 -> 跑守卫）
pwsh -File scripts/build-all.ps1

# 3. 生产级静态验收（模拟无 SPA fallback 的纯静态服务器 + 多视口 + 软 GPU 降级 + 弱网重试）
node main/scripts/check-production.mjs

# 4. 推送至线上静态目录（读取 .env.deploy，不动 Caddyfile，自动校验公网 200）
pwsh -File scripts/deploy.ps1
```

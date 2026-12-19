# 0002: 空想阁 V2 实时 3D 烘焙书房与代码分割静态多页架构

Status: accepted
Supersedes: [ADR-0001](0001-personal-site-dual-mode-and-static-hosting.md) 中的早期 2.5D 舞台假设（完整延续主域定位、零外链自托管、零入口脱敏与无状态 Caddy 静态托管基线）。

## 决策内容

1. **桌面 HI-FI 升级为实时 WebGL2 烘焙 3D 书房**：基于 Vanilla Three.js (`0.187.0`) + `postprocessing` (`AgX`) + Blender Cycles 离线烘焙双态 HDR Lightmap + Meshopt 压缩三层 GLB + 1024px 半浮点 GPU 物理水滴折射雨窗构建真实三维多工位空间。
2. **统一 React + Vite 前端壳 + Three.js 动态代码分割**：将 `StudySceneEngine`、Three.js 与 `postprocessing` 全部置于异步动态边界之后：
   - 桌面 `>= 960px` 且具备硬件 WebGL2 时进入跨界入室（`ThresholdEntry`）并加载 3D 书房；
   - 移动端 `< 960px`、直达内容深链、或无 WebGL2 / 软渲染器（SwiftShader、llvmpipe 等）设备零等待进入暖棉纸 `RealPaperReader`（LO-FI），**0 字节下载 Three.js 与 3D 资产**，`<head>` 首屏微脚本杜绝暗色闪屏。
3. **弱网流式传输与生产容错防线**：
   - 构建期自动预压缩 `.glb.gz` 并继承源 `.glb` 时间戳，经原生刻字/近景贴图尺寸保真优化与 Meshopt 打包后，三层模型线上传输由 9.06 MB 压降至 4.69 MB；客户端经 4 并发退避重试队列（`resilientFetch.ts`）+ 原生 `DecompressionStream('gzip')` 流式解压，并将暖光贴图/HDRI 与非首屏 Canvas 字体延后至入室就绪后加载，消除首屏带宽争抢；
   - 接入 `webglcontextlost` 优雅恢复提示、15 秒慢网切换纸本提示、WebGL2 PBO 异步角标测光与完整 A4 `@media print` 样式；开发试演条严格限定在 `import.meta.env.DEV`。
4. **静态多页兼容入口 + 可扩展子站槽位**：
   - Vite 构建插件自动生成 `/about/`、`/work/`、`/work/<slug>/`、`/posts/`、`/posts/<slug>/`、`/cabinet/`、`/online/` 静态 `index.html` 与定制 `/404.html`，在纯静态 Caddy `file_server` 下零服务端重写即可直达；
   - 独立专题子站（当前为 `subsites/xinggui/`《星轨手记》）在 `subsites/<slug>/` 独立开发维护，由顶层 `scripts/build-all.ps1` 自动构建并干净镜像到 `main/public/<slug>/` 一并发布。

## 为什么这样做

1. **保住 HI-FI ↔ LO-FI 同会话无重载往返与连续声景**：访客从 3D 书房点开手记或造物再后退，不销毁 WebGL 上下文、不打断正在播放的雨声与黑胶唱片，同时移动端保持零 3D 负荷。
2. **长期可扩展底座**：新增手记/造物纯数据驱动自动生成静态路由；新增独立子站只需并列放入 `subsites/<slug>/`，顶层构建与提交前确定性守卫脚本（`scripts/check_guardrails.mjs`）自动接管。

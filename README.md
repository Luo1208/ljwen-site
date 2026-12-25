# 空想阁 · LJWen（Cabinet of Reverie）

> 个人思想、造物与交互实验空间 · **主站**：[https://ljwen.com](https://ljwen.com) · **藏录子站《星轨手记》**：[https://ljwen.com/xinggui/](https://ljwen.com/xinggui/)

以 **西方古典 × 现代精密** 为视觉世界，将「空间记忆」与「深度阅读」彻底解耦：
- **HI-FI 沉浸雨夜书房**（桌面 `>= 960px` + 硬件 WebGL2）：Vanilla Three.js + Blender Cycles 离线双态全局光照 + 1024px 半浮点 GPU 物理水滴折射雨窗 + 24 实体工位运镜 + 4 并发退避重试与 `.glb.gz` 流式解压。
- **LO-FI 暖棉纸档案阅读层**（移动端 `< 960px` / 软渲染器 / 直达深链）：OKLCH 感知色阶 + W3C CLREQ 中文排印 + 零闪屏首屏分流（**0 字节下载 Three.js 与 3D 资产**）+ 5 套原生浏览器交互造物台 + 5 篇内嵌 React 交互图版手记 + A4 `@media print`。
- **独立专题子站《星轨手记 · OrbitManual》**（`/xinggui/`）：哈苏暗房美学下的 J2000 太阳系实时开普勒星历、火星光速延迟遥控实验、1:1 三槽位实物尺度对照与 18 款深空探测器暗房标本灯箱。
- **零墙外 CDN & 零入口脱敏**：100% 本地子集化自托管 WOFF2 字体，纯静态构建托管于 Docker Caddy 2（TLS 1.3 + HTTP/2）。

---

## 仓库结构

```text
.
├── main/                   # 主站源码（React 19 + TypeScript + Vite 6 + Three.js）
│   ├── src/                # 页面、3D 引擎、交互造物台与声景模块
│   ├── public/             # 压缩模型、贴图、本地子集 WOFF2 字体与环境音效
│   ├── scripts/            # 字体裁剪、模型打包与 Playwright 生产验收脚本
│   └── blender/            # 可复现 3D 建模与 Cycles 烘焙 Python 脚本
├── subsites/               # 可扩展藏录子站槽位
│   └── xinggui/            # 独立子站：星轨手记 · OrbitManual（React 19 + Tailwind v4 + Vite 8）
├── scripts/                # 统一工程脚手架（提交前门禁 / 全量构建 / 本地预览 / 安全部署）
├── docs/                   # 架构决策记录（ADR）与维护规范
├── AGENTS.md               # 协作红线与工程边界
├── CODING_STANDARDS.md     # 新增手记、造物与独立子站操作指南
└── GLOSSARY.md             # 统一术语表
```

---

## 快速开始

> 环境要求：Node.js `>= 20`（推荐 24 LTS）；如需重新裁剪字体另需 Python `3.12` + `fontTools`。

```bash
# 1. 启用本仓提交前守卫钩子（隐私脱敏 / 零外链 / 数据契约校验）
git config core.hooksPath .githooks

# 2. 安装依赖（主站与子站）
npm --prefix main ci
npm --prefix subsites/xinggui ci

# 3. 全量构建（自动编子站 -> 镜像至主站 -> 编主站 -> 跑守卫）
node scripts/build-all.mjs

# 4. 本地开发预览（主站默认 127.0.0.1:4393）
node scripts/dev.mjs
# 或预览子站：node scripts/dev.mjs --target xinggui
# （Windows 下原 pwsh -File scripts/*.ps1 转发壳仍保持兼容）
```

### 关于本地黑胶音频与部署配置

- 为保持公开仓库零版权风险与零凭据泄露，黑胶曲目音频（`main/public/audio/vinyl/*.mp3`）与私有部署配置（`.env.deploy`）均已被 `.gitignore` 排除；未放置音频文件时站点仍可正常构建运行。
- 如需部署至自有静态服务器，复制 `.env.deploy.example` 为 `.env.deploy` 并填入目标 SSH 别名与静态目录后运行 `node scripts/deploy.mjs`（本地校验打包干跑加 `--dry-run`）。

---

## 许可说明（License）

- **源代码**：采用 [MIT License](LICENSE) 开源。
- **个人文章、个人摄影/号码布与音频素材**：保留所有权利，仅限个人展示，不含二次商业分发授权。
- **字体与航天影像**：各自遵循其原始开源/公有领域许可（见 `main/public/fonts/*-OFL.txt` 与子站「观测口径」图源许可清册）。

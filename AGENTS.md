# 空想阁 · LJWen（https://ljwen.com）

个人长期主题网站统一工作区，公开代码仓：`https://github.com/Luo1208/ljwen-site`。
包含两个核心站点，均以纯静态方式构建、零海外 CDN，托管于容器化 Caddy 2（TLS 1.3 + HTTP/2）：

- **主站 `空想阁 · LJWen`**（`main/` → `https://ljwen.com`）：桌面 `>= 960px` 且硬件 WebGL2 默认进入 **HI-FI** 3D 雨夜书房（Vanilla Three.js）；`< 960px`、软渲染器与深链路由直入 **LO-FI** 暖棉纸阅读层（0 字节下载 3D 资源）。
- **藏录独立子站《星轨手记 · OrbitManual》**（`subsites/xinggui/` → `https://ljwen.com/xinggui/`）：哈苏暗房美学下的深空航天器科普观测台。

## 工作区边界（冷启动必知）

| 路径 | 职责与不可踩坑边界 |
| :--- | :--- |
| `main/` | 主站源码（React 19 + TS + Vite 6 + Three.js）；构建插件自动生成静态 HTML 路由、`404.html` 与 `.glb.gz` |
| `shared/` | 仓库根级零依赖共享契约（如 `shared/cabinetContract.ts`），由主站、藏录子站与 Node 单元测试同源导入 |
| `subsites/<slug>/` | 独立专题子站唯一源码槽位（当前为 `xinggui/`）；`main/public/<slug>/` 为构建派生镜像，**一律改 `subsites/`，勿手工改 `main/public/<slug>/`** |
| `scripts/` | 顶层工程自动化：守卫门禁、全量构建、开发预览、安全部署 |
| `.env.deploy` 与 `main/public/audio/vinyl/*.mp3` | 本机私有/版权保留文件，已由 `.gitignore` 拦截不入公开仓，随本地工作区整包迁移并参与线上打包 |

## 按需查阅指针（Context Pointers）

- 撰写页面文案、标题、术语或对外描述 → 先读 [GLOSSARY.md](GLOSSARY.md)
- 新增手记、新增造物、挂载新独立子站或重裁本地 WOFF2 字体 → 先读 [CODING_STANDARDS.md](CODING_STANDARDS.md)
- 调整双模式分流、3D 渲染管线、静态多页路由或部署架构 → 先读 [docs/adr/0002-v2-3d-study-production-architecture.md](docs/adr/0002-v2-3d-study-production-architecture.md)

## Agent skills

### Issue tracker

本仓的议题、规格书与 Wayfinder 地图统一存放在 GitHub Issues（`Luo1208/ljwen-site`），通过 `gh` CLI 读写（公开仓库，严守零入口脱敏红线）。详见 [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md)。

### Domain docs

单上下文领域文档布局（根目录 `GLOSSARY.md` 与 `docs/adr/`）。详见 [docs/agents/domain.md](docs/agents/domain.md)。

## 标准工作流命令

```bash
node scripts/dev.mjs                            # 本地开发预览主站（子站加 --target xinggui）
node scripts/build-all.mjs                      # 全量构建：自动编全部子站并镜像 -> 编主站 -> 跑守卫
node scripts/check_guardrails.mjs --full        # 守卫 + 主子站双端 tsc 类型检查 + 项目 lint（如 oxlint）+ Node 单元测试
node main/scripts/check-production.mjs          # 模拟无 SPA fallback 静态服的 Playwright 实机验收
node scripts/deploy.mjs                         # 读取 .env.deploy 安全更新远程静态目录并验证 HTTP 200（干跑加 --dry-run）
# 注：Windows 仍保留 scripts/*.ps1 兼容转发壳，旧调用方式零破坏
```

## 工程红线

1. **公开仓脱敏与提交身份**：对外仅公开 `me@ljwen.com` 与 `https://github.com/Luo1208`；Git 作者邮箱保持为 GitHub noreply 地址（其余隐私/外链/本机路径由 `.githooks/pre-commit` 自动拦截）。
2. **本地自托管字体**：改中文文案后须重跑字体子集脚本核验 0 缺字。
3. **双模式零回归**：保持 LO-FI / `< 960px` / 软渲染器 0 字节拉取 Three.js 与 3D 资产。
4. **安全部署边界**：`scripts/deploy.mjs`（及 `deploy.ps1` 转发壳）仅原地刷新远程静态目录（保护 Docker bind-mount inode），保持服务端 `Caddyfile` 不变。

# 空想阁 · LJWen — 长期维护协作规范（AGENTS.md）

本仓库为个人长期主题网站 **`https://ljwen.com`**（**空想阁 · LJWen / Cabinet of Reverie**）及其独立藏录专题子站（如 **`https://ljwen.com/xinggui/`**《星轨手记 · OrbitManual》）的统一工程工作区。

## 必读上下文指针

- **统一术语表**：改动文案、架构或文档前先读 [GLOSSARY.md](GLOSSARY.md)。
- **编码与扩展手册**：新增手记、新增造物工具、挂载新独立子站或更新字体子集前先读 [CODING_STANDARDS.md](CODING_STANDARDS.md)。
- **架构决策记录**：查看 [docs/adr/](docs/adr/)（当前生效主线为 [ADR-0002](docs/adr/0002-v2-3d-study-production-architecture.md)）。

## 不可违反的工程红线

1. **零入口脱敏与隐私红线**：仓库、构建产物与公网站点严禁出现源站公网 IP、SSH 端口、密码、私钥、含本机用户名的绝对路径、手机号、精确生日与私人邮箱；公开联络入口限定为 `me@ljwen.com` 与 `https://github.com/Luo1208`。私有部署参数仅存于被 `.gitignore` 忽略的本地 `.env.deploy`。
2. **国内直连零墙外依赖**：主站与所有子站严禁引用 Google Fonts 或任何海外被墙 CDN；中英文字体必须本地子集化自托管（WOFF2），媒体资产经压缩优化并携带显式宽高。
3. **双模式性能与体验底线**：桌面端（`>= 960px` + 硬件 WebGL2）承载 HI-FI 3D 雨夜书房；移动端（`< 960px`）、软渲染器及直达内容路由零等待进入 LO-FI 暖棉纸版，严禁在 LO-FI / 移动端拉取 Three.js 或 3D 资产。
4. **提交前确定性门禁**：本仓启用 `.githooks/pre-commit`，每次提交自动执行 `node scripts/check_guardrails.mjs`（检查隐私脱敏、零外链 CDN、零版权音轨/大二进制误入、零硬编码绝对路径与数据契约一致性）。发版前另须跑通 `pwsh -File scripts/build-all.ps1` 与 `main/scripts/check-production.mjs`。
5. **稳妥部署边界**：执行 `pwsh -File scripts/deploy.ps1` 仅更新远程静态目录（如 `/srv/caddy/site/`），不得擅自修改服务端 `Caddyfile` 既有 HTTPS / `protocols h1 h2` / HTTP/3 禁用与缓存策略；上线后必须验证公网 `HTTP 200` 与控制台零报错。

## Agent skills

### Issue tracker

本仓库的探索地图、规格书（Spec）与决策票以本地 Markdown 存放在 `.scratch/<feature-slug>/`（已被 `.gitignore` 忽略，不污染公开仓历史）。详见 [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md)。

### Domain docs

采用单上下文（single-context）领域文档结构：根目录维护唯一 [GLOSSARY.md](GLOSSARY.md) 与 [docs/adr/](docs/adr/)。详见 [docs/agents/domain.md](docs/agents/domain.md)。

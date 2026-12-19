# 0001: 个人长期主域双模式定位与无状态 Caddy 静态托管基线

Status: accepted (桌面 HI-FI 实现细节已由 [ADR-0002](0002-v2-3d-study-production-architecture.md) 升级演进)

## 决策内容

1. **长期个人数字空间定位**：主域定锚为 `https://ljwen.com`（正式名「空想阁 · LJWen / *Cabinet of Reverie*」），以「西方古典 × 现代精密」及「外冷内暖的雨夜庇护感」为视觉世界，刻意剥离求职简历导向，长期沉淀思想手记、浏览器交互造物与独立专题子站。
2. **双模式人机架构**：将桌面端「第一眼空间记忆（HI-FI）」与全端「长久深度阅读（LO-FI 暖棉纸）」严格解耦，移动端 `< 960px` 始终默认进入 LO-FI。
3. **无状态纯静态托管、全本地资产与 Cloudflare 边缘加速**：
   - 全站字体 100% 本地子集化自托管（WOFF2），零 Google Fonts 或第三方外部资源依赖；
   - 静态产物托管于 Linux 容器化 Caddy 2（自动 HTTPS、TLS 1.3、`protocols h1 h2` 显式禁用跨境易受限速的 HTTP/3 UDP，主机侧启用 TCP BBR + `fq` 队列），配三级 `Cache-Control` 静态缓存（HTML `60s must-revalidate`，模型/贴图/字体 `7d stale-while-revalidate`）；
   - Cloudflare 免费层开启全站代理（Proxied / 黄云）与 `Full (strict)` 回源加密，禁用边缘 HTTP/3 (QUIC) 以稳走 HTTP/2；配置「遵循现有标头（Respect Existing Headers）」全局浏览器 TTL 与单条 `Cache Rule`（匹配 `ljwen.com`，边缘与浏览器 TTL 均遵循源站 `Cache-Control`），使 HTML 与 `.glb.gz`/`.webp`/`.woff2`/`.js` 均在边缘自动命中缓存，同时继续承担 DNSSEC 解析、`www` 规范跳转与 `me@ljwen.com` 邮件脱敏转发。
4. **零入口脱敏红线**：公网站点与源码仓库仅公开 `me@ljwen.com` 与 `https://github.com/Luo1208`，严禁暴露源站公网 IP、SSH 端口、密码、私钥、手机号、精确生日与私人邮箱。

## 为什么这样做

- 纯静态无状态源站拥有最小攻击面，源站本身可随时作为消耗品在 5 分钟内异地重建；
- 100% 本地字体与媒体资源杜绝了海外 CDN 阻塞导致的国内访客首屏白屏问题。

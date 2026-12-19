# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Base UI / shadcn primitives + Lenis smooth scroll + Blender 5.3.1 Cycles OptiX offline-rendered NASA 3D Resources spacecraft & planetary globes + real NASA MRO HiRISE / LRO NAC / USGS Landsat overhead satellite photography + self-hosted subset WOFF2 CJK webfonts + procedural Web Audio telemetry synthesizer. Mounted independently at `/xinggui/` and synced cleanly into `v2-prototype/public/xinggui/`.

## Users

Non-designers, students, and space-engineering enthusiasts visiting on desktop and mobile browsers who want to physically experience planetary light-speed latency, delayed spacecraft teleoperation, orbital transfer launch windows, and true 1:1 spacecraft scale—without static textbook tables or crude wireframe diagrams.

## Product Purpose

Deliver **星轨手记 · OrbitManual** (`空想阁 · 藏录` deep-space companion subsite) as an interactive 5-page darkroom observatory museum:
1. **信号追踪 (`?page=signal` / `#signal`)**: Full-bleed Hasselblad darkroom solar system with photorealistic 3D-lit planets, multi-ring particle electromagnetic wavefront cones, editable custom message transmission, real J2000 2025–2029 ephemeris scrubber with Solar Conjunction blackout physics, AND a clickable Leica-bracketed HiRISE viewfinder opening the **Delayed Rover Teleoperation Lab** (real 2.56 s Moon split-delay driving & Mars autonomous command sequencer over real NASA HiRISE/LRO/Landsat satellite photos).
2. **轨道演进 (`?page=atlas` / `/xinggui/`)**: Full solar-system live Keplerian ephemeris tracking 18 CNSA / NASA / ESA / JAXA missions + interactive **RK4 2-Body Mars Hohmann Transfer Launch Window Sandbox**.
3. **实物尺度 (`?page=scale`)**: Museum dark-studio 1:1 metric comparator featuring 22 Cycles-rendered photorealistic 3D spacecraft & architectural everyday references (`Height` / `Wingspan` toggle, Astronaut / Bus / Boeing 737 / 35-Story Tower references, zero stick-figure SVGs).
4. **标本灯箱 (`?page=catalog`)**: Filterable archival darkroom contact sheet for all 18 verified missions with subsystem inspection drawer & local `Study Dossier` (`localStorage`).
5. **观测口径 (`?page=colophon`)**: Transparent methodology & full provenance ledger covering J2000/RK4 formulas, NASA 3D Resources, HiRISE/LRO/Landsat imagery, Solar System Scope textures, and all 18 spacecraft plates.

## Brand & Hard Constraints

- Brand name: **星轨手记 · OrbitManual**
- Zero external CDN or Google Fonts requests; 100% self-hosted WOFF2 fonts & local WebP assets under `/xinggui/`.
- Deterministic `返回藏录` return contract (shared via `shared/cabinetContract.ts`: `from=desk` → `/?return=cabinet`, `from=paper` or default/invalid → `/cabinet/`, `window.history.back()` only on verified same-tab direct arrival from a whitelisted main-site route including `/` and `/cabinet/`).
- WCAG 2.1 AA contrast (`>= 4.5:1`), full keyboard support (`:focus-visible`, WASD/Arrow keys, Escape), `prefers-reduced-motion` compliance, and 0px horizontal overflow across `1440 / 1280 / 768 / 390 / 320`.

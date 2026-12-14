import { useEffect, useRef, useState } from 'react';
import type { EssayPlateId } from '../data/readerContent';

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* 1. Building 3D Rainy Study: Lighting Curtain + Camera Telemetry Plate */
function StudyLightingPlate() {
  const [tab, setTab] = useState<'light' | 'camera'>('light');
  const [split, setSplit] = useState(54);
  const [lampOn, setLampOn] = useState(true);
  const [camMode, setCamMode] = useState<'after' | 'before'>('after');

  return (
    <figure className="rr-plate" aria-label="书房光影与运镜显微镜">
      <div className="rr-plate-head">
        <span className="rr-plate-kicker">FIG. 01 · 实时剖面对照</span>
        <div className="rr-plate-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'light'}
            className={tab === 'light' ? 'is-on' : ''} onClick={() => setTab('light')}>
            双态光照剖面
          </button>
          <button type="button" role="tab" aria-selected={tab === 'camera'}
            className={tab === 'camera' ? 'is-on' : ''} onClick={() => setTab('camera')}>
            运镜帧耗时实测
          </button>
        </div>
      </div>

      {tab === 'light' ? (
        <div className="rr-plate-body">
          <div className="rr-curtain-stage" data-lamp={lampOn ? 'warm' : 'cold'}>
            {/* Left layer: Flat plastic real-time look */}
            <svg viewBox="0 0 600 230" className="rr-curtain-svg" aria-hidden="true">
              <rect width="600" height="230" fill="#2d333c" />
              <rect x="0" y="156" width="600" height="74" fill="#4f4842" />
              {/* Flat window */}
              <rect x="200" y="18" width="200" height="122" fill="#3a4b5f" stroke="#5c626b" strokeWidth="4" />
              <line x1="300" y1="18" x2="300" y2="140" stroke="#5c626b" strokeWidth="3" />
              {/* Washed-out uniform plastic desk & lamp */}
              <polygon points="105,82 155,82 175,124 85,124" fill="#8b6d52" />
              <rect x="126" y="124" width="8" height="44" fill="#8a7c45" />
              <rect x="108" y="166" width="44" height="6" fill="#8a7c45" />
              {/* Muddy brass trophy & flat monitor */}
              <rect x="236" y="96" width="128" height="66" rx="2" fill="#3b424c" stroke="#646b75" strokeWidth="2" />
              <circle cx="468" cy="128" r="19" fill="#8b7d3c" />
              <rect x="456" y="147" width="24" height="18" fill="#4a4e54" />
              <text x="16" y="28" fill="#d0d5dc" fontSize="11" fontFamily="JetBrains Mono, monospace">
                无烘焙实时平光 · 暗部发灰 / 金属发浑
              </text>
            </svg>

            {/* Right layer: Cycles GI + Specular Occlusion clipped by split */}
            <svg
              viewBox="0 0 600 230"
              className="rr-curtain-svg rr-curtain-top"
              style={{ clipPath: `inset(0 0 0 ${split}%)` }}
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="pl-warm-cone" cx="22%" cy="56%" r="58%">
                  <stop offset="0%" stopColor={lampOn ? '#ffcf86' : '#6ea4d8'} stopOpacity={lampOn ? 0.56 : 0.24} />
                  <stop offset="48%" stopColor={lampOn ? '#b9692d' : '#26446a'} stopOpacity={lampOn ? 0.28 : 0.16} />
                  <stop offset="100%" stopColor="#090d16" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="pl-night-win" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0c182c" />
                  <stop offset="65%" stopColor="#1b304d" />
                  <stop offset="100%" stopColor="#354254" />
                </linearGradient>
                <radialGradient id="pl-gold" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor={lampOn ? '#fff2c2' : '#9cc2e8'} />
                  <stop offset="45%" stopColor={lampOn ? '#cf9435' : '#4a627a'} />
                  <stop offset="100%" stopColor="#1f150a" />
                </radialGradient>
              </defs>
              <rect width="600" height="230" fill={lampOn ? '#120e0c' : '#090e18'} />
              {/* Rainy window with refraction bokeh */}
              <rect x="200" y="18" width="200" height="122" fill="url(#pl-night-win)" stroke={lampOn ? '#432d1c' : '#223147'} strokeWidth="4" />
              <circle cx="248" cy="108" r="11" fill="#e6a85c" opacity="0.22" />
              <circle cx="348" cy="96" r="14" fill="#82b4e6" opacity="0.20" />
              <g stroke="#9ec5ea" strokeOpacity="0.45" strokeWidth="1">
                <line x1="226" y1="28" x2="218" y2="72" />
                <line x1="274" y1="42" x2="264" y2="98" />
                <line x1="332" y1="24" x2="322" y2="86" />
                <line x1="372" y1="50" x2="362" y2="112" />
              </g>
              <line x1="300" y1="18" x2="300" y2="140" stroke={lampOn ? '#3f2a1a' : '#1f2e44'} strokeWidth="3" />
              {/* Walnut desk with GI pool */}
              <rect x="0" y="156" width="600" height="74" fill={lampOn ? '#2d1c12' : '#121824'} />
              <rect width="600" height="230" fill="url(#pl-warm-cone)" />
              {/* Copper lamp with inner warm glow */}
              <ellipse cx="130" cy="124" rx="44" ry="8" fill={lampOn ? '#ffda92' : '#354860'} opacity={lampOn ? 0.92 : 0.35} />
              <polygon points="105,82 155,82 175,124 85,124" fill={lampOn ? '#8f4122' : '#2a262a'} />
              <rect x="126" y="124" width="8" height="44" fill={lampOn ? '#c9974c' : '#4a5568'} />
              <rect x="108" y="166" width="44" height="6" fill={lampOn ? '#a97938' : '#3b4555'} />
              {/* Obsidian monitor with rim reflection */}
              <rect x="236" y="96" width="128" height="66" rx="2" fill="#0b0f16" stroke={lampOn ? '#5d4732' : '#2e3e56'} strokeWidth="2" />
              <line x1="238" y1="98" x2="362" y2="98" stroke={lampOn ? '#f2ba72' : '#7eb0df'} strokeOpacity="0.48" strokeWidth="1.2" />
              {/* True Fresnel 24K Ballon d'Or */}
              <circle cx="468" cy="128" r="19" fill="url(#pl-gold)" />
              <rect x="456" y="147" width="24" height="18" fill="#131418" />
              <text x="584" y="28" textAnchor="end" fill={lampOn ? '#f7d89c' : '#b7d4f2'} fontSize="11" fontFamily="JetBrains Mono, monospace">
                {lampOn ? 'Cycles 2700K GI + 镜面遮蔽' : '冷月暗适应 · 6 点微光'}
              </text>
            </svg>

            <div className="rr-curtain-line" style={{ left: `${split}%` }} aria-hidden="true">
              <span>⇄</span>
            </div>
          </div>

          <div className="rr-plate-controls">
            <label className="rr-plate-slider">
              <span>剖面位置 {split}%</span>
              <input type="range" min={12} max={88} value={split}
                onChange={e => setSplit(Number(e.target.value))} />
            </label>
            <button type="button" className="rr-plate-btn" onClick={() => setLampOn(v => !v)}>
              {lampOn ? '模拟关灯（冷月暗适应）' : '重新点亮 2700K 暖灯'}
            </button>
          </div>
        </div>
      ) : (
        <div className="rr-plate-body">
          <div className="rr-plate-controls rr-plate-row-tight">
            <button type="button" className={`rr-plate-btn ${camMode === 'before' ? 'is-on' : ''}`}
              onClick={() => setCamMode('before')}>
              重构前（卡顿 + 晕镜）
            </button>
            <button type="button" className={`rr-plate-btn ${camMode === 'after' ? 'is-on' : ''}`}
              onClick={() => setCamMode('after')}>
              重构后（恒定 35° + 异步回读）
            </button>
          </div>

          <div className="rr-metric-grid">
            <div className="rr-metric-card">
              <small>拖拽单帧计算峰值</small>
              <strong className={camMode === 'before' ? 'is-warn' : ''}>
                {camMode === 'before' ? '108.8 ms' : '12.0 ms'}
              </strong>
              <span>{camMode === 'before' ? '每 320ms 同步回读逼停 GPU' : '拖拽期停测 + PBO 异步回读'}</span>
            </div>
            <div className="rr-metric-card">
              <small>环视焦距畸变 ΔFOV</small>
              <strong className={camMode === 'before' ? 'is-warn' : ''}>
                {camMode === 'before' ? '+8.46°' : '0.00°'}
              </strong>
              <span>{camMode === 'before' ? '希区柯克变焦 + 1.16m 横移' : '恒定 35° 圆弧转椅视角'}</span>
            </div>
            <div className="rr-metric-card">
              <small>明日快递落地跳变</small>
              <strong className={camMode === 'before' ? 'is-warn' : ''}>
                {camMode === 'before' ? '+39.0 cm' : '0.0 cm'}
              </strong>
              <span>{camMode === 'before' ? '落地后被 minY 强弹 + 37ms 抢弹窗' : '710ms 开盖 → 910ms 落稳 → 右侧浮单'}</span>
            </div>
          </div>
        </div>
      )}
    </figure>
  );
}

/* 2. LLM Wiki Hard Foundation: Hallucination Compounding vs Immutable Raw Simulator */
function WikiCompoundPlate() {
  const [mode, setMode] = useState<'hard' | 'naive'>('hard');
  const [step, setStep] = useState<0 | 1 | 2>(1);

  const steps = [
    '1. 初始实测入库',
    '2. 新日志推翻旧结论',
    '3. 三月后二次引用',
  ] as const;

  const naiveNodes = [
    [
      { file: 'notes/部署记录.md', status: '自由改写', ok: true, body: 'Caddy 默认启用 HTTP/3，实测首页打开挺快。' },
      { file: 'notes/上线清单.md', status: '复制摘要', ok: true, body: '建议保持 HTTP/3 默认开启以提升跨境速度。' },
    ],
    [
      { file: 'notes/部署记录.md', status: '覆盖旧段', ok: false, body: '晚高峰偶尔卡顿，AI 自动润色为“已优化缓存策略，整体流畅”。' },
      { file: 'notes/上线清单.md', status: '未同步', ok: false, body: '仍写着“开启 HTTP/3 提升跨境速度”，找不到原始抓包依据。' },
    ],
    [
      { file: 'notes/部署记录.md', status: '二次转述', ok: false, body: 'AI 读旧摘要再总结：“本项目采用 HTTP/3 + 多级缓存，实测零卡顿”。' },
      { file: 'notes/上线清单.md', status: '幻觉复利', ok: false, body: '新机器搬家直接照抄错误结论，故障重演且无原始日志可查。' },
    ],
  ][step];

  const hardNodes = [
    [
      { file: 'raw/2026-10-cn2-trace.log', status: '不可变原件', ok: true, body: '原始 curl / Chrome 抓包冻结存档，禁止 AI 润色或改写。' },
      { file: 'wiki/caddy-transport.md', status: 'verified', ok: true, body: '引用 [[2026-10-cn2-trace]]：初期默认 H3 轻载正常，待晚高峰复测。' },
    ],
    [
      { file: 'raw/2026-11-udp-loss.log', status: '新增原件', ok: true, body: '晚高峰 UDP 丢包致资源停滞；改 protocols h1 h2 后尾延迟平稳。' },
      { file: 'wiki/caddy-transport.md', status: '取代旧结论', ok: true, body: '现行结论锁定 h1/h2，显式标注取代 10 月初判，双链指向两份 raw。' },
    ],
    [
      { file: 'project/deploy-checklist.md', status: 'Linter 通过', ok: true, body: 'Python 校验 0.3s 确认 0 断链；新机迁移直接读取现行 active 结论。' },
      { file: 'archive/2026-10-draft.md', status: '已归档隔离', ok: true, body: '旧稿沉入 archive，日常检索默认过滤 status=active，不再误导。' },
    ],
  ][step];

  const cards = mode === 'hard' ? hardNodes : naiveNodes;

  return (
    <figure className="rr-plate" aria-label="幻觉复利与硬地基隔离推演器">
      <div className="rr-plate-head">
        <span className="rr-plate-kicker">FIG. 02 · 知识演化推演</span>
        <div className="rr-plate-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'naive'}
            className={mode === 'naive' ? 'is-on' : ''} onClick={() => setMode('naive')}>
            无校验自动覆写
          </button>
          <button type="button" role="tab" aria-selected={mode === 'hard'}
            className={mode === 'hard' ? 'is-on' : ''} onClick={() => setMode('hard')}>
            不可变 raw + Linter
          </button>
        </div>
      </div>

      <div className="rr-plate-body">
        <div className="rr-step-bar" role="group" aria-label="演化阶段">
          {steps.map((label, idx) => (
            <button key={label} type="button"
              className={`rr-plate-btn ${step === idx ? 'is-on' : ''}`}
              onClick={() => setStep(idx as 0 | 1 | 2)}>
              {label}
            </button>
          ))}
        </div>

        <div className="rr-wiki-grid">
          {cards.map(card => (
            <div key={card.file} className={`rr-wiki-card ${card.ok ? '' : 'is-corrupt'}`}>
              <div className="rr-wiki-top">
                <code>{card.file}</code>
                <span>{card.status}</span>
              </div>
              <p>{card.body}</p>
            </div>
          ))}
        </div>
      </div>
    </figure>
  );
}

/* 3. Self-Hosting & Domain: HTTP/3 UDP Loss vs Caddy H2 Race */
function SelfhostHttp3Plate() {
  const [udpLoss, setUdpLoss] = useState(18);
  const [runId, setRunId] = useState(0);
  const assets = [
    { name: 'index.html', kb: 12, h2Base: 48, h3Base: 44 },
    { name: 'noto-serif-sc.woff2', kb: 490, h2Base: 195, h3Base: 188 },
    { name: 'study_room_v8.glb', kb: 2680, h2Base: 640, h3Base: 620 },
    { name: 'lm_room_warm.webp', kb: 740, h2Base: 310, h3Base: 300 },
    { name: 'rain-vista.webp', kb: 210, h2Base: 165, h3Base: 160 },
  ];

  // Deterministic pseudo-jitter keyed by runId so replay feels alive without randomness flapping renders
  const jitter = (idx: number) => ((runId * 37 + idx * 19) % 11) - 5;
  const h2Times = assets.map((a, i) => Math.round(a.h2Base + udpLoss * 1.4 + jitter(i) * 4));
  const h3Times = assets.map((a, i) => {
    const udpStall = udpLoss > 8 ? Math.round(Math.pow(udpLoss - 6, 1.55) * (a.kb > 400 ? 18 : 6.5)) : 0;
    return Math.round(a.h3Base + udpStall + jitter(i + 2) * 8);
  });
  const h2Max = Math.max(...h2Times);
  const h3Max = Math.max(...h3Times);
  const scaleMax = Math.max(h3Max, h2Max, 1200);

  return (
    <figure className="rr-plate" aria-label="HTTP/3 UDP 丢包与 Caddy H2 对比">
      <div className="rr-plate-head">
        <span className="rr-plate-kicker">FIG. 03 · 跨境加载协议对照</span>
        <button type="button" className="rr-plate-btn" onClick={() => setRunId(n => n + 1)}>
          重新压测 5 项资源
        </button>
      </div>

      <div className="rr-plate-body">
        <label className="rr-plate-slider">
          <span>模拟晚高峰运营商 UDP 限速 / 丢包率：{udpLoss}%</span>
          <input type="range" min={0} max={35} value={udpLoss}
            onChange={e => setUdpLoss(Number(e.target.value))} />
        </label>

        <div className="rr-race-cols">
          <div className="rr-race-col">
            <div className="rr-race-title">
              <strong>默认 HTTP/3 (QUIC / UDP)</strong>
              <span className={h3Max > 1400 ? 'is-warn' : ''}>{h3Max} ms</span>
            </div>
            {assets.map((a, i) => (
              <div key={a.name} className="rr-race-row">
                <code>{a.name}</code>
                <div className="rr-race-track">
                  <div
                    className={`rr-race-bar ${h3Times[i] > 1400 ? 'is-stall' : 'is-h3'}`}
                    style={{ width: `${Math.max(6, (h3Times[i] / scaleMax) * 100)}%` }}
                  />
                </div>
                <small>{h3Times[i]}ms</small>
              </div>
            ))}
          </div>

          <div className="rr-race-col">
            <div className="rr-race-title">
              <strong>Caddy protocols h1 h2 (纯 TCP)</strong>
              <span>{h2Max} ms</span>
            </div>
            {assets.map((a, i) => (
              <div key={a.name} className="rr-race-row">
                <code>{a.name}</code>
                <div className="rr-race-track">
                  <div
                    className="rr-race-bar is-h2"
                    style={{ width: `${Math.max(6, (h2Times[i] / scaleMax) * 100)}%` }}
                  />
                </div>
                <small>{h2Times[i]}ms</small>
              </div>
            ))}
          </div>
        </div>
        <p className="rr-plate-note">
          {udpLoss <= 6
            ? '链路理想时两者几乎持平；一旦跨境 UDP 触发限速，差距会迅速拉开。'
            : `在 ${udpLoss}% UDP 丢包下，HTTP/3 大文件尾延迟拉长至 ${h3Max} ms，而锁定 H2 仍稳在 ${h2Max} ms。`}
        </p>
      </div>
    </figure>
  );
}

/* 4. Invisible Details of Feel: Interruptible Spring vs Fixed-Duration Easing */
function SpringInterruptPlate() {
  const [target, setTarget] = useState<0 | 1>(0);
  const [preset, setPreset] = useState<'snappy' | 'gentle' | 'bouncy'>('snappy');
  const [interrupts, setInterrupts] = useState(0);
  const [springPos, setSpringPos] = useState(0);
  const [easePos, setEasePos] = useState(0);
  const [springVel, setSpringVel] = useState(0);

  const springRef = useRef({ x: 0, v: 0, target: 0 });
  const easeRef = useRef({ startX: 0, target: 0, t0: 0, x: 0, dur: 460 });
  const presetParams = {
    snappy: { k: 220, d: 28, label: '书房跟手（临界阻尼）' },
    gentle: { k: 120, d: 22, label: '柔和长镜' },
    bouncy: { k: 240, d: 15, label: '微回弹弹簧' },
  }[preset];

  function flipTarget() {
    const next: 0 | 1 = target === 0 ? 1 : 0;
    const now = performance.now();
    const inFlight = Math.abs(springRef.current.x - springRef.current.target) > 0.04;
    if (inFlight) setInterrupts(c => c + 1);
    springRef.current.target = next;
    easeRef.current = { startX: easeRef.current.x, target: next, t0: now, x: easeRef.current.x, dur: 460 };
    setTarget(next);
    if (prefersReducedMotion()) {
      springRef.current.x = next;
      springRef.current.v = 0;
      easeRef.current.x = next;
      setSpringPos(next);
      setEasePos(next);
      setSpringVel(0);
    }
  }

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    let prev = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.032, (now - prev) / 1000);
      prev = now;
      // Spring preserves velocity across mid-flight target flips
      const s = springRef.current;
      const acc = -presetParams.k * (s.x - s.target) - presetParams.d * s.v;
      s.v += acc * dt;
      s.x += s.v * dt;

      // Fixed-duration ease-in-out resets velocity to 0 on every interruption
      const e = easeRef.current;
      const u = Math.min(1, Math.max(0, (now - e.t0) / e.dur));
      const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      e.x = e.startX + (e.target - e.startX) * eased;

      setSpringPos(s.x);
      setSpringVel(s.v);
      setEasePos(e.x);

      const settled = Math.abs(s.x - s.target) < 0.0008 && Math.abs(s.v) < 0.004 && u >= 1;
      if (!settled) {
        raf = requestAnimationFrame(step);
      } else {
        s.x = s.target;
        s.v = 0;
        e.x = e.target;
        setSpringPos(s.target);
        setSpringVel(0);
        setEasePos(e.target);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, preset, presetParams.k, presetParams.d]);

  const clampPct = (v: number) => `${Math.max(-4, Math.min(104, v * 100)).toFixed(1)}%`;

  return (
    <figure className="rr-plate" aria-label="可打断弹簧与固定时间曲线对照">
      <div className="rr-plate-head">
        <span className="rr-plate-kicker">FIG. 04 · 中途打断手感实验</span>
        <div className="rr-plate-tabs">
          {(['snappy', 'gentle', 'bouncy'] as const).map(key => (
            <button key={key} type="button"
              className={preset === key ? 'is-on' : ''} onClick={() => setPreset(key)}>
              {key === 'snappy' ? '临界阻尼' : key === 'gentle' ? '柔和' : '微回弹'}
            </button>
          ))}
        </div>
      </div>

      <div className="rr-plate-body">
        <div className="rr-spring-lane">
          <div className="rr-spring-meta">
            <span>固定时长 Ease-In-Out (460ms)</span>
            <small>打断时速度清零再起步</small>
          </div>
          <div className="rr-spring-rail">
            <div className="rr-spring-puck is-ease" style={{ left: `calc(${clampPct(easePos)} * 0.84)` }} />
          </div>
        </div>

        <div className="rr-spring-lane">
          <div className="rr-spring-meta">
            <span>{presetParams.label}</span>
            <small>当前速度 v = {springVel.toFixed(2)} / s</small>
          </div>
          <div className="rr-spring-rail">
            <div className="rr-spring-puck is-spring" style={{ left: `calc(${clampPct(springPos)} * 0.84)` }} />
          </div>
        </div>

        <div className="rr-plate-controls">
          <button type="button" className="rr-plate-btn is-accent" onClick={flipTarget}>
            快速连点打断方向（目标 → {target === 0 ? '右端' : '左端'}）
          </button>
          <span className="rr-plate-stat">中途打断次数：{interrupts}</span>
        </div>
      </div>
    </figure>
  );
}

/* 5. Breaking AI Statistical Convergence: Slop Template vs Visual World + Logo-Swap Test */
function SlopVsWorldPlate() {
  const [world, setWorld] = useState<'slop' | 'study'>('study');
  const [hideLogo, setHideLogo] = useState(false);

  return (
    <figure className="rr-plate" aria-label="AI 统计均值模板与视觉世界对照">
      <div className="rr-plate-head">
        <span className="rr-plate-kicker">FIG. 05 · 50ms 辨识与换 Logo 测试</span>
        <div className="rr-plate-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={world === 'slop'}
            className={world === 'slop' ? 'is-on' : ''} onClick={() => setWorld('slop')}>
            “帮我做个高级网站”
          </button>
          <button type="button" role="tab" aria-selected={world === 'study'}
            className={world === 'study' ? 'is-on' : ''} onClick={() => setWorld('study')}>
            空想阁视觉世界
          </button>
        </div>
      </div>

      <div className="rr-plate-body">
        {world === 'slop' ? (
          <div className="rr-specimen-slop">
            <div className="rr-slop-top">
              <span className="rr-slop-logo">{hideLogo ? '████████' : 'LJWen.AI'}</span>
              <span className="rr-slop-pill">NEXT-GEN · AI POWERED</span>
            </div>
            <h4>用前沿科技赋能无限可能</h4>
            <p>打造极致优雅的现代化数字体验，助力高效创新与灵感迸发。</p>
            <div className="rr-slop-bento">
              <div><strong>99.9%</strong><small>极致流畅</small></div>
              <div><strong>10×</strong><small>效率飞跃</small></div>
              <div><strong>∞</strong><small>无限创意</small></div>
            </div>
          </div>
        ) : (
          <div className="rr-specimen-study">
            <div className="rr-study-top">
              <span className="rr-study-logo">{hideLogo ? '□□□' : '空想阁 · LJWEN'}</span>
              <span className="rr-study-meta">暖棉纸 #F3EFE6 · 2700K</span>
            </div>
            <h4>窗外深雨，阁内暖灯。</h4>
            <p>记录真造过的东西、跑过的配速，以及推翻了十四遍才肯留下的细节。token 很便宜，品位得自己攒。</p>
            <div className="rr-study-foot">
              <span>Ⅰ 档案</span><span>Ⅱ 造物</span><span>Ⅲ 手记</span><span>Ⅳ 藏录</span>
            </div>
          </div>
        )}

        <div className="rr-plate-controls">
          <button type="button" className={`rr-plate-btn ${hideLogo ? 'is-on' : ''}`}
            onClick={() => setHideLogo(v => !v)}>
            {hideLogo ? '恢复左上角站名' : '遮掉站名（执行换 Logo 测试）'}
          </button>
          <span className="rr-plate-stat">
            {hideLogo
              ? world === 'slop'
                ? '遮掉名字后，套给任何一家初创公司都毫无违和感。'
                : '遮掉名字后，纸色、口吻和克制的留白依然指向同一间书房。'
              : '点击按钮试试把站名擦掉。'}
          </span>
        </div>
      </div>
    </figure>
  );
}

const PLATES: Record<EssayPlateId, () => React.JSX.Element> = {
  'study-lighting': StudyLightingPlate,
  'wiki-compound': WikiCompoundPlate,
  'selfhost-http3': SelfhostHttp3Plate,
  'spring-interrupt': SpringInterruptPlate,
  'slop-vs-world': SlopVsWorldPlate,
};

export function EssayPlate({ id }: { id: EssayPlateId }) {
  const Plate = PLATES[id];
  return <Plate />;
}

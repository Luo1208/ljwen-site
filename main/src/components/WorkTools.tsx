import { useEffect, useMemo, useRef, useState } from 'react';
import type { FULL_WORKS } from '../data/readerContent';
import { MixerPreview, type PreviewCue } from '../lib/mixerPreview';
import { studySoundscape } from '../lib/studySoundscape';

type ToolName = typeof FULL_WORKS[number]['slug'];

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const pad = (n: number) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
function formatHMS(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}
function formatPace(secPerKm: number) {
  const s = Math.max(1, Math.round(secPerKm));
  return `${Math.floor(s / 60)}'${pad(s % 60)}"`;
}

/* ============================================================================
 * 1. RAIN GLASS PHYSICS SANDBOX
 * Interactive misty night window with fog wiping, droplet coalescence & optics.
 * ============================================================================ */
interface Raindrop {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  stuck: number;
  trail: number;
}

function RainGlassLab() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgRef = useRef<HTMLCanvasElement | null>(null);
  const fogRef = useRef<HTMLCanvasElement | null>(null);
  const dropsRef = useRef<Raindrop[]>([]);
  const draggingRef = useRef<{ active: boolean; x: number; y: number; moved: boolean }>({
    active: false, x: 0, y: 0, moved: false,
  });

  const [windDeg, setWindDeg] = useState(11);
  const [rainRate, setRainRate] = useState(58);
  const [warmth, setWarmth] = useState(72); // 0 = 6500K cold moonlight, 100 = 2700K warm lamp
  const [paused, setPaused] = useState(() => prefersReducedMotion());
  const [dropCount, setDropCount] = useState(52);
  const [wipePct, setWipePct] = useState(0);

  const paramsRef = useRef({ windDeg, rainRate, warmth, paused });
  paramsRef.current = { windDeg, rainRate, warmth, paused };

  function paintBackdrop(bg: HTMLCanvasElement, warmMix: number) {
    const w = bg.width;
    const h = bg.height;
    const ctx = bg.getContext('2d')!;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#07101f');
    sky.addColorStop(0.54, '#13243c');
    sky.addColorStop(0.84, '#243142');
    sky.addColorStop(1, '#121722');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Distant Parisian rooftops silhouette
    ctx.fillStyle = '#09111e';
    const roofs = [
      [0, 148, 86], [76, 132, 92], [160, 142, 74], [228, 124, 104],
      [322, 138, 82], [398, 128, 96], [488, 144, 120],
    ];
    for (const [rx, ry, rw] of roofs) {
      ctx.fillRect(rx, ry, rw, h - ry);
      ctx.beginPath();
      ctx.moveTo(rx - 4, ry);
      ctx.lineTo(rx + rw * 0.5, ry - 18);
      ctx.lineTo(rx + rw + 4, ry);
      ctx.fill();
    }

    // Blurred street bokeh lights
    const bokeh: [number, number, number, string, number][] = [
      [78, 196, 36, '#f6b868', 0.48],
      [152, 224, 24, '#ffd998', 0.42],
      [242, 190, 44, '#e79d4e', 0.46],
      [338, 218, 32, '#82b6e6', 0.36],
      [414, 186, 40, '#f3b264', 0.48],
      [506, 208, 34, '#79aee0', 0.34],
      [554, 178, 26, '#ffd28e', 0.40],
      [194, 152, 14, '#f8cc7c', 0.32],
      [452, 148, 16, '#90c2f0', 0.30],
    ];
    for (const [bx, by, br, col, alpha] of bokeh) {
      const g = ctx.createRadialGradient(bx, by, 1, bx, by, br);
      g.addColorStop(0, col);
      g.addColorStop(0.5, col + '66');
      g.addColorStop(1, col + '00');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Indoor lamp warm reflection glow on upper-left glass
    if (warmMix > 0.02) {
      const lamp = ctx.createRadialGradient(w * 0.14, h * 0.86, 10, w * 0.22, h * 0.78, w * 0.65);
      lamp.addColorStop(0, `rgba(255, 198, 118, ${(0.34 * warmMix).toFixed(3)})`);
      lamp.addColorStop(0.55, `rgba(198, 112, 52, ${(0.14 * warmMix).toFixed(3)})`);
      lamp.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lamp;
      ctx.fillRect(0, 0, w, h);
    }

    // Subtle wooden French window mullion cross
    ctx.strokeStyle = `rgba(${Math.round(32 + warmMix * 38)}, ${Math.round(28 + warmMix * 20)}, ${Math.round(30 + warmMix * 6)}, 0.72)`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.moveTo(0, h * 0.46);
    ctx.lineTo(w, h * 0.46);
    ctx.stroke();
  }

  function refillFog(alpha = 0.72) {
    const fog = fogRef.current;
    if (!fog) return;
    const ctx = fog.getContext('2d')!;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, fog.width, fog.height);
    const g = ctx.createLinearGradient(0, 0, 0, fog.height);
    g.addColorStop(0, `rgba(182, 204, 224, ${alpha})`);
    g.addColorStop(1, `rgba(154, 178, 202, ${Math.min(0.86, alpha + 0.08)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, fog.width, fog.height);
    setWipePct(0);
  }

  function clearFog() {
    const fog = fogRef.current;
    if (!fog) return;
    fog.getContext('2d')!.clearRect(0, 0, fog.width, fog.height);
    setWipePct(100);
  }

  function wipeAt(x: number, y: number, radius: number) {
    const fog = fogRef.current;
    if (!fog) return;
    const ctx = fog.getContext('2d')!;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const g = ctx.createRadialGradient(x, y, radius * 0.25, x, y, radius);
    g.addColorStop(0, 'rgba(0,0,0,0.92)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function spawnDrop(x?: number, y?: number, big = false) {
    const w = 600, h = 280;
    const r = big ? 4.8 + Math.random() * 2.4 : 1.7 + Math.random() * 3.1;
    dropsRef.current.push({
      x: x ?? Math.random() * w,
      y: y ?? Math.random() * h * 0.85,
      r,
      vx: 0,
      vy: big ? 18 : 0,
      stuck: big ? 0 : Math.random() * 0.8,
      trail: 0,
    });
    if (dropsRef.current.length > 135) dropsRef.current.splice(0, dropsRef.current.length - 135);
  }

  useEffect(() => {
    const bg = bgRef.current;
    if (bg) paintBackdrop(bg, warmth / 100);
  }, [warmth]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = 600, H = 280;
    canvas.width = W;
    canvas.height = H;

    const bg = document.createElement('canvas');
    bg.width = W;
    bg.height = H;
    bgRef.current = bg;
    paintBackdrop(bg, paramsRef.current.warmth / 100);

    const fog = document.createElement('canvas');
    fog.width = W;
    fog.height = H;
    fogRef.current = fog;
    refillFog(0.68);

    dropsRef.current = [];
    for (let i = 0; i < 56; i++) spawnDrop();

    const ctx = canvas.getContext('2d')!;
    let raf = 0;
    let last = performance.now();
    let statAccum = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { windDeg: wDeg, rainRate: rate, paused: isPaused } = paramsRef.current;
      const windRad = (wDeg * Math.PI) / 180;

      if (!isPaused) {
        // Gentle condensation re-fogging
        const fctx = fog.getContext('2d')!;
        fctx.globalCompositeOperation = 'source-over';
        fctx.fillStyle = `rgba(170, 192, 214, ${(dt * 0.012).toFixed(4)})`;
        fctx.fillRect(0, 0, W, H);

        // Spawn ambient rain
        if (Math.random() < (rate / 100) * dt * 20) spawnDrop(Math.random() * W, Math.random() * H * 0.72);

        const drops = dropsRef.current;
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          if (d.r > 3.1) {
            const grav = (d.r - 2.6) * 24;
            d.vy = Math.min(145, d.vy + grav * dt);
            d.vx = Math.sin(windRad) * d.vy * 0.52 + Math.sin(now * 0.004 + i) * 3.5;
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.trail += d.vy * dt;
            wipeAt(d.x, d.y, d.r * 1.45);
            if (d.trail > 14 + Math.random() * 12 && drops.length < 130) {
              d.trail = 0;
              d.r = Math.max(2.1, d.r - 0.14);
              drops.push({ x: d.x + (Math.random() - 0.5) * 2, y: d.y - d.r * 1.2, r: 1.25 + Math.random() * 0.65, vx: 0, vy: 0, stuck: 1, trail: 0 });
            }
          } else {
            d.vy *= 0.9;
            d.r = Math.min(3.4, d.r + dt * 0.03 * (rate / 50));
          }

          // Drop coalescence (area conservation)
          for (let j = i - 1; j >= 0; j--) {
            const o = drops[j];
            const dx = d.x - o.x;
            const dy = d.y - o.y;
            const lim = (d.r + o.r) * 0.86;
            if (dx * dx + dy * dy < lim * lim) {
              const nr = Math.min(7.8, Math.hypot(d.r, o.r));
              if (d.r >= o.r) {
                d.r = nr;
                d.vy = Math.max(d.vy, o.vy) + 9;
                drops.splice(j, 1);
                i--;
              } else {
                o.r = nr;
                o.vy = Math.max(d.vy, o.vy) + 9;
                drops.splice(i, 1);
                break;
              }
            }
          }
          if (i >= 0 && drops[i] && (drops[i].y > H + 12 || drops[i].x < -20 || drops[i].x > W + 20)) {
            drops.splice(i, 1);
          }
        }
      }

      // Composite: crisp night view + frosted condensation + optical raindrops
      ctx.drawImage(bg, 0, 0);
      ctx.save();
      ctx.globalAlpha = 0.62;
      ctx.drawImage(fog, 0, 0);
      ctx.restore();

      // Subtle external falling rain streaks
      ctx.save();
      ctx.strokeStyle = 'rgba(182, 212, 240, 0.22)';
      ctx.lineWidth = 1;
      const tShift = (now * 0.24) % 1;
      for (let k = 0; k < Math.round(rate * 0.45); k++) {
        const sx = ((k * 97.3 + now * 0.08 * Math.sin(windRad)) % W + W) % W;
        const sy = ((k * 53.1 + tShift * H * 1.4) % (H + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.sin(windRad) * 18, sy + 22);
        ctx.stroke();
      }
      ctx.restore();

      // Render optical refractive raindrops
      for (const d of dropsRef.current) {
        const rx = d.r * 0.92;
        const ry = d.r * (d.vy > 20 ? 1.24 : 1.04);
        ctx.save();
        ctx.translate(d.x, d.y);
        // Soft glass bottom meniscus shadow
        ctx.fillStyle = 'rgba(6, 12, 22, 0.22)';
        ctx.beginPath();
        ctx.ellipse(0.4, 1.0, rx * 1.02, ry * 1.02, 0, 0, Math.PI * 2);
        ctx.fill();

        // Clipped inverted mini-refraction sample from backdrop
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.clip();
        const sx = Math.max(0, Math.min(W - 36, d.x - 18));
        const sy = Math.max(0, Math.min(H - 36, d.y - 18));
        ctx.save();
        ctx.scale(1, -1);
        ctx.drawImage(bg, sx, sy, 36, 36, -rx * 1.15, -ry * 1.15, rx * 2.3, ry * 2.3);
        ctx.restore();

        // Crystal rim glow + subtle warm caustic belly
        const sheen = ctx.createRadialGradient(-rx * 0.34, -ry * 0.38, 0.2, 0, 0, ry * 1.15);
        sheen.addColorStop(0, 'rgba(255, 252, 240, 0.92)');
        sheen.addColorStop(0.28, 'rgba(210, 234, 255, 0.24)');
        sheen.addColorStop(0.78, 'rgba(248, 214, 152, 0.32)');
        sheen.addColorStop(1, 'rgba(186, 216, 244, 0.24)');
        ctx.fillStyle = sheen;
        ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
        ctx.strokeStyle = 'rgba(220, 238, 255, 0.38)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx - 0.3, ry - 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      statAccum += dt;
      if (statAccum > 0.35) {
        statAccum = 0;
        setDropCount(dropsRef.current.length);
      }
      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, []);

  function toCanvasCoords(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  }

  return (
    <div className="rr-lab">
      <div className="rr-lab-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="rr-rain-canvas"
          aria-label="可擦拭和点击落雨的雨窗玻璃画布"
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = toCanvasCoords(e);
            draggingRef.current = { active: true, x: pt.x, y: pt.y, moved: false };
            wipeAt(pt.x, pt.y, 24);
          }}
          onPointerMove={e => {
            if (!draggingRef.current.active) return;
            const pt = toCanvasCoords(e);
            const dist = Math.hypot(pt.x - draggingRef.current.x, pt.y - draggingRef.current.y);
            if (dist > 3) {
              draggingRef.current.moved = true;
              const steps = Math.max(1, Math.ceil(dist / 6));
              for (let s = 1; s <= steps; s++) {
                const t = s / steps;
                wipeAt(
                  draggingRef.current.x + (pt.x - draggingRef.current.x) * t,
                  draggingRef.current.y + (pt.y - draggingRef.current.y) * t,
                  22,
                );
              }
              draggingRef.current.x = pt.x;
              draggingRef.current.y = pt.y;
              setWipePct(p => Math.min(100, p + 1));
            }
          }}
          onPointerUp={e => {
            if (!draggingRef.current.active) return;
            const pt = toCanvasCoords(e);
            if (!draggingRef.current.moved) {
              spawnDrop(pt.x, pt.y, true);
              spawnDrop(pt.x + 8, pt.y - 6, false);
              setDropCount(dropsRef.current.length);
            }
            draggingRef.current.active = false;
          }}
          onPointerCancel={() => { draggingRef.current.active = false; }}
        />
        <div className="rr-lab-hud-bar">
          <span>拖动擦拭冷雾 · 轻点落大雨滴</span>
          <span>水珠 {dropCount} 颗{wipePct > 0 ? ` · 已擦拭` : ''}</span>
        </div>
      </div>

      <div className="rr-lab-controls">
        <label className="rr-lab-slider">
          <span>风偏角度 <b>{windDeg > 0 ? `+${windDeg}°` : `${windDeg}°`}</b></span>
          <input type="range" min={-25} max={25} value={windDeg} onChange={e => setWindDeg(Number(e.target.value))} />
        </label>
        <label className="rr-lab-slider">
          <span>雨势密度 <b>{rainRate}%</b></span>
          <input type="range" min={10} max={100} value={rainRate} onChange={e => setRainRate(Number(e.target.value))} />
        </label>
        <label className="rr-lab-slider">
          <span>室内色温 <b>{Math.round(6500 - (warmth / 100) * 3800)}K</b></span>
          <input type="range" min={0} max={100} value={warmth} onChange={e => setWarmth(Number(e.target.value))} />
        </label>
      </div>

      <div className="rr-lab-actions">
        <button type="button" className="rr-lab-chip" onClick={() => refillFog(0.74)}>重新起雾</button>
        <button type="button" className="rr-lab-chip" onClick={clearFog}>一擦到底</button>
        <button type="button" className="rr-lab-chip" onClick={() => {
          for (let i = 0; i < 6; i++) spawnDrop(90 + Math.random() * 420, 30 + Math.random() * 140, true);
          setDropCount(dropsRef.current.length);
        }}>来一阵骤雨</button>
        <button type="button" className={`rr-lab-chip ${paused ? 'is-on' : ''}`} onClick={() => setPaused(p => !p)}>
          {paused ? '继续流动' : '定格观察'}
        </button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. OKLCH OPTICAL SCALE & CLREQ CHINESE TYPOGRAPHY MICROSCOPE
 * Exact OKLCH->sRGB math, HSL comparison, WCAG 2.1 + APCA Lc, and CLREQ ruler.
 * ============================================================================ */
function clamp01(x: number) { return Math.max(0, Math.min(1, x)); }
function linToSrgb(c: number) {
  const v = clamp01(c);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}
function srgbToLin(c: number) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function oklchToRgb(L: number, C: number, Hdeg: number): [number, number, number] {
  const h = (Hdeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  return [Math.round(linToSrgb(r) * 255), Math.round(linToSrgb(g) * 255), Math.round(linToSrgb(bl) * 255)];
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = ((h % 360) + 360) % 360 / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0, g = 0, b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c / 2;
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
function rgbHex([r, g, b]: [number, number, number]) {
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();
}
function relLuminance([r, g, b]: [number, number, number]) {
  return 0.2126 * srgbToLin(r / 255) + 0.7152 * srgbToLin(g / 255) + 0.0722 * srgbToLin(b / 255);
}
function wcagContrast(a: [number, number, number], b: [number, number, number]) {
  const la = relLuminance(a), lb = relLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function apcaLc(txt: [number, number, number], bg: [number, number, number]) {
  const yOf = ([r, g, b]: [number, number, number]) =>
    0.2126729 * Math.pow(r / 255, 2.4) + 0.7151522 * Math.pow(g / 255, 2.4) + 0.0721750 * Math.pow(b / 255, 2.4);
  let yTxt = yOf(txt), yBg = yOf(bg);
  if (yTxt < 0.022) yTxt += Math.pow(0.022 - yTxt, 1.414);
  if (yBg < 0.022) yBg += Math.pow(0.022 - yBg, 1.414);
  if (Math.abs(yBg - yTxt) < 0.0005) return 0;
  const sapc = yBg > yTxt
    ? (Math.pow(yBg, 0.56) - Math.pow(yTxt, 0.57)) * 1.14
    : (Math.pow(yBg, 0.65) - Math.pow(yTxt, 0.62)) * 1.14;
  if (Math.abs(sapc) < 0.1) return 0;
  return Math.round((sapc > 0 ? (sapc - 0.027) : (sapc + 0.027)) * 100);
}

const PAPER_RGB: [number, number, number] = [243, 239, 230];
const NIGHT_RGB: [number, number, number] = [12, 17, 26];

function OklchClreqLab() {
  const [mode, setMode] = useState<'color' | 'clreq'>('color');
  const [hue, setHue] = useState(34);
  const [chroma, setChroma] = useState(14); // 0.14
  const [pickedStep, setPickedStep] = useState(2);

  // CLREQ state
  const [sample, setSample] = useState(
    '在 2700K 黄铜台灯下读 OKLCH 色阶与 W3C CLREQ 排印指南：中英文与数字（如 1:19:59、50 Mbps）交界处留出 1/6em 呼吸缝，长文才不发挤。',
  );
  const [autospace, setAutospace] = useState(true);
  const [strictBreak, setStrictBreak] = useState(true);
  const [showRuler, setShowRuler] = useState(true);
  const [measureCh, setMeasureCh] = useState(34);
  const [lineHeight, setLineHeight] = useState(1.88);

  const steps = [0.28, 0.38, 0.48, 0.58, 0.68, 0.78, 0.88];
  const oklchRamp = useMemo(
    () => steps.map(L => {
      const rgb = oklchToRgb(L, chroma / 100, hue);
      return { L, rgb, hex: rgbHex(rgb), Y: relLuminance(rgb) };
    }),
    [hue, chroma],
  );
  const hslRamp = useMemo(
    () => steps.map(L => {
      const rgb = hslToRgb(hue, Math.min(0.88, (chroma / 100) * 4.2), L);
      return { L, rgb, hex: rgbHex(rgb), Y: relLuminance(rgb) };
    }),
    [hue, chroma],
  );

  const selectedOklch = oklchRamp[pickedStep] ?? oklchRamp[2];
  const selectedHsl = hslRamp[pickedStep] ?? hslRamp[2];
  const paperContrast = wcagContrast(selectedOklch.rgb, PAPER_RGB);
  const nightContrast = wcagContrast(selectedOklch.rgb, NIGHT_RGB);
  const paperApca = Math.abs(apcaLc(selectedOklch.rgb, PAPER_RGB));
  const nightApca = Math.abs(apcaLc(selectedOklch.rgb, NIGHT_RGB));

  const spacedSample = useMemo(() => {
    if (!autospace) return sample;
    // Insert crisp hair-space (U+2006 1/6em) at CJK <-> Latin/Digit boundaries so the visual diff works in every engine
    return sample
      .replace(/([\u4e00-\u9fff])([A-Za-z0-9])/g, '$1\u2006$2')
      .replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, '$1\u2006$2');
  }, [sample, autospace]);

  return (
    <div className="rr-lab">
      <div className="rr-lab-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'color'}
          className={mode === 'color' ? 'is-on' : ''} onClick={() => setMode('color')}>
          OKLCH vs HSL 光学色阶
        </button>
        <button type="button" role="tab" aria-selected={mode === 'clreq'}
          className={mode === 'clreq' ? 'is-on' : ''} onClick={() => setMode('clreq')}>
          W3C CLREQ 中文排印显微镜
        </button>
      </div>

      {mode === 'color' ? (
        <>
          <div className="rr-lab-actions">
            {[
              { name: '朱砂赭石', h: 34, c: 14, s: 2 },
              { name: '普鲁士夜蓝', h: 248, c: 11, s: 1 },
              { name: '古铜细线', h: 74, c: 11, s: 2 },
              { name: '纯黄亮度陷阱', h: 98, c: 17, s: 3 },
            ].map(p => (
              <button key={p.name} type="button" className="rr-lab-chip"
                onClick={() => { setHue(p.h); setChroma(p.c); setPickedStep(p.s); }}>
                {p.name}
              </button>
            ))}
          </div>

          <div className="rr-lab-controls">
            <label className="rr-lab-slider">
              <span>色相 Hue <b>{hue}°</b></span>
              <input type="range" min={0} max={360} value={hue} onChange={e => setHue(Number(e.target.value))} />
            </label>
            <label className="rr-lab-slider">
              <span>彩度 Chroma <b>{(chroma / 100).toFixed(2)}</b></span>
              <input type="range" min={2} max={22} value={chroma} onChange={e => setChroma(Number(e.target.value))} />
            </label>
          </div>

          <div className="rr-ramp-group">
            <div className="rr-ramp-label">
              <strong>OKLCH 等感知明度</strong>
              <small>点击色块测对比度 · 相对亮度 Y 平滑递增</small>
            </div>
            <div className="rr-ramp-strip">
              {oklchRamp.map((c, idx) => (
                <button key={c.L} type="button"
                  className={`rr-ramp-chip ${pickedStep === idx ? 'is-picked' : ''}`}
                  style={{ backgroundColor: c.hex, color: c.Y > 0.34 ? '#18191f' : '#f7f2e8' }}
                  onClick={() => setPickedStep(idx)}>
                  <span>L{Math.round(c.L * 100)}</span>
                  <small>Y {c.Y.toFixed(2)}</small>
                </button>
              ))}
            </div>

            <div className="rr-ramp-label">
              <strong>HSL 同名亮度对比</strong>
              <small>同 L={Math.round(selectedHsl.L * 100)} 时 Y={selectedHsl.Y.toFixed(2)}（切到黄色 vs 蓝色差距最剧烈）</small>
            </div>
            <div className="rr-ramp-strip">
              {hslRamp.map((c, idx) => (
                <button key={c.L} type="button"
                  className={`rr-ramp-chip ${pickedStep === idx ? 'is-picked' : ''}`}
                  style={{ backgroundColor: c.hex, color: c.Y > 0.34 ? '#18191f' : '#f7f2e8' }}
                  onClick={() => setPickedStep(idx)}>
                  <span>L{Math.round(c.L * 100)}</span>
                  <small>Y {c.Y.toFixed(2)}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="rr-contrast-pair">
            <div className="rr-contrast-card" style={{ background: '#F3EFE6', color: selectedOklch.hex }}>
              <small style={{ color: '#5c5243' }}>暖棉纸底 · {selectedOklch.hex}</small>
              <strong>窗外深雨，阁内暖灯。</strong>
              <div className="rr-contrast-badges" style={{ color: '#383024' }}>
                <span>WCAG {paperContrast.toFixed(2)}:1 {paperContrast >= 7 ? 'AAA' : paperContrast >= 4.5 ? 'AA' : '偏低'}</span>
                <span>APCA Lc {paperApca}</span>
              </div>
            </div>
            <div className="rr-contrast-card" style={{ background: '#0C111A', color: selectedOklch.hex }}>
              <small style={{ color: '#a89f90' }}>普鲁士夜底 · {selectedOklch.hex}</small>
              <strong>窗外深雨，阁内暖灯。</strong>
              <div className="rr-contrast-badges" style={{ color: '#d8cfc0' }}>
                <span>WCAG {nightContrast.toFixed(2)}:1 {nightContrast >= 7 ? 'AAA' : nightContrast >= 4.5 ? 'AA' : '偏低'}</span>
                <span>APCA Lc {nightApca}</span>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="rr-lab-actions">
            <button type="button" className={`rr-lab-chip ${autospace ? 'is-on' : ''}`}
              onClick={() => setAutospace(v => !v)}>
              中西文 1/6em 留白：{autospace ? '开' : '关'}
            </button>
            <button type="button" className={`rr-lab-chip ${strictBreak ? 'is-on' : ''}`}
              onClick={() => setStrictBreak(v => !v)}>
              严格避头尾：{strictBreak ? '开' : '关'}
            </button>
            <button type="button" className={`rr-lab-chip ${showRuler ? 'is-on' : ''}`}
              onClick={() => setShowRuler(v => !v)}>
              显示行长标尺：{showRuler ? '开' : '关'}
            </button>
          </div>

          <div className="rr-lab-controls">
            <label className="rr-lab-slider">
              <span>行长 <b>{measureCh} 字</b>（{measureCh >= 30 && measureCh <= 38 ? '黄金阅读带' : measureCh < 30 ? '略窄易频繁折行' : '略宽易串行'}）</span>
              <input type="range" min={20} max={44} value={measureCh} onChange={e => setMeasureCh(Number(e.target.value))} />
            </label>
            <label className="rr-lab-slider">
              <span>行高 <b>{lineHeight.toFixed(2)}</b></span>
              <input type="range" min={140} max={215} value={Math.round(lineHeight * 100)}
                onChange={e => setLineHeight(Number(e.target.value) / 100)} />
            </label>
          </div>

          <div className={`rr-clreq-stage ${showRuler ? 'has-ruler' : ''}`}>
            <p
              className="rr-clreq-specimen"
              style={{
                maxWidth: `${measureCh}em`,
                lineHeight,
                lineBreak: strictBreak ? 'strict' : 'anywhere',
              }}
            >
              {spacedSample}
            </p>
          </div>

          <label className="rr-clreq-edit">
            <span>换上你自己的中英混排句子试试：</span>
            <textarea rows={2} value={sample} onChange={e => setSample(e.target.value)} />
          </label>
        </>
      )}
    </div>
  );
}

/* ============================================================================
 * 3. ZERO-ENTRY SELF-HOSTING TOPOLOGY & FAULT INJECTION LAB
 * Interactive sanitized architecture for ljwen.com (zero real IPs/secrets).
 * ============================================================================ */
type FaultScenario = 'healthy' | 'udp-stall' | 'origin-down' | 'dmarc-spoof' | 'rebuild';

const SCENARIOS: Record<FaultScenario, {
  label: string;
  badge: string;
  ttfb: string;
  mailOk: boolean;
  siteOk: boolean;
  h3Issue: boolean;
  spoofBlocked: boolean;
  rebuildActive: boolean;
  logs: string[];
}> = {
  healthy: {
    label: '正常直连 (H2)',
    badge: 'TLS 1.3 · HTTP/2 · 0 墙外依赖',
    ttfb: '42 ms',
    mailOk: true,
    siteOk: true,
    h3Issue: false,
    spoofBlocked: false,
    rebuildActive: false,
    logs: [
      'DNSSEC 校验通过 → ljwen.com 解析至香港 CN2 静态入口',
      'Caddy 锁定 protocols h1 h2，跳过易丢包的 UDP/QUIC 协商',
      '本地 WOFF2 字体与 WebP 资源命中强缓存，控制台 0 报错',
    ],
  },
  'udp-stall': {
    label: '模拟 HTTP/3 UDP 限速',
    badge: 'QUIC 丢包警报 → 已用 TCP H2 隔离',
    ttfb: '46 ms（未锁 H2 时峰值 >2400 ms）',
    mailOk: true,
    siteOk: true,
    h3Issue: true,
    spoofBlocked: false,
    rebuildActive: false,
    logs: [
      '检测到跨境晚高峰 UDP 443 队列丢包率 22%',
      '若保持默认 HTTP/3，大体积 GLB 与纹理会反复卡死重传',
      '现役 Caddyfile 显式声明 protocols h1 h2，流量稳走纯 TCP 通道',
    ],
  },
  'origin-down': {
    label: '拔掉香港源站网线',
    badge: '源站 522 · 邮件路由 100% 不受影响',
    ttfb: '离线（可 5 分钟异地重建）',
    mailOk: true,
    siteOk: false,
    h3Issue: false,
    spoofBlocked: false,
    rebuildActive: false,
    logs: [
      '香港节点失联，公网 HTTP 返回 522，但仓库与内容完好保留在本地 Git',
      'Cloudflare Email Routing 托管在 DNS MX 层，me@ljwen.com 收信全程零中断',
      '点击右侧「5 分钟灾备演练」将静态产物切换至全新无状态节点',
    ],
  },
  'dmarc-spoof': {
    label: '拦截伪造发件 (DMARC)',
    badge: '550 5.7.1 DMARC Reject',
    ttfb: '42 ms',
    mailOk: true,
    siteOk: true,
    h3Issue: false,
    spoofBlocked: true,
    rebuildActive: false,
    logs: [
      '外部未授权主机尝试伪造 me@ljwen.com 向访客发信',
      '接收端查询 DNS TXT：SPF 未命中且 DKIM 签名缺失',
      '触发 DMARC 拒收策略直接拦截，不泄露任何真实私人收件地址',
    ],
  },
  rebuild: {
    label: '5 分钟灾备演练',
    badge: '无状态重建 · 新节点已接管',
    ttfb: '48 ms（新节点首包通过）',
    mailOk: true,
    siteOk: true,
    h3Issue: false,
    spoofBlocked: false,
    rebuildActive: true,
    logs: [
      '[01:10] 新机安装 Caddy 并写入 protocols h1 h2，零凭证 HTTP-01 自动签发证书',
      '[02:45] 本地 npm run build 同步静态产物至 /srv/caddy/site/',
      '[04:20] 验收首页、文章深链接刷新、真 404 与 0 外链请求全部通过 → 切 DNS',
    ],
  },
};

function TopologyLab() {
  const [scenario, setScenario] = useState<FaultScenario>('healthy');
  const info = SCENARIOS[scenario];

  return (
    <div className="rr-lab">
      <div className="rr-lab-actions" role="group" aria-label="故障演练场景">
        {(Object.keys(SCENARIOS) as FaultScenario[]).map(key => (
          <button key={key} type="button"
            className={`rr-lab-chip ${scenario === key ? 'is-on' : ''}`}
            onClick={() => setScenario(key)}>
            {SCENARIOS[key].label}
          </button>
        ))}
      </div>

      <div className="rr-topo-stage">
        <svg viewBox="0 0 640 216" className="rr-topo-svg" aria-label="ljwen.com 脱敏链路拓扑图">
          {/* Primary HTTP edge */}
          <line x1="126" y1="68" x2="254" y2="68"
            className={`rr-edge ${info.siteOk ? 'is-ok' : 'is-down'}`} />
          <line x1="386" y1="68" x2="494" y2="68"
            className={`rr-edge ${info.rebuildActive ? 'is-muted' : info.siteOk ? (info.h3Issue ? 'is-warn' : 'is-ok') : 'is-down'}`} />
          {/* Mail / DMARC branch */}
          <line x1="320" y1="98" x2="320" y2="146"
            className={`rr-edge ${info.spoofBlocked ? 'is-warn' : 'is-ok'}`} />
          {/* Standby rebuild branch */}
          <path d="M 386 80 Q 440 162 494 162" fill="none"
            className={`rr-edge ${info.rebuildActive ? 'is-ok' : 'is-muted'}`} strokeDasharray="5 4" />

          {/* Node 1: Visitor */}
          <g transform="translate(18, 38)">
            <rect width="108" height="60" rx="3" className="rr-node" />
            <text x="54" y="25" textAnchor="middle" className="rr-node-title">访客浏览器</text>
            <text x="54" y="45" textAnchor="middle" className="rr-node-sub">国内直连 · 零墙外</text>
          </g>

          {/* Node 2: Cloudflare Edge */}
          <g transform="translate(254, 38)">
            <rect width="132" height="60" rx="3" className="rr-node is-accent" />
            <text x="66" y="25" textAnchor="middle" className="rr-node-title">Cloudflare DNS</text>
            <text x="66" y="45" textAnchor="middle" className="rr-node-sub">DNSSEC · 仅解析/邮路</text>
          </g>

          {/* Node 3: HK Origin */}
          <g transform="translate(494, 38)">
            <rect width="128" height="60" rx="3"
              className={`rr-node ${!info.siteOk ? 'is-down' : info.rebuildActive ? 'is-muted' : ''}`} />
            <text x="64" y="25" textAnchor="middle" className="rr-node-title">香港 CN2 · Caddy</text>
            <text x="64" y="45" textAnchor="middle" className="rr-node-sub">
              {!info.siteOk ? '522 源站失联' : info.h3Issue ? 'H2 锁定（避开 UDP）' : '无状态静态目录'}
            </text>
          </g>

          {/* Node 4: Email Routing */}
          <g transform="translate(244, 146)">
            <rect width="152" height="52" rx="3" className={`rr-node ${info.spoofBlocked ? 'is-warn' : ''}`} />
            <text x="76" y="22" textAnchor="middle" className="rr-node-title">me@ljwen.com</text>
            <text x="76" y="40" textAnchor="middle" className="rr-node-sub">
              {info.spoofBlocked ? 'DMARC 拦截伪造发件' : '独立 MX · 始终在线'}
            </text>
          </g>

          {/* Node 5: Rebuild Standby */}
          <g transform="translate(494, 136)">
            <rect width="128" height="54" rx="3" className={`rr-node ${info.rebuildActive ? 'is-accent' : 'is-muted'}`} />
            <text x="64" y="23" textAnchor="middle" className="rr-node-title">5 分钟灾备新机</text>
            <text x="64" y="41" textAnchor="middle" className="rr-node-sub">
              {info.rebuildActive ? 'Git 重构已接管' : '本地仓库随时待命'}
            </text>
          </g>
        </svg>

        <div className="rr-topo-meta">
          <span>状态：<strong>{info.badge}</strong></span>
          <span>首包响应：<strong>{info.ttfb}</strong></span>
        </div>

        <ol className="rr-topo-logs">
          {info.logs.map(line => <li key={line}>{line}</li>)}
        </ol>
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. RAINY SOUNDSCAPE MIXER (PAGE-LOCAL AUDITION)
 * ============================================================================ */
function biquadLowpassMagDb(freq: number, fc: number, q = 0.65) {
  const r = freq / fc;
  const r2 = r * r;
  const denom = Math.sqrt((1 - r2) * (1 - r2) + (r / q) * (r / q));
  return 20 * Math.log10(Math.max(0.001, 1 / denom));
}

function SoundscapeMixerLab() {
  const preview = useRef<MixerPreview | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [needle, setNeedle] = useState(false);
  const playing = status === 'playing';
  const [filterHz, setFilterHz] = useState(1750);
  const [rainPct, setRainPct] = useState(100);
  const [cityPct, setCityPct] = useState(100);
  const [clockPct, setClockPct] = useState(100);
  const [vinylPct, setVinylPct] = useState(100);
  const [cueFeedback, setCueFeedback] = useState('');
  const scopeRef = useRef<HTMLCanvasElement | null>(null);

  function stopPreview() {
    preview.current?.close();
    preview.current = null;
    setStatus('idle');
    setNeedle(false);
    setCueFeedback('');
  }

  async function togglePreview() {
    if (preview.current) return stopPreview();
    setCueFeedback('');
    let session: MixerPreview | null = null;
    try {
      session = new MixerPreview();
      preview.current = session;
      studySoundscape.holdOutput(session.signal);
      session.mix(filterHz, rainPct, cityPct, clockPct, vinylPct);
      setStatus('loading');
      await session.start();
      if (preview.current === session) setStatus('playing');
    } catch {
      if (preview.current !== session) return;
      stopPreview();
      setCueFeedback('样音未能播放，请重新试听。');
    }
  }

  useEffect(() => {
    const onVisibility = () => { if (document.visibilityState === 'hidden') stopPreview(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', stopPreview);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', stopPreview);
      preview.current?.close();
      preview.current = null;
    };
  }, []);

  useEffect(() => {
    preview.current?.mix(filterHz, rainPct, cityPct, clockPct, vinylPct);
  }, [filterHz, rainPct, cityPct, clockPct, vinylPct]);

  // Real-time FFT Spectrum + Biquad Frequency Response Curve
  useEffect(() => {
    const canvas = scopeRef.current;
    if (!canvas) return;
    canvas.width = 600;
    canvas.height = 176;
    const ctx = canvas.getContext('2d')!;
    const spectrum = playing ? preview.current?.spectrum : null;
    const freqBuf = new Uint8Array(spectrum?.frequencyBinCount ?? 0);
    let raf = 0;

    const draw = () => {
      const W = canvas.width, H = canvas.height;
      const fc = filterHz;
      const isDark = document.querySelector('.real-reader-root')?.classList.contains('is-dark');

      ctx.fillStyle = isDark ? '#0e1520' : '#f7f1e4';
      ctx.fillRect(0, 0, W, H);

      // Log frequency grid: 100, 340, 1k, 1.75k, 4.8k, 10k Hz
      const minLog = Math.log10(60);
      const maxLog = Math.log10(16000);
      const xForHz = (hz: number) => ((Math.log10(Math.max(60, hz)) - minLog) / (maxLog - minLog)) * W;

      ctx.strokeStyle = isDark ? 'rgba(218, 178, 114, 0.14)' : 'rgba(138, 102, 54, 0.18)';
      ctx.lineWidth = 1;
      for (const mark of [100, 340, 1000, 1750, 4800, 10000]) {
        const x = xForHz(mark);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H - 20);
        ctx.stroke();
      }

      // Live FFT bars if sound is running
      const live = spectrum?.context.state === 'running';
      if (live) spectrum.getByteFrequencyData(freqBuf);
      const barCount = 44;
      for (let i = 0; live && i < barCount; i++) {
        const hz = 10 ** (minLog + (i + .5) / barCount * (maxLog - minLog));
        const bin = Math.round(hz * spectrum.fftSize / spectrum.context.sampleRate);
        const val = (freqBuf[bin] ?? 0) / 255;
        const barH = val * (H - 36);
        const x = (i / barCount) * W;
        const w = W / barCount - 3;
        ctx.fillStyle = isDark ? 'rgba(224, 179, 107, 0.38)' : 'rgba(23, 55, 71, 0.22)';
        ctx.fillRect(x + 1, H - 22 - barH, w, barH);
      }

      // Filter transfer curve |H(f)|
      ctx.beginPath();
      for (let px = 0; px <= W; px += 4) {
        const hz = Math.pow(10, minLog + (px / W) * (maxLog - minLog));
        const db = biquadLowpassMagDb(hz, fc, 0.65);
        const y = 26 + Math.min(1, Math.max(0, -db / 36)) * (H - 54);
        if (px === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.strokeStyle = isDark ? '#e07a59' : '#9c351e';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Cutoff marker line
      const cutX = xForHz(fc);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = isDark ? '#e0b36b' : '#7b5520';
      ctx.beginPath();
      ctx.moveTo(cutX, 8);
      ctx.lineTo(cutX, H - 20);
      ctx.stroke();
      ctx.setLineDash([]);

      // Labels
      ctx.fillStyle = isDark ? '#b6ab9a' : '#625a4b';
      ctx.font = '11px "JetBrains Mono", monospace';
      for (const [hz, txt] of [[100, '100Hz'], [340, '340'], [1000, '1k'], [1750, '1.75k'], [4800, '4.8k'], [10000, '10k']] as const) {
        ctx.fillText(txt, Math.min(W - 34, xForHz(hz) + 3), H - 6);
      }
      ctx.fillStyle = isDark ? '#f0c47a' : '#9c351e';
      ctx.fillText(`截止 ${fc} Hz · ${live ? '试听频谱' : '滤波曲线预览'}`, 10, 18);

      if (!prefersReducedMotion()) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [filterHz, playing, rainPct, cityPct, clockPct, vinylPct]);

  function applyPreset(hz: number, r: number, c: number, clk: number, v: number) {
    setFilterHz(hz); setRainPct(r); setCityPct(c); setClockPct(clk); setVinylPct(v);
  }

  function fireCue(cue: PreviewCue, label: string) {
    if (!playing) return;
    if (cue === 'gong' && !clockPct) return setCueFeedback('请先调高挂钟音量。');
    preview.current?.cue(cue);
    setCueFeedback(`已试听：${label}`);
  }

  // Log slider mapping 0..100 -> 280..4800 Hz
  const hzToSlider = (hz: number) => Math.round((Math.log(hz / 280) / Math.log(4800 / 280)) * 100);
  const sliderToHz = (v: number) => Math.round(280 * Math.pow(4800 / 280, v / 100));

  return (
    <div className="rr-lab">
      <div className="rr-lab-actions">
        <button type="button" className="rr-lab-chip is-accent" onClick={togglePreview}>
          {playing ? '停止试听' : status === 'loading' ? '取消加载' : '开始试听'}
        </button>
        <button type="button" className={`rr-lab-chip ${needle ? 'is-on' : ''}`} disabled={!playing}
          onClick={() => {
            if (!needle && !vinylPct) setVinylPct(100);
            preview.current?.setNeedle(!needle);
            setNeedle(!needle);
          }}>
          {needle ? '模拟抬针' : '模拟落针'}
        </button>
        <span className="rr-lab-hint" role="status">{status === 'loading' ? '正在加载样音…' : cueFeedback}</span>
      </div>

      <div className="rr-lab-canvas-wrap">
        <canvas ref={scopeRef} className="rr-scope-canvas" aria-label="双层窗低通滤波曲线与实时频谱" />
      </div>

      <div className="rr-lab-actions" role="group" aria-label="声景预设">
        <button type="button" className="rr-lab-chip" onClick={() => applyPreset(340, 100, 100, 70, 80)}>推门前 (340Hz)</button>
        <button type="button" className="rr-lab-chip" onClick={() => applyPreset(1750, 100, 100, 100, 100)}>坐在书桌前 (1750Hz)</button>
        <button type="button" className="rr-lab-chip" onClick={() => applyPreset(4800, 140, 120, 65, 70)}>贴窗听雨 (4800Hz)</button>
        <button type="button" className="rr-lab-chip" onClick={() => applyPreset(2200, 125, 0, 130, 0)}>只剩雨与钟</button>
      </div>

      <div className="rr-lab-controls rr-lab-mixer-grid">
        <label className="rr-lab-slider rr-lab-slider-wide">
          <span>双层窗低通滤波 <b>{filterHz} Hz</b>（{filterHz < 650 ? '厚窗隔绝' : filterHz < 2600 ? '书桌常态' : '贴窗清透'}）</span>
          <input type="range" min={0} max={100} value={hzToSlider(filterHz)}
            onChange={e => setFilterHz(sliderToHz(Number(e.target.value)))} />
        </label>
        <label className="rr-lab-slider">
          <span>窗外雨声 <b>{rainPct}%</b></span>
          <input type="range" min={0} max={180} value={rainPct} onChange={e => setRainPct(Number(e.target.value))} />
        </label>
        <label className="rr-lab-slider">
          <span>远处车声 <b>{cityPct}%</b></span>
          <input type="range" min={0} max={180} value={cityPct} onChange={e => setCityPct(Number(e.target.value))} />
        </label>
        <label className="rr-lab-slider">
          <span>右墙挂钟 <b>{clockPct}%</b></span>
          <input type="range" min={0} max={180} value={clockPct} onChange={e => setClockPct(Number(e.target.value))} />
        </label>
        <label className="rr-lab-slider">
          <span>黑胶唱机 <b>{vinylPct}%</b></span>
          <input type="range" min={0} max={180} value={vinylPct} onChange={e => setVinylPct(Number(e.target.value))} />
        </label>
      </div>

      <div className="rr-lab-actions">
        <button type="button" className="rr-lab-chip" disabled={!playing} onClick={() => fireCue('chime', '黄铜风铃')}>拂动风铃</button>
        <button type="button" className="rr-lab-chip" disabled={!playing} onClick={() => fireCue('gong', '古铜钟鸣')}>敲响古铜钟</button>
        <button type="button" className="rr-lab-chip" disabled={!playing} onClick={() => fireCue('thunder', '远处闷雷')}>触发远雷</button>
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. HALF-MARATHON SUB-80 STRATEGY SANDBOX
 * Interactive pace curves, cardiac/wind drift, and live meter gap vs 1:19:59.
 * ============================================================================ */
type PaceStrategy = 'even' | 'negative' | 'blowup';

function HalfMarathonLab() {
  const DIST = 21.0975;
  const GHOST_TOTAL = 4799; // 1:19:59

  const [hours, setHours] = useState('1');
  const [mins, setMins] = useState('21');
  const [secs, setSecs] = useState('19');
  const [strategy, setStrategy] = useState<PaceStrategy>('even');
  const [driftSec, setDriftSec] = useState(0); // extra sec/km drift after 15km
  const [aidSec, setAidSec] = useState(0);     // total seconds spent at aid stations
  const [kmCursor, setKmCursor] = useState(DIST);
  const [running, setRunning] = useState(false);

  const whole = (value: string, max: number) =>
    value !== '' && Number.isInteger(+value) && +value >= 0 && +value <= max;
  const baseTotal = +hours * 3600 + +mins * 60 + +secs;
  const valid = whole(hours, 9) && whole(mins, 59) && whole(secs, 59) && baseTotal >= 3000;

  // Build per-km pace model whose baseline matches target before drift/aid
  const sim = useMemo(() => {
    const safeTotal = valid ? baseTotal : GHOST_TOTAL;
    const avgPace = safeTotal / DIST;
    const kmPaces: number[] = [];
    for (let k = 1; k <= 22; k++) {
      let delta = 0;
      if (strategy === 'negative') {
        delta = k <= 10 ? +2.8 : k <= 16 ? -1.4 : -4.2;
      } else if (strategy === 'blowup') {
        delta = k <= 10 ? -4.5 : k <= 15 ? +1.5 : +11.8;
      }
      const fatigue = k > 15 ? driftSec * ((k - 15) / 6) : 0;
      kmPaces.push(avgPace + delta + fatigue);
    }
    // Re-center pure strategy offset so baseline without drift hits exact target when strategy !== 'blowup'
    const rawSum = kmPaces.slice(0, 21).reduce((a, b) => a + b, 0) + kmPaces[21] * (DIST - 21);
    const driftExtra = kmPaces.reduce((acc, _, idx) => acc + (idx + 1 > 15 ? driftSec * ((idx + 1 - 15) / 6) * (idx === 21 ? DIST - 21 : 1) : 0), 0);
    const blowupExtra = strategy === 'blowup' ? 42 : 0;
    const normalize = (safeTotal + driftExtra + blowupExtra - rawSum) / DIST;
    const finalPaces = kmPaces.map(p => Math.max(150, p + normalize));

    const timeAtKm = (km: number) => {
      let t = 0;
      const full = Math.floor(km);
      for (let i = 0; i < full && i < 21; i++) t += finalPaces[i];
      const rem = km - full;
      if (rem > 0) t += finalPaces[Math.min(21, full)] * rem;
      // Distribute aid delay at 5, 10, 15, 18 km
      const passedAids = [5, 10, 15, 18].filter(a => km >= a).length;
      return t + (aidSec * passedAids) / 4;
    };

    const finishTime = timeAtKm(DIST);
    const ghostAtKm = (km: number) => (GHOST_TOTAL * km) / DIST;
    return { finalPaces, timeAtKm, finishTime, ghostAtKm };
  }, [valid, baseTotal, strategy, driftSec, aidSec]);

  useEffect(() => {
    if (!running || prefersReducedMotion()) return;
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      setKmCursor(prevKm => {
        const next = prevKm + dt * 3.2;
        if (next >= DIST) {
          setRunning(false);
          return DIST;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);

  const yourTime = sim.timeAtKm(kmCursor);
  const ghostTime = sim.ghostAtKm(kmCursor);
  const secDiff = yourTime - ghostTime; // positive = behind ghost
  const curPace = sim.finalPaces[Math.min(21, Math.floor(kmCursor))];
  const meterDiff = Math.round((secDiff / curPace) * 1000);

  // SVG pace curve geometry
  const minP = Math.min(...sim.finalPaces, GHOST_TOTAL / DIST) - 8;
  const maxP = Math.max(...sim.finalPaces, GHOST_TOTAL / DIST) + 8;
  const xForKm = (km: number) => 38 + (km / DIST) * 538;
  const yForPace = (p: number) => 16 + ((p - minP) / Math.max(10, maxP - minP)) * 104;
  const ghostY = yForPace(GHOST_TOTAL / DIST);
  const curvePath = sim.finalPaces
    .slice(0, 21)
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xForKm(i + 0.5).toFixed(1)} ${yForPace(p).toFixed(1)}`)
    .join(' ');

  const setPreset = (h: string, m: string, s: string) => {
    setHours(h); setMins(m); setSecs(s); setKmCursor(DIST); setRunning(false);
  };

  return (
    <div className="rr-lab">
      <div className="rr-lab-actions" role="group" aria-label="目标预设">
        <button type="button" className="rr-lab-chip" onClick={() => setPreset('1', '21', '19')}>我的 PB · 1:21:19</button>
        <button type="button" className="rr-lab-chip" onClick={() => setPreset('1', '19', '59')}>破 80 · 1:19:59</button>
        <button type="button" className="rr-lab-chip" onClick={() => setPreset('1', '25', '00')}>1:25:00</button>
        <button type="button" className="rr-lab-chip" onClick={() => setPreset('1', '30', '00')}>1:30:00</button>
      </div>

      <div className="rr-fields rr-time-parts">
        <label>目标 · 时
          <input type="number" inputMode="numeric" min={0} max={9} value={hours} onChange={e => setHours(e.target.value)} />
        </label>
        <label>分
          <input type="number" inputMode="numeric" min={0} max={59} value={mins} onChange={e => setMins(e.target.value)} />
        </label>
        <label>秒
          <input type="number" inputMode="numeric" min={0} max={59} value={secs} onChange={e => setSecs(e.target.value)} />
        </label>
      </div>

      <div className="rr-lab-actions" role="group" aria-label="配速策略">
        {([
          ['even', '均速巡航'],
          ['negative', '后程负分段 (-4s/km)'],
          ['blowup', '前快后崩 (+12s/km)'],
        ] as const).map(([key, label]) => (
          <button key={key} type="button"
            className={`rr-lab-chip ${strategy === key ? 'is-on' : ''}`}
            onClick={() => setStrategy(key)}>
            {label}
          </button>
        ))}
      </div>

      <div className="rr-lab-controls">
        <label className="rr-lab-slider">
          <span>15km 后心率 / 逆风漂移 <b>+{driftSec} s/km</b></span>
          <input type="range" min={0} max={10} value={driftSec} onChange={e => setDriftSec(Number(e.target.value))} />
        </label>
        <label className="rr-lab-slider">
          <span>四次补给站降速总计 <b>+{aidSec} s</b></span>
          <input type="range" min={0} max={24} value={aidSec} onChange={e => setAidSec(Number(e.target.value))} />
        </label>
      </div>

      <output>
        {valid ? (
          <>
            预计完赛 {formatHMS(sim.finishTime)}（均配 {formatPace(sim.finishTime / DIST)}/km）· 在 {kmCursor.toFixed(1)} km 处
            {Math.abs(meterDiff) < 3
              ? ' 与 1:19:59 幽灵兔子并肩'
              : meterDiff > 0
                ? ` 落后幽灵兔子 ${Math.round(secDiff)} 秒（约 ${meterDiff} 米）`
                : ` 领先幽灵兔子 ${Math.round(-secDiff)} 秒（约 ${-meterDiff} 米）`}
          </>
        ) : '请填 0:50:00 以上的完整半马完赛目标。'}
      </output>

      {valid && (
        <>
          <div className="rr-pace-stage">
            <svg viewBox="0 0 600 154" className="rr-pace-svg" aria-label="半马配速与幽灵兔子差距图">
              <line x1="38" y1={ghostY} x2="576" y2={ghostY} className="rr-pace-ghost" strokeDasharray="4 4" />
              <text x="574" y={ghostY - 5} textAnchor="end" className="rr-pace-txt">1:19:59 基准 3&apos;47&quot;</text>
              <path d={curvePath} fill="none" className="rr-pace-curve" />
              <line x1={xForKm(kmCursor)} y1="12" x2={xForKm(kmCursor)} y2="124" className="rr-pace-cursor" />
              <circle cx={xForKm(kmCursor)} cy={yForPace(curPace)} r="5" className="rr-pace-dot" />
              {[0, 5, 10, 15].map(km => (
                <text key={km} x={xForKm(km)} y="144" textAnchor="middle" className="rr-pace-txt">{km}k</text>
              ))}
              <text x={xForKm(DIST)} y="144" textAnchor="end" className="rr-pace-txt">21.1k</text>
            </svg>

            <div className="rr-lab-actions">
              <button type="button" className="rr-lab-chip is-accent"
                onClick={() => {
                  if (kmCursor >= DIST - 0.1) setKmCursor(0);
                  setRunning(r => !r);
                }}>
                {running ? '暂停推进' : kmCursor >= DIST - 0.1 ? '从起点重跑模拟' : '继续推进'}
              </button>
              <label className="rr-lab-slider rr-lab-inline-slider">
                <span>赛道位置 {kmCursor.toFixed(1)} km</span>
                <input type="range" min={0} max={211} value={Math.round(kmCursor * 10)}
                  onChange={e => { setRunning(false); setKmCursor(Math.min(DIST, Number(e.target.value) / 10)); }} />
              </label>
            </div>
          </div>

          <table className="rr-table">
            <thead>
              <tr><th>公里牌</th><th>当前配速</th><th>累计用时</th><th>相对破 80</th></tr>
            </thead>
            <tbody>
              {[5, 10, 15, 20, DIST].map(km => {
                const t = sim.timeAtKm(km);
                const diff = Math.round(t - sim.ghostAtKm(km));
                const p = sim.finalPaces[Math.min(21, Math.max(0, Math.floor(km) - 1))];
                return (
                  <tr key={km} className={km === DIST && diff <= 0 ? 'rr-fit' : undefined}>
                    <td>{km === DIST ? '终点' : `${km} km`}</td>
                    <td>{formatPace(p)}</td>
                    <td>{formatHMS(t)}</td>
                    <td>{diff === 0 ? '持平' : diff > 0 ? `+${diff}s` : `${diff}s`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

const tools = {
  'rain-glass-sandbox': RainGlassLab,
  'oklch-clreq-microscope': OklchClreqLab,
  'zero-entry-topology': TopologyLab,
  'rainy-soundscape-mixer': SoundscapeMixerLab,
  'half-marathon': HalfMarathonLab,
} satisfies Record<ToolName, () => React.JSX.Element>;

export function WorkTool({ slug }: { slug: ToolName }) {
  const Tool = tools[slug];
  return <section className="rr-tool" aria-label="交互实验台"><Tool /></section>;
}

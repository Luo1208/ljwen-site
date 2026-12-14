import { useEffect, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import {
  PLANETS,
  type PlanetId,
  getPlanetOrbitPointsAU,
  getPlanetStateAU,
} from "@/lib/ephemeris";
import {
  type PlanetSpriteId,
  getPlanetSpriteUrl,
  loadCanvasImage,
} from "@/lib/visualAssets";

export type SignalVisualPhase =
  | "idle"
  | "outbound"
  | "replying"
  | "inbound"
  | "completed"
  | "blackout";

interface SignalOrreryCanvasProps {
  targetId: string;
  j2000Days: number;
  phase: SignalVisualPhase;
  /** 0..1 progress along current leg (outbound or inbound) */
  legProgress: number;
  solarConjunction: boolean;
  customMessage: string;
  prefersReduced: boolean;
  /** Shift orbital focal center right on desktop full-bleed hero so left typography breathes over dark film! */
  focalBiasX?: number;
  onSelectTarget?: (targetId: string) => void;
  className?: string;
}

interface StarDot {
  nx: number;
  ny: number;
  r: number;
  alpha: number;
  tint: string;
}

const SPECTRAL_TINTS = [
  "#F4F0E8",
  "#E8D8BE",
  "#CFDDF0",
  "#E6A85C",
  "#DFD9CE",
] as const;

function buildSeededStars(count: number): StarDot[] {
  let seed = 19770905;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  const stars: StarDot[] = [];
  for (let i = 0; i < count; i++) {
    const mag = rand();
    stars.push({
      nx: rand(),
      ny: rand(),
      r: mag > 0.95 ? 1.4 : mag > 0.74 ? 0.9 : 0.55,
      alpha: mag > 0.95 ? 0.78 : mag > 0.74 ? 0.36 : 0.16,
      tint: SPECTRAL_TINTS[i % SPECTRAL_TINTS.length],
    });
  }
  return stars;
}

const STARS = buildSeededStars(210);

const ORBIT_CACHE: Record<PlanetId, { x: number; y: number }[]> = {
  mercury: getPlanetOrbitPointsAU("mercury", 96),
  venus: getPlanetOrbitPointsAU("venus", 112),
  earth: getPlanetOrbitPointsAU("earth", 140),
  mars: getPlanetOrbitPointsAU("mars", 140),
  jupiter: getPlanetOrbitPointsAU("jupiter", 128),
  saturn: getPlanetOrbitPointsAU("saturn", 128),
};

/** Draw Comp B's iconic luminous multi-ring dotted particle electromagnetic wavefront cone! */
function drawParticleWaveCone(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  progress: number, // 0..1
  colorRgb: [number, number, number],
  opts: {
    idlePreview?: boolean;
    pulsePhase?: number;
    compact?: boolean;
    canvasH: number;
  }
) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 14) return;
  const ang = Math.atan2(dy, dx);
  const [cr, cg, cb] = colorRgb;
  const maxFrac = opts.idlePreview ? 0.88 : Math.max(0.06, progress);

  ctx.save();
  ctx.translate(from.x, from.y);
  ctx.rotate(ang);

  // 1. Gossamer central carrier beam hairline
  const beamEnd = dist * maxFrac;
  const beamGrad = ctx.createLinearGradient(0, 0, beamEnd, 0);
  beamGrad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.06)`);
  beamGrad.addColorStop(
    0.55,
    `rgba(${cr}, ${cg}, ${cb}, ${opts.idlePreview ? 0.28 : 0.55})`
  );
  beamGrad.addColorStop(
    1,
    `rgba(255, 240, 212, ${opts.idlePreview ? 0.42 : 0.92})`
  );
  ctx.strokeStyle = beamGrad;
  ctx.lineWidth = opts.idlePreview ? 1.1 : 1.8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(beamEnd, 0);
  ctx.stroke();

  // 2. Dotted carrier particles streaming along central axis
  const dotStep = opts.compact ? 9 : 7;
  const phaseShift = ((opts.pulsePhase ?? 0) * 18) % dotStep;
  for (let d = phaseShift + 8; d < beamEnd - 4; d += dotStep) {
    const frac = d / dist;
    const a = (opts.idlePreview ? 0.35 : 0.72) * (0.3 + 0.7 * frac);
    ctx.fillStyle = `rgba(255, 224, 178, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(d, 0, opts.compact ? 0.9 : 1.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Concentric perspective-foreshortened golden-amber electromagnetic wavefront arcs (strictly viewport-safe!)
  const ringCount = opts.compact ? 4 : 6;
  const coneHalfAngle = 0.27;
  const topPad = opts.compact ? 14 : 26;
  const botPad = opts.compact ? 14 : 22;
  const cosA = Math.abs(Math.cos(ang));
  for (let i = 0; i < ringCount; i++) {
    const baseT = opts.idlePreview
      ? (i + 0.65) / (ringCount + 0.4)
      : Math.max(0.08, maxFrac - i * 0.115);
    if (!opts.idlePreview && maxFrac - i * 0.115 <= 0.04) continue;
    const cxRing = dist * baseT;
    const worldY = from.y + Math.sin(ang) * cxRing;
    const vertMargin = Math.max(
      10,
      Math.min(worldY - topPad, opts.canvasH - worldY - botPad)
    );
    // Project vertical budget safely onto ellipse semi-minor axis so outer dotted ring NEVER clips y=0 or y=h!
    const safeRy = vertMargin / Math.max(0.45, cosA * 1.2);
    const rawRy = Math.min(
      dist * 0.21,
      opts.canvasH * 0.21,
      opts.compact ? 38 : 74,
      cxRing * Math.tan(coneHalfAngle)
    );
    const ry = Math.max(8, Math.min(rawRy, safeRy));
    const rx = ry * 0.34;
    const isLeading = opts.idlePreview ? i === ringCount - 2 : i === 0;
    const ringAlpha = opts.idlePreview
      ? isLeading
        ? 0.68
        : 0.22 + (i / ringCount) * 0.25
      : Math.max(0.14, 0.9 - i * 0.14);

    // Soft additive halo on leading wavefront
    if (isLeading) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const glow = ctx.createRadialGradient(
        cxRing + rx * 0.3,
        0,
        1,
        cxRing + rx * 0.3,
        0,
        ry * 0.92
      );
      glow.addColorStop(
        0,
        `rgba(255, 232, 188, ${opts.idlePreview ? 0.55 : 0.85})`
      );
      glow.addColorStop(
        0.35,
        `rgba(${cr}, ${cg}, ${cb}, ${opts.idlePreview ? 0.26 : 0.45})`
      );
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cxRing + rx * 0.3, 0, ry * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Main curved wavefront ellipse arc
    ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${ringAlpha.toFixed(3)})`;
    ctx.lineWidth = isLeading ? 1.8 : 1.0;
    ctx.beginPath();
    ctx.ellipse(cxRing, 0, rx, ry, 0, -Math.PI * 0.60, Math.PI * 0.60);
    ctx.stroke();

    // Subtle secondary dotted outer particle halo ring
    ctx.save();
    ctx.setLineDash([1.5, 4.5]);
    ctx.strokeStyle = `rgba(255, 232, 194, ${(ringAlpha * 0.58).toFixed(3)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(
      cxRing,
      0,
      rx * 1.14,
      ry * 1.14,
      0,
      -Math.PI * 0.54,
      Math.PI * 0.54
    );
    ctx.stroke();
    ctx.restore();
  }

  // 4. Crisp radiant photon spark at leading wavefront tip
  if (!opts.idlePreview) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const headGlow = ctx.createRadialGradient(beamEnd, 0, 1, beamEnd, 0, 22);
    headGlow.addColorStop(0, "rgba(255, 250, 235, 1)");
    headGlow.addColorStop(0.35, `rgba(${cr}, ${cg}, ${cb}, 0.72)`);
    headGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = headGlow;
    ctx.beginPath();
    ctx.arc(beamEnd, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

export function SignalOrreryCanvas({
  targetId,
  j2000Days,
  phase,
  legProgress,
  solarConjunction,
  customMessage,
  prefersReduced,
  focalBiasX = 0.63,
  onSelectTarget,
  className = "",
}: SignalOrreryCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [imgTick, setImgTick] = useState(0);
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
  });

  const hitTargetsRef = useRef<
    { id: string; x: number; y: number; r: number }[]
  >([]);

  const isLocalEarthView =
    targetId === "leo" || targetId === "moon" || targetId === "l2";
  const isOuterView =
    targetId === "jupiter" || targetId === "saturn" || targetId === "voyager";

  // Preload only the tiny needed planet sprites for the active orbital zone
  useEffect(() => {
    const needed: PlanetSpriteId[] = isLocalEarthView
      ? ["earth", "moon"]
      : isOuterView
        ? ["sun", "earth", "mars", "jupiter", "saturn"]
        : ["sun", "mercury", "venus", "earth", "mars"];
    const bump = () => setImgTick((t) => t + 1);
    for (const pid of needed) {
      loadCanvasImage(getPlanetSpriteUrl(pid), bump);
    }
  }, [isLocalEarthView, isOuterView]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const drawPlanetGlobe = (
      ctx: CanvasRenderingContext2D,
      id: PlanetSpriteId,
      x: number,
      y: number,
      radiusPx: number,
      glowRgb?: [number, number, number],
      glowScale = 1.95
    ) => {
      // Soft screen-blended optical atmosphere / corona bloom behind globe (zero hard ring!)
      if (glowRgb) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const g = ctx.createRadialGradient(
          x + radiusPx * 0.12,
          y - radiusPx * 0.12,
          radiusPx * 0.45,
          x,
          y,
          radiusPx * glowScale
        );
        g.addColorStop(
          0,
          `rgba(${glowRgb[0]}, ${glowRgb[1]}, ${glowRgb[2]}, ${id === "sun" ? 0.92 : 0.42})`
        );
        g.addColorStop(
          0.48,
          `rgba(${glowRgb[0]}, ${glowRgb[1]}, ${glowRgb[2]}, ${id === "sun" ? 0.34 : 0.14})`
        );
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, radiusPx * glowScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const img = loadCanvasImage(getPlanetSpriteUrl(id));
      if (img) {
        if (id === "saturn") {
          const w = radiusPx * 4.4;
          const h = w * (img.naturalHeight / Math.max(1, img.naturalWidth));
          ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
        } else {
          // Slight scale factor (1.16) compensates for subtle Blender perspective margin around sphere
          const d = radiusPx * 2.28;
          ctx.drawImage(img, x - d / 2, y - d / 2, d, d);
        }
      } else {
        // Brief fallback sphere before 15KB WebP decodes (<30ms)
        ctx.fillStyle =
          id === "sun"
            ? "#FFE8B8"
            : id === "earth"
              ? "#4F8AC8"
              : id === "mars"
                ? "#C4633E"
                : "#B8B2A6";
        ctx.beginPath();
        ctx.arc(x, y, radiusPx, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const draw = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(150, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (
        canvas.width !== Math.round(w * dpr) ||
        canvas.height !== Math.round(h * dpr)
      ) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Hasselblad warm obsidian darkroom backdrop (#08090C)
      ctx.fillStyle = "#08090C";
      ctx.fillRect(0, 0, w, h);

      const compact = h < 260;
      const isWideHero = w >= 980;
      // Place orbital plane comfortably centered so top wavefronts breathe below navbar hairline!
      const cx = (isWideHero ? w * focalBiasX : w * 0.5) + pan.x;
      const cy = (isWideHero ? h * 0.52 : h * 0.53) + pan.y;
      const minDim = Math.min(isWideHero ? w * 0.62 : w, h);

      // Warm subtle optical nebula haze centered near orbital plane
      const haze = ctx.createRadialGradient(
        cx + minDim * 0.16,
        cy - minDim * 0.08,
        12,
        cx,
        cy,
        Math.max(w, h) * 0.72
      );
      haze.addColorStop(0, "rgba(230, 168, 92, 0.09)");
      haze.addColorStop(0.38, "rgba(56, 42, 30, 0.07)");
      haze.addColorStop(1, "rgba(8, 9, 12, 0)");
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, w, h);

      // 2. Subtle deep-space starfield
      for (const st of STARS) {
        ctx.globalAlpha = st.alpha;
        ctx.fillStyle = st.tint;
        ctx.beginPath();
        ctx.arc(st.nx * w, st.ny * h, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const hits: { id: string; x: number; y: number; r: number }[] = [];
      let earthPx = { x: cx, y: cy };
      let targetPx = { x: cx + 100, y: cy };
      let targetLabel = "火星";

      if (isLocalEarthView) {
        // ============================================================
        // EARTH — MOON — L2 PHOTOREALISTIC CINEMA VIEW
        // ============================================================
        const span = Math.min(w * 0.36, minDim * 0.44) * zoom;
        const leftShift = isWideHero ? cx - span * 0.58 : cx - span * 0.62;
        earthPx = { x: leftShift, y: cy + span * 0.04 };

        const leoR = span * 0.30;
        const moonR = span * 0.92;
        const l2R = span * 1.44;

        // Perspective-tilted gossamer distance arcs
        [
          { r: leoR, alpha: 0.14 },
          { r: moonR, alpha: 0.22 },
          { r: l2R, alpha: 0.12 },
        ].forEach((ring) => {
          ctx.save();
          ctx.strokeStyle = `rgba(244, 240, 232, ${ring.alpha})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.ellipse(
            earthPx.x,
            earthPx.y,
            ring.r,
            ring.r * 0.52,
            -0.12,
            -Math.PI * 0.45,
            Math.PI * 0.45
          );
          ctx.stroke();
          ctx.restore();
        });

        const earthR = compact ? 22 : isWideHero ? 50 : 34;
        drawPlanetGlobe(ctx, "earth", earthPx.x, earthPx.y, earthR, [76, 152, 245], 1.75);

        ctx.fillStyle = "rgba(244, 240, 232, 0.85)";
        ctx.font = '11px "Noto Sans SC", sans-serif';
        ctx.textAlign = "center";
        ctx.fillText("地球", earthPx.x, earthPx.y + earthR + 18);

        const leoPx = { x: earthPx.x + leoR, y: earthPx.y - leoR * 0.24 };
        const moonPx = { x: earthPx.x + moonR, y: earthPx.y - moonR * 0.12 };
        const l2Px = { x: earthPx.x + l2R, y: earthPx.y + l2R * 0.08 };

        hits.push(
          { id: "leo", x: leoPx.x, y: leoPx.y, r: 22 },
          { id: "moon", x: moonPx.x, y: moonPx.y, r: 34 },
          { id: "l2", x: l2Px.x, y: l2Px.y, r: 24 }
        );

        // LEO Tiangong node
        const leoAct = targetId === "leo";
        ctx.fillStyle = leoAct ? "#E6A85C" : "rgba(244, 240, 232, 0.75)";
        ctx.beginPath();
        ctx.arc(leoPx.x, leoPx.y, leoAct ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fill();
        if (leoAct) {
          targetPx = leoPx;
          targetLabel = "天宫空间站";
          ctx.strokeStyle = "rgba(230, 168, 92, 0.7)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(leoPx.x, leoPx.y, 12, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = leoAct ? "#E6A85C" : "#9E9990";
        ctx.font = '10px "Noto Sans SC", sans-serif';
        ctx.fillText("天宫 LEO", leoPx.x, leoPx.y - 14);

        // Photorealistic Moon Globe!
        const moonRpx = compact ? 15 : isWideHero ? 30 : 22;
        const moonAct = targetId === "moon";
        drawPlanetGlobe(
          ctx,
          "moon",
          moonPx.x,
          moonPx.y,
          moonRpx,
          moonAct ? [230, 168, 92] : undefined,
          1.55
        );
        if (moonAct) {
          targetPx = moonPx;
          targetLabel = "月球";
        }
        ctx.fillStyle = moonAct ? "#E6A85C" : "#A39E95";
        ctx.font = moonAct
          ? '500 11px "Noto Sans SC", sans-serif'
          : '10px "Noto Sans SC", sans-serif';
        ctx.fillText("月球 · 1.28 s", moonPx.x, moonPx.y + moonRpx + 18);

        // L2 JWST Node
        const l2Act = targetId === "l2";
        ctx.fillStyle = l2Act ? "#E6A85C" : "rgba(230, 168, 92, 0.65)";
        ctx.beginPath();
        ctx.arc(l2Px.x, l2Px.y, l2Act ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        if (l2Act) {
          targetPx = l2Px;
          targetLabel = "韦伯望远镜 L2";
          ctx.strokeStyle = "rgba(230, 168, 92, 0.75)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(l2Px.x, l2Px.y, 13, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (!compact) {
          ctx.fillStyle = l2Act ? "#E6A85C" : "#8E8981";
          ctx.font = '10px "Noto Sans SC", sans-serif';
          ctx.fillText("日地 L2 韦伯", l2Px.x, l2Px.y + 20);
        }
      } else {
        // ============================================================
        // PERSPECTIVE-TILTED 3D HELIOCENTRIC CINEMA ORRERY (COMP B!)
        // ============================================================
        // Subtle 3D orbital inclination foreshortening + slight cinematic roll matching Comp B!
        const tiltY = 0.60;
        const rollRad = -0.14;
        const cosR = Math.cos(rollRad);
        const sinR = Math.sin(rollRad);
        const sunOffsetX = isWideHero && !isOuterView ? minDim * 0.16 : 0;
        const sunOffsetY = isWideHero && !isOuterView ? -minDim * 0.02 : 0;
        const sunCx = cx + sunOffsetX;
        const sunCy = cy + sunOffsetY;

        const innerScale = (isWideHero ? minDim * 0.32 : compact ? minDim * 0.37 : minDim * 0.27) * zoom;

        const projectAU = (ax: number, ay: number) => {
          let px: number;
          let py: number;
          if (!isOuterView) {
            px = ax * innerScale;
            py = -ay * innerScale;
          } else {
            const r = Math.hypot(ax, ay);
            const ang = Math.atan2(ay, ax);
            const rNorm = Math.log10(1 + r * 3.0) / Math.log10(1 + 12.5 * 3.0);
            const rPx = rNorm * minDim * 0.48 * zoom;
            px = Math.cos(ang) * rPx;
            py = -Math.sin(ang) * rPx;
          }
          // Foreshorten Y into inclined 3D plane, then apply subtle camera roll
          const fy = py * tiltY;
          return {
            x: sunCx + px * cosR - fy * sinR,
            y: sunCy + px * sinR + fy * cosR,
            depth: fy, // higher fy = closer to camera (in front!)
          };
        };

        const visiblePlanets = isOuterView
          ? PLANETS
          : PLANETS.filter(
              (p) =>
                p.id === "mercury" ||
                p.id === "venus" ||
                p.id === "earth" ||
                p.id === "mars"
            );

        // 2a. Gossamer perspective-tilted elliptical orbits
        for (const p of visiblePlanets) {
          const pts = ORBIT_CACHE[p.id];
          const isKey =
            p.id === "earth" ||
            (p.id === "mars" &&
              (targetId === "mars-avg" || targetId === "mars-min")) ||
            p.id === targetId;

          ctx.strokeStyle = isKey
            ? "rgba(244, 240, 232, 0.22)"
            : "rgba(244, 240, 232, 0.09)";
          ctx.lineWidth = isKey ? 1.05 : 0.75;
          ctx.beginPath();
          pts.forEach((pt, idx) => {
            const sp = projectAU(pt.x, pt.y);
            if (idx === 0) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          });
          ctx.closePath();
          ctx.stroke();
        }

        // 2b. Collect Sun + Planets and depth-sort (painter's order!)
        type BodyDraw = {
          id: PlanetSpriteId;
          label: string;
          x: number;
          y: number;
          depth: number;
          r: number;
          isEarth: boolean;
          isActiveTarget: boolean;
          glow?: [number, number, number];
        };

        const sunR = compact ? 10 : isWideHero ? 36 : 24;
        const bodies: BodyDraw[] = [
          {
            id: "sun",
            label: "太阳",
            x: sunCx,
            y: sunCy,
            depth: 0,
            r: sunR,
            isEarth: false,
            isActiveTarget: false,
            glow: solarConjunction ? [242, 112, 62] : [255, 206, 128],
          },
        ];

        for (const p of visiblePlanets) {
          const st = getPlanetStateAU(p.id, j2000Days);
          const sp = projectAU(st.x, st.y);
          const isEarth = p.id === "earth";
          const isActiveTarget =
            (p.id === "mars" &&
              (targetId === "mars-avg" || targetId === "mars-min")) ||
            p.id === targetId;

          if (isEarth) earthPx = { x: sp.x, y: sp.y };
          if (isActiveTarget) {
            targetPx = { x: sp.x, y: sp.y };
            targetLabel = p.name;
          }

          // Heroic cinema planet radii (photorealistic globes like Comp B!)
          let r = 8;
          if (isEarth) r = compact ? 12 : isWideHero ? 42 : 28;
          else if (p.id === "mars") r = compact ? 11 : isWideHero ? 40 : 26;
          else if (p.id === "jupiter") r = compact ? 12 : isWideHero ? 34 : 24;
          else if (p.id === "saturn") r = compact ? 10 : isWideHero ? 26 : 20;
          else if (p.id === "venus") r = compact ? 4.5 : 12;
          else r = compact ? 3.5 : 9;

          if (isOuterView && (isEarth || p.id === "mars")) {
            r = Math.round(r * 0.56);
          }

          if (p.id === "mars" || p.id === "jupiter" || p.id === "saturn") {
            hits.push({
              id: p.id === "mars" ? "mars-avg" : p.id,
              x: sp.x,
              y: sp.y,
              r: Math.max(24, r + 8),
            });
          }

          bodies.push({
            id: p.id,
            label: p.name,
            x: sp.x,
            y: sp.y,
            depth: sp.depth,
            r,
            isEarth,
            isActiveTarget,
            glow: isEarth
              ? [76, 152, 245]
              : p.id === "mars"
                ? [226, 118, 68]
                : p.id === "jupiter"
                  ? [230, 178, 120]
                  : p.id === "saturn"
                    ? [230, 196, 138]
                    : undefined,
          });
        }

        // Voyager 1 interstellar beacon
        if (targetId === "voyager") {
          const ang = -0.52;
          const vx = sunCx + Math.cos(ang) * minDim * 0.45 * zoom;
          const vy = sunCy + Math.sin(ang) * minDim * 0.34 * zoom;
          targetPx = { x: vx, y: vy };
          targetLabel = "旅行者一号";
          hits.push({ id: "voyager", x: vx, y: vy, r: 24 });

          ctx.save();
          ctx.setLineDash([2, 5]);
          ctx.strokeStyle = "rgba(230, 168, 92, 0.24)";
          ctx.beginPath();
          ctx.moveTo(sunCx, sunCy);
          ctx.lineTo(vx, vy);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = "#E6A85C";
          ctx.beginPath();
          ctx.arc(vx, vy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(230, 168, 92, 0.65)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(vx, vy, 12, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = "#E6A85C";
          ctx.font = '11px "Noto Sans SC", sans-serif';
          ctx.textAlign = "right";
          ctx.fillText("旅行者一号 · 165.8 AU", vx - 16, vy - 6);
        }

        // 2c. Draw subtle optical anamorphic flare streak from Sun (Comp B touch!)
        if (!compact) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          const flareW = sunR * 4.8;
          const fg = ctx.createLinearGradient(
            sunCx - flareW,
            sunCy + flareW * 0.18,
            sunCx + flareW,
            sunCy - flareW * 0.18
          );
          fg.addColorStop(0, "rgba(255, 200, 120, 0)");
          fg.addColorStop(0.5, "rgba(255, 218, 152, 0.18)");
          fg.addColorStop(1, "rgba(255, 200, 120, 0)");
          ctx.strokeStyle = fg;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(sunCx - flareW, sunCy + flareW * 0.18);
          ctx.lineTo(sunCx + flareW, sunCy - flareW * 0.18);
          ctx.stroke();
          ctx.restore();
        }

        // 2d. Draw electromagnetic wavefront BETWEEN Earth and Target BEFORE foreground globes so beam kisses planetary limbs!
        const drawBeamNow = () => {
          if (phase === "idle") {
            // Subtle signature Comp B luminous multi-ring preview wave cone!
            if (!solarConjunction) {
              drawParticleWaveCone(ctx, earthPx, targetPx, 0.9, [230, 168, 92], {
                idlePreview: true,
                compact,
                canvasH: h,
              });
            } else {
              ctx.save();
              ctx.setLineDash([4, 5]);
              ctx.strokeStyle = "rgba(224, 74, 47, 0.58)";
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(earthPx.x, earthPx.y);
              ctx.lineTo(targetPx.x, targetPx.y);
              ctx.stroke();
              ctx.restore();
            }
          } else if (phase === "outbound" || phase === "blackout") {
            const clampedT =
              phase === "blackout" ? Math.min(legProgress, 0.5) : legProgress;
            drawParticleWaveCone(
              ctx,
              earthPx,
              targetPx,
              clampedT,
              phase === "blackout" ? [224, 74, 47] : [235, 134, 76],
              { pulsePhase: legProgress * 4, compact, canvasH: h }
            );
          } else if (phase === "replying") {
            drawParticleWaveCone(ctx, earthPx, targetPx, 1.0, [230, 168, 92], {
              pulsePhase: 4,
              compact,
              canvasH: h,
            });
          } else if (phase === "inbound") {
            drawParticleWaveCone(ctx, targetPx, earthPx, legProgress, [238, 188, 112], {
              pulsePhase: legProgress * 4,
              compact,
              canvasH: h,
            });
          } else if (phase === "completed") {
            drawParticleWaveCone(ctx, earthPx, targetPx, 1.0, [230, 168, 92], {
              idlePreview: true,
              compact,
              canvasH: h,
            });
          }
        };

        drawBeamNow();

        // Depth-sort bodies back-to-front so foreground planet sits naturally in front of back orbits
        bodies.sort((a, b) => a.depth - b.depth);
        for (const b of bodies) {
          drawPlanetGlobe(
            ctx,
            b.id,
            b.x,
            b.y,
            b.r,
            b.glow,
            b.id === "sun" ? (solarConjunction ? 3.4 : 2.7) : 1.75
          );

          // Whisper-quiet labels ONLY for active target & Earth (or outer giants when uncrowded)
          if (
            b.id !== "sun" &&
            (b.isEarth ||
              b.isActiveTarget ||
              (!compact && (b.id === "jupiter" || b.id === "saturn")))
          ) {
            ctx.fillStyle = b.isActiveTarget
              ? "#E6A85C"
              : b.isEarth
                ? "rgba(244, 240, 232, 0.82)"
                : "#8E8981";
            ctx.font =
              b.isActiveTarget || b.isEarth
                ? '11px "Noto Sans SC", sans-serif'
                : '10px "Noto Sans SC", sans-serif';
            ctx.textAlign = "center";
            const labelOffset = compact && b.isEarth ? -(b.r + 7) : b.r + (compact ? 12 : 16);
            ctx.fillText(b.label, b.x, b.y + labelOffset);
          }
        }

        // Solar Conjunction disruption flare over Sun
        if (phase === "blackout" && !compact) {
          ctx.fillStyle = "#F06244";
          ctx.font = '500 11px "Noto Sans SC", sans-serif';
          ctx.textAlign = "center";
          ctx.fillText("日凌中断 · 太阳日冕淹没载波", sunCx, sunCy - sunR - 14);
        }
      }

      // Draw local Earth-Moon wave beam cleanly on top of arcs
      if (isLocalEarthView) {
        if (phase === "idle") {
          drawParticleWaveCone(ctx, earthPx, targetPx, 0.88, [230, 168, 92], {
            idlePreview: true,
            compact,
            canvasH: h,
          });
        } else if (phase === "outbound") {
          drawParticleWaveCone(ctx, earthPx, targetPx, legProgress, [235, 134, 76], {
            pulsePhase: legProgress * 4,
            compact,
            canvasH: h,
          });
        } else if (phase === "replying") {
          drawParticleWaveCone(ctx, earthPx, targetPx, 1.0, [230, 168, 92], {
            pulsePhase: 4,
            compact,
            canvasH: h,
          });
        } else if (phase === "inbound") {
          drawParticleWaveCone(ctx, targetPx, earthPx, legProgress, [238, 188, 112], {
            pulsePhase: legProgress * 4,
            compact,
            canvasH: h,
          });
        } else if (phase === "completed") {
          drawParticleWaveCone(ctx, earthPx, targetPx, 1.0, [230, 168, 92], {
            idlePreview: true,
            compact,
            canvasH: h,
          });
        }
      }

      // Soft dark-film edge blend on mobile compact viewport so starfield dissolves cleanly into #08090C
      if (compact) {
        const edgeTop = ctx.createLinearGradient(0, 0, 0, 26);
        edgeTop.addColorStop(0, "rgba(8, 9, 12, 0.92)");
        edgeTop.addColorStop(1, "rgba(8, 9, 12, 0)");
        ctx.fillStyle = edgeTop;
        ctx.fillRect(0, 0, w, 26);

        const edgeBot = ctx.createLinearGradient(0, h - 28, 0, h);
        edgeBot.addColorStop(0, "rgba(8, 9, 12, 0)");
        edgeBot.addColorStop(1, "rgba(8, 9, 12, 0.96)");
        ctx.fillStyle = edgeBot;
        ctx.fillRect(0, h - 28, w, 28);
      }

      // Clean completed reply subtitle whisper (safely clear of bottom-right HiRISE PiP window!)
      if (phase === "completed" && !compact) {
        const shortMsg = customMessage.trim().slice(0, 14) || "在吗";
        const pillText = `${targetLabel}秒回：「在！刚收到『${shortMsg}』」`;
        ctx.font = '12px "Noto Sans SC", sans-serif';
        ctx.textAlign = "center";
        const captionX = isWideHero ? Math.min(w * 0.56, w - 360) : w * 0.5;
        ctx.strokeStyle = "rgba(8, 9, 12, 0.88)";
        ctx.lineWidth = 4;
        ctx.strokeText(pillText, captionX, h - 26);
        ctx.fillStyle = "#E6A85C";
        ctx.fillText(pillText, captionX, h - 26);
      }

      hitTargetsRef.current = hits;
      ctx.restore();
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    return () => ro.disconnect();
  }, [
    targetId,
    j2000Days,
    phase,
    legProgress,
    solarConjunction,
    customMessage,
    prefersReduced,
    zoom,
    pan,
    isLocalEarthView,
    isOuterView,
    focalBiasX,
    imgTick,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
    setPan({
      x: Math.max(-220, Math.min(220, dragRef.current.origPanX + dx)),
      y: Math.max(-180, Math.min(180, dragRef.current.origPanY + dy)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasDrag && onSelectTarget && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (const hit of hitTargetsRef.current) {
        if (Math.hypot(px - hit.x, py - hit.y) <= hit.r) {
          onSelectTarget(hit.id);
          break;
        }
      }
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden bg-[#08090C] select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        role="img"
        aria-label="太阳系实时开普勒轨道与光速无线电波传播动态星图"
        className="block size-full cursor-grab active:cursor-grabbing"
      />

      {/* Whisper-quiet top-right zoom optics (no heavy bordered chrome!) */}
      <div className="absolute top-4 right-4 z-10 hidden items-center gap-1 sm:flex">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.2, Number((z * 1.18).toFixed(2))))}
          aria-label="放大太阳系轨道视野"
          className="btn-tactile flex size-7 items-center justify-center text-[#A39E95] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
        >
          <Plus className="size-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.68, Number((z * 0.85).toFixed(2))))}
          aria-label="缩小太阳系轨道视野"
          className="btn-tactile flex size-7 items-center justify-center text-[#A39E95] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
        >
          <Minus className="size-3.5" aria-hidden="true" />
        </button>
        {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="重置轨道视野"
            className="btn-tactile flex size-7 items-center justify-center text-[#E6A85C] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

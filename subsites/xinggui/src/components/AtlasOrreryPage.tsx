import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Compass,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  Rocket,
  RotateCcw,
  Ruler,
  Sparkles,
} from "lucide-react";
import {
  SPACECRAFT,
  plateSources,
  SPEED_OF_LIGHT_KM_S,
  type SpacecraftRecord,
  formatDistanceKm,
  formatLightTime,
} from "@/data/spacecraft";
import {
  type EntrySource,
  type PageId,
  buildPageHref,
} from "@/lib/navigation";
import {
  AU_KM,
  PLANETS,
  type PlanetId,
  type TransferSimulationResult,
  dateToJ2000Days,
  formatIsoDate,
  getEarthPlanetGeometry,
  getMarsKeyDates,
  getPlanetOrbitPointsAU,
  getPlanetStateAU,
  j2000DaysToDate,
  simulateMarsTransfer,
} from "@/lib/ephemeris";
import { observatoryAudio } from "@/lib/audioEngine";
import {
  type PlanetSpriteId,
  getPlanetSpriteUrl,
  loadCanvasImage,
} from "@/lib/visualAssets";

interface AtlasOrreryPageProps {
  activeCraftId: string;
  onSelectCraft: (id: string) => void;
  onInspectCraft: (craft: SpacecraftRecord) => void;
  entrySource: EntrySource;
  onNavigate: (
    page: PageId,
    opts?: { target?: string | null; focus?: string | null }
  ) => void;
  savedCount: number;
  onOpenDossier: () => void;
}

type AtlasMode = "orrery" | "hohmann";

const ORBIT_CACHE: Record<PlanetId, { x: number; y: number }[]> = {
  mercury: getPlanetOrbitPointsAU("mercury", 96),
  venus: getPlanetOrbitPointsAU("venus", 112),
  earth: getPlanetOrbitPointsAU("earth", 140),
  mars: getPlanetOrbitPointsAU("mars", 140),
  jupiter: getPlanetOrbitPointsAU("jupiter", 128),
  saturn: getPlanetOrbitPointsAU("saturn", 144),
};

interface StarDot {
  nx: number;
  ny: number;
  r: number;
  a: number;
  c: string;
  flare: boolean;
}

interface BeltMote {
  rAU: number;
  ang: number;
  size: number;
  alpha: number;
}

const ATLAS_STARS: StarDot[] = (() => {
  let s = 20261213;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const colors = ["#F4F0E8", "#EBD8BA", "#CFE0F4", "#E6A85C", "#DDD8CE"];
  const arr: StarDot[] = [];
  for (let i = 0; i < 420; i++) {
    const m = rnd();
    const isBright = m > 0.976;
    arr.push({
      nx: rnd(),
      ny: rnd(),
      r: isBright ? 1.65 : m > 0.86 ? 1.1 : m > 0.55 ? 0.72 : 0.45,
      a: isBright ? 0.92 : m > 0.86 ? 0.54 : m > 0.55 ? 0.28 : 0.14,
      c: colors[i % colors.length],
      flare: isBright,
    });
  }
  return arr;
})();

// Subtle Main Asteroid Belt (~2.7 AU) + Outer Kuiper Belt (~11.5..15.2 AU) micro-dust motes for genuine cosmic depth
const BELT_MOTES: BeltMote[] = (() => {
  let s = 19770820;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const arr: BeltMote[] = [];
  for (let i = 0; i < 150; i++) {
    arr.push({
      rAU: 2.35 + rnd() * 0.9,
      ang: rnd() * Math.PI * 2,
      size: 0.65 + rnd() * 0.65,
      alpha: 0.12 + rnd() * 0.18,
    });
  }
  for (let i = 0; i < 130; i++) {
    arr.push({
      rAU: 11.4 + rnd() * 4.4,
      ang: rnd() * Math.PI * 2,
      size: 0.55 + rnd() * 0.75,
      alpha: 0.08 + rnd() * 0.16,
    });
  }
  return arr;
})();

function getCraftHeliocentricAU(
  craft: SpacecraftRecord,
  j2000Days: number
): { x: number; y: number; ringAU: number; targetSignalId: string } {
  const earth = getPlanetStateAU("earth", j2000Days);
  const mars = getPlanetStateAU("mars", j2000Days);
  const saturn = getPlanetStateAU("saturn", j2000Days);
  const idx = SPACECRAFT.findIndex((c) => c.id === craft.id);
  const spread = ((idx % 5) - 2) * 0.14;

  switch (craft.id) {
    case "parker": {
      const ang = j2000Days * 0.072 + 1.1;
      return {
        x: Math.cos(ang) * 0.24,
        y: Math.sin(ang) * 0.24,
        ringAU: 0.2,
        targetSignalId: "mars-avg",
      };
    }
    case "tiangong":
    case "shenzhou":
    case "hubble":
    case "cz5": {
      const ang = earth.lonRad + spread * 0.55;
      return {
        x: earth.x + Math.cos(ang) * 0.12,
        y: earth.y + Math.sin(ang) * 0.12,
        ringAU: 1.0,
        targetSignalId: "leo",
      };
    }
    case "change5":
    case "queqiao2":
    case "apollo-lm":
    case "saturn5": {
      const ang = earth.lonRad + 0.5 + spread * 0.85;
      return {
        x: earth.x + Math.cos(ang) * 0.21,
        y: earth.y + Math.sin(ang) * 0.21,
        ringAU: 1.02,
        targetSignalId: "moon",
      };
    }
    case "jwst": {
      const ux = earth.x / Math.max(earth.r, 0.1);
      const uy = earth.y / Math.max(earth.r, 0.1);
      return {
        x: earth.x + ux * 0.2,
        y: earth.y + uy * 0.2,
        ringAU: 1.01,
        targetSignalId: "l2",
      };
    }
    case "hayabusa2": {
      const ang = earth.lonRad - 0.85;
      return {
        x: Math.cos(ang) * 1.19,
        y: Math.sin(ang) * 1.19,
        ringAU: 1.19,
        targetSignalId: "mars-avg",
      };
    }
    case "tianwen1":
    case "curiosity":
    case "perseverance": {
      const ang = mars.lonRad + spread * 0.7;
      return {
        x: mars.x + Math.cos(ang) * 0.18,
        y: mars.y + Math.sin(ang) * 0.18,
        ringAU: 1.52,
        targetSignalId: "mars-avg",
      };
    }
    case "rosetta": {
      const ang = 2.15 + j2000Days * 0.0008;
      return {
        x: Math.cos(ang) * 3.46,
        y: Math.sin(ang) * 3.46,
        ringAU: 3.46,
        targetSignalId: "jupiter",
      };
    }
    case "cassini": {
      return {
        x: saturn.x + 0.38,
        y: saturn.y + 0.28,
        ringAU: 9.54,
        targetSignalId: "saturn",
      };
    }
    case "newhorizons": {
      const ang = -2.25;
      return {
        x: Math.cos(ang) * 13.8,
        y: Math.sin(ang) * 13.8,
        ringAU: 59.0,
        targetSignalId: "voyager",
      };
    }
    case "voyager1":
    default: {
      const ang = 0.58;
      return {
        x: Math.cos(ang) * 15.2,
        y: Math.sin(ang) * 15.2,
        ringAU: 165.8,
        targetSignalId: "voyager",
      };
    }
  }
}

const HOHMANN_MIN_DAYS = dateToJ2000Days(new Date("2026-07-01T00:00:00Z"));
const HOHMANN_MAX_DAYS = dateToJ2000Days(new Date("2028-10-01T00:00:00Z"));

export function AtlasOrreryPage({
  activeCraftId,
  onSelectCraft,
  onInspectCraft,
  entrySource,
  onNavigate,
  savedCount,
  onOpenDossier,
}: AtlasOrreryPageProps) {
  const marsKeys = useMemo(() => getMarsKeyDates(), []);

  const [mode, setMode] = useState<AtlasMode>("orrery");
  const [simDays, setSimDays] = useState(() => dateToJ2000Days(new Date()));
  const [speedDaysPerSec, setSpeedDaysPerSec] = useState(14);
  const [paused, setPaused] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [imgTick, setImgTick] = useState(0);
  const [prefersReduced, setPrefersReduced] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );

  const [launchDays, setLaunchDays] = useState(
    () => Math.round(marsKeys.hohmannWindowDays) - 34
  );
  const [deltaV, setDeltaV] = useState(3.24);
  const [transferSim, setTransferSim] =
    useState<TransferSimulationResult | null>(null);
  const [transferFrameIdx, setTransferFrameIdx] = useState(0);
  const [transferPlaying, setTransferPlaying] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hitNodesRef = useRef<{ id: string; x: number; y: number; r: number }[]>(
    []
  );
  const dragRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
  });

  // Preload all Blender Cycles planetary sprites
  useEffect(() => {
    const bump = () => setImgTick((t) => t + 1);
    const ids: PlanetSpriteId[] = [
      "sun",
      "mercury",
      "venus",
      "earth",
      "mars",
      "jupiter",
      "saturn",
    ];
    for (const id of ids) loadCanvasImage(getPlanetSpriteUrl(id), bump);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setPrefersReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const activeCraft =
    SPACECRAFT.find((c) => c.id === activeCraftId) ?? SPACECRAFT[10];
  const oneWaySec = activeCraft.distanceKm / SPEED_OF_LIGHT_KM_S;
  const activeCraftOrbit = useMemo(
    () => getCraftHeliocentricAU(activeCraft, simDays),
    [activeCraft, simDays]
  );

  const launchGeom = useMemo(
    () => getEarthPlanetGeometry("mars", launchDays),
    [launchDays]
  );

  useEffect(() => {
    if (mode !== "orrery" || paused || prefersReduced) return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setSimDays((d) => d + dt * speedDaysPerSec);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, paused, prefersReduced, speedDaysPerSec]);

  useEffect(() => {
    if (!transferPlaying || !transferSim) return;
    if (prefersReduced) {
      queueMicrotask(() => {
        setTransferFrameIdx(transferSim.samples.length - 1);
        setTransferPlaying(false);
      });
      return;
    }
    let rafId = 0;
    let last = performance.now();
    let idxFloat = 0;
    const total = transferSim.samples.length - 1;
    const framesPerSec = 78;

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      idxFloat = Math.min(total, idxFloat + dt * framesPerSec);
      const nextIdx = Math.round(idxFloat);
      setTransferFrameIdx(nextIdx);
      if (nextIdx >= total) {
        setTransferPlaying(false);
        if (transferSim.outcome === "capture") observatoryAudio.playReplyRx();
        else observatoryAudio.playBlackout();
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [transferPlaying, transferSim, prefersReduced]);

  const handleIgniteTransfer = () => {
    observatoryAudio.playLaunchIgnite();
    const res = simulateMarsTransfer(launchDays, deltaV, 340);
    setTransferSim(res);
    if (prefersReduced) {
      setTransferFrameIdx(res.samples.length - 1);
      setTransferPlaying(false);
    } else {
      setTransferFrameIdx(0);
      setTransferPlaying(true);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const drawGlobe = (
      ctx: CanvasRenderingContext2D,
      id: PlanetSpriteId,
      x: number,
      y: number,
      r: number,
      glow?: [number, number, number]
    ) => {
      if (glow) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const glowR = r * (id === "sun" ? 3.5 : 1.95);
        const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, glowR);
        g.addColorStop(
          0,
          `rgba(${glow[0]}, ${glow[1]}, ${glow[2]}, ${id === "sun" ? 0.94 : 0.42})`
        );
        g.addColorStop(
          0.42,
          `rgba(${glow[0]}, ${glow[1]}, ${glow[2]}, ${id === "sun" ? 0.32 : 0.14})`
        );
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, glowR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const img = loadCanvasImage(getPlanetSpriteUrl(id));
      if (img) {
        if (id === "saturn") {
          const w = r * 4.6;
          const h = w * (img.naturalHeight / Math.max(1, img.naturalWidth));
          ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
        } else {
          const d = r * 2.28;
          ctx.drawImage(img, x - d / 2, y - d / 2, d, d);
        }
      } else {
        ctx.fillStyle = id === "sun" ? "#FFE8B8" : "#C8B89A";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const draw = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width));
      const h = Math.max(300, Math.round(rect.height));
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

      // 1. Deep-Space Hasselblad Obsidian Film Sky
      ctx.fillStyle = "#08090C";
      ctx.fillRect(0, 0, w, h);

      const isDesktop = w >= 1024;
      // Compute exact right boundary of left floating editorial HUD so neither Hohmann nor Orrery planets collide on 1280/1440/1920!
      const containerLeft = isDesktop ? Math.max(48, (w - 1440) / 2 + 48) : 0;
      const hudMaxW = w >= 1280 ? 500 : 448;
      const hudRightX = containerLeft + hudMaxW + 24;
      const rightAvailW = Math.max(320, w - hudRightX - 32);

      const cx =
        (isDesktop
          ? mode === "hohmann"
            ? hudRightX + rightAvailW * 0.5
            : Math.max(w * 0.635, hudRightX + rightAvailW * 0.46)
          : w * 0.5) + pan.x;
      const cy = (isDesktop ? h * 0.5 : h * 0.5) + pan.y;

      // 2. Sweeping Oblique Galactic Milky Way Dust Veil (gives unmistakable cosmic vastness across 1920px+!)
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.translate(w * 0.56, h * 0.48);
      ctx.rotate(-0.34);
      const mw = ctx.createRadialGradient(0, 0, 12, 0, 0, Math.max(w, h) * 0.68);
      mw.addColorStop(0, "rgba(230, 174, 102, 0.085)");
      mw.addColorStop(0.32, "rgba(96, 124, 172, 0.055)");
      mw.addColorStop(0.68, "rgba(42, 48, 66, 0.03)");
      mw.addColorStop(1, "rgba(8, 9, 12, 0)");
      ctx.scale(1.65, 0.46);
      ctx.fillStyle = mw;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(w, h) * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtle warm solar nebula depth centered around the ecliptic plane
      const nebula = ctx.createRadialGradient(
        cx,
        cy,
        16,
        cx,
        cy,
        Math.max(w, h) * 0.62
      );
      nebula.addColorStop(0, "rgba(240, 180, 96, 0.11)");
      nebula.addColorStop(0.35, "rgba(64, 48, 34, 0.06)");
      nebula.addColorStop(1, "rgba(8, 9, 12, 0)");
      ctx.fillStyle = nebula;
      ctx.fillRect(0, 0, w, h);

      // 3. 420-Star Deep-Field Catalog with Subtle Optical Diffraction Spikes on Brightest Stars
      for (const st of ATLAS_STARS) {
        const sx = st.nx * w;
        const sy = st.ny * h;
        ctx.globalAlpha = st.a;
        ctx.fillStyle = st.c;
        ctx.beginPath();
        ctx.arc(sx, sy, st.r, 0, Math.PI * 2);
        ctx.fill();
        if (st.flare && isDesktop) {
          ctx.strokeStyle = st.c;
          ctx.lineWidth = 0.6;
          ctx.globalAlpha = st.a * 0.42;
          ctx.beginPath();
          ctx.moveTo(sx - 6, sy);
          ctx.lineTo(sx + 6, sy);
          ctx.moveTo(sx, sy - 6);
          ctx.lineTo(sx, sy + 6);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      const hits: { id: string; x: number; y: number; r: number }[] = [];

      if (mode === "hohmann") {
        // ============================================================
        // GRAND-SCALE RK4 HOHMANN TRANSFER SANDBOX (TRUE 1:1 TOP-DOWN!)
        // ============================================================
        const pxPerAU =
          (isDesktop
            ? Math.min((rightAvailW * 0.46) / 1.68, (h * 0.43) / 1.68)
            : Math.min(w, h) * 0.275) * zoom;
        const mapInner = (ax: number, ay: number) => ({
          x: cx + ax * pxPerAU,
          y: cy - ay * pxPerAU,
        });

        const curSample =
          transferSim && transferSim.samples[transferFrameIdx]
            ? transferSim.samples[transferFrameIdx]
            : null;
        const displayDays = curSample ? launchDays + curSample.day : launchDays;

        // Gossamer planetary orbits
        (["mercury", "venus", "earth", "mars"] as const).forEach((pid) => {
          const pts = ORBIT_CACHE[pid];
          ctx.strokeStyle =
            pid === "earth"
              ? "rgba(130, 184, 240, 0.36)"
              : pid === "mars"
                ? "rgba(230, 168, 92, 0.34)"
                : "rgba(244, 240, 232, 0.08)";
          ctx.lineWidth =
            pid === "earth" || pid === "mars" ? 1.15 : 0.7;
          ctx.beginPath();
          pts.forEach((pt, idx) => {
            const sp = mapInner(pt.x, pt.y);
            if (idx === 0) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          });
          ctx.closePath();
          ctx.stroke();
        });

        // Pre-launch golden phase-angle reference ray
        if (!curSample) {
          const e0 = getPlanetStateAU("earth", launchDays);
          const m0 = getPlanetStateAU("mars", launchDays);
          const eSp = mapInner(e0.x, e0.y);
          const mSp = mapInner(m0.x, m0.y);
          const idealRad =
            e0.lonRad + (marsKeys.hohmannPhaseDeg * Math.PI) / 180;
          const idealEnd = mapInner(
            Math.cos(idealRad) * 1.56,
            Math.sin(idealRad) * 1.56
          );

          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = "rgba(230, 168, 92, 0.52)";
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(idealEnd.x, idealEnd.y);
          ctx.stroke();

          ctx.font = '11px "JetBrains Mono", monospace';
          ctx.textAlign = "center";
          ctx.strokeStyle = "rgba(8, 9, 12, 0.92)";
          ctx.lineWidth = 3.5;
          const winText = `2026 理想窗口 ~${marsKeys.hohmannPhaseDeg.toFixed(0)}°`;
          ctx.strokeText(winText, idealEnd.x, idealEnd.y - 12);
          ctx.fillStyle = "#E6A85C";
          ctx.fillText(winText, idealEnd.x, idealEnd.y - 12);

          ctx.setLineDash([2, 4]);
          ctx.strokeStyle = "rgba(130, 184, 240, 0.34)";
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(eSp.x, eSp.y);
          ctx.stroke();
          ctx.strokeStyle = "rgba(224, 74, 47, 0.42)";
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(mSp.x, mSp.y);
          ctx.stroke();
          ctx.restore();
        }

        // Animated RK4 Transfer Curve
        if (transferSim && transferSim.samples.length > 1) {
          ctx.save();
          ctx.strokeStyle =
            transferSim.outcome === "capture" ? "#E6A85C" : "#E04A2F";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          const upto = Math.min(
            transferFrameIdx,
            transferSim.samples.length - 1
          );
          for (let i = 0; i <= upto; i++) {
            const s = transferSim.samples[i];
            const sp = mapInner(s.x, s.y);
            if (i === 0) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          }
          ctx.stroke();

          const tip = transferSim.samples[upto];
          const tipSp = mapInner(tip.x, tip.y);
          ctx.fillStyle = "#FFF4DC";
          ctx.beginPath();
          ctx.arc(tipSp.x, tipSp.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle =
            transferSim.outcome === "capture" ? "#E6A85C" : "#E04A2F";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(tipSp.x, tipSp.y, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Photorealistic Sun, Venus, Earth & Mars!
        drawGlobe(ctx, "sun", cx, cy, isDesktop ? 30 : 18, [255, 206, 128]);
        const vNow = getPlanetStateAU("venus", displayDays);
        const vP = mapInner(vNow.x, vNow.y);
        drawGlobe(ctx, "venus", vP.x, vP.y, isDesktop ? 9 : 6.5);

        const eNow = getPlanetStateAU("earth", displayDays);
        const mNow = getPlanetStateAU("mars", displayDays);
        const eP = mapInner(eNow.x, eNow.y);
        const mP = mapInner(mNow.x, mNow.y);

        // Mars encounter capture halo
        ctx.strokeStyle = "rgba(230, 168, 92, 0.45)";
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.arc(mP.x, mP.y, Math.max(20, 0.068 * pxPerAU), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        drawGlobe(ctx, "earth", eP.x, eP.y, isDesktop ? 20 : 13, [76, 152, 245]);
        ctx.font = '12px "Noto Sans SC", sans-serif';
        ctx.textAlign = "center";
        ctx.strokeStyle = "rgba(8, 9, 12, 0.92)";
        ctx.lineWidth = 3.5;
        ctx.strokeText("地球", eP.x, eP.y + (isDesktop ? 34 : 24));
        ctx.fillStyle = "#F4F0E8";
        ctx.fillText("地球", eP.x, eP.y + (isDesktop ? 34 : 24));

        drawGlobe(ctx, "mars", mP.x, mP.y, isDesktop ? 18 : 12, [226, 118, 68]);
        ctx.strokeText("火星", mP.x, mP.y + (isDesktop ? 32 : 23));
        ctx.fillStyle = "#E6A85C";
        ctx.fillText("火星", mP.x, mP.y + (isDesktop ? 32 : 23));
      } else {
        // ============================================================
        // VAST SWEEPING IMAX 3D FULL SOLAR SYSTEM ORRERY + 18 MISSIONS
        // ============================================================
        // Wide sweeping 3D ecliptic inclination + subtle Comp B cinema roll (-8 deg)
        const tiltY = isDesktop ? 0.55 : 0.68;
        const rollRad = isDesktop ? -0.13 : -0.05;
        const cosR = Math.cos(rollRad);
        const sinR = Math.sin(rollRad);
        const maxRightFit = Math.max(260, (w - cx - 64) / 0.855);
        const sweepRadius =
          (isDesktop
            ? Math.min(maxRightFit, h * 0.68)
            : Math.min(w, h) * 0.48) * zoom;

        const mapLog = (ax: number, ay: number) => {
          const r = Math.hypot(ax, ay);
          const ang = Math.atan2(ay, ax);
          const rNorm = Math.log10(1 + r * 2.2) / Math.log10(1 + 16.5 * 2.2);
          const rPx = rNorm * sweepRadius;
          const px = Math.cos(ang) * rPx;
          const py = -Math.sin(ang) * rPx * tiltY;
          return {
            x: cx + px * cosR - py * sinR,
            y: cy + px * sinR + py * cosR,
            depth: py, // larger py = closer to viewer
          };
        };

        // 3a. Gossamer Asteroid Belt & Outer Kuiper Belt Micro-Dust Motes
        for (const m of BELT_MOTES) {
          const a = m.ang + simDays * (m.rAU < 5 ? 0.00045 : 0.00008);
          const sp = mapLog(Math.cos(a) * m.rAU, Math.sin(a) * m.rAU);
          ctx.fillStyle = `rgba(232, 214, 186, ${m.alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, m.size, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3b. Sweeping Gossamer Planetary Ellipses
        for (const p of PLANETS) {
          const pts = ORBIT_CACHE[p.id];
          const isHighlight =
            p.id === "earth" || p.id === "mars" || p.id === "saturn";
          ctx.strokeStyle =
            p.id === "earth"
              ? "rgba(148, 194, 242, 0.24)"
              : p.id === "mars"
                ? "rgba(230, 168, 92, 0.22)"
                : p.id === "saturn"
                  ? "rgba(232, 202, 150, 0.16)"
                  : "rgba(244, 240, 232, 0.09)";
          ctx.lineWidth = isHighlight ? 1.05 : 0.75;
          ctx.beginPath();
          pts.forEach((pt, idx) => {
            const sp = mapLog(pt.x, pt.y);
            if (idx === 0) ctx.moveTo(sp.x, sp.y);
            else ctx.lineTo(sp.x, sp.y);
          });
          ctx.closePath();
          ctx.stroke();
        }

        // Subtle outer Voyager interstellar frontier arc
        ctx.save();
        ctx.setLineDash([2, 6]);
        ctx.strokeStyle = "rgba(230, 168, 92, 0.12)";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        for (let i = 0; i <= 96; i++) {
          const a = (i / 96) * Math.PI * 2;
          const sp = mapLog(Math.cos(a) * 15.2, Math.sin(a) * 15.2);
          if (i === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // 3c. Subtle Anamorphic Solar Optical Flare Streak (Comp B cinema touch!)
        if (isDesktop) {
          ctx.save();
          ctx.globalCompositeOperation = "screen";
          const flareW = 160;
          const fg = ctx.createLinearGradient(
            cx - flareW,
            cy + flareW * 0.14,
            cx + flareW,
            cy - flareW * 0.14
          );
          fg.addColorStop(0, "rgba(255, 206, 128, 0)");
          fg.addColorStop(0.5, "rgba(255, 220, 160, 0.2)");
          fg.addColorStop(1, "rgba(255, 206, 128, 0)");
          ctx.strokeStyle = fg;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - flareW, cy + flareW * 0.14);
          ctx.lineTo(cx + flareW, cy - flareW * 0.14);
          ctx.stroke();
          ctx.restore();
        }

        // 3d. Depth-Sort Sun + 6 Photorealistic 3D Planets (back-to-front!)
        type DrawBody = {
          id: PlanetSpriteId;
          name: string;
          x: number;
          y: number;
          r: number;
          depth: number;
          glow?: [number, number, number];
        };

        const bodies: DrawBody[] = [
          {
            id: "sun",
            name: "太阳",
            x: cx,
            y: cy,
            r: isDesktop ? 32 : 17,
            depth: 0,
            glow: [255, 206, 128],
          },
        ];

        for (const p of PLANETS) {
          const st = getPlanetStateAU(p.id, simDays);
          const sp = mapLog(st.x, st.y);
          const r =
            p.id === "jupiter"
              ? isDesktop ? 27 : 14
              : p.id === "saturn"
                ? isDesktop ? 23 : 12
                : p.id === "earth"
                  ? isDesktop ? 20 : 11
                  : p.id === "mars"
                    ? isDesktop ? 16 : 9.5
                    : p.id === "venus"
                      ? isDesktop ? 10 : 6
                      : isDesktop ? 7.5 : 5;
          bodies.push({
            id: p.id,
            name: p.name,
            x: sp.x,
            y: sp.y,
            r,
            depth: sp.depth,
            glow:
              p.id === "earth"
                ? [76, 152, 245]
                : p.id === "mars"
                  ? [226, 118, 68]
                  : p.id === "jupiter"
                    ? [230, 178, 120]
                    : p.id === "saturn"
                      ? [232, 198, 138]
                      : undefined,
          });
        }

        bodies.sort((a, b) => a.depth - b.depth);
        for (const b of bodies) {
          drawGlobe(ctx, b.id, b.x, b.y, b.r, b.glow);
          if (
            b.id === "earth" ||
            b.id === "mars" ||
            b.id === "jupiter" ||
            b.id === "saturn"
          ) {
            let lx = b.x;
            let ly = b.y + b.r + (isDesktop ? 18 : 14);
            if (b.id === "earth") {
              const rx = b.x - cx;
              const ry = b.y - cy;
              const rLen = Math.hypot(rx, ry) || 1;
              lx = b.x + (rx / rLen) * (b.r + 16);
              ly = b.y + (ry / rLen) * (b.r + 16) + 4;
            }
            ctx.font = isDesktop
              ? '12px "Noto Sans SC", sans-serif'
              : '10px "Noto Sans SC", sans-serif';
            ctx.textAlign = "center";
            ctx.strokeStyle = "rgba(8, 9, 12, 0.94)";
            ctx.lineWidth = 3.5;
            ctx.strokeText(b.name, lx, ly);
            ctx.fillStyle = "rgba(202, 197, 188, 0.92)";
            ctx.fillText(b.name, lx, ly);
          }
        }

        // 3e. All 18 Spacecraft Luminous Orbital Nodes + Collision-Free Radial Callout
        let selectedSp: { x: number; y: number; craft: SpacecraftRecord } | null =
          null;
        for (const craft of SPACECRAFT) {
          const pos = getCraftHeliocentricAU(craft, simDays);
          const sp = mapLog(pos.x, pos.y);
          const isSelected = craft.id === activeCraft.id;
          hits.push({ id: craft.id, x: sp.x, y: sp.y, r: isSelected ? 22 : 15 });

          if (isSelected) {
            selectedSp = { x: sp.x, y: sp.y, craft };
          } else {
            ctx.fillStyle = "rgba(230, 168, 92, 0.85)";
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 2.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "rgba(244, 240, 232, 0.24)";
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 6.2, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        if (selectedSp) {
          const { x: sx, y: sy, craft } = selectedSp;
          // Radial vector away from Sun so callout NEVER sits on top of the Sun!
          const dx = sx - cx;
          const dy = sy - cy;
          const dLen = Math.hypot(dx, dy) || 1;
          const ux = dx / dLen;
          const uy = dy / dLen;

          ctx.strokeStyle = "rgba(230, 168, 92, 0.45)";
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(sx, sy);
          ctx.stroke();

          ctx.strokeStyle = "#E6A85C";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(sx, sy, 14, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = "#E04A2F";
          ctx.beginPath();
          ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
          ctx.fill();

          if (w >= 960) {
            // Rotate leader vector +28 deg clockwise away from Earth's radial outward label so labels NEVER collide!
            const rot = 0.48;
            const lxDir = ux * Math.cos(rot) - uy * Math.sin(rot);
            const lyDir = ux * Math.sin(rot) + uy * Math.cos(rot);
            const leadDist = dLen < 185 ? 74 : 46;
            const elbowX = Math.max(
              w * 0.45,
              Math.min(w - 170, sx + lxDir * leadDist)
            );
            const elbowY = Math.max(52, Math.min(h - 60, sy + lyDir * leadDist));
            const rightSide = elbowX > w * 0.78;
            const labelX = rightSide ? elbowX - 12 : elbowX + 12;

            ctx.strokeStyle = "rgba(230, 168, 92, 0.72)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sx + lxDir * 14, sy + lyDir * 14);
            ctx.lineTo(elbowX, elbowY);
            ctx.lineTo(labelX, elbowY);
            ctx.stroke();

            ctx.textAlign = rightSide ? "right" : "left";
            ctx.strokeStyle = "rgba(8, 9, 12, 0.96)";
            ctx.lineWidth = 4.5;
            ctx.font = '500 13px "Noto Sans SC", sans-serif';
            const tx = rightSide ? labelX - 6 : labelX + 6;
            ctx.strokeText(craft.name, tx, elbowY - 3);
            ctx.fillStyle = "#F4F0E8";
            ctx.fillText(craft.name, tx, elbowY - 3);
            ctx.font = '11px "JetBrains Mono", monospace';
            ctx.strokeText(`${craft.code} · ${craft.epoch}`, tx, elbowY + 13);
            ctx.fillStyle = "#E6A85C";
            ctx.fillText(`${craft.code} · ${craft.epoch}`, tx, elbowY + 13);
          }
        }
      }

      hitNodesRef.current = hits;
      ctx.restore();
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(container);
    return () => ro.disconnect();
  }, [
    mode,
    simDays,
    activeCraft,
    zoom,
    pan,
    launchDays,
    transferSim,
    transferFrameIdx,
    marsKeys,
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
      x: Math.max(-280, Math.min(280, dragRef.current.origPanX + dx)),
      y: Math.max(-220, Math.min(220, dragRef.current.origPanY + dy)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const moved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!moved && mode === "orrery" && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (const hit of hitNodesRef.current) {
        if (Math.hypot(px - hit.x, py - hit.y) <= hit.r) {
          observatoryAudio.playDetent(640, 0.03);
          onSelectCraft(hit.id);
          break;
        }
      }
    }
  };

  const makeNavClick =
    (page: PageId, opts?: { target?: string | null; focus?: string | null }) =>
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.defaultPrevented
      ) {
        return;
      }
      e.preventDefault();
      onNavigate(page, opts);
    };

  const curTransferSample =
    transferSim && transferSim.samples[transferFrameIdx]
      ? transferSim.samples[transferFrameIdx]
      : null;

  return (
    <section
      id="atlas"
      data-testid="atlas-page"
      className="relative flex flex-1 flex-col bg-[#08090C]"
    >
      {/* =====================================================================
          FULL-VIEWPORT VAST COSMIC CINEMA STAGE (100dvh - 56px header!)
          ===================================================================== */}
      <div className="relative flex flex-col lg:min-h-[calc(100dvh-56px)]">
        {/* Full-Bleed Deep-Space Solar System Canvas */}
        <div
          ref={containerRef}
          className="relative h-[320px] w-full shrink-0 overflow-hidden border-b border-[#F4F0E8]/9 sm:h-[420px] lg:absolute lg:inset-0 lg:h-full lg:border-b-0"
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
            aria-label="太阳系实时星历与 18 款深空探测器轨道画布，支持拖拽平移或点击选中航天器"
            className="absolute inset-0 block size-full cursor-grab active:cursor-grabbing"
          />

          {/* Whisper-soft left darkroom edge feather so sweeping orbits glow smoothly behind monumental typography */}
          <div
            aria-hidden="true"
            className="pointer-events-none hidden lg:block lg:absolute lg:inset-y-0 lg:left-0 lg:w-[46%] lg:bg-gradient-to-r lg:from-[#08090C]/92 lg:via-[#08090C]/65 lg:to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none hidden lg:block lg:absolute lg:inset-x-0 lg:bottom-0 lg:h-28 lg:bg-gradient-to-t lg:from-[#08090C]/85 lg:to-transparent"
          />

          {/* Quiet optical zoom buttons (top-right consistent with Signal viewfinder!) */}
          <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 lg:top-6 lg:right-6">
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.min(2.4, Number((z * 1.18).toFixed(2))))
              }
              aria-label="放大太阳系星盘"
              className="btn-tactile flex size-8 items-center justify-center text-[#A39E95] hover:text-[#F4F0E8]"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                setZoom((z) => Math.max(0.65, Number((z * 0.85).toFixed(2))))
              }
              aria-label="缩小太阳系星盘"
              className="btn-tactile flex size-8 items-center justify-center text-[#A39E95] hover:text-[#F4F0E8]"
            >
              <Minus className="size-4" aria-hidden="true" />
            </button>
            {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                aria-label="复位视角"
                className="btn-tactile flex size-8 items-center justify-center text-[#E6A85C] hover:text-[#F4F0E8]"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* ===================================================================
            GENEROUS FULL-HEIGHT EDITORIAL OVERLAY (AIRY 3-ZONE RHYTHM)
            =================================================================== */}
        <div className="pointer-events-none relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-between px-4 py-6 sm:px-7 sm:py-8 lg:px-12 lg:py-9">
          {/* ZONE 1 (TOP): Clean Mode Switcher + Live Epoch Clock */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-[#F4F0E8]/10 pb-3.5 lg:max-w-[448px] xl:max-w-[500px]">
            <div
              role="tablist"
              aria-label="星历沙盘模式"
              className="flex items-center gap-7"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "orrery"}
                data-testid="atlas-mode-orrery"
                onClick={() => {
                  observatoryAudio.playDetent(560, 0.025);
                  setMode("orrery");
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className={`btn-tactile relative inline-flex items-center gap-2 pb-1 text-sm focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                  mode === "orrery"
                    ? "font-medium text-[#F4F0E8]"
                    : "text-[#8E8981] hover:text-[#F4F0E8]"
                }`}
              >
                <Compass className="size-4 text-[#E6A85C]" aria-hidden="true" />
                <span>18 款深空活星历</span>
                {mode === "orrery" && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 -bottom-3.5 left-0 h-[1.5px] bg-[#E6A85C]"
                  />
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === "hohmann"}
                data-testid="atlas-mode-hohmann"
                onClick={() => {
                  observatoryAudio.playDetent(660, 0.025);
                  setMode("hohmann");
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className={`btn-tactile relative inline-flex items-center gap-2 pb-1 text-sm focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                  mode === "hohmann"
                    ? "font-medium text-[#F4F0E8]"
                    : "text-[#A39E95] hover:text-[#E6A85C]"
                }`}
              >
                <Rocket className="size-4 text-[#E6A85C]" aria-hidden="true" />
                <span>霍曼转移发射沙盘</span>
                {mode === "hohmann" && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 -bottom-3.5 left-0 h-[1.5px] bg-[#E6A85C]"
                  />
                )}
              </button>
            </div>
          </div>

          {/* ZONE 2 (CENTER): Monumental Editorial Typography + Generous Locked-Specimen / Hohmann Deck */}
          <div className="pointer-events-auto my-auto flex w-full flex-col py-6 sm:py-8 lg:max-w-[448px] lg:py-10 xl:max-w-[500px]">
            <div>
              <h1 className="font-display text-4xl leading-[1.06] font-medium tracking-[0.05em] text-[#F4F0E8] sm:text-5xl lg:text-[64px] xl:text-[72px]">
                星轨手记
              </h1>
              <p className="mt-3.5 text-sm leading-relaxed text-[#CBC6BC] sm:text-base lg:text-[17px]">
                实时开普勒星历 · 霍曼转移发射窗口 · 18 款中外深空探测器
              </p>
            </div>

            {mode === "orrery" ? (
              <div className="mt-8 flex flex-col gap-6 lg:mt-10">
                {/* Live Epoch & Rate Ribbon */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4F0E8]/9 pb-3">
                  <div className="font-telemetry text-[13px] tracking-[0.04em] text-[#E6A85C]">
                    历元 {formatIsoDate(j2000DaysToDate(simDays))}
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={prefersReduced}
                      onClick={() => setPaused((p) => !p)}
                      className="btn-tactile font-telemetry inline-flex items-center gap-1.5 text-xs text-[#F4F0E8] hover:text-[#E6A85C] disabled:opacity-50"
                    >
                      {paused || prefersReduced ? (
                        <Play className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Pause className="size-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {prefersReduced ? "静止" : paused ? "推演" : "暂停"}
                      </span>
                    </button>
                    <span
                      aria-hidden="true"
                      className="h-3 w-px bg-[#F4F0E8]/15"
                    />
                    {([1, 14, 45] as const).map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => {
                          setSpeedDaysPerSec(sp);
                          setPaused(false);
                        }}
                        className={`font-telemetry text-xs transition-colors ${
                          speedDaysPerSec === sp && !paused
                            ? "font-medium text-[#E6A85C]"
                            : "text-[#8E8981] hover:text-[#F4F0E8]"
                        }`}
                      >
                        {sp}d/s
                      </button>
                    ))}
                  </div>
                </div>

                {/* Generous Locked Specimen Contact Plate (Full 4-Corner Leica Brackets!) */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
                  <button
                    type="button"
                    onClick={() => onInspectCraft(activeCraft)}
                    aria-label={`查阅 ${activeCraft.name} 完整工程剖面与实拍图`}
                    className="leica-brackets group relative h-36 w-full shrink-0 bg-[#0E1015] p-1.5 text-left focus-visible:outline-2 focus-visible:outline-[#E6A85C] sm:h-32 sm:w-48"
                  >
                    <div
                      aria-hidden="true"
                      className="leica-brackets-inner pointer-events-none absolute inset-0 z-20"
                    />
                    <div className="relative size-full overflow-hidden">
                      <img
                        src={activeCraft.image}
                        srcSet={plateSources(activeCraft)}
                        sizes="(min-width: 640px) 192px, 100vw"
                        alt={`${activeCraft.name}（${activeCraft.imageKindLabel}）`}
                        width={activeCraft.imageWidth}
                        height={activeCraft.imageHeight}
                        style={{ objectPosition: activeCraft.imagePosition }}
                        className="size-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04]"
                      />
                    </div>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="font-telemetry text-xs tracking-[0.06em] text-[#E6A85C]">
                      {activeCraft.code} · {activeCraft.epoch}
                    </div>
                    <h2 className="font-display mt-1 text-2xl leading-snug font-medium text-[#F4F0E8] sm:text-[28px]">
                      {activeCraft.name}
                    </h2>
                    <div className="font-telemetry mt-1.5 text-[13px] text-[#B8B3A9]">
                      {formatDistanceKm(activeCraft.distanceKm)} · 单程{" "}
                      {formatLightTime(oneWaySec)}
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#9E9990] sm:text-[13px]">
                      {activeCraft.summary}
                    </p>
                  </div>
                </div>

                {/* Generous Primary & Secondary Actions */}
                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <a
                    href={buildPageHref("signal", {
                      from: entrySource,
                      target: activeCraftOrbit.targetSignalId,
                    })}
                    onClick={makeNavClick("signal", {
                      target: activeCraftOrbit.targetSignalId,
                    })}
                    className="btn-tactile inline-flex min-h-12 items-center justify-center gap-2 bg-[#B8321A] px-6 text-sm font-medium text-[#FAF7F0] hover:bg-[#CC3A20] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                  >
                    <Radio className="size-4" aria-hidden="true" />
                    <span>给它发信号</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onInspectCraft(activeCraft)}
                    className="btn-tactile inline-flex min-h-12 items-center gap-1.5 text-sm font-medium text-[#E6A85C] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E6A85C]"
                  >
                    <span>查阅工程剖面</span>
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              /* GENEROUS HOHMANN TRANSFER LAUNCH SANDBOX HUD */
              <div
                data-testid="hohmann-sandbox-hud"
                className="mt-8 flex flex-col gap-5 lg:mt-10"
              >
                <div className="flex items-baseline justify-between gap-2 border-b border-[#F4F0E8]/9 pb-3">
                  <h2 className="font-display text-2xl font-medium text-[#F4F0E8]">
                    地火霍曼转移发射台
                  </h2>
                  <span className="font-telemetry text-xs text-[#E6A85C]">
                    RK4 二体积分
                  </span>
                </div>

                <div>
                  <div className="font-telemetry flex items-center justify-between text-[13px]">
                    <span className="text-[#B8B3A9]">
                      发射日 {formatIsoDate(j2000DaysToDate(launchDays))}
                    </span>
                    <span
                      className={
                        Math.abs(
                          launchGeom.phaseAngleDeg - marsKeys.hohmannPhaseDeg
                        ) <= 10
                          ? "text-[#E6A85C]"
                          : "text-[#E04A2F]"
                      }
                    >
                      相位角 {launchGeom.phaseAngleDeg.toFixed(1)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="调节火星探测器发射日期"
                    min={Math.round(HOHMANN_MIN_DAYS)}
                    max={Math.round(HOHMANN_MAX_DAYS)}
                    step={0.5}
                    value={launchDays}
                    onChange={(e) => {
                      setLaunchDays(Number(e.target.value));
                      setTransferSim(null);
                      setTransferPlaying(false);
                    }}
                    className="atlas-slider mt-3"
                  />
                </div>

                <div>
                  <div className="font-telemetry flex items-center justify-between text-[13px]">
                    <span className="text-[#B8B3A9]">逃逸速度增量 Δv</span>
                    <span className="text-[#F4F0E8]">
                      {deltaV.toFixed(2)} km/s（推荐 ~
                      {marsKeys.hohmannDeltaV.toFixed(2)}）
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="调节地火转移速度增量"
                    min={2.4}
                    max={3.7}
                    step={0.02}
                    value={deltaV}
                    onChange={(e) => {
                      setDeltaV(Number(e.target.value));
                      setTransferSim(null);
                      setTransferPlaying(false);
                    }}
                    className="atlas-slider mt-3"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-5 pt-1">
                  <button
                    type="button"
                    data-testid="hohmann-launch-btn"
                    onClick={handleIgniteTransfer}
                    className="btn-tactile inline-flex min-h-12 items-center justify-center gap-2 bg-[#B8321A] px-6 text-sm font-medium text-[#FAF7F0] hover:bg-[#CC3A20]"
                  >
                    <Rocket className="size-4" aria-hidden="true" />
                    <span>
                      {transferPlaying ? "重燃转移轨" : "点火发射转移轨"}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="hohmann-golden-window-btn"
                    onClick={() => {
                      observatoryAudio.playDetent(680, 0.03);
                      setLaunchDays(marsKeys.hohmannWindowDays);
                      setDeltaV(marsKeys.hohmannDeltaV);
                      setTransferSim(null);
                      setTransferPlaying(false);
                    }}
                    className="btn-tactile font-telemetry text-[13px] text-[#E6A85C] hover:text-[#F4F0E8]"
                  >
                    对齐 2026 黄金窗口 ↗
                  </button>
                </div>

                {transferSim && transferPlaying ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="border border-[#E6A85C]/34 bg-[#0B0D12]/92 px-4 py-3 text-xs leading-relaxed text-[#F4F0E8] backdrop-blur-sm"
                  >
                    <div className="font-telemetry flex items-center justify-between text-xs">
                      <span className="font-medium text-[#E6A85C]">
                        转移轨巡航中…
                      </span>
                      <span className="text-[#A39E95]">
                        第 {Math.round(curTransferSample?.day ?? 0)} 天
                      </span>
                    </div>
                    <div className="font-telemetry mt-1.5 text-xs text-[#A39E95]">
                      日心距{" "}
                      {Math.hypot(
                        curTransferSample?.x ?? 1,
                        curTransferSample?.y ?? 0
                      ).toFixed(2)}{" "}
                      AU · 距火星{" "}
                      {(curTransferSample?.distToMarsAU ?? 1).toFixed(2)} AU
                    </div>
                  </div>
                ) : transferSim ? (
                  <div
                    data-testid="hohmann-verdict"
                    className={`border px-4 py-3 text-[13px] leading-relaxed backdrop-blur-sm ${
                      transferSim.outcome === "capture"
                        ? "border-[#E6A85C]/42 bg-[#0B0D12]/92 text-[#F4F0E8]"
                        : "border-[#E04A2F]/48 bg-[#120B0A]/92 text-[#F4F0E8]"
                    }`}
                  >
                    <div className="font-telemetry flex items-center justify-between text-xs">
                      <span
                        className={
                          transferSim.outcome === "capture"
                            ? "font-semibold text-[#E6A85C]"
                            : "font-semibold text-[#E04A2F]"
                        }
                      >
                        {transferSim.outcome === "capture"
                          ? "✓ 火星引力捕获成功"
                          : transferSim.outcome === "flyby"
                            ? "△ 近距擦肩飞掠"
                            : "✕ 未能交会火星"}
                      </span>
                      <span className="text-[#A39E95]">
                        第 {Math.round(transferSim.closestDay)} 天 ·{" "}
                        {transferSim.apohelionAU.toFixed(2)} AU
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#D8D3C9]">
                      {transferSim.diagnosis}
                    </p>
                    <div className="font-telemetry mt-1.5 text-[11px] text-[#8E8981]">
                      最近距火星：
                      {Math.round(
                        transferSim.closestApproachKm / 1e4
                      ).toLocaleString("zh-CN")}{" "}
                      万 km（{(transferSim.closestApproachKm / AU_KM).toFixed(3)}{" "}
                      AU）
                    </div>
                  </div>
                ) : (
                  <p className="text-[13px] leading-relaxed text-[#9E9990]">
                    火星偏心率达 0.093，2026 远日点窗口需将相位角对准约{" "}
                    {marsKeys.hohmannPhaseDeg.toFixed(0)}°、Δv ≈{" "}
                    {marsKeys.hohmannDeltaV.toFixed(2)} km/s；亦可故意偏离角度试飞。
                  </p>
                )}
              </div>
            )}
          </div>

          {/* ZONE 3 (BOTTOM HORIZON): Spacious Flagship Mission Quick-Select Rail + Scroll Cue */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-[#F4F0E8]/9 pt-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="font-telemetry text-xs text-[#8E8981]">
                星盘焦点
              </span>
              {[
                "jwst",
                "tianwen1",
                "voyager1",
                "cassini",
                "tiangong",
                "parker",
              ].map((id) => {
                const c = SPACECRAFT.find((x) => x.id === id);
                if (!c) return null;
                const sel = c.id === activeCraft.id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      observatoryAudio.playDetent(600, 0.02);
                      if (mode !== "orrery") setMode("orrery");
                      onSelectCraft(id);
                    }}
                    className={`relative pb-0.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                      sel
                        ? "font-medium text-[#E6A85C]"
                        : "text-[#A39E95] hover:text-[#F4F0E8]"
                    }`}
                  >
                    {c.name.replace(/运载火箭|探测器|空间站|望远镜/g, "")}
                    {sel && (
                      <span
                        aria-hidden="true"
                        className="absolute right-0 bottom-0 left-0 h-px bg-[#E6A85C]"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <a
              href="#atlas-halls"
              className="font-telemetry hidden items-center gap-1.5 text-xs text-[#8E8981] hover:text-[#E6A85C] lg:inline-flex"
            >
              <span>其余展厅</span>
              <ArrowDown className="size-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      {/* =====================================================================
          BELOW-THE-FOLD 4-HALL OBSERVATORY INDEX RAIL (UNOBSTRUCTED COSMOS ABOVE!)
          ===================================================================== */}
      <div
        id="atlas-halls"
        className="relative z-10 border-t border-[#F4F0E8]/10 bg-[#090B0F]"
      >
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 divide-y divide-[#F4F0E8]/8 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <a
            href={buildPageHref("signal", {
              from: entrySource,
              target: "mars-avg",
            })}
            onClick={makeNavClick("signal", { target: "mars-avg" })}
            className="btn-tactile flex flex-col justify-between px-5 py-6 text-left hover:bg-[#F4F0E8]/[0.03] sm:px-7"
          >
            <div className="font-telemetry flex items-center justify-between text-xs text-[#E6A85C]">
              <span>信号追踪与延迟遥控</span>
              <Radio className="size-4 text-[#E04A2F]" aria-hidden="true" />
            </div>
            <div className="font-display mt-2 text-xl text-[#F4F0E8]">
              给火星发「在吗」· 开探测车
            </div>
            <div className="font-telemetry mt-1 text-xs text-[#8E8981]">
              实时波前 · 日凌阻断 · NASA 实拍地形驾驶
            </div>
          </a>

          <a
            href={buildPageHref("scale", { from: entrySource })}
            onClick={makeNavClick("scale")}
            className="btn-tactile flex flex-col justify-between px-5 py-6 text-left hover:bg-[#F4F0E8]/[0.03] sm:border-l sm:border-[#F4F0E8]/8 sm:px-7 lg:border-l-0"
          >
            <div className="font-telemetry flex items-center justify-between text-xs text-[#E6A85C]">
              <span>三维实物尺度室</span>
              <Ruler className="size-4" aria-hidden="true" />
            </div>
            <div className="font-display mt-2 text-xl text-[#F4F0E8]">
              <span className="font-telemetry">18</span> 款三维棚拍{" "}
              <span className="font-telemetry">1:1</span> 同框
            </div>
            <div className="font-telemetry mt-1 text-xs text-[#8E8981]">
              站立高 / 翼展切换 · 宇航员与 35 层大楼
            </div>
          </a>

          <a
            href={buildPageHref("catalog", { from: entrySource })}
            onClick={makeNavClick("catalog")}
            className="btn-tactile flex flex-col justify-between border-t border-[#F4F0E8]/8 px-5 py-6 text-left hover:bg-[#F4F0E8]/[0.03] sm:px-7 lg:border-t-0"
          >
            <div className="font-telemetry flex items-center justify-between text-xs text-[#E6A85C]">
              <span>暗房标本灯箱</span>
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </div>
            <div className="font-display mt-2 text-xl text-[#F4F0E8]">
              <span className="font-telemetry">18</span> 款核验航天器影像清册
            </div>
            <div className="font-telemetry mt-1 text-xs text-[#8E8981]">
              1967–2024 · CNSA / NASA / ESA / JAXA
            </div>
          </a>

          <button
            type="button"
            onClick={onOpenDossier}
            className="btn-tactile flex flex-col justify-between border-t border-[#F4F0E8]/8 px-5 py-6 text-left hover:bg-[#F4F0E8]/[0.03] sm:border-l sm:px-7 lg:border-t-0 lg:border-l-0"
          >
            <div className="font-telemetry flex items-center justify-between text-xs text-[#E6A85C]">
              <span>个人研读档案夹</span>
              <Sparkles className="size-4 text-[#E04A2F]" aria-hidden="true" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-telemetry text-2xl font-medium text-[#F4F0E8]">
                {savedCount}
              </span>
              <span className="font-display text-lg text-[#A39E95]">
                款已收藏 · 本地批注
              </span>
            </div>
            <div className="font-telemetry mt-1 text-xs text-[#8E8981]">
              实时保存于当前浏览器，不上传服务器
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}

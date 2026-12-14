import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  Compass,
  Gamepad2,
  Radio,
  RotateCcw,
  Ruler,
  Send,
} from "lucide-react";
import {
  LIGHT_TARGETS,
  SPACECRAFT,
  SPEED_OF_LIGHT_KM_S,
  type SpacecraftRecord,
  formatDistanceKm,
  formatLightTime,
} from "@/data/spacecraft";
import {
  type EntrySource,
  type PageId,
  buildPageHref,
  patchSearchParams,
} from "@/lib/navigation";
import {
  computeDsnLinkBudget,
  dateToJ2000Days,
  formatIsoDate,
  getEarthPlanetGeometry,
  getMarsKeyDates,
  j2000DaysToDate,
} from "@/lib/ephemeris";
import { observatoryAudio } from "@/lib/audioEngine";
import { getTerrainAssetUrl } from "@/lib/visualAssets";
import {
  SignalOrreryCanvas,
  type SignalVisualPhase,
} from "./SignalOrreryCanvas";
import { RoverDelayLab } from "./RoverDelayLab";

interface SignalLabPageProps {
  entrySource: EntrySource;
  onNavigate: (
    page: PageId,
    opts?: { target?: string | null; focus?: string | null }
  ) => void;
  onInspectCraft: (craft: SpacecraftRecord) => void;
  urlSyncKey: number;
}

type SignalMode = "transmit" | "rover";

const intFmt = new Intl.NumberFormat("zh-CN");
const SLIDER_MIN_DAYS = dateToJ2000Days(new Date("2025-06-01T00:00:00Z"));
const SLIDER_MAX_DAYS = dateToJ2000Days(new Date("2029-06-01T00:00:00Z"));

const QUICK_MESSAGES = ["在吗", "起沙尘暴了吗", "回头拍地球"] as const;

const TARGET_FIELD_NOTES: Record<
  string,
  { heading: string; body: string; speedKmS: number; craftIds: readonly string[] }
> = {
  "mars-avg": {
    heading: "为什么火星着陆无法由地球实时遥控？",
    body: "天问一号与毅力号穿越火星大气进入着陆（EDL）全过程仅约 7–9 分钟，而此示例单程光时就达 12 分 30.5 秒：当地球收到“开始进入大气”的无线电信号时，探测器其实早已落地。点击右下角 HiRISE 探测车视窗即可亲手体验这种光速壁垒。",
    speedKmS: 24.07,
    craftIds: ["tianwen1", "perseverance", "curiosity"],
  },
  "mars-min": {
    heading: "即便大冲近距窗口，实时对话依然不可能",
    body: "约每 26 个月地球追上火星一次（大冲近距约 5,570 万 km），发一句「在吗」并等待秒回仍需 6 分 11.6 秒。深空网会趁此窗口安排高码率科学影像下传；拖动星历时间轴可直击太阳合日时的日凌中断。",
    speedKmS: 24.07,
    craftIds: ["tianwen1", "perseverance", "curiosity"],
  },
  moon: {
    heading: "阿波罗与嫦娥通话里那段 2.56 秒真实静默",
    body: "重听阿波罗 11 号地月录音时，地面话音落下后总有一段两三秒的停顿——那是电波往返 38.44 万 km 的物理极限。点击发射以 1× 原速感受这 2.56 秒，或进入探测车遥控台按真实 2.56 秒延迟绕过静海天坑。",
    speedKmS: 1.02,
    craftIds: ["change5", "queqiao2", "apollo-lm"],
  },
  leo: {
    heading: "近地轨道：光速近似瞬时",
    body: "空间站距地表仅约 400 km，真空直连往返光时仅 2.67 毫秒；天地通话里偶尔察觉到的半秒延迟，主要来自天链中继卫星转发与编解码缓冲，而非光速本身。",
    speedKmS: 7.67,
    craftIds: ["tiangong", "shenzhou", "hubble"],
  },
  l2: {
    heading: "背对太阳的深冷前哨：10 秒应答",
    body: "韦伯望远镜驻守在距地球约 150 万 km 的日地拉格朗日 L2 点，每次发回红外深空图像，光波需在真空中飞行整整 5 秒，一问一答约 10 秒。",
    speedKmS: 29.78,
    craftIds: ["jwst"],
  },
  jupiter: {
    heading: "穿越小行星带后的长延迟",
    body: "在约 5.2 AU 的木星轨道，单程无线电耗时超过 43 分钟，一来一回接近一个半小时。所有入轨制动指令必须提前数天编写并注入星载时序队列。",
    speedKmS: 13.07,
    craftIds: ["voyager1", "cassini"],
  },
  saturn: {
    heading: "卡西尼号最后的 79 分钟回音",
    body: "2017 年 9 月 15 日卡西尼号受控坠入土星大气化为流星时，地面深空网天线在约 79 分钟后才收到它最后一段遥测信号——信号抵达地球那一刻，探测器早已不复存在。",
    speedKmS: 9.68,
    craftIds: ["cassini", "voyager1"],
  },
  voyager: {
    heading: "星际空间里跨昼夜的漫长回信",
    body: "距地球约 248 亿 km 的旅行者一号，发一条排障指令到确认它执行完毕，往返耗时将近 46 小时，X 波段路径损耗突破 300 dB。2024 年地面团队正是以每次近两天的节奏远程修复了它的内存故障。",
    speedKmS: 16.9,
    craftIds: ["voyager1", "newhorizons"],
  },
};

function readTargetFromUrl(): string {
  try {
    const val = new URLSearchParams(window.location.search).get("target");
    if (val && LIGHT_TARGETS.some((t) => t.id === val)) return val;
  } catch {
    // ignore
  }
  return "mars-avg";
}

function useLiveReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function getPlaybackPlan(targetId: string, roundTripSec: number) {
  if (targetId === "moon") {
    const halfMs = Math.round((roundTripSec / 2) * 1000);
    return {
      mode: "realtime" as const,
      outboundMs: halfMs,
      replyPauseMs: 0,
      inboundMs: halfMs,
      badge: "1× 原速实时播放",
      detail: "与真实地月往返光时 1:1 同步，点击右下角视窗可亲手延迟遥控月球车",
    };
  }
  if (roundTripSec < 0.1) {
    return {
      mode: "slowmo" as const,
      outboundMs: 420,
      replyPauseMs: 140,
      inboundMs: 420,
      badge: "慢放示意动画",
      detail: `真实往返仅 ${formatLightTime(roundTripSec, { precise: true })}，肉眼无法分辨`,
    };
  }
  const legMs = 1280;
  const travelSec = (legMs * 2) / 1000;
  const speedup = Math.max(2, Math.round(roundTripSec / travelSec));
  return {
    mode: "compressed" as const,
    outboundMs: legMs,
    replyPauseMs: 260,
    inboundMs: legMs,
    badge: `压缩演示 · 约 ${intFmt.format(speedup)}× 加速`,
    detail: "画布光波经时间压缩，真实耗时与链路衰减以实时计算读数为准",
  };
}

export function SignalLabPage({
  entrySource,
  onNavigate,
  onInspectCraft,
  urlSyncKey,
}: SignalLabPageProps) {
  const prefersReduced = useLiveReducedMotion();
  const marsKeys = useMemo(() => getMarsKeyDates(), []);

  const [mode, setMode] = useState<SignalMode>("transmit");
  const [roverInitialRegime, setRoverInitialRegime] = useState<"moon" | "mars">(
    "moon"
  );
  const [targetId, setTargetId] = useState(readTargetFromUrl);
  const [customMessage, setCustomMessage] = useState("在吗");
  const [ephemerisMode, setEphemerisMode] = useState<"canonical" | "live-date">(
    "canonical"
  );
  const [j2000Days, setJ2000Days] = useState(() =>
    readTargetFromUrl() === "mars-min"
      ? marsKeys.oppositionDays
      : marsKeys.averageDays
  );

  const [phase, setPhase] = useState<SignalVisualPhase>("idle");
  const [legProgress, setLegProgress] = useState(0);
  const [simElapsedSec, setSimElapsedSec] = useState(0);
  const [runCount, setRunCount] = useState(0);
  const [completedWithoutMotion, setCompletedWithoutMotion] = useState(false);

  const rafRef = useRef<number>(0);

  const activeTarget =
    LIGHT_TARGETS.find((t) => t.id === targetId) ?? LIGHT_TARGETS[4];
  const isMars = activeTarget.id === "mars-avg" || activeTarget.id === "mars-min";
  const isMoon = activeTarget.id === "moon";

  const marsGeom = useMemo(
    () => getEarthPlanetGeometry("mars", j2000Days),
    [j2000Days]
  );

  const effectiveKm =
    isMars && ephemerisMode === "live-date"
      ? marsGeom.distanceKm
      : activeTarget.km;
  const effectiveAU =
    isMars && ephemerisMode === "live-date"
      ? `${marsGeom.distanceAU.toFixed(3)} AU`
      : activeTarget.au;
  const solarConjunction =
    isMars && ephemerisMode === "live-date" && marsGeom.solarConjunction;

  const oneWaySec = effectiveKm / SPEED_OF_LIGHT_KM_S;
  const roundTripSec = oneWaySec * 2;
  const playback = getPlaybackPlan(activeTarget.id, roundTripSec);
  const fieldNote =
    TARGET_FIELD_NOTES[activeTarget.id] ?? TARGET_FIELD_NOTES["mars-avg"];
  const liveFieldHeading = solarConjunction
    ? "太阳合日日凌：为何每隔 26 个月火星都会“失联”两周？"
    : fieldNote.heading;
  const liveFieldBody = solarConjunction
    ? `当前日期（${formatIsoDate(j2000DaysToDate(j2000Days))}）火星运行至太阳背面，日距角仅 ${marsGeom.solarElongationDeg.toFixed(1)}°，地火相距 ${(effectiveKm / 1e8).toFixed(2)} 亿 km（单程光时 ${formatLightTime(oneWaySec, { precise: true })}）。太阳日冕灼热的电离等离子体会淹没深空 X 波段载波，地面测控团队只能提前暂停高风险指令上注，静候火星转出日凌区。`
    : isMars && ephemerisMode === "live-date"
      ? `天问一号与毅力号穿越火星大气进入着陆（EDL）全过程仅约 7–9 分钟，而在 ${formatIsoDate(j2000DaysToDate(j2000Days))} 这一轨位，单程光时已达 ${formatLightTime(oneWaySec, { precise: true })}、往返等待 ${formatLightTime(roundTripSec, { precise: true })}：当地球收到“开始进入大气”的无线电信号时，探测器其实早已落地。点击右下角 HiRISE 探测车视窗即可亲手体验光速壁垒。`
      : fieldNote.body;
  const relatedCrafts = fieldNote.craftIds
    .map((id) => SPACECRAFT.find((c) => c.id === id))
    .filter((c): c is SpacecraftRecord => Boolean(c));

  const linkBudget = computeDsnLinkBudget(effectiveKm);
  const targetDriftKm = Math.round(fieldNote.speedKmS * roundTripSec);

  const resetSignalRun = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    observatoryAudio.stopAmbientSilence();
    setPhase("idle");
    setLegProgress(0);
    setSimElapsedSec(0);
    setCompletedWithoutMotion(false);
  }, []);

  const prevSyncKeyRef = useRef(urlSyncKey);
  useEffect(() => {
    if (prevSyncKeyRef.current !== urlSyncKey) {
      prevSyncKeyRef.current = urlSyncKey;
      const fromUrl = readTargetFromUrl();
      cancelAnimationFrame(rafRef.current);
      queueMicrotask(() => {
        setTargetId(fromUrl);
        setEphemerisMode("canonical");
        if (fromUrl === "mars-min") setJ2000Days(marsKeys.oppositionDays);
        else if (fromUrl === "mars-avg") setJ2000Days(marsKeys.averageDays);
        setPhase("idle");
        setLegProgress(0);
        setSimElapsedSec(0);
        setCompletedWithoutMotion(false);
      });
    }
  }, [urlSyncKey, marsKeys]);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      observatoryAudio.stopAmbientSilence();
    };
  }, []);

  const handleSelectTarget = useCallback(
    (nextId: string) => {
      resetSignalRun();
      observatoryAudio.playDetent(560, 0.025);
      const nextTarget =
        LIGHT_TARGETS.find((t) => t.id === nextId) ?? LIGHT_TARGETS[4];
      setTargetId(nextTarget.id);
      setEphemerisMode("canonical");
      if (nextTarget.id === "mars-min") setJ2000Days(marsKeys.oppositionDays);
      else if (nextTarget.id === "mars-avg") setJ2000Days(marsKeys.averageDays);
      patchSearchParams({ target: nextTarget.id });
    },
    [resetSignalRun, marsKeys]
  );

  const applyEphemerisDate = (days: number, modeKind: "canonical" | "live-date") => {
    resetSignalRun();
    observatoryAudio.playDetent(520, 0.025);
    if (!isMars) {
      setTargetId("mars-avg");
      patchSearchParams({ target: "mars-avg" });
    }
    setJ2000Days(days);
    setEphemerisMode(modeKind);
  };

  const launchRoundTrip = () => {
    cancelAnimationFrame(rafRef.current);
    setRunCount((c) => c + 1);

    const isReducedNow =
      prefersReduced ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (solarConjunction) {
      observatoryAudio.playCarrierTx();
      if (isReducedNow) {
        setCompletedWithoutMotion(true);
        setPhase("blackout");
        setLegProgress(0.5);
        observatoryAudio.playBlackout();
        return;
      }
      setCompletedWithoutMotion(false);
      setPhase("outbound");
      setLegProgress(0);
      const start = performance.now();
      const hitMs = 760;
      const tickBlackout = (now: number) => {
        const t = Math.min(1, (now - start) / hitMs);
        setLegProgress(t * 0.5);
        setSimElapsedSec(oneWaySec * t * 0.5);
        if (t < 1) {
          rafRef.current = requestAnimationFrame(tickBlackout);
        } else {
          setPhase("blackout");
          observatoryAudio.playBlackout();
        }
      };
      rafRef.current = requestAnimationFrame(tickBlackout);
      return;
    }

    if (isReducedNow) {
      observatoryAudio.playReplyRx();
      setCompletedWithoutMotion(true);
      setPhase("completed");
      setLegProgress(1);
      setSimElapsedSec(roundTripSec);
      return;
    }

    observatoryAudio.playCarrierTx();
    if (isMoon) {
      observatoryAudio.startRadioSilence(roundTripSec);
    }

    setCompletedWithoutMotion(false);
    setPhase("outbound");
    setLegProgress(0);
    setSimElapsedSec(0);

    const { outboundMs, replyPauseMs, inboundMs } = playback;
    const replyEnd = outboundMs + replyPauseMs;
    const totalMs = replyEnd + inboundMs;
    const start = performance.now();
    let currentPhase: SignalVisualPhase = "outbound";

    const tick = (now: number) => {
      const elapsedMs = now - start;
      if (elapsedMs < outboundMs) {
        const t = Math.min(1, elapsedMs / outboundMs);
        setLegProgress(t);
        setSimElapsedSec(oneWaySec * t);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      if (elapsedMs < replyEnd) {
        if (currentPhase !== "replying") {
          currentPhase = "replying";
          setPhase("replying");
          setLegProgress(1);
          setSimElapsedSec(oneWaySec);
          observatoryAudio.playTargetBounce();
        }
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      if (elapsedMs < totalMs) {
        if (currentPhase !== "inbound") {
          if (currentPhase === "outbound") observatoryAudio.playTargetBounce();
          currentPhase = "inbound";
          setPhase("inbound");
        }
        const t = Math.min(1, (elapsedMs - replyEnd) / inboundMs);
        setLegProgress(t);
        setSimElapsedSec(oneWaySec + oneWaySec * t);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      setPhase("completed");
      setLegProgress(1);
      setSimElapsedSec(roundTripSec);
      observatoryAudio.playReplyRx();
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const isRunning =
    phase === "outbound" || phase === "replying" || phase === "inbound";
  const displayMessage = customMessage.trim() || "在吗";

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

  return (
    <section
      id="signal"
      data-testid="signal-lab"
      className="relative flex flex-1 flex-col bg-[#08090C]"
    >
      {/* Whisper-quiet Sub-Mode Strip when in Rover Mode (in Transmit mode, integrated seamlessly into hero!) */}
      {mode === "rover" ? (
        <>
          <div className="border-b border-[#F4F0E8]/9 bg-[#08090C]">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-7 lg:px-12">
              <div
                role="tablist"
                aria-label="光速实验子模式"
                className="flex items-center gap-6"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={false}
                  data-testid="signal-mode-transmit"
                  onClick={() => {
                    observatoryAudio.playDetent(600, 0.025);
                    setMode("transmit");
                  }}
                  className="btn-tactile inline-flex items-center gap-1.5 text-xs text-[#A39E95] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                >
                  <Radio className="size-3.5" aria-hidden="true" />
                  <span>← 返回光速信号发信台</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={true}
                  data-testid="signal-mode-rover"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E6A85C]"
                >
                  <Gamepad2 className="size-3.5" aria-hidden="true" />
                  <span>亲手延迟遥控探测车</span>
                </button>
              </div>
              <span className="font-telemetry hidden text-[11px] text-[#8E8981] sm:inline">
                c = 299,792.458&nbsp;km/s · REAL SATELLITE TERRAIN
              </span>
            </div>
          </div>
          <RoverDelayLab initialRegime={roverInitialRegime} />
        </>
      ) : (
        <>
          {/* =================================================================
              FULL-BLEED HASSELBLAD FILM DARKROOM HERO (COMP B FAITHFUL STAGE!)
              ================================================================= */}
          <div className="relative overflow-hidden bg-[#08090C] lg:min-h-[min(740px,calc(100dvh-56px))]">
            {/* Desktop Full-Bleed Photorealistic Solar System Canvas */}
            <div className="hidden lg:block lg:absolute lg:inset-0">
              <SignalOrreryCanvas
                targetId={activeTarget.id}
                j2000Days={j2000Days}
                phase={phase}
                legProgress={legProgress}
                solarConjunction={solarConjunction}
                customMessage={displayMessage}
                prefersReduced={prefersReduced}
                focalBiasX={0.67}
                onSelectTarget={handleSelectTarget}
                className="size-full"
              />
              {/* Soft left darkroom feather vignette so floating borderless typography stays razor crisp */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-[44%] bg-gradient-to-r from-[#08090C] via-[#08090C]/82 to-transparent"
              />
            </div>

            {/* Foreground Layout Container */}
            <div className="relative z-10 mx-auto flex max-w-[1440px] flex-col justify-between px-4 pt-3 pb-5 sm:px-7 sm:pt-5 lg:min-h-[min(740px,calc(100dvh-56px))] lg:px-12 lg:py-10">
              {/* Top Whisper Mode Toggle (Desktop & Mobile) */}
              <div
                role="tablist"
                aria-label="光速实验子模式"
                className="flex items-center gap-5 text-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={true}
                  data-testid="signal-mode-transmit"
                  onClick={() => setMode("transmit")}
                  className="inline-flex items-center gap-1.5 font-medium text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                >
                  <span
                    aria-hidden="true"
                    className="size-1.5 rounded-full bg-[#E6A85C]"
                  />
                  <span>光速通信台</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={false}
                  data-testid="signal-mode-rover"
                  onClick={() => {
                    observatoryAudio.playDetent(660, 0.025);
                    setRoverInitialRegime(isMoon ? "moon" : "mars");
                    setMode("rover");
                  }}
                  className="btn-tactile inline-flex items-center gap-1.5 text-[#A39E95] hover:text-[#E6A85C] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                >
                  <Gamepad2 className="size-3.5" aria-hidden="true" />
                  <span>亲手延迟遥控探测车</span>
                </button>
              </div>

              {/* LEFT BORDERLESS MONUMENTAL TYPOGRAPHIC ANCHOR (FULL-WIDTH CANVAS ON TABLET!) */}
              <div className="my-auto w-full py-3 sm:py-5 lg:max-w-[490px] lg:py-8">
                <h1 className="font-display text-3xl font-medium tracking-[0.04em] text-[#F4F0E8] sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
                  星轨手记
                </h1>
                <p
                  data-testid="signal-question"
                  className="mt-2 max-w-[490px] text-xs leading-relaxed text-[#D8D3C9] sm:mt-3 sm:text-[15px]"
                >
                  给
                  <span className="font-medium text-[#F4F0E8]">
                    {activeTarget.promptTarget}
                  </span>
                  发一句「{displayMessage}」，对方秒回，你要等多久？
                </p>

                {/* Luminous Champagne-Amber Tabular Readout (Borderless!) */}
                <div
                  data-testid="signal-readout-box"
                  className="mt-3 flex items-baseline gap-2.5 sm:mt-5 sm:gap-4"
                >
                  <div className="min-w-0">
                    <div
                      data-testid="signal-roundtrip-value"
                      className="font-telemetry inline-block text-[14px] font-medium tracking-[-0.03em] whitespace-nowrap text-[#E6A85C] min-[370px]:text-base sm:text-xl lg:text-[23px] sm:tracking-[-0.02em]"
                    >
                      {formatLightTime(roundTripSec, {
                        precise: roundTripSec < 3600,
                      })}
                    </div>
                    <div className="font-telemetry mt-0.5 text-[10.5px] whitespace-nowrap text-[#8E8981] sm:text-[11px]">
                      往返等待 · {formatDistanceKm(effectiveKm)}
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className="font-telemetry text-base text-[#F4F0E8]/22"
                  >
                    ·
                  </span>

                  <div className="min-w-0">
                    <div
                      data-testid="signal-oneway-value"
                      className="font-telemetry inline-block text-[14px] font-medium tracking-[-0.03em] whitespace-nowrap text-[#F4F0E8] min-[370px]:text-base sm:text-xl lg:text-[23px] sm:tracking-[-0.02em]"
                    >
                      {formatLightTime(oneWaySec, {
                        precise: oneWaySec < 3600,
                      })}
                    </div>
                    <div className="font-telemetry mt-0.5 text-[10.5px] whitespace-nowrap text-[#8E8981] sm:text-[11px]">
                      单程光时 · {effectiveAU}
                    </div>
                  </div>
                </div>

                {/* Mobile/Tablet Photorealistic Orrery Window (compact on 320px so Send CTA stays above the fold!) */}
                <div className="mt-3 lg:hidden">
                  <SignalOrreryCanvas
                    targetId={activeTarget.id}
                    j2000Days={j2000Days}
                    phase={phase}
                    legProgress={legProgress}
                    solarConjunction={solarConjunction}
                    customMessage={displayMessage}
                    prefersReduced={prefersReduced}
                    focalBiasX={0.5}
                    onSelectTarget={handleSelectTarget}
                    className="h-[138px] w-full sm:h-[235px]"
                  />
                </div>

                {/* Underline-Only Custom Message Input (Exact Comp B Style — Zero Heavy Box!) */}
                <div className="mt-3 max-w-[490px] sm:mt-6">
                  <label htmlFor="signal-message-input" className="sr-only">
                    输入发往深空的自定义消息
                  </label>
                  <div className="flex items-end gap-3 border-b border-[#F4F0E8]/28 pb-1.5 transition-colors focus-within:border-[#E6A85C]">
                    <input
                      id="signal-message-input"
                      data-testid="signal-message-input"
                      type="text"
                      name="signal_message"
                      autoComplete="off"
                      maxLength={24}
                      value={customMessage}
                      onChange={(e) => setCustomMessage(e.target.value)}
                      placeholder="写一句想发往深空的话…"
                      className="min-w-0 flex-1 bg-transparent text-sm text-[#F4F0E8] placeholder:text-[#8E8981] focus:outline-none sm:text-base"
                    />
                    <div className="hidden items-center gap-2.5 sm:flex">
                      {QUICK_MESSAGES.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setCustomMessage(m);
                            observatoryAudio.playDetent(640, 0.02);
                          }}
                          className={`text-[11px] transition-colors focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                            customMessage === m
                              ? "text-[#E6A85C]"
                              : "text-[#8E8981] hover:text-[#F4F0E8]"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* SINGLE CRISP 625nm VERMILION CTA + QUIET MOON 1x CONTRAST LINK */}
                <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mt-5">
                  <button
                    type="button"
                    data-testid="signal-send-btn"
                    onClick={launchRoundTrip}
                    className="btn-tactile inline-flex min-h-11 items-center justify-center gap-2 bg-[#B8321A] px-5 py-2.5 text-sm font-medium text-[#FAF7F0] hover:bg-[#CC3A20] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C] sm:px-6"
                  >
                    {isRunning || phase === "completed" || phase === "blackout" ? (
                      <RotateCcw className="size-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Send className="size-4 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">
                      {isRunning
                        ? `重新发送「${displayMessage}」`
                        : phase === "blackout"
                          ? "再测日凌阻断"
                          : phase === "completed"
                            ? `再给${activeTarget.promptTarget}发一次`
                            : `向${activeTarget.promptTarget}发出「${displayMessage}」`}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="signal-quick-contrast-btn"
                    onClick={() =>
                      handleSelectTarget(isMoon ? "mars-avg" : "moon")
                    }
                    className="btn-tactile inline-flex min-h-9 items-center gap-1.5 text-xs text-[#A39E95] hover:text-[#E6A85C] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E6A85C]"
                  >
                    <ArrowLeftRight className="size-3.5 text-[#E6A85C]" aria-hidden="true" />
                    <span>
                      {isMoon ? "切回火星（25 min）" : "对比月球 1× 原速 (2.56 s)"}
                    </span>
                  </button>
                </div>

                {/* Live Transmission Status Whisper */}
                <div className="font-telemetry mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  <span
                    data-testid="signal-playback-badge"
                    className="text-[#8E8981]"
                  >
                    {prefersReduced ? "减弱动态 · 直接出结果" : playback.badge}
                  </span>
                  <span
                    aria-hidden="true"
                    className="hidden text-[#F4F0E8]/20 sm:inline"
                  >
                    /
                  </span>
                  <span
                    data-testid="signal-status"
                    aria-live="polite"
                    className={
                      phase === "blackout" ? "text-[#F06244]" : "text-[#E6A85C]"
                    }
                  >
                    {phase === "idle" &&
                      (solarConjunction
                        ? "⚠ 合日窗口：太阳阻断直连"
                        : "待命 · 拖动星图或点击行星可切换目标")}
                    {phase === "outbound" &&
                      `↑ 发出「${displayMessage}」… ${formatLightTime(simElapsedSec, { precise: simElapsedSec < 3600 })}`}
                    {phase === "replying" && "⇄ 对方收到并秒回「在！」"}
                    {phase === "inbound" &&
                      `↓ 秒回返航… ${formatLightTime(simElapsedSec, { precise: simElapsedSec < 3600 })}`}
                    {phase === "completed" &&
                      `✓ 收到秒回 · 真实等待 ${formatLightTime(roundTripSec, { precise: roundTripSec < 3600 })}`}
                    {phase === "blackout" &&
                      "✕ 日凌中断 · 太阳日冕强射电淹没信号"}
                  </span>
                </div>

                {solarConjunction && (
                  <div className="mt-3 flex items-start gap-2 border border-[#E04A2F]/45 bg-[#E04A2F]/[0.08] px-3 py-2 text-xs text-[#F4F0E8]">
                    <AlertTriangle
                      className="mt-0.5 size-3.5 shrink-0 text-[#E04A2F]"
                      aria-hidden="true"
                    />
                    <span>
                      太阳正位于地火连线之间（日距角仅{" "}
                      {marsGeom.solarElongationDeg.toFixed(1)}°），日冕等离子体将淹没信号。请拖动下方星历时间轴离开合日窗口。
                    </span>
                  </div>
                )}

                {completedWithoutMotion && (
                  <p className="mt-2 text-[11px] text-[#A39E95]">
                    已按系统减弱动态偏好直接给出第 {runCount} 次计算结果：往返共需{" "}
                    {formatLightTime(roundTripSec, { precise: roundTripSec < 3600 })}。
                  </p>
                )}
              </div>

              {/* Subtle Bottom Hero Telemetry Anchor */}
              <div className="font-telemetry hidden items-center gap-6 text-[11px] text-[#8E8981] lg:flex">
                <span>
                  X-BAND 8.4 GHz · −{linkBudget.fsplDb.toFixed(1)} dB ·{" "}
                  {linkBudget.dsnRxDbm.toFixed(1)} dBm
                </span>
                <span>
                  往返期间目标公转位移约 {intFmt.format(targetDriftKm)}&nbsp;km
                </span>
              </div>
            </div>

            {/* =================================================================
                COMP B BOTTOM-RIGHT LEICA VIEWFINDER INSET (REAL NASA HIRISE + 3D ROVER!)
                ================================================================= */}
            <button
              type="button"
              onClick={() => {
                observatoryAudio.playDetent(660, 0.03);
                setRoverInitialRegime(isMoon ? "moon" : "mars");
                setMode("rover");
              }}
              aria-label="进入真实卫星影像探测车延迟遥控实验台"
              className="leica-brackets group hidden text-left lg:absolute lg:right-10 lg:bottom-8 lg:z-20 lg:block lg:w-[272px] xl:w-[304px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E6A85C]"
            >
              <div
                aria-hidden="true"
                className="leica-brackets-inner pointer-events-none absolute inset-0 z-20"
              />
              <div className="relative bg-[#0E0D0B] p-1.5">
                <div className="relative aspect-[16/10] w-full overflow-hidden">
                  <img
                    src={getTerrainAssetUrl("mars-hirise")}
                    alt="NASA HiRISE 火星维多利亚陨石坑俯拍卫星影像"
                    width={1120}
                    height={760}
                    className="size-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.04]"
                  />
                  {/* Real Blender Cycles Top-Down NASA Perseverance Rover sitting on the sunlit crater wall */}
                  <img
                    src={getTerrainAssetUrl("rover-top")}
                    alt=""
                    width={256}
                    height={256}
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[38%] left-[65%] size-9 -rotate-35 object-contain transition-transform duration-300 group-hover:translate-x-1"
                  />
                  {/* Center hairline optical reticle */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-1/2 h-4 w-px -translate-x-1/2 -translate-y-1/2 bg-[#F4F0E8]/45"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-1/2 h-px w-4 -translate-x-1/2 -translate-y-1/2 bg-[#F4F0E8]/45"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08090C]/85 via-transparent to-transparent"
                  />
                  <div className="font-telemetry absolute right-2 bottom-1.5 left-2 flex items-center justify-between text-[9.5px] tracking-wider text-[#F4F0E8]/85">
                    <span>HIRISE VICTORIA</span>
                    <span className="text-[#E6A85C]">亲手遥控 ↗</span>
                  </div>
                </div>
              </div>
            </button>
          </div>

          {/* =================================================================
              WHISPER-QUIET CELESTIAL TARGETS + J2000 EPHEMERIS SCRUBBER BAND
              ================================================================= */}
          <div className="border-t border-[#F4F0E8]/9 bg-[#090B0F]">
            <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-7 lg:px-12">
              {/* 8 Celestial Targets Horizontal Index */}
              <div
                role="group"
                aria-label="选择 8 个太阳系通信目标天体"
                className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-b border-[#F4F0E8]/9 pb-5"
              >
                {LIGHT_TARGETS.map((t) => {
                  const active = t.id === activeTarget.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`target-btn-${t.id}`}
                      aria-pressed={active}
                      onClick={() => handleSelectTarget(t.id)}
                      className={`btn-tactile relative pb-1.5 text-left focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                        active
                          ? "text-[#F4F0E8]"
                          : "text-[#8E8981] hover:text-[#F4F0E8]"
                      }`}
                    >
                      <span className="block text-xs font-medium">
                        {t.shortName}
                      </span>
                      <span className="font-telemetry block text-[10px] text-[#8E8981]">
                        {t.au}
                      </span>
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[#E6A85C]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Real J2000 2025–2029 Ephemeris Scrubber + Astronomical Windows */}
              <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7">
                  <div className="font-telemetry flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#E6A85C]">
                      地火公转星历时间轴 ·{" "}
                      <span className="text-[#F4F0E8]">
                        {formatIsoDate(j2000DaysToDate(j2000Days))}
                      </span>
                    </span>
                    <span className="text-[11px] text-[#A39E95]">
                      地火实时距 {(marsGeom.distanceKm / 1e8).toFixed(2)} 亿 km ·
                      相位角 {marsGeom.phaseAngleDeg.toFixed(1)}°
                    </span>
                  </div>
                  <div className="mt-3">
                    <label htmlFor="signal-date-slider" className="sr-only">
                      拖动日期观察地火轨道距离与日凌变化
                    </label>
                    <input
                      id="signal-date-slider"
                      data-testid="signal-date-slider"
                      type="range"
                      min={Math.round(SLIDER_MIN_DAYS)}
                      max={Math.round(SLIDER_MAX_DAYS)}
                      step={2}
                      value={Math.round(j2000Days)}
                      onChange={(e) =>
                        applyEphemerisDate(Number(e.target.value), "live-date")
                      }
                      className="atlas-slider"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 lg:col-span-5 lg:justify-end">
                  {(() => {
                    const todayDays = dateToJ2000Days(new Date());
                    const isOppActive =
                      ephemerisMode === "live-date" &&
                      Math.abs(j2000Days - marsKeys.oppositionDays) <= 3;
                    const isAvgActive =
                      ephemerisMode === "canonical" &&
                      activeTarget.id === "mars-avg";
                    const isTodayActive =
                      ephemerisMode === "live-date" &&
                      !solarConjunction &&
                      !isOppActive &&
                      Math.abs(j2000Days - todayDays) <= 3;
                    return (
                      <>
                        <button
                          type="button"
                          aria-pressed={isOppActive}
                          onClick={() =>
                            applyEphemerisDate(
                              marsKeys.oppositionDays,
                              "live-date"
                            )
                          }
                          className={`btn-tactile font-telemetry border px-2.5 py-1.5 text-[11px] ${
                            isOppActive
                              ? "border-[#E6A85C]/65 bg-[#E6A85C]/12 text-[#E6A85C]"
                              : "border-[#F4F0E8]/14 text-[#A39E95] hover:border-[#E6A85C]/60 hover:text-[#F4F0E8]"
                          }`}
                        >
                          火星大冲近距
                        </button>
                        <button
                          type="button"
                          aria-pressed={isAvgActive}
                          onClick={() => handleSelectTarget("mars-avg")}
                          className={`btn-tactile font-telemetry border px-2.5 py-1.5 text-[11px] ${
                            isAvgActive
                              ? "border-[#E6A85C]/65 bg-[#E6A85C]/12 text-[#E6A85C]"
                              : "border-[#F4F0E8]/14 text-[#A39E95] hover:border-[#E6A85C]/60 hover:text-[#F4F0E8]"
                          }`}
                        >
                          示例均距 2.25亿km
                        </button>
                        <button
                          type="button"
                          data-testid="signal-conjunction-btn"
                          aria-pressed={solarConjunction}
                          onClick={() =>
                            applyEphemerisDate(
                              marsKeys.conjunctionDays,
                              "live-date"
                            )
                          }
                          className={`btn-tactile font-telemetry border px-2.5 py-1.5 text-[11px] ${
                            solarConjunction
                              ? "border-[#E04A2F] bg-[#C93B22]/20 text-[#F4F0E8]"
                              : "border-[#F4F0E8]/14 text-[#A39E95] hover:border-[#E04A2F]/70 hover:text-[#F4F0E8]"
                          }`}
                        >
                          太阳合日日凌
                        </button>
                        <button
                          type="button"
                          aria-pressed={isTodayActive}
                          onClick={() =>
                            applyEphemerisDate(todayDays, "live-date")
                          }
                          className={`btn-tactile font-telemetry border px-2.5 py-1.5 text-[11px] ${
                            isTodayActive
                              ? "border-[#E6A85C]/65 bg-[#E6A85C]/12 text-[#E6A85C]"
                              : "border-[#F4F0E8]/14 text-[#A39E95] hover:border-[#E6A85C]/60 hover:text-[#F4F0E8]"
                          }`}
                        >
                          今日星历
                        </button>
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>

          {/* =================================================================
              BELOW-THE-FOLD EDITORIAL FIELD NOTE + RELATED MISSIONS (BORDERLESS)
              ================================================================= */}
          <div className="border-t border-[#F4F0E8]/8 bg-[#08090C]">
            <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-7 lg:px-12">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <h2 className="font-display text-2xl font-medium text-[#F4F0E8]">
                    {liveFieldHeading}
                  </h2>
                  <p className="mt-2.5 max-w-[64ch] text-sm leading-relaxed text-[#A39E95]">
                    {liveFieldBody}
                  </p>
                  <div className="font-telemetry mt-4 flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-[#8E8981]">
                    <span>
                      X波段损耗：
                      <strong className="font-normal text-[#F4F0E8]">
                        −{linkBudget.fsplDb.toFixed(1)} dB
                      </strong>
                    </span>
                    <span>
                      70m 深空网接收电平：
                      <strong className="font-normal text-[#F4F0E8]">
                        {linkBudget.dsnRxDbm.toFixed(1)} dBm
                      </strong>
                    </span>
                    <span>
                      往返公转位移：
                      <strong className="font-normal text-[#E6A85C]">
                        约 {intFmt.format(targetDriftKm)}&nbsp;km
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-4 border-t border-[#F4F0E8]/9 pt-5 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
                  <div>
                    <div className="font-telemetry text-[11px] tracking-[0.1em] text-[#8E8981]">
                      该天区代表航天器
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {relatedCrafts.map((craft) => (
                        <button
                          key={craft.id}
                          type="button"
                          onClick={() => onInspectCraft(craft)}
                          className="btn-tactile inline-flex items-center gap-1.5 border border-[#F4F0E8]/14 px-3 py-1.5 text-xs text-[#F4F0E8] hover:border-[#E6A85C]/65 hover:text-[#E6A85C]"
                        >
                          <span>{craft.name}</span>
                          <ArrowUpRight className="size-3" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-5 pt-2 text-xs">
                    <a
                      href={buildPageHref("atlas", { from: entrySource })}
                      onClick={makeNavClick("atlas")}
                      className="inline-flex items-center gap-1.5 text-[#E6A85C] hover:text-[#F4F0E8]"
                    >
                      <Compass className="size-3.5" aria-hidden="true" />
                      <span>前往轨道演进与霍曼发射窗</span>
                    </a>
                    <a
                      href={buildPageHref("scale", { from: entrySource })}
                      onClick={makeNavClick("scale")}
                      className="inline-flex items-center gap-1.5 text-[#A39E95] hover:text-[#F4F0E8]"
                    >
                      <Ruler className="size-3.5" aria-hidden="true" />
                      <span>三维实物尺度对照室</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

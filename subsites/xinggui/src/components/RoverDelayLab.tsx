import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Crosshair,
  Eye,
  EyeOff,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { observatoryAudio } from "@/lib/audioEngine";
import { getTerrainAssetUrl, loadCanvasImage } from "@/lib/visualAssets";

type RoverRegime = "earth" | "moon" | "mars";
type DriveCmd = "forward" | "back" | "left" | "right" | "stop";
type MarsStep =
  | { id: number; kind: "fwd1" }
  | { id: number; kind: "fwd2" }
  | { id: number; kind: "left35" }
  | { id: number; kind: "right35" }
  | { id: number; kind: "sample" }
  | { id: number; kind: "waypoint"; x: number; y: number; label: string };

interface Obstacle {
  x: number;
  y: number;
  r: number;
  name: string;
}

interface Beacon {
  id: string;
  x: number;
  y: number;
  label: string;
  collected: boolean;
}

interface RoverPose {
  x: number;
  y: number;
  headingRad: number; // 0 = right (+X), -PI/2 = up (-Y)
  speed: number;
  angularVel: number;
  crashed: boolean;
}

interface PendingUplink {
  id: number;
  cmd: DriveCmd;
  sentAt: number;
  arriveAt: number;
  label: string;
}

interface TelemetryFrame {
  arriveAt: number;
  pose: RoverPose;
  collectedIds: string[];
}

interface MarsExecState {
  phase: "idle" | "uplinking" | "executing";
  queue: MarsStep[];
  uplinkStartMs: number;
  uplinkDurationMs: number;
  stepIndex: number;
  stepPhase: "turn" | "move" | "sample";
  stepStartMs: number;
  stepDurationMs: number;
  fromX: number;
  fromY: number;
  fromHeading: number;
  targetX: number;
  targetY: number;
  targetHeading: number;
  laserPulse: number; // 0..1 visual ChemCam laser ring
}

const WORLD_W = 560;
const WORLD_H = 380;

// Hazards calibrated directly to the REAL NASA HiRISE / LRO / Landsat photographed features!
const REGIME_CONFIG: Record<
  RoverRegime,
  {
    terrainAsset: "earth-barringer" | "moon-lro" | "mars-hirise";
    camTag: string;
    coords: string;
    obstacles: readonly Obstacle[];
    beacons: readonly Omit<Beacon, "collected">[];
    startPose: RoverPose;
  }
> = {
  moon: {
    terrainAsset: "moon-lro",
    camTag: "LRO NAC · MARE TRANQUILLITATIS",
    coords: "8°20'N 33°13'E",
    obstacles: [
      { x: 282, y: 190, r: 52, name: "静海熔岩天坑" },
      { x: 400, y: 314, r: 24, name: "东侧撞击坑" },
      { x: 164, y: 102, r: 22, name: "北坡碎石坑" },
    ],
    beacons: [
      { id: "b1", x: 268, y: 86, label: "S-01 月海玄武岩" },
      { id: "b2", x: 446, y: 184, label: "S-02 钛铁矿样" },
      { id: "b3", x: 252, y: 316, label: "S-03 撞击玻璃珠" },
    ],
    startPose: {
      x: 84,
      y: 215,
      headingRad: -0.35,
      speed: 0,
      angularVel: 0,
      crashed: false,
    },
  },
  mars: {
    terrainAsset: "mars-hirise",
    camTag: "MRO HIRISE · VICTORIA CRATER",
    coords: "2°03'S 5°30'W",
    obstacles: [
      { x: 292, y: 194, r: 60, name: "中央沙丘软陷区" },
      { x: 146, y: 78, r: 27, name: "西北峭壁阴影" },
      { x: 146, y: 298, r: 27, name: "西南岬角陡坡" },
    ],
    beacons: [
      { id: "b1", x: 292, y: 78, label: "S-01 绿岬岩层" },
      { id: "b2", x: 438, y: 204, label: "S-02 赤铁矿结核" },
      { id: "b3", x: 306, y: 314, label: "S-03 硫酸盐露头" },
    ],
    startPose: {
      x: 84,
      y: 204,
      headingRad: -0.42,
      speed: 0,
      angularVel: 0,
      crashed: false,
    },
  },
  earth: {
    terrainAsset: "earth-barringer",
    camTag: "LANDSAT · BARRINGER TESTBED",
    coords: "35°01'N 111°01'W",
    obstacles: [
      { x: 496, y: 244, r: 42, name: "巴林杰主陨石坑" },
      { x: 294, y: 176, r: 30, name: "暗色裂谷沟壑" },
      { x: 206, y: 292, r: 26, name: "干涸冲沟" },
    ],
    beacons: [
      { id: "b1", x: 238, y: 90, label: "S-01 石灰岩靶点" },
      { id: "b2", x: 410, y: 144, label: "S-02 喷射毯标桩" },
      { id: "b3", x: 346, y: 318, label: "S-03 硅质砂岩" },
    ],
    startPose: {
      x: 84,
      y: 205,
      headingRad: -0.22,
      speed: 0,
      angularVel: 0,
      crashed: false,
    },
  },
};

const CMD_LABELS: Record<DriveCmd, string> = {
  forward: "前进",
  back: "后退",
  left: "左转",
  right: "右转",
  stop: "紧急制动",
};

const STEP_BUTTONS: readonly {
  kind: "fwd1" | "fwd2" | "left35" | "right35" | "sample";
  label: string;
}[] = [
  { kind: "fwd1", label: "前进 60m" },
  { kind: "fwd2", label: "前进 115m" },
  { kind: "left35", label: "左转 35°" },
  { kind: "right35", label: "右转 35°" },
  { kind: "sample", label: "激光采样" },
];

function labelOfStep(step: MarsStep): string {
  switch (step.kind) {
    case "fwd1":
      return "前进 60m";
    case "fwd2":
      return "前进 115m";
    case "left35":
      return "左转 35°";
    case "right35":
      return "右转 35°";
    case "sample":
      return "激光采样";
    case "waypoint":
      return step.label;
  }
}

function normalizeAngleDiff(target: number, from: number): number {
  let diff = target - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function cloneBeacons(regime: RoverRegime): Beacon[] {
  return REGIME_CONFIG[regime].beacons.map((b) => ({ ...b, collected: false }));
}

function createStarterMarsQueue(startId: number): MarsStep[] {
  // Curated starter sequence weaving cleanly between Northwest Cliff and Central Dunes straight to S-01!
  return [
    { id: startId, kind: "fwd2" },
    { id: startId + 1, kind: "left35" },
    { id: startId + 2, kind: "fwd1" },
    { id: startId + 3, kind: "right35" },
    { id: startId + 4, kind: "fwd2" },
    { id: startId + 5, kind: "sample" },
  ];
}

function createIdleExec(): MarsExecState {
  return {
    phase: "idle",
    queue: [],
    uplinkStartMs: 0,
    uplinkDurationMs: 750,
    stepIndex: -1,
    stepPhase: "move",
    stepStartMs: 0,
    stepDurationMs: 520,
    fromX: 0,
    fromY: 0,
    fromHeading: 0,
    targetX: 0,
    targetY: 0,
    targetHeading: 0,
    laserPulse: 0,
  };
}

export function RoverDelayLab({
  initialRegime = "moon",
}: {
  initialRegime?: RoverRegime;
}) {
  const [regime, setRegime] = useState<RoverRegime>(initialRegime);
  const [showTruthGhost, setShowTruthGhost] = useState(true);
  const [collectedCount, setCollectedCount] = useState(0);
  const [collisionCount, setCollisionCount] = useState(0);
  const [sentCommands, setSentCommands] = useState(0);
  const [activeMotionLabel, setActiveMotionLabel] = useState("静止待命");
  const [pendingUplinksUI, setPendingUplinksUI] = useState<
    { id: number; label: string; pct: number }[]
  >([]);
  const [, setImgTick] = useState(0);

  const stepIdCounterRef = useRef(100);
  const [marsQueue, setMarsQueue] = useState<MarsStep[]>(() =>
    createStarterMarsQueue(1)
  );
  const [marsRunning, setMarsRunning] = useState(false);
  const [marsUplinkPct, setMarsUplinkPct] = useState(0);
  const [marsActiveIdx, setMarsActiveIdx] = useState<number>(-1);
  const [marsFailedIdx, setMarsFailedIdx] = useState<number>(-1);
  const [marsStatus, setMarsStatus] = useState(
    "已预置前往 S-01 绿岬岩层的示范航线：点击下方红色按钮「打包上注」即可看到火星车按虚线自主绕障并激光采样！"
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const truthPoseRef = useRef<RoverPose>({
    ...REGIME_CONFIG[initialRegime].startPose,
  });
  const earthPoseRef = useRef<RoverPose>({
    ...REGIME_CONFIG[initialRegime].startPose,
  });
  const truthTrackRef = useRef<{ x: number; y: number }[]>([
    {
      x: REGIME_CONFIG[initialRegime].startPose.x,
      y: REGIME_CONFIG[initialRegime].startPose.y,
    },
  ]);
  const beaconsRef = useRef<Beacon[]>(cloneBeacons(initialRegime));
  const uplinksRef = useRef<PendingUplink[]>([]);
  const downlinksRef = useRef<TelemetryFrame[]>([]);
  const nextCmdIdRef = useRef(1);

  // Refs synced cleanly for the 60fps RAF loop (NEVER re-trigger RAF cleanup on queue/running edits!)
  const marsQueueRef = useRef<MarsStep[]>(marsQueue);
  const marsExecRef = useRef<MarsExecState>(createIdleExec());
  const marsRunningRef = useRef(false);

  useEffect(() => {
    marsQueueRef.current = marsQueue;
  }, [marsQueue]);

  // Preload active NASA satellite terrain + Blender Cycles top-down rover sprite
  useEffect(() => {
    const bump = () => setImgTick((t) => t + 1);
    loadCanvasImage(
      getTerrainAssetUrl(REGIME_CONFIG[regime].terrainAsset),
      bump
    );
    loadCanvasImage(getTerrainAssetUrl("rover-top"), bump);
  }, [regime]);

  const oneWayLabel =
    regime === "earth"
      ? "0 ms"
      : regime === "moon"
        ? "1.28 s"
        : "12 min 30.5 s";

  const resetMission = useCallback(
    (nextRegime?: RoverRegime) => {
      const targetRegime = nextRegime ?? regime;
      if (nextRegime) setRegime(nextRegime);
      const sp = REGIME_CONFIG[targetRegime].startPose;
      truthPoseRef.current = { ...sp };
      earthPoseRef.current = { ...sp };
      truthTrackRef.current = [{ x: sp.x, y: sp.y }];
      beaconsRef.current = cloneBeacons(targetRegime);
      uplinksRef.current = [];
      downlinksRef.current = [];
      marsExecRef.current = createIdleExec();
      marsRunningRef.current = false;
      setPendingUplinksUI([]);
      setCollectedCount(0);
      setCollisionCount(0);
      setSentCommands(0);
      setActiveMotionLabel("静止待命");
      setMarsRunning(false);
      setMarsUplinkPct(0);
      setMarsActiveIdx(-1);
      setMarsFailedIdx(-1);
      if (targetRegime === "mars") {
        const baseId = stepIdCounterRef.current;
        stepIdCounterRef.current += 10;
        setMarsQueue(createStarterMarsQueue(baseId));
        setMarsStatus(
          "已重置至维多利亚坑西侧起点并载入 S-01 示范航线：直接点击「打包上注」，或点击左侧地图任意位置自画航线！"
        );
      }
      observatoryAudio.playDetent(480, 0.03);
    },
    [regime]
  );

  const sendDriveCommand = useCallback(
    (cmd: DriveCmd) => {
      if (regime === "mars") return;
      const now = performance.now();
      const delay = regime === "moon" ? 1280 : 0;
      setSentCommands((c) => c + 1);
      observatoryAudio.playDetent(cmd === "stop" ? 360 : 620, 0.035);

      if (delay === 0) {
        const p = truthPoseRef.current;
        p.crashed = false;
        if (cmd === "forward") {
          p.speed = 62;
          p.angularVel = 0;
        } else if (cmd === "back") {
          p.speed = -42;
          p.angularVel = 0;
        } else if (cmd === "left") {
          p.angularVel = -1.35;
          if (p.speed === 0) p.speed = 38;
        } else if (cmd === "right") {
          p.angularVel = 1.35;
          if (p.speed === 0) p.speed = 38;
        } else {
          p.speed = 0;
          p.angularVel = 0;
        }
        setActiveMotionLabel(`已执行：${CMD_LABELS[cmd]}`);
        return;
      }

      uplinksRef.current.push({
        id: nextCmdIdRef.current++,
        cmd,
        sentAt: now,
        arriveAt: now + delay,
        label: CMD_LABELS[cmd],
      });
      setActiveMotionLabel(
        `上行飞行中：${CMD_LABELS[cmd]} (+1.28 s 抵达月球)`
      );
    },
    [regime]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (regime === "mars") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") {
        e.preventDefault();
        sendDriveCommand("forward");
      } else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") {
        e.preventDefault();
        sendDriveCommand("back");
      } else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
        e.preventDefault();
        sendDriveCommand("left");
      } else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
        e.preventDefault();
        sendDriveCommand("right");
      } else if (e.key === " ") {
        e.preventDefault();
        sendDriveCommand("stop");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [regime, sendDriveCommand]);

  // Allow clicking directly on the Mars satellite terrain to append a waypoint (auto-adds laser sample if clicking near a beacon!)
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (regime !== "mars" || marsRunning || marsQueue.length >= 12) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const wx = Math.round(
      Math.max(26, Math.min(WORLD_W - 26, ((e.clientX - rect.left) / rect.width) * WORLD_W))
    );
    const wy = Math.round(
      Math.max(26, Math.min(WORLD_H - 26, ((e.clientY - rect.top) / rect.height) * WORLD_H))
    );
    observatoryAudio.playDetent(680, 0.025);

    const nearBeacon = beaconsRef.current.find(
      (b) => !b.collected && Math.hypot(wx - b.x, wy - b.y) < 38
    );
    const nextSteps: MarsStep[] = [];
    const id1 = stepIdCounterRef.current++;
    if (nearBeacon) {
      nextSteps.push({
        id: id1,
        kind: "waypoint",
        x: nearBeacon.x,
        y: nearBeacon.y,
        label: `驶向 ${nearBeacon.label.slice(0, 4)}`,
      });
      if (marsQueue.length + 2 <= 12) {
        nextSteps.push({ id: stepIdCounterRef.current++, kind: "sample" });
      }
      setMarsStatus(
        `已自动添加航点并挂载「激光采样」→ ${nearBeacon.label}。检查金色虚线绕开红圈沙丘后，点击下方「打包上注」执行！`
      );
    } else {
      nextSteps.push({
        id: id1,
        kind: "waypoint",
        x: wx,
        y: wy,
        label: `航点 (${wx}, ${wy})`,
      });
      setMarsStatus(
        `已添加地图航点 (${wx}, ${wy})。可继续点击下一个转折点或采样点，再点击「打包上注」一次性发送给火星车！`
      );
    }
    setMarsFailedIdx(-1);
    setMarsQueue((q) => [...q, ...nextSteps].slice(0, 12));
  };

  const uplinkMarsSequence = () => {
    if (marsQueue.length === 0 || marsRunningRef.current) return;
    const now = performance.now();
    // Clear previous crash flag so rover can depart cleanly from current pose
    truthPoseRef.current.crashed = false;
    earthPoseRef.current.crashed = false;
    marsRunningRef.current = true;
    setMarsRunning(true);
    setMarsUplinkPct(0);
    setMarsActiveIdx(-1);
    setMarsFailedIdx(-1);
    setSentCommands((c) => c + 1);
    observatoryAudio.playCarrierTx();
    setMarsStatus(
      `↑ 指令包正在飞往火星（压缩演示 12 分 30.5 秒单程光时，共 ${marsQueue.length} 条指令）…`
    );

    marsExecRef.current = {
      phase: "uplinking",
      queue: [...marsQueue],
      uplinkStartMs: now,
      uplinkDurationMs: 750,
      stepIndex: -1,
      stepPhase: "move",
      stepStartMs: now,
      stepDurationMs: 520,
      fromX: truthPoseRef.current.x,
      fromY: truthPoseRef.current.y,
      fromHeading: truthPoseRef.current.headingRad,
      targetX: truthPoseRef.current.x,
      targetY: truthPoseRef.current.y,
      targetHeading: truthPoseRef.current.headingRad,
      laserPulse: 0,
    };
  };

  // Master 60fps Physics + Smooth Mars Autonomous Sequencer + Real NASA Satellite Imagery Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;
    const cfg = REGIME_CONFIG[regime];

    const startMarsStep = (exec: MarsExecState, idx: number, now: number) => {
      const p = truthPoseRef.current;
      const step = exec.queue[idx];
      if (!step) {
        exec.phase = "idle";
        exec.laserPulse = 0;
        marsRunningRef.current = false;
        setMarsRunning(false);
        setMarsActiveIdx(-1);
        setMarsQueue([]);
        const total = beaconsRef.current.filter((b) => b.collected).length;
        observatoryAudio.playReplyRx();
        setMarsStatus(
          total === 3
            ? "✓ 全部 3 处维多利亚陨石坑岩芯自主采样完成！这就是真实 JPL / 天问团队绕开光速延迟的工作方式。"
            : `✓ 指令队列执行完毕（当前已采样 ${total} / 3）！现在直接点击左侧火星地图中的下一处琥珀采样点，即可继续画航线并打包上注。`
        );
        return;
      }

      exec.stepIndex = idx;
      exec.stepStartMs = now;
      exec.fromX = p.x;
      exec.fromY = p.y;
      exec.fromHeading = p.headingRad;
      exec.laserPulse = 0;
      setMarsActiveIdx(idx);
      setMarsStatus(
        `● 火星车正在自主执行第 ${idx + 1} / ${exec.queue.length} 步：${labelOfStep(step)}`
      );

      if (step.kind === "left35" || step.kind === "right35") {
        const delta =
          ((step.kind === "left35" ? -35 : 35) * Math.PI) / 180;
        exec.stepPhase = "turn";
        exec.stepDurationMs = 340;
        exec.targetHeading = p.headingRad + delta;
        exec.targetX = p.x;
        exec.targetY = p.y;
        observatoryAudio.playRoverServo();
      } else if (step.kind === "fwd1" || step.kind === "fwd2") {
        const dist = step.kind === "fwd2" ? 114 : 60;
        exec.stepPhase = "move";
        exec.stepDurationMs = step.kind === "fwd2" ? 640 : 420;
        exec.targetHeading = p.headingRad;
        exec.targetX = Math.max(
          24,
          Math.min(WORLD_W - 24, p.x + Math.cos(p.headingRad) * dist)
        );
        exec.targetY = Math.max(
          24,
          Math.min(WORLD_H - 24, p.y + Math.sin(p.headingRad) * dist)
        );
        observatoryAudio.playRoverServo();
      } else if (step.kind === "waypoint") {
        const desiredHeading = Math.atan2(step.y - p.y, step.x - p.x);
        const diff = normalizeAngleDiff(desiredHeading, p.headingRad);
        exec.targetX = step.x;
        exec.targetY = step.y;
        exec.targetHeading = p.headingRad + diff;
        if (Math.abs(diff) > 0.08) {
          exec.stepPhase = "turn";
          exec.stepDurationMs = Math.max(220, Math.abs(diff) * 260);
        } else {
          const dist = Math.hypot(step.x - p.x, step.y - p.y);
          exec.stepPhase = "move";
          exec.stepDurationMs = Math.max(320, dist * 5.2);
        }
        observatoryAudio.playRoverServo();
      } else {
        // Laser ChemCam sampling pulse!
        exec.stepPhase = "sample";
        exec.stepDurationMs = 540;
        exec.targetX = p.x;
        exec.targetY = p.y;
        exec.targetHeading = p.headingRad;
        let hitBeacon: Beacon | null = null;
        for (const b of beaconsRef.current) {
          if (!b.collected && Math.hypot(p.x - b.x, p.y - b.y) < 52) {
            b.collected = true;
            hitBeacon = b;
            observatoryAudio.playSampleCollected();
          }
        }
        const total = beaconsRef.current.filter((b) => b.collected).length;
        setCollectedCount(total);
        if (hitBeacon) {
          setMarsStatus(
            `✦ 激光光谱仪命中 ${hitBeacon.label}！已完成 ${total} / 3 处岩芯采样。`
          );
        } else {
          setMarsStatus(
            "△ 激光未命中采样点（需驶入琥珀标点 52m 范围内），执行完成后可继续调整航线。"
          );
        }
      }
    };

    const stepLoop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (regime !== "mars") {
        const remaining: PendingUplink[] = [];
        for (const up of uplinksRef.current) {
          if (now >= up.arriveAt) {
            const p = truthPoseRef.current;
            p.crashed = false;
            observatoryAudio.playRoverServo();
            if (up.cmd === "forward") {
              p.speed = 58;
              p.angularVel = 0;
            } else if (up.cmd === "back") {
              p.speed = -40;
              p.angularVel = 0;
            } else if (up.cmd === "left") {
              p.angularVel = -1.25;
              if (p.speed === 0) p.speed = 36;
            } else if (up.cmd === "right") {
              p.angularVel = 1.25;
              if (p.speed === 0) p.speed = 36;
            } else {
              p.speed = 0;
              p.angularVel = 0;
            }
          } else {
            remaining.push(up);
          }
        }
        uplinksRef.current = remaining;

        const p = truthPoseRef.current;
        if (!p.crashed && (p.speed !== 0 || p.angularVel !== 0)) {
          p.headingRad += p.angularVel * dt;
          const nx = Math.max(
            24,
            Math.min(WORLD_W - 24, p.x + Math.cos(p.headingRad) * p.speed * dt)
          );
          const ny = Math.max(
            24,
            Math.min(WORLD_H - 24, p.y + Math.sin(p.headingRad) * p.speed * dt)
          );

          let hitObs = false;
          for (const obs of cfg.obstacles) {
            if (Math.hypot(nx - obs.x, ny - obs.y) < obs.r + 12) {
              hitObs = true;
              break;
            }
          }

          if (hitObs) {
            p.speed = 0;
            p.angularVel = 0;
            p.crashed = true;
            setCollisionCount((c) => c + 1);
            observatoryAudio.playBlackout();
          } else {
            p.x = nx;
            p.y = ny;
            const track = truthTrackRef.current;
            const prev = track[track.length - 1];
            if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 4.5) {
              track.push({ x: p.x, y: p.y });
              if (track.length > 280) track.shift();
            }
          }

          let pickedNow = false;
          for (const b of beaconsRef.current) {
            if (!b.collected && Math.hypot(p.x - b.x, p.y - b.y) < 28) {
              b.collected = true;
              pickedNow = true;
              observatoryAudio.playSampleCollected();
            }
          }
          if (pickedNow) {
            setCollectedCount(
              beaconsRef.current.filter((b) => b.collected).length
            );
          }
        }

        const downDelay = regime === "moon" ? 1280 : 0;
        if (downDelay === 0) {
          earthPoseRef.current = { ...truthPoseRef.current };
        } else {
          downlinksRef.current.push({
            arriveAt: now + downDelay,
            pose: { ...truthPoseRef.current },
            collectedIds: beaconsRef.current
              .filter((b) => b.collected)
              .map((b) => b.id),
          });
          while (
            downlinksRef.current.length > 0 &&
            downlinksRef.current[0].arriveAt <= now
          ) {
            const frame = downlinksRef.current.shift()!;
            earthPoseRef.current = frame.pose;
          }
        }

        if (now - lastUiSync > 90) {
          lastUiSync = now;
          setPendingUplinksUI(
            uplinksRef.current.map((u) => ({
              id: u.id,
              label: u.label,
              pct: Math.min(
                100,
                Math.round(
                  ((now - u.sentAt) / Math.max(1, u.arriveAt - u.sentAt)) * 100
                )
              ),
            }))
          );
        }
      } else {
        // =====================================================================
        // SMOOTH 60FPS MARS AUTONOMOUS COMMAND SEQUENCER (ZERO TIMEOUT BUGS!)
        // =====================================================================
        const exec = marsExecRef.current;
        if (exec.phase === "uplinking") {
          const pct = Math.min(
            1,
            (now - exec.uplinkStartMs) / Math.max(1, exec.uplinkDurationMs)
          );
          if (now - lastUiSync > 45) {
            lastUiSync = now;
            setMarsUplinkPct(Math.round(pct * 100));
          }
          if (pct >= 1) {
            setMarsUplinkPct(100);
            observatoryAudio.playTargetBounce();
            exec.phase = "executing";
            startMarsStep(exec, 0, now);
          }
        } else if (exec.phase === "executing") {
          const p = truthPoseRef.current;
          const step = exec.queue[exec.stepIndex];
          const t = Math.min(
            1,
            (now - exec.stepStartMs) / Math.max(1, exec.stepDurationMs)
          );
          // Smooth ease-in-out for mechanical turns; steady linear wheel roll for driving
          const easeT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

          if (exec.stepPhase === "turn") {
            p.headingRad =
              exec.fromHeading + (exec.targetHeading - exec.fromHeading) * easeT;
            earthPoseRef.current = { ...p };
            if (t >= 1) {
              p.headingRad = exec.targetHeading;
              if (step?.kind === "waypoint") {
                // Transition smoothly from turning into driving to waypoint
                const dist = Math.hypot(exec.targetX - p.x, exec.targetY - p.y);
                exec.fromX = p.x;
                exec.fromY = p.y;
                exec.fromHeading = p.headingRad;
                exec.stepPhase = "move";
                exec.stepStartMs = now;
                exec.stepDurationMs = Math.max(280, dist * 5.0);
              } else {
                startMarsStep(exec, exec.stepIndex + 1, now);
              }
            }
          } else if (exec.stepPhase === "move") {
            const nx = exec.fromX + (exec.targetX - exec.fromX) * t;
            const ny = exec.fromY + (exec.targetY - exec.fromY) * t;

            let hitObs: Obstacle | null = null;
            for (const obs of cfg.obstacles) {
              if (Math.hypot(nx - obs.x, ny - obs.y) < obs.r + 11) {
                hitObs = obs;
                break;
              }
            }

            if (hitObs) {
              p.crashed = true;
              earthPoseRef.current = { ...p };
              exec.phase = "idle";
              marsRunningRef.current = false;
              setMarsRunning(false);
              setMarsFailedIdx(exec.stepIndex);
              setMarsActiveIdx(-1);
              setCollisionCount((c) => c + 1);
              observatoryAudio.playBlackout();
              setMarsStatus(
                `✕ 第 ${exec.stepIndex + 1} 步触碰「${hitObs.name}」边界，星载安全保护已自动停机！请清空或微调航线绕开红圈。`
              );
            } else {
              p.x = nx;
              p.y = ny;
              earthPoseRef.current = { ...p };
              const track = truthTrackRef.current;
              const prev = track[track.length - 1];
              if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 4.5) {
                track.push({ x: p.x, y: p.y });
                if (track.length > 360) track.shift();
              }
              if (t >= 1) {
                startMarsStep(exec, exec.stepIndex + 1, now);
              }
            }
          } else if (exec.stepPhase === "sample") {
            exec.laserPulse = t;
            earthPoseRef.current = { ...p };
            if (t >= 1) {
              exec.laserPulse = 0;
              startMarsStep(exec, exec.stepIndex + 1, now);
            }
          }
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const targetW = Math.round(WORLD_W * dpr);
          const targetH = Math.round(WORLD_H * dpr);
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          ctx.save();
          ctx.scale(dpr, dpr);

          // 1. REAL NASA / USGS Overhead Satellite Photograph!
          const terrainImg = loadCanvasImage(
            getTerrainAssetUrl(cfg.terrainAsset)
          );
          if (terrainImg) {
            ctx.drawImage(terrainImg, 0, 0, WORLD_W, WORLD_H);
            const vig = ctx.createRadialGradient(
              WORLD_W * 0.5,
              WORLD_H * 0.5,
              WORLD_W * 0.28,
              WORLD_W * 0.5,
              WORLD_H * 0.5,
              WORLD_W * 0.65
            );
            vig.addColorStop(0, "rgba(8, 9, 12, 0.04)");
            vig.addColorStop(1, "rgba(8, 9, 12, 0.52)");
            ctx.fillStyle = vig;
            ctx.fillRect(0, 0, WORLD_W, WORLD_H);
          } else {
            ctx.fillStyle = "#121010";
            ctx.fillRect(0, 0, WORLD_W, WORLD_H);
          }

          // 2. Whisper-quiet Leica optical fiducial crosshairs
          ctx.strokeStyle = "rgba(244, 240, 232, 0.16)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(WORLD_W / 2 - 12, WORLD_H / 2);
          ctx.lineTo(WORLD_W / 2 + 12, WORLD_H / 2);
          ctx.moveTo(WORLD_W / 2, WORLD_H / 2 - 12);
          ctx.lineTo(WORLD_W / 2, WORLD_H / 2 + 12);
          ctx.stroke();

          // 3. Calibrated hazard rings aligned onto real photographed craters/dunes
          for (const obs of cfg.obstacles) {
            ctx.save();
            ctx.strokeStyle = "rgba(224, 74, 47, 0.62)";
            ctx.lineWidth = 1.15;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.font = '10px "Noto Sans SC", sans-serif';
            ctx.textAlign = "center";
            ctx.fillStyle = "rgba(8, 9, 12, 0.82)";
            ctx.fillText(obs.name, obs.x + 1, obs.y + 4);
            ctx.fillStyle = "rgba(244, 240, 232, 0.88)";
            ctx.fillText(obs.name, obs.x, obs.y + 3);
            ctx.restore();
          }

          // 4. Live Step-Numbered Gold Trajectory Preview + Hazard Pre-Check in Mars Mode
          const previewQueue = marsQueueRef.current;
          if (
            regime === "mars" &&
            previewQueue.length > 0 &&
            !marsRunningRef.current
          ) {
            let px = truthPoseRef.current.x;
            let py = truthPoseRef.current.y;
            let hd = truthPoseRef.current.headingRad;
            let previewHit = false;

            ctx.save();
            for (let i = 0; i < previewQueue.length; i++) {
              const step = previewQueue[i];
              if (previewHit) break;

              if (step.kind === "left35") {
                hd -= (35 * Math.PI) / 180;
              } else if (step.kind === "right35") {
                hd += (35 * Math.PI) / 180;
              } else if (
                step.kind === "fwd1" ||
                step.kind === "fwd2" ||
                step.kind === "waypoint"
              ) {
                let nx: number;
                let ny: number;
                if (step.kind === "waypoint") {
                  hd = Math.atan2(step.y - py, step.x - px);
                  nx = step.x;
                  ny = step.y;
                } else {
                  const d = step.kind === "fwd2" ? 114 : 60;
                  nx = Math.max(24, Math.min(WORLD_W - 24, px + Math.cos(hd) * d));
                  ny = Math.max(24, Math.min(WORLD_H - 24, py + Math.sin(hd) * d));
                }

                // Sample segment for hazard warning preview
                let segHitX = nx;
                let segHitY = ny;
                for (let k = 1; k <= 16; k++) {
                  const tx = px + ((nx - px) * k) / 16;
                  const ty = py + ((ny - py) * k) / 16;
                  if (
                    cfg.obstacles.some(
                      (obs) => Math.hypot(tx - obs.x, ty - obs.y) < obs.r + 11
                    )
                  ) {
                    previewHit = true;
                    segHitX = tx;
                    segHitY = ty;
                    break;
                  }
                }

                ctx.strokeStyle = previewHit
                  ? "rgba(224, 74, 47, 0.92)"
                  : "rgba(230, 168, 92, 0.92)";
                ctx.lineWidth = 1.9;
                ctx.setLineDash([5, 4]);
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(segHitX, segHitY);
                ctx.stroke();
                ctx.setLineDash([]);

                px = segHitX;
                py = segHitY;

                // Small numbered step node
                ctx.fillStyle = previewHit ? "#E04A2F" : "#08090C";
                ctx.strokeStyle = previewHit ? "#FAF7F0" : "#E6A85C";
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(px, py, 7.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = previewHit ? "#FAF7F0" : "#E6A85C";
                ctx.font = '600 9px "JetBrains Mono", monospace';
                ctx.textAlign = "center";
                ctx.fillText(previewHit ? "✕" : String(i + 1), px, py + 3);

                if (previewHit) {
                  ctx.font = '500 10px "Noto Sans SC", sans-serif';
                  ctx.fillStyle = "rgba(8, 9, 12, 0.85)";
                  ctx.fillText("预计触障", px + 1, py - 11);
                  ctx.fillStyle = "#FF8B73";
                  ctx.fillText("预计触障", px, py - 12);
                }
              } else if (step.kind === "sample") {
                const inRange = beaconsRef.current.some(
                  (b) => !b.collected && Math.hypot(px - b.x, py - b.y) < 52
                );
                ctx.strokeStyle = inRange
                  ? "rgba(230, 168, 92, 0.95)"
                  : "rgba(244, 240, 232, 0.55)";
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.arc(px, py, 16, 0, Math.PI * 2);
                ctx.stroke();
              }
            }
            ctx.restore();
          }

          // 5. Dual-wheel regolith tire tracks impressed into real Martian/Lunar dust!
          if (truthTrackRef.current.length > 1) {
            const pts = truthTrackRef.current;
            ctx.save();
            ctx.strokeStyle =
              regime === "mars"
                ? "rgba(42, 22, 12, 0.62)"
                : "rgba(12, 14, 18, 0.55)";
            ctx.lineWidth = 2.5;
            for (const offset of [-6.5, 6.5]) {
              ctx.beginPath();
              for (let i = 0; i < pts.length; i++) {
                const p0 = pts[Math.max(0, i - 1)];
                const p1 = pts[Math.min(pts.length - 1, i + 1)];
                const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
                const ox = -Math.sin(ang) * offset;
                const oy = Math.cos(ang) * offset;
                if (i === 0) ctx.moveTo(pts[i].x + ox, pts[i].y + oy);
                else ctx.lineTo(pts[i].x + ox, pts[i].y + oy);
              }
              ctx.stroke();
            }
            ctx.restore();
          }

          // 6. Glowing scientific rock core target beacons
          for (const b of beaconsRef.current) {
            ctx.save();
            if (b.collected) {
              ctx.strokeStyle = "rgba(230, 168, 92, 0.85)";
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
              ctx.stroke();
              ctx.font = '600 10px "JetBrains Mono", monospace';
              ctx.textAlign = "center";
              ctx.fillStyle = "rgba(8, 9, 12, 0.85)";
              ctx.fillText("✓ 已采", b.x + 1, b.y - 12);
              ctx.fillStyle = "#E6A85C";
              ctx.fillText("✓ 已采", b.x, b.y - 13);
            } else {
              const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 20);
              g.addColorStop(0, "rgba(230, 168, 92, 0.72)");
              g.addColorStop(1, "rgba(230, 168, 92, 0)");
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(b.x, b.y, 20, 0, Math.PI * 2);
              ctx.fill();

              ctx.strokeStyle = "#E6A85C";
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
              ctx.stroke();

              ctx.fillStyle = "#FFF4DC";
              ctx.beginPath();
              ctx.arc(b.x, b.y, 3.2, 0, Math.PI * 2);
              ctx.fill();

              ctx.font = '500 10.5px "Noto Sans SC", sans-serif';
              ctx.textAlign = "center";
              ctx.fillStyle = "rgba(8, 9, 12, 0.85)";
              ctx.fillText(b.label, b.x + 1, b.y - 12);
              ctx.fillStyle = "#F4F0E8";
              ctx.fillText(b.label, b.x, b.y - 13);
            }
            ctx.restore();
          }

          // 7. ChemCam Laser Sampling Pulse Ring (when Mars rover fires laser!)
          if (regime === "mars" && marsExecRef.current.laserPulse > 0) {
            const lp = marsExecRef.current.laserPulse;
            const rp = truthPoseRef.current;
            ctx.save();
            ctx.strokeStyle = `rgba(255, 224, 152, ${(1 - lp).toFixed(3)})`;
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, 12 + lp * 44, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = `rgba(230, 168, 92, ${((1 - lp) * 0.28).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, 12 + lp * 44, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // 8. Photorealistic Blender Cycles Top-Down NASA Perseverance Rover Sprite!
          const roverImg = loadCanvasImage(getTerrainAssetUrl("rover-top"));
          const drawPhotorealRover = (
            pose: RoverPose,
            style: "earth-view" | "truth-ghost"
          ) => {
            ctx.save();
            ctx.translate(pose.x, pose.y);
            ctx.rotate(pose.headingRad);

            const coneGrad = ctx.createLinearGradient(10, 0, 56, 0);
            coneGrad.addColorStop(
              0,
              style === "truth-ghost"
                ? "rgba(224, 74, 47, 0.24)"
                : "rgba(230, 168, 92, 0.26)"
            );
            coneGrad.addColorStop(1, "rgba(230, 168, 92, 0)");
            ctx.fillStyle = coneGrad;
            ctx.beginPath();
            ctx.moveTo(10, 0);
            ctx.lineTo(56, -20);
            ctx.lineTo(56, 20);
            ctx.closePath();
            ctx.fill();

            if (roverImg) {
              const spriteSize = 62;
              if (style === "truth-ghost") {
                ctx.globalAlpha = 0.56;
              }
              ctx.drawImage(
                roverImg,
                -spriteSize / 2,
                -spriteSize / 2,
                spriteSize,
                spriteSize
              );
              ctx.globalAlpha = 1;
            }

            if (style === "truth-ghost" || pose.crashed) {
              ctx.strokeStyle = "#E04A2F";
              ctx.lineWidth = 1.25;
              ctx.setLineDash(style === "truth-ghost" ? [3, 3] : []);
              ctx.beginPath();
              ctx.arc(0, 0, 21, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
            }

            ctx.restore();
          };

          if (regime === "moon" && showTruthGhost) {
            const tp = truthPoseRef.current;
            const ep = earthPoseRef.current;
            if (Math.hypot(tp.x - ep.x, tp.y - ep.y) > 4) {
              ctx.save();
              ctx.strokeStyle = "rgba(224, 74, 47, 0.72)";
              ctx.lineWidth = 1.1;
              ctx.setLineDash([3, 3]);
              ctx.beginPath();
              ctx.moveTo(ep.x, ep.y);
              ctx.lineTo(tp.x, tp.y);
              ctx.stroke();
              ctx.restore();
            }
            drawPhotorealRover(tp, "truth-ghost");
          }

          drawPhotorealRover(earthPoseRef.current, "earth-view");

          // Bottom optical camera telemetry imprint
          ctx.fillStyle = "rgba(244, 240, 232, 0.78)";
          ctx.font = '10px "JetBrains Mono", monospace';
          ctx.textAlign = "left";
          ctx.fillText(cfg.camTag, 14, WORLD_H - 12);
          ctx.textAlign = "right";
          ctx.fillText(cfg.coords, WORLD_W - 14, WORLD_H - 12);

          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(stepLoop);
    };

    rafId = requestAnimationFrame(stepLoop);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [regime, showTruthGhost]);

  return (
    <div
      data-testid="rover-delay-lab"
      className="mx-auto max-w-[1440px] px-4 py-6 sm:px-7 lg:px-12"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left 7 cols: Real NASA Overhead Satellite Photography + Photorealistic 3D Rover */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          {/* Borderless Regime Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4F0E8]/10 pb-3">
            <div
              role="group"
              aria-label="切换探测车通信延迟环境"
              className="flex flex-wrap items-center gap-4"
            >
              {(
                [
                  { id: "earth", label: "地球测试场 · 0s" },
                  { id: "moon", label: "月球静海 · 实测 2.56s 延迟" },
                  { id: "mars", label: "火星维多利亚坑 · 指令编程" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`rover-regime-${opt.id}`}
                  aria-pressed={regime === opt.id}
                  onClick={() => resetMission(opt.id)}
                  className={`btn-tactile relative pb-1.5 text-xs tracking-wide focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                    regime === opt.id
                      ? "font-medium text-[#F4F0E8]"
                      : "text-[#8E8981] hover:text-[#F4F0E8]"
                  }`}
                >
                  {opt.label}
                  {regime === opt.id && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[#E6A85C]"
                    />
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => resetMission()}
              className="btn-tactile font-telemetry inline-flex items-center gap-1.5 text-xs text-[#A39E95] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>重置地形</span>
            </button>
          </div>

          {/* Real Satellite Optical Viewfinder Frame (Leica 4-Corner Brackets!) */}
          <div className="leica-brackets relative p-1.5">
            <div
              aria-hidden="true"
              className="leica-brackets-inner pointer-events-none absolute inset-0 z-20"
            />
            <div className="relative overflow-hidden bg-[#08090C]">
              <canvas
                ref={canvasRef}
                width={WORLD_W}
                height={WORLD_H}
                onClick={handleCanvasClick}
                role="img"
                aria-label={
                  regime === "mars"
                    ? "基于 NASA HiRISE 火星维多利亚陨石坑卫星影像的探测车航线规划视口，可点击地图直接添加航点"
                    : "基于 NASA 真实卫星影像的行星探测车延迟遥控视口"
                }
                className={`block aspect-[560/380] w-full ${
                  regime === "mars" && !marsRunning
                    ? "cursor-crosshair"
                    : "cursor-default"
                }`}
              />

              {/* Minimal top-left live score whisper */}
              <div className="film-veil font-telemetry absolute top-3 left-3 flex flex-wrap items-center gap-3 px-2.5 py-1 text-[11px]">
                <span
                  data-testid="rover-collected-count"
                  className="text-[#E6A85C]"
                >
                  采样 {collectedCount} / 3
                </span>
                <span className="text-[#A39E95]">上注 {sentCommands} 次</span>
                {collisionCount > 0 && (
                  <span className="text-[#E04A2F]">触障 {collisionCount}</span>
                )}
              </div>

              {regime === "moon" && (
                <button
                  type="button"
                  onClick={() => setShowTruthGhost((v) => !v)}
                  className="film-veil font-telemetry absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[#E6A85C] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                >
                  {showTruthGhost ? (
                    <Eye className="size-3" aria-hidden="true" />
                  ) : (
                    <EyeOff className="size-3" aria-hidden="true" />
                  )}
                  <span>
                    {showTruthGhost ? "隐藏月球真实车位" : "透视月球真实车位"}
                  </span>
                </button>
              )}

              {regime === "mars" && !marsRunning && (
                <div className="film-veil font-telemetry pointer-events-none absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] text-[#E6A85C]">
                  <Crosshair className="size-3" aria-hidden="true" />
                  <span>可点击地图直接画航点</span>
                </div>
              )}
            </div>
          </div>

          {/* Caption Legend */}
          <div className="font-telemetry flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-[#8E8981]">
            <span>实拍底图：NASA MRO HiRISE / LRO NAC / USGS Landsat</span>
            {regime === "moon" && (
              <span className="text-[#E6A85C]">
                实车为地球延迟画面（滞后 1.28 s）· 红圈虚影为月球真实车位
              </span>
            )}
            {regime === "mars" && (
              <span className="text-[#E6A85C]">
                金色虚线为预演航路 · 绕开红圈沙丘 · 落入琥珀光点即触发激光采样
              </span>
            )}
          </div>
        </div>

        {/* Right 5 cols: Clean Borderless Flight Control Deck */}
        <div className="flex flex-col justify-between gap-5 lg:col-span-5 lg:pl-4">
          <div className="border-b border-[#F4F0E8]/10 pb-4">
            <h2 className="font-display text-2xl font-medium text-[#F4F0E8] sm:text-3xl">
              {regime === "earth" && "地球测试场：零延迟即时响应"}
              {regime === "moon" && "月球遥控台：亲手体会 2.56 秒滞后"}
              {regime === "mars" && "火星自主编程台：25 分钟无法手控"}
            </h2>
            <div className="font-telemetry mt-1 text-[11px] text-[#E6A85C]">
              单程光时 {oneWayLabel}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#A39E95] sm:text-sm">
              {regime === "earth" &&
                "按下方向键或 WASD 立即响应。先熟悉转向手感，再切至「月球静海」感受真实 2.56 秒电波往返延迟如何让避开熔岩天坑变得困难。"}
              {regime === "moon" &&
                "你的指令需 1.28 秒抵达月球，车位画面再经 1.28 秒传回地球。试着绕过中央真实的静海熔岩管天坑，驶向 3 处琥珀色采样点。"}
              {regime === "mars" &&
                "地球与火星一来一回要等 25 分钟，没法像开车一样按键实时遥控——真实航天工程师必须提前写好一整套「前进 / 转向 / 采样」指令，一次性打包发给火星车自主执行！"}
            </p>
          </div>

          {regime !== "mars" ? (
            <div className="flex flex-col gap-5">
              {/* Sculpted Darkroom Tactile D-Pad */}
              <div className="grid grid-cols-3 gap-2.5">
                <div />
                <button
                  type="button"
                  data-testid="rover-cmd-forward"
                  onClick={() => sendDriveCommand("forward")}
                  className="btn-tactile flex min-h-12 flex-col items-center justify-center border border-[#F4F0E8]/14 bg-[#111318] text-xs text-[#F4F0E8] hover:border-[#E6A85C]/65 focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                >
                  <ArrowUp
                    className="size-4 text-[#E6A85C]"
                    aria-hidden="true"
                  />
                  <span className="mt-0.5">前进 W</span>
                </button>
                <div />
                <button
                  type="button"
                  data-testid="rover-cmd-left"
                  onClick={() => sendDriveCommand("left")}
                  className="btn-tactile flex min-h-12 flex-col items-center justify-center border border-[#F4F0E8]/14 bg-[#111318] text-xs text-[#F4F0E8] hover:border-[#E6A85C]/65 focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                >
                  <ArrowLeft
                    className="size-4 text-[#E6A85C]"
                    aria-hidden="true"
                  />
                  <span className="mt-0.5">左转 A</span>
                </button>
                <button
                  type="button"
                  data-testid="rover-cmd-stop"
                  onClick={() => sendDriveCommand("stop")}
                  className="btn-tactile flex min-h-12 flex-col items-center justify-center bg-[#B8321A] text-xs font-medium text-[#FAF7F0] hover:bg-[#CC3A20] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                >
                  <Square className="size-3.5" aria-hidden="true" />
                  <span className="mt-0.5">急停 空格</span>
                </button>
                <button
                  type="button"
                  data-testid="rover-cmd-right"
                  onClick={() => sendDriveCommand("right")}
                  className="btn-tactile flex min-h-12 flex-col items-center justify-center border border-[#F4F0E8]/14 bg-[#111318] text-xs text-[#F4F0E8] hover:border-[#E6A85C]/65 focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                >
                  <ArrowRight
                    className="size-4 text-[#E6A85C]"
                    aria-hidden="true"
                  />
                  <span className="mt-0.5">右转 D</span>
                </button>
                <div />
                <button
                  type="button"
                  data-testid="rover-cmd-back"
                  onClick={() => sendDriveCommand("back")}
                  className="btn-tactile flex min-h-12 flex-col items-center justify-center border border-[#F4F0E8]/14 bg-[#111318] text-xs text-[#F4F0E8] hover:border-[#E6A85C]/65 focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                >
                  <ArrowDown
                    className="size-4 text-[#E6A85C]"
                    aria-hidden="true"
                  />
                  <span className="mt-0.5">后退 S</span>
                </button>
                <div />
              </div>

              {/* Live In-Flight Uplink Packet Monitor */}
              <div className="border-t border-[#F4F0E8]/10 pt-4">
                <div className="font-telemetry flex items-center justify-between text-[11px]">
                  <span className="text-[#8E8981]">上行无线电指令队列</span>
                  <span className="text-[#E6A85C]">{activeMotionLabel}</span>
                </div>
                {pendingUplinksUI.length === 0 ? (
                  <p className="font-telemetry mt-2 text-[11px] text-[#8E8981]">
                    {regime === "moon"
                      ? "信道空闲 · 每次按键指令将真实在太空飞行 1.28 秒后触达月球车"
                      : "零延迟模式 · 指令即时执行"}
                  </p>
                ) : (
                  <div className="mt-2.5 flex flex-col gap-2">
                    {pendingUplinksUI.slice(0, 3).map((pkt) => (
                      <div
                        key={pkt.id}
                        className="font-telemetry flex items-center gap-2.5 text-[11px]"
                      >
                        <span className="w-16 shrink-0 text-[#F4F0E8]">
                          ↑ {pkt.label}
                        </span>
                        <div className="h-[2px] flex-1 bg-[#F4F0E8]/12">
                          <div
                            className="h-full bg-[#E6A85C]"
                            style={{ width: `${pkt.pct}%` }}
                          />
                        </div>
                        <span className="w-9 text-right text-[#E6A85C]">
                          {pkt.pct}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Mars Autonomous Command Sequence Programmer (Crystal-clear 3-step guide + click-map + live execution!) */
            <div className="flex flex-col gap-4">
              {/* Ultra-clear 3-step how-to-play strip */}
              <div className="border border-[#F4F0E8]/10 bg-[#0E1015] px-3.5 py-2.5 text-xs leading-relaxed text-[#D8D3C9]">
                <span className="font-medium text-[#E6A85C]">玩法 3 步：</span>
                点下方指令块（或<span className="text-[#F4F0E8]">直接点击左侧火星地图</span>
                画航点）→ 看金色虚线绕开红圈沙丘 → 点红色按钮
                <span className="text-[#F4F0E8]">打包上注</span>，看火星车自己跑去激光采样！
              </div>

              {/* Instruction Blocks */}
              <div className="flex flex-wrap gap-2">
                {STEP_BUTTONS.map((btn) => (
                  <button
                    key={btn.kind}
                    type="button"
                    disabled={marsRunning || marsQueue.length >= 12}
                    onClick={() => {
                      observatoryAudio.playDetent(640, 0.02);
                      setMarsFailedIdx(-1);
                      setMarsQueue((q) => [
                        ...q,
                        { id: stepIdCounterRef.current++, kind: btn.kind },
                      ]);
                    }}
                    className="btn-tactile font-telemetry min-h-9 border border-[#F4F0E8]/14 bg-[#111318] px-3 text-xs text-[#F4F0E8] hover:border-[#E6A85C]/65 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                  >
                    + {btn.label}
                  </button>
                ))}
              </div>

              {/* Active Command Queue with Live Execution Progress */}
              <div className="border-t border-b border-[#F4F0E8]/10 py-3">
                <div className="font-telemetry mb-2 flex items-center justify-between gap-2 text-[11px] text-[#8E8981]">
                  <span>待上注指令队列（{marsQueue.length} / 12）</span>
                  <div className="flex items-center gap-3">
                    {marsQueue.length === 0 && !marsRunning && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextTarget = beaconsRef.current.find(
                            (b) => !b.collected
                          );
                          if (!nextTarget) {
                            resetMission("mars");
                            return;
                          }
                          const baseId = stepIdCounterRef.current;
                          stepIdCounterRef.current += 10;
                          if (nextTarget.id === "b1" && collectedCount === 0) {
                            setMarsQueue(createStarterMarsQueue(baseId));
                            setMarsStatus(
                              "已载入 S-01 示范指令队列，点击下方红色按钮即可发射执行。"
                            );
                          } else {
                            // Safe rim waypoint detouring clockwise around Central Dunes toward next uncollected beacon
                            const rimSteps: MarsStep[] =
                              nextTarget.id === "b2"
                                ? [
                                    {
                                      id: baseId,
                                      kind: "waypoint",
                                      x: 416,
                                      y: 112,
                                      label: "绕行东北坑缘",
                                    },
                                    {
                                      id: baseId + 1,
                                      kind: "waypoint",
                                      x: nextTarget.x,
                                      y: nextTarget.y,
                                      label: "驶向 S-02",
                                    },
                                    { id: baseId + 2, kind: "sample" },
                                  ]
                                : nextTarget.id === "b3"
                                  ? [
                                      {
                                        id: baseId,
                                        kind: "waypoint",
                                        x: 414,
                                        y: 292,
                                        label: "绕行东南坑缘",
                                      },
                                      {
                                        id: baseId + 1,
                                        kind: "waypoint",
                                        x: nextTarget.x,
                                        y: nextTarget.y,
                                        label: "驶向 S-03",
                                      },
                                      { id: baseId + 2, kind: "sample" },
                                    ]
                                  : [
                                      {
                                        id: baseId,
                                        kind: "waypoint",
                                        x: nextTarget.x,
                                        y: nextTarget.y,
                                        label: `驶向 ${nextTarget.label.slice(0, 4)}`,
                                      },
                                      { id: baseId + 1, kind: "sample" },
                                    ];
                            setMarsQueue(rimSteps);
                            setMarsStatus(
                              `已自动规划绕行沙丘前往 ${nextTarget.label} 的航线，点击「打包上注」即可执行！`
                            );
                          }
                          setMarsFailedIdx(-1);
                        }}
                        className="inline-flex items-center gap-1 text-[#E6A85C] hover:text-[#F4F0E8]"
                      >
                        <Sparkles className="size-3" aria-hidden="true" />
                        <span>
                          {collectedCount === 0
                            ? "载入 S-01 示范"
                            : collectedCount < 3
                              ? `规划下一站 S-0${collectedCount + 1}`
                              : "重回起点"}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={marsRunning || marsQueue.length === 0}
                      onClick={() => {
                        setMarsQueue([]);
                        setMarsFailedIdx(-1);
                      }}
                      className="inline-flex items-center gap-1 text-[#A39E95] hover:text-[#E04A2F] disabled:opacity-40"
                    >
                      <Trash2 className="size-3" aria-hidden="true" />
                      <span>清空</span>
                    </button>
                  </div>
                </div>
                {marsQueue.length === 0 ? (
                  <p className="text-xs text-[#8E8981]">
                    队列为空：点击上方按钮，或直接点击左侧火星地图中的琥珀采样点（如 S-02 赤铁矿结核）自动生成航线！
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {marsQueue.map((st, idx) => {
                      const isActive = marsRunning && marsActiveIdx === idx;
                      const isDone =
                        marsRunning && marsActiveIdx > idx && marsFailedIdx === -1;
                      const isFailed = marsFailedIdx === idx;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          disabled={marsRunning}
                          onClick={() =>
                            setMarsQueue((q) => q.filter((_, i) => i !== idx))
                          }
                          title="点击移除该步骤"
                          className={`font-telemetry inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] transition-colors ${
                            isFailed
                              ? "border-[#E04A2F] bg-[#E04A2F]/20 text-[#FAF7F0]"
                              : isActive
                                ? "border-[#E6A85C] bg-[#E6A85C]/25 font-medium text-[#FAF7F0]"
                                : isDone
                                  ? "border-[#E6A85C]/25 bg-[#E6A85C]/5 text-[#A39E95]"
                                  : "border-[#E6A85C]/35 bg-[#E6A85C]/8 text-[#F4F0E8] hover:border-[#E04A2F]"
                          }`}
                        >
                          {isDone ? (
                            <Check
                              className="size-3 text-[#E6A85C]"
                              aria-hidden="true"
                            />
                          ) : (
                            <span className="text-[#E6A85C]">{idx + 1}.</span>
                          )}
                          <span>{labelOfStep(st)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Live Uplink Signal Bar during radio transit */}
              {marsRunning && marsActiveIdx === -1 && (
                <div className="font-telemetry flex items-center gap-2.5 text-[11px]">
                  <span className="shrink-0 text-[#E6A85C]">↑ 电波飞往火星</span>
                  <div className="h-[3px] flex-1 bg-[#F4F0E8]/12">
                    <div
                      className="h-full bg-[#E6A85C] transition-[width] duration-75"
                      style={{ width: `${marsUplinkPct}%` }}
                    />
                  </div>
                  <span className="w-9 text-right text-[#E6A85C]">
                    {marsUplinkPct}%
                  </span>
                </div>
              )}

              <button
                type="button"
                data-testid="mars-queue-uplink-btn"
                disabled={marsRunning || marsQueue.length === 0}
                onClick={uplinkMarsSequence}
                className="btn-tactile inline-flex min-h-11 w-full items-center justify-center gap-2 bg-[#B8321A] px-5 text-sm font-medium text-[#FAF7F0] hover:bg-[#CC3A20] disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
              >
                {marsRunning ? (
                  <Play className="size-4" aria-hidden="true" />
                ) : (
                  <Send className="size-4" aria-hidden="true" />
                )}
                <span>
                  {marsRunning
                    ? marsActiveIdx >= 0
                      ? `火星车自主执行中（第 ${marsActiveIdx + 1} / ${marsQueue.length} 步）…`
                      : "指令包正以光速飞往火星…"
                    : `打包上注 ${marsQueue.length} 条火星指令`}
                </span>
              </button>

              <p
                data-testid="mars-status-text"
                aria-live="polite"
                className={`text-xs leading-relaxed ${
                  marsFailedIdx >= 0 ? "text-[#FF8B73]" : "text-[#E6A85C]"
                }`}
              >
                {marsStatus}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

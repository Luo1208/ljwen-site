import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Compass,
  Maximize2,
  Radio,
  Ruler,
  User,
} from "lucide-react";
import {
  SPACECRAFT,
  type SpacecraftRecord,
  formatMass,
} from "@/data/spacecraft";
import {
  type EntrySource,
  type PageId,
  buildPageHref,
} from "@/lib/navigation";
import { observatoryAudio } from "@/lib/audioEngine";
import { getScalePlate } from "@/lib/visualAssets";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type EverydayRefId = "astronaut" | "bus" | "jet" | "tower";

const EVERYDAY_REFS: readonly {
  id: EverydayRefId;
  assetKey: string;
  label: string;
  shortName: string;
  heightM: number;
  spanM: number;
  spanNote: string;
}[] = [
  {
    id: "astronaut",
    assetKey: "ref-astronaut",
    label: "宇航员 1.75m",
    shortName: "宇航员 EMU",
    heightM: 1.75,
    spanM: 1.75,
    spanNote: "站高 / 臂展",
  },
  {
    id: "bus",
    assetKey: "ref-bus",
    label: "双层巴士 12m",
    shortName: "双层巴士",
    heightM: 4.4,
    spanM: 12.0,
    spanNote: "高 4.4m · 长 12m",
  },
  {
    id: "jet",
    assetKey: "ref-jet",
    label: "波音 737 39.5m",
    shortName: "波音 737",
    heightM: 12.5,
    spanM: 39.5,
    spanNote: "尾高 12.5m · 机长 39.5m",
  },
  {
    id: "tower",
    assetKey: "ref-tower",
    label: "35层大楼 110m",
    shortName: "35层大楼",
    heightM: 110.0,
    spanM: 28.0,
    spanNote: "楼高 110m · 宽 28m",
  },
] as const;

interface ScaleLabPageProps {
  scaleIds: [string, string, string];
  onChangeScaleSlot: (slotIndex: 0 | 1 | 2, craftId: string) => void;
  onApplyPreset: (ids: [string, string, string]) => void;
  onInspectCraft: (craft: SpacecraftRecord) => void;
  entrySource: EntrySource;
  onNavigate: (
    page: PageId,
    opts?: { target?: string | null; focus?: string | null }
  ) => void;
}

const SLOT_COLORS = [
  { label: "基准 01", color: "#F4F0E8" },
  { label: "对照 02", color: "#E04A2F" },
  { label: "对照 03", color: "#E6A85C" },
] as const;

const SCALE_PRESETS: readonly {
  id: string;
  label: string;
  ids: [string, string, string];
  suggestedRef: EverydayRefId;
}[] = [
  {
    id: "rockets",
    label: "重型运载 × 望远镜",
    ids: ["saturn5", "cz5", "jwst"],
    suggestedRef: "tower",
  },
  {
    id: "rovers",
    label: "火星探测器家族",
    ids: ["tianwen1", "curiosity", "perseverance"],
    suggestedRef: "astronaut",
  },
  {
    id: "observatories",
    label: "空间站与望远镜",
    ids: ["tiangong", "jwst", "rosetta"],
    suggestedRef: "jet",
  },
  {
    id: "lunar",
    label: "奔月先锋组合",
    ids: ["change5", "apollo-lm", "queqiao2"],
    suggestedRef: "bus",
  },
];

export function ScaleLabPage({
  scaleIds,
  onChangeScaleSlot,
  onApplyPreset,
  onInspectCraft,
  entrySource,
  onNavigate,
}: ScaleLabPageProps) {
  const [measureAxis, setMeasureAxis] = useState<"height" | "span">("height");
  const [refId, setRefId] = useState<EverydayRefId>("tower");
  const [showRef, setShowRef] = useState(true);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageW, setStageW] = useState(1180);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setStageW(w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const picked = scaleIds.map(
    (id) => SPACECRAFT.find((c) => c.id === id) ?? SPACECRAFT[0]
  );

  const metricOf = (c: SpacecraftRecord) =>
    measureAxis === "height" ? c.heightM : c.spanM;

  const activeRef =
    EVERYDAY_REFS.find((r) => r.id === refId) ?? EVERYDAY_REFS[0];
  const refMetricM =
    measureAxis === "height" ? activeRef.heightM : activeRef.spanM;

  const tallestCraft = picked.reduce(
    (best, cur) => (metricOf(cur) > metricOf(best) ? cur : best),
    picked[0]
  );
  const maxCraftM = Math.max(metricOf(tallestCraft), 1);
  const maxDatumM =
    showRef && refMetricM > maxCraftM && refMetricM <= maxCraftM * 3.0
      ? refMetricM
      : maxCraftM;

  const baseCraft = picked[0];
  const tickPrecision = maxDatumM < 10 ? 1 : 0;
  const refRatioPct = Math.min(100, (refMetricM / maxDatumM) * 100);
  const showRefItem = showRef && refRatioPct >= 5;
  const refPlate = getScalePlate(activeRef.assetKey);

  // =========================================================================
  // TRUE 1:1 UNIFORM OPTICAL SCALE SOLVER (HEIGHT MODE)
  // Computes ONE shared pxPerMeter across ALL visible columns + Y-axis ticks +
  // 1.75 m astronaut reference line so NO wide plate ever shrinks below scale!
  // =========================================================================
  const isCompact = stageW < 640;
  const axisGutter = isCompact ? 46 : 64;
  const colGap = isCompact ? 10 : 24;
  const maxStageH = isCompact ? 270 : stageW < 1024 ? 380 : 420;

  const heightEntries = [
    ...picked.map((craft, i) => {
      const plate = getScalePlate(craft.id);
      const ar = plate.w / Math.max(1, plate.h);
      return {
        kind: "craft" as const,
        key: `${craft.id}-${i}`,
        craft,
        slotIdx: i,
        valM: craft.heightM,
        plate,
        ar,
        footprint: craft.heightM * ar,
      };
    }),
    ...(showRefItem
      ? [
          {
            kind: "ref" as const,
            key: `ref-${activeRef.id}`,
            craft: null,
            slotIdx: 3,
            valM: activeRef.heightM,
            plate: refPlate,
            ar: refPlate.w / Math.max(1, refPlate.h),
            footprint: activeRef.heightM * (refPlate.w / Math.max(1, refPlate.h)),
          },
        ]
      : []),
  ];

  const colCount = heightEntries.length;
  const usableW = Math.max(200, stageW - axisGutter - colGap * (colCount - 1));
  const maxFootprint = Math.max(...heightEntries.map((e) => e.footprint), 0.1);
  // Allocate column track weights smoothly proportional to each model's physical width footprint
  // with a readable caption floor so narrow rockets/astronauts never get squished labels.
  const colWeights = heightEntries.map((e) =>
    Math.max(e.footprint, maxFootprint * (isCompact ? 0.56 : 0.28))
  );
  const sumWeights = colWeights.reduce((a, b) => a + b, 0);
  const colWidthsPx = colWeights.map((w) => (usableW * w) / sumWeights);

  // Single uniform pxPerMeter that fits BOTH vertical datum AND every single column's width!
  const verticalLimitPpm = maxStageH / maxDatumM;
  const horizontalLimitPpm = Math.min(
    ...heightEntries.map((e, idx) => {
      const denom = Math.max(0.05, e.valM * e.ar);
      return (colWidthsPx[idx] * 0.94) / denom;
    })
  );
  const heightPxPerMeter = Math.max(
    0.5,
    Math.min(verticalLimitPpm, horizontalLimitPpm)
  );
  const activeChartH = Math.max(
    isCompact ? 190 : 250,
    Math.ceil(maxDatumM * heightPxPerMeter)
  );
  const humanBottomPx = 1.75 * heightPxPerMeter;
  const showHumanLine =
    measureAxis === "height" &&
    showRef &&
    refId === "astronaut" &&
    humanBottomPx >= 24 &&
    humanBottomPx <= activeChartH - 12;

  const gridTemplateColumns = colWeights
    .map((w) => `minmax(0, ${w.toFixed(3)}fr)`)
    .join(" ");

  // =========================================================================
  // TRUE 1:1 HORIZONTAL CALIPER SOLVER (WINGSPAN MODE)
  // Every craft's rendered pixel width === spanM * spanPxPerMeter against one
  // shared 0 m -> maxDatumM horizontal caliper ruler!
  // =========================================================================
  const spanEntries = [
    ...picked.map((craft, i) => {
      const plate = getScalePlate(craft.id);
      const ar = plate.w / Math.max(1, plate.h);
      return {
        kind: "craft" as const,
        key: `span-${craft.id}-${i}`,
        craft,
        slotIdx: i,
        name: craft.name,
        sub: `${craft.year} · ${formatMass(craft.massKg)}`,
        color: SLOT_COLORS[i].color,
        spanM: craft.spanM,
        plate,
        ar,
      };
    }),
    ...(showRefItem
      ? [
          {
            kind: "ref" as const,
            key: `span-ref-${activeRef.id}`,
            craft: null,
            slotIdx: 3,
            name: activeRef.shortName,
            sub: `现实参照 · ${activeRef.spanNote}`,
            color: "#E6A85C",
            spanM: activeRef.spanM,
            plate: refPlate,
            ar: refPlate.w / Math.max(1, refPlate.h),
          },
        ]
      : []),
  ];

  const spanLabelW = isCompact ? 0 : stageW < 960 ? 176 : 216;
  const spanRightReserveW = stageW >= 1150 ? 310 : 0;
  const spanTrackAvailW = Math.max(
    220,
    stageW - (isCompact ? 8 : spanLabelW + 28 + spanRightReserveW)
  );
  // Fit all 4 horizontal 1:1 caliper lanes comfortably above the fold on 1440×900!
  const maxSpanCraftH = isCompact ? 112 : stageW < 1024 ? 148 : 168;
  const wideSpanLimitPpm = Math.min(
    spanTrackAvailW / maxDatumM,
    ...spanEntries
      .filter((e) => e.ar >= 0.55)
      .map((e) => (maxSpanCraftH * e.ar) / Math.max(0.1, e.spanM))
  );
  const spanPxPerMeter = Math.max(1, wideSpanLimitPpm);
  const spanRulerW = Math.min(
    spanTrackAvailW,
    Math.round(maxDatumM * spanPxPerMeter)
  );

  const makeNavClick =
    (page: PageId, opts?: { target?: string | null }) =>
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
      id="scale"
      data-testid="scale-lab"
      className="relative flex-1 bg-[#08090C] py-6 sm:py-9 lg:py-10"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-7 lg:px-12">
        {/* Clean Editorial Header */}
        <div className="flex flex-col gap-3 border-b border-[#F4F0E8]/10 pb-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-medium tracking-[0.02em] text-[#F4F0E8] sm:text-4xl">
              三维实物尺度对照室
            </h1>
            <p className="mt-1.5 max-w-[66ch] text-sm leading-relaxed text-[#A39E95]">
              基于 NASA 公开三维工程模型与 Cycles 物理棚拍渲染，将任意 3 款航天器按严格 1:1 米制同台陈列；可切换「站立高度 / 展开跨度」并叠加宇航员或现实建筑参照。
            </p>
          </div>
          <div className="font-telemetry shrink-0 text-xs tracking-[0.08em] text-[#E6A85C]">
            MAX DATUM {maxDatumM.toFixed(1)}&nbsp;m ·{" "}
            {measureAxis === "height" ? "HEIGHT 1:1" : "WINGSPAN 1:1"}
          </div>
        </div>

        {/* Presets + Axis Switch + Everyday Scale Reference Controls */}
        <div className="mt-4 flex flex-col gap-3 sm:mt-5 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="策展推荐对照组合"
            className="flex flex-wrap items-center gap-x-4 gap-y-2"
          >
            {SCALE_PRESETS.map((preset) => {
              const active =
                scaleIds[0] === preset.ids[0] &&
                scaleIds[1] === preset.ids[1] &&
                scaleIds[2] === preset.ids[2];
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`scale-preset-${preset.id}`}
                  aria-pressed={active}
                  onClick={() => {
                    observatoryAudio.playDetent(600, 0.025);
                    onApplyPreset(preset.ids);
                    setRefId(preset.suggestedRef);
                    setShowRef(true);
                  }}
                  className={`btn-tactile relative pb-1.5 text-xs focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                    active
                      ? "font-medium text-[#F4F0E8]"
                      : "text-[#8E8981] hover:text-[#F4F0E8]"
                  }`}
                >
                  {preset.label}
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

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {/* Height vs Wingspan Toggle */}
            <div
              role="group"
              aria-label="切换对比维度"
              className="flex shrink-0 border border-[#F4F0E8]/14"
            >
              <button
                type="button"
                data-testid="scale-axis-height"
                aria-pressed={measureAxis === "height"}
                onClick={() => {
                  observatoryAudio.playDetent(560, 0.02);
                  setMeasureAxis("height");
                }}
                className={`font-telemetry inline-flex min-h-8 items-center gap-1 px-2.5 text-xs transition-colors ${
                  measureAxis === "height"
                    ? "bg-[#E6A85C]/16 text-[#E6A85C]"
                    : "text-[#A39E95] hover:text-[#F4F0E8]"
                }`}
              >
                <Ruler className="size-3.5" aria-hidden="true" />
                <span>站立高度</span>
              </button>
              <button
                type="button"
                data-testid="scale-axis-span"
                aria-pressed={measureAxis === "span"}
                onClick={() => {
                  observatoryAudio.playDetent(640, 0.02);
                  setMeasureAxis("span");
                }}
                className={`font-telemetry inline-flex min-h-8 items-center gap-1 border-l border-[#F4F0E8]/14 px-2.5 text-xs transition-colors ${
                  measureAxis === "span"
                    ? "bg-[#E6A85C]/16 text-[#E6A85C]"
                    : "text-[#A39E95] hover:text-[#F4F0E8]"
                }`}
              >
                <Maximize2 className="size-3.5" aria-hidden="true" />
                <span>展开跨度</span>
              </button>
            </div>

            {/* Everyday Reference Selector (wraps cleanly on < sm so active default ref is never clipped!) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {EVERYDAY_REFS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={showRef && refId === r.id}
                  onClick={() => {
                    observatoryAudio.playDetent(520, 0.02);
                    if (showRef && refId === r.id) setShowRef(false);
                    else {
                      setRefId(r.id);
                      setShowRef(true);
                    }
                  }}
                  className={`btn-tactile font-telemetry inline-flex min-h-8 shrink-0 items-center gap-1 border px-2 py-1 text-[11px] whitespace-nowrap ${
                    showRef && refId === r.id
                      ? "border-[#E6A85C]/65 bg-[#E6A85C]/12 text-[#E6A85C]"
                      : "border-[#F4F0E8]/12 text-[#8E8981] hover:border-[#F4F0E8]/30 hover:text-[#F4F0E8]"
                  }`}
                >
                  {r.id === "astronaut" && (
                    <User className="size-3" aria-hidden="true" />
                  )}
                  <span>{r.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile-first ordering: 3D Chamber sits right above the fold on < sm; slot selectors sit cleanly above on >= sm */}
        <div className="flex flex-col">
          {/* 3 Craft Slot Selectors */}
          <div className="order-2 mt-5 grid grid-cols-1 gap-3 sm:order-1 sm:grid-cols-3 sm:gap-5">
            {([0, 1, 2] as const).map((slotIdx) => {
              const slot = SLOT_COLORS[slotIdx];
              return (
                <div key={slot.label} className="min-w-0">
                  <label
                    htmlFor={`scale-slot-${slotIdx}`}
                    className="font-telemetry mb-1.5 flex items-center gap-2 text-[11px] text-[#8E8981]"
                  >
                    <span
                      className="inline-block size-1.5 rounded-full"
                      style={{ backgroundColor: slot.color }}
                      aria-hidden="true"
                    />
                    <span>{slot.label}</span>
                  </label>
                  <Select
                    value={scaleIds[slotIdx]}
                    onValueChange={(val) => {
                      if (val) {
                        observatoryAudio.playDetent(580, 0.02);
                        onChangeScaleSlot(slotIdx, val);
                      }
                    }}
                  >
                    <SelectTrigger
                      id={`scale-slot-${slotIdx}`}
                      className="h-9 w-full rounded-none border-x-0 border-t-0 border-b border-[#F4F0E8]/22 bg-transparent px-0 text-xs text-[#F4F0E8] hover:border-[#E6A85C]"
                    >
                      <SelectValue>{picked[slotIdx].name}</SelectValue>
                    </SelectTrigger>
                    <SelectContent
                      data-lenis-prevent
                      className="rounded-none border border-[#F4F0E8]/16 bg-[#111318] text-[#F4F0E8]"
                    >
                      <SelectGroup>
                        {SPACECRAFT.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}（高 {c.heightM}m · 展 {c.spanM}m）
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              );
            })}
          </div>

          {/* =================================================================
              MUSEUM DARKROOM 3D TRUE-SCALE EXHIBITION CHAMBER (ZERO SVGs!)
              ================================================================= */}
          <div className="leica-brackets studio-chamber relative order-1 mt-5 px-3 pt-10 pb-6 sm:order-2 sm:mt-6 sm:px-7 sm:pt-12">
            <div
              aria-hidden="true"
              className="leica-brackets-inner pointer-events-none absolute inset-0 z-30"
            />

            <div ref={stageRef} className="relative w-full">
              {measureAxis === "height" ? (
                /* -----------------------------------------------------------
                   MODE A: STRICT 1:1 VERTICAL ELEVATION STUDIO
                   All 3D plates + Y-axis ticks + 1.75 m astronaut line use
                   the EXACT SAME `heightPxPerMeter`!
                   ----------------------------------------------------------- */
                <>
                  <div
                    data-testid="scale-height-stage"
                    style={{ height: `${activeChartH}px` }}
                    className="relative w-full"
                  >
                    {/* Exact 1:1 Horizontal Metric Elevation Hairlines */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                    >
                      {[1, 0.75, 0.5, 0.25, 0].map((tick) => {
                        const tickValM = maxDatumM * tick;
                        const bottomPx = tickValM * heightPxPerMeter;
                        return (
                          <div
                            key={tick}
                            style={{ bottom: `${bottomPx.toFixed(1)}px` }}
                            className={`absolute inset-x-0 flex items-center ${
                              tick === 0
                                ? "border-b border-[#E6A85C]/50"
                                : "border-b border-dashed border-[#F4F0E8]/10"
                            }`}
                          >
                            <span className="font-telemetry -translate-y-2 bg-[#0A0C10]/92 pr-2 text-[11px] whitespace-nowrap text-[#8E8981]">
                              {tick === 1
                                ? maxDatumM.toFixed(1)
                                : tickValM.toFixed(tickPrecision)}
                              &nbsp;m
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Exact 1.75 m Astronaut Optical Reference Line */}
                    {showHumanLine && (
                      <div
                        aria-hidden="true"
                        data-testid="scale-human-line"
                        style={{
                          bottom: `${humanBottomPx.toFixed(1)}px`,
                          left: `${axisGutter}px`,
                        }}
                        className="pointer-events-none absolute right-0 z-20 border-t border-dashed border-[#E6A85C]/80"
                      >
                        <span className="font-telemetry absolute right-1 -top-6 inline-block text-right text-[11px] whitespace-nowrap text-[#E6A85C]">
                          <span className="bg-[#0A0C10]/95 px-2 py-0.5">
                            <span className="sm:hidden">1.75 m 宇航员</span>
                            <span className="hidden sm:inline">
                              1.75 m 宇航员身高参考线
                            </span>
                          </span>
                        </span>
                      </div>
                    )}

                    {/* Strictly Flush-Grounded 1:1 3D Studio Plates */}
                    <div
                      style={{
                        paddingLeft: `${axisGutter}px`,
                        columnGap: `${colGap}px`,
                        gridTemplateColumns,
                      }}
                      className="absolute inset-0 z-10 grid"
                    >
                      {heightEntries.map((entry) => {
                        const trueH = entry.valM * heightPxPerMeter;
                        const renderH = Math.max(8, trueH);
                        const renderW = renderH * entry.ar;
                        const isMicro = trueH < 16;

                        if (entry.kind === "craft" && entry.craft) {
                          const craft = entry.craft;
                          const slot = SLOT_COLORS[entry.slotIdx];
                          return (
                            <button
                              key={entry.key}
                              type="button"
                              onClick={() => onInspectCraft(craft)}
                              aria-label={`查看 ${craft.name}（站立高 ${entry.valM} 米）完整工程参数与实拍图`}
                              className="group relative h-full min-h-0 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                            >
                              <div
                                style={{ height: `${renderH.toFixed(1)}px` }}
                                className="absolute inset-x-0 bottom-0 flex items-end justify-center transition-[height] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
                              >
                                <div
                                  style={{ color: slot.color }}
                                  className="font-telemetry pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 text-center text-[11px] font-medium whitespace-nowrap sm:text-xs"
                                >
                                  {entry.valM.toFixed(1)}&nbsp;m
                                  {isMicro ? " ·微" : ""}
                                </div>
                                <span
                                  aria-hidden="true"
                                  style={{ backgroundColor: slot.color }}
                                  className="pointer-events-none absolute top-0 bottom-0 left-1/2 w-px -translate-x-1/2 opacity-15"
                                />
                                <div
                                  aria-hidden="true"
                                  className="pointer-events-none absolute inset-x-2 bottom-0 h-2.5 rounded-full bg-[#E6A85C]/12 blur-md transition-opacity duration-200 group-hover:opacity-100"
                                />
                                <img
                                  src={entry.plate.src}
                                  alt={`${craft.name} 三维实物棚拍立面`}
                                  width={entry.plate.w}
                                  height={entry.plate.h}
                                  data-scale-item={craft.id}
                                  style={{
                                    height: `${renderH.toFixed(1)}px`,
                                    width: `${renderW.toFixed(1)}px`,
                                  }}
                                  className="relative z-10 block shrink-0 object-contain object-bottom drop-shadow-[0_12px_22px_rgba(0,0,0,0.88)] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:-translate-y-1 group-hover:scale-[1.025] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 motion-reduce:group-hover:scale-100"
                                />
                              </div>
                            </button>
                          );
                        }

                        // Everyday 3D Reference Column
                        return (
                          <div
                            key={entry.key}
                            className="relative h-full min-h-0 min-w-0 opacity-95"
                          >
                            <div
                              style={{ height: `${renderH.toFixed(1)}px` }}
                              className="absolute inset-x-0 bottom-0 flex items-end justify-center transition-[height] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none"
                            >
                              {!showHumanLine && (
                                <div className="font-telemetry pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 text-[11px] whitespace-nowrap text-[#E6A85C]">
                                  {entry.valM.toFixed(
                                    refId === "astronaut" ? 2 : 1
                                  )}
                                  &nbsp;m
                                </div>
                              )}
                              <img
                                src={entry.plate.src}
                                alt={`${activeRef.shortName} 三维尺度参照`}
                                width={entry.plate.w}
                                height={entry.plate.h}
                                data-scale-ref={activeRef.id}
                                style={{
                                  height: `${renderH.toFixed(1)}px`,
                                  width: `${renderW.toFixed(1)}px`,
                                }}
                                className="relative z-10 block shrink-0 object-contain object-bottom drop-shadow-[0_12px_22px_rgba(0,0,0,0.88)]"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Obsidian Plinth Reflection + Ground Baseline Captions */}
                  <div
                    aria-hidden="true"
                    className="h-3 bg-gradient-to-b from-[#E6A85C]/[0.06] to-transparent"
                  />
                  <div
                    style={{
                      paddingLeft: `${axisGutter}px`,
                      columnGap: `${colGap}px`,
                      gridTemplateColumns,
                    }}
                    className="mt-1 grid text-center"
                  >
                    {heightEntries.map((entry) =>
                      entry.kind === "craft" && entry.craft ? (
                        <div key={`${entry.key}-lbl`} className="min-w-0">
                          <div className="line-clamp-2 text-[11px] leading-tight font-medium text-[#F4F0E8] sm:truncate sm:text-sm">
                            {entry.craft.name}
                          </div>
                          <div className="font-telemetry mt-0.5 text-[10.5px] leading-tight text-[#8E8981] sm:truncate sm:text-[11px]">
                            <span>{entry.craft.year}</span>
                            <span className="hidden sm:inline"> · </span>
                            <span className="block sm:inline">
                              {formatMass(entry.craft.massKg)}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div key={`${entry.key}-lbl`} className="min-w-0">
                          <div className="line-clamp-2 text-[11px] leading-tight font-medium text-[#E6A85C] sm:truncate sm:text-sm">
                            {activeRef.shortName}
                          </div>
                          <div className="font-telemetry mt-0.5 truncate text-[10.5px] text-[#8E8981] sm:text-[11px]">
                            现实参照
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </>
              ) : (
                /* -----------------------------------------------------------
                   MODE B: TRUE HORIZONTAL 1:1 WINGSPAN CALIPER GALLERY
                   Shared horizontal metric ruler 0 m -> maxDatumM; every craft
                   spans its EXACT proportional width from the 0 m brass line!
                   ----------------------------------------------------------- */
                <div
                  data-testid="scale-span-stage"
                  className="space-y-3"
                >
                  {/* Top Horizontal Metric Caliper Ruler */}
                  <div className="flex items-end justify-between gap-6">
                    <div
                      style={{
                        paddingLeft: isCompact ? 0 : `${spanLabelW + 24}px`,
                      }}
                      className="min-w-0"
                    >
                      <div
                        style={{ width: `${spanRulerW}px` }}
                        className="relative h-6 border-b border-[#E6A85C]/50"
                      >
                        {(spanRulerW < 270
                          ? [0, 0.5, 1]
                          : [0, 0.25, 0.5, 0.75, 1]
                        ).map((t) => {
                          const val = maxDatumM * t;
                          const xPx = spanRulerW * t;
                          return (
                            <div
                              key={t}
                              style={{ left: `${xPx.toFixed(1)}px` }}
                              className={`absolute bottom-0 flex flex-col ${
                                t === 1
                                  ? "-translate-x-full items-end"
                                  : t === 0
                                    ? "items-start"
                                    : "-translate-x-1/2 items-center"
                              }`}
                            >
                              <span className="font-telemetry pb-1 text-[11px] whitespace-nowrap text-[#8E8981]">
                                {t === 1
                                  ? maxDatumM.toFixed(1)
                                  : val.toFixed(tickPrecision)}
                                &nbsp;m
                              </span>
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-px bg-[#E6A85C]/65"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <span className="font-telemetry hidden pb-1 text-[11px] tracking-[0.08em] text-[#8E8981] xl:inline">
                      1:1 HORIZONTAL CALIPER · 比例条对照
                    </span>
                  </div>

                  {/* Stacked Horizontal 1:1 Specimen Caliper Lanes */}
                  <div className="divide-y divide-[#F4F0E8]/9 border-y border-[#F4F0E8]/10">
                    {spanEntries.map((entry) => {
                      const trueSpanW = Math.max(
                        18,
                        entry.spanM * spanPxPerMeter
                      );
                      const pctOfMax = (entry.spanM / maxDatumM) * 100;
                      const isSlenderVertical = entry.ar < 0.55;
                      const plateH = isSlenderVertical
                        ? Math.min(110, Math.max(52, trueSpanW / entry.ar))
                        : Math.max(18, trueSpanW / entry.ar);
                      const plateW = isSlenderVertical
                        ? plateH * entry.ar
                        : trueSpanW;

                      const laneContent = (
                        <div className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:gap-6">
                          {/* Left Dossier Column */}
                          <div
                            style={
                              isCompact ? undefined : { width: `${spanLabelW}px` }
                            }
                            className="shrink-0 text-left"
                          >
                            <div className="flex items-center justify-between gap-2 sm:block">
                              <div className="flex items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  style={{ backgroundColor: entry.color }}
                                  className="inline-block size-1.5 shrink-0 rounded-full"
                                />
                                <span
                                  className={`truncate text-sm font-medium ${
                                    entry.kind === "ref"
                                      ? "text-[#E6A85C]"
                                      : "text-[#F4F0E8]"
                                  }`}
                                >
                                  {entry.name}
                                </span>
                              </div>
                              <div
                                style={{ color: entry.color }}
                                className="font-telemetry text-xs font-medium whitespace-nowrap sm:mt-0.5"
                              >
                                {entry.spanM.toFixed(
                                  entry.kind === "ref" && refId === "astronaut"
                                    ? 2
                                    : 1
                                )}
                                &nbsp;m · {pctOfMax.toFixed(0)}%
                              </div>
                            </div>
                            <div className="font-telemetry mt-0.5 text-[11px] text-[#8E8981]">
                              {entry.sub}
                            </div>
                          </div>

                          {/* Center 1:1 Horizontal 3D Caliper Track (0 m left origin!) */}
                          <div className="relative shrink-0 overflow-visible">
                            <div
                              style={{ width: `${spanRulerW}px` }}
                              className="relative"
                            >
                              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                                <span
                                  key={t}
                                  aria-hidden="true"
                                  style={{
                                    left: `${(spanRulerW * t).toFixed(1)}px`,
                                  }}
                                  className={`pointer-events-none absolute -top-2.5 -bottom-2.5 w-px ${
                                    t === 0
                                      ? "bg-[#E6A85C]/45"
                                      : "bg-[#F4F0E8]/7"
                                  }`}
                                />
                              ))}

                              <div
                                style={{ width: `${trueSpanW.toFixed(1)}px` }}
                                className="relative z-10 flex flex-col items-start"
                              >
                                <div className="mb-1.5 flex w-full items-center">
                                  <span
                                    aria-hidden="true"
                                    style={{ backgroundColor: entry.color }}
                                    className="h-2 w-px opacity-75"
                                  />
                                  <span
                                    aria-hidden="true"
                                    style={{ backgroundColor: entry.color }}
                                    className="h-px flex-1 opacity-45"
                                  />
                                  <span
                                    aria-hidden="true"
                                    style={{ backgroundColor: entry.color }}
                                    className="h-2 w-px opacity-75"
                                  />
                                </div>

                                <div className="flex w-full items-center justify-center">
                                  <img
                                    src={entry.plate.src}
                                    alt={`${entry.name} 三维水平跨度棚拍`}
                                    width={entry.plate.w}
                                    height={entry.plate.h}
                                    data-scale-span-item={
                                      entry.kind === "craft" && entry.craft
                                        ? entry.craft.id
                                        : `ref-${activeRef.id}`
                                    }
                                    style={{
                                      width: `${plateW.toFixed(1)}px`,
                                      height: `${plateH.toFixed(1)}px`,
                                    }}
                                    className="block shrink-0 object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.88)] transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:scale-[1.02] motion-reduce:transition-none"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Right Wide-Desktop Normalized Ratio Bar (fills wide studio space purposefully!) */}
                          <div className="hidden min-w-0 flex-1 flex-col gap-1.5 border-l border-[#F4F0E8]/8 pl-6 xl:flex">
                            <div className="font-telemetry flex items-baseline justify-between text-[11px]">
                              <span className="text-[#8E8981]">
                                占当前基准标尺
                              </span>
                              <span style={{ color: entry.color }}>
                                {pctOfMax.toFixed(1)}%
                              </span>
                            </div>
                            <div className="h-[3px] w-full bg-[#F4F0E8]/10">
                              <div
                                style={{
                                  width: `${Math.min(100, pctOfMax).toFixed(1)}%`,
                                  backgroundColor: entry.color,
                                }}
                                className="h-full"
                              />
                            </div>
                            <div className="font-telemetry text-[11px] text-[#8E8981]">
                              {entry.kind === "craft" && entry.craft
                                ? `站立高 ${entry.craft.heightM.toFixed(1)} m · 跨度 ${entry.spanM.toFixed(1)} m`
                                : activeRef.spanNote}
                            </div>
                          </div>
                        </div>
                      );

                      return entry.kind === "craft" && entry.craft ? (
                        <button
                          key={entry.key}
                          type="button"
                          onClick={() => onInspectCraft(entry.craft!)}
                          aria-label={`查看 ${entry.name}（展开跨度 ${entry.spanM} 米）完整工程参数与实拍图`}
                          className="group block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                        >
                          {laneContent}
                        </button>
                      ) : (
                        <div key={entry.key} className="opacity-95">
                          {laneContent}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {showRef && !showRefItem && (
                <div className="font-telemetry mt-4 border-t border-[#F4F0E8]/9 pt-3 text-xs text-[#A39E95]">
                  <span className="text-[#E6A85C]">{activeRef.label} 参考：</span>
                  在当前 {maxDatumM.toFixed(1)} m 标尺下仅占约{" "}
                  {refRatioPct.toFixed(1)}% （约为 {tallestCraft.name} 的 1/
                  {Math.max(1, Math.round(metricOf(tallestCraft) / refMetricM))}
                  ），可切换「波音 737 / 35层大楼」或「火星探测器家族」直观对比。
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Clean Hairline Engineering Comparison Ledger */}
        <div className="mt-7 overflow-x-auto border-t border-[#F4F0E8]/10 pt-4">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="font-telemetry border-b border-[#F4F0E8]/14 text-xs text-[#8E8981]">
                <th scope="col" className="py-2.5 pr-3 font-medium">
                  槽位 / 机型
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  站立高
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  展开跨度
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  起飞质量
                </th>
                <th scope="col" className="px-3 py-2.5 font-medium">
                  相对基准 01
                </th>
                <th scope="col" className="py-2.5 pl-3 text-right font-medium">
                  核验实拍
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F0E8]/8">
              {picked.map((craft, i) => {
                const hRatioNum =
                  craft.heightM / Math.max(baseCraft.heightM, 0.1);
                const mRatioNum =
                  craft.massKg / Math.max(baseCraft.massKg, 1);
                const hRatio =
                  hRatioNum < 0.001
                    ? "<0.001"
                    : hRatioNum < 0.01
                      ? hRatioNum.toFixed(3)
                      : hRatioNum.toFixed(2);
                const mRatio =
                  mRatioNum < 0.001
                    ? "<0.001"
                    : mRatioNum < 0.01
                      ? mRatioNum.toFixed(3)
                      : mRatioNum.toFixed(2);
                return (
                  <tr key={`${craft.id}-row-${i}`} className="text-[#F4F0E8]">
                    <td className="py-3 pr-3 font-medium whitespace-nowrap">
                      <span
                        className="mr-2 inline-block size-1.5 rounded-full align-middle"
                        style={{ backgroundColor: SLOT_COLORS[i].color }}
                        aria-hidden="true"
                      />
                      {craft.name}
                    </td>
                    <td className="font-telemetry px-3 py-3 whitespace-nowrap">
                      {craft.heightM.toFixed(1)}&nbsp;m
                    </td>
                    <td className="font-telemetry px-3 py-3 whitespace-nowrap text-[#A39E95]">
                      {craft.spanM.toFixed(1)}&nbsp;m
                    </td>
                    <td className="font-telemetry px-3 py-3 whitespace-nowrap">
                      {formatMass(craft.massKg)}
                    </td>
                    <td className="font-telemetry px-3 py-3 whitespace-nowrap text-[#E6A85C]">
                      {i === 0
                        ? "1.00× 基准"
                        : `高 ${hRatio}× · 质 ${mRatio}×`}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectCraft(craft)}
                        className="inline-flex items-center gap-0.5 text-xs text-[#E6A85C] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                      >
                        <span>看实拍与剖面</span>
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Minimal Cross-Hall Jump Strip */}
        <div className="mt-7 flex flex-wrap items-center gap-5 border-t border-[#F4F0E8]/9 pt-5 text-xs">
          <a
            href={buildPageHref("signal", {
              from: entrySource,
              target: "mars-avg",
            })}
            onClick={makeNavClick("signal", { target: "mars-avg" })}
            className="btn-tactile inline-flex min-h-10 items-center gap-2 bg-[#B8321A] px-5 font-medium text-[#FAF7F0] hover:bg-[#CC3A20]"
          >
            <Radio className="size-3.5" aria-hidden="true" />
            <span>前往光速通信与延迟遥控</span>
          </a>
          <a
            href={buildPageHref("atlas", { from: entrySource })}
            onClick={makeNavClick("atlas")}
            className="inline-flex items-center gap-1.5 text-[#E6A85C] hover:text-[#F4F0E8]"
          >
            <Compass className="size-3.5" aria-hidden="true" />
            <span>太阳系轨道演进与霍曼发射窗</span>
          </a>
          <a
            href={buildPageHref("catalog", { from: entrySource })}
            onClick={makeNavClick("catalog")}
            className="inline-flex items-center gap-1 text-[#A39E95] hover:text-[#F4F0E8]"
          >
            <span>浏览 18 款暗房标本灯箱</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

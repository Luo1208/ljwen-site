import { useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Crosshair,
  ExternalLink,
  Ruler,
} from "lucide-react";
import {
  SPEED_OF_LIGHT_KM_S,
  type SpacecraftRecord,
  formatDistanceKm,
  formatLightTime,
  formatMass,
} from "@/data/spacecraft";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";

interface SpecimenSheetProps {
  craft: SpacecraftRecord | null;
  onClose: () => void;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onAddToScale: (id: string) => void;
}

export function SpecimenSheet({
  craft,
  onClose,
  isSaved,
  onToggleSave,
  onAddToScale,
}: SpecimenSheetProps) {
  const [subState, setSubState] = useState<{
    craftId: string;
    idx: number;
  } | null>(null);

  const rawIdx = craft && subState?.craftId === craft.id ? subState.idx : 0;
  const safeIdx = craft && rawIdx < craft.subsystems.length ? rawIdx : 0;
  const activeSub = craft?.subsystems[safeIdx];

  return (
    <Sheet
      open={Boolean(craft)}
      onOpenChange={(open) => {
        if (!open) {
          setSubState(null);
          onClose();
        }
      }}
    >
      <SheetContent
        side="right"
        data-lenis-prevent
        className="w-full border-l border-[#F4F0E8]/12 bg-[#0B0C10] p-0 text-[#F4F0E8] sm:max-w-xl"
      >
        {craft && (
          <ScrollArea data-lenis-prevent className="h-dvh">
            <div className="p-5 pb-12 sm:p-6">
              <SheetHeader className="p-0 pr-10 text-left">
                <SheetTitle className="font-display text-3xl font-medium text-[#F4F0E8]">
                  {craft.name}
                </SheetTitle>
                <div className="font-telemetry mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#E6A85C]">
                  <span>{craft.code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{craft.agencyLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    RA {craft.ra} / DEC {craft.dec}
                  </span>
                </div>
                <SheetDescription className="mt-2 text-sm leading-relaxed text-[#A39E95]">
                  <span translate="no">{craft.enName}</span> — {craft.summary}
                </SheetDescription>
              </SheetHeader>

              {/* Verified Archival Plate with Leica Corner Brackets */}
              <div className="mt-5">
                <div className="leica-brackets relative aspect-[16/10] w-full bg-[#08090C] p-1.5">
                  <div
                    aria-hidden="true"
                    className="leica-brackets-inner pointer-events-none absolute inset-0 z-20"
                  />
                  <div className="relative size-full overflow-hidden">
                    <img
                      src={craft.image}
                      alt={`${craft.name}（${craft.imageKindLabel}）：${craft.imageSubject}`}
                      width={craft.imageWidth}
                      height={craft.imageHeight}
                      style={{ objectPosition: craft.imagePosition }}
                      className="size-full object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08090C]/70 via-transparent to-transparent"
                    />
                  </div>
                </div>

                {/* Honest Plate Subject Caption */}
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-telemetry shrink-0 ${
                      craft.imageKind === "photo"
                        ? "text-[#8E8981]"
                        : "text-[#E6A85C]"
                    }`}
                  >
                    [{craft.imageKindLabel}]
                  </span>
                  <span className="text-[#D8D3C9]">{craft.imageSubject}</span>
                </div>

                {/* Subsystem Selector Tabs */}
                <div className="mt-5 border-t border-[#F4F0E8]/10 pt-4">
                  <div className="font-telemetry mb-2.5 text-[11px] text-[#8E8981]">
                    分系统结构解析（选择编号查看原理）
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {craft.subsystems.map((sub, idx) => {
                      const selected = idx === safeIdx;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            setSubState({ craftId: craft.id, idx })
                          }
                          className={`btn-tactile inline-flex min-h-8 items-center gap-1.5 border px-2.5 py-1 text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C] ${
                            selected
                              ? "border-[#E6A85C]/70 bg-[#E6A85C]/12 text-[#F4F0E8]"
                              : "border-[#F4F0E8]/12 text-[#A39E95] hover:border-[#F4F0E8]/35 hover:text-[#F4F0E8]"
                          }`}
                        >
                          <Crosshair
                            className="size-3 text-[#E6A85C]"
                            aria-hidden="true"
                          />
                          <span>
                            0{idx + 1} {sub.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {activeSub && (
                    <div className="mt-3.5 border border-[#E6A85C]/28 bg-[#E6A85C]/[0.05] px-3.5 py-2.5">
                      <div className="text-sm font-medium text-[#E6A85C]">
                        0{safeIdx + 1} · {activeSub.name}
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-[#D8D3C9]">
                        {activeSub.desc}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Action Bar */}
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onToggleSave(craft.id)}
                  className={`btn-tactile inline-flex min-h-10 flex-1 items-center justify-center gap-2 px-4 py-2 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C] ${
                    isSaved
                      ? "border border-[#E6A85C]/60 bg-[#E6A85C]/12 text-[#E6A85C]"
                      : "bg-[#B8321A] text-[#FAF7F0] hover:bg-[#CC3A20]"
                  }`}
                >
                  {isSaved ? (
                    <BookmarkCheck className="size-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Bookmark className="size-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isSaved ? "已收藏至档案夹" : "加入研读档案夹"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddToScale(craft.id);
                    onClose();
                  }}
                  className="btn-tactile inline-flex min-h-10 items-center justify-center gap-2 border border-[#F4F0E8]/16 px-4 py-2 text-sm whitespace-nowrap text-[#F4F0E8] hover:border-[#E6A85C]/65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                >
                  <Ruler className="size-4 shrink-0 text-[#E6A85C]" aria-hidden="true" />
                  <span>带入三维尺度对比</span>
                </button>
              </div>

              <Separator className="my-6 bg-[#F4F0E8]/10" />

              {/* Core Telemetry Summary (Borderless Hairline Grid) */}
              <div className="grid grid-cols-2 gap-4">
                <div className="border-t border-[#F4F0E8]/12 pt-2.5">
                  <div className="font-telemetry text-[11px] text-[#8E8981]">
                    首飞年份
                  </div>
                  <div className="font-telemetry mt-0.5 text-base font-medium text-[#F4F0E8]">
                    {craft.year}
                  </div>
                </div>
                <div className="border-t border-[#F4F0E8]/12 pt-2.5">
                  <div className="font-telemetry text-[11px] text-[#8E8981]">
                    特征尺高
                  </div>
                  <div className="font-telemetry mt-0.5 text-base font-medium text-[#F4F0E8]">
                    {craft.heightM}&nbsp;m
                  </div>
                </div>
                <div className="border-t border-[#F4F0E8]/12 pt-2.5">
                  <div className="font-telemetry text-[11px] text-[#8E8981]">
                    起飞质量
                  </div>
                  <div className="font-telemetry mt-0.5 text-base font-medium text-[#F4F0E8]">
                    {formatMass(craft.massKg)}
                  </div>
                </div>
                <div className="border-t border-[#F4F0E8]/12 pt-2.5">
                  <div className="font-telemetry text-[11px] text-[#8E8981]">
                    参考单程光时
                  </div>
                  <div className="font-telemetry mt-0.5 text-base font-medium text-[#E6A85C]">
                    {formatLightTime(craft.distanceKm / SPEED_OF_LIGHT_KM_S)}
                  </div>
                </div>
              </div>

              {/* Engineering Spec Table */}
              <div className="mt-6">
                <h3 className="font-display text-lg font-medium text-[#F4F0E8]">
                  核心工程规格表
                </h3>
                <table className="mt-3 w-full border-collapse text-sm">
                  <tbody className="divide-y divide-[#F4F0E8]/9 border-y border-[#F4F0E8]/14">
                    <tr>
                      <td className="py-2.5 pr-4 text-[#A39E95]">主要目标天体</td>
                      <td className="py-2.5 text-right text-[#F4F0E8]">
                        {craft.destination} ({formatDistanceKm(craft.distanceKm)})
                      </td>
                    </tr>
                    {craft.specs.map(([k, v]) => (
                      <tr key={k}>
                        <td className="py-2.5 pr-4 text-[#A39E95]">{k}</td>
                        <td className="font-telemetry py-2.5 text-right text-[#F4F0E8]">
                          {v}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mission Milestones */}
              <div className="mt-6">
                <h3 className="font-display text-lg font-medium text-[#F4F0E8]">
                  任务里程碑纪要
                </h3>
                <ol className="mt-3 flex flex-col gap-3 border-l border-[#F4F0E8]/14 pl-4">
                  {craft.milestones.map(([date, desc]) => (
                    <li key={`${date}-${desc}`} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 -left-[20.5px] size-2 rounded-full bg-[#E6A85C]"
                      />
                      <div className="font-telemetry text-xs text-[#E6A85C]">
                        {date}
                      </div>
                      <div className="mt-0.5 text-sm leading-relaxed text-[#D8D3C9]">
                        {desc}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Provenance Footer */}
              <dl className="font-telemetry mt-6 grid grid-cols-1 gap-1.5 border-t border-[#F4F0E8]/10 pt-4 text-xs text-[#8E8981]">
                <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                  <dt>图版性质 / 任务</dt>
                  <dd className="text-right text-[#D8D3C9]">
                    {craft.imageKindLabel} · {craft.imageMission}
                  </dd>
                </div>
                <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                  <dt>署名与出处</dt>
                  <dd className="text-right text-[#D8D3C9]">
                    {craft.imageAttribution}
                  </dd>
                </div>
                <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
                  <dt>许可协议</dt>
                  <dd className="text-right text-[#E6A85C]">
                    {craft.imageLicense}
                  </dd>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 pt-1">
                  <span>公开科普参考参数</span>
                  <a
                    href={craft.imageSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#E6A85C] underline underline-offset-4 hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                  >
                    <span>核验原始图源</span>
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                </div>
              </dl>
            </div>
          </ScrollArea>
        )}
      </SheetContent>
    </Sheet>
  );
}

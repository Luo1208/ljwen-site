import { useState } from "react";
import { ArrowUpRight, RotateCcw, Trash2 } from "lucide-react";
import {
  SPACECRAFT,
  type SpacecraftRecord,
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

interface DossierSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  savedIds: string[];
  notes: Record<string, string>;
  onUpdateNote: (id: string, text: string) => void;
  onToggleSave: (id: string) => void;
  onClearAll: () => void;
  onRestoreIds: (ids: string[]) => void;
  onInspect: (craft: SpacecraftRecord) => void;
}

export function DossierSheet({
  open,
  onOpenChange,
  savedIds,
  notes,
  onUpdateNote,
  onToggleSave,
  onClearAll,
  onRestoreIds,
  onInspect,
}: DossierSheetProps) {
  const [undoBackup, setUndoBackup] = useState<string[] | null>(null);

  const savedCrafts = savedIds
    .map((id) => SPACECRAFT.find((c) => c.id === id))
    .filter((c): c is SpacecraftRecord => Boolean(c));

  const agencyCounts = savedCrafts.reduce<Record<string, number>>((acc, c) => {
    acc[c.agency] = (acc[c.agency] || 0) + 1;
    return acc;
  }, {});
  const agencyEntries = Object.entries(agencyCounts).sort((a, b) => b[1] - a[1]);

  const handleClear = () => {
    setUndoBackup(savedIds);
    onClearAll();
  };

  const handleUndo = () => {
    if (undoBackup) {
      onRestoreIds(undoBackup);
      setUndoBackup(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        data-lenis-prevent
        className="w-full border-l border-[#F4F0E8]/12 bg-[#0B0C10] p-0 text-[#F4F0E8] sm:max-w-lg"
      >
        <ScrollArea data-lenis-prevent className="h-dvh">
          <div className="p-5 pb-12 sm:p-6">
            <SheetHeader className="p-0 pr-10 text-left">
              <SheetTitle className="font-display text-3xl font-medium text-[#F4F0E8]">
                研读档案夹
              </SheetTitle>
              <SheetDescription className="mt-1.5 text-sm leading-relaxed text-[#A39E95]">
                已收藏的航天器标本与个人研读批注均自动保存在本地浏览器，刷新页面不丢失。
              </SheetDescription>
            </SheetHeader>

            {undoBackup && savedCrafts.length === 0 && (
              <div
                role="status"
                aria-live="polite"
                className="mt-5 flex items-center justify-between gap-3 border border-[#E6A85C]/35 bg-[#14161D] px-4 py-3 text-xs"
              >
                <span className="text-[#F4F0E8]">
                  已清空 {undoBackup.length} 条档案收藏
                </span>
                <button
                  type="button"
                  onClick={handleUndo}
                  className="btn-tactile inline-flex items-center gap-1 font-medium text-[#E6A85C] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  <span>撤销清空</span>
                </button>
              </div>
            )}

            {savedCrafts.length > 0 && (
              <div className="mt-5 border-t border-b border-[#F4F0E8]/10 py-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-telemetry text-xs text-[#A39E95]">
                    收藏机构分布（共 {savedCrafts.length} 款）
                  </span>
                  <button
                    type="button"
                    onClick={handleClear}
                    className="btn-tactile inline-flex items-center gap-1 px-1.5 py-0.5 text-xs text-[#8E8981] hover:text-[#E04A2F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    <span>清空全部</span>
                  </button>
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  {agencyEntries.map(([ag, count]) => (
                    <div key={ag} className="flex items-center gap-3 text-xs">
                      <span className="font-telemetry w-14 shrink-0 text-[#F4F0E8]">
                        {ag}
                      </span>
                      <div className="h-[3px] flex-1 bg-[#F4F0E8]/10">
                        <div
                          className="h-full bg-[#E6A85C]"
                          style={{
                            width: `${Math.round((count / savedCrafts.length) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="font-telemetry w-6 text-right text-[#E6A85C]">
                        {count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {savedCrafts.length === 0 ? (
              <div className="mt-8 border-t border-b border-[#F4F0E8]/10 px-5 py-12 text-center">
                <p className="font-display text-lg text-[#F4F0E8]">
                  档案夹暂无收藏标本
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#A39E95]">
                  在暗房标本灯箱中点击“收藏”，即可将感兴趣的深空探测器归档并记录研读笔记。
                </p>
              </div>
            ) : (
              <div className="mt-5 flex flex-col divide-y divide-[#F4F0E8]/10">
                {savedCrafts.map((craft) => (
                  <div key={craft.id} className="py-4">
                    <div className="flex items-start gap-3">
                      <div className="size-14 shrink-0 overflow-hidden bg-[#08090C]">
                        <img
                          src={craft.image}
                          alt=""
                          width={craft.imageWidth}
                          height={craft.imageHeight}
                          style={{ objectPosition: craft.imagePosition }}
                          className="size-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-telemetry text-[11px] text-[#E6A85C]">
                              {craft.code} · {craft.agency}
                            </div>
                            <h3 className="font-display truncate text-base font-medium text-[#F4F0E8]">
                              {craft.name}
                            </h3>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onOpenChange(false);
                                onInspect(craft);
                              }}
                              aria-label={`查看 ${craft.name} 完整档案`}
                              className="btn-tactile flex size-8 items-center justify-center text-[#A39E95] hover:text-[#E6A85C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                            >
                              <ArrowUpRight
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleSave(craft.id)}
                              aria-label={`移除收藏 ${craft.name}`}
                              className="btn-tactile flex size-8 items-center justify-center text-[#A39E95] hover:text-[#E04A2F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        <div className="font-telemetry mt-1 text-[11px] text-[#8E8981]">
                          {craft.year} · 高 {craft.heightM}&nbsp;m ·{" "}
                          {formatMass(craft.massKg)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3">
                      <label
                        htmlFor={`note-${craft.id}`}
                        className="font-telemetry mb-1 block text-[11px] text-[#8E8981]"
                      >
                        个人研读批注
                      </label>
                      <textarea
                        id={`note-${craft.id}`}
                        name={`note_${craft.id}`}
                        autoComplete="off"
                        rows={2}
                        value={notes[craft.id] ?? ""}
                        onChange={(e) => onUpdateNote(craft.id, e.target.value)}
                        placeholder="记录轨道力学笔记或公开参考链接…"
                        className="w-full resize-y border-b border-[#F4F0E8]/20 bg-[#08090C]/60 p-2 text-xs leading-relaxed text-[#F4F0E8] placeholder:text-[#8E8981] [overflow-wrap:anywhere] focus-visible:border-[#E6A85C] focus-visible:outline-none"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

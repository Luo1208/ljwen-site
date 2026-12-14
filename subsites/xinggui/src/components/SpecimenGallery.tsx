import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Compass,
  Radio,
  RotateCcw,
  Ruler,
  Search,
  X,
} from "lucide-react";
import {
  SPACECRAFT,
  plateSources,
  type SpacecraftRecord,
  formatMass,
} from "@/data/spacecraft";
import {
  type EntrySource,
  type PageId,
  buildPageHref,
  patchSearchParams,
} from "@/lib/navigation";
import { observatoryAudio } from "@/lib/audioEngine";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface SpecimenGalleryProps {
  onInspect: (craft: SpacecraftRecord) => void;
  onAddToScale: (craftId: string) => void;
  onLocateInAtlas: (craftId: string) => void;
  isSaved: (id: string) => boolean;
  onToggleSave: (id: string) => void;
  entrySource: EntrySource;
  onNavigate: (
    page: PageId,
    opts?: { target?: string | null; focus?: string | null }
  ) => void;
  urlSyncKey: number;
}

const zhCollator = new Intl.Collator("zh-CN-u-co-pinyin", { numeric: true });

const AGENCIES = [
  { value: "all", label: "全部" },
  { value: "CNSA", label: "CNSA" },
  { value: "NASA", label: "NASA" },
  { value: "ESA", label: "ESA" },
  { value: "JAXA", label: "JAXA" },
  { value: "JOINT", label: "国际合作" },
] as const;

const CATEGORIES = [
  "全部类别",
  "深空天文",
  "火星探测",
  "月球探测",
  "重型运载",
  "载人空间",
  "小天体探测",
] as const;

const SORTS = [
  { value: "featured", label: "策展推荐序" },
  { value: "year-desc", label: "首飞最新" },
  { value: "year-asc", label: "首飞最早" },
  { value: "height-desc", label: "尺高从高到低" },
  { value: "mass-desc", label: "质量从重到轻" },
  { value: "name-zh", label: "中文拼音序" },
] as const;

function readInitialParam(
  key: string,
  fallback: string,
  allowed?: readonly string[]
): string {
  try {
    const val = new URLSearchParams(window.location.search).get(key);
    if (!val) return fallback;
    if (allowed && !allowed.includes(val)) return fallback;
    return val;
  } catch {
    return fallback;
  }
}

export function SpecimenGallery({
  onInspect,
  onAddToScale,
  onLocateInAtlas,
  isSaved,
  onToggleSave,
  entrySource,
  onNavigate,
  urlSyncKey,
}: SpecimenGalleryProps) {
  const [query, setQuery] = useState(() => readInitialParam("q", ""));
  const [agency, setAgency] = useState(() =>
    readInitialParam(
      "agency",
      "all",
      AGENCIES.map((a) => a.value)
    )
  );
  const [category, setCategory] = useState(() =>
    readInitialParam("cat", "全部类别", CATEGORIES)
  );
  const [sortBy, setSortBy] = useState(() =>
    readInitialParam(
      "sort",
      "featured",
      SORTS.map((s) => s.value)
    )
  );

  const didMountFilters = useRef(false);
  const prevSyncKey = useRef(urlSyncKey);

  useEffect(() => {
    if (prevSyncKey.current !== urlSyncKey) {
      prevSyncKey.current = urlSyncKey;
      queueMicrotask(() => {
        setQuery(readInitialParam("q", ""));
        setAgency(
          readInitialParam(
            "agency",
            "all",
            AGENCIES.map((a) => a.value)
          )
        );
        setCategory(readInitialParam("cat", "全部类别", CATEGORIES));
        setSortBy(
          readInitialParam(
            "sort",
            "featured",
            SORTS.map((s) => s.value)
          )
        );
      });
    }
  }, [urlSyncKey]);

  useEffect(() => {
    if (!didMountFilters.current) {
      didMountFilters.current = true;
      return;
    }
    patchSearchParams({
      q: query.trim() || null,
      agency: agency === "all" ? null : agency,
      cat: category === "全部类别" ? null : category,
      sort: sortBy === "featured" ? null : sortBy,
    });
  }, [query, agency, category, sortBy]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = SPACECRAFT.filter((craft) => {
      if (agency !== "all" && craft.agency !== agency) return false;
      if (category !== "全部类别" && craft.category !== category) return false;
      if (!q) return true;
      const hay = [
        craft.code,
        craft.name,
        craft.enName,
        craft.agency,
        craft.agencyLabel,
        craft.category,
        craft.destination,
        craft.summary,
        craft.imageKindLabel,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "featured") {
        const rank = (id: string) => {
          const order = [
            "jwst",
            "tianwen1",
            "voyager1",
            "hubble",
            "saturn5",
            "tiangong",
          ];
          const idx = order.indexOf(id);
          return idx === -1 ? 99 : idx;
        };
        const diff = rank(a.id) - rank(b.id);
        return diff !== 0 ? diff : b.year - a.year;
      }
      if (sortBy === "year-desc") return b.year - a.year;
      if (sortBy === "year-asc") return a.year - b.year;
      if (sortBy === "height-desc") return b.heightM - a.heightM;
      if (sortBy === "mass-desc") return b.massKg - a.massKg;
      if (sortBy === "name-zh") return zhCollator.compare(a.name, b.name);
      return 0;
    });
    return sorted;
  }, [query, agency, category, sortBy]);

  const hasFilters =
    query.trim() !== "" ||
    agency !== "all" ||
    category !== "全部类别" ||
    sortBy !== "featured";

  const resetFilters = () => {
    observatoryAudio.playDetent(480, 0.025);
    setQuery("");
    setAgency("all");
    setCategory("全部类别");
    setSortBy("featured");
  };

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
      id="catalog"
      data-testid="catalog-page"
      className="relative flex-1 bg-[#08090C] py-6 sm:py-9 lg:py-10"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-7 lg:px-12">
        {/* Clean Editorial Header */}
        <div className="flex flex-col gap-3 border-b border-[#F4F0E8]/10 pb-5 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-medium tracking-[0.02em] text-[#F4F0E8] sm:text-4xl">
              暗房标本灯箱
            </h1>
            <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-[#A39E95]">
              18 款中外深空航天器核验影像接触印相；任意标本均可一键送入「轨道演进」锁定星盘，或载入「三维实物尺度室」1:1 同台陈列。
            </p>
          </div>
          <div
            aria-live="polite"
            className="font-telemetry shrink-0 text-xs tracking-[0.08em] text-[#E6A85C]"
          >
            PLATES {String(filtered.length).padStart(2, "0")} /{" "}
            {SPACECRAFT.length}
          </div>
        </div>

        {/* Minimal Single-Line Darkroom Filter Rail */}
        <div className="mt-5 flex flex-col gap-3 border-b border-[#F4F0E8]/9 pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="按航天机构筛选"
            className="flex flex-wrap items-center gap-4"
          >
            {AGENCIES.map((ag) => (
              <button
                key={ag.value}
                type="button"
                aria-pressed={agency === ag.value}
                onClick={() => {
                  observatoryAudio.playDetent(560, 0.02);
                  setAgency(ag.value);
                }}
                className={`btn-tactile font-telemetry relative pb-1 text-xs focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                  agency === ag.value
                    ? "font-medium text-[#F4F0E8]"
                    : "text-[#8E8981] hover:text-[#F4F0E8]"
                }`}
              >
                {ag.label}
                {agency === ag.value && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 left-0 h-[1.5px] bg-[#E6A85C]"
                  />
                )}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute top-1/2 left-0 size-3.5 -translate-y-1/2 text-[#8E8981]"
                aria-hidden="true"
              />
              <input
                id="specimen-search"
                name="q"
                type="search"
                autoComplete="off"
                spellCheck={false}
                aria-label="检索编号、型号或目标天体"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="检索：韦伯 / 天问 / 火星…"
                className="h-9 w-full border-b border-[#F4F0E8]/22 bg-transparent pr-7 pl-6 text-xs text-[#F4F0E8] placeholder:text-[#8E8981] focus-visible:border-[#E6A85C] focus-visible:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="清空检索关键词"
                  className="absolute top-1/2 right-0 flex size-6 -translate-y-1/2 items-center justify-center text-[#A39E95] hover:text-[#F4F0E8]"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto sm:items-center">
              <Select
                value={category}
                onValueChange={(val) => setCategory(val ?? "全部类别")}
              >
                <SelectTrigger
                  aria-label="筛选任务类别"
                  className="h-9 w-full rounded-none border-x-0 border-t-0 border-b border-[#F4F0E8]/22 bg-transparent px-0 text-xs text-[#F4F0E8] sm:w-28"
                >
                  <SelectValue>{category}</SelectValue>
                </SelectTrigger>
                <SelectContent
                  data-lenis-prevent
                  className="rounded-none border border-[#F4F0E8]/16 bg-[#111318] text-[#F4F0E8]"
                >
                  <SelectGroup>
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <Select
                value={sortBy}
                onValueChange={(val) => setSortBy(val ?? "featured")}
              >
                <SelectTrigger
                  aria-label="排序依据"
                  className="h-9 w-full rounded-none border-x-0 border-t-0 border-b border-[#F4F0E8]/22 bg-transparent px-0 text-xs text-[#F4F0E8] sm:w-28"
                >
                  <SelectValue>
                    {SORTS.find((s) => s.value === sortBy)?.label ?? "策展推荐序"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent
                  data-lenis-prevent
                  className="rounded-none border border-[#F4F0E8]/16 bg-[#111318] text-[#F4F0E8]"
                >
                  <SelectGroup>
                    {SORTS.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="btn-tactile inline-flex h-9 items-center gap-1 text-xs text-[#E6A85C] hover:text-[#F4F0E8]"
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                <span>重置</span>
              </button>
            )}
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="mt-10 border-t border-b border-[#F4F0E8]/10 px-6 py-16 text-center">
            <p className="font-display text-xl text-[#F4F0E8]">
              当前天球象限未检索到匹配标本
            </p>
            <p className="mt-2 text-sm text-[#A39E95]">
              请调整关键词、航天机构或任务类别，或一键恢复全部 18 款深空档案。
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="btn-tactile mt-5 inline-flex min-h-10 items-center gap-2 bg-[#B8321A] px-5 text-xs font-medium text-[#FAF7F0] hover:bg-[#CC3A20]"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>恢复全部 18 款标本</span>
            </button>
          </div>
        ) : (
          /* Archival Contact-Sheet Photographic Grid with Leica Corner Brackets */
          <div className="mt-8 grid grid-cols-1 gap-x-8 gap-y-11 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((craft, index) => {
              const saved = isSaved(craft.id);
              const isNonLivePhoto = craft.imageKind !== "photo";

              return (
                <article key={craft.id} className="group flex min-w-0 flex-col">
                  <div className="font-telemetry mb-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="tracking-[0.08em] text-[#E6A85C]">
                      {craft.code}{" "}
                      <span className="text-[#8E8981]">
                        · {craft.agency} · {craft.year}
                      </span>
                    </span>
                    <span
                      className={
                        isNonLivePhoto
                          ? "text-[10.5px] text-[#E6A85C]"
                          : "text-[#8E8981]"
                      }
                    >
                      {craft.imageKindLabel}
                    </span>
                  </div>

                  {/* Contact-Print Darkroom Frame (Leica 4-corner ticks, zero thick box border) */}
                  <button
                    type="button"
                    data-testid="inspect-craft-btn"
                    onClick={() => onInspect(craft)}
                    aria-label={`查看 ${craft.name} 完整工程参数与分系统剖面`}
                    className="leica-brackets relative block aspect-[16/10] w-full bg-[#0E1015] p-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C]"
                  >
                    <div
                      aria-hidden="true"
                      className="leica-brackets-inner pointer-events-none absolute inset-0 z-20"
                    />
                    <div className="relative size-full overflow-hidden">
                      <img
                        src={craft.image}
                        srcSet={plateSources(craft)}
                        sizes="(min-width: 1440px) 427px, (min-width: 1024px) calc((100vw - 160px) / 3), (min-width: 768px) calc((100vw - 88px) / 2), 100vw"
                        alt={`${craft.name}（${craft.imageKindLabel}）：${craft.imageSubject}`}
                        width={craft.imageWidth}
                        height={craft.imageHeight}
                        loading={index < 3 ? "eager" : "lazy"}
                        style={{ objectPosition: craft.imagePosition }}
                        className="size-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-[1.035] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08090C]/75 via-transparent to-transparent"
                      />
                      <span className="font-telemetry pointer-events-none absolute right-2.5 bottom-2 text-[10px] tracking-[0.06em] text-[#F4F0E8]/85">
                        {craft.epoch}
                      </span>
                    </div>
                  </button>

                  {/* Minimal Editorial Caption */}
                  <div className="mt-3.5 flex flex-1 flex-col">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-xl font-medium text-[#F4F0E8]">
                        {craft.name}
                      </h2>
                      <span className="font-telemetry shrink-0 text-[11px] text-[#8E8981]">
                        {craft.heightM.toFixed(1)}m · {formatMass(craft.massKg)}
                      </span>
                    </div>
                    <p
                      translate="no"
                      className="font-display text-xs italic text-[#8E8981]"
                    >
                      {craft.enName}
                    </p>
                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#A39E95]">
                      {craft.summary}
                    </p>

                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F4F0E8]/9 pt-2.5">
                      <div className="flex items-center gap-3.5 text-xs">
                        <button
                          type="button"
                          onClick={() => onInspect(craft)}
                          aria-label={`查阅 ${craft.name} 完整工程剖面`}
                          className="inline-flex items-center gap-0.5 font-medium text-[#E6A85C] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                        >
                          <span>剖面</span>
                          <ArrowUpRight className="size-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onLocateInAtlas(craft.id)}
                          aria-label={`在太阳系活星历中定位 ${craft.name}`}
                          className="inline-flex items-center gap-1 text-[#A39E95] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                        >
                          <Compass className="size-3" aria-hidden="true" />
                          <span>星盘</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddToScale(craft.id)}
                          aria-label={`将 ${craft.name} 带入三维实物尺度对比台`}
                          className="inline-flex items-center gap-1 text-[#A39E95] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C]"
                        >
                          <Ruler className="size-3" aria-hidden="true" />
                          <span>比尺</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleSave(craft.id)}
                        aria-label={
                          saved
                            ? `从研读档案夹移除 ${craft.name}`
                            : `收藏 ${craft.name} 到研读档案夹`
                        }
                        aria-pressed={saved}
                        className={`inline-flex items-center gap-1 text-xs focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                          saved
                            ? "text-[#E04A2F]"
                            : "text-[#8E8981] hover:text-[#E6A85C]"
                        }`}
                      >
                        {saved ? (
                          <BookmarkCheck className="size-3.5" aria-hidden="true" />
                        ) : (
                          <Bookmark className="size-3.5" aria-hidden="true" />
                        )}
                        <span>{saved ? "已藏" : "收藏"}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Minimal Cross-Hall Jump Row */}
        <div className="mt-10 flex flex-wrap items-center gap-5 border-t border-[#F4F0E8]/9 pt-6 text-xs">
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
            href={buildPageHref("scale", { from: entrySource })}
            onClick={makeNavClick("scale")}
            className="inline-flex items-center gap-1.5 text-[#E6A85C] hover:text-[#F4F0E8]"
          >
            <Ruler className="size-3.5" aria-hidden="true" />
            <span>进入三维实物尺度室</span>
          </a>
        </div>
      </div>
    </section>
  );
}

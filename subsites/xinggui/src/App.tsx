import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type Lenis from "lenis";
import { ArrowLeft, Menu, X } from "lucide-react";
import { SPACECRAFT, type SpacecraftRecord } from "@/data/spacecraft";
import { useDossier } from "@/lib/dossier";
import { observatoryAudio } from "@/lib/audioEngine";
import {
  PAGE_META,
  type PageId,
  buildPageHref,
  canReturnViaHistoryBack,
  getCabinetFallbackUrl,
  initReturnTracking,
  patchSearchParams,
  pushSubsitePage,
  readEntrySource,
  resolvePageFromLocation,
} from "@/lib/navigation";

// Lazy-split every focused observatory instrument & drawer sheet
const AtlasOrreryPage = lazy(() =>
  import("@/components/AtlasOrreryPage").then((m) => ({
    default: m.AtlasOrreryPage,
  }))
);
const SignalLabPage = lazy(() =>
  import("@/components/SignalLabPage").then((m) => ({
    default: m.SignalLabPage,
  }))
);
const SpecimenGallery = lazy(() =>
  import("@/components/SpecimenGallery").then((m) => ({
    default: m.SpecimenGallery,
  }))
);
const ScaleLabPage = lazy(() =>
  import("@/components/ScaleLabPage").then((m) => ({
    default: m.ScaleLabPage,
  }))
);
const ColophonPage = lazy(() =>
  import("@/components/ColophonPage").then((m) => ({
    default: m.ColophonPage,
  }))
);
const SpecimenSheet = lazy(() =>
  import("@/components/SpecimenSheet").then((m) => ({
    default: m.SpecimenSheet,
  }))
);
const DossierSheet = lazy(() =>
  import("@/components/DossierSheet").then((m) => ({
    default: m.DossierSheet,
  }))
);

const NAV_ITEMS: readonly { id: PageId; label: string }[] = [
  { id: "atlas", label: "轨道演进" },
  { id: "signal", label: "信号追踪" },
  { id: "scale", label: "实物尺度" },
  { id: "catalog", label: "标本灯箱" },
  { id: "colophon", label: "观测口径" },
];

const DEFAULT_SCALE_IDS: [string, string, string] = [
  "saturn5",
  "cz5",
  "jwst",
];

function readCraftFromUrl(): SpacecraftRecord | null {
  try {
    const id = new URLSearchParams(window.location.search).get("craft");
    return id ? (SPACECRAFT.find((c) => c.id === id) ?? null) : null;
  } catch {
    return null;
  }
}

function readFocusCraftIdFromUrl(): string {
  try {
    const id = new URLSearchParams(window.location.search).get("focus");
    if (id && SPACECRAFT.some((c) => c.id === id)) return id;
  } catch {
    // ignore
  }
  return "jwst";
}

function readScaleIdsFromUrl(): [string, string, string] {
  try {
    const raw = new URLSearchParams(window.location.search).get("scale");
    if (!raw) return DEFAULT_SCALE_IDS;
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter((id) => SPACECRAFT.some((c) => c.id === id));
    if (parts.length === 3) {
      return [parts[0], parts[1], parts[2]];
    }
  } catch {
    // ignore
  }
  return DEFAULT_SCALE_IDS;
}

export function App() {
  const [entrySource] = useState(() => {
    initReturnTracking();
    return readEntrySource();
  });
  const returnFallbackUrl = getCabinetFallbackUrl(entrySource);

  const [activePage, setActivePage] = useState<PageId>(() =>
    resolvePageFromLocation()
  );
  const [urlSyncKey, setUrlSyncKey] = useState(0);
  const [activeHeroCraftId, setActiveHeroCraftId] = useState(
    readFocusCraftIdFromUrl
  );
  const [inspectCraft, setInspectCraft] = useState<SpacecraftRecord | null>(
    readCraftFromUrl
  );
  const [specimenMounted, setSpecimenMounted] = useState(() =>
    Boolean(readCraftFromUrl())
  );
  const [dossierOpen, setDossierOpen] = useState(false);
  const [dossierMounted, setDossierMounted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(() =>
    observatoryAudio.isEnabled()
  );
  const [scaleIds, setScaleIds] = useState<[string, string, string]>(
    readScaleIdsFromUrl
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const didMountCraftSync = useRef(false);

  const {
    savedIds,
    notes,
    toggleSave,
    isSaved,
    updateNote,
    clearAll,
    restoreIds,
  } = useDossier();

  useEffect(() => observatoryAudio.subscribe(setAudioEnabled), []);

  useEffect(() => {
    document.title = PAGE_META[activePage].title;
  }, [activePage]);

  const openSpecimen = useCallback((craft: SpacecraftRecord | null) => {
    if (craft) {
      // Fetch the original alongside the sheet module, not after it renders.
      const plate = new Image();
      plate.src = craft.image;
      setSpecimenMounted(true);
      observatoryAudio.playDetent(640, 0.025);
    }
    setInspectCraft(craft);
  }, []);

  const handleDossierOpenChange = useCallback((open: boolean) => {
    if (open) {
      setDossierMounted(true);
      observatoryAudio.playDetent(600, 0.025);
    }
    setDossierOpen(open);
  }, []);

  useEffect(() => {
    const syncFromLocation = () => {
      const nextPage = resolvePageFromLocation();
      const nextCraft = readCraftFromUrl();
      setActivePage(nextPage);
      if (nextCraft) setSpecimenMounted(true);
      setInspectCraft(nextCraft);
      if (nextPage === "scale") {
        setScaleIds(readScaleIdsFromUrl());
      }
      if (nextPage === "atlas") {
        setActiveHeroCraftId(readFocusCraftIdFromUrl());
      }
      setMobileMenuOpen(false);
      setUrlSyncKey((k) => k + 1);
      window.scrollTo({ top: 0, behavior: "auto" });
      lenisRef.current?.scrollTo(0, { immediate: true });
    };
    window.addEventListener("popstate", syncFromLocation);
    window.addEventListener("hashchange", syncFromLocation);
    return () => {
      window.removeEventListener("popstate", syncFromLocation);
      window.removeEventListener("hashchange", syncFromLocation);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  useEffect(() => {
    if (!didMountCraftSync.current) {
      didMountCraftSync.current = true;
      return;
    }
    patchSearchParams({ craft: inspectCraft ? inspectCraft.id : null });
  }, [inspectCraft]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId = 0;
    let cancelled = false;

    const teardown = () => {
      cancelAnimationFrame(rafId);
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
    };

    const startLenis = async () => {
      if (mq.matches) {
        teardown();
        return;
      }
      if (lenisRef.current) return;
      const { default: LenisCtor } = await import("lenis");
      if (cancelled || mq.matches || lenisRef.current) return;
      const lenis = new LenisCtor({
        duration: 0.9,
        smoothWheel: true,
        wheelMultiplier: 0.95,
      });
      lenisRef.current = lenis;
      const raf = (time: number) => {
        lenis.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    };

    void startLenis();
    const onMediaChange = () => {
      void startLenis();
    };
    mq.addEventListener("change", onMediaChange);
    return () => {
      cancelled = true;
      mq.removeEventListener("change", onMediaChange);
      teardown();
    };
  }, []);

  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (dossierOpen || inspectCraft) lenis.stop();
    else lenis.start();
  }, [dossierOpen, inspectCraft]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2600);
  }, []);

  const navigateToPage = useCallback(
    (
      nextPage: PageId,
      opts?: { target?: string | null; scale?: string | null; focus?: string | null }
    ) => {
      setMobileMenuOpen(false);
      observatoryAudio.playDetent(560, 0.02);
      if (opts?.focus && SPACECRAFT.some((c) => c.id === opts.focus)) {
        setActiveHeroCraftId(opts.focus);
      }
      pushSubsitePage(nextPage, {
        from: entrySource,
        target:
          nextPage === "signal"
            ? (opts?.target ?? "mars-avg")
            : (opts?.target ?? null),
        scale: opts?.scale ?? null,
        focus: opts?.focus ?? null,
      });
      setActivePage(nextPage);
      setUrlSyncKey((k) => k + 1);
      window.scrollTo({ top: 0, behavior: "auto" });
      lenisRef.current?.scrollTo(0, { immediate: true });
    },
    [entrySource]
  );

  const handleReturnToCabinet = useCallback(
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
      if (canReturnViaHistoryBack()) {
        e.preventDefault();
        window.history.back();
      }
    },
    []
  );

  const handleToggleSave = useCallback(
    (id: string) => {
      const craft = SPACECRAFT.find((c) => c.id === id);
      const already = isSaved(id);
      toggleSave(id);
      observatoryAudio.playDetent(already ? 420 : 700, 0.025);
      if (craft) {
        showToast(
          already
            ? `已从研读档案夹移除 ${craft.name}`
            : `已收藏 ${craft.name} 至研读档案夹`
        );
      }
    },
    [isSaved, toggleSave, showToast]
  );

  const handleAddToScale = useCallback(
    (craftId: string) => {
      const craft = SPACECRAFT.find((c) => c.id === craftId);
      const nextIds: [string, string, string] = scaleIds.includes(craftId)
        ? scaleIds
        : [scaleIds[0], scaleIds[1], craftId];
      setScaleIds(nextIds);
      if (craft) {
        showToast(`已将 ${craft.name} 载入三维实物尺度槽位 03`);
      }
      navigateToPage("scale", { scale: nextIds.join(",") });
    },
    [navigateToPage, scaleIds, showToast]
  );

  const handleLocateInAtlas = useCallback(
    (craftId: string) => {
      const craft = SPACECRAFT.find((c) => c.id === craftId);
      setActiveHeroCraftId(craftId);
      if (craft) {
        showToast(`已在太阳系轨道星历中锁定 ${craft.name}`);
      }
      navigateToPage("atlas", { focus: craftId });
    },
    [navigateToPage, showToast]
  );

  const handleChangeScaleSlot = useCallback(
    (slotIndex: 0 | 1 | 2, craftId: string) => {
      setScaleIds((prev) => {
        const next: [string, string, string] = [...prev] as [
          string,
          string,
          string,
        ];
        next[slotIndex] = craftId;
        patchSearchParams({ scale: next.join(",") });
        return next;
      });
    },
    []
  );

  const handleApplyScalePreset = useCallback(
    (ids: [string, string, string]) => {
      setScaleIds(ids);
      const isDefault =
        ids[0] === DEFAULT_SCALE_IDS[0] &&
        ids[1] === DEFAULT_SCALE_IDS[1] &&
        ids[2] === DEFAULT_SCALE_IDS[2];
      patchSearchParams({ scale: isDefault ? null : ids.join(",") });
    },
    []
  );

  const handleNavLinkClick =
    (pageId: PageId) => (e: React.MouseEvent<HTMLAnchorElement>) => {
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
      if (pageId === activePage) {
        setMobileMenuOpen(false);
        window.scrollTo({ top: 0, behavior: "auto" });
        lenisRef.current?.scrollTo(0, { immediate: true });
        return;
      }
      navigateToPage(
        pageId,
        pageId === "signal" ? { target: "mars-avg" } : undefined
      );
    };

  const activeNavNum = String(
    Math.max(1, NAV_ITEMS.findIndex((item) => item.id === activePage) + 1)
  ).padStart(2, "0");

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#08090C] text-[#F4F0E8]">
      {/* Silver-halide medium-format film grain */}
      <div
        aria-hidden="true"
        className="atlas-grain pointer-events-none fixed inset-0 z-40"
      />

      {/* Screen-reader route announcer */}
      <div role="status" aria-live="polite" className="sr-only">
        {PAGE_META[activePage].announcement}
      </div>

      {/* Skip-to-main accessibility link */}
      <a
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          const main = document.getElementById("main-content");
          if (main) {
            main.setAttribute("tabindex", "-1");
            main.focus({ preventScroll: false });
          }
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:border focus:border-[#E6A85C] focus:bg-[#08090C] focus:px-4 focus:py-2 focus:text-sm focus:text-[#F4F0E8]"
      >
        跳至主内容
      </a>

      {/* Ultra-Slim Borderless Hasselblad Viewfinder Header (56px) */}
      <header className="sticky top-0 z-30 h-14 shrink-0 border-b border-[#F4F0E8]/9 bg-[#08090C]/78 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3.5 sm:px-7 lg:px-12">
          {/* Left: Whisper-quiet Return to Cabinet | Brand (zero rectangular box borders) */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-4">
            <a
              href={returnFallbackUrl}
              onClick={handleReturnToCabinet}
              data-testid="return-cabinet-link"
              aria-label="返回空想阁藏录"
              className="btn-tactile inline-flex min-h-8 shrink-0 items-center gap-1.5 text-xs tracking-wide text-[#A39E95] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E6A85C]"
            >
              <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden min-[380px]:inline">返回藏录</span>
              <span className="min-[380px]:hidden">藏录</span>
            </a>

            <span
              aria-hidden="true"
              className="h-3.5 w-px shrink-0 bg-[#F4F0E8]/18"
            />

            <a
              href={buildPageHref("atlas", { from: entrySource })}
              onClick={handleNavLinkClick("atlas")}
              className="flex min-w-0 shrink items-baseline gap-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E6A85C]"
            >
              <span className="font-display truncate text-base font-medium tracking-[0.04em] text-[#F4F0E8] sm:text-lg">
                星轨手记
              </span>
              <span
                translate="no"
                className="font-display hidden text-xs italic tracking-wider text-[#8E8981] xl:inline"
              >
                OrbitManual
              </span>
            </a>
          </div>

          {/* Center: 5 Quiet Text Instrument Tabs with Glowing Amber Active Dot */}
          <nav
            aria-label="主导航"
            className="hidden h-full items-center gap-6 md:flex lg:gap-8"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activePage === item.id;
              const href = buildPageHref(item.id, {
                from: entrySource,
                target: item.id === "signal" ? "mars-avg" : null,
              });
              return (
                <a
                  key={item.id}
                  href={href}
                  data-testid={`nav-${item.id}`}
                  aria-current={isActive ? "page" : undefined}
                  onClick={handleNavLinkClick(item.id)}
                  className={`relative inline-flex h-full items-center text-[13px] tracking-[0.05em] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E6A85C] ${
                    isActive
                      ? "text-[#F4F0E8]"
                      : "text-[#8E8981] hover:text-[#F4F0E8]"
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-2 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-[#E6A85C] shadow-[0_0_8px_rgba(230,168,92,0.9)]"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Right: Live Optical Waveform Audio Toggle | Optical Index & Dossier Trigger */}
          <div className="flex shrink-0 items-center gap-2.5 sm:gap-4">
            <button
              type="button"
              data-testid="audio-toggle-btn"
              aria-pressed={audioEnabled}
              aria-label={audioEnabled ? "关闭深空测控音效" : "开启深空测控音效"}
              title={audioEnabled ? "关闭测控音效" : "开启测控音效"}
              onClick={() => {
                const next = observatoryAudio.toggle();
                showToast(
                  next ? "已开启 Web Audio 深空测控音效" : "已静音深空测控音效"
                );
              }}
              className="btn-tactile hidden h-8 items-center gap-[3px] px-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E6A85C] min-[380px]:inline-flex"
            >
              {[10, 16, 12, 18, 9].map((barH, idx) => (
                <span
                  key={idx}
                  aria-hidden="true"
                  style={{
                    height: `${barH}px`,
                    animationDelay: `${idx * 140}ms`,
                  }}
                  className={`w-[1.5px] rounded-full transition-colors duration-200 ${
                    audioEnabled
                      ? "eq-bar-active bg-[#E6A85C]"
                      : "bg-[#8E8981] hover:bg-[#F4F0E8]"
                  }`}
                />
              ))}
            </button>

            <span
              aria-hidden="true"
              className="hidden h-3.5 w-px bg-[#F4F0E8]/15 sm:block"
            />

            <button
              type="button"
              data-testid="open-dossier-btn"
              onClick={() => handleDossierOpenChange(true)}
              aria-label={`打开研读档案夹（已收藏 ${savedIds.length} 款航天器）`}
              className="btn-tactile font-telemetry inline-flex min-h-8 items-center gap-1.5 text-xs tracking-[0.08em] text-[#A39E95] hover:text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E6A85C]"
            >
              <span className="hidden text-[#8E8981] lg:inline">
                {activeNavNum} / 05
              </span>
              <span aria-hidden="true" className="hidden text-[#F4F0E8]/20 lg:inline">
                ·
              </span>
              <span className="text-[#E6A85C]">
                藏录 {String(savedIds.length).padStart(2, "0")}
              </span>
            </button>

            <button
              type="button"
              data-testid="mobile-menu-btn"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "关闭导航菜单" : "打开导航菜单"}
              aria-expanded={mobileMenuOpen}
              className="btn-tactile flex size-8 items-center justify-center text-[#F4F0E8] focus-visible:outline-2 focus-visible:outline-[#E6A85C] md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="size-4" aria-hidden="true" />
              ) : (
                <Menu className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Dropdown Drawer + True Full-Viewport Dimmed Backdrop Scrim (outside sticky backdrop-blur header!) */}
      {mobileMenuOpen && (
        <>
          <button
            type="button"
            aria-label="关闭导航菜单遮罩"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 top-14 z-30 bg-[#08090C]/82 backdrop-blur-sm md:hidden"
          />
          <nav
            aria-label="移动端导航"
            className="fixed inset-x-0 top-14 z-40 border-b border-[#F4F0E8]/14 bg-[#0B0D12] px-4 py-3 shadow-2xl md:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = activePage === item.id;
                const href = buildPageHref(item.id, {
                  from: entrySource,
                  target: item.id === "signal" ? "mars-avg" : null,
                });
                return (
                  <a
                    key={item.id}
                    href={href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={handleNavLinkClick(item.id)}
                    className={`flex min-h-10 items-center justify-between px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#E6A85C] ${
                      isActive
                        ? "border border-[#E6A85C]/30 bg-[#E6A85C]/[0.06] font-medium text-[#F4F0E8]"
                        : "border border-transparent text-[#A39E95] hover:text-[#F4F0E8]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`size-1.5 rounded-full ${
                          isActive ? "bg-[#E6A85C]" : "bg-transparent"
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {isActive && (
                      <span className="font-telemetry text-[11px] text-[#E6A85C]">
                        当前页
                      </span>
                    )}
                  </a>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  const next = observatoryAudio.toggle();
                  showToast(
                    next ? "已开启 Web Audio 深空测控音效" : "已静音深空测控音效"
                  );
                }}
                className="flex min-h-10 items-center justify-between border-t border-[#F4F0E8]/10 px-3 pt-2 text-sm text-[#A39E95] hover:text-[#F4F0E8]"
              >
                <span>深空测控音效</span>
                <span className="font-telemetry text-[11px] text-[#E6A85C]">
                  {audioEnabled ? "已开启" : "已静音"}
                </span>
              </button>
              <a
                href={returnFallbackUrl}
                onClick={handleReturnToCabinet}
                className="mt-1 flex min-h-10 items-center gap-1.5 border-t border-[#F4F0E8]/10 px-3 pt-2.5 text-sm text-[#E6A85C] hover:text-[#F4F0E8]"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                <span>返回空想阁 · 藏录</span>
              </a>
            </div>
          </nav>
        </>
      )}

      {/* Main Active Observatory Instrument */}
      <main id="main-content" className="flex flex-1 flex-col">
        <Suspense
          fallback={
            <div className="mx-auto flex min-h-screen w-full max-w-[1440px] flex-1 items-center justify-center px-4 py-20 text-xs text-[#A39E95]">
              <span className="font-telemetry">校准光学星历仪器中…</span>
            </div>
          }
        >
          {activePage === "atlas" && (
            <AtlasOrreryPage
              activeCraftId={activeHeroCraftId}
              onSelectCraft={setActiveHeroCraftId}
              onInspectCraft={openSpecimen}
              entrySource={entrySource}
              onNavigate={navigateToPage}
              savedCount={savedIds.length}
              onOpenDossier={() => handleDossierOpenChange(true)}
            />
          )}

          {activePage === "signal" && (
            <SignalLabPage
              entrySource={entrySource}
              onNavigate={navigateToPage}
              onInspectCraft={openSpecimen}
              urlSyncKey={urlSyncKey}
            />
          )}

          {activePage === "catalog" && (
            <SpecimenGallery
              onInspect={openSpecimen}
              onAddToScale={handleAddToScale}
              onLocateInAtlas={handleLocateInAtlas}
              isSaved={isSaved}
              onToggleSave={handleToggleSave}
              entrySource={entrySource}
              onNavigate={navigateToPage}
              urlSyncKey={urlSyncKey}
            />
          )}

          {activePage === "scale" && (
            <ScaleLabPage
              scaleIds={scaleIds}
              onChangeScaleSlot={handleChangeScaleSlot}
              onApplyPreset={handleApplyScalePreset}
              onInspectCraft={openSpecimen}
              entrySource={entrySource}
              onNavigate={navigateToPage}
            />
          )}

          {activePage === "colophon" && (
            <ColophonPage
              entrySource={entrySource}
              onNavigate={navigateToPage}
              onInspectCraft={openSpecimen}
            />
          )}
        </Suspense>
      </main>

      {/* Whisper-Quiet Darkroom Colophon Footer */}
      <footer className="shrink-0 border-t border-[#F4F0E8]/8 bg-[#06070A] py-5 text-xs text-[#8E8981]">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 sm:px-7 md:flex-row md:items-center md:justify-between lg:px-12">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-base font-medium text-[#F4F0E8]">
              星轨手记 · <span translate="no">OrbitManual</span>
            </span>
            <span className="font-telemetry text-[11px] text-[#8E8981]">
              J2000 星历 · c = 299,792.458&nbsp;km/s · 空想阁藏录
            </span>
          </div>
          <div className="font-telemetry flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-[#A39E95]">
            <a
              href={returnFallbackUrl}
              onClick={handleReturnToCabinet}
              data-testid="footer-return-cabinet-link"
              className="text-[#E6A85C] hover:text-[#F4F0E8]"
            >
              ← 返回藏录
            </a>
            <a
              href={buildPageHref("colophon", { from: entrySource })}
              onClick={handleNavLinkClick("colophon")}
              className="hover:text-[#F4F0E8]"
            >
              口径与图源许可清册
            </a>
          </div>
        </div>
      </footer>

      {/* Lazy Drawers */}
      <Suspense fallback={null}>
        {specimenMounted && (
          <SpecimenSheet
            craft={inspectCraft}
            onClose={() => openSpecimen(null)}
            isSaved={inspectCraft ? isSaved(inspectCraft.id) : false}
            onToggleSave={handleToggleSave}
            onAddToScale={handleAddToScale}
          />
        )}
        {dossierMounted && (
          <DossierSheet
            open={dossierOpen}
            onOpenChange={handleDossierOpenChange}
            savedIds={savedIds}
            notes={notes}
            onUpdateNote={updateNote}
            onToggleSave={handleToggleSave}
            onClearAll={clearAll}
            onRestoreIds={restoreIds}
            onInspect={openSpecimen}
          />
        )}
      </Suspense>

      {/* Whisper Toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="film-veil fixed right-5 bottom-5 z-50 px-4 py-2.5 text-xs text-[#F4F0E8] shadow-2xl"
        >
          <span className="mr-2 inline-block size-1.5 rounded-full bg-[#E6A85C] align-middle" />
          {toastMsg}
        </div>
      )}
    </div>
  );
}

export default App;

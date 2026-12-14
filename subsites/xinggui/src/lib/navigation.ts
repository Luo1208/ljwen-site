/**
 * Multi-page subsite router, URL query preservation, and verified "Return to Cabinet" logic.
 *
 * Mounted at `/xinggui/` (100% compatible with both `v2-prototype` Vite dev middleware
 * and static Caddy hosting without server rewrite rules).
 *
 * Entry contracts preserved verbatim:
 * - Primary entry:   `/xinggui/?target=mars-avg&from=desk#signal` (or `from=paper`) -> `signal` page
 * - Secondary entry: `/xinggui/?from=desk` (or `from=paper`)                        -> `atlas` page
 * - Standalone:      `/xinggui/`                                                    -> `atlas` page
 * - Direct pages:    `/xinggui/?page=signal|catalog|scale|colophon|atlas`
 *
 * Return contract:
 * - Allowed `from` values: `"desk"` | `"paper"` (never accept arbitrary return URLs).
 * - Fixed fallbacks:
 *     - `from=desk`  -> `/?screen=1&monitor=on&ch=4`
 *     - `from=paper` or absent/invalid -> `/?reading=1&doc=cabinet`
 * - Same-tab arrival directly from same-origin main site where the immediately preceding
 *   history entry is still that main-site entry -> `window.history.back()`.
 * - After navigating across multiple subsite pages (`pushState`), the previous history entry
 *   is another `/xinggui/` page, so clicking "返回藏录" cleanly follows the fixed fallback link
 *   to return to Cabinet in one click, while the browser's Back button steps through subsite pages.
 */

export type EntrySource = "desk" | "paper" | null;
export type PageId = "atlas" | "signal" | "catalog" | "scale" | "colophon";

const VALID_PAGES = new Set<PageId>([
  "atlas",
  "signal",
  "catalog",
  "scale",
  "colophon",
]);

export const PAGE_META: Record<
  PageId,
  { label: string; title: string; announcement: string }
> = {
  atlas: {
    label: "星历沙盘",
    title: "星轨手记 · OrbitManual — 太阳系实景星历与霍曼转移沙盘",
    announcement: "已进入太阳系活星历与霍曼转移沙盘",
  },
  signal: {
    label: "光速与遥控",
    title: "光速通信与延迟遥控 · 星轨手记 OrbitManual",
    announcement: "已进入太阳系光速通信实验与延迟遥控控制台",
  },
  catalog: {
    label: "标本灯箱",
    title: "18 款深空标本灯箱 · 星轨手记 OrbitManual",
    announcement: "已进入深空探测器暗房标本灯箱",
  },
  scale: {
    label: "实物尺度",
    title: "三维实物尺度室 · 星轨手记 OrbitManual",
    announcement: "已进入三维实物棚拍 1:1 米制尺度室",
  },
  colophon: {
    label: "观测口径",
    title: "观测口径与图源清册 · 星轨手记 OrbitManual",
    announcement: "已进入观测口径与图源许可清册",
  },
};

const BACK_MARKER_KEY = "__xingguiDirectMainEntry";
const INTERNAL_DEPTH_KEY = "__xingguiDepth";

interface NavEntryLike {
  url?: string | null;
  index?: number;
}

interface NavigationLike {
  currentEntry?: { index: number } | null;
  entries?: () => NavEntryLike[];
}

function getWindowNavigation(): NavigationLike | null {
  if (typeof window === "undefined") return null;
  const nav = (window as unknown as { navigation?: NavigationLike }).navigation;
  if (nav && typeof nav.entries === "function" && nav.currentEntry) {
    return nav;
  }
  return null;
}

export function isMainSiteUrl(urlStr: string | null | undefined): boolean {
  if (!urlStr || typeof window === "undefined") return false;
  try {
    const parsed = new URL(urlStr, window.location.origin);
    if (parsed.origin !== window.location.origin) return false;
    return parsed.pathname === "/" || parsed.pathname === "/index.html";
  } catch {
    return false;
  }
}

export function readEntrySource(search?: string): EntrySource {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(search ?? window.location.search);
    const raw = params.get("from");
    if (raw === "desk" || raw === "paper") return raw;
    return null;
  } catch {
    return null;
  }
}

export function getCabinetFallbackUrl(source: EntrySource): string {
  if (source === "desk") {
    return "/?screen=1&monitor=on&ch=4";
  }
  return "/?reading=1&doc=cabinet";
}

/**
 * Resolves which focused page should render for the current URL without mutating it.
 */
export function resolvePageFromLocation(
  search?: string,
  hash?: string
): PageId {
  if (typeof window === "undefined") return "atlas";
  const params = new URLSearchParams(search ?? window.location.search);
  const rawPage = params.get("page") as PageId | null;
  if (rawPage && VALID_PAGES.has(rawPage)) return rawPage;

  const cleanHash = (hash ?? window.location.hash).replace(/^#/, "");
  if (cleanHash === "signal") return "signal";
  if (cleanHash === "catalog") return "catalog";
  if (cleanHash === "scale" || cleanHash === "lab") return "scale";
  if (cleanHash === "colophon") return "colophon";
  if (cleanHash === "atlas") return "atlas";

  if (params.has("target")) return "signal";
  if (
    params.has("q") ||
    params.has("agency") ||
    params.has("cat") ||
    params.has("sort")
  ) {
    return "catalog";
  }
  return "atlas";
}

/**
 * Builds a clean subsite href for real `<a>` links (supports Ctrl+Click / middle-click new tab),
 * always preserving `from` when present.
 */
export function buildPageHref(
  page: PageId,
  options?: {
    from?: EntrySource;
    target?: string | null;
    craft?: string | null;
    scale?: string | null;
    focus?: string | null;
  }
): string {
  const base = (import.meta.env.BASE_URL || "/xinggui/").replace(/\/?$/, "/");
  const params = new URLSearchParams();
  const fromVal = options && "from" in options ? options.from : readEntrySource();

  if (page === "signal") {
    if (options?.target) {
      params.set("target", options.target);
    } else {
      params.set("page", "signal");
    }
  } else if (page !== "atlas") {
    params.set("page", page);
  }

  if (page === "scale" && options?.scale) {
    params.set("scale", options.scale);
  }
  if (page === "atlas" && options?.focus) {
    params.set("focus", options.focus);
  }
  if (fromVal) {
    params.set("from", fromVal);
  }
  if (options?.craft) {
    params.set("craft", options.craft);
  }

  const qs = params.toString();
  const hash = page === "signal" && options?.target ? "#signal" : "";
  return `${base}${qs ? `?${qs}` : ""}${hash}`;
}

let fallbackBackEligible = false;
let initialized = false;

export function initReturnTracking(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  const existingState =
    window.history.state && typeof window.history.state === "object"
      ? (window.history.state as Record<string, unknown>)
      : null;

  const nav = getWindowNavigation();
  if (nav && nav.currentEntry && nav.entries) {
    const entries = nav.entries();
    const prev =
      nav.currentEntry.index > 0 ? entries[nav.currentEntry.index - 1] : null;
    fallbackBackEligible = Boolean(prev && isMainSiteUrl(prev.url));
  } else {
    const cameFromMain = isMainSiteUrl(document.referrer);
    const hasPriorEntry = window.history.length > 1;
    const markedPreviously = Boolean(existingState?.[BACK_MARKER_KEY]);
    const depth =
      typeof existingState?.[INTERNAL_DEPTH_KEY] === "number"
        ? (existingState[INTERNAL_DEPTH_KEY] as number)
        : 0;
    fallbackBackEligible =
      hasPriorEntry && depth === 0 && (cameFromMain || markedPreviously);

    if (fallbackBackEligible && !markedPreviously) {
      try {
        window.history.replaceState(
          {
            ...(existingState ?? {}),
            [BACK_MARKER_KEY]: true,
            [INTERNAL_DEPTH_KEY]: 0,
          },
          "",
          window.location.href
        );
      } catch {
        // Ignore restricted history APIs
      }
    }
  }
}

/**
 * Deterministically checks whether `window.history.back()` will return immediately
 * to the same-origin main site entry in this tab.
 */
export function canReturnViaHistoryBack(): boolean {
  if (typeof window === "undefined") return false;
  if (window.history.length <= 1) return false;

  const nav = getWindowNavigation();
  if (nav && nav.currentEntry && nav.entries) {
    const idx = nav.currentEntry.index;
    if (idx <= 0) return false;
    const entries = nav.entries();
    const prev = entries[idx - 1];
    return Boolean(prev && isMainSiteUrl(prev.url));
  }

  const st =
    window.history.state && typeof window.history.state === "object"
      ? (window.history.state as Record<string, unknown>)
      : null;
  const depth =
    typeof st?.[INTERNAL_DEPTH_KEY] === "number"
      ? (st[INTERNAL_DEPTH_KEY] as number)
      : 0;
  return fallbackBackEligible && depth === 0;
}

/**
 * Navigates to another page within `/xinggui/` via `history.pushState` so native
 * browser Back/Forward works naturally across subsite pages while preserving `from`.
 */
export function pushSubsitePage(
  page: PageId,
  options?: {
    from?: EntrySource;
    target?: string | null;
    scale?: string | null;
    focus?: string | null;
  }
): void {
  if (typeof window === "undefined") return;
  const nextHref = buildPageHref(page, options);
  const absNext = new URL(nextHref, window.location.origin).toString();
  if (absNext === window.location.href) return;

  const st =
    window.history.state && typeof window.history.state === "object"
      ? (window.history.state as Record<string, unknown>)
      : null;
  const curDepth =
    typeof st?.[INTERNAL_DEPTH_KEY] === "number"
      ? (st[INTERNAL_DEPTH_KEY] as number)
      : 0;

  try {
    window.history.pushState(
      { [INTERNAL_DEPTH_KEY]: curDepth + 1 },
      "",
      nextHref
    );
  } catch {
    window.location.href = nextHref;
  }
}

/**
 * Safely updates search parameters on the CURRENT page via `history.replaceState`
 * while ALWAYS preserving `window.history.state`, `from`, and existing `#hash`.
 */
export function patchSearchParams(
  updates: Record<string, string | null | undefined>,
  options?: { hash?: string | null }
): void {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === undefined || value === "") {
        url.searchParams.delete(key);
      } else {
        url.searchParams.set(key, value);
      }
    }
    if (options && "hash" in options) {
      url.hash = options.hash ? `#${options.hash.replace(/^#/, "")}` : "";
    }
    const nextHref = url.toString();
    if (nextHref !== window.location.href) {
      window.history.replaceState(window.history.state, "", nextHref);
    }
  } catch {
    // Ignore sandboxed history restrictions
  }
}

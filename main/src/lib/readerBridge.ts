import { flushSync } from 'react-dom';
import { probeBootGpu } from './gpuGuard.ts';
import {
  READER_THEME_STORAGE_KEY,
  buildReaderUrl,
  buildStudyReturnUrl,
  parseReturnIntent,
  resolveNavigation,
  type BootGpuState,
  type ReaderDocKind,
  type ReaderRoute,
  type StudyFallbackReason,
  type StudyReturnIntent,
} from './siteNavigation.ts';

export {
  READER_THEME_STORAGE_KEY,
  buildReaderUrl,
  buildStudyReturnUrl,
  parseReturnIntent,
};
export type {
  BootGpuState,
  ReaderDocKind,
  ReaderRoute,
  StudyFallbackReason,
  StudyReturnIntent,
};

export interface ReadProgressRecord {
  pct: number;
  updatedAt: number;
  anchor?: string;
  pinned?: string;
}

// A deliberate bookmark wins, even after reaching the end of a manuscript.
export function resumePassage(record?: ReadProgressRecord) {
  return record?.pinned || (record?.pct === 100 ? undefined : record?.anchor);
}

// The new manuscripts replace the old paragraphs, including at two existing URLs.
// Keep the previous edition's marks intact rather than pinning unrelated text.
const PROGRESS_KEY = 'ljwen.v2.readProgress.v4';
const RECENT_KEY = 'ljwen.v2.recentPosts.v3';

const readerListeners = new Set<() => void>();

export function parseReaderRoute(
  search = window.location.search,
  pathname = window.location.pathname,
): ReaderRoute {
  return resolveNavigation({
    pathname,
    search,
    viewportWidth: window.innerWidth,
    isDev: import.meta.env.DEV,
    gpu: probeBootGpu,
  });
}

export function readAllProgress(): Record<string, ReadProgressRecord> {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    // A malformed entry must not take down the desk or discard other bookmarks.
    const records: Record<string, ReadProgressRecord> = {};
    for (const [slug, value] of Object.entries(parsed)) {
      if (!value || typeof value !== 'object' || slug === '__proto__') continue;
      const { pct, anchor, pinned, updatedAt } = value as Partial<ReadProgressRecord>;
      records[slug] = {
        pct: typeof pct === 'number' && Number.isFinite(pct) ? Math.max(0, Math.min(100, Math.round(pct))) : 0,
        updatedAt: typeof updatedAt === 'number' ? updatedAt : 0,
        anchor: typeof anchor === 'string' ? anchor : '',
        pinned: typeof pinned === 'string' ? pinned : '',
      };
    }
    return records;
  } catch {
    return {};
  }
}

// Opening a manuscript changes the file order, never its reading position.
export function readRecentPosts(): string[] {
  try {
    const recent = JSON.parse(localStorage.getItem(RECENT_KEY) ?? 'null');
    if (Array.isArray(recent)) return recent.filter(slug => typeof slug === 'string');
  } catch {
    // Older desks only recorded the last time a passage changed.
  }
  const progress = readAllProgress();
  return Object.keys(progress).sort((a, b) => (progress[b]?.updatedAt ?? 0) - (progress[a]?.updatedAt ?? 0));
}

export function rememberOpenPost(slug: string): void {
  const recent = readRecentPosts();
  if (recent[0] === slug) return;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([slug, ...recent.filter(id => id !== slug)]));
  } catch {
    return;
  }
  readerListeners.forEach(fn => fn());
}

export function saveArticleProgress(slug: string, pct: number, anchor: string, pinned?: string): void {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const all = readAllProgress();
  const prev = all[slug];
  // Scrolling during a reread starts a new position. A resize at the top
  // alone should not erase the completed state.
  const nextPct = prev?.pct === 100 && anchor ? clamped : Math.max(prev?.pct ?? 0, clamped);
  const mark = pinned ?? prev?.pinned ?? '';
  if (!prev && !anchor && !mark && !nextPct) return;
  if (nextPct === prev?.pct && prev.anchor === anchor && prev.pinned === mark) return;
  all[slug] = { pct: nextPct, anchor, pinned: mark, updatedAt: Date.now() };
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
  } catch {
    return;
  }
  readerListeners.forEach((fn) => fn());
}

// Preserve ordinary browser behavior for middle clicks, modifiers and copied links.
export function followManuscript(e: React.MouseEvent<HTMLAnchorElement>, navigate: () => void) {
  if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.defaultPrevented) return;
  e.preventDefault();
  const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
  if (doc.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    doc.startViewTransition(() => flushSync(navigate));
  } else navigate();
}

export function subscribeReaderState(fn: () => void): () => void {
  readerListeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === PROGRESS_KEY || e.key === RECENT_KEY || e.key === null) fn();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    readerListeners.delete(fn);
    window.removeEventListener('storage', onStorage);
  };
}

export function loadReaderTheme(): 'light' | 'dark' {
  try {
    return localStorage.getItem(READER_THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveReaderTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(READER_THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

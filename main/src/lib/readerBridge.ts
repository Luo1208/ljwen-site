import { flushSync } from 'react-dom';
import type { DesktopAppId } from '../scene/monitorCanvas';
import { probeStudyCapability, type StudyFallbackReason } from './gpuGuard';

export type ReaderDocKind = 'home' | 'about' | 'works' | 'work' | 'notes' | 'post' | 'cabinet' | 'online';

export interface ReaderRoute {
  active: boolean;
  doc: ReaderDocKind;
  slug?: string;
  fallbackReason?: StudyFallbackReason;
}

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

export interface StudyReturnIntent {
  station: 'monitor' | 'overview';
  app: DesktopAppId;
  lampOn?: boolean;
  postSlug?: string;
  workSlug?: string;
}

// The new manuscripts replace the old paragraphs, including at two existing URLs.
// Keep the previous edition's marks intact rather than pinning unrelated text.
const PROGRESS_KEY = 'ljwen.v2.readProgress.v4';
const RECENT_KEY = 'ljwen.v2.recentPosts.v3';
const THEME_KEY = 'ljwen.v2.readerTheme.v1';

const readerListeners = new Set<() => void>();

function parseCleanPathRoute(pathname: string): ReaderRoute | null {
  const trimmed = pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
  if (!trimmed || trimmed === '/') return null;
  const parts = trimmed.split('/').filter(Boolean);
  if (parts.length === 0) return null;
  const [head, second] = parts;
  if (head === 'about' && !second) return { active: true, doc: 'about' };
  if (head === 'online' && !second) return { active: true, doc: 'online' };
  if (head === 'cabinet' && !second) return { active: true, doc: 'cabinet' };
  if ((head === 'works' || head === 'work') && !second) return { active: true, doc: 'works' };
  if ((head === 'works' || head === 'work') && second) return { active: true, doc: 'work', slug: decodeURIComponent(second) };
  if ((head === 'notes' || head === 'posts') && !second) return { active: true, doc: 'notes' };
  if ((head === 'notes' || head === 'posts') && second) return { active: true, doc: 'post', slug: decodeURIComponent(second) };
  return null;
}

export function parseReaderRoute(
  search = window.location.search,
  pathname = window.location.pathname,
): ReaderRoute {
  const params = new URLSearchParams(search);
  const explicitReading = params.get('reading') === '1' || params.get('mode') === 'reading';
  if (explicitReading) {
    const rawDoc = params.get('doc') || 'home';
    const valid: ReaderDocKind[] = ['home', 'about', 'works', 'work', 'notes', 'post', 'cabinet', 'online'];
    const doc = valid.includes(rawDoc as ReaderDocKind) ? (rawDoc as ReaderDocKind) : 'home';
    const slug = params.get('slug') || undefined;
    return { active: true, doc, slug };
  }

  const pathRoute = parseCleanPathRoute(pathname);
  if (pathRoute) return pathRoute;

  const explicitStudy =
    params.get('mode') === 'study' ||
    (import.meta.env.DEV &&
      (params.get('screen') === '1' ||
        params.get('thresholdStill') === '1' ||
        params.has('page')));

  // Opening a phone's paper edition doesn't need a temporary WebGL context.
  if (!explicitStudy && window.innerWidth < 960) {
    return { active: true, doc: 'home', fallbackReason: 'mobile' };
  }
  const cap = probeStudyCapability();
  if (!cap.supported) {
    return { active: true, doc: 'home', fallbackReason: 'no-webgl2' };
  }
  if (!explicitStudy && !cap.autoStudy) {
    return { active: true, doc: 'home', fallbackReason: cap.reason };
  }

  return { active: false, doc: 'home' };
}

export function buildReaderUrl(doc: ReaderDocKind = 'home', slug?: string): string {
  const url = new URL(window.location.href);
  url.pathname = '/';
  url.search = '';
  url.searchParams.set('reading', '1');
  if (doc !== 'home') url.searchParams.set('doc', doc);
  if (slug) url.searchParams.set('slug', slug);
  return url.pathname + url.search;
}

export function buildStudyReturnUrl(forceStudy = false): string {
  const url = new URL(window.location.href);
  url.pathname = '/';
  url.searchParams.delete('reading');
  url.searchParams.delete('mode');
  url.searchParams.delete('doc');
  url.searchParams.delete('slug');
  if (forceStudy) url.searchParams.set('mode', 'study');
  return url.pathname + (url.search ? url.search : '');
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
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveReaderTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

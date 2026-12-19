export type EntrySource = 'desk' | 'paper';

export const CABINET_RETURN_PARAM = 'return';
export const CABINET_RETURN_VALUE = 'cabinet';
export const CABINET_DESK_RETURN_URL = `/?${CABINET_RETURN_PARAM}=${CABINET_RETURN_VALUE}`;
export const CABINET_PAPER_RETURN_URL = '/cabinet/';

export function parseEntrySource(raw: string | null | undefined): EntrySource | null {
  if (raw === 'desk' || raw === 'paper') return raw;
  return null;
}

export function getCabinetFallbackUrl(source: EntrySource | null | undefined): string {
  return source === 'desk' ? CABINET_DESK_RETURN_URL : CABINET_PAPER_RETURN_URL;
}

export type MainSiteSectionDoc = 'about' | 'online' | 'cabinet' | 'works' | 'notes';
export type MainSiteItemDoc = 'work' | 'post';

export type MainSitePathnameMatch =
  | { kind: 'root' }
  | { kind: 'section'; doc: MainSiteSectionDoc }
  | { kind: 'item'; doc: MainSiteItemDoc; slug: string };

const MAIN_SITE_SECTION_DOCS: ReadonlyMap<string, MainSiteSectionDoc> = new Map([
  ['about', 'about'],
  ['online', 'online'],
  ['cabinet', 'cabinet'],
  ['work', 'works'],
  ['works', 'works'],
  ['posts', 'notes'],
  ['notes', 'notes'],
]);

const MAIN_SITE_COLLECTION_DOCS: ReadonlyMap<string, MainSiteItemDoc> = new Map([
  ['work', 'work'],
  ['works', 'work'],
  ['posts', 'post'],
  ['notes', 'post'],
]);

export function safeDecodeSegment(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function parseMainSitePathname(pathname: string): MainSitePathnameMatch | null {
  if (!pathname.startsWith('/') || pathname.startsWith('//')) return null;

  let normalized = pathname;
  if (/\/index\.html$/i.test(normalized)) {
    normalized = normalized.slice(0, -'/index.html'.length) || '/';
  } else if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }

  if (normalized === '/') return { kind: 'root' };
  if (normalized.endsWith('/')) return null;

  const parts = normalized.slice(1).split('/');
  if (parts.length === 1) {
    const doc = MAIN_SITE_SECTION_DOCS.get(parts[0]);
    return doc ? { kind: 'section', doc } : null;
  }
  if (parts.length === 2) {
    const [head, rawSlug] = parts;
    const doc = MAIN_SITE_COLLECTION_DOCS.get(head);
    if (!doc || !rawSlug || /^index\.html$/i.test(rawSlug)) {
      return null;
    }
    const slug = safeDecodeSegment(rawSlug);
    if (slug === null || slug.length === 0 || slug === '.' || slug === '..') {
      return null;
    }
    return { kind: 'item', doc, slug };
  }
  return null;
}

export function isMainSitePathname(pathname: string): boolean {
  return parseMainSitePathname(pathname) !== null;
}

function extractRawPathname(trimmedUrl: string): string {
  const withoutQueryOrHash = trimmedUrl.split(/[?#]/, 1)[0];
  if (withoutQueryOrHash.includes('\\')) return '';
  if (withoutQueryOrHash.startsWith('/')) {
    return withoutQueryOrHash;
  }
  const schemeEnd = withoutQueryOrHash.indexOf('://');
  if (schemeEnd === -1) return '';
  const pathStart = withoutQueryOrHash.indexOf('/', schemeEnd + 3);
  return pathStart === -1 ? '/' : withoutQueryOrHash.slice(pathStart);
}

export function isMainSiteUrl(urlStr: string | null | undefined, origin: string): boolean {
  if (!urlStr || !origin) return false;
  const trimmedUrl = urlStr.trim();
  if (!trimmedUrl) return false;
  if (!trimmedUrl.startsWith('/') && !/^https?:\/\//i.test(trimmedUrl)) return false;

  const rawPathname = extractRawPathname(trimmedUrl);
  if (!isMainSitePathname(rawPathname)) return false;

  try {
    const parsedOrigin = new URL(origin);
    if (
      (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') ||
      parsedOrigin.origin === 'null'
    ) {
      return false;
    }

    const parsed = new URL(trimmedUrl, parsedOrigin.origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.origin !== parsedOrigin.origin) return false;
    return isMainSitePathname(parsed.pathname);
  } catch {
    return false;
  }
}

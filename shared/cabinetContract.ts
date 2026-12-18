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

const MAIN_SITE_SINGLE_SEGMENTS: ReadonlySet<string> = new Set([
  'about',
  'online',
  'cabinet',
  'work',
  'works',
  'posts',
  'notes',
]);

const MAIN_SITE_COLLECTION_SEGMENTS: ReadonlySet<string> = new Set([
  'work',
  'works',
  'posts',
  'notes',
]);

function safeDecodeSegment(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function isMainSitePathname(pathname: string): boolean {
  if (!pathname.startsWith('/') || pathname.startsWith('//')) return false;

  let normalized = pathname;
  if (/\/index\.html$/i.test(normalized)) {
    normalized = normalized.slice(0, -'/index.html'.length) || '/';
  } else if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }

  if (normalized === '/') return true;
  if (normalized.endsWith('/')) return false;

  const parts = normalized.slice(1).split('/');
  if (parts.length === 1) {
    return MAIN_SITE_SINGLE_SEGMENTS.has(parts[0]);
  }
  if (parts.length === 2) {
    const [head, rawSlug] = parts;
    if (!MAIN_SITE_COLLECTION_SEGMENTS.has(head) || !rawSlug || /^index\.html$/i.test(rawSlug)) {
      return false;
    }
    const slug = safeDecodeSegment(rawSlug);
    return slug !== null && slug.length > 0 && slug !== '.' && slug !== '..';
  }
  return false;
}

export function isMainSiteUrl(urlStr: string | null | undefined, origin: string): boolean {
  if (!urlStr || !origin) return false;
  const trimmedUrl = urlStr.trim();
  if (!trimmedUrl) return false;
  if (!trimmedUrl.startsWith('/') && !/^https?:\/\//i.test(trimmedUrl)) return false;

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

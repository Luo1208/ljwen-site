import {
  CABINET_PAPER_RETURN_URL,
  CABINET_RETURN_PARAM,
  CABINET_RETURN_VALUE,
} from '../../../shared/cabinetContract.ts';

export const STUDY_MIN_WIDTH = 960;

export const SOFTWARE_RENDERER_RE =
  /SwiftShader|llvmpipe|Software Rasterizer|Microsoft Basic Render|Apple Software|Mesa OffScreen/i;

export const READER_THEME_STORAGE_KEY = 'ljwen.v2.readerTheme.v1';

export type ReaderDocKind =
  | 'home'
  | 'about'
  | 'works'
  | 'work'
  | 'notes'
  | 'post'
  | 'cabinet'
  | 'online'
  | 'not-found';

export type StudyFallbackReason = 'mobile' | 'no-webgl2' | 'software-gpu';

export type BootGpuState = 'hw' | 'sw' | 'none';

export function parseBootGpuState(raw: string | null | undefined): BootGpuState | null {
  if (raw === 'hw' || raw === 'sw' || raw === 'none') return raw;
  return null;
}

export type StudyDesktopAppId = 'now' | 'profile' | 'works' | 'notes' | 'cabinet';

export interface StudyReturnIntent {
  station: 'monitor' | 'overview';
  app: StudyDesktopAppId;
  lampOn?: boolean;
  postSlug?: string;
  workSlug?: string;
}

export interface ReaderRoute {
  active: boolean;
  doc: ReaderDocKind;
  slug?: string;
  fallbackReason?: StudyFallbackReason;
}

export interface ResolveNavigationInput {
  pathname: string;
  search: string;
  viewportWidth: number;
  isDev: boolean;
  gpu: BootGpuState | (() => BootGpuState);
}

export interface PlanBootHeadInput {
  pathname: string;
  search: string;
  viewportWidth: number;
  isDev: boolean;
  isPortrait: boolean;
  hasStudyReturnState: boolean;
  storedTheme: string | null | undefined;
  probeGpu: () => BootGpuState;
}

export interface BootPreloadImage {
  href: string;
  priority?: 'high';
  id?: 'threshold-preview';
}

export interface BootHeadPlan {
  route: ReaderRoute;
  bootMode?: 'lofi';
  bootTheme?: 'dark';
  bootGpu?: BootGpuState;
  preloadImage?: BootPreloadImage;
  entryChunks: 'paper' | 'study';
}

const QUERY_READER_DOCS: readonly ReaderDocKind[] = [
  'home',
  'about',
  'works',
  'work',
  'notes',
  'post',
  'cabinet',
  'online',
];

function safeDecodeSegment(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function parseCleanPathRoute(pathname: string): ReaderRoute | null {
  const trimmed = pathname
    .replace(/\/+$/, '')
    .replace(/(?:^|\/)index\.html$/i, '')
    .replace(/\/+$/, '');
  if (!trimmed) return null;

  const parts = trimmed.replace(/^\/+/, '').split('/');
  if (parts.length === 1) {
    const [head] = parts;
    if (head === 'about') return { active: true, doc: 'about' };
    if (head === 'online') return { active: true, doc: 'online' };
    if (head === 'cabinet') return { active: true, doc: 'cabinet' };
    if (head === 'work' || head === 'works') return { active: true, doc: 'works' };
    if (head === 'posts' || head === 'notes') return { active: true, doc: 'notes' };
    return { active: true, doc: 'not-found' };
  }

  if (parts.length === 2) {
    const [head, rawSlug] = parts;
    const slug = safeDecodeSegment(rawSlug);
    if (slug !== null && slug.length > 0) {
      if (head === 'work' || head === 'works') return { active: true, doc: 'work', slug };
      if (head === 'posts' || head === 'notes') return { active: true, doc: 'post', slug };
    }
  }

  return { active: true, doc: 'not-found' };
}

function isExplicitReadingParams(params: URLSearchParams): boolean {
  return params.get('reading') === '1' || params.get('mode') === 'reading';
}

export function parseReturnIntent(pathname: string, search: string): StudyReturnIntent | null {
  const params = new URLSearchParams(search);
  if (isExplicitReadingParams(params)) return null;
  if (parseCleanPathRoute(pathname) !== null) return null;
  if (params.get(CABINET_RETURN_PARAM) === CABINET_RETURN_VALUE) {
    return { station: 'monitor', app: 'cabinet', lampOn: true };
  }
  return null;
}

export function resolveNavigation(input: ResolveNavigationInput): ReaderRoute {
  const params = new URLSearchParams(input.search);
  if (isExplicitReadingParams(params)) {
    const rawDoc = params.get('doc') || 'home';
    const doc = QUERY_READER_DOCS.includes(rawDoc as ReaderDocKind)
      ? (rawDoc as ReaderDocKind)
      : 'home';
    const slug = params.get('slug') || undefined;
    return slug ? { active: true, doc, slug } : { active: true, doc };
  }

  const pathRoute = parseCleanPathRoute(input.pathname);
  if (pathRoute) return pathRoute;

  if (params.get(CABINET_RETURN_PARAM) === CABINET_RETURN_VALUE) {
    if (input.viewportWidth < STUDY_MIN_WIDTH) {
      return { active: true, doc: 'cabinet', fallbackReason: 'mobile' };
    }
    const gpuState = typeof input.gpu === 'function' ? input.gpu() : input.gpu;
    if (gpuState === 'none') {
      return { active: true, doc: 'cabinet', fallbackReason: 'no-webgl2' };
    }
    if (gpuState === 'sw') {
      return { active: true, doc: 'cabinet', fallbackReason: 'software-gpu' };
    }
    return { active: false, doc: 'home' };
  }

  const explicitStudy =
    params.get('mode') === 'study' ||
    (input.isDev &&
      (params.get('screen') === '1' ||
        params.get('thresholdStill') === '1' ||
        params.has('page')));

  if (!explicitStudy && input.viewportWidth < STUDY_MIN_WIDTH) {
    return { active: true, doc: 'home', fallbackReason: 'mobile' };
  }

  const gpuState = typeof input.gpu === 'function' ? input.gpu() : input.gpu;
  if (gpuState === 'none') {
    return { active: true, doc: 'home', fallbackReason: 'no-webgl2' };
  }
  if (!explicitStudy && gpuState === 'sw') {
    return { active: true, doc: 'home', fallbackReason: 'software-gpu' };
  }

  return { active: false, doc: 'home' };
}

export function planBootHead(input: PlanBootHeadInput): BootHeadPlan {
  let probedGpu: BootGpuState | undefined;
  const route = resolveNavigation({
    pathname: input.pathname,
    search: input.search,
    viewportWidth: input.viewportWidth,
    isDev: input.isDev,
    gpu: () => {
      if (probedGpu === undefined) {
        probedGpu = input.probeGpu();
      }
      return probedGpu;
    },
  });

  const plan: BootHeadPlan = {
    route,
    entryChunks: route.active ? 'paper' : 'study',
  };
  if (probedGpu !== undefined) {
    plan.bootGpu = probedGpu;
  }
  if (route.active) {
    plan.bootMode = 'lofi';
    if (input.storedTheme === 'dark') {
      plan.bootTheme = 'dark';
    }
    if (route.doc === 'home') {
      plan.preloadImage = { href: '/textures/reading-lamplit.webp?v=walnut' };
    }
  } else if (!input.hasStudyReturnState && parseReturnIntent(input.pathname, input.search) === null) {
    plan.preloadImage = {
      href: input.isPortrait
        ? '/textures/entry_threshold_portrait.webp'
        : '/textures/entry_threshold_still.webp?v=walnut',
      priority: 'high',
      id: 'threshold-preview',
    };
  }
  return plan;
}

export function buildReaderUrl(doc: ReaderDocKind = 'home', slug?: string): string {
  switch (doc) {
    case 'about':
      return '/about/';
    case 'works':
      return '/work/';
    case 'work':
      return slug ? `/work/${encodeURIComponent(slug)}/` : '/work/';
    case 'notes':
      return '/posts/';
    case 'post':
      return slug ? `/posts/${encodeURIComponent(slug)}/` : '/posts/';
    case 'cabinet':
      return CABINET_PAPER_RETURN_URL;
    case 'online':
      return '/online/';
    case 'home':
    case 'not-found':
      return '/?reading=1';
  }
}

export function buildStudyReturnUrl(forceStudy = false): string {
  return forceStudy ? '/?mode=study' : '/';
}

export interface StaticRouteStub {
  path: string;
  title: string;
  description?: string;
}

export interface StaticRouteEssayInput {
  slug: string;
  title: string;
  excerpt: string;
}

export interface StaticRouteWorkInput {
  slug: string;
  title: string;
  summary: string;
}

export const STATIC_READER_ROUTES: readonly StaticRouteStub[] = [
  { path: 'about', title: '关于我 · 空想阁' },
  { path: 'work', title: '造物 · 空想阁' },
  { path: 'works', title: '造物 · 空想阁' },
  { path: 'posts', title: '手记 · 空想阁' },
  { path: 'notes', title: '手记 · 空想阁' },
  { path: 'cabinet', title: '藏录 · 空想阁' },
  { path: 'online', title: '写信给我 · 空想阁' },
];

export function buildStaticRouteStubs(
  essays: readonly StaticRouteEssayInput[],
  works: readonly StaticRouteWorkInput[],
): StaticRouteStub[] {
  return [
    ...STATIC_READER_ROUTES,
    ...essays.map((e) => ({
      path: `posts/${e.slug}`,
      title: `${e.title} · 空想阁`,
      description: e.excerpt,
    })),
    ...works.map((w) => ({
      path: `work/${w.slug}`,
      title: `${w.title} · 空想阁`,
      description: w.summary,
    })),
  ];
}

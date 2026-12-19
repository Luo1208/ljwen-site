import {
  CABINET_PAPER_RETURN_URL,
  CABINET_RETURN_PARAM,
  CABINET_RETURN_VALUE,
  parseMainSitePathname,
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

export function parseCleanPathRoute(pathname: string): ReaderRoute | null {
  const matched = parseMainSitePathname(pathname);
  if (matched === null) return { active: true, doc: 'not-found' };
  if (matched.kind === 'root') return null;
  if (matched.kind === 'section') return { active: true, doc: matched.doc };
  return { active: true, doc: matched.doc, slug: matched.slug };
}

function isExplicitReadingParams(params: URLSearchParams): boolean {
  return params.get('reading') === '1' || params.get('mode') === 'reading';
}

export function shouldShowNoWebGL2Notice(route: ReaderRoute, search: string): boolean {
  if (!route.active || route.fallbackReason !== 'no-webgl2') return false;
  return new URLSearchParams(search).get('mode') === 'study';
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

function resolveStudyOrFallback(
  input: Pick<ResolveNavigationInput, 'viewportWidth' | 'gpu'>,
  fallbackDoc: 'home' | 'cabinet',
  allowSoftOverrides: boolean,
): ReaderRoute {
  if (!allowSoftOverrides && input.viewportWidth < STUDY_MIN_WIDTH) {
    return { active: true, doc: fallbackDoc, fallbackReason: 'mobile' };
  }

  const gpuState = typeof input.gpu === 'function' ? input.gpu() : input.gpu;
  if (gpuState === 'none') {
    return { active: true, doc: fallbackDoc, fallbackReason: 'no-webgl2' };
  }
  if (!allowSoftOverrides && gpuState === 'sw') {
    return { active: true, doc: fallbackDoc, fallbackReason: 'software-gpu' };
  }

  return { active: false, doc: 'home' };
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
    return resolveStudyOrFallback(input, 'cabinet', false);
  }

  const explicitStudy =
    params.get('mode') === 'study' ||
    (input.isDev &&
      (params.get('screen') === '1' ||
        params.get('thresholdStill') === '1' ||
        params.has('page')));

  return resolveStudyOrFallback(input, 'home', explicitStudy);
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

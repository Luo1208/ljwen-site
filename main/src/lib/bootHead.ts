import { probeCanvasWebGL2 } from './gpuGuard.ts';
import {
  READER_THEME_STORAGE_KEY,
  planBootHead,
  type BootHeadPlan,
} from './siteNavigation.ts';

function readStoredTheme(): string | null {
  try {
    return localStorage.getItem(READER_THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function readHasStudyReturnState(): boolean {
  try {
    return Boolean(history.state?.studyReturn);
  } catch {
    return false;
  }
}

function readIsPortrait(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(orientation: portrait)').matches;
  } catch {
    return false;
  }
}

function appendHint(href: string, as: string | null, priority?: 'high'): HTMLLinkElement {
  const link = document.createElement('link');
  link.rel = as ? 'preload' : 'modulepreload';
  if (as) link.as = as;
  if (priority) link.fetchPriority = priority;
  link.href = href;
  document.head.appendChild(link);
  return link;
}

function applyBootPlan(plan: BootHeadPlan): void {
  const dataset = document.documentElement.dataset;
  if (plan.bootGpu) {
    dataset.bootGpu = plan.bootGpu;
  }
  if (plan.bootMode) {
    dataset.bootMode = plan.bootMode;
  }
  if (plan.bootTheme) {
    dataset.bootTheme = plan.bootTheme;
  }

  if (plan.preloadImage) {
    const link = appendHint(plan.preloadImage.href, 'image', plan.preloadImage.priority);
    if (plan.preloadImage.id) {
      link.id = plan.preloadImage.id;
    }
  }

  const meta = document.querySelector<HTMLMetaElement>('meta[name="entry-chunks"]');
  if (meta) {
    const chunks = plan.entryChunks === 'paper' ? meta.dataset.paper : meta.dataset.study;
    if (chunks) {
      for (const href of chunks.split(',')) {
        if (href) appendHint(href, null, 'high');
      }
    }
  }
}

try {
  const plan = planBootHead({
    pathname: location.pathname,
    search: location.search,
    viewportWidth: window.innerWidth,
    isDev: import.meta.env.DEV,
    isPortrait: readIsPortrait(),
    hasStudyReturnState: readHasStudyReturnState(),
    storedTheme: readStoredTheme(),
    probeGpu: () => probeCanvasWebGL2(),
  });
  applyBootPlan(plan);
} catch {
  // Never block document parsing if a restricted browser context throws.
}

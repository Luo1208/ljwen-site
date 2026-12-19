import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  READER_THEME_STORAGE_KEY,
  SOFTWARE_RENDERER_RE,
  STATIC_READER_ROUTES,
  STUDY_MIN_WIDTH,
  buildReaderUrl,
  buildStaticRouteStubs,
  buildStudyReturnUrl,
  parseBootGpuState,
  parseCleanPathRoute,
  parseReturnIntent,
  planBootHead,
  resolveNavigation,
  shouldShowNoWebGL2Notice,
} from '../src/lib/siteNavigation.ts';

describe('siteNavigation: clean paths, trailing slashes & /index.html', () => {
  it('returns null ONLY for canonical root paths (/ and /index.html) so dual-mode resolution continues', () => {
    assert.equal(parseCleanPathRoute('/'), null);
    assert.equal(parseCleanPathRoute('/index.html'), null);
    assert.equal(parseCleanPathRoute('/INDEX.HTML'), null);
  });

  it('parses canonical 1-segment section routes with or without trailing slash or /index.html', () => {
    assert.deepEqual(parseCleanPathRoute('/about'), { active: true, doc: 'about' });
    assert.deepEqual(parseCleanPathRoute('/about/'), { active: true, doc: 'about' });
    assert.deepEqual(parseCleanPathRoute('/about/index.html'), { active: true, doc: 'about' });
    assert.deepEqual(parseCleanPathRoute('/online/'), { active: true, doc: 'online' });
    assert.deepEqual(parseCleanPathRoute('/cabinet/'), { active: true, doc: 'cabinet' });
    assert.deepEqual(parseCleanPathRoute('/work/'), { active: true, doc: 'works' });
    assert.deepEqual(parseCleanPathRoute('/posts/'), { active: true, doc: 'notes' });
    assert.deepEqual(parseCleanPathRoute('/posts/index.html'), { active: true, doc: 'notes' });
  });

  it('parses legacy /works/ and /notes/ 1-segment and 2-segment alias routes', () => {
    assert.deepEqual(parseCleanPathRoute('/works'), { active: true, doc: 'works' });
    assert.deepEqual(parseCleanPathRoute('/works/'), { active: true, doc: 'works' });
    assert.deepEqual(parseCleanPathRoute('/works/index.html'), { active: true, doc: 'works' });
    assert.deepEqual(parseCleanPathRoute('/notes'), { active: true, doc: 'notes' });
    assert.deepEqual(parseCleanPathRoute('/notes/'), { active: true, doc: 'notes' });
    assert.deepEqual(parseCleanPathRoute('/notes/index.html'), { active: true, doc: 'notes' });
    assert.deepEqual(parseCleanPathRoute('/works/rain-glass-sandbox/'), {
      active: true,
      doc: 'work',
      slug: 'rain-glass-sandbox',
    });
    assert.deepEqual(parseCleanPathRoute('/notes/building-3d-rainy-study-with-ai'), {
      active: true,
      doc: 'post',
      slug: 'building-3d-rainy-study-with-ai',
    });
  });

  it('parses canonical 2-segment essay and work routes and decodes valid percent-encoded slugs', () => {
    assert.deepEqual(parseCleanPathRoute('/work/rainy-soundscape-mixer/'), {
      active: true,
      doc: 'work',
      slug: 'rainy-soundscape-mixer',
    });
    assert.deepEqual(parseCleanPathRoute('/posts/domain-and-caddy-self-hosting/index.html'), {
      active: true,
      doc: 'post',
      slug: 'domain-and-caddy-self-hosting',
    });
    assert.deepEqual(parseCleanPathRoute('/posts/hello%20world/'), {
      active: true,
      doc: 'post',
      slug: 'hello world',
    });
  });
});

describe('siteNavigation: malformed %, extra segments & unknown non-root paths', () => {
  it('resolves malformed percent-encoding to LO-FI not-found without throwing URIError', () => {
    for (const badPath of [
      '/posts/%E0%A4%A/',
      '/work/%ZZ',
      '/works/bad%2/',
      '/notes/%E0%A4%A/index.html',
      '/%E0%A4%A/',
    ]) {
      assert.deepEqual(parseCleanPathRoute(badPath), { active: true, doc: 'not-found' }, badPath);
    }
  });

  it('resolves malformed root/slash variants, dot segments, extra segments, 3+ segments & unknown paths to LO-FI not-found', () => {
    for (const invalidPath of [
      '',
      'about',
      '/index.html/',
      '/INDEX.HTML/',
      '/index.html/index.html',
      '//',
      '///',
      '//about/',
      '/about//',
      '/about//index.html',
      '/work/index.html/',
      '/work/index.html/index.html',
      '/posts/./',
      '/posts/../',
      '/posts/%2e/',
      '/posts/%2e%2e/',
      '/about/foo',
      '/cabinet/bar/',
      '/online/baz/index.html',
      '/posts/a/b',
      '/work/a/b/c/',
      '/posts/a/b/index.html',
      '/posts//slug/',
      '/unknown-page/',
      '/xinggui/',
      '/404.html',
      '/foo-index.html',
    ]) {
      assert.deepEqual(parseCleanPathRoute(invalidPath), { active: true, doc: 'not-found' }, invalidPath);
    }
  });

  it('never falls through into HI-FI or probes GPU on malformed root/slash or unknown non-root paths', () => {
    const mustNotProbe = () => {
      throw new Error('GPU probe must not run for non-root paths');
    };
    for (const pathname of [
      '/index.html/',
      '///',
      '//about/',
      '/about//',
      '/work/index.html/',
      '/posts/./',
      '/posts/../',
      '/posts/%E0%A4%A/',
      '/about/foo',
      '/posts/a/b',
      '/unknown/',
    ]) {
      for (const search of ['', '?mode=study', '?return=cabinet']) {
        assert.deepEqual(
          resolveNavigation({
            pathname,
            search,
            viewportWidth: 1440,
            isDev: false,
            gpu: mustNotProbe,
          }),
          { active: true, doc: 'not-found' },
          `${pathname}${search}`,
        );
      }
      assert.equal(parseReturnIntent(pathname, '?return=cabinet'), null, pathname);
    }
  });
});

describe('siteNavigation: legacy reading query compatibility', () => {
  const mustNotProbe = () => {
    throw new Error('GPU probe must not run for explicit reading queries');
  };

  it('supports ?reading=1 and ?mode=reading with default home doc and 0 GPU probes', () => {
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?reading=1', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'home' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?mode=reading', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'home' },
    );
  });

  it('supports legacy ?reading=1&doc=...&slug=... for all readable docs', () => {
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?reading=1&doc=about', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'about' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?reading=1&doc=cabinet', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'cabinet' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?reading=1&doc=online', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'online' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?reading=1&doc=works', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'works' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?reading=1&doc=notes', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'notes' },
    );
    assert.deepEqual(
      resolveNavigation({
        pathname: '/',
        search: '?reading=1&doc=work&slug=rainy-soundscape-mixer',
        viewportWidth: 1440,
        isDev: false,
        gpu: mustNotProbe,
      }),
      { active: true, doc: 'work', slug: 'rainy-soundscape-mixer' },
    );
    assert.deepEqual(
      resolveNavigation({
        pathname: '/',
        search: '?mode=reading&doc=post&slug=building-3d-rainy-study-with-ai',
        viewportWidth: 1440,
        isDev: false,
        gpu: mustNotProbe,
      }),
      { active: true, doc: 'post', slug: 'building-3d-rainy-study-with-ai' },
    );
  });

  it('falls back unknown or invalid doc query params to home and takes priority over non-root paths', () => {
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?reading=1&doc=bogus', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'home' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?reading=1&doc=not-found', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'home' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/posts/', search: '?reading=1&doc=about', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'about' },
    );
  });
});

describe('siteNavigation: dual-mode viewport & GPU priority matrix', () => {
  it('exposes 960px study breakpoint and software renderer matcher', () => {
    assert.equal(STUDY_MIN_WIDTH, 960);
    for (const sw of [
      'Google SwiftShader',
      'llvmpipe (LLVM 15.0.7, 256 bits)',
      'Microsoft Basic Render Driver',
      'Software Rasterizer',
      'Apple Software Renderer',
      'Mesa OffScreen',
    ]) {
      assert.equal(SOFTWARE_RENDERER_RE.test(sw), true, sw);
    }
    for (const hw of [
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0)',
      'Apple M3 Pro',
      'AMD Radeon RX 7800 XT',
    ]) {
      assert.equal(SOFTWARE_RENDERER_RE.test(hw), false, hw);
    }
  });

  it('short-circuits viewports < 960px to mobile LO-FI without probing GPU', () => {
    const mustNotProbe = () => {
      throw new Error('Mobile viewport must not probe WebGL2');
    };
    for (const width of [320, 390, 959]) {
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search: '', viewportWidth: width, isDev: false, gpu: mustNotProbe }),
        { active: true, doc: 'home', fallbackReason: 'mobile' },
        `width=${width}`,
      );
    }
  });

  it('routes desktop >= 960px on root by GPU capability (hw -> HI-FI, sw -> software-gpu, none -> no-webgl2)', () => {
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '', viewportWidth: 960, isDev: false, gpu: 'hw' }),
      { active: false, doc: 'home' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/index.html', search: '', viewportWidth: 1440, isDev: false, gpu: 'hw' }),
      { active: false, doc: 'home' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '', viewportWidth: 1440, isDev: false, gpu: 'sw' }),
      { active: true, doc: 'home', fallbackReason: 'software-gpu' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '', viewportWidth: 1440, isDev: false, gpu: 'none' }),
      { active: true, doc: 'home', fallbackReason: 'no-webgl2' },
    );
  });

  it('allows ?mode=study to override mobile and software GPU, but still falls back when WebGL2 is absent', () => {
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?mode=study', viewportWidth: 390, isDev: false, gpu: 'hw' }),
      { active: false, doc: 'home' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?mode=study', viewportWidth: 390, isDev: false, gpu: 'sw' }),
      { active: false, doc: 'home' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?mode=study', viewportWidth: 1440, isDev: false, gpu: 'sw' }),
      { active: false, doc: 'home' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?mode=study', viewportWidth: 390, isDev: false, gpu: 'none' }),
      { active: true, doc: 'home', fallbackReason: 'no-webgl2' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?mode=study', viewportWidth: 1440, isDev: false, gpu: 'none' }),
      { active: true, doc: 'home', fallbackReason: 'no-webgl2' },
    );
  });

  it('signals explicit no-WebGL2 notice ONLY when ?mode=study falls back due to no-webgl2', () => {
    const desktopExplicit = resolveNavigation({
      pathname: '/',
      search: '?mode=study',
      viewportWidth: 1440,
      isDev: false,
      gpu: 'none',
    });
    assert.equal(shouldShowNoWebGL2Notice(desktopExplicit, '?mode=study'), true);

    const mobileExplicit = resolveNavigation({
      pathname: '/',
      search: '?mode=study',
      viewportWidth: 390,
      isDev: false,
      gpu: 'none',
    });
    assert.equal(shouldShowNoWebGL2Notice(mobileExplicit, '?mode=study'), true);

    // Passive fallback without ?mode=study stays quiet
    const passiveRoot = resolveNavigation({
      pathname: '/',
      search: '',
      viewportWidth: 1440,
      isDev: false,
      gpu: 'none',
    });
    assert.equal(shouldShowNoWebGL2Notice(passiveRoot, ''), false);

    // Entering HI-FI via ?mode=study (sw or hw) never shows notice
    const studySw = resolveNavigation({
      pathname: '/',
      search: '?mode=study',
      viewportWidth: 1440,
      isDev: false,
      gpu: 'sw',
    });
    assert.equal(shouldShowNoWebGL2Notice(studySw, '?mode=study'), false);

    // Explicit reading or non-root clean route with ?mode=study does not show no-webgl2 notice
    const nonRoot = resolveNavigation({
      pathname: '/about/',
      search: '?mode=study',
      viewportWidth: 1440,
      isDev: false,
      gpu: 'none',
    });
    assert.equal(shouldShowNoWebGL2Notice(nonRoot, '?mode=study'), false);
    const explicitReading = resolveNavigation({
      pathname: '/',
      search: '?reading=1&mode=study',
      viewportWidth: 1440,
      isDev: false,
      gpu: 'none',
    });
    assert.equal(shouldShowNoWebGL2Notice(explicitReading, '?reading=1&mode=study'), false);
  });
});

describe('siteNavigation: DEV vs PROD parameter isolation', () => {
  it('enables DEV-only study trigger params (?screen=1, ?thresholdStill=1, ?page=...) when isDev=true', () => {
    for (const search of ['?screen=1', '?screen=1&monitor=on&ch=4', '?thresholdStill=1', '?page=desk', '?page=radio']) {
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search, viewportWidth: 390, isDev: true, gpu: 'hw' }),
        { active: false, doc: 'home' },
        `mobile DEV ${search}`,
      );
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search, viewportWidth: 1440, isDev: true, gpu: 'sw' }),
        { active: false, doc: 'home' },
        `sw DEV ${search}`,
      );
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search, viewportWidth: 1440, isDev: true, gpu: 'none' }),
        { active: true, doc: 'home', fallbackReason: 'no-webgl2' },
        `none DEV ${search}`,
      );
    }
  });

  it('strictly ignores all DEV-only trial params when isDev=false', () => {
    const mustNotProbe = () => {
      throw new Error('Mobile PROD must not probe GPU for DEV-only params');
    };
    for (const search of [
      '?screen=1',
      '?screen=1&monitor=on&ch=4',
      '?thresholdStill=1',
      '?page=desk',
      '?lamp=off&glasses=1&boot=1&poweroff=1',
      '?bikeSpin=1&stats=1&bounce=1&spell=1&yaw=1&pitch=0&zoom=1',
    ]) {
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search, viewportWidth: 390, isDev: false, gpu: mustNotProbe }),
        { active: true, doc: 'home', fallbackReason: 'mobile' },
        `mobile PROD ${search}`,
      );
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search, viewportWidth: 1440, isDev: false, gpu: 'sw' }),
        { active: true, doc: 'home', fallbackReason: 'software-gpu' },
        `sw PROD ${search}`,
      );
    }
  });
});

describe('siteNavigation: pure canonical URL builders (zero window dependency)', () => {
  it('builds canonical clean URLs for all reader docs without accessing global window', () => {
    assert.equal('window' in globalThis, false);
    assert.equal(buildReaderUrl(), '/?reading=1');
    assert.equal(buildReaderUrl('home'), '/?reading=1');
    assert.equal(buildReaderUrl('not-found'), '/?reading=1');
    assert.equal(buildReaderUrl('about'), '/about/');
    assert.equal(buildReaderUrl('works'), '/work/');
    assert.equal(buildReaderUrl('work'), '/work/');
    assert.equal(buildReaderUrl('work', ''), '/work/');
    assert.equal(buildReaderUrl('work', 'rain-glass-sandbox'), '/work/rain-glass-sandbox/');
    assert.equal(buildReaderUrl('notes'), '/posts/');
    assert.equal(buildReaderUrl('post'), '/posts/');
    assert.equal(buildReaderUrl('post', ''), '/posts/');
    assert.equal(
      buildReaderUrl('post', 'building-3d-rainy-study-with-ai'),
      '/posts/building-3d-rainy-study-with-ai/',
    );
    assert.equal(buildReaderUrl('cabinet'), '/cabinet/');
    assert.equal(buildReaderUrl('online'), '/online/');
  });

  it('percent-encodes special slug characters so generated URLs round-trip cleanly', () => {
    const url = buildReaderUrl('post', 'hello world');
    assert.equal(url, '/posts/hello%20world/');
    assert.deepEqual(parseCleanPathRoute(url), { active: true, doc: 'post', slug: 'hello world' });
  });

  it('builds canonical study return URLs without accessing global window', () => {
    assert.equal('window' in globalThis, false);
    assert.equal(buildStudyReturnUrl(), '/');
    assert.equal(buildStudyReturnUrl(false), '/');
    assert.equal(buildStudyReturnUrl(true), '/?mode=study');
  });
});

describe('siteNavigation: static route stub builder & shared theme storage key', () => {
  it('exposes the shared reader theme storage key', () => {
    assert.equal(READER_THEME_STORAGE_KEY, 'ljwen.v2.readerTheme.v1');
  });

  it('builds canonical and backwards-compatible alias static directory stubs plus essay and work stubs', () => {
    const stubs = buildStaticRouteStubs(
      [{ slug: 'sample-essay', title: '手记样本', excerpt: '摘要内容' }],
      [{ slug: 'sample-work', title: '造物样本', summary: '简介内容' }],
    );

    assert.deepEqual(STATIC_READER_ROUTES, [
      { path: 'about', title: '关于我 · 空想阁' },
      { path: 'work', title: '造物 · 空想阁' },
      { path: 'works', title: '造物 · 空想阁' },
      { path: 'posts', title: '手记 · 空想阁' },
      { path: 'notes', title: '手记 · 空想阁' },
      { path: 'cabinet', title: '藏录 · 空想阁' },
      { path: 'online', title: '写信给我 · 空想阁' },
    ]);

    assert.deepEqual(stubs, [
      { path: 'about', title: '关于我 · 空想阁' },
      { path: 'work', title: '造物 · 空想阁' },
      { path: 'works', title: '造物 · 空想阁' },
      { path: 'posts', title: '手记 · 空想阁' },
      { path: 'notes', title: '手记 · 空想阁' },
      { path: 'cabinet', title: '藏录 · 空想阁' },
      { path: 'online', title: '写信给我 · 空想阁' },
      { path: 'posts/sample-essay', title: '手记样本 · 空想阁', description: '摘要内容' },
      { path: 'work/sample-work', title: '造物样本 · 空想阁', description: '简介内容' },
    ]);
  });
});

describe('siteNavigation: data-boot-gpu attribute parser', () => {
  it('accepts hw, sw, and none and rejects missing or malformed values', () => {
    assert.equal(parseBootGpuState('hw'), 'hw');
    assert.equal(parseBootGpuState('sw'), 'sw');
    assert.equal(parseBootGpuState('none'), 'none');
    assert.equal(parseBootGpuState(undefined), null);
    assert.equal(parseBootGpuState(null), null);
    assert.equal(parseBootGpuState(''), null);
    assert.equal(parseBootGpuState('HW'), null);
    assert.equal(parseBootGpuState('software'), null);
  });
});

describe('siteNavigation: head boot planner (LO-FI short-circuit & preloads)', () => {
  it('plans mobile root as LO-FI home with 0 GPU probes, dark-theme anti-FOUC, paper chunks & lamplit preload', () => {
    let probes = 0;
    const plan = planBootHead({
      pathname: '/',
      search: '',
      viewportWidth: 390,
      isDev: false,
      isPortrait: true,
      hasStudyReturnState: false,
      storedTheme: 'dark',
      probeGpu: () => {
        probes += 1;
        return 'hw';
      },
    });
    assert.equal(probes, 0);
    assert.deepEqual(plan, {
      route: { active: true, doc: 'home', fallbackReason: 'mobile' },
      bootMode: 'lofi',
      bootTheme: 'dark',
      preloadImage: { href: '/textures/reading-lamplit.webp?v=walnut' },
      entryChunks: 'paper',
    });
  });

  it('plans clean, unknown, and malformed non-root paths as LO-FI with 0 GPU probes and no home image preload', () => {
    let probes = 0;
    const probeGpu = () => {
      probes += 1;
      return 'hw' as const;
    };
    for (const pathname of ['/about/', '/posts/', '/posts/domain-and-caddy-self-hosting/', '/cabinet/', '/posts/%E0%A4%A/', '/unknown/']) {
      const plan = planBootHead({
        pathname,
        search: '',
        viewportWidth: 1440,
        isDev: false,
        isPortrait: false,
        hasStudyReturnState: false,
        storedTheme: 'light',
        probeGpu,
      });
      assert.equal(plan.bootMode, 'lofi', pathname);
      assert.equal(plan.bootTheme, undefined, pathname);
      assert.equal(plan.bootGpu, undefined, pathname);
      assert.equal(plan.preloadImage, undefined, pathname);
      assert.equal(plan.entryChunks, 'paper', pathname);
    }
    assert.equal(probes, 0);
  });

  it('preloads lamplit image for explicit reading home queries only and skips GPU probe', () => {
    let probes = 0;
    const probeGpu = () => {
      probes += 1;
      return 'hw' as const;
    };
    const homePlan = planBootHead({
      pathname: '/',
      search: '?reading=1&doc=home',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: false,
      storedTheme: null,
      probeGpu,
    });
    assert.deepEqual(homePlan.preloadImage, { href: '/textures/reading-lamplit.webp?v=walnut' });
    assert.equal(homePlan.bootGpu, undefined);
    assert.equal(homePlan.entryChunks, 'paper');

    const aboutPlan = planBootHead({
      pathname: '/',
      search: '?reading=1&doc=about',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: false,
      storedTheme: 'dark',
      probeGpu,
    });
    assert.equal(aboutPlan.preloadImage, undefined);
    assert.equal(aboutPlan.bootTheme, 'dark');
    assert.equal(aboutPlan.bootGpu, undefined);
    assert.equal(probes, 0);
  });
});

describe('siteNavigation: head boot planner (HI-FI probe handoff & threshold preview)', () => {
  it('probes GPU once on desktop hardware root, preloads landscape/portrait threshold preview, and ignores stored dark theme', () => {
    let probes = 0;
    const landscape = planBootHead({
      pathname: '/',
      search: '',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: false,
      storedTheme: 'dark',
      probeGpu: () => {
        probes += 1;
        return 'hw';
      },
    });
    assert.equal(probes, 1);
    assert.deepEqual(landscape, {
      route: { active: false, doc: 'home' },
      bootGpu: 'hw',
      preloadImage: {
        href: '/textures/entry_threshold_still.webp?v=walnut',
        priority: 'high',
        id: 'threshold-preview',
      },
      entryChunks: 'study',
    });

    const portrait = planBootHead({
      pathname: '/',
      search: '',
      viewportWidth: 1000,
      isDev: false,
      isPortrait: true,
      hasStudyReturnState: false,
      storedTheme: null,
      probeGpu: () => 'hw',
    });
    assert.deepEqual(portrait.preloadImage, {
      href: '/textures/entry_threshold_portrait.webp',
      priority: 'high',
      id: 'threshold-preview',
    });
  });

  it('skips threshold preview when history.state already carries studyReturn while keeping study chunks', () => {
    const plan = planBootHead({
      pathname: '/',
      search: '',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: true,
      storedTheme: null,
      probeGpu: () => 'hw',
    });
    assert.deepEqual(plan, {
      route: { active: false, doc: 'home' },
      bootGpu: 'hw',
      entryChunks: 'study',
    });
  });

  it('records bootGpu=sw/none and falls back to LO-FI home with dark-theme anti-FOUC on software or missing WebGL2', () => {
    let swProbes = 0;
    const swPlan = planBootHead({
      pathname: '/',
      search: '',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: false,
      storedTheme: 'dark',
      probeGpu: () => {
        swProbes += 1;
        return 'sw';
      },
    });
    assert.equal(swProbes, 1);
    assert.deepEqual(swPlan, {
      route: { active: true, doc: 'home', fallbackReason: 'software-gpu' },
      bootGpu: 'sw',
      bootMode: 'lofi',
      bootTheme: 'dark',
      preloadImage: { href: '/textures/reading-lamplit.webp?v=walnut' },
      entryChunks: 'paper',
    });

    const nonePlan = planBootHead({
      pathname: '/',
      search: '?mode=study',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: false,
      storedTheme: 'dark',
      probeGpu: () => 'none',
    });
    assert.deepEqual(nonePlan, {
      route: { active: true, doc: 'home', fallbackReason: 'no-webgl2' },
      bootGpu: 'none',
      bootMode: 'lofi',
      bootTheme: 'dark',
      preloadImage: { href: '/textures/reading-lamplit.webp?v=walnut' },
      entryChunks: 'paper',
    });
  });

  it('allows explicit study (?mode=study or DEV ?screen=1) on mobile/sw while PROD ignores DEV params with 0 probes on mobile', () => {
    const swStudy = planBootHead({
      pathname: '/',
      search: '?mode=study',
      viewportWidth: 390,
      isDev: false,
      isPortrait: true,
      hasStudyReturnState: false,
      storedTheme: 'dark',
      probeGpu: () => 'sw',
    });
    assert.deepEqual(swStudy, {
      route: { active: false, doc: 'home' },
      bootGpu: 'sw',
      preloadImage: {
        href: '/textures/entry_threshold_portrait.webp',
        priority: 'high',
        id: 'threshold-preview',
      },
      entryChunks: 'study',
    });

    let prodProbes = 0;
    const prodScreen = planBootHead({
      pathname: '/',
      search: '?screen=1',
      viewportWidth: 390,
      isDev: false,
      isPortrait: true,
      hasStudyReturnState: false,
      storedTheme: null,
      probeGpu: () => {
        prodProbes += 1;
        return 'hw';
      },
    });
    assert.equal(prodProbes, 0);
    assert.equal(prodScreen.bootGpu, undefined);
    assert.equal(prodScreen.bootMode, 'lofi');

    let devProbes = 0;
    const devScreen = planBootHead({
      pathname: '/',
      search: '?screen=1',
      viewportWidth: 390,
      isDev: true,
      isPortrait: true,
      hasStudyReturnState: false,
      storedTheme: null,
      probeGpu: () => {
        devProbes += 1;
        return 'hw';
      },
    });
    assert.equal(devProbes, 1);
    assert.equal(devScreen.bootGpu, 'hw');
    assert.equal(devScreen.bootMode, undefined);
    assert.equal(devScreen.entryChunks, 'study');
  });
});

describe('siteNavigation: production /?return=cabinet intent & capability routing', () => {
  it('parses ?return=cabinet only on root paths without explicit reading query', () => {
    assert.deepEqual(parseReturnIntent('/', '?return=cabinet'), {
      station: 'monitor',
      app: 'cabinet',
      lampOn: true,
    });
    assert.deepEqual(parseReturnIntent('/index.html', '?return=cabinet'), {
      station: 'monitor',
      app: 'cabinet',
      lampOn: true,
    });
    assert.equal(parseReturnIntent('/', ''), null);
    assert.equal(parseReturnIntent('/', '?return=about'), null);
    assert.equal(parseReturnIntent('/', '?return=CABINET'), null);
    assert.equal(parseReturnIntent('/', '?return='), null);
    assert.equal(parseReturnIntent('/', '?reading=1&return=cabinet'), null);
    assert.equal(parseReturnIntent('/', '?mode=reading&return=cabinet'), null);
    assert.equal(parseReturnIntent('/about/', '?return=cabinet'), null);
    assert.equal(parseReturnIntent('/cabinet/', '?return=cabinet'), null);
  });

  it('routes /?return=cabinet by capability: desktop hw -> HI-FI; mobile/sw/none -> LO-FI cabinet', () => {
    const mustNotProbe = () => {
      throw new Error('Mobile /?return=cabinet must not probe WebGL2');
    };
    for (const isDev of [false, true]) {
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search: '?return=cabinet', viewportWidth: 390, isDev, gpu: mustNotProbe }),
        { active: true, doc: 'cabinet', fallbackReason: 'mobile' },
        `mobile isDev=${isDev}`,
      );
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search: '?return=cabinet', viewportWidth: 959, isDev, gpu: mustNotProbe }),
        { active: true, doc: 'cabinet', fallbackReason: 'mobile' },
        `959px isDev=${isDev}`,
      );
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search: '?return=cabinet', viewportWidth: 1440, isDev, gpu: 'hw' }),
        { active: false, doc: 'home' },
        `desktop hw isDev=${isDev}`,
      );
      assert.deepEqual(
        resolveNavigation({ pathname: '/index.html', search: '?return=cabinet', viewportWidth: 960, isDev, gpu: 'hw' }),
        { active: false, doc: 'home' },
        `index.html 960 hw isDev=${isDev}`,
      );
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search: '?return=cabinet', viewportWidth: 1440, isDev, gpu: 'sw' }),
        { active: true, doc: 'cabinet', fallbackReason: 'software-gpu' },
        `desktop sw isDev=${isDev}`,
      );
      assert.deepEqual(
        resolveNavigation({ pathname: '/', search: '?return=cabinet', viewportWidth: 1440, isDev, gpu: 'none' }),
        { active: true, doc: 'cabinet', fallbackReason: 'no-webgl2' },
        `desktop none isDev=${isDev}`,
      );
    }

    // Priority 1 (explicit reading) & Priority 2 (non-root path) still win over return=cabinet
    assert.deepEqual(
      resolveNavigation({ pathname: '/', search: '?reading=1&return=cabinet', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'home' },
    );
    assert.deepEqual(
      resolveNavigation({ pathname: '/about/', search: '?return=cabinet', viewportWidth: 1440, isDev: false, gpu: mustNotProbe }),
      { active: true, doc: 'about' },
    );
  });

  it('plans boot head for /?return=cabinet: desktop hw skips #threshold-preview; mobile/sw/none load paper without lamplit', () => {
    let hwProbes = 0;
    const desktopHw = planBootHead({
      pathname: '/',
      search: '?return=cabinet',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: false,
      storedTheme: 'dark',
      probeGpu: () => {
        hwProbes += 1;
        return 'hw';
      },
    });
    assert.equal(hwProbes, 1);
    assert.deepEqual(desktopHw, {
      route: { active: false, doc: 'home' },
      bootGpu: 'hw',
      entryChunks: 'study',
    });

    let mobileProbes = 0;
    const mobilePlan = planBootHead({
      pathname: '/',
      search: '?return=cabinet',
      viewportWidth: 390,
      isDev: false,
      isPortrait: true,
      hasStudyReturnState: false,
      storedTheme: 'dark',
      probeGpu: () => {
        mobileProbes += 1;
        return 'hw';
      },
    });
    assert.equal(mobileProbes, 0);
    assert.deepEqual(mobilePlan, {
      route: { active: true, doc: 'cabinet', fallbackReason: 'mobile' },
      bootMode: 'lofi',
      bootTheme: 'dark',
      entryChunks: 'paper',
    });

    const swPlan = planBootHead({
      pathname: '/',
      search: '?return=cabinet',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: false,
      storedTheme: null,
      probeGpu: () => 'sw',
    });
    assert.deepEqual(swPlan, {
      route: { active: true, doc: 'cabinet', fallbackReason: 'software-gpu' },
      bootGpu: 'sw',
      bootMode: 'lofi',
      entryChunks: 'paper',
    });

    const nonePlan = planBootHead({
      pathname: '/',
      search: '?return=cabinet',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: false,
      storedTheme: null,
      probeGpu: () => 'none',
    });
    assert.deepEqual(nonePlan, {
      route: { active: true, doc: 'cabinet', fallbackReason: 'no-webgl2' },
      bootGpu: 'none',
      bootMode: 'lofi',
      entryChunks: 'paper',
    });

    // Legacy DEV params must NOT skip threshold preview in production
    const prodLegacy = planBootHead({
      pathname: '/',
      search: '?screen=1&monitor=on&ch=4',
      viewportWidth: 1440,
      isDev: false,
      isPortrait: false,
      hasStudyReturnState: false,
      storedTheme: null,
      probeGpu: () => 'hw',
    });
    assert.equal(prodLegacy.preloadImage?.id, 'threshold-preview');
  });
});

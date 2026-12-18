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
  parseCleanPathRoute,
  resolveNavigation,
} from '../src/lib/siteNavigation.ts';

describe('siteNavigation: clean paths, trailing slashes & /index.html', () => {
  it('returns null for root paths so dual-mode resolution continues', () => {
    assert.equal(parseCleanPathRoute('/'), null);
    assert.equal(parseCleanPathRoute(''), null);
    assert.equal(parseCleanPathRoute('/index.html'), null);
    assert.equal(parseCleanPathRoute('/INDEX.HTML'), null);
    assert.equal(parseCleanPathRoute('///'), null);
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

  it('resolves extra segments, 3+ segments, empty inner segments & unknown paths to LO-FI not-found', () => {
    for (const invalidPath of [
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

  it('never falls through into HI-FI or probes GPU on unknown/malformed non-root paths', () => {
    const mustNotProbe = () => {
      throw new Error('GPU probe must not run for non-root paths');
    };
    for (const pathname of ['/posts/%E0%A4%A/', '/about/foo', '/posts/a/b', '/unknown/']) {
      assert.deepEqual(
        resolveNavigation({
          pathname,
          search: '?mode=study',
          viewportWidth: 1440,
          isDev: false,
          gpu: mustNotProbe,
        }),
        { active: true, doc: 'not-found' },
        pathname,
      );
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

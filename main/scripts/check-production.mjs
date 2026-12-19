// Production static-build readiness verifier (mirrors static Caddy file_server: zero SPA fallback!).
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { loadPlaywright } from '../../scripts/resolve-playwright.mjs';

const require = createRequire(import.meta.url);
const { chromium } = loadPlaywright();
const config = require('./pw-webgl-config.json').browser;

const DIST = resolve(import.meta.dirname, '..', 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.txt': 'text/plain; charset=utf-8',
};

function startCaddyLikeServer() {
  return new Promise((resolveServer) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const rel = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
      let filePath = join(DIST, rel);
      if (existsSync(filePath) && statSync(filePath).isDirectory()) {
        filePath = join(filePath, 'index.html');
      }
      if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
        const notFound = join(DIST, '404.html');
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(existsSync(notFound) ? readFileSync(notFound) : '404');
        return;
      }
      const ext = extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(readFileSync(filePath));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, base: `http://127.0.0.1:${addr.port}` });
    });
  });
}

const HEAVY_3D_RE = /\/assets\/(three|postprocessing|StudySceneEngine)-|\/models\/.*\.glb(\.gz)?$|\/textures\/lm_.*\.webp$/;

function installWebGL2Tracker(page, { forceSwiftShader = false, disableWebGL2 = false } = {}) {
  return page.addInitScript(({ swiftShader, noWebGL2 }) => {
    const events = [];
    window.__webgl2Events = events;
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs, ...rest) {
      const gl = noWebGL2 && type === 'webgl2' ? null : orig.call(this, type, attrs, ...rest);
      if (type === 'webgl2') {
        events.push({
          created: Boolean(gl),
          readyState: document.readyState,
          powerPreference: attrs && typeof attrs === 'object' ? attrs.powerPreference ?? null : null,
          failIfMajorPerformanceCaveat: Boolean(
            attrs && typeof attrs === 'object' && attrs.failIfMajorPerformanceCaveat,
          ),
        });
      }
      if (swiftShader && gl && (type === 'webgl2' || type === 'webgl')) {
        const origParam = gl.getParameter.bind(gl);
        const origExt = gl.getExtension.bind(gl);
        gl.getExtension = (name) =>
          name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : origExt(name);
        gl.getParameter = (p) => (p === 0x9246 ? 'Google SwiftShader' : origParam(p));
      }
      return gl;
    };
  }, { swiftShader: forceSwiftShader, noWebGL2: disableWebGL2 });
}

async function withTrackedPage(
  browser,
  {
    viewport = { width: 1440, height: 900 },
    trackWebGL2 = false,
    forceSwiftShader = false,
    disableWebGL2 = false,
  } = {},
  fn,
) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  if (trackWebGL2 || forceSwiftShader || disableWebGL2) {
    await installWebGL2Tracker(page, { forceSwiftShader, disableWebGL2 });
  }
  const errors = [];
  const heavy3d = [];
  const external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', (r) => {
    const u = new URL(r.url());
    if ((u.protocol === 'http:' || u.protocol === 'https:') && u.hostname !== '127.0.0.1') external.push(r.url());
    if (HEAVY_3D_RE.test(u.pathname)) heavy3d.push(u.pathname);
  });
  try {
    return await fn({ ctx, page, errors, heavy3d, external });
  } finally {
    await ctx.close();
  }
}

const { server, base } = await startCaddyLikeServer();
const browser = await chromium.launch(config.launchOptions);

async function verifyCabinetReturnFallback({
  label,
  viewport,
  forceSwiftShader = false,
  expectedBootGpu,
  expectedCreatedContexts,
}) {
  await withTrackedPage(
    browser,
    { viewport, trackWebGL2: true, forceSwiftShader },
    async ({ page, errors, heavy3d }) => {
      await page.goto(`${base}/?return=cabinet`, { waitUntil: 'networkidle' });
      await page.locator('.real-reader-root .rr-main h1').waitFor();
      await page.waitForFunction(() => location.pathname === '/cabinet/' && location.search === '');
      const state = await page.evaluate(() => ({
        pathname: location.pathname,
        search: location.search,
        h1: document.querySelector('.real-reader-root .rr-main h1')?.textContent?.trim(),
        bootMode: document.documentElement.dataset.bootMode,
        bootGpu: document.documentElement.dataset.bootGpu,
        hasLamplitPreload: Boolean(document.querySelector('link[rel="preload"][href*="reading-lamplit"]')),
        webgl2Events: window.__webgl2Events,
      }));
      assert.equal(state.pathname, '/cabinet/');
      assert.equal(state.search, '');
      assert.equal(state.h1, '藏录');
      assert.equal(state.bootMode, 'lofi');
      assert.equal(state.bootGpu, expectedBootGpu, `${label} data-boot-gpu mismatch`);
      assert.equal(state.hasLamplitPreload, false, `${label} must not preload home lamplit image`);
      assert.equal(
        state.webgl2Events.filter((e) => e.created).length,
        expectedCreatedContexts,
        `${label} WebGL2 context count mismatch: ${JSON.stringify(state.webgl2Events)}`,
      );
      if (expectedCreatedContexts === 0) {
        assert.deepEqual(state.webgl2Events, [], `${label} must create 0 WebGL2 contexts`);
      }
      assert.deepEqual(heavy3d, [], `${label} must download 0 3D assets: ${heavy3d}`);
      assert.deepEqual(errors, [], `${label} errors: ${errors}`);
    },
  );
}

try {
  // 1. Mobile (< 960px) visits "/": zero 3D assets, zero WebGL2 probes, instant LO-FI, zero trial bar, zero overflow
  for (const [width, height] of [[390, 844], [320, 640]]) {
    await withTrackedPage(
      browser,
      { viewport: { width, height }, trackWebGL2: true },
      async ({ page, errors, heavy3d, external }) => {
        await page.goto(`${base}/`, { waitUntil: 'networkidle' });
        await page.locator('.real-reader-root').waitFor();
        assert.equal(await page.locator('#proof, #unfold').count(), 0, 'Production must not render #proof or #unfold');
        assert.deepEqual(heavy3d, [], `Mobile ${width}px must download 0 3D chunks/models, got ${heavy3d}`);
        assert.deepEqual(external, [], `External requests forbidden: ${external}`);
        const mobileBoot = await page.evaluate(() => ({
          bootMode: document.documentElement.dataset.bootMode,
          bootGpu: document.documentElement.dataset.bootGpu,
          webgl2Events: window.__webgl2Events,
          hasLamplitPreload: Boolean(document.querySelector('link[rel="preload"][href="/textures/reading-lamplit.webp?v=walnut"]')),
          hasPaperPreload: Boolean(document.querySelector('link[rel="modulepreload"][href*="RealPaperReader-"]')),
          hasStudyPreload: Boolean(document.querySelector('link[rel="modulepreload"][href*="StudySceneEngine-"]')),
        }));
        assert.equal(mobileBoot.bootMode, 'lofi');
        assert.equal(mobileBoot.bootGpu, undefined, `Mobile ${width}px must leave data-boot-gpu unset`);
        assert.deepEqual(mobileBoot.webgl2Events, [], `Mobile ${width}px must create 0 WebGL2 contexts`);
        assert.equal(mobileBoot.hasLamplitPreload, true, `Mobile ${width}px home must preload reading-lamplit image`);
        assert.equal(mobileBoot.hasPaperPreload, true, `Mobile ${width}px must modulepreload RealPaperReader chunk`);
        assert.equal(mobileBoot.hasStudyPreload, false, `Mobile ${width}px must not modulepreload StudySceneEngine chunk`);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert(overflow <= 0, `Mobile ${width}px horizontal overflow: ${overflow}`);
        assert.deepEqual(errors, [], `Mobile ${width}px errors: ${errors}`);
      },
    );
  }
  console.log('1. Mobile 390/320 default LO-FI + 0 WebGL2 probes + zero 3D download + zero overflow OK');

  // 2. Clean static multi-page routes (exact Caddy file_server semantics) + 0 WebGL2 probes + dark anti-FOUC + print CSS
  await withTrackedPage(browser, { trackWebGL2: true }, async ({ page, errors, heavy3d, external }) => {
    const routeExpectations = [
      ['/about/', '关于我'],
      ['/posts/', '手记'],
      ['/posts/domain-and-caddy-self-hosting/', '服务器的搭建以及域名的选择'],
      ['/work/', '造物'],
      ['/work/rainy-soundscape-mixer/', '雨夜声景调音台'],
      ['/cabinet/', '藏录'],
      ['/online/', '写信给我'],
    ];
    for (const [path, heading] of routeExpectations) {
      const resp = await page.goto(`${base}${path}`, { waitUntil: 'networkidle' });
      assert.equal(resp?.status(), 200, `${path} must return 200`);
      await page.locator('.real-reader-root .rr-main h1').waitFor();
      const h1 = await page.locator('.real-reader-root .rr-main h1').innerText();
      assert(h1.includes(heading), `${path} expected heading containing "${heading}", got "${h1}"`);
      assert.equal(await page.locator('#proof, #unfold').count(), 0);
      const routeBoot = await page.evaluate(() => ({
        bootMode: document.documentElement.dataset.bootMode,
        bootGpu: document.documentElement.dataset.bootGpu,
        webgl2Events: window.__webgl2Events,
        hasLamplitPreload: Boolean(document.querySelector('link[rel="preload"][href*="reading-lamplit"]')),
      }));
      assert.equal(routeBoot.bootMode, 'lofi', `${path} must set data-boot-mode="lofi"`);
      assert.equal(routeBoot.bootGpu, undefined, `${path} must leave data-boot-gpu unset`);
      assert.deepEqual(routeBoot.webgl2Events, [], `${path} must create 0 WebGL2 contexts`);
      assert.equal(routeBoot.hasLamplitPreload, false, `${path} must not preload home lamplit image`);
    }
    assert.deepEqual(heavy3d, [], `Static LO-FI routes must download 0 3D chunks: ${heavy3d}`);

    // Verify dark-theme anti-FOUC on LO-FI clean route (still 0 WebGL2 probes)
    await page.evaluate(() => localStorage.setItem('ljwen.v2.readerTheme.v1', 'dark'));
    await page.goto(`${base}/about/`, { waitUntil: 'networkidle' });
    await page.locator('.real-reader-root.is-dark').waitFor();
    const darkBoot = await page.evaluate(() => ({
      bootMode: document.documentElement.dataset.bootMode,
      bootTheme: document.documentElement.dataset.bootTheme,
      bootGpu: document.documentElement.dataset.bootGpu,
      htmlBg: getComputedStyle(document.documentElement).backgroundColor,
      webgl2Events: window.__webgl2Events,
    }));
    assert.equal(darkBoot.bootMode, 'lofi', 'Dark LO-FI must set data-boot-mode="lofi"');
    assert.equal(darkBoot.bootTheme, 'dark', 'Dark LO-FI must set data-boot-theme="dark"');
    assert.equal(darkBoot.bootGpu, undefined, 'Dark LO-FI clean route must leave data-boot-gpu unset');
    assert.equal(darkBoot.htmlBg, 'rgb(12, 17, 26)', 'Dark LO-FI anti-FOUC background must be #0c111a');
    assert.deepEqual(darkBoot.webgl2Events, [], 'Dark LO-FI clean route must create 0 WebGL2 contexts');
    await page.evaluate(() => localStorage.removeItem('ljwen.v2.readerTheme.v1'));

    // Verify @media print on an essay page
    await page.goto(`${base}/posts/building-3d-rainy-study-with-ai/`, { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });
    const printCheck = await page.evaluate(() => {
      const header = document.querySelector('.rr-header');
      const root = document.querySelector('.real-reader-root');
      return {
        headerDisplay: header ? getComputedStyle(header).display : 'missing',
        bg: root ? getComputedStyle(root).backgroundColor : '',
      };
    });
    assert.equal(printCheck.headerDisplay, 'none', 'Header must hide in print');
    assert.equal(printCheck.bg, 'rgb(255, 255, 255)', 'Print background must be white');
    await page.emulateMedia({ media: 'screen' });

    // Verify xinggui subsite
    const rSub = await page.goto(`${base}/xinggui/`, { waitUntil: 'networkidle' });
    assert.equal(rSub?.status(), 200);

    assert.deepEqual(external, [], `External requests forbidden: ${external}`);
    assert.deepEqual(errors, [], `Static route errors: ${errors}`);

    // Verify custom 404.html (browser naturally logs console 404 for the intentional 404 document)
    const notFoundPageErrors = [];
    page.on('pageerror', (e) => notFoundPageErrors.push(e.message));
    const r404 = await page.goto(`${base}/nonexistent-archive-page/`, { waitUntil: 'networkidle' });
    assert.equal(r404?.status(), 404);
    assert((await page.locator('h1').innerText()).includes('这页不在书架上'));
    assert.deepEqual(notFoundPageErrors, [], `404 page JS errors: ${notFoundPageErrors}`);
  });
  console.log('2. Clean static routes (0 WebGL2 probes), dark anti-FOUC, @media print, 404.html, /xinggui/ OK');

  // 3. Software GPU auto-fallback on Desktop 1440x900 (single <head> probe, zero second probe)
  await withTrackedPage(browser, { forceSwiftShader: true }, async ({ page, errors, heavy3d }) => {
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    await page.locator('.real-reader-root').waitFor();
    assert.deepEqual(heavy3d, [], `Software GPU fallback must download 0 3D chunks: ${heavy3d}`);
    const swBoot = await page.evaluate(() => ({
      bootMode: document.documentElement.dataset.bootMode,
      bootGpu: document.documentElement.dataset.bootGpu,
      webgl2Events: window.__webgl2Events,
    }));
    assert.equal(swBoot.bootMode, 'lofi');
    assert.equal(swBoot.bootGpu, 'sw', 'SwiftShader fallback must write data-boot-gpu="sw"');
    assert.equal(
      swBoot.webgl2Events.filter((e) => e.created).length,
      1,
      `SwiftShader fallback must create exactly 1 WebGL2 context (head probe only), got ${JSON.stringify(swBoot.webgl2Events)}`,
    );
    assert.deepEqual(errors, [], `Software GPU fallback errors: ${errors}`);
  });
  console.log('3. Software GPU (SwiftShader) single-probe auto-fallback to LO-FI OK');

  // 4. Desktop 1440x900 HI-FI 3D study: 1 probe before Three.js, zero #proof/#unfold, enters room cleanly, handles webglcontextlost gracefully
  await withTrackedPage(browser, { trackWebGL2: true }, async ({ page, errors, external }) => {
    const glbRequests = [];
    const vistaRequests = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (u.pathname.startsWith('/models/')) glbRequests.push(u.pathname);
      if (u.pathname === '/textures/classical_rain_4f_vista.webp') vistaRequests.push(u.pathname);
    });
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('.threshold-prompt.is-ready').waitFor({ timeout: 25000 });
    assert.equal(await page.locator('#proof, #unfold').count(), 0, 'Production HI-FI must have zero #proof/#unfold');
    const hifiBoot = await page.evaluate(() => ({
      page: document.documentElement.dataset.page,
      bootMode: document.documentElement.dataset.bootMode,
      bootTheme: document.documentElement.dataset.bootTheme,
      bootGpu: document.documentElement.dataset.bootGpu,
      hasThresholdPreview: Boolean(document.getElementById('threshold-preview')),
      hasStudyPreload: Boolean(document.querySelector('link[rel="modulepreload"][href*="StudySceneEngine-"]')),
      webgl2Events: window.__webgl2Events,
    }));
    assert.equal(hifiBoot.page, 'room');
    assert.equal(hifiBoot.bootMode, undefined, 'Desktop HI-FI must not keep data-boot-mode');
    assert.equal(hifiBoot.bootTheme, undefined, 'Desktop HI-FI must not keep data-boot-theme');
    assert.equal(hifiBoot.bootGpu, 'hw', 'Desktop HI-FI must preserve data-boot-gpu="hw"');
    assert.equal(hifiBoot.hasThresholdPreview, true, 'Desktop HI-FI cold start must preload #threshold-preview');
    assert.equal(hifiBoot.hasStudyPreload, true, 'Desktop HI-FI cold start must modulepreload StudySceneEngine');
    const rendererIdx = hifiBoot.webgl2Events.findIndex((e) => e.powerPreference === 'high-performance');
    assert.equal(
      rendererIdx,
      1,
      `Expected exactly 1 probe WebGL2 call before Three.js renderer, got ${JSON.stringify(hifiBoot.webgl2Events)}`,
    );
    assert.equal(
      hifiBoot.webgl2Events.slice(0, rendererIdx).filter((e) => e.created).length,
      1,
      `Expected 1 probe WebGL2 context before Three.js, got ${JSON.stringify(hifiBoot.webgl2Events)}`,
    );
    assert.equal(
      hifiBoot.webgl2Events.filter((e) => e.created).length,
      2,
      `Expected 2 total WebGL2 contexts (1 boot probe + 1 Three.js renderer), got ${JSON.stringify(hifiBoot.webgl2Events)}`,
    );
    assert.equal(glbRequests.filter((p) => p.endsWith('.glb.gz')).length, 3, `Expected 3 compressed .glb.gz requests, got ${glbRequests}`);
    assert.equal(glbRequests.filter((p) => p.endsWith('.glb')).length, 0, `Expected 0 uncompressed .glb requests, got ${glbRequests}`);
    assert.equal(vistaRequests.length, 1, `Expected classical_rain_4f_vista.webp requested exactly once, got ${vistaRequests.length}`);

    // Enter room silently (mute first) so audio autoplay never interferes
    await page.locator('.threshold-pill[aria-pressed="true"]').click();
    await page.locator('.threshold-prompt.is-ready').click();
    await page.waitForFunction(() => window.demo?.engine?.entryComplete === true, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => document.documentElement.dataset.view), 'overview');

    // Simulate WebGL context lost and verify recovery UI + switch to paper reader
    await page.evaluate(() => {
      const canvas = document.querySelector('.study-canvas-host canvas');
      canvas?.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    });
    await page.locator('.study-recovery-backdrop').waitFor();
    await page.locator('.study-recovery-backdrop .lofi-confirm-go').click();
    await page.locator('.real-reader-root').waitFor();

    assert.deepEqual(external, [], `External requests forbidden: ${external}`);
    assert.deepEqual(errors, [], `Desktop HI-FI production errors: ${errors}`);
  });
  console.log('4. Desktop HI-FI single boot probe + zero trial-bar + single vista + entry + webglcontextlost recovery OK');

  // 5. Fault injection: abort the first classical_rain_4f_vista.webp request -> resilient retry recovers
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    let vistaAttempts = 0;
    await page.route('**/textures/classical_rain_4f_vista.webp', (route) => {
      vistaAttempts += 1;
      if (vistaAttempts === 1) return route.abort('failed');
      return route.continue();
    });
    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('.threshold-prompt.is-ready').waitFor({ timeout: 25000 });
    assert.equal(vistaAttempts, 2, `Expected 1 aborted + 1 retried vista fetch, got ${vistaAttempts}`);
    await ctx.close();
  }
  console.log('5. Fault-injection resilient retry on aborted texture OK');

  // 6. Cold LO-FI clean route -> click "进书房" runs lazy single WebGL2 probe and enters study
  await withTrackedPage(browser, { trackWebGL2: true }, async ({ page, errors }) => {
    await page.goto(`${base}/about/`, { waitUntil: 'networkidle' });
    await page.locator('.real-reader-root').waitFor();
    assert.deepEqual(await page.evaluate(() => window.__webgl2Events), [], 'Cold /about/ must create 0 WebGL2 contexts');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.bootGpu), undefined);

    await page.locator('.rr-hifi-btn').click();
    await page.waitForFunction(() => window.demo?.engine != null, null, { timeout: 25000 });
    const afterEnter = await page.evaluate(() => window.__webgl2Events);
    const rendererIdx = afterEnter.findIndex((e) => e.powerPreference === 'high-performance');
    assert.equal(
      rendererIdx,
      1,
      `Expected 1 lazy WebGL2 probe before Three.js after clicking 进书房, got ${JSON.stringify(afterEnter)}`,
    );
    assert.equal(
      afterEnter.filter((e) => e.created).length,
      2,
      `Expected 2 total WebGL2 contexts (1 lazy probe + 1 Three.js renderer), got ${JSON.stringify(afterEnter)}`,
    );
    assert.deepEqual(errors, [], `Lazy study-entry errors: ${errors}`);
  });
  console.log('6. Cold LO-FI clean route -> lazy single WebGL2 probe on 进书房 OK');

  // 7. Cross-site return (1): HI-FI desk -> Monitor Cabinet -> /xinggui/ multi-page -> 「返回藏录」
  //    Direct monitor cabinet return, zero threshold flash/preload, clean "/", reload persists, Back returns to /xinggui/
  await withTrackedPage(browser, { trackWebGL2: true }, async ({ page, errors }) => {
    await page.addInitScript(() => {
      window.__thresholdFlashSeen = false;
      const checkNode = (node) => {
        if (!(node instanceof Element)) return;
        if (
          node.matches('.threshold-entry, .threshold-still-img') ||
          node.querySelector('.threshold-entry, .threshold-still-img')
        ) {
          window.__thresholdFlashSeen = true;
        }
      };
      const obs = new MutationObserver((records) => {
        for (const rec of records) {
          for (const node of rec.addedNodes) checkNode(node);
        }
      });
      obs.observe(document, { childList: true, subtree: true });
    });
    const thresholdRequests = [];
    page.on('request', (r) => {
      const p = new URL(r.url()).pathname;
      if (p.includes('entry_threshold_')) thresholdRequests.push(p);
    });

    await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
    await page.locator('.threshold-prompt.is-ready').waitFor({ timeout: 25000 });
    assert.equal(
      await page.evaluate(() => window.__thresholdFlashSeen),
      true,
      'Sanity check: MutationObserver must detect ThresholdEntry on cold /',
    );
    await page.locator('.threshold-pill[aria-pressed="true"]').click();
    await page.locator('.threshold-prompt.is-ready').click();
    await page.waitForFunction(() => window.demo?.engine?.entryComplete === true, null, { timeout: 15000 });

    // Open Monitor Cabinet channel (ch=4) and follow link to /xinggui/
    await page.locator('.corner-nav button', { hasText: '藏录' }).click();
    const deskSignal = page.locator('.writing-desk:not([inert]) #desk-signal');
    await deskSignal.waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await deskSignal.getAttribute('href'), '/xinggui/?target=mars-avg&from=desk#signal');

    await Promise.all([
      page.waitForURL((u) => u.pathname === '/xinggui/' && u.searchParams.get('from') === 'desk'),
      deskSignal.click(),
    ]);
    const returnLink = page.locator('[data-testid="return-cabinet-link"]');
    await returnLink.waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await returnLink.getAttribute('href'), '/?return=cabinet');

    // Navigate to a second subsite page so single-step history.back() no longer targets main site
    await page.locator('[data-testid="nav-catalog"]').click();
    await page.waitForFunction(() => new URLSearchParams(location.search).get('page') === 'catalog');

    // Return to Cabinet via /?return=cabinet -> straight to Monitor Cabinet, zero threshold cover/mount, clean "/"
    thresholdRequests.length = 0;
    await Promise.all([
      page.waitForURL((u) => u.pathname === '/'),
      returnLink.click(),
    ]);
    await page.locator('.writing-desk:not([inert]) #desk-signal').waitFor({ state: 'visible', timeout: 25000 });

    const afterReturn = await page.evaluate(() => ({
      pathname: location.pathname,
      search: location.search,
      studyReturn: history.state?.studyReturn,
      activeChannel: document.querySelector('.writing-desk nav button[aria-current="page"]')?.textContent?.trim(),
      hasThresholdPreview: Boolean(document.getElementById('threshold-preview')),
      thresholdCount: document.querySelectorAll('.threshold-entry, .threshold-still-img').length,
      thresholdFlashSeen: window.__thresholdFlashSeen,
      bootGpu: document.documentElement.dataset.bootGpu,
    }));
    assert.equal(afterReturn.pathname, '/', 'Address bar pathname must clean to /');
    assert.equal(afterReturn.search, '', 'Address bar search must clean ?return=cabinet');
    assert.deepEqual(afterReturn.studyReturn, { station: 'monitor', app: 'cabinet', lampOn: true });
    assert.equal(afterReturn.activeChannel, '藏录', 'Monitor must open on Cabinet channel');
    assert.equal(afterReturn.hasThresholdPreview, false, 'Return load must skip #threshold-preview preload');
    assert.equal(afterReturn.thresholdCount, 0, 'Return load must not render threshold DOM');
    assert.equal(afterReturn.thresholdFlashSeen, false, 'Return load must never flash threshold still/entry');
    assert.equal(afterReturn.bootGpu, 'hw');
    assert.deepEqual(thresholdRequests, [], `Return load must not request threshold still: ${thresholdRequests}`);

    // F5 reload must stay on Monitor Cabinet without threshold replay
    thresholdRequests.length = 0;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.writing-desk:not([inert]) #desk-signal').waitFor({ state: 'visible', timeout: 25000 });
    const afterReload = await page.evaluate(() => ({
      pathname: location.pathname,
      search: location.search,
      studyReturn: history.state?.studyReturn,
      activeChannel: document.querySelector('.writing-desk nav button[aria-current="page"]')?.textContent?.trim(),
      hasThresholdPreview: Boolean(document.getElementById('threshold-preview')),
      thresholdFlashSeen: window.__thresholdFlashSeen,
    }));
    assert.equal(afterReload.pathname, '/');
    assert.equal(afterReload.search, '');
    assert.deepEqual(afterReload.studyReturn, { station: 'monitor', app: 'cabinet', lampOn: true });
    assert.equal(afterReload.activeChannel, '藏录');
    assert.equal(afterReload.hasThresholdPreview, false);
    assert.equal(afterReload.thresholdFlashSeen, false);
    assert.deepEqual(thresholdRequests, [], `Reload after return must not request threshold still: ${thresholdRequests}`);

    // Browser Back must return cleanly to the last /xinggui/ page
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await page.locator('[data-testid="return-cabinet-link"]').waitFor({ state: 'visible', timeout: 15000 });
    const backUrl = new URL(page.url());
    assert.equal(backUrl.pathname, '/xinggui/');
    assert.equal(backUrl.searchParams.get('page'), 'catalog');
    assert.deepEqual(errors, [], `HI-FI cross-site return errors: ${errors}`);
  });
  console.log('7. Cross-site HI-FI desk -> /xinggui/ multi-page -> 「返回藏录」 (clean /, zero threshold, reload & Back) OK');

  // 8. Cross-site return (2): /cabinet/ -> /xinggui/ single page -> 「返回藏录」 uses single-step history.back(), 0 bytes 3D
  await withTrackedPage(browser, { trackWebGL2: true }, async ({ page, errors, heavy3d }) => {
    await page.goto(`${base}/cabinet/`, { waitUntil: 'networkidle' });
    await page.locator('#paper-signal').waitFor({ state: 'visible' });
    await Promise.all([
      page.waitForURL((u) => u.pathname === '/xinggui/' && u.searchParams.get('from') === 'paper'),
      page.locator('#paper-signal').click(),
    ]);
    const returnLink = page.locator('[data-testid="return-cabinet-link"]');
    await returnLink.waitFor({ state: 'visible', timeout: 15000 });
    assert.equal(await returnLink.getAttribute('href'), '/cabinet/');
    const historyLenOnSubsite = await page.evaluate(() => history.length);

    await Promise.all([
      page.waitForURL((u) => u.pathname === '/cabinet/'),
      returnLink.click(),
    ]);
    await page.locator('.real-reader-root .rr-main h1').waitFor();
    const afterBack = await page.evaluate(() => ({
      pathname: location.pathname,
      search: location.search,
      h1: document.querySelector('.real-reader-root .rr-main h1')?.textContent?.trim(),
      historyLen: history.length,
      readerIndex: history.state?.readerIndex,
      activeElementId: document.activeElement?.id,
      webgl2Events: window.__webgl2Events,
    }));
    assert.equal(afterBack.pathname, '/cabinet/');
    assert.equal(afterBack.search, '');
    assert.equal(afterBack.h1, '藏录');
    assert.equal(afterBack.historyLen, historyLenOnSubsite, 'Single-page return must use history.back() without pushing');
    assert.equal(afterBack.readerIndex?.id, 'paper-signal', 'Single-step history.back() must preserve readerIndex state');
    assert.equal(afterBack.activeElementId, 'paper-signal', 'Single-step history.back() must restore focus to #paper-signal');
    assert.deepEqual(afterBack.webgl2Events, [], 'LO-FI /cabinet/ return must create 0 WebGL2 contexts');
    assert.deepEqual(heavy3d, [], `LO-FI single-page return must download 0 3D assets: ${heavy3d}`);
    assert.deepEqual(errors, [], `LO-FI single-page return errors: ${errors}`);
  });
  console.log('8. Cross-site /cabinet/ -> /xinggui/ single-page -> 「返回藏录」 single-step history.back() + 0 bytes 3D OK');

  // 9. Cross-site return (3): /cabinet/ -> /xinggui/ multi-page -> 「返回藏录」 direct to /cabinet/, 0 bytes 3D
  await withTrackedPage(browser, { trackWebGL2: true }, async ({ page, errors, heavy3d }) => {
    await page.goto(`${base}/cabinet/`, { waitUntil: 'networkidle' });
    await page.locator('#paper-signal').waitFor({ state: 'visible' });
    await Promise.all([
      page.waitForURL((u) => u.pathname === '/xinggui/' && u.searchParams.get('from') === 'paper'),
      page.locator('#paper-signal').click(),
    ]);
    const returnLink = page.locator('[data-testid="return-cabinet-link"]');
    await returnLink.waitFor({ state: 'visible', timeout: 15000 });
    await page.locator('[data-testid="nav-catalog"]').click();
    await page.waitForFunction(() => new URLSearchParams(location.search).get('page') === 'catalog');
    assert.equal(await returnLink.getAttribute('href'), '/cabinet/');

    await Promise.all([
      page.waitForURL((u) => u.pathname === '/cabinet/' && u.search === ''),
      returnLink.click(),
    ]);
    await page.locator('.real-reader-root .rr-main h1').waitFor();
    const afterDirect = await page.evaluate(() => ({
      pathname: location.pathname,
      search: location.search,
      h1: document.querySelector('.real-reader-root .rr-main h1')?.textContent?.trim(),
      webgl2Events: window.__webgl2Events,
    }));
    assert.equal(afterDirect.pathname, '/cabinet/');
    assert.equal(afterDirect.search, '');
    assert.equal(afterDirect.h1, '藏录');
    assert.deepEqual(afterDirect.webgl2Events, [], 'LO-FI multi-page return must create 0 WebGL2 contexts');
    assert.deepEqual(heavy3d, [], `LO-FI multi-page return must download 0 3D assets: ${heavy3d}`);
    assert.deepEqual(errors, [], `LO-FI multi-page return errors: ${errors}`);
  });
  console.log('9. Cross-site /cabinet/ -> /xinggui/ multi-page -> 「返回藏录」 direct /cabinet/ + 0 bytes 3D OK');

  // 10. Cross-site return (4): Mobile 390x844 AND Desktop SwiftShader opening /?return=cabinet -> LO-FI /cabinet/, 0 bytes 3D
  await verifyCabinetReturnFallback({
    label: 'Mobile /?return=cabinet',
    viewport: { width: 390, height: 844 },
    expectedBootGpu: undefined,
    expectedCreatedContexts: 0,
  });
  await verifyCabinetReturnFallback({
    label: 'SwiftShader /?return=cabinet',
    viewport: { width: 1440, height: 900 },
    forceSwiftShader: true,
    expectedBootGpu: 'sw',
    expectedCreatedContexts: 1,
  });
  console.log('10. Mobile 390x844 & Desktop SwiftShader /?return=cabinet -> LO-FI /cabinet/ + 0 bytes 3D OK');

  // 11. Prod DEV-param block: legacy /?screen=1&monitor=on&ch=4 must NOT bypass threshold or enable dev params
  await withTrackedPage(browser, {}, async ({ page, errors }) => {
    await page.goto(`${base}/?screen=1&monitor=on&ch=4`, { waitUntil: 'domcontentloaded' });
    await page.locator('.threshold-prompt.is-ready').waitFor({ timeout: 25000 });
    const prodGuard = await page.evaluate(() => ({
      hasThresholdPreview: Boolean(document.getElementById('threshold-preview')),
      thresholdEntryCount: document.querySelectorAll('.threshold-entry').length,
      activeDeskCount: document.querySelectorAll('.writing-desk:not([inert])').length,
      proofCount: document.querySelectorAll('#proof, #unfold').length,
    }));
    assert.equal(prodGuard.hasThresholdPreview, true, 'Legacy DEV params in prod must still preload threshold preview');
    assert.equal(prodGuard.thresholdEntryCount, 1, 'Legacy DEV params in prod must NOT skip ThresholdEntry');
    assert.equal(prodGuard.activeDeskCount, 0, 'Legacy DEV params in prod must NOT unlock monitor desk');
    assert.equal(prodGuard.proofCount, 0, 'Production must not render #proof or #unfold');
    assert.deepEqual(errors, [], `Prod DEV-param block desktop errors: ${errors}`);
  });
  await withTrackedPage(
    browser,
    { viewport: { width: 390, height: 844 }, trackWebGL2: true },
    async ({ page, errors, heavy3d }) => {
      await page.goto(`${base}/?screen=1&monitor=on&ch=4`, { waitUntil: 'networkidle' });
      await page.locator('.real-reader-root').waitFor();
      assert.deepEqual(heavy3d, [], `Mobile prod DEV-param block must download 0 3D: ${heavy3d}`);
      assert.deepEqual(await page.evaluate(() => window.__webgl2Events), [], 'Mobile prod DEV-param block must create 0 WebGL2 contexts');
      assert.deepEqual(errors, [], `Mobile prod DEV-param block errors: ${errors}`);
    },
  );
  console.log('11. Production DEV-param block (/?screen=1&monitor=on&ch=4 ignored on desktop & mobile) OK');

  // 12. Explicit /?mode=study without WebGL2 falls back to LO-FI with explicit notice & 0 bytes 3D (passive / stays quiet)
  const EXPECTED_NO_WEBGL2_NOTICE = '当前浏览器暂不支持 WebGL2 3D 书房，请继续在纸本档案中阅读。';
  await withTrackedPage(browser, { disableWebGL2: true }, async ({ page, errors, heavy3d }) => {
    await page.goto(`${base}/?mode=study`, { waitUntil: 'networkidle' });
    await page.locator('.real-reader-root').waitFor();
    const notice = page.locator('.rr-study-notice[role="status"]');
    await notice.waitFor({ state: 'visible' });
    assert.equal((await notice.innerText()).trim(), EXPECTED_NO_WEBGL2_NOTICE);
    const bootState = await page.evaluate(() => ({
      bootMode: document.documentElement.dataset.bootMode,
      bootGpu: document.documentElement.dataset.bootGpu,
      webgl2Events: window.__webgl2Events,
    }));
    assert.equal(bootState.bootMode, 'lofi');
    assert.equal(bootState.bootGpu, 'none', 'No-WebGL2 /?mode=study must record data-boot-gpu="none"');
    assert.equal(bootState.webgl2Events.filter((e) => e.created).length, 0);
    assert.equal(bootState.webgl2Events.length, 2, `Expected single boot probe (2 failed getContext attempts), got ${JSON.stringify(bootState.webgl2Events)}`);
    assert.deepEqual(heavy3d, [], `No-WebGL2 /?mode=study must download 0 3D assets: ${heavy3d}`);

    // Navigating inside LO-FI clears the notice; Back (popstate) back to /?mode=study restores it
    await page.locator('.rr-nav-link', { hasText: '关于' }).click();
    await page.waitForFunction(() => location.pathname === '/about/');
    assert.equal(await notice.count(), 0, 'Navigating to /about/ must clear no-WebGL2 notice');
    await page.goBack();
    await page.waitForFunction(() => location.pathname === '/' && location.search === '?mode=study');
    await notice.waitFor({ state: 'visible' });
    assert.equal((await notice.innerText()).trim(), EXPECTED_NO_WEBGL2_NOTICE);

    // Passive fallback on / (without ?mode=study) stays quiet
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    await page.locator('.real-reader-root').waitFor();
    assert.equal(await notice.count(), 0, 'Passive no-WebGL2 fallback on / must not display notice');
    assert.deepEqual(heavy3d, [], `Passive no-WebGL2 fallback must download 0 3D assets: ${heavy3d}`);
    assert.deepEqual(errors, [], `No-WebGL2 /?mode=study errors: ${errors}`);
  });
  await withTrackedPage(
    browser,
    { viewport: { width: 390, height: 844 }, disableWebGL2: true },
    async ({ page, errors, heavy3d }) => {
      await page.goto(`${base}/?mode=study`, { waitUntil: 'networkidle' });
      const notice = page.locator('.rr-study-notice[role="status"]');
      await notice.waitFor({ state: 'visible' });
      assert.equal((await notice.innerText()).trim(), EXPECTED_NO_WEBGL2_NOTICE);
      assert.deepEqual(heavy3d, [], `Mobile no-WebGL2 /?mode=study must download 0 3D assets: ${heavy3d}`);
      assert.deepEqual(errors, [], `Mobile no-WebGL2 /?mode=study errors: ${errors}`);
    },
  );
  console.log('12. Cold /?mode=study without WebGL2 shows notice (initial + popstate) & 0 bytes 3D, passive / stays quiet OK');

  console.log('ALL PRODUCTION READINESS CHECKS PASSED');
} finally {
  await browser.close();
  server.close();
}

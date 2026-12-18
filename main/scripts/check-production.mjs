// Production static-build readiness verifier (mirrors static Caddy file_server: zero SPA fallback!).
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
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

function installWebGL2Tracker(page, { forceSwiftShader = false } = {}) {
  return page.addInitScript(({ swiftShader }) => {
    const events = [];
    window.__webgl2Events = events;
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs, ...rest) {
      const gl = orig.call(this, type, attrs, ...rest);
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
  }, { swiftShader: forceSwiftShader });
}

const { server, base } = await startCaddyLikeServer();
const browser = await chromium.launch(config.launchOptions);

try {
  // 1. Mobile (< 960px) visits "/": zero 3D assets, zero WebGL2 probes, instant LO-FI, zero trial bar, zero overflow
  for (const [width, height] of [[390, 844], [320, 640]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await installWebGL2Tracker(page);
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
    await ctx.close();
  }
  console.log('1. Mobile 390/320 default LO-FI + 0 WebGL2 probes + zero 3D download + zero overflow OK');

  // 2. Clean static multi-page routes (exact Caddy file_server semantics) + 0 WebGL2 probes + dark anti-FOUC + print CSS
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await installWebGL2Tracker(page);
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
    await ctx.close();
  }
  console.log('2. Clean static routes (0 WebGL2 probes), dark anti-FOUC, @media print, 404.html, /xinggui/ OK');

  // 3. Software GPU auto-fallback on Desktop 1440x900 (single <head> probe, zero second probe)
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const heavy3d = [];
    page.on('request', (r) => {
      if (HEAVY_3D_RE.test(new URL(r.url()).pathname)) heavy3d.push(r.url());
    });
    await installWebGL2Tracker(page, { forceSwiftShader: true });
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
    await ctx.close();
  }
  console.log('3. Software GPU (SwiftShader) single-probe auto-fallback to LO-FI OK');

  // 4. Desktop 1440x900 HI-FI 3D study: 1 probe before Three.js, zero #proof/#unfold, enters room cleanly, handles webglcontextlost gracefully
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await installWebGL2Tracker(page);
    const errors = [];
    const external = [];
    const glbRequests = [];
    const vistaRequests = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', (r) => {
      const u = new URL(r.url());
      if ((u.protocol === 'http:' || u.protocol === 'https:') && u.hostname !== '127.0.0.1') external.push(r.url());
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
    await ctx.close();
  }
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
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await installWebGL2Tracker(page);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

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
    await ctx.close();
  }
  console.log('6. Cold LO-FI clean route -> lazy single WebGL2 probe on 进书房 OK');

  // 7. Cross-site return (1): HI-FI desk -> Monitor Cabinet -> /xinggui/ multi-page -> 「返回藏录」
  //    Direct monitor cabinet return, zero threshold flash/preload, clean "/", reload persists, Back returns to /xinggui/
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await installWebGL2Tracker(page);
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
    const errors = [];
    const thresholdRequests = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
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
    await ctx.close();
  }
  console.log('7. Cross-site HI-FI desk -> /xinggui/ multi-page -> 「返回藏录」 (clean /, zero threshold, reload & Back) OK');

  // 8. Cross-site return (2): /cabinet/ -> /xinggui/ single page -> 「返回藏录」 uses single-step history.back(), 0 bytes 3D
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await installWebGL2Tracker(page);
    const errors = [];
    const heavy3d = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', (r) => {
      if (HEAVY_3D_RE.test(new URL(r.url()).pathname)) heavy3d.push(r.url());
    });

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
    await ctx.close();
  }
  console.log('8. Cross-site /cabinet/ -> /xinggui/ single-page -> 「返回藏录」 single-step history.back() + 0 bytes 3D OK');

  // 9. Cross-site return (3): /cabinet/ -> /xinggui/ multi-page -> 「返回藏录」 direct to /cabinet/, 0 bytes 3D
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await installWebGL2Tracker(page);
    const errors = [];
    const heavy3d = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', (r) => {
      if (HEAVY_3D_RE.test(new URL(r.url()).pathname)) heavy3d.push(r.url());
    });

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
    await ctx.close();
  }
  console.log('9. Cross-site /cabinet/ -> /xinggui/ multi-page -> 「返回藏录」 direct /cabinet/ + 0 bytes 3D OK');

  // 10. Cross-site return (4): Mobile 390x844 AND Desktop SwiftShader opening /?return=cabinet -> LO-FI /cabinet/, 0 bytes 3D
  {
    // 10a. Mobile 390x844
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const mobilePage = await mobileCtx.newPage();
    await installWebGL2Tracker(mobilePage);
    const mobileErrors = [];
    const mobileHeavy3d = [];
    mobilePage.on('pageerror', (e) => mobileErrors.push(e.message));
    mobilePage.on('console', (m) => { if (m.type() === 'error') mobileErrors.push(m.text()); });
    mobilePage.on('request', (r) => {
      if (HEAVY_3D_RE.test(new URL(r.url()).pathname)) mobileHeavy3d.push(r.url());
    });
    await mobilePage.goto(`${base}/?return=cabinet`, { waitUntil: 'networkidle' });
    await mobilePage.locator('.real-reader-root .rr-main h1').waitFor();
    await mobilePage.waitForFunction(() => location.pathname === '/cabinet/' && location.search === '');
    const mobileState = await mobilePage.evaluate(() => ({
      pathname: location.pathname,
      search: location.search,
      h1: document.querySelector('.real-reader-root .rr-main h1')?.textContent?.trim(),
      bootMode: document.documentElement.dataset.bootMode,
      bootGpu: document.documentElement.dataset.bootGpu,
      hasLamplitPreload: Boolean(document.querySelector('link[rel="preload"][href*="reading-lamplit"]')),
      webgl2Events: window.__webgl2Events,
    }));
    assert.equal(mobileState.pathname, '/cabinet/');
    assert.equal(mobileState.search, '');
    assert.equal(mobileState.h1, '藏录');
    assert.equal(mobileState.bootMode, 'lofi');
    assert.equal(mobileState.bootGpu, undefined, 'Mobile /?return=cabinet must leave data-boot-gpu unset');
    assert.equal(mobileState.hasLamplitPreload, false, 'LO-FI cabinet must not preload home lamplit image');
    assert.deepEqual(mobileState.webgl2Events, [], 'Mobile /?return=cabinet must create 0 WebGL2 contexts');
    assert.deepEqual(mobileHeavy3d, [], `Mobile /?return=cabinet must download 0 3D assets: ${mobileHeavy3d}`);
    assert.deepEqual(mobileErrors, [], `Mobile /?return=cabinet errors: ${mobileErrors}`);
    await mobileCtx.close();

    // 10b. Desktop SwiftShader 1440x900
    const swCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const swPage = await swCtx.newPage();
    await installWebGL2Tracker(swPage, { forceSwiftShader: true });
    const swErrors = [];
    const swHeavy3d = [];
    swPage.on('pageerror', (e) => swErrors.push(e.message));
    swPage.on('console', (m) => { if (m.type() === 'error') swErrors.push(m.text()); });
    swPage.on('request', (r) => {
      if (HEAVY_3D_RE.test(new URL(r.url()).pathname)) swHeavy3d.push(r.url());
    });
    await swPage.goto(`${base}/?return=cabinet`, { waitUntil: 'networkidle' });
    await swPage.locator('.real-reader-root .rr-main h1').waitFor();
    await swPage.waitForFunction(() => location.pathname === '/cabinet/' && location.search === '');
    const swState = await swPage.evaluate(() => ({
      pathname: location.pathname,
      search: location.search,
      h1: document.querySelector('.real-reader-root .rr-main h1')?.textContent?.trim(),
      bootMode: document.documentElement.dataset.bootMode,
      bootGpu: document.documentElement.dataset.bootGpu,
      hasLamplitPreload: Boolean(document.querySelector('link[rel="preload"][href*="reading-lamplit"]')),
      webgl2Events: window.__webgl2Events,
    }));
    assert.equal(swState.pathname, '/cabinet/');
    assert.equal(swState.search, '');
    assert.equal(swState.h1, '藏录');
    assert.equal(swState.bootMode, 'lofi');
    assert.equal(swState.bootGpu, 'sw');
    assert.equal(swState.hasLamplitPreload, false);
    assert.equal(
      swState.webgl2Events.filter((e) => e.created).length,
      1,
      `SwiftShader /?return=cabinet must create exactly 1 WebGL2 probe context, got ${JSON.stringify(swState.webgl2Events)}`,
    );
    assert.deepEqual(swHeavy3d, [], `SwiftShader /?return=cabinet must download 0 3D assets: ${swHeavy3d}`);
    assert.deepEqual(swErrors, [], `SwiftShader /?return=cabinet errors: ${swErrors}`);
    await swCtx.close();
  }
  console.log('10. Mobile 390x844 & Desktop SwiftShader /?return=cabinet -> LO-FI /cabinet/ + 0 bytes 3D OK');

  // 11. Prod DEV-param block: legacy /?screen=1&monitor=on&ch=4 must NOT bypass threshold or enable dev params
  {
    const deskCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const deskPage = await deskCtx.newPage();
    const deskErrors = [];
    deskPage.on('pageerror', (e) => deskErrors.push(e.message));
    deskPage.on('console', (m) => { if (m.type() === 'error') deskErrors.push(m.text()); });
    await deskPage.goto(`${base}/?screen=1&monitor=on&ch=4`, { waitUntil: 'domcontentloaded' });
    await deskPage.locator('.threshold-prompt.is-ready').waitFor({ timeout: 25000 });
    const prodGuard = await deskPage.evaluate(() => ({
      hasThresholdPreview: Boolean(document.getElementById('threshold-preview')),
      thresholdEntryCount: document.querySelectorAll('.threshold-entry').length,
      activeDeskCount: document.querySelectorAll('.writing-desk:not([inert])').length,
      proofCount: document.querySelectorAll('#proof, #unfold').length,
    }));
    assert.equal(prodGuard.hasThresholdPreview, true, 'Legacy DEV params in prod must still preload threshold preview');
    assert.equal(prodGuard.thresholdEntryCount, 1, 'Legacy DEV params in prod must NOT skip ThresholdEntry');
    assert.equal(prodGuard.activeDeskCount, 0, 'Legacy DEV params in prod must NOT unlock monitor desk');
    assert.equal(prodGuard.proofCount, 0, 'Production must not render #proof or #unfold');
    assert.deepEqual(deskErrors, [], `Prod DEV-param block desktop errors: ${deskErrors}`);
    await deskCtx.close();

    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const mobilePage = await mobileCtx.newPage();
    await installWebGL2Tracker(mobilePage);
    const mobileHeavy3d = [];
    mobilePage.on('request', (r) => {
      if (HEAVY_3D_RE.test(new URL(r.url()).pathname)) mobileHeavy3d.push(r.url());
    });
    await mobilePage.goto(`${base}/?screen=1&monitor=on&ch=4`, { waitUntil: 'networkidle' });
    await mobilePage.locator('.real-reader-root').waitFor();
    assert.deepEqual(mobileHeavy3d, [], `Mobile prod DEV-param block must download 0 3D: ${mobileHeavy3d}`);
    assert.deepEqual(await mobilePage.evaluate(() => window.__webgl2Events), [], 'Mobile prod DEV-param block must create 0 WebGL2 contexts');
    await mobileCtx.close();
  }
  console.log('11. Production DEV-param block (/?screen=1&monitor=on&ch=4 ignored on desktop & mobile) OK');

  console.log('ALL PRODUCTION READINESS CHECKS PASSED');
} finally {
  await browser.close();
  server.close();
}

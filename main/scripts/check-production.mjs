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

const { server, base } = await startCaddyLikeServer();
const browser = await chromium.launch(config.launchOptions);

try {
  // 1. Mobile (< 960px) visits "/": zero 3D assets, instant LO-FI, zero trial bar, zero horizontal overflow
  for (const [width, height] of [[390, 844], [320, 640]]) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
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
    assert.equal(await page.evaluate(() => document.documentElement.dataset.bootMode), 'lofi');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert(overflow <= 0, `Mobile ${width}px horizontal overflow: ${overflow}`);
    assert.deepEqual(errors, [], `Mobile ${width}px errors: ${errors}`);
    await ctx.close();
  }
  console.log('1. Mobile 390/320 default LO-FI + zero 3D download + zero overflow OK');

  // 2. Clean static multi-page routes (exact Caddy file_server semantics) + zero 3D download + print CSS
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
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
    }
    assert.deepEqual(heavy3d, [], `Static LO-FI routes must download 0 3D chunks: ${heavy3d}`);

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
  console.log('2. Clean static routes, @media print, 404.html, /xinggui/ OK');

  // 3. Software GPU auto-fallback on Desktop 1440x900
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const heavy3d = [];
    page.on('request', (r) => {
      if (HEAVY_3D_RE.test(new URL(r.url()).pathname)) heavy3d.push(r.url());
    });
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        const gl = orig.call(this, type, ...args);
        if (gl && (type === 'webgl2' || type === 'webgl')) {
          const origParam = gl.getParameter.bind(gl);
          const origExt = gl.getExtension.bind(gl);
          gl.getExtension = (name) =>
            name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: 0x9246 } : origExt(name);
          gl.getParameter = (p) => (p === 0x9246 ? 'Google SwiftShader' : origParam(p));
        }
        return gl;
      };
    });
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });
    await page.locator('.real-reader-root').waitFor();
    assert.deepEqual(heavy3d, [], `Software GPU fallback must download 0 3D chunks: ${heavy3d}`);
    await ctx.close();
  }
  console.log('3. Software GPU (SwiftShader) auto-fallback to LO-FI OK');

  // 4. Desktop 1440x900 HI-FI 3D study: zero #proof/#unfold, enters room cleanly, handles webglcontextlost gracefully
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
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
    assert.equal(await page.evaluate(() => document.documentElement.dataset.page), 'room');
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
  console.log('4. Desktop HI-FI zero trial-bar + single vista + entry + webglcontextlost recovery OK');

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

  console.log('ALL PRODUCTION READINESS CHECKS PASSED');
} finally {
  await browser.close();
  server.close();
}

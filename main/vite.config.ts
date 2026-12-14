import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import vinyl from './public/audio/vinyl/tracks.json';
import { essays } from './src/data/essays';
import { works } from './src/data/works';

const atlas = new URL('./public/xinggui/index.html', import.meta.url);

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildNotFoundHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <link rel="icon" type="image/svg+xml" href="/moon-read.svg" />
    <title>档案缺页 · 空想阁 · LJWen</title>
    <style>
      @font-face{font-family:'Cormorant Garamond';src:url('/fonts/cormorant-garamond-latin.woff2') format('woff2');font-weight:400 700;font-display:swap}
      @font-face{font-family:'Noto Serif SC';src:url('/fonts/noto-serif-sc-subset.woff2') format('woff2');font-weight:400 700;font-display:swap}
      @font-face{font-family:'Noto Sans SC';src:url('/fonts/noto-sans-sc-subset.woff2') format('woff2');font-weight:400 700;font-display:swap}
      :root{--g:oklch(0.952 0.012 82);--s:oklch(0.976 0.008 82);--ink:oklch(0.215 0.012 280);--m:oklch(0.415 0.014 70);--a:oklch(0.475 0.142 34);--b:rgba(138,102,54,.26)}
      html[data-theme='dark']{--g:#0c111a;--s:#131a26;--ink:#eee5d7;--m:#b6ab9a;--a:#d96c4c;--b:rgba(218,178,114,.24)}
      *{box-sizing:border-box;margin:0;padding:0}
      body{min-height:100dvh;display:grid;place-items:center;padding:28px 20px;background:var(--g);color:var(--ink);font:400 16px/1.84 'Noto Serif SC',Georgia,serif}
      main{width:min(540px,100%);padding:34px 32px;background:var(--s);border:1px solid var(--b)}
      .code{font:600 13px/1 'Cormorant Garamond',Georgia,serif;letter-spacing:.24em;color:var(--a);margin-bottom:10px}
      h1{font:500 clamp(26px,5vw,34px)/1.3 'Noto Serif SC',serif;margin-bottom:12px}
      p{color:var(--m);margin-bottom:22px;line-break:strict}
      nav{display:flex;flex-wrap:wrap;gap:10px 16px;padding-top:14px;border-top:1px solid var(--b)}
      a{color:var(--ink);text-decoration:none;font:500 15px/1.4 'Noto Sans SC',sans-serif;padding:8px 14px;border:1px solid var(--b)}
      a.primary{background:var(--a);border-color:var(--a);color:#fff}
      a:hover,a:focus-visible{outline:2px solid var(--a);outline-offset:2px}
    </style>
    <script>
      try{if(localStorage.getItem('ljwen.v2.readerTheme.v1')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}
    </script>
  </head>
  <body>
    <main>
      <div class="code">FOLIO 404 · CABINET OF REVERIE</div>
      <h1>这页不在书架上</h1>
      <p>你找的链接可能已经改名或收进了旧档。可以从首页回到雨夜书房，或者直接翻阅纸本目录。</p>
      <nav aria-label="返回入口">
        <a class="primary" href="/">回到首页</a>
        <a href="/posts/">全部手记</a>
        <a href="/work/">全部造物</a>
        <a href="/online/">写信给我</a>
      </nav>
    </main>
  </body>
</html>
`;
}

function staticRouteStubsPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'static-route-stubs',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const indexPath = join(outDir, 'index.html');
      if (!existsSync(indexPath)) return;

      // Pre-gzip GLB models so static servers whose `encode` excludes model/gltf-binary
      // still transfer compressed binaries (~3 MB saved) via native DecompressionStream.
      const modelsDir = join(outDir, 'models');
      if (existsSync(modelsDir)) {
        for (const name of readdirSync(modelsDir)) {
          if (!name.endsWith('.glb')) continue;
          const src = join(modelsDir, name);
          writeFileSync(`${src}.gz`, gzipSync(readFileSync(src), { level: 9 }));
        }
      }

      // Inject before the boot script. A selector in the script isn't a meta tag.
      const assets = readdirSync(join(outDir, 'assets'));
      const chunks = (pattern: RegExp) => assets.filter(f => pattern.test(f)).map(f => `/assets/${f}`).join(',');
      const study = chunks(/^(StudySceneEngine|three|postprocessing)-.*\.js$/);
      const paper = chunks(/^RealPaperReader-.*\.js$/);
      if (!study || !paper) throw new Error('Missing entry chunks for study or reader');
      const baseHtml = readFileSync(indexPath, 'utf8').replace(
        '<head>',
        `<head>\n    <meta name="entry-chunks" data-study="${study}" data-paper="${paper}" />`,
      );
      writeFileSync(indexPath, baseHtml, 'utf8');

      const routes: Array<{ path: string; title: string; description?: string }> = [
        { path: 'about', title: '关于我 · 空想阁' },
        { path: 'work', title: '造物 · 空想阁' },
        { path: 'works', title: '造物 · 空想阁' },
        { path: 'posts', title: '手记 · 空想阁' },
        { path: 'notes', title: '手记 · 空想阁' },
        { path: 'cabinet', title: '藏录 · 空想阁' },
        { path: 'online', title: '写信给我 · 空想阁' },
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

      for (const route of routes) {
        const dir = join(outDir, route.path);
        mkdirSync(dir, { recursive: true });
        let html = baseHtml.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(route.title)}</title>`);
        if (route.description) {
          html = html.replace(
            /<meta name="description" content="[^"]*" \/>/,
            `<meta name="description" content="${escapeHtml(route.description)}" />`,
          );
        }
        writeFileSync(join(dir, 'index.html'), html, 'utf8');
      }

      writeFileSync(join(outDir, '404.html'), buildNotFoundHtml(), 'utf8');
    },
  };
}

export default defineConfig({
  // Snapshot the same shelf for first paint and offline manifest fallback.
  define: { __VINYL_TRACKS__: vinyl.tracks },
  plugins: [react(), {
    name: 'study-subsite',
    // Presence is checked at page load / build, without requesting any subsite assets.
    transformIndexHtml(html) {
      return existsSync(atlas) ? html.replace('<head>', '<head>\n    <meta name="study-site" content="xinggui">') : html;
    },
    configureServer(server) {
      // A nested public/ directory must win over the dev server's SPA fallback.
      server.middlewares.use((req, res, next) => {
        if (/^\/xinggui\/(?:index\.html)?(?:\?|$)/.test(req.url ?? '')) {
          if (!existsSync(atlas)) {
            res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end('<title>星轨手记</title>星图整理中。<a href="/?reading=1&doc=cabinet">返回藏录</a>');
            return;
          }
          req.url = req.url!.replace(/^\/xinggui\/(?=\?|$)/, '/xinggui/index.html');
        }
        next();
      });
    },
  }, staticRouteStubsPlugin()],
  server: {
    host: '127.0.0.1',
    port: 4393,
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          postprocessing: ['postprocessing'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
});

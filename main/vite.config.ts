import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import { buildSync } from 'esbuild';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import vinyl from './public/audio/vinyl/tracks.json';
import { essays } from './src/data/essays';
import { works } from './src/data/works';
import {
  READER_THEME_STORAGE_KEY,
  buildReaderUrl,
  buildStaticRouteStubs,
} from './src/lib/siteNavigation.ts';

const atlas = new URL('./public/xinggui/index.html', import.meta.url);
const BOOT_HEAD_MARKER = '<!-- @boot-head -->';

function normalizeDepPath(filePath: string): string {
  const resolved = resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function bootHeadPlugin(): Plugin {
  let rootDir = resolve(import.meta.dirname);
  let isDev = false;
  let cached: { code: string; deps: Map<string, number> } | null = null;
  let devServer: ViteDevServer | null = null;

  function isCacheFresh(entry: { deps: Map<string, number> }): boolean {
    for (const [depPath, mtimeMs] of entry.deps) {
      if (!existsSync(depPath) || statSync(depPath).mtimeMs !== mtimeMs) {
        return false;
      }
    }
    return true;
  }

  function compileBootHead(): string {
    if (cached && (!isDev || isCacheFresh(cached))) {
      return cached.code;
    }

    const entryPoint = resolve(rootDir, 'src/lib/bootHead.ts');
    const result = buildSync({
      entryPoints: [entryPoint],
      absWorkingDir: rootDir,
      bundle: true,
      format: 'iife',
      minify: true,
      target: 'es2022',
      write: false,
      metafile: true,
      define: {
        'import.meta.env.DEV': JSON.stringify(isDev),
      },
    });

    const output = result.outputFiles?.[0];
    if (!output) {
      throw new Error('esbuild produced no output for src/lib/bootHead.ts');
    }

    const code = output.text.replace(/<\/script/gi, '<\\/script').trim();
    const deps = new Map<string, number>();
    for (const inputRel of Object.keys(result.metafile?.inputs ?? {})) {
      const fullPath = resolve(rootDir, inputRel);
      if (existsSync(fullPath)) {
        deps.set(fullPath, statSync(fullPath).mtimeMs);
        if (devServer) devServer.watcher.add(fullPath);
      }
    }
    cached = { code, deps };
    return code;
  }

  function invalidateIfDep(changedFile: string): boolean {
    if (!cached) return false;
    const normalized = normalizeDepPath(changedFile);
    for (const depPath of cached.deps.keys()) {
      if (normalizeDepPath(depPath) === normalized) {
        cached = null;
        return true;
      }
    }
    return false;
  }

  return {
    name: 'boot-head-inline',
    configResolved(config) {
      rootDir = config.root;
      isDev = config.command === 'serve';
      cached = null;
    },
    configureServer(server) {
      devServer = server;
      server.watcher.on('change', (file) => {
        if (invalidateIfDep(file)) {
          server.ws.send({ type: 'full-reload' });
        }
      });
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!html.includes(BOOT_HEAD_MARKER)) {
          throw new Error(`Missing ${BOOT_HEAD_MARKER} placeholder in index.html`);
        }
        return html.replace(BOOT_HEAD_MARKER, () => `<script>${compileBootHead()}</script>`);
      },
    },
  };
}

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
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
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
      try{if(localStorage.getItem(${JSON.stringify(READER_THEME_STORAGE_KEY)})==='dark')document.documentElement.dataset.theme='dark'}catch(e){}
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
          const gzPath = `${src}.gz`;
          const srcStat = statSync(src);
          writeFileSync(gzPath, gzipSync(readFileSync(src), { level: 9 }));
          // Preserve source GLB timestamps so rebuilds do not bust unchanged .glb.gz cache validators.
          utimesSync(gzPath, srcStat.atime, srcStat.mtime);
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

      const routes = buildStaticRouteStubs(essays, works);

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
  plugins: [react(), bootHeadPlugin(), {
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
            res.end(`<title>星轨手记</title>星图整理中。<a href="${buildReaderUrl('cabinet')}">返回藏录</a>`);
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
    fs: {
      allow: [resolve(import.meta.dirname, '..')],
    },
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

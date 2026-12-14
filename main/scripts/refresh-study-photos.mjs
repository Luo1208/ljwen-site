// With the preview running, photograph the real threshold and the seated view.
// Usage: node scripts/refresh-study-photos.mjs [output directory]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { launchOptions, contextOptions } = require('./pw-webgl-config.json').browser;
const output = process.argv[2] || 'public/textures';
mkdirSync(output, { recursive: true });
const browser = await chromium.launch(launchOptions);
try {
  const p = await browser.newPage({ ...contextOptions, reducedMotion: 'no-preference' });
  await p.addInitScript(() => sessionStorage.setItem('study.sound', 'off'));
  await p.goto('http://127.0.0.1:4393/?msaa=1');
  await p.waitForFunction(() => window.demo?.effect && demo.engine.eyeAdaptation > .65);
  await p.evaluate(() => document.fonts.ready);
  const shoot = async (name, width, height, quality) => {
    await p.setViewportSize({ width, height });
    await p.waitForFunction(() => Math.abs(demo.engine.camera.aspect - innerWidth / innerHeight) < .001);
    await p.waitForTimeout(450);
    const png = await p.screenshot({
      style: '.threshold-entry,.room-interface,#proof,#unfold { visibility:hidden!important }',
    });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', 'pipe:0',
      '-vf', `scale=${width}:${height}:flags=lanczos`, '-c:v', 'libwebp',
      '-q:v', String(quality), join(output, `${name}.webp`)], { input: png });
  };
  await shoot('entry_threshold_portrait', 768, 1280, 82);
  await shoot('entry_threshold_still', 1440, 900, 85);
  await p.locator('.threshold-prompt.is-ready').click();
  await p.waitForFunction(() => demo.engine.entryComplete && demo.engine.camFlightT === 1 && demo.engine.lampMix > .99);
  await shoot('reading-lamplit', 1440, 810, 93);
} finally {
  await browser.close();
}

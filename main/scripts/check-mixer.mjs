// Direct paper entry, including a slow download and a user who muted the room.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const config = require('./pw-webgl-config.json').browser;
const browser = await chromium.launch(config.launchOptions);
try {
  const page = await browser.newPage(config.contextOptions);
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    sessionStorage.setItem('study.sound', 'off');
    window.outputs = [];
    window.speakers = [];
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (target, ...args) {
      if (target === this.context.destination) {
        const meter = new AnalyserNode(this.context);
        connect.call(this, meter);
        speakers.push(meter);
      }
      return connect.call(this, target, ...args);
    };
    window.starts = 0;
    const create = AudioContext.prototype.createAnalyser;
    AudioContext.prototype.createAnalyser = function () {
      const meter = create.call(this);
      outputs.push(meter);
      return meter;
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.starts++;
      return start.apply(this, args);
    };
    window.peak = (meter = outputs.at(-1)) => {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      return Math.max(...samples.map(Math.abs));
    };
  });
  const module = page.waitForRequest(r => new URL(r.url()).pathname === '/src/lib/studySoundscape.ts');
  const url = 'http://127.0.0.1:4393/?reading=1&doc=work&slug=rainy-soundscape-mixer';
  await page.goto(url);
  await page.evaluate(async path => { window.room = (await import(path)).studySoundscape; }, (await module).url());
  const roomState = () => page.evaluate(() => [
    room.state.enabled, room.state.vinylPlaying, room.state.filterHz, room.ctx?.state ?? null,
    sessionStorage.getItem('study.sound'),
  ]);
  const before = await roomState();
  assert.equal(before[0], false);
  assert.equal(before.at(-1), 'off');
  const lab = page.locator('.rr-tool');
  const click = text => lab.getByText(text).click();
  await click('贴窗听雨');
  assert.equal(await page.evaluate(() => outputs.length), 0);
  const hold = Promise.withResolvers();
  await page.route('**/clock-gong.mp3', route => hold.resolve(route), { times: 1 });
  await click('开始试听');
  await lab.getByText('取消加载').waitFor();
  const pending = await hold.promise;
  await page.getByText('全部造物', { exact: true }).click();
  await page.waitForFunction(() => outputs[0].context.state === 'closed');
  await pending.continue();
  await page.goBack();
  await lab.getByText('开始试听').waitFor();
  assert.equal(await page.evaluate(() => starts), 0);
  assert.deepEqual(await roomState(), before);
  console.log('No late playback after leaving during download:', before);

  await click('开始试听');
  await click('模拟落针');
  await page.waitForFunction(() => peak() > .001);
  await click('敲响古铜钟');
  for (const [width, height] of [[1440,900], [1280,800], [768,1024], [390,844], [320,640]]) {
    await page.setViewportSize({ width, height });
    await lab.evaluate(el => el.scrollIntoView({ block: 'center' }));
    assert(await lab.evaluate(el => document.documentElement.scrollWidth <= innerWidth &&
      [...el.querySelectorAll('button,input,[role=status]')].every(node => {
        const rect = node.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth;
      })));
    if (process.env.STUDY_SHOTS) await lab.screenshot({
      path: join(process.env.STUDY_SHOTS, `mixer-${width}.jpg`), quality: 92,
    });
  }
  await click('模拟抬针');
  await click('只剩雨与钟');
  for (const index of [1, 3]) await lab.locator('input').nth(index).press('Home');
  await page.waitForFunction(() => peak() < .00001);
  await click('坐在书桌前');
  await page.waitForFunction(() => peak() > .001);
  assert.deepEqual(await roomState(), before);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await lab.getByText('开始试听').waitFor();
  assert(await page.evaluate(() => outputs.every(meter => meter.context.state === 'closed')));
  assert.deepEqual(await roomState(), before);
  assert.deepEqual(errors, []);
  console.log('Sample output audible → silent → audible; background closed preview. Room still muted. Five viewports OK.');

  await page.evaluate(() => room.setEnabled(true));
  await page.evaluate(() => { window.roomOut = speakers.find(m => m.context === room.ctx); });
  const audible = () => page.waitForFunction(() => peak(roomOut) > .0001);
  const silent = async () => {
    await page.waitForTimeout(160);
    assert.equal(await page.evaluate(() => peak(roomOut)), 0, 'room leaking into preview');
  };
  await audible();
  await click('开始试听');
  await lab.getByText('停止试听').waitFor();
  await page.waitForFunction(() => peak() > .001);
  await silent();
  await click('停止试听');
  await audible();
  const slow = Promise.withResolvers();
  await page.route('**/clock-gong.mp3', route => slow.resolve(route), { times: 1 });
  await click('开始试听');
  const blocked = await slow.promise;
  await silent();
  await click('取消加载');
  await audible();
  await blocked.continue();
  await page.route('**/clock-gong.mp3', route => route.abort(), { times: 1 });
  await click('开始试听');
  await lab.getByText(/样音未能播放/).waitFor();
  await audible();
  const timeout = Promise.withResolvers();
  await page.route('**/clock-gong.mp3', route => timeout.resolve(route), { times: 1 });
  await click('开始试听');
  const stalled = await timeout.promise;
  await silent();
  await lab.getByText(/样音未能播放/).waitFor({ timeout: 25000 });
  await audible();
  await stalled.continue();
  // Restart during the room's fade-in. A delayed release must not open the gate.
  await click('开始试听');
  await click('停止试听');
  await click('开始试听');
  await lab.getByText('停止试听').waitFor();
  await silent();
  await page.waitForFunction(() => peak() > .001);
  assert.equal(await page.evaluate(() => peak(roomOut)), 0);
  await page.getByText('全部造物', { exact: true }).click();
  await audible();
  assert.deepEqual(errors, []);
  console.log('Room silent during load, playback and restart; restored after stop, cancel, error, timeout and exit.');
} finally {
  await browser.close();
}

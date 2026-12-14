// Exercise the live sound engine in Chrome, advancing only the ambient timers.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch(require('./pw-webgl-config.json').browser.launchOptions);
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const moduleRequest = page.waitForRequest(r => new URL(r.url()).pathname === '/src/lib/studySoundscape.ts');
  await page.clock.setFixedTime(new Date('2026-12-13T12:03:00Z'));
  await page.goto('http://127.0.0.1:4393/');
  await page.locator('.threshold-prompt.is-ready').click();
  await page.waitForFunction(() => demo.engine.entryComplete);
  await page.evaluate(async url => {
    const { studySoundscape: room } = await import(url);
    window.room = room;
    window.strikes = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      for (const kind of ['clock-gong', 'clock-chime', 'wind-chime-soft']) {
        if (this.buffer === room.foleyBuffers.get(kind)) strikes.push(kind);
      }
      return start.apply(this, args);
    };
  }, (await moduleRequest).url());
  await page.waitForFunction(() => room.foleyBuffers.has('clock-chime') && room.vinylSource?.mediaElement.currentTime > .1, null, {timeout:5000});
  const opening = await page.evaluate(() => {
    const timers = new Map();
    const set = window.setTimeout;
    window.setTimeout = (fn, delay, ...args) => {
      const id = set(fn, delay, ...args);
      timers.set(id, { fn, delay });
      return id;
    };
    let now = performance.now();
    performance.now = () => now;
    window.advance = ms => { now += ms; };
    window.pending = id => timers.get(id)?.delay;
    window.fire = (id, elapsed) => {
      const { fn, delay } = timers.get(id);
      clearTimeout(id);
      advance(elapsed ?? delay);
      fn();
      return delay;
    };
    room.stopAmbientSchedulers();
    room.startAmbientSchedulers();
    const delay = fire(room.clockAutoChimeTimer);
    const playing = room.state.vinylPlaying;
    const first = strikes.splice(0);
    demo.engine.toggleTurntable();
    const next = fire(room.clockAutoChimeTimer);
    const lifted = strikes.splice(0);
    demo.engine.selectAndPlayVinyl(1);
    const again = fire(room.clockAutoChimeTimer);
    return { delay, playing, first, next, lifted, again, resumed: strikes.splice(0) };
  });
  console.log('First strike during playback:', opening);
  const quiet = await page.evaluate(async () => {
    room.setPaperOpen(true);
    if (room.clockAutoChimeTimer) fire(room.clockAutoChimeTimer);
    room.setPaperOpen(false);
    await room.startWalkieTransmission(false);
    if (room.clockAutoChimeTimer) fire(room.clockAutoChimeTimer);
    room.stopWalkieTransmission();
    await room.setEnabled(false);
    const muted = room.clockAutoChimeTimer === null;
    await room.setEnabled(true);
    Object.defineProperty(document, 'visibilityState', {configurable:true, value:'hidden'});
    document.dispatchEvent(new Event('visibilitychange'));
    const hidden = room.clockAutoChimeTimer === null;
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
    return { muted, hidden, strikes: strikes.splice(0), restart: pending(room.clockAutoChimeTimer) };
  });
  console.log('Reading, radio, mute and background:', quiet);
  const at = time => page.clock.setFixedTime(new Date(time));
  await at('2026-12-13T15:59:56Z');
  const before = await page.evaluate(() => {
    fire(room.windChimeTimer);
    fire(room.clockAutoChimeTimer);
    return strikes.splice(0);
  });
  const tick = () => page.evaluate(() => {
    fire(room.tickTimer);
    fire(room.tickTimer);
    return { strikes: strikes.splice(0), next: pending(room.clockAutoChimeTimer) };
  });
  await at('2026-12-13T16:00:00.100Z');
  const midnight = await tick();
  await at('2026-12-14T16:00:01.120Z');
  await page.evaluate(() => advance(86400000));
  const tomorrow = await tick();
  await at('2026-12-14T16:15:00.200Z');
  await page.evaluate(() => advance(900000));
  const quarter = await tick();
  console.log('Near midnight, midnight, next midnight, quarter:', before, midnight, tomorrow, quarter);
  assert.deepEqual(before, []);
  for (const event of [midnight, tomorrow, quarter]) {
    assert.deepEqual(event.strikes, [event === quarter ? 'clock-gong' : 'clock-chime']);
    assert(event.next >= 25000 && event.next <= 35000);
  }
  assert(quiet.muted && quiet.hidden && quiet.restart >= 12000 && quiet.restart <= 18000);
  assert.deepEqual(quiet.strikes, []);
  assert(opening.playing && opening.delay >= 12000 && opening.delay <= 18000);
  assert.deepEqual(opening.first, ['clock-gong']);
  assert.deepEqual(opening.lifted, ['clock-gong']);
  assert.deepEqual(opening.resumed, ['clock-gong']);
  for (const gap of [opening.next, opening.again]) assert(gap >= 25000 && gap <= 35000);
  await at('2026-12-14T16:16:00Z');
  const wind = await page.evaluate(() => {
    // A gust due one second into the gong should yield, not skip a whole cycle.
    room.playFoley('clock-gong');
    fire(room.windChimeTimer, 1000);
    const overlap = strikes.splice(0);
    const retry = fire(room.windChimeTimer);
    const indoor = fire(room.windChimeTimer);
    room.setWindowClose(true);
    fire(room.windChimeTimer);
    const close = fire(room.windChimeTimer);
    return { overlap, retry, indoor, close, sounds: strikes.splice(0) };
  });
  console.log('Wind after bell, desk and window:', wind);
  assert.deepEqual(wind.overlap, ['clock-gong']);
  assert(wind.retry >= 4000 && wind.retry <= 4500);
  assert(wind.indoor >= 11000 && wind.indoor <= 16000);
  assert(wind.close >= 8000 && wind.close <= 12000);
  assert.deepEqual(wind.sounds, Array(4).fill('wind-chime-soft'));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

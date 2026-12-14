// Run against the current preview. Set PLAYWRIGHT_PATH if Playwright is installed globally.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const config = require('./pw-webgl-config.json').browser;
const browser = await chromium.launch(config.launchOptions);
const base = 'http://127.0.0.1:4393/';
try {
  const p = await browser.newPage({ ...config.contextOptions, timezoneId: 'America/Los_Angeles' });
  const errors = [];
  const records = new Set();
  let roomModule;
  p.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path === '/src/lib/studySoundscape.ts') roomModule = request.url();
    if (path.startsWith('/audio/vinyl/') && path.endsWith('.mp3')) records.add(path);
  });
  p.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  p.on('console', m => {
    if (m.type() === 'error' || m.text().includes('AudioContext was not allowed to start')) errors.push(m.text());
  });
  p.on('response', r => { if (r.status() >= 400) errors.push(`${r.status()}: ${r.url()}`); });
  p.setDefaultTimeout(15000);
  const go = async (page = '') => {
    await p.goto(base + (page ? `?page=${page}` : ''));
    await p.waitForFunction(() => window.demo?.effect);
  };
  const shot = async name => {
    if (process.env.STUDY_SHOTS) await p.screenshot({ path: join(process.env.STUDY_SHOTS, `${name}.jpg`), quality: 93 });
  };
  await p.addInitScript(() => {
    window.ambientLoops = [];
    window.recordPlayers = [];
    const source = AudioContext.prototype.createMediaElementSource;
    AudioContext.prototype.createMediaElementSource = function (media) {
      window.recordContext = this;
      recordPlayers.push(media);
      return source.call(this, media);
    };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop) ambientLoops.push(this.context.state);
      if (window.audition && this.context !== window.recordContext) audition.push(this.context);
      return start.apply(this, args);
    };
    window.prints = [];
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
      if (/北京|BEIJING|高能|如约/.test(text) || (this.canvas.width === 384 && y === 573)) {
        prints.push([text, x, x + this.measureText(text).width, y]);
      }
      return draw.call(this, text, x, y, ...rest);
    };
  });
  if (process.argv[2] !== 'audio') {
    await p.clock.setFixedTime(new Date('2026-12-31T15:59:00Z'));
    await go();
    assert.deepEqual(await p.evaluate(() => ambientLoops), []);
    assert.equal(records.size, 0);
    await p.locator('.threshold-prompt.is-ready').click();
    await p.waitForFunction(() => demo.engine.entryComplete);
    await p.waitForFunction(() => recordPlayers[0]?.currentTime > .1);
    const opening = await p.evaluate(() => ({
      ...demo.engine.getTurntableState(),
      path: recordPlayers[0].getAttribute('src'),
      light: demo.engine.lampTarget,
    }));
    assert(opening.playing && opening.light === 1);
    assert([0, 1, 2].includes(opening.trackIdx));
    assert.equal(opening.path, `/audio/vinyl/${['things-you-said','daylight','call-of-silence'][opening.trackIdx]}.mp3`);
    assert.deepEqual([...records], [opening.path]);
    console.log('First light and one opening record OK:', opening.path);
    const visibility = state => p.evaluate(state => {
      if (state === 'hidden') Object.defineProperty(document, 'visibilityState', {configurable:true, value:state});
      else delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
      return [recordPlayers[0].paused,recordPlayers[0].currentTime];
    },state);
    const [hidden,position] = await visibility('hidden');
    assert(hidden && position > 0);
    await visibility('visible');
    await p.waitForFunction(t => recordPlayers[0].currentTime > t && !recordPlayers[0].paused, position, {timeout: 3000});
    await p.waitForFunction(() => ambientLoops.length >= 2);
    assert.deepEqual(await p.evaluate(() => ambientLoops), ['running', 'running']);
    const beforeTyping = await p.evaluate(() => {
      const keys = demo.engine.scene.getObjectByName('KB_BlackberryKeycaps').geometry.attributes;
      const heights = Array.from({length: keys.position.count}, (_,i) => keys.position.getY(i));
      // Observe before dispatch: the entire 140 ms travel can finish during
      // the round trip from keyboard.press() to the next browser evaluation.
      const observe = () => {
        const pressed = heights.flatMap((y,i) => keys.position.getY(i) < y ? [i] : []);
        if (!pressed.length) return requestAnimationFrame(observe);
        window.pKeyMatched = pressed.length === 28 && pressed.every(i =>
          keys.uv.getX(i)*16 > 10.5 && keys.uv.getX(i)*16 < 11.5 && Math.floor(keys.uv.getY(i)*6) === 2);
      };
      requestAnimationFrame(observe);
      return demo.engine.kbTapCount;
    });
    await p.keyboard.press('p');
    await p.waitForFunction(() => window.pKeyMatched !== undefined);
    assert(await p.evaluate(() => window.pKeyMatched));
    await p.keyboard.type('jzwbetfhavglmr12345/');
    assert.equal(await p.evaluate(()=>demo.engine.kbTapCount), beforeTyping + 'pjzwbetfhavglmr12345/'.length);
    assert.deepEqual(await p.evaluate(() => [demo.engine.station, demo.engine.getMonitorPower(), demo.engine.walkieShowActive]), ['overview', 'off', false]);
    await p.keyboard.press('Control+k');
    await p.getByText('软木板上的便签', {exact:true}).click();
    await p.waitForFunction(() => demo.engine.station === 'pinboard' && demo.engine.camFlightT === 1);
    const prints = await p.evaluate(() => window.prints);
    console.log('Paper:', [...new Set(prints.map(([text]) => text))]);
    assert(!prints.some(([text]) => /北京(?!时间)|BEIJING/.test(text)));
    assert.equal(prints.filter(([text]) => text.includes('前方没有高能')).length, 2);
    assert(prints.some(([text,,right,y]) => text === '北京时间' && y===572 && right < 154));
    assert(prints.some(([text,,right,y]) => text === '北京时间' && y===50 && right < 123));
    assert(prints.some(([text,,right]) => text === '23:59' && right < 279));
    assert(prints.some(([text,,right]) => text.includes('北京时间零点') && right < 490));
    assert(prints.some(([text,,right]) => text.includes('EXPRESS · 北京时间') && right < 732));
    await shot('board');
    await p.mouse.move(865, 252);
    for (let i=0;i<5;i++) await p.mouse.wheel(0,-120);
    await p.waitForTimeout(900);
    await shot('receipt');
    assert.equal(await p.evaluate(() => demo.engine.pinCluesFound.size), 0);
    await p.keyboard.press('Escape');
    await p.locator('.corner-nav button').first().click();
    const clock = p.locator('time[data-beijing]');
    await clock.waitFor();
    assert.equal(await clock.innerText(), '北京时间 23:59');
    assert(await p.evaluate(() => prints.some(([s]) => s === '北京时间 23:59')));
    await p.clock.setFixedTime(new Date('2026-12-31T16:00:00Z'));
    await p.waitForFunction(() => document.querySelector('time')?.textContent === '北京时间 00:00'
      && prints.some(([s]) => s === '00:00'));
    for (const [width,height] of [[1440,900],[1280,800],[768,1024],[390,844],[320,640]]) {
      await p.setViewportSize({width, height});
      await p.waitForTimeout(700);
      await clock.waitFor();
      const metrics = await clock.evaluate(el => {
        const r = el.getBoundingClientRect(), head=el.closest('header'), box=head.getBoundingClientRect();
        return [r.width,r.height,head.scrollWidth-head.clientWidth,Math.min(r.left,innerWidth-r.right,r.top-box.top,box.bottom-r.bottom)];
      });
      console.log('Monitor',width,metrics);
      await shot(`monitor-${width}`);
      assert(metrics[0]>80 && metrics[1]<25 && metrics[2]<=1 && metrics[3]>=-1);
      assert(await p.locator('.mon-profile-intro h2').evaluate(el =>
        el.getBoundingClientRect().bottom < el.closest('.mon-body').getBoundingClientRect().bottom));
    }
    await p.locator('.mon-icon-btn').first().click();
    assert(await p.locator('.mon-profile-intro + aside img').isHidden());
    assert(await p.locator('.mon-profile-intro h2').isVisible());
    await shot('monitor-paper');
    assert.equal(await clock.innerText(), '北京时间 00:00');
    await p.locator('.writing-desk nav button').first().click();
    const draft = p.locator('.draft-title');
    const post = await draft.getAttribute('href');
    assert.match(post, /doc=post&slug=building-3d-rainy-study-with-ai/);
    assert.equal(await p.locator('.writing-desk aside button').count(), 5);
    const manuscriptTimes = () => p.locator('.writing-desk aside button').allInnerTexts()
      .then(rows => rows.map(row => row.trim()).sort());
    const originalTimes = await manuscriptTimes();
    assert(originalTimes.every(row => /\d+ 分钟$/.test(row)));
    for (const [width,height] of [[320,640],[390,844],[768,1024],[1280,800],[1440,900]]) {
      await p.setViewportSize({width,height});
      await p.waitForTimeout(450);
      await shot(`draft-${width}`);
      if (width <= 390) assert(await draft.evaluate(el => {
        const body=el.closest('.mon-body');
        return body.querySelector('aside h3').getBoundingClientRect().top >= body.getBoundingClientRect().bottom - 1;
      }));
      assert.deepEqual(await manuscriptTimes(), originalTimes);
      assert(await p.locator('.writing-desk aside button small').evaluateAll(labels =>
        labels.length === 5 && labels.every(el => el.offsetWidth && el.parentElement.scrollWidth <= el.parentElement.clientWidth + 1)));
      assert(await draft.evaluate(el => {
        const box=el.closest('.mon-body');
        const r=box.getBoundingClientRect();
        return box.scrollWidth <= box.clientWidth+1 && r.left>=0 && r.right<=innerWidth &&
          [el, box.querySelector('.read-on')].every(link => {
            const rect=link.getBoundingClientRect();
            return rect.width>0 && rect.height>0 && rect.top>=r.top-1 && rect.bottom<=r.bottom+1;
          });
      }));
    }
    await p.evaluate(()=>demo.engine.setLamp(false));
    await draft.click();
    await p.waitForURL(base.slice(0,-1)+post);
    await p.locator('.rr-manuscript').waitFor();
    const frame = await p.evaluate(()=>demo.engine.lastRenderTime);
    await p.waitForTimeout(500);
    assert.equal(await p.evaluate(()=>demo.engine.lastRenderTime), frame);
    assert.equal(await p.evaluate(()=>scrollY),0);
    // Tap twice in the same spot without auto-scrolling the sticky header.
    const paperSound = p.getByRole('button', { name: '书房声景' });
    const tapSound = async pressed => {
      const center = await p.waitForFunction(() => {
        const el = document.querySelector('.rr-nav-actions [aria-pressed]');
        if (!el || document.getAnimations().some(a=>a.effect?.pseudoElement?.includes('view-transition'))) return;
        const box = el.getBoundingClientRect(), x = box.x + box.width/2, y = box.y + box.height/2;
        if (el.contains(document.elementFromPoint(x,y))) return {x,y};
      });
      const {x,y} = await center.jsonValue();
      await p.mouse.click(x,y);
      assert.equal(await paperSound.getAttribute('aria-pressed'),String(pressed));
    };
    await tapSound(false);
    const pausedAt = await p.evaluate(() => recordPlayers[0].currentTime);
    assert(pausedAt > .1 && await p.evaluate(() => recordPlayers[0].paused));
    await tapSound(true);
    await p.waitForFunction(t => recordPlayers[0].currentTime > t, pausedAt, {timeout: 3000});
    assert.equal(await p.evaluate(()=>scrollY),0);
    await shot('essay');
    assert.equal(await p.locator('.rr-plate').count(), 1);
    const passage = p.locator('#passage-plastic-1');
    const excerpt = await passage.locator('p').innerText();
    await passage.locator('button').click();
    await p.goBack();
    await draft.waitFor();
    assert.equal(await p.locator('.draft p').innerText(), excerpt);
    assert.deepEqual(await manuscriptTimes(), originalTimes);
    assert.equal(await p.evaluate(()=>demo.engine.lampTarget),0);
    await shot('bookmark');
    await p.goForward();
    await p.locator('.is-pinned').waitFor();
    assert(await passage.evaluate(el=>Math.abs(el.getBoundingClientRect().top-innerHeight*.32)<4));
    await p.locator('.rr-hifi-btn').click();
    await draft.waitFor();
    await p.locator('.writing-desk [aria-label="关机"]').click();
    await p.waitForFunction(()=>demo.engine.monitorPower==='off');
    await p.mouse.click(720,410);
    await draft.waitFor();
    assert.equal(await p.locator('.draft p').innerText(), excerpt);
    await p.locator('.writing-desk nav button').getByText('手记').click();
    await p.locator('.dateline').waitFor();
    await draft.click();
    await p.locator('.rr-bookmark[aria-pressed=true]').click();
    assert.equal(await p.locator('.is-pinned').count(), 0);
    const nextPassage = p.locator('#passage-vertigo-0');
    const resumed = await nextPassage.locator('p').innerText();
    await nextPassage.evaluate(el => window.scrollTo(0,scrollY+el.getBoundingClientRect().top-innerHeight*.32));
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('ljwen.v2.readProgress.v4'))['building-3d-rainy-study-with-ai'].anchor==='passage-vertigo-0');
    await p.goBack();
    await draft.waitFor();
    assert.equal(await p.locator('.draft p').innerText(), resumed);
    await p.locator('.writing-desk aside button').nth(1).click();
    assert.equal(await draft.innerText(), 'AI 时代基于 LLM Wiki 搭建具有生命的知识库');
    await draft.click();
    await p.locator('.rr-manuscript').waitFor();
    await p.goBack();
    await draft.waitFor();
    assert.match(await p.locator('.writing-desk aside button').first().innerText(), /建造 3D 书房/);
    await p.locator('.writing-desk nav button').getByText('此刻').click();
    assert.match(await p.locator('.writing-desk aside button').first().innerText(), /活的知识库/);
    assert.deepEqual(await manuscriptTimes(), originalTimes);
    assert.equal(await p.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('ljwen.v2.readProgress.v4'))).length),1);
    assert.equal(await p.evaluate(()=>recordPlayers[0].getAttribute('src')), opening.path);
    assert.deepEqual([...records], [opening.path]);
    records.clear();
    // Use a fresh history entry. Reloading the current URL restores the desk.
    await go('room');
    await p.locator('.threshold-pill[aria-pressed=true]').click();
    await p.locator('.threshold-entry').press('Enter');
    await p.waitForFunction(()=>demo.engine.entryComplete && demo.engine.lampMix>.98);
    assert.deepEqual(await p.evaluate(()=>[demo.engine.turntablePlaying,recordPlayers.length,ambientLoops.length]),[false,0,0]);
    await p.locator('.hud-capsule[aria-pressed=false]').click();
    await p.waitForFunction(()=>ambientLoops.length>=2);
    assert.equal(await p.evaluate(()=>recordPlayers.length),0);
    assert.equal(records.size,0);
    console.log('Silent seat, then rain only OK');
    await p.goto(base + '?screen=1&variant=B');
    await draft.waitFor();
    assert.equal(await draft.innerText(), 'AI 时代基于 LLM Wiki 搭建具有生命的知识库');
    assert.equal(new URL(p.url()).search, '?screen=1');
    await shot('desk-reopen');
    await p.locator('.writing-desk aside button').nth(1).click();
    assert.equal(await p.locator('.draft p').innerText(), resumed);
    await draft.click();
    await p.locator('.rr-manuscript').waitFor();
    await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await p.waitForFunction(()=>JSON.parse(localStorage.getItem('ljwen.v2.readProgress.v4'))['building-3d-rainy-study-with-ai'].pct===100);
    await p.goBack();
    await p.getByText('再读一遍', {exact:true}).click();
    await p.locator('.rr-manuscript').waitFor();
    assert.equal(await p.evaluate(()=>scrollY),0);
    await p.goBack();
    await draft.waitFor();
    assert.deepEqual(await manuscriptTimes(), originalTimes);
    console.log('Manuscript, pause, bookmark, dark return and wake OK');
    await p.setViewportSize({width:320,height:640});
    await p.locator('.writing-desk .record').click();
    const songs = p.locator('.record-list button');
    assert.deepEqual(await songs.allInnerTexts(), ['Things You Said','Daylight','Call of Silence','霍金斯 1984']);
    assert.equal(records.size,0);
    assert.equal(await p.evaluate(()=>recordPlayers.length),0);
    for (const [i, name] of ['things-you-said','daylight','call-of-silence','hawkins-1984'].entries()) {
      const path = `/audio/vinyl/${name}.mp3`;
      await songs.nth(i).click();
      await p.waitForFunction(path => recordPlayers[0]?.getAttribute('src') === path && recordPlayers[0].currentTime > .1, path);
      assert.equal(records.size,i+1);
      assert(records.has(path));
      assert.equal(await p.evaluate(()=>demo.engine.hawkinsPlaying),name==='hawkins-1984');
      assert.equal(await songs.nth(i).getAttribute('aria-pressed'),'true');
    }
    await p.waitForFunction(()=>recordPlayers[0]?.currentTime > .1);
    await p.locator('.record-controls').getByText('抬针').click();
    assert(await p.evaluate(()=>recordPlayers[0].paused && !recordPlayers[0].hasAttribute('src')));
    await p.locator('.record-controls').getByText('落针').click();
    await p.waitForFunction(()=>recordPlayers[0].currentTime > .1);
    assert.equal(await p.evaluate(()=>recordPlayers.length),1);
    await p.locator('.record-controls').getByText('抬针').click();
    console.log('Four on-demand MP3s, Hawkins lighting, lift and replay OK');
    await p.locator('.writing-desk nav button').getByText('造物').click();
    const openMixer = async () => {
      await p.evaluate(() => { window.audition = []; });
      await p.locator('.show-files').click();
      await p.locator('.writing-desk aside button').getByText('雨夜调音台').click();
      await p.locator('.read-on').click();
      await p.locator('.rr-scope-canvas').waitFor();
      assert.equal(await paperSound.count(), 0);
      assert.equal(await p.evaluate(() => audition.length), 0);
    };
    const lab = p.locator('.rr-tool');
    const playSample = async () => {
      await lab.getByText('开始试听').click();
      await lab.getByText('模拟落针').click();
      await lab.getByText('敲响古铜钟').click();
      await lab.getByText('已试听：古铜钟鸣').waitFor();
      assert(await p.evaluate(() => audition.length >= 5 && audition.every(ctx =>
        ctx === audition[0] && ctx !== recordContext && ctx.state === 'running')));
    };
    const preference = await p.evaluate(() => sessionStorage.getItem('study.sound'));
    await openMixer();
    await lab.getByText('只剩雨与钟').click();
    assert.deepEqual(await p.locator('.rr-lab-mixer-grid input').evaluateAll(inputs => inputs.slice(1).map(i=>+i.value)), [125,0,130,0]);
    await lab.getByText('坐在书桌前', {exact:false}).click();
    assert.equal(await p.evaluate(() => audition.length), 0);
    await playSample();
    assert(await p.evaluate(()=>recordPlayers[0].paused && !recordPlayers[0].hasAttribute('src') && !demo.engine.turntablePlaying));
    await shot('mixer');
    await p.goBack();
    await p.locator('.writing-desk .read-on').waitFor();
    await p.waitForFunction(() => audition[0].state === 'closed');
    assert(await p.evaluate(()=>recordPlayers[0].paused && !demo.engine.getTurntableState().playing));
    await p.evaluate(()=>demo.engine.toggleTurntable());
    await p.waitForFunction(()=>recordPlayers[0].currentTime>.3);
    await openMixer();
    const progress = await p.evaluate(async path => {
      window.interruptions = [];
      // Follow room controls during the audition, not just their final values.
      if (path) {
        const { studySoundscape: room } = await import(path);
        if (room.ctx !== recordContext) throw Error('Unexpected study context');
        const roomControls = new Set([room.masterGain.gain, room.windowLpf.frequency, room.rainGain.gain,
          room.originalBed.gain, room.clockBusGain.gain, room.vinylPresence.gain]);
        const schedule = AudioParam.prototype.setTargetAtTime;
        AudioParam.prototype.setTargetAtTime = function (...args) {
          if (roomControls.has(this)) interruptions.push('room gain/filter');
          return schedule.apply(this, args);
        };
        window.unwatchRoom = () => { AudioParam.prototype.setTargetAtTime = schedule; };
      }
      for (const type of ['pause', 'seeking', 'emptied']) recordPlayers[0].addEventListener(type, () => interruptions.push(type));
      return recordPlayers[0].currentTime;
    }, roomModule);
    await playSample();
    await lab.getByText('模拟抬针').click();
    await lab.getByText('只剩雨与钟').click();
    await lab.getByText('拂动风铃').click();
    await lab.getByText('触发远雷').click();
    assert(await p.evaluate(t => !recordPlayers[0].paused && recordPlayers[0].currentTime > t, progress));
    await lab.getByText('停止试听').click();
    await p.waitForFunction(() => audition[0].state === 'closed');
    await p.evaluate(() => window.unwatchRoom?.());
    assert.deepEqual(await p.evaluate(()=>[recordContext.state, interruptions, sessionStorage.getItem('study.sound')]), ['running', [], preference]);
    await p.goBack();
    await p.waitForFunction(t=>demo.engine.getTurntableState().playing && !recordPlayers[0].paused && recordPlayers[0].currentTime>t,progress);
    await p.evaluate(()=>demo.engine.toggleTurntable());
    console.log('Isolated mixer: no room playback, seek, pause or preference changes during audition');
    await p.locator('.show-files').click();
    await p.locator('.writing-desk aside button').getByText('半马破 80 沙盘').click();
    assert.equal(await p.locator('.mon-body').evaluate(el => el.scrollTop), 0);
    await p.locator('.read-on').click();
    assert.match(await p.locator('.rr-tool output').innerText(), /346 米/);
    await p.locator('.rr-tool').getByText('破 80 · 1:19:59').click();
    assert.match(await p.locator('.rr-tool output').innerText(), /并肩/);
    await p.goBack();
    await p.locator('.writing-desk .read-on').waitFor();
    assert.match(await p.locator('.draft h2').innerText(), /半马破 80/);
    await p.locator('.show-files').click();
    await p.locator('.writing-desk aside button').getByText('色阶排印镜').click();
    await p.locator('.read-on').click();
    assert.match(await p.locator('.rr-tool').innerText(), /WCAG.*APCA/s);
    await p.locator('.rr-tool').getByText('W3C CLREQ 中文排印显微镜').click();
    assert.equal(await p.locator('.rr-clreq-specimen').count(), 1);
    await p.goBack();
    await p.locator('.writing-desk .read-on').waitFor();
    await p.locator('.show-files').click();
    await p.locator('.writing-desk aside button').getByText('公网链路台').click();
    await p.locator('.read-on').click();
    await p.locator('.rr-tool').getByText('拔掉香港源站网线').click();
    assert.match(await p.locator('.rr-topo-meta').innerText(), /522/);
    await p.goBack();
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.locator('.writing-desk nav').getByText('档案').click();
    const postcard = p.locator('.writing-desk').getByText('桌上的明信片');
    await postcard.click();
    await p.waitForFunction(()=>demo.engine.station==='folio' && demo.engine.camFlightT===1);
    await p.keyboard.press('Escape');
    await postcard.waitFor();
    assert(await postcard.evaluate(el => {
      const r=el.closest('.writing-desk').getBoundingClientRect();
      return el===document.activeElement && r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight;
    }));
    await p.emulateMedia({reducedMotion:'no-preference'});
    await p.locator('.writing-desk nav').getByText('藏录').click();
    assert.match(await p.locator('.collection p').innerText(), /给火星发一句/);
    if (await p.locator('meta[name="study-site"][content="xinggui"]').count()) {
      assert.equal(await p.locator('#desk-signal').getAttribute('href'), '/xinggui/?target=mars-avg&from=desk#signal');
      assert.equal(await p.locator('#desk-atlas').getAttribute('href'), '/xinggui/?from=desk');
    } else {
      assert.equal(await p.locator('.collection a').count(), 0);
      await p.getByText('先看答案').click();
      assert.match(await p.locator('.collection p').innerText(), /25 分钟/);
      await p.getByText('再看问题').click();
    }
    assert.equal(await p.evaluate(() => demo.engine.station), 'monitor');
    console.log('Mobile directory, playback time, split bill and cabinet OK');
    await go('parcel');
    const date = p.locator('.tomorrow-slip-kicker');
    await date.waitFor();
    assert.match(await date.innerText(),/2027.01.02 SAT/);
    await p.locator('.tomorrow-stamp-btn').click();
    assert.equal(await p.evaluate(() => localStorage.getItem('ljwen.v2.tomorrow.signed.2027-01-01')), '1');
    await p.waitForTimeout(700);
    await shot('signed');
    assert(await p.locator('.tomorrow-slip-meta').evaluate(el => {
      const r=el.getBoundingClientRect();
      return el.innerText.includes('北京时间') && r.left > document.querySelector('.tomorrow-seal').getBoundingClientRect().right
        && r.right < document.querySelector('.tomorrow-close-btn').getBoundingClientRect().left;
    }));
    await p.clock.setFixedTime(new Date('2027-01-01T16:00:00Z'));
    await p.locator('.tomorrow-stamp-btn').waitFor();
    assert.match(await date.innerText(),/2027.01.03 SUN/);
    await shot('parcel');
    await p.evaluate(() => {
      Date.now=()=>Date.parse('2027-01-02T16:00:00Z');
      document.querySelector('.tomorrow-stamp-btn').click();
    });
    await p.waitForFunction(() => document.querySelector('.tomorrow-slip-kicker')?.innerText.includes('2027.01.04'));
    assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k=>k.includes('tomorrow.signed')).length),1);
    console.log('Year rollover, same-second rollover, stamp OK');
    await p.setViewportSize({width:1280,height:800});
    for(const [page,station] of Object.entries({
      journal:'journal', folio:'folio', note:'pinboard', poster:'poster-reverie', bench:'bench', paper:'overview',
      turntable:'turntable', window:'window'
    })) {
      await go(page);
      await p.waitForFunction(s=>demo.engine.station===s && demo.engine.camFlightT===1,station);
      if(page==='paper') await p.locator('.lofi-confirm-popover').waitFor();
      if(page==='bench') {
        await p.locator('#act').click();
        await p.waitForFunction(()=>Math.abs(demo.engine.interactives.find(v=>v.id==='garden').object.rotation.x)>.05);
      }
      if(page==='turntable') {
        // The metal spindle is the natural tap target on a narrow screen.
        await p.waitForFunction(()=>demo.engine.entryComplete && performance.now()-demo.engine.enteredAt>300);
        const [x,y] = await p.evaluate(()=>{
          const e=demo.engine, pivot=e.turntableSpinPivot;
          const point=pivot.localToWorld(pivot.position.clone().set(0,.016,0)).project(e.camera);
          return [(point.x+1)*innerWidth/2,(1-point.y)*innerHeight/2];
        });
        await p.mouse.click(x,y);
        await p.waitForFunction(()=>demo.engine.turntableArmMix===1);
        assert.deepEqual(await p.evaluate(()=>demo.engine.getTurntableState()),{playing:true,trackIdx:1});
        // The calendar test's fixed clock can give two callbacks in the same
        // frame different times. Sample the timestamp delivered to the scene.
        const cadence = await p.evaluate(async () => {
          const e=demo.engine;
          const frames=[];
          const animate=e.animate;
          await new Promise(resolve=>{
            e.animate=ts=>{
              if(frames.length===44) e.animate=animate;
              animate(ts);
              frames.push([ts,e.turntableSpinPivot.rotation.y,e.lastSceneCalls]);
              if(frames.length===45) resolve();
            };
          });
          const deviations=frames.slice(1).map(([t,angle],i)=>
            Math.abs((frames[i][1]-angle)*180/Math.PI-Math.min(250,t-frames[i][0])*.2));
          return {error: Math.max(...deviations), draws: frames.at(-1)[2]};
        });
        assert(cadence.error<.05 && cadence.draws<50, JSON.stringify(cadence));
        await p.evaluate(()=>demo.engine.toggleGlasses());
        await p.waitForFunction(()=>demo.engine.glassesAnimT===1 && demo.engine.lastSceneCalls<50);
        await p.evaluate(()=>demo.engine.toggleGlasses());
        await p.waitForFunction(()=>demo.engine.glassesAnimT===0);
        await p.emulateMedia({reducedMotion:'reduce'});
        await p.waitForFunction(()=>demo.engine.reducedMotion);
        const angle=()=>p.evaluate(()=>demo.engine.turntableSpinPivot.rotation.y);
        const still=await angle();
        await p.waitForTimeout(250);
        assert.equal(await angle(),still);
        await p.emulateMedia({reducedMotion:'no-preference'});
        await p.waitForFunction(a=>demo.engine.turntableSpinPivot.rotation.y<a,still);
        await p.keyboard.press('Space');
        await p.waitForFunction(()=>demo.engine.turntableArmMix===0);
      }
      if(page==='window') {
        const time=()=>p.evaluate(()=>demo.engine.livingWindow.cityMat.uniforms.uTime.value);
        const start=await time();
        await p.waitForTimeout(350);
        assert(await time()>start);
        await p.emulateMedia({reducedMotion:'reduce'});
        await p.waitForFunction(()=>demo.engine.livingWindow.cityMat.uniforms.uTime.value===0);
        await p.waitForTimeout(350);
        assert.equal(await time(),0);
        await p.emulateMedia({reducedMotion:'no-preference'});
      }
      assert.equal(await p.locator('.study-whisper').count(),0);
      console.log('Direct entry',page,station);
    }
  }
  if (process.argv[2] !== 'visual') {
    await p.setViewportSize({width:960,height:600});
    await go('radio&cut=0&ending=old');
    assert.equal(await p.locator('#proof output').innerText(), 'D · 失重');
    assert.equal(new URL(p.url()).search,'?page=radio');
    // A delayed frame before a bulb lights should still knock once. A jump
    // across several bulbs must not play the skipped knocks as a burst.
    const contacts = require('../src/data/radioScore.json').contacts;
    const delayed = await p.evaluate(times => {
      const {alphabetWall: wall, camera, pointerNDC} = demo.engine;
      const hits = [];
      try {
        for (const t of times) {
          let count = 0;
          wall.receive(t, camera, pointerNDC, false, () => count++);
          hits.push(count);
        }
        return hits;
      } finally {
        wall.stopRadio();
      }
    }, [contacts[0] - .01, contacts[0] + .16, contacts[0] + .18, contacts[3] + .02, contacts[4] + .51]);
    assert.deepEqual(delayed, [0, 1, 0, 1, 0]);
    await p.evaluate(() => {
      const callbacks=demo.engine.callbacks, contact=callbacks.onRadioContact;
      // Tap the sustained chord at the shared destination of its twelve stereo voices.
      const connect = AudioNode.prototype.connect, inputs = new Map();
      AudioNode.prototype.connect = function (dest, ...args) {
        if (this instanceof StereoPannerNode && dest instanceof GainNode) {
          inputs.set(dest,(inputs.get(dest)||0)+1);
          if (inputs.get(dest)===12 && Math.abs(this.pan.value-.85)<.001) {
            const probe=dest.context.createAnalyser();
            probe.fftSize=8192;
            connect.call(dest,probe);
            const samples=new Float32Array(probe.fftSize);
            window.tail=()=>{
              probe.getFloatTimeDomainData(samples);
              return 10*Math.log10(samples.reduce((s,x)=>s+x*x,0)/samples.length);
            };
          }
        }
        return connect.call(this,dest,...args);
      };
      window.knocks=[];
      callbacks.onRadioContact = pan => { knocks.push(demo.engine.radioTime); contact(pan); };
      const set = AudioParam.prototype.setTargetAtTime;
      window.envelopes=[];
      AudioParam.prototype.setTargetAtTime = function(value, at, tau) {
        if ([.02,.32,1.35,1.54].includes(value)) envelopes.push([value,at]);
        return set.call(this,value,at,tau);
      };
    });
    await p.locator('#jump').click();
    await p.waitForFunction(() => demo.engine.radioTime >= 0 || !demo.engine.walkieShowActive);
    const jump = await p.evaluate(() => ({
      enabled: demo.engine.callbacks.isSoundEnabled(), night: demo.engine.walkieShowNight,
      time: demo.engine.radioTime, status: document.querySelector('.study-whisper')?.textContent,
    }));
    assert(jump.enabled && jump.night && jump.time >= 8, `Radio did not seek: ${JSON.stringify(jump)}`);
    await p.waitForFunction(() => demo.engine.radioTime > 18.48);
    const outcome=await p.evaluate(() => ({knocks,envelopes,letters:demo.engine.alphabetWall.order.length}));
    console.log('D:',outcome);
    assert.equal(outcome.knocks.length,10);
    assert.equal(outcome.letters,10);
    const cue = value => outcome.envelopes.find(([gain]) => gain===value)?.[1];
    assert(Math.abs(cue(1.35)-cue(.02)-.96)<.001 && Math.abs(cue(1.54)-cue(.32)-.92)<.001);
    const levels=[await p.evaluate(()=>tail())];
    for(const t of [19.52,20.83,22.04]){
      await p.waitForFunction(at=>demo.engine.radioTime>=at,t);
      levels.push(await p.evaluate(()=>tail()));
      if(t===20.83){
        const mid = await p.evaluate(() => demo.engine.radioCloseup);
        assert(mid>.47 && mid<.65);
      }
    }
    console.log('Tail RMS (dBFS)',levels);
    assert(levels[0]>-28 && Math.abs(levels[1]-levels[0])<4 && levels[2]<levels[1]-3 && levels[3]<levels[2]-8);
    await p.waitForFunction(() => demo.engine.radioTime > 22.14);
    assert((await p.evaluate(() => demo.engine.radioCloseup))>.98);
    await p.waitForFunction(() => !demo.engine.walkieShowActive);
    await p.locator('#act').click();
    await p.waitForFunction(() => demo.engine.radioTime > 0);
    assert((await p.evaluate(() => demo.engine.radioTime))<1);
    await p.evaluate(()=>{knocks.length=0});
    await p.waitForFunction(() => demo.engine.radioTime > 22.54, null, {timeout:30000});
    assert.equal(await p.evaluate(()=>knocks.length),10);
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(() => demo.engine.radioTime),-1);
    console.log('Camera, return, replay and stop OK');
  }
  assert.deepEqual(errors,[]);
  console.log('Browser errors: 0');
} finally {
  await browser.close();
}

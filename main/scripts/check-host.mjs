// Capture the actual WebGL panel and the shoe rack from a seated view.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const config = require('./pw-webgl-config.json').browser;
const browser = await chromium.launch(config.launchOptions);
try {
  const p = await browser.newPage(config.contextOptions);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = async (name, clip) => {
    if (process.env.STUDY_SHOTS) await p.screenshot({
      path: join(process.env.STUDY_SHOTS, `${name}.jpg`), quality: 95, clip,
    });
  };
  const enter = async (page, station) => {
    await p.goto(`http://127.0.0.1:4393/?page=${page}`);
    await p.waitForFunction(st => demo.engine?.entryComplete && demo.engine.station === st && demo.engine.camFlightT >= 1, station);
    await p.evaluate(() => { window.e = demo.engine; });
    await p.waitForTimeout(450);
  };
  const locate = id => p.evaluate(id => {
    const obj = e.interactives.find(h => h.id === id).object;
    const pos = obj.getWorldPosition(e.camera.position.clone()).project(e.camera);
    return [(1 + pos.x) * innerWidth / 2, (1 - pos.y) * innerHeight / 2];
  }, id);
  const checkScreen = async () => {
    const bounds = await p.evaluate(() => {
      const host = e.interactives.find(h => h.id === 'mini-host').object;
      const corners = [-.065,.013].flatMap(x => [.036,.066].map(y =>
        host.localToWorld(e.camera.position.clone().set(x,y,.0918)).project(e.camera)));
      return [Math.max(...corners.map(v=>Math.abs(v.x))),Math.max(...corners.map(v=>Math.abs(v.y)))];
    });
    assert(bounds.every(n=>n<1), `OLED clipped: ${bounds}`);
  };
  await enter('shoes', 'overview');
  await shot('shoes');
  assert.equal(await p.evaluate(() => e.shoeNodes.length), 6);
  const ids = await p.evaluate(() => e.shoeNodes.map(s => s.node.name));
  const settled = station => p.waitForFunction(st => e.station === st && e.camFlightT === 1, station, {timeout:5000});
  const pose = () => p.evaluate(() => [e.targetOrbitYaw, e.targetOrbitPitch, e.targetZoomFactor, ...e.targetPanOffset.toArray()]);
  const desk = await pose();
  const back = async () => {
    await p.keyboard.press('Escape');
    await settled('overview');
    assert(await p.evaluate(() => !e.shoeNodes.some(s => s.pulled)));
    assert.deepEqual(await pose(), desk);
  };
  for (const id of ids) {
    await p.mouse.click(...await locate(`shoe-${id}`));
    await settled('runners');
    assert(await p.evaluate(id => e.shoeNodes.find(s=>s.node.name === id).pulled, id), id);
    await shot(`inspect-${id}`);
    if (id === ids[0]) {
      await p.keyboard.press('ArrowLeft');
      await settled('runners');
      assert(await p.evaluate(() => e.shoeNodes[4].pulled));
    }
    await back();
  }
  for (let i=0; i<3; i++) {
    await p.mouse.click(...await locate(`bib-${i}`));
    await settled('bib');
    assert.equal(await p.evaluate(() => e.cabinetColumn), i);
    await shot(`bib-${i}`);
    if (i === 2) {
      await p.locator('.cabinet-step button').last().click();
      await settled('bib');
      assert.equal(await p.evaluate(() => e.cabinetColumn), 0);
    }
    await back();
  }
  await p.mouse.move(10,200);
  await p.evaluate(() => e.toggleLamp());
  await p.waitForFunction(() => e.lampMix < .01 && e.eyeAdaptation > .95);
  await shot('shoes-night');
  await p.mouse.click(...await locate('bib-1'));
  await settled('bib');
  assert(await p.evaluate(() => e.cabinetFill.value > .75 && !e.hostToggleState[1]));
  await shot('bib-night');
  await back();
  assert(await p.evaluate(() => e.cabinetFill.value < .01));
  await p.evaluate(() => e.flipHostToggle(1));
  await p.waitForFunction(() => e.cabinetFill.value > .99);
  await shot('shoes-lit');
  console.log('Six shoes, three bibs, stepping, return pose and cabinet lighting OK');
  await enter('host', 'host');
  await checkScreen();
  assert.deepEqual(await p.evaluate(() => [e.monitorPower, ...e.hostToggleState]), ['off', false, false, true]);
  const checkLeds = async () => assert(await p.evaluate(() =>
    e.hostLedMats.every((mat, i) => (mat.emissiveIntensity > 1) === e.hostToggleState[i])));
  await checkLeds();
  await shot('host-0');
  for (let i = 1; i <= 4; i++) {
    const xy = await locate(i % 2 ? 'host-oled' : 'host-rotary-knob');
    await p.mouse.click(...xy);
    await p.waitForTimeout(350);
    const page = await p.evaluate(() => e.hostNodeIdx);
    assert.equal(page, i % 4);
    if (i !== 4) await shot(`host-${i}`,{x:290,y:430,width:910,height:330});
  }
  await p.keyboard.press('ArrowLeft');
  assert.equal(await p.evaluate(()=>e.hostNodeIdx),3);
  for(let i=0;i<3;i++) await p.mouse.click(...await locate(`host-toggle-${i}`));
  await p.waitForFunction(()=>e.monitorPower==='on');
  assert.deepEqual(await p.evaluate(()=>[e.hostNodeIdx,...e.hostToggleState,e.cabinetFill.value>.9]), [3,true,true,false,true]);
  await checkLeds();
  await shot('host-flipped',{x:290,y:430,width:910,height:330});
  for(const key of ['1','2','3']) await p.keyboard.press(key);
  await p.waitForFunction(()=>e.monitorPower==='off');
  assert.deepEqual(await p.evaluate(()=>e.hostToggleState), [false,false,true]);
  await checkLeds();
  await p.keyboard.press('1');
  await p.keyboard.press('1');
  assert.deepEqual(await p.evaluate(()=>[e.monitorPower,e.hostToggleState[0]]), ['off',false]);
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.evaluate(()=>e.hostNodeIdx),1);
  assert.deepEqual(await p.evaluate(()=>e.callbacks.getAudioMeter()), {level:0,bins:Array(8).fill(0)});
  await p.locator('.hud-capsule[aria-pressed]').click();
  await p.waitForFunction(()=>e.callbacks.getAudioMeter().level>0);
  await shot('host-audio',{x:290,y:430,width:910,height:330});
  await p.evaluate(()=>e.toggleLamp());
  await p.waitForFunction(()=>e.lampMix<.01);
  await shot('host-night');
  await p.evaluate(()=>e.toggleLamp());
  await p.waitForFunction(()=>e.lampMix>.99);
  console.log('OLED, knob, switches, keyboard, monitor and live meter OK');
  for (const [width,height] of [[1280,800],[768,1024],[390,844],[320,640]]) {
    await p.setViewportSize({width,height});
    await p.waitForTimeout(250);
    await checkScreen();
    for(const id of ['host-oled','host-rotary-knob']) {
      const [x,y] = await locate(id);
      assert(x>0 && x<width && y>0 && y<height);
      const before = await p.evaluate(()=>e.hostNodeIdx);
      await p.mouse.click(x,y);
      assert.equal(await p.evaluate(()=>e.hostNodeIdx), (before+1)%4);
    }
    await shot(`host-${width}`);
    assert.equal(await p.evaluate(()=>e.station),'host');
  }
  await p.mouse.move(...await locate('host-oled'));
  for (let i=0;i<7;i++) await p.mouse.wheel(0,-120);
  await p.waitForFunction(()=>e.zoomFactor<.65 && Math.abs(e.targetZoomFactor-e.zoomFactor)<.002);
  await shot('host-zoom');
  await checkScreen();
  const xy = await locate('host-oled');
  assert(xy[0]>0 && xy[0]<320 && xy[1]>0 && xy[1]<640);
  await p.mouse.click(...xy);
  assert.equal(await p.evaluate(()=>e.hostNodeIdx),2);
  console.log('Five host viewports and magnified OLED OK');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }

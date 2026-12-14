import { foley } from './wall.js';

// The trial bar only exists in local dev for Playwright verification.
// Production builds always boot cleanly at the room threshold with zero debug DOM.
const DEV_PROOF = import.meta.env.DEV;
const pages = {room:'入室',radio:'左墙', journal:'手账',folio:'信笺',paper:'纸本', parcel:'快递', note:'贴纸', poster:'海报',bench:'浇水',turntable:'唱机',window:'雨窗',host:'主机',shoes:'鞋柜'};
const url = new URL(location.href);
const requestedPage = url.searchParams.get('page');
const page = DEV_PROOF && requestedPage && Object.hasOwn(pages, requestedPage) ? requestedPage : 'room';
for(const key of ['cut','ending','trial','variant','shoe'])url.searchParams.delete(key);
if(url.href!==location.href)history.replaceState(history.state,'',url);
document.documentElement.dataset.page=page;
const station = (DEV_PROOF && url.searchParams.get('screen')==='1') ? 'monitor' :
  (DEV_PROOF ? ({parcel:'tomorrow-box',note:'pinboard',poster:'poster-reverie',journal:'journal',folio:'folio',turntable:'turntable',window:'window',host:'host'}[page] || 'overview') : 'overview');

let bar = null;
let act = null;
let jump = null;
if (DEV_PROOF) {
  bar = document.createElement('aside');
  bar.id='proof';
  bar.innerHTML=`<nav>${Object.entries(pages).map(([id,label])=>`<a href="?page=${id}" ${page===id?'aria-current="page"':''}>${label}</a>`).join('')}</nav>
<div>${page==='radio'?'<output>D · 失重</output>':'<button id="lamp">开关灯</button>'}
<button id="act" disabled>准备中</button>${page==='radio'?'<button id="jump" disabled>从转场听</button>':''}<button id="fold" title="收起或展开试演条 (${page==='room'?'Shift+H':'H'})">收起</button></div>`;
  document.body.append(bar);
  const unfold=document.createElement('button');
  unfold.id='unfold';
  unfold.textContent='试演';
  unfold.setAttribute('aria-label','展开试演条');
  unfold.setAttribute('aria-controls','proof');
  unfold.onclick=()=>{bar.hidden=false};
  bar.after(unfold);
  bar.hidden=['room','note','poster','host','shoes'].includes(page);
  bar.querySelector('#fold').onclick=()=>{bar.hidden=true};
  act=bar.querySelector('#act');
  jump=bar.querySelector('#jump');
}
let lastSyncedView = '';
let lastSyncedPlaying = false;
const demo=window.demo={
  page, station,
  get fonts(){return Promise.all(['42px Brush','30px Pen','600 28px "Cormorant Garamond"','500 26px "Noto Serif SC"','24px "JetBrains Mono"','700 20px "Noto Sans SC"'].map((f,i)=>document.fonts.load(f,i===2||i===4||i===5?'LJWen':'空想阁')))},
  async copy(text){try{await navigator.clipboard.writeText(text);return true}catch{return false}},
  prepare(engine,T,helpers){
    demo.engine=engine;
    inspectPaper(engine);
    helpers?.arrange?.(engine,T);
    helpers?.engrave?.(engine,T);
    demo.readLight=helpers?.meterCorners?.(engine);
  },
  syncView(view, listening){
    if(lastSyncedView!==view){
      lastSyncedView=view;
      document.documentElement.dataset.view=view;
    }
    if(lastSyncedPlaying!==listening){
      lastSyncedPlaying=listening;
      document.documentElement.toggleAttribute('data-playing',listening);
    }
  },
  cueLeft(){demo.effect?.('left')},
  reveal(engine){
    demo.cipherDue=performance.now()+ (engine.reducedMotion?0:720);
  },
  ready(engine,sound){
    demo.effect=kind=>foley(sound,kind);
    if(!DEV_PROOF || !bar || !act) return;
    if(page==='bench')requestAnimationFrame(()=>engine.focusStation('bench'));
    act.disabled=false;
    act.textContent={radio:'完整接听',bench:'浇水',parcel:'看签条',note:'回到全局',poster:'回到全局',paper:'看纸本',journal:'下一页',folio:'回到信笺',room:'回书桌',turntable:'落针',window:'回到全局',host:'下一页',shoes:'看鞋柜'}[page];
    const lamp=bar.querySelector('#lamp');
    if(lamp) lamp.onclick=()=>engine.toggleLamp();
    const open=()=>{
      if(page==='radio') {
        if(engine.station!=='overview') engine.returnToOverview(true);
        if(engine.lampTarget>.5) engine.toggleLamp();
        engine.triggerWalkieTalkieShow();
      }
      if(page==='parcel'){
        engine.openTomorrowExpress();
      }
      if(page==='note'||page==='poster'){
        if(engine.station===station)engine.returnToOverview(true);
        else engine.focusStation(station);
      }
      if(page==='journal') engine.station==='journal'?engine.turnJournalPage(1):engine.focusStation('journal');
      if(page==='turntable') engine.station===station?engine.toggleTurntable():engine.focusStation(station);
      if(page==='window') engine.station===station?engine.returnToOverview(true):engine.focusStation(station);
      if(page==='folio') engine.focusStation('folio');
      if(page==='room') engine.returnToOverview(true);
      if(page==='paper') document.querySelector('.corner-capsule-row [aria-expanded]')?.click();
      if(page==='bench') demo.water();
      if(page==='host') engine.station==='host'?engine.stepHostKnob():engine.focusStation('host');
      if(page==='shoes'){
        if(engine.station!=='overview')engine.returnToOverview(true);
        engine.setOverviewLook(1.27,-.27,.48);
      }
    };
    act.onclick=open;
    if(jump){
      jump.disabled=false;
      jump.onclick=()=>{
        engine.cancelWalkieTalkieShow();
        demo.skip=true;
        open();
      };
    }
    // Direct ?page=parcel entry already triggers engine.openTomorrowExpress() via App init.
    let quiet=false,hide;
    function retreat(){
      bar.classList.remove('quiet');
      clearTimeout(hide);
      if(quiet)hide=setTimeout(()=>bar.classList.add('quiet'),950);
    }
    bar.addEventListener('pointermove',retreat);
    bar.addEventListener('click',e=>{
      if(e.detail && e.target instanceof HTMLButtonElement)e.target.blur();
    });
    bar.addEventListener('pointerdown',e=>{
      if(bar.classList.contains('quiet')) {e.preventDefault();retreat()}
    });
    setInterval(()=>{
      const playing=engine.walkieShowActive;
      if(document.documentElement.dataset.view!==engine.station){
        document.documentElement.dataset.view=engine.station;
        if(page==='host')act.textContent=engine.station==='host'?'下一页':'看主机';
        if(['pinboard','poster-reverie','runners','bib'].includes(engine.station))bar.hidden=true;
      }
      const listening=playing||engine.station==='cipher'&&engine.alphabetWall.isSpelling;
      if(quiet!==listening){quiet=listening;retreat()}
      document.documentElement.toggleAttribute('data-playing',listening);
      if(page==='turntable'||page==='window'){
        const label=engine.station!==station?pages[page]:page==='window'?'回到全局':engine.getTurntableState().playing?'抬针':'落针';
        if(act.textContent!==label)act.textContent=label;
      }
      if(page==='note'||page==='poster'){
        const label=engine.station===station?'回到全局':page==='note'?'看贴纸':'看海报';
        if(act.textContent!==label)act.textContent=label;
      }
      if(page!=='radio')return;
      const muted=!sound.state.enabled&&sessionStorage.getItem('study.sound')==='off';
      const label=playing?'切断':muted?'静音试演':'完整接听';
      if(jump.disabled!==muted)jump.disabled=muted;
      if(muted)demo.skip=false;
      if(act.textContent!==label) act.textContent=label;
    },160);
  }
};
// A folded sheet, a receipt and the jump list can all open from the keyboard.
// Keep Tab on the current sheet, including when stamping removes its button.
let dialog, origin;
const controlsIn=panel=>[...panel.querySelectorAll('button:not(:disabled),summary,a[href]')];
function followDialog(){
  const panel=document.querySelector('.study-root [role=dialog]');
  if(panel!==dialog){
    if(panel){
      if(!dialog)origin=document.activeElement;
      const first=panel.querySelector('.cmdk-panel,.lofi-confirm-stay')||controlsIn(panel)[0];
      first?.focus({preventScroll:true});
    }else {
      const dest=origin?.isConnected&&origin!==document.body?origin:null;
      dest?.focus({preventScroll:true});
      origin=null;
    }
    dialog=panel;
  }else if(panel && document.activeElement===document.body){
    controlsIn(panel)[0]?.focus({preventScroll:true});
  }
}
new MutationObserver(followDialog).observe(document.getElementById('root'),{childList:true,subtree:true});
document.addEventListener('click',e=>{
  if(!e.detail)return;
  const btn=e.target instanceof Element&&e.target.closest('.corner-brand button,.corner-nav button,.hud-capsule,.threshold-pill');
  if(btn instanceof HTMLElement)btn.blur();
});
window.addEventListener('keydown',e=>{
  if(e.target.closest('.real-reader-root,input,textarea,select,[contenteditable]')||e.isComposing||e.altKey||e.ctrlKey||e.metaKey) return;
  if(dialog){
    if(e.key==='Tab'){
      const choices=controlsIn(dialog),index=choices.indexOf(document.activeElement);
      if(index<0 || (e.shiftKey?index===0:index===choices.length-1)){
        e.preventDefault();
        choices.at(e.shiftKey?-1:0)?.focus();
      }
    }
    return;
  }
  if(bar && e.key.toLowerCase()==='h'&&(page!=='room'||e.shiftKey)){
    e.stopImmediatePropagation();
    if(!e.repeat)bar.hidden=!bar.hidden;
  }
},true);

// Inspect the actual print: pinch at a word or roll over it, then drag the
// enlarged sheet. The raycaster still sees the same mesh under the finger.
function inspectPaper(engine){
  const canvas=engine.renderer.domElement;
  const active=()=>engine.camFlightT===1&&['pinboard','poster-reverie','host','bib'].includes(engine.station);
  const clamp=(v,r)=>Math.max(-r,Math.min(r,v));
  const touches=new Map();
  let x=0,y=0,panX=0,panY=0,pinching=false,magnified=false;
  function move(oldX,oldY,newX,newY,scale){
    const old=engine.targetZoomFactor;
    // The OLED sits left of centre and in front of the orbit target. Leave
    // room for the bezel when zooming at the middle of the display.
    const minimum=engine.station==='host' ? .61 : engine.station==='pinboard' ? .36 : engine.station==='bib' ? .39 : .45;
    const z=Math.min(1,Math.max(minimum,old*scale));
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const board=engine.station==='pinboard';
    const horizontalLimit=engine.station==='bib' ? .55 : board ? .17 : .23;
    x=clamp(x+(oldX-w/2)*old/h-(newX-w/2)*z/h, Math.min((1-z)*w/(2*h),horizontalLimit));
    y=clamp(y+(oldY-h/2)*old/h-(newY-h/2)*z/h, Math.min((1-z)/2,board?.36:.31));
    engine.targetZoomFactor=z;
    engine.wakeActivity();
  }
  demo.paperWheel=e=>{
    if(!active())return false;
    move(e.clientX,e.clientY,e.clientX,e.clientY,Math.exp(clamp(e.deltaY,120)*.002));
    return true;
  };
  const pair=()=>{
    const [a,b]=touches.values();
    return [(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2,
      Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))];
  };
  canvas.addEventListener('pointerdown',e=>{
    if(!active()||e.pointerType!=='touch')return;
    touches.set(e.pointerId,e);
    if(touches.size>=2){
      pinching=true;
      engine.isDragging=engine.isPanning=false;
    }
  },true);
  canvas.addEventListener('pointermove',e=>{
    if(!active())return;
    if(pinching){
      e.stopImmediatePropagation();
      if(touches.size!==2||!touches.has(e.pointerId))return;
      const [a,b,d]=pair();
      touches.set(e.pointerId,e);
      const [u,v,r]=pair();
      move(a,b,u,v,d/r);
    }else{
      if(touches.has(e.pointerId))touches.set(e.pointerId,e);
      if(!engine.isDragging||engine.targetZoomFactor>=1)return;
      if(Math.hypot(e.clientX-engine.dragStart.x,e.clientY-engine.dragStart.y)>3)engine.dragMoved=true;
      e.stopImmediatePropagation();
      move(engine.lastDrag.x,engine.lastDrag.y,e.clientX,e.clientY,1);
      engine.lastDrag.x=e.clientX;engine.lastDrag.y=e.clientY;
    }
  },true);
  const end=e=>{
    touches.delete(e.pointerId);
    if(!touches.size)pinching=false;
  };
  for(const event of ['pointerup','pointercancel'])window.addEventListener(event,end,true);
  demo.paperView=(eye,target,dt)=>{
    const reading=active();
    if(magnified!==(reading&&engine.zoomFactor<.95)){
      magnified=!magnified;
      document.documentElement.toggleAttribute('data-magnified',magnified);
    }
    if(!reading){
      panX=panY=x=y=0;pinching=false;touches.clear();return;
    }
    const t=1-Math.exp(-7*dt);
    panX+=(x-panX)*t;panY+=(y-panY)*t;
    const span=2*engine.camPos.distanceTo(engine.camTarget)*Math.tan(engine.camera.fov*Math.PI/360);
    for(const v of [eye,target]){
      v.y-=panY*span;
      // Right on screen is -Z at the left wall, +X at the rear wall.
      if(engine.station==='host'){
        v.x+=panX*span*.976;
        v.z+=panX*span*.218;
      }else if(engine.station==='pinboard'||engine.station==='bib')v.z-=panX*span;
      else v.x+=panX*span;
    }
  };
}

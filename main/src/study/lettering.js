import { injectCyclesDualLightmap } from '../scene/boxEnvAndShaders';

// Ink is drawn into the page UVs. All positions below use paper units.
export function journal(T,s) {
  const cv=document.createElement('canvas');
  cv.width=2800; cv.height=1840;
  const c=cv.getContext('2d');
  c.scale(2,2);
  const sheet=c.createLinearGradient(0,0,1350,920);
  sheet.addColorStop(0,'#fff6e3');sheet.addColorStop(.55,'#f3ead6');sheet.addColorStop(1,'#e7d5b9');
  c.fillStyle=sheet;c.fillRect(0,0,1400,920);
  const fold=c.createLinearGradient(624,0,776,0);
  fold.addColorStop(0,'#3e240700');fold.addColorStop(.5,'#3e240744');fold.addColorStop(1,'#3e240700');
  c.fillStyle=fold;c.fillRect(624,0,152,920);
  function page(x,meta,title,sub,paragraphs){
    const text=(str,y,font,color)=>{
      c.fillStyle=color;c.font=font;c.fillText(str,x,y,585);
    };
    text(meta,77,'600 25px "Cormorant Garamond", Pen','#783921');
    text(title,150,'54px Brush, Pen','#180f09');
    if(sub)text(sub,202,'23px Pen','#5a422b');
    c.fillStyle='#8c321f';c.fillRect(x,166,62,2);
    // Keep dates, pace, words and the following comma together. Never start a line with punctuation.
    let y=sub?259:219;
    for(const para of paragraphs){
      c.font='32px Pen';
      const chunks=para.match(/(?:[“「（《]*)(?:正前方|字母|唱片|圆标|旋钮|角球|前点|后点|旁边|他们|另一个人|第二个人|配速|八十秒|五公里|日出|画面|[A-Za-z0-9][\w:′″/.'"-]*(?: 米)?|.)(?:[，。？！、”」）》；：·]*)/gu);
      let line='';
      function put(){
        c.fillStyle='#7c552423';c.fillRect(x,y+9,584,1);
        c.fillStyle='#1b120b';c.fillText(line.trimEnd(),x,y);
        c.strokeStyle=c.fillStyle;c.lineWidth=.45;c.strokeText(line.trimEnd(),x,y);
        y+=49;line='';
      }
      for(const [index,token] of chunks.entries()){
        if(line && c.measureText(line+token).width>584){
          if(index>3&&chunks.length-index<=2){
            const carry=chunks.slice(index-3,index).join('');
            if(line.endsWith(carry)&&c.measureText(carry+chunks.slice(index).join('')).width<580){
              line=line.slice(0,-carry.length);put();line=carry;
            }else put();
          }else put();
        }
        line+=line?token:token.trimStart();
      }
      if(line)put();
      y+=15;
    }
  }
  page(56,s.folio,s.leftTitle,s.leftSub,s.leftBody);
  page(758,s.rightMeta,s.rightTitle,'',s.rightBody);
  // The cap and pen rest below the shortest margin on every spread.
  for(const [x,y,w,h,angle] of [[1047,790,337,50,.145],[1190,661,171,45,.13]]){
    c.save();c.translate(x,y);c.rotate(angle);
    c.scale(w,h);
    const shade=c.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'#30170ace');shade.addColorStop(.78,'#34170667');shade.addColorStop(1,'#41290700');
    c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore();
  }
  const tex=new T.CanvasTexture(cv);
  tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  return tex;
}

export function letter(c,address,copied,hover){
  c.canvas.width=2048;c.canvas.height=2640;c.scale(2,2);
  c.fillStyle='#f6eddc';c.fillRect(0,0,1024,1320);
  c.strokeStyle='#a88955';c.lineWidth=2;c.strokeRect(51,51,922,1218);
  for(let i=0;i<4600;i++){
    c.fillStyle=i%2?'#7846220b':'#ffffff29';c.fillRect(i*241%1021,i*331%1319,2,1);
  }
  const write=(s,y,font,color='#28211b')=>{c.font=font;c.fillStyle=color;c.fillText(s,108,y,798)};
  write('写信给我',193,'78px Brush, Pen');
  write('L J W E N',252,'600 26px "Cormorant Garamond"','#783421');
  write('你那边有没有一条路，',362,'51px Pen');
  write('跑着跑着，会想多绕一圈？',438,'51px Pen');
  for(const [key,top,caption,value] of [
    ['email',550,copied?'已复制':hover==='email'?'轻点复制邮箱':'来信请寄',address],
    ['github',782,hover==='github'?'打开 GitHub 主页':'GitHub','github.com/Luo1208']
  ]){
    const hot=hover===key||key==='email'&&copied;
    write(caption,top+46,'45px Pen',hot?'#8c2012':'#382212');
    write(value,top+127,'600 73px "Cormorant Garamond"',hot?'#8c2012':'#182d3a');
    c.fillStyle=hot?'#902111':'#8a673f77';c.fillRect(108,top+155,802,hot?3:1.6);
    if(key==='github'){
      c.strokeStyle='#182d3a';c.lineWidth=4;c.beginPath();c.moveTo(864,top+115);
      c.lineTo(898,top+81);c.lineTo(872,top+81);c.moveTo(898,top+81);c.lineTo(898,top+107);c.stroke();
    }
  }
  write('罗竣文 · 空想先生',1100,'48px Brush, Pen');
  write('前方没有高能，一切都如约而至。',1174,'36px Pen','#472b1a');
}

export function engrave(engine,T){
  const paper=engine.journalPageMat;
  const pageMaterial=new T.MeshBasicMaterial({name:paper.name,map:paper.map});
  engine.scene.traverse(obj=>{if(obj.material===paper)obj.material=pageMaterial});
  engine.journalPageMat=pageMaterial;
  paper.dispose();
  const pen=engine.scene.getObjectByName('Hero_FountainPen');
  pen.position.set(.067,.029,.068);
  pen.rotation.y=.15;
  const cap=engine.scene.getObjectByName('Hero_FountainPenCap');
  cap.position.set(.094,.0295,.039);
  // PenCap moved away from its original Cycles UV1 spot under the lamp cone; ground its lacquer to match the barrel.
  const capBody = cap?.getObjectByName('PenCap_Body');
  if (capBody?.material && engine.heroCyclesUniforms) {
    const capMat = capBody.material.clone();
    capMat.color.set('#141418');
    capMat.roughness = 0.14;
    injectCyclesDualLightmap(capMat, engine.heroCyclesUniforms, { atlasTag: 'hero', bakeGainMul: 0.34 });
    capBody.material = capMat;
  }
  const barrel = pen?.getObjectByName('Pen_CigarBarrel');
  if (barrel?.material) {
    barrel.material.color.set('#141418');
    barrel.material.roughness = 0.14;
  }
  const treated=new Set();
  function plate(name,draw){
    const material=engine.scene.getObjectByName(name).material;
    if(treated.has(material))return;
    treated.add(material);
    const im=material.map.image;
    const cv=document.createElement('canvas');
    cv.width=im.width*2;cv.height=im.height*2;
    const c=cv.getContext('2d');c.scale(2,2);c.drawImage(im,0,0);
    function line(text,x,y,font,color='#2b1d15',max=im.width-x-18){
      c.font=font;c.fillStyle=color;c.fillText(text,x,y,max);
    }
    function wipe(x,y,w,h,fromY=y){
      c.drawImage(im,x,fromY,w,2,x,y,w,h);
    }
    draw(c,line,wipe);
    const tex=new T.CanvasTexture(cv);tex.flipY=false;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
    material.map=tex;material.needsUpdate=true;
  }
  plate('PBL_ArtMesh',(c,line,wipe)=>{
    wipe(23,900,585,106,903);
    line('HALF MARATHON   /   PB',26,935,'600 22px "Cormorant Garamond"');
    line('01:21:19',24,991,'600 65px "Cormorant Garamond"');
    line('3′51″ / km',420,952,'35px Pen');
    line('BIB   A1832',433,990,'600 24px "Cormorant Garamond"');
  });
  plate('Pin_Sub120_Mesh',(c,line,wipe)=>{
    wipe(20,51,470,414,48);
    line('HALF MARATHON    /    PB',39,94,'600 30px "Cormorant Garamond"','#812e17');
    line('01:21:19',34,196,'600 104px "Cormorant Garamond"');
    line('平均配速   3′51″ / km',40,256,'37px Pen');
    c.fillStyle='#926534';c.fillRect(40,293,426,2);
    line('下一站  SUB 1:20',37,371,'53px Brush, Pen','#822e18');
    line('稳住前十公里。',40,436,'39px Pen');
  });
  plate('Pin_Quote_Mesh',(c,line,wipe)=>{
    wipe(51,214,406,209,210);
    line('三处暗记，七盏灯。',62,278,'46px Brush, Pen','#ebd8ae');
    line('听见了，就向左看。',60,353,'42px Pen','#eadab7');
    c.fillStyle='#c9a46a';c.fillRect(125,404,260,1);
  });
  plate('Pin_StarCard_Mesh',(c,line,wipe)=>{
    wipe(28,130,453,88,125);wipe(29,241,307,96,240);
    line('北京时间零点，每日一封。',40,169,'35px Pen');
    line('右边书架，最下面一层。',40,212,'33px Pen');
    line('签收后，明日再寄。',40,308,'34px Brush, Pen','#912c1b',286);
  });
  plate('Pin_Todo_Mesh',(c,line,wipe)=>{
    wipe(29,435,450,67,431);line('咬住前轮，听自己的呼吸。',31,479,'35px Pen');
  });
  plate('WT_LabelMesh',(c,line,wipe)=>{
    wipe(11,16,298,81,12);line('四号台',17,78,'54px Brush, Pen');
    line('CH 04',197,75,'600 39px "Cormorant Garamond"');
  });
  for(let i=0;i<4;i++)plate(`Hero_StackBook_${i}_Spine`,(c,line,wipe)=>{
    ['藏录','手记','造物','档案'].forEach((title,i)=>{
      const y=i*256,ink=i===3?'#2d1a10':'#ecd29f';
      wipe(192,y+44,635,168,y+39);
      line(title,226,y+174,'116px Brush, Pen',ink);
      line(['Curation','Notes','Projects','Profile'][i],503,y+166,'600 74px "Cormorant Garamond"',ink,301);
    });
  });
  plate('Taped_Reverie_Paper',(c,line,wipe)=>{
    // Clear the whole old type block, down to the last Song serifs.
    wipe(207,681,351,104,677);
    c.textAlign='center';
    line('空 想 阁',384,758,'83px Brush, Pen','#f4dfb6',345);
    wipe(95,850,578,55,847);
    line('前方没有高能，一切都如约而至。',384,891,'33px Pen','#f8e4be',554);
  });
}

// Sample corner luminance strictly when camera & lamp are settled, using non-blocking
// WebGL2 PBO readback on a tiny 64x40 downsampled FBO (0ms stall during drag/flight!).
export function meterCorners(engine){
  const W=32, H=20;
  const gl=engine.renderer.getContext();
  const isGL2=typeof WebGL2RenderingContext!=='undefined' && gl instanceof WebGL2RenderingContext;
  let fbo=null, rbo=null, pbo=null, sync=null, canBlit=false;
  const pixels=new Uint8Array(W*H*4);
  if(isGL2){
    fbo=gl.createFramebuffer();
    rbo=gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rbo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    pbo=gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, pixels.byteLength, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    canBlit=gl.getParameter(gl.SAMPLES)===0;
  }
  const fallbackCv=isGL2 ? null : document.createElement('canvas');
  if(fallbackCv){ fallbackCv.width=W; fallbackCv.height=H; }
  const fallbackCtx=fallbackCv?.getContext('2d',{willReadFrequently:true}) ?? null;
  const lum=n=>n<11?n/3294.6:((n/255+.055)/1.055)**2.4;
  let previous='', next=0, settleUntil=0, pendingKey='';

  function applySamples(rgba, flipY){
    const groups = [
      document.querySelectorAll('.corner-brand button'),
      document.querySelectorAll('.corner-nav button'),
      document.querySelectorAll('.corner-capsule-row .hud-capsule'),
      document.querySelectorAll('.cabinet-step button'),
      document.querySelectorAll('.threshold-corner-actions .threshold-pill'),
    ];
    if (!groups.some(g => g.length)) return;
    const sampleEl = (el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return null;
      const ls = [];
      for (let y = 0; y < 5; y++) {
        for (let x = 0; x < 9; x++) {
          const px = Math.max(0, Math.min(W - 1, Math.floor((r.left + (.12 + .095 * x) * r.width) * W / innerWidth)));
          const rawY = Math.max(0, Math.min(H - 1, Math.floor((r.top + (.22 + .14 * y) * r.height) * H / innerHeight)));
          const py = flipY ? (H - 1 - rawY) : rawY;
          const i = 4 * (px + W * py);
          ls.push(.2126 * lum(rgba[i]) + .7152 * lum(rgba[i + 1]) + .0722 * lum(rgba[i + 2]));
        }
      }
      ls.sort((a, b) => a - b);
      return ls;
    };
    for (const group of groups) {
      if (!group.length) continue;
      const allLs = [];
      for (const el of group) {
        const s = sampleEl(el);
        if (s) allLs.push(...s);
      }
      if (!allLs.length) continue;
      allLs.sort((a, b) => a - b);
      const med = allLs[Math.floor(allLs.length * 0.5)];
      const low = allLs[Math.floor(allLs.length * 0.14)];
      const high = allLs[Math.floor(allLs.length * 0.86)];
      const mixed = low < .14 && high > .21;
      // Keep an entire margin group coherent; on high-contrast split edges favor warm cream with stronger umber shadow.
      const dark = !mixed && med > .185;
      const ink = dark
        ? (med > .32 ? '#342316' : med > .225 ? '#201207' : '#0b0603')
        : (med < .056 ? '#d2c4ac' : med < .105 ? '#e7dac4' : '#fffbf1');
      const lit = dark ? '#000' : '#fff';
      const edge = dark
        ? 'rgba(255, 232, 188, 0.58)'
        : (mixed ? 'rgba(10, 6, 3, 0.96)' : 'rgba(13, 8, 4, 0.64)');
      for (const el of group) {
        el.style.setProperty('--ink', ink);
        el.style.setProperty('--lit', lit);
        el.style.setProperty('--edge', edge);
      }
    }
  }

  return ()=>{
    if(engine.walkieShowActive)return;
    // Complete any in-flight async PBO readback without blocking the GPU pipeline.
    if(sync && isGL2){
      const status=gl.clientWaitSync(sync, 0, 0);
      if(status===gl.ALREADY_SIGNALED || status===gl.CONDITION_SATISFIED){
        gl.deleteSync(sync);
        sync=null;
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
        previous=pendingKey;
        applySamples(pixels, true);
      }
      return;
    }

    // Never stall during active drag, pan, flight, seating, or lamp transition!
    const moving =
      engine.isDragging ||
      engine.isPanning ||
      engine.camFlightT < 1 ||
      engine.seating ||
      Math.abs(engine.orbitYaw - engine.targetOrbitYaw) +
        Math.abs(engine.orbitPitch - engine.targetOrbitPitch) +
        Math.abs(engine.zoomFactor - engine.targetZoomFactor) > 0.0025 ||
      engine.panOffset.distanceTo(engine.targetPanOffset) > 0.0025 ||
      Math.abs(engine.lampMix - engine.lampTarget) > 0.03;
    if(moving){
      settleUntil=engine.elapsed + .14;
      return;
    }
    if(engine.elapsed < settleUntil || engine.elapsed < next) return;
    next=engine.elapsed + .35;

    const key=[innerWidth,innerHeight,engine.station,document.documentElement.dataset.view,engine.glassesOn,engine.entryComplete,engine.lampMix.toFixed(1),engine.camera.fov.toFixed(1),...engine.camera.matrixWorld.elements.map(n=>n.toFixed(2)),document.querySelector('.hud-capsule[aria-pressed]')?.textContent].join();
    if(key===previous) return;

    if(canBlit){
      const dbW=gl.drawingBufferWidth, dbH=gl.drawingBufferHeight;
      if(dbW<2 || dbH<2) return;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbo);
      gl.blitFramebuffer(0, 0, dbW, dbH, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.LINEAR);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      pendingKey=key;
      return;
    }
    if(!fallbackCtx) return;
    previous=key;
    fallbackCtx.drawImage(engine.renderer.domElement, 0, 0, W, H);
    applySamples(fallbackCtx.getImageData(0, 0, W, H).data, false);
  };
}

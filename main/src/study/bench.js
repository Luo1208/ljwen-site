import { createSoftShadowTexture, injectCyclesDualLightmap } from '../scene/boxEnvAndShaders';

// Tune unbaked bench-corner props so warm 2700K shelter and deep Prussian night match Cycles GI.
function tuneCornerProp(mat, sharedUniforms, opts = {}) {
  const warmGain = opts.warmGain ?? 1.0;
  const darkDiffuse = opts.darkDiffuse ?? 0.16;
  const darkSpec = opts.darkSpec ?? 0.24;
  const warmTint = opts.warmTint ?? [1.06, 0.90, 0.72];
  const prev = mat.onBeforeCompile;
  const tag = `ljwen_corner_${warmGain.toFixed(2)}_${darkDiffuse.toFixed(2)}_${darkSpec.toFixed(2)}`;
  mat.customProgramCacheKey = () => tag;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.uniforms.uLampMix = sharedUniforms.uLampMix;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uLampMix;`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          vec3 tint = mix(vec3(0.68, 0.80, 0.98), vec3(${warmTint[0].toFixed(3)}, ${warmTint[1].toFixed(3)}, ${warmTint[2].toFixed(3)}), uLampMix);
          float dScale = mix(${darkDiffuse.toFixed(3)}, ${warmGain.toFixed(3)}, uLampMix);
          float sScale = mix(${darkSpec.toFixed(3)}, 0.92, uLampMix);
          reflectedLight.directDiffuse *= mix(${(darkDiffuse * 0.65).toFixed(3)}, ${(warmGain * 0.78).toFixed(3)}, uLampMix) * tint;
          reflectedLight.indirectDiffuse *= dScale * tint;
          reflectedLight.indirectDiffuse += material.diffuseColor * (1.0 - material.metalness) * (
            vec3(0.11, 0.072, 0.040) * uLampMix * ${warmGain.toFixed(3)} +
            vec3(0.012, 0.020, 0.036) * (1.0 - uLampMix)
          );
          reflectedLight.directSpecular *= sScale;
          reflectedLight.indirectSpecular *= sScale;
        }`,
      );
  };
}

// Test the silhouette against the actual bench at its real dimensions.
export function arrange(engine,THREE) {
  const bench = engine.scene.getObjectByName('Hero_GalleryBench_Root');
  const books = bench.children.filter(n => n.name.startsWith('Bench_Book'));
  const can = new THREE.Group();
  const enamel = new THREE.MeshStandardMaterial({color:0x4f7f70,roughness:.30,metalness:.14});
  const brass = new THREE.MeshStandardMaterial({color:0xb18852,roughness:.36,metalness:.68});
  const inside = new THREE.MeshStandardMaterial({color:0x101816,roughness:.78});
  tuneCornerProp(enamel, engine.sharedUniforms, { warmGain: 0.94, darkDiffuse: 0.14, darkSpec: 0.22 });
  tuneCornerProp(brass, engine.sharedUniforms, { warmGain: 0.96, darkDiffuse: 0.16, darkSpec: 0.24 });
  tuneCornerProp(inside, engine.sharedUniforms, { warmGain: 0.72, darkDiffuse: 0.12, darkSpec: 0.14 });
  function mesh(geometry, material) {
    const node = new THREE.Mesh(geometry,material);
    can.add(node);
    return node;
  }
  function lathe(profile,material) {
    return mesh(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),48),material);
  }
  lathe([[0,.001],[.057,.001],[.061,.005],[.062,.012],[.067,.095],[.066,.108],
    [.059,.117],[.033,.123],[.032,.13],[.029,.13],[.029,.122]],enamel);
  lathe([[.061,.005],[.062,.006],[.062,.009],[.061,.01]],brass);
  lathe([[.032,.126],[.033,.13],[.032,.132],[.029,.132],[.029,.129]],brass);
  lathe([[.031,.129],[.030,.109],[0,.109]],inside);
  const curve = points => new THREE.CatmullRomCurve3(points.map(([z,y])=>new THREE.Vector3(0,y,z)));
  const grip = curve([[.05,.111],[.106,.12],[.12,.092],[.108,.052],[.062,.022]]);
  mesh(new THREE.TubeGeometry(grip,32,.0058,12,false),brass);
  const neck = curve([[-.045,.025],[-.086,.048],[-.124,.099],[-.16,.14],[-.19,.15]]);
  const spout = new THREE.TubeGeometry(neck,36,.011,16,false);
  const pos = spout.attributes.position;
  const tip = new THREE.Vector3();
  for (let i=0;i<=36;i++) {
    const mid = neck.getPointAt(i/36);
    for (let j=0;j<17;j++) {
      const k=i*17+j;
      tip.fromBufferAttribute(pos,k).sub(mid).multiplyScalar(1.36-.82*i/36).add(mid);
      pos.setXYZ(k,tip.x,tip.y,tip.z);
    }
  }
  spout.computeVertexNormals();
  mesh(spout,brass);
  const mouth=mesh(new THREE.CircleGeometry(.0055,16),inside);
  mouth.position.copy(neck.getPoint(1));
  mouth.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),neck.getTangent(1));
  const saucer=lathe([[0,0],[.079,.001],[.086,.008],[.087,.01],[.083,.01],[.077,.003],[0,.003]],brass);
  bench.add(saucer);
  saucer.position.set(.008,.389,-.108);
  can.position.set(.008,.392,-.108);
  can.rotation.y=-.14;
  bench.add(can);

  // Soft contact shadows grounding the saucer on the walnut bench, the can inside the saucer, and the throw edge.
  const shadowTex = createSoftShadowTexture();
  const saucerShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(.215, .215),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: .72, depthWrite: false }),
  );
  saucerShadow.rotation.x = -Math.PI / 2;
  saucerShadow.position.set(.008, .3888, -.108);
  bench.add(saucerShadow);

  const canShadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: .66, depthWrite: false });
  const canShadow = new THREE.Mesh(new THREE.PlaneGeometry(.142, .142), canShadowMat);
  canShadow.rotation.x = -Math.PI / 2;
  canShadow.position.set(.008, .3922, -.108);
  bench.add(canShadow);

  const throwEdgeCanvas = document.createElement('canvas');
  throwEdgeCanvas.width = 64; throwEdgeCanvas.height = 64;
  const tec = throwEdgeCanvas.getContext('2d');
  const teg = tec.createLinearGradient(0, 0, 0, 64);
  teg.addColorStop(0, 'rgba(8,4,2,0)');
  teg.addColorStop(0.45, 'rgba(8,4,2,0.52)');
  teg.addColorStop(1, 'rgba(8,4,2,0)');
  tec.fillStyle = teg; tec.fillRect(0, 0, 64, 64);
  const throwEdgeTex = new THREE.CanvasTexture(throwEdgeCanvas);
  const throwShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(.31, .036),
    new THREE.MeshBasicMaterial({ map: throwEdgeTex, transparent: true, opacity: .65, depthWrite: false }),
  );
  throwShadow.rotation.x = -Math.PI / 2;
  throwShadow.position.set(.002, .3887, .020);
  bench.add(throwShadow);

  for(const book of books) book.visible=false;
  const seat=bench.getObjectByName('Bench_SeatTop'),throwMat=bench.getObjectByName('Bench_OatmealThrow');
  const soil=engine.scene.getObjectByName('Ficus_Soil');
  const leaves=engine.scene.getObjectByName('StaticRoom_Mat_FicusLeafBotanical');
  // Use a fresh seat material (old lightmap contains two dark book silhouettes), tuned to room warm/cold light.
  seat.material=new THREE.MeshStandardMaterial({map:seat.material.map,roughness:.58,metalness:.03});
  tuneCornerProp(seat.material, engine.sharedUniforms, { warmGain: 1.08, darkDiffuse: 0.16, darkSpec: 0.22, warmTint: [1.08, 0.92, 0.74] });
  function grain(colors,threads){
    const cv=document.createElement('canvas');cv.width=cv.height=512;
    const c=cv.getContext('2d');
    c.fillStyle=colors[0];c.fillRect(0,0,512,512);
    let seed=7;
    const rand=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<27000;i++){
      c.fillStyle=colors[Math.floor(rand()*colors.length)];
      c.fillRect(512*rand(),512*rand(),threads?1:rand()*6,threads?rand()*15:rand()*4);
    }
    if(threads)for(let x=0;x<512;x+=4){c.fillStyle='#49371c32';c.fillRect(0,x,512,1);c.fillRect(x,0,1,512)}
    const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
    return tex;
  }
  const weave=grain(['#d7c7af','#fff1db','#b8a890','#d2bb99'],true);
  throwMat.material=new THREE.MeshStandardMaterial({map:weave,bumpMap:weave,bumpScale:.0005,roughness:.96,side:THREE.DoubleSide});
  if (throwMat.geometry?.attributes?.uv1 && engine.roomCyclesUniforms) {
    injectCyclesDualLightmap(throwMat.material, engine.roomCyclesUniforms, { atlasTag: 'room' });
  } else {
    tuneCornerProp(throwMat.material, engine.sharedUniforms, { warmGain: 0.88, darkDiffuse: 0.14, darkSpec: 0.12 });
  }

  // Gently domed soil mound with soft rim darkening tucked cleanly into the terracotta pot (zero floating gap!).
  const earth=grain(['#523928','#644632','#261c14','#846348','#a48362'],false);
  {
    const ec = earth.image.getContext('2d');
    const rimGrad = ec.createRadialGradient(256, 256, 150, 256, 256, 256);
    rimGrad.addColorStop(0, 'rgba(12,8,5,0)');
    rimGrad.addColorStop(0.80, 'rgba(12,8,5,0.22)');
    rimGrad.addColorStop(1, 'rgba(10,6,4,0.68)');
    ec.fillStyle = rimGrad;
    ec.fillRect(0, 0, 512, 512);
    earth.needsUpdate = true;
  }
  const soilGeo = new THREE.CircleGeometry(.131, 56);
  soilGeo.rotateX(-Math.PI / 2);
  const sPos = soilGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const sx = sPos.getX(i), sz = sPos.getZ(i);
    const r = Math.hypot(sx, sz) / .131;
    const crown = .009 * Math.max(0, 1 - r * r) - .005 * Math.pow(Math.max(0, r - .76) / .24, 2);
    sPos.setY(i, crown);
  }
  soilGeo.computeVertexNormals();
  const soilMat = new THREE.MeshStandardMaterial({map:earth,bumpMap:earth,bumpScale:.0018,roughness:.98});
  tuneCornerProp(soilMat, engine.sharedUniforms, { warmGain: 0.82, darkDiffuse: 0.12, darkSpec: 0.10 });
  const top=new THREE.Mesh(soilGeo, soilMat);
  soil.visible = false;
  soil.parent.add(top);top.position.copy(soil.position);top.position.y+=.0235;
  const center=bench.worldToLocal(top.localToWorld(new THREE.Vector3()));
  const surface=center.y + .0085;
  const streamMat = new THREE.MeshBasicMaterial({color:0xe4f4ff,transparent:true,opacity:.49,depthWrite:false});
  const stream=new THREE.Mesh(new THREE.CylinderGeometry(.0022,.0012,1,9,28,true),streamMat);
  stream.visible=false;stream.frustumCulled=false;bench.add(stream);
  const verts=stream.geometry.attributes.position,base=verts.array.slice();
  const wetSpot=new THREE.Mesh(new THREE.CircleGeometry(.054,44),new THREE.MeshBasicMaterial({color:0x1d120b,opacity:0,transparent:true,depthWrite:false}));
  wetSpot.rotation.x=-Math.PI/2;wetSpot.visible=false;bench.add(wetSpot);
  const ripple=new THREE.Mesh(new THREE.RingGeometry(.018,.019,36),streamMat.clone());
  ripple.rotation.x=-Math.PI/2;ripple.visible=false;bench.add(ripple);
  let pour=-1,wet=0,called=false;
  const startPos=can.position.clone(),tipLocal=mouth.position.clone(),exit=new THREE.Vector3();
  // Follow the spout for the first few millimetres, then accelerate under gravity.
  // Freeze the launch point while the last drops fall and the can rights itself.
  function drawPour(){
    if(pour<=1.84)exit.copy(tipLocal).applyQuaternion(can.quaternion).add(can.position);
    const head=Math.min(1,(pour-.91)/.15),tail=Math.max(0,(pour-1.84)/.16);
    const reach=Math.min(.023,Math.max(0,exit.z-center.z-.012));
    for(let i=0;i<verts.count;i++){
      const f=tail+(head-tail)*(.5-base[i*3+1]);
      const r=1+.13*Math.sin(f*24-pour*42)+.06*Math.sin(f*45-pour*29);
      verts.setXYZ(i,exit.x+base[3*i]*r+.0007*f*Math.sin(f*15-pour*32),
        exit.y-(exit.y-surface)*f*(.14+.86*f),exit.z-reach*f+base[3*i+2]*r);
    }
    verts.needsUpdate=true;
    ripple.position.set(exit.x,surface+.0015,exit.z-reach);
    wetSpot.position.set(exit.x,surface+.00065,exit.z-reach);
  }
  window.demo.water=()=>{
    if(engine.station!=='bench'){engine.focusStation('bench');return}
    if(pour<0&&engine.camFlightT===1){pour=0;called=false;engine.wakeActivity()}
  };
  engine.interactives.push({id:'garden',kind:'water',label:'给绿植浇水',object:can,onClick:window.demo.water});
  const ease=THREE.MathUtils.smoothstep;
  const warm=new THREE.Color(0xf4cf9d),cold=new THREE.Color(0x738bab);
  const originalLetter=engine.folioSheetMat;
  const letterPaper=new THREE.MeshBasicMaterial({map:originalLetter.map});
  engine.scene.getObjectByName('Folio_TopSheet').material=engine.folioSheetMat=letterPaper;
  originalLetter.dispose();
  const litLetter=new THREE.Color(0xe4be90);
  let close=0;
  const rest=leaves?.rotation.z;
  // Touch the paper itself. Nothing floats over the board or counts the clues.
  let touched=null;
  window.demo.touchPaper=id=>{
    if(touched)touched.mat.color.copy(touched.ink);
    const paper=engine.interactives.find(item=>item.id===id).object;
    const mat=(paper.material?paper:paper.getObjectByName(paper.name+'_Mesh'))?.material;
    touched=mat?.color?{mat,ink:mat.color.clone(),age:0}:null;
  };
  window.demo.frame=dt=>{
    if(touched){
      touched.age+=dt;
      const {mat,ink,age}=touched;
      const lift=engine.reducedMotion?Number(age<.23):ease(age,0,.09)*(1-ease(age,.09,.57));
      mat.color.copy(ink).multiplyScalar(1+.48*lift);
      if(!lift&&age>.1)touched=null;
    }
    if(window.demo.cipherDue){
      if(engine.station!=='pinboard'||engine.walkieShowActive){window.demo.cipherDue=0;engine.pinCipherTriggered=false}
      else if(performance.now()>=window.demo.cipherDue){
        window.demo.cipherDue=0;engine.focusStation('cipher');window.demo.waitForWall=true;
      }
    }
    if(window.demo.waitForWall){
      if(engine.station!=='cipher'){window.demo.waitForWall=false;engine.pinCipherTriggered=false}
      else if(engine.camFlightT===1){
        window.demo.waitForWall=false;
        engine.alphabetWall.triggerSpell('DREAMER',true);
      }
    }
    close=THREE.MathUtils.damp(close,Number(engine.station==='journal'||engine.station==='folio'),7,dt);
    // Keep moonlit closeup calm & readable without turning desk paper into a glowing white tablet!
    const nightLight = .24 + .26 * close;
    const warmLight = .94 + .06 * close;
    const light = THREE.MathUtils.lerp(nightLight, warmLight, engine.lampMix);
    engine.journalPageMat.color.copy(cold).lerp(warm,engine.lampMix).multiplyScalar(light);
    letterPaper.color.copy(cold).lerp(litLetter,engine.lampMix).multiplyScalar(light);
    streamMat.opacity = THREE.MathUtils.lerp(.22, .49, engine.lampMix);
    if(pour<0){
      canShadowMat.opacity = .66;
      canShadow.scale.setScalar(1);
      return;
    }
    pour+=dt;
    const raised=ease(pour,0,.65)*(1-ease(pour,2.03,2.74));
    const tilt=ease(pour,.49,.95)*(1-ease(pour,1.81,2.21));
    can.position.copy(startPos);
    if(!engine.reducedMotion){
      can.position.x+=.026*raised;can.position.y+=.163*raised;can.position.z-=.118*raised;
      can.rotation.x=-.99*tilt;
      canShadowMat.opacity = .66 * Math.max(0, 1 - raised * 1.15);
      canShadow.scale.setScalar(1 + raised * .28);
      stream.visible=pour>.91&&pour<2;
      ripple.visible=pour>1.06&&pour<2.05;
      if(stream.visible)drawPour();
      if(ripple.visible){
        const r=(pour-1.06)*3%1;
        ripple.scale.setScalar(.12+r);ripple.material.opacity=THREE.MathUtils.lerp(.18,.42,engine.lampMix)*(1-r);
      }
      if(leaves)leaves.rotation.z=rest+.008*Math.sin((pour-1.06)*12)*ease(pour,1.06,1.34)*(1-ease(pour,1.45,2.7));
    }
    if(pour>1.06&&!called){called=true;window.demo.effect('water')}
    if(pour>1.06&&pour<2){
      wet=Math.min(1,wet+dt*1.6);
      wetSpot.visible=!engine.reducedMotion;wetSpot.scale.setScalar(.14+wet*.86);
      wetSpot.material.opacity=.42*wet;
      top.material.color.setScalar(1-wet*.48);top.material.roughness=.98-.55*wet;
    }
    if(pour>=2.75)pour=-1;
  };
  const paper = engine.scene.getObjectByName('Pin_Receipt_Mesh');
  const canvas = document.createElement('canvas');
  canvas.width=384; canvas.height=640;
  const ink=canvas.getContext('2d');
  const map=new THREE.CanvasTexture(canvas);
  map.flipY=false;
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  paper.material.map=map;
  let latest;
  window.demo.updateReceipt=time=>{
    if(time===latest)return;
    latest=time;
    ink.fillStyle='#eae0cb'; ink.fillRect(0,0,384,640);
    ink.strokeStyle='#a99169'; ink.lineWidth=2;
    ink.strokeRect(17,17,350,606);
    ink.fillStyle='#423930'; ink.font='24px "JetBrains Mono"';
    ink.fillText('TRC-214  /  RADIO',36,98);
    ink.fillRect(36,120,309,2);
    ink.fillStyle='#952f1c'; ink.font='67px Brush, Pen';
    ink.fillText('四号台',33,204);
    ink.fillStyle='#38251e'; ink.font='45px Pen, serif';
    ink.fillText('关灯后，',36,298);
    ink.fillText('别接四号台。',36,363);
    const phraseW = ink.measureText('别接四号台').width;
    const cx = 36 + phraseW * 0.5, rx = phraseW * 0.5 + 16;
    ink.strokeStyle='#a4321a'; ink.lineWidth=3.6;
    for(let i=0;i<3;i++){
      ink.beginPath(); ink.ellipse(cx + (i-1)*2,349 + (i-1)*1.5,rx+i*3,35+i*2.5,-.035+i*.038,0,Math.PI*2); ink.stroke();
    }
    ink.fillStyle='#842014'; ink.font='26px "JetBrains Mono"';
    ink.fillText('KEEP LAMP ON',38,478);
    ink.fillRect(36,506,309,2);
    ink.fillStyle='#463427'; ink.font='26px Pen, serif';
    ink.fillText('北京时间',36,572);
    ink.font='32px "JetBrains Mono"'; ink.fillText(time,154,573);
    ink.fillText('[I]',279,573);
    map.needsUpdate=true;
    engine.wakeActivity();
  };
}

import * as T from 'three';
import type { HygienicTextureLoader } from './texturePipeline';

// Chronological, independent of the shoe worn at each race. The hole
// coordinates are measured on a 600 x 394 rectification of each photograph.
const races = [
  { image:'yangzhou24', holes:[23,19,587,21] },
  { image:'taizhou24', holes:[19,24,579,15] },
  { image:'yangzhou26', holes:[20,18,580,19] },
];

export function loadBibs(loader: HygienicTextureLoader) {
  return Promise.all(races.map(({image}) => loader.load(`/textures/bibs/${image}.webp`,
    {srgb:true, wrap:T.ClampToEdgeWrapping})));
}

export function runningCabinet(scene:T.Scene, photos:T.Texture[], shadow:T.Texture) {
  let activePhotos: T.Texture[] = [...photos];
  const root=scene.getObjectByName('Hero_ShoeCabinet_Root')!;
  // Keep only the original shell and feet. The long doors, boxes,
  // interior walls, shelf sections and their baked shadows leave together.
  for(const o of root.children) {
    if(/^ShoeCab_(Dr|Pull|Glass|LED|LowerBox|Part|MidShelf|Plinth)/.test(o.name)) o.visible=false;
  }
  for(const name of ['Adios9','Pro4Hakone','Sen11Mint']){
    scene.getObjectByName('Pair_'+name)!.position.y-=.207;
  }
  const bays=[-444,0,444];
  const mats:{m:T.MeshBasicMaterial;base:T.Color}[]=[];
  function surface(color:number,map?:T.Texture,metal=false){
    const m=new T.MeshBasicMaterial({color,map:map||null});
    const base=m.color.clone();
    mats.push({m,base});
    if(metal){
      m.onBeforeCompile=s=>{
        s.vertexShader='varying vec3 nEye;\n'+s.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n nEye=normalize(normalMatrix*normal);');
        s.fragmentShader='varying vec3 nEye;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
          float glint=pow(max(0.,dot(normalize(nEye),normalize(vec3(-.3,.6,.8)))),12.);
          outgoingLight*=.72+2.6*glint;
          #include <opaque_fragment>`);
      };
    }
    return m;
  }
  function textile(wood=false,side=false){
    const canvas=document.createElement('canvas');
    canvas.width=768;canvas.height=256;
    const c=canvas.getContext('2d')!;
    const pixels=c.createImageData(canvas.width,canvas.height);
    for(let y=0,i=0;y<canvas.height;y++){
      const streak=Math.random()*12;
      for(let x=0;x<canvas.width;x++,i+=4){
        const u=x/canvas.width,v=y/canvas.height;
        const grain=y+.013*x+5*Math.sin(.007*x+y*.04)+8*Math.sin(.002*x+y*.01);
        const light=wood?126+12*Math.sin(grain*.32)+9*Math.sin(.92*grain)+streak+Math.random()*19:
          (140+Math.random()*42+9*(x%2+y%2))*(1-.5*Math.exp(-v*10)-.35*Math.exp((v-1)*14))*
          (1-.45*Math.exp(-Math.min(u,1-u)*38));
        // Fresh interior shading: the exported side boards still carry a
        // horizontal shadow from the old shelf, even after removing it.
        const l=side?light*(.44+.9*Math.sin(u*Math.PI*.83))*(.38+.71*Math.sin((v+.04)*Math.PI*.97)):light;
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=l;
        pixels.data[i+3]=255;
      }
    }
    c.putImageData(pixels,0,0);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    return map;
  }
  const grain=textile(true),linen=textile();
  const walnut=surface(0x803918,grain),edge=surface(0xc06a35,grain);
  const sideWood=surface(0xad5125,textile(true,true)),darkWood=surface(0x582a17,grain);
  const brass=surface(0xdaa459,undefined,true);
  const moss=surface(0x43534b,linen);
  const black=surface(0x170f0a),pad=surface(0xc9ab88,linen);
  const prints=races.map((_,i)=>surface(0xf2d9b9,photos[i]));
  const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(1,1,40,20);
  const pos=plane.getAttribute('position'),colors:number[]=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i);
    const wave=Math.sin(38*x+y*3)*.8+Math.sin(13*x-2*y)*1.2;
    pos.setZ(i,(.5-y)*(2+wave+3*Math.pow(Math.abs(2*x),6)));
    const light=.91+.08*Math.cos(38*x+3*y)*(.5-y)-.22*Math.exp(11*(y-.5));
    colors.push(light,light,light);
  }
  plane.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  for(const mat of prints)mat.vertexColors=true;
  const shade=surface(0x000000,shadow);
  shade.transparent=true;shade.opacity=.88;shade.depthWrite=false;
  const shadowPlane=new T.PlaneGeometry();
  const pin=new T.SphereGeometry(1,20,12);
  function shape(parent:T.Object3D,geo:T.BufferGeometry,mat:T.Material,
                 x:number,y:number,z:number,w:number,h:number,d:number){
    const o=new T.Mesh(geo,mat);
    o.scale.set(w,h,d);o.position.set(x,y,z);
    if(geo!==plane)o.raycast=()=>{};
    parent.add(o);
    return o;
  }
  const box=(p:T.Group,m:T.Material,...args:[number,number,number,number,number,number])=>shape(p,cube,m,...args);
  // Millimetres, facing the viewer. X runs left to right; +Z faces the desk.
  function carcass(){
    const g=new T.Group();
    root.add(g);
    g.rotation.y=Math.PI/2;
    g.scale.setScalar(.001);
    for(const sign of [-1,1]){
      box(g,darkWood,sign*666,474,0,26,572,430);
      box(g,walnut,sign*666,474,216,26,572,3);
      box(g,sideWood,sign*652,474,7,2,572,414);
    }
    box(g,walnut,0,744,209,1306,32,18);
    box(g,black,0,728,193,1306,5,15);
    box(g,edge,0,730,219,1306,2,2);
    box(g,walnut,0,180,222,1358,22,8);
    box(g,edge,0,190,226,1358,2,1);
    return g;
  }
  function shelf(g:T.Group,y:number){
    box(g,walnut,0,y-24,5,1306,24,410);
    box(g,edge,0,y-14,211,1306,3,3);
    box(g,brass,0,y-29,211,1306,2,2);
    for(const x of bays){
      box(g,pad,x,y-6,10,380,12,326);
      shape(g,shadowPlane,shade,x+15,y+.25,68,369,148,1).rotation.x=-Math.PI/2;
    }
  }
  // One full-height cavity. The rail spans the sidewalls independently
  // of the rear lining; nothing crosses the sightline to the rear shoes.
  const g=carcass();
  const rod=new T.CylinderGeometry(1,1,1,24);
  function gallery(){
    shelf(g,258);
    box(g,walnut,0,205,5,1306,36,410);
    box(g,moss,0,505,-190,1306,510,18);
    shape(g,rod,brass,0,672,24,3.6,1306,3.6).rotation.z=Math.PI/2;
    for(const x of [-649,649]){
      shape(g,rod,brass,x,672,24,13,9,13).rotation.z=Math.PI/2;
      shape(g,rod,brass,x*.984,672,24,7,16,7).rotation.z=Math.PI/2;
    }
    return [-404,0,404].map((x,i)=>{
      const {holes}=races[i];
      const card=shape(g,plane,prints[i],x,555,24,284,284*394/600,1);
      card.name='Bib_'+i;
      shape(g,shadowPlane,shade,x-15,445,-180,488,304,1);
      for(const j of [0,2]){
        const hook=x+284*(holes[j]/600-.5);
        const bottom=555+284*(197-holes[j+1])/600;
        shape(g,pin,brass,hook,bottom,25,5,5,3);
        box(g,brass,hook,(672+bottom)/2,26,2.5,672-bottom,3);
        shape(g,rod,brass,hook,672,24,5.6,7,5.6).rotation.z=Math.PI/2;
      }
      return card;
    });
  }
  const cards=gallery();
  return {
    cards,
    setPhotos(next:T.Texture[]){
      activePhotos=next;
      next.forEach((tex,i)=>{
        const mat=prints[i];
        if(!mat)return;
        mat.map=tex;
        mat.needsUpdate=true;
      });
    },
    light(lamp:number,fill:number){
      const strength=.017+.91*lamp+.34*fill;
      for(const {m,base} of mats)m.color.copy(base).multiplyScalar(strength);
    },
    dispose(){
      for(const geo of [cube,plane,pin,rod,shadowPlane])geo.dispose();
      for(const {m} of mats)m.dispose();
      for(const tex of [grain,linen,sideWood.map,...activePhotos])tex?.dispose();
    },
  };
}

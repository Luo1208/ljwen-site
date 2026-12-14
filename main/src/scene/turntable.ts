import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Walnut chassis, brass trim and a curved pickup arm.
export function fitTurntable(root: T.Object3D, shade: T.Texture) {
  const spin = root.getObjectByName('TT_SpinPivot')!;
  const label = root.getObjectByName('TT_LabelArt')!;
  const arm = root.getObjectByName('TT_ArmPivot')!;
  const knob = root.getObjectByName('TT_Knob')!;
  // Keep the baked wood, feet, label UVs and raycast pivots. Removed parts
  // must also leave the picking tree (invisible meshes still intercept rays).
  for (const name of ['TT_ArmBase','TT_TopTrim','TT_Strobe']) root.getObjectByName(name)?.removeFromParent();
  // The centre pin sits above the paper; clicking either should change sides.
  const centre = new T.Group();
  spin.clear().add(centre);
  centre.add(label);
  arm.clear();
  knob.clear();
  arm.position.y = .074;
  arm.rotation.order = 'YXZ';
  label.rotation.y = -.18;

  const finish = (color: string, metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({color, metalness, roughness});
  const metal = finish('#dbb277', .84, .29);
  const steel = finish('#c1cbd2', .86, .21);
  const ink = finish('#141921', .45, .32);
  const deck = finish('#273039', .36, .48);
  const rubber = finish('#080a0e', .05, .73);
  const enamel = finish('#a93321', .18, .27);
  const led = new T.MeshBasicMaterial({color: '#70361a'});
  // Dimensions in millimetres relative to each mechanical part. Batch the
  // machining details by material so teeth / graduation marks cost one draw.
  const batches = new Map<T.Object3D, Map<T.Material,T.BufferGeometry[]>>();
  function add(parent: T.Object3D, mat: T.Material, g: T.BufferGeometry, x: number, y: number, z: number) {
    if (!batches.has(parent)) batches.set(parent, new Map());
    const group = batches.get(parent)!;
    if (!group.has(mat)) group.set(mat, []);
    g.translate(x,y,z).scale(.001,.001,.001);
    group.get(mat)!.push(g.index ? g.toNonIndexed() : g);
  }
  const cyl = (r: number, h: number, n = 48) => new T.CylinderGeometry(r,r,h,n);
  const box = (w: number, h: number, d: number, bevel: number) => new RoundedBoxGeometry(w,h,d,2,bevel);
  const tube = (points: number[][], r: number) => new T.TubeGeometry(
    new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))), 28, r, 12, false);
  add(root, rubber, box(261,1.7,211,.8), 0,43.7,0);
  add(root, metal, box(260,1.1,210,.5), 0,44.7,0);
  add(root, deck, box(258,2,208,.85), 0,45.6,0);
  for (const x of [-124,124]) for (const z of [-98,98]) {
    add(root, metal, cyl(1.65,.55,16), x,46.8,z);
    add(root, ink, new T.BoxGeometry(2.5,.2,.32).rotateY(.65), x,47.1,z);
  }
  // The drum edge is machined in steps; the black mat extends just beyond the record.
  for (const [r,h,y,mat] of [
    [95,1.5,-3.65,rubber],[94,1.4,-2.2,metal],[93,4,.35,ink],
    [93.6,.6,2.5,metal],[93,1.5,3.5,metal],[91,2.7,5.6,rubber],
    [89,1.65,7.75,ink],[31.55,.7,8.92,rubber],[4,1.05,9.82,ink],
    [3.65,.55,10.53,metal],[1.8,6.8,14,steel],[1.47,.45,17.51,metal],
  ] as const) add(r<=31.55?centre:spin, mat, cyl(r,h,r>30?160:32), 0,y,0);
  // A stationary lamp makes a fan of reflected light across concentric cuts.
  // Integrate fine grooves out as they get smaller than a pixel.
  const lacquer = new T.ShaderMaterial({
    uniforms: {lamp: {value:1}},
    vertexShader: `
      varying vec2 radial;
      varying vec3 world;
      void main(){
        vec4 p = modelMatrix * vec4(position,1.);
        world = p.xyz;
        radial = (mat3(modelMatrix) * vec3(position.x,0.,position.z)).xz / .089;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 radial;
      varying vec3 world;
      uniform float lamp;
      void main(){
        float r = length(radial);
        vec2 view = normalize(cameraPosition.xz - world.xz);
        vec2 normal = radial / r;
        float beam = dot(normal, normalize(vec2(.94,.32) + view * .36));
        float warm = pow(max(beam,0.),15.) + .42*pow(max(beam,0.),110.);
        float cool = pow(max(-beam,0.),23.) + .64*pow(max(-beam,0.),150.);
        float cut = r*104.;
        float grooves = sin(6.283185*cut)*(1.-smoothstep(.18,.64,fwidth(cut)));
        float tracks = smoothstep(.395,.42,r)*(1.-smoothstep(.963,.976,r));
        float gap = min(abs(r-.614),abs(r-.805));
        tracks *= .25 + .75*smoothstep(.005,.013,gap);
        float etch = .68 + tracks*(.32 + .24*grooves + .09*sin(174.*r) + .05*sin(384.*r));
        vec3 light = vec3(.008,.011,.017) + vec3(.17,.119,.074)*warm*lamp
                   + vec3(.058,.091,.138)*cool*(.48+.52*lamp);
        light += vec3(.027,.023,.021)*pow(abs(dot(normal,vec2(-.34,.94))),17.)*lamp;
        gl_FragColor = vec4(light*etch*(.27+.73*lamp),1.);
      }`,
  });
  add(spin,lacquer,new T.RingGeometry(31.4,88.98,160).rotateX(-Math.PI/2),0,8.68,0);

  // Gimbal, adjustable rear weight, arm rest and finger lift.
  add(root,ink,cyl(18,8),94,51,-63);
  add(root,metal,cyl(18.3,1.3),94,55,-63);
  add(root,metal,cyl(12,9),94,60,-63);
  add(arm,ink,cyl(10,18),0,0,0);
  add(arm,metal,cyl(10.1,1.2),0,9.2,0);
  add(arm,ink,cyl(8.6,1),0,10,0);
  add(arm,steel,cyl(3.8,24).rotateZ(Math.PI/2),0,0,0);
  add(arm,metal,cyl(2.5,34).rotateX(Math.PI/2),0,0,-17);
  for (const z of [-19,-23,-27,-31]) {
    add(arm,ink,cyl(10,3.7).rotateX(Math.PI/2),0,0,z);
    add(arm,metal,cyl(9.8,.6).rotateX(Math.PI/2),0,0,z-2);
  }
  const shaft = [[0,0,0],[0,0,37],[-4,0,62],[-17,0,89],[-21,0,105],[-21,0,121]];
  add(arm,steel,tube(shaft,2.25),0,0,0);
  const restX = 85;
  add(root,ink,cyl(4,22),restX,57.5,10);
  add(root,metal,box(11,3.5,5,1),restX,70,10);
  add(arm,ink,box(12,5,23,1).rotateY(-.32),-23,0,126);
  add(arm,metal,box(10,.7,19,.34).rotateY(-.32),-23,2.6,126);
  for(const x of [-26,-21]) add(arm,ink,cyl(1,.65,12),x,3,128);
  add(arm,steel,tube([[-19,0,126],[-14,0,130],[-9,5,132],[-3,6,132]],.85),0,0,0);
  add(arm,enamel,box(8,6,11,.7).rotateY(-.32),-25,-5.5,132);
  add(arm,ink,box(6,2,8,.5),-25,-9.4,132);
  add(arm,steel,tube([[-25,-10,130],[-25,-12,134],[-25,-14.32,134]],.38),0,0,0);

  const x = knob.position.x*1000;
  add(root, rubber,cyl(14,1.9),x,47.5,82);
  add(knob,metal,cyl(11,10),0,2.3,0);
  add(knob,ink,cyl(9.7,1),0,7.6,0);
  add(knob,metal,box(1,.4,5,.18),0,8.2,-6);
  for(let i=0;i<48;i++) {
    const a=i*Math.PI/24;
    add(knob,ink,cyl(.33,7,5),10.9*Math.cos(a),2,10.9*Math.sin(a));
  }
  add(root,metal,cyl(3.3,2),x+20,47.6,87);
  add(root,led,cyl(2.3,.85),x+20,48.9,87);
  const contact = new T.MeshBasicMaterial({map:shade, transparent:true,depthWrite:false,opacity:.85});
  for(const [cx,cz,w,d] of [[98,-60,61,54],[restX+5,10,24,16],[x+4,82,41,36]]) {
    add(root,contact,new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),cx,46.65,cz);
  }
  // Project the cartridge's shadow onto the record or the exposed chassis.
  const headShade = new T.Mesh(new T.PlaneGeometry(.027,.038),contact.clone());
  headShade.rotation.x = -Math.PI/2;
  headShade.raycast = () => {};
  root.add(headShade);
  const tip = new T.Vector3();
  // Recessed maker's plate on the front edge, readable even while the disc spins.
  const cv=document.createElement('canvas');
  cv.width=768;cv.height=142;
  const c=cv.getContext('2d')!;
  c.fillStyle='#17191c';c.fillRect(0,0,768,142);
  c.fillStyle='#efd9a4';
  c.font='600 82px "Cormorant Garamond", Georgia, serif';
  c.fillText('R E V E R I E',42,96);
  c.font='50px "JetBrains Mono", monospace';
  c.fillText('33⅓',596,90);
  const plate = new T.CanvasTexture(cv);
  plate.colorSpace=T.SRGBColorSpace;
  plate.anisotropy=8;
  add(root,metal,box(64,13,1.2,.55),86,27,113.3);
  add(root,new T.MeshStandardMaterial({map:plate,roughness:.54}),new T.PlaneGeometry(62,11.4),86,27,113.96);
  const parts:T.Mesh<T.BufferGeometry,T.Material>[]=[];
  for(const [parent,group] of batches) for(const [mat, geos] of group) {
    const part = new T.Mesh(mergeGeometries(geos),mat);
    if (mat === contact) part.raycast = () => {};
    parent.add(part);
    parts.push(part);
  }
  batches.clear();
  return {
    centre,
    update(lamp:number,playing:boolean) {
      tip.set(-.025,-.01432,.134).applyQuaternion(arm.quaternion).add(arm.position);
      const radius = Math.hypot(tip.x-spin.position.x,tip.z-spin.position.z);
      const overRecord = radius<.089;
      headShade.position.set(tip.x+.002, overRecord ? .05978 : .0467, tip.z-.005);
      headShade.material.opacity = (.87 - .48*T.MathUtils.smoothstep(tip.y,.060,.068))
        * T.MathUtils.smoothstep(Math.abs(radius-.089),0,.009);
      lacquer.uniforms.lamp.value=lamp;
      led.color.setHex(playing ? 0xffb744 : 0x763723);
    },
    dispose(){
      plate.dispose();
      headShade.geometry.dispose();
      headShade.material.dispose();
      const materials=new Set(parts.map(m=>m.material));
      for(const mat of materials) mat.dispose();
      for(const part of parts) part.geometry.dispose();
    },
  };
}

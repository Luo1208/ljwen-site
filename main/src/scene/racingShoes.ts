// Study prototype. The last is in millimetres: x runs from heel to toe,
// y starts on the shelf. Both shoes share a pattern, not a single silhouette
// stretched to fit three different stack heights.
import * as T from 'three';

const patterns = {
  Adios9: {
    stack: 26, drop: 7, rocker: 14, bevel: 5, arch: 4, flare: 1, collar: 50,
    mesh: '#e7e7e4', tape: '#171820', overlay: '#aaaeb1', accent: '#ff3346',
    heel: '#f3f3ef', foam: '#fff6de', tip: '#24232a', lace: '#fffdf7',
    label: 'ADIOS 9', bands: [72, 107, 142], sweep: 1.02,
  },
  Pro4Hakone: {
    stack: 40, drop: 6, rocker: 27, bevel: 11, arch: 8, flare: 5, collar: 55,
    mesh: '#1978d5', tape: '#f2f7ff', overlay: '#143a87', accent: '#ff4528',
    heel: '#071e51', foam: '#1759a7', tip: '#ff4f26', lace: '#71beff',
    label: 'ADIOS PRO 4', bands: [66, 103, 140], sweep: 1.16,
  },
  Sen11Mint: {
    stack: 32, drop: 7, rocker: 20, bevel: 8, arch: 7, flare: 0, collar: 47,
    mesh: '#e9f1f2', tape: '#404551', overlay: '#9dabb1', accent: '#24dda4',
    heel: '#becbd0', foam: '#fff8e7', tip: '#26dfab', lace: '#ffffff',
    label: 'TAKUMI SEN 11', bands: [76, 108, 140], sweep: 1.22,
  },
};
type Pattern = typeof patterns.Adios9;
type Point = [number, number, number];
const { sin, cos, sqrt, PI, exp } = Math;
const smooth = T.MathUtils.smoothstep;
const bell = (x: number, centre: number, width: number) => exp(-(((x-centre)/width)**2));

// One small shared atlas per pair. The two panels meet at the lasting seam.
// Keeping x in millimetres lets the printed bands run down onto the foam.
function printPattern(p: Pattern) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.scale(4,4);
  const blue = p === patterns.Pro4Hakone;
  const mint = p === patterns.Sen11Mint;
  function shape(d: string, fill: string, edge?: string, width = .7) {
    const path = new Path2D(d);
    c.fillStyle = fill;
    c.fill(path);
    if (edge) {
      c.lineWidth = width;
      c.strokeStyle = edge;
      c.stroke(path);
    }
  }
  const dye = c.createLinearGradient(0,10,0,72);
  dye.addColorStop(0,blue?'#83caff':'#fbfbfa');
  dye.addColorStop(.55,p.mesh);
  dye.addColorStop(1,blue?'#0a459a':'#b6bbc1');
  c.fillStyle = dye;
  c.fillRect(0,0,270,72);
  // Open warp-knit at the toe, denser diamonds in the load-bearing quarter.
  c.fillStyle = blue ? '#041c5175' : '#39465662';
  for (let row=0;row<23;row++) {
    for (let i=0;i<77;i++) {
      const x = i*3.55 + row%2*1.775, y = 5 + row*2.85;
      const hole = x > 182 || x < 86 ? 1.35 : .72;
      c.fillRect(x+.38, y, hole, .78);
      c.fillRect(x, y+.78, hole, .65);
    }
  }
  shape('M0 65 Q46 51 106 14 L83 54 Q65 59 52 72 H0Z',p.overlay+'60',p.overlay);
  shape('M0 13 L20 12 Q23 42 67 62 L80 72 H0Z',p.heel,p.overlay,1);
  shape('M0 11 H21 L29 30 L0 37Z',p.accent);
  shape('M0 49 Q32 54 61 68 L62 71 H0Z',p.overlay+'94');
  if (mint) {
    shape('M0 30 L38 44 L72 56 L52 55 L69 61 L22 49 L38 50 L0 40Z',p.accent);
    shape('M0 54 L54 68 L0 64Z','#576378');
  }
  shape('M207 71 Q239 68 248 51 L270 45 V72Z',p.overlay+'90',p.overlay);
  shape('M230 69 Q248 63 258 50', 'transparent', '#ffffffa0',1);
  c.setLineDash([1.5,1.15]);
  shape('M6 19 Q12 57 65 65 M12 68 Q113 62 264 70','transparent',blue?'#96d0ff':'#737880',.6);
  c.setLineDash([]);
  if (blue) {
    shape('M0 16 L25 17 L53 72 H0Z',p.heel);
    shape('M22 17 L25 17 L53 72 H49Z',p.accent);
    shape('M17 33 H30 V47 H17Z','transparent','#fff3dc',.55);
    c.fillStyle = '#fff3dc';
    c.font = 'bold 9px "Noto Serif SC"';
    c.fillText('箱',19,43.5);
  }
  const foam = c.createLinearGradient(0,72,0,116);
  foam.addColorStop(0,p.foam);
  foam.addColorStop(.40,blue?'#3889de':'#fffdf5');
  foam.addColorStop(.49,blue?'#175caa':'#d8d3c4');
  foam.addColorStop(.85,p.foam);
  foam.addColorStop(1,blue?'#103575':'#b6b2a7');
  c.fillStyle = foam;
  c.fillRect(0,72,270,56);
  shape('M0 78 L81 96 L133 92 Q65 103 0 89Z','#141e412e');
  shape('M270 77 Q205 97 147 102 L270 93Z',blue?'#79c8ff88':'#ffffffaa');
  if (mint) shape('M141 97 L259 81 L225 89Z',p.accent);
  if (blue) shape('M0 95 L105 99 L37 104 H0Z','#041946aa');
  for (const start of p.bands) {
    const a = start + 45*p.sweep, w = blue?22:mint?16:19;
    shape(`M${a} 27 h${w-2} L${start+w} 72 h-${w}Z`,p.tape);
    shape(`M${start} 72 h${w} l-${blue?14:10} ${blue?13:8} h-${w}Z`,p.tip);
    for (let i=0;i<3;i++) {
      const x = a + 3 + i*5;
      shape(`M${x} 29 L${x-41*p.sweep} 70`,'transparent',blue?'#17325544':'#ffffff36',.5);
    }
  }
  c.fillStyle = blue?'#f2faff':'#353a49';
  c.font = 'bold 4.7px "Noto Sans SC"';
  c.fillText(p.label, blue?18:33, blue?64:mint?47:52, blue?25:36);
  c.font = 'italic bold 4.5px "Noto Sans SC"';
  c.fillText('LIGHTSTRIKE PRO', 12, 86, 36);
  c.fillStyle = p.accent;
  c.fillRect(16,88,13,1.25);
  // White patch for solid-colour trim and laces.
  c.fillStyle = '#fff';
  c.fillRect(0,117,14,11);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 4;
  return map;
}

function sculpt(p: Pattern) {
  const positions: number[] = [], uvs: number[] = [], colors: number[] = [], faces: number[] = [];
  const ink = new T.Color();
  function point([x,y,z]: Point, shade: number, tint = '#fff', u = 7, v = 122) {
    // The big toe sits slightly inside the heel axis. Mirror the last for
    // the second foot, keeping the sole and every sewn detail in register.
    positions.push(x-135,y,z+6*smooth(x,172,268)-2*bell(x,109,32));
    ink.set(tint).multiplyScalar(shade);
    colors.push(ink.r,ink.g,ink.b);
    uvs.push(u/270,v/128);
  }
  function surface(nx: number, ny: number, vertex: (u: number,v: number,j: number) => void) {
    for(let i=0;i<=nx;i++) for(let j=0;j<=ny;j++) {
      const k = positions.length/3;
      vertex(i/nx,j/ny,j);
      if(i && j) faces.push(k-ny-2,k-1,k,k-ny-2,k,k-ny-1);
    }
  }
  // Swept, slightly flattened woven cords. A moving frame keeps the two
  // return loops continuous as the direction crosses the instep.
  function cord(path: (t: number)=>Point, count: number, radius: number, color: string, flat = .68) {
    const tangent = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3();
    const centre = new T.Vector3(), q = new T.Vector3();
    surface(count,6,(t,v,j)=>{
      if (!j) {
        centre.set(...path(t));
        tangent.set(...path(Math.min(1,t+.001))).sub(q.set(...path(Math.max(0,t-.001)))).normalize();
        side.set(-tangent.z,0,tangent.x).normalize();
        up.crossVectors(side,tangent);
      }
      q.copy(centre).addScaledVector(side,radius*cos(2*PI*v)).addScaledVector(up,radius*flat*sin(2*PI*v));
      point([q.x,q.y,q.z],.86+.14*sin(2*PI*v),color);
    });
  }
  const width = (x:number) => (34 - 6*bell(x,97,32) + 15*bell(x,185,48))
    * sqrt(Math.max(0,1-(Math.max(0,1-x/33)**2))) * sqrt(Math.max(0,1-(Math.max(0,(x-207)/63)**2)));
  const bottom = (x:number) => p.bevel*Math.max(0,1-x/42)**2 + p.arch*bell(x,102,31)
    + p.rocker*Math.max(0,(x-174)/96)**2;
  const seam = (x:number) => p.stack-p.drop*smooth(x,26,180)+2.6*bell(x,80,34)
    + (p.rocker-7)*Math.max(0,(x-186)/84)**2-3*bell(x,0,15)
    - (p.stack-23)*smooth(x,240,278);
  const foamWidth = (x:number) => width(x)*(1.04+.07*bell(x,40,40)+p.flare*.012);
  // Sole section: rubber lip, undercut at the waist, bevels and rolled top.
  // Foam and rubber meet along the same ring, with separate normals and UVs.
  // Offset pads intersected the bevel and left black slivers near both ends.
  const section = [[.93,0],[.98,.10],[1,.31],[.95,.47],[.995,.55],[.98,.70],[.96,.94],[.90,1],[0,1]];
  function sole(u:number,v:number,w:number,side:number): Point {
    const x=135*(1-cos(PI*u));
    const pad = 2.5 - 2.1*bell(x,100,24)+2*bell(x,260,16);
    const y = (bottom(x)+pad)*(1-v)+seam(x)*v;
    const waist = bell(x,101,34)*(1-v)*.24;
    const rake = (2+7*(1-v)**2)*bell(x,0,28) - (1+12*(v-.64)**2)*bell(x,270,20);
    return [x+rake,y,side*foamWidth(x)*w*(1-waist)];
  }
  for(const side of [-1,1]) {
    surface(64,section.length-1,(u,_,j)=>{
      const [w,v] = section[j];
      const [x,y,z]=sole(u,v,w,side);
      const shade = [.52,.8,1,.68,1.13,1,.94,.86,.45][j];
      point([x,y,z],shade,'#fff',x,72+Math.min(41,seam(x)-y));
    });
    surface(64,3,(u,_,j)=>{
      const [x,y,z]=sole(u,0,.93,side);
      const floor = bottom(135*(1-cos(PI*u)));
      point([x,floor+(y-floor)*[0,0,.32,1][j],z*[0,.91,.98,1][j]],.8,'#1c1d27');
    });
  }
  // The collar is a real opening. Top of the sidewall rolls inward to a
  // recessed sock liner; the tongue bridges the opening at the front only.
  const start = p===patterns.Pro4Hakone ? 10 : 6;
  const end = 267;
  const height = (x:number) => 33 + (p.collar-33)*bell(x,18,19) + 19*bell(x,111,44)
    - 17*smooth(x,133,225) - 12*smooth(x,231,271) - p.flare*.63*bell(x,237,22);
  const opening = (x:number) => 21*sqrt(Math.max(0,1-((x-60)/47)**2));
  const topWidth = (x:number) => width(x)*.92*sqrt(1-Math.max(0,1-(x-start)/16)**2)
    *sqrt(1-Math.max(0,(x-end+15)/15)**2);
  function upper(x:number, v:number, side:number): Point {
    const h = height(x), t = sin(PI*.5*v);
    const w = topWidth(x), rim = opening(x);
    const z = rim + (w-rim)*Math.pow(Math.max(0,1-t**3),.5);
    const rake = (5*(1-t)**2-2*sin(t*PI))*bell(x,start,20)-6*t*t*bell(x,end,21);
    return [x+rake,seam(x)-1+(h+1)*t,side*z];
  }
  for(const side of [-1,1]) {
    surface(84,14,(u,v)=>{
      const x = start+(end-start)*(.5-.5*cos(PI*u));
      const pos = upper(x,v,side);
      const shade = (.49+.51*smooth(v,0,.18))*(1-.45*smooth(v,.52,.95)*bell(x,145,54));
      // Unroll the top of the vamp so the vents don't stretch at the centre.
      const vamp = 31*smooth(x,170,208)*(1-smooth(x,226,266))*Math.max(0,v-.42);
      point(pos,shade,'#fff',x,72-Math.max(.35,pos[1]-seam(x))-vamp);
    });
    surface(32,4,(u,_,j)=>{
      const x=60-47*cos(PI*u);
      const z=opening(x)*[1,1.01,.84,.69,0][j];
      const y=seam(x)+height(x)*[1,1.024,.968,.39,.32][j];
      point([x,y,side*z],[1,.88,.62,.27,.16][j],j<2?p.overlay:'#232b39');
    });
    cord(t=>upper(13+94*t,1,side),30,1.9,p===patterns.Pro4Hakone?'#173572':'#535766');
    // Reinforced eye stay, with a contrasting stitched edge.
    surface(18,3,(u,v)=>{
      const x = 91+106*u;
      const [_,y,z] = upper(x,.51+v*.22,side);
      point([x,y+.85,z+side*.9],v<.1?.48:.78,p.mesh);
    });
    cord(t=>{const [x,y,z]=upper(92+103*t,.53,side);return [x,y+1,z+side];},16,.88,p.overlay);
  }
  const tongue = (x:number,z:number) => seam(x)+height(x)+2+6*bell(x,99,11)-z*z*.017;
  surface(24,8,(u,v)=>{
    const x = 93+101*u+4*(2*v-1)**2, z = (2*v-1)*(17-5*u);
    point([x,tongue(x,z),z],u<.15?1:.67,u<.13?p.accent:p.overlay);
  });
  const eye = (x:number, side:number) => upper(x,.61,side);
  for (let i=0;i<=6;i++) for(const sign of [-1,1]) {
    const a = 108+13*i;
    const from = eye(a,sign);
    surface(10,1,(u,v)=>{
      const d=2.95*v*sin(2*PI*u);
      point([a+v*3.3*cos(2*PI*u),from[1]+1.6+d*.64,from[2]+sign*(1.5-d*.78)],.15+.78*v,p.overlay);
    });
    if (i===6) continue;
    const to = eye(a+13,-sign);
    cord(t=>{
      const x=a+13*t, z=from[2]*(1-t)+to[2]*t;
      const base=from[1]*(1-t)+to[1]*t+1;
      const lift=tongue(x,0)+2.1+sign*1.1-base;
      return [x,base+lift*(1-Math.abs(2*t-1)**3),z*(1.07+.19*sin(PI*t))];
    },14,2.12,p.lace,.51);
  }
  const knot = tongue(113,0)+5;
  for(const sign of [-1,1]) {
    cord(t=>[113-10*sin(PI*t)+8*sin(2*PI*t),knot-8*sin(PI*t)+3*sin(2*PI*t),
      sign*(26+sign*3)*sin(PI*t)],22,2.1,p.lace,.52);
    cord(t=>[113+(26+sign*5)*t,knot-31*t*t+1.6*sin(t*PI),sign*33*sin(t*1.8)],16,1.7,p.lace);
    cord(t=>[113+3*cos(2*PI*t),knot+3*sin(2*PI*t),sign*(1.7+t)],12,2.3,p.lace);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export function racingShoes(lamp: {value:number}, fill: {value:number}) {
  const pairs = new Map<Pattern,T.Mesh<T.BufferGeometry,T.ShaderMaterial>>();
  const soleShadow = new T.PlaneGeometry(280,132);
  let contact: T.MeshBasicMaterial | undefined;
  const riserHeight = .047;

  // Keep the rotating toe and angled stand inside the 380 mm pads.
  function place(shoe:T.Object3D, rear:boolean, pattern:Pattern) {
    const mint = pattern === patterns.Sen11Mint;
    const hakone = pattern === patterns.Pro4Hakone;
    if (!rear) {
      shoe.position.z = mint ? -.016 : hakone ? -.021 : .009;
      shoe.rotation.y = mint ? 1.49 : 1.43;
      return;
    }
    shoe.position.z = mint ? -.039 : hakone ? -.046 : -.036;
    shoe.rotation.y = mint ? 2.01 : 1.62;
    const riser = shoe.parent!.getObjectByName(shoe.name.replace('_Inner', '_Riser'))!;
    riser.position.z = shoe.position.z;
    // The GLB stand is centred halfway up the original 34 mm block.
    const lift = riserHeight - .034;
    riser.scale.y *= riserHeight / .034;
    riser.position.y += lift / 2;
    shoe.position.y += lift;
    if (mint) {
      shoe.position.x -= .012;
      riser.position.x -= .012;
      riser.rotation.y = .35;
    }
  }

  function fit(shoe:T.Object3D, shadow:T.Texture) {
    const p = patterns[shoe.name.split('_')[0] as keyof typeof patterns];
    const rear = shoe.name.endsWith('_Inner');
    place(shoe, rear, p);
    if (!pairs.has(p)) {
      const material = new T.ShaderMaterial({
        uniforms: { lamp, fill, pattern: {value:printPattern(p)} },
        side: T.DoubleSide, vertexColors: true,
        vertexShader: `
          varying vec3 n, albedo, world;
          varying vec2 st;
          void main(){
            st=uv; albedo=color;
            n=normalize(mat3(modelMatrix)*normal);
            world=(modelMatrix*vec4(position,1.)).xyz;
            gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
          }`,
        fragmentShader: `
          varying vec3 n, albedo, world;
          varying vec2 st;
          uniform sampler2D pattern;
          uniform float lamp, fill;
          void main(){
            vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
            vec3 V=normalize(cameraPosition-world);
            vec3 L=normalize(vec3(.66,.89,-.24));
            float diffuse=max(0.,dot(N,L));
            float rim=pow(1.-max(0.,dot(N,V)),3.);
            float facing=smoothstep(-2.27,-2.03,world.x);
            vec3 warm=vec3(1.,.84,.66)*(.18+1.02*diffuse)*(.25+.99*facing);
            vec3 cool=vec3(.36,.56,1.)*(.009+.055*diffuse)*(.22+.78*facing);
            vec3 light=mix(cool,warm,lamp)+vec3(1.,.85,.72)*fill*(.08+.36*diffuse);
            vec3 fabric=texture2D(pattern,st).rgb*albedo;
            float sheen=.028*rim+.047*pow(max(dot(N,normalize(L+V)),0.),16.);
            gl_FragColor=vec4((fabric+sheen)*light,1.);
          }`,
      });
      pairs.set(p,new T.Mesh(sculpt(p),material));
    }
    shoe.clear();
    const model = pairs.get(p)!.clone();
    // Keep the GLB's pick/rotation origin in the upper, not on the shelf.
    model.position.y = ((rear ? riserHeight : 0)-shoe.position.y)*1000;
    if (rear) model.scale.z = -1;
    shoe.scale.setScalar(.001);
    shoe.add(model);
    // The original contact is baked into the stand. The sliding front
    // shoes need a contact patch that follows them out of that shadow.
    if (!rear) {
      // Use just the alpha falloff. The texture's warm RGB would otherwise
      // make the ground under the arch glow orange in a dark room.
      contact ??= new T.MeshBasicMaterial({map:shadow,color:0x000000,transparent:true,opacity:.87,depthWrite:false});
      const patch = new T.Mesh(soleShadow,contact);
      patch.rotation.x = -PI/2;
      patch.position.set(-6,model.position.y+.65,0);
      patch.raycast = () => {};
      shoe.add(patch);
    }
  }
  function dispose() {
    soleShadow.dispose();
    contact?.dispose();
    for(const {geometry,material} of pairs.values()) {
      geometry.dispose();
      material.uniforms.pattern.value.dispose();
      material.dispose();
    }
    pairs.clear();
  }
  return {fit,dispose};
}

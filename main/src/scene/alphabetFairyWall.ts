import * as THREE from 'three';
import score from '../data/radioScore.json';

export interface AlphabetBulbManifestItem {
  index: number;
  char: string;
  row: number;
  pos_three: [number, number, number];
  bulb_uv: [number, number];
  letter_uv: [number, number];
  color_rgb: [number, number, number];
}

export interface AlphabetWallManifest {
  panel_center_three: [number, number, number];
  panel_width: number;
  panel_height: number;
  bulbs: AlphabetBulbManifestItem[];
}

const SECRET_CIPHERS = ['REVERIE', 'HELLO', 'LJWEN', 'RUN', 'NIGHT'] as const;

// A fixed fracture field on the plaster. Only the heat travels; the paths don't
// regenerate or swim with the camera. Each socket has a path into its ink.
function makeFractures(bulbs: AlphabetBulbManifestItem[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1792;
  canvas.height = 1120;
  const pen = canvas.getContext('2d')!;
  let seed = 613;
  const rand = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  pen.strokeStyle = 'white';
  function split(x: number, y: number, angle: number, length: number, width: number, depth: number) {
    const count = Math.ceil(length / 6);
    const points = [[x, y]];
    for (let k = 1; k <= count; k++) {
      const turn = angle + (rand() - .5) * 1.62;
      x += Math.cos(turn) * 6;
      y += Math.sin(turn) * 6;
      if (rand() < .17) angle += (rand() - .5) * .93;
      points.push([x, y]);
      if (depth && rand() < .14) {
        split(x, y, angle + (rand() < .5 ? -1 : 1) * (.4 + rand()), length * (.16 + rand() * .36), width * .63, depth - 1);
      }
    }
    for (let i = 1; i <= count; i++) {
      pen.lineWidth = width * (1.1 - i / count) * (.6 + rand() * .8);
      pen.beginPath();
      pen.moveTo(points[i-1][0], points[i-1][1]);
      pen.lineTo(points[i][0], points[i][1]);
      pen.stroke();
    }
  }
  for (const { bulb_uv: [x,y], letter_uv: [u,v] } of bulbs) {
    const dx = (u-x)*canvas.width, dy = (v-y)*canvas.height;
    split(x*canvas.width, y*canvas.height, Math.atan2(dy,dx), Math.hypot(dx,dy)*1.55, 3.7, 2);
    for (let j = 0; j < 4; j++) {
      split(u*canvas.width, v*canvas.height, (j+rand())*Math.PI*.5, 78+rand()*176, 1.7+rand()*2.1, 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  return texture;
}

export class AlphabetFairyWallSystem {
  public readonly group = new THREE.Group();
  public readonly hitPlane: THREE.Mesh;
  private readonly bulbs: AlphabetBulbManifestItem[];
  private readonly charToIndex = new Map<string, number>();

  private readonly bulbLit = new Float32Array(26);
  private readonly bulbTarget = new Float32Array(26);
  private readonly invadeLit = new Float32Array(26);
  private readonly travel = new Float32Array(26);
  private readonly bulbColVec: THREE.Vector3[] = [];
  private readonly bulbUvVec: THREE.Vector2[] = [];
  private readonly letterUvVec: THREE.Vector2[] = [];

  private readonly bulbMat: THREE.ShaderMaterial;
  private readonly haloMat: THREE.ShaderMaterial;
  private readonly bulbMesh: THREE.InstancedMesh;
  private readonly haloMesh: THREE.Mesh;

  // Normal cipher spelling playback state
  private cipherIdx = 0;
  private activeWord = '';
  private activeStep = -1;
  private stepTimer = 0;
  private nextAutoCipherIn = 5.5;
  private manualOverrideTimer = 0;
  private onLetterPulse?: (ch: string) => void;

  private invasionActive = false;
  private crimsonMix = 0;
  private order: number[] = [];
  // Last socket, then the point the listener touched, in panel UV.
  private readonly traceEnds = new THREE.Vector4();
  private readonly traceHit = new THREE.Vector3();
  private readonly panelSize: THREE.Vector2;

  constructor(manifest: AlphabetWallManifest, ink: THREE.Texture, private spill: THREE.Vector4[], onLetterPulse?: (ch: string) => void) {
    this.bulbs = manifest.bulbs.slice(0, 26);
    this.panelSize = new THREE.Vector2(manifest.panel_width, manifest.panel_height);
    this.onLetterPulse = onLetterPulse;
    this.group.name = 'AlphabetFairyWall_RuntimeGroup';

    for (let i = 0; i < 26; i++) {
      const b = this.bulbs[i];
      if (b) {
        this.charToIndex.set(b.char.toUpperCase(), i);
        this.bulbColVec.push(new THREE.Vector3(b.color_rgb[0], b.color_rgb[1], b.color_rgb[2]));
        this.bulbUvVec.push(new THREE.Vector2(b.bulb_uv[0], b.bulb_uv[1]));
        this.letterUvVec.push(new THREE.Vector2(b.letter_uv[0], b.letter_uv[1]));
      } else {
        this.bulbColVec.push(new THREE.Vector3(0.95, 0.65, 0.28));
        this.bulbUvVec.push(new THREE.Vector2(0.5, 0.5));
        this.letterUvVec.push(new THREE.Vector2(0.5, 0.6));
      }
    }

    const lathePts: THREE.Vector2[] = [
      new THREE.Vector2(0.0005, -0.0145),
      new THREE.Vector2(0.0038, -0.0128),
      new THREE.Vector2(0.0068, -0.0085),
      new THREE.Vector2(0.0086, -0.0020),
      new THREE.Vector2(0.0082, 0.0042),
      new THREE.Vector2(0.0060, 0.0095),
      new THREE.Vector2(0.0042, 0.0105),
      new THREE.Vector2(0.0058, 0.0108),
      new THREE.Vector2(0.0058, 0.0125),
      new THREE.Vector2(0.0040, 0.0132),
    ];
    const bulbGeo = new THREE.LatheGeometry(lathePts, 14);
    const bulbIndices = new Float32Array(26);
    for (let i = 0; i < 26; i++) bulbIndices[i] = i;
    bulbGeo.setAttribute('aBulbIdx', new THREE.InstancedBufferAttribute(bulbIndices, 1));

    this.bulbMat = new THREE.ShaderMaterial({
      uniforms: {
        uBulbLit: { value: this.bulbLit },
        uInvadeLit: { value: this.invadeLit },
        uCrimsonMix: { value: 0.0 },
        uBulbCol: { value: this.bulbColVec },
        uLampMix: { value: 1.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        attribute float aBulbIdx;
        varying float vBulbIdx;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying float vLocalY;
        void main() {
          vBulbIdx = aBulbIdx;
          vLocalY = position.y;
          vec4 worldPos = instanceMatrix * vec4(position, 1.0);
          vec4 mvPos = modelViewMatrix * worldPos;
          mat3 instN = mat3(instanceMatrix);
          vNormalView = normalize(normalMatrix * instN * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uBulbLit[26];
        uniform float uInvadeLit[26];
        uniform float uCrimsonMix;
        uniform vec3 uBulbCol[26];
        uniform float uLampMix;
        uniform float uTime;
        varying float vBulbIdx;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying float vLocalY;

        void main() {
          int idx = int(clamp(floor(vBulbIdx + 0.5), 0.0, 25.0));
          float lit = uBulbLit[idx];
          float inv = uInvadeLit[idx];
          vec3 col = uBulbCol[idx];

          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewDir);
          float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
          float fres = pow(1.0 - ndv, 2.5);

          vec3 unlitGlass = col * mix(0.06, 0.24, uLampMix) + vec3(0.95, 0.85, 0.68) * fres * mix(0.10, 0.34, uLampMix);

          float coreSpot = smoothstep(0.45, 0.98, ndv) * smoothstep(-0.012, 0.003, vLocalY) * (1.0 - smoothstep(-0.002, 0.012, vLocalY));
          float flicker = 0.96 + 0.04 * sin(uTime * 19.0 + vBulbIdx * 2.7);
          vec3 litColor = mix(col * 1.65, vec3(1.0, 0.92, 0.72), coreSpot * 0.45) * (0.45 + lit * 2.15) * flicker;
          vec3 normalCol = mix(unlitGlass, litColor, smoothstep(0.01, 0.16, lit));

          // Upside-Down Blood Crimson Invasion bulb shader: deep ruby blood-red glass teardrop + dark crimson filament
          float bloodFlick = 0.86 + 0.14 * sin(uTime * 13.5 + vBulbIdx * 4.3) * cos(uTime * 4.8 + vBulbIdx);
          float glint = pow(max(0.,dot(N,normalize(vec3(-.43,.48,.74)))),55.);
          vec3 deadBulb = vec3(.004,.006,.009) + vec3(.055,.074,.12)*fres + vec3(.28,.36,.43)*glint;
          float filament = exp(-abs(vLocalY + .003) * 820.) * smoothstep(.52, .95, ndv);
          vec3 bloodBulb = (vec3(.89, .003, .001) + vec3(2.1, .13, .015)*coreSpot +
            vec3(13., 4., .65)*filament) * inv * bloodFlick;
          vec3 crimsonCol = mix(deadBulb, bloodBulb, smoothstep(0.02, 0.16, inv));

          vec3 finalCol = mix(normalCol, crimsonCol, uCrimsonMix);
          if (vLocalY > .0104) {
            float brass = pow(max(0.,dot(N,normalize(vec3(-.55,.1,.8)))),14.);
            finalCol = vec3(.43,.22,.08) * (.06 + brass + inv*.37);
          }
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    this.bulbMesh = new THREE.InstancedMesh(bulbGeo, this.bulbMat, 26);
    this.bulbMesh.name = 'AlphaWall_InstancedBulbs';
    this.bulbMesh.frustumCulled = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < this.bulbs.length; i++) {
      const b = this.bulbs[i];
      dummy.position.set(b.pos_three[0], b.pos_three[1], b.pos_three[2]);
      const swayZ = ((i * 37) % 11 - 5) * 0.025;
      dummy.rotation.set(swayZ, 0, -0.14);
      dummy.scale.set(1.17, 1.0, 1.17);
      dummy.updateMatrix();
      this.bulbMesh.setMatrixAt(i, dummy.matrix);
    }
    this.bulbMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.bulbMesh);

    const haloW = manifest.panel_width + 0.18;
    const haloH = manifest.panel_height + 0.16;
    const padU = 0.09 / haloW;
    const padV = 0.08 / haloH;

    this.haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      // Premultiplied emission adds light; alpha attenuates the wall beneath
      // a socket shadow, a split in the plaster or the burnt finger ridges.
      premultipliedAlpha: true,
      uniforms: {
        uBulbLit: { value: this.bulbLit },
        uInvadeLit: { value: this.invadeLit },
        uCrimsonMix: { value: 0.0 },
        uBulbCol: { value: this.bulbColVec },
        uBulbUv: { value: this.bulbUvVec },
        uLetterUv: { value: this.letterUvVec },
        uInk: { value: ink },
        uCracks: { value: makeFractures(this.bulbs) },
        uTravel: { value: this.travel },
        uTraceEnds: { value: this.traceEnds },
        uTraceAge: { value: -1 },
        uPad: { value: new THREE.Vector2(padU, padV) },
        uAspect: { value: haloW / haloH },
        uLampMix: { value: 1.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uBulbLit[26];
        uniform float uInvadeLit[26];
        uniform float uCrimsonMix;
        uniform vec3 uBulbCol[26];
        uniform vec2 uBulbUv[26];
        uniform vec2 uLetterUv[26];
        uniform sampler2D uInk;
        uniform sampler2D uCracks;
        uniform float uTravel[26];
        uniform vec4 uTraceEnds;
        uniform float uTraceAge;
        uniform vec2 uPad;
        uniform float uAspect;
        uniform float uLampMix;
        uniform float uTime;
        varying vec2 vUv;

        float grit(vec2 p) {
          return fract(52.982 * fract(dot(p, vec2(.06711056,.00583715))));
        }
        float plaster(vec2 p) {
          vec2 a = floor(p), f = smoothstep(vec2(0.), vec2(1.), fract(p));
          return mix(mix(grit(a),grit(a+vec2(1.,0.)),f.x),
                     mix(grit(a+vec2(0.,1.)),grit(a+1.),f.x),f.y);
        }
        // A static, crooked split. Heat travels down it, rather than redrawing
        // a noisy lightning bolt each frame. Ridges form at the sampled point.
        vec2 trace(vec2 uv) {
          vec2 scale = vec2(1.595,1.);
          vec2 p = (uv-uTraceEnds.zw)*scale;
          vec2 path = (uTraceEnds.xy-uTraceEnds.zw)*scale;
          float len = max(.001,length(path));
          vec2 axis = path/len;
          float along = clamp(dot(p,axis)/len,0.,1.);
          float d = length(p-path*along);
          if (d>.115) return vec2(0.);
          float age = uTraceAge;
          float phase = smoothstep(0.,.44,age);
          vec2 s = vec2(along*len, .84);
          float bend = .065*(plaster(s*24.)-.5) + .021*(plaster(s*91.)-.5) + .009*(plaster(s*294.)-.5);
          d = length(p-path*along+vec2(-axis.y,axis.x)*bend*sin(3.14159*along));
          float heat = smoothstep(-.05,.04,phase+along-1.);
          float wire = heat*(exp(-d*558.)+.095*exp(-d*60.));
          vec2 q = mat2(.93,-.37,.37,.93)*p*vec2(1.,.76);
          q.y += 2.8*q.x*q.x;
          float r = length(q);
          float swell = smoothstep(.29,.65,age);
          float shape = 1.-smoothstep(.048,.067,r+.05*(1.-swell));
          // Open loops at the heel and a fork near the core, not concentric
          // target rings. Dry plaster takes the print unevenly.
          vec2 core = q + vec2(.006,.009);
          core.x += core.y * (.37 - 4.5 * core.y);
          core.y -= .006 * sin(core.x * 78.);
          float heel = smoothstep(-.012,.044,core.y);
          float ridges = length(vec2(core.x, min(core.y,0.))) +
            .013*heel + .003*plaster(q*52.) + .006*smoothstep(-.006,.007,core.x+.45*core.y);
          float broken = smoothstep(.17,.56,plaster(q*143.) + .12*plaster(q*491.));
          float printMask = smoothstep(-.18,.68,cos(854.*ridges)) * broken;
          float fade = 1.-smoothstep(.81,1.24,age);
          return vec2(wire*(1.-shape*swell) + swell*(shape*(.04+.68*printMask)+.10*exp(-r*21.)),
                      shape*swell*.73)*fade;
        }

        void main() {
          vec2 mUv = vec2(
            (vUv.x - uPad.x) / max(1.0 - 2.0 * uPad.x, 0.01),
            ((1.0 - vUv.y) - uPad.y) / max(1.0 - 2.0 * uPad.y, 0.01)
          );

          float edgeMask =
            smoothstep(0.0, 0.09, vUv.x) * (1. - smoothstep(.91, 1., vUv.x)) *
            smoothstep(0.0, 0.09, vUv.y) * (1. - smoothstep(.91, 1., vUv.y));

          vec3 normalAccum = vec3(0.0);
          vec3 crimsonAccum = vec3(0.0);
          float ink = smoothstep(.06,.58,texture2D(uInk,mUv).a);
          float seam = texture2D(uCracks,mUv).a * step(0.,min(mUv.x,mUv.y)) * step(max(mUv.x,mUv.y),1.);
          vec2 grainUv = floor(mUv * vec2(1560.,980.));
          float tooth = grit(grainUv);
          float shade = 0.;
          float relief = 1.;
          if (uCrimsonMix > .01) {
            float mottling = .58*plaster(mUv*vec2(32.,20.)) + .42*plaster(mUv*vec2(161.,101.));
            relief = .41 + .84*mottling + .32*tooth;
            shade = .39*(1.-mottling) + .15*tooth + .48*seam;
          }
          for (int i = 0; i < 26; i++) {
            float lit = uBulbLit[i];
            float inv = uInvadeLit[i];
            vec2 db = mUv - uBulbUv[i];
            db.x *= uAspect;
            float r2b = dot(db, db);
            if (uCrimsonMix>.01 && r2b<.004 && inv<.1) {
              vec2 shadowOffset = (db-vec2(.01,.012))*vec2(1.65,1.);
              shade += .66 * exp(-dot(shadowOffset,shadowOffset)*2150.);
            }
            if (lit < 0.004 && inv < 0.004) continue;

            vec2 dl = mUv - mix(uBulbUv[i], uLetterUv[i], 0.82);
            dl.x *= uAspect * 0.88;
            float r2l = dot(dl, dl);

            if (lit >= 0.004) {
              vec3 col = uBulbCol[i];
              float tightBulb = exp(-r2b * 370.0) * 0.50;
              float letterPool = exp(-r2l * 102.0) * 0.34;
              float wideSpill = exp(-r2l * 38.0) * 0.038;
              float flick = 0.96 + 0.04 * sin(uTime * 16.0 + float(i) * 3.1);
              vec3 jewelMix = mix(col, vec3(1.0, 0.90, 0.68), 0.08);
              normalAccum += jewelMix * (tightBulb + letterPool + wideSpill) * lit * flick;
            }

            if (inv >= 0.004) {
              vec2 pen = (mUv - uLetterUv[i]) * vec2(1.6, 1.);
              float glyph = exp(-dot(pen, pen) * 132.);
              float beam = exp(-db.x*db.x*275. - dl.y*dl.y*52.) * smoothstep(-.035,.04,db.y);
              float dist = length(db * vec2(1.18,.78)) + .023 * tooth;
              float front = uTravel[i] - dist;
              float live = smoothstep(-.024,.03,front);
              float edge = exp(-abs(front)*41.);
              vec3 red = vec3(.95,.002,.006);
              crimsonAccum += inv * red * (.39*exp(-r2b*1010.) + .10*beam + .024*exp(-r2l*31.)) *
                relief * (1. - .93*seam);
              crimsonAccum += inv * live * (
                vec3(.82,.018,.004) * glyph * ink * (.65 + tooth*.64) +
                vec3(1.,.022,.004) * seam * (.28 + .87*edge) * exp(-r2l*43.)
              );
            }
          }

          if (uTraceAge >= 0.) {
            vec2 mark = trace(mUv);
            crimsonAccum = crimsonAccum*(1.-mark.y) + vec3(1.22,.021,.003)*mark.x*relief;
            shade += mark.y;
          }
          normalAccum *= mix(1., .42, uLampMix)*edgeMask;
          float lum = max(normalAccum.r,max(normalAccum.g,normalAccum.b));
          vec3 outCol = mix(normalAccum*min(lum,1.), crimsonAccum*edgeMask, uCrimsonMix);
          gl_FragColor = vec4(outCol,clamp(shade,0.,.94)*uCrimsonMix*edgeMask);
        }
      `,
    });

    this.haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(haloW, haloH), this.haloMat);
    this.haloMesh.name = 'AlphaWall_HaloPlane';
    this.haloMesh.position.set(
      manifest.panel_center_three[0] + 0.0015,
      manifest.panel_center_three[1],
      manifest.panel_center_three[2],
    );
    this.haloMesh.rotation.y = Math.PI * 0.5;
    this.haloMesh.renderOrder = 4;
    this.group.add(this.haloMesh);

    this.hitPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(manifest.panel_width + 0.04, manifest.panel_height + 0.04),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.hitPlane.name = 'AlphaWall_HitPlane';
    this.hitPlane.position.set(
      manifest.panel_center_three[0] + 0.010,
      manifest.panel_center_three[1],
      manifest.panel_center_three[2],
    );
    this.hitPlane.rotation.y = Math.PI * 0.5;
    this.group.add(this.hitPlane);
  }

  public get isSpelling(): boolean {
    return this.invasionActive || this.crimsonMix > 0.01 || this.activeWord.length > 0 || this.manualOverrideTimer > 0;
  }

  public get isInvading(): boolean {
    return this.invasionActive;
  }

  public triggerSpell(word?: string, allowInDaylight = true): string {
    if (this.invasionActive) return '';
    const chosen = (word ?? SECRET_CIPHERS[this.cipherIdx % SECRET_CIPHERS.length]).toUpperCase();
    if (!word) this.cipherIdx += 1;
    this.activeWord = chosen;
    this.activeStep = 0;
    this.stepTimer = 0.0;
    if (allowInDaylight) {
      this.manualOverrideTimer = chosen.length * 0.88 + 1.2;
    }
    this.nextAutoCipherIn = 14.0 + Math.random() * 6.0;
    const firstCh = chosen[0];
    if (firstCh) this.onLetterPulse?.(firstCh);
    return chosen;
  }

  private lockTrace(camera: THREE.PerspectiveCamera, pointer: THREE.Vector2, idx: number): void {
    const panel = this.haloMesh.position;
    const ray = this.traceHit.set(pointer.x, pointer.y, .5).unproject(camera).sub(camera.position);
    if (ray.x >= -.001) return;
    ray.multiplyScalar((panel.x - camera.position.x) / ray.x).add(camera.position);
    const u = .5 + (panel.z - ray.z) / this.panelSize.x;
    const v = .5 + (panel.y - ray.y) / this.panelSize.y;
    if (u < 0 || u > 1 || v < 0 || v > 1) return;
    const [x, y] = this.bulbs[idx].bulb_uv;
    this.traceEnds.set(x, y, u, v);
  }

  public receive(t: number, camera: THREE.PerspectiveCamera,
    pointer: THREE.Vector2, reduced: boolean, onContact: (pan: number) => void): void {
    if (!this.invasionActive) {
      this.activeWord = '';
      this.manualOverrideTimer = 0;
      this.nextAutoCipherIn = 17;
      this.invasionActive = true;
    }
    this.invadeLit.fill(0);
    const smooth = THREE.MathUtils.smoothstep;
    for (const light of this.spill) light.w = 0;
    for (const [i, contact] of score.contacts.entries()) {
      if (t < contact) break;
      if (this.order.length === i) {
        // Freeze a target at the sound, half a beat before the bulb answers.
        const previous = this.order.at(-1);
        const candidates = this.bulbs.filter(b => !this.order.includes(b.index));
        if (i >= 3 && !reduced && Math.abs(pointer.x) <= 1) {
          // Leave the point directly under a resting finger until the last click.
          const p = new THREE.Vector3();
          const ranked = candidates.map(b => {
            p.fromArray(b.pos_three).project(camera);
            return { index: b.index, d: ((p.x - pointer.x) * camera.aspect) ** 2 + (p.y - pointer.y) ** 2 };
          }).sort((a, b) => a.d - b.d);
          const last = i === score.contacts.length - 1;
          const idx = ranked[last ? 0 : 1].index;
          this.order.push(idx);
          if (last) this.lockTrace(camera, pointer, idx);
        } else {
          const spread = candidates.filter(b => previous === undefined || this.bulbs[previous].row !== b.row);
          const pool = spread.length ? spread : candidates;
          this.order.push(pool[Math.floor(Math.random() * pool.length)].index);
        }
        if (!reduced && i === score.contacts.length - 1 && this.traceEnds.x === 0) {
          // Keyboard listeners and pointers parked outside the plaster still
          // get a legible ending, at the chosen letter rather than a fake cursor.
          const bulb = this.bulbs[this.order[i]];
          this.traceEnds.set(...bulb.bulb_uv, ...bulb.letter_uv);
        }
        // Allow a slow frame, but keep at least half a beat before the bulb
        // answers. After a seek only the latest contact may sound.
        const next = score.contacts[i + 1];
        if (t - contact < score.lag / 2 && (next === undefined || t < next)) {
          const bulb = this.bulbs[this.order[i]];
          onContact(new THREE.Vector3().fromArray(bulb.pos_three).project(camera).x);
        }
      }
      const idx = this.order[i];
      const age = t - contact - score.lag;
      if (age < 0) continue;
      // A live ember per contact.
      const end = i === 9 ? 14.14 : contact + score.lag + 1.26;
      const trace = end;
      const echo = i < 9 && !reduced ?
        .18 * smooth(t, 13.03, 13.47) * (1 - smooth(t, 13.52, 13.94)) : 0;
      const attack = smooth(age, 0, reduced ? .31 : .076) *
        ((1 - smooth(t, end - .91, end)) * .86 + .24 * (1 - smooth(t, trace - .42, trace)));
      const vacuum = reduced ? 0 : smooth(t, 9.94, 10.18) * (1 - smooth(t, 10.85, 11.02));
      const last = score.contacts.at(-1)! + score.lag;
      const crest = !reduced && i < 9 ?
        smooth(t, 8.4, 11.94) * (1 - smooth(t, last - .76, last + .62)) : 0;
      const afterglow = !reduced && i === 9 ?
        .72 * smooth(age, .28, 1.16) * (1 - smooth(age, 1.16, 2.8)) : 0;
      const strength = Math.max(afterglow, (1 - .86 * vacuum) * (crest * (.12 + .44 * (1 - smooth(age, .3, 1.6))
        + .52 * smooth(t, 10.9, 11.73)) + echo + attack));
      this.travel[idx] = reduced ? 1 : .015 + Math.min(age, .68) * .69;
      this.invadeLit[idx] = Math.max(strength, this.invadeLit[idx]);
      // Never average two lights: that creates a moving hotspot over an unlit glyph.
      const weight = strength * .38;
      if (weight <= this.spill[1].w) continue;
      const [x, y, z] = this.bulbs[idx].pos_three;
      const strongest = weight > this.spill[0].w;
      if (strongest) this.spill[1].copy(this.spill[0]);
      this.spill[strongest ? 0 : 1].set(x + .043, y - .012, z, weight);
    }
    const age = t - score.contacts.at(-1)! - score.lag;
    const cooling = .49;
    this.haloMat.uniforms.uTraceAge.value = this.traceEnds.x > 0
      ? Math.min(age, .66) + Math.max(0, age - .66) * cooling : -1;
  }

  public stopRadio(): void {
    this.invasionActive = false;
    this.order = [];
    this.traceEnds.set(0,0,0,0);
    this.haloMat.uniforms.uTraceAge.value = -1;
    this.invadeLit.fill(0);
    for (const light of this.spill) light.w = 0;
  }

  public update(dt: number, elapsed: number, lampMix: number, hawkinsPlaying: boolean, reducedMotion: boolean): void {
    const nightWeight = 1 - lampMix;
    this.manualOverrideTimer = Math.max(0, this.manualOverrideTimer - dt);
    this.crimsonMix = THREE.MathUtils.damp(this.crimsonMix, this.invasionActive ? 1 : 0, this.invasionActive ? 10 : 3, dt);

    // 2) Normal pastel jewel twilight + secret cipher spells (suppressed cleanly during crimson invasion)
    if (!this.invasionActive && nightWeight > 0.65 && this.activeWord.length === 0 && !reducedMotion) {
      this.nextAutoCipherIn -= dt;
      if (this.nextAutoCipherIn <= 0) {
        this.triggerSpell(undefined, false);
      }
    }

    let activeCharIdx = -1;
    let activeCharStrength = 0.0;
    if (!this.invasionActive && this.activeWord.length > 0) {
      this.stepTimer += dt;
      const HOLD_SEC = 0.64;
      const GAP_SEC = 0.22;
      const STEP_SEC = HOLD_SEC + GAP_SEC;
      if (this.stepTimer >= STEP_SEC) {
        this.stepTimer -= STEP_SEC;
        this.activeStep += 1;
        if (this.activeStep >= this.activeWord.length) {
          this.activeWord = '';
          this.activeStep = -1;
        } else {
          const ch = this.activeWord[this.activeStep];
          if (ch) this.onLetterPulse?.(ch);
        }
      }
      if (this.activeWord.length > 0 && this.activeStep >= 0 && this.stepTimer < HOLD_SEC) {
        const ch = this.activeWord[this.activeStep];
        activeCharIdx = this.charToIndex.get(ch) ?? -1;
        const p = this.stepTimer / HOLD_SEC;
        activeCharStrength = p < 0.16 ? p / 0.16 : p > 0.78 ? (1.0 - p) / 0.22 : 1.0;
      }
    }

    const spellActive = activeCharIdx >= 0;
    const activeInDay = this.manualOverrideTimer > 0;
    const baseNightGlow = nightWeight * (spellActive ? 0.26 : 0.44);

    for (let i = 0; i < 26; i++) {
      let target = 0.0;
      if (!this.invasionActive && nightWeight > 0.03) {
        const wave = reducedMotion
          ? 0.5
          : 0.5 + 0.5 * Math.sin(elapsed * (hawkinsPlaying ? 4.2 : 1.15) + i * 0.78);
        const synthLift = hawkinsPlaying ? 0.34 * Math.pow(wave, 2.0) * nightWeight : 0.0;
        target = baseNightGlow * (0.72 + 0.56 * wave) + synthLift;
      }
      if (!this.invasionActive && i === activeCharIdx && (nightWeight > 0.05 || activeInDay)) {
        target = Math.max(target, activeCharStrength * (nightWeight > 0.4 ? 1.45 : 0.96));
      }
      this.bulbTarget[i] = target;
      const rate = target > this.bulbLit[i] ? 16.0 : 6.2;
      this.bulbLit[i] = THREE.MathUtils.damp(this.bulbLit[i], target, rate, dt);
    }

    this.bulbMat.uniforms.uCrimsonMix.value = this.crimsonMix;
    this.bulbMat.uniforms.uLampMix.value = lampMix;
    this.bulbMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
    this.haloMat.uniforms.uCrimsonMix.value = this.crimsonMix;
    this.haloMat.uniforms.uLampMix.value = lampMix;
    this.haloMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
  }

  public dispose(): void {
    this.bulbMesh.geometry.dispose();
    this.bulbMat.dispose();
    this.haloMesh.geometry.dispose();
    this.haloMat.uniforms.uCracks.value.dispose();
    this.haloMat.dispose();
    this.hitPlane.geometry.dispose();
    (this.hitPlane.material as THREE.Material).dispose();
  }
}

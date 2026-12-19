import * as THREE from 'three';

interface SlidingDrop {
  x: number; // [0..1] across glass width
  y: number; // [0..1] bottom=0 -> top=1 (UV space)
  r: number; // normalized radius (~0.0022..0.0082)
  vy: number; // downward speed in UV/s
  vx: number;
  wobblePhase: number;
  stickTimer: number;
  trailAccum: number;
  amp: number;
}

interface StaticBead {
  x: number;
  y: number;
  r: number;
  amp: number;
}

interface RainImpact {
  x: number;
  y: number;
  r: number; // target peak splash radius
  age: number; // 0..life
  life: number; // ~0.16..0.24s
}

/**
 * V11 Felix-Grade Living Rain Window & Rain-Hitting-Glass System (Q4-A):
 *
 * 1. `exteriorScene` (4 draw calls -> high-res `exteriorRT`):
 *    - Recessed 7.4m curved 3D 4F Haussmann rainy street dome (`z = -4.65m` -> genuine geometric parallax)
 *    - Drifting storm clouds, distant lightning hint, breathing warm apartment windows, occluded alley traffic
 *    - THREE parallax wind-slanted 3D rain curtains (`rainFar`, `rainMid`, `rainNear`) with feathered
 *      droplet-head + motion-blur tail streaks clearly readable from the desk overview against BOTH
 *      midnight Prussian sky AND warm backlit streetlamps (zero thick cartoon white scratches!).
 *
 * 2. GPU Optical Drop Heightfield (`1024x1024` HalfFloat `dropHeightRT`) + Persistent Damp Wake (`512x512` `trailRT`):
 *    - Live random rain-strikes-glass impact pool (`48` simultaneous micro-splash ripples -> settles into beads!)
 *    - 210 physics-driven stick-slip sliding drops (volume-conserving coalescence `cbrt(r1^3 + r2^3)` + gravity stretch)
 *    - 520 varied clinging condensation beads + 560 microscopic trailing wake beads
 *    - Rendered in ONE GPU `InstancedMesh` pass with organic liquid bridges & smooth splash ripples.
 *
 * 3. Luminous Pure-Water Optical Glass Shader (cures V10 dark pepper-dot specks completely!):
 *    - Inverted convex water-lens refraction of `exteriorRT` focusing sky & warm lamp glow into each droplet's
 *      lower meniscus crescent + pinpoint upper sky specular + warm 2700K amber rim glint
 *    - Cool windowpane condensation mist WIPED CRYSTAL CLEAR inside every droplet, splash & sliding rivulet track!
 */
export class LivingRainWindowSystem {
  public readonly glassMesh: THREE.Mesh;

  private readonly exteriorScene: THREE.Scene;
  private readonly exteriorRT: THREE.WebGLRenderTarget;
  private readonly cityMat: THREE.ShaderMaterial;
  private readonly rainSheetFarMat: THREE.ShaderMaterial;
  private readonly rainSheetMidMat: THREE.ShaderMaterial;
  private readonly rainSheetNearMat: THREE.ShaderMaterial;

  // GPU 1024x1024 HalfFloat Heightfield for crisp organic raindrops + live glass impacts
  private readonly dropHeightRT: THREE.WebGLRenderTarget;
  private readonly dropScene: THREE.Scene;
  private readonly dropCam: THREE.OrthographicCamera;
  private readonly dropInstMesh: THREE.InstancedMesh;
  private readonly dropMat: THREE.ShaderMaterial;
  private readonly dropInstData: Float32Array;
  private readonly dropInstAttr: THREE.InstancedBufferAttribute;

  // Persistent GPU wiped-mist trail target (auto-decays smoothly over ~15s)
  private readonly trailRT: THREE.WebGLRenderTarget;
  private readonly trailScene: THREE.Scene;
  private readonly trailFadeMat: THREE.ShaderMaterial;
  private readonly trailInstMesh: THREE.InstancedMesh;
  private readonly trailInstData: Float32Array;
  private readonly trailInstAttr: THREE.InstancedBufferAttribute;

  private readonly glassMat: THREE.ShaderMaterial;

  private readonly MAX_SLIDING = 155;
  private readonly MAX_STATIC = 540;
  private readonly MAX_WAKE = 480;
  private readonly MAX_IMPACTS = 48;
  private readonly TOTAL_DROPS = 155 + 540 + 480 + 48;

  private readonly sliding: SlidingDrop[] = [];
  private readonly staticBeads: StaticBead[] = [];
  private readonly wakeBeads: StaticBead[] = [];
  private readonly impacts: RainImpact[] = [];
  private wakeCursor = 0;
  private impactCursor = 0;
  private impactSpawnAccum = 0;
  private simAccum = 0;
  private trailInitialized = false;
  private exteriorInitialized = false;
  private lastParallaxX = Number.NaN;
  private lastParallaxY = Number.NaN;
  private readonly drawSize = new THREE.Vector2();

  constructor(
    vistaTex: THREE.Texture,
    depthTex: THREE.Texture,
    lightsTex: THREE.Texture,
    viewportW: number,
    viewportH: number,
  ) {
    // --- 1. Native-plate-capped Exterior RT (vista plate is 1024x576) ---
    const rtW = Math.max(640, Math.min(1024, Math.round(viewportW * 0.72)));
    const rtH = Math.max(360, Math.min(576, Math.round(viewportH * 0.72)));
    this.exteriorRT = new THREE.WebGLRenderTarget(rtW, rtH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
      colorSpace: THREE.SRGBColorSpace,
    });

    this.exteriorScene = new THREE.Scene();
    this.exteriorScene.background = new THREE.Color('#08101c');

    // Recessed 3D Curved Exterior City Arc (radius 5.6m, height 7.4m)
    const arcGeo = new THREE.CylinderGeometry(5.6, 5.6, 7.4, 44, 1, true, Math.PI - 0.84, 1.68);
    arcGeo.scale(-1, 1, 1);

    this.cityMat = new THREE.ShaderMaterial({
      uniforms: {
        uVista: { value: vistaTex },
        uDepth: { value: depthTex },
        uLights: { value: lightsTex },
        uTime: { value: 0 },
        uParallax: { value: new THREE.Vector2(0, 0) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          // The cylinder has just two rows. Clamp *after* interpolation so
          // the crosswalk, not just the rooftops, clears the sill.
          vUv = vec2(1.0 - uv.x, uv.y * 1.17 - .18);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uVista;
        uniform sampler2D uDepth;
        uniform sampler2D uLights;
        uniform float uTime;
        uniform vec2 uParallax;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        // Coordinates on a 1024 x 576 copy of the street plate, origin at
        // top left. Cars follow the two edges of the same vanishing line.
        void car(inout vec3 scene, vec2 p, float phase, float rear, float wet) {
          if (phase > 1.) return;
          float d = mix(phase, 1.-phase, rear);
          float s = d / (1.85 - .85*d);
          vec2 center = mix(vec2(655.+19.*rear,420.),vec2(524.+64.*rear,604.),s);
          float size = .56 + 1.06*s;
          vec2 q = (p-center)/size;
          if (abs(q.x)>24. || q.y < -31. || q.y > 64.) return;
          float vis = smoothstep(0.,.12,d);
          // Leave the foreground lamp post and tree in front of the traffic.
          vis *= 1.-(1.-smoothstep(1.,2.,abs(p.x-655.)))*smoothstep(481.,492.,p.y);
          vis *= smoothstep(412.,437.,p.y + (675.-p.x)*.47);
          // Taper the distant end and round the bumpers. A soft contact
          // shadow, roof, windscreen and bonnet read separately through rain.
          float across = q.x+.54*q.y;
          float along = q.y-.14*across;
          vec2 edge = abs(vec2(across,along+8.))-vec2(6.2+.07*along,8.);
          float body = length(max(edge,0.))-3.8;
          float glass = (1.-smoothstep(5.4,7.6,abs(across)))
                      * (1.-smoothstep(1.4,3.2,abs(along+8.6+1.7*rear)));
          float roof = (1.-smoothstep(4.6,7.4,abs(across))) * smoothstep(-20.,-15.,along)
                     * (1.-smoothstep(-12.5,-10.5,along));
          float glint = exp(-abs(across+7.7)*1.8)*smoothstep(-19.,-12.,along);
          vec3 paint = vec3(.007,.009,.015)+vec3(.049,.062,.076)*roof
                     + vec3(.017,.028,.041)*glass + vec3(.17,.12,.08)*glint;
          paint += vec3(.05,.044,.038)*exp(-abs(along+3.6)*.75);
          vec2 shadow = vec2(across/13.,(along+4.)/13.);
          scene *= 1.-.81*vis*exp(-dot(shadow,shadow));
          scene = mix(scene,paint,vis*(1.-smoothstep(-1.7,1.2,body)));
          vec3 tint = mix(vec3(1.,.84,.56),vec3(1.,.047,.009),rear);
          vec2 lamp = vec2(abs(q.x)-6.6, q.y-.13*q.x);
          float core = exp(-dot(lamp*vec2(.56,1.),lamp)*.56);
          float halo = exp(-dot(lamp,lamp)*.033);
          float ripple = noise2(vec2(p.x*.28,p.y*1.25+uTime*2.));
          float streak = (lamp.x+3.*(ripple-.5))/(2.+max(0.,q.y)*.092);
          float pool = exp(-streak*streak - abs(lamp.y-7.)*.063)
                     * smoothstep(3.,8.,lamp.y)*wet*(.15+.85*ripple);
          scene += tint * vis * (core*2.6+halo*.19+pool*.39);
        }

        // Only painted panes can change. A single household shares a switch
        // but its mullions and balcony remain dark.
        void apartment(inout vec3 scene, vec2 p, vec2 center, vec2 halfSize, float seed) {
          vec2 q = (p-center)/halfSize;
          if (max(abs(q.x),abs(q.y))>1.15) return;
          float phase = fract(uTime/(17.+seed*13.)+seed);
          float on = smoothstep(.01,.023,phase)*(1.-smoothstep(.53,.547,phase));
          float pane = (1.-smoothstep(.79,1.,max(abs(q.x),abs(q.y))))
                     * smoothstep(.045,.17,abs(q.x))*(1.-smoothstep(.26,.89,q.y));
          float shadow = 1.-smoothstep(.08,.42,abs(q.x-((phase-.28)*17.)));
          float curtain = 1.-shadow*smoothstep(-.74,-.27,q.y)*.79;
          vec3 glow = seed>.7 ? vec3(.12,.22,.32)*(.8+.2*sin(uTime*3.2)) : vec3(.49,.236,.062);
          scene += glow * on * pane * curtain;
        }

        void main() {
          vec2 baseUv = clamp(vUv, 0.006, 0.994);
          float depth = texture2D(uDepth, baseUv).r;
          vec2 sampleUv = clamp(baseUv + uParallax * (depth - 0.42) * 0.026, 0.004, 0.996);

          vec3 vista = texture2D(uVista, sampleUv).rgb;
          vista = pow(max(vista, vec3(0.0)), vec3(1.22)) * vec3(0.86, 0.94, 1.12) * 0.90;

          vec3 lightInfo = texture2D(uLights, sampleUv).rgb;
          float skyMask = lightInfo.b;

          // Drifting midnight rain clouds + subtle far sheet-lightning glow
          float c1 = noise2(vec2(sampleUv.x * 4.2 + uTime * 0.022, sampleUv.y * 5.6));
          float c2 = noise2(vec2(sampleUv.x * 9.0 + uTime * 0.036, sampleUv.y * 10.5 + 3.1));
          float cloudMod = mix(0.75, 1.26, c1 * 0.62 + c2 * 0.38);
          float stormCycle = fract(uTime * 0.036 + 0.31);
          vec2 flash = (stormCycle - vec2(.5,.518)) / vec2(.009,.006);
          float distantFlash = dot(exp(-flash*flash),vec2(.28,.16));
          vista *= mix(1.0, cloudMod, skyMask * 0.78);
          vista += vec3(0.48, 0.68, 0.98) * skyMask * distantFlash * (0.4 + 0.6 * c1);

          vec2 plate = vec2(sampleUv.x,1.-sampleUv.y)*vec2(1024.,576.);
          vista += vec3(1.,.72,.34)*lightInfo.r*.45;
          if (plate.y<390.) {
            apartment(vista,plate,vec2(295.,227.),vec2(8.,18.),.27);
            apartment(vista,plate,vec2(344.,293.),vec2(8.,19.),.88);
            apartment(vista,plate,vec2(384.,351.),vec2(7.,18.),.46);
            apartment(vista,plate,vec2(420.,235.),vec2(6.,16.),.64);
            apartment(vista,plate,vec2(550.,300.),vec2(6.,12.),.08);
            apartment(vista,plate,vec2(769.,287.),vec2(12.,23.),.38);
            apartment(vista,plate,vec2(837.,359.),vec2(13.,22.),.82);
            apartment(vista,plate,vec2(909.,211.),vec2(13.,21.),.98);
          } else if (plate.x>475. && plate.x<704.) {
            // Portrait and tilted views can see below the photo. Keep the
            // traffic moving past that edge, rather than stretching a car.
            plate.y += max(0.,.006-vUv.y)*576.;
            car(vista,plate,fract(uTime/11.3+.28)*1.31,0.,lightInfo.g);
            car(vista,plate,fract(uTime/14.7+.019)*1.56,1.,lightInfo.g);
          }
          vista = mix(vec3(.004,.007,.011),vista,smoothstep(-.042,.042,vUv.y));

          // Atmospheric misty far-alley rain veil catching streetlamp halos & slate rooftops
          vec2 rUv = sampleUv * vec2(150.0, 14.0);
          rUv.x += sampleUv.y * 7.8;
          rUv.y += uTime * 13.5;
          vec2 rid = floor(rUv);
          vec2 rgv = fract(rUv);
          float rn = hash21(rid);
          float xShift = (hash21(rid + 7.1) - 0.5) * 0.55;
          float farStreak = (1.-smoothstep(0.,.044,abs(rgv.x - 0.5 - xShift)))
                          * smoothstep(0.0, 0.18, rgv.y) * (1.-smoothstep(.24,1.,rgv.y));
          farStreak *= step(0.56, rn);
          float litZone = clamp(0.32 + lightInfo.r * 2.6 + lightInfo.g * 0.85 + skyMask * 0.42, 0.28, 1.65);
          vista += mix(vec3(0.58, 0.76, 0.98), vec3(1.0, 0.86, 0.60), clamp(lightInfo.r * 1.8, 0.0, 1.0)) * farStreak * 0.22 * litZone;

          gl_FragColor = vec4(vista * vec3(0.76, 0.93, 1.20), 1.0);
        }
      `,
      toneMapped: false,
    });

    const cityDome = new THREE.Mesh(arcGeo, this.cityMat);
    cityDome.position.set(-0.10, 0.72, 0.95);
    this.exteriorScene.add(cityDome);

    // Three depth-layered wind-slanted 3D atmospheric rain curtains (clearly visible from overview, feathered & backlit!)
    const makeRainCurtainMat = (
      cols: number,
      rows: number,
      speed: number,
      slant: number,
      density: number,
      minW: number,
      maxW: number,
      alphaGain: number,
      seed: number,
    ) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uLights: { value: lightsTex },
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
          uniform float uTime;
          uniform sampler2D uLights;
          varying vec2 vUv;

          float hash21(vec2 p) {
            p = fract(p * vec2(127.1 + ${seed.toFixed(1)}, 311.7));
            p += dot(p, p + 34.5);
            return fract(p.x * p.y);
          }

          void main() {
            // Subtle wind-gust horizontal sway across the Parisian alley
            float gust = sin(uTime * 0.55 + vUv.y * 2.2) * 0.55;
            vec2 st = vUv * vec2(${cols.toFixed(1)}, ${rows.toFixed(1)});
            st.x += vUv.y * (${slant.toFixed(2)} + gust);
            st.y += uTime * ${speed.toFixed(2)};
            vec2 id = floor(st);
            vec2 gv = fract(st);
            float n = hash21(id);
            float xOff = (hash21(id + 13.7) - 0.5) * 0.66;
            float yOff = (hash21(id + 29.3) - 0.5) * 0.22;

            // Tapered natural falling raindrop streak: slightly brighter head at bottom (gv.y~0.18), soft fading tail upward!
            float w = mix(${minW.toFixed(4)}, ${maxW.toFixed(4)}, fract(n * 17.3));
            float dx = abs(gv.x - 0.5 - xOff);
            float core = smoothstep(w, 0.0, dx);
            float halo = smoothstep(w * 2.4, 0.0, dx) * 0.28;
            float yy = clamp(gv.y + yOff, 0.0, 1.0);
            float len = smoothstep(0.02, 0.16, yy) * pow(smoothstep(0.96, 0.16, yy), 0.72);
            float headBoost = 1.0 + 0.55 * exp(-pow((yy - 0.17) / 0.07, 2.0));
            float isLit = step(${(1.0 - density).toFixed(2)}, n);
            float streak = (core + halo) * len * headBoost * isLit;

            vec3 lInfo = texture2D(uLights, clamp(vUv, 0.01, 0.99)).rgb;
            float warmth = clamp(lInfo.r * 2.4, 0.0, 1.0);
            vec3 col = mix(vec3(0.62, 0.79, 0.99), vec3(1.0, 0.87, 0.62), warmth * 0.76);
            // Clearly visible cool moonlight silver rain across dark sky/rooftops + glowing golden sparkle near streetlamps!
            float brightness = ${alphaGain.toFixed(3)} * (0.46 + 1.15 * warmth + 0.34 * lInfo.b);
            gl_FragColor = vec4(col * brightness * streak, streak * brightness);
          }
        `,
      });

    this.rainSheetFarMat = makeRainCurtainMat(144, 10.8, 13.8, 6.4, 0.48, 0.017, 0.030, 0.38, 1.0);
    const rainFar = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.4), this.rainSheetFarMat);
    rainFar.position.set(-0.10, 0.86, -2.65);
    this.exteriorScene.add(rainFar);

    this.rainSheetMidMat = makeRainCurtainMat(108, 8.4, 17.2, 7.2, 0.42, 0.018, 0.032, 0.44, 4.1);
    const rainMid = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.7), this.rainSheetMidMat);
    rainMid.position.set(-0.10, 0.86, -1.98);
    this.exteriorScene.add(rainMid);

    this.rainSheetNearMat = makeRainCurtainMat(82, 6.4, 21.5, 8.0, 0.36, 0.020, 0.036, 0.48, 7.3);
    const rainNear = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.0), this.rainSheetNearMat);
    rainNear.position.set(-0.10, 0.86, -1.38);
    this.exteriorScene.add(rainNear);

    // --- 2. GPU 1024x1024 HalfFloat Optical Heightfield & 512x512 Persistent Damp-Trail RT ---
    this.dropHeightRT = new THREE.WebGLRenderTarget(1024, 1024, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.trailRT = new THREE.WebGLRenderTarget(512, 512, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.dropCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);

    // Instanced organic teardrop water-dome + live impact splash rings into 1024x1024 HalfFloat heightfield!
    // Packing: aDrop.w > 0 => teardrop stretchY; aDrop.w < 0 => live impact splash progress (-ageNorm in [-1, 0))!
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.dropInstData = new Float32Array(this.TOTAL_DROPS * 4);
    this.dropInstAttr = new THREE.InstancedBufferAttribute(this.dropInstData, 4);
    this.dropInstAttr.setUsage(THREE.DynamicDrawUsage);
    quadGeo.setAttribute('aDrop', this.dropInstAttr);

    this.dropMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aDrop; // xy=center in [0..1], z=radiusX, w>0 stretchY OR w<0 splash progress (-p)
        varying vec2 vLocal;
        varying float vMode;
        varying float vAmp;
        void main() {
          float rx = aDrop.z;
          vMode = aDrop.w;
          float ry = vMode >= 0.0 ? rx * max(1.0, vMode) : rx;
          vLocal = position.xy;
          vAmp = clamp(rx * 195.0, 0.28, 1.38);
          vec2 pos = aDrop.xy + vec2(position.x * rx, position.y * ry);
          gl_Position = projectionMatrix * vec4(pos, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vLocal;
        varying float vMode;
        varying float vAmp;
        void main() {
          if (vMode < 0.0) {
            // Live raindrop hitting glass: expanding capillary crown ripple + settling wet core!
            float p = clamp(-vMode, 0.0, 1.0);
            float d = length(vLocal);
            if (d >= 1.0) discard;
            float ringR = mix(0.18, 0.88, sqrt(p));
            float ringW = mix(0.24, 0.11, p);
            float ring = exp(-pow((d - ringR) / ringW, 2.0)) * (1.0 - p);
            // Tiny radial satellite micro-beads around impact rim
            float ang = atan(vLocal.y, vLocal.x);
            float crown = 0.65 + 0.35 * sin(ang * 5.0 + p * 8.0);
            float core = pow(max(0.0, 1.0 - d * d * 2.2), 1.4) * smoothstep(0.0, 0.35, p) * (1.0 - p * 0.55);
            float outH = (ring * crown * 0.95 + core * 0.72) * vAmp;
            float mask = clamp(ring * 1.1 + core * 0.95, 0.0, 1.0);
            // B channel carries transient splash highlight pulse for subtle rain-impact glint!
            gl_FragColor = vec4(outH, mask, ring * (1.0 - p) * 0.95, 1.0);
            return;
          }

          // Gravity teardrop profile: plump lower belly, tapered upper tail when sliding!
          float tailFactor = clamp((vMode - 1.08) * 0.74, 0.0, 0.46);
          float widthMod = 1.0 - tailFactor * (vLocal.y * 0.55 + 0.15);
          vec2 p = vec2(vLocal.x / max(widthMod, 0.35), vLocal.y);
          vec2 peakP = p + vec2(0.0, 0.14 * tailFactor);
          float r2 = dot(peakP, peakP);
          if (r2 >= 1.0) discard;
          float h = pow(1.0 - r2, 1.38) * vAmp;
          float wobble = 1.0 + 0.065 * sin(atan(p.y, p.x) * 3.0 + vMode * 5.0) * r2;
          float outH = h * wobble;
          float mask = smoothstep(1.0, 0.14, r2);
          gl_FragColor = vec4(outH, mask * 0.95, 0.0, 1.0);
        }
      `,
    });

    this.dropInstMesh = new THREE.InstancedMesh(quadGeo, this.dropMat, this.TOTAL_DROPS);
    this.dropInstMesh.frustumCulled = false;
    this.dropScene = new THREE.Scene();
    this.dropScene.add(this.dropInstMesh);

    // Persistent wiped-mist trail scene (1 faint fade quad + 210 sliding drop wake stamps)
    this.trailScene = new THREE.Scene();
    this.trailFadeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: { uDecay: { value: 0.011 } },
      vertexShader: `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        precision highp float;
        uniform float uDecay;
        void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uDecay); }
      `,
    });
    const fadeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.trailFadeMat);
    fadeQuad.frustumCulled = false;
    fadeQuad.renderOrder = 0;
    this.trailScene.add(fadeQuad);

    const trailQuadGeo = new THREE.PlaneGeometry(2, 2);
    this.trailInstData = new Float32Array(this.MAX_SLIDING * 4);
    this.trailInstAttr = new THREE.InstancedBufferAttribute(this.trailInstData, 4);
    this.trailInstAttr.setUsage(THREE.DynamicDrawUsage);
    trailQuadGeo.setAttribute('aTrail', this.trailInstAttr);

    const trailStampMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aTrail;
        varying vec2 vLocal;
        varying float vStr;
        void main() {
          vLocal = position.xy;
          vStr = aTrail.w;
          vec2 pos = aTrail.xy + position.xy * aTrail.z;
          gl_Position = projectionMatrix * vec4(pos, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec2 vLocal;
        varying float vStr;
        void main() {
          float r2 = dot(vLocal, vLocal);
          if (r2 >= 1.0 || vStr <= 0.001) discard;
          float w = pow(1.0 - r2, 1.55) * vStr;
          gl_FragColor = vec4(w, w, w, 1.0);
        }
      `,
    });
    this.trailInstMesh = new THREE.InstancedMesh(trailQuadGeo, trailStampMat, this.MAX_SLIDING);
    this.trailInstMesh.frustumCulled = false;
    this.trailInstMesh.renderOrder = 1;
    this.trailScene.add(this.trailInstMesh);

    this.seedInitialRaindrops();
    this.syncInstanceBuffers();

    // --- 3. Luminous Pure-Water Optical Glass Refraction Shader (ZERO dark pepper specks!) ---
    this.glassMat = new THREE.ShaderMaterial({
      uniforms: {
        uExterior: { value: this.exteriorRT.texture },
        uDropHeight: { value: this.dropHeightRT.texture },
        uTrail: { value: this.trailRT.texture },
        uResolution: { value: new THREE.Vector2(viewportW, viewportH) },
        uTime: { value: 0 },
        uLampMix: { value: 1.0 },
        uWindowZoom: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uExterior;
        uniform sampler2D uDropHeight;
        uniform sampler2D uTrail;
        uniform vec2 uResolution;
        uniform float uTime;
        uniform float uLampMix;
        uniform float uWindowZoom;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        vec3 sampleSoftMist(vec2 uv, float r) {
          vec3 acc = texture2D(uExterior, uv).rgb * 0.24;
          acc += texture2D(uExterior, clamp(uv + vec2( r,  0.0), 0.002, 0.998)).rgb * 0.11;
          acc += texture2D(uExterior, clamp(uv + vec2(-r,  0.0), 0.002, 0.998)).rgb * 0.11;
          acc += texture2D(uExterior, clamp(uv + vec2( 0.0,  r), 0.002, 0.998)).rgb * 0.11;
          acc += texture2D(uExterior, clamp(uv + vec2( 0.0, -r), 0.002, 0.998)).rgb * 0.11;
          float d = r * 0.707;
          acc += texture2D(uExterior, clamp(uv + vec2( d,  d), 0.002, 0.998)).rgb * 0.08;
          acc += texture2D(uExterior, clamp(uv + vec2(-d,  d), 0.002, 0.998)).rgb * 0.08;
          acc += texture2D(uExterior, clamp(uv + vec2( d, -d), 0.002, 0.998)).rgb * 0.08;
          acc += texture2D(uExterior, clamp(uv + vec2(-d, -d), 0.002, 0.998)).rgb * 0.08;
          return acc;
        }

        void main() {
          vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));

          // Central-difference surface slope from 1024x1024 HalfFloat optical water heightfield
          float texel = 1.0 / 1024.0;
          vec3 hC = texture2D(uDropHeight, vUv).rgb;
          float hL = texture2D(uDropHeight, vUv - vec2(texel, 0.0)).r;
          float hR = texture2D(uDropHeight, vUv + vec2(texel, 0.0)).r;
          float hD = texture2D(uDropHeight, vUv - vec2(0.0, texel)).r;
          float hU = texture2D(uDropHeight, vUv + vec2(0.0, texel)).r;

          // Smooth compressed outward water surface slope
          vec2 rawSlope = vec2(hL - hR, hD - hU) * 1.55;
          vec2 slope = rawSlope / (1.0 + length(rawSlope) * 0.52);
          float slopeMag = length(slope);
          float dropMask = smoothstep(0.025, 0.22, hC.g);
          float splashPulse = clamp(hC.b, 0.0, 1.0);
          float wetTrail = clamp(texture2D(uTrail, vUv).r * 1.60, 0.0, 1.0);

          // Convex water-lens refraction into live 3D recessed Parisian street + falling rain RT!
          float refractGain = mix(0.020, 0.032, uWindowZoom);
          vec2 refractUv = clamp(screenUv + slope * refractGain, 0.003, 0.997);
          vec3 sharpCol = texture2D(uExterior, refractUv).rgb;

          // Subtle real-lens chromatic edge dispersion on plump droplets
          if (dropMask > 0.16 && slopeMag > 0.10) {
            vec2 disp = slope * refractGain * 0.07;
            sharpCol.r = texture2D(uExterior, clamp(refractUv + disp, 0.003, 0.997)).r;
            sharpCol.b = texture2D(uExterior, clamp(refractUv - disp, 0.003, 0.997)).b;
          }

          // Cool condensation mist hugging the walnut window muntins + damp cold glass haze
          // WIPED CRYSTAL CLEAR inside every droplet, rain impact & sliding rivulet track!
          vec2 paneUv = fract(vUv * vec2(2.0, 2.0));
          vec2 paneEdge = min(paneUv, 1.0 - paneUv);
          float edgeFog = smoothstep(0.16, 0.0, min(paneEdge.x, paneEdge.y));
          float clearFactor = clamp(dropMask * 1.25 + wetTrail * 0.96, 0.0, 1.0);
          float mistAmount = (0.13 + edgeFog * 0.62) * (1.0 - clearFactor);

          vec3 col = sharpCol;
          if (mistAmount > 0.02) {
            float blurRad = 0.0020 + edgeFog * 0.0052;
            vec3 mistCol = sampleSoftMist(refractUv, blurRad);
            mistCol = mistCol * vec3(0.92, 0.96, 1.03) + vec3(0.007, 0.014, 0.025) * (0.30 + edgeFog);
            col = mix(col, mistCol, clamp(mistAmount * 0.74, 0.0, 0.78));
          }

          // CURE DARK PEPPER SPECKS: real convex water droplets focus sky + warm indoor lamp light
          // into a luminous inverted lower-belly crescent + crisp pinpoint sky/amber highlights!
          vec3 Ndrop = normalize(vec3(-slope * 1.08, 1.0));
          vec3 V = normalize(cameraPosition - vWorldPos);

          // Inverted-lens caustics: lower convex belly (slope.y < 0) focuses bright night sky & streetlamp glow!
          float lowerCrescent = clamp(-slope.y * 1.35, 0.0, 1.0) * dropMask;
          float upperRim = clamp(slope.y * 1.15, 0.0, 1.0) * dropMask;
          float skySpec = pow(max(dot(Ndrop, normalize(vec3(-0.22, 0.76, 0.61))), 0.0), 64.0) * dropMask;
          float warmSpec = pow(max(dot(Ndrop, normalize(vec3(-0.56, -0.34, 0.75))), 0.0), 34.0) * dropMask * uLampMix;
          float dropFres = pow(1.0 - max(Ndrop.z, 0.0), 2.8) * dropMask;

          // Bright translucent water transmission boost so drops NEVER read as dark ink dots over dark roofs!
          col = mix(col, col * 1.18 + vec3(0.026, 0.044, 0.072), dropMask * 0.34);
          col += vec3(0.68, 0.84, 1.0) * (lowerCrescent * 0.16 + skySpec * 0.34 + dropFres * 0.095);
          col += vec3(1.0, 0.80, 0.50) * (warmSpec * 0.25 + upperRim * 0.060 * uLampMix);

          // Live raindrop-striking-glass transient capillary flash (subtly catches rain impact on glass!)
          col += mix(vec3(0.64, 0.82, 1.0), vec3(1.0, 0.84, 0.58), uLampMix * 0.38) * splashPulse * 0.26;

          // Subtle glistening sheen along freshly wiped wet tracks
          col += vec3(0.55, 0.72, 0.92) * wetTrail * (1.0 - dropMask) * 0.016;

          // Subtle warm indoor brass-lamp reflection on inner glass surface (vanishes cleanly when lamp OFF!)
          float paneFres = 0.018 + 0.18 * pow(1.0 - max(dot(normalize(vWorldNormal), V), 0.0), 4.0);
          float lampGlowRefl = smoothstep(0.56, 0.04, vUv.x) * smoothstep(0.76, 0.10, vUv.y);
          col += vec3(1.0, 0.68, 0.30) * lampGlowRefl * uLampMix * 0.060 + vec3(0.14, 0.22, 0.36) * paneFres * 0.14;

          // Delicate contact AO right against the wooden mullions
          col *= mix(0.74, 1.0, smoothstep(0.0, 0.026, min(paneEdge.x, paneEdge.y)));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      toneMapped: false,
    });

    this.glassMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 1.72), this.glassMat);
    this.glassMesh.position.set(-0.10, 0.92, -1.035);
    this.glassMesh.name = 'Living_RainWindow_Glass';
  }

  private seedInitialRaindrops(): void {
    for (let i = 0; i < this.MAX_SLIDING; i++) {
      this.sliding.push(this.spawnDrop(Math.random()));
    }
    for (let i = 0; i < this.MAX_STATIC; i++) {
      const rx = Math.random();
      const ry = Math.random();
      const sizePow = Math.pow(Math.random(), 2.0);
      this.staticBeads.push({
        x: 0.015 + rx * 0.97,
        y: 0.015 + ry * 0.97,
        r: 0.0012 + sizePow * 0.0028,
        amp: 0.42 + sizePow * 0.46,
      });
    }
    for (let i = 0; i < this.MAX_WAKE; i++) {
      this.wakeBeads.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.0009 + Math.random() * 0.0012,
        amp: 0.30,
      });
    }
    for (let i = 0; i < this.MAX_IMPACTS; i++) {
      this.impacts.push({
        x: 0.03 + Math.random() * 0.94,
        y: 0.04 + Math.random() * 0.92,
        r: 0.0065 + Math.random() * 0.0055,
        age: Math.random() * 0.22,
        life: 0.18 + Math.random() * 0.08,
      });
    }
  }

  private spawnDrop(yInit = 1.02, xOverride?: number, rOverride?: number): SlidingDrop {
    const sizePow = Math.pow(Math.random(), 1.7);
    return {
      x: xOverride ?? 0.02 + Math.random() * 0.96,
      y: yInit,
      r: rOverride ?? 0.0020 + sizePow * 0.0038,
      vy: 0.0,
      vx: 0.0,
      wobblePhase: Math.random() * Math.PI * 2,
      stickTimer: Math.random() * 1.4,
      trailAccum: 0,
      amp: 0.70 + sizePow * 0.35,
    };
  }

  private triggerGlassImpact(): void {
    // Wind-driven raindrops strike all 4 panes continuously (slightly denser on upper 75% of window!)
    const ix = 0.025 + Math.random() * 0.95;
    const iy = 0.08 + Math.pow(Math.random(), 0.76) * 0.90;
    const imp = this.impacts[this.impactCursor];
    this.impactCursor = (this.impactCursor + 1) % this.MAX_IMPACTS;
    imp.x = ix;
    imp.y = iy;
    imp.r = 0.0068 + Math.random() * 0.0062;
    imp.age = 0;
    imp.life = 0.17 + Math.random() * 0.09;

    // Feed real rainwater volume onto the glass: grow a clinging bead or release a fresh sliding drop!
    const targetStatic = this.staticBeads[Math.floor(Math.random() * this.MAX_STATIC)];
    targetStatic.x = ix;
    targetStatic.y = iy;
    targetStatic.r = 0.0020 + Math.random() * 0.0022;

    // ~24% of heavier strikes immediately break surface tension and run down the pane!
    if (Math.random() < 0.24) {
      const slot = Math.floor(Math.random() * this.MAX_SLIDING);
      if (this.sliding[slot].vy < 0.015) {
        this.sliding[slot] = this.spawnDrop(iy, ix, 0.0036 + Math.random() * 0.0024);
        this.sliding[slot].stickTimer = 0.08;
        this.sliding[slot].vy = 0.028;
      }
    }
  }

  private stepPhysics(dt: number): void {
    // Continuous Felix-style raindrop impacts striking glass (~18 strikes/sec!)
    this.impactSpawnAccum += dt * 18.5;
    while (this.impactSpawnAccum >= 1.0) {
      this.impactSpawnAccum -= 1.0;
      this.triggerGlassImpact();
    }
    for (let i = 0; i < this.MAX_IMPACTS; i++) {
      const imp = this.impacts[i];
      if (imp.age < imp.life) {
        imp.age += dt;
      }
    }

    // Slowly condense tiny static beads
    for (let i = 0; i < this.staticBeads.length; i++) {
      const b = this.staticBeads[i];
      b.r = Math.min(0.0046, b.r + dt * 0.000055 * (0.3 + (i % 5) * 0.2));
    }

    for (let i = 0; i < this.sliding.length; i++) {
      const d = this.sliding[i];
      d.r = Math.min(0.0082, d.r + dt * 0.00018);

      if (d.stickTimer > 0) {
        d.stickTimer -= dt;
        d.vy *= 0.82;
      } else {
        const mass = Math.max(0, (d.r - 0.0026) * 76.0);
        const targetVy = 0.016 + mass * 0.28;
        d.vy += (targetVy - d.vy) * Math.min(1, dt * 4.5);
        d.wobblePhase += dt * (4.0 + d.r * 215.0);
        d.vx = Math.sin(d.wobblePhase) * 0.0085 + Math.cos(d.wobblePhase * 0.47) * 0.0040;

        d.y -= d.vy * dt;
        d.x = Math.max(0.012, Math.min(0.988, d.x + d.vx * dt));

        d.r = Math.max(0.0021, d.r - d.vy * dt * 0.0026);
        if (d.vy > 0.018) {
          d.trailAccum += d.vy * dt;
          if (d.trailAccum > 0.010) {
            d.trailAccum = 0;
            const wb = this.wakeBeads[this.wakeCursor];
            this.wakeCursor = (this.wakeCursor + 1) % this.MAX_WAKE;
            wb.x = d.x + (Math.random() - 0.5) * d.r * 0.55;
            wb.y = Math.min(0.99, d.y + d.r * 1.45);
            wb.r = 0.0010 + Math.random() * Math.min(0.0019, d.r * 0.38);
            wb.amp = 0.46;
          }
        }

        if (Math.random() < dt * 0.48 && d.r < 0.0046) {
          d.stickTimer = 0.28 + Math.random() * 1.25;
        }
      }

      // Volume-conserving coalescence with static beads
      for (let j = 0; j < this.staticBeads.length; j++) {
        const b = this.staticBeads[j];
        const dx = d.x - b.x;
        const dy = d.y - b.y;
        const hitR = d.r + b.r * 0.95;
        if (dx * dx + dy * dy < hitR * hitR) {
          d.r = Math.min(0.0086, Math.cbrt(d.r * d.r * d.r + b.r * b.r * b.r));
          d.stickTimer = 0;
          b.x = 0.015 + Math.random() * 0.97;
          b.y = 0.015 + Math.random() * 0.97;
          b.r = 0.0012;
        }
      }

      // Coalescence between sliding drops
      for (let j = i + 1; j < this.sliding.length; j++) {
        const o = this.sliding[j];
        const dx = d.x - o.x;
        const dy = d.y - o.y;
        const hitR = (d.r + o.r) * 0.88;
        if (dx * dx + dy * dy < hitR * hitR) {
          d.r = Math.min(0.0090, Math.cbrt(d.r * d.r * d.r + o.r * o.r * o.r));
          d.vy = Math.max(d.vy, o.vy) * 1.22;
          d.stickTimer = 0;
          this.sliding[j] = this.spawnDrop(0.55 + Math.random() * 0.46);
        }
      }

      if (d.y < -0.03) {
        this.sliding[i] = this.spawnDrop(0.75 + Math.random() * 0.27);
      }
    }
  }

  private syncInstanceBuffers(): void {
    let idx = 0;
    for (let i = 0; i < this.MAX_SLIDING; i++) {
      const d = this.sliding[i];
      const stretch = 1.12 + Math.min(1.05, d.vy * 4.8);
      this.dropInstData[idx * 4] = d.x;
      this.dropInstData[idx * 4 + 1] = d.y;
      this.dropInstData[idx * 4 + 2] = d.r;
      this.dropInstData[idx * 4 + 3] = stretch;

      this.trailInstData[i * 4] = d.x;
      this.trailInstData[i * 4 + 1] = d.y;
      this.trailInstData[i * 4 + 2] = d.r * 1.45;
      this.trailInstData[i * 4 + 3] = d.vy > 0.014 ? 0.62 : 0.0;
      idx++;
    }
    for (let i = 0; i < this.MAX_STATIC; i++) {
      const b = this.staticBeads[i];
      this.dropInstData[idx * 4] = b.x;
      this.dropInstData[idx * 4 + 1] = b.y;
      this.dropInstData[idx * 4 + 2] = b.r;
      this.dropInstData[idx * 4 + 3] = 1.04;
      idx++;
    }
    for (let i = 0; i < this.MAX_WAKE; i++) {
      const w = this.wakeBeads[i];
      this.dropInstData[idx * 4] = w.x;
      this.dropInstData[idx * 4 + 1] = w.y;
      this.dropInstData[idx * 4 + 2] = w.r;
      this.dropInstData[idx * 4 + 3] = 1.06;
      idx++;
    }
    for (let i = 0; i < this.MAX_IMPACTS; i++) {
      const imp = this.impacts[i];
      const alive = imp.age < imp.life;
      this.dropInstData[idx * 4] = imp.x;
      this.dropInstData[idx * 4 + 1] = imp.y;
      this.dropInstData[idx * 4 + 2] = alive ? imp.r : 0.0;
      this.dropInstData[idx * 4 + 3] = alive ? -Math.max(0.01, imp.age / imp.life) : 1.0;
      idx++;
    }
    this.dropInstAttr.needsUpdate = true;
    this.trailInstAttr.needsUpdate = true;
  }

  public resize(viewportW: number, viewportH: number): void {
    const rtW = Math.max(640, Math.min(1024, Math.round(viewportW * 0.72)));
    const rtH = Math.max(360, Math.min(576, Math.round(viewportH * 0.72)));
    this.exteriorRT.setSize(rtW, rtH);
    this.exteriorInitialized = false;
  }

  public update(
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
    elapsed: number,
    dt: number,
    lampMix: number,
    windowZoom: number,
    parallaxX: number,
    parallaxY: number,
    reducedMotion: boolean,
    windowVisible = true,
    highCadence = false,
  ): void {
    const time = reducedMotion ? 0 : elapsed;
    const pX = reducedMotion ? 0 : parallaxX;
    const pY = reducedMotion ? 0 : parallaxY;
    this.cityMat.uniforms.uTime.value = time;
    this.cityMat.uniforms.uParallax.value.set(pX, pY);
    this.rainSheetFarMat.uniforms.uTime.value = time;
    this.rainSheetMidMat.uniforms.uTime.value = time;
    this.rainSheetNearMat.uniforms.uTime.value = time;

    renderer.getDrawingBufferSize(this.drawSize);
    this.glassMat.uniforms.uResolution.value.copy(this.drawSize);
    this.glassMat.uniforms.uTime.value = time;
    this.glassMat.uniforms.uLampMix.value = lampMix;
    this.glassMat.uniforms.uWindowZoom.value = windowZoom;

    if (!windowVisible && this.trailInitialized && this.exteriorInitialized) {
      return;
    }

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;

    let needsDropRender = !this.trailInitialized;
    if (!reducedMotion && windowVisible) {
      this.simAccum += dt;
      if (this.simAccum >= 1 / 30) {
        const stepDt = Math.min(0.06, this.simAccum);
        this.simAccum = 0;
        this.stepPhysics(stepDt);
        this.syncInstanceBuffers();
        this.trailFadeMat.uniforms.uDecay.value = Math.min(0.055, stepDt * 0.115);
        needsDropRender = true;
      }
    }

    if (needsDropRender) {
      renderer.autoClear = true;
      renderer.setRenderTarget(this.dropHeightRT);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(this.dropScene, this.dropCam);

      renderer.setRenderTarget(this.trailRT);
      if (!this.trailInitialized) {
        renderer.setClearColor(0x000000, 1);
        renderer.clear();
        this.trailInitialized = true;
      }
      renderer.autoClear = false;
      renderer.render(this.trailScene, this.dropCam);
    }

    const parallaxChanged =
      !Number.isFinite(this.lastParallaxX) ||
      Math.abs(pX - this.lastParallaxX) + Math.abs(pY - this.lastParallaxY) > 0.004;
    const needsExteriorRender =
      !this.exteriorInitialized || highCadence || needsDropRender || parallaxChanged;
    if (needsExteriorRender) {
      this.lastParallaxX = pX;
      this.lastParallaxY = pY;
      this.exteriorInitialized = true;
      renderer.autoClear = true;
      renderer.setRenderTarget(this.exteriorRT);
      renderer.clear();
      renderer.render(this.exteriorScene, camera);
    }

    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
  }

  public dispose(): void {
    this.exteriorRT.dispose();
    this.dropHeightRT.dispose();
    this.trailRT.dispose();
    this.cityMat.dispose();
    this.rainSheetNearMat.dispose();
    this.rainSheetMidMat.dispose();
    this.rainSheetFarMat.dispose();
    this.dropMat.dispose();
    this.trailFadeMat.dispose();
    this.glassMat.dispose();
    this.dropInstMesh.geometry.dispose();
    this.trailInstMesh.geometry.dispose();
    this.exteriorScene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.glassMesh.geometry.dispose();
  }
}

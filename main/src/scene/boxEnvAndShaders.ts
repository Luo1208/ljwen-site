import * as THREE from 'three';
import { fetchBlobResilient } from '../lib/resilientFetch';

export interface CyclesLightmapUniforms {
  uCabinetFill: { value: number };
  uShelfLight: { value: THREE.Vector2 };
  uRadioSpill: { value: THREE.Vector4[] };
  uInspectLight: { value: THREE.Vector4 };
  uLmWarm: { value: THREE.Texture };
  uLmCold: { value: THREE.Texture };
  uLampMix: { value: number };
  uBakeGain: { value: number };
  uSpecOccStrength: { value: number };
}

export interface BoxEnvUniforms {
  uLampMix: { value: number };
  uSpecOccStrength: { value: number };
}

/**
 * Decode V10 1024x512 power-law HDR Cycles 360° equirectangular panorama WebP (`MAX_SCALE = 18.0, GAMMA = 2.8`)
 * into a true HalfFloat linear PMREM environment map aligned 1:1 with Three.js room axes!
 */
export async function loadCyclesHDRItoPMREM(
  renderer: THREE.WebGLRenderer,
  url: string,
): Promise<{ envTex: THREE.Texture; transferBytes: number }> {
  const blob = await fetchBlobResilient(url);
  const transferBytes = blob.size;
  const start = performance.now();
  const bmp = await createImageBitmap(blob);
  const decoded = performance.now();

  const w = bmp.width;
  const h = bmp.height;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();

  const rgba = ctx.getImageData(0, 0, w, h).data;
  const halfData = new Uint16Array(w * h * 4);
  const oneHalf = THREE.DataUtils.toHalfFloat(1.0);
  const MAX_SCALE = 18.0;
  const GAMMA = 2.8;
  // The source is 8-bit. Compute the 256 possible half floats once per probe.
  const linear = Uint16Array.from({ length: 256 }, (_, i) =>
    THREE.DataUtils.toHalfFloat(Math.pow(i / 255, GAMMA) * MAX_SCALE));
  const shiftX = Math.floor(w / 4); // Align Blender +Y center -> Three.js -Z front window (`dstU=0.25 <- srcU=0.50`)

  for (let dstY = 0; dstY < h; dstY++) {
    const srcY = h - 1 - dstY;
    const dstRow = dstY * w;
    const srcRow = srcY * w;
    for (let dstX = 0; dstX < w; dstX++) {
      const srcX = (dstX + shiftX) % w;
      const si = (srcRow + srcX) * 4;
      const di = (dstRow + dstX) * 4;
      halfData[di] = linear[rgba[si]];
      halfData[di + 1] = linear[rgba[si + 1]];
      halfData[di + 2] = linear[rgba[si + 2]];
      halfData[di + 3] = oneHalf;
    }
  }

  const equirect = new THREE.DataTexture(halfData, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.LinearSRGBColorSpace;
  equirect.minFilter = THREE.LinearFilter;
  equirect.magFilter = THREE.LinearFilter;
  equirect.flipY = false;
  equirect.needsUpdate = true;

  const converted = performance.now();
  renderer.initTexture(equirect);
  const uploaded = performance.now();
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(equirect);
  for (const [label, from, to] of [
    ['decode', start, decoded], ['convert', decoded, converted],
    ['upload-submit', converted, uploaded], ['pmrem-submit', uploaded, performance.now()],
  ] as const) performance.measure(`${url}:${label}`, { start: from, end: to });
  equirect.dispose();
  pmrem.dispose();
  cv.width = 1;
  cv.height = 1;

  return { envTex: rt.texture, transferBytes };
}

// r187 PMREMs are prefiltered cubemaps. Sample both only while the lamp changes.
export function blendStudyReflections(
  scene: THREE.Scene,
  warmUniform: { value: THREE.Texture },
  lamp: { value: number },
) {
  const chunk = THREE.ShaderChunk.envmap_physical_pars_fragment;
  if (!chunk.includes('textureLod( envMap,')) throw new Error('Unexpected PMREM shader');
  const mixed = `
    uniform samplerCube uWarmProbe;
    uniform float uReflectionMix;
    vec4 studyProbe(samplerCube cold, vec3 dir, float lod) {
      vec4 value = vec4(0.);
      if (uReflectionMix < 0.998) value = textureLod(cold,dir,lod);
      if (uReflectionMix > 0.002) value = mix(value,textureLod(uWarmProbe,dir,lod),uReflectionMix);
      return value;
    }
    ${chunk.replaceAll('textureLod( envMap,', 'studyProbe( envMap,')}`;
  const seen = new Set<THREE.Material>();
  scene.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!(mat instanceof THREE.MeshStandardMaterial) || mat.envMap || seen.has(mat)) continue;
      seen.add(mat);
      const original = mat.onBeforeCompile;
      const key = mat.customProgramCacheKey();
      mat.customProgramCacheKey = () => `${key}:study-probes`;
      mat.onBeforeCompile = (shader, renderer) => {
        original.call(mat, shader, renderer);
        shader.uniforms.uWarmProbe = warmUniform;
        shader.uniforms.uReflectionMix = lamp;
        shader.fragmentShader = shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>', mixed);
      };
    }
  });
}

/**
 * V10 Cycles-Matched Dual-Atlas Lightmap Shader Injection:
 * - Decodes 2048x2048 power-law HDR Cycles OptiX GI (`MAX_SCALE=5.0, GAMMA=2.6`) on `uv1`
 * - Multiplies diffuse by `(1.0 - material.metalness)` (Three.js r184 requirement)
 * - Felix-inspired directional normal micro-relief (`lkTurn`) restores wood grain, leather & linen tactility!
 * - Surgically removes global `metalFloor=0.86` so shadowed metallic surfaces (`Monitor_Shelf_Tray`) NEVER glow blue,
 *   while giving 24K Ballon d'Or, glossy espresso-copper desk lamp shade, and alpaca-silver Mate Virola authentic sheen!
 * - Rich Stage 1 V8 chiaroscuro depth for BOTH warm 2700K golden shelter and deep Prussian midnight cold rain!
 */
export function injectCyclesDualLightmap(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  uniforms: CyclesLightmapUniforms,
  opts: {
    atlasTag?: string;
    bakeGainMul?: number;
    fadeAlpha?: { value: number };
    isDeskShade?: boolean;
    isCopperShade?: boolean;
    isFloorShade?: boolean;
    isCabLed?: boolean;
    isFoilPoster?: boolean;
    isCatFur?: boolean;
    isGoldTrophy?: boolean;
    isEngravedGoldDecal?: boolean;
    isMateVirola?: boolean;
    isPaper?: boolean;
    isFeltPad?: boolean;
  } = {},
): void {
  const gainMul = opts.bakeGainMul ?? 1.0;
  const fadeAlpha = opts.fadeAlpha ?? { value: 1.0 };
  const flags0 = new THREE.Vector4(
    opts.isDeskShade ? 1.0 : 0.0,
    opts.isCopperShade ? 1.0 : 0.0,
    opts.isFloorShade ? 1.0 : 0.0,
    opts.isCabLed ? 1.0 : 0.0,
  );
  const flags1 = new THREE.Vector4(
    opts.isFoilPoster ? 1.0 : 0.0,
    opts.isCatFur ? 1.0 : 0.0,
    opts.isGoldTrophy ? 1.0 : 0.0,
    opts.isEngravedGoldDecal ? 1.0 : 0.0,
  );
  const flags2 = new THREE.Vector4(
    opts.isMateVirola ? 1.0 : 0.0,
    opts.isPaper ? 1.0 : 0.0,
    opts.isFeltPad ? 1.0 : 0.0,
    0.0,
  );

  // One shared program key across all Cycles-baked materials (flags/gains are uniforms).
  mat.customProgramCacheKey = () => 'ljwen_v15a_lm';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLmWarm = uniforms.uLmWarm;
    shader.uniforms.uRadioSpill = uniforms.uRadioSpill;
    shader.uniforms.uInspectLight = uniforms.uInspectLight;
    shader.uniforms.uCabinetFill = uniforms.uCabinetFill;
    shader.uniforms.uShelfLight = uniforms.uShelfLight;
    shader.uniforms.uLmCold = uniforms.uLmCold;
    shader.uniforms.uLampMix = uniforms.uLampMix;
    shader.uniforms.uBakeGain = uniforms.uBakeGain;
    shader.uniforms.uSpecOccStrength = uniforms.uSpecOccStrength;
    shader.uniforms.uGainMul = { value: gainMul };
    shader.uniforms.uFadeAlpha = fadeAlpha;
    shader.uniforms.uLmFlags0 = { value: flags0 };
    shader.uniforms.uLmFlags1 = { value: flags1 };
    shader.uniforms.uLmFlags2 = { value: flags2 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 uv1;
        varying vec2 vLmUv;
        varying vec2 vDecalUv;
        varying vec3 vLmLocalPos;
        varying vec3 vLmWorldPos;
        varying vec3 vLmWorldNorm;
        varying vec3 vLmViewNorm;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vLmUv = uv1;
        vDecalUv = uv;
        vLmLocalPos = position;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vLmWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vLmWorldNorm = normalize(mat3(modelMatrix) * objectNormal);
        vLmViewNorm = normalize(normalMatrix * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vLmUv;
        varying vec2 vDecalUv;
        varying vec3 vLmLocalPos;
        varying vec3 vLmWorldPos;
        varying vec3 vLmWorldNorm;
        varying vec3 vLmViewNorm;
        uniform vec4 uRadioSpill[2];
        uniform vec4 uInspectLight;
        uniform float uCabinetFill;
        uniform vec2 uShelfLight;
        uniform sampler2D uLmWarm;
        uniform sampler2D uLmCold;
        uniform float uLampMix;
        uniform float uBakeGain;
        uniform float uSpecOccStrength;
        uniform float uGainMul;
        uniform float uFadeAlpha;
        uniform vec4 uLmFlags0;
        uniform vec4 uLmFlags1;
        uniform vec4 uLmFlags2;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (uFadeAlpha < 0.995) {
          ivec2 bp = ivec2(mod(gl_FragCoord.xy, 4.0));
          int bIdx = bp.y * 4 + bp.x;
          float bayer = float(
            bIdx == 0 ? 0 : bIdx == 1 ? 8 : bIdx == 2 ? 2 : bIdx == 3 ? 10 :
            bIdx == 4 ? 12 : bIdx == 5 ? 4 : bIdx == 6 ? 14 : bIdx == 7 ? 6 :
            bIdx == 8 ? 3 : bIdx == 9 ? 11 : bIdx == 10 ? 1 : bIdx == 11 ? 9 :
            bIdx == 12 ? 15 : bIdx == 13 ? 7 : bIdx == 14 ? 13 : 5
          ) / 16.0;
          if (uFadeAlpha <= bayer) discard;
        }
        if (uLmFlags1.w > 0.5) {
          // Dissolve un-engraved gold patch background so ONLY chiseled antique-gold strokes render seamlessly on the 24K sphere!
          float etchAlpha = smoothstep(0.76, 0.34, diffuseColor.r);
          float edgeMask =
            smoothstep(0.03, 0.12, vDecalUv.x) * smoothstep(0.97, 0.88, vDecalUv.x) *
            smoothstep(0.03, 0.12, vDecalUv.y) * smoothstep(0.97, 0.88, vDecalUv.y);
          diffuseColor.a *= etchAlpha * edgeMask;
          if (diffuseColor.a < 0.02) discard;
        }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          float isDeskShade = uLmFlags0.x;
          float isCopperShade = uLmFlags0.y;
          float isFloorShade = uLmFlags0.z;
          float isCabLed = uLmFlags0.w;
          float isFoilPoster = uLmFlags1.x;
          float isCatFur = uLmFlags1.y;
          float isGoldTrophy = uLmFlags1.z;
          float isMateVirola = uLmFlags2.x;
          float isPaper = uLmFlags2.y;
          float isFeltPad = uLmFlags2.z;

          // Decode power-law HDR Cycles OptiX GI (MAX_SCALE = 5.0, GAMMA = 2.6)
          vec3 lmW = pow(max(texture2D(uLmWarm, vLmUv).rgb, vec3(0.0)), vec3(2.6)) * 5.0;
          vec3 lmC = pow(max(texture2D(uLmCold, vLmUv).rgb, vec3(0.0)), vec3(2.6)) * 5.0;
          // V15A: Preserve cozy dark-sanctuary envelope of after-warm-seat while curing copper-shade crush & paper blowout!
          vec3 pool = (vLmWorldPos - vec3(-0.46, 0.09, 0.10)) * vec3(2.35, 2.15, 1.98);
          vec3 desk = (vLmWorldPos - vec3(0.14, 0.08, 0.02)) * vec3(1.04, 3.2, 1.7);
          float lamp = exp2(-dot(pool,pool) * 1.38);
          float bounce = exp2(-dot(desk,desk));
          float gallery = smoothstep(1.2, 2.1, abs(vLmWorldPos.x));
          float high = smoothstep(0.13, 0.69, vLmWorldPos.y) * (1.0 - gallery);
          float highSuppress = mix(high, 0.0, isCopperShade);
          float warmth = min(1.12, 0.066 + 0.74 * lamp + 0.59 * bounce + 0.46 * gallery);
          vec3 warm = lmW * warmth * vec3(1.10, 0.94, 0.74) * mix(1.0, 0.10, highSuppress);
          warm += lmC * (1.0 - min(1.0, warmth)) * vec3(0.31, 0.49, 0.74);
          vec3 rawIrr = mix(lmC, warm, uLampMix);

          // Rich Stage 1 V8 chiaroscuro contrast curve (cures flat washed-out gray shadows!)
          float gammaContrast = mix(1.20, 1.13, uLampMix);
          vec3 irr = pow(max(rawIrr, vec3(0.0)), vec3(gammaContrast)) * uBakeGain * uGainMul;

          // Gentle luminance-preserving filmic shoulder on warm-lit desk paper (keeps warm 2700K parchment hue while saving ink & pen shadows!)
          if (isPaper > 0.5) {
            float paperPeak = dot(irr, vec3(0.2126, 0.7152, 0.0722));
            irr /= (1.0 + paperPeak * 0.44 * uLampMix);
          }

          // Felix-inspired directional normal micro-relief (restores wood grain, leather & linen tactility!)
          vec3 keyLightPos = mix(vec3(-0.10, 0.96, -1.06), vec3(-0.418, 0.36, -0.07), uLampMix);
          vec3 toKeyWorld = normalize(keyLightPos - vLmWorldPos);
          float facingKey = smoothstep(0.02, 0.55, dot(normalize(vLmWorldNorm), toKeyWorld));
          vec3 microDelta = geometryNormal - normalize(vLmViewNorm);
          vec3 toKeyView = normalize((viewMatrix * vec4(toKeyWorld, 0.0)).xyz);
          float microRelief = clamp(1.0 + dot(microDelta, toKeyView) * mix(0.45, 0.85, uLampMix) * facingKey, 0.78, 1.24);
          irr *= microRelief;
          // The cold bake already contains the amber and red pools. Pull their
          // colour out of the shelf as the corresponding sources go dark.
          if (vLmWorldPos.x > 1.32 && (uShelfLight.x + uShelfLight.y) > .001) {
            float wick = 1. - smoothstep(.23, .57, distance(vLmWorldPos, vec3(1.73,.59,.25)));
            float splitLight = 1. - smoothstep(.21, .53, distance(vLmWorldPos, vec3(1.75,.98,-.65)));
            float shadow = max(wick * uShelfLight.x, splitLight * uShelfLight.y);
            irr = mix(irr, min(irr, vec3(.022,.035,.062)), shadow);
          }
          // The bake overrides direct diffuse. Reintroduce just the nearby filament's
          // grazing red bounce on plaster, picture mouldings, sockets and hanging wire.
          if (uRadioSpill[0].w > .001 && vLmWorldPos.x < -1.7) {
            for (int j=0; j<2; j++) {
              vec3 ray = uRadioSpill[j].xyz - vLmWorldPos;
              float falloff = 1.0 / (1.0 + dot(ray, ray) * 58.);
              float facing = max(0.0, dot(normalize(vLmWorldNorm), normalize(ray)));
              irr += vec3(1., .002, .005) * (falloff * (.09 + facing) * uRadioSpill[j].w);
            }
          }
          // The cabinet strips run along the top front edge of each bay.
          // The baked diffuse pass otherwise removes all of their light.
          if (uCabinetFill > .001 && vLmWorldPos.x < -1.90) {
            vec3 delta = abs(vLmWorldPos - vec3(-2.16, -.19, .54));
            float mask = 1. - smoothstep(.85, 1., max(max(delta.x / .25, delta.y / .24), delta.z / .68));
            vec2 toStrip = vec2(-1.984, -.036) - vLmWorldPos.xy;
            float facing = max(0., dot(normalize(vLmWorldNorm).xy, normalize(toStrip + .0001)));
            irr += vec3(1., .80, .60) * (mask * uCabinetFill * (.06 + .42 * facing));
          }
          // Soft local museum reading pool ONLY when focused on Pinboard / Starry Night (strictly 0 in overview!)
          if (uInspectLight.w > 0.001) {
            vec3 iRay = uInspectLight.xyz - vLmWorldPos;
            float iFalloff = 1.0 / (1.0 + dot(iRay, iRay) * 5.2);
            float iFacing = max(0.0, dot(normalize(vLmWorldNorm), normalize(iRay)));
            irr += vec3(1.0, 0.86, 0.66) * (iFalloff * (0.20 + 0.80 * iFacing) * uInspectLight.w);
          }

          // Replace flat real-time diffuse with 8-bounce Cycles GI (r184: explicit 1-metalness multiply!)
          reflectedLight.directDiffuse = vec3(0.0);
          vec3 baseDiffuse = material.diffuseColor;
          if (isFeltPad > 0.5) {
            baseDiffuse *= mix(0.84, 0.76, uLampMix);
          }
          reflectedLight.indirectDiffuse = baseDiffuse * (1.0 - material.metalness) * irr;

          // Physically faithful Specular Occlusion (NO global metalFloor=0.86 leaking bright blue under monitor shelf!)
          float irrLuma = dot(irr, vec3(0.2126, 0.7152, 0.0722));
          float soDielectric = clamp(irrLuma * 2.15, 0.06, 1.0);
          float soMetal = clamp(irrLuma * 2.85, 0.08, 1.0);
          float soBase = mix(soDielectric, soMetal, material.metalness);

          // Surgical specular floors ONLY for actively lit hero reflective focal props
          float heroFloor = 0.0;
          if (isGoldTrophy > 0.5) heroFloor = mix(0.28, 0.84, uLampMix);
          else if (isCopperShade > 0.5) heroFloor = mix(0.10, 0.88, uLampMix);
          else if (isMateVirola > 0.5) heroFloor = mix(0.42, 0.78, uLampMix);
          else if (isFoilPoster > 0.5) heroFloor = 0.64;

          float so = max(mix(1.0, soBase, uSpecOccStrength), heroFloor);
          if (isFeltPad > 0.5) so *= 0.42;
          float specBoost = isGoldTrophy > 0.5
            ? mix(0.95, 1.42, uLampMix)
            : isCopperShade > 0.5
              ? mix(0.96, 1.56, uLampMix)
              : isMateVirola > 0.5
                ? 1.15
                : 1.0;

          reflectedLight.indirectSpecular *= so * specBoost;
          reflectedLight.directSpecular *= mix(1.0, 0.34, highSuppress * (1.0 - material.metalness) * uLampMix);
          if (isCopperShade > 0.5) {
            // Razor-thin warm brass-lip glint ONLY on the bottom 1.2cm rolled rim (100% solid dark spun copper above!)
            float lip = 1.0 - smoothstep(0.288, 0.304, vLmWorldPos.y);
            totalEmissiveRadiance += vec3(0.34, 0.13, 0.025) * lip * lip * uLampMix;
          }
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= so * specBoost;
          #endif
          #ifdef USE_SHEEN
            // V15A Critical Fix: Occlude KHR_materials_sheen so cat fur & fabrics NEVER self-glow like translucent jelly!
            sheenSpecularIndirect *= so * mix(0.18, 0.44, uLampMix);
            sheenSpecularDirect *= mix(0.12, 0.38, uLampMix) * clamp(irrLuma * 2.4, 0.05, 1.0);
          #endif

          // V15A Grounded Sleeping Tabby Cat: true world-Y cushion contact shadow + crisp ginger stripes + light-gated micro fur rim!
          if (isCatFur > 0.5) {
            float ndv = clamp(dot(normalize(geometryNormal), normalize(geometryViewDir)), 0.0, 1.0);
            float rim = pow(1.0 - ndv, 3.6);
            vec3 furSheen = mix(vec3(0.26, 0.40, 0.62), vec3(0.98, 0.66, 0.34), uLampMix);
            vec3 catTint = pow(max(material.diffuseColor, vec3(0.0)), vec3(1.26));
            // Exact world-Y height above indented mid-century leather cushion (V15B seated 7.5mm deeper!)
            float seatContact = smoothstep(-0.460, -0.330, vLmWorldPos.y);
            float bellyAo = mix(0.46, 1.0, seatContact);
            reflectedLight.indirectDiffuse = catTint * irr * bellyAo;
            reflectedLight.indirectDiffuse += furSheen * rim * mix(0.020, 0.055, uLampMix) * smoothstep(0.03, 0.36, irrLuma) * seatContact;
          }

          // Translucent glowing copper desk lamp inner cone (switches cleanly OFF with lamp!)
          if (isDeskShade > 0.5) {
            reflectedLight.indirectDiffuse *= 0.30;
            totalEmissiveRadiance = vec3(1.0, 0.70, 0.33) * (2.05 * uLampMix);
          }
          // Floor lamp warm-linen drum shade with broad, natural woven diffusion (zero hard white horizontal band!)
          if (isFloorShade > 0.5) {
            float yn = clamp((vLmLocalPos.y + 0.165) / 0.33, 0.0, 1.0);
            float core = exp(-pow((yn - 0.45) / 0.62, 2.0));
            float linenGrain = 0.965 + 0.035 * sin(vLmWorldPos.y * 340.0) * cos((vLmWorldPos.x + vLmWorldPos.z) * 260.0);
            vec3 shadeGrad = mix(vec3(0.44, 0.26, 0.13), vec3(0.98, 0.74, 0.44), core) * linenGrain;
            reflectedLight.indirectDiffuse *= mix(1.0, 0.36, uLampMix);
            totalEmissiveRadiance = shadeGrad * (0.94 * uLampMix);
          }
          // 3400K neutral-warm glass shoe cabinet LED strips
          if (isCabLed > 0.5) {
            totalEmissiveRadiance = vec3(1.0, 0.88, 0.74) * (2.45 * uLampMix);
          }
        }`,
      );
  };
}

/**
 * Anti-plasticity Spatial Specular Occlusion + Cozy Bounced Indirect Light
 * for purely dynamic real-time PBR props (`round_spectacles`, `Trionda2026` floor ball, `Bike_RearWheel`).
 */
export function enhanceDynamicPropMaterial(
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  sharedUniforms: BoxEnvUniforms,
  opts: { specOcc?: number; warmBounce?: number } = {},
): void {
  const specOcc = opts.specOcc ?? 0.80;
  const warmBounce = opts.warmBounce ?? 0.20;

  mat.customProgramCacheKey = () => 'ljwen_v10_dynprop';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLampMix = sharedUniforms.uLampMix;
    shader.uniforms.uSpecOccStrength = sharedUniforms.uSpecOccStrength;
    shader.uniforms.uDynSpecOcc = { value: specOcc };
    shader.uniforms.uDynWarmBounce = { value: warmBounce };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPropWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vPropWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPropWorldPos;
        uniform float uLampMix;
        uniform float uSpecOccStrength;
        uniform float uDynSpecOcc;
        uniform float uDynWarmBounce;`,
      )
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
        {
          float deskDist = length(vPropWorldPos - vec3(-0.37, 0.35, -0.07));
          float floorLDist = length(vPropWorldPos - vec3(-1.58, 1.15, -0.42));
          float warmFill = (exp(-deskDist * 0.78) * 0.45 + exp(-floorLDist * 0.42) * 0.34) * uLampMix;
          vec3 cozyIndirect = vec3(1.0, 0.69, 0.38) * warmFill * uDynWarmBounce;
          vec3 coldIndirect = vec3(0.24, 0.39, 0.66) * 0.075 * (1.0 - uLampMix * 0.55);
          // Warm oak floor bounce + contact grounding near floor level (-0.77m)
          float floorContact = smoothstep(-0.775, -0.640, vPropWorldPos.y);
          vec3 floorBounce = vec3(0.32, 0.18, 0.09) * (1.0 - floorContact) * 0.16 * uLampMix;
          reflectedLight.indirectDiffuse += diffuseColor.rgb * (cozyIndirect + coldIndirect + floorBounce);
          reflectedLight.indirectDiffuse *= mix(0.56, 1.0, floorContact) * mix(0.55, 1.0, uLampMix);
          reflectedLight.directDiffuse *= mix(0.50, 1.0, floorContact) * mix(0.44, 1.0, uLampMix);
        }`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          float floorFade = smoothstep(-0.78, -0.58, vPropWorldPos.y);
          float so = mix(1.0, clamp(0.32 + 0.68 * floorFade, 0.22, 1.0), uDynSpecOcc * uSpecOccStrength);
          reflectedLight.indirectSpecular *= so;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= so;
          #endif
        }`,
      );
  };
}

/**
 * V10 Slim Optical Spectacles Lens Shader (depth-tested, zero cutouts, zero nose-pad obstruction when worn!).
 */
export function createGlassesLensMaterial(screenCopyTex: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uScreenCopy: { value: screenCopyTex },
      uResolution: { value: new THREE.Vector2(1440, 900) },
      uMix: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uScreenCopy;
      uniform vec2 uResolution;
      uniform float uMix;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vec2 screenUv = gl_FragCoord.xy / max(uResolution, vec2(1.0));
        vec2 centered = screenUv - 0.5;
        float fres = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.4);

        vec2 refractOff = centered * (0.011 + fres * 0.015);
        vec2 uvSample = clamp(screenUv - refractOff * uMix, 0.003, 0.997);

        float blurPx = mix(0.22, 1.65, fres);
        vec2 px = vec2(blurPx) / max(uResolution, vec2(1.0));
        vec3 col = texture2D(uScreenCopy, uvSample).rgb * 0.52;
        col += texture2D(uScreenCopy, clamp(uvSample + vec2(px.x, 0.0), 0.002, 0.998)).rgb * 0.12;
        col += texture2D(uScreenCopy, clamp(uvSample - vec2(px.x, 0.0), 0.002, 0.998)).rgb * 0.12;
        col += texture2D(uScreenCopy, clamp(uvSample + vec2(0.0, px.y), 0.002, 0.998)).rgb * 0.12;
        col += texture2D(uScreenCopy, clamp(uvSample - vec2(0.0, px.y), 0.002, 0.998)).rgb * 0.12;

        // Crisp anti-reflective emerald-warm coating sheen at grazing edge
        col = col * vec3(1.008, 1.003, 0.994) + vec3(0.84, 0.94, 0.89) * (0.003 + fres * 0.048);
        gl_FragColor = vec4(col, uMix);
      }
    `,
    toneMapped: false,
  });
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 124);
  grad.addColorStop(0.0, 'rgba(10, 6, 3, 0.72)');
  grad.addColorStop(0.5, 'rgba(10, 6, 3, 0.38)');
  grad.addColorStop(0.78, 'rgba(10, 6, 3, 0.12)');
  grad.addColorStop(1.0, 'rgba(10, 6, 3, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  return tex;
}

export function createSteamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uBoost: { value: 0 },
      uLampMix: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uBoost;
      uniform float uLampMix;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      void main() {
        vec2 p = vUv;
        p.x += sin(p.y * 4.5 - uTime * 1.1) * 0.08 * p.y;
        float n1 = noise(vec2(p.x * 3.2, p.y * 3.0 - uTime * (0.42 + uBoost * 0.42)));
        float n2 = noise(vec2(p.x * 6.0 + 4.1, p.y * 5.0 - uTime * (0.68 + uBoost * 0.55)));
        float wisp = smoothstep(0.36, 0.84, n1 * 0.6 + n2 * 0.4);
        float width = .25 + .24 * p.y;
        float envX = 1. - smoothstep(.03, width, abs(p.x - .5));
        float envY = smoothstep(.0, .075, p.y) * (1. - smoothstep(.19, .97, p.y));
        float a = (.16 + .84 * wisp) * envX * envY * (mix(.044, .083, uLampMix) + uBoost * .085);
        vec3 col = mix(vec3(0.66, 0.76, 0.90), vec3(0.99, 0.90, 0.78), uLampMix);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

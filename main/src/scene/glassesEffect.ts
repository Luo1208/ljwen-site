import { Effect } from 'postprocessing';
import { Uniform } from 'three';

const fragmentShader = /* glsl */ `
uniform float uTime;
uniform float uGrainStrength;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 col = max(inputColor.rgb, vec3(0.0));

  // Subtle Blender "AgX - Punchy" post-tonemap contrast & warm saturation preservation
  col = pow(col, vec3(1.05));
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 1.06);
  col = clamp(col, vec3(0.0), vec3(1.0));

  // Bell-shaped film grain suppressed in pure pitch-blacks (keeps obsidian off-screen monitor silky clean!)
  // while still killing 8-bit banding across mid-dark wood/wall shadows!
  float blackGuard = smoothstep(0.018, 0.085, luma);
  float darkWeight = blackGuard * mix(1.0, 0.08, smoothstep(0.08, 0.62, luma));
  float n1 = hash12(gl_FragCoord.xy + fract(uTime * 11.3) * 217.0);
  float n2 = hash12(gl_FragCoord.xy * 1.13 + fract(uTime * 7.7) * 143.0);
  float grain = (n1 + n2 - 1.0) * uGrainStrength * darkWeight;
  col = max(col + vec3(grain), vec3(0.0));

  outputColor = vec4(col, inputColor.a);
}
`;

export class FilmGrainEffect extends Effect {
  constructor() {
    super('FilmGrainEffect', fragmentShader, {
      uniforms: new Map<string, Uniform<number>>([
        ['uTime', new Uniform(0)],
        ['uGrainStrength', new Uniform(0.0065)],
      ]),
    });
  }

  public setTime(t: number): void {
    const u = this.uniforms.get('uTime');
    if (u) u.value = t;
  }
}

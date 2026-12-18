import {
  SOFTWARE_RENDERER_RE,
  STUDY_MIN_WIDTH,
  type BootGpuState,
  type StudyFallbackReason,
} from './siteNavigation.ts';

export type { BootGpuState, StudyFallbackReason };

export interface StudyCapability {
  supported: boolean;
  autoStudy: boolean;
  reason?: StudyFallbackReason;
}

let cachedWebGL: { supported: boolean; software: boolean } | null = null;

function probeWebGL2(): { supported: boolean; software: boolean } {
  if (cachedWebGL) return cachedWebGL;
  if (typeof document === 'undefined') {
    cachedWebGL = { supported: true, software: false };
    return cachedWebGL;
  }

  try {
    const canvas = document.createElement('canvas');
    let gl = canvas.getContext('webgl2', {
      failIfMajorPerformanceCaveat: true,
      alpha: false,
      antialias: false,
      stencil: false,
    }) as WebGL2RenderingContext | null;
    let software = false;

    if (!gl) {
      gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        stencil: false,
      }) as WebGL2RenderingContext | null;
      if (!gl) {
        cachedWebGL = { supported: false, software: false };
        return cachedWebGL;
      }
      software = true;
    }

    if (!software) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        const renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '');
        if (SOFTWARE_RENDERER_RE.test(renderer)) {
          software = true;
        }
      }
    }

    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedWebGL = { supported: true, software };
    return cachedWebGL;
  } catch {
    cachedWebGL = { supported: false, software: false };
    return cachedWebGL;
  }
}

export function probeBootGpu(): BootGpuState {
  const gpu = probeWebGL2();
  if (!gpu.supported) return 'none';
  return gpu.software ? 'sw' : 'hw';
}

export function probeStudyCapability(): StudyCapability {
  const gpu = probeWebGL2();
  if (!gpu.supported) {
    return { supported: false, autoStudy: false, reason: 'no-webgl2' };
  }
  if (gpu.software) {
    return { supported: true, autoStudy: false, reason: 'software-gpu' };
  }
  if (typeof window !== 'undefined' && window.innerWidth < STUDY_MIN_WIDTH) {
    return { supported: true, autoStudy: false, reason: 'mobile' };
  }
  return { supported: true, autoStudy: true };
}

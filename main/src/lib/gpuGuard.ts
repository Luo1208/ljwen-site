import {
  SOFTWARE_RENDERER_RE,
  STUDY_MIN_WIDTH,
  parseBootGpuState,
  type BootGpuState,
  type StudyFallbackReason,
} from './siteNavigation.ts';

export type { BootGpuState, StudyFallbackReason };

export interface StudyCapability {
  supported: boolean;
  autoStudy: boolean;
  reason?: StudyFallbackReason;
}

export interface WebGL2ProbeContext {
  getExtension(name: string): unknown;
  getParameter(pname: number): unknown;
}

export interface WebGL2ProbeCanvas {
  getContext(contextId: 'webgl2', options?: WebGLContextAttributes): WebGL2ProbeContext | null;
}

export function probeCanvasWebGL2(
  createCanvas?: () => WebGL2ProbeCanvas,
): BootGpuState {
  const makeCanvas =
    createCanvas ??
    (typeof document !== 'undefined' ? () => document.createElement('canvas') : null);
  if (!makeCanvas) return 'hw';

  try {
    let gl = makeCanvas().getContext('webgl2', {
      failIfMajorPerformanceCaveat: true,
      alpha: false,
      antialias: false,
      stencil: false,
    });
    let software = false;

    if (!gl) {
      gl = makeCanvas().getContext('webgl2', {
        alpha: false,
        antialias: false,
        stencil: false,
      });
      if (!gl) return 'none';
      software = true;
    }

    if (!software) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info') as
        | { UNMASKED_RENDERER_WEBGL: number }
        | null;
      if (debugInfo) {
        const renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '');
        if (SOFTWARE_RENDERER_RE.test(renderer)) {
          software = true;
        }
      }
    }

    const loseExt = gl.getExtension('WEBGL_lose_context') as { loseContext?: () => void } | null;
    loseExt?.loseContext?.();
    return software ? 'sw' : 'hw';
  } catch {
    return 'none';
  }
}

export interface GpuGuardEnv {
  readBootGpu?: () => string | null | undefined;
  probeWebGL2?: () => BootGpuState;
  getViewportWidth?: () => number;
}

export interface GpuGuard {
  probeBootGpu(): BootGpuState;
  probeStudyCapability(): StudyCapability;
}

export function createGpuGuard(env: GpuGuardEnv = {}): GpuGuard {
  const readBootGpu =
    env.readBootGpu ??
    (() => (typeof document !== 'undefined' ? document.documentElement.dataset.bootGpu : undefined));
  const probeWebGL2 = env.probeWebGL2 ?? (() => probeCanvasWebGL2());
  const getViewportWidth =
    env.getViewportWidth ?? (() => (typeof window !== 'undefined' ? window.innerWidth : STUDY_MIN_WIDTH));

  let cachedGpu: BootGpuState | null = null;

  function resolveGpu(): BootGpuState {
    if (cachedGpu !== null) return cachedGpu;
    const fromBoot = parseBootGpuState(readBootGpu());
    cachedGpu = fromBoot ?? probeWebGL2();
    return cachedGpu;
  }

  return {
    probeBootGpu(): BootGpuState {
      return resolveGpu();
    },
    probeStudyCapability(): StudyCapability {
      const gpu = resolveGpu();
      if (gpu === 'none') {
        return { supported: false, autoStudy: false, reason: 'no-webgl2' };
      }
      if (gpu === 'sw') {
        return { supported: true, autoStudy: false, reason: 'software-gpu' };
      }
      if (getViewportWidth() < STUDY_MIN_WIDTH) {
        return { supported: true, autoStudy: false, reason: 'mobile' };
      }
      return { supported: true, autoStudy: true };
    },
  };
}

let defaultGuard: GpuGuard | null = null;

function getDefaultGuard(): GpuGuard {
  if (!defaultGuard) {
    defaultGuard = createGpuGuard();
  }
  return defaultGuard;
}

export function probeBootGpu(): BootGpuState {
  return getDefaultGuard().probeBootGpu();
}

export function probeStudyCapability(): StudyCapability {
  return getDefaultGuard().probeStudyCapability();
}

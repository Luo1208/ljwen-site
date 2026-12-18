import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGpuGuard, probeCanvasWebGL2 } from '../src/lib/gpuGuard.ts';

function makeFakeWebGL2(renderer: string | null) {
  let lost = false;
  return {
    get lost() {
      return lost;
    },
    getExtension(name: string) {
      if (name === 'WEBGL_debug_renderer_info' && renderer !== null) {
        return { UNMASKED_RENDERER_WEBGL: 0x9246 };
      }
      if (name === 'WEBGL_lose_context') {
        return {
          loseContext() {
            lost = true;
          },
        };
      }
      return null;
    },
    getParameter(param: number) {
      if (param === 0x9246) return renderer ?? '';
      return '';
    },
  };
}

describe('gpuGuard: probeCanvasWebGL2', () => {
  it('returns hw for hardware WebGL2 renderer with a single context and releases it', () => {
    let created = 0;
    const gl = makeFakeWebGL2('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0)');
    const calls: Array<{ type: string; caveat: boolean }> = [];

    const state = probeCanvasWebGL2(() => ({
      getContext(type: string, attrs?: Record<string, unknown>) {
        calls.push({ type, caveat: Boolean(attrs?.failIfMajorPerformanceCaveat) });
        created += 1;
        return gl;
      },
    }));

    assert.equal(state, 'hw');
    assert.equal(created, 1);
    assert.deepEqual(calls, [{ type: 'webgl2', caveat: true }]);
    assert.equal(gl.lost, true);
  });

  it('returns sw when WEBGL_debug_renderer_info reports a software renderer and releases the context', () => {
    let created = 0;
    const gl = makeFakeWebGL2('Google SwiftShader');

    const state = probeCanvasWebGL2(() => ({
      getContext() {
        created += 1;
        return gl;
      },
    }));

    assert.equal(state, 'sw');
    assert.equal(created, 1);
    assert.equal(gl.lost, true);
  });

  it('falls back without failIfMajorPerformanceCaveat to distinguish sw from none while creating at most 1 context', () => {
    let created = 0;
    const fallbackGl = makeFakeWebGL2(null);
    const caveats: boolean[] = [];

    const state = probeCanvasWebGL2(() => ({
      getContext(_type: string, attrs?: Record<string, unknown>) {
        const caveat = Boolean(attrs?.failIfMajorPerformanceCaveat);
        caveats.push(caveat);
        if (caveat) return null;
        created += 1;
        return fallbackGl;
      },
    }));

    assert.equal(state, 'sw');
    assert.equal(created, 1);
    assert.deepEqual(caveats, [true, false]);
    assert.equal(fallbackGl.lost, true);
  });

  it('returns none when WebGL2 is unavailable or getContext throws', () => {
    assert.equal(
      probeCanvasWebGL2(() => ({
        getContext() {
          return null;
        },
      })),
      'none',
    );
    assert.equal(
      probeCanvasWebGL2(() => ({
        getContext() {
          throw new Error('blocked');
        },
      })),
      'none',
    );
  });
});

describe('gpuGuard: bootGpu handoff & single lazy probe caching', () => {
  it('consumes data-boot-gpu=hw/sw/none without creating a WebGL2 context and caches across calls', () => {
    for (const [bootGpu, expectedCap] of [
      ['hw', { supported: true, autoStudy: true }],
      ['sw', { supported: true, autoStudy: false, reason: 'software-gpu' }],
      ['none', { supported: false, autoStudy: false, reason: 'no-webgl2' }],
    ] as const) {
      let probes = 0;
      let bootReads = 0;
      const guard = createGpuGuard({
        readBootGpu: () => {
          bootReads += 1;
          return bootGpu;
        },
        probeWebGL2: () => {
          probes += 1;
          return 'hw';
        },
        getViewportWidth: () => 1440,
      });

      assert.equal(guard.probeBootGpu(), bootGpu);
      assert.deepEqual(guard.probeStudyCapability(), expectedCap);
      assert.equal(guard.probeBootGpu(), bootGpu);
      assert.equal(probes, 0, `bootGpu=${bootGpu} must not re-probe WebGL2`);
      assert.equal(bootReads, 1, `bootGpu=${bootGpu} should cache after first read`);
    }
  });

  it('lazily probes WebGL2 once when data-boot-gpu is absent or invalid and caches the result', () => {
    for (const rawBootGpu of [undefined, '', 'invalid']) {
      let probes = 0;
      const guard = createGpuGuard({
        readBootGpu: () => rawBootGpu,
        probeWebGL2: () => {
          probes += 1;
          return 'hw';
        },
        getViewportWidth: () => 1440,
      });

      assert.deepEqual(guard.probeStudyCapability(), { supported: true, autoStudy: true });
      assert.equal(guard.probeBootGpu(), 'hw');
      assert.deepEqual(guard.probeStudyCapability(), { supported: true, autoStudy: true });
      assert.equal(probes, 1, `rawBootGpu=${String(rawBootGpu)} must probe lazily exactly once`);
    }
  });

  it('evaluates viewport width live in probeStudyCapability without re-probing WebGL2', () => {
    let width = 390;
    let probes = 0;
    const guard = createGpuGuard({
      readBootGpu: () => 'hw',
      probeWebGL2: () => {
        probes += 1;
        return 'hw';
      },
      getViewportWidth: () => width,
    });

    assert.deepEqual(guard.probeStudyCapability(), {
      supported: true,
      autoStudy: false,
      reason: 'mobile',
    });

    width = 1280;
    assert.deepEqual(guard.probeStudyCapability(), {
      supported: true,
      autoStudy: true,
    });
    assert.equal(probes, 0);
  });
});

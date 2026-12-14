import * as THREE from 'three';
import { fetchBlobResilient } from '../lib/resilientFetch';

export interface TextureAuditMetrics {
  loadedCount: number;
  totalTransferBytes: number;
  freedCpuBytes: number;
}

/**
 * Memory-hygienic texture loader modeled after Felix Rieseberg's `memTextures`:
 * Decodes via `createImageBitmap`, uploads immediately to GPU via `renderer.initTexture`,
 * then closes the CPU `ImageBitmap` and swaps `.image` to a 4x4 stub canvas so decoded
 * RGBA RAM (~4-5 MiB per 1K map) is reclaimed right away.
 */
export class HygienicTextureLoader {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly cache = new Map<string, Promise<THREE.Texture>>();
  private readonly stubCanvas: HTMLCanvasElement;
  public readonly metrics: TextureAuditMetrics = {
    loadedCount: 0,
    totalTransferBytes: 0,
    freedCpuBytes: 0,
  };
  private onBytes?: (bytes: number) => void;

  constructor(renderer: THREE.WebGLRenderer, onBytes?: (bytes: number) => void) {
    this.renderer = renderer;
    this.onBytes = onBytes;
    this.stubCanvas = document.createElement('canvas');
    this.stubCanvas.width = 4;
    this.stubCanvas.height = 4;
  }

  public load(
    url: string,
    opts: {
      srgb?: boolean;
      repeat?: [number, number];
      wrap?: THREE.Wrapping;
      flipY?: boolean;
    } = {},
  ): Promise<THREE.Texture> {
    const key = `${url}|${opts.srgb ? 1 : 0}|${opts.repeat?.join(',') ?? ''}|${opts.flipY ?? 1}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const promise = (async () => {
      const blob = await fetchBlobResilient(url);
      this.metrics.totalTransferBytes += blob.size;
      this.onBytes?.(blob.size);

      const flipY = opts.flipY ?? true;
      const decodeStart = performance.now();
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: flipY ? 'flipY' : 'none',
        premultiplyAlpha: 'none',
      });

      performance.measure(`${url}:decode`, { start: decodeStart });
      const w = bitmap.width;
      const h = bitmap.height;

      const tex = new THREE.Texture(bitmap);
      tex.flipY = false; // Already oriented by createImageBitmap
      tex.colorSpace = opts.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      const wrap = opts.wrap ?? THREE.RepeatWrapping;
      tex.wrapS = wrap;
      tex.wrapT = wrap;
      if (opts.repeat) {
        tex.repeat.set(opts.repeat[0], opts.repeat[1]);
      }
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;

      // Upload to GPU now, then release decoded CPU bitmap memory immediately
      const upload = performance.now();
      this.renderer.initTexture(tex);
      performance.measure(`${url}:upload-submit`, { start: upload });
      bitmap.close();
      (tex as unknown as { image: HTMLCanvasElement }).image = this.stubCanvas;

      this.metrics.loadedCount += 1;
      // Estimate RGBA + mipmap CPU heap reclaimed (~4 * 1.33 bytes/px)
      this.metrics.freedCpuBytes += Math.round(w * h * 4 * 1.33);
      return tex;
    })().catch((err) => {
      this.cache.delete(key);
      throw err;
    });

    this.cache.set(key, promise);
    return promise;
  }

  public async loadPbrSet(
    prefix: string,
    repeat: [number, number] = [1, 1],
  ): Promise<{ map: THREE.Texture; normalMap: THREE.Texture; armMap: THREE.Texture }> {
    const [map, normalMap, armMap] = await Promise.all([
      this.load(`/textures/${prefix}_albedo.webp`, { srgb: true, repeat }),
      this.load(`/textures/${prefix}_normal.webp`, { srgb: false, repeat }),
      this.load(`/textures/${prefix}_arm.webp`, { srgb: false, repeat }),
    ]);
    return { map, normalMap, armMap };
  }
}

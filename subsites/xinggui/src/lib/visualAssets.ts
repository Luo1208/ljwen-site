import { resolveAssetUrl } from "@/data/spacecraft";
import scaleAssetsRaw from "@/data/scaleAssets.json";

export type PlanetSpriteId =
  | "sun"
  | "mercury"
  | "venus"
  | "earth"
  | "moon"
  | "mars"
  | "jupiter"
  | "saturn";

export type TerrainAssetId = "mars-hirise" | "moon-lro" | "earth-barringer" | "rover-top";

export interface ScaleAssetMeta {
  file: string;
  w: number;
  h: number;
}

export const SCALE_ASSETS = scaleAssetsRaw as Record<string, ScaleAssetMeta>;

export function getScalePlate(id: string): { src: string; w: number; h: number } {
  const entry = SCALE_ASSETS[id] ?? SCALE_ASSETS["saturn5"];
  return {
    src: resolveAssetUrl(entry.file),
    w: entry.w,
    h: entry.h,
  };
}

export function getPlanetSpriteUrl(id: PlanetSpriteId): string {
  return resolveAssetUrl(`images/planets/${id}.webp`);
}

export function getTerrainAssetUrl(id: TerrainAssetId): string {
  return resolveAssetUrl(`images/terrain/${id}.webp`);
}

// Lightweight global HTMLImageElement cache for Canvas 2D rendering with onload callback trigger
const IMAGE_CACHE = new Map<string, HTMLImageElement>();

export function loadCanvasImage(
  url: string,
  onReady?: () => void
): HTMLImageElement | null {
  const cached = IMAGE_CACHE.get(url);
  if (cached) {
    if (cached.complete && cached.naturalWidth > 0) return cached;
    if (onReady) {
      cached.addEventListener("load", onReady, { once: true });
    }
    return null;
  }

  // Draw calls only read. The mounting effect owns requests and retries.
  if (!onReady) return null;
  const img = new Image();
  img.decoding = "async";
  // A failed sprite must not poison later visits. Only retry once: the render
  // loop also calls this helper every frame, without an onReady callback.
  img.addEventListener("error", () => {
    img.addEventListener("error", () => {
      IMAGE_CACHE.delete(url);
    }, { once: true });
    window.setTimeout(() => { img.src = url; }, 600);
  }, { once: true });
  img.addEventListener("load", onReady, { once: true });
  img.src = url;
  IMAGE_CACHE.set(url, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

"""Encode raw lossless float16 Cycles OptiX irradiance lightmaps (`stage2_tmp/stage2_lm_*.npy`)
into 2048x2048 WebP lightmaps and encode both reflection probes.
The entry still is captured separately from the live scene with `?thresholdStill=1`.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

BLENDER_DIR = Path(__file__).resolve().parent
BAKE_TMP = BLENDER_DIR / "stage2_tmp"
PUB_TEX = BLENDER_DIR.parent / "public" / "textures"

MAX_SCALE = 5.0
GAMMA = 2.6


def bilateral_smooth_u8(arr_u8: np.ndarray, radius: int = 3, sigma_spatial: float = 2.4, sigma_range: float = 16.0) -> np.ndarray:
    """Fast vectorized edge-preserving bilateral filter on 2048x2048 encoded lightmap:
    - Completely eliminates Cycles OIDN low-freq mottled plaster/wood speckles on flat walls & desk
    - Preserves sharp shadow edges, picture-frame contact shadows, and UV island boundaries!"""
    f = arr_u8.astype(np.float32)
    h, w, c = f.shape
    acc = np.zeros_like(f)
    wsum = np.zeros((h, w, 1), dtype=np.float32)
    inv_2sr2 = 1.0 / (2.0 * sigma_range * sigma_range)
    inv_2ss2 = 1.0 / (2.0 * sigma_spatial * sigma_spatial)
    pad = np.pad(f, ((radius, radius), (radius, radius), (0, 0)), mode="edge")
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            ws = np.exp(-(dx * dx + dy * dy) * inv_2ss2)
            neigh = pad[radius + dy : radius + dy + h, radius + dx : radius + dx + w, :]
            diff = neigh - f
            dist2 = np.mean(diff * diff, axis=2, keepdims=True)
            wr = np.exp(-dist2 * inv_2sr2)
            wt = ws * wr
            acc += neigh * wt
            wsum += wt
    return np.clip(np.round(acc / np.maximum(wsum, 1e-5)), 0, 255).astype(np.uint8)


# V10 Option B (Felix-tier visual fidelity): 2048x2048 edge-preserving bilateral-cleaned HDR WebP lightmaps!
for name, size, quality in [
    ("room_warm", 2048, 84),
    ("room_cold", 2048, 82),
    ("hero_warm", 2048, 86),
    ("hero_cold", 2048, 84),
]:
    src = BAKE_TMP / f"stage2_lm_{name}.npy"
    if not src.exists():
        raise FileNotFoundError(f"Missing lightmap float array: {src}")
    rgb = np.load(src).astype(np.float32)
    rgb = np.nan_to_num(rgb, nan=0.0, posinf=MAX_SCALE, neginf=0.0)
    norm = np.clip(rgb / MAX_SCALE, 0.0, 1.0)
    enc = np.power(norm, 1.0 / GAMMA)
    u8 = np.clip(np.round(enc * 255.0), 0, 255).astype(np.uint8)
    # 1) 3x3 median kills residual single-pixel fireflies; 2) edge-preserving bilateral smooths plaster mottling!
    im = Image.fromarray(u8, mode="RGB").filter(ImageFilter.MedianFilter(size=3))
    clean_u8 = bilateral_smooth_u8(np.asarray(im), radius=3, sigma_spatial=2.5, sigma_range=18.0)
    im = Image.fromarray(clean_u8, mode="RGB")
    if im.size[0] != size:
        im = im.resize((size, size), Image.Resampling.LANCZOS)
    out = PUB_TEX / f"lm_{name}_v8.webp"
    im.save(out, "WEBP", quality=quality, method=6)
    print(f"[LM-WEBP] {out.name:<22} -> {out.stat().st_size/1024:6.1f} KB ({size}x{size}, p95={np.percentile(rgb, 95):.2f})")

# Encode real 360° 1024x512 Blender Cycles HDRI probes (`MAX_SCALE = 18.0, GAMMA = 2.8`) for sparkling lamp/gold/brass reflections!
ENV_MAX_SCALE = 18.0
ENV_GAMMA = 2.8
for tag in ("warm", "cold"):
    src = BAKE_TMP / f"env_study_{tag}.npy"
    if not src.exists():
        print(f"[ENV-HDRI] Skip missing {src.name}")
        continue
    rgb = np.load(src).astype(np.float32)
    rgb = np.nan_to_num(rgb, nan=0.0, posinf=ENV_MAX_SCALE, neginf=0.0)
    norm = np.clip(rgb / ENV_MAX_SCALE, 0.0, 1.0)
    enc = np.power(norm, 1.0 / ENV_GAMMA)
    u8 = np.clip(np.round(enc * 255.0), 0, 255).astype(np.uint8)
    im_e = Image.fromarray(u8, mode="RGB")
    out_e = PUB_TEX / f"env_study_{tag}_v8.webp"
    im_e.save(out_e, "WEBP", quality=90, method=6)
    print(f"[ENV-HDRI] {out_e.name:<22} -> {out_e.stat().st_size/1024:6.1f} KB ({im_e.size[0]}x{im_e.size[1]}, p95={np.percentile(rgb, 95):.2f})")

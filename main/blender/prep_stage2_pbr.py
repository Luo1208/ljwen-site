"""Pre-compute exact glTF-2.0-compliant PBR textures for Stage 2 V8 export (runs in system Python with PIL + numpy):
  1. Linear-space pre-tinted wood/linen/leather albedos & roughness-remapped ARM maps
  2. Tangent-space OpenGL normal maps from bump heightmaps (Al Hilm, Trionda, 21.1K Medal, REVERIE Foil)
  3. REVERIE gold-foil metallicRoughness map (G=Roughness 0.90->0.18, B=Metallic 0.0->0.96)
"""
from pathlib import Path
import numpy as np
from PIL import Image

BLENDER_DIR = Path(__file__).resolve().parent
ROOT = BLENDER_DIR.parent
RAW_TEX = ROOT / "raw-assets" / "tex"
PROP_TEX_V2 = BLENDER_DIR / "prop_tex_v2"
BAKE_TMP = BLENDER_DIR / "stage2_tmp"
BAKE_TMP.mkdir(parents=True, exist_ok=True)


def srgb_to_lin(x):
    return np.where(x <= 0.04045, x / 12.92, np.power((x + 0.055) / 1.055, 2.4))


def lin_to_srgb(x):
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1.0 / 2.4) - 0.055)


def bump_to_normal_png(bump_path: Path, out_path: Path, strength: float = 2.6, max_dim: int = 1024):
    im = Image.open(bump_path).convert("L")
    if max(im.size) > max_dim:
        scale = max_dim / max(im.size)
        im = im.resize((int(im.size[0] * scale), int(im.size[1] * scale)), Image.Resampling.BILINEAR)
    h = np.asarray(im, dtype=np.float32) / 255.0
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * strength
    # OpenGL tangent-space normal (+X right, +Y up, +Z out)
    nx, ny, nz = -dx, dy, np.ones_like(h)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    n_rgb = np.stack([(nx * inv_len) * 0.5 + 0.5, (ny * inv_len) * 0.5 + 0.5, (nz * inv_len) * 0.5 + 0.5], axis=-1)
    Image.fromarray(np.clip(n_rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(out_path)
    print(f"[PREP] Normal {out_path.name} ({im.size[0]}x{im.size[1]})")


# 1. Pre-tinted shared PBR materials matching lookdev_stage1_v2.py exact linear Multiply factors!
TEX_MAT_SPECS = [
    ("Mat_OakFloor",               (0.56, 0.39, 0.23), "oak_floor",     0.58, 1.00, 1024),
    ("Mat_HomeHoneyOak",           (0.66, 0.45, 0.27), "oak_floor",     0.60, 0.72, 1024),
    ("Mat_WarmWindowWood",         (0.36, 0.23, 0.14), "dark_wood",     0.54, 0.68, 512),
    ("Mat_WarmWalnutFurniture",    (0.44, 0.28, 0.17), "dark_wood",     0.58, 1.00, 1024),
    ("Mat_RawOatmealLinen",        (0.68, 0.58, 0.46), "rough_linen",   0.92, 0.00, 512),
    ("Mat_OatmealTaupeLinenDrape", (0.45, 0.38, 0.30), "rough_linen",   0.92, 0.24, 512),
    ("Mat_TaupeLinenTieback",      (0.29, 0.23, 0.18), "rough_linen",   0.90, 0.22, 512),
    ("Mat_WoolFeltPad",            (0.17, 0.145, 0.125), "rough_linen", 0.94, 0.00, 512),
    ("Mat_WornLeather",            (0.24, 0.15, 0.10), "brown_leather", 0.74, 1.00, 512),
    ("Mat_BookCloth_Indigo",       (0.14, 0.21, 0.30), "rough_linen",   0.84, 0.00, 512),
    ("Mat_BookCloth_Terra",        (0.46, 0.17, 0.11), "rough_linen",   0.84, 0.00, 512),
    ("Mat_BookCloth_Sage",         (0.18, 0.26, 0.18), "rough_linen",   0.84, 0.00, 512),
    ("Mat_BookCloth_Ochre",        (0.60, 0.46, 0.23), "rough_linen",   0.82, 0.00, 512),
    ("Mat_PinboardWoolFelt",       (0.33, 0.28, 0.23), "rough_linen",   0.95, 0.20, 512),
]

for tag, bc, pref, rough, amix, sz in TEX_MAT_SPECS:
    tdir = RAW_TEX / pref
    alb_p = next(tdir.glob("albedo.*"), None)
    arm_p = next(tdir.glob("arm.*"), None)
    if alb_p and amix > 0.0:
        im = Image.open(alb_p).convert("RGB").resize((sz, sz), Image.Resampling.LANCZOS)
        lin = srgb_to_lin(np.asarray(im, dtype=np.float32) / 255.0)
        base = np.array(bc, dtype=np.float32).reshape((1, 1, 3))
        blended = base * (1.0 - amix) + (base * lin) * amix
        Image.fromarray(np.clip(lin_to_srgb(blended) * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(
            BAKE_TMP / f"pbr_{tag}_albedo.png"
        )
    if arm_p:
        im = Image.open(arm_p).convert("RGB").resize((sz, sz), Image.Resampling.LANCZOS)
        arr = np.asarray(im, dtype=np.float32) / 255.0
        r_min = max(0.15, rough - 0.12)
        r_max = min(0.98, rough + 0.14)
        arr[:, :, 1] = np.clip(r_min + arr[:, :, 1] * (r_max - r_min), 0.04, 0.99)
        arr[:, :, 2] = 0.0
        Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(
            BAKE_TMP / f"pbr_{tag}_arm.png"
        )
print(f"[PREP] Generated pre-tinted wood/linen/leather PBR maps in {BAKE_TMP}")

# 2. REVERIE gold-foil metallicRoughness + embossed normal
foil_im = Image.open(PROP_TEX_V2 / "taped_poster_v2_foil.png").convert("L").resize((512, 682), Image.Resampling.BILINEAR)
f = np.asarray(foil_im, dtype=np.float32) / 255.0
mr = np.zeros((682, 512, 3), dtype=np.uint8)
mr[:, :, 0] = 255
mr[:, :, 1] = np.clip((0.90 + f * (0.18 - 0.90)) * 255.0, 0, 255).astype(np.uint8)
mr[:, :, 2] = np.clip((f * 0.96) * 255.0, 0, 255).astype(np.uint8)
Image.fromarray(mr, mode="RGB").save(BAKE_TMP / "reverie_foil_mr.png")
bump_to_normal_png(PROP_TEX_V2 / "taped_poster_v2_foil.png", BAKE_TMP / "reverie_foil_normal.png", strength=1.8, max_dim=682)

# 3. Al Hilm, Trionda & 21.1K Medal bump -> OpenGL normal maps
bump_to_normal_png(PROP_TEX_V2 / "ball_al_hilm_2022_bump.png", BAKE_TMP / "Mat_BallAlHilm2022_normal.png", strength=2.6, max_dim=1024)
bump_to_normal_png(PROP_TEX_V2 / "ball_trionda_2026_bump.png", BAKE_TMP / "Mat_BallTrionda2026_normal.png", strength=2.8, max_dim=1024)
bump_to_normal_png(PROP_TEX_V2 / "medal_finisher_bump.png", BAKE_TMP / "Mat_MedalFinisherFace_normal.png", strength=2.4, max_dim=512)
print("[PREP] Done!")

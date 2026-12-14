"""Generate V14 High-DPI Engraved Ballon d'Or Medallion Textures (Lionel Messi / 2023).

Outputs into `v2-prototype/blender/prop_tex_v2/`:
  - `ballon_dor_engraving_v14_albedo.png` (1024x1024, warm 24K mirror gold with dark-gold recessed serif etching)
  - `ballon_dor_engraving_v14_rough.png`  (1024x1024, mirror-polished 0.14 gold field vs matte-etched 0.48 engraved grooves)
  - `ballon_dor_engraving_v14_normal.png` (1024x1024, crisp beveled tangent-space normal map for engraved strokes)
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT_DIR = Path(__file__).resolve().parent / "prop_tex_v2"
OUT_DIR.mkdir(parents=True, exist_ok=True)

W = H = 1024


def load_serif_font(size: int, bold: bool = False):
    candidates = (
        [
            "C:/Windows/Fonts/georgiab.ttf",
            "C:/Windows/Fonts/timesbd.ttf",
            "C:/Windows/Fonts/pala.ttf",
        ]
        if bold
        else [
            "C:/Windows/Fonts/georgia.ttf",
            "C:/Windows/Fonts/times.ttf",
            "C:/Windows/Fonts/pala.ttf",
        ]
    )
    for p in candidates:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def draw_spaced_text(draw: ImageDraw.ImageDraw, cx: float, cy: float, text: str, font, fill, tracking: float = 0.0):
    widths = [draw.textbbox((0, 0), ch, font=font)[2] - draw.textbbox((0, 0), ch, font=font)[0] for ch in text]
    total_w = sum(widths) + tracking * max(0, len(text) - 1)
    bbox_all = draw.textbbox((0, 0), text, font=font)
    th = bbox_all[3] - bbox_all[1]
    x = cx - total_w * 0.5
    y = cy - th * 0.5 - bbox_all[1]
    for ch, cw in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=fill)
        x += cw + tracking


def main():
    # Build high-resolution grayscale engraving depth mask (0 = polished surface, 255 = deep V-etched groove)
    mask = Image.new("L", (W, H), 0)
    md = ImageDraw.Draw(mask)

    cx, cy = W * 0.5, H * 0.5

    # Subtle heraldic engraved emblem header above name
    f_top = load_serif_font(42, bold=True)
    f_name = load_serif_font(94, bold=True)
    f_year = ImageFont.truetype("C:/Windows/Fonts/timesbd.ttf", 90) if Path("C:/Windows/Fonts/timesbd.ttf").exists() else load_serif_font(86, bold=True)
    f_sub = load_serif_font(28, bold=False)

    # Top curved-feel micro header & delicate divider hairlines
    draw_spaced_text(md, cx, cy - 178, "BALLON D'OR", f_top, 200, tracking=9.0)
    md.line([(cx - 175, cy - 124), (cx + 175, cy - 124)], fill=175, width=4)

    # Prominent Line 1: Lionel Messi (crystal clear in close-up!)
    draw_spaced_text(md, cx, cy - 34, "Lionel Messi", f_name, 255, tracking=2.5)

    # Delicate center diamond ornament between name and year
    md.line([(cx - 135, cy + 44), (cx - 22, cy + 44)], fill=165, width=3)
    md.line([(cx + 22, cy + 44), (cx + 135, cy + 44)], fill=165, width=3)
    md.polygon([(cx, cy + 32), (cx + 12, cy + 44), (cx, cy + 56), (cx - 12, cy + 44)], fill=215)

    # Prominent Line 2: 2023
    draw_spaced_text(md, cx, cy + 122, "2023", f_year, 255, tracking=14.0)

    # Subtle bottom engraving
    draw_spaced_text(md, cx, cy + 206, "FRANCE FOOTBALL", f_sub, 165, tracking=8.0)

    # Softly bevel the engraving groove profile for crisp normal-map glint
    mask_soft = mask.filter(ImageFilter.GaussianBlur(radius=1.35))
    depth = np.asarray(mask_soft, dtype=np.float32) / 255.0

    # Add subtle micro-brushed horizontal gold luster grain
    rng = np.random.default_rng(2023)
    grain_y = rng.normal(0.0, 1.0, (H, 1)).astype(np.float32)
    grain_xy = rng.normal(0.0, 1.0, (H, W)).astype(np.float32)
    brush = np.clip(0.5 + 0.04 * grain_y + 0.02 * grain_xy, 0.0, 1.0)

    # 1) Albedo: rich 24K polished gold field (0.98, 0.78, 0.30) -> oxidized deep antique-gold inside V-grooves (0.28, 0.17, 0.05)
    #    Strong high-contrast dark antique patina inside strokes makes `Lionel Messi / 2023` unmistakable under warm & cool light!
    gold_hi = np.array([250.0, 200.0, 82.0], dtype=np.float32)
    gold_etch = np.array([62.0, 38.0, 11.0], dtype=np.float32)
    d3 = depth[..., None]
    albedo = gold_hi * (1.0 - d3 * 0.88) + gold_etch * (d3 * 0.88)
    albedo *= (0.97 + 0.06 * brush[..., None])
    albedo_u8 = np.clip(albedo, 0, 255).astype(np.uint8)
    Image.fromarray(albedo_u8, mode="RGB").save(OUT_DIR / "ballon_dor_engraving_v14_albedo.png")

    # 2) Roughness: mirror 24K gold (~0.13) -> frosted matte laser-chiseled grooves (~0.56)
    rough = 0.135 + 0.025 * brush + depth * 0.44
    rough_u8 = np.clip(rough * 255.0, 0, 255).astype(np.uint8)
    Image.fromarray(rough_u8, mode="L").save(OUT_DIR / "ballon_dor_engraving_v14_rough.png")

    # 3) Tangent-space Normal map from recessed height field (h = -depth)
    h = -depth * 2.6 + (brush - 0.5) * 0.06
    gx = np.zeros_like(h)
    gy = np.zeros_like(h)
    gx[:, 1:-1] = (h[:, 2:] - h[:, :-2]) * 0.5
    gy[1:-1, :] = (h[2:, :] - h[:-2, :]) * 0.5
    nx = -gx * 3.8
    ny = gy * 3.8  # OpenGL +Y up
    nz = np.ones_like(h)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    nx *= inv_len
    ny *= inv_len
    nz *= inv_len
    normal_u8 = np.stack([
        np.clip((nx * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((ny * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((nz * 0.5 + 0.5) * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    Image.fromarray(normal_u8, mode="RGB").save(OUT_DIR / "ballon_dor_engraving_v14_normal.png")

    print("[V14-ASSETS] Generated high-DPI Ballon d'Or engraving maps (Lionel Messi / 2023) in prop_tex_v2/", flush=True)


if __name__ == "__main__":
    main()

"""Generate V12 Museum-Graded Textures & Mastered CC0 Clock Gong Audio.

Outputs (strictly inside working v2-prototype/, ZERO edits to snapshots/ or baselines/):
  1. `prop_tex_v2/starry_night_v12_albedo.png` (1024x816 museum warm-varnish graded Van Gogh Starry Night)
  2. `prop_tex_v2/starry_night_v12_normal.png` (1024x816 real impasto brushstroke + canvas weave normal map)
  3. `prop_tex_v2/alphabet_wall_v12.png`       (1024x640 RGBA charcoal handwritten A-Z matching exact bulb layout)
  4. `prop_tex_v2/alphabet_layout_v12.json`    (Exact 26 letter & bulb normalized UV coords + vintage jewel palette)
  5. `prop_tex_v2/chime_catcher_v12.png`       (384x640 Prussian navy + brushed gold astrolabe wind catcher sail)
  6. `public/audio/foley/clock-gong.mp3`       (Mastered Public Domain Kieninger single rod-gong strike, ~20 KB)
"""
import json
import math
import random
import subprocess
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

BLENDER_DIR = Path(__file__).resolve().parent
ROOT = BLENDER_DIR.parent
RAW_ART = ROOT / "raw-assets" / "art"
RAW_AUD = ROOT / "raw-assets" / "audio"
OUT_TEX = BLENDER_DIR / "prop_tex_v2"
OUT_AUD = ROOT / "public" / "audio" / "foley"
OUT_TEX.mkdir(parents=True, exist_ok=True)
OUT_AUD.mkdir(parents=True, exist_ok=True)


def build_starry_night_museum_maps():
    src = RAW_ART / "starry_night_pd.jpg"
    im = Image.open(src).convert("RGB")
    w, h = im.size
    # Crop exact 2.2% black outer photo border cleanly so canvas fills frame edge-to-edge!
    mx, my = int(w * 0.022), int(h * 0.024)
    im = im.crop((mx, my, w - mx, h - my))
    tw, th = 1024, 816  # 1.255:1 exact MoMA ratio
    im = im.resize((tw, th), Image.Resampling.LANCZOS)

    # Museum warm-varnish grading: tame neon blue/cyan & enrich classical evening patina
    im = ImageEnhance.Color(im).enhance(0.86)
    im = ImageEnhance.Contrast(im).enhance(1.04)
    arr = np.asarray(im, dtype=np.float32) / 255.0

    # Gentle golden aged-varnish tint + slight highlight roll-off so it harmonizes with warm oak & Paris rain
    arr[:, :, 0] = np.clip(arr[:, :, 0] * 1.03 + 0.008, 0.0, 1.0)
    arr[:, :, 1] = np.clip(arr[:, :, 1] * 0.99 + 0.005, 0.0, 1.0)
    arr[:, :, 2] = np.clip(arr[:, :, 2] * 0.91 + 0.004, 0.0, 1.0)

    # Subtle woven linen canvas micro-tooth
    yy, xx = np.mgrid[0:th, 0:tw]
    weave = (np.sin(xx * 1.65) * 0.5 + np.sin(yy * 1.65) * 0.5) * 0.011
    arr = np.clip(arr + weave[:, :, None], 0.0, 1.0)

    albedo_path = OUT_TEX / "starry_night_v12_albedo.png"
    Image.fromarray((arr * 255.0).astype(np.uint8), "RGB").save(albedo_path, optimize=True)

    # Compute genuine oil-impasto brushstroke + canvas weave tangent Normal Map!
    luma = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    # Soft band-pass height for thick paint ridges
    blur_sm = np.asarray(
        Image.fromarray((luma * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)),
        dtype=np.float32,
    ) / 255.0
    blur_lg = np.asarray(
        Image.fromarray((luma * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4.2)),
        dtype=np.float32,
    ) / 255.0
    impasto_h = (blur_sm - blur_lg) * 1.85 + luma * 0.35 + weave * 1.8

    dx = np.zeros_like(impasto_h)
    dy = np.zeros_like(impasto_h)
    dx[:, 1:-1] = (impasto_h[:, 2:] - impasto_h[:, :-2]) * 2.2
    dy[1:-1, :] = (impasto_h[2:, :] - impasto_h[:-2, :]) * 2.2
    nx = -dx
    ny = dy  # OpenGL tangent space (+Y up)
    nz = np.ones_like(impasto_h)
    norm_len = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    nmap = np.stack(
        [
            (nx / norm_len) * 0.5 + 0.5,
            (ny / norm_len) * 0.5 + 0.5,
            (nz / norm_len) * 0.5 + 0.5,
        ],
        axis=-1,
    )
    normal_path = OUT_TEX / "starry_night_v12_normal.png"
    Image.fromarray((np.clip(nmap, 0.0, 1.0) * 255.0).astype(np.uint8), "RGB").save(normal_path, optimize=True)
    print(f"[V12-TEX] Saved {albedo_path.name} & {normal_path.name} ({tw}x{th})")


def build_alphabet_wall_texture_and_layout():
    """Day-subtle / Night-magical Stranger Things classical charcoal handwritten A-Z on transparent RGBA."""
    W, H = 1024, 640
    rng = random.Random(1983)

    # Low-saturation vintage C7 jewel glass palette (harmonizes with Western Classical x Modern Precision!)
    # 0=Warm Amber, 1=Burgundy Crimson, 2=Prussian Sapphire, 3=Forest Emerald, 4=Antique Ivory Gold
    JEWEL_PALETTE = [
        [0.95, 0.62, 0.24],  # Warm Amber
        [0.86, 0.22, 0.20],  # Burgundy Crimson
        [0.24, 0.54, 0.90],  # Prussian Sapphire
        [0.24, 0.68, 0.44],  # Forest Emerald
        [0.96, 0.80, 0.46],  # Antique Ivory Gold
    ]

    rows = [
        ("ABCDEFGH", 0.225, 0.115, 0.885),
        ("IJKLMNOPQ", 0.545, 0.075, 0.925),
        ("RSTUVWXYZ", 0.855, 0.085, 0.915),
    ]

    # Pick genuine expressive handwritten font (`Inkfree.ttf`, fallback `segoepr.ttf` / `georgiai.ttf`)
    font_candidates = [
        Path(r"C:\Windows\Fonts\Inkfree.ttf"),
        Path(r"C:\Windows\Fonts\segoeprb.ttf"),
        Path(r"C:\Windows\Fonts\georgiai.ttf"),
    ]
    font_path = next((p for p in font_candidates if p.exists()), None)
    base_font = ImageFont.truetype(str(font_path), 76) if font_path else ImageFont.load_default()

    alpha_mask = Image.new("L", (W, H), 0)
    layout = {"width_px": W, "height_px": H, "rows": [], "letters": []}

    idx = 0
    for r_idx, (chars, v_letter_base, u_start, u_end) in enumerate(rows):
        n = len(chars)
        row_pts = []
        for ci, ch in enumerate(chars):
            t = ci / max(1, n - 1)
            # Natural gentle hand-spaced horizontal & catenary vertical sag!
            sag = math.sin(t * math.pi) * 0.032
            u = u_start + (u_end - u_start) * t + rng.uniform(-0.008, 0.008)
            v_let = v_letter_base + sag + rng.uniform(-0.014, 0.014)
            # Bulb sits right above each letter on the draped copper wire!
            v_bulb = v_let - 0.118 + rng.uniform(-0.006, 0.006)
            u_bulb = u + rng.uniform(-0.006, 0.006)

            # Render individual charcoal hand-lettered glyph on small tile with organic tilt
            tile = Image.new("L", (140, 140), 0)
            td = ImageDraw.Draw(tile)
            fsize = int(74 + rng.uniform(-4, 5))
            fnt = ImageFont.truetype(str(font_path), fsize) if font_path else base_font
            bbox = td.textbbox((0, 0), ch, font=fnt)
            tw_c, th_c = bbox[2] - bbox[0], bbox[3] - bbox[1]
            # Slight multi-stroke charcoal richness (hand-drawn dry charcoal feel, legible in colored midnight bulb halos!)
            tx = (140 - tw_c) * 0.5 - bbox[0]
            ty = (140 - th_c) * 0.5 - bbox[1]
            td.text((tx, ty), ch, fill=240, font=fnt)
            td.text((tx + 1.4, ty + 0.7), ch, fill=200, font=fnt)
            td.text((tx - 1.1, ty + 1.0), ch, fill=165, font=fnt)
            td.text((tx + 0.5, ty - 1.1), ch, fill=140, font=fnt)
            rot_deg = rng.uniform(-5.5, 5.5)
            tile = tile.rotate(rot_deg, resample=Image.Resampling.BICUBIC, expand=False)

            px = int(u * W - 70)
            py = int(v_let * H - 70)
            # Paste using max compositing into alpha_mask
            sub_m = np.array(alpha_mask, dtype=np.uint8)
            sub_t = np.asarray(tile, dtype=np.uint8)
            x0, y0 = max(0, px), max(0, py)
            x1, y1 = min(W, px + 140), min(H, py + 140)
            if x1 > x0 and y1 > y0:
                patch = sub_t[y0 - py : y1 - py, x0 - px : x1 - px]
                sub_m[y0:y1, x0:x1] = np.maximum(sub_m[y0:y1, x0:x1], patch)
                alpha_mask = Image.fromarray(sub_m, "L")

            # Non-repeating balanced jewel color distribution across neighbors
            col_idx = (idx * 2 + r_idx) % len(JEWEL_PALETTE)
            if idx > 0 and layout["letters"][-1]["color_idx"] == col_idx:
                col_idx = (col_idx + 1) % len(JEWEL_PALETTE)

            entry = {
                "index": idx,
                "char": ch,
                "row": r_idx,
                "letter_uv": [round(u, 4), round(v_let, 4)],
                "bulb_uv": [round(u_bulb, 4), round(v_bulb, 4)],
                "color_idx": col_idx,
                "color_rgb": JEWEL_PALETTE[col_idx],
            }
            layout["letters"].append(entry)
            row_pts.append([round(u_bulb, 4), round(v_bulb, 4)])
            idx += 1
        layout["rows"].append(row_pts)

    # Apply subtle charcoal grain erosion onto alpha so letters look genuinely hand-drawn on plaster!
    m_arr = np.asarray(alpha_mask, dtype=np.float32) / 255.0
    np_rng = np.random.default_rng(1983)
    tooth = np_rng.uniform(0.72, 1.0, size=(H, W)).astype(np.float32)
    # Soft horizontal/vertical plaster tooth
    tooth_im = Image.fromarray((tooth * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    tooth = np.asarray(tooth_im, dtype=np.float32) / 255.0
    # Keep day-mode charcoal refined & restrained (~85% peak opacity, warm deep sepia-charcoal!)
    final_a = np.clip(m_arr * tooth * 0.86, 0.0, 1.0)

    rgba = np.zeros((H, W, 4), dtype=np.uint8)
    # Deep warm sepia-charcoal (#241E1A) instead of harsh pure black
    rgba[:, :, 0] = 36
    rgba[:, :, 1] = 30
    rgba[:, :, 2] = 26
    rgba[:, :, 3] = (final_a * 255.0).astype(np.uint8)

    tex_path = OUT_TEX / "alphabet_wall_v12.png"
    Image.fromarray(rgba, "RGBA").save(tex_path, optimize=True)
    lay_path = OUT_TEX / "alphabet_layout_v12.json"
    lay_path.write_text(json.dumps(layout, indent=2), encoding="utf-8")
    print(f"[V12-TEX] Saved {tex_path.name} ({W}x{H} RGBA) & {lay_path.name} (26 bulbs)")


def build_chime_catcher_texture():
    """Classical Prussian-slate & antique gold-foil astronomical wind catcher sail (2x supersampled!)."""
    S = 2
    W, H = 384 * S, 640 * S
    im = Image.new("RGB", (W, H), (22, 34, 52))
    np_rng = np.random.default_rng(42)
    arr = np.asarray(im, dtype=np.float32)
    grain = np_rng.normal(0.0, 3.0, size=(H, W, 1))
    arr = np.clip(arr + grain, 0, 255).astype(np.uint8)
    im = Image.fromarray(arr, "RGB")
    d = ImageDraw.Draw(im)

    gold = (214, 176, 104)
    gold_dim = (158, 128, 76)

    d.rectangle([18 * S, 18 * S, W - 19 * S, H - 19 * S], outline=gold, width=3 * S)
    d.rectangle([28 * S, 28 * S, W - 29 * S, H - 29 * S], outline=gold_dim, width=S)

    cx, cy = W // 2, 245 * S
    for r, w_l, col in [(108 * S, 2 * S, gold), (82 * S, S, gold_dim), (46 * S, 2 * S, gold)]:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=w_l)
    d.line([cx - 126 * S, cy, cx + 126 * S, cy], fill=gold_dim, width=S)
    d.line([cx, cy - 126 * S, cx, cy + 126 * S], fill=gold_dim, width=S)
    d.ellipse([cx - 24 * S, cy - 24 * S, cx + 24 * S, cy + 24 * S], fill=gold)
    d.ellipse([cx - 13 * S, cy - 26 * S, cx + 31 * S, cy + 18 * S], fill=(22, 34, 52))

    for sy in [88 * S, 415 * S]:
        d.polygon([
            (cx, sy - 16 * S), (cx + 5 * S, sy - 5 * S), (cx + 16 * S, sy), (cx + 5 * S, sy + 5 * S),
            (cx, sy + 16 * S), (cx - 5 * S, sy + 5 * S), (cx - 16 * S, sy), (cx - 5 * S, sy - 5 * S),
        ], fill=gold)

    serif_p = Path(r"C:\Windows\Fonts\georgia.ttf")
    f1 = ImageFont.truetype(str(serif_p), 28 * S) if serif_p.exists() else ImageFont.load_default()
    f2 = ImageFont.truetype(str(serif_p), 17 * S) if serif_p.exists() else ImageFont.load_default()
    d.text((cx, 488 * S), "REVERIE", fill=gold, font=f1, anchor="mm")
    d.line([cx - 72 * S, 514 * S, cx + 72 * S, 514 * S], fill=gold_dim, width=S)
    d.text((cx, 542 * S), "NOCTURNE · IV", fill=gold_dim, font=f2, anchor="mm")

    im = im.resize((384, 640), Image.Resampling.LANCZOS)
    out_p = OUT_TEX / "chime_catcher_v12.png"
    im.save(out_p, optimize=True)
    print(f"[V12-TEX] Saved {out_p.name} (384x640, 2x AA)")


def build_clock_gong_audio():
    src = RAW_AUD / "westminster_clock_pd.ogg"
    out = OUT_AUD / "clock-gong.mp3"
    subprocess.check_call([
        "ffmpeg", "-y", "-v", "error",
        "-ss", "16.40", "-t", "4.10", "-i", str(src),
        "-af", "highpass=f=95,lowpass=f=3800,loudnorm=I=-21:TP=-3:LRA=11,afade=t=in:st=0:d=0.03,afade=t=out:st=3.20:d=0.90",
        "-ac", "1", "-ar", "32000", "-b:a", "48k",
        str(out),
    ])
    print(f"[V12-AUD] Mastered {out.name}: {out.stat().st_size:,} bytes ({out.stat().st_size/1024:.1f} KB)")


if __name__ == "__main__":
    build_starry_night_museum_maps()
    build_alphabet_wall_texture_and_layout()
    build_chime_catcher_texture()
    build_clock_gong_audio()

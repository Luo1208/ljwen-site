"""Generate V15 High-DPI Tactile Pinboard Notes (Direction A: Memory & Clue Easter Egg),
Refined Ballon d'Or Engraving, and Classical Cloth-Bound 4-Book Spine Atlas
into `v2-prototype/blender/prop_tex_v2/`.
"""
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

BLENDER_DIR = Path(__file__).resolve().parent
OUT = BLENDER_DIR / "prop_tex_v2"
OUT.mkdir(parents=True, exist_ok=True)

F_ZH_SERIF = "C:/Windows/Fonts/simsun.ttc"
F_ZH_KAI = "C:/Windows/Fonts/simkai.ttf"
F_ZH_SANS = "C:/Windows/Fonts/msyh.ttc"
F_EN_SERIF = "C:/Windows/Fonts/georgia.ttf"
F_EN_BOLD = "C:/Windows/Fonts/georgiab.ttf"
F_EN_ITALIC = "C:/Windows/Fonts/georgiai.ttf"
F_TIMES_B = "C:/Windows/Fonts/timesbd.ttf"
F_MONO = "C:/Windows/Fonts/consola.ttf"
F_MONO_B = "C:/Windows/Fonts/consolab.ttf"


def load_font(path: str, size: int):
    for cand in (path, F_ZH_SANS, "C:/Windows/Fonts/arial.ttf"):
        try:
            return ImageFont.truetype(cand, size)
        except Exception:
            continue
    return ImageFont.load_default()


def add_paper_texture(img: Image.Image, sigma: float, seed: int, warm_edge: float = 0.08) -> Image.Image:
    rng = np.random.default_rng(seed)
    arr = np.asarray(img, dtype=np.float32)
    h, w = arr.shape[:2]
    # Fine cotton paper grain + subtle horizontal fiber streaks
    noise = rng.normal(0.0, sigma, (h, w))
    fiber = rng.normal(0.0, sigma * 0.45, (h, 1))
    # Gentle aged vignette along perimeter edges
    yy, xx = np.mgrid[0:h, 0:w]
    nx = (xx / max(1, w - 1)) * 2.0 - 1.0
    ny = (yy / max(1, h - 1)) * 2.0 - 1.0
    r2 = np.clip((nx * nx + ny * ny) * 0.5, 0.0, 1.0)
    vig = 1.0 - warm_edge * (r2 ** 1.6)
    arr = arr * vig[:, :, None] + (noise + fiber)[:, :, None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def draw_four_point_star(d: ImageDraw.ImageDraw, cx: float, cy: float, r_out: float, r_in: float, fill):
    pts = [
        (cx, cy - r_out),
        (cx + r_in, cy - r_in),
        (cx + r_out, cy),
        (cx + r_in, cy + r_in),
        (cx, cy + r_out),
        (cx - r_in, cy + r_in),
        (cx - r_out, cy),
        (cx - r_in, cy - r_in),
    ]
    d.polygon(pts, fill=fill)


def make_v15_pinboard_notes():
    """6 authentic Direction-A memory & clue notes matching exact physical 3D paper aspect ratios!"""

    # 1. `pin_note_sub120.png` (512x512 square): Handwritten cream-ochre pace split card
    n1 = Image.new("RGB", (512, 512), (235, 217, 166))
    n1 = add_paper_texture(n1, 4.4, 151, warm_edge=0.10)
    d = ImageDraw.Draw(n1)
    # Subtle pale-blue index card ruling lines
    for y in range(148, 480, 44):
        d.line((28, y, 484, y), fill=(208, 194, 152), width=2)
    d.line((28, 134, 484, 134), fill=(166, 72, 54), width=3)
    d.text((38, 76), "HALF MARATHON · PACE CARD", fill=(134, 40, 26), font=load_font(F_MONO_B, 29))
    d.text((38, 154), "SUB 1:20", fill=(24, 19, 15), font=load_font(F_EN_BOLD, 92))
    d.text((40, 274), "PB 01:21:19  ->  3'46\"/KM", fill=(62, 46, 32), font=load_font(F_MONO_B, 29))
    d.text((44, 338), "5K  18:50     10K  37:40", fill=(42, 34, 26), font=load_font(F_MONO_B, 28))
    d.text((44, 392), "15K 56:30     稳住前十公里", fill=(78, 52, 36), font=load_font(F_ZH_KAI, 31))
    d.text((44, 446), "BIB A1832 · ADIOS PRO 4", fill=(120, 92, 56), font=load_font(F_MONO_B, 22))
    n1.save(OUT / "pin_note_sub120.png")

    # 2. `pin_note_receipt.png` (384x640 tall): CLUE 1/3 — Yellowed Radio Frequency Warning Log (`CH 04 · 22:08`)
    n2 = Image.new("RGB", (384, 640), (232, 224, 204))
    n2 = add_paper_texture(n2, 4.8, 152, warm_edge=0.14)
    d = ImageDraw.Draw(n2)
    c_ink = (34, 30, 26)
    c_red = (158, 36, 26)
    d.rectangle((18, 18, 366, 622), outline=(146, 134, 114), width=2)
    d.text((38, 78), "FREQ LOG · TRC-214", fill=(94, 82, 66), font=load_font(F_MONO_B, 25))
    d.line((32, 118, 352, 118), fill=(116, 104, 88), width=3)
    d.text((34, 142), "CH 04", fill=c_red, font=load_font(F_EN_BOLD, 50))
    d.text((232, 158), "22:08", fill=c_ink, font=load_font(F_MONO_B, 34))
    d.line((32, 220, 352, 220), fill=(140, 128, 112), width=2)
    d.text((38, 246), "关灯后", fill=c_red, font=load_font(F_ZH_KAI, 46))
    d.text((38, 304), "别接四号台。", fill=c_ink, font=load_font(F_ZH_KAI, 46))
    # Hand-drawn red pencil circle warning around tiny desk lamp glyph
    d.ellipse((46, 382, 160, 488), outline=c_red, width=4)
    d.ellipse((52, 388, 154, 482), outline=(176, 56, 42), width=2)
    # Minimal lamp silhouette inside circle
    d.polygon([(80, 434), (126, 434), (114, 408), (92, 408)], fill=c_ink)
    d.line((103, 434, 103, 468), fill=c_ink, width=4)
    d.line((84, 468, 122, 468), fill=c_ink, width=5)
    d.text((178, 402), "KEEP", fill=c_red, font=load_font(F_MONO_B, 32))
    d.text((178, 442), "LAMP ON", fill=c_red, font=load_font(F_MONO_B, 30))
    # Faint crossed-out R-U-N pencil scribble & clue mark [ I ]
    d.text((40, 522), "R - U - N", fill=(108, 98, 86), font=load_font(F_MONO_B, 30))
    d.line((36, 538, 206, 534), fill=c_red, width=3)
    d.line((38, 544, 202, 540), fill=c_red, width=2)
    d.text((284, 566), "[ I ]", fill=c_red, font=load_font(F_EN_BOLD, 28))
    n2.save(OUT / "pin_note_receipt.png")

    # 3. `pin_note_ticket.png` (640x320 wide): Commemorative Football Final Ticket Stub (`LUSAIL · 18.12.2022`)
    n3 = Image.new("RGB", (640, 320), (234, 224, 198))
    n3 = add_paper_texture(n3, 4.4, 153, warm_edge=0.11)
    d = ImageDraw.Draw(n3)
    c_sky = (44, 96, 148)
    c_gold = (158, 118, 42)
    d.rectangle((18, 18, 622, 302), outline=c_gold, width=4)
    d.rectangle((28, 46, 612, 106), fill=(26, 44, 68))
    # Argentina sky-blue stripe accent along stub left edge
    d.rectangle((28, 106, 44, 290), fill=c_sky)
    d.text((48, 58), "LUSAIL STADIUM  ·  FINAL", fill=(242, 222, 174), font=load_font(F_MONO_B, 33))
    d.text((62, 130), "ARG  3-3  FRA", fill=(24, 22, 20), font=load_font(F_EN_BOLD, 44))
    d.text((414, 142), "(4-2 P)", fill=(154, 42, 28), font=load_font(F_MONO_B, 28))
    d.text((66, 200), "18 DEC 2022  ·  MATCH 64  ·  120'", fill=(62, 54, 44), font=load_font(F_MONO_B, 26))
    d.text((66, 246), "NO. 10  ·  A LONG WAIT ANSWERED", fill=c_sky, font=load_font(F_MONO_B, 25))
    # Subtle perforation dashes on right stub
    for py in range(118, 288, 16):
        d.line((560, py, 560, py + 8), fill=(152, 138, 112), width=3)
    d.text((572, 182), "10", fill=c_gold, font=load_font(F_EN_BOLD, 34))
    n3.save(OUT / "pin_note_ticket.png")

    # 4. `pin_note_todo.png` (512x512 square): Hand-Drawn Alpine Climb Elevation Profile (`COL DU GALIBIER · 2,642m`)
    n4 = Image.new("RGB", (512, 512), (222, 224, 212))
    n4 = add_paper_texture(n4, 4.2, 154, warm_edge=0.10)
    d = ImageDraw.Draw(n4)
    # Fine millimeter drafting grid
    for gx in range(36, 480, 36):
        d.line((gx, 136, gx, 384), fill=(196, 200, 186), width=1)
    for gy in range(144, 390, 36):
        d.line((36, gy, 476, gy), fill=(196, 200, 186), width=1)
    d.text((38, 72), "STAGE PROFILE · HC", fill=(164, 112, 24), font=load_font(F_MONO_B, 26))
    d.text((38, 102), "COL DU GALIBIER", fill=(26, 30, 28), font=load_font(F_EN_BOLD, 42))
    # Elevation polygon & bold ink summit line
    pts = [
        (40, 368), (92, 352), (146, 326), (198, 294), (252, 268),
        (308, 232), (358, 198), (398, 174), (424, 166), (468, 258),
    ]
    poly = [(40, 382)] + pts + [(468, 382)]
    d.polygon(poly, fill=(198, 184, 146))
    d.line(pts, fill=(32, 34, 30), width=5)
    # Summit yellow marker dot & callout
    d.ellipse((414, 156, 434, 176), fill=(214, 160, 28), outline=(30, 26, 18), width=3)
    d.text((284, 148), "2,642m", fill=(142, 42, 26), font=load_font(F_MONO_B, 28))
    d.line((36, 382, 476, 382), fill=(58, 60, 54), width=3)
    d.text((40, 404), "17.7 KM · AVG 6.9% · MAX 10.1%", fill=(46, 52, 44), font=load_font(F_MONO_B, 24))
    d.text((40, 446), "咬住前轮，听见自己的呼吸。", fill=(66, 62, 52), font=load_font(F_ZH_KAI, 29))
    n4.save(OUT / "pin_note_todo.png")

    # 5. `pin_note_starcard.png` (512x384 landscape): CLUE 2/3 — Tomorrow Express Postal Receipt
    n5 = Image.new("RGB", (512, 384), (236, 228, 210))
    n5 = add_paper_texture(n5, 4.6, 155, warm_edge=0.12)
    d = ImageDraw.Draw(n5)
    d.rectangle((18, 18, 494, 366), outline=(58, 50, 42), width=3)
    d.rectangle((18, 56, 494, 114), fill=(30, 28, 25))
    d.text((34, 70), "明日快递 · 跨日回执", fill=(242, 232, 210), font=load_font(F_ZH_SERIF, 27))
    d.text((406, 73), "T+1D", fill=(230, 178, 92), font=load_font(F_MONO_B, 25))
    d.text((36, 140), "投递规则：每日零点仅派送一封", fill=(36, 32, 28), font=load_font(F_ZH_SERIF, 27))
    d.text((36, 184), "收件处：右书柜底层半掩纸箱", fill=(68, 60, 50), font=load_font(F_ZH_KAI, 26))
    d.line((34, 232, 478, 232), fill=(154, 142, 122), width=2)
    d.text((36, 254), "RULE: 1 SLIP / LOCAL DAY", fill=(86, 74, 58), font=load_font(F_MONO_B, 22))
    d.text((36, 296), "盖章签收后 · 次日续递", fill=(144, 42, 28), font=load_font(F_ZH_SERIF, 26))
    # Cinnabar circular postmark on right
    d.ellipse((356, 242, 464, 350), outline=(162, 46, 32), width=4)
    d.ellipse((364, 250, 456, 342), outline=(162, 46, 32), width=2)
    d.text((380, 274), "跨日", fill=(162, 46, 32), font=load_font(F_ZH_SERIF, 30))
    d.text((384, 312), "[ II ]", fill=(162, 46, 32), font=load_font(F_EN_BOLD, 20))
    n5.save(OUT / "pin_note_starcard.png")

    # 6. `pin_note_quote.png` (512x512 square): CLUE 3/3 — Midnight Cipher Card (`DREAMER`)
    n6 = Image.new("RGB", (512, 512), (26, 38, 60))
    n6 = add_paper_texture(n6, 3.6, 156, warm_edge=0.14)
    d = ImageDraw.Draw(n6)
    c_g = (222, 184, 112)
    c_ivory = (238, 228, 206)
    d.rectangle((24, 24, 488, 488), outline=c_g, width=3)
    d.rectangle((34, 34, 478, 478), outline=(112, 126, 152), width=1)
    # Minimal celestial ring & 4-point star emblem
    d.ellipse((194, 72, 318, 196), outline=c_g, width=2)
    draw_four_point_star(d, 256, 134, 26, 8, (242, 208, 136))
    d.text((76, 224), "三处暗记连成一线", fill=c_ivory, font=load_font(F_ZH_SERIF, 44))
    d.text((76, 286), "左墙灯串会回应你", fill=c_g, font=load_font(F_ZH_SERIF, 44))
    d.line((92, 362, 420, 362), fill=(138, 124, 92), width=2)
    # 7 quiet spaced cipher letters
    d.text((92, 388), "D · R · E · A · M · E · R", fill=(182, 196, 218), font=load_font(F_MONO_B, 25))
    d.text((216, 434), "[ III ]", fill=c_g, font=load_font(F_EN_BOLD, 26))
    n6.save(OUT / "pin_note_quote.png")
    print("[TEX-V15] Regenerated all 6 authentic Direction-A Pinboard notes!", flush=True)


def make_v15_ballon_dor_engraving():
    """Cleaner, higher-contrast museum Ballon d'Or engraving (`BALLON D'OR / Lionel Messi / 2023`)."""
    W = H = 1024
    mask = Image.new("L", (W, H), 0)
    md = ImageDraw.Draw(mask)
    cx, cy = W * 0.5, H * 0.5

    def draw_spaced(x_c, y_c, text, font, fill, tracking=0.0):
        ws = [md.textbbox((0, 0), ch, font=font)[2] - md.textbbox((0, 0), ch, font=font)[0] for ch in text]
        tot = sum(ws) + tracking * max(0, len(text) - 1)
        bb = md.textbbox((0, 0), text, font=font)
        th = bb[3] - bb[1]
        x = x_c - tot * 0.5
        y = y_c - th * 0.5 - bb[1]
        for ch, cw in zip(text, ws):
            md.text((x, y), ch, font=font, fill=fill)
            x += cw + tracking

    f_top = load_font(F_EN_BOLD, 46)
    f_name = load_font(F_EN_BOLD, 104)
    f_year = load_font(F_TIMES_B, 98)

    # Clean museum hierarchy — remove visually noisy tiny subtext so `Lionel Messi / 2023` reads unmistakably!
    draw_spaced(cx, cy - 168, "BALLON D'OR", f_top, 210, tracking=10.0)
    md.line([(cx - 170, cy - 110), (cx + 170, cy - 110)], fill=185, width=4)
    draw_spaced(cx, cy - 18, "Lionel Messi", f_name, 255, tracking=2.0)
    md.line([(cx - 135, cy + 68), (cx - 24, cy + 68)], fill=180, width=3)
    md.line([(cx + 24, cy + 68), (cx + 135, cy + 68)], fill=180, width=3)
    md.polygon([(cx, cy + 54), (cx + 13, cy + 68), (cx, cy + 82), (cx - 13, cy + 68)], fill=230)
    draw_spaced(cx, cy + 150, "2023", f_year, 255, tracking=16.0)

    mask_soft = mask.filter(ImageFilter.GaussianBlur(radius=1.25))
    depth = np.asarray(mask_soft, dtype=np.float32) / 255.0

    rng = np.random.default_rng(2023)
    grain_y = rng.normal(0.0, 1.0, (H, 1)).astype(np.float32)
    grain_xy = rng.normal(0.0, 1.0, (H, W)).astype(np.float32)
    brush = np.clip(0.5 + 0.035 * grain_y + 0.018 * grain_xy, 0.0, 1.0)

    gold_hi = np.array([250.0, 200.0, 82.0], dtype=np.float32)
    gold_etch = np.array([44.0, 26.0, 8.0], dtype=np.float32)
    d3 = depth[..., None]
    albedo = gold_hi * (1.0 - d3 * 0.92) + gold_etch * (d3 * 0.92)
    albedo *= (0.97 + 0.06 * brush[..., None])
    Image.fromarray(np.clip(albedo, 0, 255).astype(np.uint8), mode="RGB").save(OUT / "ballon_dor_engraving_v14_albedo.png")

    rough = 0.13 + 0.022 * brush + depth * 0.48
    Image.fromarray(np.clip(rough * 255.0, 0, 255).astype(np.uint8), mode="L").save(OUT / "ballon_dor_engraving_v14_rough.png")

    h = -depth * 2.8 + (brush - 0.5) * 0.05
    gx = np.zeros_like(h)
    gy = np.zeros_like(h)
    gx[:, 1:-1] = (h[:, 2:] - h[:, :-2]) * 0.5
    gy[1:-1, :] = (h[2:, :] - h[:-2, :]) * 0.5
    nx, ny, nz = -gx * 4.0, gy * 4.0, np.ones_like(h)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    normal_u8 = np.stack([
        np.clip((nx * inv * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((ny * inv * 0.5 + 0.5) * 255.0, 0, 255),
        np.clip((nz * inv * 0.5 + 0.5) * 255.0, 0, 255),
    ], axis=-1).astype(np.uint8)
    Image.fromarray(normal_u8, mode="RGB").save(OUT / "ballon_dor_engraving_v14_normal.png")
    print("[TEX-V15] Refined Ballon d'Or engraving maps (crisp Lionel Messi / 2023)!", flush=True)


def make_v15_classical_4books():
    """Refined classical cloth-bound 4-volume monograph spines (`hero_4books_v7_atlas.png`):
    - Removes boxy UI-button rectangles around 01-04
    - Uses authentic European cloth-binding raised spine bands, muted antique gold foil & fine linen weave."""
    W, H = 1024, 1024
    img = Image.new("RGB", (W, H), (34, 28, 24))
    rng = np.random.default_rng(1504)
    specs = [
        # (cloth_bg, foil_gold, main_ink, zh, en_italic, roman_num)
        ((34, 48, 66),   (208, 178, 122), (234, 224, 202), "藏录", "Curation", "IV"),
        ((46, 62, 48),   (210, 186, 134), (236, 226, 206), "思考", "Notes",    "III"),
        ((118, 44, 32),  (222, 196, 150), (242, 232, 214), "造物", "Projects", "II"),
        ((164, 128, 68), (48, 34, 20),    (32, 22, 14),    "档案", "Profile",  "I"),
    ]
    for i, (bg, foil, ink, zh, en, roman) in enumerate(specs):
        y0 = i * 256
        band = Image.new("RGB", (W, 256), bg)
        arr = np.array(band, dtype=np.float32)
        ys = np.linspace(-1.0, 1.0, 256)[:, None]
        # Authentic rounded spine curvature shading + fine woven bookcloth crosshatch
        curve = 0.72 + 0.30 * (1.0 - ys * ys)
        weave_x = np.sin(np.arange(W)[None, :] * 1.35) * 1.8
        weave_y = np.sin(np.arange(256)[:, None] * 1.65) * 1.4
        grain = rng.normal(0.0, 4.2, (256, W))
        # Subtle raised binding hubs along spine left & right
        hubs = np.zeros((1, W), dtype=np.float32)
        for hx in (166, 854):
            dx = np.arange(W) - hx
            hubs += np.exp(-0.5 * (dx / 7.5) ** 2) * 18.0 - np.exp(-0.5 * ((dx - 9.0) / 5.5) ** 2) * 14.0
        for c in range(3):
            arr[:, :, c] = np.clip(arr[:, :, c] * curve + weave_x + weave_y + grain + hubs, 0, 255)
        band = Image.fromarray(arr.astype(np.uint8))
        d = ImageDraw.Draw(band)

        # Delicate blind-debossed top/bottom fillet rules (no clunky UI rectangle!)
        d.line((28, 22, W - 28, 22), fill=foil, width=2)
        d.line((28, 234, W - 28, 234), fill=foil, width=2)
        # Double raised spine gilt hairlines flanking the center title compartment
        for gx in (154, 178, 842, 866):
            d.line((gx, 28, gx, 228), fill=foil, width=2)

        # Roman volume numeral left of hub (clean classical bookplate feel)
        f_rom = load_font(F_EN_BOLD, 54)
        bb_r = d.textbbox((0, 0), roman, font=f_rom)
        rx = 90 - (bb_r[2] - bb_r[0]) * 0.5
        d.text((rx, 94), roman, fill=foil, font=f_rom)

        # Crisp Classical Chinese Serif Title + Italic Serif English Subtitle
        d.text((228, 66), zh, fill=ink, font=load_font(F_ZH_SERIF, 102))
        d.text((488, 92), en, fill=foil, font=load_font(F_EN_ITALIC, 62))

        # Tiny classical star colophon right of right hub
        draw_four_point_star(d, 938, 128, 17, 5.5, foil)
        img.paste(band, (0, y0))

    img.save(OUT / "hero_4books_v7_atlas.png")
    print("[TEX-V15] Refined classical cloth-bound hero_4books_v7_atlas.png!", flush=True)


if __name__ == "__main__":
    make_v15_pinboard_notes()
    make_v15_ballon_dor_engraving()
    make_v15_classical_4books()

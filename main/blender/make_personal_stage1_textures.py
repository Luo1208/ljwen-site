"""Generate all personalized Stage 1 textures for 空想阁 · LJWen V2 (Ticket 07 Curation):
Outputs strictly into `v2-prototype/blender/prop_tex_v2/` (NEVER touches Pass 3.1 baseline or ljwen-site).

1. messi_mate_wrap.png            — Cylindrical stoneware Mate gourd wrap with vintage hand-drawn chibi Messi #10 & ★★★
2. taped_poster_v2_albedo.png     — Deep Prussian Midnight Blue Risograph poster (`REVERIE / 空想阁 / 织梦者的墓场 / 前方没有高能，一切都如约而至`)
   + taped_poster_v2_foil.png     — Pixel-registered metallic gold foil mask (armillary + waning crescent + stars + 织梦者的墓场)
3. sticky_note_v2.png             — Personal handwritten monitor sticky note (`TONIGHT / 10km easy ✓ / check hkcloud / listen to rain`)
4. hero_messi.png, hero_osako.png, hero_vingegaard.png
                                  — Warm silver-gelatin B&W darkroom prints with ~12-15% selective hero accent color
5. personal_pb_frame.png          — User half-marathon PB photo (deepened noir visor shadow over eyes + softened race top banner + crisp A1832 + teal/coral shoe tint + archival darkroom mat `01:21:19 · 3'48"/KM · BIB A1832`)
6. huashan_sunrise_frame.png      — User Huashan sunrise back-view photo (full color, gently tamed paper highlights + warm archival mat)
7. ball_al_hilm_2022_{albedo,bump}.png    — 2022 World Cup Final `Al Hilm` champagne-gold & deep burgundy geometric panels
8. ball_trionda_2026_{albedo,bump}.png    — 2026 World Cup Final `Trionda Final` 4-panel gold/black/white/red fluid trophy waves
9. ticket_bernabeu.png            — Tiny vintage archival ticket stub `23.04.2017 · 92' · BERNABÉU`
10. walkie_label.png              — Hand-written yellowed tape strip `CH 04 · LJWEN` for 80s TRC-214 walkie-talkie
11. shoe_side_{pro4,sen11,adios9}.png — Crisp color-accurate side livery maps for the 3 Adidas Adizero racing shoes
"""
import math
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance

OUT = Path(__file__).resolve().parent / "prop_tex_v2"
OUT.mkdir(parents=True, exist_ok=True)

REF_Q2 = Path(os.environ.get("LJWEN_REF_Q2", str(OUT / "refs_q2")))
REF_Q3 = Path(os.environ.get("LJWEN_REF_Q3", str(OUT / "refs_q3")))
MESSI_CHIBI = Path(os.environ.get("LJWEN_MESSI_CHIBI", str(OUT / "messi_chibi.jpg")))

F_ZH_SERIF = [r"C:\Windows\Fonts\NotoSerifSC-VF.ttf", r"C:\Windows\Fonts\simsun.ttc", r"C:\Windows\Fonts\msyh.ttc"]
F_ZH_FANG  = [r"C:\Windows\Fonts\simfang.ttf", r"C:\Windows\Fonts\NotoSerifSC-VF.ttf", r"C:\Windows\Fonts\simsun.ttc"]
F_ZH_KAI   = [r"C:\Windows\Fonts\simkai.ttf", r"C:\Windows\Fonts\simfang.ttf", r"C:\Windows\Fonts\NotoSerifSC-VF.ttf"]
F_EN_ROMAN = [r"C:\Windows\Fonts\constan.ttf", r"C:\Windows\Fonts\georgia.ttf", r"C:\Windows\Fonts\times.ttf"]
F_EN_BOLD  = [r"C:\Windows\Fonts\timesbd.ttf", r"C:\Windows\Fonts\NotoSerifSC-VF.ttf", r"C:\Windows\Fonts\georgiab.ttf"]
F_MONO     = [r"C:\Windows\Fonts\consola.ttf", r"C:\Windows\Fonts\cour.ttf"]


def load_font(paths: list[str], size: int):
    for p in paths:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def add_grain(img: Image.Image, strength=5.0, seed=42):
    rng = np.random.default_rng(seed)
    arr = np.array(img, dtype=np.float32) + rng.normal(0, strength, (img.height, img.width, 1))
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def draw_tracked_text(draw: ImageDraw.ImageDraw, xy, text: str, font, fill, tracking: float = 0.0, anchor_center: bool = False):
    widths = [draw.textbbox((0, 0), ch, font=font)[2] - draw.textbbox((0, 0), ch, font=font)[0] for ch in text]
    total_w = sum(widths) + tracking * max(0, len(text) - 1)
    x, y = xy
    if anchor_center:
        x = x - total_w * 0.5
    for ch, w in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=fill)
        x += w + tracking
    return total_w


def draw_four_point_star(draw: ImageDraw.ImageDraw, cx: float, cy: float, r_outer: float, r_inner: float, fill):
    pts = []
    for k in range(8):
        ang = k * math.pi / 4.0 - math.pi / 2.0
        r = r_outer if k % 2 == 0 else r_inner
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    draw.polygon(pts, fill=fill)


# ==================== 1. MESSI MATE CUP STONEWARE WRAP ====================

def make_messi_mate_wrap():
    W, H = 1024, 512
    src = Image.open(MESSI_CHIBI).convert("RGB")
    s_arr = np.array(src, dtype=np.float32)
    # Sample exact background color from corners so blend is 100% seamless
    corners = np.concatenate([
        s_arr[:24, :24].reshape(-1, 3),
        s_arr[:24, -24:].reshape(-1, 3),
        s_arr[-24:, :24].reshape(-1, 3),
        s_arr[-24:, -24:].reshape(-1, 3),
    ], axis=0)
    bg_col = tuple(int(c) for c in np.median(corners, axis=0))

    canvas = Image.new("RGB", (W, H), bg_col)
    # Crop tight around illustration & place cleanly on front face (u ~ 0.5, facing -Y!)
    # Lathe UV wraps u=0 at -X, u=0.25 at -Y, u=0.5 at +X, u=0.75 at +Y — let's check _add_lathe:
    # atan2(y, x)/(2*pi)+0.5 -> at (0, -R) atan2(-1,0)=-pi/2 -> u = 0.25!
    # We'll place Messi centered at u=0.25 (facing camera -Y cleanly!) and also rotate cup slightly if needed.
    # Crop middle 68% of square source so Messi fills cup belly gracefully without vertical distortion
    sw, sh = src.size
    crop = src.crop((int(sw * 0.16), int(sh * 0.14), int(sw * 0.84), int(sh * 0.86)))
    # Stretch slightly horizontally to compensate cylindrical wrap aspect (circumference ~27cm vs height ~8.5cm -> 3.17x!)
    # On cylinder 1024x512 (2:1), a 1:1 graphic needs width ~ 0.65 * height in pixels to appear unstretched!
    th = 340
    tw = int(th * 0.72)
    patch = crop.resize((tw, th), Image.Resampling.LANCZOS)

    # Radial soft alpha feather on patch edges so zero rectangular seam
    py, px = np.mgrid[0:th, 0:tw]
    nx = np.abs((px - tw * 0.5) / (tw * 0.5))
    ny = np.abs((py - th * 0.5) / (th * 0.5))
    edge = np.maximum(nx, ny)
    alpha = np.clip((1.0 - edge) / 0.16, 0.0, 1.0)
    mask = Image.fromarray((alpha * 255).astype(np.uint8), mode="L")

    cx = int(W * 0.25)  # Faces -Y (toward viewer!)
    cy = int(H * 0.52)  # Belly middle of Mate gourd
    canvas.paste(patch, (cx - tw // 2, cy - th // 2), mask)

    # Subtle authentic hand-thrown stoneware clay speckles across entire cup
    rng = np.random.default_rng(10)
    arr = np.array(canvas, dtype=np.float32)
    arr += rng.normal(0, 2.4, (H, W, 1))
    # Tiny dark mineral stoneware flecks (sparse & organic)
    flecks = rng.random((H, W)) < 0.0022
    arr[flecks] *= 0.74
    # Subtle warm hand-glazed vertical tonal variation near rim & base
    ys = np.linspace(0, 1, H)[:, None]
    glaze = 0.94 + 0.08 * np.sin(ys * math.pi)
    arr *= glaze[:, :, None]

    out_img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    p = OUT / "messi_mate_wrap.png"
    out_img.save(p)
    print(f"[TEX-V2] {p.name}")


# ==================== 2. RIGHT WINDOW POSTER (ALBEDO + METALLIC GOLD FOIL MASK) ====================

def make_taped_poster_v2():
    """Deep Prussian Midnight Blue Risograph poster + matching gold foil metallic mask:
    Top: REVERIE + ✦
    Center: Copperplate celestial armillary × antique gold waning crescent moon × drifting dust
    Bottom layered Chinese art typography:
      空想阁
      织梦者的墓场
      — ✦ —
      前方没有高能，一切都如约而至
      LJWEN.COM · 二〇二六
    """
    W, H = 1536, 2048
    # Deep Prussian Midnight Blue (muted & tactile under 2450K warm lamp, never cheap bright royal blue!)
    img = Image.new("RGB", (W, H), (22, 37, 68))
    rng = np.random.default_rng(77)
    arr = np.array(img, dtype=np.float32)
    xs = np.linspace(0, 1, W)[None, :]
    ys = np.linspace(0, 1, H)[:, None]
    # Organic Risograph soy-ink mottling + subtle vignette + paper fiber grain
    mottle = (
        1.0
        + 0.055 * np.sin(xs * 11.0 + 0.4) * np.cos(ys * 9.0 - 0.3)
        + 0.030 * np.cos(xs * 27.0 - ys * 19.0)
    )
    vign = 1.0 - 0.14 * ((xs - 0.5) ** 2 + (ys - 0.5) ** 2) * 2.2
    grain = rng.normal(0, 5.5, (H, W, 1))
    arr = arr * mottle[:, :, None] * vign[:, :, None] + grain
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

    # Gold foil metallic mask (0 = matte riso paper, 255 = antique gold metallic foil)
    foil = Image.new("L", (W, H), 0)

    d = ImageDraw.Draw(img)
    df = ImageDraw.Draw(foil)

    parchment = (232, 223, 204)
    parchment_soft = (182, 188, 204)
    gold = (212, 178, 114)
    gold_dim = (158, 134, 92)
    line_blue = (72, 98, 146)

    # Delicate antique border hairline inset
    d.rectangle((54, 54, W - 54, H - 54), outline=line_blue, width=2)
    d.rectangle((66, 66, W - 66, H - 66), outline=(52, 74, 114), width=1)

    # Top header: wide-tracked Roman serif REVERIE + antique gold 4-point star ✦
    f_rev = load_font(F_EN_ROMAN, 118)
    draw_tracked_text(d, (112, 108), "REVERIE", f_rev, parchment, tracking=26)
    draw_four_point_star(d, W - 154, 170, 38, 10, gold)
    draw_four_point_star(df, W - 154, 170, 38, 10, 255)
    # Subtle coordinate tick below REVERIE
    d.line((112, 248, W - 112, 248), fill=line_blue, width=2)

    # Center Copperplate Celestial Armillary × Waning Crescent Moon × Drifting Star Dust
    cx, cy = W // 2, 795

    # Fine outer celestial compass circle + 72 degree tick marks
    R_OUT = 420
    d.ellipse((cx - R_OUT, cy - R_OUT, cx + R_OUT, cy + R_OUT), outline=parchment_soft, width=2)
    d.ellipse((cx - R_OUT + 18, cy - R_OUT + 18, cx + R_OUT - 18, cy + R_OUT - 18), outline=line_blue, width=2)
    for deg in range(0, 360, 5):
        rad = math.radians(deg)
        r1 = R_OUT - (18 if deg % 15 == 0 else 9)
        r2 = R_OUT
        col = gold if deg % 30 == 0 else parchment_soft
        w_l = 3 if deg % 30 == 0 else 1
        d.line((cx + math.cos(rad) * r1, cy + math.sin(rad) * r1, cx + math.cos(rad) * r2, cy + math.sin(rad) * r2), fill=col, width=w_l)
        if deg % 30 == 0:
            df.line((cx + math.cos(rad) * r1, cy + math.sin(rad) * r1, cx + math.cos(rad) * r2, cy + math.sin(rad) * r2), fill=220, width=w_l)

    # Delicate cardinal crosshairs
    d.line((cx - R_OUT - 48, cy, cx + R_OUT + 48, cy), fill=line_blue, width=2)
    d.line((cx, cy - R_OUT - 48, cx, cy + R_OUT + 48), fill=line_blue, width=2)

    # Tilted orbital armillary rings (gold foil + dotted parchment copperplate lines)
    ring_specs = [
        (26,  430, 158, gold, True,  4, False),
        (-28, 430, 158, gold, True,  4, False),
        (26,  388, 128, parchment_soft, False, 2, True),
        (-28, 388, 128, parchment_soft, False, 2, True),
        (6,   325, 325, gold_dim, True, 3, True),
        (-10, 225, 225, parchment_soft, False, 2, True),
    ]
    for ang_deg, rx, ry, col, is_foil, width, dashed in ring_specs:
        ang = math.radians(ang_deg)
        ca, sa = math.cos(ang), math.sin(ang)
        N = 180
        pts = []
        for k in range(N + 1):
            t = 2.0 * math.pi * k / N
            x0, y0 = rx * math.cos(t), ry * math.sin(t)
            pts.append((cx + x0 * ca - y0 * sa, cy + x0 * sa + y0 * ca))
        step = 2 if dashed else 1
        for k in range(0, N, step):
            d.line((pts[k], pts[k + 1]), fill=col, width=width)
            if is_foil:
                df.line((pts[k], pts[k + 1]), fill=240, width=width)

    # Antique-gold waning crescent moon at the heart of the armillary!
    moon_r = 96
    moon_img = Image.new("L", (W, H), 0)
    dm = ImageDraw.Draw(moon_img)
    dm.ellipse((cx - moon_r, cy - moon_r, cx + moon_r, cy + moon_r), fill=255)
    # Carve shadow disk offset up-right for elegant slender waning crescent
    dm.ellipse((cx - moon_r + 42, cy - moon_r - 18, cx + moon_r + 36, cy + moon_r - 24), fill=0)
    m_arr = np.array(moon_img) > 128
    img_arr = np.array(img)
    foil_arr = np.array(foil)
    img_arr[m_arr] = gold
    foil_arr[m_arr] = 255
    img = Image.fromarray(img_arr)
    foil = Image.fromarray(foil_arr)
    d = ImageDraw.Draw(img)
    df = ImageDraw.Draw(foil)

    # Delicate drifting zero-gravity star dust & tiny 4-point sparkles
    star_rng = np.random.default_rng(2026)
    for _ in range(52):
        rad = star_rng.uniform(135, 510)
        theta = star_rng.uniform(0, 2 * math.pi)
        sx = cx + math.cos(theta) * rad
        sy = cy + math.sin(theta) * rad * 0.88
        if 110 < sx < W - 110 and 290 < sy < 1260:
            sr = star_rng.uniform(2.0, 4.8)
            is_g = star_rng.random() < 0.55
            col = gold if is_g else parchment
            d.ellipse((sx - sr, sy - sr, sx + sr, sy + sr), fill=col)
            if is_g:
                df.ellipse((sx - sr, sy - sr, sx + sr, sy + sr), fill=230)
    for (sx, sy, ro) in [(cx - 340, cy - 260, 18), (cx + 350, cy - 220, 14), (cx + 285, cy + 250, 20), (cx - 260, cy + 275, 13)]:
        draw_four_point_star(d, sx, sy, ro, ro * 0.28, gold)
        draw_four_point_star(df, sx, sy, ro, ro * 0.28, 255)

    # Bottom Layered Chinese Art Typography
    # 1) 「空想阁」 — Slender carved classical Song art title (horizontally condensed 0.82x for tall woodblock grace!)
    title_layer = Image.new("RGBA", (1100, 240), (0, 0, 0, 0))
    dt = ImageDraw.Draw(title_layer)
    f_title = load_font(F_ZH_SERIF, 162)
    draw_tracked_text(dt, (550, 26), "空想阁", f_title, (*parchment, 255), tracking=58, anchor_center=True)
    # Slight vertical elongation (0.83 width) + crisp edge -> museum carved slender Song aesthetic!
    title_slender = title_layer.resize((int(1100 * 0.83), 240), Image.Resampling.LANCZOS)
    img.paste(title_slender, (cx - title_slender.width // 2, 1338), title_slender)

    # 2) 「织梦者的墓场」 — Wide-tracked slender FangSong in matte antique gold (WITH gold foil metallic mask!)
    f_sub = load_font(F_ZH_FANG, 54)
    draw_tracked_text(d, (cx, 1574), "织梦者的墓场", f_sub, gold, tracking=26, anchor_center=True)
    draw_tracked_text(df, (cx, 1574), "织梦者的墓场", f_sub, 245, tracking=26, anchor_center=True)

    # 3) Delicate hairline antique-gold divider — ✦ —
    y_div = 1668
    d.line((cx - 290, y_div, cx - 42, y_div), fill=gold_dim, width=2)
    d.line((cx + 42, y_div, cx + 290, y_div), fill=gold_dim, width=2)
    df.line((cx - 290, y_div, cx - 42, y_div), fill=200, width=2)
    df.line((cx + 42, y_div, cx + 290, y_div), fill=200, width=2)
    draw_four_point_star(d, cx, y_div, 16, 4.5, gold)
    draw_four_point_star(df, cx, y_div, 16, 4.5, 255)

    # 4) 「前方没有高能，一切都如约而至」 — Graceful thin KaiTi pen script inscription
    f_quote = load_font(F_ZH_KAI, 52)
    draw_tracked_text(d, (cx, 1718), "前方没有高能，一切都如约而至", f_quote, parchment, tracking=10, anchor_center=True)

    # 5) Footer: LJWEN.COM · 二〇二六 (restrained low-contrast typographic colophon)
    f_foot_en = load_font(F_MONO, 30)
    f_foot_zh = load_font(F_ZH_FANG, 32)
    foot_col = (146, 158, 184)
    # Render combined cleanly centered
    part1 = "LJWEN.COM  ·  "
    part2 = "二〇二六"
    w1 = d.textbbox((0, 0), part1, font=f_foot_en)[2]
    w2 = d.textbbox((0, 0), part2, font=f_foot_zh)[2]
    x0 = cx - (w1 + w2) * 0.5
    d.text((x0, 1862), part1, font=f_foot_en, fill=foot_col)
    d.text((x0 + w1, 1858), part2, font=f_foot_zh, fill=foot_col)

    # Tiny subtle riso misregistration softness (0.4px micro ink softness)
    img = img.filter(ImageFilter.GaussianBlur(radius=0.35))

    p_alb = OUT / "taped_poster_v2_albedo.png"
    p_foil = OUT / "taped_poster_v2_foil.png"
    img.save(p_alb)
    foil.save(p_foil)
    print(f"[TEX-V2] {p_alb.name} + {p_foil.name}")


# ==================== 3. MONITOR STICKY NOTE V2 ====================

def make_sticky_note_v2():
    W, H = 512, 512
    img = Image.new("RGB", (W, H), (222, 198, 130))
    img = add_grain(img, 5.5, 88)
    d = ImageDraw.Draw(img)
    ink = (42, 34, 28)
    rust = (132, 46, 28)
    muted = (96, 80, 60)
    d.text((46, 56), "TONIGHT", fill=rust, font=load_font(F_MONO, 44))
    d.line((44, 118, 452, 118), fill=(182, 156, 98), width=3)
    d.text((46, 154), "· 10km easy  ✓", fill=ink, font=load_font(F_MONO, 38))
    d.text((46, 226), "· check hkcloud", fill=ink, font=load_font(F_MONO, 38))
    d.text((46, 298), "· listen to rain", fill=ink, font=load_font(F_MONO, 38))
    d.text((46, 404), "me@ljwen.com", fill=muted, font=load_font(F_MONO, 32))
    p = OUT / "sticky_note_v2.png"
    img.save(p)
    print(f"[TEX-V2] {p.name}")


# ==================== 4. DARKROOM SILVER-GELATIN HERO PHOTOS ====================

def grade_silver_gelatin(img_rgb: Image.Image, keep_mask: np.ndarray, accent_mix=0.72, contrast=1.22, warm_tint=(1.04, 1.00, 0.92)):
    """Museum-grade high-contrast warm silver-gelatin B&W with restrained selective color preservation."""
    arr = np.array(img_rgb, dtype=np.float32) / 255.0
    # Warm film luminance weights
    lum = 0.299 * arr[:, :, 0] + 0.587 * arr[:, :, 1] + 0.114 * arr[:, :, 2]
    # Filmic S-curve contrast
    lum = np.clip((lum - 0.5) * contrast + 0.5, 0.0, 1.0)
    lum = np.power(lum, 0.96)
    # Warm silver-gelatin darkroom paper tone
    bw = np.stack([
        np.clip(lum * warm_tint[0], 0, 1),
        np.clip(lum * warm_tint[1], 0, 1),
        np.clip(lum * warm_tint[2], 0, 1),
    ], axis=-1)
    # Tame original color saturation slightly so accent feels editorial & filmic, never neon
    orig_toned = arr * 0.78 + bw * 0.22
    m = np.clip(keep_mask * accent_mix, 0.0, 1.0)[:, :, None]
    out = bw * (1.0 - m) + orig_toned * m
    # Subtle warm darkroom vignette + fine Kodak Tri-X grain
    H, W = out.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    rad2 = ((xx / W - 0.5) * 2.0) ** 2 + ((yy / H - 0.5) * 2.0) ** 2
    out *= (1.0 - 0.14 * np.clip(rad2 - 0.35, 0.0, 1.5))[:, :, None]
    rng = np.random.default_rng(19)
    out = np.clip(out + rng.normal(0, 0.016, (H, W, 1)), 0.0, 1.0)
    return Image.fromarray((out * 255).astype(np.uint8))


def make_hero_wall_photos():
    # 4.1 Messi Bernabéu shirt-hold: keep subtle Blaugrana red & blue on jersey (left-upper half)
    m_src = Image.open(REF_Q2 / "media_1796868246027_bd62e7ec.jpg").convert("RGB")
    m_src = m_src.resize((900, 1350), Image.Resampling.LANCZOS)
    arr = np.array(m_src, dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    H, W = r.shape
    yy, xx = np.mgrid[0:H, 0:W]
    # Jersey region mainly left side (x < 0.48, y in 0.10..0.78)
    jersey_roi = ((xx / W) < 0.47) & ((yy / H) > 0.09) & ((yy / H) < 0.78)
    red_blue = (((r - g) > 0.14) | ((b - r) > 0.14)) & jersey_roi
    mask = np.array(Image.fromarray((red_blue.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=6)), dtype=np.float32) / 255.0
    m_out = grade_silver_gelatin(m_src, mask, accent_mix=0.58, contrast=1.18)
    m_out.save(OUT / "hero_messi.png")
    print("[TEX-V2] hero_messi.png")

    # 4.2 Suguru Osako: keep subtle vibrant pink-red racing shoe sole highlight at bottom!
    o_src = Image.open(REF_Q2 / "media_1796868268129_5f92abfd.jpg").convert("RGB")
    o_src = o_src.resize((900, 1125), Image.Resampling.LANCZOS)
    arr = np.array(o_src, dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    H, W = r.shape
    yy, xx = np.mgrid[0:H, 0:W]
    shoe_roi = (yy / H) > 0.78
    pink_red = ((r - g) > 0.22) & shoe_roi
    mask = np.array(Image.fromarray((pink_red.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=5)), dtype=np.float32) / 255.0
    o_out = grade_silver_gelatin(o_src, mask, accent_mix=0.68, contrast=1.16)
    o_out.save(OUT / "hero_osako.png")
    print("[TEX-V2] hero_osako.png")

    # 4.3 Vingegaard × Pogačar climbing duel: keep Maillot Jaune yellow + yellow-black Cervélo fork + hint of red helmet!
    v_src = Image.open(REF_Q2 / "media_1796868285054_83acaa2f.jpg").convert("RGB")
    v_src = v_src.resize((900, 1125), Image.Resampling.LANCZOS)
    arr = np.array(v_src, dtype=np.float32) / 255.0
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    H, W = r.shape
    yy, xx = np.mgrid[0:H, 0:W]
    # Preserve rider yellow jersey (left) + Cervélo yellow bike frame (lower-right), avoid bright yellow crowd barrier background!
    yellow = ((r > 0.55) & (g > 0.45) & ((r - b) > 0.30) & ((g - b) > 0.22))
    # Focus yellow accent on Pogačar jersey (left-upper) and Vingegaard bike fork (lower-right)
    roi_j = ((xx / W) > 0.04) & ((xx / W) < 0.44) & ((yy / H) > 0.10) & ((yy / H) < 0.56)
    roi_bike = ((xx / W) > 0.55) & ((xx / W) < 0.90) & ((yy / H) > 0.55) & ((yy / H) < 0.98)
    roi_helmet = ((xx / W) > 0.58) & ((xx / W) < 0.84) & ((yy / H) > 0.02) & ((yy / H) < 0.16) & ((r - g) > 0.22)
    keep = (yellow & (roi_j | roi_bike)) | roi_helmet
    mask = np.array(Image.fromarray((keep.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=6)), dtype=np.float32) / 255.0
    v_out = grade_silver_gelatin(v_src, mask, accent_mix=0.58, contrast=1.20)
    v_out.save(OUT / "hero_vingegaard.png")
    print("[TEX-V2] hero_vingegaard.png")


# ==================== 5. PERSONAL HALF-MARATHON PB DARKROOM FRAMED PRINT ====================

def make_personal_pb_frame():
    """Slender 2:3 darkroom print with:
    - High-contrast warm silver-gelatin film treatment
    - Deepened noir shadow under cap visor over eyes (cool silhouette & natural privacy!)
    - Softened/darkened race banner top strip on bib while keeping clean `A1832`
    - Subtle ~18% teal/coral accent color preserved on the Adidas running shoes
    - Bottom 18% warm cotton-paper darkroom exhibition mat:
        HALF MARATHON PB       3'48"/KM
        01:21:19               BIB A1832
    """
    src = Image.open(REF_Q2 / "media_1796868995557_5ae1f7c2.jpg").convert("RGB")
    # Frame canvas 1000 x 1500 (exact 2:3 slender vertical)
    CW, CH = 1000, 1500
    paper = Image.new("RGB", (CW, CH), (222, 212, 194))
    paper = add_grain(paper, 4.2, 121)

    # Photo aperture inside archival mat
    pad_x = 58
    pad_top = 58
    photo_w = CW - pad_x * 2   # 884
    photo_h = 1140             # leaves generous 302px bottom exhibition mat

    # Aspect-safe center-crop from tall source (ratio ~0.55) to ~0.775 keeping runner head-to-shoes!
    sw, sh = src.size
    target_aspect = photo_w / photo_h
    # Source is narrower than 0.775 -> pad/scale cleanly or crop minimal height: wait, check source aspect!
    src_aspect = sw / sh
    if src_aspect < target_aspect:
        # Source is taller/narrower -> keep full height? No, crop slight top/bottom empty asphalt/trees to fit gracefully!
        new_h = int(sw / target_aspect)
        # Keep runner fully inside (cap starts around 8%, shoes end at 99% -> shift crop slightly lower!)
        y0 = max(0, min(sh - new_h, int(sh * 0.04)))
        # Actually to make sure BOTH cap and shoes stay 100% intact with breathing room, let's adjust photo_w narrower!
        photo_w = int(photo_h * src_aspect * 1.06)
        pad_x = (CW - photo_w) // 2
        cropped = src
    else:
        new_w = int(sh * target_aspect)
        x0 = (sw - new_w) // 2
        cropped = src.crop((x0, 0, x0 + new_w, sh))

    ph = cropped.resize((photo_w, photo_h), Image.Resampling.LANCZOS)

    # 1) Soften/blur top race-name strip of the bib (y in ~36.2%..39.3%, x in ~50%..71%) while keeping `A1832` crisp!
    ph_arr = np.array(ph, dtype=np.float32) / 255.0
    H, W = ph_arr.shape[:2]
    yy, xx = np.mgrid[0:H, 0:W]
    blurred = np.array(ph.filter(ImageFilter.GaussianBlur(radius=7)), dtype=np.float32) / 255.0
    bib_top = ((xx / W) > 0.49) & ((xx / W) < 0.72) & ((yy / H) > 0.358) & ((yy / H) < 0.394)
    bib_mask = np.array(Image.fromarray((bib_top.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=3)), dtype=np.float32) / 255.0
    # Soften banner text & lower its contrast into dark slate band so city/event text is illegible while A1832 pops!
    ph_arr = ph_arr * (1.0 - bib_mask[:, :, None]) + (blurred * 0.58) * bib_mask[:, :, None]

    # 2) Preserve subtle ~18% teal & coral-red accent on the Adidas shoes (bottom-right: y > 0.81, x > 0.68)
    r, g, b = ph_arr[:, :, 0], ph_arr[:, :, 1], ph_arr[:, :, 2]
    shoe_roi = ((yy / H) > 0.81) & ((xx / W) > 0.68)
    shoe_col = (((b - r) > 0.08) | ((g - r) > 0.08) | ((r - g) > 0.14)) & shoe_roi
    shoe_mask = np.array(Image.fromarray((shoe_col.astype(np.uint8) * 255)).filter(ImageFilter.GaussianBlur(radius=4)), dtype=np.float32) / 255.0

    ph_graded = grade_silver_gelatin(Image.fromarray((np.clip(ph_arr, 0, 1) * 255).astype(np.uint8)), shoe_mask, accent_mix=0.65, contrast=1.24)
    g_arr = np.array(ph_graded, dtype=np.float32) / 255.0

    # 3) Deepened dramatic noir shadow under cap visor over eyes & upper face (natural privacy & Leica documentary mood!)
    # Runner's face under cap sits around x in [0.50..0.67], y in [0.16..0.235]
    cx_eye, cy_eye = 0.578 * W, 0.194 * H
    rx_eye, ry_eye = 0.085 * W, 0.036 * H
    d_eye = np.sqrt(((xx - cx_eye) / rx_eye) ** 2 + ((yy - cy_eye) / ry_eye) ** 2)
    shadow_visor = np.clip(1.0 - d_eye, 0.0, 1.0) ** 1.4
    # Deep dark cast shadow from cap brim covering eyes cleanly (multiply down to ~0.16 at eye line)
    g_arr *= (1.0 - 0.82 * shadow_visor)[:, :, None]

    # Gentle moody darkroom pull on bright background red flag (x > 0.68, y < 0.35) so subject silhouette pops
    flag_roi = np.clip((xx / W - 0.65) / 0.15, 0, 1) * np.clip((0.38 - yy / H) / 0.15, 0, 1)
    g_arr *= (1.0 - 0.28 * flag_roi)[:, :, None]

    ph_final = Image.fromarray((np.clip(g_arr, 0, 1) * 255).astype(np.uint8))

    # Paste onto archival cotton mat with subtle recessed hairline border
    paper.paste(ph_final, (pad_x, pad_top))
    d = ImageDraw.Draw(paper)
    d.rectangle((pad_x - 2, pad_top - 2, pad_x + photo_w + 1, pad_top + photo_h + 1), outline=(146, 134, 114), width=2)

    # Bottom archival exhibition typography aligned strictly with photo left & right edges!
    ink = (26, 22, 18)
    muted = (96, 84, 70)
    brass_ink = (128, 92, 42)
    y_line = pad_top + photo_h + 44
    d.line((pad_x, y_line, pad_x + photo_w, y_line), fill=(172, 158, 136), width=2)

    f_lbl = load_font(F_MONO, 24)
    f_pb  = load_font(F_EN_BOLD, 66)
    f_pace = load_font(F_MONO, 36)
    f_bib  = load_font(F_MONO, 26)

    d.text((pad_x, y_line + 24), "HALF MARATHON PB", fill=brass_ink, font=f_lbl)
    d.text((pad_x, y_line + 62), "01:21:19", fill=ink, font=f_pb)

    # Right-aligned pace & bib
    t_pace = "3'48\"/KM"
    t_bib  = "BIB A1832"
    wp = d.textbbox((0, 0), t_pace, font=f_pace)[2]
    wb = d.textbbox((0, 0), t_bib, font=f_bib)[2]
    d.text((pad_x + photo_w - wp, y_line + 66), t_pace, fill=ink, font=f_pace)
    d.text((pad_x + photo_w - wb, y_line + 112), t_bib, fill=muted, font=f_bib)

    p = OUT / "personal_pb_frame.png"
    paper.save(p)
    print(f"[TEX-V2] {p.name}")


# ==================== 6. HUASHAN SUNRISE SIDE-TABLE FRAME ====================

def make_huashan_frame():
    """Keep full authentic cyan-sky × golden-sun × vermilion-ribbon color of user's Huashan sunrise back-view photo,
    gently tamed highlights (-7%) for tactile matte photo-paper finish inside a warm archival white mat."""
    src = Image.open(REF_Q3 / "media_1796870448615_2db28502.jpg").convert("RGB")
    CW, CH = 800, 1024
    mat = Image.new("RGB", (CW, CH), (226, 218, 204))
    mat = add_grain(mat, 3.5, 55)

    pad_x, pad_y = 66, 76
    pw, ph = CW - pad_x * 2, CH - pad_y * 2
    sw, sh = src.size
    # Crop slightly top/bottom to match 668x872 gracefully while keeping hat, golden sun & red ribbons centered!
    target_r = pw / ph
    new_h = int(sw / target_r)
    y0 = max(0, int((sh - new_h) * 0.62))
    crop = src.crop((0, y0, sw, min(sh, y0 + new_h))).resize((pw, ph), Image.Resampling.LANCZOS)

    # Gently tame paper highlights (~-7%) & subtle film warmth so sunrise feels luminous, never blown-out neon
    arr = np.array(crop, dtype=np.float32) / 255.0
    arr = np.power(arr, 1.07) * 0.94
    arr[:, :, 0] *= 1.01
    arr[:, :, 2] *= 0.98
    crop_paper = Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8))

    mat.paste(crop_paper, (pad_x, pad_y))
    d = ImageDraw.Draw(mat)
    d.rectangle((pad_x - 2, pad_y - 2, pad_x + pw + 1, pad_y + ph + 1), outline=(168, 156, 138), width=2)

    p = OUT / "huashan_sunrise_frame.png"
    mat.save(p)
    print(f"[TEX-V2] {p.name}")


# ==================== 7. 2022 AL HILM & 2026 TRIONDA FINAL MATCH BALLS ====================

def make_al_hilm_2022():
    """2022 FIFA World Cup Final `Al Hilm` (champagne-gold textured leather + deep Qatar burgundy triangular motifs + fine seams)."""
    W, H = 2048, 1024
    # Warm pearl champagne-gold base
    img = Image.new("RGB", (W, H), (218, 198, 158))
    bump = Image.new("L", (W, H), 160)
    rng = np.random.default_rng(2022)

    # Fine pebbled micro-dimple leather grain across entire ball
    arr = np.array(img, dtype=np.float32)
    b_arr = np.array(bump, dtype=np.float32)
    yy, xx = np.mgrid[0:H, 0:W]
    pebble = np.sin(xx * 0.65) * np.sin(yy * 0.65) * 3.5 + rng.normal(0, 2.2, (H, W))
    arr += pebble[:, :, None]
    b_arr += pebble * 4.5
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    bump = Image.fromarray(np.clip(b_arr, 0, 255).astype(np.uint8))

    d = ImageDraw.Draw(img)
    db = ImageDraw.Draw(bump)
    burgundy = (116, 26, 38)
    burgundy_dk = (78, 16, 24)
    gold_hi = (232, 206, 146)
    seam_col = (146, 128, 96)

    # Geometric speed-shell triangular & chevron wings arranged around the globe (4 longitudinal bands)
    for bi in range(4):
        cx = int((bi + 0.5) * W / 4)
        for sign, cy in [(1, int(H * 0.36)), (-1, int(H * 0.64))]:
            ox = cx + (0 if sign == 1 else W // 8)
            ox %= W
            for wrap in (-W, 0, W):
                x = ox + wrap
                # Large angular triangular wing in Qatar burgundy + inner champagne-gold highlight stripe
                poly1 = [(x - 165, cy + sign * 20), (x + 15, cy - sign * 145), (x + 155, cy + sign * 55), (x + 5, cy + sign * 8)]
                d.polygon(poly1, fill=burgundy)
                poly2 = [(x - 115, cy + sign * 15), (x + 12, cy - sign * 96), (x + 92, cy + sign * 35), (x + 8, cy + sign * 4)]
                d.polygon(poly2, fill=burgundy_dk)
                d.line([(x - 155, cy + sign * 24), (x + 15, cy - sign * 135), (x + 145, cy + sign * 52)], fill=gold_hi, width=5)
                # Deep recessed triangular panel seams
                seam_tri = [(x - 210, cy + sign * 55), (x + 15, cy - sign * 195), (x + 210, cy + sign * 85), (x - 210, cy + sign * 55)]
                d.line(seam_tri, fill=seam_col, width=4)
                db.line(seam_tri, fill=30, width=8)

    # Equatorial & polar panel seams
    for y_s in [int(H * 0.22), int(H * 0.50), int(H * 0.78)]:
        d.line((0, y_s, W, y_s), fill=seam_col, width=3)
        db.line((0, y_s, W, y_s), fill=38, width=6)

    # Subtle `AL HILM` gold typographic emblem in clean panel windows
    f_lbl = load_font(F_EN_BOLD, 34)
    for bx in [W // 4, 3 * W // 4]:
        d.text((bx - 65, H // 2 - 20), "AL HILM", fill=burgundy_dk, font=f_lbl)

    img.save(OUT / "ball_al_hilm_2022_albedo.png")
    bump.save(OUT / "ball_al_hilm_2022_bump.png")
    print("[TEX-V2] ball_al_hilm_2022_{albedo,bump}.png")


def make_trionda_2026():
    """2026 FIFA World Cup Final `Trionda Final`:
    Distinctive 4-panel sweeping fluid wave seams + warm trophy gold, deep matte charcoal-black,
    clean ivory-white panels & crisp vermilion red accents."""
    W, H = 2048, 1024
    img = Image.new("RGB", (W, H), (232, 228, 220))
    bump = Image.new("L", (W, H), 165)

    yy, xx = np.mgrid[0:H, 0:W]
    u = xx / W * 2.0 * math.pi
    v = (yy / H - 0.5) * math.pi

    # Sweeping 4-panel fluid wave coordinates ("Tri-Onda" triple-wave flowing across 4 grand panels)
    wave1 = np.sin(2.0 * u + 1.4 * np.sin(v))
    wave2 = np.cos(2.0 * u - 1.1 * np.sin(2.0 * v))
    band = wave1 + 0.55 * wave2

    arr = np.array(img, dtype=np.float32)
    b_arr = np.array(bump, dtype=np.float32)

    # Matte charcoal-black sweeping ribbons
    black_mask = (band > 0.45) & (band < 1.18)
    # Glistening World-Cup-Trophy gold ribbons hugging the black sweeps
    gold_mask = ((band >= 0.14) & (band <= 0.45)) | ((band >= 1.18) & (band <= 1.38))
    # Crisp vermilion-red razor accent stripes inside the wave crest
    red_mask = (np.abs(band - 0.82) < 0.085) & (np.abs(v) < 1.05)

    arr[black_mask] = np.array([28, 28, 32], dtype=np.float32)
    arr[gold_mask]  = np.array([208, 168, 84], dtype=np.float32)
    arr[red_mask]   = np.array([186, 38, 34], dtype=np.float32)

    # Deep embossed 4-panel wave seam channels
    seam = (np.abs(band - 0.14) < 0.025) | (np.abs(band + 0.85) < 0.028)
    arr[seam] *= 0.48
    b_arr[seam] = 24.0

    # Subtle micro-debossed grip pattern across panels
    rng = np.random.default_rng(2026)
    grip = np.sin(xx * 0.55) * np.cos(yy * 0.55) * 3.0 + rng.normal(0, 1.8, (H, W))
    arr += grip[:, :, None]
    b_arr += grip * 4.0

    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    bump = Image.fromarray(np.clip(b_arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    f_tr = load_font(F_EN_BOLD, 30)
    for bx in [W // 5, 3 * W // 5]:
        d.text((bx, H // 2 - 14), "TRIONDA · FINAL", fill=(176, 138, 62), font=f_tr)

    img.save(OUT / "ball_trionda_2026_albedo.png")
    bump.save(OUT / "ball_trionda_2026_bump.png")
    print("[TEX-V2] ball_trionda_2026_{albedo,bump}.png")


# ==================== 8. SMALL STORY MICRO-PROPS (TICKET STUB + WALKIE TAPE) ====================

def make_micro_prop_textures():
    # Bernabéu vintage match stub
    W, H = 512, 220
    t = Image.new("RGB", (W, H), (222, 208, 178))
    t = add_grain(t, 6.0, 92)
    d = ImageDraw.Draw(t)
    d.rectangle((14, 14, W - 14, H - 14), outline=(146, 52, 36), width=3)
    d.line((346, 14, 346, H - 14), fill=(154, 134, 108), width=2)
    d.text((34, 34), "ESTADIO SANTIAGO BERNABÉU", fill=(138, 42, 30), font=load_font(F_MONO, 20))
    d.text((34, 78), "23.04.2017  ·  92'", fill=(30, 26, 22), font=load_font(F_EN_BOLD, 36))
    d.text((34, 142), "FINAL SCORE  2 — 3", fill=(86, 72, 58), font=load_font(F_MONO, 22))
    d.text((374, 52), "NO.", fill=(120, 96, 66), font=load_font(F_MONO, 22))
    d.text((374, 86), "10", fill=(138, 42, 30), font=load_font(F_EN_BOLD, 74))
    t.save(OUT / "ticket_bernabeu.png")

    # Walkie-Talkie yellowed masking tape label `CH 04 · LJWEN`
    wl = Image.new("RGB", (320, 110), (218, 202, 162))
    wl = add_grain(wl, 7.0, 44)
    dw = ImageDraw.Draw(wl)
    dw.text((22, 28), "CH 04 · LJWEN", fill=(36, 32, 28), font=load_font(F_MONO, 34))
    wl.save(OUT / "walkie_label.png")
    print("[TEX-V2] ticket_bernabeu.png + walkie_label.png")


# ==================== 9. ADIDAS ADIZERO SIDE LIVERY TEXTURES (PRO 4 HAKONE / SEN 11 / ADIOS 9) ====================

def make_shoe_livery(filename: str, upper_col, midsole_col, stripe_col, midsole_accent_col, heel_accent_col=None, hakone_stamp=False, stripe_into_midsole=False):
    """Crisp lateral side-projected 1024x512 livery map for our reshaped 3D Adidas racing shoes.
    u in [0..1] runs Heel (0.0) -> Toe (1.0), v in [0..1] runs Bottom outsole (0.0) -> Top collar (1.0)."""
    W, H = 1024, 512
    img = Image.new("RGB", (W, H), upper_col)
    rng = np.random.default_rng(hash(filename) & 0xFFFF)
    arr = np.array(img, dtype=np.float32)

    # Engineered translucent Lightlock woven mesh texture on upper
    yy, xx = np.mgrid[0:H, 0:W]
    mesh = (np.sin(xx * 0.85) * np.sin(yy * 0.85) * 4.5 + rng.normal(0, 2.2, (H, W)))
    arr += mesh[:, :, None]

    # Midsole band at bottom (v < 0.34 -> PIL y > 0.66*H, sloping subtly upward at forefoot rocker!)
    u = xx / W
    v = 1.0 - yy / H  # 0 bottom -> 1 top
    mid_top = 0.36 - 0.04 * np.sin(u * math.pi) + 0.07 * np.clip((u - 0.72) / 0.28, 0, 1) ** 1.6
    is_mid = v < mid_top
    is_outsole = v < (0.065 + 0.05 * np.clip((u - 0.78) / 0.22, 0, 1) ** 1.5)

    arr[is_mid] = np.array(midsole_col, dtype=np.float32) + rng.normal(0, 1.8, (H, W, 1))[is_mid]
    arr[is_outsole] = np.array([28, 30, 34], dtype=np.float32)

    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)

    # Iconic bold wrap-around Adidas Adizero lateral Three Stripes (slanted forward toward toe!)
    # Three parallel diagonal stripes across midfoot-to-forefoot (u in 0.24..0.82)
    for si in range(3):
        u_base = 0.25 + si * 0.145
        # Upper stripe
        x_top_l = int((u_base) * W)
        x_top_r = int((u_base + 0.095) * W)
        x_bot_l = int((u_base + 0.145) * W)
        x_bot_r = int((u_base + 0.240) * W)
        y_top = int(H * 0.38)
        y_mid = int(H * 0.66)
        d.polygon([(x_top_l, y_top), (x_top_r, y_top), (x_bot_r, y_mid), (x_bot_l, y_mid)], fill=stripe_col)

        # Midsole extension / 3 accent wedges directly aligned below the Three Stripes!
        y_m2 = int(H * (0.81 if stripe_into_midsole else 0.77))
        dx_m = int(0.055 * W)
        m_col = stripe_col if stripe_into_midsole else midsole_accent_col
        d.polygon([(x_bot_l, y_mid), (x_bot_r, y_mid), (x_bot_r + dx_m, y_m2), (x_bot_l + dx_m, y_m2)], fill=m_col)

    # Heel signature details (Hakone Ekiden geometric stamp or Adios 9 bright coral-red heel tab)
    if hakone_stamp:
        # Geometric diagonal dark-navy & vermilion Hakone Ekiden heel motif (u in 0.05..0.22)
        d.polygon([(70, 130), (195, 108), (228, 315), (96, 330)], fill=(14, 62, 118))
        d.line([(92, 145), (186, 128), (210, 300)], fill=(234, 68, 62), width=6)
        d.rectangle((114, 174, 178, 250), outline=(225, 232, 240), width=4)
        d.text((126, 194), "箱根", fill=(225, 232, 240), font=load_font(F_ZH_SERIF, 24))
    elif heel_accent_col is not None:
        # Adios 9 iconic razor-sharp neon coral-red heel collar pull!
        d.polygon([(46, 80), (175, 80), (192, 195), (65, 172)], fill=heel_accent_col)

    # Subtle LIGHTSTRIKE PRO midsole text near forefoot
    txt_col = (180, 210, 238) if hakone_stamp else (92, 92, 96)
    d.text((int(W * 0.56), int(H * 0.84)), "LIGHTSTRIKE PRO", fill=txt_col, font=load_font(F_MONO, 19))

    p = OUT / filename
    img.save(p)
    print(f"[TEX-V2] {p.name}")


def make_all_shoe_liveries():
    # 1. Pro 4 Hakone Ekiden (Lake/Royal Blue upper + Blue midsole + Silver-Grey 3 Stripes + 3 Vermilion midsole wedges + Hakone heel stamp!)
    make_shoe_livery(
        "shoe_side_pro4.png",
        upper_col=(18, 108, 172),
        midsole_col=(16, 98, 160),
        stripe_col=(196, 202, 208),
        midsole_accent_col=(236, 66, 56),
        hakone_stamp=True,
    )
    # 2. Takumi Sen 11 (Pale Ice-Grey translucent mesh + Charcoal 3 Stripes + Cream midsole + 3 Mint-Teal wedges!)
    make_shoe_livery(
        "shoe_side_sen11.png",
        upper_col=(214, 218, 222),
        midsole_col=(234, 228, 206),
        stripe_col=(68, 70, 74),
        midsole_accent_col=(82, 204, 152),
    )
    # 3. Adios 9 (Clean Off-White/Grey upper + Jet-Black 3 Stripes extending onto Cream midsole + Sharp Neon Coral-Red heel!)
    make_shoe_livery(
        "shoe_side_adios9.png",
        upper_col=(224, 222, 224),
        midsole_col=(236, 231, 216),
        stripe_col=(26, 26, 30),
        midsole_accent_col=(26, 26, 30),
        heel_accent_col=(244, 58, 92),
        stripe_into_midsole=True,
    )


if __name__ == "__main__":
    make_messi_mate_wrap()
    make_taped_poster_v2()
    make_sticky_note_v2()
    make_hero_wall_photos()
    make_personal_pb_frame()
    make_huashan_frame()
    make_al_hilm_2022()
    make_trionda_2026()
    make_micro_prop_textures()
    make_all_shoe_liveries()
    print("[PROP TEX V2] All personalized Stage 1 textures generated cleanly!")

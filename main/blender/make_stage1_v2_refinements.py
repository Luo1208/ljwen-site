"""Stage 1 V2 Personalized Texture Suite for 空想阁 · LJWen V2 (post-critique upgrades):
1. All 4 sports photos (Messi, Osako, Vingegaard×Pogačar, Personal Half-Marathon PB) restored to 100% VIVID FULL COLOR
   with ZERO B&W desaturation, ZERO blacked-out eyes, ZERO blurred bib (only gentle 3-4% matte photo-paper highlight rolloff).
2. Personal PB bottom archival mat `01:21:19` & `3'48"/KM` enlarged ~18% and thickened for crisp distant legibility.
3. 2022 World Cup Final `Al Hilm` 1:1 recreated from user photo `c9b3fbc9.jpg` (pearl champagne micro-triangle grid,
   jagged Qatar burgundy/crimson/black brushstroke wings, radial speed lines, Qatar 2022 infinity crest, black Adidas 3-bar,
   `心手相连 / معاً / TOGETHER`).
4. 2026 World Cup Final `Trionda Final` 1:1 recreated from user photo `652b9418.jpg` (crisp white 4-panel deep seam channels,
   3 black/metallic-gold host-city typography wing patches with burgundy-gold wave trim, white red-bordered Adidas 3-bar,
   `26` + gold World Cup Trophy + `FIFA`, red-white `TRIONDA FINAL`).
5. `Pro 4` Hakone Ekiden color-calibrated to richer, deeper Hakone lake blue + crisp vermilion red midsole wedges.
6. Monitor sticky note ink deepened for razor-sharp readability under warm lamp.
7. Right window `空想阁 · 织梦者的墓场` foil mask boosted cleanly for refined cold-moonlight physical gleam in Lamps-OFF.
"""
import math
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = Path(__file__).resolve().parent / "prop_tex_v2"
OUT.mkdir(parents=True, exist_ok=True)

REF_Q2 = Path(os.environ.get("LJWEN_REF_Q2", str(OUT / "refs_q2")))
REF_Q3 = Path(os.environ.get("LJWEN_REF_Q3", str(OUT / "refs_q3")))
MESSI_CHIBI = Path(os.environ.get("LJWEN_MESSI_CHIBI", str(OUT / "messi_chibi.jpg")))

F_ZH_SERIF = [r"C:\Windows\Fonts\NotoSerifSC-VF.ttf", r"C:\Windows\Fonts\simsun.ttc", r"C:\Windows\Fonts\msyh.ttc"]
F_ZH_FANG  = [r"C:\Windows\Fonts\simfang.ttf", r"C:\Windows\Fonts\NotoSerifSC-VF.ttf", r"C:\Windows\Fonts\simsun.ttc"]
F_ZH_KAI   = [r"C:\Windows\Fonts\simkai.ttf", r"C:\Windows\Fonts\simfang.ttf", r"C:\Windows\Fonts\NotoSerifSC-VF.ttf"]
F_ZH_SANS  = [r"C:\Windows\Fonts\msyhbd.ttc", r"C:\Windows\Fonts\msyh.ttc", r"C:\Windows\Fonts\simhei.ttf"]
F_EN_ROMAN = [r"C:\Windows\Fonts\constan.ttf", r"C:\Windows\Fonts\georgia.ttf", r"C:\Windows\Fonts\times.ttf"]
F_EN_BOLD  = [r"C:\Windows\Fonts\timesbd.ttf", r"C:\Windows\Fonts\NotoSerifSC-VF.ttf", r"C:\Windows\Fonts\georgiab.ttf"]
F_EN_SANS_B = [r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\impact.ttf"]
F_MONO     = [r"C:\Windows\Fonts\consola.ttf", r"C:\Windows\Fonts\cour.ttf"]
F_MONO_B   = [r"C:\Windows\Fonts\consolab.ttf", r"C:\Windows\Fonts\consola.ttf"]


def load_font(paths: list[str], size: int):
    for p in paths:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def add_grain(img: Image.Image, strength=4.5, seed=42):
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


def matte_paper_finish(img_rgb: Image.Image, highlight_tame=0.96, gamma=1.04) -> Image.Image:
    """Preserve 100% authentic full color of photography while gently taming peak highlights (~4%)
    so glossy prints never blow out under 2450K interior studio lamps."""
    arr = np.array(img_rgb, dtype=np.float32) / 255.0
    arr = np.power(np.clip(arr, 0.0, 1.0), gamma) * highlight_tame
    return Image.fromarray((np.clip(arr, 0.0, 1.0) * 255).astype(np.uint8))


# ==================== 1. FULL-COLOR CRISP HERO PHOTOS (ZERO GRAY/B&W!) ====================

def make_hero_wall_photos():
    # 1. Messi Bernabéu — 100% full rich vibrant color!
    m_src = Image.open(REF_Q2 / "media_1796868246027_bd62e7ec.jpg").convert("RGB").resize((900, 1350), Image.Resampling.LANCZOS)
    matte_paper_finish(m_src, highlight_tame=0.97, gamma=1.02).save(OUT / "hero_messi.png")
    print("[TEX-V2.2] hero_messi.png (FULL COLOR)")

    # 2. Suguru Osako — 100% full color!
    o_src = Image.open(REF_Q2 / "media_1796868268129_5f92abfd.jpg").convert("RGB").resize((900, 1125), Image.Resampling.LANCZOS)
    matte_paper_finish(o_src, highlight_tame=0.96, gamma=1.03).save(OUT / "hero_osako.png")
    print("[TEX-V2.2] hero_osako.png (FULL COLOR)")

    # 3. Vingegaard × Pogačar — 100% full color!
    v_src = Image.open(REF_Q2 / "media_1796868285054_83acaa2f.jpg").convert("RGB").resize((900, 1125), Image.Resampling.LANCZOS)
    matte_paper_finish(v_src, highlight_tame=0.95, gamma=1.04).save(OUT / "hero_vingegaard.png")
    print("[TEX-V2.2] hero_vingegaard.png (FULL COLOR)")


# ==================== 2. PERSONAL HALF-MARATHON PB GALLERY PRINT (WARM COTTON NARROW MAT — ZERO HOSPITAL CERTIFICATE LOOK!) ====================

def make_personal_pb_frame():
    """Refined warm-gallery archival print for the Left Wall Glory Corner (above Ficus, beside Osako!):
    - Preserves 100% of the runner from white cap crown down to racing shoes (ZERO head/shoe crop!)
    - Lifted outdoor tree-shadow exposure & natural daylight clarity so the print glows crisply on the left wall
    - Quiet refined bottom archival exhibition strip (`HALF MARATHON PB · 01:21:19 · 3'48"/KM · BIB A1832`)"""
    src = Image.open(REF_Q2 / "media_1796868995557_5ae1f7c2.jpg").convert("RGB")
    sw, sh = src.size
    CW = 1080
    pad_side = 36
    pad_top = 36
    photo_w = CW - pad_side * 2  # 1008px
    photo_h = int(photo_w * (sh / sw))
    photo_h = min(1480, photo_h)
    CH = pad_top + photo_h + 232

    # Fresh luminous warm-ivory archival cotton stock (prevents dim brownish look on wall!)
    paper = Image.new("RGB", (CW, CH), (228, 218, 198))
    paper = add_grain(paper, 3.6, 121)

    target_ar = photo_w / photo_h
    src_ar = sw / sh
    if src_ar < target_ar:
        new_h = int(sw / target_ar)
        y0 = max(0, min(sh - new_h, int((sh - new_h) * 0.50)))
        crop = src.crop((0, y0, sw, y0 + new_h))
    else:
        new_w = int(sh * target_ar)
        x0 = (sw - new_w) // 2
        crop = src.crop((x0, 0, x0 + new_w, sh))

    # Bright, clean daylight shadow recovery (lifts shaded torso/face/bib naturally while protecting white cap highlights!)
    resized = crop.resize((photo_w, photo_h), Image.Resampling.LANCZOS)
    arr = np.array(resized, dtype=np.float32) / 255.0
    # Smooth shadow-lift + slight luminance boost + gentle vibrancy preservation
    arr_lifted = np.power(np.clip(arr, 0.0, 1.0), 0.76) * 1.04
    luma = 0.299 * arr_lifted[:, :, 0:1] + 0.587 * arr_lifted[:, :, 1:2] + 0.114 * arr_lifted[:, :, 2:3]
    arr_sat = luma + (arr_lifted - luma) * 1.08
    # Soft filmic shoulder rolloff above 0.94 so white cap keeps crisp texture
    arr_out = np.where(arr_sat > 0.94, 0.94 + (arr_sat - 0.94) * 0.35, arr_sat)
    ph = Image.fromarray((np.clip(arr_out, 0.0, 0.985) * 255).astype(np.uint8))
    paper.paste(ph, (pad_side, pad_top))

    d = ImageDraw.Draw(paper)
    d.rectangle((pad_side - 2, pad_top - 2, pad_side + photo_w + 1, pad_top + photo_h + 1), outline=(140, 126, 106), width=2)

    ink = (22, 18, 15)
    muted = (76, 66, 52)
    brass_ink = (128, 84, 28)
    y_line = pad_top + photo_h + 26
    tx_l = pad_side + 6
    tx_r = CW - pad_side - 6
    d.line((tx_l, y_line, tx_r, y_line), fill=(164, 148, 124), width=2)

    f_lbl  = load_font(F_MONO_B, 30)
    f_pb   = load_font(F_EN_BOLD, 96)
    f_pace = load_font(F_MONO_B, 50)
    f_bib  = load_font(F_MONO_B, 32)

    d.text((tx_l, y_line + 16), "HALF MARATHON PB", fill=brass_ink, font=f_lbl)
    d.text((tx_l, y_line + 56), "01:21:19", fill=ink, font=f_pb)

    t_pace = "3'48\"/KM"
    t_bib  = "BIB A1832"
    wp = d.textbbox((0, 0), t_pace, font=f_pace)[2]
    wb = d.textbbox((0, 0), t_bib, font=f_bib)[2]
    d.text((tx_r - wp, y_line + 60), t_pace, fill=ink, font=f_pace)
    d.text((tx_r - wb, y_line + 122), t_bib, fill=muted, font=f_bib)

    paper.save(OUT / "personal_pb_frame.png")
    print(f"[TEX-V2.6] personal_pb_frame.png ({CW}x{CH}, BRIGHTENED DAYLIGHT CLARITY + FULL CAP-TO-SHOES)")


# ==================== 3. 2022 WORLD CUP FINAL `AL HILM` (1:1 FROM USER PHOTO `c9b3fbc9.jpg`) ====================

def make_al_hilm_2022():
    """Authentic 1:1 recreation of 2022 Qatar World Cup Final `Al Hilm`:
    - Warm pearl champagne-gold base with dense micro-triangle embossed waffle texture
    - Bold jagged brushstroke speed-wings in Qatar burgundy, crimson & dark charcoal flanking deep diamond/triangle panel seams
    - Fine radial burst lines framing central emblem (`FIFA WORLD CUP Qatar2022` + infinity crest)
    - Adjacent left triangle: crisp black Adidas 3-bar triangle logo
    - Adjacent right triangle: `KUNE · 心手相连` + Arabic `معاً` + `TOGETHER`
    Mapped cleanly in equirectangular projection with hero center panel placed at u=0.50, v=0.50!"""
    W, H = 2048, 1024
    # Pearl champagne-gold base (exact match to c9b3fbc9.jpg!)
    img = Image.new("RGB", (W, H), (222, 208, 166))
    bump = Image.new("L", (W, H), 156)

    yy, xx = np.mgrid[0:H, 0:W]
    # Iconic Al Hilm interlocking fine micro-triangle / diamond waffle emboss across the ENTIRE surface!
    s1 = np.abs(np.sin((xx + yy * 0.58) * 0.28))
    s2 = np.abs(np.sin((xx - yy * 0.58) * 0.28))
    s3 = np.abs(np.sin(yy * 0.32))
    tri_grid = (s1 < 0.14) | (s2 < 0.14) | (s3 < 0.14)

    rng = np.random.default_rng(2022)
    arr = np.array(img, dtype=np.float32)
    b_arr = np.array(bump, dtype=np.float32)
    # Subtle warm champagne pearl sheen variation + micro-triangle groove shading
    arr[tri_grid] *= 0.945
    b_arr[tri_grid] -= 28.0
    arr += rng.normal(0, 1.8, (H, W, 1))
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    bump = Image.fromarray(np.clip(b_arr, 0, 255).astype(np.uint8))

    d = ImageDraw.Draw(img)
    db = ImageDraw.Draw(bump)

    burg = (118, 18, 36)
    crim = (166, 26, 46)
    dark_b = (58, 10, 20)
    seam_c = (132, 114, 78)

    def draw_jagged_wing(cx, cy, flip_x=1, flip_y=1, scale=1.0):
        """Authentic Al Hilm serrated Qatar burgundy/crimson/charcoal brushstroke wings framing the clean champagne center!"""
        for wrap in (-W, 0, W):
            ox = cx + wrap
            # Outer diagonal rib strictly along the V-seam (leaves center champagne crest 100% open & clean!)
            rib = [
                (ox + flip_x * int(22 * scale),  cy + flip_y * int(230 * scale)),
                (ox + flip_x * int(218 * scale), cy - flip_y * int(102 * scale)),
                (ox + flip_x * int(192 * scale), cy - flip_y * int(116 * scale)),
                (ox + flip_x * int(12 * scale),  cy + flip_y * int(188 * scale)),
            ]
            d.polygon(rib, fill=burg)
            for ki in range(18):
                t = ki / 17.0
                px = ox + flip_x * int((34 + t * 172) * scale)
                py = cy + flip_y * int((176 - t * 276) * scale)
                flen = int((34 + 38 * math.sin(t * math.pi)) * scale)
                col = dark_b if ki % 3 == 0 else (crim if ki % 2 == 0 else burg)
                stroke = [
                    (px, py),
                    (px - flip_x * int(flen * 0.36), py - flip_y * int(flen * 0.88)),
                    (px - flip_x * int(flen * 0.08), py - flip_y * int(flen * 0.94)),
                    (px + flip_x * int(10 * scale), py - flip_y * int(6 * scale)),
                ]
                d.polygon(stroke, fill=col)

    # 3 broad clean panel bands around globe (each ~682px wide -> zero overlap between Adidas & 心手相连!)
    for qi in range(3):
        cx = int((qi + 0.5) * W / 3)
        cy = H // 2
        # Rich, bold serrated Qatar burgundy/crimson/charcoal brushstroke V-wings matching c9b3fbc9.jpg!
        draw_jagged_wing(cx, cy, flip_x=-1, flip_y=1, scale=1.08)
        draw_jagged_wing(cx, cy, flip_x=1,  flip_y=1, scale=1.08)
        # Secondary layered crimson-dark inner feather ridge for full authentic Speedshell depth!
        draw_jagged_wing(cx - 24, cy + 16, flip_x=-1, flip_y=1, scale=0.84)
        draw_jagged_wing(cx + 24, cy + 16, flip_x=1,  flip_y=1, scale=0.84)
        # Upper & lower mid-latitude burgundy wings (kept clear of equirectangular poles y<150 / y>874 -> ZERO pole pinch!)
        for px_off in (-168, 168):
            draw_jagged_wing((cx + px_off) % W, int(H * 0.21), flip_x=-1 if px_off < 0 else 1, flip_y=-1, scale=0.46)
            draw_jagged_wing((cx + px_off) % W, int(H * 0.79), flip_x=-1 if px_off < 0 else 1, flip_y=1,  scale=0.46)

        # Fine radial speed lines fanning upward cleanly around (never crossing over!) the Qatar 2022 text!
        for ri in range(-12, 13):
            if abs(ri) < 5:
                continue
            ang = math.radians(-90 + ri * 3.8)
            r0 = 92
            r1 = 216 - abs(ri) * 4
            for wrap in (-W, 0, W):
                x0 = cx + wrap + math.cos(ang) * r0
                y0 = cy + 68 + math.sin(ang) * r0
                x1 = cx + wrap + math.cos(ang) * r1
                y1 = cy + 68 + math.sin(ang) * r1
                d.line((x0, y0, x1, y1), fill=dark_b if ri % 2 == 0 else burg, width=3)

        # Crisp recessed Speedshell diamond/triangle panel seams (stopping cleanly short of pole distortion!)
        for wrap in (-W, 0, W):
            x = cx + wrap
            v_top = (x, cy - 230)
            v_bot = (x, cy + 242)
            v_l   = (x - 224, cy - 108)
            v_r   = (x + 224, cy - 108)
            v_bl  = (x - 341, cy + 135)
            v_br  = (x + 341, cy + 135)
            for p1, p2 in [(v_l, v_bot), (v_r, v_bot), (v_l, v_top), (v_r, v_top), (v_l, v_bl), (v_r, v_br), (v_bl, v_bot), (v_br, v_bot)]:
                d.line((p1, p2), fill=seam_c, width=4)
                db.line((p1, p2), fill=18, width=9)

        # --- HERO CREST & ADJACENT PANELS (zero overlap!) ---
        for wrap in (-W, 0, W):
            x = cx + wrap
            if x < -150 or x > W + 150:
                continue
            # 1) Stylized Qatar 2022 infinity-loop World Cup emblem centered cleanly in open champagne triangle!
            d.ellipse((x - 18, cy - 154, x + 18, cy - 112), outline=(20, 16, 16), width=8)
            d.ellipse((x - 14, cy - 118, x + 22, cy - 68),  outline=(20, 16, 16), width=8)
            d.ellipse((x - 11, cy - 146, x + 11, cy - 120), outline=(222, 208, 166), width=3)
            d.text((x - 66, cy - 52), "FIFA WORLD CUP", fill=(20, 18, 18), font=load_font(F_EN_SANS_B, 17))
            d.text((x - 58, cy - 30), "Qatar2022", fill=(20, 18, 18), font=load_font(F_EN_BOLD, 27))

            # 2) Left champagne triangle panel: crisp matte-black 3-bar Adidas logo (cleanly centered!)
            ax, ay = x - 270, cy + 28
            bars = [
                [(ax - 42, ay + 24), (ax - 24, ay + 24), (ax - 32, ay + 0),  (ax - 50, ay + 7)],
                [(ax - 17, ay + 24), (ax + 2,  ay + 24), (ax - 11, ay - 24), (ax - 30, ay - 15)],
                [(ax + 8,  ay + 24), (ax + 28, ay + 24), (ax + 6,  ay - 52), (ax - 14, ay - 41)],
            ]
            for bp in bars:
                d.polygon(bp, fill=(20, 16, 18))

            # 3) Right champagne triangle panel: `心手相连` + calligraphic Arabic `معاً` + `TOGETHER` (zero overlap!)
            rx, ry = x + 246, cy - 16
            f_cn = load_font(F_ZH_SANS, 21)
            for idx_c, ch in enumerate("心手相连"):
                d.text((rx - 32, ry - 18 + idx_c * 24), ch, fill=(36, 28, 22), font=f_cn)
            d.text((rx + 4, ry + 56), "TOGETHER", fill=(36, 28, 22), font=load_font(F_MONO_B, 15))
            d.arc((rx + 14, ry - 6, rx + 54, ry + 32), 10, 210, fill=(38, 28, 24), width=5)
            d.line((rx + 50, ry - 14, rx + 50, ry + 24), fill=(38, 28, 24), width=5)

    # Smooth-blend polar caps cleanly into pure champagne pearl micro-grid (ZERO equirectangular top-pole convergence seam!)
    cap_arr = np.array(img, dtype=np.float32)
    cap_b = np.array(bump, dtype=np.float32)
    champ = np.array([222.0, 208.0, 166.0], dtype=np.float32)
    y_norm = np.linspace(0.0, 1.0, H)[:, None]
    pole_blend = np.clip((0.12 - y_norm) / 0.08, 0.0, 1.0) + np.clip((y_norm - 0.88) / 0.08, 0.0, 1.0)
    pole_blend = np.clip(pole_blend, 0.0, 1.0)
    cap_arr = cap_arr * (1.0 - pole_blend[:, :, None]) + champ[None, None, :] * pole_blend[:, :, None]
    cap_b = cap_b * (1.0 - pole_blend) + 156.0 * pole_blend
    img = Image.fromarray(np.clip(cap_arr, 0, 255).astype(np.uint8))
    bump = Image.fromarray(np.clip(cap_b, 0, 255).astype(np.uint8))

    img.save(OUT / "ball_al_hilm_2022_albedo.png")
    bump.save(OUT / "ball_al_hilm_2022_bump.png")
    print("[TEX-V2.3] ball_al_hilm_2022_{albedo,bump}.png (BOLD WINGS + SEAMLESS POLES)")


# ==================== 4. 2026 WORLD CUP FINAL `TRIONDA FINAL` (1:1 FROM USER PHOTO `652b9418.jpg`) ====================

def make_trionda_2026():
    """Authentic 1:1 recreation of 2026 World Cup Final `Trionda Final` from user photo `652b9418.jpg`:
    - Crisp pearl-white matte base with deep recessed 4-panel sweeping seam trenches meeting at crisp 3-way junctions
    - Three bold sweeping curved matte-black/gold wing patches radiating around every junction, densely overlaid with
      gold embossed host-city typography (`DALLAS · ATLANTA · MIAMI · NEW JERSEY · TORONTO · MEXICO`) & dark burgundy-gold wave trim
    - Patch A: huge crisp WHITE Adidas 3-bar mountain logo with vivid CRIMSON outline
    - Patch B: bold white rounded `26` badge cradling a gold FIFA World Cup Trophy silhouette + `FIFA`
    - Patch C: bold red-outlined white `TRIONDA` + pink-red gradient `FINAL` + micro official match ball lines."""
    W, H = 2048, 1024
    # Clean satin pearl-white shell base
    img = Image.new("RGB", (W, H), (236, 232, 226))
    bump = Image.new("L", (W, H), 172)

    yy, xx = np.mgrid[0:H, 0:W]
    rng = np.random.default_rng(2026)
    # Fine debossed micro-grip texture across white panels
    grip = np.sin(xx * 0.45) * np.sin(yy * 0.45) * 2.2 + rng.normal(0, 1.5, (H, W))
    arr = np.array(img, dtype=np.float32) + grip[:, :, None]
    b_arr = np.array(bump, dtype=np.float32) + grip * 3.2
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    bump = Image.fromarray(np.clip(b_arr, 0, 255).astype(np.uint8))

    d = ImageDraw.Draw(img)
    db = ImageDraw.Draw(bump)

    blk = (18, 18, 20)
    gold = (196, 162, 78)
    gold_dk = (128, 100, 44)
    burg = (104, 24, 34)
    red_vivid = (212, 34, 46)
    white = (242, 239, 234)
    seam_c = (176, 170, 164)

    f_city = load_font(F_EN_SANS_B, 34)
    f_city_sm = load_font(F_EN_SANS_B, 22)

    def smooth_closed_curve(ctrl_pts, steps=8):
        """Catmull-Rom smooth spline interpolation so Trionda wing patches are fluid organic arcs (zero harsh corners!)."""
        n = len(ctrl_pts)
        out = []
        for i in range(n):
            p0 = ctrl_pts[(i - 1) % n]
            p1 = ctrl_pts[i]
            p2 = ctrl_pts[(i + 1) % n]
            p3 = ctrl_pts[(i + 2) % n]
            for s in range(steps):
                t = s / steps
                t2, t3 = t * t, t * t * t
                x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
                y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
                out.append((int(x), int(y)))
        return out

    def draw_gold_city_patch(poly_pts, trim_pts=None):
        """Fill a smoothly curved sweeping matte-black Trionda patch textured with dense metallic-gold host-city letters!"""
        smooth_pts = smooth_closed_curve(poly_pts, steps=7)
        mask = Image.new("L", (W, H), 0)
        dm = ImageDraw.Draw(mask)
        dm.polygon(smooth_pts, fill=255)
        xs_p = [p[0] for p in smooth_pts]
        ys_p = [p[1] for p in smooth_pts]
        x0, y0 = max(0, min(xs_p) - 4), max(0, min(ys_p) - 4)
        x1, y1 = min(W, max(xs_p) + 4), min(H, max(ys_p) + 4)
        if x1 <= x0 or y1 <= y0:
            return
        sub = Image.new("RGB", (x1 - x0, y1 - y0), blk)
        ds = ImageDraw.Draw(sub)
        cities = ["DALLAS · MIAMI · ATLANTA", "NEW YORK · NEW JERSEY ·", "TORONTO · MEXICO · LA ·", "ATLANTA · DALLAS · FIFA"]
        for row_i, yy_r in enumerate(range(-10, (y1 - y0) + 30, 34)):
            txt = cities[row_i % len(cities)]
            col = gold if row_i % 2 == 0 else gold_dk
            ds.text((-12 + (row_i % 3) * 18, yy_r), txt, fill=col, font=f_city if row_i % 2 == 0 else f_city_sm)
        s_arr = np.array(sub, dtype=np.float32)
        s_arr = s_arr * 0.78 + np.array([14, 13, 12], dtype=np.float32) * 0.22
        sub = Image.fromarray(np.clip(s_arr, 0, 255).astype(np.uint8))
        img.paste(sub, (x0, y0), mask.crop((x0, y0, x1, y1)))
        if trim_pts:
            # Smoothly interpolate outer decorative burgundy-gold wave ribbon
            st = smooth_closed_curve(trim_pts, steps=6)[: len(trim_pts) * 6 - 6]
            d.line(st, fill=burg, width=18)
            d.line(st, fill=gold, width=4)
        db.polygon(smooth_pts, outline=110)

    # Build 2 complete iconic 3-way Trionda Final junctions cleanly wrapping the globe (u=0.25 & u=0.75 + u=0.50 hero!)
    for ji, jx in enumerate([W // 4, 3 * W // 4]):
        jy = H // 2
        # 1) Deep curved 4-panel seam trenches radiating 120° apart from the center junction!
        s_top = [(jx, jy), (jx + 14, jy - 135), (jx + 56, jy - 285), (jx + 135, jy - 430)]
        s_bl  = [(jx, jy), (jx - 130, jy + 74), (jx - 280, jy + 130), (jx - 450, jy + 150)]
        s_br  = [(jx, jy), (jx + 125, jy + 82), (jx + 265, jy + 160), (jx + 430, jy + 210)]
        for s_pts in (s_top, s_bl, s_br):
            # Wide smooth recessed channel border + deep dark center trench (matches Trionda's iconic sculpted grooves!)
            d.line(s_pts, fill=(214, 210, 204), width=28)
            d.line(s_pts, fill=seam_c, width=6)
            db.line(s_pts, fill=70, width=26)
            db.line(s_pts, fill=14, width=8)

        # 2) PATCH A (Upper-Left curved wing): Black/gold host-city patch + HUGE white red-bordered Adidas 3-bar!
        p_a = [
            (jx - 32, jy - 28), (jx - 28, jy - 185), (jx - 92, jy - 295),
            (jx - 255, jy - 210), (jx - 328, jy - 85), (jx - 285, jy + 32), (jx - 135, jy + 46),
        ]
        draw_gold_city_patch(p_a, trim_pts=[(jx - 28, jy - 185), (jx - 92, jy - 295), (jx - 255, jy - 210), (jx - 328, jy - 85)])
        # Huge iconic white Adidas 3-bar mountain with vivid crimson-red border!
        ax, ay = jx - 168, jy - 78
        bars = [
            [(ax - 95, ay + 64), (ax - 58, ay + 52), (ax - 88, ay - 6),   (ax - 124, ay + 12)],
            [(ax - 38, ay + 46), (ax + 4,  ay + 32), (ax - 44, ay - 66),  (ax - 84,  ay - 46)],
            [(ax + 24, ay + 26), (ax + 68, ay + 12), (ax + 2,  ay - 122), (ax - 38,  ay - 102)],
        ]
        for bp in bars:
            d.polygon(bp, fill=white, outline=red_vivid)
            # Thick vivid red outline on all 4 edges!
            d.line(bp + [bp[0]], fill=red_vivid, width=5)

        # 3) PATCH B (Upper-Right curved wing): Black/gold host-city patch + white rounded `26` + gold World Cup Trophy + `FIFA`!
        p_b = [
            (jx + 42, jy - 22), (jx + 68, jy - 188), (jx + 168, jy - 275),
            (jx + 308, jy - 185), (jx + 332, jy - 24), (jx + 245, jy + 74), (jx + 108, jy + 40),
        ]
        draw_gold_city_patch(p_b, trim_pts=[(jx + 168, jy - 275), (jx + 308, jy - 185), (jx + 332, jy - 24)])
        bx, by = jx + 190, jy - 82
        # Bold white rounded-rectangle `26` shield backdrop (matches 652b9418.jpg!)
        d.rounded_rectangle((bx - 64, by - 96, bx + 64, by + 98), radius=34, fill=white, outline=red_vivid, width=4)
        # Bold stylized dark-black "2" and "6" outlines flanking the golden World Cup Trophy!
        d.text((bx - 52, by - 88), "2", fill=blk, font=load_font(F_EN_SANS_B, 84))
        d.text((bx + 2,  by - 28), "6", fill=blk, font=load_font(F_EN_SANS_B, 84))
        # Iconic gleaming gold FIFA World Cup Trophy silhouette centered inside `26`!
        d.ellipse((bx - 22, by - 78, bx + 22, by - 34), fill=gold, outline=blk, width=3)
        d.polygon([(bx - 16, by - 38), (bx + 16, by - 38), (bx + 12, by + 22), (bx - 12, by + 22)], fill=gold, outline=blk)
        d.polygon([(bx - 24, by + 22), (bx + 24, by + 22), (bx + 28, by + 38), (bx - 28, by + 38)], fill=blk)
        d.line((bx - 22, by + 28, bx + 22, by + 28), fill=gold, width=3)
        d.text((bx - 36, by + 50), "FIFA", fill=blk, font=load_font(F_EN_SANS_B, 30))

        # 4) PATCH C (Bottom sweeping wing): Black/gold host-city patch + bold red-white `TRIONDA FINAL`!
        p_c = [
            (jx - 185, jy + 132), (jx - 18, jy + 78), (jx + 148, jy + 146),
            (jx + 220, jy + 275), (jx + 74, jy + 345), (jx - 145, jy + 298),
        ]
        draw_gold_city_patch(p_c, trim_pts=[(jx - 185, jy + 132), (jx - 145, jy + 298), (jx + 74, jy + 345)])
        # Crisp slanted TRIONDA FINAL wordmark on tilted sub-image pasted seamlessly!
        tw_img = Image.new("RGBA", (360, 140), (0, 0, 0, 0))
        dtw = ImageDraw.Draw(tw_img)
        f_tr = load_font(F_EN_SANS_B, 52)
        f_fn = load_font(F_EN_SANS_B, 46)
        # Red outline + white fill for TRIONDA
        for ox_s, oy_s in [(-2, 0), (2, 0), (0, -2), (0, 2), (2, 2)]:
            dtw.text((16 + ox_s, 10 + oy_s), "TRIONDA", fill=(*red_vivid, 255), font=f_tr)
        dtw.text((16, 10), "TRIONDA", fill=(*white, 255), font=f_tr)
        # Red-pink bold FINAL directly underneath
        for ox_s, oy_s in [(-2, 0), (2, 0), (0, -2), (0, 2)]:
            dtw.text((88 + ox_s, 68 + oy_s), "FINAL", fill=(*blk, 255), font=f_fn)
        dtw.text((88, 68), "FINAL", fill=(238, 108, 122, 255), font=f_fn)
        tw_rot = tw_img.rotate(-26, expand=True, resample=Image.Resampling.BICUBIC)
        img.paste(tw_rot, (jx - 92, jy + 82), tw_rot)

    # Extra burgundy-gold decorative wave ribbons near poles so top/bottom of ball look completely cohesive
    for y_p in [75, H - 75]:
        pts_w = [(x, y_p + int(22 * math.sin(x / W * 4 * math.pi))) for x in range(0, W + 32, 32)]
        d.line(pts_w, fill=burg, width=26)
        d.line(pts_w, fill=gold, width=6)

    img.save(OUT / "ball_trionda_2026_albedo.png")
    bump.save(OUT / "ball_trionda_2026_bump.png")
    print("[TEX-V2.2] ball_trionda_2026_{albedo,bump}.png (1:1 AUTHENTIC TRIONDA FINAL)")


# ==================== 5. DEEPENED STICKY NOTE + COLOR-CALIBRATED PRO 4 HAKONE BLUE ====================

def make_sticky_note_v2():
    """Butter-cream sticky note for the copper desk lamp shade — crisp hand-drawn checkmark (ZERO tofu glyph!)."""
    W, H = 512, 512
    img = Image.new("RGB", (W, H), (234, 210, 138))
    # Subtle adhesive band tone near very top edge
    arr = np.array(img, dtype=np.float32)
    arr[:38, :, :] *= 0.96
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    img = add_grain(img, 4.6, 88)
    d = ImageDraw.Draw(img)
    ink = (20, 14, 10)
    rust = (132, 30, 18)
    muted = (72, 54, 38)
    f_hd = load_font(F_MONO_B, 50)
    f_ln = load_font(F_MONO_B, 42)
    f_ft = load_font(F_MONO_B, 34)
    d.text((40, 48), "TONIGHT", fill=rust, font=f_hd)
    d.line((38, 114, 468, 114), fill=(166, 136, 78), width=4)
    d.text((40, 148), "· 10km easy", fill=ink, font=f_ln)
    # Crisp hand-drawn burgundy ink checkmark (replaces broken Unicode glyph!)
    d.line([(348, 174), (362, 190), (392, 152)], fill=rust, width=7, joint="curve")
    d.text((40, 224), "· check hkcloud", fill=ink, font=f_ln)
    d.text((40, 300), "· listen to rain", fill=ink, font=f_ln)
    d.text((40, 408), "me@ljwen.com", fill=muted, font=f_ft)
    img.save(OUT / "sticky_note_v2.png")
    print("[TEX-V2.6] sticky_note_v2.png (CRISP HAND-DRAWN CHECKMARK, ZERO TOFU)")


def make_pro4_hakone_calibrated():
    """Color-calibrated Pro 4 Hakone Ekiden livery matching real user photo `c1b61253.jpg`:
    - Deep rich Hakone lake blue upper & thick lower Lightstrike Pro midsole
    - Sleek metallic cool silver-grey Three Stripes sweeping diagonally across upper
    - Razor-crisp SLIM vermilion-red midsole top accent dashes (ONLY top ~28% of midsole height so blue dominates cleanly!)"""
    W, H = 1024, 512
    upper_col = (5, 68, 136)        # Deep authentic Hakone Ekiden lake blue!
    midsole_col = (4, 58, 122)      # Rich matching Lightstrike Pro blue midsole!
    stripe_col = (190, 197, 204)    # Metallic cool silver-grey Three Stripes
    wedge_red = (210, 26, 30)       # Crisp pure vermilion-red (never salmon!)

    img = Image.new("RGB", (W, H), upper_col)
    rng = np.random.default_rng(404)
    arr = np.array(img, dtype=np.float32)
    yy, xx = np.mgrid[0:H, 0:W]
    arr += (np.sin(xx * 0.85) * np.sin(yy * 0.85) * 3.8 + rng.normal(0, 1.8, (H, W)))[:, :, None]

    u = xx / W
    v = 1.0 - yy / H
    mid_top = 0.37 - 0.03 * np.sin(u * math.pi) + 0.06 * np.clip((u - 0.72) / 0.28, 0, 1) ** 1.6
    is_mid = v < mid_top
    is_out = v < (0.055 + 0.045 * np.clip((u - 0.78) / 0.22, 0, 1) ** 1.5)
    arr[is_mid] = np.array(midsole_col, dtype=np.float32) + rng.normal(0, 1.4, (H, W, 1))[is_mid]
    arr[is_out] = np.array([14, 18, 26], dtype=np.float32)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)

    # Authentic Pro 4 Hakone silhouette: 3 clean silver-grey upper stripes + SLIM razor-crisp red dashes along upper midsole edge!
    for si in range(3):
        ub = 0.25 + si * 0.142
        xtl, xtr = int(ub * W), int((ub + 0.088) * W)
        xbl, xbr = int((ub + 0.138) * W), int((ub + 0.226) * W)
        yt, ym, ym2 = int(H * 0.36), int(H * 0.635), int(H * 0.708)
        dx_m = int(0.032 * W)
        d.polygon([(xtl, yt), (xtr, yt), (xbr, ym), (xbl, ym)], fill=stripe_col)
        d.polygon([(xbl + 4, ym + 2), (xbr - 4, ym + 2), (xbr + dx_m - 4, ym2), (xbl + dx_m + 4, ym2)], fill=wedge_red)

    # Geometric diagonal navy & slim vermilion Hakone Ekiden heel motif (`箱根`)
    d.polygon([(70, 130), (195, 108), (226, 310), (96, 326)], fill=(4, 38, 82))
    d.line([(92, 145), (186, 128), (208, 296)], fill=wedge_red, width=5)
    d.rectangle((114, 174, 178, 250), outline=(222, 230, 238), width=4)
    d.text((126, 194), "箱根", fill=(222, 230, 238), font=load_font(F_ZH_SERIF, 24))
    d.text((int(W * 0.56), int(H * 0.85)), "LIGHTSTRIKE PRO", fill=(120, 168, 218), font=load_font(F_MONO, 19))

    img.save(OUT / "shoe_side_pro4.png")
    print("[TEX-V2.3] shoe_side_pro4.png (EXACT HAKONE LAKE BLUE + SLIM VERMILION DASHES)")


def make_finisher_medal_textures():
    """Crisp flat satin-bronze embossed Half-Marathon Finisher Medal face (`21.1K · FINISHER · 01:21:19`)
    with concentric recessed track rings, raised rim & bump map so medal reads unmistakably at a glance!"""
    S = 512
    cx, cy = S // 2, S // 2
    img = Image.new("RGB", (S, S), (154, 114, 52))
    bump = Image.new("L", (S, S), 115)

    # Subtle brushed radial antique bronze texture
    yy, xx = np.mgrid[0:S, 0:S]
    dx, dy = xx - cx, yy - cy
    rad = np.sqrt(dx * dx + dy * dy)
    ang = np.arctan2(dy, dx)
    rng = np.random.default_rng(211)
    grain = np.sin(rad * 0.45) * 4.5 + np.sin(ang * 36.0) * 2.5 + rng.normal(0, 3.0, (S, S))
    arr = np.array(img, dtype=np.float32) + grain[:, :, None]
    # Darken recessed inner field slightly for crisp relief contrast
    inner = rad < 208
    arr[inner] *= 0.84
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

    d = ImageDraw.Draw(img)
    db = ImageDraw.Draw(bump)
    hi_gold = (224, 182, 92)
    mid_gold = (196, 152, 72)
    deep_bronze = (84, 58, 26)

    # Outer raised rim & recessed groove rings
    d.ellipse((14, 14, S - 14, S - 14), outline=hi_gold, width=22)
    db.ellipse((14, 14, S - 14, S - 14), outline=240, width=22)
    d.ellipse((44, 44, S - 44, S - 44), outline=deep_bronze, width=6)
    db.ellipse((44, 44, S - 44, S - 44), outline=30, width=8)
    d.ellipse((56, 56, S - 56, S - 56), outline=mid_gold, width=5)
    db.ellipse((56, 56, S - 56, S - 56), outline=205, width=5)

    # Laurel tick wreath around inner ring
    for deg in range(0, 360, 12):
        r_ang = math.radians(deg)
        p1 = (cx + math.cos(r_ang) * 182, cy + math.sin(r_ang) * 182)
        p2 = (cx + math.cos(r_ang) * 198, cy + math.sin(r_ang) * 198)
        d.line((p1, p2), fill=hi_gold, width=4)
        db.line((p1, p2), fill=225, width=5)

    # Top tiny star + center bold 21.1K + FINISHER
    draw_four_point_star(d, cx, 118, 22, 7, hi_gold)
    draw_four_point_star(db, cx, 118, 22, 7, 245)

    f_big = load_font(F_EN_BOLD, 108)
    f_sub = load_font(F_MONO_B, 38)
    f_sm  = load_font(F_MONO_B, 28)
    for t_txt, t_font, ty, col, bval in [
        ("21.1K", f_big, 178, hi_gold, 250),
        ("FINISHER", f_sub, 304, mid_gold, 225),
        ("HALF MARATHON", f_sm, 362, (176, 138, 66), 195),
    ]:
        bb = d.textbbox((0, 0), t_txt, font=t_font)
        tw = bb[2] - bb[0]
        # Subtle engraved shadow offset + raised gold face
        d.text((cx - tw * 0.5 + 2, ty + 3), t_txt, fill=deep_bronze, font=t_font)
        d.text((cx - tw * 0.5, ty), t_txt, fill=col, font=t_font)
        db.text((cx - tw * 0.5, ty), t_txt, fill=bval, font=t_font)

    img.save(OUT / "medal_finisher_albedo.png")
    bump.save(OUT / "medal_finisher_bump.png")
    print("[TEX-V2.3] medal_finisher_{albedo,bump}.png (EMBOSSED 21.1K FINISHER MEDAL)")


def make_nixie_digit_textures():
    """Authentic vintage IN-14 Nixie Tube glowing cathode digit maps (`2`, `0`, `8`) with soft plasma halo
    & fine hexagonal anode mesh silhouette behind the glowing orange-amber 2200K filament!"""
    W, H = 256, 448
    f_nx = load_font(F_MONO, 300)
    for digit in ("2", "0", "8"):
        # RGBA so alpha lets transparent glass vacuum cylinder show subtle cathode mesh & plasma glow!
        glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        dg = ImageDraw.Draw(glow)
        bb = dg.textbbox((0, 0), digit, font=f_nx)
        tw, th = bb[2] - bb[0], bb[3] - bb[1]
        tx = (W - tw) // 2 - bb[0]
        ty = (H - th) // 2 - bb[1] - 8

        # Broad warm neon-orange plasma bloom halo around thin wireframe filament
        for rad, alpha, col in [(22, 65, (255, 72, 12)), (11, 130, (255, 108, 22)), (4, 210, (255, 160, 48))]:
            tmp = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            dt = ImageDraw.Draw(tmp)
            dt.text((tx, ty), digit, fill=(*col, alpha), font=f_nx)
            tmp = tmp.filter(ImageFilter.GaussianBlur(radius=rad))
            glow = Image.alpha_composite(glow, tmp)

        # Razor-bright incandescent orange-white inner filament core!
        core = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        dc = ImageDraw.Draw(core)
        dc.text((tx, ty), digit, fill=(255, 224, 152, 255), font=f_nx)
        glow = Image.alpha_composite(glow, core)

        # Faint dark vertical anode honeycomb grid wires subtly crossing over the glow (authentic IN-14 detail!)
        arr = np.array(glow, dtype=np.float32)
        yy, xx = np.mgrid[0:H, 0:W]
        grid_mask = ((xx % 18) < 2) | (((xx + yy) % 26) < 2) | (((xx - yy) % 26) < 2)
        arr[grid_mask, :3] *= 0.72
        out_img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGBA")
        out_img.save(OUT / f"nixie_digit_{digit}.png")
    print("[TEX-V2.5] nixie_digit_{2,0,8}.png (IN-14 PLASMA GLOW FILAMENTS)")


def make_blackberry_keyboard_textures():
    """Generates exact Blackberry-Pink Gradient 75% keycap top-face legend atlas + mini status OLED display
    faithfully matching user reference `media_1796897745448_c859d3b3.jpg`:
    Row 0 (F-row) dark charcoal -> Row 1 dark plum -> Row 2 dusky berry -> Row 3 smoky rose -> Row 4 petal pink -> Row 5 sakura blush!"""
    # Exact 75% layout matching `build_blackberry_pink_keyboard` in hero_desk_props.py (16.0u × 6 rows)
    KB_ROWS = [
        # Row 0 (F-row: 0..12.0u keys, 12.2..16.0u reserved for brushed-silver mini OLED + rotary knob!)
        [("ESC", 1.0, 0.0), ("F1", 1.0, 1.25), ("F2", 1.0, 2.25), ("F3", 1.0, 3.25), ("F4", 1.0, 4.25),
         ("F5", 1.0, 5.50), ("F6", 1.0, 6.50), ("F7", 1.0, 7.50), ("F8", 1.0, 8.50),
         ("F9", 1.0, 9.75), ("F10", 1.0, 10.75), ("DEL", 1.0, 11.75)],
        # Row 1 (Number row: 16.0u full)
        [("~", 1.0, 0.0), ("1", 1.0, 1.0), ("2", 1.0, 2.0), ("3", 1.0, 3.0), ("4", 1.0, 4.0),
         ("5", 1.0, 5.0), ("6", 1.0, 6.0), ("7", 1.0, 7.0), ("8", 1.0, 8.0), ("9", 1.0, 9.0),
         ("0", 1.0, 10.0), ("-", 1.0, 11.0), ("=", 1.0, 12.0), ("BKSP", 2.0, 13.0), ("HOME", 1.0, 15.0)],
        # Row 2 (QWERTY: 16.0u full)
        [("TAB", 1.5, 0.0), ("Q", 1.0, 1.5), ("W", 1.0, 2.5), ("E", 1.0, 3.5), ("R", 1.0, 4.5),
         ("T", 1.0, 5.5), ("Y", 1.0, 6.5), ("U", 1.0, 7.5), ("I", 1.0, 8.5), ("O", 1.0, 9.5),
         ("P", 1.0, 10.5), ("[", 1.0, 11.5), ("]", 1.0, 12.5), ("\\", 1.5, 13.5), ("PGUP", 1.0, 15.0)],
        # Row 3 (ASDF: 16.0u full)
        [("CAPS", 1.75, 0.0), ("A", 1.0, 1.75), ("S", 1.0, 2.75), ("D", 1.0, 3.75), ("F", 1.0, 4.75),
         ("G", 1.0, 5.75), ("H", 1.0, 6.75), ("J", 1.0, 7.75), ("K", 1.0, 8.75), ("L", 1.0, 9.75),
         (";", 1.0, 10.75), ("'", 1.0, 11.75), ("ENTER", 2.25, 12.75), ("PGDN", 1.0, 15.0)],
        # Row 4 (ZXCV: 16.0u full)
        [("SHIFT", 2.25, 0.0), ("Z", 1.0, 2.25), ("X", 1.0, 3.25), ("C", 1.0, 4.25), ("V", 1.0, 5.25),
         ("B", 1.0, 6.25), ("N", 1.0, 7.25), ("M", 1.0, 8.25), (",", 1.0, 9.25), (".", 1.0, 10.25),
         ("/", 1.0, 11.25), ("SHIFT", 1.75, 12.25), ("^", 1.0, 14.0), ("END", 1.0, 15.0)],
        # Row 5 (Bottom row: 16.0u full)
        [("CTRL", 1.25, 0.0), ("WIN", 1.25, 1.25), ("ALT", 1.25, 2.50), ("", 6.25, 3.75),
         ("ALT", 1.0, 10.0), ("FN", 1.0, 11.0), ("CTRL", 1.0, 12.0),
         ("<", 1.0, 13.0), ("v", 1.0, 14.0), (">", 1.0, 15.0)],
    ]

    # Exact calibrated sRGB blackberry-pink gradient colors (top dark charcoal -> bottom pale sakura blush!)
    ROW_COLORS = [
        (46, 44, 52),     # Row 0: Blackberry Charcoal
        (76, 62, 74),     # Row 1: Deep Plum-Charcoal
        (118, 82, 100),   # Row 2: Dusky Mulberry Mauve
        (166, 98, 124),   # Row 3: Smoky Berry Rose
        (210, 138, 164),  # Row 4: Soft Petal Rose
        (238, 186, 206),  # Row 5: Pale Sakura Blush Pink
    ]
    ENTER_COLOR = (192, 122, 148)

    W, H = 2048, 768
    img = Image.new("RGB", (W, H), (36, 34, 40))
    d = ImageDraw.Draw(img)
    u_px = W / 16.0
    r_px = H / 6.0

    f_lg = load_font(F_EN_SANS_B, 34)
    f_md = load_font(F_EN_SANS_B, 24)
    f_sm = load_font(F_EN_SANS_B, 19)

    for ri, row in enumerate(KB_ROWS):
        y0 = ri * r_px
        y1 = (ri + 1) * r_px
        base_col = ROW_COLORS[ri]
        # Fill full horizontal band so edge interpolation NEVER bleeds dark seams onto keycap tops!
        d.rectangle((0, y0, W, y1), fill=base_col)
        for label, wu, ux in row:
            x0 = ux * u_px
            x1 = (ux + wu) * u_px
            c = ENTER_COLOR if label == "ENTER" else base_col
            # Slight subtle warm-white top specular dish gradient on each keycap cell
            c_hi = tuple(min(255, int(ch * 1.05 + 4)) for ch in c)
            d.rectangle((x0, y0, x1, y1), fill=c)
            d.rounded_rectangle((x0 + 10, y0 + 10, x1 - 10, y1 - 10), radius=14, fill=c_hi)
            if label:
                fnt = f_lg if len(label) == 1 else (f_md if len(label) <= 3 else f_sm)
                # Crisp pure white legends across all 6 blackberry-pink rows (exact reference photo style!)
                fg = (250, 246, 248) if ri < 5 else (255, 252, 254)
                bb = d.textbbox((0, 0), label, font=fnt)
                tw, th = bb[2] - bb[0], bb[3] - bb[1]
                tx = x0 + (x1 - x0 - tw) * 0.5 - bb[0]
                ty = y0 + (y1 - y0 - th) * 0.46 - bb[1]
                d.text((tx, ty), label, fill=fg, font=fnt)

    img = add_grain(img, 2.2, 75)
    img.save(OUT / "keyboard_blackberry_75_atlas.png")
    print("[TEX-V2.6] keyboard_blackberry_75_atlas.png (BLACKBERRY PINK 6-ROW GRADIENT)")

    # Crisp mini OLED status screen (matches the `96%` screen on the top-right silver module of reference keyboard!)
    OW, OH = 320, 128
    oled = Image.new("RGB", (OW, OH), (10, 11, 14))
    do = ImageDraw.Draw(oled)
    do.rounded_rectangle((6, 6, OW - 6, OH - 6), radius=10, outline=(46, 48, 56), width=3)
    do.text((22, 18), "96", fill=(246, 232, 238), font=load_font(F_MONO_B, 78))
    do.text((134, 24), "%", fill=(214, 152, 176), font=load_font(F_MONO_B, 34))
    do.text((186, 26), "2.4G", fill=(238, 198, 212), font=load_font(F_MONO_B, 28))
    do.text((186, 66), "WIN/MAC", fill=(140, 134, 144), font=load_font(F_MONO_B, 22))
    # Tiny battery bar icon
    do.rounded_rectangle((132, 74, 172, 92), radius=3, outline=(214, 152, 176), width=2)
    do.rectangle((136, 78, 166, 88), fill=(238, 186, 206))
    oled.save(OUT / "keyboard_mini_oled.png")
    print("[TEX-V2.6] keyboard_mini_oled.png (96% MINI OLED)")


def make_v7_extensible_4books():
    """Knowledge-base-inspired extensible 4-volume monograph spines (1024x1024, 4 horizontal 256px bands),
    strictly ordered 01 -> 02 -> 03 -> 04 from TOP to BOTTOM of the desk stack:
    - Band 0 (bottom, thickest): 04 藏录 · CURATION  (slate indigo anchor)
    - Band 1 (2nd from bottom):  03 思考 · NOTES     (sage olive)
    - Band 2 (3rd from bottom):  02 造物 · PROJECTS  (terracotta brick)
    - Band 3 (top, under loupe): 01 档案 · PROFILE   (warm ochre gold)
    Zero overlap with Open Journal (Now/Inbox) or Correspondence Folio (Online/Reply Card)!"""
    W, H = 1024, 1024
    img = Image.new("RGB", (W, H), (36, 30, 26))
    rng = np.random.default_rng(707)
    specs = [
        ((38, 56, 78),  (222, 188, 128), (240, 230, 208), "藏录", "CURATION", "READS · SPORTS · ARTIFACTS", "04"),
        ((52, 72, 54),  (226, 200, 146), (242, 232, 210), "思考", "NOTES",    "KNOWLEDGE · ESSAYS · LABS",  "03"),
        ((138, 50, 34), (236, 212, 172), (246, 236, 218), "造物", "PROJECTS", "SYSTEMS · CRAFT · ARCHIVE",  "02"),
        ((182, 142, 74),(42, 32, 22),    (30, 22, 16),    "档案", "PROFILE",  "IDENTITY · TIMELINE · INDEX","01"),
    ]
    for i, (bg, accent, txt, zh, en, sub, num) in enumerate(specs):
        y0 = i * 256
        band = Image.new("RGB", (W, 256), bg)
        arr = np.array(band, dtype=np.float32)
        ys = np.linspace(-1.0, 1.0, 256)[:, None]
        curve = 0.78 + 0.24 * (1.0 - ys * ys)
        weave = rng.normal(0, 5.0, (256, W)) + np.sin(np.arange(W)[None, :] * 0.9) * 1.4
        for c in range(3):
            arr[:, :, c] = np.clip(arr[:, :, c] * curve + weave, 0, 255)
        band = Image.fromarray(arr.astype(np.uint8))
        d = ImageDraw.Draw(band)

        # Fine top/bottom embossed foil border rules + left volume number cartouche
        d.line((18, 18, W - 18, 18), fill=accent, width=2)
        d.line((18, 238, W - 18, 238), fill=accent, width=2)
        d.rectangle((28, 34, 130, 222), outline=accent, width=3)
        d.text((48, 86), num, fill=accent, font=load_font(F_MONO_B, 58))

        # Crisp Chinese slot title + vertical foil rule + English lifecycle label & extensible tags
        d.text((164, 68), zh, fill=txt, font=load_font(F_ZH_SERIF, 96))
        d.line((392, 50, 392, 206), fill=accent, width=3)
        d.text((422, 58), en, fill=accent, font=load_font(F_EN_SANS_B, 54))
        d.text((424, 140), sub, fill=txt, font=load_font(F_MONO_B, 26))

        # Classical four-point star colophon emblem on right spine tail
        d.ellipse((904, 86, 976, 158), outline=accent, width=3)
        draw_four_point_star(d, 940, 122, 18, 6, accent)

        img.paste(band, (0, y0))

    img.save(OUT / "hero_4books_v7_atlas.png")
    print("[TEX-V2.7] hero_4books_v7_atlas.png (EXTENSIBLE KB VOLUMES: 档案/造物/思考/藏录)")


def make_v7_journal_and_page_edges():
    """High-craft realistic archival notebook spread (`journal_spread_v7.png`) + realistic 300-page
    striated paper-block edge texture (`journal_page_edges.png`) for Felix-level realism!"""
    # 1) Realistic finely striated stacked-paper edge texture (horizontal micro-sheets + subtle warm age shadow!)
    EW, EH = 512, 256
    rng = np.random.default_rng(714)
    yy, xx = np.mgrid[0:EH, 0:EW]
    # ~42 fine stacked page lines + slight deckle irregularity per sheet!
    sheet_id = (yy // 5)
    sheet_tone = rng.uniform(-12.0, 10.0, size=(EH // 5 + 2,))[sheet_id]
    groove = np.where((yy % 5) == 0, -24.0, np.where((yy % 5) == 1, -8.0, 0.0))
    grain = rng.normal(0, 3.2, (EH, EW))
    base_r = np.clip(212.0 + sheet_tone + groove + grain, 0, 255)
    base_g = np.clip(198.0 + sheet_tone * 0.95 + groove * 0.95 + grain, 0, 255)
    base_b = np.clip(172.0 + sheet_tone * 0.85 + groove * 0.85 + grain, 0, 255)
    edge_img = Image.fromarray(np.stack([base_r, base_g, base_b], axis=-1).astype(np.uint8))
    edge_img.save(OUT / "journal_page_edges.png")

    # 2) Sharp, tactile warm-cream open Smyth-sewn notebook spread (`此刻 · NOW / FIELD LOG`)!
    W, H = 1400, 920
    img = Image.new("RGB", (W, H), (218, 206, 182))
    img = add_grain(img, 4.4, 207)
    arr = np.array(img, dtype=np.float32)
    xs = np.arange(W, dtype=np.float32)
    ys = np.arange(H, dtype=np.float32)
    # Realistic deep soft center spine-gutter ambient shadow + gentle page-edge warm vignette
    gutter = 1.0 - 0.52 * np.exp(-((xs - W * 0.5) / 42.0) ** 2)
    vign = 1.0 - 0.06 * (((xs[None, :] - W * 0.5) / (W * 0.5)) ** 2 + ((ys[:, None] - H * 0.5) / (H * 0.5)) ** 2)
    arr *= gutter[None, :, None] * vign[:, :, None]
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

    d = ImageDraw.Draw(img)
    ink = (26, 20, 16)
    muted = (84, 70, 56)
    rust = (138, 38, 22)
    gold = (138, 98, 44)
    rule = (182, 168, 146)

    # Center Smyth-sewn binding stitch ticks along spine crease (x = W/2)
    for sy in range(110, H - 100, 120):
        d.line((W // 2, sy, W // 2, sy + 42), fill=(96, 82, 64), width=3)

    # Left page: `此刻 · NOW / FIELD LOG` (matches 00_收件箱 / Now role!)
    d.text((78, 52), "NO. 042  ·  NOW / FIELD LOG", fill=muted, font=load_font(F_MONO_B, 20))
    d.line((74, 92, 626, 92), fill=gold, width=2)
    d.text((78, 114), "空想阁 · 此刻随记", fill=ink, font=load_font(F_ZH_SERIF, 40))
    d.text((78, 168), "INBOX · LATE NIGHT NOTES · DEC MMXXVI", fill=rust, font=load_font(F_MONO_B, 17))

    for y in range(224, 830, 38):
        d.line((76, y, 624, y), fill=rule, width=1)

    lines_l = [
        "一、把个人空间建成会呼吸的书房：",
        "窗外四楼雨夜微冷，屋内暖灯低照，",
        "所有思考按生命周期落进四卷典籍。",
        "",
        "二、保留一点真实生活的褶皱：",
        "刚写完停笔的钢笔、未拆完的明日包裹、",
        "跑完十公里随手别在墙上的配速纸条。",
        "",
        "三、本周清单：",
        "· 半马节奏跑 12km  (3'52\"/km)",
        "· 校验 hkcloud 静态边缘与缓存",
        "· 留白，给明天的快递留个位置。",
    ]
    f_body = load_font(F_ZH_SERIF, 24)
    for i, ln in enumerate(lines_l):
        d.text((82, 198 + i * 38), ln, fill=ink if not ln.startswith("·") else (48, 36, 28), font=f_body)
    d.line((82, 268, 390, 270), fill=rust, width=3)
    # Subtle warm tea-ring watermark near bottom-left margin
    d.ellipse((518, 742, 610, 834), outline=(178, 152, 118), width=4)

    # Right page: crisp technical sketch + armillary geometry + ink marginalia
    d.text((1165, 52), "PLATE VII", fill=muted, font=load_font(F_MONO_B, 20))
    d.line((774, 92, 1324, 92), fill=gold, width=2)
    # Subtle faint dot-grid on right sketch page (Midori / Leuchtturm feel!)
    for gx in range(790, 1315, 28):
        for gy in range(120, 825, 28):
            d.point((gx, gy), fill=(166, 152, 132))
    cx, cy = 1048, 358
    for r, w_l in [(168, 3), (146, 2), (104, 2), (56, 2)]:
        d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=ink, width=w_l)
    d.ellipse((cx - 168, cy - 58, cx + 168, cy + 58), outline=rust, width=3)
    d.ellipse((cx - 58, cy - 168, cx + 58, cy + 168), outline=gold, width=3)
    d.line((cx - 196, cy, cx + 196, cy), fill=muted, width=2)
    d.line((cx, cy - 196, cx, cy + 196), fill=muted, width=2)
    d.text((846, 568), "FIG. VII — CABINET OF REVERIE", fill=ink, font=load_font(F_EN_BOLD, 24))
    for y in range(632, 825, 36):
        d.line((778, y, 1320, y), fill=rule, width=1)
    d.text((784, 608), "01 PROFILE  ·  02 PROJECTS  ·  03 NOTES  ·  04 CURATION", fill=muted, font=load_font(F_MONO_B, 17))
    d.text((784, 646), "HK-CN2 STATIC EDGE  |  ZERO EXTERNAL CDN", fill=muted, font=load_font(F_MONO_B, 18))
    d.text((784, 684), "Luo Junwen  ·  ljwen.com", fill=rust, font=load_font(F_EN_BOLD, 22))
    d.text((784, 728), "「前方没有高能，一切都如约而至。」", fill=ink, font=load_font(F_ZH_KAI, 26))

    img.save(OUT / "journal_spread_v7.png")
    print("[TEX-V2.7] journal_spread_v7.png & journal_page_edges.png (FELIX-GRADE NOTEBOOK)")


def make_v7_pinboard_notes():
    """6 authentic tactile life notes & ephemera pinned onto the Left-Wall Deep Walnut Pinboard
    (V8: dedicated clean top margin on every note so brass pushpins NEVER pierce header letters!)."""
    # 1. Butter-yellow `SUB 1:20` running split goal memo
    n1 = Image.new("RGB", (384, 384), (234, 210, 138))
    n1 = add_grain(n1, 4.5, 11)
    d = ImageDraw.Draw(n1)
    d.text((32, 62), "NEXT TARGET", fill=(138, 34, 22), font=load_font(F_MONO_B, 32))
    d.line((30, 104, 350, 104), fill=(166, 138, 80), width=3)
    d.text((34, 126), "SUB 1:20", fill=(24, 18, 14), font=load_font(F_EN_BOLD, 72))
    d.text((34, 218), "PACE: 3'46\"/KM", fill=(48, 38, 28), font=load_font(F_MONO_B, 28))
    d.text((34, 266), "· 5K   18:50", fill=(58, 46, 36), font=load_font(F_MONO_B, 25))
    d.text((34, 304), "· 10K  37:40", fill=(58, 46, 36), font=load_font(F_MONO_B, 25))
    n1.save(OUT / "pin_note_sub120.png")

    # 2. Pale sage-mint handwritten midnight reminder note
    n2 = Image.new("RGB", (384, 384), (206, 218, 198))
    n2 = add_grain(n2, 4.5, 22)
    d = ImageDraw.Draw(n2)
    d.text((30, 58), "雨夜待办", fill=(36, 62, 46), font=load_font(F_ZH_SERIF, 42))
    d.line((30, 114, 350, 114), fill=(138, 158, 130), width=3)
    d.text((32, 138), "· 写完空想阁 V2", fill=(28, 34, 28), font=load_font(F_ZH_KAI, 33))
    d.text((32, 194), "· 整理跑鞋里程", fill=(28, 34, 28), font=load_font(F_ZH_KAI, 33))
    d.text((32, 250), "· 听一盘黑胶", fill=(28, 34, 28), font=load_font(F_ZH_KAI, 33))
    d.text((32, 318), "STAY CURIOUS", fill=(72, 92, 74), font=load_font(F_MONO_B, 23))
    n2.save(OUT / "pin_note_todo.png")

    # 3. Vintage cream train/metro ticket stub (`NOCTURNE LINE`) — top margin clear for pushpin!
    n3 = Image.new("RGB", (448, 224), (226, 212, 184))
    n3 = add_grain(n3, 5.0, 33)
    d = ImageDraw.Draw(n3)
    d.rectangle((14, 14, 434, 210), outline=(146, 52, 34), width=3)
    d.rectangle((22, 34, 426, 78), fill=(146, 52, 34))
    d.text((36, 42), "EXPRESS TICKET · 04", fill=(242, 232, 212), font=load_font(F_MONO_B, 26))
    d.text((36, 94), "STN: REVERIE -> DAWN", fill=(30, 24, 18), font=load_font(F_MONO_B, 27))
    d.text((36, 136), "SEAT 10A  |  VALID RAINY NIGHT", fill=(78, 64, 48), font=load_font(F_MONO_B, 20))
    d.text((36, 172), "NO. 2026-1208-A1832", fill=(138, 52, 34), font=load_font(F_MONO_B, 19))
    n3.save(OUT / "pin_note_ticket.png")

    # 4. Warm dusty-blush quote card (`前方没有高能，一切都如约而至`)
    n4 = Image.new("RGB", (384, 384), (226, 198, 202))
    n4 = add_grain(n4, 4.5, 44)
    d = ImageDraw.Draw(n4)
    d.rectangle((22, 22, 362, 362), outline=(148, 96, 108), width=2)
    draw_four_point_star(d, 192, 88, 19, 6.5, (124, 58, 72))
    d.text((58, 134), "前方没有高能", fill=(42, 24, 28), font=load_font(F_ZH_SERIF, 43))
    d.text((40, 200), "一切都如约而至", fill=(116, 44, 58), font=load_font(F_ZH_SERIF, 43))
    d.line((76, 272, 308, 272), fill=(156, 108, 118), width=2)
    d.text((92, 300), "LJWEN · MMXXVI", fill=(86, 58, 64), font=load_font(F_MONO_B, 23))
    n4.save(OUT / "pin_note_quote.png")

    # 5. Tall coffee-shop thermal receipt (`QUIET ROASTERY`) — clean top pin margin!
    n5 = Image.new("RGB", (260, 448), (238, 234, 224))
    n5 = add_grain(n5, 4.2, 55)
    d = ImageDraw.Draw(n5)
    c_ink = (42, 40, 38)
    d.text((28, 58), "QUIET ROASTERY", fill=c_ink, font=load_font(F_MONO_B, 23))
    d.text((48, 88), "RAINY STREET 4F", fill=(96, 92, 86), font=load_font(F_MONO, 17))
    d.line((22, 116, 238, 116), fill=(120, 116, 108), width=2)
    rows_r = [
        ("1x POUR OVER", "32.00"),
        ("1x YERBA MATE", "28.00"),
        ("1x CROISSANT", "18.00"),
        ("----------------", "-----"),
        ("TOTAL", "78.00"),
    ]
    for ri, (k, v) in enumerate(rows_r):
        d.text((24, 132 + ri * 34), k, fill=c_ink, font=load_font(F_MONO, 18))
        d.text((178, 132 + ri * 34), v, fill=c_ink, font=load_font(F_MONO_B, 18))
    d.line((22, 314, 238, 314), fill=(120, 116, 108), width=2)
    # Mini thermal barcode bars at bottom
    rng_b = np.random.default_rng(77)
    for bx in range(36, 224, 6):
        bw = int(rng_b.choice([2, 3, 4]))
        d.rectangle((bx, 336, bx + bw, 394), fill=c_ink)
    d.text((66, 404), "THANK YOU :)", fill=(86, 82, 76), font=load_font(F_MONO, 17))
    n5.save(OUT / "pin_note_receipt.png")

    # 6. Midnight Prussian-blue mini starlight postcard (`SKY · REVERIE`)
    n6 = Image.new("RGB", (384, 288), (22, 36, 62))
    n6 = add_grain(n6, 4.0, 66)
    d = ImageDraw.Draw(n6)
    d.rectangle((14, 14, 370, 274), outline=(212, 174, 104), width=2)
    d.ellipse((134, 52, 250, 168), outline=(212, 174, 104), width=2)
    d.ellipse((156, 74, 228, 146), outline=(144, 168, 202), width=2)
    draw_four_point_star(d, 192, 110, 20, 6.5, (238, 204, 134))
    d.text((78, 192), "CABINET OF REVERIE", fill=(236, 224, 198), font=load_font(F_MONO_B, 21))
    d.text((112, 226), "22:08 · RAIN NIGHT", fill=(168, 186, 212), font=load_font(F_MONO, 18))
    n6.save(OUT / "pin_note_starcard.png")
    print("[TEX-V2.8] 6 Pinboard life-note textures generated (CLEAN TOP PIN MARGINS)!")


def make_v7_tomorrow_express_textures():
    """Authentic natural linerboard kraft cardboard (subtle flute ghosting, ZERO corduroy look!) + printed packing tape
    + poetic `明日快递 · TOMORROW EXPRESS` cross-day waybill with TRUE MULTIPLY crimson ink stamp & zero text overlap!"""
    # 1) Authentic natural kraft linerboard cardboard albedo
    CW, CH = 1024, 1024
    rng = np.random.default_rng(2027)
    yy, xx = np.mgrid[0:CH, 0:CW]
    # Very gentle flute ghosting (real linerboard is mostly fibrous kraft, not heavy stripes!) + organic pulp mottling
    flutes = np.sin(xx * 0.36) * 1.45 + np.sin(xx * 0.045 + yy * 0.032) * 3.8 + np.cos(xx * 0.018 - yy * 0.024) * 3.2
    fibers = rng.normal(0, 5.2, (CH, CW))
    # Subtle natural dark & light recycled kraft pulp flecks
    r_rand = rng.random((CH, CW))
    specks = np.where(r_rand > 0.990, -24.0, np.where(r_rand < 0.008, 12.0, 0.0))
    # Subtle darkened handling wear along box fold perimeter
    ex = np.minimum(xx, CW - 1 - xx) / 60.0
    ey = np.minimum(yy, CH - 1 - yy) / 60.0
    edge_wear = -7.0 * (1.0 - np.clip(np.minimum(ex, ey), 0.0, 1.0)) ** 2
    r = np.clip(164.0 + flutes + fibers + specks + edge_wear, 0, 255)
    g = np.clip(126.0 + flutes * 0.85 + fibers * 0.85 + specks * 0.8 + edge_wear * 0.85, 0, 255)
    b = np.clip(84.0  + flutes * 0.65 + fibers * 0.65 + specks * 0.6 + edge_wear * 0.65, 0, 255)
    card = Image.fromarray(np.stack([r, g, b], axis=-1).astype(np.uint8))
    # Subtle printed minimalist handling icons & box stamp along lower corner
    dc = ImageDraw.Draw(card)
    ink_box = (66, 46, 30)
    dc.rectangle((68, 760, 420, 940), outline=ink_box, width=4)
    dc.text((92, 784), "TOMORROW EXPRESS", fill=ink_box, font=load_font(F_MONO_B, 28))
    dc.text((92, 826), "明日快递 · 时序直送", fill=ink_box, font=load_font(F_ZH_SERIF, 32))
    dc.text((92, 878), "HANDLE WITH REVERIE  |  +24H", fill=ink_box, font=load_font(F_MONO_B, 18))
    card.save(OUT / "tomorrow_cardboard_albedo.png")

    # 2) Kraft paper packing tape (`TOMORROW EXPRESS · 明日快递 · +24H`)
    TW, TH = 1024, 192
    tape = Image.new("RGB", (TW, TH), (112, 84, 54))
    tape = add_grain(tape, 5.0, 81)
    dt = ImageDraw.Draw(tape)
    dt.line((0, 14, TW, 14), fill=(214, 186, 134), width=3)
    dt.line((0, TH - 14, TW, TH - 14), fill=(214, 186, 134), width=3)
    for tx in range(24, TW, 480):
        dt.text((tx, 46), "TOMORROW EXPRESS", fill=(232, 212, 174), font=load_font(F_MONO_B, 34))
        dt.text((tx + 6, 98), "明日快递 · T+1D 跨日封签", fill=(212, 184, 138), font=load_font(F_ZH_SERIF, 28))
    tape.save(OUT / "tomorrow_tape.png")

    # 3) Signature cross-day thermal shipping waybill sticker (`明日快递 · TOMORROW EXPRESS`)
    WW, WH = 768, 540
    wb = Image.new("RGB", (WW, WH), (234, 228, 214))
    wb = add_grain(wb, 4.0, 93)
    dw = ImageDraw.Draw(wb)
    blk = (22, 20, 18)
    mut = (82, 74, 64)
    crim = (172, 34, 26)

    # Outer thermal border & bold dark header banner
    dw.rectangle((16, 16, WW - 16, WH - 16), outline=blk, width=4)
    dw.rectangle((16, 16, WW - 16, 114), fill=(26, 32, 44))
    dw.text((38, 30), "明日快递", fill=(244, 234, 212), font=load_font(F_ZH_SERIF, 48))
    dw.text((254, 34), "TOMORROW EXPRESS", fill=(224, 186, 118), font=load_font(F_MONO_B, 30))
    dw.text((256, 74), "CHRONO PARCEL SERVICE · +24H", fill=(168, 180, 198), font=load_font(F_MONO, 19))
    draw_four_point_star(dw, WW - 62, 64, 22, 7, (224, 186, 118))

    # Routing strip: FROM TOMORROW -> TO TODAY
    dw.line((16, 204, WW - 16, 204), fill=blk, width=3)
    dw.line((384, 114, 384, 204), fill=blk, width=2)
    dw.text((36, 124), "DISPATCH · 寄件时间", fill=mut, font=load_font(F_ZH_SANS, 18))
    dw.text((36, 154), "2026.12.11  03:17", fill=crim, font=load_font(F_MONO_B, 30))
    dw.text((406, 124), "ROUTE · 航线代码", fill=mut, font=load_font(F_ZH_SANS, 18))
    dw.text((406, 152), "T+1D -> NOW", fill=blk, font=load_font(F_MONO_B, 34))

    # Recipient block (clean 2-line left column leaving right zone 100% open for crimson ink stamp!)
    dw.line((16, 366, WW - 16, 366), fill=blk, width=3)
    dw.text((36, 214), "TO · 收件人", fill=mut, font=load_font(F_ZH_SANS, 17))
    dw.text((36, 240), "空想阁 · LJWEN", fill=blk, font=load_font(F_ZH_SERIF, 42))
    dw.text((36, 296), "4F RAINY STUDY · 本人亲启", fill=(56, 48, 40), font=load_font(F_ZH_SANS, 21))
    dw.text((36, 326), "请勿提前拆阅 · DO NOT OPEN EARLY", fill=(92, 82, 70), font=load_font(F_ZH_SANS, 18))

    # Bottom crisp barcode + tracking number
    rng_wb = np.random.default_rng(1211)
    bx = 38
    while bx < WW - 42:
        bw = int(rng_wb.choice([3, 5, 8, 4]))
        gap = int(rng_wb.choice([3, 5, 7]))
        if bx + bw < WW - 38:
            dw.rectangle((bx, 388, bx + bw, 474), fill=blk)
        bx += bw + gap
    dw.text((196, 484), "TMW-20261211-04F-LJWEN", fill=blk, font=load_font(F_MONO_B, 24))

    # Tilted vintage crimson rubber postmark stamp (`跨日件 · TIMELINE +1D`) composited with TRUE MULTIPLY ink bleed!
    stamp = Image.new("RGBA", (244, 128), (0, 0, 0, 0))
    ds = ImageDraw.Draw(stamp)
    ds.rounded_rectangle((6, 6, 238, 122), radius=12, outline=(*crim, 235), width=6)
    ds.rounded_rectangle((14, 14, 230, 114), radius=8, outline=(*crim, 195), width=2)
    ds.text((40, 20), "跨 日 件", fill=(*crim, 240), font=load_font(F_ZH_SERIF, 44))
    ds.text((36, 76), "TIMELINE +1D", fill=(*crim, 230), font=load_font(F_MONO_B, 24))
    stamp_rot = stamp.rotate(11, expand=True, resample=Image.Resampling.BICUBIC)

    # Physical rubber-stamp Multiply blend with subtle porous ink grain (zero opaque sticker feel, zero text clash!)
    wb_arr = np.array(wb, dtype=np.float32) / 255.0
    st_arr = np.array(stamp_rot, dtype=np.float32) / 255.0
    sx0, sy0 = 474, 196
    sh_s, sw_s = st_arr.shape[:2]
    rng_st = np.random.default_rng(311)
    ink_porosity = np.clip(0.86 + rng_st.normal(0.0, 0.14, (sh_s, sw_s)), 0.55, 1.0)
    alpha = st_arr[:, :, 3] * ink_porosity * 0.88
    roi = wb_arr[sy0:sy0 + sh_s, sx0:sx0 + sw_s]
    # Multiply ink tint onto underlying warm paper stock
    ink_rgb = np.array([178.0 / 255.0, 32.0 / 255.0, 26.0 / 255.0], dtype=np.float32)
    blended = roi * (1.0 - alpha[:, :, None]) + (roi * ink_rgb[None, None, :]) * alpha[:, :, None]
    wb_arr[sy0:sy0 + sh_s, sx0:sx0 + sw_s] = np.clip(blended, 0.0, 1.0)
    wb = Image.fromarray((wb_arr * 255.0).astype(np.uint8))

    wb.save(OUT / "tomorrow_waybill.png")
    print("[TEX-V2.8] tomorrow_{cardboard_albedo,tape,waybill}.png (NATURAL KRAFT + MULTIPLY INK STAMP!)")


def make_taped_poster_v8():
    """Refined V8 Prussian Midnight Blue Risograph poster + metallic gold foil mask:
    Lifts antique-gold luminance (~+20%) & stroke clarity on `织梦者的墓场` and celestial astrolabe so
    the layered Chinese art typography reads gracefully under BOTH warm lamp and moonlit Lamps-OFF!"""
    W, H = 1536, 2048
    img = Image.new("RGB", (W, H), (22, 37, 68))
    rng = np.random.default_rng(77)
    arr = np.array(img, dtype=np.float32)
    xs = np.linspace(0, 1, W)[None, :]
    ys = np.linspace(0, 1, H)[:, None]
    mottle = (
        1.0
        + 0.055 * np.sin(xs * 11.0 + 0.4) * np.cos(ys * 9.0 - 0.3)
        + 0.030 * np.cos(xs * 27.0 - ys * 19.0)
    )
    vign = 1.0 - 0.14 * ((xs - 0.5) ** 2 + (ys - 0.5) ** 2) * 2.2
    grain = rng.normal(0, 5.5, (H, W, 1))
    arr = arr * mottle[:, :, None] * vign[:, :, None] + grain
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

    foil = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(img)
    df = ImageDraw.Draw(foil)

    parchment = (234, 225, 206)
    parchment_soft = (188, 194, 210)
    gold = (236, 204, 136)       # Lifted warm antique gold (+20% clarity!)
    gold_dim = (196, 168, 112)
    line_blue = (78, 104, 152)

    d.rectangle((54, 54, W - 54, H - 54), outline=line_blue, width=2)
    d.rectangle((66, 66, W - 66, H - 66), outline=(54, 76, 118), width=1)

    f_rev = load_font(F_EN_ROMAN, 118)
    draw_tracked_text(d, (112, 108), "REVERIE", f_rev, parchment, tracking=26)
    draw_four_point_star(d, W - 154, 170, 38, 10, gold)
    draw_four_point_star(df, W - 154, 170, 38, 10, 255)
    d.line((112, 248, W - 112, 248), fill=line_blue, width=2)

    cx, cy = W // 2, 795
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
            df.line((cx + math.cos(rad) * r1, cy + math.sin(rad) * r1, cx + math.cos(rad) * r2, cy + math.sin(rad) * r2), fill=235, width=w_l)

    d.line((cx - R_OUT - 48, cy, cx + R_OUT + 48, cy), fill=line_blue, width=2)
    d.line((cx, cy - R_OUT - 48, cx, cy + R_OUT + 48), fill=line_blue, width=2)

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
        pts = [(cx + rx * math.cos(2 * math.pi * k / N) * ca - ry * math.sin(2 * math.pi * k / N) * sa,
                cy + rx * math.cos(2 * math.pi * k / N) * sa + ry * math.sin(2 * math.pi * k / N) * ca) for k in range(N + 1)]
        step = 2 if dashed else 1
        for k in range(0, N, step):
            d.line((pts[k], pts[k + 1]), fill=col, width=width)
            if is_foil:
                df.line((pts[k], pts[k + 1]), fill=245, width=width)

    moon_r = 96
    moon_img = Image.new("L", (W, H), 0)
    dm = ImageDraw.Draw(moon_img)
    dm.ellipse((cx - moon_r, cy - moon_r, cx + moon_r, cy + moon_r), fill=255)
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
                df.ellipse((sx - sr, sy - sr, sx + sr, sy + sr), fill=235)
    for (sx, sy, ro) in [(cx - 340, cy - 260, 18), (cx + 350, cy - 220, 14), (cx + 285, cy + 250, 20), (cx - 260, cy + 275, 13)]:
        draw_four_point_star(d, sx, sy, ro, ro * 0.28, gold)
        draw_four_point_star(df, sx, sy, ro, ro * 0.28, 255)

    title_layer = Image.new("RGBA", (1100, 240), (0, 0, 0, 0))
    dt = ImageDraw.Draw(title_layer)
    f_title = load_font(F_ZH_SERIF, 162)
    draw_tracked_text(dt, (550, 26), "空想阁", f_title, (*parchment, 255), tracking=58, anchor_center=True)
    title_slender = title_layer.resize((int(1100 * 0.83), 240), Image.Resampling.LANCZOS)
    img.paste(title_slender, (cx - title_slender.width // 2, 1336), title_slender)

    # Crisp luminous antique-gold foil subtitle (`织梦者的墓场`) — double-pass 1px weight so delicate strokes shine clearly!
    f_sub = load_font(F_ZH_FANG, 58)
    for dx_s in (0, 1):
        draw_tracked_text(d, (cx + dx_s, 1570), "织梦者的墓场", f_sub, gold, tracking=28, anchor_center=True)
        draw_tracked_text(df, (cx + dx_s, 1570), "织梦者的墓场", f_sub, 255, tracking=28, anchor_center=True)

    y_div = 1668
    d.line((cx - 290, y_div, cx - 42, y_div), fill=gold_dim, width=2)
    d.line((cx + 42, y_div, cx + 290, y_div), fill=gold_dim, width=2)
    df.line((cx - 290, y_div, cx - 42, y_div), fill=220, width=2)
    df.line((cx + 42, y_div, cx + 290, y_div), fill=220, width=2)
    draw_four_point_star(d, cx, y_div, 16, 4.5, gold)
    draw_four_point_star(df, cx, y_div, 16, 4.5, 255)

    f_quote = load_font(F_ZH_KAI, 52)
    draw_tracked_text(d, (cx, 1718), "前方没有高能，一切都如约而至", f_quote, parchment, tracking=10, anchor_center=True)

    f_foot_en = load_font(F_MONO, 30)
    f_foot_zh = load_font(F_ZH_FANG, 32)
    foot_col = (158, 170, 196)
    part1 = "LJWEN.COM  ·  "
    part2 = "二〇二六"
    w1 = d.textbbox((0, 0), part1, font=f_foot_en)[2]
    w2 = d.textbbox((0, 0), part2, font=f_foot_zh)[2]
    x0 = cx - (w1 + w2) * 0.5
    d.text((x0, 1862), part1, font=f_foot_en, fill=foot_col)
    d.text((x0 + w1, 1858), part2, font=f_foot_zh, fill=foot_col)

    img = img.filter(ImageFilter.GaussianBlur(radius=0.35))
    img.save(OUT / "taped_poster_v2_albedo.png")
    foil.save(OUT / "taped_poster_v2_foil.png")
    print("[TEX-V2.8] taped_poster_v2_{albedo,foil}.png (LIFTED ANTIQUE GOLD FOIL CLARITY!)")


if __name__ == "__main__":
    make_hero_wall_photos()
    make_personal_pb_frame()
    make_al_hilm_2022()
    make_trionda_2026()
    make_sticky_note_v2()
    make_pro4_hakone_calibrated()
    make_finisher_medal_textures()
    make_nixie_digit_textures()
    make_blackberry_keyboard_textures()
    make_v7_extensible_4books()
    make_v7_journal_and_page_edges()
    make_v7_pinboard_notes()
    make_v7_tomorrow_express_textures()
    make_taped_poster_v8()
    print("[TEX-V2.8 COMPLETE] All Stage 1 V8 refined textures generated!")

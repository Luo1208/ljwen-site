"""Generate V13 high-resolution crisp pinboard life-note textures (512px-640px class)
into `v2-prototype/blender/prop_tex_v2/` so full-height pinboard close-ups are print-sharp!
Strictly leaves all frozen snapshots (`snapshots/stage2_v9..v12`, `baselines/stage1_v8`, `ljwen-site/`) untouched.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

BLENDER_DIR = Path(__file__).resolve().parent
OUT = BLENDER_DIR / "prop_tex_v2"
OUT.mkdir(parents=True, exist_ok=True)

F_ZH_SERIF = "C:/Windows/Fonts/STSONG.TTF"
F_ZH_KAI = "C:/Windows/Fonts/simkai.ttf"
F_EN_BOLD = "C:/Windows/Fonts/georgiab.ttf"
F_MONO = "C:/Windows/Fonts/consola.ttf"
F_MONO_B = "C:/Windows/Fonts/consolab.ttf"


def load_font(path: str, size: int):
    for cand in (path, "C:/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/arial.ttf"):
        try:
            return ImageFont.truetype(cand, size)
        except Exception:
            continue
    return ImageFont.load_default()


def add_grain(img: Image.Image, sigma: float, seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    arr = np.asarray(img, dtype=np.float32)
    noise = rng.normal(0.0, sigma, arr.shape[:2])[:, :, None]
    arr = np.clip(arr + noise, 0, 255).astype(np.uint8)
    return Image.fromarray(arr)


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


def make_v13_crisp_pinboard_notes():
    """6 high-DPI tactile life notes for close-up inspection (exact V8 clean top pin margins, 1.4x sharper!)."""
    # 1. Butter-yellow `SUB 1:20` running split goal memo (512x512)
    n1 = Image.new("RGB", (512, 512), (234, 210, 138))
    n1 = add_grain(n1, 4.2, 11)
    d = ImageDraw.Draw(n1)
    d.text((42, 82), "NEXT TARGET", fill=(138, 34, 22), font=load_font(F_MONO_B, 42))
    d.line((40, 138, 468, 138), fill=(166, 138, 80), width=4)
    d.text((44, 168), "SUB 1:20", fill=(24, 18, 14), font=load_font(F_EN_BOLD, 96))
    d.text((44, 290), "PACE: 3'46\"/KM", fill=(48, 38, 28), font=load_font(F_MONO_B, 37))
    d.text((44, 354), "· 5K   18:50", fill=(58, 46, 36), font=load_font(F_MONO_B, 33))
    d.text((44, 404), "· 10K  37:40", fill=(58, 46, 36), font=load_font(F_MONO_B, 33))
    n1.save(OUT / "pin_note_sub120.png")

    # 2. Pale sage-mint handwritten midnight reminder note (512x512)
    n2 = Image.new("RGB", (512, 512), (206, 218, 198))
    n2 = add_grain(n2, 4.2, 22)
    d = ImageDraw.Draw(n2)
    d.text((40, 76), "雨夜待办", fill=(36, 62, 46), font=load_font(F_ZH_SERIF, 56))
    d.line((40, 152, 468, 152), fill=(138, 158, 130), width=4)
    d.text((42, 184), "· 写完空想阁 V2", fill=(28, 34, 28), font=load_font(F_ZH_KAI, 44))
    d.text((42, 258), "· 整理跑鞋里程", fill=(28, 34, 28), font=load_font(F_ZH_KAI, 44))
    d.text((42, 332), "· 听一盘黑胶", fill=(28, 34, 28), font=load_font(F_ZH_KAI, 44))
    d.text((42, 424), "STAY CURIOUS", fill=(72, 92, 74), font=load_font(F_MONO_B, 31))
    n2.save(OUT / "pin_note_todo.png")

    # 3. Vintage cream train/metro ticket stub (`NOCTURNE LINE`) (640x320)
    n3 = Image.new("RGB", (640, 320), (226, 212, 184))
    n3 = add_grain(n3, 4.6, 33)
    d = ImageDraw.Draw(n3)
    d.rectangle((20, 20, 620, 300), outline=(146, 52, 34), width=4)
    d.rectangle((32, 48, 608, 112), fill=(146, 52, 34))
    d.text((52, 60), "EXPRESS TICKET · 04", fill=(242, 232, 212), font=load_font(F_MONO_B, 37))
    d.text((52, 134), "STN: REVERIE -> DAWN", fill=(30, 24, 18), font=load_font(F_MONO_B, 38))
    d.text((52, 194), "SEAT 10A  |  VALID RAINY NIGHT", fill=(78, 64, 48), font=load_font(F_MONO_B, 28))
    d.text((52, 246), "NO. 2026-1208-A1832", fill=(138, 52, 34), font=load_font(F_MONO_B, 27))
    n3.save(OUT / "pin_note_ticket.png")

    # 4. Warm dusty-blush quote card (`前方没有高能，一切都如约而至`) (512x512)
    n4 = Image.new("RGB", (512, 512), (226, 198, 202))
    n4 = add_grain(n4, 4.2, 44)
    d = ImageDraw.Draw(n4)
    d.rectangle((28, 28, 484, 484), outline=(148, 96, 108), width=3)
    draw_four_point_star(d, 256, 118, 25, 8.5, (124, 58, 72))
    d.text((78, 178), "前方没有高能", fill=(42, 24, 28), font=load_font(F_ZH_SERIF, 58))
    d.text((54, 266), "一切都如约而至", fill=(116, 44, 58), font=load_font(F_ZH_SERIF, 58))
    d.line((100, 362, 412, 362), fill=(156, 108, 118), width=3)
    d.text((122, 400), "LJWEN · MMXXVI", fill=(86, 58, 64), font=load_font(F_MONO_B, 31))
    n4.save(OUT / "pin_note_quote.png")

    # 5. Tall coffee-shop thermal receipt (`QUIET ROASTERY`) (384x640)
    n5 = Image.new("RGB", (384, 640), (238, 234, 224))
    n5 = add_grain(n5, 3.8, 55)
    d = ImageDraw.Draw(n5)
    c_ink = (42, 40, 38)
    d.text((42, 82), "QUIET ROASTERY", fill=c_ink, font=load_font(F_MONO_B, 34))
    d.text((72, 126), "RAINY STREET 4F", fill=(96, 92, 86), font=load_font(F_MONO, 24))
    d.line((32, 166, 352, 166), fill=(120, 116, 108), width=3)
    rows_r = [
        ("1x POUR OVER", "32.00"),
        ("1x YERBA MATE", "28.00"),
        ("1x CROISSANT", "18.00"),
        ("----------------", "-----"),
        ("TOTAL", "78.00"),
    ]
    for ri, (k, v) in enumerate(rows_r):
        d.text((34, 190 + ri * 49), k, fill=c_ink, font=load_font(F_MONO, 26))
        d.text((262, 190 + ri * 49), v, fill=c_ink, font=load_font(F_MONO_B, 26))
    d.line((32, 448, 352, 448), fill=(120, 116, 108), width=3)
    rng_b = np.random.default_rng(77)
    for bx in range(52, 332, 9):
        bw = int(rng_b.choice([3, 4, 6]))
        d.rectangle((bx, 480, bx + bw, 562), fill=c_ink)
    d.text((98, 578), "THANK YOU :)", fill=(86, 82, 76), font=load_font(F_MONO, 24))
    n5.save(OUT / "pin_note_receipt.png")

    # 6. Midnight Prussian-blue mini starlight postcard (`SKY · REVERIE`) (512x384)
    n6 = Image.new("RGB", (512, 384), (22, 36, 62))
    n6 = add_grain(n6, 3.6, 66)
    d = ImageDraw.Draw(n6)
    d.rectangle((18, 18, 494, 366), outline=(212, 174, 104), width=3)
    d.ellipse((178, 70, 334, 226), outline=(212, 174, 104), width=3)
    d.ellipse((208, 100, 304, 196), outline=(144, 168, 202), width=3)
    draw_four_point_star(d, 256, 148, 27, 8.5, (238, 204, 134))
    d.text((104, 256), "CABINET OF REVERIE", fill=(236, 224, 198), font=load_font(F_MONO_B, 28))
    d.text((150, 302), "22:08 · RAIN NIGHT", fill=(168, 186, 212), font=load_font(F_MONO, 24))
    n6.save(OUT / "pin_note_starcard.png")
    print("[TEX-V13] Regenerated all 6 Pinboard life-note textures at high-DPI (512-640px)!", flush=True)


if __name__ == "__main__":
    make_v13_crisp_pinboard_notes()

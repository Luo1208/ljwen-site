"""Generate the shelf book atlas and woven rug for the study."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent


def get_font(size: int, serif=True):
    cands = (
        [r"C:\Windows\Fonts\georgia.ttf", r"C:\Windows\Fonts\times.ttf"]
        if serif
        else [r"C:\Windows\Fonts\consola.ttf", r"C:\Windows\Fonts\arial.ttf"]
    )
    for p in cands:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def make_shelf_books_atlas():
    W, H = 1024, 1024
    img = Image.new("RGB", (W, H), (35, 25, 20))
    rng = np.random.default_rng(77)

    # 16 rich authentic scholar-library book spine palettes (NO bright cartoon pastels!)
    palettes = [
        ((108, 38, 28), (218, 178, 104), "ARCHITECTURE", "I"),
        ((30, 48, 72), (212, 182, 122), "COSMOGRAPHIA", "II"),
        ((46, 62, 44), (216, 184, 118), "BOTANICA", "IV"),
        ((122, 86, 38), (235, 212, 162), "OPTICS & LIGHT", "III"),
        ((164, 148, 122), (72, 48, 32), "TYPOGRAPHIA", "V"),
        ((68, 42, 30), (222, 180, 106), "VITRUVIUS", "I"),
        ((82, 34, 44), (224, 190, 128), "REVERIE NOTES", "VI"),
        ((44, 52, 58), (205, 176, 124), "SYSTEMS", "II"),
        ((134, 62, 36), (236, 210, 158), "AESTHETICA", "VII"),
        ((58, 46, 36), (214, 178, 114), "CHRONICLE", "III"),
        ((36, 56, 52), (218, 188, 126), "ATLAS COELESTIS", "I"),
        ((148, 130, 104), (58, 38, 24), "FOLIO ESSAYS", "VIII"),
        ((92, 44, 34), (224, 186, 112), "MECHANICA", "IV"),
        ((38, 42, 62), (212, 184, 128), "NOCTURNE", "II"),
        ((74, 58, 38), (228, 198, 136), "STUDIOLO", "V"),
        ((118, 98, 74), (48, 30, 20), "SPECIMENA", "IX"),
    ]

    # 16 vertical strips, each 64px wide x 1024px tall
    f_title = get_font(18, serif=True)
    f_num = get_font(16, serif=True)
    for i, (bg, foil, title, num) in enumerate(palettes):
        x0 = i * 64
        strip = Image.new("RGB", (64, H), bg)
        # Subtle linen/leather weave & spine edge shading (darker near hinges x=0 and x=63)
        arr = np.array(strip, dtype=np.float32)
        xs = np.linspace(-1.0, 1.0, 64)[None, :]
        curve = 0.78 + 0.24 * (1.0 - xs * xs)  # curved spine highlight
        weave = (rng.normal(0, 4.5, (H, 64)) + np.sin(np.arange(H)[:, None] * 0.8) * 2.0)
        for c in range(3):
            arr[:, :, c] = np.clip(arr[:, :, c] * curve + weave, 0, 255)
        strip = Image.fromarray(arr.astype(np.uint8))
        d = ImageDraw.Draw(strip)

        # Raised hub bands (classical leather/cloth binding ribs!)
        bands = [88, 112, 260, 740, 888, 912]
        for by in bands:
            d.rectangle((0, by - 5, 63, by + 5), fill=tuple(max(0, c - 18) for c in bg))
            d.line((4, by - 2, 59, by - 2), fill=foil, width=2)
            d.line((4, by + 3, 59, by + 3), fill=tuple(max(0, c - 32) for c in bg), width=1)

        # Spine title plate panel on odd books
        if i % 2 == 0:
            plate_col = tuple(max(0, c - 26) for c in bg)
            d.rectangle((7, 135, 56, 240), fill=plate_col, outline=foil, width=1)

        # Vertical rotated embossed gold title along spine center
        txt_img = Image.new("RGBA", (420, 48), (0, 0, 0, 0))
        td = ImageDraw.Draw(txt_img)
        tb = td.textbbox((0, 0), title, font=f_title)
        tw, th = tb[2] - tb[0], tb[3] - tb[1]
        td.text(((420 - tw) // 2, (48 - th) // 2), title, font=f_title, fill=(*foil, 230))
        rot = txt_img.rotate(-90, expand=True)
        strip.paste(rot, ((64 - rot.width) // 2, 290), rot)

        # Volume Roman numeral near bottom
        nb = d.textbbox((0, 0), num, font=f_num)
        nw = nb[2] - nb[0]
        d.text(((64 - nw) // 2, 795), num, font=f_num, fill=foil)

        # Small classical ornament diamond
        d.polygon([(32, 180), (38, 188), (32, 196), (26, 188)], outline=foil)

        img.paste(strip, (x0, 0))

    p = OUT / "shelf_books_atlas.png"
    img.save(p)
    print(f"[TEX] Saved {p.name} ({p.stat().st_size/1024:.1f} KB)")


def make_woven_rug():
    W, H = 1024, 1024
    rng = np.random.default_rng(108)
    # Warm oatmeal-ivory & muted terracotta-ochre antique Persian/Nordic flatweave rug
    base = np.zeros((H, W, 3), dtype=np.float32)
    base[:, :] = [166.0, 144.0, 118.0]  # warm cream wool ground

    yy, xx = np.mgrid[0:H, 0:W]
    # Woven warp & weft texture
    weave = np.sin(xx * 1.45) * 7.0 + np.sin(yy * 0.95) * 6.0 + rng.normal(0, 5.5, (H, W))
    for c in range(3):
        base[:, :, c] += weave

    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)

    # Outer terracotta border + Prussian indigo hairline + ochre geometric diamond lattice
    d.rectangle((28, 28, W - 29, H - 29), outline=(128, 56, 38), width=26)
    d.rectangle((66, 66, W - 67, H - 67), outline=(44, 58, 76), width=8)
    d.rectangle((86, 86, W - 87, H - 87), outline=(176, 134, 78), width=4)

    # Subtle interior geometric diamond motifs
    step = 112
    for cy in range(160, H - 140, step):
        for cx in range(160, W - 140, step):
            d.polygon([(cx, cy - 34), (cx + 34, cy), (cx, cy + 34), (cx - 34, cy)], outline=(122, 62, 42), width=3)
            d.polygon([(cx, cy - 14), (cx + 14, cy), (cx, cy + 14), (cx - 14, cy)], fill=(154, 114, 72))

    # Re-apply subtle fabric micro-grain over drawn lines so it looks woven, not printed!
    arr = np.array(img, dtype=np.float32)
    arr += weave[:, :, None] * 0.55
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    p = OUT / "woven_rug.png"
    img.save(p)
    print(f"[TEX] Saved {p.name} ({p.stat().st_size/1024:.1f} KB)")


if __name__ == "__main__":
    make_shelf_books_atlas()
    make_woven_rug()

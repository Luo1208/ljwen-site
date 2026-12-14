"""Generate the folio, host OLED, vinyl label and desk clock textures."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent / "prop_tex"
OUT.mkdir(parents=True, exist_ok=True)


def font(paths: list[str], size: int):
    for p in paths:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


F_ZH_SERIF = [r"C:\Windows\Fonts\STSONG.TTF", r"C:\Windows\Fonts\simsun.ttc", r"C:\Windows\Fonts\msyh.ttc"]
F_EN_SERIF = [r"C:\Windows\Fonts\georgia.ttf", r"C:\Windows\Fonts\times.ttf"]
F_MONO = [r"C:\Windows\Fonts\consola.ttf", r"C:\Windows\Fonts\cour.ttf"]


def add_paper_grain(img: Image.Image, strength=6.0, seed=11):
    rng = np.random.default_rng(seed)
    arr = np.array(img, dtype=np.float32) + rng.normal(0, strength, (img.height, img.width, 1))
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def make_correspondence_folio():
    W, H = 768, 1024
    # Warm textured cream paper (never clips white under lamp -> crystal clear through transparent spectacles!)
    img = Image.new("RGB", (W, H), (212, 200, 178))
    img = add_paper_grain(img, 5.0, 33)
    d = ImageDraw.Draw(img)
    ink = (26, 22, 18)
    muted = (84, 74, 62)
    rust = (138, 42, 24)
    gold = (136, 100, 50)

    d.rectangle((46, 46, W - 46, H - 46), outline=gold, width=2)
    d.rectangle((56, 56, W - 56, H - 56), outline=(176, 164, 144), width=1)

    d.text((88, 92), "CABINET OF REVERIE", fill=rust, font=font(F_EN_SERIF, 29))
    d.text((88, 134), "空想阁 · 书斋往来函件  |  LJWEN.COM", fill=muted, font=font(F_ZH_SERIF, 20))
    d.line((88, 174, W - 88, 174), fill=ink, width=2)

    for y in range(230, 660, 38):
        d.line((88, y, W - 88, y), fill=(182, 170, 150), width=1)

    notes = [
        "Dear Visitor,",
        "",
        "Welcome to this quiet rainy-night study.",
        "Take off your coat, press the warm brass",
        "power button, or flip through the books.",
        "",
        "Correspondence:  me@ljwen.com",
        "Archive Mirror:  github.com/Luo1208",
    ]
    for i, ln in enumerate(notes):
        d.text((92, 202 + i * 38), ln, fill=ink if i < 6 else rust, font=font(F_EN_SERIF, 22))

    # Reply card box at bottom
    d.rectangle((88, 700, W - 88, 920), outline=rust, width=2)
    d.line((384, 720, 384, 900), fill=(166, 154, 134), width=1)
    d.text((112, 728), "REPLY CARD", fill=rust, font=font(F_MONO, 20))
    d.text((112, 766), "回执明信片", fill=ink, font=font(F_ZH_SERIF, 24))
    d.text((112, 816), "ME@LJWEN.COM", fill=muted, font=font(F_MONO, 16))
    d.rectangle((585, 722, 655, 804), outline=gold, width=2)
    d.text((596, 752), "POST", fill=gold, font=font(F_MONO, 16))
    for y in [835, 868, 900]:
        d.line((410, y, 655, y), fill=(168, 156, 136), width=1)

    p = OUT / "correspondence_folio.png"
    img.save(p)
    print(f"[TEX] {p.name}")


def make_host_oled():
    W, H = 512, 192
    img = Image.new("RGB", (W, H), (8, 10, 14))
    d = ImageDraw.Draw(img)
    d.rectangle((8, 8, W - 9, H - 9), outline=(145, 108, 52), width=2)
    d.text((28, 26), "LJWEN-MINI  ·  HK-CN2", fill=(238, 188, 102), font=font(F_MONO, 24))
    d.text((28, 72), "PWR: STANDBY  |  2500K", fill=(166, 176, 190), font=font(F_MONO, 20))
    d.ellipse((28, 126, 48, 146), fill=(242, 162, 62))
    d.text((62, 124), "PRESS POWER KEY TO BOOT", fill=(236, 194, 122), font=font(F_MONO, 20))
    p = OUT / "host_oled_standby.png"
    img.save(p)
    print(f"[TEX] {p.name}")


def make_vinyl_label():
    W, H = 512, 512
    img = Image.new("RGB", (W, H), (138, 48, 30))
    d = ImageDraw.Draw(img)
    d.ellipse((18, 18, W - 19, H - 19), outline=(228, 186, 110), width=6)
    d.ellipse((42, 42, W - 43, H - 43), outline=(228, 186, 110), width=2)
    d.text((135, 110), "CABINET OF REVERIE", fill=(236, 214, 176), font=font(F_EN_SERIF, 24))
    d.text((178, 152), "NOCTURNE OP. I", fill=(228, 188, 114), font=font(F_MONO, 19))
    d.text((168, 336), "SIDE A · 33 1/3 RPM", fill=(236, 214, 176), font=font(F_MONO, 17))
    d.text((196, 372), "LJWEN · MMXXVI", fill=(224, 182, 108), font=font(F_EN_SERIF, 18))
    d.ellipse((238, 238, 274, 274), fill=(20, 18, 16))
    p = OUT / "vinyl_label.png"
    img.save(p)
    print(f"[TEX] {p.name}")


def make_clock_face():
    W, H = 512, 256
    img = Image.new("RGB", (W, H), (10, 11, 14))
    d = ImageDraw.Draw(img)
    d.rectangle((10, 10, W - 11, H - 11), outline=(140, 106, 54), width=3)
    d.text((64, 52), "22:08", fill=(246, 182, 92), font=font(F_MONO, 128))
    d.text((138, 202), "DEC 09 · RAIN NIGHT", fill=(164, 142, 110), font=font(F_MONO, 20))
    p = OUT / "desk_clock_face.png"
    img.save(p)
    print(f"[TEX] {p.name}")


if __name__ == "__main__":
    make_correspondence_folio()
    make_host_oled()
    make_vinyl_label()
    make_clock_face()

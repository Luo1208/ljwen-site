"""Generate crisp, 1:1 photo-accurate Upper + Midsole PBR textures for the three
sculpted Adidas Adizero running shoes (`Adios 9`, `Adios Pro 4 Hakone`, `Takumi Sen 11`).

Uses TRUE METRIC vertical UV coordinates (`v = (z - z_seam) / 0.064` for Upper,
`v = (z - z_bot) / 0.044` for Midsole) so Adidas Three Stripes remain razor-straight
and parallel across the entire sculpted upper & midsole without any perspective bending!
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT_DIR = Path(__file__).resolve().parent / "prop_tex_v2"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def add_mesh_weave(img: Image.Image, amp: float = 4.2, step: int = 3) -> Image.Image:
    arr = np.asarray(img, dtype=np.float32)
    h, w, _ = arr.shape
    yy, xx = np.mgrid[0:h, 0:w]
    weave = (((xx // step) + (yy // step)) % 2) * 2.0 - 1.0
    fine = np.sin(xx * 1.4) * np.sin(yy * 1.4) * 0.5
    rng = np.random.default_rng(42)
    grain = rng.normal(0.0, 1.3, size=(h, w))
    delta = (weave * amp * 0.55 + fine * amp * 0.45 + grain)[:, :, None]
    return Image.fromarray(np.clip(arr + delta, 0, 255).astype(np.uint8), mode="RGB")


def add_foam_grain(img: Image.Image, amp: float = 2.6) -> Image.Image:
    arr = np.asarray(img, dtype=np.float32)
    h, w, _ = arr.shape
    rng = np.random.default_rng(108)
    n = rng.normal(0.0, amp, size=(h // 2, w // 2, 1))
    n = np.repeat(np.repeat(n, 2, axis=0), 2, axis=1)
    yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    # Subtle sculpted Lightstrike Pro midsole longitudinal facet highlight/shadow
    ridge = np.exp(-((yy - 0.50) / 0.07) ** 2) * 6.5 - np.exp(-((yy - 0.60) / 0.06) ** 2) * 6.0
    return Image.fromarray(np.clip(arr + n + ridge, 0, 255).astype(np.uint8), mode="RGB")


def load_font(size: int, bold: bool = False):
    candidates = [
        r"C:\Windows\Fonts\msyhbd.ttc" if bold else r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
    ]
    for p in candidates:
        if Path(p).exists():
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def build_shoe_pair_textures(
    key: str,
    upper_bg,
    upper_stripe,
    midsole_bg,
    midsole_stripe,
    heel_accent=None,
    hakone_heel=False,
    text_color=(92, 92, 96),
):
    W, H = 1024, 512

    # --- 1. UPPER TEXTURE ---
    # UV mapping: u in [0=heel .. 1=toe], v in [0=midsole seam .. 1=64mm above seam]
    # PIL y = (1 - v) * H, so y = H is midsole seam (v=0), y = 0.25*H is ~48mm (throat crest)!
    u_img = Image.new("RGB", (W, H), upper_bg)
    ud = ImageDraw.Draw(u_img)

    # Subtle protective toe-cap mesh overlay
    toe_tint = tuple(max(0, min(255, int(c * 0.94))) for c in upper_bg)
    ud.polygon([(int(W * 0.82), H), (W, H), (W, int(H * 0.64)), (int(W * 0.86), int(H * 0.78))], fill=toe_tint)

    # Three iconic wide straight parallel Adizero speed stripes:
    # At midsole seam (y=H, v=0): start at u = 0.27, 0.43, 0.59 (width = 0.092*W)
    # Sweep forward-upward toward forefoot eyestay (y=0.38*H, v=0.62): shift right by +0.175*W!
    # Keep tops cleanly below v=0.62 (~40mm) so stripes NEVER spill onto the laces or collar rim!
    stripe_w = int(W * 0.088)
    xs_seam = [int(W * 0.27), int(W * 0.43), int(W * 0.59)]
    y_top_stripe = int(H * 0.42)
    tilt_upper = int(W * 0.175)
    for xb in xs_seam:
        poly = [
            (xb + tilt_upper, y_top_stripe),
            (xb + tilt_upper + stripe_w, y_top_stripe),
            (xb + stripe_w, H + 8),
            (xb, H + 8),
        ]
        ud.polygon(poly, fill=upper_stripe)

    # Heel counter graphics
    if hakone_heel:
        # Pro 4 Hakone Ekiden diagonal navy/red/white heel band!
        ud.polygon(
            [(int(W * 0.02), H), (int(W * 0.21), H), (int(W * 0.12), int(H * 0.26)), (0, int(H * 0.30))],
            fill=(10, 38, 84),
        )
        ud.line([(int(W * 0.18), H - 6), (int(W * 0.09), int(H * 0.28))], fill=(224, 42, 38), width=9)
        ud.rectangle([int(W * 0.065), int(H * 0.46), int(W * 0.125), int(H * 0.68)], outline=(232, 238, 246), width=4)
        f_hk = load_font(30, bold=True)
        ud.text((int(W * 0.072), int(H * 0.50)), "箱", fill=(232, 238, 246), font=f_hk)
    elif heel_accent is not None:
        # Adios 9 solar-red top Achilles tab / Sen 11 subtle grey heel cap
        ud.polygon(
            [(0, int(H * 0.20)), (int(W * 0.13), int(H * 0.22)), (int(W * 0.09), int(H * 0.46)), (0, int(H * 0.44))],
            fill=heel_accent,
        )

    u_img = add_mesh_weave(u_img, amp=4.0, step=3)
    u_path = OUT_DIR / f"shoe_v9_{key}_upper.png"
    u_img.save(u_path)

    # --- 2. MIDSOLE TEXTURE ---
    # UV mapping: u in [0=heel .. 1=toe], v in [0=bottom .. 1=top seam]
    # PIL y=0 is TOP seam (must align with xs_seam!), y=H is outsole bottom!
    m_img = Image.new("RGB", (W, H), midsole_bg)
    md = ImageDraw.Draw(m_img)

    # Exact continuation of the 3 diagonal stripes down the upper ~34% of the foam midsole!
    mid_tilt = -int(W * 0.060)
    y_bot_stripe = int(H * 0.36)
    for xb in xs_seam:
        poly = [
            (xb, -4),
            (xb + stripe_w, -4),
            (xb + stripe_w + mid_tilt, y_bot_stripe),
            (xb + mid_tilt, y_bot_stripe),
        ]
        md.polygon(poly, fill=midsole_stripe)

    bevel_col = tuple(max(0, int(c * 0.91)) for c in midsole_bg)
    md.line([(0, int(H * 0.56)), (W, int(H * 0.48))], fill=bevel_col, width=5)
    f_ls = load_font(24, bold=True)
    md.text((int(W * 0.53), int(H * 0.65)), "LIGHTSTRIKE PRO", fill=text_color, font=f_ls)

    m_img = add_foam_grain(m_img, amp=2.4)
    m_path = OUT_DIR / f"shoe_v9_{key}_midsole.png"
    m_img.save(m_path)
    print(f"[SHOE-TEX] Saved {u_path.name} & {m_path.name}")


# 1. Adizero Adios 9
build_shoe_pair_textures(
    "adios9",
    upper_bg=(230, 232, 236),
    upper_stripe=(22, 23, 27),
    midsole_bg=(236, 230, 214),
    midsole_stripe=(22, 23, 27),
    heel_accent=(238, 44, 82),
    text_color=(72, 70, 66),
)

# 2. Adizero Adios Pro 4 Hakone (deep authentic Hakone cobalt-lake blue!)
build_shoe_pair_textures(
    "pro4",
    upper_bg=(10, 74, 142),
    upper_stripe=(188, 194, 202),
    midsole_bg=(10, 70, 136),
    midsole_stripe=(230, 52, 46),
    hakone_heel=True,
    text_color=(92, 146, 198),
)

# 3. Adizero Takumi Sen 11
build_shoe_pair_textures(
    "sen11",
    upper_bg=(226, 230, 234),
    upper_stripe=(62, 66, 72),
    midsole_bg=(236, 231, 214),
    midsole_stripe=(80, 200, 148),
    heel_accent=(150, 156, 164),
    text_color=(76, 76, 72),
)

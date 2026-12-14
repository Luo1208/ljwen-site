"""Generate tailored depth-parallax map and living-lights mask for our 4th-floor
classical European rainy midnight street vista (`classical_rain_4f_vista.webp`).

Outputs (100% local in v2-prototype/public/textures/):
  - classical_rain_4f_depth.webp : Grayscale depth (1.0 = near foreground facades/trees, 0.45 = mid corner building/street, 0.0 = far storm sky)
  - classical_rain_4f_lights.webp: R = glowing warm windows & streetlamps, G = wet street reflection zone, B = stormy sky cloud mask
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

PUB_TEX = Path(__file__).resolve().parent.parent / "public" / "textures"
VISTA_PATH = PUB_TEX / "classical_rain_4f_vista.webp"

img = Image.open(VISTA_PATH).convert("RGB")
W, H = img.size
arr = np.asarray(img, dtype=np.float32) / 255.0
r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
u = xx / max(1, W - 1)
v = yy / max(1, H - 1)  # 0 = top, 1 = bottom

# 1. Sky mask: upper stormy Prussian blue cloud deck (low warmth, bluish, above rooflines)
# Left building roofline slopes down from v=0.14 (u=0) to v=0.31 (u=0.45)
# Center building roofline sits around v=0.36..0.44 (u=0.44..0.68)
# Right building roofline slopes up from v=0.28 (u=0.68) to v=0.16 (u=1.0)
roof_l = np.interp(u, [0.0, 0.455], [0.15, 0.32])
roof_c = np.interp(u, [0.455, 0.685], [0.37, 0.45])
roof_r = np.interp(u, [0.685, 1.0], [0.27, 0.15])
roof_v = np.where(u < 0.455, roof_l, np.where(u < 0.685, roof_c, roof_r))

# Smooth transition for sky mask
sky_mask = np.clip((roof_v - v) / 0.045 + 0.5, 0.0, 1.0)
# Refine using actual color (sky is blue-dominant and cool)
cool_bias = np.clip((b - r * 0.85) * 4.5 + 0.25, 0.0, 1.0)
sky_mask = np.clip(sky_mask * (0.45 + 0.55 * cool_bias), 0.0, 1.0)

# 2. Depth map (for true 3D window parallax!)
# Foreground left facade (u < 0.455) & right facade (u > 0.685): near (0.78..0.95)
# Center alley building & wet intersection (0.455 <= u <= 0.685): mid-far (0.32..0.52)
# Far street corner vanishing point (u~0.63, v~0.65): 0.25
# Sky: 0.03
depth = np.full((H, W), 0.42, dtype=np.float32)
# Left facade ramps closer toward left edge (u=0)
left_w = np.clip((0.465 - u) / 0.03, 0.0, 1.0)
depth = np.where(left_w > 0, depth * (1 - left_w) + (0.74 + 0.22 * (1.0 - u / 0.465)) * left_w, depth)
# Right facade ramps closer toward right edge (u=1)
right_w = np.clip((u - 0.675) / 0.03, 0.0, 1.0)
depth = np.where(right_w > 0, depth * (1 - right_w) + (0.74 + 0.22 * ((u - 0.675) / 0.325)) * right_w, depth)
# Wet foreground cobblestone street at bottom center gets slightly closer as v -> 1
street_c = (1.0 - left_w) * (1.0 - right_w) * np.clip((v - 0.68) / 0.32, 0.0, 1.0)
depth = depth + street_c * 0.24
# Far alley pocket around u=0.63, v=0.45..0.68
alley_far = np.exp(-(((u - 0.635) / 0.06) ** 2 + ((v - 0.56) / 0.14) ** 2))
depth = np.clip(depth - alley_far * 0.22, 0.05, 0.98)
# Sky is farthest
depth = depth * (1.0 - sky_mask) + 0.02 * sky_mask

depth_img = Image.fromarray(np.clip(depth * 255.0, 0, 255).astype(np.uint8), mode="L")
depth_img = depth_img.resize((512, 288), Image.Resampling.BILINEAR).filter(ImageFilter.GaussianBlur(radius=4.5))
depth_out = PUB_TEX / "classical_rain_4f_depth.webp"
depth_img.save(depth_out, "WEBP", quality=82, method=5)

# 3. Lights & Wet Street Reflection Mask
# R: Warm glowing windows & streetlamps (high red/orange luminance where r > b + 0.08)
luma = 0.299 * r + 0.587 * g + 0.114 * b
warmth = np.clip((r - b) * 2.8, 0.0, 1.0)
glow_r = np.clip((luma - 0.24) * 3.2, 0.0, 1.0) * warmth * (1.0 - sky_mask)
# Extra boost for crisp golden windows & lamp orbs
bright_lamps = np.clip((r - 0.55) * 4.5, 0.0, 1.0) * np.clip((g - 0.36) * 3.5, 0.0, 1.0)
glow_r = np.clip(glow_r + bright_lamps * 0.85, 0.0, 1.0)

# G: Wet cobblestone street & crosswalk specular sheen zone (center-bottom alley v > 0.68)
wet_street = (
    np.clip((v - 0.66) / 0.12, 0.0, 1.0)
    * np.clip((u - 0.36) / 0.10, 0.0, 1.0)
    * np.clip((0.74 - u) / 0.08, 0.0, 1.0)
)

# B: Stormy sky cloud mask
lights_rgb = np.stack([glow_r, wet_street, sky_mask], axis=-1)
lights_img = Image.fromarray(np.clip(lights_rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB")
lights_img = lights_img.resize((512, 288), Image.Resampling.BILINEAR).filter(ImageFilter.GaussianBlur(radius=1.2))
lights_out = PUB_TEX / "classical_rain_4f_lights.webp"
lights_img.save(lights_out, "WEBP", quality=82, method=5)

print(f"[VISTA-4F] Saved {depth_out.name} ({depth_out.stat().st_size/1024:.1f} KB) & {lights_out.name} ({lights_out.stat().st_size/1024:.1f} KB)")

"""Route A — Stage 1 Personalized Study V1 (Blender 5.3.1 + RTX 3060 Cycles OptiX)
Built cleanly atop the locked Pass 3.1 visual baseline (NEVER modifies `baselines/pass3_1/` or `ljwen-site/`).

Integrates all Ticket 07 Q1–Q4 curated personalizations:
1. Left Wall "Football × Running × Tour de France" Private Glory Corner:
   - Deep walnut 3-bay ultra-clear glass shoe showcase with 3400K neutral-warm LED strips (turns OFF with main lamps)
   - 3 morphed Khronos Adidas Adizero pairs: Adios 9 (white/black/red), Pro 4 (Hakone Ekiden blue), Takumi Sen 11 (white/mint)
   - Cabinet tabletop 3-mass composition: 2022 Al Hilm + Ballon d'Or (18K gold geodesic + raw pyrite cluster) + 1:10 Yellow Jersey Cervélo aero road bike
   - Wood floor beside cabinet: 2026 World Cup Final Trionda Final
   - Left wall walnut picture ledge: 3 asymmetric vertical darkroom hero prints (Osako, Messi Bernabéu, Vingegaard × Pogačar) + Bernabéu ticket stub + draped half-marathon finisher medal
2. Left Window Wall Spotlight (red-box placement, symmetrical to right poster):
   - Slender 2:3 ultra-thin walnut frame with user's half-marathon PB (`01:21:19 · 3'48"/KM · BIB A1832`), noir visor shadow & softened bib banner
3. Desk & Right Study Personalization:
   - Desk chair upgraded to mid-century walnut & espresso leather armchair (`modern_arm_chair_01`)
   - Far-left desk corner: 80s Realistic TRC-214 matte-black walkie-talkie (`CH 04 · LJWEN`) replacing vintage camera
   - Desk drink upgraded to Argentina stoneware Mate gourd with vintage hand-drawn chibi Messi #10 & ★★★ + silver Virola + stainless Bombilla
   - Monitor sticky note upgraded (`TONIGHT / · 10km easy ✓ / · check hkcloud / · listen to rain`)
   - Right window wall poster upgraded to Prussian Midnight Blue Risograph + real metallic gold foil (`REVERIE / 空想阁 / 织梦者的墓场 / 前方没有高能，一切都如约而至`)
   - Right bookcase bays: Demogorgon dark-bronze/obsidian statue (top) + Sky: Children of the Light bone-china Candle Kid (mid, 2200K candle stays LIT in Lamps-OFF!)
   - Right side table shifted -9cm clear of bookcase (zero clipping!) + Huashan sunrise back-view photo in walnut standing frame
   - Curled-up sleeping cream-orange & white cat raycast-seated flush onto the cognac leather Eames lounge chair!
"""
import math
import random
import sys
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Euler

BLENDER_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BLENDER_DIR))
import hero_desk_props as HDP
import personal_props_v2 as P2

ROOT = BLENDER_DIR.parent
RAW_TEX = ROOT / "raw-assets" / "tex"
RAW_MDL = ROOT / "raw-assets" / "models"
PUB_TEX = ROOT / "public" / "textures"
PROP_TEX = BLENDER_DIR / "prop_tex"
PROP_TEX_V2 = BLENDER_DIR / "prop_tex_v2"
OUT_DIR = BLENDER_DIR / "lookdev_v2"
OUT_DIR.mkdir(parents=True, exist_ok=True)

# ==================== 1. CYCLES OPTIX + AGX + SUBTLE CINEMA HALATION ====================

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"

prefs = bpy.context.preferences.addons["cycles"].preferences
try:
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "OPTIX"
    scene.cycles.device = "GPU"
    print("[STAGE1-V2] RTX 3060 OPTIX GPU active!", flush=True)
except Exception as e:
    print("[STAGE1-V2] Fallback:", e, flush=True)
    scene.cycles.device = "CPU"

scene.cycles.use_denoising = True
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.cycles.max_bounces = 8
scene.cycles.diffuse_bounces = 6
scene.cycles.glossy_bounces = 4
scene.cycles.transmission_bounces = 6
scene.cycles.transparent_max_bounces = 10
scene.cycles.sample_clamp_indirect = 6.0

scene.view_settings.view_transform = "AgX"
try:
    scene.view_settings.look = "AgX - Punchy"
except Exception:
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
scene.view_settings.exposure = 0.10

try:
    scene.use_nodes = True
    cnt = scene.node_tree
    cnt.nodes.clear()
    c_rl = cnt.nodes.new("CompositorNodeRLayers")
    c_gl = cnt.nodes.new("CompositorNodeGlare")
    c_gl.glare_type = "FOG_GLOW"
    c_gl.quality = "HIGH"
    c_gl.threshold = 1.45
    c_gl.mix = -0.78
    c_gl.size = 7
    c_out = cnt.nodes.new("CompositorNodeComposite")
    cnt.links.new(c_rl.outputs["Image"], c_gl.inputs["Image"])
    cnt.links.new(c_gl.outputs["Image"], c_out.inputs["Image"])
except Exception as e:
    print("[STAGE1-V2] Compositor optional skip:", e, flush=True)

world = bpy.data.worlds.new("CinemaNightWorld")
scene.world = world
world.use_nodes = True
wn = world.node_tree.nodes
wn.clear()
w_bg = wn.new("ShaderNodeBackground")
w_bg.inputs["Color"].default_value = (0.045, 0.068, 0.105, 1.0)
w_bg.inputs["Strength"].default_value = 0.14
w_out = wn.new("ShaderNodeOutputWorld")
world.node_tree.links.new(w_bg.outputs["Background"], w_out.inputs["Surface"])

# ==================== 2. MATERIALS ====================


def load_img(path: Path, colorspace="sRGB"):
    img = bpy.data.images.load(str(path), check_existing=True)
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    return img


def make_mat(
    name: str,
    base_color=(0.5, 0.5, 0.5, 1.0),
    tex_prefix: str | None = None,
    roughness=0.65,
    metallic=0.0,
    spec_ior=0.5,
    coat=0.0,
    coat_rough=0.32,
    sheen=0.0,
    sheen_tint=(1.0, 0.90, 0.74, 1.0),
    normal_strength=0.30,
    albedo_mix=1.0,
    emission=None,
    emission_strength=0.0,
    uv_scale=(1.0, 1.0),
    proc_micro_noise=0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec_ior
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if "Sheen Weight" in bsdf.inputs and sheen > 0:
        bsdf.inputs["Sheen Weight"].default_value = sheen
        if "Sheen Roughness" in bsdf.inputs:
            bsdf.inputs["Sheen Roughness"].default_value = 0.74
        if "Sheen Tint" in bsdf.inputs:
            bsdf.inputs["Sheen Tint"].default_value = sheen_tint
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if proc_micro_noise > 0.0:
        tc = nt.nodes.new("ShaderNodeTexCoord")
        n1 = nt.nodes.new("ShaderNodeTexNoise")
        n1.inputs["Scale"].default_value = 34.0
        n1.inputs["Detail"].default_value = 6.0
        n1.inputs["Roughness"].default_value = 0.65
        nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
        n2 = nt.nodes.new("ShaderNodeTexNoise")
        n2.inputs["Scale"].default_value = 3.6
        n2.inputs["Detail"].default_value = 3.0
        nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.25
        mr.inputs["From Max"].default_value = 0.75
        mr.inputs["To Min"].default_value = 0.92
        mr.inputs["To Max"].default_value = 1.05
        nt.links.new(n2.outputs["Fac"], mr.inputs["Value"])
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs[6].default_value = base_color
        nt.links.new(mr.outputs["Result"], mix.inputs[7])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = proc_micro_noise
        bump.inputs["Distance"].default_value = 0.002
        nt.links.new(n1.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        return mat

    if tex_prefix:
        tdir = RAW_TEX / tex_prefix
        albedo_p = next(tdir.glob("albedo.*"), None)
        arm_p = next(tdir.glob("arm.*"), None)
        norm_p = next(tdir.glob("normal.*"), None)
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
        nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
        if albedo_p and albedo_mix > 0.0:
            tex_c = nt.nodes.new("ShaderNodeTexImage")
            tex_c.image = load_img(albedo_p, "sRGB")
            nt.links.new(mp.outputs["Vector"], tex_c.inputs["Vector"])
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = albedo_mix
            mix.inputs[6].default_value = base_color
            nt.links.new(tex_c.outputs["Color"], mix.inputs[7])
            nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
        if arm_p:
            ta = nt.nodes.new("ShaderNodeTexImage")
            ta.image = load_img(arm_p, "Non-Color")
            nt.links.new(mp.outputs["Vector"], ta.inputs["Vector"])
            sep = nt.nodes.new("ShaderNodeSeparateColor")
            nt.links.new(ta.outputs["Color"], sep.inputs["Color"])
            mr_r = nt.nodes.new("ShaderNodeMapRange")
            mr_r.inputs["From Min"].default_value = 0.0
            mr_r.inputs["From Max"].default_value = 1.0
            mr_r.inputs["To Min"].default_value = max(0.15, roughness - 0.12)
            mr_r.inputs["To Max"].default_value = min(0.98, roughness + 0.14)
            nt.links.new(sep.outputs["Green"], mr_r.inputs["Value"])
            nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])
        if norm_p and normal_strength > 0.0:
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = load_img(norm_p, "Non-Color")
            nt.links.new(mp.outputs["Vector"], tn.inputs["Vector"])
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = normal_strength
            nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_img_mat(name: str, img_path: Path, roughness=0.84, emission_str=0.0, normal_prefix=None, normal_str=0.18, coat=0.0, coat_rough=0.28, spec_ior=0.35, bump_img: Path | None = None, bump_str=0.25):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec_ior
    if "Coat Weight" in bsdf.inputs and coat > 0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(img_path, "sRGB")
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if emission_str > 0 and "Emission Color" in bsdf.inputs:
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emission_str
    if bump_img is not None:
        tb = nt.nodes.new("ShaderNodeTexImage")
        tb.image = load_img(bump_img, "Non-Color")
        bm_n = nt.nodes.new("ShaderNodeBump")
        bm_n.inputs["Strength"].default_value = bump_str
        bm_n.inputs["Distance"].default_value = 0.0025
        nt.links.new(tb.outputs["Color"], bm_n.inputs["Height"])
        nt.links.new(bm_n.outputs["Normal"], bsdf.inputs["Normal"])
    elif normal_prefix:
        np_f = next((RAW_TEX / normal_prefix).glob("normal.*"), None)
        if np_f:
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = load_img(np_f, "Non-Color")
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = normal_str
            nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_foil_poster_mat(name: str, albedo_path: Path, foil_path: Path):
    """Risograph Prussian blue poster with physical metallic gold-foil mask (zero emission — catches real warm & cold moonlight!)."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Specular IOR Level"].default_value = 0.30
    ta = nt.nodes.new("ShaderNodeTexImage")
    ta.image = load_img(albedo_path, "sRGB")
    nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])

    tf = nt.nodes.new("ShaderNodeTexImage")
    tf.image = load_img(foil_path, "Non-Color")
    # Foil mask -> Metallic (0 -> 0.96) & crisper specular Roughness (0.90 paper -> 0.14 gold foil for cool moonlight gleam!)
    mr_m = nt.nodes.new("ShaderNodeMapRange")
    mr_m.inputs["To Min"].default_value = 0.0
    mr_m.inputs["To Max"].default_value = 0.96
    nt.links.new(tf.outputs["Color"], mr_m.inputs["Value"])
    nt.links.new(mr_m.outputs["Result"], bsdf.inputs["Metallic"])

    mr_r = nt.nodes.new("ShaderNodeMapRange")
    mr_r.inputs["To Min"].default_value = 0.90
    mr_r.inputs["To Max"].default_value = 0.21
    nt.links.new(tf.outputs["Color"], mr_r.inputs["Value"])
    nt.links.new(mr_r.outputs["Result"], bsdf.inputs["Roughness"])
    # Subtle micro embossed foil bump so gold lines catch angled cold moonlight physically (0 emission!)
    fb = nt.nodes.new("ShaderNodeBump")
    fb.inputs["Strength"].default_value = 0.28
    fb.inputs["Distance"].default_value = 0.0014
    nt.links.new(tf.outputs["Color"], fb.inputs["Height"])
    nt.links.new(fb.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_nixie_digit_mat(name: str, img_path: Path, strength=14.0):
    """RGBA transparent-emissive IN-14 Nixie tube glowing filament material (zero opaque card inside glass!)."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = load_img(img_path, "sRGB")
    nt.links.new(tex.outputs["Alpha"], mix.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
    nt.links.new(tex.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_voile_sheer_mat(name: str):
    """Whisper-thin softly rumpled translucent ivory voile sheer curtain catching cool rainy moonlight."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    mix.inputs["Fac"].default_value = 0.24
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    transp.inputs["Color"].default_value = (0.95, 0.93, 0.88, 1.0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.86, 0.82, 0.74, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.94
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.45
    nt.links.new(transp.outputs["BSDF"], mix.inputs[1])
    nt.links.new(bsdf.outputs["BSDF"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_clear_glass_mat(name: str, fresnel_blend=0.07):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix_sh = nt.nodes.new("ShaderNodeMixShader")
    mix_gl = nt.nodes.new("ShaderNodeMixShader")
    transp = nt.nodes.new("ShaderNodeBsdfTransparent")
    transp.inputs["Color"].default_value = (0.985, 0.99, 0.995, 1.0)
    gloss = nt.nodes.new("ShaderNodeBsdfGlossy")
    gloss.inputs["Color"].default_value = (1.0, 0.97, 0.92, 1.0)
    gloss.inputs["Roughness"].default_value = 0.025
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = fresnel_blend
    nt.links.new(lw.outputs["Fresnel"], mix_gl.inputs["Fac"])
    nt.links.new(transp.outputs["BSDF"], mix_gl.inputs[1])
    nt.links.new(gloss.outputs["BSDF"], mix_gl.inputs[2])
    nt.links.new(lp.outputs["Is Shadow Ray"], mix_sh.inputs["Fac"])
    nt.links.new(mix_gl.outputs["Shader"], mix_sh.inputs[1])
    nt.links.new(transp.outputs["BSDF"], mix_sh.inputs[2])
    nt.links.new(mix_sh.outputs["Shader"], out.inputs["Surface"])
    return mat


def make_orange_white_cat_fur_mat():
    """Velvety bicolor cream-ginger & milk-white sleeping cat coat shader with subtle ginger tabby marbling & soft fur sheen!"""
    mat = bpy.data.materials.new("Mat_CatOrangeWhiteFur")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.88
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.16
        if "Sheen Roughness" in bsdf.inputs:
            bsdf.inputs["Sheen Roughness"].default_value = 0.55
        if "Sheen Tint" in bsdf.inputs:
            bsdf.inputs["Sheen Tint"].default_value = (0.98, 0.68, 0.36, 1.0)

    tc = nt.nodes.new("ShaderNodeTexCoord")
    # Large organic ginger-saddle vs cream-white patches (based on Object coords + low-freq Noise!)
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    n_patch = nt.nodes.new("ShaderNodeTexNoise")
    n_patch.inputs["Scale"].default_value = 6.5
    n_patch.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], n_patch.inputs["Vector"])

    # Combine Z height (ginger mostly on top back/head, creamy white along lower belly/flank!) + noise patches
    add_h = nt.nodes.new("ShaderNodeMath")
    add_h.operation = "ADD"
    mul_z = nt.nodes.new("ShaderNodeMath")
    mul_z.operation = "MULTIPLY"
    mul_z.inputs[1].default_value = 5.0
    nt.links.new(sep.outputs["Z"], mul_z.inputs[0])
    nt.links.new(mul_z.outputs["Value"], add_h.inputs[0])
    nt.links.new(n_patch.outputs["Fac"], add_h.inputs[1])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.28
    ramp.color_ramp.elements[0].color = (0.92, 0.87, 0.80, 1.0)  # Creamy warm milk-white belly/flank trim
    e1 = ramp.color_ramp.elements.new(0.46)
    e1.color = (0.88, 0.54, 0.22, 1.0)                           # Warm bright cream-ginger orange saddle!
    ramp.color_ramp.elements[1].position = 0.76
    ramp.color_ramp.elements[1].color = (0.66, 0.32, 0.10, 1.0)  # Rich orange tabby tiger stripes!
    nt.links.new(add_h.outputs["Value"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    # Fine soft directional fur bump
    n_fur = nt.nodes.new("ShaderNodeTexNoise")
    n_fur.inputs["Scale"].default_value = 140.0
    n_fur.inputs["Detail"].default_value = 8.0
    nt.links.new(tc.outputs["Object"], n_fur.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.14
    bump.inputs["Distance"].default_value = 0.0025
    nt.links.new(n_fur.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_bike_yellow_carbon_mat():
    """Tour de France Yellow-to-Matte-UD-Carbon gradient across the Cervélo main aero tubes!"""
    mat = bpy.data.materials.new("Mat_CerveloYellowCarbon")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.30
    bsdf.inputs["Metallic"].default_value = 0.10
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.45
        bsdf.inputs["Coat Roughness"].default_value = 0.16

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.045, 0.046, 0.052, 1.0)  # Matte UD carbon black rear
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.86, 0.66, 0.04, 1.0)     # Iconic Maillot Jaune / Cervélo racing yellow front!
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = -0.025
    mr.inputs["From Max"].default_value = 0.040
    nt.links.new(sep.outputs["X"], mr.inputs["Value"])
    nt.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


# --- Core Pass 3.1 Room & Hardware Materials (Locked Golden Baseline) ---
MAT_PLASTER = make_mat("Mat_WarmOchrePlaster", base_color=(0.58, 0.46, 0.34, 1.0), roughness=0.90, spec_ior=0.22, proc_micro_noise=0.070)
MAT_CEILING = make_mat("Mat_Ceiling", base_color=(0.64, 0.56, 0.46, 1.0), roughness=0.94, spec_ior=0.2)
MAT_FLOOR = make_mat("Mat_OakFloor", base_color=(0.56, 0.39, 0.23, 1.0), tex_prefix="oak_floor", roughness=0.58, spec_ior=0.35, coat=0.08, coat_rough=0.40, normal_strength=0.32, uv_scale=(3.2, 2.8))
MAT_DESK_OAK = make_mat("Mat_HomeHoneyOak", base_color=(0.66, 0.45, 0.27, 1.0), tex_prefix="oak_floor", roughness=0.60, spec_ior=0.30, coat=0.08, coat_rough=0.38, normal_strength=0.26, albedo_mix=0.72, uv_scale=(1.5, 0.90))
MAT_WIN_FRAME = make_mat("Mat_WarmWindowWood", base_color=(0.36, 0.23, 0.14, 1.0), tex_prefix="dark_wood", roughness=0.54, spec_ior=0.32, normal_strength=0.22, albedo_mix=0.68, uv_scale=(1.8, 1.8))
MAT_DARK_WOOD = make_mat("Mat_WarmWalnutFurniture", base_color=(0.44, 0.28, 0.17, 1.0), tex_prefix="dark_wood", roughness=0.58, spec_ior=0.32, normal_strength=0.24, uv_scale=(2.0, 2.0))
MAT_CAB_INTERIOR = make_mat("Mat_CabinetDarkTaupe", base_color=(0.14, 0.115, 0.098, 1.0), roughness=0.88, spec_ior=0.20, proc_micro_noise=0.04)
MAT_LINEN = make_mat("Mat_RawOatmealLinen", base_color=(0.68, 0.58, 0.46, 1.0), tex_prefix="rough_linen", roughness=0.92, spec_ior=0.20, sheen=0.50, sheen_tint=(1.0, 0.88, 0.68, 1.0), normal_strength=0.28, albedo_mix=0.0, uv_scale=(3.5, 4.4))
# Warm oatmeal-taupe heavy Belgian linen drapery + slightly deeper woven taupe tieback sash + inner ivory voile sheer!
MAT_CURTAIN_OATMEAL = make_mat("Mat_OatmealTaupeLinenDrape", base_color=(0.45, 0.38, 0.30, 1.0), tex_prefix="rough_linen", roughness=0.92, spec_ior=0.18, sheen=0.46, sheen_tint=(0.94, 0.86, 0.74, 1.0), normal_strength=0.48, albedo_mix=0.24, uv_scale=(4.5, 5.8))
MAT_CURTAIN_TIEBACK = make_mat("Mat_TaupeLinenTieback", base_color=(0.29, 0.23, 0.18, 1.0), tex_prefix="rough_linen", roughness=0.90, spec_ior=0.18, sheen=0.38, sheen_tint=(0.88, 0.78, 0.64, 1.0), normal_strength=0.44, albedo_mix=0.22, uv_scale=(6.0, 6.0))
MAT_CURTAIN_SHEER = make_voile_sheer_mat("Mat_IvoryVoileSheer")
MAT_FELT = make_mat("Mat_WoolFeltPad", base_color=(0.17, 0.145, 0.125, 1.0), tex_prefix="rough_linen", roughness=0.94, spec_ior=0.18, sheen=0.62, sheen_tint=(0.86, 0.78, 0.66, 1.0), normal_strength=0.35, albedo_mix=0.0, uv_scale=(5.0, 3.0))
MAT_LEATHER = make_mat("Mat_WornLeather", base_color=(0.24, 0.15, 0.10, 1.0), tex_prefix="brown_leather", roughness=0.74, spec_ior=0.32, normal_strength=0.26, uv_scale=(2.2, 1.5))
MAT_BRASS = make_mat("Mat_AgedBrass", base_color=(0.72, 0.53, 0.24, 1.0), roughness=0.30, metallic=0.88)
MAT_COPPER_SHADE = make_mat("Mat_EspressoCopperShade", base_color=(0.24, 0.068, 0.032, 1.0), roughness=0.30, metallic=0.68, coat=0.14, coat_rough=0.26)
MAT_SHADE_INNER = make_mat("Mat_ShadeInnerGlow", base_color=(0.98, 0.88, 0.70, 1.0), roughness=0.65, emission=(1.0, 0.72, 0.36), emission_strength=2.2)
def make_floor_lamp_shade_mat():
    """Woven warm-linen drum floor lamp shade with authentic vertical translucent bulb-core warm amber gradient
    (brighter amber glow around inner bulb height, softly dimming toward top & bottom brass rims).
    Keeps `Emission Strength` UNLINKED so Lamps-OFF cleanly zeroes it to 0.0!"""
    mat = bpy.data.materials.new("Mat_FloorLampShade")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (0.76, 0.66, 0.52, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.92
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.42
    bsdf.inputs["Emission Strength"].default_value = 1.05

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs["Vector"])

    # Shade local Z spans [-0.165, +0.165]; bulb core sits slightly below center (`z ≈ -0.02`)!
    mr_z = nt.nodes.new("ShaderNodeMapRange")
    mr_z.inputs["From Min"].default_value = -0.165
    mr_z.inputs["From Max"].default_value = 0.165
    mr_z.clamp = True
    nt.links.new(sep.outputs["Z"], mr_z.inputs["Value"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "B_SPLINE"
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.34, 0.20, 0.08, 1.0)    # Darker warm-linen lower edge shadow
    e1 = ramp.color_ramp.elements.new(0.42)
    e1.color = (1.00, 0.64, 0.25, 1.0)                             # Warm glowing translucent amber bulb core!
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.28, 0.17, 0.07, 1.0)    # Softly shaded upper brass-rim edge
    nt.links.new(mr_z.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Emission Color"])

    # Fine linen fabric weave micro-bump
    n_wv = nt.nodes.new("ShaderNodeTexNoise")
    n_wv.inputs["Scale"].default_value = 180.0
    n_wv.inputs["Detail"].default_value = 6.0
    nt.links.new(tc.outputs["Object"], n_wv.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.0015
    nt.links.new(n_wv.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_yerba_mate_leaves_mat():
    """Coarse authentic dried Argentine Yerba Mate leaf-flakes & pale stems ('palos') shader
    (replaces smooth matcha-pudding surface with crisp matte granular botanical texture!)."""
    mat = bpy.data.materials.new("Mat_YerbaMateLeaves")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.95
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14

    tc = nt.nodes.new("ShaderNodeTexCoord")
    # Multi-scale cellular Voronoi leaf flakes + fine dry herb dust noise
    vor1 = nt.nodes.new("ShaderNodeTexVoronoi")
    vor1.inputs["Scale"].default_value = 155.0
    nt.links.new(tc.outputs["Object"], vor1.inputs["Vector"])

    vor2 = nt.nodes.new("ShaderNodeTexVoronoi")
    vor2.inputs["Scale"].default_value = 340.0
    nt.links.new(tc.outputs["Object"], vor2.inputs["Vector"])

    n_leaf = nt.nodes.new("ShaderNodeTexNoise")
    n_leaf.inputs["Scale"].default_value = 95.0
    n_leaf.inputs["Detail"].default_value = 12.0
    n_leaf.inputs["Roughness"].default_value = 0.80
    nt.links.new(tc.outputs["Object"], n_leaf.inputs["Vector"])

    # Combine Voronoi cell brightness + noise -> mottled dark olive leaves, wet dark crevices & sparse pale woody stems!
    mix_f = nt.nodes.new("ShaderNodeMix")
    mix_f.data_type = "FLOAT"
    mix_f.inputs["Factor"].default_value = 0.48
    nt.links.new(vor1.outputs["Distance"], mix_f.inputs["A"])
    nt.links.new(n_leaf.outputs["Fac"], mix_f.inputs["B"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.16
    ramp.color_ramp.elements[0].color = (0.032, 0.052, 0.016, 1.0)  # Deep damp brewed tea shadow crevice
    e1 = ramp.color_ramp.elements.new(0.46)
    e1.color = (0.095, 0.145, 0.042, 1.0)                           # Dried olive-green Yerba leaf flake
    e2 = ramp.color_ramp.elements.new(0.74)
    e2.color = (0.165, 0.215, 0.068, 1.0)                           # Dry lighter sage-green top leaf
    ramp.color_ramp.elements[1].position = 0.88
    ramp.color_ramp.elements[1].color = (0.34, 0.29, 0.14, 1.0)     # Authentic sparse pale straw yerba stems (palos!)
    nt.links.new(mix_f.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    # Crisp granular multi-scale bump so macro shot reads as loose shredded herb leaves!
    mix_b = nt.nodes.new("ShaderNodeMix")
    mix_b.data_type = "FLOAT"
    mix_b.inputs["Factor"].default_value = 0.45
    nt.links.new(vor1.outputs["Distance"], mix_b.inputs["A"])
    nt.links.new(vor2.outputs["Distance"], mix_b.inputs["B"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.78
    bump.inputs["Distance"].default_value = 0.0045
    nt.links.new(mix_b.outputs["Result"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


MAT_FLOOR_SHADE = make_floor_lamp_shade_mat()
MAT_CAB_LED = make_mat("Mat_CabinetLed3400K", base_color=(1.0, 0.92, 0.82, 1.0), roughness=0.4, emission=(1.0, 0.88, 0.74), emission_strength=4.8)
MAT_MON_CHASSIS = make_mat("Mat_CharcoalStudioChassis", base_color=(0.052, 0.048, 0.046, 1.0), roughness=0.40, metallic=0.55)
MAT_MOUSE_SHELL = make_mat("Mat_MouseSoftTouchCharcoal", base_color=(0.042, 0.041, 0.045, 1.0), roughness=0.58, metallic=0.04, spec_ior=0.34, proc_micro_noise=0.032)
MAT_DARK_VENT = make_mat("Mat_DarkVent", base_color=(0.025, 0.025, 0.028, 1.0), roughness=0.70, metallic=0.25)
MAT_CABLE = make_mat("Mat_BraidedCable", base_color=(0.08, 0.075, 0.072, 1.0), roughness=0.84)
MAT_EXT_STONE = make_mat("Mat_ExtWetStone", base_color=(0.10, 0.12, 0.16, 1.0), roughness=0.42, coat=0.35)
MAT_OBSIDIAN_GLASS = make_mat("Mat_ObsidianScreenOff", base_color=(0.008, 0.009, 0.013, 1.0), roughness=0.10, metallic=0.04, spec_ior=0.46, coat=0.48, coat_rough=0.05)
MAT_AMBER_LED = make_mat("Mat_AmberStandbyLED", base_color=(1.0, 0.70, 0.26, 1.0), roughness=0.2, emission=(1.0, 0.64, 0.20), emission_strength=5.2)
MAT_VINYL = make_mat("Mat_BlackVinylLP", base_color=(0.022, 0.024, 0.028, 1.0), roughness=0.18, metallic=0.10, coat=0.80, coat_rough=0.16)
MAT_LACQUER = make_mat("Mat_BlackLacquer", base_color=(0.03, 0.03, 0.035, 1.0), roughness=0.14, coat=0.90, coat_rough=0.08)
MAT_CERAMIC = make_mat("Mat_SpeckledStoneware", base_color=(0.68, 0.62, 0.54, 1.0), roughness=0.48, spec_ior=0.35, coat=0.18, coat_rough=0.32, proc_micro_noise=0.06)
MAT_CERAMIC_DARK = make_mat("Mat_EspressoFlutedStoneware", base_color=(0.095, 0.084, 0.076, 1.0), roughness=0.62, coat=0.12, proc_micro_noise=0.08)
MAT_CORK = make_mat("Mat_NaturalCork", base_color=(0.48, 0.32, 0.19, 1.0), roughness=0.90, proc_micro_noise=0.20)
MAT_PAPER = make_mat("Mat_WarmCottonPaper", base_color=(0.74, 0.68, 0.58, 1.0), roughness=0.92, spec_ior=0.20)
MAT_KRAFT = make_mat("Mat_KraftPaper", base_color=(0.56, 0.42, 0.28, 1.0), roughness=0.94, spec_ior=0.18, proc_micro_noise=0.08)
MAT_TAPE = make_mat("Mat_MaskingTape", base_color=(0.68, 0.56, 0.39, 1.0), roughness=0.88, spec_ior=0.20, proc_micro_noise=0.06)
MAT_RIBBON = make_mat("Mat_DeepNavyTerracottaRibbon", base_color=(0.28, 0.10, 0.09, 1.0), roughness=0.72, sheen=0.45)

MAT_BOOK_CLOTH_0 = make_mat("Mat_BookCloth_Indigo", base_color=(0.14, 0.21, 0.30, 1.0), tex_prefix="rough_linen", roughness=0.84, sheen=0.30, normal_strength=0.22, albedo_mix=0.0, uv_scale=(4.0, 4.0))
MAT_BOOK_CLOTH_1 = make_mat("Mat_BookCloth_Terra", base_color=(0.46, 0.17, 0.11, 1.0), tex_prefix="rough_linen", roughness=0.84, sheen=0.30, normal_strength=0.22, albedo_mix=0.0, uv_scale=(4.0, 4.0))
MAT_BOOK_CLOTH_2 = make_mat("Mat_BookCloth_Sage", base_color=(0.18, 0.26, 0.18, 1.0), tex_prefix="rough_linen", roughness=0.84, sheen=0.30, normal_strength=0.22, albedo_mix=0.0, uv_scale=(4.0, 4.0))
MAT_BOOK_CLOTH_3 = make_mat("Mat_BookCloth_Ochre", base_color=(0.60, 0.46, 0.23, 1.0), tex_prefix="rough_linen", roughness=0.82, sheen=0.28, normal_strength=0.20, albedo_mix=0.0, uv_scale=(4.0, 4.0))

# --- Personalized V2 Materials ---
MAT_CLEAR_LENS = make_clear_glass_mat("Mat_CrystalClearLens", fresnel_blend=0.09)
MAT_DISPLAY_GLASS = make_clear_glass_mat("Mat_UltraClearDisplayGlass", fresnel_blend=0.088)

# 24K Mirror-Polished Ballon d'Or Gold + Sparkling Raw Golden Pyrite + Polished Black Marble Base!
MAT_BALLON_GOLD = make_mat("Mat_BallonDor24KMirrorGold", base_color=(0.96, 0.77, 0.28, 1.0), roughness=0.085, metallic=1.0)
MAT_PYRITE_ORE = make_mat("Mat_PyriteCrystalCluster", base_color=(0.90, 0.70, 0.22, 1.0), roughness=0.14, metallic=1.0)
MAT_BALLON_MARBLE = make_mat("Mat_BallonBlackMarble", base_color=(0.018, 0.018, 0.022, 1.0), roughness=0.12, coat=0.85, coat_rough=0.08, proc_micro_noise=0.03)
MAT_BIKE_YELLOW_CARBON = make_bike_yellow_carbon_mat()
MAT_BIKE_YELLOW_SOLID = make_mat("Mat_CerveloYellow", base_color=(0.86, 0.66, 0.04, 1.0), roughness=0.28, metallic=0.10, coat=0.45, coat_rough=0.16)
MAT_BIKE_CARBON = make_mat("Mat_UDCarbon", base_color=(0.045, 0.046, 0.052, 1.0), roughness=0.36, metallic=0.18, coat=0.25, coat_rough=0.22)
MAT_BIKE_TIRE = make_mat("Mat_TireRubber", base_color=(0.032, 0.032, 0.035, 1.0), roughness=0.82)
MAT_BIKE_TANWALL = make_mat("Mat_TanWallTire", base_color=(0.56, 0.36, 0.18, 1.0), roughness=0.72)
MAT_BIKE_SILVER = make_mat("Mat_BrushedStainless", base_color=(0.76, 0.78, 0.80, 1.0), roughness=0.22, metallic=0.92)

MAT_WALKIE_RED = make_mat("Mat_WalkieDarkRed", base_color=(0.48, 0.06, 0.05, 1.0), roughness=0.48, coat=0.12)
MAT_WALKIE_LED_RED = make_mat("Mat_WalkieStandbyRedLED", base_color=(0.95, 0.12, 0.08, 1.0), roughness=0.2, emission=(0.95, 0.10, 0.06), emission_strength=3.6)
MAT_YERBA_MATE = make_yerba_mate_leaves_mat()

MAT_DEMO_BRONZE = make_mat("Mat_DemogorgonDarkBronze", base_color=(0.072, 0.056, 0.050, 1.0), roughness=0.38, metallic=0.54, coat=0.24, coat_rough=0.24, proc_micro_noise=0.095)
MAT_DEMO_MAW = make_mat("Mat_DemogorgonCrimsonPatina", base_color=(0.14, 0.022, 0.020, 1.0), roughness=0.40, metallic=0.32, coat=0.22, coat_rough=0.26)
# Abyssal Crimson Throat Rift — strictly OFF (emission=0) when room lamps are ON, glows menacingly ONLY in Lamps-OFF!
MAT_DEMO_RIFT = make_mat("Mat_DemogorgonThroatRift", base_color=(0.10, 0.015, 0.015, 1.0), roughness=0.25, emission=(1.0, 0.085, 0.032), emission_strength=0.0)

MAT_SKY_CHINA = make_mat("Mat_SkyBoneChina", base_color=(0.91, 0.87, 0.80, 1.0), roughness=0.36, spec_ior=0.45, coat=0.22, coat_rough=0.26)
MAT_SKY_CAPE = make_mat("Mat_SkyIvoryGoldCape", base_color=(0.92, 0.78, 0.56, 1.0), roughness=0.44, sheen=0.40, coat=0.16, coat_rough=0.32)
# Add warm bone-china subsurface scattering to Sky Cape so 2200K candle backlights the feathered wing-mantle!
_sky_cape_bsdf = next((n for n in MAT_SKY_CAPE.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
if _sky_cape_bsdf and "Subsurface Weight" in _sky_cape_bsdf.inputs:
    _sky_cape_bsdf.inputs["Subsurface Weight"].default_value = 0.48
    _sky_cape_bsdf.inputs["Subsurface Scale"].default_value = 0.012
MAT_SKY_WATER = make_mat("Mat_SkyHomeWaterPlinth", base_color=(0.06, 0.25, 0.48, 1.0), roughness=0.12, coat=0.88, coat_rough=0.06, emission=(0.06, 0.30, 0.60), emission_strength=0.55)
MAT_SKY_FLAME = make_mat("Mat_SkyCandleFlame2200K", base_color=(1.0, 0.74, 0.30, 1.0), roughness=0.2, emission=(1.0, 0.60, 0.18), emission_strength=14.0)
MAT_SKY_EYE_GLOW = make_mat("Mat_SkyMaskEyeGlow", base_color=(0.98, 0.96, 0.90, 1.0), roughness=0.2, emission=(1.0, 0.94, 0.82), emission_strength=2.2)
MAT_SKY_WING_STAR = make_mat("Mat_SkyWingStarDiamond", base_color=(1.0, 0.88, 0.58, 1.0), roughness=0.25, emission=(1.0, 0.82, 0.42), emission_strength=2.4)
MAT_SKY_CROWN_ACCENT = make_mat("Mat_SkyCrownPeachCrab", base_color=(0.86, 0.44, 0.26, 1.0), roughness=0.38, coat=0.26, coat_rough=0.26)

# Tall Ficus Planter terracotta + potting soil + clean procedural botanical veined Ficus lyrata leaf shader!
MAT_TERRACOTTA_TALL = make_mat("Mat_TallTerracottaPot", base_color=(0.44, 0.18, 0.10, 1.0), roughness=0.84, spec_ior=0.25, proc_micro_noise=0.10)
MAT_DARK_SOIL = make_mat("Mat_PottingSoil", base_color=(0.055, 0.040, 0.030, 1.0), roughness=0.96, proc_micro_noise=0.25)

def make_botanical_ficus_leaf_mat():
    """Rich waxy Fiddle-Leaf Fig (`Ficus lyrata`) botanical shader with pale midrib, chevron lateral veins,
    subtle organic chlorophyll mottling, clear waxy cuticle coat & warm green translucent subsurface scattering!"""
    mat = bpy.data.materials.new("Mat_FicusLeafBotanical")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.36
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.45
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.34
        bsdf.inputs["Coat Roughness"].default_value = 0.22
    if "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = 0.40
        bsdf.inputs["Subsurface Scale"].default_value = 0.015

    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["UV"], sep.inputs["Vector"])

    # Distance from central midrib (v = 0.5)
    sub_v = nt.nodes.new("ShaderNodeMath")
    sub_v.operation = "SUBTRACT"
    sub_v.inputs[1].default_value = 0.5
    nt.links.new(sep.outputs["Y"], sub_v.inputs[0])
    abs_v = nt.nodes.new("ShaderNodeMath")
    abs_v.operation = "ABSOLUTE"
    nt.links.new(sub_v.outputs["Value"], abs_v.inputs[0])

    # Midrib vein mask (thin pale yellow-green spine along center)
    mr_mid = nt.nodes.new("ShaderNodeMapRange")
    mr_mid.inputs["From Min"].default_value = 0.0
    mr_mid.inputs["From Max"].default_value = 0.032
    mr_mid.inputs["To Min"].default_value = 1.0
    mr_mid.inputs["To Max"].default_value = 0.0
    mr_mid.clamp = True
    nt.links.new(abs_v.outputs["Value"], mr_mid.inputs["Value"])

    # Angled chevron lateral veins (`sin(28 * (u - 0.65 * |v-0.5|))`)
    mul_lat = nt.nodes.new("ShaderNodeMath")
    mul_lat.operation = "MULTIPLY"
    mul_lat.inputs[1].default_value = 0.65
    nt.links.new(abs_v.outputs["Value"], mul_lat.inputs[0])
    sub_u = nt.nodes.new("ShaderNodeMath")
    sub_u.operation = "SUBTRACT"
    nt.links.new(sep.outputs["X"], sub_u.inputs[0])
    nt.links.new(mul_lat.outputs["Value"], sub_u.inputs[1])
    wave_v = nt.nodes.new("ShaderNodeTexWave")
    wave_v.wave_type = "BANDS"
    wave_v.bands_direction = "X"
    wave_v.inputs["Scale"].default_value = 3.2
    wave_v.inputs["Distortion"].default_value = 0.8
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(sub_u.outputs["Value"], comb.inputs["X"])
    nt.links.new(sep.outputs["Y"], comb.inputs["Y"])
    nt.links.new(comb.outputs["Vector"], wave_v.inputs["Vector"])

    mr_lat = nt.nodes.new("ShaderNodeMapRange")
    mr_lat.inputs["From Min"].default_value = 0.86
    mr_lat.inputs["From Max"].default_value = 1.0
    mr_lat.inputs["To Min"].default_value = 0.0
    mr_lat.inputs["To Max"].default_value = 0.55
    mr_lat.clamp = True
    nt.links.new(wave_v.outputs["Fac"], mr_lat.inputs["Value"])

    vein_max = nt.nodes.new("ShaderNodeMath")
    vein_max.operation = "MAXIMUM"
    nt.links.new(mr_mid.outputs["Result"], vein_max.inputs[0])
    nt.links.new(mr_lat.outputs["Result"], vein_max.inputs[1])

    # Subtle natural leaf-to-leaf organic chlorophyll color variation via Object Info Random + Noise
    obj_info = nt.nodes.new("ShaderNodeObjectInfo")
    n_org = nt.nodes.new("ShaderNodeTexNoise")
    n_org.inputs["Scale"].default_value = 4.5
    n_org.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], n_org.inputs["Vector"])

    mix_base = nt.nodes.new("ShaderNodeMix")
    mix_base.data_type = "RGBA"
    mix_base.inputs[6].default_value = (0.048, 0.118, 0.032, 1.0)  # Deep lush botanical forest emerald
    mix_base.inputs[7].default_value = (0.105, 0.195, 0.048, 1.0)  # Warm sunlit olive-emerald chlorophyll
    nt.links.new(obj_info.outputs["Random"], mix_base.inputs["Factor"])

    mix_vein = nt.nodes.new("ShaderNodeMix")
    mix_vein.data_type = "RGBA"
    mix_vein.inputs[7].default_value = (0.195, 0.285, 0.095, 1.0)  # Soft pale botanical midrib & veins
    nt.links.new(vein_max.outputs["Value"], mix_vein.inputs["Factor"])
    nt.links.new(mix_base.outputs[2], mix_vein.inputs[6])
    nt.links.new(mix_vein.outputs[2], bsdf.inputs["Base Color"])

    # Recessed vein & organic surface bump
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.22
    bump.inputs["Distance"].default_value = 0.002
    nt.links.new(vein_max.outputs["Value"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat

MAT_FICUS_LEAF = make_botanical_ficus_leaf_mat()

# Satin antique bronze medal rim & embossed 21.1K finisher face!
MAT_MEDAL_RIM = make_mat("Mat_MedalSatinBronzeRim", base_color=(0.74, 0.54, 0.24, 1.0), roughness=0.30, metallic=0.88)
MAT_MEDAL_FACE = make_img_mat("Mat_MedalFinisherFace", PROP_TEX_V2 / "medal_finisher_albedo.png", roughness=0.34, bump_img=PROP_TEX_V2 / "medal_finisher_bump.png", bump_str=0.36)
_med_bsdf = next((n for n in MAT_MEDAL_FACE.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
if _med_bsdf:
    _med_bsdf.inputs["Metallic"].default_value = 0.84

MAT_CAT_FUR = make_orange_white_cat_fur_mat()
MAT_CAT_WHITE = make_mat("Mat_CatCreamWhite", base_color=(0.91, 0.87, 0.80, 1.0), roughness=0.88, sheen=0.16, proc_micro_noise=0.09)
MAT_CAT_PINK = make_mat("Mat_CatPinkNose", base_color=(0.76, 0.44, 0.42, 1.0), roughness=0.52)
MAT_CAT_EAR_IN = make_mat("Mat_CatEarInner", base_color=(0.72, 0.48, 0.44, 1.0), roughness=0.80)

# --- Image Materials ---
MAT_SHELF_BOOKS = make_img_mat("Mat_ShelfBooks", BLENDER_DIR / "shelf_books_atlas.png", roughness=0.80, normal_prefix="rough_linen", normal_str=0.20)
MAT_RUG = make_img_mat("Mat_WovenRug", BLENDER_DIR / "woven_rug.png", roughness=0.94, normal_prefix="rough_linen", normal_str=0.28, spec_ior=0.18)
MAT_LOUNGE_ART = make_img_mat("Mat_LoungeStarChart", (PROP_TEX_V2 / "star_chart.webp") if (PROP_TEX_V2 / "star_chart.webp").exists() else (PUB_TEX / "star_chart.webp"), roughness=0.86, coat=0.0, spec_ior=0.20)
MAT_JOURNAL = make_img_mat("Mat_JournalSpread", PROP_TEX_V2 / "journal_spread_v7.png", roughness=0.90, spec_ior=0.18)
MAT_JOURNAL_EDGES = make_img_mat("Mat_JournalPageEdges", PROP_TEX_V2 / "journal_page_edges.png", roughness=0.94, spec_ior=0.16)
MAT_FOLIO = make_img_mat("Mat_CorrespondenceFolio", PROP_TEX / "correspondence_folio.png", roughness=0.90, spec_ior=0.18)
MAT_HERO_BOOKS = make_img_mat("Mat_Hero4Books", PROP_TEX_V2 / "hero_4books_v7_atlas.png", roughness=0.80, normal_prefix="rough_linen", normal_str=0.22, spec_ior=0.24)
MAT_HOST_OLED = make_img_mat("Mat_HostOled", PROP_TEX / "host_oled_standby.png", roughness=0.22, emission_str=1.50, coat=0.5)
MAT_VINYL_LABEL = make_img_mat("Mat_VinylLabel", PROP_TEX / "vinyl_label.png", roughness=0.68)
MAT_CLOCK_FACE = make_img_mat("Mat_ClockFace", PROP_TEX / "desk_clock_face.png", roughness=0.20, emission_str=1.65, coat=0.5)

# New Personalized V2 Image Materials
MAT_TAPED_POSTER_V2 = make_foil_poster_mat("Mat_TapedPosterV2Foil", PROP_TEX_V2 / "taped_poster_v2_albedo.png", PROP_TEX_V2 / "taped_poster_v2_foil.png")
MAT_POSTER_GTA6 = make_img_mat("Mat_PosterGTA6LeonidaRiso", PROP_TEX_V2 / "poster_gta6_leonida.png", roughness=0.90, spec_ior=0.18)
MAT_NIXIE_2 = make_nixie_digit_mat("Mat_NixieDigit2", PROP_TEX_V2 / "nixie_digit_2.png", strength=24.0)
MAT_NIXIE_0 = make_nixie_digit_mat("Mat_NixieDigit0", PROP_TEX_V2 / "nixie_digit_0.png", strength=24.0)
MAT_NIXIE_8 = make_nixie_digit_mat("Mat_NixieDigit8", PROP_TEX_V2 / "nixie_digit_8.png", strength=24.0)
MAT_KB_BLACKBERRY = make_img_mat("Mat_KeyboardBlackberryPink", PROP_TEX_V2 / "keyboard_blackberry_75_atlas.png", roughness=0.50, spec_ior=0.36)
MAT_KB_OLED = make_img_mat("Mat_KeyboardMiniOled", PROP_TEX_V2 / "keyboard_mini_oled.png", roughness=0.18, emission_str=1.25, coat=0.55)
MAT_PINBOARD_FELT = make_mat("Mat_PinboardWoolFelt", base_color=(0.33, 0.28, 0.23, 1.0), tex_prefix="rough_linen", roughness=0.95, spec_ior=0.16, sheen=0.42, normal_strength=0.44, albedo_mix=0.20, uv_scale=(5.5, 9.0))
MAT_PIN_SUB120 = make_img_mat("Mat_PinSub120", PROP_TEX_V2 / "pin_note_sub120.png", roughness=0.90, spec_ior=0.18)
MAT_PIN_RECEIPT = make_img_mat("Mat_PinReceipt", PROP_TEX_V2 / "pin_note_receipt.png", roughness=0.86, spec_ior=0.20)
MAT_PIN_TICKET = make_img_mat("Mat_PinTicket", PROP_TEX_V2 / "pin_note_ticket.png", roughness=0.88, spec_ior=0.18)
MAT_PIN_TODO = make_img_mat("Mat_PinTodo", PROP_TEX_V2 / "pin_note_todo.png", roughness=0.90, spec_ior=0.18)
MAT_PIN_STARCARD = make_img_mat("Mat_PinStarCard", PROP_TEX_V2 / "pin_note_starcard.png", roughness=0.82, spec_ior=0.22)
MAT_PIN_QUOTE = make_img_mat("Mat_PinQuote", PROP_TEX_V2 / "pin_note_quote.png", roughness=0.90, spec_ior=0.18)
MAT_TMW_CARDBOARD = make_img_mat("Mat_TomorrowCardboard", PROP_TEX_V2 / "tomorrow_cardboard_albedo.png", roughness=0.93, normal_prefix="rough_linen", normal_str=0.22, spec_ior=0.16)
MAT_TMW_TAPE = make_img_mat("Mat_TomorrowTape", PROP_TEX_V2 / "tomorrow_tape.png", roughness=0.78, spec_ior=0.24)
MAT_TMW_WAYBILL = make_img_mat("Mat_TomorrowWaybill", PROP_TEX_V2 / "tomorrow_waybill.png", roughness=0.86, spec_ior=0.20)
MAT_TMW_GLOW = make_mat("Mat_TomorrowSlitGlow", base_color=(0.08, 0.07, 0.06, 1.0), roughness=0.50, emission=(1.0, 0.90, 0.72), emission_strength=0.0)
MAT_STICKY_V2 = make_img_mat("Mat_StickyNoteV2", PROP_TEX_V2 / "sticky_note_v2.png", roughness=0.90, spec_ior=0.18)
MAT_MATE_MESSI = make_img_mat("Mat_MateCeramicMessi", PROP_TEX_V2 / "messi_mate_wrap.png", roughness=0.42, coat=0.24, coat_rough=0.26, spec_ior=0.38)
MAT_WALKIE_LABEL = make_img_mat("Mat_WalkieLabel", PROP_TEX_V2 / "walkie_label.png", roughness=0.88, spec_ior=0.18)
MAT_HERO_MESSI = make_img_mat("Mat_HeroMessi", PROP_TEX_V2 / "hero_messi.png", roughness=0.78, spec_ior=0.24)
MAT_HERO_OSAKO = make_img_mat("Mat_HeroOsako", PROP_TEX_V2 / "hero_osako.png", roughness=0.78, spec_ior=0.24)
MAT_HERO_VINGEGAARD = make_img_mat("Mat_HeroVingegaard", PROP_TEX_V2 / "hero_vingegaard.png", roughness=0.78, spec_ior=0.24)
MAT_PERSONAL_PB = make_img_mat("Mat_PersonalPB", PROP_TEX_V2 / "personal_pb_frame.png", roughness=0.76, spec_ior=0.24)
MAT_HUASHAN = make_img_mat("Mat_HuashanSunrise", PROP_TEX_V2 / "huashan_sunrise_frame.png", roughness=0.74, spec_ior=0.26)
MAT_TICKET_BERNABEU = make_img_mat("Mat_TicketBernabeu", PROP_TEX_V2 / "ticket_bernabeu.png", roughness=0.88, spec_ior=0.18)
MAT_BALL_ALHILM = make_img_mat("Mat_BallAlHilm2022", PROP_TEX_V2 / "ball_al_hilm_2022_albedo.png", roughness=0.44, coat=0.14, coat_rough=0.32, bump_img=PROP_TEX_V2 / "ball_al_hilm_2022_bump.png", bump_str=0.28)
MAT_BALL_TRIONDA = make_img_mat("Mat_BallTrionda2026", PROP_TEX_V2 / "ball_trionda_2026_albedo.png", roughness=0.42, coat=0.16, coat_rough=0.30, bump_img=PROP_TEX_V2 / "ball_trionda_2026_bump.png", bump_str=0.30)

MAT_SHOE_PRO4 = make_img_mat("Mat_ShoePro4Hakone", PROP_TEX_V2 / "shoe_side_pro4.png", roughness=0.66, spec_ior=0.28, normal_prefix="rough_linen", normal_str=0.14)
MAT_SHOE_SEN11 = make_img_mat("Mat_ShoeSen11Mint", PROP_TEX_V2 / "shoe_side_sen11.png", roughness=0.66, spec_ior=0.28, normal_prefix="rough_linen", normal_str=0.14)
MAT_SHOE_ADIOS9 = make_img_mat("Mat_ShoeAdios9Red", PROP_TEX_V2 / "shoe_side_adios9.png", roughness=0.66, spec_ior=0.28, normal_prefix="rough_linen", normal_str=0.14)

# Rain-Streaked Window Glass (Pass 3.1 Proven)
MAT_WINDOW_GLASS = bpy.data.materials.new("Mat_RainWindowGlass")
MAT_WINDOW_GLASS.use_nodes = True
gnt = MAT_WINDOW_GLASS.node_tree
gnt.nodes.clear()
g_out = gnt.nodes.new("ShaderNodeOutputMaterial")
g_mix = gnt.nodes.new("ShaderNodeMixShader")
g_transp = gnt.nodes.new("ShaderNodeBsdfTransparent")
g_transp.inputs["Color"].default_value = (0.94, 0.96, 0.99, 1.0)
g_gloss = gnt.nodes.new("ShaderNodeBsdfGlossy")
g_gloss.inputs["Color"].default_value = (0.98, 0.92, 0.84, 1.0)
g_gloss.inputs["Roughness"].default_value = 0.045
g_lw = gnt.nodes.new("ShaderNodeLayerWeight")
g_lw.inputs["Blend"].default_value = 0.095
g_tc = gnt.nodes.new("ShaderNodeTexCoord")
g_mp = gnt.nodes.new("ShaderNodeMapping")
g_mp.inputs["Scale"].default_value = (36.0, 36.0, 1.8)
g_nz = gnt.nodes.new("ShaderNodeTexNoise")
g_nz.inputs["Scale"].default_value = 5.5
g_nz.inputs["Detail"].default_value = 8.0
g_bump = gnt.nodes.new("ShaderNodeBump")
g_bump.inputs["Strength"].default_value = 0.16
g_bump.inputs["Distance"].default_value = 0.0025
g_cr = gnt.nodes.new("ShaderNodeValToRGB")
g_cr.color_ramp.elements[0].position = 0.64
g_cr.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
g_cr.color_ramp.elements[1].position = 0.80
g_cr.color_ramp.elements[1].color = (0.14, 0.14, 0.14, 1.0)
g_add = gnt.nodes.new("ShaderNodeMath")
g_add.operation = "ADD"
g_add.use_clamp = True
gnt.links.new(g_tc.outputs["Object"], g_mp.inputs["Vector"])
gnt.links.new(g_mp.outputs["Vector"], g_nz.inputs["Vector"])
gnt.links.new(g_nz.outputs["Fac"], g_bump.inputs["Height"])
gnt.links.new(g_nz.outputs["Fac"], g_cr.inputs["Fac"])
gnt.links.new(g_bump.outputs["Normal"], g_gloss.inputs["Normal"])
gnt.links.new(g_lw.outputs["Fresnel"], g_add.inputs[0])
gnt.links.new(g_cr.outputs["Color"], g_add.inputs[1])
gnt.links.new(g_add.outputs["Value"], g_mix.inputs["Fac"])
gnt.links.new(g_transp.outputs["BSDF"], g_mix.inputs[1])
gnt.links.new(g_gloss.outputs["BSDF"], g_mix.inputs[2])
gnt.links.new(g_mix.outputs["Shader"], g_out.inputs["Surface"])


# ==================== 3. HELPERS (CC0 IMPORTER + LIGHTS) ====================

def add_light(name, ltype, loc, energy, color, size=0.1, rot=(0, 0, 0), shape="DISK", size_y=None, spot_size=None, spot_blend=0.5):
    ld = bpy.data.lights.new(name=name, type=ltype)
    ld.energy = energy
    ld.color = color
    if ltype == "AREA":
        ld.shape = shape
        ld.size = size
        if size_y:
            ld.size_y = size_y
    elif ltype == "POINT":
        ld.shadow_soft_size = size
    elif ltype == "SPOT":
        ld.shadow_soft_size = size
        if spot_size:
            ld.spot_size = spot_size
        ld.spot_blend = spot_blend
    lo = bpy.data.objects.new(name=name, object_data=ld)
    scene.collection.objects.link(lo)
    lo.location = Vector(loc)
    lo.rotation_euler = Euler(rot, "XYZ")
    return lo


def import_cc0(asset_id: str, target_h: float, loc_bottom: tuple[float, float, float], rot_z=0.0, enhance_leaves=False, replace_glass_mat=False, darken_pot=False, warm_tint_color=None):
    folder = RAW_MDL / asset_id
    f = next(folder.glob("*.gltf"), None) or next(folder.glob("*.glb"), None)
    if not f:
        print(f"[WARN] Missing {asset_id}", flush=True)
        return []
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(f))
    imp = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in imp if o.type == "MESH"]
    if not meshes:
        return []
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in imp:
        if o in bpy.data.objects.values() and o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in meshes:
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            mn.x, mn.y, mn.z = min(mn.x, wc.x), min(mn.y, wc.y), min(mn.z, wc.z)
            mx.x, mx.y, mx.z = max(mx.x, wc.x), max(mx.y, wc.y), max(mx.z, wc.z)
    scale = target_h / max(1e-4, mx.z - mn.z)
    cx, cy, bz = (mn.x + mx.x) * 0.5, (mn.y + mx.y) * 0.5, mn.z
    root = bpy.data.objects.new(f"CC0_{asset_id}", None)
    scene.collection.objects.link(root)
    for o in meshes:
        o.location -= Vector((cx, cy, bz))
        o.parent = root
    root.scale = Vector((scale, scale, scale))
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")
    root.location = Vector(loc_bottom)

    for o in meshes:
        for slot in o.material_slots:
            m = slot.material
            if not m:
                continue
            mlow = m.name.lower()
            if replace_glass_mat and ("glass" in mlow or "lens" in mlow):
                slot.material = MAT_CLEAR_LENS
                continue
            if darken_pot and "pot" in mlow and m.use_nodes:
                bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf and bsdf.inputs["Base Color"].is_linked:
                    src = bsdf.inputs["Base Color"].links[0].from_socket
                    hsv = m.node_tree.nodes.new("ShaderNodeHueSaturation")
                    hsv.inputs["Hue"].default_value = 0.485
                    hsv.inputs["Saturation"].default_value = 1.15
                    hsv.inputs["Value"].default_value = 0.42
                    m.node_tree.links.new(src, hsv.inputs["Color"])
                    m.node_tree.links.new(hsv.outputs["Color"], bsdf.inputs["Base Color"])
                    bsdf.inputs["Roughness"].default_value = 0.86
            if warm_tint_color is not None and m.use_nodes:
                bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf and bsdf.inputs["Base Color"].is_linked:
                    src = bsdf.inputs["Base Color"].links[0].from_socket
                    mix_t = m.node_tree.nodes.new("ShaderNodeMix")
                    mix_t.data_type = "RGBA"
                    mix_t.blend_type = "MULTIPLY"
                    mix_t.inputs["Factor"].default_value = 1.0
                    mix_t.inputs[7].default_value = warm_tint_color
                    m.node_tree.links.new(src, mix_t.inputs[6])
                    m.node_tree.links.new(mix_t.outputs[2], bsdf.inputs["Base Color"])
            if enhance_leaves and ("leaf" in mlow or "leaves" in mlow) and m.use_nodes:
                bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf:
                    if "Coat Weight" in bsdf.inputs:
                        bsdf.inputs["Coat Weight"].default_value = 0.30
                        bsdf.inputs["Coat Roughness"].default_value = 0.24
                    if "Subsurface Weight" in bsdf.inputs:
                        bsdf.inputs["Subsurface Weight"].default_value = 0.38
                        bsdf.inputs["Subsurface Scale"].default_value = 0.014
    print(f"[CC0] Placed {asset_id} @ {loc_bottom} (h={target_h:.2f}m)", flush=True)
    return meshes


# ==================== 4. ROOM ARCHITECTURE & DESK (PASS 3.1 SHELL) ====================

FLOOR_Z = -0.76
CEIL_Z = 2.24
ROOM_H = 3.00
ROOM_Z_MID = (FLOOR_Z + CEIL_Z) * 0.5
WALL_L_X, WALL_R_X = -2.42, 2.38
WALL_BACK_Y, WALL_REAR_Y = 0.88, -2.52
WIN_X0, WIN_X1 = -0.92, 0.72
WIN_Z0, WIN_Z1 = 0.06, 1.78
WIN_CX, WIN_CZ = (WIN_X0 + WIN_X1) * 0.5, (WIN_Z0 + WIN_Z1) * 0.5
WIN_W, WIN_H = WIN_X1 - WIN_X0, WIN_Z1 - WIN_Z0

HDP._add_box(scene, "Wall_Back_L", (WIN_X0 - WALL_L_X, 0.18, ROOM_H + 0.1), ((WALL_L_X + WIN_X0) * 0.5, WALL_BACK_Y + 0.09, ROOM_Z_MID), MAT_PLASTER)
HDP._add_box(scene, "Wall_Back_R", (WALL_R_X - WIN_X1, 0.18, ROOM_H + 0.1), ((WIN_X1 + WALL_R_X) * 0.5, WALL_BACK_Y + 0.09, ROOM_Z_MID), MAT_PLASTER)
HDP._add_box(scene, "Wall_Back_Top", (WIN_W + 0.1, 0.18, CEIL_Z - WIN_Z1 + 0.08), (WIN_CX, WALL_BACK_Y + 0.09, (WIN_Z1 + CEIL_Z) * 0.5 + 0.02), MAT_PLASTER)
# Keep Wall_Back_Bot top strictly beneath Win_Sill (`z_top = WIN_Z0 - 0.02 = 0.04` < sill top `0.064`) -> ZERO plaster poke-through!
_wb_h = (WIN_Z0 - 0.02) - (FLOOR_Z - 0.06)
HDP._add_box(scene, "Wall_Back_Bot", (WIN_W + 0.1, 0.18, _wb_h), (WIN_CX, WALL_BACK_Y + 0.09, (FLOOR_Z - 0.06) + _wb_h * 0.5), MAT_PLASTER)
HDP._add_box(scene, "Wall_Left", (0.10, 3.60, ROOM_H + 0.1), (WALL_L_X - 0.05, -0.82, ROOM_Z_MID), MAT_PLASTER)
HDP._add_box(scene, "Wall_Right", (0.10, 3.60, ROOM_H + 0.1), (WALL_R_X + 0.05, -0.82, ROOM_Z_MID), MAT_PLASTER)
HDP._add_box(scene, "Wall_Rear", (5.00, 0.10, ROOM_H + 0.1), (-0.02, WALL_REAR_Y - 0.05, ROOM_Z_MID), MAT_PLASTER)

HDP._add_box(scene, "Floor_Oak", (5.00, 3.60, 0.06), (-0.02, -0.82, FLOOR_Z - 0.03), MAT_FLOOR)
HDP._add_box(scene, "Ceiling", (5.00, 3.60, 0.06), (-0.02, -0.82, CEIL_Z + 0.03), MAT_CEILING)
HDP._add_box(scene, "Woven_Rug", (3.55, 2.45, 0.008), (0.18, -0.88, FLOOR_Z + 0.004), MAT_RUG, bevel=0.002, uv_rect=(0, 0, 1, 1))

HDP._add_box(scene, "Trim_Base_Back", (4.80, 0.024, 0.13), (-0.02, WALL_BACK_Y - 0.012, FLOOR_Z + 0.065), MAT_DARK_WOOD, bevel=0.004)
HDP._add_box(scene, "Trim_Base_L", (0.024, 3.40, 0.13), (WALL_L_X + 0.012, -0.82, FLOOR_Z + 0.065), MAT_DARK_WOOD, bevel=0.004)
HDP._add_box(scene, "Trim_Base_R", (0.024, 3.40, 0.13), (WALL_R_X - 0.012, -0.82, FLOOR_Z + 0.065), MAT_DARK_WOOD, bevel=0.004)
HDP._add_box(scene, "Trim_Crown_Back", (4.80, 0.06, 0.08), (-0.02, WALL_BACK_Y - 0.03, CEIL_Z - 0.04), MAT_DARK_WOOD, bevel=0.008)

# Casement Window & Real Physical Rain Glass (refined antique walnut-oak frame + inner glazing bead + twin brass espagnolette latches!)
HDP._add_box(scene, "Win_Sill", (WIN_W + 0.18, 0.28, 0.044), (WIN_CX, WALL_BACK_Y + 0.05, WIN_Z0 - 0.018), MAT_WIN_FRAME, bevel=0.006)
HDP._add_box(scene, "Win_Jamb_L", (0.058, 0.24, WIN_H + 0.06), (WIN_X0, WALL_BACK_Y + 0.09, WIN_CZ), MAT_WIN_FRAME, bevel=0.005)
HDP._add_box(scene, "Win_Jamb_R", (0.058, 0.24, WIN_H + 0.06), (WIN_X1, WALL_BACK_Y + 0.09, WIN_CZ), MAT_WIN_FRAME, bevel=0.005)
HDP._add_box(scene, "Win_Head", (WIN_W + 0.12, 0.24, 0.062), (WIN_CX, WALL_BACK_Y + 0.09, WIN_Z1 + 0.02), MAT_WIN_FRAME, bevel=0.005)
HDP._add_box(scene, "Win_CenterStile", (0.046, 0.052, WIN_H), (WIN_CX, WALL_BACK_Y + 0.14, WIN_CZ), MAT_WIN_FRAME, bevel=0.004)
HDP._add_box(scene, "Win_Transom", (WIN_W - 0.056, 0.038, 0.032), (WIN_CX, WALL_BACK_Y + 0.14, 0.86), MAT_WIN_FRAME, bevel=0.003)
# Sculpted European brass espagnolette casement latch plates & curved turn handles!
for sx_h in [-1, 1]:
    HDP._add_box(scene, f"Win_LatchPlate_{sx_h}", (0.012, 0.008, 0.088), (WIN_CX + sx_h * 0.022, WALL_BACK_Y + 0.114, 0.68), MAT_BRASS, bevel=0.002)
    HDP._add_cyl(scene, f"Win_LatchSpindle_{sx_h}", 0.005, 0.005, 0.018, (WIN_CX + sx_h * 0.022, WALL_BACK_Y + 0.104, 0.69), MAT_BRASS, verts=14, rot=(math.pi / 2, 0, 0))
    HDP._add_box(scene, f"Win_LatchLever_{sx_h}", (0.008, 0.010, 0.056), (WIN_CX + sx_h * 0.022, WALL_BACK_Y + 0.094, 0.665), MAT_BRASS, bevel=0.0025, rot=(0.06, 0, 0))
glass_obj = HDP._add_plane(scene, "Win_RealGlass", WIN_W - 0.02, WIN_H - 0.02, (WIN_CX, WALL_BACK_Y + 0.155, WIN_CZ), MAT_WINDOW_GLASS, rot=(math.pi / 2, 0, 0))
glass_obj.visible_shadow = False
HDP._add_box(scene, "Ext_Ledge", (2.40, 0.36, 0.08), (WIN_CX, WALL_BACK_Y + 0.36, WIN_Z0 - 0.075), MAT_EXT_STONE, bevel=0.008)

# Solid Brushed-Brass Curtain Rod (shifted forward to wall_back_y - 0.145 -> ZERO windowsill clipping!) + Oatmeal-Taupe Heavy Linen Drapes!
ROD_Z = 1.92
ROD_Y = WALL_BACK_Y - 0.145
HDP._add_cyl(scene, "Curtain_Rod", 0.012, 0.012, 2.68, (WIN_CX, ROD_Y, ROD_Z), MAT_BRASS, verts=20, rot=(0, math.pi / 2, 0))
HDP._add_cyl(scene, "Curtain_Finial_L", 0.022, 0.012, 0.048, (WIN_CX - 1.36, ROD_Y, ROD_Z), MAT_BRASS, verts=20, rot=(0, math.pi / 2, 0))
HDP._add_cyl(scene, "Curtain_Finial_R", 0.022, 0.012, 0.048, (WIN_CX + 1.36, ROD_Y, ROD_Z), MAT_BRASS, verts=20, rot=(0, -math.pi / 2, 0))
for bx_r in [WIN_X0 - 0.36, WIN_CX, WIN_X1 + 0.36]:
    HDP._add_cyl(scene, f"Curtain_Bracket_{bx_r:.2f}", 0.008, 0.008, 0.15, (bx_r, WALL_BACK_Y - 0.072, ROD_Z), MAT_BRASS, verts=14, rot=(math.pi / 2, 0, 0))
P2.build_sculpted_heritage_curtains(scene, WIN_X0, WIN_X1, WALL_BACK_Y, FLOOR_Z, ROD_Z, {
    "curtain_oatmeal_linen": MAT_CURTAIN_OATMEAL,
    "curtain_tieback": MAT_CURTAIN_TIEBACK,
    "curtain_ivory_sheer": MAT_CURTAIN_SHEER,
    "brass": MAT_BRASS,
}, win_z0=WIN_Z0, win_z1=WIN_Z1)

# Honey-Walnut Writing Desk + Sculpted Brushed-Brass Drawer Pulls with Standoffs!
DESK_W, DESK_D = 1.66, 0.74
HDP._add_box(scene, "Desk_Top", (DESK_W, DESK_D, 0.036), (0.0, 0.04, -0.018), MAT_DESK_OAK, bevel=0.006, bevel_seg=4)
HDP._add_box(scene, "Desk_ApronBack", (1.52, 0.022, 0.092), (0.0, 0.36, -0.082), MAT_DESK_OAK, bevel=0.003)
HDP._add_box(scene, "Desk_ApronSideL", (0.022, 0.62, 0.092), (-0.75, 0.04, -0.082), MAT_DESK_OAK, bevel=0.003)
HDP._add_box(scene, "Desk_ApronSideR", (0.022, 0.62, 0.092), (0.75, 0.04, -0.082), MAT_DESK_OAK, bevel=0.003)
for dx_d, nm in [(-0.46, "L"), (0.46, "R")]:
    HDP._add_box(scene, f"Desk_SlimDrw_{nm}", (0.54, 0.020, 0.082), (dx_d, -0.302, -0.082), MAT_DESK_OAK, bevel=0.0035)
    # Sculpted brushed-brass drawer handle with twin turned brass mounting standoffs!
    HDP._add_cyl(scene, f"Desk_PullBar_{nm}", 0.0046, 0.0046, 0.098, (dx_d, -0.326, -0.082), MAT_BRASS, verts=16, rot=(0, math.pi / 2, 0))
    for px_s in [-0.038, 0.038]:
        HDP._add_cyl(scene, f"Desk_PullPost_{nm}_{px_s:.2f}", 0.0042, 0.0056, 0.016, (dx_d + px_s, -0.318, -0.082), MAT_BRASS, verts=14, rot=(math.pi / 2, 0, 0))
for sx in [-1, 1]:
    for sy in [-1, 1]:
        HDP._add_cyl(scene, f"Desk_Leg_{sx}_{sy}", 0.017, 0.027, 0.72, (sx * 0.72, 0.04 + sy * 0.27, -0.398), MAT_DESK_OAK, verts=20, rot=(sy * -0.065, sx * 0.065, 0.0))

# UPGRADED Desk Chair: shifted +8cm right (`-0.22`) so it centers cleanly with keyboard & clears `05_sports_cabinet_closeup` bottom edge!
import_cc0("modern_arm_chair_01", 0.84, (-0.22, -0.78, FLOOR_Z), rot_z=math.pi - 0.30)

# Narrowed wool felt pad (`0.525m` wide, right edge `+0.2775`) leaving a clean 3.4cm honey-oak gap before folio (ZERO clipping!)
HDP._add_wrinkled_felt_pad(scene, "Desk_WoolFeltPad", 0.525, 0.295, (0.015, -0.160, 0.0005), MAT_FELT, rot=(0.0, 0.0, 0.006))
# Grovemade-Style Sculpted Beveled Walnut Monitor Desk Shelf (narrowed to 0.53m @ x=-0.03 -> right edge +0.235, 4.3cm clear of 4 books!)
HDP._add_box(scene, "Monitor_Shelf_Top", (0.53, 0.205, 0.018), (-0.030, 0.205, 0.058), MAT_DARK_WOOD, bevel=0.005, bevel_seg=4)
HDP._add_box(scene, "Monitor_Shelf_Tray", (0.40, 0.165, 0.006), (-0.030, 0.205, 0.016), MAT_MON_CHASSIS, bevel=0.0015)
for lx_s in [-0.245, 0.185]:
    HDP._add_box(scene, f"Monitor_Shelf_SteelLeg_{lx_s:.2f}", (0.012, 0.175, 0.052), (lx_s, 0.205, 0.026), MAT_MON_CHASSIS, bevel=0.0025)
    HDP._add_box(scene, f"Monitor_Shelf_FootPad_{lx_s:.2f}", (0.028, 0.175, 0.004), (lx_s, 0.205, 0.002), MAT_MON_CHASSIS, bevel=0.001)
HDP._add_curled_paper(scene, "Shelf_TuckedNote", 0.105, 0.074, (-0.17, 0.135, 0.001), MAT_KRAFT, rot=(0, 0, 0.26), curl_amp=0.0032, seed=9.1)

# ==================== 5. PERSONALIZED HERO DESK OBJECTS ====================

PROP_MATS = {
    "mon_chassis": MAT_MON_CHASSIS, "mouse_shell": MAT_MOUSE_SHELL, "brass": MAT_BRASS, "dark_vent": MAT_DARK_VENT, "cable": MAT_CABLE,
    "obsidian_glass": MAT_OBSIDIAN_GLASS, "amber_led": MAT_AMBER_LED, "walnut": MAT_DARK_WOOD,
    "desk_oak": MAT_DESK_OAK, "cabinet_interior": MAT_CAB_INTERIOR, "display_glass": MAT_DISPLAY_GLASS,
    "cabinet_led_strip": MAT_CAB_LED,
    "vinyl": MAT_VINYL, "vinyl_label": MAT_VINYL_LABEL, "hero_books": MAT_HERO_BOOKS,
    "book_cloth_0": MAT_BOOK_CLOTH_0, "book_cloth_1": MAT_BOOK_CLOTH_1,
    "book_cloth_2": MAT_BOOK_CLOTH_2, "book_cloth_3": MAT_BOOK_CLOTH_3,
    "paper": MAT_PAPER, "kraft_paper": MAT_KRAFT, "leather": MAT_LEATHER, "journal_spread": MAT_JOURNAL, "journal_page_edges": MAT_JOURNAL_EDGES,
    "ribbon": MAT_RIBBON, "lacquer": MAT_LACQUER, "ceramic": MAT_CERAMIC, "ceramic_dark": MAT_CERAMIC_DARK,
    "cork": MAT_CORK, "folio": MAT_FOLIO, "host_oled": MAT_HOST_OLED, "clock_face": MAT_CLOCK_FACE,
    "taped_poster": MAT_TAPED_POSTER_V2, "poster_gta6": MAT_POSTER_GTA6, "masking_tape": MAT_TAPE, "sticky_note": MAT_STICKY_V2,
    "nixie_2": MAT_NIXIE_2, "nixie_0": MAT_NIXIE_0, "nixie_8": MAT_NIXIE_8,
    "clear_lens": MAT_CLEAR_LENS, "kb_blackberry_caps": MAT_KB_BLACKBERRY, "kb_mini_oled": MAT_KB_OLED,
    "pinboard_felt": MAT_PINBOARD_FELT, "pin_sub120": MAT_PIN_SUB120, "pin_receipt": MAT_PIN_RECEIPT,
    "pin_ticket": MAT_PIN_TICKET, "pin_todo": MAT_PIN_TODO, "pin_starcard": MAT_PIN_STARCARD, "pin_quote": MAT_PIN_QUOTE,
    "tomorrow_cardboard": MAT_TMW_CARDBOARD, "tomorrow_tape": MAT_TMW_TAPE, "tomorrow_waybill": MAT_TMW_WAYBILL, "tomorrow_slit_glow": MAT_TMW_GLOW,
    # V2 Personalized Props Materials
    "ballon_gold": MAT_BALLON_GOLD, "pyrite_ore": MAT_PYRITE_ORE, "ballon_marble": MAT_BALLON_MARBLE,
    "bike_yellow_carbon": MAT_BIKE_YELLOW_CARBON, "bike_yellow_solid": MAT_BIKE_YELLOW_SOLID,
    "bike_carbon": MAT_BIKE_CARBON, "bike_tire_tread": MAT_BIKE_TIRE, "bike_tanwall": MAT_BIKE_TANWALL, "bike_silver": MAT_BIKE_SILVER,
    "hero_messi": MAT_HERO_MESSI, "hero_osako": MAT_HERO_OSAKO, "hero_vingegaard": MAT_HERO_VINGEGAARD,
    "ticket_bernabeu": MAT_TICKET_BERNABEU, "personal_pb_art": MAT_PERSONAL_PB, "huashan_art": MAT_HUASHAN,
    "walkie_red": MAT_WALKIE_RED, "walkie_led_red": MAT_WALKIE_LED_RED, "walkie_label": MAT_WALKIE_LABEL,
    "mate_ceramic_messi": MAT_MATE_MESSI, "yerba_mate": MAT_YERBA_MATE,
    "demogorgon_bronze": MAT_DEMO_BRONZE, "demogorgon_maw": MAT_DEMO_MAW, "demogorgon_rift_glow": MAT_DEMO_RIFT,
    "sky_bone_china": MAT_SKY_CHINA, "sky_cape_ivory": MAT_SKY_CAPE, "sky_water_plinth": MAT_SKY_WATER,
    "sky_candle_flame": MAT_SKY_FLAME, "sky_eye_glow": MAT_SKY_EYE_GLOW, "sky_wing_star": MAT_SKY_WING_STAR, "sky_crown_accent": MAT_SKY_CROWN_ACCENT,
    "medal_rim": MAT_MEDAL_RIM, "medal_face": MAT_MEDAL_FACE,
    "shade_inner": MAT_SHADE_INNER, "terracotta_tall": MAT_TERRACOTTA_TALL, "dark_soil": MAT_DARK_SOIL, "ficus_leaf": MAT_FICUS_LEAF,
    "cat_orange_white": MAT_CAT_FUR, "cat_white_paw": MAT_CAT_WHITE, "cat_nose_pink": MAT_CAT_PINK, "cat_ear_inner": MAT_CAT_EAR_IN,
}

# 5.1 Desk Lamp (shifted -2.8cm left & shade tilt softened 0.34 -> 0.25 so monitor bottom-left sticky note stays 100% clear!)
LAMP_X, LAMP_Y = -0.528, 0.12
HDP._add_cyl(scene, "Lamp_Base", 0.074, 0.066, 0.015, (LAMP_X, LAMP_Y, 0.0075), MAT_COPPER_SHADE, verts=40)
HDP._add_cyl(scene, "Lamp_BaseRing", 0.042, 0.025, 0.016, (LAMP_X, LAMP_Y, 0.022), MAT_BRASS, verts=32)
HDP._add_box(scene, "Lamp_Switch", (0.012, 0.018, 0.009), (LAMP_X + 0.034, LAMP_Y - 0.030, 0.018), MAT_BRASS, bevel=0.002)
HDP._add_cable(scene, "Lamp_Stem", [
    (LAMP_X, LAMP_Y, 0.026), (LAMP_X - 0.018, LAMP_Y + 0.012, 0.185),
    (LAMP_X + 0.024, LAMP_Y + 0.002, 0.345), (LAMP_X + 0.102, LAMP_Y - 0.022, 0.415),
    (LAMP_X + 0.142, LAMP_Y - 0.038, 0.395),
], 0.0070, MAT_BRASS)
SHADE_POS = Vector((LAMP_X + 0.162, LAMP_Y - 0.048, 0.345))
SHADE_ROT = Euler((-0.18, 0.25, 0.0), "XYZ")
HDP._add_cyl(scene, "Lamp_ShadeOuter", 0.102, 0.036, 0.150, tuple(SHADE_POS), MAT_COPPER_SHADE, verts=44, rot=tuple(SHADE_ROT), cap=False)
HDP._add_cyl(scene, "Lamp_ShadeInner", 0.098, 0.034, 0.146, tuple(SHADE_POS), MAT_SHADE_INNER, verts=40, rot=tuple(SHADE_ROT), cap=False)
HDP.build_lamp_shade_rolled_lip(scene, tuple(SHADE_POS), tuple(SHADE_ROT), 0.102, 0.150, MAT_BRASS)
HDP.build_curved_lamp_sticky_note(scene, tuple(SHADE_POS), tuple(SHADE_ROT), MAT_STICKY_V2)
shade_up = Vector((0, 0, 1)); shade_up.rotate(SHADE_ROT)
shade_down = Vector((0, 0, -1)); shade_down.rotate(SHADE_ROT)
HDP._add_cyl(scene, "Lamp_TopCap", 0.038, 0.018, 0.024, tuple(SHADE_POS + shade_up * 0.079), MAT_BRASS, verts=28, rot=tuple(SHADE_ROT))
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.025, location=tuple(SHADE_POS + shade_down * 0.018))
bulb_obj = bpy.context.active_object
bulb_obj.name = "Lamp_WarmBulb"
bulb_obj.data.materials.append(MAT_SHADE_INNER)
HDP._add_cable(scene, "Lamp_Cord", [(LAMP_X - 0.04, LAMP_Y + 0.05, 0.006), (LAMP_X - 0.08, LAMP_Y + 0.16, 0.004), (LAMP_X - 0.06, 0.42, -0.02)], 0.0030, MAT_CABLE)

# 5.2 Potted Plant (rotated 4.20 rad & shifted -3cm left so rightmost leaf sits 5.5cm CLEAR of brass lamp stem — ZERO clipping!)
import_cc0("potted_plant_02", 0.39, (-0.75, 0.15, 0.0), rot_z=4.20, enhance_leaves=True, darken_pot=True)
HDP.build_pen_cup_and_stationery(scene, (-0.61, -0.09, 0.0), PROP_MATS)
P2.build_retro_walkie_talkie(scene, (-0.69, -0.25, 0.0), 0.36, PROP_MATS)

# 5.3 Open Journal + UPGRADED Drink: Argentina Stoneware Mate Cup with Chibi Messi #10 + Silver Virola + Bombilla!
HDP.build_open_journal_and_pen(scene, (-0.42, -0.20, 0.0), 0.19, PROP_MATS)
P2.build_messi_mate_cup(scene, (-0.28, 0.00, 0.0), 0.16, PROP_MATS)

# 5.4 Center Hero: CNC Studio Reference Display + Artisan Walnut 4-Tube Nixie Clock + Blackberry-Pink 75% Keyboard + Wireless Mouse!
HDP.build_precision_monitor(scene, (-0.03, 0.205, 0.067), PROP_MATS)
_, NIXIE_GLOW_LIGHT = HDP.build_nixie_tube_clock(scene, (0.157, 0.175, 0.067), -0.22, PROP_MATS, add_light)

HDP.build_blackberry_pink_keyboard(scene, (-0.042, -0.172, 0.0042), -0.020, PROP_MATS)
HDP.build_ergonomic_wireless_mouse(scene, (0.198, -0.178, 0.0038), 0.11, PROP_MATS)

# 5.5 Right Workspace: Extensible 4 Books (01->04 top-to-bottom, 4.3cm clear of shelf & 3.6cm clear of Mini Host!) + Mini Host + Turntable + Folio + Clear Spectacles!
HDP.build_casual_stacked_books(scene, (0.400, 0.15, 0.0), PROP_MATS)
HDP.build_ljwen_mini_host(scene, (0.670, 0.18, 0.0), -0.22, PROP_MATS)
HDP.build_precision_turntable(scene, (0.672, -0.15, 0.0), -0.18, PROP_MATS)
HDP.build_correspondence_folio(scene, (0.428, -0.185, 0.0), 0.11, PROP_MATS)
import_cc0("round_spectacles", 0.044, (0.432, -0.205, 0.0075), rot_z=0.58, replace_glass_mat=True)

# ==================== 6. PERSONALIZED L-SHAPED ROOM ====================

WARM_LIGHTS = []

# 6.1 Right Bookcase (Replaced marble bust -> Sky Candle Kid glowing 2200K! Replaced ceramic vase -> Demogorgon bronze statue!)
BC_X, BC_Y = 1.78, 0.18
BC_W, BC_D, BC_H = 1.38, 0.36, 2.38
shelf_zs = [FLOOR_Z + 0.08, FLOOR_Z + 0.45, FLOOR_Z + 0.82, FLOOR_Z + 1.19, FLOOR_Z + 1.56, FLOOR_Z + 1.93, FLOOR_Z + 2.30]
HDP._add_box(scene, "BC_SideF", (BC_D, 0.034, BC_H), (BC_X, BC_Y - BC_W * 0.5, FLOOR_Z + BC_H * 0.5), MAT_DARK_WOOD, bevel=0.004)
HDP._add_box(scene, "BC_SideB", (BC_D, 0.034, BC_H), (BC_X, BC_Y + BC_W * 0.5, FLOOR_Z + BC_H * 0.5), MAT_DARK_WOOD, bevel=0.004)
HDP._add_box(scene, "BC_Div", (BC_D - 0.03, 0.026, BC_H - 0.12), (BC_X + 0.01, BC_Y, FLOOR_Z + BC_H * 0.5), MAT_DARK_WOOD, bevel=0.003)
HDP._add_box(scene, "BC_Back", (0.020, BC_W, BC_H), (BC_X + BC_D * 0.5 - 0.01, BC_Y, FLOOR_Z + BC_H * 0.5), MAT_DARK_WOOD)
HDP._add_box(scene, "BC_Crown", (BC_D + 0.06, BC_W + 0.08, 0.055), (BC_X - 0.02, BC_Y, FLOOR_Z + BC_H + 0.028), MAT_DESK_OAK, bevel=0.007)
for si, sz in enumerate(shelf_zs):
    HDP._add_box(scene, f"BC_Shelf_{si}", (BC_D - 0.02, BC_W - 0.04, 0.026), (BC_X - 0.005, BC_Y, sz), MAT_DESK_OAK, bevel=0.003)

SKY_CANDLE_LIGHT = None
DEMO_RIFT_LIGHTS = []
TOMORROW_SLIT_LIGHT = None
rng = random.Random(2026)
for si in range(0, 6):
    zb = shelf_zs[si] + 0.013
    for bay, (ys, ye) in enumerate([(BC_Y - BC_W * 0.5 + 0.03, BC_Y - 0.02), (BC_Y + 0.02, BC_Y + BC_W * 0.5 - 0.03)]):
        if si == 0:
            if bay == 0:
                # BOTTOM FRONT BAY: `明日快递 · TOMORROW EXPRESS` half-ajar corrugated parcel box protruding ~5cm proudly!
                _, TOMORROW_SLIT_LIGHT = P2.build_tomorrow_express_box(scene, (BC_X - 0.075, -0.17, zb), -0.14, PROP_MATS, add_light)
            else:
                for k in range(4):
                    u0 = ((bay * 5 + k * 3) % 16) / 16.0
                    HDP._add_box(scene, f"BC_BotH_{bay}_{k}", (0.21, 0.26, 0.032), (BC_X - 0.01, ys + 0.22, zb + 0.016 + k * 0.033), MAT_SHELF_BOOKS, bevel=0.002, rot=(0, 0, rng.uniform(-0.10, 0.10)), uv_rect=(u0 + 0.002, 0.02, u0 + 1 / 16 - 0.002, 0.98))
            continue
        if si == 3 and bay == 0:
            # MID SHELF (old bust slot, facing lounge!): Iconic Sky: Children of the Light Candle Kid (2200K warm candle!)
            _, SKY_CANDLE_LIGHT = P2.build_sky_candle_kid_statue(scene, (BC_X - 0.03, ys + 0.21, zb), -1.36, PROP_MATS, add_light)
            for k in range(3):
                u0 = ((k * 3) % 16) / 16.0
                HDP._add_box(scene, f"BC_H_{si}_{k}", (0.19, 0.24, 0.030), (BC_X - 0.01, ye - 0.16, zb + 0.015 + k * 0.031), MAT_SHELF_BOOKS, bevel=0.002, rot=(0, 0, rng.uniform(-0.08, 0.08)), uv_rect=(u0 + 0.002, 0.02, u0 + 1 / 16 - 0.002, 0.98))
            continue
        if si == 2 and bay == 1:
            import_cc0("book_encyclopedia_set_01", 0.25, (BC_X - 0.01, (ys + ye) * 0.5, zb), rot_z=-math.pi * 0.5)
            continue
        if si == 4 and bay == 1:
            # TOP SHELF (old porcelain vase slot): Crouched predatory Demogorgon bronze statue + dual Lamps-OFF crimson niche rig!
            _, DEMO_RIFT_LIGHTS = P2.build_demogorgon_statue(scene, (BC_X - 0.02, ye - 0.16, zb), -1.18, PROP_MATS, add_light)
            for k in range(4):
                u0 = ((k * 4 + 1) % 16) / 16.0
                HDP._add_box(scene, f"BC_TopH_{k}", (0.18, 0.23, 0.028), (BC_X - 0.01, ys + 0.18, zb + 0.014 + k * 0.029), MAT_SHELF_BOOKS, bevel=0.002, rot=(0, 0, rng.uniform(-0.08, 0.08)), uv_rect=(u0 + 0.002, 0.02, u0 + 1 / 16 - 0.002, 0.98))
            continue
        cy, bi = ys + 0.015, 0
        while cy < ye - 0.05:
            th, bh, bd = rng.uniform(0.024, 0.044), rng.uniform(0.20, 0.285), rng.uniform(0.17, 0.22)
            tilt = -0.14 if (bi == 6 and cy + 0.09 < ye) else 0.0
            if tilt:
                cy += 0.032
            u0 = ((si * 5 + bay * 7 + bi) % 16) / 16.0
            HDP._add_box(scene, f"BC_B_{si}_{bay}_{bi}", (bd, th, bh), (BC_X - 0.01 + rng.uniform(-0.015, 0.015), cy + th * 0.5, zb + bh * 0.5), MAT_SHELF_BOOKS, bevel=0.0022, rot=(tilt, 0, 0), uv_rect=(u0 + 0.002, 0.02, u0 + 1 / 16 - 0.002, 0.98))
            cy += th + rng.uniform(0.002, 0.005)
            bi += 1

# 6.2 Right-Front Reading Corner: Cognac Lounge Chair + Curled Sleeping Orange-White Cat + Fixed Side Table (Zero Clipping!) + Huashan Sunrise Frame!
lounge_meshes = import_cc0("mid_century_lounge_chair", 0.86, (1.36, -1.26, FLOOR_Z), rot_z=-2.28)
bpy.context.view_layer.update()

# Seat real 19.4k-tri CC0 curled sleeping orange-white tabby cat centered cleanly on cognac leather lounge cushion (clear of front armrest!)
cat_xy = (1.24, -1.15)
seat_z = FLOOR_Z + 0.34
if lounge_meshes:
    chair_o = lounge_meshes[0]
    inv_m = chair_o.matrix_world.inverted()
    orig_w = Vector((cat_xy[0], cat_xy[1], 0.40))
    dir_w = Vector((0.0, 0.0, -1.0))
    orig_l = inv_m @ orig_w
    dir_l = (inv_m.to_3x3() @ dir_w).normalized()
    hit, loc_l, norm_l, _ = chair_o.ray_cast(orig_l, dir_l)
    if hit:
        loc_w = chair_o.matrix_world @ loc_l
        seat_z = loc_w.z
        print(f"[CAT SEAT RAYCAST] Exact leather cushion Z = {seat_z:.4f}m", flush=True)
CAT_GLB = RAW_MDL / "sleeping_cat" / "sleeping_curled_cat.glb"
# Centered nicely on cushion with gentle 3/4 yaw (-0.76) so sleeping face, upright ears, white bib/paws & striped tail clear wooden armrest!
P2.build_realistic_cc0_sleeping_cat(scene, CAT_GLB, (cat_xy[0], cat_xy[1], seat_z - 0.004), rot_euler=(0.05, 0.09, -0.76), target_length=0.39)

# Side table shifted 10 cm along -Y (`-0.70 -> -0.80`) so standing Huashan frame has ZERO clipping with bookcase `BC_SideF` (`y = -0.527`)!
import_cc0("side_table_01", 0.58, (1.85, -0.80, FLOOR_Z), rot_z=0.10)
P2.build_huashan_standing_frame(scene, (1.84, -0.69, FLOOR_Z + 0.58), -0.84, PROP_MATS)
for k in range(3):
    u0 = ((2 + k * 4) % 16) / 16.0
    HDP._add_box(scene, f"SideBk_{k}", (0.19, 0.24, 0.029), (1.82, -0.88, FLOOR_Z + 0.595 + k * 0.030), MAT_SHELF_BOOKS, bevel=0.002, rot=(0, 0, 0.14 - k * 0.11), uv_rect=(u0 + 0.002, 0.02, u0 + 1 / 16 - 0.002, 0.98))

# Large classical celestial star chart above lounge chair (retained!)
HDP._add_box(scene, "LoungeArt_Frame", (0.032, 1.12, 0.72), (WALL_R_X - 0.016, -1.16, 0.78), MAT_DARK_WOOD, bevel=0.006)
HDP._add_box(scene, "LoungeArt_Gold", (0.034, 1.05, 0.65), (WALL_R_X - 0.018, -1.16, 0.78), MAT_BRASS, bevel=0.002)
HDP._add_box(scene, "LoungeArt_Canvas", (0.010, 1.01, 0.61), (WALL_R_X - 0.032, -1.16, 0.78), MAT_LOUNGE_ART, uv_rect=(0, 0, 1, 1))

# Standing Warm Linen Floor Lamps (upgraded with fine top & bottom brushed-brass shade trim rings!)
def add_floor_lamp(prefix: str, x: float, y: float):
    HDP._add_cyl(scene, f"{prefix}_Base", 0.15, 0.14, 0.028, (x, y, FLOOR_Z + 0.014), MAT_BRASS, verts=32)
    HDP._add_cyl(scene, f"{prefix}_Pole", 0.012, 0.010, 1.80, (x, y, FLOOR_Z + 0.91), MAT_BRASS, verts=20)
    HDP._add_cyl(scene, f"{prefix}_Shade", 0.22, 0.17, 0.33, (x, y, FLOOR_Z + 1.98), MAT_FLOOR_SHADE, verts=36, cap=False)
    HDP._add_cyl(scene, f"{prefix}_RimBot", 0.221, 0.220, 0.007, (x, y, FLOOR_Z + 1.816), MAT_BRASS, verts=36, cap=False)
    HDP._add_cyl(scene, f"{prefix}_RimTop", 0.171, 0.170, 0.007, (x, y, FLOOR_Z + 2.144), MAT_BRASS, verts=36, cap=False)
    return Vector((x, y, FLOOR_Z + 1.98))

FL_L = add_floor_lamp("FloorLamp_L", -1.58, 0.42)
FL_R = add_floor_lamp("FloorLamp_R", 1.88, -1.68)

# 6.3 LEFT WALL: "FOOTBALL × RUNNING × TOUR DE FRANCE" PRIVATE GLORY CORNER!
CRED_X, CRED_Y = -2.16, -0.54
_, bay_centers, CAB_TOP_Z, CAB_LIGHTS = P2.build_glass_shoe_cabinet(scene, (CRED_X, CRED_Y, FLOOR_Z), PROP_MATS, add_light)
WARM_LIGHTS.extend(CAB_LIGHTS)

SHOE_GLB = RAW_MDL / "khronos_shoe" / "MaterialsVariantsShoe.glb"
# Two whites flanking one blue: ZERO-CLIPPING stepped parallel collector showcase (3.4cm dark-walnut rear riser)!
P2.build_adidas_shoe_pair(scene, "Adios9", SHOE_GLB, MAT_SHOE_ADIOS9, "adios9", bay_centers[0], riser_mat=MAT_DARK_WOOD)
P2.build_adidas_shoe_pair(scene, "Pro4Hakone", SHOE_GLB, MAT_SHOE_PRO4, "pro4", bay_centers[1], riser_mat=MAT_DARK_WOOD)
P2.build_adidas_shoe_pair(scene, "Sen11Mint", SHOE_GLB, MAT_SHOE_SEN11, "sen11", bay_centers[2], riser_mat=MAT_DARK_WOOD)

# Cabinet Tabletop Three-Mass Golden Composition:
# Rotate Al Hilm cleanly so the bold Qatar2022 + crimson V-wings + Adidas + 心手相连 face camera with spotless crown!
P2.build_world_cup_ball(scene, "AlHilm2022", (CRED_X + 0.03, CRED_Y - 0.44, CAB_TOP_Z), 0.106, MAT_BALL_ALHILM, stand_mat=MAT_MON_CHASSIS, rot=(0.12, -0.06, -0.25))
P2.build_ballon_dor(scene, (CRED_X + 0.02, CRED_Y, CAB_TOP_Z), 0.08, PROP_MATS)
P2.build_cervelo_road_bike(scene, (CRED_X + 0.04, CRED_Y + 0.44, CAB_TOP_Z), -math.pi * 0.5 - 0.24, PROP_MATS)

# Floor beside shoe cabinet: shifted +16cm along +Y (`0.18 -> 0.34`) cleanly clear of desk armchair armrest!
# Oriented so Trionda Final's iconic 3-way junction (white/red Adidas + 26 World Cup Trophy + TRIONDA FINAL) aims straight at left gallery camera!
P2.build_world_cup_ball(scene, "Trionda2026", (-1.82, 0.34, FLOOR_Z), 0.112, MAT_BALL_TRIONDA, stand_mat=None, rot=(0.06, -0.10, 1.02))

# Left Wall Architectural Gallery Upgrade:
# 1) Subtle matching-ochre pre-war classical apartment wall paneling & dado rail (Left + Right bare walls)
P2.build_classical_wall_molding(scene, WALL_L_X, WALL_R_X, FLOOR_Z, MAT_PLASTER)
# 2) Tighter lowered picture ledge (-5.5cm) + enlarged (+10%) 3 hero prints + Bernabéu ticket + 21.1K medal
LEDGE_Z = CAB_TOP_Z + 0.315
P2.build_left_hero_picture_ledge(scene, WALL_L_X + 0.002, CRED_Y, LEDGE_Z, PROP_MATS)
# 3) Museum brushed-brass gallery picture light centered above the 3 hero prints (switches OFF with main lamps!)
_, PIC_LIGHT = P2.build_brass_gallery_picture_light(scene, WALL_L_X + 0.002, CRED_Y, LEDGE_Z + 0.685, PROP_MATS, add_light)
WARM_LIGHTS.append(PIC_LIGHT)
# 4) Tall sculpted architectural Fiddle-Leaf Fig in warm terracotta planter anchoring the left bare corner!
ficus_root = P2.build_tall_terracotta_ficus_tree(scene, (WALL_L_X + 0.30, CRED_Y - 0.96, FLOOR_Z), PROP_MATS)
ficus_root.scale = Vector((0.88, 0.88, 0.86))  # Trim slightly (~1.16m tall -> top around z=0.40m) so Personal PB frame floats cleanly above!
# 5) Enlarged Personal Half-Marathon PB Gallery Frame in Left Wall Bay 0 + Dedicated Compact Brushed-Brass Picture Light!
P2.build_personal_pb_left_wall_frame(scene, WALL_L_X + 0.002, -1.80, LEDGE_Z + 0.56, PROP_MATS, width=0.52, height=0.84)
_, PB_PIC_LIGHT = P2.build_brass_gallery_picture_light(
    scene, WALL_L_X + 0.002, -1.80, LEDGE_Z + 1.05, PROP_MATS, add_light,
    prefix="PBPicLight", shade_len=0.36, backplate_w=0.18,
    light_name="L_LeftPBPictureLight", energy=15.0,
)
WARM_LIGHTS.append(PB_PIC_LIGHT)
# 6) Left Wall Bay 2 (right panel beside 3 hero prints): Slim Deep-Walnut Life-Notes Pinboard with 6 pinned tactile life notes!
P2.build_left_wall_life_pinboard(scene, WALL_L_X + 0.002, 0.52, LEDGE_Z + 0.44, PROP_MATS, width=0.36, height=0.68)

# 6.4 Back-Left Wall (symmetrical to right-window REVERIE poster, lowered -4.5cm -> z=0.675 so all 4 tapes breathe cleanly inside 16:9!)
HDP.build_taped_wall_poster(scene, (-1.62, WALL_BACK_Y - 0.004, 0.675), PROP_MATS, width=0.40, height=0.53, prefix="Taped_GTA6", poster_mat_key="poster_gta6", seed=2.4)

# 6.5 Back-Right Wall: Upgraded Prussian Midnight Blue + Metallic Gold Foil Poster (z=0.675 -> 100% uncropped top masking tapes in 01_front_32deg!)
HDP.build_taped_wall_poster(scene, (1.395, WALL_BACK_Y - 0.004, 0.675), PROP_MATS, width=0.40, height=0.53, prefix="Taped_Reverie", poster_mat_key="taped_poster", seed=0.0)

# ==================== 7. 4TH-FLOOR EYE-LEVEL CLASSICAL RAINY MIDNIGHT STREET VISTA ====================

vista_mat = bpy.data.materials.new("Mat_ClassicalRain4FVista")
vista_mat.use_nodes = True
vnt = vista_mat.node_tree
vnt.nodes.clear()
v_out = vnt.nodes.new("ShaderNodeOutputMaterial")
v_em = vnt.nodes.new("ShaderNodeEmission")
v_em.inputs["Strength"].default_value = 0.88
v_tex = vnt.nodes.new("ShaderNodeTexImage")
v_tex.image = load_img(PUB_TEX / "classical_rain_4f_vista.webp", "sRGB")
v_mul = vnt.nodes.new("ShaderNodeMix")
v_mul.data_type = "RGBA"
v_mul.blend_type = "MULTIPLY"
v_mul.inputs["Factor"].default_value = 1.0
v_mul.inputs[7].default_value = (0.90, 0.95, 1.05, 1.0)
vnt.links.new(v_tex.outputs["Color"], v_mul.inputs[6])
vnt.links.new(v_mul.outputs[2], v_em.inputs["Color"])
vnt.links.new(v_em.outputs["Emission"], v_out.inputs["Surface"])

vista_obj = HDP._add_plane(scene, "HighRise_Backdrop", 5.8, 3.26, (WIN_CX + 0.06, WALL_BACK_Y + 2.85, WIN_CZ - 0.04), vista_mat, rot=(math.pi / 2, 0, 0))
vista_obj.visible_diffuse = False
vista_obj.visible_shadow = False
vista_obj.visible_glossy = False

# ==================== 8. LIGHTING RIG (PASS 3.1 WARM CHIAROSCURO + 3400K CABINET + SOLO SKY CANDLE) ====================

WARM_LIGHTS.append(add_light("L_DeskBulb", "POINT", tuple(SHADE_POS + shade_down * 0.028), 18.0, (1.0, 0.64, 0.26), size=0.045))
WARM_LIGHTS.append(add_light("L_DeskCone", "SPOT", tuple(SHADE_POS + shade_down * 0.062), 64.0, (1.0, 0.70, 0.34), size=0.070, rot=tuple(SHADE_ROT), spot_size=math.radians(88), spot_blend=0.72))

WARM_LIGHTS.append(add_light("L_FloorL_Glow", "POINT", (FL_L.x + 0.04, FL_L.y - 0.04, FL_L.z - 0.02), 26.0, (1.0, 0.65, 0.28), size=0.24))
WARM_LIGHTS.append(add_light("L_FloorL_Pool", "SPOT", (FL_L.x, FL_L.y, FL_L.z - 0.14), 56.0, (1.0, 0.69, 0.34), size=0.20, rot=(math.radians(18), math.radians(-20), 0), spot_size=math.radians(114), spot_blend=0.80))

WARM_LIGHTS.append(add_light("L_FloorR_Glow", "POINT", (FL_R.x - 0.06, FL_R.y + 0.06, FL_R.z - 0.02), 34.0, (1.0, 0.65, 0.28), size=0.26))
WARM_LIGHTS.append(add_light("L_FloorR_Pool", "SPOT", (FL_R.x, FL_R.y, FL_R.z - 0.14), 68.0, (1.0, 0.69, 0.34), size=0.22, rot=(math.radians(-18), math.radians(18), 0), spot_size=math.radians(116), spot_blend=0.80))

L_OVER = add_light("L_DeskSubtleFill", "AREA", (0.42, -0.34, 1.22), 18.0, (1.0, 0.72, 0.39), size=0.78, size_y=0.50, shape="RECTANGLE", rot=(math.radians(22), math.radians(-16), 0))
L_OVER.visible_camera = False
WARM_LIGHTS.append(L_OVER)
L_REAR = add_light("L_RearRoomWrap", "AREA", (0.0, -2.15, 1.25), 14.0, (1.0, 0.70, 0.36), size=1.40, size_y=0.90, shape="RECTANGLE", rot=(math.radians(78), 0, 0))
L_REAR.visible_camera = False
WARM_LIGHTS.append(L_REAR)

L_SH = add_light("L_ShelfGraze", "AREA", (1.26, 0.18, 1.32), 34.0, (1.0, 0.70, 0.36), size=0.36, size_y=1.35, shape="RECTANGLE", rot=(0, math.radians(-58), 0))
L_SH.visible_camera = False
WARM_LIGHTS.append(L_SH)

# Dedicated gentle gallery wash over Left Sports Shrine (toned slightly since Brass Picture Light now washes hero prints!)
WARM_LIGHTS.append(add_light("L_LeftGalWarm", "POINT", (-1.38, -0.58, 1.18), 18.0, (1.0, 0.72, 0.40), size=0.32))

# Cool Rain Window Rim Light (rot_x = -84 deg -> local -Z pours -Y INTO room!)
L_WIN = add_light("L_RainWindowCoolRim", "AREA", (WIN_CX, WALL_BACK_Y + 0.24, WIN_CZ), 16.0, (0.44, 0.66, 0.98), size=WIN_W - 0.10, size_y=WIN_H - 0.10, shape="RECTANGLE", rot=(math.radians(-84), 0, 0))
L_WIN.visible_camera = False

# ==================== 9. RENDER 6 MULTI-ANGLE STAGE 1 PERSONALIZED PREVIEWS ====================

cam_data = bpy.data.cameras.new("CinemaCam")
cam_data.lens_unit = "FOV"
cam_data.sensor_fit = "VERTICAL"
cam_obj = bpy.data.objects.new("CinemaCam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.color_depth = "8"

shots = [
    # 1. Primary Hero 32° Cinema Shot (Messi Mate cup, 80s Walkie-Talkie, new sticky note, Prussian blue `织梦者的墓场` poster, misty rain window!)
    ("01_front_32deg.png", 1600, 900, 72, 32.0, (-0.06, -1.94, 0.49), (0.08, 0.08, 0.25)),
    # 2. Right Lounge Orbit (Demogorgon + glowing Sky Candle Kid, zero-clipping Huashan sunrise frame, curled orange-white sleeping cat, walnut desk chair!)
    ("02_right_lounge.png", 1440, 810, 64, 38.0, (-1.42, -1.78, 0.66), (0.78, -0.32, 0.14)),
    # 3. Left Glory Corner Wide (3400K glass shoe cabinet + Al Hilm / Ballon d'Or / Cervélo bike + Trionda floor ball + 3 hero ledge + left-window PB `01:21:19` frame!)
    ("03_left_sports_shrine.png", 1440, 810, 64, 39.0, (1.26, -1.62, 0.60), (-0.96, -0.08, 0.24)),
    # 4. Macro Desk Closeup (80s walkie-talkie + Messi Mate cup + sticky note + keyboard + 4 books + glasses!)
    ("04_desk_closeup.png", 1440, 810, 64, 32.0, (-0.32, -1.28, 0.36), (-0.22, -0.02, 0.10)),
    # 5. Sports Glory Corner Closeup (Unobstructed bottom edge, Enlarged PB Frame + Brass Light + 3 Heroes + Bay 2 Pinboard!)
    ("05_sports_cabinet_closeup.png", 1440, 810, 64, 49.0, (0.34, -1.18, 0.54), (-2.12, -0.82, 0.44)),
    # 8. Lounge Cat & Huashan Closeup (slightly elevated so armrest clears the cute sleeping tabby cat & Huashan frame cleanly!)
    ("08_lounge_cat_closeup.png", 1280, 720, 56, 32.0, (0.08, -1.68, 0.25), (1.42, -1.08, -0.25)),
]

import os
ONLY_SHOTS = [s.strip() for s in os.environ.get("ONLY_SHOTS", "").split(",") if s.strip()]
EXTRA_DIAG_DIR = os.environ.get("EXTRA_DIAG_DIR", "").strip()

def _should_render(fname: str) -> bool:
    return (not ONLY_SHOTS) or any(fname.startswith(p) for p in ONLY_SHOTS)

for fname, rx, ry, samples, fov_deg, cpos, ctgt in shots:
    if not _should_render(fname):
        continue
    cam_data.angle = math.radians(fov_deg)
    cam_obj.location = Vector(cpos)
    cam_obj.rotation_euler = (Vector(ctgt) - Vector(cpos)).to_track_quat("-Z", "Y").to_euler()
    scene.render.resolution_x = rx
    scene.render.resolution_y = ry
    scene.cycles.samples = samples
    scene.render.filepath = str(OUT_DIR / fname)
    bpy.ops.render.render(write_still=True)
    print(f"[STAGE1-V2] Rendered {fname} ({rx}x{ry} @ {samples}spp)", flush=True)

if EXTRA_DIAG_DIR:
    diag_p = Path(EXTRA_DIAG_DIR)
    diag_p.mkdir(parents=True, exist_ok=True)
    for fname, rx, ry, samples, fov_deg, cpos, ctgt in [
        ("diag_v8_journal_pen.png", 1280, 720, 64, 26.0, (-0.34, -0.78, 0.25), (-0.36, -0.14, 0.03)),
        ("diag_v8_mat_books.png", 1280, 720, 64, 28.0, (0.24, -0.94, 0.30), (0.31, -0.02, 0.06)),
        ("diag_v8_pinboard.png", 1280, 720, 56, 32.0, (-0.72, -0.02, 0.78), (-2.40, 0.52, 0.78)),
        ("diag_v8_tomorrow_box.png", 1280, 720, 56, 30.0, (0.58, -0.68, -0.34), (1.68, -0.17, -0.56)),
    ]:
        cam_data.angle = math.radians(fov_deg)
        cam_obj.location = Vector(cpos)
        cam_obj.rotation_euler = (Vector(ctgt) - Vector(cpos)).to_track_quat("-Z", "Y").to_euler()
        scene.render.resolution_x = rx
        scene.render.resolution_y = ry
        scene.cycles.samples = samples
        scene.render.filepath = str(diag_p / fname)
        bpy.ops.render.render(write_still=True)
        print(f"[DIAG] Rendered {fname}", flush=True)

# 6. Lamps-OFF Cold Rainy Midnight State:
# Activate Demogorgon full-silhouette dual crimson niche rig + physically aligned cool lunar specular graze on gold-foil poster!
for wl in WARM_LIGHTS:
    wl.data.energy = 0.0
for em_mat in (MAT_SHADE_INNER, MAT_FLOOR_SHADE, MAT_CAB_LED):
    bsdf = next((n for n in em_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf and "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.0

# Turn ON Demogorgon's crimson throat rift + full silhouette bookcase niche rig ONLY in Lamps-OFF!
# Balanced slit emission (14.0) preserves all 5 petals & 40 teeth crisply, while inward front-key (4.5W) + overhead cubby
# back-rim (4.2W) reveal the entire crouched predatory silhouette, hunched spine, claws & shelf niche with ZERO poster bleed!
demo_bsdf = next((n for n in MAT_DEMO_RIFT.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
if demo_bsdf and "Emission Strength" in demo_bsdf.inputs:
    demo_bsdf.inputs["Emission Strength"].default_value = 14.0
if len(DEMO_RIFT_LIGHTS) >= 2:
    DEMO_RIFT_LIGHTS[0].data.energy = 7.4  # L_DemoThroatRift (inward front-body key revealing full crouched monster + shelf niche)
    DEMO_RIFT_LIGHTS[1].data.energy = 7.8  # L_DemoNicheWash (overhead bookcase crimson rim-halo matching Sky Kid cubby presence)

# Restrained warm-ivory starlight aura seeping from half-ajar `明日快递` parcel seam (0W when warm lamps are ON!)
tmw_bsdf = next((n for n in MAT_TMW_GLOW.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
if tmw_bsdf and "Emission Strength" in tmw_bsdf.inputs:
    tmw_bsdf.inputs["Emission Strength"].default_value = 16.0
if TOMORROW_SLIT_LIGHT is not None:
    TOMORROW_SLIT_LIGHT.data.energy = 5.6

L_WIN.data.energy = 68.0
L_WIN.data.color = (0.40, 0.62, 0.98)
L_COLD_FILL = add_light("L_ColdNightAmbient", "AREA", (0.0, -1.60, 1.45), 9.0, (0.36, 0.56, 0.92), size=2.2, size_y=1.6, shape="RECTANGLE", rot=(math.radians(22), 0, 0))
L_COLD_FILL.visible_camera = False
# Physically aligned cool rainy moonlight reflection lobe aimed straight at back-right gold-foil poster (0 emission!)
_moon_pos = Vector((1.56, -0.44, 0.90))
_poster_pos = Vector((1.395, WALL_BACK_Y - 0.004, 0.675))
_moon_rot = (_poster_pos - _moon_pos).to_track_quat("-Z", "Y").to_euler()
L_FOIL_MOON = add_light("L_PosterLunarGraze", "SPOT", tuple(_moon_pos), 12.0, (0.70, 0.84, 1.0), size=0.28, rot=tuple(_moon_rot), spot_size=math.radians(44), spot_blend=0.88)
L_FOIL_MOON.visible_camera = False
scene.view_settings.exposure = 0.05

# Render Lamps-OFF Primary 32° + Lamps-OFF Right Lounge (verify Demogorgon full silhouette + Sky Kid warm glow + clean poster foil!)
for fname, rx, ry, samples, fov_deg, cpos, ctgt in [
    ("06_lamps_off_rain.png", 1600, 900, 64, 32.0, (-0.06, -1.94, 0.49), (0.08, 0.08, 0.25)),
    ("07_lamps_off_right_candle.png", 1440, 810, 56, 38.0, (-1.42, -1.78, 0.66), (0.78, -0.32, 0.14)),
]:
    if not _should_render(fname):
        continue
    cam_data.angle = math.radians(fov_deg)
    cam_obj.location = Vector(cpos)
    cam_obj.rotation_euler = (Vector(ctgt) - Vector(cpos)).to_track_quat("-Z", "Y").to_euler()
    scene.render.resolution_x = rx
    scene.render.resolution_y = ry
    scene.cycles.samples = samples
    scene.render.filepath = str(OUT_DIR / fname)
    bpy.ops.render.render(write_still=True)
    print(f"[STAGE1-V2] Rendered {fname} (Lamps-OFF Cold Rainy State!)", flush=True)

if EXTRA_DIAG_DIR:
    diag_p = Path(EXTRA_DIAG_DIR)
    for fname, rx, ry, samples, fov_deg, cpos, ctgt in [
        ("diag_v8_tomorrow_box_dark.png", 1280, 720, 56, 30.0, (0.58, -0.68, -0.34), (1.68, -0.17, -0.56)),
    ]:
        cam_data.angle = math.radians(fov_deg)
        cam_obj.location = Vector(cpos)
        cam_obj.rotation_euler = (Vector(ctgt) - Vector(cpos)).to_track_quat("-Z", "Y").to_euler()
        scene.render.resolution_x = rx
        scene.render.resolution_y = ry
        scene.cycles.samples = samples
        scene.render.filepath = str(diag_p / fname)
        bpy.ops.render.render(write_still=True)
        print(f"[DIAG] Rendered {fname}", flush=True)

print("[STAGE1-V2 COMPLETE] All personalized lookdev stills rendered cleanly!", flush=True)

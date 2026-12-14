"""Stage 2 Cycles OptiX Dual-Lightmap Bake + Layered GLB Export for Stage 1 V8 Study.

Runs cleanly atop the locked Stage 1 V8 scene (`lookdev_stage1_v2.py` lines 1..1378)
WITHOUT modifying `baselines/stage1_v8/` or `ljwen-site/`.

Produces:
  1. Dual 2048x2048 power-encoded HDR Cycles OptiX Lightmaps (MAX_SCALE=5.0, GAMMA=2.6):
     - `stage2_lm_room_warm.png` / `stage2_lm_room_cold.png` (Atlas A: Room architecture & wings)
     - `stage2_lm_hero_warm.png` / `stage2_lm_hero_cold.png` (Atlas B: Hero desk, bookcase statues, cat, box)
  2. Three layered glTF 2.0 binary exports ready for `@gltf-transform` Meshopt + WebP packing:
     - `stage2_room_raw.glb`    (Static architecture + left glory corner + right lounge/bookcase shell, UV1=Atlas A)
     - `stage2_hero_raw.glb`    (High-texel desk & bookcase hero zone with movable pivots intact, UV1=Atlas B)
     - `stage2_dynamic_raw.glb` (Pure real-time PBR props that translate/spin freely: spectacles, Trionda ball, bike rear wheel)
  3. `stage2_manifest.json` with exact Three.js-space (X, Z, -Y) world centers & bounds for every interactive target!
"""
import json
import math
import os
import sys
import time
from pathlib import Path
import numpy as np

import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

t_start = time.time()

BLENDER_DIR = Path(__file__).resolve().parent
ROOT = BLENDER_DIR.parent
RAW_TEX = ROOT / "raw-assets" / "tex"
PROP_TEX_V2 = BLENDER_DIR / "prop_tex_v2"
BAKE_TMP = BLENDER_DIR / "stage2_tmp"
BAKE_TMP.mkdir(parents=True, exist_ok=True)

# ==================== 1. BUILD EXACT STAGE 1 V8 SCENE IN MEMORY ====================
print("[STAGE2] Executing exact Stage 1 V8 scene construction...", flush=True)
os.environ["ONLY_SHOTS"] = "SKIP_ALL_RENDER"
src_path = BLENDER_DIR / "lookdev_stage1_v2.py"
src_text = src_path.read_text(encoding="utf-8")
cut_marker = "# ==================== 9. RENDER"
cut_idx = src_text.index(cut_marker)
scene_code = src_text[:cut_idx]
ns = {"__file__": str(src_path.resolve())}
exec(compile(scene_code, str(src_path), "exec"), ns)

scene = bpy.context.scene
WARM_LIGHTS = ns["WARM_LIGHTS"]
L_WIN = ns["L_WIN"]
DEMO_RIFT_LIGHTS = ns["DEMO_RIFT_LIGHTS"]
TOMORROW_SLIT_LIGHT = ns["TOMORROW_SLIT_LIGHT"]
MAT_SHADE_INNER = ns["MAT_SHADE_INNER"]
MAT_FLOOR_SHADE = ns["MAT_FLOOR_SHADE"]
MAT_CAB_LED = ns["MAT_CAB_LED"]
MAT_DEMO_RIFT = ns["MAT_DEMO_RIFT"]
MAT_TMW_GLOW = ns["MAT_TMW_GLOW"]
WALL_BACK_Y = ns["WALL_BACK_Y"]
add_light = ns["add_light"]

bpy.context.view_layer.update()
print(f"[STAGE2] V8 scene loaded in {time.time() - t_start:.1f}s ({len([o for o in bpy.data.objects if o.type=='MESH'])} meshes)", flush=True)

# ==================== 1.5 REPLACE SHOES WITH SCULPTED ADIZERO, FIX SPECTACLES & CLEAN MODIFIERS ====================
# 0) Replace distorted Khronos casual shoes with anatomically sculpted Adidas Adizero super-shoes
#    (`Adios 9`, `Adios Pro 4 Hakone`, `Takumi Sen 11`) matching the 3 real Adidas reference photos!
sys.path.insert(0, str(BLENDER_DIR))
import stage2_shoe_sculpt as SHOE_SCULPT
replaced_shoes = SHOE_SCULPT.replace_stage1_shoes_with_sculpted_adizero(scene, PROP_TEX_V2, RAW_TEX)
print(f"[STAGE2] Replaced {len(replaced_shoes)} shoes with sculpted Adidas Adizero super-shoes!", flush=True)

# 0.5) Split silicone nose pads off `Mat_CrystalClearLens` on `round_spectacles` (size-invariant island split)
#      so Three.js optical lens shader NEVER covers nose pads or punches transparent holes through the frame!
spec_mesh_obj = bpy.data.objects.get("round_spectacles")
if spec_mesh_obj and spec_mesh_obj.type == "MESH":
    me_sp = spec_mesh_obj.data
    lens_slot = next((i for i, m in enumerate(me_sp.materials) if m and ("CrystalClearLens" in m.name or "glass" in m.name.lower())), None)
    if lens_slot is not None:
        mat_pad = bpy.data.materials.get("Mat_SpectaclesNosePad") or bpy.data.materials.new("Mat_SpectaclesNosePad")
        mat_pad.use_nodes = True
        bsdf_p = next((n for n in mat_pad.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf_p:
            bsdf_p.inputs["Base Color"].default_value = (0.74, 0.68, 0.58, 1.0)
            bsdf_p.inputs["Roughness"].default_value = 0.36
            if "Alpha" in bsdf_p.inputs:
                bsdf_p.inputs["Alpha"].default_value = 0.42
        try:
            mat_pad.blend_method = "BLEND"
        except Exception:
            pass
        me_sp.materials.append(mat_pad)
        pad_slot = len(me_sp.materials) - 1

        bm_sp = bmesh.new()
        bm_sp.from_mesh(me_sp)
        mfaces = [f for f in bm_sp.faces if f.material_index == lens_slot]
        visited = set()
        islands = []
        for f in mfaces:
            if f in visited:
                continue
            stack = [f]
            isl = []
            while stack:
                cur = stack.pop()
                if cur in visited:
                    continue
                visited.add(cur)
                isl.append(cur)
                for e in cur.edges:
                    for nf in e.link_faces:
                        if nf.material_index == lens_slot and nf not in visited:
                            stack.append(nf)
            xs = [v.co.x for ff in isl for v in ff.verts]
            ys = [v.co.y for ff in isl for v in ff.verts]
            zs = [v.co.z for ff in isl for v in ff.verts]
            span = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
            islands.append((span, isl))
        if islands:
            max_span = max(sp for sp, _ in islands)
            pad_faces = 0
            for sp, isl in islands:
                if sp < max_span * 0.45:
                    for ff in isl:
                        ff.material_index = pad_slot
                        pad_faces += 1
            bm_sp.to_mesh(me_sp)
            me_sp.update()
            print(f"[STAGE2] Split {pad_faces} nose-pad faces into Mat_SpectaclesNosePad (max lens span={max_span:.4f})", flush=True)
        bm_sp.free()

    # V11/V12: Also split inner metal nose-pad wire arms/cups/screws (`span < 0.009, |cx| < 0.018`) off mat[0]
    # into `Mat_SpectaclesNoseArm` (unlink Roughness & give distinct Metallic/Roughness factors so `@gltf-transform dedup()`
    # NEVER merges it back into `round_spectacles` -> hidden 100% cleanly on camera-worn rig!).
    if len(me_sp.materials) > 0 and me_sp.materials[0]:
        mat_arm = me_sp.materials[0].copy()
        mat_arm.name = "Mat_SpectaclesNoseArm"
        if mat_arm.use_nodes and mat_arm.node_tree:
            nt_a = mat_arm.node_tree
            bsdf_arm = next((n for n in nt_a.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf_arm:
                for lnk in list(bsdf_arm.inputs["Roughness"].links):
                    nt_a.links.remove(lnk)
                for lnk in list(bsdf_arm.inputs["Metallic"].links):
                    nt_a.links.remove(lnk)
                bsdf_arm.inputs["Roughness"].default_value = 0.315
                bsdf_arm.inputs["Metallic"].default_value = 0.82
        me_sp.materials.append(mat_arm)
        arm_slot = len(me_sp.materials) - 1
        bm_arm = bmesh.new()
        bm_arm.from_mesh(me_sp)
        m0_faces = [f for f in bm_arm.faces if f.material_index == 0]
        vis0 = set()
        arm_faces = 0
        for f in m0_faces:
            if f in vis0:
                continue
            st = [f]
            isl = []
            while st:
                cur = st.pop()
                if cur in vis0:
                    continue
                vis0.add(cur)
                isl.append(cur)
                for e in cur.edges:
                    for nf in e.link_faces:
                        if nf.material_index == 0 and nf not in vis0:
                            st.append(nf)
            xs = [v.co.x for ff in isl for v in ff.verts]
            ys = [v.co.y for ff in isl for v in ff.verts]
            zs = [v.co.z for ff in isl for v in ff.verts]
            span = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
            cx = 0.5 * (min(xs) + max(xs))
            if span < 0.009 and abs(cx) < 0.018:
                for ff in isl:
                    ff.material_index = arm_slot
                    arm_faces += 1
        bm_arm.to_mesh(me_sp)
        me_sp.update()
        bm_arm.free()
        print(f"[STAGE2-V11] Split {arm_faces} inner nose-pad metal arm faces into Mat_SpectaclesNoseArm", flush=True)

# 0.6) V11 DESK SPECTACLES REPOSITIONING (clear 100% of me@ljwen.com & GitHub hitboxes on Folio Reply Card!)
spec_parent_v11 = bpy.data.objects.get("CC0_round_spectacles")
if spec_parent_v11:
    spec_parent_v11.location = Vector((0.382, -0.312, 0.0075))
    spec_parent_v11.rotation_euler = Euler((0.0, 0.0, 0.16), "XYZ")
    spec_parent_v11.scale = spec_parent_v11.scale * 0.86
    bpy.context.view_layer.update()
    print("[STAGE2-V11] Repositioned CC0_round_spectacles cleanly below Reply Card links", flush=True)

# 0.65) V11 ARCHITECTURAL & UV FIXES:
#   1) Eliminate 5cm coplanar Z-fighting overlap between Wall_Back_Top/Wall_Back_Bot and Wall_Back_L/R!
WIN_X0_V11, WIN_X1_V11 = float(ns["WIN_X0"]), float(ns["WIN_X1"])
for wname in ("Wall_Back_Top", "Wall_Back_Bot"):
    wobj = bpy.data.objects.get(wname)
    if wobj and wobj.type == "MESH":
        mw = wobj.matrix_world
        mwi = mw.inverted()
        for v in wobj.data.vertices:
            wp = mw @ v.co
            clamped_x = max(WIN_X0_V11 + 0.0004, min(WIN_X1_V11 - 0.0004, wp.x))
            if abs(clamped_x - wp.x) > 1e-6:
                wp.x = clamped_x
                v.co = mwi @ wp
        wobj.data.update()
print(f"[STAGE2-V11] Trimmed Wall_Back_Top & Wall_Back_Bot strictly inside [{WIN_X0_V11:.4f}, {WIN_X1_V11:.4f}] -> ZERO Z-fighting!", flush=True)

#   2) Fix horizontally mirrored UV on right-wall classical star chart (`LoungeArt_Canvas`) so Latin title reads L->R!
la_v11 = bpy.data.objects.get("LoungeArt_Canvas")
if la_v11 and la_v11.type == "MESH" and la_v11.data.uv_layers:
    uv_la = la_v11.data.uv_layers[0].data
    for loop_uv in uv_la:
        loop_uv.uv.x = 1.0 - loop_uv.uv.x
    la_v11.data.update()
    print("[STAGE2-V11] Corrected horizontal UV mirror on LoungeArt_Canvas (Planisphaerium Coeleste)", flush=True)

#   3) Architectural closure on Wall_Rear (dark walnut baseboard + matching pre-war classical wainscoting)
#      + Q1-A Runner x Vinyl Heritage Side Console under the 01:21:19 Half-Marathon PB frame!
HDP_V11 = ns["HDP"]
FLOOR_Z_V11 = float(ns["FLOOR_Z"])
WALL_L_X_V11 = float(ns["WALL_L_X"])
WALL_R_X_V11 = float(ns["WALL_R_X"])
WALL_REAR_Y_V11 = float(ns["WALL_REAR_Y"])
MAT_PLASTER_V11 = bpy.data.materials.get("Mat_WarmOchrePlaster") or ns["MAT_PLASTER"]
MAT_DARK_WOOD_V11 = bpy.data.materials.get("Mat_WarmWalnutFurniture") or ns["MAT_DARK_WOOD"]
MAT_HOME_OAK_V11 = bpy.data.materials.get("Mat_HomeHoneyOak") or MAT_DARK_WOOD_V11
MAT_BRASS_V11 = bpy.data.materials.get("Mat_AgedBrass") or ns["MAT_BRASS"]
MAT_LINEN_V11 = bpy.data.materials.get("Mat_RawOatmealLinen")

HDP_V11._add_box(scene, "Trim_Base_Rear", (4.80, 0.024, 0.13), (-0.02, WALL_REAR_Y_V11 + 0.012, FLOOR_Z_V11 + 0.065), MAT_DARK_WOOD_V11, bevel=0.004)
dado_z_v11 = FLOOR_Z_V11 + 0.88
mold_root_v11 = bpy.data.objects.get("Arch_WallMolding_Root")
HDP_V11._add_box(scene, "Mold_Rear_Dado", (4.74, 0.018, 0.036), (-0.02, WALL_REAR_Y_V11 + 0.009, dado_z_v11), MAT_PLASTER_V11, bevel=0.004, parent=mold_root_v11)

def _add_rear_rect_frame(prefix, x0, x1, z0, z1, bar=0.022, depth=0.011):
    yc = WALL_REAR_Y_V11 + depth * 0.5
    xm = (x0 + x1) * 0.5
    zm = (z0 + z1) * 0.5
    wx = abs(x1 - x0)
    wz = abs(z1 - z0)
    HDP_V11._add_box(scene, f"{prefix}_T", (wx, depth, bar), (xm, yc, z1 - bar * 0.5), MAT_PLASTER_V11, bevel=0.0025, parent=mold_root_v11)
    HDP_V11._add_box(scene, f"{prefix}_B", (wx, depth, bar), (xm, yc, z0 + bar * 0.5), MAT_PLASTER_V11, bevel=0.0025, parent=mold_root_v11)
    HDP_V11._add_box(scene, f"{prefix}_L", (bar, depth, wz - bar * 2), (x0 + bar * 0.5, yc, zm), MAT_PLASTER_V11, bevel=0.0025, parent=mold_root_v11)
    HDP_V11._add_box(scene, f"{prefix}_R", (bar, depth, wz - bar * 2), (x1 - bar * 0.5, yc, zm), MAT_PLASTER_V11, bevel=0.0025, parent=mold_root_v11)

for bi, (xa, xb) in enumerate([(-2.26, -0.96), (-0.78, 0.74), (0.92, 2.22)]):
    _add_rear_rect_frame(f"Mold_Rear_Up_{bi}", xa, xb, dado_z_v11 + 0.12, 1.98, bar=0.022, depth=0.011)
    _add_rear_rect_frame(f"Mold_Rear_Lo_{bi}", xa, xb, FLOOR_Z_V11 + 0.22, dado_z_v11 - 0.10, bar=0.020, depth=0.010)

# Build Q1-A Runner x Vinyl Heritage Side Console under 01:21:19 PB photo (x=-2.18, y=-2.06, z=FLOOR_Z)
vc_root = bpy.data.objects.new("Hero_VinylConsole_Root", None)
scene.collection.objects.link(vc_root)
vc_root.location = Vector((-2.18, -2.06, FLOOR_Z_V11))

vc_depth = 0.36   # X span: -2.36 .. -2.00 (6cm clear of left wall, matches shoe cabinet plane!)
vc_width = 0.64   # Y span: -2.38 .. -1.74 (14cm clear of rear wall, 8cm clear of ficus pot!)
vc_leg_h = 0.14
vc_box_h = 0.42   # internal vinyl storage ~37cm tall (fits 31.2cm 12" LP sleeves cleanly!)
vc_top_z = vc_leg_h + vc_box_h  # 0.56m -> world Z = -0.20m (well below dado +0.12 & PB frame +0.487!)

# 4 tapered walnut legs with brushed-brass bottom ferrules
for lx in (-vc_depth * 0.40, vc_depth * 0.40):
    for ly in (-vc_width * 0.43, vc_width * 0.43):
        HDP_V11._add_cyl(scene, f"VinylConsole_Leg_{lx:.2f}_{ly:.2f}", 0.014, 0.019, vc_leg_h - 0.028, (lx, ly, 0.028 + (vc_leg_h - 0.028) * 0.5), MAT_DARK_WOOD_V11, verts=16, parent=vc_root)
        HDP_V11._add_cyl(scene, f"VinylConsole_Ferrule_{lx:.2f}_{ly:.2f}", 0.012, 0.0145, 0.030, (lx, ly, 0.015), MAT_BRASS_V11, verts=16, parent=vc_root)

# Walnut carcase (bottom plinth, back panel, 2 outer cheeks, center divider) + warm honey-oak beveled top slab!
HDP_V11._add_box(scene, "VinylConsole_Bottom", (vc_depth, vc_width, 0.022), (0.0, 0.0, vc_leg_h + 0.011), MAT_DARK_WOOD_V11, bevel=0.003, parent=vc_root)
HDP_V11._add_box(scene, "VinylConsole_Back", (0.016, vc_width - 0.016, vc_box_h - 0.02), (-vc_depth * 0.5 + 0.008, 0.0, vc_leg_h + vc_box_h * 0.5), MAT_DARK_WOOD_V11, bevel=0.002, parent=vc_root)
HDP_V11._add_box(scene, "VinylConsole_SideL", (vc_depth - 0.006, 0.020, vc_box_h - 0.02), (0.002, -vc_width * 0.5 + 0.010, vc_leg_h + vc_box_h * 0.5), MAT_DARK_WOOD_V11, bevel=0.003, parent=vc_root)
HDP_V11._add_box(scene, "VinylConsole_SideR", (vc_depth - 0.006, 0.020, vc_box_h - 0.02), (0.002,  vc_width * 0.5 - 0.010, vc_leg_h + vc_box_h * 0.5), MAT_DARK_WOOD_V11, bevel=0.003, parent=vc_root)
HDP_V11._add_box(scene, "VinylConsole_Divider", (vc_depth - 0.024, 0.016, vc_box_h - 0.044), (-0.004, 0.0, vc_leg_h + vc_box_h * 0.5), MAT_DARK_WOOD_V11, bevel=0.002, parent=vc_root)
HDP_V11._add_box(scene, "VinylConsole_TopSlab", (vc_depth + 0.024, vc_width + 0.028, 0.024), (0.006, 0.0, vc_top_z + 0.012), MAT_HOME_OAK_V11, bevel=0.0045, parent=vc_root)
# Delicate brass horizontal gallery rail across lower front lip
HDP_V11._add_cyl(scene, "VinylConsole_FrontRail", 0.0036, 0.0036, vc_width - 0.04, (vc_depth * 0.45, 0.0, vc_leg_h + 0.072), MAT_BRASS_V11, verts=14, rot=(math.pi * 0.5, 0.0, 0.0), parent=vc_root)

# 14 Vintage 12" Vinyl LP Sleeves standing across the two bays (cohesive classical palette!)
lp_palette = [
    ("Mat_LPSleeve_Terra",   (0.46, 0.16, 0.11, 1.0)),
    ("Mat_LPSleeve_Prussian",(0.11, 0.19, 0.30, 1.0)),
    ("Mat_LPSleeve_Ochre",   (0.62, 0.45, 0.20, 1.0)),
    ("Mat_LPSleeve_Sage",    (0.18, 0.27, 0.19, 1.0)),
    ("Mat_LPSleeve_Cream",   (0.76, 0.70, 0.58, 1.0)),
    ("Mat_LPSleeve_Charcoal",(0.12, 0.11, 0.11, 1.0)),
    ("Mat_LPSleeve_Burgundy",(0.32, 0.10, 0.12, 1.0)),
]
lp_mats = []
for mnm, col in lp_palette:
    lm = bpy.data.materials.get(mnm) or bpy.data.materials.new(mnm)
    lm.use_nodes = True
    bsdf_lp = next((n for n in lm.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf_lp:
        bsdf_lp.inputs["Base Color"].default_value = col
        bsdf_lp.inputs["Roughness"].default_value = 0.58
    lp_mats.append(lm)

lp_y_slots = [
    (-0.270, 0.03), (-0.245, 0.02), (-0.222, 0.00), (-0.196, -0.02), (-0.170, -0.04), (-0.140, -0.06), (-0.108, -0.09),
    ( 0.048, 0.08), ( 0.078, 0.05), ( 0.106, 0.02), ( 0.132, 0.00), ( 0.158, -0.02), ( 0.186, -0.04), ( 0.222, -0.08),
]
lp_base_z = vc_leg_h + 0.022 + 0.156
for li, (ly_off, lean_x) in enumerate(lp_y_slots):
    is_feat = (li == 10)  # Proud interactive featured LP sleeve in right bay!
    nm = "VinylConsole_FeaturedLP" if is_feat else f"VinylConsole_LP_{li:02d}"
    x_pos = 0.028 if is_feat else (-0.004 + (li % 3) * 0.006)
    HDP_V11._add_box(
        scene, nm, (0.310, 0.0065, 0.312),
        (x_pos, ly_off, lp_base_z),
        lp_mats[li % len(lp_mats)],
        bevel=0.0012,
        rot=(lean_x, 0.0, 0.0),
        parent=vc_root,
    )

# Tabletop Curated Runner x Music Props on top of honey-oak slab (`z_top = vc_top_z + 0.024`)
z_top_vc = vc_top_z + 0.024
# 1) Brushed-brass catch-all finisher medal tray + golden medal disc + crimson lanyard loop
HDP_V11._add_cyl(scene, "VinylConsole_MedalTrayBase", 0.092, 0.082, 0.007, (0.015, 0.175, z_top_vc + 0.0035), MAT_BRASS_V11, verts=32, parent=vc_root)
HDP_V11._add_cyl(scene, "VinylConsole_MedalTrayRim", 0.094, 0.090, 0.014, (0.015, 0.175, z_top_vc + 0.009), MAT_BRASS_V11, verts=32, cap=False, parent=vc_root)
HDP_V11._add_cyl(scene, "VinylConsole_GoldMedal1", 0.029, 0.029, 0.005, (0.032, 0.162, z_top_vc + 0.010), MAT_BRASS_V11, verts=24, rot=(0.06, -0.05, 0.3), parent=vc_root)
HDP_V11._add_box(scene, "VinylConsole_MedalRibbon", (0.048, 0.022, 0.004), (-0.006, 0.192, z_top_vc + 0.009), lp_mats[0], bevel=0.001, rot=(0.0, 0.0, 0.42), parent=vc_root)
# 2) Cloth-bound Race Bib & Run Log Folio (Prussian navy + warm paper label)
HDP_V11._add_box(scene, "VinylConsole_BibBinder", (0.205, 0.255, 0.022), (0.008, -0.070, z_top_vc + 0.011), lp_mats[1], bevel=0.003, rot=(0.0, 0.0, -0.14), parent=vc_root)
HDP_V11._add_box(scene, "VinylConsole_BibLabel", (0.085, 0.125, 0.002), (0.012, -0.068, z_top_vc + 0.023), lp_mats[4], bevel=0.0005, rot=(0.0, 0.0, -0.14), parent=vc_root)
# 3) Softly folded warm woven throw stacked at rear-left corner
HDP_V11._add_box(scene, "VinylConsole_Throw1", (0.235, 0.165, 0.026), (-0.015, -0.228, z_top_vc + 0.013), MAT_LINEN_V11 or lp_mats[4], bevel=0.009, rot=(0.0, 0.0, 0.08), parent=vc_root)
HDP_V11._add_box(scene, "VinylConsole_Throw2", (0.215, 0.150, 0.022), (-0.010, -0.226, z_top_vc + 0.036), lp_mats[0], bevel=0.008, rot=(0.0, 0.0, 0.14), parent=vc_root)
print("[STAGE2-V11] Built Wall_Rear baseboard/wainscoting + Q1-A Hero_VinylConsole_Root (14 LPs + medal tray + bib binder)", flush=True)

# 0.68) V12 ARCHITECTURAL & HERO UPGRADES (Q1-A Alphabet Wall, Q2-A Brass Wind Chime, Q3-A Right Wall Starry Night + Antique Pendulum Clock):
import stage2_v12_builders as V12B
V12B.remodel_right_wall_v12(scene, ns, PROP_TEX_V2)
ALPHABET_WALL_MANIFEST = V12B.build_alphabet_fairy_wall_v12(scene, ns, PROP_TEX_V2)
V12B.build_astronomical_wind_chime_v12(scene, ns, PROP_TEX_V2)

# 0.69) V13 PRECISION REFINEMENTS (Q1-A Grounded Desk Ergonomics, Q2-A Physical Monitor Chin Controls, Q3-A 1.45x Cervélo + Rim Decals):
import stage2_v13_builders as V13B
V13B.upgrade_desk_ergonomics_v13(scene)
V13B.upgrade_monitor_chin_controls_v13(scene, ns)
V13B.upgrade_cervelo_bike_v13(scene, ns)

import stage2_v14_builders as V14B
V14B.upgrade_ballon_dor_v14(scene, ns, PROP_TEX_V2)
V14B.upgrade_cervelo_bike_v14(scene)

# 0.70) V15 PHASE B SPATIAL & GEOMETRY UPGRADES (B1-B6: Minimalist Bench, Lamp Clearances, Cervélo Drivetrain, Flat Mat, Cat Hollow!)
import stage2_v15_builders as V15B
V15B.run_all_v15_upgrades(scene, ns)
bpy.context.view_layer.update()

# 0.7) V10 FIXES ON TOP OF STAGE 1 V8 IN MEMORY (NEVER MODIFIES baselines/stage1_v8/):
#   A) Rebuild Mate_GourdBody & Mate_Virola with ZERO intersection, crisp sharp rim creases, and bright brushed alpaca-silver
#      material so Cycles lightmap baking NEVER bleeds black buried faces onto the cup lip!
mate_root_v10 = bpy.data.objects.get("Hero_MessiMate_Root")
if mate_root_v10:
    old_gourd = bpy.data.objects.get("Mate_GourdBody")
    old_virola = bpy.data.objects.get("Mate_Virola")
    mate_mat = old_gourd.data.materials[0] if (old_gourd and old_gourd.data.materials) else bpy.data.materials.get("Mat_MateCeramicMessi")
    if old_gourd:
        me_old = old_gourd.data
        bpy.data.objects.remove(old_gourd, do_unlink=True)
        if me_old.users == 0:
            bpy.data.meshes.remove(me_old)
    if old_virola:
        me_old = old_virola.data
        bpy.data.objects.remove(old_virola, do_unlink=True)
        if me_old.users == 0:
            bpy.data.meshes.remove(me_old)

    # Clean non-overlapping ceramic gourd body stopping cleanly at z = 0.0772 right beneath Virola base!
    gourd_prof = [
        (0.001, 0.0052),
        (0.029, 0.0052),
        (0.034, 0.0120),
        (0.043, 0.0280),
        (0.047, 0.0480),
        (0.045, 0.0660),
        (0.0405, 0.0772),
    ]
    z_min_g, z_max_g = gourd_prof[0][1], 0.0850  # preserve exact vertical UV alignment of chibi Messi artwork!
    g_mesh = bpy.data.meshes.new("Mate_GourdBody")
    g_obj = bpy.data.objects.new("Mate_GourdBody", g_mesh)
    scene.collection.objects.link(g_obj)
    bm_g = bmesh.new()
    segs_g = 56
    g_rings = []
    for r, z in gourd_prof:
        ring = [bm_g.verts.new((math.cos(2.0 * math.pi * s / segs_g) * r, math.sin(2.0 * math.pi * s / segs_g) * r, z)) for s in range(segs_g)]
        g_rings.append(ring)
    for ri in range(len(g_rings) - 1):
        r0, r1 = g_rings[ri], g_rings[ri + 1]
        for s in range(segs_g):
            s2 = (s + 1) % segs_g
            f = bm_g.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            f.smooth = True
    uv_g = bm_g.loops.layers.uv.new("UVMap")
    for f in bm_g.faces:
        us = []
        for loop in f.loops:
            co = loop.vert.co
            u = math.atan2(co.y, co.x) / (2.0 * math.pi) + 0.5
            v = (co.z - z_min_g) / max(1e-4, z_max_g - z_min_g)
            us.append((loop, u, v))
        if max(x[1] for x in us) - min(x[1] for x in us) > 0.5:
            us = [(l, u + 1.0 if u < 0.5 else u, v) for (l, u, v) in us]
        for l, u, v in us:
            l[uv_g].uv = (u, v)
    bm_g.to_mesh(g_mesh)
    bm_g.free()
    if mate_mat:
        g_obj.data.materials.append(mate_mat)
    g_obj.parent = mate_root_v10

    # Authentic bright brushed alpaca-silver Virola collar sitting cleanly ABOVE z=0.0770 & ABOVE yerba mound (ZERO buried black faces!)
    mat_virola = bpy.data.materials.get("Mat_MateSilverVirola") or bpy.data.materials.new("Mat_MateSilverVirola")
    mat_virola.use_nodes = True
    nt_v = mat_virola.node_tree
    nt_v.nodes.clear()
    out_v = nt_v.nodes.new("ShaderNodeOutputMaterial")
    bsdf_v = nt_v.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf_v.inputs["Base Color"].default_value = (0.87, 0.85, 0.81, 1.0)
    bsdf_v.inputs["Roughness"].default_value = 0.28
    bsdf_v.inputs["Metallic"].default_value = 0.62
    if "Coat Weight" in bsdf_v.inputs:
        bsdf_v.inputs["Coat Weight"].default_value = 0.16
        bsdf_v.inputs["Coat Roughness"].default_value = 0.18
    nt_v.links.new(bsdf_v.outputs["BSDF"], out_v.inputs["Surface"])

    # Outer collar band + rolled rounded lip + shallow upper inner rim (split normals between outer/top/inner so zero dark wrap!)
    virola_sections = [
        [(0.0406, 0.0770), (0.0413, 0.0825), (0.0418, 0.0884)],
        [(0.0418, 0.0884), (0.0405, 0.0906), (0.0385, 0.0912), (0.0365, 0.0900)],
        [(0.0365, 0.0900), (0.0355, 0.0865), (0.0350, 0.0830)],
    ]
    v_mesh = bpy.data.meshes.new("Mate_Virola")
    v_obj = bpy.data.objects.new("Mate_Virola", v_mesh)
    scene.collection.objects.link(v_obj)
    bm_v = bmesh.new()
    segs_v = 56
    for sec in virola_sections:
        s_rings = []
        for r, z in sec:
            s_rings.append([bm_v.verts.new((math.cos(2.0 * math.pi * s / segs_v) * r, math.sin(2.0 * math.pi * s / segs_v) * r, z)) for s in range(segs_v)])
        for ri in range(len(s_rings) - 1):
            r0, r1 = s_rings[ri], s_rings[ri + 1]
            for s in range(segs_v):
                s2 = (s + 1) % segs_v
                f = bm_v.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
                f.smooth = True
    uv_v = bm_v.loops.layers.uv.new("UVMap")
    for f in bm_v.faces:
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_v].uv = (math.atan2(co.y, co.x) / (2.0 * math.pi) + 0.5, (co.z - 0.077) * 28.0)
    bm_v.to_mesh(v_mesh)
    bm_v.free()
    v_obj.data.materials.append(mat_virola)
    v_obj.parent = mate_root_v10
    print("[STAGE2-V10] Rebuilt Mate_GourdBody & Mate_Virola (zero overlap + split sharp lip + alpaca silver)", flush=True)

#   B) Unlock full physical diegetic controls on `Hero_MiniHost_Root` (3 independent LEDs + hinge toggle pivots + rotary knob pivot + indicator!)
host_root_v10 = bpy.data.objects.get("Hero_MiniHost_Root")
if host_root_v10:
    Z0_H, FY_H = 0.013, -0.086
    HDP_MOD = ns["HDP"]
    # Add missing middle LED `Host_TogLed_1` and give each LED its own independent emissive material!
    if bpy.data.objects.get("Host_TogLed_1") is None:
        HDP_MOD._add_cyl(scene, "Host_TogLed_1", 0.0016, 0.0016, 0.002, (0.041, FY_H - 0.002, Z0_H + 0.051), bpy.data.materials.get("Mat_AmberStandbyLED"), verts=12, rot=(math.pi / 2, 0, 0), parent=host_root_v10)
    for ti in range(3):
        led_o = bpy.data.objects.get(f"Host_TogLed_{ti}")
        if led_o and led_o.type == "MESH":
            m_led = bpy.data.materials.new(f"Mat_HostLed_{ti}")
            m_led.use_nodes = True
            bsdf_l = next((n for n in m_led.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf_l:
                bsdf_l.inputs["Base Color"].default_value = (1.0, 0.72, 0.30, 1.0)
                bsdf_l.inputs["Roughness"].default_value = 0.18
                if "Emission Color" in bsdf_l.inputs:
                    bsdf_l.inputs["Emission Color"].default_value = (1.0, 0.66, 0.22, 1.0)
                    bsdf_l.inputs["Emission Strength"].default_value = 2.8 if ti != 1 else 0.15
            led_o.data.materials.clear()
            led_o.data.materials.append(m_led)

    # Create exact hinge pivots for all 3 brass toggle bats + rotary knob pivot + visual brass index marker!
    for ti, tx in enumerate([0.028, 0.041, 0.054]):
        bat_o = bpy.data.objects.get(f"Host_TogBat_{ti}")
        if bat_o:
            piv = bpy.data.objects.new(f"Host_TogPivot_{ti}", None)
            scene.collection.objects.link(piv)
            piv.parent = host_root_v10
            piv.location = Vector((tx, FY_H - 0.002, Z0_H + 0.036))
            bpy.context.view_layer.update()
            mw_b = bat_o.matrix_world.copy()
            bat_o.parent = piv
            bat_o.matrix_parent_inverse = piv.matrix_world.inverted()
            bat_o.matrix_world = mw_b

    knob_base = bpy.data.objects.get("Host_PwrKnobBase")
    knob_cap = bpy.data.objects.get("Host_PwrKnobCap")
    if knob_base and knob_cap:
        kpiv = bpy.data.objects.new("Host_KnobPivot", None)
        scene.collection.objects.link(kpiv)
        kpiv.parent = host_root_v10
        kpiv.location = Vector((0.068, FY_H - 0.0065, Z0_H + 0.038))
        bpy.context.view_layer.update()
        for ko in (knob_base, knob_cap):
            mw_k = ko.matrix_world.copy()
            ko.parent = kpiv
            ko.matrix_parent_inverse = kpiv.matrix_world.inverted()
            ko.matrix_world = mw_k
        # Tiny bright brushed-brass index pointer line on rotary knob face so turning is unmistakably visible!
        HDP_MOD._add_box(
            scene, "Host_KnobMarker", (0.0014, 0.0016, 0.0052),
            (0.0, -0.0066, 0.0032),
            bpy.data.materials.get("Mat_AgedBrass"),
            parent=kpiv,
        )
    print("[STAGE2-V10] Upgraded Hero_MiniHost_Root with 3 independent LEDs, hinge toggle pivots & rotary knob marker", flush=True)

#   C) Add crisp physical index marker on `TT_Knob` so turntable brass rotary control visually clicks!
tt_knob_v10 = bpy.data.objects.get("TT_Knob")
if tt_knob_v10:
    HDP_MOD = ns["HDP"]
    HDP_MOD._add_box(
        scene, "TT_KnobMarker", (0.0016, 0.0068, 0.0016),
        (0.0, -0.0042, 0.0074),
        bpy.data.materials.get("Mat_MonChassis") or tt_knob_v10.data.materials[0],
        parent=tt_knob_v10,
    )

#   D) Enrich copper desk lamp shade metallic specular polish to match Cycles `04_desk_closeup.png`!
m_copper_v10 = bpy.data.materials.get("Mat_EspressoCopperShade")
if m_copper_v10 and m_copper_v10.use_nodes:
    bsdf_c = next((n for n in m_copper_v10.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf_c:
        bsdf_c.inputs["Base Color"].default_value = (0.28, 0.075, 0.032, 1.0)
        bsdf_c.inputs["Roughness"].default_value = 0.25
        bsdf_c.inputs["Metallic"].default_value = 0.72
        if "Coat Weight" in bsdf_c.inputs:
            bsdf_c.inputs["Coat Weight"].default_value = 0.24
            bsdf_c.inputs["Coat Roughness"].default_value = 0.16

# 1) Strip Khronos KHR_materials_variants metadata so glTF exports cleanly without dead bloat
if hasattr(scene, "gltf2_KHR_materials_variants_variants"):
    scene.gltf2_KHR_materials_variants_variants.clear()
for me in bpy.data.meshes:
    if hasattr(me, "gltf2_variant_mesh_data"):
        me.gltf2_variant_mesh_data.clear()
    if hasattr(me, "gltf2_variant_default_materials"):
        me.gltf2_variant_default_materials.clear()
removed_phong = 0
for mat in list(bpy.data.materials):
    if mat.name.startswith("phong1SG"):
        bpy.data.materials.remove(mat, do_unlink=True)
        removed_phong += 1
print(f"[STAGE2] Cleared KHR_materials_variants & purged {removed_phong} Khronos phong1SG materials", flush=True)

# 2) Fix unapplied SOLIDIFY/SUBSURF modifiers BEFORE UV1 unwrap & Cycles bake:
#    - Remove SOLIDIFY on wall-flat thin sheets (`Pin_*_Mesh`, `TicketStub_Mesh`, `Curtain_Linen_*`) so Cycles
#      NEVER overwrites front-face UV1 pixels with pitch-black wall-facing back faces!
#    - Apply SUBSURF on `BdO_GoldBall` (smooth 24K mirror pillowed pentagons/hexagons!), `Sky_Cape`, `Sky_MushroomBobHair`,
#      and SOLIDIFY on ribbon/sash so exported geometry is silky-smooth with zero UV1 back-face collision!
REMOVE_SOLIDIFY_PREFIXES = ("Pin_", "TicketStub_", "Curtain_Linen_")
APPLY_MOD_NAMES = {
    "BdO_GoldBall",
    "Sky_Cape",
    "Sky_MushroomBobHair",
    "Ledge_MedalRibbonFlat",
    "Curtain_Linen_L_TiebackSash",
    "Curtain_Linen_R_TiebackSash",
}
mod_fixed = 0
for obj in list(bpy.data.objects):
    if obj.type != "MESH" or not obj.modifiers:
        continue
    if obj.name.startswith(REMOVE_SOLIDIFY_PREFIXES) and obj.name not in APPLY_MOD_NAMES:
        for mod in list(obj.modifiers):
            if mod.type == "SOLIDIFY":
                obj.modifiers.remove(mod)
                mod_fixed += 1
        # CRITICAL: Pinboard notes (`Pin_*_Mesh`) & `TicketStub_Mesh` sit on LEFT wall and MUST face +X into room!
        # `recalc_face_normals` on an open curled sheet flips normals to -X (wall-facing -> back-face culled & baked black!).
        if obj.name.startswith(("Pin_", "TicketStub_")) and len(obj.data.polygons) > 0:
            avg_nx = sum(p.normal.x for p in obj.data.polygons) / len(obj.data.polygons)
            if avg_nx < 0.0:
                obj.data.flip_normals()
                print(f"[STAGE2] Flipped inverted wall-facing normals (+X) on {obj.name}", flush=True)
    elif obj.name in APPLY_MOD_NAMES:
        for mod in list(obj.modifiers):
            if mod.type == "SUBSURF" and obj.name in ("Sky_Cape", "Sky_MushroomBobHair"):
                mod.levels = 1
                mod.render_levels = 1
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
                mod_fixed += 1
            except Exception as e:
                print(f"[STAGE2] Modifier apply skip {obj.name}/{mod.name}: {e}", flush=True)
print(f"[STAGE2] Cleaned/applied {mod_fixed} surface modifiers before UV1 unwrap", flush=True)

# ==================== 2. SURGICAL DECIMATION & ORPHAN PURGE ====================

DECIMATE_RULES = [
    ("potted_plant_02_dirt", 0.04),
    ("KB_SmoothCoiledCable", 0.12),
    ("book_encyclopedia_set_01_book", 0.22),
    ("Hero_SleepingTabbyCat", 0.85),
    ("Sky_CapeGoldHemTrim", 0.26),
    ("potted_plant_02_leaves", 0.56),
]

tris_before = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
decimated_cnt = 0
for obj in list(bpy.data.objects):
    if obj.type != "MESH" or not obj.data:
        continue
    ratio = None
    for prefix, r in DECIMATE_RULES:
        if obj.name.startswith(prefix):
            ratio = r
            break
    if ratio is not None and len(obj.data.polygons) > 300:
        mod = obj.modifiers.new("DecimateStage2", "DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = False
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
            decimated_cnt += 1
        except Exception as e:
            print(f"[STAGE2] Decimate skip {obj.name}: {e}", flush=True)

tris_after = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
print(f"[STAGE2] Decimated {decimated_cnt} heavy meshes: {tris_before:,} -> {tris_after:,} tris", flush=True)

# Purge unused packed shoe variant images (saves ~12MB of dead GLB bloat!)
used_imgs = set()
for mat in bpy.data.materials:
    if mat.users > 0 and mat.use_nodes and mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == "TEX_IMAGE" and n.image:
                used_imgs.add(n.image.name)
purged_imgs = 0
for img in list(bpy.data.images):
    if img.name not in used_imgs:
        bpy.data.images.remove(img)
        purged_imgs += 1
print(f"[STAGE2] Purged {purged_imgs} unused orphan images (kept {len(bpy.data.images)})", flush=True)

# ==================== 3. CLEAN PIVOT REORGANIZATION FOR REAL-TIME ANIMATION ====================


def reparent_keep_world(child, new_parent):
    if not child or not new_parent:
        return
    mw = child.matrix_world.copy()
    child.parent = new_parent
    child.matrix_parent_inverse = new_parent.matrix_world.inverted()
    child.matrix_world = mw


# 3.1 Magnifying glass rides atop top book (`Hero_StackBook_3` = 01 档案); bookmark rides with `Hero_StackBook_1` (03 思考)
b3 = bpy.data.objects.get("Hero_StackBook_3")
mag_root = bpy.data.objects.get("Hero_MagnifyingGlass_Root")
if b3 and mag_root:
    reparent_keep_world(mag_root, b3)

b1 = bpy.data.objects.get("Hero_StackBook_1")
bmk = bpy.data.objects.get("Hero_BookBookmark")
if b1 and bmk:
    reparent_keep_world(bmk, b1)

# 3.2 Turntable platter spin pivot & tonearm swing pivot!
tt_root = bpy.data.objects.get("Hero_Turntable_Root")
tt_platter = bpy.data.objects.get("TT_Platter")
tt_arm_base = bpy.data.objects.get("TT_ArmBase")
if tt_root and tt_platter:
    spin_pivot = bpy.data.objects.new("TT_SpinPivot", None)
    scene.collection.objects.link(spin_pivot)
    spin_pivot.parent = tt_root
    spin_pivot.location = tt_platter.location.copy()
    bpy.context.view_layer.update()
    for ch in list(tt_root.children):
        if ch.name in ("TT_Platter", "TT_Vinyl", "TT_LabelDisc", "TT_LabelArt", "TT_Spindle") or ch.name.startswith("TT_Groove_"):
            reparent_keep_world(ch, spin_pivot)

if tt_root and tt_arm_base:
    arm_pivot = bpy.data.objects.new("TT_ArmPivot", None)
    scene.collection.objects.link(arm_pivot)
    arm_pivot.parent = tt_root
    arm_pivot.location = Vector((tt_arm_base.location.x, tt_arm_base.location.y, 0.066))
    bpy.context.view_layer.update()
    for ch in list(tt_root.children):
        if ch.name in ("TT_ArmGimbal", "TT_Counterweight", "TT_ArmTube", "TT_Headshell", "TT_Cartridge"):
            reparent_keep_world(ch, arm_pivot)

# 3.3 Mate Bombilla straw wiggle pivot at entry point into yerba mate!
mate_root = bpy.data.objects.get("Hero_MessiMate_Root")
if mate_root:
    straw_pivot = bpy.data.objects.new("Mate_StrawPivot", None)
    scene.collection.objects.link(straw_pivot)
    straw_pivot.parent = mate_root
    straw_pivot.location = Vector((0.011, -0.002, 0.082))
    bpy.context.view_layer.update()
    for nm in ("Mate_Bombilla", "Mate_BombRing"):
        reparent_keep_world(bpy.data.objects.get(nm), straw_pivot)

bpy.context.view_layer.update()

# ==================== 4. BAKE PROCEDURAL HERO MATERIALS TO COMPACT TEXTURES ====================


def ensure_uv0(obj):
    if obj.type != "MESH" or not obj.data:
        return
    if len(obj.data.uv_layers) == 0:
        obj.data.uv_layers.new(name="UVMap")
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
        bpy.ops.object.mode_set(mode="OBJECT")


def bake_single_color_or_normal(objs, out_path: Path, res: int, bake_type="DIFFUSE", margin=6):
    """Bake pure albedo COLOR or tangent NORMAL for procedural Cycles shaders onto a compact PNG."""
    img = bpy.data.images.new(out_path.stem, width=res, height=res, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "sRGB" if bake_type == "DIFFUSE" else "Non-Color"
    temp_nodes = []
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        ensure_uv0(o)
        o.data.uv_layers[0].active = True
        o.select_set(True)
        for slot in o.material_slots:
            m = slot.material
            if m and m.use_nodes:
                nt = m.node_tree
                tn = nt.nodes.new("ShaderNodeTexImage")
                tn.image = img
                nt.nodes.active = tn
                temp_nodes.append((nt, tn))
    bpy.context.view_layer.objects.active = objs[0]
    scene.cycles.samples = 8
    scene.cycles.use_denoising = False
    scene.render.bake.margin = margin
    if bake_type == "DIFFUSE":
        scene.render.bake.use_pass_direct = False
        scene.render.bake.use_pass_indirect = False
        scene.render.bake.use_pass_color = True
        bpy.ops.object.bake(type="DIFFUSE")
    else:
        bpy.ops.object.bake(type="NORMAL")
    img.filepath_raw = str(out_path)
    img.file_format = "PNG"
    img.save()
    for nt, tn in temp_nodes:
        nt.nodes.remove(tn)
    bpy.data.images.remove(img)
    print(f"[PROC-BAKE] Saved {out_path.name} ({res}x{res} {bake_type})", flush=True)


print("[STAGE2] Baking procedural hero materials (cat fur, yerba mate, ficus leaf, Cervelo carbon, pot)...", flush=True)

# 4.1 Sleeping Orange-White Tabby Cat albedo + directional micro-fur normal map (1024px high-res!)
cat_obj = bpy.data.objects.get("Hero_SleepingTabbyCat")
CAT_ALBEDO_PATH = BAKE_TMP / "cat_tabby_v8_albedo.png"
CAT_NORMAL_PATH = BAKE_TMP / "cat_tabby_v8_normal.png"
if cat_obj:
    for slot in cat_obj.material_slots:
        m_cat = slot.material
        if m_cat and m_cat.use_nodes:
            for nd in m_cat.node_tree.nodes:
                if nd.type == "HUE_SAT":
                    nd.inputs["Saturation"].default_value = 1.34
                    nd.inputs["Value"].default_value = 0.80
                elif nd.type == "BUMP":
                    # Emphasize real directional short-fur micro-relief before baking to glTF normal map!
                    nd.inputs["Strength"].default_value = min(0.72, max(0.45, float(nd.inputs["Strength"].default_value) * 1.65))
    bake_single_color_or_normal([cat_obj], CAT_ALBEDO_PATH, 1024, "DIFFUSE", margin=10)
    bake_single_color_or_normal([cat_obj], CAT_NORMAL_PATH, 1024, "NORMAL", margin=10)

# 4.2 Yerba Mate crushed leaves & stems
mate_leaves = bpy.data.objects.get("Mate_YerbaLeaves")
MATE_ALBEDO_PATH = BAKE_TMP / "yerba_mate_v8_albedo.png"
MATE_NORMAL_PATH = BAKE_TMP / "yerba_mate_v8_normal.png"
if mate_leaves:
    ensure_uv0(mate_leaves)
    bake_single_color_or_normal([mate_leaves], MATE_ALBEDO_PATH, 256, "DIFFUSE", margin=6)
    bake_single_color_or_normal([mate_leaves], MATE_NORMAL_PATH, 256, "NORMAL", margin=6)

# 4.3 Ficus lyrata botanical veined leaf (bake 1 representative leaf, shared across all 53 leaves!)
ficus_leaf0 = bpy.data.objects.get("Ficus_Leaf_0")
FICUS_ALBEDO_PATH = BAKE_TMP / "ficus_leaf_v8_albedo.png"
FICUS_NORMAL_PATH = BAKE_TMP / "ficus_leaf_v8_normal.png"
if ficus_leaf0:
    bake_single_color_or_normal([ficus_leaf0], FICUS_ALBEDO_PATH, 256, "DIFFUSE", margin=6)
    bake_single_color_or_normal([ficus_leaf0], FICUS_NORMAL_PATH, 256, "NORMAL", margin=6)

# 4.4 Cervélo Yellow-to-Carbon Aero Frame tubes
bike_yellow_objs = [o for o in bpy.data.objects if o.type == "MESH" and any(s.material and s.material.name == "Mat_CerveloYellowCarbon" for s in o.material_slots)]
BIKE_ALBEDO_PATH = BAKE_TMP / "cervelo_frame_v8_albedo.png"
if bike_yellow_objs:
    # Smart-unwrap all yellow-carbon tubes into one shared UV0
    bpy.ops.object.select_all(action="DESELECT")
    for o in bike_yellow_objs:
        if len(o.data.uv_layers) == 0:
            o.data.uv_layers.new(name="UVMap")
        o.data.uv_layers[0].active = True
        o.select_set(True)
    bpy.context.view_layer.objects.active = bike_yellow_objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    bake_single_color_or_normal(bike_yellow_objs, BIKE_ALBEDO_PATH, 256, "DIFFUSE", margin=6)

# 4.5 Darkened terracotta pot of `potted_plant_02`
pot_obj = bpy.data.objects.get("potted_plant_02_pot")
POT_ALBEDO_PATH = BAKE_TMP / "plant_pot_v8_albedo.png"
if pot_obj:
    bake_single_color_or_normal([pot_obj], POT_ALBEDO_PATH, 512, "DIFFUSE", margin=6)

# ==================== 5. PARTITION SCENE INTO 3 LAYERS (ATLAS A, ATLAS B, DYNAMIC) ====================


def get_ancestor_names(obj):
    names = [obj.name]
    p = obj.parent
    while p:
        names.append(p.name)
        p = p.parent
    return names


EXCLUDE_FROM_EXPORT = {"Win_RealGlass", "HighRise_Backdrop"}
DYNAMIC_ROOTS = {
    "CC0_round_spectacles",
    "Ball_Trionda2026_Root",
    "Bike_RearWheel",
    "Hero_WallClock_Pendulum",
    "Hero_WindChime_Root",
}

HERO_ATLAS_ROOTS = {
    "Hero_Monitor_Root",
    "Hero_NixieClock_Root",
    "Hero_BlackberryKB_Root",
    "Hero_WirelessMouse_Root",
    "Hero_PenCup_Root",
    "CC0_potted_plant_02",
    "Hero_WalkieTalkie_Root",
    "Hero_Journal_Root",
    "Hero_MessiMate_Root",
    "Hero_StackBook_0",
    "Hero_StackBook_1",
    "Hero_StackBook_2",
    "Hero_StackBook_3",
    "Hero_MagnifyingGlass_Root",
    "Hero_BookBookmark",
    "Hero_MiniHost_Root",
    "Hero_Turntable_Root",
    "Hero_Folio_Root",
    "Hero_Demogorgon_Root",
    "Hero_SkyKid_Root",
    "Hero_TomorrowExpress_Root",
    "Hero_SleepingCat_Root",
}
HERO_ATLAS_PREFIXES = (
    "Desk_",
    "Monitor_Shelf_",
    "Shelf_TuckedNote",
    "Lamp_",
)

SKIP_LIGHTMAP_MATS = {
    "Mat_UltraClearDisplayGlass",
    "Mat_CrystalClearLens",
    "Mat_IvoryVoileSheer",
    "Mat_NixieDigit2",
    "Mat_NixieDigit0",
    "Mat_NixieDigit8",
    "Mat_ObsidianScreenOff",
    "Mat_AmberStandbyLED",
    "Mat_WalkieStandbyRedLED",
    "Mat_SkyCandleFlame2200K",
    "Mat_SkyMaskEyeGlow",
    "Mat_SkyWingStarDiamond",
    "Mat_DemogorgonThroatRift",
    "Mat_TomorrowSlitGlow",
    "Mat_HostOled",
    "Mat_KeyboardMiniOled",
    "Mat_CabinetLed3400K",
    "Mat_ShadeInnerGlow",
    "Mat_HostLed_0",
    "Mat_HostLed_1",
    "Mat_HostLed_2",
    "Mat_MonitorPowerRing",
}

room_meshes = []
hero_meshes = []
dynamic_meshes = []

for obj in bpy.data.objects:
    if obj.type != "MESH" or obj.name in EXCLUDE_FROM_EXPORT:
        continue
    anc = set(get_ancestor_names(obj))
    if anc & DYNAMIC_ROOTS:
        dynamic_meshes.append(obj)
    elif (anc & HERO_ATLAS_ROOTS) or obj.name.startswith(HERO_ATLAS_PREFIXES):
        hero_meshes.append(obj)
    else:
        room_meshes.append(obj)


def needs_lightmap(obj):
    if not obj.data or len(obj.data.polygons) == 0:
        return False
    mats = [s.material.name for s in obj.material_slots if s.material]
    if mats and all(m in SKIP_LIGHTMAP_MATS for m in mats):
        return False
    return True


room_bake_objs = [o for o in room_meshes if needs_lightmap(o)]
hero_bake_objs = [o for o in hero_meshes if needs_lightmap(o)]

print(
    f"[STAGE2] Partition: Room={len(room_meshes)} ({len(room_bake_objs)} baked), "
    f"Hero={len(hero_meshes)} ({len(hero_bake_objs)} baked), Dynamic={len(dynamic_meshes)}",
    flush=True,
)

# ==================== 6. CREATE NON-OVERLAPPING UV1 ("LightmapUV") FOR BOTH ATLASES ====================


def setup_uv1_atlas(objs, label: str, margin: float = 0.004):
    print(f"[STAGE2] Unwrapping UV1 Lightmap atlas '{label}' ({len(objs)} meshes)...", flush=True)
    # 1. Guarantee single-user mesh data & UV0 named "UVMap" + UV1 named "LightmapUV"
    for o in objs:
        if o.data.users > 1:
            o.data = o.data.copy()
        uvs = o.data.uv_layers
        if len(uvs) == 0:
            uvs.new(name="UVMap")
            bpy.ops.object.select_all(action="DESELECT")
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.01)
            bpy.ops.object.mode_set(mode="OBJECT")
        while len(uvs) > 1:
            uvs.remove(uvs[-1])
        uvs[0].name = "UVMap"
        lm_uv = uvs.new(name="LightmapUV")
        uvs[0].active_render = True
        lm_uv.active = True

    # 2. Multi-object Edit Mode Smart UV Project + Pack Islands into single [0,1]x[0,1] atlas!
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.hide_viewport = False
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(76.0),
        island_margin=0.0008,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=False,
    )
    # CRITICAL: Equalize true world-space texel density across walls/desk/props BEFORE packing!
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.0010, scale=True, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    print(f"[STAGE2] UV1 atlas '{label}' packed!", flush=True)


setup_uv1_atlas(room_bake_objs, "room", margin=0.0035)
setup_uv1_atlas(hero_bake_objs, "hero", margin=0.0040)

# ==================== 7. REAL CYCLES 360° HDRI PROBES + DUAL-STATE OPTIX IRRADIANCE BAKING ====================

def render_cycles_hdri_probe(out_npy: Path, label: str, samples: int = 64):
    """Render a true linear 360° equirectangular HDR environment panorama from inside the Cycles V8 study!
    Replaces the dark synthetic box PMREM so 24K Ballon d'Or gold, copper desk lamp, brass, leather, and
    obsidian monitor glass reflect the REAL glowing walls, lamps, oak desk, and cool 4F rainy window!"""
    t0 = time.time()
    cam_data = bpy.data.cameras.new(f"EnvProbe_{label}")
    cam_data.type = "PANO"
    if hasattr(cam_data, "panorama_type"):
        cam_data.panorama_type = "EQUIRECTANGULAR"
    elif hasattr(cam_data, "cycles") and hasattr(cam_data.cycles, "panorama_type"):
        cam_data.cycles.panorama_type = "EQUIRECTANGULAR"
    cam_obj = bpy.data.objects.new(f"EnvProbe_{label}", cam_data)
    scene.collection.objects.link(cam_obj)
    # Centered near desk & glory zone looking along +Y (matches Three.js EquirectangularReflectionMapping!)
    cam_obj.location = Vector((-0.22, -0.34, 0.48))
    cam_obj.rotation_euler = Euler((math.pi * 0.5, 0.0, 0.0), "XYZ")

    prev_cam = scene.camera
    prev_rx, prev_ry = scene.render.resolution_x, scene.render.resolution_y
    prev_fmt = scene.render.image_settings.file_format
    prev_samples = scene.cycles.samples
    prev_denoise = scene.cycles.use_denoising
    prev_path = scene.render.filepath

    exr_path = BAKE_TMP / f"tmp_env_{label}.exr"
    scene.camera = cam_obj
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "32"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.render.filepath = str(exr_path)

    bpy.ops.render.render(write_still=True)

    # Read back raw un-tonemapped linear HDR pixels from EXR and save float16 .npy (row 0 = top/zenith)
    im = bpy.data.images.load(str(exr_path), check_existing=False)
    w, h = im.size
    buf = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(buf)
    rgb = buf.reshape((h, w, 4))[:, :, :3]
    rgb = np.nan_to_num(rgb, nan=0.0, posinf=20.0, neginf=0.0)
    rgb = np.maximum(rgb, 0.0)
    np.save(out_npy, rgb[::-1].astype(np.float16))
    print(
        f"[ENV-HDRI] {out_npy.name} ({w}x{h} @ {samples}spp in {time.time()-t0:.1f}s, "
        f"p50={np.percentile(rgb, 50):.2f}, p95={np.percentile(rgb, 95):.2f}, max={rgb.max():.2f})",
        flush=True,
    )
    bpy.data.images.remove(im)
    try:
        exr_path.unlink(missing_ok=True)
    except Exception:
        pass

    scene.camera = prev_cam
    scene.render.resolution_x, scene.render.resolution_y = prev_rx, prev_ry
    scene.render.image_settings.file_format = prev_fmt
    scene.cycles.samples = prev_samples
    scene.cycles.use_denoising = prev_denoise
    scene.render.filepath = prev_path
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)


# Render WARM Cycles 360° HDRI BEFORE stripping Metallic!
render_cycles_hdri_probe(BAKE_TMP / "env_study_warm.npy", "warm", samples=64)

# Hide translating/swinging dynamic props from casting static ghost shadows onto walls/desk/clock interior!
GHOST_SHADOW_ROOTS = {
    "CC0_round_spectacles",
    "Ball_Trionda2026_Root",
    "Hero_WallClock_Pendulum",
    "Hero_WindChime_Root",
}
hidden_for_bake = []
for obj in bpy.data.objects:
    if set(get_ancestor_names(obj)) & GHOST_SHADOW_ROOTS:
        obj.hide_render = True
        hidden_for_bake.append(obj)

# CRITICAL PBR METALLIC PROBE FIX:
# Pure metals (Metallic=1.0 like Ballon d'Or, Brass, Copper) bake 0.0 in Cycles DIFFUSE pass!
# Temporarily set Metallic=0.0 on baked materials so Cycles records TRUE incoming room irradiance
# for our Three.js Specular Occlusion (`so`) gate, then restore exact Metallic before GLB export!
saved_metallic = []
baked_mat_set = set()
for o in room_bake_objs + hero_bake_objs:
    for s in o.material_slots:
        if s.material and s.material.use_nodes:
            baked_mat_set.add(s.material)

for mat in baked_mat_set:
    nt = mat.node_tree
    for n in nt.nodes:
        if n.type == "BSDF_PRINCIPLED":
            mi = n.inputs.get("Metallic")
            if mi is not None:
                if mi.is_linked:
                    links_info = [(l.from_socket, l.to_socket) for l in list(mi.links)]
                    for l in list(mi.links):
                        nt.links.remove(l)
                    saved_metallic.append((nt, mi, mi.default_value, links_info))
                    mi.default_value = 0.0
                elif mi.default_value > 0.0:
                    saved_metallic.append((nt, mi, mi.default_value, []))
                    mi.default_value = 0.0

MAX_SCALE = 5.0
GAMMA = 2.6


def save_raw_float_lightmap(bl_img, out_npy: Path):
    w, h = bl_img.size
    buf = np.empty(w * h * 4, dtype=np.float32)
    bl_img.pixels.foreach_get(buf)
    rgb = buf.reshape((h, w, 4))[:, :, :3]
    rgb = np.nan_to_num(rgb, nan=0.0, posinf=MAX_SCALE, neginf=0.0)
    rgb = np.maximum(rgb, 0.0)
    # Flip vertically so row 0 = top (matching glTF TEXCOORD_1 v=0 with flipY=false)!
    np.save(out_npy, rgb[::-1].astype(np.float16))
    print(
        f"[BAKE-SAVE] {out_npy.name} ({w}x{h}, p95={np.percentile(rgb, 95):.2f}, max={rgb.max():.2f})",
        flush=True,
    )


def make_temp_joined_bake_proxy(objs, proxy_name: str):
    """Duplicate all atlas meshes into ONE single joined mesh with identical world transforms,
    materials & UV1 (`LightmapUV`), so Cycles runs OptiX + OIDN + Margin ONCE instead of 500x!"""
    copies = []
    for o in objs:
        c = o.copy()
        c.data = o.data.copy()
        c.parent = None
        c.matrix_world = o.matrix_world.copy()
        c.data.uv_layers[0].name = "UVMap"
        c.data.uv_layers["LightmapUV"].active = True
        scene.collection.objects.link(c)
        if c.matrix_world.determinant() < 0.0:
            c.data.flip_normals()
        copies.append(c)
    bpy.ops.object.select_all(action="DESELECT")
    for c in copies:
        c.select_set(True)
    bpy.context.view_layer.objects.active = copies[0]
    bpy.ops.object.join()
    proxy = bpy.context.view_layer.objects.active
    proxy.name = proxy_name
    proxy.data.uv_layers["LightmapUV"].active = True
    return proxy


def run_cycles_irradiance_bake(objs, out_npy: Path, res: int, samples: int, label: str):
    t0 = time.time()
    print(f"[STAGE2] Baking {label} ({res}x{res} @ {samples}spp OptiX + OIDN single-mesh proxy)...", flush=True)
    proxy = make_temp_joined_bake_proxy(objs, f"TMP_BAKE_{label}")

    # Hide originals of this atlas while proxy stands in their exact world place!
    orig_hide = []
    for o in objs:
        orig_hide.append((o, o.hide_render))
        o.hide_render = True

    bl_img = bpy.data.images.new(f"LM_{label}", width=res, height=res, alpha=False, float_buffer=True)
    bl_img.colorspace_settings.name = "Linear Rec.709"

    temp_nodes = []
    seen_mats = set()
    for s in proxy.material_slots:
        m = s.material
        if m and m.use_nodes and m not in seen_mats:
            seen_mats.add(m)
            nt = m.node_tree
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = bl_img
            nt.nodes.active = tn
            temp_nodes.append((nt, tn))

    bpy.ops.object.select_all(action="DESELECT")
    proxy.select_set(True)
    bpy.context.view_layer.objects.active = proxy

    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.render.bake.margin = 4
    try:
        scene.render.bake.margin_type = "EXTEND"
    except Exception:
        pass
    scene.render.bake.use_clear = True
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False

    bpy.ops.object.bake(type="DIFFUSE")
    save_raw_float_lightmap(bl_img, out_npy)

    for nt, tn in temp_nodes:
        nt.nodes.remove(tn)
    bpy.data.images.remove(bl_img)

    # Remove temporary proxy & restore originals!
    proxy_mesh = proxy.data
    bpy.data.objects.remove(proxy, do_unlink=True)
    bpy.data.meshes.remove(proxy_mesh, do_unlink=True)
    for o, was_hidden in orig_hide:
        o.hide_render = was_hidden
    print(f"[STAGE2] Finished {label} in {time.time() - t0:.1f}s!", flush=True)


# --- PASS 1: WARM LAMPS-ON (V10 Option B high-sample 2048x2048 OptiX + OIDN!) ---
run_cycles_irradiance_bake(room_bake_objs, BAKE_TMP / "stage2_lm_room_warm.npy", 2048, 96, "room_warm")
run_cycles_irradiance_bake(hero_bake_objs, BAKE_TMP / "stage2_lm_hero_warm.npy", 2048, 112, "hero_warm")

# --- PASS 2: COLD LAMPS-OFF (EXACT STAGE 1 V8 6-POINT MICRO-GLOWS!) ---
print("[STAGE2] Switching to exact V8 Lamps-OFF Cold Rainy Midnight lighting rig...", flush=True)
for wl in WARM_LIGHTS:
    wl.data.energy = 0.0
for em_mat in (MAT_SHADE_INNER, MAT_FLOOR_SHADE, MAT_CAB_LED):
    bsdf = next((n for n in em_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf and "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.0

demo_bsdf = next((n for n in MAT_DEMO_RIFT.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
if demo_bsdf and "Emission Strength" in demo_bsdf.inputs:
    demo_bsdf.inputs["Emission Strength"].default_value = 14.0
if len(DEMO_RIFT_LIGHTS) >= 2:
    DEMO_RIFT_LIGHTS[0].data.energy = 7.4
    DEMO_RIFT_LIGHTS[1].data.energy = 7.8

tmw_bsdf = next((n for n in MAT_TMW_GLOW.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
if tmw_bsdf and "Emission Strength" in tmw_bsdf.inputs:
    tmw_bsdf.inputs["Emission Strength"].default_value = 16.0
if TOMORROW_SLIT_LIGHT is not None:
    TOMORROW_SLIT_LIGHT.data.energy = 5.6

L_WIN.data.energy = 68.0
L_WIN.data.color = (0.40, 0.62, 0.98)
L_COLD_FILL = add_light("L_ColdNightAmbient", "AREA", (0.0, -1.60, 1.45), 9.0, (0.36, 0.56, 0.92), size=2.2, size_y=1.6, shape="RECTANGLE", rot=(math.radians(22), 0, 0))
L_COLD_FILL.visible_camera = False

run_cycles_irradiance_bake(room_bake_objs, BAKE_TMP / "stage2_lm_room_cold.npy", 2048, 96, "room_cold")
run_cycles_irradiance_bake(hero_bake_objs, BAKE_TMP / "stage2_lm_hero_cold.npy", 2048, 112, "hero_cold")

# Restore hidden dynamic objects & original Metallic inputs & UV0 active_render!
for obj in hidden_for_bake:
    obj.hide_render = False
for nt, mi, orig_val, links_info in saved_metallic:
    mi.default_value = orig_val
    for fs, ts in links_info:
        nt.links.new(fs, ts)
for o in room_bake_objs + hero_bake_objs:
    o.data.uv_layers[0].active = True
    o.data.uv_layers[0].active_render = True

# Render COLD Lamps-OFF Cycles 360° HDRI AFTER Metallic is restored while Cold rig is still active!
render_cycles_hdri_probe(BAKE_TMP / "env_study_cold.npy", "cold", samples=64)

print("[STAGE2] All 4 Cycles OptiX Dual Lightmaps + 2 360° HDRI Probes baked & Metallic restored!", flush=True)

# ==================== 8. NORMALIZE ALL MATERIALS TO 100% GLTF-2.0-COMPLIANT PBR ====================
print("[STAGE2] Normalizing materials for lossless glTF 2.0 export (loading prepped stage2_tmp PBR maps)...", flush=True)


def load_bl_img(path: Path, colorspace="sRGB"):
    im = bpy.data.images.load(str(path), check_existing=False)
    try:
        im.colorspace_settings.name = colorspace
    except Exception:
        pass
    return im


def rebuild_gltf_principled(
    mat,
    base_color=(0.5, 0.5, 0.5, 1.0),
    albedo_path: Path | None = None,
    arm_path: Path | None = None,
    normal_path: Path | None = None,
    normal_strength=0.30,
    roughness=0.65,
    metallic=0.0,
    coat=0.0,
    coat_rough=0.30,
    emission=None,
    emission_strength=0.0,
    uv_scale=(1.0, 1.0),
    alpha=1.0,
    use_mr_metallic=False,
):
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if "Coat Weight" in bsdf.inputs and coat > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if alpha < 0.99:
        try:
            mat.blend_method = "BLEND"
        except Exception:
            pass

    vec_out = None
    if uv_scale != (1.0, 1.0):
        tc = nt.nodes.new("ShaderNodeTexCoord")
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (uv_scale[0], uv_scale[1], 1.0)
        nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
        vec_out = mp.outputs["Vector"]

    if albedo_path:
        ta = nt.nodes.new("ShaderNodeTexImage")
        ta.image = load_bl_img(albedo_path, "sRGB")
        if vec_out:
            nt.links.new(vec_out, ta.inputs["Vector"])
        nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])

    if arm_path:
        tr = nt.nodes.new("ShaderNodeTexImage")
        tr.image = load_bl_img(arm_path, "Non-Color")
        if vec_out:
            nt.links.new(vec_out, tr.inputs["Vector"])
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(tr.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        if use_mr_metallic:
            nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    if normal_path and normal_strength > 0.0:
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = load_bl_img(normal_path, "Non-Color")
        if vec_out:
            nt.links.new(vec_out, tn.inputs["Vector"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])


# 8.1 Rebuild all textured `make_mat` materials with pre-tinted exact glTF PBR maps!
TEX_MAT_SPECS = [
    ("Mat_OakFloor",             (0.56, 0.39, 0.23, 1.0), "oak_floor",    0.58, 1.00, 0.08, 0.40, 0.30, (3.2, 2.8), 1024),
    ("Mat_HomeHoneyOak",         (0.66, 0.45, 0.27, 1.0), "oak_floor",    0.60, 0.72, 0.08, 0.38, 0.26, (1.5, 0.90), 1024),
    ("Mat_WarmWindowWood",       (0.36, 0.23, 0.14, 1.0), "dark_wood",    0.54, 0.68, 0.00, 0.32, 0.22, (1.8, 1.8), 512),
    ("Mat_WarmWalnutFurniture",  (0.44, 0.28, 0.17, 1.0), "dark_wood",    0.58, 1.00, 0.00, 0.32, 0.24, (2.0, 2.0), 1024),
    ("Mat_RawOatmealLinen",      (0.68, 0.58, 0.46, 1.0), "rough_linen",  0.92, 0.00, 0.00, 0.32, 0.26, (3.5, 4.4), 512),
    ("Mat_OatmealTaupeLinenDrape", (0.45, 0.38, 0.30, 1.0), "rough_linen", 0.92, 0.24, 0.00, 0.32, 0.44, (4.5, 5.8), 512),
    ("Mat_TaupeLinenTieback",    (0.29, 0.23, 0.18, 1.0), "rough_linen",  0.90, 0.22, 0.00, 0.32, 0.40, (6.0, 6.0), 512),
    ("Mat_WoolFeltPad",          (0.17, 0.145, 0.125, 1.0), "rough_linen", 0.94, 0.00, 0.00, 0.32, 0.32, (5.0, 3.0), 512),
    ("Mat_WornLeather",          (0.24, 0.15, 0.10, 1.0), "brown_leather", 0.74, 1.00, 0.00, 0.32, 0.26, (2.2, 1.5), 512),
    ("Mat_BookCloth_Indigo",     (0.14, 0.21, 0.30, 1.0), "rough_linen",  0.84, 0.00, 0.00, 0.32, 0.20, (4.0, 4.0), 512),
    ("Mat_BookCloth_Terra",      (0.46, 0.17, 0.11, 1.0), "rough_linen",  0.84, 0.00, 0.00, 0.32, 0.20, (4.0, 4.0), 512),
    ("Mat_BookCloth_Sage",       (0.18, 0.26, 0.18, 1.0), "rough_linen",  0.84, 0.00, 0.00, 0.32, 0.20, (4.0, 4.0), 512),
    ("Mat_BookCloth_Ochre",      (0.60, 0.46, 0.23, 1.0), "rough_linen",  0.82, 0.00, 0.00, 0.32, 0.18, (4.0, 4.0), 512),
    ("Mat_PinboardWoolFelt",     (0.33, 0.28, 0.23, 1.0), "rough_linen",  0.95, 0.20, 0.00, 0.32, 0.40, (5.5, 9.0), 512),
]
for mname, bc, pref, rough, amix, coat, cr, nstr, uvsc, sz in TEX_MAT_SPECS:
    m = bpy.data.materials.get(mname)
    if not m:
        continue
    alb_p = BAKE_TMP / f"pbr_{mname}_albedo.png"
    arm_p = BAKE_TMP / f"pbr_{mname}_arm.png"
    norm_p = next((RAW_TEX / pref).glob("normal.*"), None)
    rebuild_gltf_principled(
        m,
        base_color=(1.0, 1.0, 1.0, 1.0) if alb_p.exists() else bc,
        albedo_path=alb_p if alb_p.exists() else None,
        arm_path=arm_p if arm_p.exists() else None,
        normal_path=norm_p,
        normal_strength=nstr,
        roughness=rough,
        coat=coat,
        coat_rough=cr,
        uv_scale=uvsc,
    )

# 8.2 Strip unsupported procedural Noise/Mix/Bump from solid `proc_micro_noise` materials (keep pure exact colors & PBR!)
SOLID_PROC_MATS = [
    ("Mat_WarmOchrePlaster",     (0.58, 0.46, 0.34, 1.0), 0.90, 0.00, 0.00, 0.30),
    ("Mat_CabinetDarkTaupe",     (0.14, 0.115, 0.098, 1.0), 0.88, 0.00, 0.00, 0.30),
    ("Mat_MouseSoftTouchCharcoal", (0.042, 0.041, 0.045, 1.0), 0.56, 0.04, 0.00, 0.30),
    ("Mat_SpeckledStoneware",    (0.68, 0.62, 0.54, 1.0), 0.48, 0.00, 0.18, 0.32),
    ("Mat_EspressoFlutedStoneware", (0.095, 0.084, 0.076, 1.0), 0.62, 0.00, 0.12, 0.30),
    ("Mat_NaturalCork",          (0.48, 0.32, 0.19, 1.0), 0.90, 0.00, 0.00, 0.30),
    ("Mat_KraftPaper",           (0.56, 0.42, 0.28, 1.0), 0.94, 0.00, 0.00, 0.30),
    ("Mat_MaskingTape",          (0.68, 0.56, 0.39, 1.0), 0.88, 0.00, 0.00, 0.30),
    ("Mat_BallonBlackMarble",    (0.018, 0.018, 0.022, 1.0), 0.12, 0.00, 0.85, 0.08),
    ("Mat_DemogorgonDarkBronze", (0.072, 0.056, 0.050, 1.0), 0.38, 0.54, 0.24, 0.24),
    ("Mat_TallTerracottaPot",    (0.44, 0.18, 0.10, 1.0), 0.84, 0.00, 0.00, 0.30),
    ("Mat_PottingSoil",          (0.055, 0.040, 0.030, 1.0), 0.96, 0.00, 0.00, 0.30),
    ("Mat_CatCreamWhite",        (0.91, 0.87, 0.80, 1.0), 0.88, 0.00, 0.00, 0.30),
]
for mname, bc, rough, met, coat, cr in SOLID_PROC_MATS:
    m = bpy.data.materials.get(mname)
    if m:
        rebuild_gltf_principled(m, base_color=bc, roughness=rough, metallic=met, coat=coat, coat_rough=cr)

# 8.3 Relink baked procedural hero textures cleanly!
if cat_obj and CAT_ALBEDO_PATH.exists():
    for s in cat_obj.material_slots:
        m = s.material
        if not m or not m.use_nodes:
            continue
        nt = m.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            for l in list(bsdf.inputs["Base Color"].links):
                nt.links.remove(l)
            ta = nt.nodes.new("ShaderNodeTexImage")
            ta.image = load_bl_img(CAT_ALBEDO_PATH, "sRGB")
            nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])
            bsdf.inputs["Roughness"].default_value = 0.86
            # Replace procedural fur bump with baked 1024px glTF-native tangent Normal Map!
            for l in list(bsdf.inputs["Normal"].links):
                nt.links.remove(l)
            if CAT_NORMAL_PATH.exists():
                tn = nt.nodes.new("ShaderNodeTexImage")
                tn.image = load_bl_img(CAT_NORMAL_PATH, "Non-Color")
                nm = nt.nodes.new("ShaderNodeNormalMap")
                nm.inputs["Strength"].default_value = 0.85
                nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
                nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

if MATE_ALBEDO_PATH.exists():
    m = bpy.data.materials.get("Mat_YerbaMateLeaves")
    if m:
        rebuild_gltf_principled(m, base_color=(1, 1, 1, 1), albedo_path=MATE_ALBEDO_PATH, normal_path=MATE_NORMAL_PATH, normal_strength=0.85, roughness=0.95)

if FICUS_ALBEDO_PATH.exists():
    m = bpy.data.materials.get("Mat_FicusLeafBotanical")
    if m:
        rebuild_gltf_principled(m, base_color=(1, 1, 1, 1), albedo_path=FICUS_ALBEDO_PATH, normal_path=FICUS_NORMAL_PATH, normal_strength=0.45, roughness=0.38, coat=0.30, coat_rough=0.24)

if BIKE_ALBEDO_PATH.exists():
    m = bpy.data.materials.get("Mat_CerveloYellowCarbon")
    if m:
        rebuild_gltf_principled(m, base_color=(1, 1, 1, 1), albedo_path=BIKE_ALBEDO_PATH, roughness=0.30, metallic=0.10, coat=0.45, coat_rough=0.16)

if pot_obj and POT_ALBEDO_PATH.exists():
    for s in pot_obj.material_slots:
        m = s.material
        if m and m.use_nodes and "pot" in m.name.lower():
            nt = m.node_tree
            bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf:
                for l in list(bsdf.inputs["Base Color"].links):
                    nt.links.remove(l)
                ta = nt.nodes.new("ShaderNodeTexImage")
                ta.image = load_bl_img(POT_ALBEDO_PATH, "sRGB")
                nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])

# 8.4 Convert `REVERIE` Gold-Foil Poster to glTF metallicRoughnessTexture + embossed normal map!
m_foil = bpy.data.materials.get("Mat_TapedPosterV2Foil")
if m_foil:
    foil_mr_path = BAKE_TMP / "reverie_foil_mr.png"
    foil_norm_path = BAKE_TMP / "reverie_foil_normal.png"
    rebuild_gltf_principled(
        m_foil,
        base_color=(1, 1, 1, 1),
        albedo_path=PROP_TEX_V2 / "taped_poster_v2_albedo.png",
        arm_path=foil_mr_path if foil_mr_path.exists() else None,
        normal_path=foil_norm_path if foil_norm_path.exists() else None,
        normal_strength=0.42,
        roughness=1.0,
        metallic=1.0,
        use_mr_metallic=True,
    )

# 8.5 Convert Bump-only image materials (`Al Hilm`, `Trionda`, `21.1K Medal`) to real glTF Normal Maps!
for mname, alb_f, bump_f, rough, met, coat, nstr in [
    ("Mat_BallAlHilm2022",    "ball_al_hilm_2022_albedo.png", "ball_al_hilm_2022_bump.png", 0.44, 0.00, 0.14, 0.45),
    ("Mat_BallTrionda2026",   "ball_trionda_2026_albedo.png", "ball_trionda_2026_bump.png", 0.42, 0.00, 0.16, 0.48),
    ("Mat_MedalFinisherFace", "medal_finisher_albedo.png",    "medal_finisher_bump.png",    0.34, 0.84, 0.00, 0.55),
]:
    m = bpy.data.materials.get(mname)
    if m:
        np_out = BAKE_TMP / f"{mname}_normal.png"
        rebuild_gltf_principled(m, base_color=(1, 1, 1, 1), albedo_path=PROP_TEX_V2 / alb_f, normal_path=np_out if np_out.exists() else None, normal_strength=nstr, roughness=rough, metallic=met, coat=coat)

# 8.6 Clean glTF-native glass, ivory voile sheer, floor lamp shade & Nixie digits!
for mname, bc, rough, alpha in [
    ("Mat_UltraClearDisplayGlass", (0.04, 0.05, 0.07, 1.0), 0.03, 0.06),
    ("Mat_CrystalClearLens",       (0.04, 0.05, 0.07, 1.0), 0.03, 0.06),
    ("Mat_IvoryVoileSheer",        (0.86, 0.82, 0.74, 1.0), 0.94, 0.22),
]:
    m = bpy.data.materials.get(mname)
    if m:
        rebuild_gltf_principled(m, base_color=bc, roughness=rough, alpha=alpha)

# Floor lamp shade: clean linen base (Three.js shader adds exact warm amber bulb-core vertical gradient!)
m_flsh = bpy.data.materials.get("Mat_FloorLampShade")
if m_flsh:
    rebuild_gltf_principled(m_flsh, base_color=(0.76, 0.66, 0.52, 1.0), roughness=0.92)

# Restore Warm emissives for export defaults (Three.js dynamically modulates uLampMix on them!)
for mname, em_col, em_str in [
    ("Mat_ShadeInnerGlow",      (1.0, 0.72, 0.36), 2.2),
    ("Mat_CabinetLed3400K",     (1.0, 0.88, 0.74), 3.6),
    ("Mat_DemogorgonThroatRift", (1.0, 0.085, 0.032), 0.0),
    ("Mat_TomorrowSlitGlow",    (1.0, 0.90, 0.72), 0.0),
]:
    m = bpy.data.materials.get(mname)
    if m and m.use_nodes:
        bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf and "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*em_col, 1.0)
            bsdf.inputs["Emission Strength"].default_value = em_str

# Nixie digits: clean alpha-blended emissive (Three.js replaces with live local-time CanvasTexture!)
for dch, fname in [("2", "nixie_digit_2.png"), ("0", "nixie_digit_0.png"), ("8", "nixie_digit_8.png")]:
    m = bpy.data.materials.get(f"Mat_NixieDigit{dch}")
    if m:
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = load_bl_img(PROP_TEX_V2 / fname, "sRGB")
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 4.5
        nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
        try:
            m.blend_method = "BLEND"
        except Exception:
            pass

# ==================== 9. STATIC BATCH MERGE (LOW DRAW CALLS!) & 3-LAYER GLB EXPORT ====================

# Named objects in Room Atlas A to KEEP UNMERGED for exact raycasting / special shaders!
KEEP_DISTINCT_ROOM_PREFIXES = (
    "Taped_Reverie",
    "Taped_GTA6",
    "FloorLamp_L_",
    "FloorLamp_R_",
    "Hero_LeftPinboard",
    "Pin_",
    "PinB_",
    "Hero_PersonalPB",
    "PBL_",
    "Hero_SportsLedge",
    "HeroPrint_",
    "Hero_ShoeCabinet",
    "ShoeCab_",
    "Hero_CerveloBike",
    "Bike_",
    "Ball_AlHilm",
    "AlHilm",
    "Hero_BallonDor",
    "Ballon",
    "BdO_",
    "Adios9_",
    "Pro4Hakone_",
    "Sen11Mint_",
    "Hero_HuashanFrame",
    "HS_",
    "Hero_VinylConsole",
    "VinylConsole_",
    "Hero_GalleryBench",
    "Bench_",
    "Hero_StarryNight",
    "StarryArt_",
    "StarryArtBatch_",
    "Hero_WallClock",
    "WallClock_",
    "WallClockBatch_",
    "Hero_AlphabetWall",
    "AlphaWall_",
    "Hero_RightPicLight",
    "RightPicLight_",
    "RightPicLightBatch_",
)


def is_distinct_room(obj):
    for nm in get_ancestor_names(obj):
        if nm.startswith(KEEP_DISTINCT_ROOM_PREFIXES):
            return True
    return False


def merge_static_by_material(objs, prefix: str):
    """Merge purely static single-material objects sharing the same material (preserves UV0 + UV1!)."""
    by_mat = {}
    kept = []
    for o in objs:
        if is_distinct_room(o) or len(o.material_slots) != 1 or not o.material_slots[0].material:
            kept.append(o)
            continue
        m = o.material_slots[0].material
        has_uv1 = len(o.data.uv_layers) >= 2
        by_mat.setdefault((m.name, has_uv1), []).append(o)

    merged_out = list(kept)
    for (mname, has_uv1), grp in by_mat.items():
        if len(grp) <= 1:
            merged_out.extend(grp)
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in grp:
            # Clear parent keeping world transform & apply scale before join
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.select_set(True)
        bpy.context.view_layer.objects.active = grp[0]
        bpy.ops.object.join()
        joined = bpy.context.view_layer.objects.active
        joined.name = f"{prefix}_{mname}"
        merged_out.append(joined)
    print(f"[STAGE2] Batch-merged {len(objs)} static meshes -> {len(merged_out)} meshes ({prefix})", flush=True)
    return merged_out


room_export_objs = merge_static_by_material(room_meshes, "StaticRoom")

# Safely batch-merge purely static same-parent same-material hero sub-meshes (cuts draw calls from ~361 -> ~140
# while strictly preserving EVERY interactive root, movable pivot, dynamic texture mesh, and `Lamp_StickyNote`!)
HERO_KEEP_DISTINCT_NAMES = {
    "Mon_GlassScreen",
    "Mon_PowerBtn",
    "Mon_PowerRing",
    "Mon_RotaryDial",
    "Mon_RotaryMarker",
    "Mon_TacBtn_0",
    "Mon_TacBtn_1",
    "Mon_TacBtn_2",
    "Host_OledScreen",
    "KB_OledScreen",
    "KB_BlackberryKeycaps",
    "TMW_WaybillMesh",
    "TMW_TopFlap_Front",
    "TMW_TopFlap_Back",
    "TMW_InteriorGlowBed",
    "TT_LabelArt",
    "TT_Platter",
    "TT_Vinyl",
    "WT_TxLED",
    "Demo_ThroatRiftSlit",
    "Sky_CandleFlame",
    "Sky_FlameStarV",
    "Sky_FlameStarH",
    "Journal_SolidPageBlock",
    "Lamp_ShadeOuter",
    "Lamp_ShadeInner",
    "Lamp_ShadeRolledLip",
    "Lamp_Base",
    "Lamp_Stem",
    "Lamp_StickyNote",
    "Lamp_Switch",
    "Host_PwrRing",
    "Host_PwrKnobBase",
    "Host_PwrKnobCap",
    "Host_KnobMarker",
    "TT_Knob",
    "TT_KnobMarker",
    "TT_Strobe",
    "Folio_TopSheet",
    "Mate_Virola",
    "Mate_GourdBody",
}
HERO_KEEP_DISTINCT_PREFIXES = (
    "Nixie_",
    "Host_Tog",
    "Host_Knob",
    "Hero_StackBook_",
    "Mate_Bomb",
    "TT_Arm",
)


def is_distinct_hero(obj):
    if obj.name in HERO_KEEP_DISTINCT_NAMES or obj.name.startswith(HERO_KEEP_DISTINCT_PREFIXES):
        return True
    p = obj.parent
    while p:
        if p.name in (
            "TT_SpinPivot",
            "TT_ArmPivot",
            "Mate_StrawPivot",
            "Hero_SleepingCat_Root",
            "Host_KnobPivot",
            "Host_TogPivot_0",
            "Host_TogPivot_1",
            "Host_TogPivot_2",
            "Mon_RotaryPivot",
        ):
            return True
        p = p.parent
    return False


def merge_hero_by_parent_and_material(objs):
    by_key = {}
    kept = []
    for o in objs:
        if is_distinct_hero(o) or len(o.material_slots) != 1 or not o.material_slots[0].material:
            kept.append(o)
            continue
        m = o.material_slots[0].material
        has_uv1 = len(o.data.uv_layers) >= 2
        p_name = o.parent.name if o.parent else "__ROOT__"
        by_key.setdefault((p_name, m.name, has_uv1), []).append(o)

    out = list(kept)
    for (p_name, mname, has_uv1), grp in by_key.items():
        if len(grp) <= 1:
            out.extend(grp)
            continue
        parent_obj = grp[0].parent
        bpy.ops.object.select_all(action="DESELECT")
        for o in grp:
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.select_set(True)
        bpy.context.view_layer.objects.active = grp[0]
        bpy.ops.object.join()
        joined = bpy.context.view_layer.objects.active
        if parent_obj is not None:
            reparent_keep_world(joined, parent_obj)
        joined.name = f"HeroBatch_{p_name}_{mname}"
        out.append(joined)
    print(f"[STAGE2] Batch-merged {len(objs)} hero meshes -> {len(out)} meshes (preserving all pivots/roots!)", flush=True)
    return out


hero_merged_objs = merge_hero_by_parent_and_material(hero_meshes)

# Also collect parent empties needed for hero & dynamic hierarchies so pivots export cleanly!
def collect_with_ancestors(mesh_list):
    res = set(mesh_list)
    for o in mesh_list:
        p = o.parent
        while p:
            res.add(p)
            p = p.parent
    return list(res)


# Detach Bike_RearWheel from Hero_CerveloBike_Root keeping exact world matrix so it lives cleanly in Dynamic GLB!
bike_rw = bpy.data.objects.get("Bike_RearWheel")
if bike_rw and bike_rw.parent:
    mw = bike_rw.matrix_world.copy()
    bike_rw.parent = None
    bike_rw.matrix_world = mw
bpy.context.view_layer.update()


def export_glb(objs, out_path: Path, label: str):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        if o.name in bpy.data.objects:
            o.hide_viewport = False
            o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_extras=False,
        export_lights=False,
        export_cameras=False,
    )
    mb = out_path.stat().st_size / (1024 * 1024)
    print(f"[EXPORT] {label}: {out_path.name} -> {mb:.2f} MB ({len(objs)} objects)", flush=True)


# Ensure every object in dynamic_meshes is NOT in room/hero
dyn_set = set(dynamic_meshes)
room_export_objs = [o for o in room_export_objs if o not in dyn_set]
hero_export_objs = [o for o in hero_merged_objs if o not in dyn_set]

export_glb(collect_with_ancestors(room_export_objs), BLENDER_DIR / "stage2_room_raw.glb", "Room Atlas A")
export_glb(collect_with_ancestors(hero_export_objs), BLENDER_DIR / "stage2_hero_raw.glb", "Hero Atlas B")
export_glb(collect_with_ancestors(dynamic_meshes), BLENDER_DIR / "stage2_dynamic_raw.glb", "Dynamic PBR")

# ==================== 10. EXPORT EXACT THREE.JS-SPACE MANIFEST (X, Z, -Y) ====================


def bl_to_three(v: Vector):
    return [round(float(v.x), 4), round(float(v.z), 4), round(float(-v.y), 4)]


def bounds_three_for_root(root_names):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    found = 0
    for obj in bpy.data.objects:
        if obj.type != "MESH":
            continue
        anc = set(get_ancestor_names(obj))
        if anc & set(root_names):
            found += 1
            for c in obj.bound_box:
                wc = obj.matrix_world @ Vector(c)
                mn.x, mn.y, mn.z = min(mn.x, wc.x), min(mn.y, wc.y), min(mn.z, wc.z)
                mx.x, mx.y, mx.z = max(mx.x, wc.x), max(mx.y, wc.y), max(mx.z, wc.z)
    if not found:
        return None
    center = (mn + mx) * 0.5
    size = mx - mn
    return {
        "center": bl_to_three(center),
        "size": [round(float(size.x), 4), round(float(size.z), 4), round(float(size.y), 4)],
        "min": bl_to_three(Vector((mn.x, mx.y, mn.z))),
        "max": bl_to_three(Vector((mx.x, mn.y, mx.z))),
    }


manifest = {
    "lightmap_encoding": {"max_scale": MAX_SCALE, "gamma": GAMMA},
    "camera_hero_three": {
        "pos": bl_to_three(Vector((-0.06, -1.94, 0.49))),
        "target": bl_to_three(Vector((0.08, 0.08, 0.25))),
        "fov": 32.0,
    },
    "window_three": {
        "center": bl_to_three(Vector((ns["WIN_CX"], WALL_BACK_Y + 0.155, ns["WIN_CZ"]))),
        "width": round(float(ns["WIN_W"]), 4),
        "height": round(float(ns["WIN_H"]), 4),
    },
    "targets": {
        "monitor_screen": bounds_three_for_root(["Mon_GlassScreen"]),
        "desk_lamp": bounds_three_for_root(["Lamp_ShadeOuter", "Lamp_Base", "Lamp_Stem"]),
        "books_stack": bounds_three_for_root(["Hero_StackBook_0", "Hero_StackBook_1", "Hero_StackBook_2", "Hero_StackBook_3"]),
        "journal": bounds_three_for_root(["Hero_Journal_Root"]),
        "folio": bounds_three_for_root(["Hero_Folio_Root"]),
        "mini_host": bounds_three_for_root(["Hero_MiniHost_Root"]),
        "turntable": bounds_three_for_root(["Hero_Turntable_Root"]),
        "keyboard": bounds_three_for_root(["Hero_BlackberryKB_Root"]),
        "mate_cup": bounds_three_for_root(["Hero_MessiMate_Root"]),
        "walkie_talkie": bounds_three_for_root(["Hero_WalkieTalkie_Root"]),
        "spectacles": bounds_three_for_root(["CC0_round_spectacles"]),
        "nixie_clock": bounds_three_for_root(["Hero_NixieClock_Root"]),
        "demogorgon": bounds_three_for_root(["Hero_Demogorgon_Root"]),
        "sky_kid": bounds_three_for_root(["Hero_SkyKid_Root"]),
        "tomorrow_box": bounds_three_for_root(["Hero_TomorrowExpress_Root"]),
        "sleeping_cat": bounds_three_for_root(["Hero_SleepingCat_Root"]),
        "cervelo_bike": bounds_three_for_root(["Hero_CerveloBike_Root", "Bike_RearWheel"]),
        "ballon_dor": bounds_three_for_root(["Hero_BallonDor_Root"]),
        "al_hilm_ball": bounds_three_for_root(["Ball_AlHilm2022_Root"]),
        "trionda_ball": bounds_three_for_root(["Ball_Trionda2026_Root"]),
        "shoe_cabinet": bounds_three_for_root(["Hero_ShoeCabinet_Root"]),
        "left_pinboard": bounds_three_for_root(["Hero_LeftPinboard_Root"]),
        "personal_pb": bounds_three_for_root(["Hero_PersonalPB_LeftWall"]),
        "reverie_poster": bounds_three_for_root(["Taped_Reverie_Root"]),
        "gta6_poster": bounds_three_for_root(["Taped_GTA6_Root"]),
        "vinyl_console": bounds_three_for_root(["Hero_VinylConsole_Root"]),
        "starry_night": bounds_three_for_root(["Hero_StarryNight_Root"]),
        "wall_clock": bounds_three_for_root(["Hero_WallClock_Root"]),
        "alphabet_wall": bounds_three_for_root(["Hero_AlphabetWall_Root"]),
        "wind_chime": bounds_three_for_root(["Hero_WindChime_Root"]),
        "hero_osako": bounds_three_for_root(["HeroPrint_Osako"]),
        "hero_messi": bounds_three_for_root(["HeroPrint_Messi"]),
        "hero_vingegaard": bounds_three_for_root(["HeroPrint_Vingegaard"]),
        "huashan_frame": bounds_three_for_root(["Hero_HuashanFrame_Root"]),
        "floor_lamp_l": bounds_three_for_root(["FloorLamp_L_Base", "FloorLamp_L_Pole", "FloorLamp_L_Shade"]),
        "floor_lamp_r": bounds_three_for_root(["FloorLamp_R_Base", "FloorLamp_R_Pole", "FloorLamp_R_Shade"]),
    },
    "alphabet_wall": ALPHABET_WALL_MANIFEST,
}

manifest_path = BLENDER_DIR / "stage2_manifest.json"
manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
# Sync exact Blender-computed 26 bulb world coords directly into frontend data module (0 extra HTTP requests!)
alpha_ts_json = ROOT / "src" / "data" / "alphabetWallManifest.json"
alpha_ts_json.write_text(json.dumps(ALPHABET_WALL_MANIFEST, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"[STAGE2] Saved {manifest_path.name} & {alpha_ts_json.name}! Total pipeline elapsed: {time.time() - t_start:.1f}s", flush=True)

"""Stage 2 V15 Phase B Geometry & Spatial Upgrades (called in memory by bake_stage2_v8.py).

Implements the V15 Round 4 Phase B upgrades in the working scene:
  - B1: Remove redundant left-rear 14-LP vinyl cabinet (`Hero_VinylConsole_Root`) -> Minimalist Spatial Breathing Room:
        nudge terracotta Fiddle-Leaf Fig (`Hero_TallFicus_Root`) gently left under the `01:21:19` PB frame
        and add a sculpted low walnut reading bench draped with an organic folded warm-oatmeal knit throw + 2 art monographs.
  - B2: Shift Desk Lamp assembly + Cycles lights (`L_DeskBulb`, `L_DeskCone`) 4.8 cm left (-X) so a crisp continuous
        vertical strip of cool rainy window separates the copper shade tip from the monitor's left gold rim.
  - B3: Nudge `FloorLamp_R` + lights gently inward-back `(1.96, -2.26)` to cleanly separate its linen drum shade
        from the right edge of the 19th-century regulator pendulum wall clock.
  - B4: Upgrade Cervélo S5/R5 aero road bike with full precision drivetrain (4-arm 52/36T spider crankset, inner chainring,
        clipless SPD-SL pedals, rear derailleur + carbon cage + twin jockey wheels, front derailleur, flat-mount disc calipers)
        and shift +4.2 cm along +Y (viewer right) for 0% overlap in `trophy-ballon` close-ups.
  - B5: Flatten `Desk_WoolFeltPad` perimeter vertices flush onto oak (`z = 0.0003`, zero lifted black corner wedge!)
        and nudge `Hero_Folio_Root` +1.6 cm back (+Y) for generous honey-oak breathing room above spectacles.
  - B6: Smooth Gaussian leather cushion indentation directly beneath `Hero_SleepingTabbyCat` + seat cat 7 mm deeper
        so belly, paws, and curled tail nestle physically inside the cognac leather hollow.
"""
import math

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def _world_bbox(root_obj):
    bpy.context.view_layer.update()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    stack = [root_obj]
    found = 0
    while stack:
        o = stack.pop()
        stack.extend(o.children)
        if o.type == "MESH" and o.data and len(o.data.vertices) > 0:
            mw = o.matrix_world
            for v in o.data.vertices:
                wp = mw @ v.co
                mn.x, mn.y, mn.z = min(mn.x, wp.x), min(mn.y, wp.y), min(mn.z, wp.z)
                mx.x, mx.y, mx.z = max(mx.x, wp.x), max(mx.y, wp.y), max(mx.z, wp.z)
            found += 1
    return (mn, mx) if found else (Vector((0, 0, 0)), Vector((0, 0, 0)))


def _delete_subtree(root_obj):
    if not root_obj:
        return
    stack = [root_obj]
    to_rm = []
    while stack:
        o = stack.pop()
        to_rm.append(o)
        stack.extend(list(o.children))
    for o in to_rm:
        me = o.data if o.type == "MESH" else None
        if o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)
        if me and me.users == 0:
            bpy.data.meshes.remove(me)


def _make_solid_mat(name, base_color, roughness=0.45, metallic=0.0, coat=0.0, coat_rough=0.22):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs and coat > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _build_draped_throw_mesh(scene, name, width_x, depth_y, mat, parent, loc):
    """Build a softly sculpted, naturally draped warm-oatmeal knit throw folded over the walnut bench edge."""
    me = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    bm = bmesh.new()

    nx, ny = 18, 14
    grid = []
    for iy in range(ny + 1):
        v = iy / ny  # 0..1 along Y
        ly = (v - 0.5) * depth_y
        row = []
        for ix in range(nx + 1):
            u = ix / nx  # 0..1 along X (-X wall side -> +X room front overhang!)
            if u <= 0.68:
                # Gently rippled folded wool throw resting smoothly atop walnut seat
                t = u / 0.68
                lx = -width_x * 0.44 + t * (width_x * 0.94)
                ripple = 0.0045 * math.sin(v * math.pi * 3.0 + t * 2.2) + 0.0022 * math.cos(v * 9.0)
                lz = 0.016 + 0.005 * math.sin(t * math.pi) + ripple
            else:
                # Natural gravity cascade softly draping down the front (+X) edge of the bench!
                t = (u - 0.68) / 0.32
                ang = t * (math.pi * 0.52)
                lx = width_x * 0.50 + 0.014 * math.sin(ang) + 0.005 * math.sin(v * math.pi * 4.0) * t
                lz = 0.016 - 0.018 * (1.0 - math.cos(ang)) - 0.105 * (t ** 1.35)
                ly += 0.004 * math.sin(v * math.pi * 3.0) * t
            row.append(bm.verts.new((lx, ly, lz)))
        grid.append(row)

    uv_l = bm.loops.layers.uv.new("UVMap")
    for iy in range(ny):
        for ix in range(nx):
            f = bm.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
            f.smooth = True
            u0, u1 = ix / nx, (ix + 1) / nx
            v0, v1 = iy / ny, (iy + 1) / ny
            for lp, uvc in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_l].uv = uvc

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()

    obj.data.materials.append(mat)
    # Real cloth thickness via Solidify applied cleanly so Cycles never bakes single-sided dark faces
    mod = obj.modifiers.new("ThrowThk", "SOLIDIFY")
    mod.thickness = 0.011
    mod.offset = 0.0
    mod.use_rim = True
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.parent = parent
    obj.location = Vector(loc)
    return obj


def upgrade_left_rear_minimalist_bench_v15(scene, ns):
    """B1: Remove redundant 14-LP vinyl cabinet -> Minimalist breathing space + Ficus nudge + sculpted low walnut bench."""
    HDP = ns["HDP"]
    FLOOR_Z = float(ns["FLOOR_Z"])
    MAT_WALNUT = bpy.data.materials.get("Mat_WarmWalnutFurniture") or ns["MAT_DARK_WOOD"]
    MAT_BRASS = bpy.data.materials.get("Mat_AgedBrass") or ns["MAT_BRASS"]
    MAT_LINEN = bpy.data.materials.get("Mat_RawOatmealLinen") or _make_solid_mat("Mat_BenchThrowOatmeal", (0.68, 0.59, 0.48, 1.0), roughness=0.93)
    MAT_BOOK_INDIGO = bpy.data.materials.get("Mat_BookCloth_Indigo") or _make_solid_mat("Mat_BenchBookA", (0.14, 0.21, 0.30, 1.0), roughness=0.84)
    MAT_BOOK_OCHRE = bpy.data.materials.get("Mat_BookCloth_Ochre") or _make_solid_mat("Mat_BenchBookB", (0.58, 0.44, 0.22, 1.0), roughness=0.82)
    MAT_PAPER = bpy.data.materials.get("Mat_WarmCottonPaper") or _make_solid_mat("Mat_BenchBookPages", (0.86, 0.81, 0.72, 1.0), roughness=0.90)

    # 1) Cleanly remove Hero_VinylConsole_Root and all 14 LP sleeves
    vc_root = bpy.data.objects.get("Hero_VinylConsole_Root")
    if vc_root:
        _delete_subtree(vc_root)
        print("[STAGE2-V15] B1: Removed redundant Hero_VinylConsole_Root (Scheme 1 Minimalist Breathing Room)", flush=True)

    # 2) Gently nudge terracotta Fiddle-Leaf Fig left (-Y) to anchor gracefully under the 01:21:19 PB frame
    ficus = bpy.data.objects.get("Hero_TallFicus_Root")
    if ficus:
        ficus.location.y = -1.64
        bpy.context.view_layer.update()
        print(f"[STAGE2-V15] B1: Nudged Hero_TallFicus_Root to ({ficus.location.x:.2f}, {ficus.location.y:.2f}, {ficus.location.z:.2f})", flush=True)

    # 3) Build sculpted dark-walnut low gallery reading bench (`x=-2.14, y=-2.14, z=FLOOR_Z`, low 38cm profile!)
    bench = bpy.data.objects.new("Hero_GalleryBench_Root", None)
    scene.collection.objects.link(bench)
    bench.location = Vector((-2.14, -2.14, FLOOR_Z))

    BW_X = 0.34   # depth from wall (+X)
    BW_Y = 0.50   # length along left wall (y in [-2.39, -1.89] -> 13cm clear of rear wall & 12cm clear of ficus pot!)
    SEAT_Z = 0.375
    TOP_TH = 0.026

    # 4 splayed tapered walnut legs with brushed-brass ferrules
    for sx in (-1, 1):
        for sy in (-1, 1):
            lx = sx * (BW_X * 0.36)
            ly = sy * (BW_Y * 0.40)
            rot_l = (sy * -0.055, sx * 0.055, 0.0)
            HDP._add_cyl(
                scene, f"Bench_Leg_{sx}_{sy}", 0.013, 0.019, SEAT_Z - 0.032,
                (lx, ly, 0.028 + (SEAT_Z - 0.032) * 0.5), MAT_WALNUT, verts=16, rot=rot_l, parent=bench,
            )
            HDP._add_cyl(
                scene, f"Bench_Ferrule_{sx}_{sy}", 0.0115, 0.0138, 0.030,
                (lx + sx * 0.009, ly + sy * 0.009, 0.015), MAT_BRASS, verts=16, rot=rot_l, parent=bench,
            )

    # Sculpted mortised side stretchers & center H-rail
    HDP._add_box(scene, "Bench_RailL", (BW_X * 0.72, 0.018, 0.020), (0.0, -BW_Y * 0.39, 0.14), MAT_WALNUT, bevel=0.003, parent=bench)
    HDP._add_box(scene, "Bench_RailR", (BW_X * 0.72, 0.018, 0.020), (0.0,  BW_Y * 0.39, 0.14), MAT_WALNUT, bevel=0.003, parent=bench)
    HDP._add_box(scene, "Bench_Stretcher", (0.020, BW_Y * 0.78, 0.022), (0.0, 0.0, 0.14), MAT_WALNUT, bevel=0.003, parent=bench)
    # Beveled warm-walnut gallery seat slab + subtle under-apron
    HDP._add_box(scene, "Bench_Apron", (BW_X - 0.05, BW_Y - 0.05, 0.026), (0.0, 0.0, SEAT_Z - 0.024), MAT_WALNUT, bevel=0.003, parent=bench)
    HDP._add_box(scene, "Bench_SeatTop", (BW_X, BW_Y, TOP_TH), (0.0, 0.0, SEAT_Z), MAT_WALNUT, bevel=0.006, bevel_seg=3, parent=bench)

    # Softly sculpted warm-oatmeal knit throw cascading over the rear-left side (`y = -0.115`)
    _build_draped_throw_mesh(scene, "Bench_OatmealThrow", BW_X, 0.22, MAT_LINEN, bench, (0.0, -0.115, SEAT_Z + TOP_TH * 0.5))

    # Two calm offset art monographs resting on the right side of the walnut bench (`y = +0.115`)
    z_top = SEAT_Z + TOP_TH * 0.5
    HDP._add_box(scene, "Bench_Book1_Cover", (0.215, 0.168, 0.022), (0.004, 0.118, z_top + 0.011), MAT_BOOK_INDIGO, bevel=0.0025, rot=(0, 0, -0.12), parent=bench)
    HDP._add_box(scene, "Bench_Book1_Pages", (0.207, 0.162, 0.016), (0.008, 0.118, z_top + 0.011), MAT_PAPER, rot=(0, 0, -0.12), parent=bench)
    HDP._add_box(scene, "Bench_Book2_Cover", (0.192, 0.148, 0.018), (-0.002, 0.112, z_top + 0.031), MAT_BOOK_OCHRE, bevel=0.0022, rot=(0, 0, 0.10), parent=bench)
    HDP._add_box(scene, "Bench_Book2_Pages", (0.185, 0.142, 0.013), (0.002, 0.112, z_top + 0.031), MAT_PAPER, rot=(0, 0, 0.10), parent=bench)
    print("[STAGE2-V15] B1: Sculpted low walnut gallery bench + organic draped throw + 2 monographs!", flush=True)


def upgrade_desk_lamp_and_floor_lamp_clearance_v15(scene):
    """B2 & B3: Open clean rainy-window clearance beside desk lamp shade & separate FloorLamp_R from regulator clock."""
    # B2: Shift Desk Lamp assembly + Lights 4.8 cm left (-X)
    dx_lamp = -0.048
    lamp_names = [
        "Lamp_Base", "Lamp_BaseRing", "Lamp_Switch", "Lamp_Stem",
        "Lamp_ShadeOuter", "Lamp_ShadeInner", "Lamp_ShadeRolledLip",
        "Lamp_StickyNote", "Lamp_TopCap", "Lamp_WarmBulb", "Lamp_Cord",
        "L_DeskBulb", "L_DeskCone",
    ]
    moved_l = 0
    for nm in lamp_names:
        o = bpy.data.objects.get(nm)
        if o:
            o.location.x += dx_lamp
            moved_l += 1
    print(f"[STAGE2-V15] B2: Shifted Desk Lamp + Lights {dx_lamp*100:.1f} cm left ({moved_l} objects) -> clear rainy window rim!", flush=True)

    # B3: Nudge FloorLamp_R + Lights slightly to (1.96, -2.26) -> crisp gap beside 19th-century pendulum wall clock!
    dx_fr, dy_fr = -0.08, -0.04
    flr_names = [
        "FloorLamp_R_Base", "FloorLamp_R_Pole", "FloorLamp_R_Shade",
        "FloorLamp_R_RimBot", "FloorLamp_R_RimTop", "L_FloorR_Glow", "L_FloorR_Pool",
    ]
    moved_r = 0
    for nm in flr_names:
        o = bpy.data.objects.get(nm)
        if o:
            o.location.x += dx_fr
            o.location.y += dy_fr
            moved_r += 1
    print(f"[STAGE2-V15] B3: Nudged FloorLamp_R + Lights ({dx_fr*100:.0f}, {dy_fr*100:.0f}) cm ({moved_r} objects) -> clean clock separation!", flush=True)


def upgrade_cervelo_drivetrain_and_spacing_v15(scene, ns):
    """B4: Add precision 52/36T spider crankset, clipless pedals, rear/front derailleurs & calipers + shift +4.2 cm right (+Y)."""
    HDP = ns["HDP"]
    P2 = ns["P2"]
    bike_root = bpy.data.objects.get("Hero_CerveloBike_Root")
    if not bike_root:
        return

    m_carbon = bpy.data.materials.get("Mat_BikeCarbonBlack") or _make_solid_mat("Mat_BikeCarbonV15", (0.04, 0.04, 0.045, 1.0), roughness=0.36, metallic=0.12)
    m_metal = bpy.data.materials.get("Mat_BikeSilverMetal") or _make_solid_mat("Mat_BikeSilverV15", (0.82, 0.82, 0.84, 1.0), roughness=0.22, metallic=0.92)
    m_dark_alloy = _make_solid_mat("Mat_BikeDrivetrainDarkAlloy", (0.12, 0.125, 0.135, 1.0), roughness=0.28, metallic=0.86)

    # Local bike constants (pre-1.86x root scale) from personal_props_v2.py:
    R_TIRE = 0.039
    WHEEL_Z = R_TIRE
    REAR_X = -0.068
    FRONT_X = 0.068
    BB = Vector((-0.008, 0.0, 0.036))

    # 1) 4-arm asymmetric aero Shimano Dura-Ace style 52/36T spider crankset + inner 36T ring + hollow BB spindle
    HDP._add_cyl(scene, "Bike_InnerChainring", 0.0086, 0.0086, 0.0014, (BB.x, -0.0048, BB.z), m_dark_alloy, verts=24, rot=(math.pi / 2, 0, 0), parent=bike_root)
    HDP._add_cyl(scene, "Bike_BBAxleCap", 0.0036, 0.0036, 0.0175, (BB.x, 0.0, BB.z), m_dark_alloy, verts=16, rot=(math.pi / 2, 0, 0), parent=bike_root)
    for ai, ang_deg in enumerate((22, 112, 202, 292)):
        a = math.radians(ang_deg)
        p0 = (BB.x + 0.0022 * math.cos(a), -0.0074, BB.z + 0.0022 * math.sin(a))
        p1 = (BB.x + 0.0112 * math.cos(a), -0.0072, BB.z + 0.0112 * math.sin(a))
        P2._add_tube_curve(scene, f"Bike_SpiderArm_{ai}", [p0, p1], [0.0022, 0.0014], m_dark_alloy, parent=bike_root, bevel_res=2)

    # 2) Clipless SPD-SL road pedals on both right & left crank tips
    HDP._add_box(scene, "Bike_PedalR", (0.0068, 0.0064, 0.0020), (BB.x + 0.015, -0.0130, BB.z - 0.010), m_dark_alloy, bevel=0.0005, parent=bike_root)
    HDP._add_box(scene, "Bike_PedalL", (0.0068, 0.0064, 0.0020), (BB.x - 0.015,  0.0130, BB.z + 0.010), m_dark_alloy, bevel=0.0005, parent=bike_root)

    # 3) Sculpted Rear Derailleur (hanger + parallelogram body + carbon pulley cage + 2 metallic jockey wheels!)
    rd_x = REAR_X + 0.003
    rd_y = -0.0086
    rd_z = WHEEL_Z - 0.0095
    HDP._add_box(scene, "Bike_RD_Body", (0.0085, 0.0046, 0.0065), (rd_x, rd_y, rd_z), m_dark_alloy, bevel=0.0008, rot=(0, 0.28, 0), parent=bike_root)
    HDP._add_box(scene, "Bike_RD_Cage", (0.0038, 0.0024, 0.0135), (rd_x + 0.0028, rd_y, rd_z - 0.0085), m_carbon, bevel=0.0005, rot=(0, -0.22, 0), parent=bike_root)
    HDP._add_cyl(scene, "Bike_RD_JockeyTop", 0.0030, 0.0030, 0.0022, (rd_x + 0.0012, rd_y, rd_z - 0.0042), m_metal, verts=14, rot=(math.pi / 2, 0, 0), parent=bike_root)
    HDP._add_cyl(scene, "Bike_RD_JockeyBot", 0.0034, 0.0034, 0.0022, (rd_x + 0.0044, rd_y, rd_z - 0.0132), m_metal, verts=14, rot=(math.pi / 2, 0, 0), parent=bike_root)

    # 4) Front derailleur cage above chainring + front/rear flat-mount disc brake calipers
    HDP._add_box(scene, "Bike_FD_Cage", (0.0095, 0.0038, 0.0055), (BB.x - 0.004, -0.0065, BB.z + 0.0165), m_metal, bevel=0.0006, rot=(0, -0.18, 0), parent=bike_root)
    HDP._add_box(scene, "Bike_CaliperRear", (0.0075, 0.0048, 0.0052), (REAR_X + 0.008, 0.0062, WHEEL_Z + 0.0035), m_dark_alloy, bevel=0.0008, parent=bike_root)
    HDP._add_box(scene, "Bike_CaliperFront", (0.0068, 0.0048, 0.0058), (FRONT_X - 0.007, 0.0062, WHEEL_Z + 0.0055), m_dark_alloy, bevel=0.0008, parent=bike_root)

    # 5) Shift Cervélo bike +4.2 cm along +Y (viewer RIGHT, away from Ballon d'Or -> 0% overlap in trophy-ballon closeup!)
    #    Note: Bike_RearWheel is still parented to bike_root at this stage in bake_stage2_v8.py, so moving bike_root moves everything together!
    bike_root.location.y += 0.042
    bpy.context.view_layer.update()
    mn, mx = _world_bbox(bike_root)
    print(
        f"[STAGE2-V15] B4: Added full Cervélo drivetrain & shifted +4.2 cm right: "
        f"x=[{mn.x:.3f},{mx.x:.3f}] y=[{mn.y:.3f},{mx.y:.3f}] z=[{mn.z:.4f},{mx.z:.4f}]",
        flush=True,
    )


def upgrade_desk_mat_and_folio_v15(scene):
    """B5: Flatten Desk_WoolFeltPad perimeter vertices cleanly flush onto solid oak + nudge Folio +1.6 cm back."""
    pad = bpy.data.objects.get("Desk_WoolFeltPad")
    if pad and pad.type == "MESH" and pad.data:
        me = pad.data
        xs = [v.co.x for v in me.vertices]
        ys = [v.co.y for v in me.vertices]
        zs = [v.co.z for v in me.vertices]
        xmin, xmax = min(xs), max(xs)
        ymin, ymax = min(ys), max(ys)
        zmin = min(zs)
        xmid, ymid = 0.5 * (xmin + xmax), 0.5 * (ymin + ymax)
        xhw = max(1e-4, 0.5 * (xmax - xmin))
        yhw = max(1e-4, 0.5 * (ymax - ymin))
        for v in me.vertices:
            # Smoothly suppress vertical curl toward perimeter edges so ALL 4 corners sit 100% flush on desk oak!
            nx = abs(v.co.x - xmid) / xhw
            ny = abs(v.co.y - ymid) / yhw
            edge_t = max(nx, ny)
            flat_factor = max(0.0, 1.0 - max(0.0, (edge_t - 0.62) / 0.32))
            if v.co.z > zmin + 0.0018:
                # Top surface: keep exact 2.2mm felt thickness + tiny <0.25mm center weave softness, ZERO corner curl!
                top_excess = max(0.0, v.co.z - (zmin + 0.0024))
                v.co.z = zmin + 0.0024 + top_excess * 0.12 * flat_factor
            else:
                # Bottom surface strictly flush at zmin!
                v.co.z = zmin
        me.update()
        # Snap bottom flush onto oak desk z = 0.0003
        mn, mx = _world_bbox(pad)
        pad.location.z += (0.0003 - mn.z)
        mn, mx = _world_bbox(pad)
        print(f"[STAGE2-V15] B5: Flattened Desk_WoolFeltPad edges flush: z=[{mn.z:.4f},{mx.z:.4f}] (ZERO lifted corner!)", flush=True)

    f_root = bpy.data.objects.get("Hero_Folio_Root")
    if f_root:
        f_root.location.y += 0.016
        f_mn, f_mx = _world_bbox(f_root)
        print(f"[STAGE2-V15] B5: Nudged Hero_Folio_Root +1.6cm back: y=[{f_mn.y:.3f},{f_mx.y:.3f}]", flush=True)


def upgrade_cat_cushion_indentation_v15(scene):
    """B6: Smooth Gaussian indentation on leather lounge cushion beneath sleeping cat + seat cat 7mm deeper."""
    cat_root = bpy.data.objects.get("Hero_SleepingCat_Root")
    if not cat_root:
        return
    cat_mn, cat_mx = _world_bbox(cat_root)
    cx = 0.5 * (cat_mn.x + cat_mx.x)
    cy = 0.5 * (cat_mn.y + cat_mx.y)
    cat_bottom_z = cat_mn.z

    # Find cognac lounge chair mesh(es)
    chair_objs = [
        o for o in bpy.data.objects
        if o.type == "MESH" and ("mid_century_lounge_chair" in o.name.lower() or any(s.material and "lounge_chair" in s.material.name.lower() for s in o.material_slots))
    ]
    dented_verts = 0
    for ch in chair_objs:
        mw = ch.matrix_world
        mwi = mw.inverted()
        me = ch.data
        for v in me.vertices:
            wp = mw @ v.co
            dx = wp.x - cx
            dy = wp.y - cy
            r2 = dx * dx + dy * dy
            # Strictly target leather seat cushion top around the cat footprint (never legs, backrest, or walnut arms!)
            if r2 < 0.24 * 0.24 and (cat_bottom_z - 0.045) <= wp.z <= (cat_bottom_z + 0.055):
                w = math.exp(-r2 / (2.0 * 0.135 * 0.135))
                # Soft 1.5 cm plush leather compression under cat's weight
                wp.z -= 0.015 * w
                v.co = mwi @ wp
                dented_verts += 1
        me.update()

    # Nestle the sleeping tabby cat 7.5 mm physically into the indented cognac leather cushion!
    cat_root.location.z -= 0.0075
    bpy.context.view_layer.update()
    print(f"[STAGE2-V15] B6: Indented {dented_verts} leather cushion verts under sleeping cat & seated cat 7.5mm deeper!", flush=True)


def run_all_v15_upgrades(scene, ns):
    upgrade_left_rear_minimalist_bench_v15(scene, ns)
    upgrade_desk_lamp_and_floor_lamp_clearance_v15(scene)
    upgrade_cervelo_drivetrain_and_spacing_v15(scene, ns)
    upgrade_desk_mat_and_folio_v15(scene)
    upgrade_cat_cushion_indentation_v15(scene)
    bpy.context.view_layer.update()

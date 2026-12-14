"""High-craft personalized 3D prop builders for 空想阁 · LJWen V2 (Stage 1 Curation — Ticket 07).
All geometry follows Blender coordinate convention (X right, Y back toward window, Z up, desk surface Z = 0.0).
Zero cheap primitive blobs: uses Khronos sculpted shoe base mesh morphing, geodesic beveled Ballon d'Or + raw
pyrite crystal cluster, aero Cervélo road bike with real spokes & tan-wall tires, Catmull-Clark subdiv Level 3
organic sculpting for Demogorgon / Sky Candle Kid / curled sleeping orange-white cat, TRC-214 walkie-talkie,
Argentina Mate gourd + Bombilla, and 3400K ultra-clear glass display shoe cabinet.
"""
import math
import random
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

import hero_desk_props as HDP


def _add_uv_sphere(scene, name, radius, loc, mat, segs=48, rings=24, rot=(0, 0, 0), parent=None, scale=(1, 1, 1)):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    uv_l = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            v = loop.vert.co.normalized()
            u = 0.5 + math.atan2(v.y, v.x) / (2.0 * math.pi)
            vv = 0.5 + math.asin(max(-1.0, min(1.0, v.z))) / math.pi
            loop[uv_l].uv = (u, vv)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.scale = Vector(scale)
    return obj


def _add_tube_curve(scene, name, pts, radii, mat, parent=None, bevel_res=4, closed=False):
    """Smooth variable-radius 3D curve converted to mesh (ideal for limbs, bike tubes, cat tail, bombilla, ribbons)."""
    cd = bpy.data.curves.new(name, type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = 1.0
    cd.bevel_resolution = bevel_res
    cd.use_fill_caps = True
    sp = cd.splines.new("NURBS" if len(pts) >= 4 else "POLY")
    sp.points.add(len(pts) - 1)
    for i, (p, r) in enumerate(zip(pts, radii)):
        sp.points[i].co = (p[0], p[1], p[2], 1.0)
        sp.points[i].radius = r
    if sp.type == "NURBS":
        sp.use_endpoint_u = not closed
        sp.use_cyclic_u = closed
        sp.order_u = min(4, len(pts))
    else:
        sp.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, cd)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj.select_set(False)
    for p in obj.data.polygons:
        p.use_smooth = True
    if parent:
        obj.parent = parent
    return obj


def _add_subdiv_blob(scene, name, loc, scale, mat, rot=(0, 0, 0), parent=None, subdiv=3, deform_fn=None):
    """Smooth organic sculpted form built from icosphere + custom deformation + Catmull-Clark subdivision."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in bm.verts:
        co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
        if deform_fn is not None:
            co = deform_fn(co, v.co)
        v.co = co
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_l = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            vn = loop.vert.co.normalized()
            loop[uv_l].uv = (0.5 + math.atan2(vn.y, vn.x) / (2 * math.pi), 0.5 + math.asin(max(-1.0, min(1.0, vn.z))) / math.pi)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    if subdiv > 0:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subdiv
        mod.render_levels = subdiv
    if parent:
        obj.parent = parent
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    return obj


# ==================== 1. TRANSPARENT 3-BAY 3400K GLASS SHOE DISPLAY CABINET ====================

def build_glass_shoe_cabinet(scene, pos, mats, add_light_fn):
    """Replaces old closed 3-door credenza with a deep walnut + 3-bay ultra-clear glass shoe showcase.
    Returns (root, bay_centers_world, cabinet_lights, cabinet_emissive_mats)."""
    root = bpy.data.objects.new("Hero_ShoeCabinet_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)  # pos = (CRED_X, CRED_Y, FLOOR_Z)

    W_Y = 1.36   # Length along left wall (Y)
    D_X = 0.44   # Depth out from left wall (X)
    LEG_H = 0.16
    BODY_H = 0.60
    TOP_TH = 0.032
    TOP_Z = LEG_H + BODY_H + TOP_TH  # 0.792m above floor!

    mat_walnut = mats["walnut"]
    mat_oak = mats["desk_oak"]
    mat_brass = mats["brass"]
    mat_back = mats["cabinet_interior"]
    mat_glass = mats["display_glass"]
    mat_led = mats["cabinet_led_strip"]

    # 4 splayed walnut legs with brushed-brass ferrules
    for lx in [-0.15, 0.15]:
        for ly in [-0.57, 0.57]:
            HDP._add_cyl(scene, f"ShoeCab_Leg_{lx:.2f}_{ly:.2f}", 0.013, 0.021, LEG_H, (lx, ly, LEG_H * 0.5), mat_walnut, verts=16, parent=root)
            HDP._add_cyl(scene, f"ShoeCab_Foot_{lx:.2f}_{ly:.2f}", 0.0135, 0.0145, 0.028, (lx, ly, 0.014), mat_brass, verts=16, parent=root)

    # Bottom deck, top oak-walnut counter slab, back panel, left/right outer walls & 2 inner dividers
    HDP._add_box(scene, "ShoeCab_Bot", (D_X, W_Y, 0.028), (0.0, 0.0, LEG_H + 0.014), mat_walnut, bevel=0.004, parent=root)
    HDP._add_box(scene, "ShoeCab_Top", (D_X + 0.03, W_Y + 0.04, TOP_TH), (0.01, 0.0, TOP_Z - TOP_TH * 0.5), mat_oak, bevel=0.005, parent=root)
    HDP._add_box(scene, "ShoeCab_Back", (0.020, W_Y - 0.02, BODY_H), (-D_X * 0.5 + 0.01, 0.0, LEG_H + BODY_H * 0.5), mat_back, parent=root)

    # Outer & inner vertical partitions dividing into 3 equal showcase bays along Y
    bay_w = (W_Y - 0.028 * 4) / 3.0  # ~0.416m per bay!
    for idx, py in enumerate([-W_Y * 0.5 + 0.014, -bay_w * 0.5 - 0.014, bay_w * 0.5 + 0.014, W_Y * 0.5 - 0.014]):
        HDP._add_box(scene, f"ShoeCab_Part_{idx}", (D_X - 0.01, 0.026, BODY_H - 0.02), (0.0, py, LEG_H + BODY_H * 0.5), mat_walnut, bevel=0.003, parent=root)

    # Two-tier interior layout: elevated eye-level sneaker showcase shelf (`0.27m` above cab bottom) so all 3 Adidas racers
    # sit prominently right beneath the 3400K LED bars, with a neat dark lower compartment below (zero hollow cavern!).
    floor_inner_z = LEG_H + 0.028
    shelf_mid_z = floor_inner_z + 0.255
    bay_ys = [-bay_w - 0.028, 0.0, bay_w + 0.028]
    bay_centers = []
    cab_lights = []

    for bi, by in enumerate(bay_ys):
        # Upper sneaker showcase shelf in warm walnut + dark felt display pad
        HDP._add_box(scene, f"ShoeCab_MidShelf_{bi}", (D_X - 0.055, bay_w - 0.008, 0.020), (-0.005, by, shelf_mid_z), mat_walnut, bevel=0.002, parent=root)
        HDP._add_box(scene, f"ShoeCab_Plinth_{bi}", (0.32, bay_w - 0.036, 0.012), (0.01, by, shelf_mid_z + 0.016), mat_back, bevel=0.002, parent=root)
        # Discreet matte charcoal Adidas shoebox tucked neatly on lower compartment shelf (authentic runner's cabinet!)
        HDP._add_box(scene, f"ShoeCab_LowerBox_{bi}", (0.28, 0.30, 0.115), (-0.01, by, floor_inner_z + 0.058), mats["mon_chassis"], bevel=0.003, rot=(0, 0, 0.06 * (bi - 1)), parent=root)
        HDP._add_box(scene, f"ShoeCab_LowerBoxLid_{bi}", (0.29, 0.31, 0.024), (-0.01, by, floor_inner_z + 0.110), mat_walnut, bevel=0.002, rot=(0, 0, 0.06 * (bi - 1)), parent=root)

        # Slim architectural walnut/charcoal glass door frame on +X front face
        fx = D_X * 0.5 - 0.008
        frame_z = LEG_H + BODY_H * 0.5
        frame_h = BODY_H - 0.042
        frame_w = bay_w - 0.010
        bar = 0.018
        HDP._add_box(scene, f"ShoeCab_DrT_{bi}", (0.016, frame_w, bar), (fx, by, frame_z + frame_h * 0.5 - bar * 0.5), mat_walnut, bevel=0.002, parent=root)
        HDP._add_box(scene, f"ShoeCab_DrB_{bi}", (0.016, frame_w, bar), (fx, by, frame_z - frame_h * 0.5 + bar * 0.5), mat_walnut, bevel=0.002, parent=root)
        HDP._add_box(scene, f"ShoeCab_DrL_{bi}", (0.016, bar, frame_h - bar * 2), (fx, by - frame_w * 0.5 + bar * 0.5, frame_z), mat_walnut, bevel=0.002, parent=root)
        HDP._add_box(scene, f"ShoeCab_DrR_{bi}", (0.016, bar, frame_h - bar * 2), (fx, by + frame_w * 0.5 - bar * 0.5, frame_z), mat_walnut, bevel=0.002, parent=root)
        pull_side = -1 if bi == 2 else 1
        HDP._add_box(scene, f"ShoeCab_Pull_{bi}", (0.014, 0.008, 0.056), (fx + 0.012, by + pull_side * (frame_w * 0.5 - 0.030), frame_z), mat_brass, bevel=0.002, parent=root)

        gp = HDP._add_plane(scene, f"ShoeCab_Glass_{bi}", frame_w - bar * 2, frame_h - bar * 2, (fx, by, frame_z), mat_glass, rot=(math.pi / 2, 0.0, math.pi / 2), parent=root)
        gp.visible_shadow = False

        # Recessed 3400K neutral-warm LED diffuser bar tucked behind top door rail
        led_z = LEG_H + BODY_H - 0.036
        HDP._add_box(scene, f"ShoeCab_LED_{bi}", (0.012, frame_w - 0.05, 0.008), (fx - 0.036, by, led_z), mat_led, parent=root)

        l_obj = add_light_fn(
            f"L_ShoeBay_{bi}", "AREA",
            (pos[0] + fx - 0.065, pos[1] + by, pos[2] + led_z - 0.016),
            energy=5.8, color=(1.0, 0.88, 0.74),  # 3400K true-color showcase glow!
            size=0.14, size_y=frame_w - 0.08, shape="RECTANGLE",
            rot=(0.0, math.radians(-18), 0.0),
        )
        l_obj.visible_camera = False
        cab_lights.append(l_obj)

        bay_centers.append((pos[0] + 0.01, pos[1] + by, pos[2] + shelf_mid_z + 0.022))

    return root, bay_centers, pos[2] + TOP_Z, cab_lights


# ==================== 2. MORPHED KHRONOS RUNNING SHOE PAIRS (ADIOS 9 / PRO 4 HAKONE / SEN 11) ====================

def _create_morphed_shoe(scene, name, glb_path: Path, livery_mat, style: str, target_len=0.285, mirror_y=False):
    """Import Khronos 13.5k-vert athletic shoe, morph midsole & forefoot rocker to match Adios 9 / Pro 4 / Sen 11,
    and apply crisp side-projected lateral UV mapping (u: Heel 0 -> Toe 1, v: Outsole 0 -> Collar 1)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    imp = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in imp if o.type == "MESH"]
    mesh_obj = meshes[0]

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in imp:
        if o != mesh_obj and o in bpy.data.objects.values():
            bpy.data.objects.remove(o, do_unlink=True)

    mesh_obj.name = name
    me = mesh_obj.data

    # Compute raw bounds (remember probed earlier: -X = heel, +X = toe, Z = up)
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    xmin, xmax = min(xs), max(xs)
    ymin, ymax = min(ys), max(ys)
    zmin, zmax = min(zs), max(zs)
    xlen = max(1e-4, xmax - xmin)
    zlen = max(1e-4, zmax - zmin)
    yc = 0.5 * (ymin + ymax)
    xc = 0.5 * (xmin + xmax)

    # Style-specific silhouette sculpt morphing!
    for v in me.vertices:
        u = (v.co.x - xmin) / xlen          # 0 heel -> 1 toe
        vz = (v.co.z - zmin) / zlen         # 0 outsole -> 1 collar top
        nx = v.co.x - xc
        ny = (v.co.y - yc) * (-1.0 if mirror_y else 1.0)
        nz = v.co.z - zmin

        if style == "pro4":
            # Adios Pro 4: Monumental thick Lightstrike Pro max-stack midsole + bold forefoot upward rocker!
            mid_boost = 0.026 * (1.0 - min(1.0, vz / 0.42))
            rocker = 0.024 * max(0.0, (u - 0.62) / 0.38) ** 2.1
            nz = nz * 1.06 + mid_boost + rocker
            # Sleeker low racing heel collar
            if vz > 0.65:
                nz -= 0.012 * ((vz - 0.65) / 0.35)
        elif style == "sen11":
            # Takumi Sen 11: Compact aggressive mid-low road racer, razor-sharp toe taper
            rocker = 0.016 * max(0.0, (u - 0.68) / 0.32) ** 2.0
            nz = nz * 0.94 + rocker + 0.008 * (1.0 - min(1.0, vz / 0.35))
            ny *= (0.94 - 0.06 * max(0.0, u - 0.5))
        else:  # adios9
            # Adios 9: Ultra-low classic ground-feel racing flat silhouette!
            rocker = 0.010 * max(0.0, (u - 0.72) / 0.28) ** 1.9
            nz = nz * 0.84 + rocker
            ny *= 0.92

        v.co = Vector((nx, ny, nz))

    if mirror_y:
        # Flip normals cleanly after mirroring Y
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()

    # Normalize scale to exact target shoe length & seat bottom cleanly at z = 0
    xs2 = [v.co.x for v in me.vertices]
    zs2 = [v.co.z for v in me.vertices]
    s = target_len / max(1e-4, max(xs2) - min(xs2))
    zmin2 = min(zs2)
    zmax2 = max(zs2)
    xmin2, xmax2 = min(xs2), max(xs2)
    for v in me.vertices:
        v.co = Vector(((v.co.x - 0.5 * (xmin2 + xmax2)) * s, v.co.y * s, (v.co.z - zmin2) * s))

    # Write clean lateral side-projected UVs onto UVMap (u: heel 0 -> toe 1, v: outsole 0 -> collar 1)
    xs3 = [v.co.x for v in me.vertices]
    zs3 = [v.co.z for v in me.vertices]
    x0, x1 = min(xs3), max(xs3)
    z0, z1 = min(zs3), max(zs3)
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv_layer = me.uv_layers.active.data
    for poly in me.polygons:
        poly.use_smooth = True
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uu = (co.x - x0) / max(1e-4, x1 - x0)
            vv = (co.z - z0) / max(1e-4, z1 - z0)
            uv_layer[li].uv = (uu, vv)

    me.materials.clear()
    me.materials.append(livery_mat)
    me.update()
    return mesh_obj


def build_adidas_shoe_pair(scene, prefix, glb_path: Path, livery_mat, style: str, bay_center, face_room_rot_z=0.0, riser_mat=None):
    """Place a ZERO-CLIPPING museum-staggered pair inside a glass cabinet bay:
    - Front outer shoe sits cleanly forward at crisp ~82.5° parallel lateral side profile showing full Three Stripes!
    - Rear inner shoe sits parallel (~80.2°) on a sleek 3.4 cm dark-walnut stepped sneaker display riser behind it,
      guaranteeing > 1.8 cm horizontal air gap + 3.4 cm vertical elevation so zero toes/uppers ever intersect!"""
    root = bpy.data.objects.new(f"Pair_{prefix}", None)
    scene.collection.objects.link(root)
    root.location = Vector(bay_center)
    root.rotation_euler = Euler((0.0, 0.0, face_room_rot_z), "XYZ")

    # Sleek dark-walnut rear display riser block elevating the back shoe gracefully into clear view!
    riser_h = 0.034 if riser_mat is not None else 0.0
    if riser_mat is not None:
        HDP._add_box(scene, f"{prefix}_Riser", (0.114, 0.278, riser_h), (-0.076, 0.038, riser_h * 0.5), riser_mat, bevel=0.0025, parent=root)

    # CRITICAL: glTF imports default to rotation_mode='QUATERNION', so explicitly switch to 'XYZ' before Euler rotation!
    s_outer = _create_morphed_shoe(scene, f"{prefix}_Outer", glb_path, livery_mat, style, target_len=0.268, mirror_y=False)
    s_outer.rotation_mode = "XYZ"
    s_outer.parent = root
    s_outer.location = Vector((0.072, -0.028, 0.0))
    s_outer.rotation_euler = Euler((0.0, 0.0, 1.44), "XYZ")  # ~82.5° crisp collector side profile!

    # Second shoe staggered parallel behind & elevated cleanly on the walnut riser (ZERO mesh overlap!)
    s_inner = _create_morphed_shoe(scene, f"{prefix}_Inner", glb_path, livery_mat, style, target_len=0.268, mirror_y=True)
    s_inner.rotation_mode = "XYZ"
    s_inner.parent = root
    s_inner.location = Vector((-0.076, 0.038, riser_h))
    s_inner.rotation_euler = Euler((0.0, 0.0, 1.40), "XYZ")
    return root


# ==================== 3. 2022 AL HILM & 2026 TRIONDA FINAL WORLD CUP BALLS ====================

def build_world_cup_ball(scene, name, pos, radius, mat_ball, stand_mat=None, rot=(0.2, 0.4, 0.6)):
    root = bpy.data.objects.new(f"Ball_{name}_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    z_lift = 0.0
    if stand_mat is not None:
        # Discreet low matte-black/walnut cylindrical ring display cradle
        HDP._add_cyl(scene, f"{name}_StandOuter", 0.056, 0.050, 0.020, (0, 0, 0.010), stand_mat, verts=36, parent=root)
        HDP._add_cyl(scene, f"{name}_StandInner", 0.044, 0.044, 0.014, (0, 0, 0.015), stand_mat, verts=32, cap=False, parent=root)
        z_lift = 0.012
    _add_uv_sphere(scene, f"{name}_Sphere", radius, (0, 0, radius + z_lift), mat_ball, segs=56, rings=28, rot=rot, parent=root)
    return root


# ==================== 4. TRUE 1:1 BALLON D'OR (EXACT 12-PENTAGON + 20-HEXAGON 24K MIRROR GOLD + DENSE PYRITE CLUSTER + BLACK MARBLE BASE) ====================

def build_ballon_dor(scene, pos, rot_z, mats):
    """Exact 1:1 recreation of the real Ballon d'Or (`3188b7f7.png`, ~27.5 cm tall):
    - Thick polished black Nero Marquina marble square plinth + thin gleaming 24K gold circular collar ring
    - Wide, squat, densely clustered golden raw pyrite mineral ore mound (175 sharp sparkling faceted micro-crystals!)
    - Exact mathematical Truncated Icosahedron (12 regular pentagons + 20 regular hexagons) with deeply recessed
      sharp V-seams & plump spherized pillowed panels in mirror-polished 24K gold!"""
    root = bpy.data.objects.new("Hero_BallonDor_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    mat_gold = mats["ballon_gold"]
    mat_pyrite = mats["pyrite_ore"]
    mat_marble = mats["ballon_marble"]

    # 1. Thick polished black marble square plinth base + thin gleaming 24K gold collar ring (exact 3188b7f7.png base!)
    HDP._add_box(scene, "BdO_MarblePlinth", (0.146, 0.146, 0.032), (0, 0, 0.016), mat_marble, bevel=0.0022, bevel_seg=3, parent=root)
    HDP._add_cyl(scene, "BdO_GoldCollar", 0.068, 0.070, 0.007, (0, 0, 0.0355), mat_gold, verts=48, parent=root)

    # 2. Wide, Squat, Ultra-Dense Golden Pyrite Raw Crystal Mound (~15.5cm wide × ~6.2cm tall, 175 sharp micro-crystals!)
    # Core dark-gold mineral rock mound underneath so zero gaps show between crystal needles
    _add_subdiv_blob(scene, "BdO_PyriteCore", (0, 0, 0.062), (0.064, 0.064, 0.032), mat_pyrite, parent=root, subdiv=2)

    rng = random.Random(2023)
    bm_p = bmesh.new()
    for ci in range(175):
        ang = rng.uniform(0, 2.0 * math.pi)
        u_r = rng.random() ** 0.55
        rad = u_r * 0.070
        # Dome height profile: taller in inner ring cradling the ball, tapering down cleanly to gold collar edge
        h_dome = 0.056 * math.sqrt(max(0.05, 1.0 - (rad / 0.076) ** 2))
        cx = math.cos(ang) * rad
        cy = math.sin(ang) * rad
        cz = 0.036 + h_dome * rng.uniform(0.55, 1.05)

        # Crisp tiny cubic/rhombic pyrite mineral crystals (8–19 mm) protruding radially outward like real ore!
        s_xy = rng.uniform(0.0085, 0.0185)
        s_z  = rng.uniform(0.0110, 0.0250)
        res = bmesh.ops.create_cube(bm_p, size=1.0)
        c_verts = res["verts"]
        # Outward mineral crystal growth tilt + random facet spin
        tilt_out = rad * 7.5 + rng.uniform(-0.45, 0.45)
        m_rot = (
            Euler((0, 0, ang), "XYZ").to_matrix().to_4x4()
            @ Euler((0, tilt_out, 0), "XYZ").to_matrix().to_4x4()
            @ Euler((rng.uniform(-0.8, 0.8), rng.uniform(-0.8, 0.8), rng.uniform(0, 3.14)), "XYZ").to_matrix().to_4x4()
        )
        m_scl = Matrix.Diagonal((s_xy, s_xy * rng.uniform(0.8, 1.25), s_z, 1.0))
        m_trn = Matrix.Translation((cx, cy, cz))
        bmesh.ops.transform(bm_p, matrix=m_trn @ m_rot @ m_scl, verts=c_verts)

    for f in bm_p.faces:
        f.smooth = False  # Razor-crisp flat crystalline pyrite mirror facets!
    bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
    pyr_mesh = bpy.data.meshes.new("BdO_PyriteCluster")
    bm_p.to_mesh(pyr_mesh)
    bm_p.free()
    pyr_obj = bpy.data.objects.new("BdO_PyriteCluster", pyr_mesh)
    scene.collection.objects.link(pyr_obj)
    pyr_obj.data.materials.append(mat_pyrite)
    pyr_obj.parent = root

    # 3. EXACT MATHEMATICAL TRUNCATED ICOSAHEDRON (12 REGULAR PENTAGONS + 20 REGULAR HEXAGONS) 24K MIRROR GOLD BALL!
    R_BALL = 0.094
    ball_mesh = bpy.data.meshes.new("BdO_GoldBall")
    ball_obj = bpy.data.objects.new("BdO_GoldBall", ball_mesh)
    scene.collection.objects.link(ball_obj)

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
    # Exact 1/3 vertex truncation -> 12 regular pentagons + 20 regular hexagons (60 verts, 32 faces)!
    bmesh.ops.bevel(bm, geom=list(bm.verts), offset=33.3333, offset_type="PERCENT", segments=1, affect="VERTICES")
    for v in bm.verts:
        v.co = v.co.normalized() * R_BALL

    # Step A: Inset each of the 32 panels slightly & push seam perimeter inward -> deep crisp V-channel stitched grooves!
    orig_panels = list(bm.faces)
    seam_verts = set(bm.verts)
    bmesh.ops.inset_individual(bm, faces=orig_panels, thickness=0.0028, depth=0.0018, use_even_offset=True)
    # Pull the original shared seam ring vertices inward by ~3.8% so every pentagon/hexagon boundary forms a razor-crisp dark seam!
    for v in seam_verts:
        v.co = v.co.normalized() * (R_BALL * 0.962)

    # Step B: Second softer inset + subtle outward dome on each panel center -> authentic plump rounded soccer leather pillows!
    bmesh.ops.inset_individual(bm, faces=orig_panels, thickness=0.0085, depth=0.0042, use_even_offset=True)
    bmesh.ops.poke(bm, faces=orig_panels)
    # Spherize inner panel center vertices gently onto outer dome R * 1.028 for lush mirror reflections!
    for v in bm.verts:
        if v not in seam_verts and v.co.length > R_BALL * 0.995:
            # Smoothly project dome verts onto convex spherical envelope
            if len(v.link_edges) in (5, 6):
                v.co = v.co.normalized() * (R_BALL * 1.026)
            else:
                v.co = v.co.normalized() * (R_BALL * 1.010)

    for f in bm.faces:
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ball_mesh)
    bm.free()
    ball_obj.data.materials.append(mat_gold)
    mod = ball_obj.modifiers.new("Subd", "SUBSURF")
    mod.levels = 2
    mod.render_levels = 2
    ball_obj.parent = root
    # Nestled firmly into top of the squat wide pyrite cluster (center at Z=0.178 -> total height ~27.4 cm, exact 3188b7f7.png proportions!)
    ball_obj.location = Vector((0.0, 0.0, 0.178))
    ball_obj.rotation_euler = Euler((0.18, 0.12, 0.35), "XYZ")
    return root


# ==================== 5. 1:10 TOUR DE FRANCE YELLOW JERSEY CERVÉLO AERO ROAD BIKE ====================

def build_cervelo_road_bike(scene, pos, rot_z, mats):
    """1:10 millimeter-accurate Cervélo S5/R5 Tour de France Yellow-to-Carbon-Black aero racing road bike (~22 cm long)
    with deep-section 50mm carbon rims, warm tan-wall tires, stainless spokes, drop bars, chainring & matte black stand!"""
    root = bpy.data.objects.new("Hero_CerveloBike_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    m_frame = mats["bike_yellow_carbon"]
    m_carbon = mats["bike_carbon"]
    m_tire = mats["bike_tire_tread"]
    m_tan = mats["bike_tanwall"]
    m_metal = mats["bike_silver"]
    m_yellow = mats["bike_yellow_solid"]

    # Local bike coordinates: +X forward (front wheel), -X rear (rear wheel), Z up (ground = 0)
    R_TIRE = 0.039
    WHEEL_Z = R_TIRE
    REAR_X = -0.068
    FRONT_X = 0.068
    BB = Vector((-0.008, 0.0, 0.036))      # Bottom bracket
    SEAT_CLAMP = Vector((-0.032, 0.0, 0.102))
    HEAD_TOP = Vector((0.044, 0.0, 0.106))
    HEAD_BOT = Vector((0.050, 0.0, 0.086))
    REAR_HUB = Vector((REAR_X, 0.0, WHEEL_Z))
    FRONT_HUB = Vector((FRONT_X, 0.0, WHEEL_Z))

    # Minimal matte-black rear hub tabletop display stand (keeps bike effortlessly upright!)
    HDP._add_box(scene, "Bike_StandBase", (0.042, 0.056, 0.004), (REAR_X, 0.0, 0.002), m_carbon, bevel=0.001, parent=root)
    for sy in [-1, 1]:
        _add_tube_curve(scene, f"Bike_StandArm_{sy}", [(REAR_X, sy * 0.022, 0.003), (REAR_X, sy * 0.011, WHEEL_Z)], [0.0018, 0.0015], m_carbon, parent=root)

    def add_wheel(prefix, hx, steer_z=0.0):
        wg = bpy.data.objects.new(f"Bike_{prefix}Wheel", None)
        scene.collection.objects.link(wg)
        wg.parent = root
        wg.location = Vector((hx, 0.0, WHEEL_Z))
        wg.rotation_euler = Euler((0.0, 0.0, steer_z), "XYZ")

        # Outer black rubber tire torus + inner warm tan-wall sidewall torus + deep 50mm aero carbon rim!
        def add_torus(tname, maj_r, min_r, mat_t, seg_maj=44, seg_min=14, sy_scale=1.0):
            mesh = bpy.data.meshes.new(tname)
            obj = bpy.data.objects.new(tname, mesh)
            scene.collection.objects.link(obj)
            bm = bmesh.new()
            rings = []
            for i in range(seg_maj):
                a = 2 * math.pi * i / seg_maj
                ca, sa = math.cos(a), math.sin(a)
                ring = []
                for j in range(seg_min):
                    b = 2 * math.pi * j / seg_min
                    r_cur = maj_r + min_r * math.cos(b)
                    y_cur = min_r * math.sin(b) * sy_scale
                    ring.append(bm.verts.new((r_cur * ca, y_cur, r_cur * sa)))
                rings.append(ring)
            for i in range(seg_maj):
                r0, r1 = rings[i], rings[(i + 1) % seg_maj]
                for j in range(seg_min):
                    j2 = (j + 1) % seg_min
                    f = bm.faces.new((r0[j], r1[j], r1[j2], r0[j2]))
                    f.smooth = True
            bm.to_mesh(mesh)
            bm.free()
            obj.data.materials.append(mat_t)
            obj.parent = wg
            return obj

        add_torus(f"Bike_{prefix}_Tread", R_TIRE - 0.0022, 0.0024, m_tire, sy_scale=0.88)
        add_torus(f"Bike_{prefix}_TanWall", R_TIRE - 0.0040, 0.0021, m_tan, sy_scale=0.96)
        # Deep aero 50mm carbon rim (tall radial profile!)
        add_torus(f"Bike_{prefix}_AeroRim", R_TIRE - 0.0076, 0.0036, m_carbon, sy_scale=0.52)

        # Hub + disc brake rotor + 16 fine stainless spokes!
        HDP._add_cyl(scene, f"Bike_{prefix}_Hub", 0.0038, 0.0038, 0.014, (0, 0, 0), m_carbon, verts=16, rot=(math.pi / 2, 0, 0), parent=wg)
        HDP._add_cyl(scene, f"Bike_{prefix}_Rotor", 0.0092, 0.0092, 0.0008, (0, 0.0055, 0), m_metal, verts=24, rot=(math.pi / 2, 0, 0), parent=wg)
        for si in range(16):
            ang = 2 * math.pi * si / 16
            sy = 0.0042 if si % 2 == 0 else -0.0042
            r_rim = R_TIRE - 0.010
            _add_tube_curve(scene, f"Bike_{prefix}_Spoke_{si}", [(0, sy, 0), (r_rim * math.cos(ang), 0.0, r_rim * math.sin(ang))], [0.00045, 0.00045], m_metal, parent=wg, bevel_res=2)
        return wg

    add_wheel("Rear", REAR_X, 0.0)
    add_wheel("Front", FRONT_X, 0.14)  # Slight 8-deg dynamic front-wheel turn!

    # Rear cassette stack (precision silver rings)
    for ci, rc in enumerate([0.0095, 0.0080, 0.0066, 0.0054]):
        HDP._add_cyl(scene, f"Bike_Cassette_{ci}", rc, rc, 0.0010, (REAR_X, -0.0052 - ci * 0.0011, WHEEL_Z), m_metal, verts=18, rot=(math.pi / 2, 0, 0), parent=root)

    # Aero Carbon Main Frame Tubes (Yellow front -> Matte Carbon Black rear!)
    _add_tube_curve(scene, "Bike_TopTube", [tuple(SEAT_CLAMP), tuple(HEAD_TOP)], [0.0034, 0.0042], m_frame, parent=root)
    _add_tube_curve(scene, "Bike_DownTube", [tuple(BB), tuple(HEAD_BOT)], [0.0052, 0.0050], m_frame, parent=root)
    _add_tube_curve(scene, "Bike_SeatTube", [tuple(BB), tuple(SEAT_CLAMP)], [0.0044, 0.0036], m_carbon, parent=root)
    _add_tube_curve(scene, "Bike_HeadTube", [tuple(HEAD_BOT), tuple(HEAD_TOP)], [0.0046, 0.0044], m_yellow, parent=root)

    # Dropped aero seatstays & chainstays (split left/right around rear wheel!)
    for sy in [-1, 1]:
        _add_tube_curve(scene, f"Bike_ChainStay_{sy}", [tuple(BB + Vector((0, sy * 0.004, 0))), (REAR_X, sy * 0.008, WHEEL_Z)], [0.0028, 0.0018], m_carbon, parent=root)
        _add_tube_curve(scene, f"Bike_SeatStay_{sy}", [tuple(SEAT_CLAMP + Vector((0.005, sy * 0.003, -0.012))), (REAR_X, sy * 0.0075, WHEEL_Z)], [0.0018, 0.0015], m_carbon, parent=root)
        # Yellow bladed Cervélo aero front fork!
        _add_tube_curve(scene, f"Bike_Fork_{sy}", [tuple(HEAD_BOT + Vector((0, sy * 0.0035, 0))), (FRONT_X, sy * 0.0072, WHEEL_Z)], [0.0034, 0.0020], m_yellow, parent=root)

    # Aero seatpost + slim black pro racing saddle
    SADDLE_P = SEAT_CLAMP + Vector((-0.009, 0.0, 0.024))
    _add_tube_curve(scene, "Bike_SeatPost", [tuple(SEAT_CLAMP), tuple(SADDLE_P)], [0.0028, 0.0026], m_carbon, parent=root)
    _add_subdiv_blob(scene, "Bike_Saddle", tuple(SADDLE_P + Vector((0.002, 0, 0.004))), (0.017, 0.0075, 0.0035), m_carbon, parent=root, subdiv=2)

    # Aero Stem + Drop Handlebars + Dual Brake Hoods!
    STEM_END = HEAD_TOP + Vector((0.016, 0.0, 0.006))
    _add_tube_curve(scene, "Bike_Stem", [tuple(HEAD_TOP + Vector((-0.001, 0, 0.003))), tuple(STEM_END)], [0.0032, 0.0030], m_carbon, parent=root)
    for sy in [-1, 1]:
        bar_pts = [
            tuple(STEM_END),
            tuple(STEM_END + Vector((0.002, sy * 0.022, 0.0))),
            tuple(STEM_END + Vector((0.012, sy * 0.023, -0.002))),
            tuple(STEM_END + Vector((0.014, sy * 0.023, -0.014))),
            tuple(STEM_END + Vector((0.001, sy * 0.023, -0.020))),
        ]
        _add_tube_curve(scene, f"Bike_DropBar_{sy}", bar_pts, [0.0022, 0.0022, 0.0022, 0.0022, 0.0021], m_carbon, parent=root)
        # Ergonomic shift/brake hood jutting forward-up
        HDP._add_box(scene, f"Bike_Hood_{sy}", (0.009, 0.0045, 0.008), tuple(STEM_END + Vector((0.015, sy * 0.023, 0.003))), m_carbon, bevel=0.0015, rot=(0, 0.35, 0), parent=root)

    # Crankset, large aero outer chainring (54T) & chain!
    HDP._add_cyl(scene, "Bike_Chainring", 0.0125, 0.0125, 0.0016, (BB.x, -0.0065, BB.z), m_carbon, verts=28, rot=(math.pi / 2, 0, 0), parent=root)
    HDP._add_cyl(scene, "Bike_ChainringRing", 0.0110, 0.0110, 0.0018, (BB.x, -0.0068, BB.z), m_metal, verts=28, rot=(math.pi / 2, 0, 0), cap=False, parent=root)
    _add_tube_curve(scene, "Bike_CrankR", [(BB.x, -0.008, BB.z), (BB.x + 0.015, -0.009, BB.z - 0.010)], [0.0020, 0.0016], m_carbon, parent=root)
    _add_tube_curve(scene, "Bike_CrankL", [(BB.x, 0.008, BB.z), (BB.x - 0.015, 0.009, BB.z + 0.010)], [0.0020, 0.0016], m_carbon, parent=root)
    _add_tube_curve(scene, "Bike_ChainTop", [(REAR_X, -0.007, WHEEL_Z + 0.008), (BB.x, -0.007, BB.z + 0.012)], [0.0007, 0.0007], m_metal, parent=root)
    _add_tube_curve(scene, "Bike_ChainBot", [(REAR_X, -0.007, WHEEL_Z - 0.008), (BB.x, -0.007, BB.z - 0.012)], [0.0007, 0.0007], m_metal, parent=root)
    return root


# ==================== 6. LEFT WALL PICTURE LEDGE + 3 VERTICAL HERO PRINTS + TICKET + HALF-MARATHON MEDAL ====================

def build_left_hero_picture_ledge(scene, wall_x, cy, z_ledge, mats):
    """Slim deep walnut picture ledge on left wall with 3 asymmetric vertical heavy-stock leaning prints
    (Osako left, tallest Messi center, Vingegaard × Pogačar right), vintage Bernabéu ticket stub,
    and user's draped dark-ribbon half-marathon finisher medal."""
    root = bpy.data.objects.new("Hero_SportsLedge_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector((wall_x, cy, z_ledge))

    mat_walnut = mats["walnut"]
    mat_paper_edge = mats["paper"]
    mat_brass = mats["brass"]

    # Slim floating walnut picture ledge (1.42m wide along Y, 0.078m deep along +X — generous anchor for enlarged +10% prints!)
    L_Y = 1.42
    D_X = 0.078
    HDP._add_box(scene, "Ledge_Base", (D_X, L_Y, 0.022), (D_X * 0.5, 0.0, 0.0), mat_walnut, bevel=0.003, parent=root)
    HDP._add_box(scene, "Ledge_BackRail", (0.012, L_Y, 0.042), (0.006, 0.0, 0.020), mat_walnut, bevel=0.002, parent=root)
    HDP._add_box(scene, "Ledge_FrontLip", (0.012, L_Y, 0.022), (D_X - 0.006, 0.0, 0.014), mat_walnut, bevel=0.002, parent=root)

    def add_leaning_print(name, pw, ph, py, px_foot, tilt_rad, art_mat, yaw=0.0):
        # Heavy 5mm museum archival board leaning gracefully against left wall (facing +X into room!)
        grp = bpy.data.objects.new(name, None)
        scene.collection.objects.link(grp)
        grp.parent = root
        grp.location = Vector((px_foot, py, 0.012))
        grp.rotation_euler = Euler((0.0, -tilt_rad, yaw), "XYZ")  # Negative Y tilt leans top toward -X wall!
        HDP._add_box(scene, f"{name}_Board", (0.006, pw + 0.006, ph + 0.006), (0.0, 0.0, ph * 0.5), mats["mon_chassis"], bevel=0.0012, parent=grp)
        # Artwork front plane facing +X (plane normal is +Z -> rotate Y by +pi/2, Z by +pi/2? Let's verify cleanly!)
        # Actually build explicit quad facing +X with guaranteed upright UV (0,0)=bot-left (-Y, bot), (1,1)=top-right (+Y, top)!
        # WAIT: From room looking toward LEFT wall (-X), "left" of viewer is -Y, "right" of viewer is +Y!!
        # Let's check: viewer at (1.2, -1.5) looking at (-2.4, -0.5):
        #   Forward vector = (-3.6, 1.0, 0) ~ -X
        #   Up = +Z
        #   Viewer's RIGHT = Forward x Up = (-1, 0, 0) x (0, 0, 1) = (0, +1, 0) = +Y!!
        #   Viewer's LEFT  = -Y!!
        # YES!! So u=0 is at -Y (left), u=1 is at +Y (right), v=0 is bottom (z=0), v=1 is top (z=ph)!!
        mesh = bpy.data.meshes.new(f"{name}_Art")
        obj = bpy.data.objects.new(f"{name}_Art", mesh)
        scene.collection.objects.link(obj)
        bm = bmesh.new()
        v0 = bm.verts.new((0.0036, -pw * 0.5, 0.003))
        v1 = bm.verts.new((0.0036,  pw * 0.5, 0.003))
        v2 = bm.verts.new((0.0036,  pw * 0.5, ph + 0.003))
        v3 = bm.verts.new((0.0036, -pw * 0.5, ph + 0.003))
        f = bm.faces.new((v0, v1, v2, v3))
        uv_l = bm.loops.layers.uv.new("UVMap")
        for loop, uv in zip(f.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
            loop[uv_l].uv = uv
        bm.to_mesh(mesh)
        bm.free()
        obj.data.materials.append(art_mat)
        obj.parent = grp
        return grp

    # 3 staggered enlarged (+10%) vertical prints (viewer's Left = -Y = Osako, Center = tallest Messi, Right = +Y = Vingegaard × Pogačar!)
    add_leaning_print("HeroPrint_Osako",      0.374, 0.468, -0.43, 0.056, 0.088, mats["hero_osako"], yaw=0.022)
    add_leaning_print("HeroPrint_Messi",      0.396, 0.594,  0.00, 0.044, 0.062, mats["hero_messi"], yaw=0.0)
    add_leaning_print("HeroPrint_Vingegaard", 0.374, 0.468,  0.43, 0.056, 0.085, mats["hero_vingegaard"], yaw=-0.020)

    # Micro-prop 1: Vintage Bernabéu ticket stub `23.04.2017 · 92'` tucked playfully at Messi's front-left corner!
    tk_grp = bpy.data.objects.new("HeroLedge_Ticket", None)
    scene.collection.objects.link(tk_grp)
    tk_grp.parent = root
    tk_grp.location = Vector((0.064, -0.155, 0.013))
    tk_grp.rotation_euler = Euler((0.0, -0.14, 0.08), "XYZ")
    t_mesh = bpy.data.meshes.new("TicketStub_Mesh")
    t_obj = bpy.data.objects.new("TicketStub_Mesh", t_mesh)
    scene.collection.objects.link(t_obj)
    bm = bmesh.new()
    tw, th = 0.086, 0.038
    f = bm.faces.new((
        bm.verts.new((0.001, -tw * 0.5, 0.0)),
        bm.verts.new((0.001,  tw * 0.5, 0.0)),
        bm.verts.new((0.001,  tw * 0.5, th)),
        bm.verts.new((0.001, -tw * 0.5, th)),
    ))
    uv_l = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv_l].uv = uv
    bm.to_mesh(t_mesh)
    bm.free()
    t_obj.data.materials.append(mats["ticket_bernabeu"])
    mod = t_obj.modifiers.new("Thick", "SOLIDIFY")
    mod.thickness = 0.0008
    t_obj.parent = tk_grp

    # Micro-prop 2: Authentic flat wide-ribbon Half-Marathon Finisher Medal (`21.1K FINISHER`) with ZERO sphere-smoothing illusion!
    my = -0.635
    # 1) True flat woven dark-terracotta/navy finisher lanyard ribbon (18mm wide × 1.8mm thick) folded cleanly over ledge lip!
    rib_mesh = bpy.data.meshes.new("Ledge_MedalRibbonFlat")
    rib_obj = bpy.data.objects.new("Ledge_MedalRibbonFlat", rib_mesh)
    scene.collection.objects.link(rib_obj)
    bm_r = bmesh.new()
    rib_profile = [
        (0.022, 0.014, 0.010),   # Tucked on shelf top
        (0.068, 0.026, 0.010),   # Over front lip
        (0.084, 0.020, 0.0098),  # Rounded fold over lip
        (0.086, -0.005, 0.0094), # Hanging down
        (0.084, -0.041, 0.0082), # Slight taper into medal bail slot
    ]
    rows_r = []
    for rx_p, rz_p, hw in rib_profile:
        rows_r.append([
            bm_r.verts.new((rx_p, my - hw, rz_p)),
            bm_r.verts.new((rx_p, my + hw, rz_p)),
        ])
    for i in range(len(rows_r) - 1):
        f = bm_r.faces.new((rows_r[i][0], rows_r[i][1], rows_r[i + 1][1], rows_r[i + 1][0]))
        f.smooth = True
    bm_r.to_mesh(rib_mesh)
    bm_r.free()
    rib_obj.data.materials.append(mats["ribbon"])
    mod_rt = rib_obj.modifiers.new("RibThick", "SOLIDIFY")
    mod_rt.thickness = 0.0018
    rib_obj.parent = root

    mg = bpy.data.objects.new("Ledge_MedalGroup", None)
    scene.collection.objects.link(mg)
    mg.parent = root
    mg.location = Vector((0.084, my, -0.080))
    mg.rotation_euler = Euler((0.0, 0.0, -0.26), "XYZ")  # Gently angled 15° toward room light

    # Rectangular brushed-brass top ribbon slot bail bar
    HDP._add_box(scene, "Ledge_MedalBail", (0.0055, 0.022, 0.0085), (0.0, 0.0, 0.039), mat_brass, bevel=0.0012, parent=mg)

    # Crisp FLAT-FACED chamfered heavy metal finisher coin (flat cap normals -> NEVER shades like a round ball!)
    R_MED = 0.036
    TH_MED = 0.0056
    med_mesh = bpy.data.meshes.new("Ledge_MedalDisc")
    med_obj = bpy.data.objects.new("Ledge_MedalDisc", med_mesh)
    scene.collection.objects.link(med_obj)
    bm_m = bmesh.new()
    segs_m = 48
    # Build 4 rings along X (-TH/2 back -> +TH/2 front) with crisp 0.9mm beveled rim!
    r_outer = R_MED
    r_bev = R_MED - 0.0012
    x_specs = [
        (-TH_MED * 0.5, r_bev),
        (-TH_MED * 0.34, r_outer),
        ( TH_MED * 0.34, r_outer),
        ( TH_MED * 0.5, r_bev),
    ]
    rings_m = []
    for xm, rm in x_specs:
        ring = []
        for s in range(segs_m):
            a = 2.0 * math.pi * s / segs_m
            ring.append(bm_m.verts.new((xm, math.cos(a) * rm, math.sin(a) * rm)))
        rings_m.append(ring)
    for ri in range(len(rings_m) - 1):
        r0, r1 = rings_m[ri], rings_m[ri + 1]
        for s in range(segs_m):
            s2 = (s + 1) % segs_m
            f = bm_m.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            f.smooth = (ri == 1)  # Smooth cylindrical rim, razor-crisp flat bevel edges!
    # Back flat cap & Front flat cap (strictly flat normals so light reflects like a true struck coin!)
    f_back = bm_m.faces.new(list(reversed(rings_m[0])))
    f_back.smooth = False
    f_front = bm_m.faces.new(rings_m[-1])
    f_front.smooth = False
    bmesh.ops.recalc_face_normals(bm_m, faces=bm_m.faces)
    bm_m.to_mesh(med_mesh)
    bm_m.free()
    med_obj.data.materials.append(mats["medal_rim"])
    med_obj.parent = mg

    # Embossed satin-bronze front artwork disc (`21.1K · FINISHER`, facing +X, upright UV!)
    face_mesh = bpy.data.meshes.new("Ledge_MedalFaceArt")
    face_obj = bpy.data.objects.new("Ledge_MedalFaceArt", face_mesh)
    scene.collection.objects.link(face_obj)
    bm_f = bmesh.new()
    v_ctr = bm_f.verts.new((TH_MED * 0.5 + 0.0004, 0.0, 0.0))
    ring_f = []
    r_art = R_MED - 0.0014
    for s in range(segs_m):
        a = 2.0 * math.pi * s / segs_m
        ring_f.append(bm_f.verts.new((TH_MED * 0.5 + 0.0004, math.cos(a) * r_art, math.sin(a) * r_art)))
    uv_fl = bm_f.loops.layers.uv.new("UVMap")
    for s in range(segs_m):
        s2 = (s + 1) % segs_m
        f = bm_f.faces.new((v_ctr, ring_f[s], ring_f[s2]))
        f.smooth = False
        for loop in f.loops:
            co = loop.vert.co
            # Viewer looks toward -X: viewer Right = +Y (u=1), viewer Left = -Y (u=0), Up = +Z (v=1)!
            loop[uv_fl].uv = (0.5 + co.y / (2.0 * r_art), 0.5 + co.z / (2.0 * r_art))
    bm_f.to_mesh(face_mesh)
    bm_f.free()
    face_obj.data.materials.append(mats["medal_face"])
    face_obj.parent = mg
    return root


# ==================== 7. LEFT WINDOW WALL PERSONAL HALF-MARATHON PB FRAME ====================

def build_personal_pb_wall_frame(scene, pos, mats, width=0.36, height=0.54):
    """Slender 2:3 ultra-thin deep walnut gallery frame mounted on back-left wall (facing -Y into room!),
    directly beneath the warm spotlight of FloorLamp_L, symmetrical to right-window poster."""
    root = bpy.data.objects.new("Hero_PersonalPB_Frame", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)  # On back wall (y = WALL_BACK_Y - 0.008)

    bar = 0.013
    depth = 0.020
    mw = mats["walnut"]
    # 4 crisp slim walnut molding rails
    HDP._add_box(scene, "PB_Frame_T", (width, depth, bar), (0, -depth * 0.5, height * 0.5 - bar * 0.5), mw, bevel=0.002, parent=root)
    HDP._add_box(scene, "PB_Frame_B", (width, depth, bar), (0, -depth * 0.5, -height * 0.5 + bar * 0.5), mw, bevel=0.002, parent=root)
    HDP._add_box(scene, "PB_Frame_L", (bar, depth, height - bar * 2), (-width * 0.5 + bar * 0.5, -depth * 0.5, 0), mw, bevel=0.002, parent=root)
    HDP._add_box(scene, "PB_Frame_R", (bar, depth, height - bar * 2), (width * 0.5 - bar * 0.5, -depth * 0.5, 0), mw, bevel=0.002, parent=root)
    # Recessed archival print facing -Y cleanly (Viewer looking toward +Y: viewer Left = -X, viewer Right = +X!)
    iw, ih = width - bar * 2, height - bar * 2
    mesh = bpy.data.meshes.new("PB_ArtMesh")
    obj = bpy.data.objects.new("PB_ArtMesh", mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    y_art = -0.007
    v0 = bm.verts.new((-iw * 0.5, y_art, -ih * 0.5))
    v1 = bm.verts.new(( iw * 0.5, y_art, -ih * 0.5))
    v2 = bm.verts.new(( iw * 0.5, y_art,  ih * 0.5))
    v3 = bm.verts.new((-iw * 0.5, y_art,  ih * 0.5))
    f = bm.faces.new((v0, v1, v2, v3))
    uv_l = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv_l].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mats["personal_pb_art"])
    obj.parent = root

    # Subtle crystal-clear anti-glare gallery glass
    g = HDP._add_plane(scene, "PB_Glass", iw, ih, (0, -0.016, 0), mats["display_glass"], rot=(math.pi / 2, 0, 0), parent=root)
    g.visible_shadow = False
    return root


# ==================== 8. RIGHT SIDE-TABLE STANDING WALNUT FRAME (HUASHAN SUNRISE, ZERO CLIPPING!) ====================

def build_huashan_standing_frame(scene, pos, rot_z, mats, width=0.175, height=0.224):
    """Precision deep-walnut tabletop standing picture frame facing -Y (rotated cleanly toward lounge camera)
    with rear brass-hinged wooden easel stand & guaranteed upright 0..1 UV mapping for Huashan sunrise photo!"""
    root = bpy.data.objects.new("Hero_HuashanFrame_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0.0, 0.0, rot_z), "XYZ")

    # Frame body tilted back gently by 11 deg around X
    tilt = bpy.data.objects.new("Huashan_Tilt", None)
    scene.collection.objects.link(tilt)
    tilt.parent = root
    tilt.location = Vector((0.0, 0.0, 0.004))
    tilt.rotation_euler = Euler((-0.19, 0.0, 0.0), "XYZ")

    bar = 0.011
    depth = 0.014
    mw = mats["walnut"]
    HDP._add_box(scene, "HS_Back", (width - 0.004, 0.004, height - 0.004), (0, 0.004, height * 0.5), mw, parent=tilt)
    HDP._add_box(scene, "HS_Top", (width, depth, bar), (0, 0, height - bar * 0.5), mw, bevel=0.0018, parent=tilt)
    HDP._add_box(scene, "HS_Bot", (width, depth, bar), (0, 0, bar * 0.5), mw, bevel=0.0018, parent=tilt)
    HDP._add_box(scene, "HS_L", (bar, depth, height - bar * 2), (-width * 0.5 + bar * 0.5, 0, height * 0.5), mw, bevel=0.0018, parent=tilt)
    HDP._add_box(scene, "HS_R", (bar, depth, height - bar * 2), (width * 0.5 - bar * 0.5, 0, height * 0.5), mw, bevel=0.0018, parent=tilt)

    iw, ih = width - bar * 2, height - bar * 2
    mesh = bpy.data.meshes.new("HS_Art")
    obj = bpy.data.objects.new("HS_Art", mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    y_a = -0.0025
    f = bm.faces.new((
        bm.verts.new((-iw * 0.5, y_a, bar)),
        bm.verts.new(( iw * 0.5, y_a, bar)),
        bm.verts.new(( iw * 0.5, y_a, bar + ih)),
        bm.verts.new((-iw * 0.5, y_a, bar + ih)),
    ))
    uv_l = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv_l].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mats["huashan_art"])
    obj.parent = tilt

    # Rear walnut easel strut supporting the frame flush on table
    HDP._add_box(scene, "HS_Easel", (0.042, 0.006, 0.145), (0, 0.056, 0.070), mw, bevel=0.001, rot=(0.24, 0, 0), parent=root)
    return root


# ==================== 9. 80s REALISTIC TRC-214 RETRO WALKIE-TALKIE (STRANGER THINGS) ====================

def build_retro_walkie_talkie(scene, pos, rot_z, mats):
    """Matte charcoal 1980s handheld transceiver (Realistic TRC-214 tribute) at far-left desk corner:
    fine metal speaker grille, brushed-silver bezel, dark-red PTT side bar, rotary top knobs,
    half-extended ~12.5cm telescopic chrome antenna, dark-red standby LED & yellowed `CH 04 · LJWEN` tape label."""
    root = bpy.data.objects.new("Hero_WalkieTalkie_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    m_body = mats["mon_chassis"]
    m_dark = mats["dark_vent"]
    m_silver = mats["bike_silver"]
    m_red = mats["walkie_red"]
    m_led_red = mats["walkie_led_red"]

    W, D, H = 0.062, 0.038, 0.142
    # Main beveled rugged matte charcoal housing + subtle ribbed lower grip
    HDP._add_box(scene, "WT_Body", (W, D, H), (0, 0, H * 0.5), m_body, bevel=0.0055, bevel_seg=4, parent=root)
    HDP._add_box(scene, "WT_SilverTrim", (W - 0.008, 0.003, H - 0.012), (0, -D * 0.5 - 0.0005, H * 0.5), m_silver, bevel=0.0012, parent=root)
    HDP._add_box(scene, "WT_Faceplate", (W - 0.013, 0.004, H - 0.018), (0, -D * 0.5 - 0.0012, H * 0.5), m_dark, bevel=0.001, parent=root)

    # Classic upper horizontal louvered speaker grille (11 crisp fine metal bars!)
    for gi in range(11):
        gz = 0.072 + gi * 0.0055
        HDP._add_box(scene, f"WT_Grille_{gi}", (W - 0.020, 0.0035, 0.0022), (0, -D * 0.5 - 0.0025, gz), m_silver if gi % 2 == 0 else m_body, parent=root)

    # Vintage silver control plate + small red TX LED + chrome channel slide switch
    HDP._add_box(scene, "WT_CtrlPlate", (W - 0.018, 0.003, 0.024), (0, -D * 0.5 - 0.0024, 0.052), m_silver, bevel=0.0008, parent=root)
    HDP._add_cyl(scene, "WT_TxLED", 0.0028, 0.0028, 0.003, (-0.014, -D * 0.5 - 0.0038, 0.055), m_led_red, verts=14, rot=(math.pi / 2, 0, 0), parent=root)
    HDP._add_box(scene, "WT_ChSwitch", (0.012, 0.005, 0.006), (0.010, -D * 0.5 - 0.004, 0.052), m_body, bevel=0.0008, parent=root)

    # Yellowed handwritten masking tape label (`CH 04 · LJWEN`) casually angled on lower front!
    lbl = HDP._add_plane(scene, "WT_Label", 0.044, 0.015, (0.001, -D * 0.5 - 0.0036, 0.025), mats["walkie_label"], rot=(math.pi / 2, 0.0, 0.055), parent=root)
    # Fix horizontal orientation on -Y face cleanly via dedicated quad so text reads left-to-right!
    bpy.data.objects.remove(lbl, do_unlink=True)
    lm = bpy.data.meshes.new("WT_LabelMesh")
    lo = bpy.data.objects.new("WT_LabelMesh", lm)
    scene.collection.objects.link(lo)
    bm = bmesh.new()
    lw, lh = 0.044, 0.015
    f = bm.faces.new((
        bm.verts.new((-lw * 0.5, 0, -lh * 0.5)),
        bm.verts.new(( lw * 0.5, 0, -lh * 0.5)),
        bm.verts.new(( lw * 0.5, 0,  lh * 0.5)),
        bm.verts.new((-lw * 0.5, 0,  lh * 0.5)),
    ))
    uv_l = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv_l].uv = uv
    bm.to_mesh(lm)
    bm.free()
    lo.data.materials.append(mats["walkie_label"])
    lo.parent = root
    lo.location = Vector((0.001, -D * 0.5 - 0.0036, 0.026))
    lo.rotation_euler = Euler((0.0, 0.055, 0.0), "XYZ")

    # Side dark-red ribbed PTT (Push-To-Talk) transmit button on left edge (-X)
    HDP._add_box(scene, "WT_PTT", (0.007, 0.018, 0.038), (-W * 0.5 - 0.002, -0.002, 0.095), m_red, bevel=0.0018, parent=root)

    # Top rotary Volume/Squelch knurled dials + half-extended (~12.5 cm) chrome telescopic whip antenna!
    HDP._add_cyl(scene, "WT_Knob1", 0.0085, 0.0080, 0.014, (0.014, 0.0, H + 0.007), m_body, verts=20, parent=root)
    HDP._add_cyl(scene, "WT_Knob1Cap", 0.0068, 0.0068, 0.002, (0.014, 0.0, H + 0.0145), m_silver, verts=20, parent=root)
    HDP._add_cyl(scene, "WT_AntCollar", 0.0055, 0.0045, 0.012, (-0.018, 0.004, H + 0.006), m_silver, verts=16, parent=root)
    HDP._add_cyl(scene, "WT_AntSeg1", 0.0026, 0.0022, 0.055, (-0.018, 0.004, H + 0.036), m_silver, verts=14, parent=root)
    HDP._add_cyl(scene, "WT_AntSeg2", 0.0018, 0.0014, 0.068, (-0.018, 0.004, H + 0.094), m_silver, verts=12, parent=root)
    _add_uv_sphere(scene, "WT_AntTip", 0.0032, (-0.018, 0.004, H + 0.129), m_silver, segs=14, rings=10, parent=root)
    return root


# ==================== 10. ARGENTINA MATE CUP + CHIBI MESSI + SILVER VIROLA + STAINLESS BOMBILLA ====================

def build_messi_mate_cup(scene, pos, rot_z, mats):
    """Authentic round-bellied glazed warm cream stoneware Argentina Mate gourd (~8.6 cm tall) on cork coaster,
    featuring our hand-drawn vintage chibi Messi #10 & ★★★ facing camera, brushed-silver Virola collar rim,
    dark green Yerba Mate leaves mound inside, and angled polished stainless Bombilla filter straw!"""
    root = bpy.data.objects.new("Hero_MessiMate_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    # Slightly off-center worn cork coaster (natural human gesture!)
    HDP._add_cyl(scene, "Mate_Coaster", 0.052, 0.054, 0.0052, (0.004, -0.003, 0.0026), mats["cork"], verts=36, parent=root)

    # Lathe-sculpted authentic round-bellied Mate gourd profile with exact cylindrical UV (0..1 around, 0..1 height)!
    prof = [
        (0.001, 0.0052),
        (0.029, 0.0052),
        (0.034, 0.012),
        (0.043, 0.028),
        (0.047, 0.048),  # Plump classic Mate gourd belly!
        (0.045, 0.066),
        (0.039, 0.079),  # Gentle neck taper into Virola collar
        (0.037, 0.085),
    ]
    z_min_p, z_max_p = prof[0][1], prof[-1][1]
    mesh = bpy.data.meshes.new("Mate_GourdBody")
    obj = bpy.data.objects.new("Mate_GourdBody", mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    segs = 56
    rings = []
    for r, z in prof:
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rings.append(ring)
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            f = bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            f.smooth = True
    uv_l = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        # Handle seam wrapping cleanly across u=0/1
        us = []
        for loop in f.loops:
            co = loop.vert.co
            u = math.atan2(co.y, co.x) / (2.0 * math.pi) + 0.5  # At (0, -R) -> u = 0.25!
            v = (co.z - z_min_p) / max(1e-4, z_max_p - z_min_p)
            us.append((loop, u, v))
        if max(x[1] for x in us) - min(x[1] for x in us) > 0.5:
            us = [(l, u + 1.0 if u < 0.5 else u, v) for (l, u, v) in us]
        for l, u, v in us:
            l[uv_l].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mats["mate_ceramic_messi"])
    obj.parent = root

    # Brushed-silver Virola metal collar rim capping the gourd mouth!
    virola_prof = [
        (0.0385, 0.077), (0.0398, 0.083), (0.0410, 0.089),
        (0.0385, 0.091), (0.0355, 0.089), (0.0342, 0.074),
    ]
    HDP._add_lathe(scene, "Mate_Virola", virola_prof, (0, 0, 0), mats["bike_silver"], segs=48, parent=root)

    # Authentic coarse granular Yerba Mate 'montañita' (sloped dry herb mound on left, recessed damp well around bombilla on right!)
    _add_subdiv_blob(
        scene, "Mate_YerbaLeaves", (0.0, 0.0, 0.0785), (0.0352, 0.0352, 0.0115),
        mats["yerba_mate"], parent=root, subdiv=3,
        deform_fn=lambda co, n: Vector((
            co.x, co.y,
            co.z
            + 0.0052 * (-n.x) * max(0.0, n.z)                                # Classic Argentine tilted montañita slope
            - 0.0048 * math.exp(-(((co.x - 0.011) ** 2 + (co.y + 0.002) ** 2) / 0.00018)) * max(0.0, n.z)  # Bombilla dip well
            + 0.0024 * math.sin(n.x * 23.0 + n.y * 17.0) * math.cos(n.y * 29.0 - n.x * 13.0)               # Coarse irregular leaf clumps
        )),
    )

    # Curved polished stainless-steel Bombilla filter straw jutting naturally out to upper right!
    bomb_pts = [
        (-0.006, 0.002, 0.056),
        (0.012, -0.002, 0.086),
        (0.036, -0.005, 0.118),
        (0.052, -0.006, 0.132),
        (0.064, -0.007, 0.136),
    ]
    _add_tube_curve(scene, "Mate_Bombilla", bomb_pts, [0.0036, 0.0036, 0.0035, 0.0036, 0.0046], mats["bike_silver"], parent=root, bevel_res=5)
    # Decorative tiny brass cooling ring midway up the Bombilla neck!
    HDP._add_cyl(scene, "Mate_BombRing", 0.0048, 0.0048, 0.005, (0.030, -0.004, 0.110), mats["brass"], verts=18, rot=(0.0, 0.62, 0.0), parent=root)
    return root


# ==================== 11. STRANGER THINGS DEMOGORGON (CROUCHED PREDATORY STANCE + LAMPS-OFF DEEP CRIMSON THROAT RIFT!) ====================

def build_demogorgon_statue(scene, pos, rot_z, mats, add_light_fn):
    """~23.5 cm museum dark-cast bronze / matte obsidian collectible Demogorgon statue for top bookcase shelf:
    - Muscular semi-crouched digitigrade stalking pose (bent knees, arched hunched spine, wide menacing clawed reach)
    - +18% bolder iconic 5-petal blooming flower head (eyeless show-accurate!)
    - Deep recessed abyssal crimson throat rift core + localized tiny red point light that stays OFF in warm mode
      and glows menacingly in Lamps-OFF cold rainy mode to face off against the Sky Candle Kid below!"""
    root = bpy.data.objects.new("Hero_Demogorgon_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    m_body = mats["demogorgon_bronze"]
    m_maw = mats["demogorgon_maw"]
    m_rift = mats["demogorgon_rift_glow"]
    m_base = mats["mon_chassis"]

    # Heavy cast basalt/bronze round museum collector plinth
    HDP._add_cyl(scene, "Demo_Plinth1", 0.064, 0.058, 0.016, (0, 0, 0.008), m_base, verts=36, parent=root)
    HDP._add_cyl(scene, "Demo_PlinthRim", 0.059, 0.059, 0.0025, (0, 0, 0.0165), mats["brass"], verts=36, parent=root)

    # Powerful deeply bent digitigrade predatory legs (crouched stalking stance — zero stick-figure straightness!)
    for sx in [-1, 1]:
        fwd = -0.024 if sx == 1 else 0.020
        leg_pts = [
            (sx * 0.034, fwd, 0.016),             # Planted clawed foot
            (sx * 0.038, fwd + 0.016, 0.044),     # Digitigrade hock/ankle bent back!
            (sx * 0.036, fwd - 0.022, 0.082),     # Powerful crouched knee jutting forward!
            (sx * 0.020, 0.022, 0.114),           # Muscular hip/pelvis back!
        ]
        _add_tube_curve(scene, f"Demo_Leg_{sx}", leg_pts, [0.012, 0.011, 0.0165, 0.019], m_body, parent=root, bevel_res=6)
        # Sculpted thigh muscle flare
        _add_subdiv_blob(scene, f"Demo_Thigh_{sx}", (sx * 0.028, fwd * 0.3 + 0.002, 0.098), (0.016, 0.022, 0.022), m_body, rot=(0.45, 0, 0), parent=root, subdiv=2)

    # Hunched arched predatory spine, muscular ribcage & broad hunched shoulders leaning aggressively forward!
    spine_pts = [
        (0.0,  0.024, 0.108),
        (0.0,  0.034, 0.140),
        (0.0,  0.008, 0.168),
        (0.0, -0.028, 0.186),  # Deep forward stalking lean!
    ]
    _add_tube_curve(scene, "Demo_Torso", spine_pts, [0.022, 0.026, 0.033, 0.020], m_body, parent=root, bevel_res=7)
    _add_subdiv_blob(scene, "Demo_BackHunch", (0.0, 0.012, 0.164), (0.038, 0.028, 0.030), m_body, rot=(0.42, 0, 0), parent=root, subdiv=2)

    # Wide menacing predatory arms coiled forward with flared shoulders & razor claws
    for sx in [-1, 1]:
        arm_pts = [
            (sx * 0.034,  0.002, 0.170),
            (sx * 0.062, -0.014, 0.146),
            (sx * 0.064, -0.044, 0.120),
            (sx * 0.046, -0.064, 0.106),
        ]
        _add_tube_curve(scene, f"Demo_Arm_{sx}", arm_pts, [0.015, 0.012, 0.010, 0.0075], m_body, parent=root, bevel_res=5)
        for ci, da in enumerate([-0.38, 0.0, 0.38]):
            _add_tube_curve(
                scene, f"Demo_Claw_{sx}_{ci}",
                [(sx * 0.046, -0.064, 0.106), (sx * 0.042 + da * 0.016, -0.080, 0.094)],
                [0.0032, 0.0008], m_body, parent=root, bevel_res=3,
            )

    # +18% BOLDER 5-PETAL BLOOMING EYELESS FLOWER HEAD + DEEP ABYSSAL CRIMSON THROAT RIFT!
    head = bpy.data.objects.new("Demo_Head", None)
    scene.collection.objects.link(head)
    head.parent = root
    head.location = Vector((0.0, -0.032, 0.194))
    head.rotation_euler = Euler((0.24, 0.0, 0.0), "XYZ")

    _add_subdiv_blob(scene, "Demo_HeadCore", (0.0, 0.010, 0.0), (0.022, 0.022, 0.022), m_body, parent=head, subdiv=2)
    _add_subdiv_blob(scene, "Demo_MawInner", (0.0, -0.008, 0.0), (0.016, 0.010, 0.016), m_maw, parent=head, subdiv=2)
    # Recessed narrow vertical Upside Down crimson rift slit deep inside the eyeless flower throat!
    _add_subdiv_blob(scene, "Demo_ThroatRiftSlit", (0.0, -0.014, 0.0), (0.0055, 0.0050, 0.0160), m_rift, parent=head, subdiv=2)

    for pi in range(5):
        ang = (pi / 5.0) * 2.0 * math.pi + math.pi / 2.0
        pg = bpy.data.objects.new(f"Demo_Petal_{pi}", None)
        scene.collection.objects.link(pg)
        pg.parent = head
        pg.rotation_euler = Euler((0.0, ang, 0.0), "XYZ")
        def petal_deform(co, n):
            t = (n.z + 1.0) * 0.5
            width_taper = math.sin(max(0.05, t) * math.pi) ** 0.70 * (1.18 - 0.55 * t)
            flare_y = -0.015 * t + 0.020 * (t ** 2.2)
            cup = 0.0036 * (co.x / max(1e-4, 0.018)) ** 2
            return Vector((co.x * width_taper, co.y * 0.44 + flare_y + cup, co.z))
        _add_subdiv_blob(scene, f"Demo_PetalOuter_{pi}", (0.0, -0.005, 0.031), (0.020, 0.0085, 0.032), m_body, parent=pg, subdiv=2, deform_fn=petal_deform)
        _add_subdiv_blob(scene, f"Demo_PetalInner_{pi}", (0.0, -0.0095, 0.028), (0.014, 0.0048, 0.027), m_maw, parent=pg, subdiv=2, deform_fn=petal_deform)
        for ti in range(4):
            tz = 0.012 + ti * 0.011
            HDP._add_cyl(scene, f"Demo_ToothL_{pi}_{ti}", 0.0018, 0.0004, 0.005, (-0.0068 * (1 - ti * 0.14), -0.013, tz), mats["paper"], verts=6, rot=(math.pi / 2, 0, 0), parent=pg)
            HDP._add_cyl(scene, f"Demo_ToothR_{pi}_{ti}", 0.0018, 0.0004, 0.005, ( 0.0068 * (1 - ti * 0.14), -0.013, tz), mats["paper"], verts=6, rot=(math.pi / 2, 0, 0), parent=pg)

    # Dual physically contained Lamps-OFF Upside-Down crimson lights (0.0W in warm mode, ON ONLY in Lamps-OFF!):
    # 1) L_DemoThroatRift: Placed 15.5cm in front of chest/maw, aimed INWARD & SLIGHTLY DOWNWARD (+Y/-Z local) so the
    #    crimson glow illuminates the 5 blooming petals, sharp teeth, hunched torso, coiled clawed arms, and crouched
    #    digitigrade legs cleanly while 100% trapped inside the bookcase bay (0.0% bleed onto the left REVERIE poster!).
    # 2) L_DemoNicheWash: Tucked right under the upper cubby ceiling slightly behind the Demogorgon, aimed DOWN & INWARD
    #    toward the walnut bookcase back panel so a moody Upside-Down crimson rim-halo sculpts the FULL creature silhouette
    #    from head to claws to feet — mirroring the Sky Candle Kid's warm golden niche glow directly below!
    world_rot = Euler((0, 0, rot_z), "XYZ").to_matrix()
    rift_world = Vector(pos) + world_rot @ Vector((0.0, -0.162, 0.158))
    rift_light = add_light_fn(
        "L_DemoThroatRift", "SPOT", tuple(rift_world),
        energy=0.0, color=(1.0, 0.065, 0.036), size=0.042,
        rot=(math.pi * 0.5 - 0.18, 0.0, rot_z), spot_size=math.radians(92), spot_blend=0.80,
    )
    niche_world = Vector((pos[0] + 0.03, pos[1] - 0.02, pos[2] + 0.320))
    niche_light = add_light_fn(
        "L_DemoNicheWash", "SPOT", tuple(niche_world),
        energy=0.0, color=(1.0, 0.055, 0.030), size=0.070,
        rot=(0.0, math.radians(-16), 0.0), spot_size=math.radians(92), spot_blend=0.86,
    )
    return root, [rift_light, niche_light]


# ==================== 12. SKY: CHILDREN OF THE LIGHT CANDLE-KID COLLECTIBLE FIGURINE (ICONIC SILHOUETTE + AVATAR.WEBP TRIBUTE!) ====================

def build_sky_candle_kid_statue(scene, pos, rot_z, mats, add_light_fn):
    """~21.5 cm unmistakably iconic *Sky: Children of the Light* Child of Light figurine on a glowing Home shallow-water plinth:
    - Classic Sky chibi-slender charcoal silhouette body & outstretched arms/legs contrasting cleanly against warm ivory-gold cloak
    - Iconic crisp wide A-line flared Mushroom/Bob haircut (平菇头 matching user's `avatar.webp`) with clean straight forehead bangs,
      dark oval Sky mask with two softly luminous white oval eyes, and tiny glazed peach mini-crab/bird crown accent
    - Wide sweeping Wing-Cape (斗篷) with 7 sculpted feather-petal hem slits, gold hem border trim, open front V-split, translucent
      subsurface bone-china backlight glow, and 5 luminous golden Wing-Wedge star diamonds (光翼菱形 ◇) down the spine
    - Crimson wax candle with 2200K warm teardrop flame + delicate thin 4-point star halo (stays LIT in Lamps-OFF!)"""
    root = bpy.data.objects.new("Hero_SkyKid_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    m_china = mats["sky_bone_china"]
    m_cape = mats["sky_cape_ivory"]
    m_gold = mats["brass"]
    m_water = mats["sky_water_plinth"]
    m_red = mats["walkie_red"]
    m_flame = mats["sky_candle_flame"]
    m_face = mats["mon_chassis"]
    m_eye = mats["sky_eye_glow"]
    m_wing_star = mats["sky_wing_star"]
    m_crab = mats["sky_crown_accent"]

    # 1. Deep-Prussian glowing "Home shallow-water" stone pedestal + 2 concentric glowing cyan water ripple rings!
    HDP._add_cyl(scene, "Sky_PlinthStone", 0.064, 0.061, 0.015, (0, 0, 0.0075), m_face, verts=40, parent=root)
    HDP._add_cyl(scene, "Sky_PlinthWater", 0.056, 0.056, 0.0032, (0, 0, 0.0156), m_water, verts=40, parent=root)
    for ri_idx, rr in enumerate([0.032, 0.047]):
        HDP._add_cyl(scene, f"Sky_WaterRipple_{ri_idx}", rr, rr, 0.0012, (0, 0, 0.0174), m_wing_star, verts=36, cap=False, parent=root)

    # 2. Classic Sky slender matte-charcoal silhouette legs/boots & inner torso (tucked gracefully beneath the bell cloak!)
    for sx in [-1, 1]:
        _add_tube_curve(
            scene, f"Sky_Leg_{sx}",
            [(sx * 0.011, -0.002, 0.018), (sx * 0.010, 0.000, 0.046), (sx * 0.010, 0.000, 0.078)],
            [0.0056, 0.0068, 0.0080], m_face, parent=root, bevel_res=5,
        )
        _add_subdiv_blob(scene, f"Sky_Foot_{sx}", (sx * 0.011, -0.006, 0.020), (0.0065, 0.0105, 0.0046), m_face, parent=root, subdiv=2)
    _add_subdiv_blob(scene, "Sky_BodyInner", (0.0, 0.000, 0.106), (0.021, 0.018, 0.036), m_face, parent=root, subdiv=2)

    # 3. ICONIC CLOSED FLOWING SKY WING-CAPE (斗篷 — authentic closed poncho-bell cloak like avatar.webp, NOT open coat!)
    # Sweeps seamlessly 360° around the shoulders & chest into a dramatic wide 8-petal scalloped wing hem,
    # with subtle front lapel drape where slender charcoal arms emerge softly to hold the crimson candle!
    cape_rings = [
        # (z, rx, ry, y_back_shift)
        (0.044, 0.072, 0.064, 0.012),  # Full wide sweeping wing-feather bottom hem (hides upper thighs cleanly!)
        (0.072, 0.060, 0.054, 0.009),
        (0.100, 0.047, 0.043, 0.006),
        (0.126, 0.033, 0.030, 0.003),
        (0.146, 0.019, 0.018, 0.001),  # Snug shoulder neckline under golden collar scarf!
    ]
    n_ang = 64
    mesh_c = bpy.data.meshes.new("Sky_Cape")
    obj_c = bpy.data.objects.new("Sky_Cape", mesh_c)
    scene.collection.objects.link(obj_c)
    bm_c = bmesh.new()
    rings_c = []
    for ri, (zc, rx, ry, ysh) in enumerate(cape_rings):
        hem_fac = (1.0 - ri / (len(cape_rings) - 1)) ** 1.3
        ring = []
        for s in range(n_ang):
            a = 2.0 * math.pi * s / n_ang  # 0=+X, pi/2=+Y(back), pi=-X, 3pi/2=-Y(front)
            # 8 authentic sculpted Sky wing-feather petal lobes & crisp V-notches around the entire hem (matching avatar.webp!)
            # Align a gentle shallow front notch right at -Y (a = 3pi/2)
            t_petal = ((a + math.pi * 0.5) / (2.0 * math.pi)) * 8.0
            frac = t_petal - math.floor(t_petal)
            lobe_curve = math.sin(frac * math.pi) ** 0.52
            notch_z = (-0.005 + 0.013 * (1.0 - lobe_curve)) * hem_fac
            # Gentle graceful front arch (+1.1cm lift right at front center -Y) so boots & candle silhouette read cleanly
            front_f = max(0.0, -math.sin(a)) ** 2.4
            front_arch_z = 0.012 * front_f * hem_fac
            # Subtle lateral wing-mantle fullness + flowing rear train
            wing_flare = 1.0 + 0.08 * (abs(math.cos(a)) ** 1.6) * hem_fac + 0.035 * lobe_curve * hem_fac
            x = math.cos(a) * rx * wing_flare
            y = math.sin(a) * ry * wing_flare + ysh * (1.0 + 0.25 * max(0.0, math.sin(a)))
            z = zc + notch_z + front_arch_z
            ring.append(bm_c.verts.new((x, y, z)))
        rings_c.append(ring)
    for ri in range(len(rings_c) - 1):
        r0, r1 = rings_c[ri], rings_c[ri + 1]
        for s in range(n_ang):
            s2 = (s + 1) % n_ang
            f = bm_c.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            f.smooth = True
    bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
    bm_c.to_mesh(mesh_c)
    bm_c.free()
    obj_c.data.materials.append(m_cape)
    mod_th = obj_c.modifiers.new("Thick", "SOLIDIFY")
    mod_th.thickness = 0.0034
    mod_sd = obj_c.modifiers.new("Subd", "SUBSURF")
    mod_sd.levels = 2
    mod_sd.render_levels = 2
    obj_c.parent = root

    # Crisp golden-brass edge trim piping hugging the entire 8-petal scalloped wing hem!
    hem_pts = []
    zc, rx, ry, ysh = cape_rings[0]
    for s in range(n_ang):
        a = 2.0 * math.pi * s / n_ang
        t_petal = ((a + math.pi * 0.5) / (2.0 * math.pi)) * 8.0
        frac = t_petal - math.floor(t_petal)
        lobe_curve = math.sin(frac * math.pi) ** 0.52
        notch_z = -0.005 + 0.013 * (1.0 - lobe_curve)
        front_f = max(0.0, -math.sin(a)) ** 2.4
        wf = 1.0 + 0.08 * (abs(math.cos(a)) ** 1.6) + 0.035 * lobe_curve
        hem_pts.append((
            math.cos(a) * rx * wf * 1.012,
            math.sin(a) * ry * wf * 1.012 + ysh * (1.0 + 0.25 * max(0.0, math.sin(a))),
            zc + notch_z + 0.012 * front_f + 0.0018,
        ))
    _add_tube_curve(scene, "Sky_CapeGoldHemTrim", hem_pts, [0.0020] * len(hem_pts), m_gold, parent=root, bevel_res=3, closed=True)

    # Classic Sky warm-gold neck scarf collar + centered front diamond star clasp (zero floating beads on flanks!)
    HDP._add_cyl(scene, "Sky_CollarScarf", 0.023, 0.020, 0.009, (0, 0.001, 0.148), m_gold, verts=32, parent=root)
    HDP._add_box(scene, "Sky_CollarStarGem", (0.0068, 0.0036, 0.0068), (0.0, -0.021, 0.147), m_wing_star, bevel=0.0008, rot=(0.0, math.pi * 0.25, 0.0), parent=root)

    # 5 iconic flush-embedded luminous Sky Wing-Wedge Diamonds (光翼星标 ◇) along cape back-spine (matching avatar.webp!)
    for wi in range(5):
        t_w = wi / 4.0
        wz = 0.135 - t_w * 0.068
        wr = 0.024 + t_w * 0.040
        HDP._add_box(scene, f"Sky_WingStarBack_{wi}", (0.0072, 0.0026, 0.0072), (0.0, wr + 0.011, wz), m_wing_star, bevel=0.0005, rot=(-0.40, math.pi * 0.25, 0.0), parent=root)

    # 4. DARK OVAL SKY MASK HEAD + TWO LUMINOUS ALMOND EYES + ICONIC WIDE A-LINE FLARED 平菇头 (MUSHROOM BOB)!
    _add_subdiv_blob(scene, "Sky_Head", (0.0, -0.003, 0.172), (0.022, 0.022, 0.022), m_face, parent=root, subdiv=2)
    # Two crisp softly-luminous warm-white Sky mask almond eyes peeking cleanly right beneath straight forehead bangs!
    for sx in [-1, 1]:
        _add_subdiv_blob(scene, f"Sky_Eye_{sx}", (sx * 0.0074, -0.0244, 0.169), (0.0035, 0.0014, 0.0021), m_eye, rot=(0.0, 0.0, sx * -0.14), parent=root, subdiv=1)

    # Custom crisp geometric A-line flared Sky 平菇头 (Mushroom Bob — straight forehead bangs + wide flared bell bob matching avatar.webp!)
    hair_rings = [
        # (z_base, rx, ry, y_off)
        (0.155, 0.044, 0.040, 0.005),  # Signature crisp A-line flared bob hem past cheeks!
        (0.167, 0.039, 0.036, 0.004),
        (0.180, 0.033, 0.031, 0.003),
        (0.193, 0.026, 0.025, 0.002),
        (0.201, 0.016, 0.016, 0.001),
        (0.205, 0.003, 0.003, 0.001),  # Smooth crown apex
    ]
    h_segs = 48
    h_mesh = bpy.data.meshes.new("Sky_MushroomBobHair")
    h_obj = bpy.data.objects.new("Sky_MushroomBobHair", h_mesh)
    scene.collection.objects.link(h_obj)
    bm_h = bmesh.new()
    h_rings_v = []
    for ri, (zh, rx, ry, yo) in enumerate(hair_rings):
        ring = []
        hem_f = (1.0 - ri / (len(hair_rings) - 1)) ** 1.15
        for s in range(h_segs):
            a = 2.0 * math.pi * s / h_segs
            # Front (-Y -> sin(a) < 0): clean LOW straight-across Sky forehead bangs stopping right at brow (z=0.175, NOT high helmet arch!)
            # while side locks & rear hair sweep smoothly down to chin level (z=0.155) & flare outward!
            front_cut = max(0.0, -math.sin(a) - 0.48) / 0.52
            bang_lift = 0.019 * (front_cut ** 0.85) * hem_f
            # Pull forehead bangs softly inward to sit flush over brow above dark mask
            r_in = 1.0 - 0.30 * (front_cut ** 1.1) * hem_f
            flare_side = 1.0 + 0.09 * (abs(math.cos(a)) ** 2.0) * hem_f
            x = math.cos(a) * rx * r_in * flare_side
            y = math.sin(a) * ry * r_in + yo
            z = zh + bang_lift
            ring.append(bm_h.verts.new((x, y, z)))
        h_rings_v.append(ring)
    for ri in range(len(h_rings_v) - 1):
        r0, r1 = h_rings_v[ri], h_rings_v[ri + 1]
        for s in range(h_segs):
            s2 = (s + 1) % h_segs
            f = bm_h.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            f.smooth = True
    f_cap = bm_h.faces.new(h_rings_v[-1])
    f_cap.smooth = True
    bmesh.ops.recalc_face_normals(bm_h, faces=bm_h.faces)
    bm_h.to_mesh(h_mesh)
    bm_h.free()
    h_obj.data.materials.append(m_china)
    mod_ht = h_obj.modifiers.new("HairThick", "SOLIDIFY")
    mod_ht.thickness = 0.0036
    mod_hs = h_obj.modifiers.new("HairSubd", "SUBSURF")
    mod_hs.levels = 2
    mod_hs.render_levels = 2
    h_obj.parent = root

    # Personal `avatar.webp` easter egg: tiny charming matte terracotta-peach Sky mini crab/bird plush perched on bob crown!
    _add_subdiv_blob(scene, "Sky_CrownPlushBody", (0.0, 0.002, 0.210), (0.0120, 0.0100, 0.0070), m_crab, parent=root, subdiv=2)
    for sx in [-1, 1]:
        _add_subdiv_blob(scene, f"Sky_CrownPlushTuft_{sx}", (sx * 0.0105, 0.003, 0.214), (0.0040, 0.0026, 0.0052), m_china, rot=(0.15, sx * -0.45, 0.0), parent=root, subdiv=1)

    # 5. Slender dark-charcoal hands/forearms emerging gently from front of closed cloak to cradle glowing red candle!
    for sx in [-1, 1]:
        arm_pts = [
            (sx * 0.022, -0.020, 0.122),
            (sx * 0.023, -0.036, 0.122),
            (sx * 0.0085, -0.052, 0.126),
        ]
        _add_tube_curve(scene, f"Sky_Arm_{sx}", arm_pts, [0.0046, 0.0042, 0.0038], m_face, parent=root, bevel_res=5)

    # 6. Iconic crimson Sky candle + glowing 2200K teardrop flame + delicate paper-thin 4-point Sky Light-Star halo!
    C_POS = Vector((0.0, -0.055, 0.134))
    HDP._add_cyl(scene, "Sky_CandleWax", 0.0058, 0.0052, 0.027, tuple(C_POS), m_red, verts=20, parent=root)
    F_POS = C_POS + Vector((0.0, 0.0, 0.021))
    _add_subdiv_blob(
        scene, "Sky_CandleFlame", tuple(F_POS), (0.0046, 0.0046, 0.0105),
        m_flame, parent=root, subdiv=2,
        deform_fn=lambda co, n: Vector((co.x * (1.0 - 0.55 * max(0, n.z)), co.y * (1.0 - 0.55 * max(0, n.z)), co.z)),
    )
    # Delicate thin golden 4-point Sky Light-Star sparkle right behind flame tip!
    HDP._add_box(scene, "Sky_FlameStarV", (0.0014, 0.0010, 0.018), tuple(F_POS + Vector((0, 0.002, 0.001))), m_wing_star, parent=root)
    HDP._add_box(scene, "Sky_FlameStarH", (0.015, 0.0010, 0.0014), tuple(F_POS + Vector((0, 0.002, 0.001))), m_wing_star, parent=root)

    # Real local 2200K warm point light at flame world position (NOT in WARM_LIGHTS -> stays glowing in Lamps-OFF!)
    world_rot = Euler((0, 0, rot_z), "XYZ").to_matrix()
    flame_world = Vector(pos) + world_rot @ (F_POS + Vector((0, -0.008, 0.004)))
    candle_light = add_light_fn(
        "L_SkyCandleFlame", "POINT", tuple(flame_world),
        energy=2.4, color=(1.0, 0.56, 0.16), size=0.020,
    )
    return root, candle_light


# ==================== 13. CURLED-UP SLEEPING CREAM-ORANGE & WHITE CAT ON LEATHER LOUNGE CHAIR ====================

# ==================== 13. REAL CC0 19.4K-TRI PHOTOREALISTIC CURLED SLEEPING ORANGE TABBY CAT ====================

def build_realistic_cc0_sleeping_cat(scene, glb_path: Path, pos, rot_euler=(0.0, 0.0, 0.0), target_length=0.40):
    """Import real CC0 Public Domain 19,446-triangle sculpted curled sleeping orange tabby cat (`sleeping_curled_cat.glb`,
    2K diffuse/ORM/normal PBR maps), warm-enrich its orange tabby coat gently & seat flush onto the leather lounge chair!"""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    imp = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in imp if o.type == "MESH"]
    cat_o = meshes[0]

    bpy.ops.object.select_all(action="DESELECT")
    cat_o.select_set(True)
    bpy.context.view_layer.objects.active = cat_o
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in imp:
        if o != cat_o and o in bpy.data.objects.values():
            bpy.data.objects.remove(o, do_unlink=True)

    cat_o.name = "Hero_SleepingTabbyCat"
    cat_o.rotation_mode = "XYZ"

    # VERIFIED 3-AXIS ORIENTATION (from scratch/cat_front_negY.png & cat_side_posX.png):
    # Raw sleeping_curled_cat.glb ALREADY has +Z UP (curled tabby back on +Z, flat bottom on -Z)
    # and the adorable sleeping face + two upright ears + tucked white paws + curled striped tail facing -Y!
    bb = [cat_o.matrix_world @ Vector(c) for c in cat_o.bound_box]
    mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
    mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
    s = target_length / max(1e-4, mx.y - mn.y)
    cx, cy, bz = 0.5 * (mn.x + mx.x), 0.5 * (mn.y + mx.y), mn.z

    root = bpy.data.objects.new("Hero_SleepingCat_Root", None)
    scene.collection.objects.link(root)
    yaw_grp = bpy.data.objects.new("Hero_SleepingCat_Yaw", None)
    scene.collection.objects.link(yaw_grp)
    yaw_grp.parent = root
    yaw_grp.rotation_euler = Euler((0.0, 0.0, rot_euler[2]), "XYZ")

    cat_o.location = Vector((-cx, -cy, -bz))
    cat_o.parent = yaw_grp
    # Keep natural cozy round curled kitty head & upright ears (minimal vertical squash so sleeping face reads sweetly!)
    yaw_grp.scale = Vector((s * 1.06, s * 1.00, s * 0.90))
    # Apply chair-seat recline tilt (rx, ry) cleanly in world space after cat yaw!
    root.rotation_euler = Euler((rot_euler[0], rot_euler[1], 0.0), "XYZ")
    root.location = Vector(pos)

    # Polish PBR fur material: rich warm ginger tabby stripes (~75%) + organic soft-edged cream-white muzzle/chest/front-paws bib (~25%)
    # PLUS multi-scale directional short-fur procedural micro-bump & subtle velvet sheen so closeups look genuinely furry (zero clay smoothness!)
    for slot in cat_o.material_slots:
        m = slot.material
        if not m or not m.use_nodes:
            continue
        nt = m.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            tc = nt.nodes.new("ShaderNodeTexCoord")
            if bsdf.inputs["Base Color"].is_linked:
                src = bsdf.inputs["Base Color"].links[0].from_socket
                hsv = nt.nodes.new("ShaderNodeHueSaturation")
                hsv.inputs["Hue"].default_value = 0.495
                hsv.inputs["Saturation"].default_value = 1.14  # Rich warm ginger-orange tabby stripes
                hsv.inputs["Value"].default_value = 0.99
                nt.links.new(src, hsv.inputs["Color"])

                # Organic soft-edged cream-white bib/muzzle/front-paw mask modulated by fur-tuft noise (zero harsh airbrush edge!)
                sep = nt.nodes.new("ShaderNodeSeparateXYZ")
                nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])

                n_edge = nt.nodes.new("ShaderNodeTexNoise")
                n_edge.inputs["Scale"].default_value = 16.0
                n_edge.inputs["Detail"].default_value = 6.0
                n_edge.inputs["Roughness"].default_value = 0.65
                nt.links.new(tc.outputs["Generated"], n_edge.inputs["Vector"])

                mr_y = nt.nodes.new("ShaderNodeMapRange")
                mr_y.inputs["From Min"].default_value = 0.40
                mr_y.inputs["From Max"].default_value = 0.10
                mr_y.clamp = True
                nt.links.new(sep.outputs["Y"], mr_y.inputs["Value"])

                mr_z = nt.nodes.new("ShaderNodeMapRange")
                mr_z.inputs["From Min"].default_value = 0.58
                mr_z.inputs["From Max"].default_value = 0.16
                mr_z.clamp = True
                nt.links.new(sep.outputs["Z"], mr_z.inputs["Value"])

                mul_w = nt.nodes.new("ShaderNodeMath")
                mul_w.operation = "MULTIPLY"
                nt.links.new(mr_y.outputs["Result"], mul_w.inputs[0])
                nt.links.new(mr_z.outputs["Result"], mul_w.inputs[1])

                # Feather boundary with fur-tuft noise (`mask + 0.18*(noise - 0.5)`)
                sub_n = nt.nodes.new("ShaderNodeMath")
                sub_n.operation = "SUBTRACT"
                sub_n.inputs[1].default_value = 0.5
                nt.links.new(n_edge.outputs["Fac"], sub_n.inputs[0])
                mul_n = nt.nodes.new("ShaderNodeMath")
                mul_n.operation = "MULTIPLY"
                mul_n.inputs[1].default_value = 0.22
                nt.links.new(sub_n.outputs["Value"], mul_n.inputs[0])
                add_m = nt.nodes.new("ShaderNodeMath")
                add_m.operation = "ADD"
                add_m.use_clamp = True
                nt.links.new(mul_w.outputs["Value"], add_m.inputs[0])
                nt.links.new(mul_n.outputs["Value"], add_m.inputs[1])

                mul_s = nt.nodes.new("ShaderNodeMath")
                mul_s.operation = "MULTIPLY"
                mul_s.inputs[1].default_value = 0.76
                nt.links.new(add_m.outputs["Value"], mul_s.inputs[0])

                # Subtle fine hair-strand color micro-variation so closeup fur reads like real individual short hairs!
                mp_f = nt.nodes.new("ShaderNodeMapping")
                mp_f.inputs["Scale"].default_value = (1.0, 2.8, 1.4)
                nt.links.new(tc.outputs["Object"], mp_f.inputs["Vector"])
                n_strand = nt.nodes.new("ShaderNodeTexNoise")
                n_strand.inputs["Scale"].default_value = 260.0
                n_strand.inputs["Detail"].default_value = 10.0
                n_strand.inputs["Roughness"].default_value = 0.72
                nt.links.new(mp_f.outputs["Vector"], n_strand.inputs["Vector"])

                mr_fc = nt.nodes.new("ShaderNodeMapRange")
                mr_fc.inputs["From Min"].default_value = 0.25
                mr_fc.inputs["From Max"].default_value = 0.75
                mr_fc.inputs["To Min"].default_value = 0.80
                mr_fc.inputs["To Max"].default_value = 1.16
                nt.links.new(n_strand.outputs["Fac"], mr_fc.inputs["Value"])

                mix_w = nt.nodes.new("ShaderNodeMix")
                mix_w.data_type = "RGBA"
                mix_w.blend_type = "MIX"
                mix_w.inputs[7].default_value = (0.94, 0.89, 0.82, 1.0)  # Warm creamy milk-white bib/paws
                nt.links.new(mul_s.outputs["Value"], mix_w.inputs["Factor"])
                nt.links.new(hsv.outputs["Color"], mix_w.inputs[6])

                mix_str = nt.nodes.new("ShaderNodeMix")
                mix_str.data_type = "RGBA"
                mix_str.blend_type = "MULTIPLY"
                mix_str.inputs["Factor"].default_value = 0.78
                nt.links.new(mix_w.outputs[2], mix_str.inputs[6])
                nt.links.new(mr_fc.outputs["Result"], mix_str.inputs[7])
                nt.links.new(mix_str.outputs[2], bsdf.inputs["Base Color"])

                # Dual-scale directional short-fur micro-bump layered cleanly onto existing normal map (if any)!
                n_tuft = nt.nodes.new("ShaderNodeTexNoise")
                n_tuft.inputs["Scale"].default_value = 64.0
                n_tuft.inputs["Detail"].default_value = 7.0
                n_tuft.inputs["Roughness"].default_value = 0.64
                nt.links.new(mp_f.outputs["Vector"], n_tuft.inputs["Vector"])

                add_b = nt.nodes.new("ShaderNodeMath")
                add_b.operation = "ADD"
                mul_b1 = nt.nodes.new("ShaderNodeMath")
                mul_b1.operation = "MULTIPLY"
                mul_b1.inputs[1].default_value = 0.65
                nt.links.new(n_strand.outputs["Fac"], mul_b1.inputs[0])
                mul_b2 = nt.nodes.new("ShaderNodeMath")
                mul_b2.operation = "MULTIPLY"
                mul_b2.inputs[1].default_value = 0.35
                nt.links.new(n_tuft.outputs["Fac"], mul_b2.inputs[0])
                nt.links.new(mul_b1.outputs["Value"], add_b.inputs[0])
                nt.links.new(mul_b2.outputs["Value"], add_b.inputs[1])

                fur_bump = nt.nodes.new("ShaderNodeBump")
                fur_bump.inputs["Strength"].default_value = 0.46
                fur_bump.inputs["Distance"].default_value = 0.0038
                nt.links.new(add_b.outputs["Value"], fur_bump.inputs["Height"])
                if bsdf.inputs["Normal"].is_linked:
                    orig_n = bsdf.inputs["Normal"].links[0].from_socket
                    nt.links.new(orig_n, fur_bump.inputs["Normal"])
                nt.links.new(fur_bump.outputs["Normal"], bsdf.inputs["Normal"])

            bsdf.inputs["Roughness"].default_value = 0.93
            if "Specular IOR Level" in bsdf.inputs:
                bsdf.inputs["Specular IOR Level"].default_value = 0.14
            if "Sheen Weight" in bsdf.inputs:
                bsdf.inputs["Sheen Weight"].default_value = 0.78
                if "Sheen Roughness" in bsdf.inputs:
                    bsdf.inputs["Sheen Roughness"].default_value = 0.48
                if "Sheen Tint" in bsdf.inputs:
                    bsdf.inputs["Sheen Tint"].default_value = (1.0, 0.84, 0.62, 1.0)
    print(f"[CAT-CC0] Placed real 19.4k-tri sleeping orange-white tabby cat (micro-fur shader) @ {pos} (len={target_length:.2f}m)", flush=True)
    return root


# ==================== 14. CLASSICAL BRUSHED-BRASS GALLERY PICTURE LIGHT (LEFT GLORY WALL) ====================

def build_brass_gallery_picture_light(
    scene, wall_x, cy, z_light, mats, add_light_fn,
    prefix="PicLight", shade_len=0.68, backplate_w=0.28,
    light_name="L_LeftPictureLight", energy=22.0,
):
    """Slim museum-grade brushed-brass picture light mounted centered above gallery prints:
    rectangular beveled brass backplate, twin curved swan-neck arms, slender cylindrical shade,
    warm recessed diffuser strip, and 2700K directional gallery wash AREA light (switches OFF with main lamps!)."""
    root = bpy.data.objects.new(f"Hero_{prefix}_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector((wall_x, cy, z_light))

    mb = mats["brass"]
    ms = mats["shade_inner"]

    arm_span = backplate_w * 0.39
    HDP._add_box(scene, f"{prefix}_Backplate", (0.014, backplate_w, 0.048), (0.007, 0.0, 0.0), mb, bevel=0.0025, parent=root)
    for sy in [-arm_span, arm_span]:
        HDP._add_cyl(scene, f"{prefix}_Rosette_{sy:.2f}", 0.009, 0.0075, 0.012, (0.016, sy, 0.0), mb, verts=18, rot=(0.0, math.pi * 0.5, 0.0), parent=root)
        arm_pts = [
            (0.014, sy, 0.000),
            (0.072, sy, 0.020),
            (0.148, sy, 0.026),
            (0.205, sy, 0.006),
            (0.218, sy, -0.014),
        ]
        _add_tube_curve(scene, f"{prefix}_Arm_{sy:.2f}", arm_pts, [0.0048, 0.0042, 0.0040, 0.0040, 0.0046], mb, parent=root, bevel_res=4)

    SH_X, SH_Z = 0.222, -0.018
    HDP._add_cyl(scene, f"{prefix}_ShadeTube", 0.0145, 0.0145, shade_len, (SH_X, 0.0, SH_Z), mb, verts=28, rot=(math.pi * 0.5, 0.0, 0.0), parent=root)
    HDP._add_box(scene, f"{prefix}_Diffuser", (0.011, shade_len - 0.05, 0.0055), (SH_X - 0.008, 0.0, SH_Z - 0.012), ms, rot=(0.0, 0.42, 0.0), parent=root)

    pic_light = add_light_fn(
        light_name, "AREA",
        (wall_x + SH_X - 0.02, cy, z_light + SH_Z - 0.028),
        energy=energy, color=(1.0, 0.74, 0.42),
        size=0.11, size_y=max(0.24, shade_len - 0.02), shape="RECTANGLE",
        rot=(0.0, math.radians(-26), 0.0),
    )
    pic_light.visible_camera = False
    return root, pic_light


# ==================== 15. TALL SCULPTED ARCHITECTURAL FIDDLE-LEAF FIG PLANT IN WARM TERRACOTTA POT ====================

def build_tall_terracotta_ficus_tree(scene, pos, mats):
    """~1.38m tall sculptural indoor Fiddle-Leaf Fig (`Ficus lyrata`) in a warm matte fluted terracotta planter
    framing the bare left corner next to the shoe cabinet (uses real scanned 1K leaf diffuse/normal/rough PBR maps!)."""
    root = bpy.data.objects.new("Hero_TallFicus_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)

    m_pot = mats["terracotta_tall"]
    m_soil = mats["dark_soil"]
    m_bark = mats["walnut"]
    m_leaf = mats["ficus_leaf"]

    # 1. Lathe-turned architectural warm terracotta tall planter with rolled lip & discreet saucer!
    HDP._add_cyl(scene, "Ficus_Saucer", 0.138, 0.148, 0.022, (0, 0, 0.011), m_pot, verts=40, parent=root)
    pot_prof = [
        (0.001, 0.018),
        (0.112, 0.018),
        (0.122, 0.085),
        (0.140, 0.215),
        (0.154, 0.315),
        (0.162, 0.326),  # Rolled architectural terracotta rim
        (0.162, 0.352),
        (0.150, 0.356),
        (0.142, 0.346),
        (0.136, 0.290),
    ]
    HDP._add_lathe(scene, "Ficus_Pot", pot_prof, (0, 0, 0), m_pot, segs=44, parent=root)
    _add_subdiv_blob(scene, "Ficus_Soil", (0, 0, 0.315), (0.136, 0.136, 0.024), m_soil, parent=root, subdiv=2)

    # 2. Organic multi-forking woody Ficus stems rising gracefully from soil up to ~1.22m!
    branches = [
        # Main central slightly-S-curved trunk
        ([(0.00, 0.00, 0.30), (0.012, -0.010, 0.56), (-0.010, 0.015, 0.86), (0.014, 0.005, 1.18)], [0.015, 0.012, 0.0085, 0.0045]),
        # Mid-left graceful sweeping limb (angled away from left wall into room +X / -Y)
        ([(0.008, -0.008, 0.54), (0.065, -0.068, 0.72), (0.125, -0.105, 0.94), (0.155, -0.125, 1.10)], [0.010, 0.008, 0.006, 0.0038]),
        # Mid-right sweeping limb (toward cabinet +Y, stopping safely well before cabinet!)
        ([(0.006, 0.004, 0.62), (0.055, 0.062, 0.80), (0.092, 0.102, 1.02), (0.105, 0.120, 1.18)], [0.0095, 0.0075, 0.0055, 0.0035]),
        # Lower lush side shoot filling mid-pot height nicely
        ([(0.002, -0.005, 0.44), (0.068, 0.015, 0.56), (0.132, 0.022, 0.68)], [0.0085, 0.0065, 0.0040]),
        # Rear-upper crown limb
        ([(-0.006, 0.012, 0.82), (-0.058, -0.045, 1.00), (-0.075, -0.072, 1.20)], [0.008, 0.006, 0.0038]),
    ]
    for bi, (pts, rads) in enumerate(branches):
        _add_tube_curve(scene, f"Ficus_Branch_{bi}", pts, rads, m_bark, parent=root, bevel_res=4)

    # 3. 54 lush, smoothly curved, rounded-lobe Fiddle-Leaf Fig (`Ficus lyrata`) leaves (Subsurf smooth + zero UV-atlas gutters!)
    def make_fiddle_leaf_mesh(name, length, width, droop, wave_seed):
        mesh = bpy.data.meshes.new(name)
        bm = bmesh.new()
        nu, nv = 8, 10  # Higher resolution smooth botanical blade
        grid = []
        for iv in range(nv + 1):
            v = iv / nv
            # Authentic Ficus lyrata violin silhouette: gentle petiole base -> waist -> broad lush rounded paddle apex!
            lobe = (math.sin(v * math.pi) ** 0.52) * (0.72 + 0.42 * math.sin(min(1.0, v * 1.15) * math.pi))
            if v < 0.14:
                lobe *= 0.25 + 0.75 * (v / 0.14)
            row = []
            for iu in range(nu + 1):
                u = (iu / nu) * 2.0 - 1.0  # -1..+1
                lx = v * length
                ly = u * (width * 0.5) * lobe
                # Soft gentle V-cup along midrib + natural arch/droop + subtle organic fiddle margin undulation!
                cup = 0.011 * (abs(u) ** 1.6) * math.sin(v * math.pi)
                arch = 0.020 * math.sin(v * math.pi * 0.85) - droop * (v ** 2.0)
                ruffle = 0.0038 * (abs(u) ** 2.0) * math.sin(v * 11.0 + wave_seed)
                lz = cup + arch + ruffle
                row.append(bm.verts.new((lx, ly, lz)))
            grid.append(row)
        uv_l = bm.loops.layers.uv.new("UVMap")
        for iv in range(nv):
            for iu in range(nu):
                f = bm.faces.new((grid[iv][iu], grid[iv + 1][iu], grid[iv + 1][iu + 1], grid[iv][iu + 1]))
                f.smooth = True
                for loop in f.loops:
                    co = loop.vert.co
                    loop[uv_l].uv = (co.x / max(1e-4, length), 0.5 + co.y / max(1e-4, width))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        return mesh

    rng = random.Random(1984)
    leaf_idx = 0
    for bi, (pts, _) in enumerate(branches):
        n_leaves = 13 if bi == 0 else (11 if bi in (1, 2) else 9)
        for li in range(n_leaves):
            t = 0.32 + 0.68 * (li / max(1, n_leaves - 1))
            # Interpolate along polyline
            seg_f = t * (len(pts) - 1)
            si = min(len(pts) - 2, int(seg_f))
            frac = seg_f - si
            p0, p1 = Vector(pts[si]), Vector(pts[si + 1])
            anchor = p0.lerp(p1, frac)

            # Golden-angle phyllotaxis around branch so leaves fan out lushly in 360° without colliding!
            yaw = li * 2.39996 + bi * 1.15 + rng.uniform(-0.22, 0.22)
            # Bias outer wall side (-X) slightly forward so no leaf pokes through Wall_Left (-0.30 local X)!
            if anchor.x + math.cos(yaw) * 0.16 < -0.24:
                yaw = rng.uniform(-0.9, 0.9)
            pitch = rng.uniform(-0.48, 0.18) - 0.25 * (1.0 - t)  # Higher crown leaves tilt slightly more upward!
            roll = rng.uniform(-0.28, 0.28)

            l_len = rng.uniform(0.145, 0.225) * (0.95 - 0.18 * t)
            l_wid = l_len * rng.uniform(0.56, 0.68)
            droop = rng.uniform(0.032, 0.068)

            l_mesh = make_fiddle_leaf_mesh(f"Ficus_Leaf_{leaf_idx}", l_len, l_wid, droop, leaf_idx * 1.7)
            l_obj = bpy.data.objects.new(f"Ficus_Leaf_{leaf_idx}", l_mesh)
            scene.collection.objects.link(l_obj)
            l_obj.data.materials.append(m_leaf)
            l_obj.parent = root
            l_obj.location = anchor
            l_obj.rotation_euler = Euler((roll, pitch, yaw), "XYZ")
            leaf_idx += 1

    print(f"[FICUS] Built sculptural tall terracotta Fiddle-Leaf Fig ({leaf_idx} veined leaves) @ {pos}", flush=True)
    return root


# ==================== 16. SUBTLE CLASSICAL PRE-WAR APARTMENT WALL PANELING / MOLDING ====================

def build_classical_wall_molding(scene, wall_l_x, wall_r_x, floor_z, mat_plaster):
    """Subtle matching-ochre architectural plaster wall paneling frames & horizontal dado chair-rail
    on the bare Left & Right walls (zero clutter, pure European pre-war classical apartment depth!)."""
    root = bpy.data.objects.new("Arch_WallMolding_Root", None)
    scene.collection.objects.link(root)

    dado_z = floor_z + 0.88  # +0.12m (cleanly aligns near shoe cabinet top & lounge table zone!)

    def add_rect_frame_x(prefix, wx, sign_in, y0, y1, z0, z1, bar=0.022, depth=0.011):
        xc = wx + sign_in * (depth * 0.5)
        ym = (y0 + y1) * 0.5
        zm = (z0 + z1) * 0.5
        wy = abs(y1 - y0)
        wz = abs(z1 - z0)
        HDP._add_box(scene, f"{prefix}_T", (depth, wy, bar), (xc, ym, z1 - bar * 0.5), mat_plaster, bevel=0.0025, parent=root)
        HDP._add_box(scene, f"{prefix}_B", (depth, wy, bar), (xc, ym, z0 + bar * 0.5), mat_plaster, bevel=0.0025, parent=root)
        HDP._add_box(scene, f"{prefix}_L", (depth, bar, wz - bar * 2), (xc, y0 + bar * 0.5, zm), mat_plaster, bevel=0.0025, parent=root)
        HDP._add_box(scene, f"{prefix}_R", (depth, bar, wz - bar * 2), (xc, y1 - bar * 0.5, zm), mat_plaster, bevel=0.0025, parent=root)

    # 1) LEFT WALL (`WALL_L_X`): horizontal dado chair-rail + 3 classical upper wall panels + matching lower wainscoting boxes!
    HDP._add_box(scene, "Mold_L_Dado", (0.018, 3.36, 0.036), (wall_l_x + 0.009, -0.82, dado_z), mat_plaster, bevel=0.004, parent=root)
    left_bays = [(-2.24, -1.36), (-1.24, 0.16), (0.28, 0.76)]
    for i, (ya, yb) in enumerate(left_bays):
        add_rect_frame_x(f"Mold_L_Up_{i}", wall_l_x, +1.0, ya, yb, dado_z + 0.12, 1.98, bar=0.022, depth=0.011)
        add_rect_frame_x(f"Mold_L_Lo_{i}", wall_l_x, +1.0, ya, yb, floor_z + 0.22, dado_z - 0.10, bar=0.020, depth=0.010)

    # 2) RIGHT WALL (`WALL_R_X`, lounge zone clear of bookcase): matching dado rail + classical frame around star chart!
    HDP._add_box(scene, "Mold_R_Dado", (0.018, 1.88, 0.036), (wall_r_x - 0.009, -1.52, dado_z), mat_plaster, bevel=0.004, parent=root)
    add_rect_frame_x("Mold_R_Up_0", wall_r_x, -1.0, -2.14, -0.58, dado_z + 0.12, 1.98, bar=0.022, depth=0.011)
    add_rect_frame_x("Mold_R_Lo_0", wall_r_x, -1.0, -2.14, -0.58, floor_z + 0.22, dado_z - 0.10, bar=0.020, depth=0.010)
    return root


# ==================== 17. LEFT-WALL PERSONAL HALF-MARATHON PB GALLERY FRAME (FACING +X, ABOVE FICUS!) ====================

def build_personal_pb_left_wall_frame(scene, wall_x, cy, cz, mats, width=0.40, height=0.66):
    """Substantial museum-grade beveled deep-walnut gallery frame mounted on the LEFT wall (`WALL_L_X`, facing +X!),
    centered gracefully inside Bay 0 molding above the tall Fiddle-Leaf Fig and right beside Suguru Osako!"""
    root = bpy.data.objects.new("Hero_PersonalPB_LeftWall", None)
    scene.collection.objects.link(root)
    root.location = Vector((wall_x, cy, cz))

    bar = 0.022   # Substantial warm museum walnut frame molding (NOT skinny clinic certificate frame!)
    depth = 0.026
    mw = mats["walnut"]
    br = mats["brass"]

    HDP._add_box(scene, "PBL_Frame_T", (depth, width, bar), (depth * 0.5, 0, height * 0.5 - bar * 0.5), mw, bevel=0.0032, parent=root)
    HDP._add_box(scene, "PBL_Frame_B", (depth, width, bar), (depth * 0.5, 0, -height * 0.5 + bar * 0.5), mw, bevel=0.0032, parent=root)
    HDP._add_box(scene, "PBL_Frame_L", (depth, bar, height - bar * 2), (depth * 0.5, -width * 0.5 + bar * 0.5, 0), mw, bevel=0.0032, parent=root)
    HDP._add_box(scene, "PBL_Frame_R", (depth, bar, height - bar * 2), (depth * 0.5,  width * 0.5 - bar * 0.5, 0), mw, bevel=0.0032, parent=root)
    # Subtle recessed brass inner slip liner
    iw, ih = width - bar * 2, height - bar * 2
    HDP._add_box(scene, "PBL_Slip_T", (0.010, iw + 0.004, 0.004), (0.013, 0, ih * 0.5 - 0.001), br, parent=root)
    HDP._add_box(scene, "PBL_Slip_B", (0.010, iw + 0.004, 0.004), (0.013, 0, -ih * 0.5 + 0.001), br, parent=root)

    # Recessed artwork quad facing +X (viewer looking toward -X: viewer Left = -Y -> u=0, viewer Right = +Y -> u=1!)
    mesh = bpy.data.meshes.new("PBL_ArtMesh")
    obj = bpy.data.objects.new("PBL_ArtMesh", mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    xa = 0.012
    f = bm.faces.new((
        bm.verts.new((xa, -iw * 0.5, -ih * 0.5)),
        bm.verts.new((xa,  iw * 0.5, -ih * 0.5)),
        bm.verts.new((xa,  iw * 0.5,  ih * 0.5)),
        bm.verts.new((xa, -iw * 0.5,  ih * 0.5)),
    ))
    uv_l = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv_l].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mats["personal_pb_art"])
    obj.parent = root

    g = HDP._add_plane(scene, "PBL_Glass", iw, ih, (0.021, 0, 0), mats["display_glass"], rot=(math.pi / 2, 0, math.pi / 2), parent=root)
    g.visible_shadow = False
    return root


# ==================== 18. WARM OATMEAL-TAUPE HEAVY LINEN CURTAINS + HUGGING FABRIC TIEBACK + ZERO-CLIP SHEER ====================

def build_sculpted_heritage_curtains(scene, win_x0, win_x1, wall_back_y, floor_z, rod_z, mats, win_z0=0.06, win_z1=1.78):
    """Cozy, organically wrinkled Warm Oatmeal / Taupe Heavy Belgian Linen curtains (replacing green drapes!):
    - Rod positioned at `wall_back_y - 0.145` (`0.735`) so rear pleats clear wooden windowsill (`0.790`) with ZERO clipping!
    - True pinched hourglass gather at asymmetric waist (`z_tie`: L=0.49m, R=0.43m) where BOTH X span and Y fold depth
      compress tightly through a hugging soft-woven linen tieback sash + aged-brass wall holdback pin (ZERO floating hoop!)
    - Inner translucent softly rumpled ivory voile sheer framed cleanly inside window jambs & stopping 1 cm ABOVE wooden sill!"""
    root = bpy.data.objects.new("Hero_HeritageCurtains_Root", None)
    scene.collection.objects.link(root)

    m_drape = mats["curtain_oatmeal_linen"]
    m_tie = mats["curtain_tieback"]
    m_sheer = mats["curtain_ivory_sheer"]
    m_brass = mats["brass"]
    rod_y = wall_back_y - 0.145

    def _drape_point(s, h, z, x_outer, span_x, sign_out, z_tie, seed):
        """Exact parametric curtain cloth coordinates so the fabric tieback sash hugs the gathered waist with ZERO gap!"""
        dz_t = (z - z_tie) / 0.36
        tie_env = math.exp(-(dz_t * dz_t))
        floor_pool = max(0.0, (0.08 - h) / 0.08) ** 1.8

        pleat_n = 5.4
        phase = pleat_n * s + 0.13 * math.sin(s * 9.2 + seed) + 0.16 * math.sin(2.5 * h + seed * 1.3) * (1.0 - h)
        a = 2.0 * math.pi * phase
        # Deep sculptural pleats above & below waist, compressed tightly (60% narrower!) right at tieback pinch!
        depth_amp = (0.032 + 0.015 * (1.0 - h)) * (1.0 - 0.62 * tie_env) * (0.70 + 0.30 * math.sin(s * math.pi))
        wrinkle = (
            0.0046 * math.sin(13.0 * h + 6.2 * s + seed) * math.sin(math.pi * h)
            + 0.0032 * math.cos(21.0 * h - 10.5 * s + seed * 1.9)
        ) * (1.0 - 0.45 * tie_env)
        # Waist pulls softly back (+Y) toward wall holdback pin while staying strictly < 0.782 (clears sill 0.790!)
        y_pull = 0.022 * tie_env * (0.4 + 0.6 * s)
        y_fold = depth_amp * (math.cos(a) + 0.25 * math.cos(2.0 * a + 0.6)) + wrinkle - 0.016 * floor_pool + y_pull

        # Genuine visible waist cinch gathering inner curtain edge toward wall holdback!
        x_cinch = sign_out * (0.165 * tie_env * (s ** 1.15))
        x_relax = -sign_out * (0.024 * math.sin(math.pi * (1.0 - h)) * (1.0 - tie_env) * s)
        x = x_outer + s * span_x + x_cinch + x_relax
        y = rod_y + y_fold
        return x, y

    def add_drape_panel(name, x_outer, x_inner, z_tie, seed, is_left):
        mesh = bpy.data.meshes.new(name)
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        bm = bmesh.new()
        nx, nz = 76, 52
        z_bot = floor_z + 0.004
        z_top = rod_z - 0.022
        span_x = x_inner - x_outer
        sign_out = -1.0 if is_left else 1.0

        grid = []
        for iz in range(nz + 1):
            h = iz / nz
            z = z_bot + h * (z_top - z_bot)
            row = []
            for ix in range(nx + 1):
                s = ix / nx
                x, y = _drape_point(s, h, z, x_outer, span_x, sign_out, z_tie, seed)
                row.append(bm.verts.new((x, y, z)))
            grid.append(row)

        uv_l = bm.loops.layers.uv.new("UVMap")
        for iz in range(nz):
            for ix in range(nx):
                f = bm.faces.new((grid[iz][ix], grid[iz + 1][ix], grid[iz + 1][ix + 1], grid[iz][ix + 1]))
                f.smooth = True
                for loop in f.loops:
                    co = loop.vert.co
                    loop[uv_l].uv = ((co.x - x_outer) * 2.4, (co.z - z_bot) * 0.85)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        obj.data.materials.append(m_drape)
        mod = obj.modifiers.new("DrapeThick", "SOLIDIFY")
        mod.thickness = 0.0048
        obj.parent = root

        # 9 solid brushed-brass curtain rings threaded onto Curtain_Rod with slightly uneven human spacing!
        rng_r = random.Random(int(seed * 100))
        for ri in range(9):
            t_r = (ri + 0.3) / 9.0
            jitter = rng_r.uniform(-0.012, 0.012) if 0 < ri < 8 else 0.0
            rx_p = x_outer + (t_r + jitter) * span_x
            HDP._add_cyl(scene, f"{name}_Ring_{ri}", 0.019, 0.019, 0.0042, (rx_p, rod_y, rod_z), m_brass, verts=22, rot=(0, math.pi / 2, 0), cap=False, parent=root)
            HDP._add_box(scene, f"{name}_Clip_{ri}", (0.004, 0.005, 0.016), (rx_p, rod_y - 0.006, rod_z - 0.022), m_brass, parent=root)

        # Hugging soft-woven linen fabric tieback sash (`3.0cm` tall flat cloth band!) computed directly from the
        # EXACT front envelope of the pinched curtain waist at `z = z_tie` -> ZERO floating hoop gap!
        h_tie = (z_tie - z_bot) / max(1e-4, z_top - z_bot)
        # Sample frontmost (min Y) surface along gathered cloth at z_tie across s in [0..1]
        samples_xy = [_drape_point(i / 28.0, h_tie, z_tie, x_outer, span_x, sign_out, z_tie, seed) for i in range(29)]
        hx = x_outer + sign_out * (-0.010)
        y_front_env = min(p[1] for p in samples_xy) - 0.0055
        x_in_edge = samples_xy[-1][0]
        y_in_edge = samples_xy[-1][1]

        # Build flat woven ribbon sash mesh (sweeping smoothly from wall holdback -> hugging front pleats -> wrapping around inner edge -> back to wall pin!)
        sash_path = []
        n_front = 16
        for i in range(n_front + 1):
            t = i / n_front
            # Smoothly follow gathered cloth across front (subtle natural gravity dip -1.4cm in middle!)
            sx_p = hx + (x_in_edge - hx) * t
            # Find local cloth min-Y near t so sash stays snug right against the folds
            idx_s = min(len(samples_xy) - 1, int(t * (len(samples_xy) - 1)))
            sy_local = min(samples_xy[max(0, idx_s - 2): min(len(samples_xy), idx_s + 3)], key=lambda p: p[1])[1]
            sy_p = min(sy_local - 0.0045, y_front_env + 0.012 * ((t - 0.5) * 2.0) ** 2)
            # Outer wall start hooks back to wall pin
            if i == 0:
                sy_p = wall_back_y - 0.022
            elif i == 1:
                sy_p = 0.5 * (wall_back_y - 0.022 + sy_p)
            sz_p = z_tie + 0.026 * (1.0 - math.sin(t * math.pi)) - 0.014 * math.sin(t * math.pi)
            sash_path.append((sx_p, sy_p, sz_p))
        # Wrap snugly around inner pinched cloth edge back toward wall holdback pin
        sash_path.extend([
            (x_in_edge - sign_out * 0.010, y_in_edge + 0.006, z_tie - 0.004),
            (x_in_edge + sign_out * 0.022, y_in_edge + 0.028, z_tie + 0.008),
            (hx, wall_back_y - 0.022, z_tie + 0.026),
        ])

        sash_mesh = bpy.data.meshes.new(f"{name}_TiebackSash")
        sash_obj = bpy.data.objects.new(f"{name}_TiebackSash", sash_mesh)
        scene.collection.objects.link(sash_obj)
        bm_s = bmesh.new()
        sash_h = 0.030  # 3.0cm wide soft fabric tieback belt!
        cols_s = []
        for idx_p, (px_s, py_s, pz_s) in enumerate(sash_path):
            # Subtle natural taper narrower near wall brass ring, fuller across front gather
            t_w = 0.65 if idx_p in (0, len(sash_path) - 1) else 1.0
            hh = sash_h * 0.5 * t_w
            cols_s.append([
                bm_s.verts.new((px_s, py_s, pz_s - hh)),
                bm_s.verts.new((px_s, py_s - 0.0025, pz_s)),
                bm_s.verts.new((px_s, py_s, pz_s + hh)),
            ])
        for i in range(len(cols_s) - 1):
            c0, c1 = cols_s[i], cols_s[i + 1]
            for j in range(2):
                f = bm_s.faces.new((c0[j], c1[j], c1[j + 1], c0[j + 1]))
                f.smooth = True
        bmesh.ops.recalc_face_normals(bm_s, faces=bm_s.faces)
        bm_s.to_mesh(sash_mesh)
        bm_s.free()
        sash_obj.data.materials.append(m_tie)
        mod_st = sash_obj.modifiers.new("SashThick", "SOLIDIFY")
        mod_st.thickness = 0.0042
        sash_obj.parent = root

        # Subtle aged-brass wall holdback peg & small tie-loop ring anchored cleanly to back wall
        HDP._add_cyl(scene, f"{name}_HoldbackPin", 0.011, 0.007, 0.030, (hx, wall_back_y - 0.016, z_tie + 0.026), m_brass, verts=18, rot=(math.pi / 2, 0, 0), parent=root)
        HDP._add_cyl(scene, f"{name}_HoldbackRing", 0.013, 0.013, 0.0035, (hx, wall_back_y - 0.024, z_tie + 0.026), m_brass, verts=20, rot=(0, math.pi / 2, 0), cap=False, parent=root)
        return obj

    def add_sheer_panel(name, x_outer, x_inner, seed):
        """Whisper-thin softly rumpled translucent ivory voile sheer framed cleanly inside window jambs
        and stopping 1.2cm ABOVE wooden windowsill (`z_bot = win_z0 + 0.012`) -> ZERO sill clipping!"""
        mesh = bpy.data.meshes.new(name)
        obj = bpy.data.objects.new(name, mesh)
        scene.collection.objects.link(obj)
        bm = bmesh.new()
        nx, nz = 36, 28
        z_bot = win_z0 + 0.014   # Stops gracefully just above top of Win_Sill (0.064 -> z_bot = 0.074, ZERO clipping!)
        z_top = win_z1 - 0.012
        span_x = x_inner - x_outer
        grid = []
        for iz in range(nz + 1):
            h = iz / nz
            z = z_bot + h * (z_top - z_bot)
            row = []
            for ix in range(nx + 1):
                s = ix / nx
                a = 2.0 * math.pi * (4.2 * s + 0.18 * math.sin(2.5 * h + seed) * (1.0 - h))
                y_f = 0.012 * math.cos(a) + 0.003 * math.sin(14.0 * h + 6.5 * s + seed)
                x = x_outer + s * span_x
                y = wall_back_y + 0.025 + y_f  # Tucked cleanly inside window reveal between inner wall & glass!
                row.append(bm.verts.new((x, y, z)))
            grid.append(row)
        for iz in range(nz):
            for ix in range(nx):
                f = bm.faces.new((grid[iz][ix], grid[iz + 1][ix], grid[iz + 1][ix + 1], grid[iz][ix + 1]))
                f.smooth = True
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        obj.data.materials.append(m_sheer)
        obj.visible_shadow = False
        obj.parent = root
        return obj

    # Left & Right heavy warm oatmeal-taupe linen drapes + zero-clip inner voile sheers!
    add_drape_panel("Curtain_Linen_L", win_x0 - 0.37, win_x0 + 0.09, z_tie=0.49, seed=3.1, is_left=True)
    add_sheer_panel("Curtain_Sheer_L", win_x0 + 0.03, win_x0 + 0.17, seed=1.7)
    add_drape_panel("Curtain_Linen_R", win_x1 + 0.37, win_x1 - 0.09, z_tie=0.43, seed=8.4, is_left=False)
    add_sheer_panel("Curtain_Sheer_R", win_x1 - 0.03, win_x1 - 0.17, seed=6.3)
    return root


# ==================== 19. LEFT WALL SLIM DEEP-WALNUT LIFE-NOTES PINBOARD (BAY 2 RIGHT!) ====================

def build_left_wall_life_pinboard(scene, wall_x, cy, cz, mats, width=0.36, height=0.68):
    """Slim beveled deep-walnut gallery pinboard mounted inside Left Wall Bay 2 (`y=+0.52`, facing +X!):
    recessed warm oatmeal-felt backing + 6 organically angled & gently curled tactile life notes/ephemera
    (`SUB 1:20` running splits, coffee receipt, train ticket, midnight todo, starlight card, quote card)
    pinned with miniature brushed-brass pushpins casting crisp lived-in micro shadows!"""
    root = bpy.data.objects.new("Hero_LeftPinboard_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector((wall_x, cy, cz))

    bar = 0.017
    depth = 0.022
    mw = mats["walnut"]
    br = mats["brass"]
    mf = mats["pinboard_felt"]

    # Slim beveled deep-walnut outer frame (harmonizes with Personal PB frame & walnut picture ledge!)
    HDP._add_box(scene, "PinB_Frame_T", (depth, width, bar), (depth * 0.5, 0.0,  height * 0.5 - bar * 0.5), mw, bevel=0.0026, parent=root)
    HDP._add_box(scene, "PinB_Frame_B", (depth, width, bar), (depth * 0.5, 0.0, -height * 0.5 + bar * 0.5), mw, bevel=0.0026, parent=root)
    HDP._add_box(scene, "PinB_Frame_L", (depth, bar, height - bar * 2), (depth * 0.5, -width * 0.5 + bar * 0.5, 0.0), mw, bevel=0.0026, parent=root)
    HDP._add_box(scene, "PinB_Frame_R", (depth, bar, height - bar * 2), (depth * 0.5,  width * 0.5 - bar * 0.5, 0.0), mw, bevel=0.0026, parent=root)
    iw, ih = width - bar * 2, height - bar * 2
    # Warm textured wool-felt / fine cork backing surface (`x = 0.012`)
    HDP._add_box(scene, "PinB_Backing", (0.010, iw, ih), (0.008, 0.0, 0.0), mf, parent=root)

    def add_pinned_note(name, ny, nz, nw, nh, tilt_x, mat_key, x_layer=0.0, curl=0.0032, pin_dy=0.0):
        """Build gently curled paper note facing +X (viewer Left = -Y -> u=0, viewer Right = +Y -> u=1, Up = +Z -> v=1)."""
        grp = bpy.data.objects.new(name, None)
        scene.collection.objects.link(grp)
        grp.parent = root
        grp.location = Vector((0.0145 + x_layer, ny, nz))
        grp.rotation_euler = Euler((tilt_x, 0.0, 0.0), "XYZ")

        mesh = bpy.data.meshes.new(f"{name}_Mesh")
        obj = bpy.data.objects.new(f"{name}_Mesh", mesh)
        scene.collection.objects.link(obj)
        bm = bmesh.new()
        nu, nv = 10, 12
        grid = []
        for iv in range(nv + 1):
            v = iv / nv  # 0 bottom -> 1 top (pinned at top!)
            lz = (v - 0.5) * nh
            row = []
            for iu in range(nu + 1):
                u = iu / nu  # 0 left (-Y) -> 1 right (+Y)
                ly = (u - 0.5) * nw
                # Pinned tightly near top center (`v=0.9`), bottom corners lift softly outward (+X) casting natural shadow!
                lift = curl * ((1.0 - v) ** 1.75) * (0.45 + 0.55 * abs(u - 0.5) * 2.0)
                wave = 0.0007 * math.sin(u * 4.5 + v * 5.0 + ny * 20.0) * (1.0 - v)
                row.append(bm.verts.new((lift + wave, ly, lz)))
            grid.append(row)
        uv_l = bm.loops.layers.uv.new("UVMap")
        for iv in range(nv):
            for iu in range(nu):
                f = bm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
                f.smooth = True
                u0, u1 = iu / nu, (iu + 1) / nu
                v0, v1 = iv / nv, (iv + 1) / nv
                for lp, uvc in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                    lp[uv_l].uv = uvc
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        obj.data.materials.append(mats[mat_key])
        mod = obj.modifiers.new("NoteThk", "SOLIDIFY")
        mod.thickness = 0.00055
        mod.offset = 1.0
        obj.parent = grp

        # Turned miniature brushed-brass pushpin securing clean top paper margin (`nh * 0.438`, ZERO letter pierce!)
        HDP._add_cyl(scene, f"{name}_PinNeck", 0.0014, 0.0014, 0.006, (0.003, pin_dy, nh * 0.438), br, verts=12, rot=(0.0, math.pi / 2, 0.0), parent=grp)
        HDP._add_cyl(scene, f"{name}_PinHead", 0.0040, 0.0034, 0.0036, (0.0062, pin_dy, nh * 0.438), br, verts=16, rot=(0.0, math.pi / 2, 0.0), parent=grp)
        return grp

    # 6 organically angled tactile life notes with guaranteed zero text overlap (`Pin_Ticket` & `Pin_Todo` cleanly separated!)
    add_pinned_note("Pin_Sub120",   -0.078,  0.222, 0.126, 0.126,  0.065, "pin_sub120",   x_layer=0.0000, curl=0.0035, pin_dy=0.002)
    add_pinned_note("Pin_Receipt",   0.084,  0.198, 0.100, 0.172, -0.055, "pin_receipt",  x_layer=0.0012, curl=0.0048, pin_dy=-0.002)
    add_pinned_note("Pin_Ticket",   -0.072,  0.062, 0.140, 0.070, -0.070, "pin_ticket",   x_layer=0.0022, curl=0.0026, pin_dy=0.004)
    add_pinned_note("Pin_Todo",      0.078, -0.020, 0.126, 0.126,  0.050, "pin_todo",     x_layer=0.0014, curl=0.0036, pin_dy=-0.002)
    add_pinned_note("Pin_StarCard", -0.074, -0.168, 0.136, 0.102,  0.055, "pin_starcard", x_layer=0.0008, curl=0.0022, pin_dy=0.002)
    add_pinned_note("Pin_Quote",     0.074, -0.216, 0.126, 0.126, -0.065, "pin_quote",    x_layer=0.0020, curl=0.0038, pin_dy=0.000)
    return root


# ==================== 20. RIGHT BOOKCASE BOTTOM BAY: `明日快递 · TOMORROW EXPRESS` PARCEL BOX ====================

def build_tomorrow_express_box(scene, pos, rot_z, mats, add_light_fn):
    """Weathered corrugated kraft parcel box (`明日快递 · TOMORROW EXPRESS`) tucked half-proud on the bottom shelf
    of the right walnut bookcase:
    - Hollow 5-walled thick corrugated cardboard body (`0.26 × 0.30 × 0.19 m`, 5mm walls -> genuine dark interior!)
    - 4 folded top flaps with the two main front/back flaps sliced open & tilted slightly ajar (~11° & 15°, ~2.2cm seam!)
    - Printed `TOMORROW EXPRESS · 明日快递` kraft packing tape split across open flaps
    - Front-facing angled thermal cross-day waybill (`T+1D -> NOW`, crimson `跨日件` postmark stamp, upright left-to-right UV!)
    - Restrained Lamps-OFF ethereal starlight glow seeping subtly out the ajar box seam (strictly 0W in warm light!)."""
    root = bpy.data.objects.new("Hero_TomorrowExpress_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0.0, 0.0, rot_z), "XYZ")

    m_card = mats["tomorrow_cardboard"]
    m_tape = mats["tomorrow_tape"]
    m_wb   = mats["tomorrow_waybill"]
    m_glow = mats["tomorrow_slit_glow"]

    DX, DY, HZ = 0.255, 0.305, 0.192   # X = depth out of bookcase, Y = width facing room, Z = height
    TH = 0.0055                        # Real 5.5mm double-wall corrugated cardboard thickness!

    # 1. Hollow 5-walled corrugated cardboard box body (real recessed interior!)
    HDP._add_box(scene, "TMW_Bottom", (DX, DY, TH), (0.0, 0.0, TH * 0.5), m_card, bevel=0.0012, parent=root)
    HDP._add_box(scene, "TMW_WallFront", (TH, DY, HZ), (-DX * 0.5 + TH * 0.5, 0.0, HZ * 0.5), m_card, bevel=0.0014, parent=root)
    HDP._add_box(scene, "TMW_WallBack",  (TH, DY, HZ), ( DX * 0.5 - TH * 0.5, 0.0, HZ * 0.5), m_card, bevel=0.0014, parent=root)
    HDP._add_box(scene, "TMW_WallLeft",  (DX - TH * 2, TH, HZ), (0.0,  DY * 0.5 - TH * 0.5, HZ * 0.5), m_card, bevel=0.0014, parent=root)
    HDP._add_box(scene, "TMW_WallRight", (DX - TH * 2, TH, HZ), (0.0, -DY * 0.5 + TH * 0.5, HZ * 0.5), m_card, bevel=0.0014, parent=root)

    # 2. Inner tucked minor side flaps (+Y & -Y)
    for sy_f, nm in [(1.0, "L"), (-1.0, "R")]:
        fg = bpy.data.objects.new(f"TMW_SideFlap_{nm}", None)
        scene.collection.objects.link(fg)
        fg.parent = root
        fg.location = Vector((0.0, sy_f * (DY * 0.5 - TH * 0.5), HZ - 0.004))
        fg.rotation_euler = Euler((sy_f * 0.06, 0.0, 0.0), "XYZ")
        HDP._add_box(scene, f"TMW_SideFlapMesh_{nm}", (DX - 0.018, 0.072, TH * 0.85), (0.0, -sy_f * 0.036, 0.0), m_card, bevel=0.001, parent=fg)

    # 3. Two Main Top Cardboard Flaps freshly sliced open & tilted slightly ajar (front -X tilted +16 deg, rear +X tilted +10 deg!)
    flap_w = DX * 0.475
    for sx_f, ang_y, nm in [(-1.0, -0.27, "Front"), (1.0, 0.17, "Back")]:
        fg = bpy.data.objects.new(f"TMW_TopFlap_{nm}", None)
        scene.collection.objects.link(fg)
        fg.parent = root
        fg.location = Vector((sx_f * (DX * 0.5 - TH * 0.5), 0.0, HZ))
        fg.rotation_euler = Euler((0.0, ang_y, 0.0), "XYZ")
        HDP._add_box(scene, f"TMW_FlapBoard_{nm}", (flap_w, DY - 0.004, TH), (-sx_f * flap_w * 0.5, 0.0, TH * 0.5), m_card, bevel=0.0012, parent=fg)
        # Sliced printed `TOMORROW EXPRESS · 明日快递` kraft packing tape along the inner cut seam edge!
        HDP._add_box(
            scene, f"TMW_FlapTape_{nm}", (0.028, DY + 0.002, 0.0012),
            (-sx_f * (flap_w - 0.014), 0.0, TH + 0.0008), m_tape, parent=fg, uv_rect=(0.0, 0.0, 1.0, 1.0),
        )

    # Vertical continuation of kraft packing tape folded cleanly down the center of the +Y & -Y sides!
    for sy_t, nm in [(1.0, "L"), (-1.0, "R")]:
        HDP._add_box(
            scene, f"TMW_SideTape_{nm}", (0.048, 0.0012, 0.068),
            (0.0, sy_t * (DY * 0.5 + 0.0008), HZ - 0.034), m_tape, parent=root, uv_rect=(0.0, 0.0, 0.5, 1.0),
        )

    # 4. Crisp Front-Facing Angled Cross-Day Thermal Shipping Waybill (`明日快递 · T+1D -> NOW`)!
    # Placed on -X front wall facing into the room: viewer looks toward +X -> viewer Left = +Y (u=0), viewer Right = -Y (u=1), Up = +Z (v=1)!
    wb_grp = bpy.data.objects.new("TMW_Waybill_Grp", None)
    scene.collection.objects.link(wb_grp)
    wb_grp.parent = root
    wb_grp.location = Vector((-DX * 0.5 - 0.0012, 0.014, HZ * 0.52))
    wb_grp.rotation_euler = Euler((0.045, 0.0, 0.0), "XYZ")  # Subtle casual 2.5-deg hand-slapped courier sticker skew!
    ww, wh = 0.168, 0.118
    wb_mesh = bpy.data.meshes.new("TMW_WaybillMesh")
    wb_obj = bpy.data.objects.new("TMW_WaybillMesh", wb_mesh)
    scene.collection.objects.link(wb_obj)
    bm_w = bmesh.new()
    # Counter-clockwise viewed from -X: BL (+Y,-Z), BR (-Y,-Z), TR (-Y,+Z), TL (+Y,+Z) -> normal strictly -X!
    f = bm_w.faces.new((
        bm_w.verts.new((0.0,  ww * 0.5, -wh * 0.5)),
        bm_w.verts.new((0.0, -ww * 0.5, -wh * 0.5)),
        bm_w.verts.new((0.0, -ww * 0.5,  wh * 0.5)),
        bm_w.verts.new((0.0,  ww * 0.5,  wh * 0.5)),
    ))
    uv_wl = bm_w.loops.layers.uv.new("UVMap")
    for lp, uvc in zip(f.loops, [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]):
        lp[uv_wl].uv = uvc
    bmesh.ops.recalc_face_normals(bm_w, faces=bm_w.faces)
    bm_w.to_mesh(wb_mesh)
    bm_w.free()
    wb_obj.data.materials.append(m_wb)
    wb_obj.parent = wb_grp

    # 5. Restrained Lamps-OFF Ethereal Interior Glow Bed + Strictly Contained Upward Slit Spot (0W in Warm mode!)
    HDP._add_box(scene, "TMW_InteriorGlowBed", (DX * 0.62, DY * 0.68, 0.010), (0.0, 0.0, 0.022), m_glow, parent=root)
    world_rot = Euler((0.0, 0.0, rot_z), "XYZ").to_matrix()
    slit_world = Vector(pos) + world_rot @ Vector((0.0, 0.0, 0.072))
    # Aimed strictly UPWARD (+Z -> rot_x = pi) from deep inside box so glow ONLY kisses the ajar cardboard flap edges!
    slit_light = add_light_fn(
        "L_TomorrowBoxSlit", "SPOT", tuple(slit_world),
        energy=0.0, color=(0.90, 0.94, 1.0), size=0.06,
        rot=(math.pi, 0.0, rot_z), spot_size=math.radians(82), spot_blend=0.85,
    )
    slit_light.visible_camera = False
    return root, slit_light

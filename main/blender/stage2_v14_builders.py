"""Stage 2 V14 Museum-Grade Geometry Upgrades (called in memory by bake_stage2_v8.py).

1. Q6 — Museum-Grade Ballon d'Or Resculpt (`upgrade_ballon_dor_v14`):
   - Replaces the overly bumpy V8/V13 sphere with a true smooth 24K mirror-gold spherical football
     (12 pentagons + 20 hexagons with delicate 1.1 mm jeweler-chiseled V-seams & <0.5% subtle crown — ZERO warts!)
   - Adds a spherical curvature-matched front engraved gold medallion (`Mat_BallonDor24K_Engraved`) with high-DPI
     etched serif inscription: `BALLON D'OR` / `Lionel Messi` / `2023` / `FRANCE FOOTBALL` facing straight into the room!
   - Rebuilds the raw golden pyrite mineral mound with 190 tight, flat-faceted dark-antique-gold crystalline prisms
     contrasting richly against the mirror-polished 24K sphere.
   - Upgrades the base into a two-tier architectural chamfered Nero Marquina black marble plinth with brass hairline fillet
     and gleaming 24K circular collar ring.

2. #8 — 1.86x Scaled Cervélo Aero Road Bike (`upgrade_cervelo_bike_v14`):
   - Scales `Hero_CerveloBike_Root` cleanly to 1.86x (~39 cm collector scale) so it stands with full sculptural presence
     beside the 2022 Al Hilm ball & Ballon d'Or, mathematically grounded flush on the shoe cabinet top slab with >=10 cm
     clearance from Ballon d'Or and zero cabinet overhang!
"""
import math
import random
from pathlib import Path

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


def _delete_subtree(objs):
    stack = list(objs)
    to_remove = []
    while stack:
        o = stack.pop()
        to_remove.append(o)
        stack.extend(list(o.children))
    for o in to_remove:
        if o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)


def _load_img(path: Path, colorspace: str):
    img = bpy.data.images.load(str(path), check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def _make_engraved_gold_mat(prop_tex_dir: Path):
    """24K Mirror Gold with crisp recessed `Lionel Messi / 2023` serif etching, roughness contrast & normal map!"""
    mat = bpy.data.materials.get("Mat_BallonDor24K_Engraved") or bpy.data.materials.new("Mat_BallonDor24K_Engraved")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Metallic"].default_value = 1.0
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.20
        bsdf.inputs["Coat Roughness"].default_value = 0.08

    alb_p = prop_tex_dir / "ballon_dor_engraving_v14_albedo.png"
    rgh_p = prop_tex_dir / "ballon_dor_engraving_v14_rough.png"
    nrm_p = prop_tex_dir / "ballon_dor_engraving_v14_normal.png"

    if alb_p.exists():
        ta = nt.nodes.new("ShaderNodeTexImage")
        ta.image = _load_img(alb_p, "sRGB")
        nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (0.98, 0.78, 0.30, 1.0)

    if rgh_p.exists():
        tr = nt.nodes.new("ShaderNodeTexImage")
        tr.image = _load_img(rgh_p, "Non-Color")
        nt.links.new(tr.outputs["Color"], bsdf.inputs["Roughness"])
    else:
        bsdf.inputs["Roughness"].default_value = 0.14

    if nrm_p.exists():
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = _load_img(nrm_p, "Non-Color")
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = 0.85
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def _build_smooth_ballon_sphere(scene, name, radius, mat_gold, parent, center_z):
    """Build a truly spherical, mirror-smooth 24K Ballon d'Or with delicate 1.1 mm chiseled V-seams (ZERO warts!)."""
    me = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
    # Truncated Icosahedron: exact 12 regular pentagons + 20 regular hexagons
    bmesh.ops.bevel(bm, geom=list(bm.verts), offset=33.3333, offset_type="PERCENT", segments=1, affect="VERTICES")
    for v in bm.verts:
        v.co = v.co.normalized() * radius

    orig_panels = list(bm.faces)
    seam_verts = set(bm.verts)

    # Tight razor-crisp seam bevel ring (1.6 mm wide, ZERO deep bulge!)
    bmesh.ops.inset_individual(bm, faces=orig_panels, thickness=0.0017, depth=0.0005, use_even_offset=True)
    # Pull shared seam lines inward by just 1.3% (~1.2 mm delicate chiseled seam, vs V13's huge 3.8% cavern!)
    for v in seam_verts:
        v.co = v.co.normalized() * (radius * 0.987)

    # Secondary gentle spherical ring + poked panel center strictly constrained to true spherical radius!
    bmesh.ops.inset_individual(bm, faces=orig_panels, thickness=0.0090, depth=0.0007, use_even_offset=True)
    bmesh.ops.poke(bm, faces=orig_panels)
    for v in bm.verts:
        if v not in seam_verts:
            if len(v.link_edges) in (5, 6):
                # Barely perceptible 0.45% crown -> catches silky golden reflections without ANY bumpy warts!
                v.co = v.co.normalized() * (radius * 1.0045)
            else:
                v.co = v.co.normalized() * (radius * 1.0015)

    for f in bm.faces:
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()

    obj.data.materials.append(mat_gold)
    mod = obj.modifiers.new("Subd", "SUBSURF")
    mod.levels = 2
    mod.render_levels = 2
    obj.parent = parent
    obj.location = Vector((0.0, 0.0, center_z))
    # Rotate slightly so a clean hexagonal facet faces dead-center toward +X (viewer)
    obj.rotation_euler = Euler((0.04, 0.08, 0.0), "XYZ")
    return obj


def _build_spherical_engraving_medallion(scene, name, radius, center_z, mat_engraved, parent):
    """Curved spherical gold engraving patch hugging the +X front of the Ballon d'Or seamlessly!

    Viewer stands at +X looking toward -X (with +Z up):
      - Viewer Left  = -Y (u = 0)
      - Viewer Right = +Y (u = 1)
      - Viewer Down  = -Z (v = 0)
      - Viewer Up    = +Z (v = 1)
    """
    me = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)

    bm = bmesh.new()
    nx, nz = 22, 22
    az_max = math.radians(31.0)
    el_max = math.radians(26.5)

    grid = []
    for iz in range(nz + 1):
        v = iz / nz
        el = (v * 2.0 - 1.0) * el_max
        row = []
        for ix in range(nx + 1):
            u = ix / nx
            az = (u * 2.0 - 1.0) * az_max
            # Smoothly feather outer rim flush onto sphere surface so zero hard polygon step catches harsh light!
            edge_r = max(abs(u * 2.0 - 1.0), abs(v * 2.0 - 1.0))
            lift = 0.00115 * max(0.0, 1.0 - max(0.0, (edge_r - 0.78) / 0.22) ** 2)
            rr = radius + lift
            x = rr * math.cos(el) * math.cos(az)
            y = rr * math.cos(el) * math.sin(az)
            z = rr * math.sin(el)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for iz in range(nz):
        for ix in range(nx):
            v00 = grid[iz][ix]
            v10 = grid[iz][ix + 1]
            v11 = grid[iz + 1][ix + 1]
            v01 = grid[iz + 1][ix]
            # Counter-clockwise viewed from +X: (-Y,-Z) -> (+Y,-Z) -> (+Y,+Z) -> (-Y,+Z) -> outward normal +X!
            f = bm.faces.new((v00, v10, v11, v01))
            f.smooth = True
            u0, u1 = ix / nx, (ix + 1) / nx
            vv0, vv1 = iz / nz, (iz + 1) / nz
            for lp, uvc in zip(f.loops, [(u0, vv0), (u1, vv0), (u1, vv1), (u0, vv1)]):
                lp[uv_layer].uv = uvc

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()

    obj.data.materials.append(mat_engraved)
    obj.parent = parent
    obj.location = Vector((0.0, 0.0, center_z))
    return obj


def upgrade_ballon_dor_v14(scene, ns, prop_tex_dir: Path):
    """Q6: Complete museum-grade Ballon d'Or resculpt (smooth 24K sphere + Lionel Messi 2023 engraving + real pyrite & marble plinth)."""
    HDP = ns["HDP"]
    root = bpy.data.objects.get("Hero_BallonDor_Root")
    if not root:
        print("[STAGE2-V14] WARNING: Hero_BallonDor_Root not found!", flush=True)
        return

    # Preserve exact shelf placement & slightly square facing toward room (+X) so engraving is front-and-center!
    saved_loc = root.location.copy()
    root.rotation_euler = Euler((0.0, 0.0, 0.02), "XYZ")
    _delete_subtree(list(root.children))

    # Refine 24K mirror gold, raw dark-antique pyrite mineral, and glossy black Nero Marquina marble materials
    mat_gold = bpy.data.materials.get("Mat_BallonDor24KMirrorGold")
    if mat_gold and mat_gold.use_nodes:
        bsdf = next((n for n in mat_gold.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.98, 0.78, 0.30, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.125
            bsdf.inputs["Metallic"].default_value = 1.0

    mat_pyrite = bpy.data.materials.get("Mat_PyriteCrystalCluster")
    if mat_pyrite and mat_pyrite.use_nodes:
        bsdf = next((n for n in mat_pyrite.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            # Darker, raw mineral pyrite-bronze sheen so crystal rock clearly contrasts against 24K mirror gold ball!
            bsdf.inputs["Base Color"].default_value = (0.72, 0.53, 0.19, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.28
            bsdf.inputs["Metallic"].default_value = 0.94

    mat_marble = bpy.data.materials.get("Mat_BallonBlackMarble")
    if mat_marble and mat_marble.use_nodes:
        bsdf = next((n for n in mat_marble.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.014, 0.015, 0.019, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.14
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 0.85
                bsdf.inputs["Coat Roughness"].default_value = 0.08

    mat_engraved = _make_engraved_gold_mat(prop_tex_dir)

    # 1. Architectural Two-Tier Chamfered Black Nero Marquina Marble Plinth + Fine Brass Fillet + 24K Gold Collar!
    HDP._add_box(scene, "BdO_MarbleFoot", (0.154, 0.154, 0.015), (0.0, 0.0, 0.0075), mat_marble, bevel=0.0024, bevel_seg=3, parent=root)
    HDP._add_box(scene, "BdO_GoldFillet", (0.142, 0.142, 0.0024), (0.0, 0.0, 0.0160), mat_gold, bevel=0.0005, bevel_seg=2, parent=root)
    HDP._add_box(scene, "BdO_MarblePlinth", (0.136, 0.136, 0.022), (0.0, 0.0, 0.0282), mat_marble, bevel=0.0026, bevel_seg=3, parent=root)
    HDP._add_cyl(scene, "BdO_GoldCollar", 0.064, 0.067, 0.0065, (0.0, 0.0, 0.0424), mat_gold, verts=48, parent=root)

    # 2. Authentic Tight Raw Pyrite Mineral Rock Mound (190 flat-faceted cubic/rhombic crystals cradling the sphere!)
    # Sculpted irregular rocky core so zero empty gaps ever peek through
    core_me = bpy.data.meshes.new("BdO_PyriteCore")
    core_obj = bpy.data.objects.new("BdO_PyriteCore", core_me)
    scene.collection.objects.link(core_obj)
    bm_c = bmesh.new()
    bmesh.ops.create_icosphere(bm_c, subdivisions=2, radius=1.0)
    rng_c = random.Random(20231)
    for v in bm_c.verts:
        jit = 0.86 + rng_c.uniform(0.0, 0.24)
        v.co.x *= 0.056 * jit
        v.co.y *= 0.056 * jit
        v.co.z = max(-0.022, v.co.z * 0.032 * jit)
    for f in bm_c.faces:
        f.smooth = False
    bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
    bm_c.to_mesh(core_me)
    bm_c.free()
    core_obj.data.materials.append(mat_pyrite)
    core_obj.parent = root
    core_obj.location = Vector((0.0, 0.0, 0.068))

    rng = random.Random(20238)
    bm_p = bmesh.new()
    for _ in range(190):
        ang = rng.uniform(0.0, 2.0 * math.pi)
        u_r = rng.random() ** 0.58
        rad = u_r * 0.062
        # Concave-cradle outer skirt tapering neatly onto the gold collar
        h_dome = 0.056 * math.sqrt(max(0.06, 1.0 - (rad / 0.068) ** 2))
        cx = math.cos(ang) * rad
        cy = math.sin(ang) * rad
        cz = 0.043 + h_dome * rng.uniform(0.45, 0.96)

        # Sharp interlocking cubic/rhombic pyrite mineral prisms (7-15 mm)
        s_x = rng.uniform(0.0085, 0.0155)
        s_y = rng.uniform(0.0085, 0.0155)
        s_z = rng.uniform(0.0105, 0.0205)
        res = bmesh.ops.create_cube(bm_p, size=1.0)
        c_verts = res["verts"]
        # Natural mineral cluster outward splay
        tilt = rad * 6.2 + rng.uniform(-0.35, 0.35)
        m_rot = (
            Euler((0.0, 0.0, ang), "XYZ").to_matrix().to_4x4()
            @ Euler((0.0, tilt, 0.0), "XYZ").to_matrix().to_4x4()
            @ Euler((rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), rng.uniform(0.0, 3.14)), "XYZ").to_matrix().to_4x4()
        )
        m_scl = Matrix.Diagonal((s_x, s_y, s_z, 1.0))
        m_trn = Matrix.Translation((cx, cy, cz))
        bmesh.ops.transform(bm_p, matrix=m_trn @ m_rot @ m_scl, verts=c_verts)

    for f in bm_p.faces:
        f.smooth = False  # Crisp mineral crystal facets!
    bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
    pyr_me = bpy.data.meshes.new("BdO_PyriteCluster")
    bm_p.to_mesh(pyr_me)
    bm_p.free()
    pyr_obj = bpy.data.objects.new("BdO_PyriteCluster", pyr_me)
    scene.collection.objects.link(pyr_obj)
    pyr_obj.data.materials.append(mat_pyrite)
    pyr_obj.parent = root

    # 3. Smooth Mirror-Gold Spherical Football + Curvature-Conformed `Lionel Messi / 2023` Front Engraving!
    R_BALL = 0.095
    BALL_CZ = 0.184
    _build_smooth_ballon_sphere(scene, "BdO_GoldBall", R_BALL, mat_gold, root, BALL_CZ)
    _build_spherical_engraving_medallion(scene, "BdO_EngravingCap", R_BALL, BALL_CZ, mat_engraved, root)

    root.location = saved_loc
    mn, mx = _world_bbox(root)
    # Snap plinth foot flush onto shoe cabinet top (`z = 0.032`)
    root.location.z += (0.0322 - mn.z)
    mn, mx = _world_bbox(root)
    print(
        f"[STAGE2-V14] Museum Ballon d'Or resculpted (smooth sphere + Lionel Messi / 2023 + pyrite + tiered marble): "
        f"x=[{mn.x:.3f},{mx.x:.3f}] y=[{mn.y:.3f},{mx.y:.3f}] z=[{mn.z:.4f},{mx.z:.4f}] (H={(mx.z-mn.z)*100:.1f} cm)",
        flush=True,
    )


def upgrade_cervelo_bike_v14(scene):
    """#8: Scale Cervélo aero road bike up from 1.45x to 1.86x (~39 cm collector scale) with exact cabinet clearance!"""
    bike_root = bpy.data.objects.get("Hero_CerveloBike_Root")
    if not bike_root:
        print("[STAGE2-V14] WARNING: Hero_CerveloBike_Root not found!", flush=True)
        return

    # Scale cleanly to 1.86x (V13 already built the high-contrast RESERVE rim decals & Presta valves in local wheel space!)
    bike_root.scale = Vector((1.86, 1.86, 1.86))
    # Slightly turn angle so full side profile shines cleanly in both overview & dedicated close-up
    bike_root.rotation_euler = Euler((0.0, 0.0, -math.pi * 0.5 - 0.14), "XYZ")
    bpy.context.view_layer.update()

    mn, mx = _world_bbox(bike_root)
    # Center cleanly in right shelf bay (`y_center = -0.14` -> ~12 cm clear of Ballon d'Or & ~10 cm inside right edge)
    cur_cy = 0.5 * (mn.y + mx.y)
    cur_cx = 0.5 * (mn.x + mx.x)
    bike_root.location.y += (-0.135 - cur_cy)
    bike_root.location.x += (-2.11 - cur_cx)
    mn, mx = _world_bbox(bike_root)
    # Flush ground contact onto shoe cabinet top (`z = 0.032`)
    bike_root.location.z += (0.0322 - mn.z)
    mn, mx = _world_bbox(bike_root)
    print(
        f"[STAGE2-V14] Scaled Cervélo road bike to 1.86x: "
        f"x=[{mn.x:.3f},{mx.x:.3f}] y=[{mn.y:.3f},{mx.y:.3f}] z=[{mn.z:.4f},{mx.z:.4f}] "
        f"(L={(mx.y-mn.y)*100:.1f} cm, H={(mx.z-mn.z)*100:.1f} cm)",
        flush=True,
    )

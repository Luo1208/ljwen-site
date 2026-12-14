"""Stage 2 V12 Architectural & Hero Prop Builders (called in memory by bake_stage2_v8.py).

Implements all 4 user-approved Round 7 (V12) upgrades cleanly without touching
any frozen snapshots (`snapshots/stage2_v9..v11`, `baselines/stage1_v8`, `ljwen-site/`):
  1. Right-Wall Architectural Remodel (Q3-A):
     - Relocates `FloorLamp_R` + Cycles lights (`L_FloorR_Glow`, `L_FloorR_Pool`) into right-rear corner `(2.04, -2.22)`
     - Splits single wide right-wall molding into balanced Dual-Bay classical paneling (Left Art Bay + Right Clock Bay)
     - Replaces low star chart with high-mounted museum warm-varnish Van Gogh *The Starry Night* (1889, PD)
       aligned with bookcase crown (`z = 1.24m`, top `1.61m`) + dedicated compact brushed-brass gallery picture light
     - Sculpts 19th-Century Carved Dark-Walnut Regulator Pendulum Wall Clock (`Hero_WallClock_Root` + dynamic
       `Hero_WallClock_Pendulum`) in Right Bay 1 with turned Victorian columns, baroque stepped pediment,
       sculpted spread-wing crown crest, clear glass door, live enamel dial face, and swinging spun-brass pendulum!
  2. Left-Wall "Day-Subtle / Night-Magical" Stranger Things Alphabet Fairy-Light Wall (Q1-A):
     - Classical charcoal handwritten A-Z plane (`AlphaWall_LettersPlane`) floating 2.4mm off left wall above gallery light
     - 3 naturally draped dark-copper fairy-light catenary wires + vertical drop-loops + lead wire (`AlphaWall_Wires`)
     - 26 tiny aged-brass C7 screw sockets & wall pins (`AlphaWall_Sockets`) registered 1:1 with `alphabet_layout_v12.json`
     - Returns exact 26 Three.js bulb world coords + UVs + vintage jewel colors for manifest & GPU halo shader!
  3. Upper-Right Window Pane Classical Astronomical Brushed-Brass Wind Chime (Q2-A):
     - Fixed lintel mount eye (`Chime_LintelEye`) + dynamic compound-pendulum rig (`Hero_WindChime_Root` + `Chime_ClapperPivot`)
     - Brushed-brass double crown hoop, 4 stepped solid-brass resonant tubes, matte dark-walnut striker bead,
       and Prussian-navy & gold-foil astrolabe wind catcher sail (`chime_catcher_v12.png`).
"""
import json
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def _make_uv_quad(scene, name, verts_world, uvs, mat, parent=None):
    """Create a guaranteed-normal, zero-mirror single quad mesh from exact 4 world-space corners (CCW)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bverts = [bm.verts.new(Vector(v)) for v in verts_world]
    face = bm.faces.new(bverts)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for loop, uv in zip(face.loops, uvs):
        loop[uv_layer].uv = uv
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if parent is not None:
        bpy.context.view_layer.update()
        mw = obj.matrix_world.copy()
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
        obj.matrix_world = mw
    return obj


def _make_uv_disc_neg_x(scene, name, center_world, radius, segs, mat, parent=None):
    """Create a 44-gon circular disc facing strictly -X (right wall -> room) with exact planar [0,1] UVs."""
    cx, cy, cz = center_world
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vc = bm.verts.new((cx, cy, cz))
    rim = []
    for s in range(segs):
        ang = 2.0 * math.pi * s / segs
        dy = -radius * math.cos(ang)  # ang=0 -> -Y (3 o'clock / right / u=1)
        dz = radius * math.sin(ang)   # ang=pi/2 -> +Z (12 o'clock / top / v=1)
        rim.append(bm.verts.new((cx, cy + dy, cz + dz)))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for s in range(segs):
        sn = (s + 1) % segs
        f = bm.faces.new((vc, rim[s], rim[sn]))
        for loop in f.loops:
            co = loop.vert.co
            u = 0.5 - (co.y - cy) / (2.0 * radius)
            v = 0.5 + (co.z - cz) / (2.0 * radius)
            loop[uv_layer].uv = (u, v)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()

    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if parent is not None:
        bpy.context.view_layer.update()
        mw = obj.matrix_world.copy()
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
        obj.matrix_world = mw
    return obj


def _make_lathe_mesh(scene, name, profile_rz, segs, loc, mat, rot=(0.0, 0.0, 0.0), parent=None):
    """Build a smooth lathe-turned solid (columns, finials, pendulum bob) from [(r, z), ...] profile."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            ring.append(bm.verts.new((r * math.cos(ang), r * math.sin(ang), z)))
        rings.append(ring)
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    # Cap bottom & top if radius > 0.0005
    if profile_rz[0][0] > 0.0005:
        bm.faces.new(list(reversed(rings[0])))
    if profile_rz[-1][0] > 0.0005:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()

    for poly in me.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def _make_wire_tube_mesh(scene, name, polylines, radius, segs, mat, parent=None):
    """Build one clean merged polygonal tube mesh from a list of 3D polylines (zero curve-modifier surprises)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()

    for pts in polylines:
        if len(pts) < 2:
            continue
        vecs = [Vector(p) for p in pts]
        rings = []
        prev_u = None
        for i, p in enumerate(vecs):
            if i == 0:
                t = (vecs[1] - vecs[0]).normalized()
            elif i == len(vecs) - 1:
                t = (vecs[-1] - vecs[-2]).normalized()
            else:
                t = (vecs[i + 1] - vecs[i - 1]).normalized()
            if t.length < 1e-6:
                t = Vector((0, 1, 0))
            if prev_u is None:
                ref = Vector((1, 0, 0)) if abs(t.x) < 0.85 else Vector((0, 0, 1))
                u = t.cross(ref).normalized()
            else:
                u = (prev_u - t * prev_u.dot(t))
                if u.length < 1e-5:
                    ref = Vector((1, 0, 0)) if abs(t.x) < 0.85 else Vector((0, 0, 1))
                    u = t.cross(ref).normalized()
                else:
                    u.normalize()
            v = t.cross(u).normalized()
            prev_u = u
            ring = []
            for s in range(segs):
                ang = 2.0 * math.pi * s / segs
                offset = (u * math.cos(ang) + v * math.sin(ang)) * radius
                ring.append(bm.verts.new(p + offset))
            rings.append(ring)
        for ri in range(len(rings) - 1):
            r0, r1 = rings[ri], rings[ri + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    if parent is not None:
        bpy.context.view_layer.update()
        mw = obj.matrix_world.copy()
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
        obj.matrix_world = mw
    return obj


def _make_img_pbr_mat(name, albedo_path: Path, normal_path: Path | None = None, roughness=0.60, metallic=0.0, coat=0.0, coat_rough=0.32, normal_strength=0.45, alpha_blend=False):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs and coat > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if albedo_path and albedo_path.exists():
        ta = nt.nodes.new("ShaderNodeTexImage")
        ta.image = bpy.data.images.load(str(albedo_path), check_existing=False)
        ta.image.colorspace_settings.name = "sRGB"
        nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha_blend and "Alpha" in bsdf.inputs:
            nt.links.new(ta.outputs["Alpha"], bsdf.inputs["Alpha"])
            try:
                mat.blend_method = "BLEND"
            except Exception:
                pass

    if normal_path and normal_path.exists():
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = bpy.data.images.load(str(normal_path), check_existing=False)
        tn.image.colorspace_settings.name = "Non-Color"
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _make_solid_mat(name, base_color, roughness=0.55, metallic=0.0, coat=0.0, coat_rough=0.25):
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


def _remove_obj(name: str):
    o = bpy.data.objects.get(name)
    if o:
        me = o.data if o.type == "MESH" else None
        bpy.data.objects.remove(o, do_unlink=True)
        if me and me.users == 0:
            bpy.data.meshes.remove(me)


def _join_direct_children_by_mat(parent_obj, prefix: str, skip_names=()):
    """Compact direct single-material static child meshes under `parent_obj` by material to save draw calls."""
    bpy.context.view_layer.update()
    by_mat = {}
    for ch in list(parent_obj.children):
        if ch.type != "MESH" or ch.name in skip_names or len(ch.material_slots) != 1 or not ch.material_slots[0].material:
            continue
        by_mat.setdefault(ch.material_slots[0].material.name, []).append(ch)
    for mname, grp in by_mat.items():
        if len(grp) <= 1:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in grp:
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.select_set(True)
        bpy.context.view_layer.objects.active = grp[0]
        bpy.ops.object.join()
        j = bpy.context.view_layer.objects.active
        j.name = f"{prefix}_{mname}"
        mw = j.matrix_world.copy()
        j.parent = parent_obj
        j.matrix_parent_inverse = parent_obj.matrix_world.inverted()
        j.matrix_world = mw


def remodel_right_wall_v12(scene, ns, prop_tex_dir: Path):
    """Q3-A: Relocate FloorLamp_R to corner, split right molding into 2 bays, hang Starry Night high + Antique Wall Clock."""
    HDP = ns["HDP"]
    P2 = ns["P2"]
    WARM_LIGHTS = ns["WARM_LIGHTS"]
    add_light = ns["add_light"]
    FLOOR_Z = float(ns["FLOOR_Z"])
    WALL_R_X = float(ns["WALL_R_X"])

    MAT_PLASTER = bpy.data.materials.get("Mat_WarmOchrePlaster") or ns["MAT_PLASTER"]
    MAT_WALNUT = bpy.data.materials.get("Mat_WarmWalnutFurniture") or ns["MAT_DARK_WOOD"]
    MAT_BRASS = bpy.data.materials.get("Mat_AgedBrass") or ns["MAT_BRASS"]
    MAT_GLASS = bpy.data.materials.get("Mat_UltraClearDisplayGlass")

    # 1) Relocate FloorLamp_R & its 2 Cycles lights from (1.88, -1.68) -> right-rear corner (2.04, -2.22)!
    dx_fl, dy_fl = 2.04 - 1.88, -2.22 - (-1.68)  # (+0.16, -0.54)
    for part in ("FloorLamp_R_Base", "FloorLamp_R_Pole", "FloorLamp_R_Shade", "FloorLamp_R_RimBot", "FloorLamp_R_RimTop"):
        o = bpy.data.objects.get(part)
        if o:
            o.location.x += dx_fl
            o.location.y += dy_fl
    for lname in ("L_FloorR_Glow", "L_FloorR_Pool"):
        lo = bpy.data.objects.get(lname)
        if lo:
            lo.location.x += dx_fl
            lo.location.y += dy_fl
            if lname == "L_FloorR_Pool":
                lo.rotation_euler = Euler((math.radians(-16), math.radians(24), math.radians(16)), "XYZ")
    print(f"[STAGE2-V12] Relocated FloorLamp_R + lights to deep corner (2.04, -2.22) -> ZERO painting/clock occlusion!", flush=True)

    # 2) Split single wide Right Wall molding box (`Mold_R_Up_0`, `Mold_R_Lo_0`) into balanced Dual-Bay classical paneling!
    for pref in ("Mold_R_Up_0", "Mold_R_Lo_0"):
        for suf in ("T", "B", "L", "R"):
            _remove_obj(f"{pref}_{suf}")

    mold_root = bpy.data.objects.get("Arch_WallMolding_Root")
    dado_z = FLOOR_Z + 0.88  # +0.12m

    def add_right_rect_frame(prefix, y0, y1, z0, z1, bar=0.022, depth=0.011):
        xc = WALL_R_X - depth * 0.5
        ym = (y0 + y1) * 0.5
        zm = (z0 + z1) * 0.5
        wy = abs(y1 - y0)
        wz = abs(z1 - z0)
        HDP._add_box(scene, f"{prefix}_T", (depth, wy, bar), (xc, ym, z1 - bar * 0.5), MAT_PLASTER, bevel=0.0025, parent=mold_root)
        HDP._add_box(scene, f"{prefix}_B", (depth, wy, bar), (xc, ym, z0 + bar * 0.5), MAT_PLASTER, bevel=0.0025, parent=mold_root)
        HDP._add_box(scene, f"{prefix}_L", (depth, bar, wz - bar * 2), (xc, y0 + bar * 0.5, zm), MAT_PLASTER, bevel=0.0025, parent=mold_root)
        HDP._add_box(scene, f"{prefix}_R", (depth, bar, wz - bar * 2), (xc, y1 - bar * 0.5, zm), MAT_PLASTER, bevel=0.0025, parent=mold_root)

    # Bay 0 (Left Large Art Bay above sleeping cat & chair): y in [-1.60, -0.58] (w=1.02m, center=-1.09)
    # Bay 1 (Right Slim Clock Bay beside corner floor lamp): y in [-2.14, -1.70] (w=0.44m, center=-1.92)
    for bi, (ya, yb) in enumerate([(-1.60, -0.58), (-2.14, -1.70)]):
        add_right_rect_frame(f"Mold_R_Up_{bi}", ya, yb, dado_z + 0.12, 1.98, bar=0.022, depth=0.011)
        add_right_rect_frame(f"Mold_R_Lo_{bi}", ya, yb, FLOOR_Z + 0.22, dado_z - 0.10, bar=0.020, depth=0.010)
    print("[STAGE2-V12] Split Right Wall classical paneling into Left Art Bay [-1.60..-0.58] + Right Clock Bay [-2.14..-1.70]", flush=True)

    # 3) Replace old low star chart with high-mounted museum Van Gogh's *The Starry Night* (1889, PD) aligned with bookcase crown!
    for old_nm in ("LoungeArt_Frame", "LoungeArt_Gold", "LoungeArt_Canvas"):
        _remove_obj(old_nm)

    art_root = bpy.data.objects.new("Hero_StarryNight_Root", None)
    scene.collection.objects.link(art_root)
    ART_Y = -1.09
    ART_Z = 1.24  # Lifted +46cm! Top edge = 1.24 + 0.37 = 1.61m (aligns gracefully with bookcase crown 1.675m!)
    art_root.location = Vector((WALL_R_X, ART_Y, ART_Z))
    bpy.context.view_layer.update()

    FW, FH, FD = 0.90, 0.74, 0.036  # Outer deep-walnut gallery frame
    BAR = 0.044
    # Stepped carved dark-walnut outer rails
    HDP._add_box(scene, "StarryArt_FrameT", (FD, FW, BAR), (-FD * 0.5, 0.0, FH * 0.5 - BAR * 0.5), MAT_WALNUT, bevel=0.005, parent=art_root)
    HDP._add_box(scene, "StarryArt_FrameB", (FD, FW, BAR), (-FD * 0.5, 0.0, -FH * 0.5 + BAR * 0.5), MAT_WALNUT, bevel=0.005, parent=art_root)
    HDP._add_box(scene, "StarryArt_FrameL", (FD, BAR, FH - BAR * 2 + 0.002), (-FD * 0.5, FW * 0.5 - BAR * 0.5, 0.0), MAT_WALNUT, bevel=0.005, parent=art_root)
    HDP._add_box(scene, "StarryArt_FrameR", (FD, BAR, FH - BAR * 2 + 0.002), (-FD * 0.5, -FW * 0.5 + BAR * 0.5, 0.0), MAT_WALNUT, bevel=0.005, parent=art_root)

    # Recessed warm antique-brass inner fillet + off-white museum linen slip
    IW, IH = FW - BAR * 2, FH - BAR * 2  # 0.812 x 0.652
    HDP._add_box(scene, "StarryArt_GoldLip", (0.024, IW + 0.006, IH + 0.006), (-0.015, 0.0, 0.0), MAT_BRASS, bevel=0.002, parent=art_root)
    mat_linen_slip = _make_solid_mat("Mat_MuseumLinenSlip", (0.78, 0.73, 0.64, 1.0), roughness=0.90)
    HDP._add_box(scene, "StarryArt_LinenSlip", (0.020, IW - 0.014, IH - 0.014), (-0.018, 0.0, 0.0), mat_linen_slip, bevel=0.0015, parent=art_root)

    # Exact explicit quad facing -X so Viewer-Left (+Y) = Cypress Tree (u=0), Viewer-Right (-Y) = Moon (u=1)!
    CW, CH = 0.764, 0.608  # 1.256:1 true MoMA canvas ratio
    mat_starry = _make_img_pbr_mat(
        "Mat_StarryNightOil",
        prop_tex_dir / "starry_night_v12_albedo.png",
        prop_tex_dir / "starry_night_v12_normal.png",
        roughness=0.50,
        metallic=0.0,
        coat=0.18,
        coat_rough=0.34,
        normal_strength=0.52,
    )
    cx_w = WALL_R_X - 0.0295
    y_left = ART_Y + CW * 0.5
    y_right = ART_Y - CW * 0.5
    z_bot = ART_Z - CH * 0.5
    z_top = ART_Z + CH * 0.5
    # CCW looking from inside room (+X looking direction -> face normal strictly -X!):
    # v0=BL(y_left, z_bot), v1=BR(y_right, z_bot), v2=TR(y_right, z_top), v3=TL(y_left, z_top)
    # Check cross product: (v1-v0) = (0, -CW, 0), (v3-v0) = (0, 0, +CH) -> (0,-1,0)x(0,0,1) = (-1, 0, 0)! EXACT!
    _make_uv_quad(
        scene,
        "StarryArt_Canvas",
        [(cx_w, y_left, z_bot), (cx_w, y_right, z_bot), (cx_w, y_right, z_top), (cx_w, y_left, z_top)],
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        mat_starry,
        parent=art_root,
    )

    # Compact brushed-brass museum picture light above *Starry Night* (switches cleanly OFF with main lamps!)
    pl_root = bpy.data.objects.new("Hero_RightPicLight_Root", None)
    scene.collection.objects.link(pl_root)
    PL_Z = ART_Z + FH * 0.5 + 0.068  # 1.678m
    pl_root.location = Vector((WALL_R_X - 0.002, ART_Y, PL_Z))
    bpy.context.view_layer.update()
    HDP._add_box(scene, "RightPicLight_Plate", (0.014, 0.16, 0.040), (-0.007, 0.0, 0.0), MAT_BRASS, bevel=0.003, parent=pl_root)
    for sy_a in (-0.055, 0.055):
        HDP._add_cyl(scene, f"RightPicLight_Arm_{sy_a:.2f}", 0.0045, 0.0045, 0.145, (-0.075, sy_a, 0.008), MAT_BRASS, verts=12, rot=(0.0, math.pi * 0.5, 0.0), parent=pl_root)
    HDP._add_cyl(scene, "RightPicLight_Tube", 0.013, 0.013, 0.44, (-0.152, 0.0, 0.002), MAT_BRASS, verts=22, rot=(math.pi * 0.5, 0.0, 0.0), parent=pl_root)
    # Position gallery wash cleanly below/clear of tube aiming smoothly across the full oil canvas (ZERO harsh shadow band!)
    pl_light = add_light(
        "L_RightStarryPicLight",
        "AREA",
        (WALL_R_X - 0.185, ART_Y, PL_Z - 0.042),
        14.5,
        (1.0, 0.78, 0.48),
        size=0.58,
        size_y=0.08,
        shape="RECTANGLE",
        rot=(math.radians(0), math.radians(-46), math.radians(90)),
    )
    WARM_LIGHTS.append(pl_light)
    _join_direct_children_by_mat(art_root, "StarryArtBatch", skip_names=("StarryArt_Canvas",))
    _join_direct_children_by_mat(pl_root, "RightPicLightBatch")
    for ch in pl_root.children:
        ch.visible_shadow = False
    print(f"[STAGE2-V12] Built high-mounted Van Gogh *The Starry Night* (y={ART_Y}, z={ART_Z}, top={ART_Z+FH*0.5:.2f}m) + shadow-free brass picture light", flush=True)

    # 4) 19th-Century Carved Dark-Walnut Regulator Pendulum Wall Clock in Right Wall Bay 1 (y=-1.92, z=1.20)!
    build_antique_pendulum_wall_clock_v12(scene, ns, WALL_R_X - 0.002, -1.92, 1.20, MAT_WALNUT, MAT_BRASS, MAT_GLASS)


def build_antique_pendulum_wall_clock_v12(scene, ns, wall_x, cy, cz, mat_walnut, mat_brass, mat_glass):
    """Sculpted 19th-century Victorian/German dark-walnut regulator pendulum wall clock (honoring user's Image 5)."""
    HDP = ns["HDP"]
    # Use rich deep mahogany-ebony walnut finish (matching heirloom antique lacquered walnut wood!)
    mat_ebony = _make_solid_mat("Mat_WallClockEbonyWalnut", (0.044, 0.024, 0.014, 1.0), roughness=0.34, metallic=0.04, coat=0.32, coat_rough=0.22)
    mat_interior = _make_solid_mat("Mat_WallClockInterior", (0.018, 0.012, 0.008, 1.0), roughness=0.86)
    mat_dial = _make_solid_mat("Mat_WallClockDialFace", (0.86, 0.82, 0.72, 1.0), roughness=0.44, coat=0.14, coat_rough=0.28)
    mat_crest = _make_solid_mat("Mat_WallClockCrestBronze", (0.056, 0.036, 0.022, 1.0), roughness=0.32, metallic=0.36, coat=0.24)

    root = bpy.data.objects.new("Hero_WallClock_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector((wall_x, cy, cz))
    bpy.context.view_layer.update()

    # Main carved wooden cabinet (local X extends along -X into room; Y width = 0.25m; Z body = -0.25..+0.23)
    CW = 0.244
    CD = 0.112
    # Backboard & dark shadow-box recess
    HDP._add_box(scene, "WallClock_BackPanel", (0.018, CW, 0.49), (-0.009, 0.0, -0.01), mat_ebony, bevel=0.003, parent=root)
    HDP._add_box(scene, "WallClock_RecessBack", (0.006, CW - 0.048, 0.43), (-0.020, 0.0, -0.01), mat_interior, parent=root)
    # Side cheeks + top/bottom shelves of clock box
    for sy_s, sname in ((-1, "R"), (1, "L")):
        HDP._add_box(scene, f"WallClock_Side_{sname}", (CD, 0.022, 0.48), (-CD * 0.5, sy_s * (CW * 0.5 - 0.011), -0.01), mat_ebony, bevel=0.003, parent=root)
    HDP._add_box(scene, "WallClock_TopDeck", (CD + 0.012, CW + 0.016, 0.022), (-CD * 0.5 - 0.004, 0.0, 0.228), mat_ebony, bevel=0.004, parent=root)
    HDP._add_box(scene, "WallClock_BotDeck", (CD + 0.014, CW + 0.020, 0.024), (-CD * 0.5 - 0.005, 0.0, -0.252), mat_ebony, bevel=0.004, parent=root)

    # Front door walnut frame rails surrounding upper dial + lower pendulum viewing window
    FX = -CD + 0.009
    HDP._add_box(scene, "WallClock_DoorTop", (0.018, CW - 0.012, 0.036), (FX, 0.0, 0.205), mat_walnut, bevel=0.003, parent=root)
    HDP._add_box(scene, "WallClock_DoorBot", (0.018, CW - 0.012, 0.034), (FX, 0.0, -0.226), mat_walnut, bevel=0.003, parent=root)
    for sy_s, sname in ((-1, "R"), (1, "L")):
        HDP._add_box(scene, f"WallClock_DoorStile_{sname}", (0.018, 0.028, 0.43), (FX, sy_s * (CW * 0.5 - 0.024), -0.01), mat_walnut, bevel=0.0025, parent=root)

    # Twin lathe-turned Victorian ringed half-columns flanking the front door (echoing Image 5!)
    col_profile = [
        (0.014, 0.000), (0.015, 0.014), (0.011, 0.024), (0.0155, 0.036), (0.011, 0.048),
        (0.0135, 0.068), (0.010, 0.095), (0.0145, 0.115), (0.0105, 0.132),
        (0.013, 0.195), (0.0155, 0.215), (0.013, 0.235),
        (0.0105, 0.298), (0.0145, 0.315), (0.010, 0.335), (0.0135, 0.362),
        (0.011, 0.382), (0.0155, 0.394), (0.011, 0.406), (0.015, 0.416), (0.014, 0.430),
    ]
    for sy_s, sname in ((-1, "R"), (1, "L")):
        _make_lathe_mesh(
            scene,
            f"WallClock_Column_{sname}",
            col_profile,
            18,
            (-CD - 0.003, sy_s * (CW * 0.5 - 0.014), -0.225),
            mat_ebony,
            parent=root,
        )

    # Stepped Baroque Crown Pediment + Twin Turned Corner Finials + Sculpted Spread-Wing Eagle Crest (Image 5!)
    HDP._add_box(scene, "WallClock_Cornice1", (CD + 0.034, CW + 0.056, 0.024), (-CD * 0.5 - 0.012, 0.0, 0.250), mat_ebony, bevel=0.005, parent=root)
    HDP._add_box(scene, "WallClock_Cornice2", (CD + 0.018, CW + 0.030, 0.018), (-CD * 0.5 - 0.006, 0.0, 0.268), mat_ebony, bevel=0.004, parent=root)
    HDP._add_box(scene, "WallClock_Pediment1", (CD * 0.68, 0.155, 0.034), (-CD * 0.46, 0.0, 0.292), mat_ebony, bevel=0.004, parent=root)
    HDP._add_box(scene, "WallClock_Pediment2", (CD * 0.56, 0.112, 0.028), (-CD * 0.46, 0.0, 0.320), mat_ebony, bevel=0.0035, parent=root)
    HDP._add_box(scene, "WallClock_PedimentCap", (CD * 0.46, 0.078, 0.016), (-CD * 0.46, 0.0, 0.340), mat_ebony, bevel=0.003, parent=root)

    finial_prof = [
        (0.014, 0.000), (0.014, 0.008), (0.007, 0.016), (0.0125, 0.030),
        (0.006, 0.044), (0.010, 0.056), (0.004, 0.068), (0.001, 0.076),
    ]
    for sy_s, sname in ((-1, "R"), (1, "L")):
        _make_lathe_mesh(
            scene,
            f"WallClock_TopFinial_{sname}",
            finial_prof,
            16,
            (-CD * 0.56, sy_s * (CW * 0.5 - 0.012), 0.275),
            mat_ebony,
            parent=root,
        )
        # Matching lower micro-drops under bottom cornice
        _make_lathe_mesh(
            scene,
            f"WallClock_BotDrop_{sname}",
            [(r * 0.72, -z * 0.62) for r, z in finial_prof],
            14,
            (-CD * 0.56, sy_s * (CW * 0.5 - 0.014), -0.264),
            mat_ebony,
            parent=root,
        )

    # Sculpted Classical Spread-Wing Eagle Crest perched cleanly atop PedimentCap (`z_local = 0.348..0.415`)
    _make_lathe_mesh(
        scene, "WallClock_CrestOrb",
        [(0.022, 0.0), (0.020, 0.009), (0.012, 0.018), (0.008, 0.024)],
        16, (-CD * 0.46, 0.0, 0.348), mat_crest, parent=root,
    )
    HDP._add_cyl(scene, "WallClock_CrestBody", 0.011, 0.009, 0.036, (-CD * 0.46, 0.0, 0.382), mat_crest, verts=14, parent=root)
    HDP._add_cyl(scene, "WallClock_CrestHead", 0.0075, 0.0055, 0.016, (-CD * 0.465, 0.0, 0.405), mat_crest, verts=12, parent=root)
    for sy_w, wname in ((-1, "R"), (1, "L")):
        HDP._add_box(scene, f"WallClock_CrestWingA_{wname}", (0.012, 0.036, 0.024), (-CD * 0.46, sy_w * 0.024, 0.388), mat_crest, bevel=0.003, rot=(sy_w * 0.42, 0.0, 0.0), parent=root)
        HDP._add_box(scene, f"WallClock_CrestWingB_{wname}", (0.009, 0.030, 0.016), (-CD * 0.46, sy_w * 0.044, 0.376), mat_crest, bevel=0.0025, rot=(sy_w * 0.78, 0.0, 0.0), parent=root)

    # Carved Stepped Lower Apron & Center Turned Pendant Finial (`z_local = -0.26..-0.385`)
    HDP._add_box(scene, "WallClock_Apron1", (CD * 0.82, CW * 0.82, 0.028), (-CD * 0.46, 0.0, -0.276), mat_ebony, bevel=0.004, parent=root)
    HDP._add_box(scene, "WallClock_Apron2", (CD * 0.64, CW * 0.56, 0.026), (-CD * 0.46, 0.0, -0.302), mat_ebony, bevel=0.004, parent=root)
    pendant_prof = [
        (0.018, 0.000), (0.014, -0.014), (0.019, -0.028), (0.010, -0.044), (0.013, -0.056), (0.005, -0.070), (0.001, -0.080),
    ]
    _make_lathe_mesh(scene, "WallClock_CenterPendant", pendant_prof, 16, (-CD * 0.46, 0.0, -0.312), mat_ebony, parent=root)

    # Dial Backing Plate + Spun-Brass Bezel Ring + Live Porcelain Dial Face (`z_local = +0.088` -> world `z = 1.288m`)
    DIAL_Z = 0.086
    DIAL_R = 0.076
    DIAL_X = -0.076
    HDP._add_cyl(scene, "WallClock_DialBezel", DIAL_R + 0.0085, DIAL_R + 0.0055, 0.014, (DIAL_X - 0.004, 0.0, DIAL_Z), mat_brass, verts=44, rot=(0.0, math.pi * 0.5, 0.0), parent=root)
    HDP._add_cyl(scene, "WallClock_DialBack", DIAL_R + 0.001, DIAL_R + 0.001, 0.006, (DIAL_X + 0.002, 0.0, DIAL_Z), mat_dial, verts=44, rot=(0.0, math.pi * 0.5, 0.0), parent=root)

    # Exact circular 44-gon dial face mesh facing -X (`WallClock_DialFace` -> driven by Three.js live local-time CanvasTexture!)
    dw_x = wall_x + DIAL_X - 0.0115
    _make_uv_disc_neg_x(
        scene,
        "WallClock_DialFace",
        (dw_x, cy, cz + DIAL_Z),
        DIAL_R,
        44,
        mat_dial,
        parent=root,
    )

    # Crystal-clear protective glass door pane across front window (visible_shadow=False so dial bakes brightly!)
    if mat_glass:
        dg = HDP._add_box(scene, "WallClock_DoorGlass", (0.0025, CW - 0.056, 0.40), (-CD + 0.007, 0.0, -0.01), mat_glass, parent=root)
        dg.visible_shadow = False

    # DYNAMIC REAL 3D SWINGING SOLID-BRASS PENDULUM (`Hero_WallClock_Pendulum`, exported in stage2_dynamic_raw.glb!)
    # Suspended from pivot right behind dial center -> bob hangs cleanly at z_local = -0.225 (world z ≈ 1.03m) inside lower viewing glass!
    pend_root = bpy.data.objects.new("Hero_WallClock_Pendulum", None)
    scene.collection.objects.link(pend_root)
    pend_root.location = Vector((wall_x - 0.054, cy, cz + 0.068))  # Suspension fulcrum!

    ROD_LEN = 0.222
    HDP._add_cyl(scene, "WallClock_PendRod", 0.0024, 0.0024, ROD_LEN, (0.0, 0.0, -ROD_LEN * 0.5), mat_brass, verts=12, parent=pend_root)
    # Lenticular gleaming spun-brass pendulum bob (oriented broad face toward -X into the room!)
    bob_prof = [
        (0.001, -0.010), (0.016, -0.009), (0.030, -0.006), (0.0365, -0.002),
        (0.0365,  0.002), (0.030,  0.006), (0.016,  0.009), (0.001,  0.010),
    ]
    _make_lathe_mesh(
        scene,
        "WallClock_PendBob",
        bob_prof,
        32,
        (-0.002, 0.0, -ROD_LEN),
        mat_brass,
        rot=(0.0, math.pi * 0.5, 0.0),
        parent=pend_root,
    )
    # Tiny brass rating nut beneath bob
    HDP._add_cyl(scene, "WallClock_PendNut", 0.0045, 0.0045, 0.012, (-0.002, 0.0, -ROD_LEN - 0.041), mat_brass, verts=12, parent=pend_root)
    _join_direct_children_by_mat(root, "WallClockBatch", skip_names=("WallClock_DialFace", "WallClock_DoorGlass"))
    _join_direct_children_by_mat(pend_root, "WallClockPendBatch")
    print(f"[STAGE2-V12] Sculpted 19th-Century Carved Dark-Walnut Regulator Pendulum Clock at ({wall_x:.2f}, {cy:.2f}, {cz:.2f}) + dynamic brass pendulum!", flush=True)


def build_alphabet_fairy_wall_v12(scene, ns, prop_tex_dir: Path):
    """Q1-A: Day-subtle / Night-magical Stranger Things charcoal A-Z + draped dark-copper wires + 26 brass sockets."""
    HDP = ns["HDP"]
    WALL_L_X = float(ns["WALL_L_X"])
    MAT_BRASS = bpy.data.materials.get("Mat_AgedBrass") or ns["MAT_BRASS"]

    lay_path = prop_tex_dir / "alphabet_layout_v12.json"
    layout = json.loads(lay_path.read_text(encoding="utf-8"))

    # Centered cleanly in Left Wall Middle Bay (`Mold_L_Up_1`: y in [-1.24, +0.16], z_top=1.98)
    # Well clear above center gallery picture light (`z ≈ 0.96..1.03m`) with ~14cm breathing space!
    Y_CENTER = -0.54
    Z_CENTER = 1.505
    PANEL_W = 1.18   # y in [-1.13, +0.05]
    PANEL_H = 0.74   # z in [1.135, 1.875]
    Y_MIN = Y_CENTER - PANEL_W * 0.5
    Y_MAX = Y_CENTER + PANEL_W * 0.5
    Z_MIN = Z_CENTER - PANEL_H * 0.5
    Z_MAX = Z_CENTER + PANEL_H * 0.5

    root = bpy.data.objects.new("Hero_AlphabetWall_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector((WALL_L_X, Y_CENTER, Z_CENTER))
    bpy.context.view_layer.update()

    # 1) Classical Charcoal Handwritten A-Z Transparent Decal Quad (`x = WALL_L_X + 0.0026`, facing +X!)
    mat_letters = _make_img_pbr_mat(
        "Mat_AlphabetCharcoalLetters",
        prop_tex_dir / "alphabet_wall_v12.png",
        roughness=0.92,
        metallic=0.0,
        alpha_blend=True,
    )
    lx = WALL_L_X + 0.0026
    # CCW looking from inside room toward -X (face normal strictly +X!):
    # Viewer-Left = Y_MIN, Viewer-Right = Y_MAX, Up = Z_MAX!
    # Check cross product: (v1-v0)=(0,+W,0), (v3-v0)=(0,0,+H) -> (0,1,0)x(0,0,1) = (+1, 0, 0)! EXACT!
    lp_obj = _make_uv_quad(
        scene,
        "AlphaWall_LettersPlane",
        [(lx, Y_MIN, Z_MIN), (lx, Y_MAX, Z_MIN), (lx, Y_MAX, Z_MAX), (lx, Y_MIN, Z_MAX)],
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        mat_letters,
        parent=root,
    )
    lp_obj.visible_shadow = False

    # 2) Compute exact 3D world coordinates for all 26 bulbs & construct silky-smooth catenary dark-copper wires!
    mat_wire = _make_solid_mat("Mat_FairyDarkCopperWire", (0.068, 0.050, 0.038, 1.0), roughness=0.46, metallic=0.48)
    mat_socket = _make_solid_mat("Mat_FairyBrassSocket", (0.22, 0.17, 0.10, 1.0), roughness=0.38, metallic=0.80)

    wire_x = WALL_L_X + 0.0115
    polylines = []
    manifest_bulbs = []

    def uv_to_world(u, v, x_val):
        return (x_val, Y_MIN + u * PANEL_W, Z_MAX - v * PANEL_H)

    def _catenary_arc(p0: Vector, p1: Vector, sag_z: float, bulge_x: float = 0.0022, steps: int = 6):
        out = []
        for si in range(1, steps + 1):
            t = si / steps
            p = p0.lerp(p1, t)
            s = math.sin(t * math.pi)
            p.z -= sag_z * s
            p.x += bulge_x * s
            out.append(tuple(p))
        return out

    def _bezier_quad(p0: Vector, pc: Vector, p1: Vector, steps: int = 14):
        out = []
        for si in range(steps + 1):
            t = si / steps
            omt = 1.0 - t
            p = p0 * (omt * omt) + pc * (2.0 * omt * t) + p1 * (t * t)
            out.append(tuple(p))
        return out

    # Build 3 main horizontal draped strands with smooth 6-step micro-catenary sag between every pair of bulbs!
    row_world_ends = []
    for r_idx, row_uvs in enumerate(layout["rows"]):
        u0, v0 = row_uvs[0]
        p_start = Vector(uv_to_world(max(0.015, u0 - 0.048), max(0.025, v0 - 0.012), WALL_L_X + 0.006))
        pts = [tuple(p_start)]
        p_prev = p_start
        for pi, (u, v) in enumerate(row_uvs):
            p_cur = Vector(uv_to_world(u, v, wire_x))
            sag = 0.0065 if pi == 0 else 0.0095
            pts.extend(_catenary_arc(p_prev, p_cur, sag_z=sag, bulge_x=0.0020, steps=6))
            p_prev = p_cur
        u_last, v_last = row_uvs[-1]
        p_end = Vector(uv_to_world(min(0.985, u_last + 0.046), max(0.025, v_last - 0.010), WALL_L_X + 0.006))
        pts.extend(_catenary_arc(p_prev, p_end, sag_z=0.0060, bulge_x=0.0018, steps=5))
        polylines.append(pts)
        row_world_ends.append((p_start, p_end))

    # Silky curved S-drape loops linking Row 0->Row 1 (right) & Row 1->Row 2 (left) + clean lead tucking behind picture ledge!
    p0_r = row_world_ends[0][1]
    p1_r = row_world_ends[1][1]
    c_r = Vector((WALL_L_X + 0.010, max(p0_r.y, p1_r.y) + 0.026, (p0_r.z + p1_r.z) * 0.5 - 0.018))
    polylines.append(_bezier_quad(p0_r, c_r, p1_r, steps=16))

    p1_l = row_world_ends[1][0]
    p2_l = row_world_ends[2][0]
    c_l = Vector((WALL_L_X + 0.010, min(p1_l.y, p2_l.y) - 0.026, (p1_l.z + p2_l.z) * 0.5 - 0.018))
    polylines.append(_bezier_quad(p1_l, c_l, p2_l, steps=16))

    # Graceful lead cord hugging cleanly inside the vertical inner crease of left molding stile (`y = -1.216`) down behind picture ledge!
    lead_top = p2_l
    lead_elbow = Vector((WALL_L_X + 0.0045, Y_MIN - 0.072, p2_l.z - 0.045))
    lead_mid = Vector((WALL_L_X + 0.0040, -1.216, 0.86))
    lead_bot = Vector((WALL_L_X + 0.0040, -1.216, 0.28))
    polylines.append(_bezier_quad(lead_top, lead_elbow, lead_mid, steps=14) + [tuple(lead_bot)])

    _make_wire_tube_mesh(scene, "AlphaWall_Wires", polylines, radius=0.00115, segs=7, mat=mat_wire, parent=root)

    # 3) Build 26 tiny aged-brass C7 sockets merged into ONE mesh (`AlphaWall_Sockets`) + export manifest coords!
    sock_objs = []
    for item in layout["letters"]:
        ub, vb = item["bulb_uv"]
        ul, vl = item["letter_uv"]
        bx, by, bz = uv_to_world(ub, vb, wire_x)
        # Tiny cylindrical brass C7 screw base hanging gently down-forward off the wire
        so = HDP._add_cyl(
            scene,
            f"AlphaSock_{item['index']:02d}",
            0.0046,
            0.0038,
            0.0095,
            (bx + 0.003, by, bz - 0.005),
            mat_socket,
            verts=10,
            rot=(0.0, 0.16, 0.0),
        )
        sock_objs.append(so)

        # Exact bulb glass center sits 1.4cm below socket center (bl -> three: (X, Z, -Y))
        gx, gy, gz = bx + 0.005, by, bz - 0.0185
        manifest_bulbs.append({
            "index": item["index"],
            "char": item["char"],
            "row": item["row"],
            "pos_three": [round(gx, 4), round(gz, 4), round(-gy, 4)],
            "bulb_uv": [ub, vb],
            "letter_uv": [ul, vl],
            "color_rgb": item["color_rgb"],
        })

    # Add 6 micro brass wall mounting tacks at row ends
    for p_start, p_end in row_world_ends:
        for pp in (p_start, p_end):
            sock_objs.append(
                HDP._add_cyl(scene, "AlphaPin", 0.0032, 0.0032, 0.006, (WALL_L_X + 0.004, pp[1], pp[2]), MAT_BRASS, verts=8, rot=(0.0, math.pi * 0.5, 0.0))
            )

    bpy.ops.object.select_all(action="DESELECT")
    for so in sock_objs:
        so.select_set(True)
    bpy.context.view_layer.objects.active = sock_objs[0]
    bpy.ops.object.join()
    sockets_joined = bpy.context.view_layer.objects.active
    sockets_joined.name = "AlphaWall_Sockets"
    mw = sockets_joined.matrix_world.copy()
    sockets_joined.parent = root
    sockets_joined.matrix_parent_inverse = root.matrix_world.inverted()
    sockets_joined.matrix_world = mw

    print(f"[STAGE2-V12] Built Day-Subtle/Night-Magical Alphabet Fairy-Light Wall (y={Y_CENTER}, z={Z_CENTER}, 26 sockets + draped copper wires)", flush=True)
    return {
        "panel_center_three": [round(WALL_L_X + 0.0034, 4), round(Z_CENTER, 4), round(-Y_CENTER, 4)],
        "panel_width": PANEL_W,
        "panel_height": PANEL_H,
        "bulbs": manifest_bulbs,
    }


def build_astronomical_wind_chime_v12(scene, ns, prop_tex_dir: Path):
    """Q2-A: Upper-right window pane classical astronomical brushed-brass wind chime (Dynamic compound pendulum)."""
    HDP = ns["HDP"]
    WALL_BACK_Y = float(ns["WALL_BACK_Y"])
    WIN_Z1 = float(ns["WIN_Z1"])
    MAT_BRASS = bpy.data.materials.get("Mat_AgedBrass") or ns["MAT_BRASS"]
    MAT_WALNUT = bpy.data.materials.get("Mat_WarmWalnutFurniture") or ns["MAT_DARK_WOOD"]

    mat_cord = _make_solid_mat("Mat_ChimeBrassCord", (0.34, 0.26, 0.14, 1.0), roughness=0.45, metallic=0.65)
    mat_tube_brass = _make_solid_mat("Mat_ChimePolishedBrass", (0.82, 0.65, 0.34, 1.0), roughness=0.22, metallic=0.94)
    mat_catcher = _make_img_pbr_mat(
        "Mat_ChimeAstronomicalCatcher",
        prop_tex_dir / "chime_catcher_v12.png",
        roughness=0.68,
        metallic=0.14,
        coat=0.10,
    )

    # Upper-right window pane: x=+0.18 (28cm clear of center mullion x=-0.10, clear of top-right nav links & right curtain!),
    # y=WALL_BACK_Y - 0.045 = 0.835, top hook z=WIN_Z1 - 0.025 = 1.755!
    HOOK_POS = Vector((0.18, WALL_BACK_Y - 0.045, WIN_Z1 - 0.025))

    # Fixed tiny lintel mount plate & eye in Room Atlas A
    HDP._add_cyl(scene, "Chime_LintelEye", 0.011, 0.011, 0.008, (HOOK_POS.x, HOOK_POS.y, HOOK_POS.z + 0.006), MAT_BRASS, verts=16)

    # Dynamic root pivot right at ceiling hook (`Hero_WindChime_Root` -> exported in stage2_dynamic_raw.glb!)
    root = bpy.data.objects.new("Hero_WindChime_Root", None)
    scene.collection.objects.link(root)
    root.location = HOOK_POS.copy()

    # Main suspension cord down to astronomical crown ring (`local z = -0.455` -> world `z = 1.30m` -> tubes & catcher visible even in default overview!)
    CROWN_Z = -0.455
    HDP._add_cyl(scene, "Chime_MainCord", 0.0012, 0.0012, abs(CROWN_Z), (0.0, 0.0, CROWN_Z * 0.5), mat_cord, verts=8, parent=root)

    # Sculpted brushed-brass top suspension cap & stepped circular crown ring (`r = 0.044m`)
    HDP._add_cyl(scene, "Chime_TopCap", 0.010, 0.005, 0.012, (0.0, 0.0, CROWN_Z + 0.008), mat_tube_brass, verts=20, parent=root)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.044,
        minor_radius=0.0032,
        major_segments=36,
        minor_segments=12,
        location=(0.0, 0.0, CROWN_Z),
    )
    ring_outer = bpy.context.active_object
    ring_outer.name = "Chime_CrownRing"
    ring_outer.data.materials.append(mat_tube_brass)
    for p in ring_outer.data.polygons:
        p.use_smooth = True
    ring_outer.parent = root

    # Inner concentric astrolabe ring + 4 delicate brass spokes
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.024,
        minor_radius=0.0020,
        major_segments=28,
        minor_segments=10,
        location=(0.0, 0.0, CROWN_Z),
    )
    ring_inner = bpy.context.active_object
    ring_inner.name = "Chime_InnerRing"
    ring_inner.data.materials.append(mat_tube_brass)
    for p in ring_inner.data.polygons:
        p.use_smooth = True
    ring_inner.parent = root

    # 4 Stepped Solid Brushed-Brass Resonant Tubes (golden harmonic proportions, hanging from z=1.43 down to z=1.16m!)
    tube_specs = [
        (math.radians(28),  0.178),
        (math.radians(118), 0.212),
        (math.radians(208), 0.246),
        (math.radians(298), 0.278),
    ]
    R_TUBE_RING = 0.037
    for ti, (ang, tlen) in enumerate(tube_specs):
        tx = R_TUBE_RING * math.cos(ang)
        ty = R_TUBE_RING * math.sin(ang)
        # Fine suspension wire from crown ring down 3.6cm to top of brass tube
        HDP._add_cyl(scene, f"Chime_TubeWire_{ti}", 0.0008, 0.0008, 0.038, (tx, ty, CROWN_Z - 0.019), mat_cord, verts=6, parent=root)
        # Spoke connecting top cap to ring at tube angle
        HDP._add_cyl(scene, f"Chime_Spoke_{ti}", 0.0014, 0.0014, 0.044, (tx * 0.55, ty * 0.55, CROWN_Z + 0.002), mat_tube_brass, verts=8, rot=(0.0, math.pi * 0.5, ang), parent=root)
        # Stepped brushed-brass acoustic tube
        top_z = CROWN_Z - 0.036
        HDP._add_cyl(scene, f"Chime_BrassTube_{ti}", 0.0054, 0.0054, tlen, (tx, ty, top_z - tlen * 0.5), mat_tube_brass, verts=18, parent=root)

    # Secondary Compound-Pendulum Child Pivot (`Chime_ClapperPivot`) for Striker + Astrolabe Wind Catcher Sail!
    clap_piv = bpy.data.objects.new("Chime_ClapperPivot", None)
    scene.collection.objects.link(clap_piv)
    clap_piv.parent = root
    clap_piv.location = Vector((0.0, 0.0, CROWN_Z))

    # Central cord down to walnut striker disc & wind catcher (`local z = -0.37` -> world `z = 1.10m`)
    HDP._add_cyl(scene, "Chime_ClapperCord", 0.0010, 0.0010, 0.325, (0.0, 0.0, -0.1625), mat_cord, verts=6, parent=clap_piv)
    # Matte dark-walnut lenticular striker disc positioned right inside the 4 brass tubes (`z_local = -0.175` -> world `1.295m`)
    striker_prof = [
        (0.001, -0.006), (0.014, -0.0055), (0.0185, -0.002), (0.0185, 0.002), (0.014, 0.0055), (0.001, 0.006),
    ]
    _make_lathe_mesh(scene, "Chime_WalnutStriker", striker_prof, 24, (0.0, 0.0, -0.178), MAT_WALNUT, parent=clap_piv)

    # Tiny brass top clasp & classical Prussian-gold astrolabe wind catcher sail (`0.050m x 0.084m`, world `z = 1.07..1.155m`)
    SAIL_Z = -0.358
    SAIL_W = 0.050
    SAIL_H = 0.084
    HDP._add_box(scene, "Chime_SailClasp", (0.016, 0.005, 0.007), (0.0, 0.0, SAIL_Z + SAIL_H * 0.5 + 0.002), mat_tube_brass, bevel=0.001, parent=clap_piv)
    # Thin brass edge core
    HDP._add_box(scene, "Chime_SailCore", (SAIL_W, 0.0018, SAIL_H), (0.0, 0.0, SAIL_Z), mat_tube_brass, bevel=0.0005, parent=clap_piv)

    # Double-sided crisp UV quads on front (-Y facing viewer!) and back (+Y facing window)
    sw, sh = SAIL_W * 0.49, SAIL_H * 0.49
    # In local space of clap_piv (aligned with world axes): viewer looks toward +Y, so front face normal is -Y!
    # Check cross product for -Y normal: v0=(-sw,-d,-sh), v1=(+sw,-d,-sh), v2=(+sw,-d,+sh), v3=(-sw,-d,+sh)
    # (v1-v0)=(+2sw,0,0), (v3-v0)=(0,0,+2sh) -> (+1,0,0)x(0,0,+1) = (0,-1,0)! EXACT!
    sail_front = _make_uv_quad(
        scene,
        "Chime_SailFront",
        [(-sw, -0.0013, SAIL_Z - sh), (sw, -0.0013, SAIL_Z - sh), (sw, -0.0013, SAIL_Z + sh), (-sw, -0.0013, SAIL_Z + sh)],
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        mat_catcher,
    )
    sail_front.parent = clap_piv
    sail_back = _make_uv_quad(
        scene,
        "Chime_SailBack",
        [(sw, 0.0013, SAIL_Z - sh), (-sw, 0.0013, SAIL_Z - sh), (-sw, 0.0013, SAIL_Z + sh), (sw, 0.0013, SAIL_Z + sh)],
        [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)],
        mat_catcher,
    )
    sail_back.parent = clap_piv
    _join_direct_children_by_mat(root, "ChimeOuterBatch")
    _join_direct_children_by_mat(clap_piv, "ChimeInnerBatch")

    print(f"[STAGE2-V12] Built Astronomical Brushed-Brass Wind Chime at upper-right window pane ({HOOK_POS.x:.2f}, {HOOK_POS.y:.2f}, {HOOK_POS.z:.2f})", flush=True)

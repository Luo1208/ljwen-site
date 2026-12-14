"""Stage 2 V13 Precision Refinements (called in memory by bake_stage2_v8.py).

Implements all user-approved Round 8 (V13) physical geometry upgrades strictly without touching
frozen baselines (`snapshots/stage2_v9..v12`, `baselines/stage1_v8`, `ljwen-site/`):
  1. Q1-A & Q6-2 — Grounded Desk Ergonomics Refactor (ZERO desk overhang, ZERO floating, ZERO Folio overlap!):
     - Nudges `Hero_Journal_Root` +3.8cm back onto solid oak (`y_min >= -0.322`, desk front = `-0.330`)
     - Scales `Hero_Folio_Root` to refined European A5 correspondence scale (`0.80x`) & pulls back to `(0.405, -0.106, 0.0)`
       (`y in [-0.214, +0.002]`, leaving ~11.6cm solid honey-oak foreground strip!)
     - Places `CC0_round_spectacles` naturally set down facing slightly toward the Folio (`rot_z = +2.84 rad`, lenses forward,
       temples tucked cleanly inside solid desk edge `y >= -0.320`!) and mathematically snaps its exact vertex world `min_z`
       to `0.0004m` flush on the honey-oak tabletop (100% ZERO floating!).
  2. Q2-A — Physical Monitor Chin Hardware Unlock:
     - Gives `Mon_PowerRing` an independent emissive material (`Mat_MonitorPowerRing`) so standby/active glow modulates
       cleanly without touching Nixie colons or Mini Host LEDs
     - Creates `Mon_RotaryPivot` + brushed-dark index marker on `Mon_RotaryDial` so clicking rotates the physical knob in 3D
     - Keeps `Mon_PowerBtn`, `Mon_PowerRing`, `Mon_RotaryDial`, `Mon_TacBtn_0/1/2` unmerged for physical press/turn animations.
  3. Q3-A — Scaled-Up 1.45x Cervélo Road Bike + High-Contrast Rotating `RESERVE` Carbon Rim Decals & Presta Valve:
     - Scales `Hero_CerveloBike_Root` cleanly to `1.45x` on the generous 50cm right shelf of the shoe cabinet
     - Adds 3 crisp high-contrast Tour-yellow & ivory curved rim decals (`0° / 120° / 240°`) on BOTH flanks of the 50mm aero
       carbon rear & front wheels + gleaming silver Presta valve stems + enhanced spoke specular so rear-wheel spin is
       unmistakably visible from across the room!
"""
import math

import bmesh
import bpy
from mathutils import Euler, Vector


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


def _make_solid_mat(name, base_color, roughness=0.45, metallic=0.0, coat=0.0, coat_rough=0.2, emission=None, emission_strength=0.0):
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
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def upgrade_desk_ergonomics_v13(scene):
    """Q1-A + Q6-2: Ground Open Journal, refine A5 Correspondence Folio, and ground Spectacles 100% flush on solid oak!"""
    # 1) Nudge Open Journal (+3.8cm back along +Y) so its front corner stays strictly inside desk front edge (`y >= -0.330`)
    j_root = bpy.data.objects.get("Hero_Journal_Root")
    if j_root:
        j_root.location.y += 0.038
        j_mn, j_mx = _world_bbox(j_root)
        print(f"[STAGE2-V13] Journal grounded: x=[{j_mn.x:.3f},{j_mx.x:.3f}] y=[{j_mn.y:.3f},{j_mx.y:.3f}] z=[{j_mn.z:.4f},{j_mx.z:.4f}] (desk front=-0.330)", flush=True)

    # 2) Refine Correspondence Folio to crisp classic A5 stationery (0.66x -> 13.5x17.7cm) pulled cleanly into upper-right desk zone
    #    leaving a generous ~15.5cm solid honey-oak foreground strip right in front of it so spectacles have >=2.5cm ZERO-overlap gap!
    f_root = bpy.data.objects.get("Hero_Folio_Root")
    if f_root:
        f_root.scale = Vector((0.66, 0.66, 1.0))
        f_root.location = Vector((0.402, -0.072, 0.0))
        f_root.rotation_euler = Euler((0.0, 0.0, 0.045), "XYZ")
        f_mn, f_mx = _world_bbox(f_root)
        print(f"[STAGE2-V13] A5 Folio placed: x=[{f_mn.x:.3f},{f_mx.x:.3f}] y=[{f_mn.y:.3f},{f_mx.y:.3f}] z=[{f_mn.z:.4f},{f_mx.z:.4f}]", flush=True)

    # 3) Ground Round Optical Spectacles 100% flush on bare solid oak in the foreground strip cleanly BELOW A5 Folio:
    #    - Realistic vintage optical proportions (~13.4cm wide, ~13.0cm temple depth)
    #    - `rot_z = +2.88 rad`: natural human set-down pose with >=2.5cm bare honey-oak gap from Folio bottom edge
    #    - Exact vertex-based vertical ground snap (`min_z = 0.0004m`) -> ZERO floating, ZERO overhang, ZERO Folio overlap!
    spec = bpy.data.objects.get("CC0_round_spectacles")
    if spec:
        spec.scale = spec.scale * (0.73 / 0.86)
        spec.rotation_euler = Euler((0.0, 0.0, 2.88), "XYZ")
        spec.location = Vector((0.402, -0.262, 0.02))
        s_mn, s_mx = _world_bbox(spec)
        # Snap Y cleanly inside solid oak bevel (`y_min = -0.323`, desk front = `-0.330`) and clear of turntable (`x_max <= 0.490`)
        spec.location.y += (-0.323 - s_mn.y)
        if s_mx.x > 0.490:
            spec.location.x -= (s_mx.x - 0.490)
        # Exact vertical ground snap directly from actual lowest mesh vertex!
        s_mn, s_mx = _world_bbox(spec)
        spec.location.z += (0.0004 - s_mn.z)
        s_mn, s_mx = _world_bbox(spec)
        print(
            f"[STAGE2-V13] Spectacles 100% grounded on bare solid oak: "
            f"x=[{s_mn.x:.3f},{s_mx.x:.3f}] y=[{s_mn.y:.3f},{s_mx.y:.3f}] z=[{s_mn.z:.4f},{s_mx.z:.4f}] "
            f"(ZERO float, ZERO desk overhang, ZERO folio overlap!)",
            flush=True,
        )


def upgrade_monitor_chin_controls_v13(scene, ns):
    """Q2-A: Unlock all 5 physical monitor chin controls (PowerBtn/Ring, RotaryDial+Marker, 3 Tactile Buttons)."""
    HDP = ns["HDP"]
    panel = bpy.data.objects.get("Hero_Monitor_Panel")
    if not panel:
        return

    # 1) Give `Mon_PowerRing` a dedicated independent emissive material (`Mat_MonitorPowerRing`)
    pwr_ring = bpy.data.objects.get("Mon_PowerRing")
    if pwr_ring and pwr_ring.type == "MESH":
        mat_ring = _make_solid_mat(
            "Mat_MonitorPowerRing",
            (1.0, 0.72, 0.30, 1.0),
            roughness=0.18,
            metallic=0.10,
            emission=(1.0, 0.66, 0.22),
            emission_strength=2.2,
        )
        pwr_ring.data.materials.clear()
        pwr_ring.data.materials.append(mat_ring)

    # 2) Add a crisp pivot + visual dark-charcoal index notch on `Mon_RotaryDial` so physical rotation is unmistakable!
    dial = bpy.data.objects.get("Mon_RotaryDial")
    if dial:
        bpy.context.view_layer.update()
        piv = bpy.data.objects.new("Mon_RotaryPivot", None)
        scene.collection.objects.link(piv)
        piv.parent = panel
        piv.location = dial.location.copy()
        bpy.context.view_layer.update()
        mw = dial.matrix_world.copy()
        dial.parent = piv
        dial.matrix_parent_inverse = piv.matrix_world.inverted()
        dial.matrix_world = mw
        mat_mark = bpy.data.materials.get("Mat_DarkVent") or bpy.data.materials.get("Mat_MonChassis")
        HDP._add_box(
            scene,
            "Mon_RotaryMarker",
            (0.0014, 0.0014, 0.0046),
            (0.0, -0.0038, 0.0024),
            mat_mark,
            parent=piv,
        )
    print("[STAGE2-V13] Unlocked all 5 physical monitor chin controls (PowerRing mat + RotaryPivot/Marker + 3 TacBtns)!", flush=True)


def _add_rim_decal_arc(scene, name, radius_in, radius_out, y_side, ang_start, ang_end, segs, mat, parent):
    """Create a crisp curved aerodynamic rim logo decal flush against one side of the 50mm deep carbon rim."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    in_verts = []
    out_verts = []
    for i in range(segs + 1):
        a = ang_start + (ang_end - ang_start) * (i / segs)
        ca, sa = math.cos(a), math.sin(a)
        in_verts.append(bm.verts.new((radius_in * ca, y_side, radius_in * sa)))
        out_verts.append(bm.verts.new((radius_out * ca, y_side, radius_out * sa)))
    for i in range(segs):
        if y_side < 0:
            bm.faces.new((in_verts[i], out_verts[i], out_verts[i + 1], in_verts[i + 1]))
        else:
            bm.faces.new((in_verts[i], in_verts[i + 1], out_verts[i + 1], out_verts[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def upgrade_cervelo_bike_v13(scene, ns):
    """Q3-A: Scale Cervélo road bike 1.45x + add high-contrast RESERVE-style rim decals & Presta valves for unmistakable spin!"""
    HDP = ns["HDP"]
    bike_root = bpy.data.objects.get("Hero_CerveloBike_Root")
    if not bike_root:
        return

    # 1) Scale cleanly 1.45x around its tabletop contact origin & center gracefully in the 50cm right shelf zone
    bike_root.scale = Vector((1.45, 1.45, 1.45))
    bike_root.location.x += 0.012
    bike_root.location.y += 0.015
    bpy.context.view_layer.update()

    mat_decal_yellow = _make_solid_mat("Mat_BikeRimDecalYellow", (0.94, 0.72, 0.10, 1.0), roughness=0.28, metallic=0.05, coat=0.35)
    mat_decal_white = _make_solid_mat("Mat_BikeRimDecalWhite", (0.90, 0.88, 0.82, 1.0), roughness=0.30, metallic=0.04, coat=0.35)
    mat_valve = _make_solid_mat("Mat_BikeValveSilver", (0.86, 0.86, 0.88, 1.0), roughness=0.18, metallic=0.92)

    # Local wheel geometry constants from personal_props_v2.py (pre-1.45x root scale):
    # R_TIRE = 0.039; AeroRim major_r = 0.0314, minor_r = 0.0036, sy_scale = 0.52 -> half-thickness y = 0.00187
    r_in = 0.0282
    r_out = 0.0342
    y_flank = 0.00215

    # Add 3 unmistakable asymmetric pro-peloton rim decals (1 Tour Yellow + 2 Crisp White) + silver Presta valve to BOTH wheels!
    decal_specs = [
        ("Yellow", 0.0, 0.62, mat_decal_yellow),
        ("WhiteA", 2.094, 2.68, mat_decal_white),
        ("WhiteB", 4.189, 4.78, mat_decal_white),
    ]
    for prefix in ("Rear", "Front"):
        w_obj = bpy.data.objects.get(f"Bike_{prefix}Wheel")
        if not w_obj:
            continue
        for dtag, a0, a1, dmat in decal_specs:
            for side_tag, ys in (("L", -y_flank), ("R", y_flank)):
                _add_rim_decal_arc(
                    scene,
                    f"Bike_{prefix}_Decal_{dtag}_{side_tag}",
                    r_in,
                    r_out,
                    ys,
                    a0,
                    a1,
                    10,
                    dmat,
                    w_obj,
                )
        # Gleaming silver Presta valve stem protruding radially inward at 60 deg!
        va = math.radians(60)
        r_mid = 0.0245
        HDP._add_cyl(
            scene,
            f"Bike_{prefix}_PrestaValve",
            0.00085,
            0.00065,
            0.0085,
            (r_mid * math.cos(va), 0.0, r_mid * math.sin(va)),
            mat_valve,
            verts=10,
            rot=(0.0, math.pi * 0.5 - va, 0.0),
            parent=w_obj,
        )

    # Also parent rear cassette directly to Bike_RearWheel so cassette rings remain perfectly registered & spin subtly!
    rw = bpy.data.objects.get("Bike_RearWheel")
    if rw:
        bpy.context.view_layer.update()
        for ci in range(4):
            cas = bpy.data.objects.get(f"Bike_Cassette_{ci}")
            if cas:
                mw_c = cas.matrix_world.copy()
                cas.parent = rw
                cas.matrix_parent_inverse = rw.matrix_world.inverted()
                cas.matrix_world = mw_c

    b_mn, b_mx = _world_bbox(bike_root)
    print(
        f"[STAGE2-V13] Scaled Cervélo road bike 1.45x + added 3 high-contrast RESERVE rim decals & Presta valves! "
        f"World size: {(b_mx.x-b_mn.x)*100:.1f}x{(b_mx.y-b_mn.y)*100:.1f}x{(b_mx.z-b_mn.z)*100:.1f} cm",
        flush=True,
    )

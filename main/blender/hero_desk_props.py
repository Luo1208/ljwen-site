"""Studio-grade modular millimeter-accurate Blender `bpy` hero prop builders for 空想阁 · LJWen V2
(Route A Cinema Lookdev Pass 2 — Casual Lived-In Midnight Home Study with real cloth wrinkles,
paper curl, horizontal stacked indie monographs, taped risograph poster, and zero corporate stiffness!).

Coordinate convention (Blender):
- X right, Y back (toward high-rise window), Z up (desktop surface sits at Z = 0.0)
"""
import math
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix


def _add_box(scene, name, size, loc, mat, bevel=0.0, bevel_seg=3, rot=(0.0, 0.0, 0.0), parent=None, uv_rect=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm, geom=list(bm.edges), offset=bevel, segments=bevel_seg,
            profile=0.5, affect="EDGES", clamp_overlap=True,
        )
    uv_l = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if uv_rect is not None:
                u0, v0, u1, v1 = uv_rect
                if az >= ax and az >= ay:
                    u, v = co.x / max(size[0], 1e-4) + 0.5, co.y / max(size[1], 1e-4) + 0.5
                elif ax >= ay:
                    u, v = co.y / max(size[1], 1e-4) + 0.5, co.z / max(size[2], 1e-4) + 0.5
                else:
                    u, v = co.x / max(size[0], 1e-4) + 0.5, co.z / max(size[2], 1e-4) + 0.5
                loop[uv_l].uv = (u0 + u * (u1 - u0), v0 + v * (v1 - v0))
            else:
                if az >= ax and az >= ay:
                    loop[uv_l].uv = (co.x, co.y)
                elif ax >= ay:
                    loop[uv_l].uv = (co.y, co.z)
                else:
                    loop[uv_l].uv = (co.x, co.z)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    return obj


def _add_cyl(scene, name, r1, r2, depth, loc, mat, verts=32, rot=(0.0, 0.0, 0.0), cap=True, parent=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=verts, radius1=r1, radius2=r2, depth=depth)
    uv_l = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_l].uv = (math.atan2(co.y, co.x) / (2 * math.pi) + 0.5, co.z + depth * 0.5)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    return obj


def _add_plane(scene, name, w, h, loc, mat, rot=(0.0, 0.0, 0.0), parent=None, uv_rect=(0, 0, 1, 1)):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    v0 = bm.verts.new((-w / 2, -h / 2, 0))
    v1 = bm.verts.new((w / 2, -h / 2, 0))
    v2 = bm.verts.new((w / 2, h / 2, 0))
    v3 = bm.verts.new((-w / 2, h / 2, 0))
    f = bm.faces.new((v0, v1, v2, v3))
    uv_l = bm.loops.layers.uv.new("UVMap")
    u0, v_0, u1, v_1 = uv_rect
    for loop, uv in zip(f.loops, [(u0, v_0), (u1, v_0), (u1, v_1), (u0, v_1)]):
        loop[uv_l].uv = uv
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    return obj


def _add_curled_paper(scene, name, w, d, loc, mat, rot=(0.0, 0.0, 0.0), parent=None, curl_amp=0.0028, seed=1.0, uv_rect=(0, 0, 1, 1)):
    """Subdivided paper sheet with natural subtle corner curl & gentle organic home wrinkles!"""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    nx, ny = 18, 22
    grid = []
    u0, v0, u1, v1 = uv_rect
    for iy in range(ny + 1):
        row = []
        v = iy / ny
        y = (v - 0.5) * d
        for ix in range(nx + 1):
            u = ix / nx
            x = (u - 0.5) * w
            # Gentle lived-in corner lift (front-right & back-left curl up naturally) + soft diagonal wave
            c_fr = max(0.0, (u - 0.55) * (0.45 - v)) * 4.5
            c_bl = max(0.0, (0.40 - u) * (v - 0.60)) * 3.0
            ripple = 0.28 * math.sin(u * 5.2 + v * 3.1 + seed) + 0.16 * math.cos(u * 9.0 - v * 6.5 + seed * 2.1)
            z = max(0.0, curl_amp * (c_fr * c_fr + 0.7 * c_bl * c_bl + 0.32 * (ripple + 0.5)))
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    uv_l = bm.loops.layers.uv.new("UVMap")
    for iy in range(ny):
        for ix in range(nx):
            f = bm.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
            f.smooth = True
            for loop in f.loops:
                co = loop.vert.co
                uu = co.x / max(w, 1e-4) + 0.5
                vv = co.y / max(d, 1e-4) + 0.5
                loop[uv_l].uv = (u0 + uu * (u1 - u0), v0 + vv * (v1 - v0))
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    # Give paper subtle physical edge thickness via Solidify
    mod = obj.modifiers.new("PaperThick", "SOLIDIFY")
    mod.thickness = 0.0005
    mod.offset = 1.0
    if parent:
        obj.parent = parent
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    return obj


def _add_wrinkled_felt_pad(scene, name, w, d, loc, mat, rot=(0.0, 0.0, 0.0)):
    """Soft woven wool-felt desk pad with natural subtle lived-in ripples & soft edge lift (NOT stiff CEO leather!)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    nx, ny = 36, 18
    grid = []
    for iy in range(ny + 1):
        row = []
        v = iy / ny
        y = (v - 0.5) * d
        for ix in range(nx + 1):
            u = ix / nx
            x = (u - 0.5) * w
            # Keep keyboard center flat while letting outer edges & corners breathe with soft 0.8-2.0mm cloth waves!
            edge_dist = max(abs(u - 0.5) * 2.0, abs(v - 0.5) * 2.0)
            edge_fac = max(0.0, (edge_dist - 0.48) / 0.52) ** 1.6
            wave = (
                0.0014 * math.sin(u * 7.5 + v * 3.8 + 0.4)
                + 0.0009 * math.cos(u * 13.0 - v * 6.2)
                + 0.0018 * max(0.0, (u - 0.72) * (0.35 - v)) * 6.0
            )
            z = max(0.0, edge_fac * (wave + 0.0008))
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    uv_l = bm.loops.layers.uv.new("UVMap")
    for iy in range(ny):
        for ix in range(nx):
            f = bm.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
            f.smooth = True
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_l].uv = (co.x * 2.2, co.y * 2.2)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    mod = obj.modifiers.new("FeltThick", "SOLIDIFY")
    mod.thickness = 0.0032
    mod.offset = 1.0
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    return obj


def _add_lathe(scene, name, profile_rz, loc, mat, segs=44, rot=(0.0, 0.0, 0.0), parent=None):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        ring = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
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
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_l].uv = (math.atan2(co.y, co.x) / (2 * math.pi) + 0.5, co.z * 4.0)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    return obj


def _add_cable(scene, name, pts, radius, mat):
    cd = bpy.data.curves.new(name, type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = radius
    cd.bevel_resolution = 3
    sp = cd.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (p[0], p[1], p[2], 1.0)
    obj = bpy.data.objects.new(name, cd)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj.select_set(False)
    return obj


def build_precision_monitor(scene, pos, mats):
    """Collector-grade CNC anodized charcoal-aluminum Studio Reference Display (`LJWEN · REF-01`):
    - Sculpted tapered dark-aluminum cantilever stand with weighted chamfered foot, rear cable eyelet & exposed
      brushed-brass cylindrical tilt-hinge barrel
    - Refined deep charcoal unibody chassis (NO loud flat yellow picture-frame border!) with ultra-slim deeply
      recessed satin-brass inner lip and dedicated 1.8 cm industrial lower chin (micro acoustic louver slots,
      center LJWEN brass badge, 3 tactile control buttons, knurled brass rotary dial & amber standby power ring)
    - Casually crooked curled butter-yellow handwritten sticky note tucked naturally on lower-left bezel."""
    root = bpy.data.objects.new("Hero_Monitor_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)

    ch = mats["mon_chassis"]
    br = mats["brass"]
    dv = mats["dark_vent"]

    # 1. Sculpted CNC weighted base plate with subtle recessed brass under-trim & tapered angled cantilever spine
    _add_box(scene, "Mon_FootSub", (0.204, 0.136, 0.0032), (0, 0.004, 0.0016), br, bevel=0.0008, parent=root)
    _add_box(scene, "Mon_Foot", (0.214, 0.146, 0.0095), (0, 0.004, 0.0072), ch, bevel=0.0036, bevel_seg=4, parent=root)
    # Tapered sculptural aluminum cantilever column (wider at base, sleek near hinge!) + machined brass cable grommet
    _add_box(scene, "Mon_NeckBase", (0.056, 0.020, 0.090), (0, 0.044, 0.052), ch, bevel=0.0045, rot=(-0.14, 0, 0), parent=root)
    _add_box(scene, "Mon_NeckUpper", (0.044, 0.017, 0.185), (0, 0.038, 0.165), ch, bevel=0.0042, rot=(-0.08, 0, 0), parent=root)
    _add_cyl(scene, "Mon_CableEyelet", 0.010, 0.010, 0.022, (0, 0.042, 0.068), br, verts=24, rot=(math.pi / 2, 0, 0), cap=False, parent=root)
    # Exposed precision brushed-brass cylindrical tilt-hinge barrel + dark yoke collar
    _add_box(scene, "Mon_HingeYoke", (0.082, 0.032, 0.036), (0, 0.026, 0.258), ch, bevel=0.005, parent=root)
    _add_cyl(scene, "Mon_BrassHingePin", 0.0145, 0.0145, 0.104, (0, 0.026, 0.258), br, verts=28, rot=(0, math.pi / 2, 0), parent=root)

    # 2. Display Panel Assembly tilted subtly upward (-0.026 rad)
    panel = bpy.data.objects.new("Hero_Monitor_Panel", None)
    scene.collection.objects.link(panel)
    panel.parent = root
    panel.location = Vector((0.0, -0.006, 0.278))
    panel.rotation_euler = Euler((-0.026, 0, 0), "XYZ")

    # Deep sculpted two-step anodized charcoal unibody chassis + rear cooling fins
    _add_box(scene, "Mon_OuterBezel", (0.552, 0.020, 0.358), (0, 0, 0), ch, bevel=0.0052, bevel_seg=4, parent=panel)
    _add_box(scene, "Mon_RearStep", (0.448, 0.022, 0.268), (0, 0.015, 0.004), ch, bevel=0.0065, bevel_seg=3, parent=panel)
    for i in range(10):
        _add_box(scene, f"Mon_Vent_{i}", (0.34, 0.004, 0.0042), (0, 0.0265, 0.072 + i * 0.0105), dv, parent=panel)

    # Ultra-clean recessed dark-glass display cavity (shifted +9mm up -> leaves real 1.8cm solid CNC lower chin!)
    # Subtle micro recessed brass hairline lip ONLY around inner recess (zero loud yellow outer border!)
    _add_box(scene, "Mon_InnerBrassLip", (0.529, 0.004, 0.319), (0, -0.0086, 0.010), br, bevel=0.0008, parent=panel)
    _add_box(scene, "Mon_GlassRecessFrame", (0.525, 0.004, 0.315), (0, -0.0092, 0.010), dv, bevel=0.0006, parent=panel)
    _add_box(scene, "Mon_GlassScreen", (0.521, 0.003, 0.311), (0, -0.0100, 0.010), mats["obsidian_glass"], bevel=0.0006, parent=panel)

    # 3. Dedicated 1.8 cm Architectural Industrial Lower Chin (`z = -0.163`)!
    _add_box(scene, "Mon_ChinStep", (0.542, 0.005, 0.021), (0, -0.0102, -0.163), ch, bevel=0.0018, parent=panel)
    # Left acoustic micro-louver slots (12 crisp CNC speaker perforations!)
    for si in range(12):
        _add_box(scene, f"Mon_ChinSlot_{si}", (0.0030, 0.0020, 0.0075), (-0.195 + si * 0.0072, -0.0124, -0.163), dv, parent=panel)
    # Center minimalist brushed-brass micro nameplate badge
    _add_box(scene, "Mon_ChinBadge", (0.036, 0.0018, 0.0040), (0.0, -0.0126, -0.163), br, bevel=0.0004, parent=panel)
    # Right tactile physical studio controls: 3 precision micro-switches + knurled brass rotary dial + amber standby power ring!
    for bi, bx in enumerate([0.132, 0.148, 0.164]):
        _add_cyl(scene, f"Mon_TacBtn_{bi}", 0.0034, 0.0032, 0.0040, (bx, -0.0128, -0.163), br if bi == 2 else dv, verts=16, rot=(math.pi / 2, 0, 0), parent=panel)
    # Knurled tactile brass brightness/channel thumb-wheel protruding subtly at lower-right chin!
    _add_cyl(scene, "Mon_RotaryDial", 0.0072, 0.0072, 0.0070, (0.194, -0.0125, -0.163), br, verts=24, rot=(math.pi / 2, 0, 0), parent=panel)
    # Glowing warm-amber standby power ring + recessed brass core
    _add_cyl(scene, "Mon_PowerRing", 0.0076, 0.0076, 0.0028, (0.228, -0.0124, -0.163), mats["amber_led"], verts=24, rot=(math.pi / 2, 0, 0), parent=panel)
    _add_cyl(scene, "Mon_PowerBtn", 0.0052, 0.0052, 0.0044, (0.228, -0.0132, -0.163), br, verts=24, rot=(math.pi / 2, 0, 0), parent=panel)

    # Braided DisplayPort + power cables looping organically behind desk
    _add_cable(scene, "Mon_Cable1", [(pos[0] - 0.01, pos[1] + 0.02, pos[2] + 0.16), (pos[0] - 0.01, pos[1] + 0.06, pos[2] + 0.06), (pos[0] - 0.03, pos[1] + 0.18, 0.004), (pos[0] - 0.05, 0.42, -0.02)], 0.0032, mats["cable"])
    return root


def build_ljwen_mini_host(scene, pos, rot_z, mats):
    """Artisan Hi-Fi Workstation (`LJWEN-MINI`) combining Dieter Rams × Teenage Engineering × 70s Marantz warmth:
    - Warm chamfered deep-walnut solid wood side cheeks framing an anodized dark-charcoal CNC chassis
    - 7 machined horizontal aluminum heat-sink fins across upper fascia + top circular brass honeycomb intake grille
    - Deeply recessed smoked-glass OLED telemetry bay (real physical recess, zero flat sticker!)
    - 3 mechanical brushed-brass toggle switches (casually flipped in lived-in states!) + micro status LEDs +
      knurled brass rotary mode/power knob + dual front brass-rimmed audio/USB-C ports + 4 knurled isolation feet!"""
    root = bpy.data.objects.new("Hero_MiniHost_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    ch = mats["mon_chassis"]
    br = mats["brass"]
    dv = mats["dark_vent"]
    wl = mats["walnut"]

    W_CORE, D_BODY, H_BODY = 0.164, 0.172, 0.122
    CHEEK_TH = 0.014

    # 1. 4 CNC-knurled brushed-brass Hi-Fi isolation feet
    for fx in [-0.066, 0.066]:
        for fy in [-0.062, 0.062]:
            _add_cyl(scene, f"Host_FootPad_{fx:.2f}_{fy:.2f}", 0.012, 0.013, 0.004, (fx, fy, 0.002), dv, verts=22, parent=root)
            _add_cyl(scene, f"Host_Foot_{fx:.2f}_{fy:.2f}", 0.0095, 0.0115, 0.010, (fx, fy, 0.009), br, verts=22, parent=root)

    Z0 = 0.013
    # 2. Central CNC anodized charcoal aluminum chassis + warm beveled solid deep-walnut Hi-Fi side cheeks!
    _add_box(scene, "Host_CoreBody", (W_CORE, D_BODY, H_BODY), (0, 0, Z0 + H_BODY * 0.5), ch, bevel=0.0045, bevel_seg=3, parent=root)
    for sx in [-1, 1]:
        _add_box(scene, f"Host_WalnutCheek_{sx}", (CHEEK_TH, D_BODY + 0.008, H_BODY + 0.006), (sx * (W_CORE * 0.5 + CHEEK_TH * 0.5 - 0.001), 0.0, Z0 + H_BODY * 0.5), wl, bevel=0.0042, bevel_seg=4, parent=root)
        # Subtle brass accent pinstripe seam between walnut cheek & charcoal aluminum core
        _add_box(scene, f"Host_CheekTrim_{sx}", (0.0022, D_BODY + 0.004, H_BODY - 0.006), (sx * (W_CORE * 0.5), -0.001, Z0 + H_BODY * 0.5), br, parent=root)

    # 3. Top recessed circular cooling intake well + concentric brushed-brass acoustic/fan grille!
    Z_TOP = Z0 + H_BODY
    _add_cyl(scene, "Host_TopWell", 0.056, 0.056, 0.004, (0, 0.004, Z_TOP - 0.0005), dv, verts=40, parent=root)
    for gr in [0.055, 0.044, 0.032, 0.020]:
        _add_cyl(scene, f"Host_TopGrilleRing_{gr:.3f}", gr, gr, 0.0024, (0, 0.004, Z_TOP + 0.0012), br, verts=36, cap=False, parent=root)
    for sa in range(4):
        ang = sa * math.pi * 0.25
        _add_box(scene, f"Host_TopGrilleBar_{sa}", (0.108, 0.0022, 0.0022), (0, 0.004, Z_TOP + 0.0012), br, rot=(0, 0, ang), parent=root)

    # 4. Upper Front Fascia: 6 crisp machined CNC horizontal heat-sink fins (`z = Z0 + 0.076 .. Z0 + 0.114`)!
    FY = -D_BODY * 0.5
    _add_box(scene, "Host_UpperBackplate", (W_CORE - 0.012, 0.005, 0.044), (0, FY + 0.001, Z0 + 0.095), dv, parent=root)
    for fi in range(6):
        _add_box(scene, f"Host_FrontFin_{fi}", (W_CORE - 0.010, 0.0075, 0.0032), (0, FY - 0.0025, Z0 + 0.077 + fi * 0.0072), ch, bevel=0.0007, parent=root)
    # Crisp full-width brushed-brass horizontal horizon bar dividing heat-sink fins from lower control deck!
    _add_box(scene, "Host_BrassHorizon", (W_CORE - 0.004, 0.006, 0.0032), (0, FY - 0.0020, Z0 + 0.068), br, bevel=0.0006, parent=root)

    # 5. Lower Front Precision Control Deck:
    # A) Deeply recessed smoked-glass OLED telemetry bay (left half: x = -0.026)
    _add_box(scene, "Host_OledPocketOuter", (0.088, 0.006, 0.040), (-0.026, FY - 0.0018, Z0 + 0.038), br, bevel=0.0012, parent=root)
    _add_box(scene, "Host_OledPocketInner", (0.082, 0.007, 0.034), (-0.026, FY - 0.0022, Z0 + 0.038), dv, bevel=0.0006, parent=root)
    _add_plane(scene, "Host_OledScreen", 0.078, 0.030, (-0.026, FY - 0.0058, Z0 + 0.038), mats["host_oled"], rot=(math.pi / 2, 0, 0), parent=root)

    # B) 3 miniature brushed-brass mechanical Hi-Fi toggle switches (lived-in positions!) + warm amber status pips!
    toggle_tilts = [0.35, -0.35, 0.35]  # UP, DOWN, UP — authentic used workstation!
    for ti, tx in enumerate([0.028, 0.041, 0.054]):
        _add_cyl(scene, f"Host_TogNut_{ti}", 0.0036, 0.0036, 0.003, (tx, FY - 0.002, Z0 + 0.036), br, verts=6, rot=(math.pi / 2, 0, 0), parent=root)
        _add_cyl(scene, f"Host_TogBat_{ti}", 0.0014, 0.0022, 0.011, (tx, FY - 0.007, Z0 + 0.036 + (0.002 if toggle_tilts[ti] > 0 else -0.002)), br, verts=12, rot=(math.pi / 2 + toggle_tilts[ti], 0, 0), parent=root)
        if ti != 1:  # Active switches glow tiny warm amber micro-LED pip above them!
            _add_cyl(scene, f"Host_TogLed_{ti}", 0.0016, 0.0016, 0.002, (tx, FY - 0.002, Z0 + 0.051), mats["amber_led"], verts=12, rot=(math.pi / 2, 0, 0), parent=root)

    # C) Stepped knurled brushed-brass Power/Mode rotary knob + glowing warm-amber halo ring on right!
    _add_cyl(scene, "Host_PwrRing", 0.0112, 0.0112, 0.0028, (0.068, FY - 0.0018, Z0 + 0.038), mats["amber_led"], verts=28, rot=(math.pi / 2, 0, 0), parent=root)
    _add_cyl(scene, "Host_PwrKnobBase", 0.0096, 0.0090, 0.010, (0.068, FY - 0.0065, Z0 + 0.038), br, verts=28, rot=(math.pi / 2, 0, 0), parent=root)
    _add_cyl(scene, "Host_PwrKnobCap", 0.0072, 0.0072, 0.002, (0.068, FY - 0.0120, Z0 + 0.038), ch, verts=24, rot=(math.pi / 2, 0, 0), parent=root)

    # D) Tiny brass-rimmed 3.5mm headphone jack + recessed USB-C port along lower bezel
    _add_cyl(scene, "Host_AudioJack", 0.0032, 0.0032, 0.003, (-0.058, FY - 0.0018, Z0 + 0.012), br, verts=16, rot=(math.pi / 2, 0, 0), parent=root)
    _add_box(scene, "Host_USBC", (0.009, 0.003, 0.0036), (-0.040, FY - 0.0018, Z0 + 0.012), br, bevel=0.0008, parent=root)

    _add_cable(scene, "Host_Cable1", [(pos[0] + 0.02, pos[1] + 0.08, 0.028), (pos[0] + 0.05, pos[1] + 0.16, 0.007), (pos[0] + 0.04, 0.42, -0.015)], 0.0036, mats["cable"])
    _add_cable(scene, "Host_Cable2", [(pos[0] - 0.03, pos[1] + 0.08, 0.024), (pos[0] - 0.05, pos[1] + 0.18, 0.005), (pos[0] - 0.04, 0.42, -0.015)], 0.0026, mats["cable"])
    return root


def build_precision_turntable(scene, pos, rot_z, mats):
    """Compact warm walnut & brushed-brass audiophile vinyl turntable with grooved LP & S-tonearm."""
    root = bpy.data.objects.new("Hero_Turntable_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    for fx in [-0.106, 0.106]:
        for fy in [-0.084, 0.084]:
            _add_cyl(scene, f"TT_Foot_{fx:.2f}_{fy:.2f}", 0.005, 0.011, 0.012, (fx, fy, 0.006), mats["brass"], verts=20, parent=root)

    _add_box(scene, "TT_Plinth", (0.276, 0.226, 0.032), (0, 0, 0.027), mats["walnut"], bevel=0.005, bevel_seg=4, parent=root)
    _add_box(scene, "TT_TopTrim", (0.258, 0.208, 0.0025), (0, 0, 0.044), mats["mon_chassis"], bevel=0.001, parent=root)

    px, py = -0.022, 0.004
    _add_cyl(scene, "TT_Platter", 0.093, 0.091, 0.011, (px, py, 0.051), mats["brass"], verts=56, parent=root)
    _add_cyl(scene, "TT_Vinyl", 0.089, 0.089, 0.003, (px, py, 0.058), mats["vinyl"], verts=56, parent=root)
    for rg in [0.084, 0.072, 0.058, 0.044]:
        _add_cyl(scene, f"TT_Groove_{rg:.3f}", rg, rg, 0.0005, (px, py, 0.0596), mats["mon_chassis"], verts=48, cap=False, parent=root)
    _add_cyl(scene, "TT_LabelDisc", 0.0315, 0.0315, 0.0008, (px, py, 0.0598), mats["vinyl_label"], verts=48, parent=root)
    # True circular planar UV-mapped vinyl record center label (fixes square sticker bug!)
    lbl_mesh = bpy.data.meshes.new("TT_LabelArt")
    lbl_obj = bpy.data.objects.new("TT_LabelArt", lbl_mesh)
    scene.collection.objects.link(lbl_obj)
    bm_l = bmesh.new()
    segs_l = 48
    r_lbl = 0.0314
    vc = bm_l.verts.new((0.0, 0.0, 0.0))
    ring_l = [bm_l.verts.new((math.cos(2 * math.pi * i / segs_l) * r_lbl, math.sin(2 * math.pi * i / segs_l) * r_lbl, 0.0)) for i in range(segs_l)]
    uv_ll = bm_l.loops.layers.uv.new("UVMap")
    for i in range(segs_l):
        f = bm_l.faces.new((vc, ring_l[i], ring_l[(i + 1) % segs_l]))
        f.smooth = False
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_ll].uv = (0.5 + co.x / (2.0 * r_lbl), 0.5 + co.y / (2.0 * r_lbl))
    bm_l.to_mesh(lbl_mesh)
    bm_l.free()
    lbl_obj.data.materials.append(mats["vinyl_label"])
    lbl_obj.parent = root
    lbl_obj.location = Vector((px, py, 0.06035))
    lbl_obj.rotation_euler = Euler((0.0, 0.0, 0.25), "XYZ")
    _add_cyl(scene, "TT_Spindle", 0.0026, 0.0020, 0.017, (px, py, 0.065), mats["brass"], verts=16, parent=root)

    _add_cyl(scene, "TT_Knob", 0.012, 0.011, 0.014, (-0.106, -0.082, 0.051), mats["brass"], verts=28, parent=root)
    _add_cyl(scene, "TT_Strobe", 0.0036, 0.0036, 0.004, (-0.080, -0.088, 0.046), mats["amber_led"], verts=14, parent=root)

    ax, ay = 0.094, 0.063
    _add_cyl(scene, "TT_ArmBase", 0.023, 0.020, 0.015, (ax, ay, 0.052), mats["mon_chassis"], verts=28, parent=root)
    _add_cyl(scene, "TT_ArmGimbal", 0.012, 0.012, 0.020, (ax, ay, 0.066), mats["brass"], verts=20, parent=root)
    _add_cyl(scene, "TT_Counterweight", 0.010, 0.010, 0.022, (ax + 0.006, ay + 0.022, 0.070), mats["brass"], verts=20, rot=(math.pi / 2, 0, 0.25), parent=root)
    _add_cyl(scene, "TT_ArmTube", 0.0022, 0.0020, 0.140, (ax - 0.015, ay - 0.055, 0.068), mats["brass"], verts=12, rot=(math.pi / 2, 0, -0.25), parent=root)
    _add_box(scene, "TT_Headshell", (0.013, 0.028, 0.008), (ax - 0.034, ay - 0.124, 0.064), mats["mon_chassis"], bevel=0.002, rot=(0, 0, -0.45), parent=root)
    _add_box(scene, "TT_Cartridge", (0.009, 0.017, 0.009), (ax - 0.036, ay - 0.128, 0.058), mats["brass"], bevel=0.001, rot=(0, 0, -0.45), parent=root)
    return root


def _add_horizontal_book(scene, name, w, d, th, loc, rot_z, cover_mat, spine_mat, page_mat, band_idx, parent=None):
    """Single horizontal stacked monograph/paperback:
    - Only the front (-Y) spine uses the title from `hero_4books_v7_atlas.png` (band_idx 0..3).
    - Top/bottom/side covers use matching solid woven cloth (`cover_mat`) -> ZERO duplicated lettering on covers!
    - Slightly inset cream page block visible on left/right/back edges!"""
    grp = bpy.data.objects.new(name, None)
    scene.collection.objects.link(grp)
    if parent:
        grp.parent = parent
    grp.location = Vector(loc)
    grp.rotation_euler = Euler((0.0, 0.0, rot_z), "XYZ")

    # 1. Cream paper block slightly recessed inside covers
    _add_box(scene, f"{name}_Pages", (w - 0.005, d - 0.008, th - 0.006), (0.0, 0.003, 0.0), page_mat, parent=grp)

    # 2. Top cover board & bottom cover board overhanging pages by 3mm
    _add_box(scene, f"{name}_CoverTop", (w, d, 0.0032), (0.0, 0.0, th * 0.5 - 0.0016), cover_mat, bevel=0.0008, bevel_seg=2, parent=grp)
    _add_box(scene, f"{name}_CoverBot", (w, d, 0.0032), (0.0, 0.0, -th * 0.5 + 0.0016), cover_mat, bevel=0.0008, bevel_seg=2, parent=grp)

    # 3. Gently rounded front (-Y) spine strip carrying ONLY the horizontal spine graphic!
    # PIL band 0 = top of texture -> Blender v in [0.75, 1.0]; band 3 = bottom -> v in [0.0, 0.25]
    v_top = 1.0 - band_idx * 0.25 - 0.006
    v_bot = 1.0 - (band_idx + 1) * 0.25 + 0.006
    mesh = bpy.data.meshes.new(f"{name}_Spine")
    obj = bpy.data.objects.new(f"{name}_Spine", mesh)
    scene.collection.objects.link(obj)
    obj.parent = grp
    bm = bmesh.new()
    nx, nz = 2, 10
    grid = []
    for iz in range(nz + 1):
        t = iz / nz  # 0 bottom -> 1 top
        z = (t - 0.5) * th
        # Soft authentic rounded book spine bulge toward -Y!
        bulge = -0.0045 * math.sin(t * math.pi)
        y = -d * 0.5 + bulge
        row = []
        for ix in range(nx + 1):
            u = ix / nx
            x = (u - 0.5) * w
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)
    uv_l = bm.loops.layers.uv.new("UVMap")
    for iz in range(nz):
        for ix in range(nx):
            f = bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
            f.smooth = True
            for loop in f.loops:
                co = loop.vert.co
                uu = 0.005 + (co.x / max(w, 1e-4) + 0.5) * 0.990
                vv = v_bot + (co.z / max(th, 1e-4) + 0.5) * (v_top - v_bot)
                loop[uv_l].uv = (uu, vv)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(spine_mat)
    mod = obj.modifiers.new("SpineThick", "SOLIDIFY")
    mod.thickness = 0.0032
    mod.offset = -1.0
    return grp


def build_casual_stacked_books(scene, base_pos, mats):
    """Casually stacked horizontal pile of 4 tactile home art/design monographs (`造物 / 关于 / 手记 / 联机`)
    rotated organically like a lived-in home study (ZERO stiff military row of upright encyclopedias!),
    with a curled bookmark sticking out and a vintage brass loupe resting casually on top!"""
    # (width_along_spine_X, depth_Y, thickness_Z, dx, dy, rot_z, band_idx, cloth_key)
    # Strictly monotonic 01 -> 02 -> 03 -> 04 from TOP to BOTTOM (heavy archive bottom, sleek profile top!)
    stack = [
        (0.242, 0.178, 0.036,  0.000,  0.000, -0.05, 0, "book_cloth_0"),  # Bottom: 04 藏录 CURATION (slate indigo)
        (0.232, 0.170, 0.033,  0.006, -0.006,  0.07, 1, "book_cloth_2"),  # 2nd:    03 思考 NOTES (sage olive)
        (0.222, 0.164, 0.031, -0.005,  0.004, -0.08, 2, "book_cloth_1"),  # 3rd:    02 造物 PROJECTS (terracotta)
        (0.208, 0.152, 0.026,  0.004, -0.008,  0.12, 3, "book_cloth_3"),  # Top:    01 档案 PROFILE (warm ochre)
    ]
    z_cur = base_pos[2]
    for i, (w, d, th, dx, dy, rz, bidx, ckey) in enumerate(stack):
        zc = z_cur + th * 0.5
        _add_horizontal_book(
            scene, f"Hero_StackBook_{i}", w, d, th,
            (base_pos[0] + dx, base_pos[1] + dy, zc), rz,
            mats[ckey], mats["hero_books"], mats["paper"], bidx,
        )
        # Curled cream paper bookmark poking out casually between book #2 and #3!
        if i == 1:
            _add_curled_paper(
                scene, "Hero_BookBookmark", 0.032, 0.075,
                (base_pos[0] + 0.068, base_pos[1] - 0.078, z_cur + th + 0.0012),
                mats["paper"], rot=(0.0, 0.0, -0.28), curl_amp=0.0055, seed=7.3,
            )
        z_cur += th + 0.0006

    # Resting casually diagonally atop the top book: classic scholar's brass & walnut convex-lens magnifying glass!
    mag = bpy.data.objects.new("Hero_MagnifyingGlass_Root", None)
    scene.collection.objects.link(mag)
    mag.location = Vector((base_pos[0] - 0.016, base_pos[1] - 0.006, z_cur + 0.0052))
    mag.rotation_euler = Euler((0.0, 0.0, 0.52), "XYZ")

    # Sculpted circular brushed-brass lens bezel torus (r_maj=0.030, r_min=0.0036)
    rm_mesh = bpy.data.meshes.new("Mag_BrassRim")
    rm_obj = bpy.data.objects.new("Mag_BrassRim", rm_mesh)
    scene.collection.objects.link(rm_obj)
    bm_t = bmesh.new()
    seg_u, seg_v = 44, 16
    r_maj, r_min = 0.030, 0.0038
    rings_t = []
    for i in range(seg_u):
        a = 2.0 * math.pi * i / seg_u
        ca, sa = math.cos(a), math.sin(a)
        row_t = []
        for j in range(seg_v):
            b = 2.0 * math.pi * j / seg_v
            rc = r_maj + r_min * math.cos(b)
            zc = r_min * math.sin(b) * 1.15
            row_t.append(bm_t.verts.new((rc * ca, rc * sa, zc)))
        rings_t.append(row_t)
    for i in range(seg_u):
        r0, r1 = rings_t[i], rings_t[(i + 1) % seg_u]
        for j in range(seg_v):
            j2 = (j + 1) % seg_v
            f = bm_t.faces.new((r0[j], r1[j], r1[j2], r0[j2]))
            f.smooth = True
    bm_t.to_mesh(rm_mesh)
    bm_t.free()
    rm_obj.data.materials.append(mats["brass"])
    rm_obj.parent = mag

    # Genuine biconvex crystal optical magnifying glass lens catching warm desk lamp speculars!
    lens_mesh = bpy.data.meshes.new("Mag_ConvexLens")
    lens_obj = bpy.data.objects.new("Mag_ConvexLens", lens_mesh)
    scene.collection.objects.link(lens_obj)
    bm_gl = bmesh.new()
    bmesh.ops.create_uvsphere(bm_gl, u_segments=36, v_segments=16, radius=1.0)
    for v in bm_gl.verts:
        v.co = Vector((v.co.x * 0.0285, v.co.y * 0.0285, v.co.z * 0.0042))
    for f in bm_gl.faces:
        f.smooth = True
    bm_gl.to_mesh(lens_mesh)
    bm_gl.free()
    lens_obj.data.materials.append(mats.get("clear_lens", mats["display_glass"]))
    lens_obj.visible_shadow = False
    lens_obj.parent = mag

    # Turned brass collar ferrule + tapered deep-walnut wood handle + brass end pommel!
    _add_cyl(scene, "Mag_Ferrule", 0.0044, 0.0054, 0.014, (0.038, 0.0, 0.0), mats["brass"], verts=20, rot=(0.0, math.pi / 2, 0.0), parent=mag)
    hdl_prof = [
        (0.0042, 0.0), (0.0054, 0.008), (0.0066, 0.032), (0.0072, 0.056),
        (0.0058, 0.068), (0.0036, 0.072), (0.0005, 0.073),
    ]
    _add_lathe(scene, "Mag_WalnutHandle", hdl_prof, (0.044, 0.0, 0.0), mats["walnut"], segs=24, rot=(0.0, math.pi / 2, 0.0), parent=mag)
    _add_cyl(scene, "Mag_EndCap", 0.0048, 0.0038, 0.006, (0.116, 0.0, 0.0), mats["brass"], verts=18, rot=(0.0, math.pi / 2, 0.0), parent=mag)


def build_taped_wall_poster(scene, pos, mats, width=0.38, height=0.50, prefix="Taped_Poster", poster_mat_key="taped_poster", seed=0.0):
    """Casually masking-taped risograph exhibition poster with real gentle paper buckle/wave
    and 4 slightly crooked cream masking-tape strips on the corners — instant authentic home apartment soul!"""
    root = bpy.data.objects.new(f"{prefix}_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)

    # Gently undulating paper mesh mounted on back wall (facing -Y into room!)
    mesh = bpy.data.meshes.new(f"{prefix}_Paper")
    obj = bpy.data.objects.new(f"{prefix}_Paper", mesh)
    scene.collection.objects.link(obj)
    obj.parent = root
    bm = bmesh.new()
    nx, nz = 14, 18
    grid = []
    for iz in range(nz + 1):
        v = iz / nz
        z = (v - 0.5) * height
        row = []
        for ix in range(nx + 1):
            u = ix / nx
            x = (u - 0.5) * width
            d_corner = min(
                math.hypot(u, v), math.hypot(1 - u, v),
                math.hypot(u, 1 - v), math.hypot(1 - u, 1 - v),
            )
            pin = min(1.0, d_corner / 0.22)
            bow = -0.0055 * pin * (0.55 + 0.45 * math.sin(u * math.pi * 1.4 + 0.3 + seed) * math.sin(v * math.pi * 1.6 - seed * 0.7))
            row.append(bm.verts.new((x, bow, z)))
        grid.append(row)
    uv_l = bm.loops.layers.uv.new("UVMap")
    for iz in range(nz):
        for ix in range(nx):
            f = bm.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
            f.smooth = True
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_l].uv = (co.x / width + 0.5, co.z / height + 0.5)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mats[poster_mat_key])
    mod = obj.modifiers.new("PosterThick", "SOLIDIFY")
    mod.thickness = 0.0006

    # 4 slightly asymmetrical hand-torn cream masking tape strips across the 4 corners!
    tape_specs = [
        (-width * 0.48,  height * 0.48,  0.74 + seed * 0.05),
        ( width * 0.48,  height * 0.48, -0.82 - seed * 0.04),
        (-width * 0.48, -height * 0.48, -0.78 + seed * 0.03),
        ( width * 0.48, -height * 0.48,  0.72 - seed * 0.05),
    ]
    for ti, (tx, tz, ang) in enumerate(tape_specs):
        _add_box(
            scene, f"{prefix}_Tape_{ti}", (0.058, 0.0012, 0.017), (tx, -0.0022, tz),
            mats["masking_tape"], rot=(0.0, ang, 0.0), parent=root,
        )
    return root


def build_open_journal_and_pen(scene, pos, rot_z, mats):
    """Felix-grade ultra-tactile open Smyth-sewn hardcover leather journal + classic Montblanc/Pilot cigar fountain pen
    + casual unposted cap resting beside it:
    - Rounded stitched leather hardcover boards + arched leather spine cradle (ZERO flat-slab look!)
    - Single solid watertight sculpted arched page-block whose top surface matches the spread 100% flush (ZERO V-gap!),
      with high-density striated 300-page edge texture on all 4 vertical cut sides + 2 subtly fanned loose corner sheets
    - Flat 4.5mm satin dovetail bookmark ribbon gliding strictly ABOVE the gutter curve (ZERO paper poke-through!)
    - Turned glossy black lacquer cigar fountain pen with concave grip, black ribbed feed, curved flat 14K gold nib,
      and matching unposted pen cap with teardrop gold clip lying casually beside the journal!"""
    root = bpy.data.objects.new("Hero_Journal_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    # Casually tucked creased kraft postcard peeking out cleanly beneath rear-left corner
    _add_curled_paper(
        scene, "Journal_KraftCard", 0.118, 0.084, (-0.122, -0.072, 0.0005),
        mats["kraft_paper"], rot=(0.0, 0.0, 0.32), parent=root, curl_amp=0.0028, seed=3.1,
    )

    # 1. Hardcover Leather Boards (left + right beveled boards + smooth rounded center spine cradle + dark endpaper!)
    _add_box(scene, "Journal_CoverL", (0.146, 0.214, 0.0044), (-0.081, 0.0, 0.0022), mats["leather"], bevel=0.0018, bevel_seg=3, parent=root)
    _add_box(scene, "Journal_CoverR", (0.146, 0.214, 0.0044), ( 0.081, 0.0, 0.0022), mats["leather"], bevel=0.0018, bevel_seg=3, parent=root)
    # Smooth curved leather spine trough joining left & right hardcover boards seamlessly
    sp_mesh = bpy.data.meshes.new("Journal_LeatherSpine")
    sp_obj = bpy.data.objects.new("Journal_LeatherSpine", sp_mesh)
    scene.collection.objects.link(sp_obj)
    bm_sp = bmesh.new()
    n_sx = 12
    sp_rows = []
    for sy in (-0.107, 0.107):
        row_sp = []
        for i in range(n_sx + 1):
            t = (i / n_sx) * 2.0 - 1.0  # -1..+1
            sx = t * 0.015
            sz = 0.0020 - 0.0014 * (1.0 - t * t)
            row_sp.append(bm_sp.verts.new((sx, sy, sz)))
        sp_rows.append(row_sp)
    for i in range(n_sx):
        f = bm_sp.faces.new((sp_rows[0][i], sp_rows[0][i + 1], sp_rows[1][i + 1], sp_rows[1][i]))
        f.smooth = True
    bm_sp.to_mesh(sp_mesh)
    bm_sp.free()
    sp_obj.data.materials.append(mats["leather"])
    mod_sp = sp_obj.modifiers.new("SpineThick", "SOLIDIFY")
    mod_sp.thickness = 0.0038
    sp_obj.parent = root

    # 2. Single Solid Watertight Sculpted Arched Page Block (slot 0 = spread artwork, slot 1 = striated 300-page edges!)
    W_P, D_P = 0.282, 0.200
    Z_BASE = 0.0044

    def _page_z(u_norm, v_norm):
        """Exact smooth Smyth-sewn arched open-book profile (`u_norm` in [0,1], `v_norm` in [0,1]) with gentle natural front-corner lift!"""
        s = abs(u_norm - 0.5) * 2.0  # 0 at center spine gutter -> 1 at outer page edge
        arch = 0.0170 + 0.0068 * math.sin(s * math.pi) - 0.0062 * math.exp(-s * 6.5)
        wave = 0.0007 * math.sin(u_norm * 9.5 + v_norm * 4.2) * (s ** 0.7)
        # Subtle organic page-corner lift on the printed top spread itself (never covered by blank sheets!)
        corner_lift = 0.0022 * (s ** 3.0) * ((1.0 - v_norm) ** 2.2)
        return arch + wave + corner_lift

    pb_mesh = bpy.data.meshes.new("Journal_SolidPageBlock")
    pb_obj = bpy.data.objects.new("Journal_SolidPageBlock", pb_mesh)
    scene.collection.objects.link(pb_obj)
    pb_obj.parent = root
    pb_obj.data.materials.append(mats["journal_spread"])
    pb_obj.data.materials.append(mats.get("journal_page_edges", mats["paper"]))

    bm = bmesh.new()
    nx, ny = 48, 16
    top_g, bot_g = [], []
    for iy in range(ny + 1):
        v = iy / ny
        y = (v - 0.5) * D_P
        t_row, b_row = [], []
        for ix in range(nx + 1):
            u = ix / nx
            x = (u - 0.5) * W_P
            s = abs(u - 0.5) * 2.0
            zt = _page_z(u, v)
            # Slight concave undercut at outer cut edge (`s > 0.85`) matching how open thick book edges slant subtly!
            zb = Z_BASE + 0.0012 * math.exp(-s * 8.0)
            t_row.append(bm.verts.new((x, y, zt)))
            b_row.append(bm.verts.new((x, y, zb)))
        top_g.append(t_row)
        bot_g.append(b_row)

    uv_l = bm.loops.layers.uv.new("UVMap")
    # Top printed spread faces (material 0)
    for iy in range(ny):
        for ix in range(nx):
            f = bm.faces.new((top_g[iy][ix], top_g[iy][ix + 1], top_g[iy + 1][ix + 1], top_g[iy + 1][ix]))
            f.smooth = True
            f.material_index = 0
            u0, u1 = ix / nx, (ix + 1) / nx
            v0, v1 = iy / ny, (iy + 1) / ny
            for lp, uv_c in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_l].uv = uv_c

    # Bottom hidden faces (material 1)
    for iy in range(ny):
        for ix in range(nx):
            f = bm.faces.new((bot_g[iy][ix], bot_g[iy + 1][ix], bot_g[iy + 1][ix + 1], bot_g[iy][ix + 1]))
            f.material_index = 1

    # Front (-Y, iy=0) & Back (+Y, iy=ny) striated cut page walls (material 1)
    for ix in range(nx):
        u0, u1 = ix / nx, (ix + 1) / nx
        # Front cut edge (-Y)
        ff = bm.faces.new((bot_g[0][ix], bot_g[0][ix + 1], top_g[0][ix + 1], top_g[0][ix]))
        ff.smooth = False
        ff.material_index = 1
        for lp, uv_c in zip(ff.loops, [(u0 * 1.5, 0.0), (u1 * 1.5, 0.0), (u1 * 1.5, 1.0), (u0 * 1.5, 1.0)]):
            lp[uv_l].uv = uv_c
        # Back cut edge (+Y)
        fb = bm.faces.new((bot_g[ny][ix + 1], bot_g[ny][ix], top_g[ny][ix], top_g[ny][ix + 1]))
        fb.smooth = False
        fb.material_index = 1
        for lp, uv_c in zip(fb.loops, [(u1 * 1.5, 0.0), (u0 * 1.5, 0.0), (u0 * 1.5, 1.0), (u1 * 1.5, 1.0)]):
            lp[uv_l].uv = uv_c

    # Left (-X, ix=0) & Right (+X, ix=nx) striated fore-edge cut walls (material 1)
    for iy in range(ny):
        v0, v1 = iy / ny, (iy + 1) / ny
        fl = bm.faces.new((bot_g[iy + 1][0], bot_g[iy][0], top_g[iy][0], top_g[iy + 1][0]))
        fl.smooth = False
        fl.material_index = 1
        for lp, uv_c in zip(fl.loops, [(v1 * 1.2, 0.0), (v0 * 1.2, 0.0), (v0 * 1.2, 1.0), (v1 * 1.2, 1.0)]):
            lp[uv_l].uv = uv_c
        fr = bm.faces.new((bot_g[iy][nx], bot_g[iy + 1][nx], top_g[iy + 1][nx], top_g[iy][nx]))
        fr.smooth = False
        fr.material_index = 1
        for lp, uv_c in zip(fr.loops, [(v0 * 1.2, 0.0), (v1 * 1.2, 0.0), (v1 * 1.2, 1.0), (v0 * 1.2, 1.0)]):
            lp[uv_l].uv = uv_c

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(pb_mesh)
    bm.free()

    # 3. Delicate under-page shadow gap (`1.5mm` strictly BELOW the lifted top spread corners -> ZERO ink occlusion!)
    for side_idx, (u_start, u_end) in enumerate([(0.68, 0.996), (0.004, 0.32)]):
        lf_mesh = bpy.data.meshes.new(f"Journal_UnderLeaf_{side_idx}")
        lf_obj = bpy.data.objects.new(f"Journal_UnderLeaf_{side_idx}", lf_mesh)
        scene.collection.objects.link(lf_obj)
        bm_lf = bmesh.new()
        lnx, lny = 10, 8
        lg = []
        for iy in range(lny + 1):
            v = iy / lny
            y = (v - 0.5) * (D_P - 0.001)
            row_l = []
            for ix in range(lnx + 1):
                t = ix / lnx
                u = u_start + t * (u_end - u_start)
                x = (u - 0.5) * (W_P + 0.0025)
                # Always sits strictly BELOW top printed sheet by at least 1.2mm -> crisp subtle fanned page edge only!
                z = _page_z(u, v) - 0.0014
                row_l.append(bm_lf.verts.new((x, y, z)))
            lg.append(row_l)
        for iy in range(lny):
            for ix in range(lnx):
                f = bm_lf.faces.new((lg[iy][ix], lg[iy][ix + 1], lg[iy + 1][ix + 1], lg[iy + 1][ix]))
                f.smooth = True
        bmesh.ops.recalc_face_normals(bm_lf, faces=bm_lf.faces)
        bm_lf.to_mesh(lf_mesh)
        bm_lf.free()
        lf_obj.data.materials.append(mats["paper"])
        mod_lt = lf_obj.modifiers.new("LeafThick", "SOLIDIFY")
        mod_lt.thickness = 0.00028
        lf_obj.parent = root

    # 4. Real Flat Woven Satin Dovetail Bookmark Ribbon gliding strictly ABOVE the spine crease (ZERO poke-through!)
    rib_mesh = bpy.data.meshes.new("Journal_SatinRibbon")
    rib_obj = bpy.data.objects.new("Journal_SatinRibbon", rib_mesh)
    scene.collection.objects.link(rib_obj)
    bm_r = bmesh.new()
    rib_w = 0.0046
    # Centerline in journal local coordinates: rear spine -> smoothly along gutter strictly +0.6mm ABOVE page -> front drop -> desk curve!
    rib_pts = []
    # A) Inside center gutter from rear (+0.100) to front (-0.098)
    for k in range(18):
        t = k / 17.0
        ry = 0.099 - t * 0.197
        rx = 0.0022 * math.sin(t * math.pi * 1.15)
        u_r = rx / W_P + 0.5
        v_r = ry / D_P + 0.5
        rz = _page_z(u_r, v_r) + 0.0007
        rib_pts.append((rx, ry, rz))
    # B) Gentle waterfall drape over front cut edge down onto oak desk (`z = 0.0008`), curving gracefully forward-right!
    rib_pts.extend([
        (0.003, -0.103, 0.0110),
        (0.006, -0.108, 0.0062),
        (0.012, -0.116, 0.0014),
        (0.022, -0.128, 0.0008),
        (0.036, -0.141, 0.0008),
        (0.052, -0.151, 0.0009),
        (0.068, -0.157, 0.0010),
    ])
    rib_rows = []
    for idx_r, (rx, ry, rz) in enumerate(rib_pts):
        if idx_r < len(rib_pts) - 1:
            dx = rib_pts[idx_r + 1][0] - rx
            dy = rib_pts[idx_r + 1][1] - ry
        else:
            dx = rx - rib_pts[idx_r - 1][0]
            dy = ry - rib_pts[idx_r - 1][1]
        dlen = max(1e-5, math.hypot(dx, dy))
        px_n, py_n = -dy / dlen, dx / dlen  # Perpendicular width vector in XY plane
        hw = rib_w * 0.5
        rib_rows.append((
            bm_r.verts.new((rx - px_n * hw, ry - py_n * hw, rz)),
            bm_r.verts.new((rx, ry, rz + 0.0002)),
            bm_r.verts.new((rx + px_n * hw, ry + py_n * hw, rz)),
        ))
    for i in range(len(rib_rows) - 1):
        r0, r1 = rib_rows[i], rib_rows[i + 1]
        f1 = bm_r.faces.new((r0[0], r0[1], r1[1], r1[0]))
        f2 = bm_r.faces.new((r0[1], r0[2], r1[2], r1[1]))
        f1.smooth = True
        f2.smooth = True
    # Classic notched dovetail ribbon cut at tail end!
    last_r = rib_rows[-1]
    end_dir = Vector((rib_pts[-1][0] - rib_pts[-2][0], rib_pts[-1][1] - rib_pts[-2][1], 0.0)).normalized()
    v_tl = bm_r.verts.new(last_r[0].co + end_dir * 0.0045)
    v_tr = bm_r.verts.new(last_r[2].co + end_dir * 0.0045)
    v_notch = bm_r.verts.new(last_r[1].co + end_dir * 0.0012)
    bm_r.faces.new((last_r[0], last_r[1], v_notch, v_tl)).smooth = True
    bm_r.faces.new((last_r[1], last_r[2], v_tr, v_notch)).smooth = True
    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces)
    bm_r.to_mesh(rib_mesh)
    bm_r.free()
    rib_obj.data.materials.append(mats["ribbon"])
    mod_rt = rib_obj.modifiers.new("RibThick", "SOLIDIFY")
    mod_rt.thickness = 0.00045
    rib_obj.parent = root

    # 5. Museum-Grade Classic Cigar-Profile Lacquer & 14K Gold Fountain Pen (uncapped, resting naturally across right page!)
    pen = bpy.data.objects.new("Hero_FountainPen", None)
    scene.collection.objects.link(pen)
    pen.parent = root
    # Rest cleanly on gentle crest of right page (`x=0.056, y=-0.006`, z = page_z + barrel radius 0.0060)
    pen_z = _page_z(0.056 / W_P + 0.5, -0.006 / D_P + 0.5) + 0.0058
    pen.location = Vector((0.056, -0.006, pen_z))
    # Ry(-pi/2) puts local +X (gold nib top) strictly UP (+Z) & local -X (black feed) DOWN (-Z); Rz(pi-0.46) aims nib upper-left!
    pen.rotation_euler = Euler((0.0, -math.pi / 2 + 0.015, math.pi - 0.46), "XYZ")

    # Smooth 44-segment lathe-turned Montblanc-style cigar barrel (`z = +0.068` domed tail -> `z = -0.036` front grip edge)
    barrel_prof = [
        (0.0003,  0.068),
        (0.0028,  0.0665),
        (0.0045,  0.062),
        (0.0056,  0.052),
        (0.0063,  0.034),
        (0.0065,  0.012),
        (0.0062, -0.006),  # Barrel step before threads
        (0.0056, -0.009),
        (0.0055, -0.014),  # Concave sculpted finger grip section!
        (0.0047, -0.024),
        (0.0045, -0.031),
        (0.0049, -0.0345), # Front flared finger stop lip
        (0.0042, -0.0365),
    ]
    _add_lathe(scene, "Pen_CigarBarrel", barrel_prof, (0, 0, 0), mats["lacquer"], segs=44, parent=pen)
    # Refined brushed-gold barrel trim ring + delicate section ring + tail finial accent
    _add_cyl(scene, "Pen_MidGoldRing", 0.00635, 0.00635, 0.0022, (0, 0, -0.0075), mats["brass"], verts=36, parent=pen)
    _add_cyl(scene, "Pen_SectionGoldRing", 0.00495, 0.00495, 0.0014, (0, 0, -0.0342), mats["brass"], verts=32, parent=pen)
    _add_cyl(scene, "Pen_TailGoldRing", 0.0047, 0.0044, 0.0014, (0, 0, 0.0605), mats["brass"], verts=32, parent=pen)

    # Stepped matte-black ribbed ebonite ink feed underneath the nib (local -X is underside when rot_y = +pi/2!)
    feed_prof = [
        (0.0034, -0.035), (0.0033, -0.042), (0.0028, -0.049), (0.0016, -0.055), (0.0005, -0.0575),
    ]
    _add_lathe(scene, "Pen_EboniteFeed", feed_prof, (-0.0007, 0, 0), mats["dark_vent"], segs=20, parent=pen)

    # Genuine curved-sheet stamped 14K gold fountain pen nib (`z = -0.035` -> `-0.060`, facing upward `+X` in local frame!)
    nib_mesh = bpy.data.meshes.new("Pen_GoldNib")
    nib_obj = bpy.data.objects.new("Pen_GoldNib", nib_mesh)
    scene.collection.objects.link(nib_obj)
    bm_n = bmesh.new()
    # Profile along nib length: (z_pos, half_width, arch_radius_x, tip_drop_x)
    nib_stations = [
        (-0.0350, 0.0032, 0.0036,  0.0004),  # Seated inside grip section
        (-0.0405, 0.0038, 0.0038,  0.0006),  # Broad nib shoulders
        (-0.0465, 0.0041, 0.0038,  0.0005),  # Widest classic nib wing!
        (-0.0525, 0.0024, 0.0032,  0.0001),  # Smooth taper into tines
        (-0.0575, 0.0010, 0.0022, -0.0004),  # Fine nib tines
        (-0.0605, 0.00035, 0.0014, -0.0007), # Iridium writing point!
    ]
    n_cols = 8
    n_rows_v = []
    for nz_p, hw, ar, xoff in nib_stations:
        row_n = []
        for ic in range(n_cols + 1):
            t = (ic / n_cols) * 2.0 - 1.0  # -1 left wing -> +1 right wing
            ang_c = t * 0.72
            ny_p = math.sin(ang_c) * hw * 1.38
            nx_p = xoff + math.cos(ang_c) * ar * 0.85
            row_n.append(bm_n.verts.new((nx_p, ny_p, nz_p)))
        n_rows_v.append(row_n)
    for ir in range(len(n_rows_v) - 1):
        for ic in range(n_cols):
            f = bm_n.faces.new((n_rows_v[ir][ic], n_rows_v[ir][ic + 1], n_rows_v[ir + 1][ic + 1], n_rows_v[ir + 1][ic]))
            f.smooth = True
    bmesh.ops.recalc_face_normals(bm_n, faces=bm_n.faces)
    bm_n.to_mesh(nib_mesh)
    bm_n.free()
    nib_obj.data.materials.append(mats["brass"])
    mod_nt = nib_obj.modifiers.new("NibThick", "SOLIDIFY")
    mod_nt.thickness = 0.00045
    nib_obj.parent = pen
    # Fine engraved dark center tine slit & tiny breather dot on top of gold nib!
    _add_box(scene, "Pen_NibSlit", (0.0004, 0.00025, 0.014), (0.0034, 0.0, -0.053), mats["dark_vent"], rot=(0.0, -0.08, 0.0), parent=pen)

    # 6. Casual Unposted Matching Fountain Pen Cap resting on the upper-right margin of the open journal!
    cap = bpy.data.objects.new("Hero_FountainPenCap", None)
    scene.collection.objects.link(cap)
    cap.parent = root
    cap_z = _page_z(0.082 / W_P + 0.5, 0.062 / D_P + 0.5) + 0.0068
    cap.location = Vector((0.082, 0.062, cap_z))
    # Ry(-pi/2) puts local +X (gold teardrop pocket clip!) gleaming straight UP (+Z)!
    cap.rotation_euler = Euler((0.0, -math.pi / 2, math.pi - 0.14), "XYZ")
    cap_prof = [
        (0.0066, -0.028), (0.0074, -0.025), (0.0074, 0.012),
        (0.0066,  0.024), (0.0046,  0.029), (0.0004, 0.031),
    ]
    _add_lathe(scene, "PenCap_Body", cap_prof, (0, 0, 0), mats["lacquer"], segs=36, parent=cap)
    # Twin classical gold cap bands near open mouth
    _add_cyl(scene, "PenCap_Band1", 0.00755, 0.00755, 0.0028, (0, 0, -0.021), mats["brass"], verts=32, parent=cap)
    _add_cyl(scene, "PenCap_Band2", 0.00750, 0.00750, 0.0010, (0, 0, -0.017), mats["brass"], verts=32, parent=cap)
    # Slim arched gold pocket clip + teardrop clip finial ball!
    _add_cyl(scene, "PenCap_ClipRing", 0.0064, 0.0060, 0.0024, (0, 0, 0.024), mats["brass"], verts=28, parent=cap)
    _add_box(scene, "PenCap_ClipArm", (0.0014, 0.0024, 0.040), (0.0086, 0.0, 0.004), mats["brass"], bevel=0.0004, parent=cap)
    _add_cyl(scene, "PenCap_ClipDrop", 0.0018, 0.0018, 0.0036, (0.0078, 0.0, -0.016), mats["brass"], verts=14, rot=(0, math.pi / 2, 0), parent=cap)
    return root


def build_stoneware_mug(scene, pos, mats):
    """Hand-thrown warm matte speckled stoneware coffee mug on cork coaster with glossy dark coffee."""
    root = bpy.data.objects.new("Hero_Mug_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)

    # Cork coaster sits slightly off-center under mug (natural human gesture!)
    _add_cyl(scene, "Mug_Coaster", 0.054, 0.056, 0.0052, (0.005, -0.004, 0.0026), mats["cork"], verts=36, parent=root)

    prof = [
        (0.001, 0.0055), (0.034, 0.0055), (0.038, 0.014), (0.0415, 0.045),
        (0.042, 0.090), (0.0405, 0.097), (0.0368, 0.097), (0.0355, 0.086),
        (0.0330, 0.018), (0.001, 0.018),
    ]
    _add_lathe(scene, "Mug_Body", prof, (0, 0, 0), mats["ceramic"], segs=44, parent=root)

    pts = [
        (pos[0] - 0.039, pos[1], 0.080),
        (pos[0] - 0.064, pos[1], 0.076),
        (pos[0] - 0.068, pos[1], 0.047),
        (pos[0] - 0.060, pos[1], 0.028),
        (pos[0] - 0.038, pos[1], 0.023),
    ]
    _add_cable(scene, "Mug_Handle", pts, 0.0055, mats["ceramic"])
    _add_cyl(scene, "Mug_Coffee", 0.0358, 0.0358, 0.002, (0, 0, 0.083), mats["coffee"], verts=36, parent=root)
    return root


def build_pen_cup_and_stationery(scene, pos, mats):
    """Artisan hand-thrown fluted espresso-stoneware pen tumbler holding 5 uneven drafting pencils + solid brass ruler."""
    root = bpy.data.objects.new("Hero_PenCup_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)

    # Fluted artisanal handmade stoneware tumbler (24 soft vertical pottery ribs!)
    prof = [(0.001, 0.0), (0.033, 0.0), (0.036, 0.012), (0.037, 0.094), (0.0345, 0.098), (0.032, 0.094), (0.030, 0.010), (0.001, 0.010)]
    mesh_pc = bpy.data.meshes.new("PenCup_FlutedBody")
    obj_pc = bpy.data.objects.new("PenCup_FlutedBody", mesh_pc)
    scene.collection.objects.link(obj_pc)
    bm = bmesh.new()
    segs = 72
    rings = []
    for ri, (r, z) in enumerate(prof):
        ring = []
        is_outer = (ri in (2, 3))
        for s in range(segs):
            a = 2 * math.pi * s / segs
            flute = (0.0014 * math.cos(a * 24.0)) if is_outer else 0.0
            ring.append(bm.verts.new((math.cos(a) * (r + flute), math.sin(a) * (r + flute), z)))
        rings.append(ring)
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            f = bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
            f.smooth = True
    bm.to_mesh(mesh_pc)
    bm.free()
    obj_pc.data.materials.append(mats["ceramic_dark"])
    obj_pc.parent = root

    pencil_specs = [
        (-0.012, 0.008, 0.165, (0.14, -0.18, 0.2)),
        (0.010, -0.006, 0.155, (-0.16, 0.12, 0.8)),
        (-0.004, -0.012, 0.172, (-0.12, -0.14, 1.4)),
        (0.014, 0.010, 0.148, (0.18, 0.15, 2.1)),
        (0.002, 0.005, 0.160, (0.08, -0.09, 0.5)),
    ]
    for idx, (px, py, plen, rot) in enumerate(pencil_specs):
        pgrp = bpy.data.objects.new(f"Pencil_{idx}", None)
        scene.collection.objects.link(pgrp)
        pgrp.parent = root
        pgrp.location = Vector((px, py, 0.080))
        pgrp.rotation_euler = Euler(rot, "XYZ")
        _add_cyl(scene, f"Pencil_Body_{idx}", 0.0035, 0.0035, plen * 0.78, (0, 0, 0), mats["walnut"] if idx % 2 == 0 else mats["brass"], verts=6, parent=pgrp)
        _add_cyl(scene, f"Pencil_TipWood_{idx}", 0.0035, 0.0012, 0.013, (0, 0, plen * 0.39 + 0.0065), mats["paper"], verts=10, parent=pgrp)
        _add_cyl(scene, f"Pencil_TipGraphite_{idx}", 0.0012, 0.00025, 0.006, (0, 0, plen * 0.39 + 0.016), mats["dark_vent"], verts=10, parent=pgrp)
        _add_cyl(scene, f"Pencil_Ferrule_{idx}", 0.0037, 0.0037, 0.012, (0, 0, -plen * 0.39 - 0.006), mats["brass"], verts=12, parent=pgrp)

    _add_box(scene, "PenCup_BrassRuler", (0.017, 0.0022, 0.172), (-0.014, -0.005, 0.090), mats["brass"], bevel=0.0005, rot=(0.12, -0.14, 0.35), parent=root)
    return root


def build_correspondence_folio(scene, pos, rot_z, mats):
    """Casually staggered stack of naturally wavy & corner-curled warm cream sheets in front-right foreground."""
    root = bpy.data.objects.new("Hero_Folio_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0, 0, rot_z), "XYZ")

    _add_curled_paper(scene, "Folio_Sheet0", 0.205, 0.268, (-0.008, 0.006, 0.0005), mats["kraft_paper"], rot=(0, 0, -0.075), parent=root, curl_amp=0.0020, seed=1.2)
    _add_curled_paper(scene, "Folio_Sheet1", 0.205, 0.268, (0.006, -0.004, 0.0022), mats["paper"], rot=(0, 0, 0.055), parent=root, curl_amp=0.0024, seed=2.7)
    _add_curled_paper(scene, "Folio_TopSheet", 0.205, 0.268, (0.0, 0.0, 0.0040), mats["folio"], rot=(0, 0, 0.0), parent=root, curl_amp=0.0038, seed=5.4)
    return root


def build_nixie_tube_clock(scene, pos, rot_z, mats, add_light_fn):
    """Artisan hand-rubbed Walnut × Brushed-Brass 4-Tube IN-14 Nixie Tube Desk Clock (`22 : 08`):
    - Chamfered solid deep-walnut trapezoidal housing with inlaid brass deck plate, tiny brass feet & side rotary knob
    - 4 real transparent borosilicate glass vacuum cylinders with domed exhaust pips, brass socket collars,
      internal glowing 2200K warm neon-orange cathode filaments (`2`, `2`, `0`, `8`) & twin neon colon bulbs
    - Casts a gentle, cozy 2200K warm amber candlelight micro-glow (`L_NixieGlow`) that stays LIT in Lamps-OFF!"""
    root = bpy.data.objects.new("Hero_NixieClock_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0.0, 0.0, rot_z), "XYZ")

    wl = mats["walnut"]
    br = mats["brass"]
    dv = mats["dark_vent"]
    gl = mats["display_glass"]

    # 1. Tiny brass micro-feet + warm beveled deep-walnut wooden enclosure + brushed-brass top plate
    for fx in [-0.052, 0.052]:
        for fy in [-0.016, 0.016]:
            _add_cyl(scene, f"Nixie_Foot_{fx:.3f}_{fy:.3f}", 0.0045, 0.0055, 0.0035, (fx, fy, 0.0018), br, verts=16, parent=root)
    _add_box(scene, "Nixie_WoodBase", (0.128, 0.044, 0.023), (0, 0, 0.0145), wl, bevel=0.0035, bevel_seg=4, parent=root)
    _add_box(scene, "Nixie_BrassDeck", (0.120, 0.036, 0.0028), (0, 0, 0.0265), br, bevel=0.0008, parent=root)
    # Minimalist engraved brass front badge + right-side knurled brass time-set knob
    _add_box(scene, "Nixie_FrontPlaque", (0.024, 0.0018, 0.0048), (0, -0.0222, 0.0145), br, bevel=0.0004, parent=root)
    _add_cyl(scene, "Nixie_SideKnob", 0.0052, 0.0052, 0.007, (0.066, 0.0, 0.015), br, verts=20, rot=(0, math.pi / 2, 0), parent=root)

    # 2. Four authentic transparent glass IN-14 Nixie Tubes (`2`, `2`, `0`, `8`)!
    tube_specs = [
        (-0.044, "nixie_2"),
        (-0.017, "nixie_2"),
        ( 0.017, "nixie_0"),
        ( 0.044, "nixie_8"),
    ]
    z_deck = 0.0278
    for ti, (tx, mat_key) in enumerate(tube_specs):
        # Stepped brass tube socket collar & dark ceramic insulator ring
        _add_cyl(scene, f"Nixie_SocketBrass_{ti}", 0.0108, 0.0100, 0.0055, (tx, 0, z_deck + 0.0028), br, verts=26, parent=root)
        _add_cyl(scene, f"Nixie_SocketInner_{ti}", 0.0086, 0.0086, 0.0025, (tx, 0, z_deck + 0.0062), dv, verts=22, parent=root)
        # Subtle dark metal cathode/anode stem neatly behind the glowing numeral (`y=+0.0028, r=0.0038` -> clears `y=-0.0050` digit!)
        _add_cyl(scene, f"Nixie_BackCage_{ti}", 0.0038, 0.0038, 0.026, (tx, 0.0028, z_deck + 0.022), dv, verts=16, parent=root)
        # Glowing 2200K plasma filament digit plane floating cleanly IN FRONT of cathode post inside the clear glass bulb!
        d_p = _add_plane(scene, f"Nixie_Digit_{ti}", 0.0148, 0.0265, (tx, -0.0046, z_deck + 0.024), mats[mat_key], rot=(math.pi / 2, 0, 0), parent=root)
        d_p.visible_shadow = False
        # Transparent borosilicate glass vacuum cylinder + domed top + tiny classic blown-glass exhaust tip!
        glass_prof = [
            (0.0094, z_deck + 0.005),
            (0.0094, z_deck + 0.036),
            (0.0086, z_deck + 0.0405),
            (0.0058, z_deck + 0.0432),
            (0.0022, z_deck + 0.0445),
            (0.0012, z_deck + 0.0485),  # Classic glass vacuum exhaust pip!
            (0.0002, z_deck + 0.0492),
        ]
        g_tube = _add_lathe(scene, f"Nixie_Glass_{ti}", glass_prof, (tx, 0, 0), gl, segs=28, parent=root)
        g_tube.visible_shadow = False

    # 3. Twin miniature glass neon separator colon bulbs between hour & minute pairs!
    _add_cyl(scene, "Nixie_ColonBase", 0.0038, 0.0034, 0.004, (0, 0, z_deck + 0.002), br, verts=14, parent=root)
    g_col = _add_cyl(scene, "Nixie_ColonGlass", 0.0032, 0.0030, 0.028, (0, 0, z_deck + 0.017), gl, verts=16, parent=root)
    g_col.visible_shadow = False
    for ci, cz in enumerate([z_deck + 0.016, z_deck + 0.027]):
        _add_cyl(scene, f"Nixie_ColonDot_{ci}", 0.0016, 0.0016, 0.0020, (0, -0.0006, cz), mats["amber_led"], verts=12, rot=(math.pi / 2, 0, 0), parent=root)

    # Real cozy warm 2200K Nixie candlelight micro-glow right in front of the 4 tubes (stays ON in Lamps-OFF!)
    world_rot = Euler((0, 0, rot_z), "XYZ").to_matrix()
    glow_w = Vector(pos) + world_rot @ Vector((0.0, -0.032, 0.052))
    nixie_light = add_light_fn("L_NixieClockGlow", "POINT", tuple(glow_w), energy=0.35, color=(1.0, 0.44, 0.10), size=0.028)
    return root, nixie_light


def build_desk_clock(scene, pos, rot_z, mats):
    """Legacy wrapper retained for compatibility."""
    root = bpy.data.objects.new("Hero_Clock_Root", None)
    scene.collection.objects.link(root)
    return root


def build_linen_seat_cushion(scene, pos, rot_z, mat, w=0.39, d=0.37, h=0.042):
    """Plump, softly wrinkled woven linen seat cushion resting naturally on the home wooden desk chair!"""
    mesh = bpy.data.meshes.new("DeskChair_SeatCushion")
    obj = bpy.data.objects.new("DeskChair_SeatCushion", mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Superellipse square pillow shape with soft sitting indentation & subtle cloth creases!
        r2 = max(1e-5, x * x + y * y)
        sq = 1.0 / (max(abs(x), abs(y), 1e-4) / math.sqrt(r2))
        sx = x * (0.78 + 0.22 * sq) * (w * 0.5)
        sy = y * (0.78 + 0.22 * sq) * (d * 0.5)
        # Flat bottom, gently puffed top with lived-in center dimple & diagonal fabric wrinkle
        rad = math.hypot(x, y)
        dimple = -0.008 * math.exp(-rad * rad * 3.8)
        wrinkle = 0.0018 * math.sin(x * 9.0 + y * 6.5) * (1.0 - min(1.0, rad))
        if z > 0:
            sz = (z ** 0.72) * h + dimple + wrinkle
        else:
            sz = z * (h * 0.28)
        v.co = Vector((sx, sy, sz + h * 0.28))
    uv_l = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        f.smooth = True
        for loop in f.loops:
            co = loop.vert.co
            loop[uv_l].uv = (co.x * 3.0, co.y * 3.0)
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    obj.location = Vector(pos)
    obj.rotation_euler = Euler((0.0, 0.0, rot_z), "XYZ")
    return obj


def build_lamp_shade_rolled_lip(scene, shade_pos, shade_rot, r_bot, depth, mat):
    """Delicate 2.6mm rolled metal rim hugging the bottom lip of the copper desk lamp shade (eliminates razor-thin shell edge!)."""
    mesh = bpy.data.meshes.new("Lamp_ShadeRolledLip")
    obj = bpy.data.objects.new("Lamp_ShadeRolledLip", mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()
    seg_u, seg_v = 56, 14
    r_maj, r_min = r_bot - 0.0012, 0.0026
    z_lip = -depth * 0.5
    rings = []
    for i in range(seg_u):
        a = 2.0 * math.pi * i / seg_u
        ca, sa = math.cos(a), math.sin(a)
        row = []
        for j in range(seg_v):
            b = 2.0 * math.pi * j / seg_v
            rc = r_maj + r_min * math.cos(b)
            zc = z_lip + r_min * math.sin(b)
            row.append(bm.verts.new((rc * ca, rc * sa, zc)))
        rings.append(row)
    for i in range(seg_u):
        r0, r1 = rings[i], rings[(i + 1) % seg_u]
        for j in range(seg_v):
            j2 = (j + 1) % seg_v
            f = bm.faces.new((r0[j], r1[j], r1[j2], r0[j2]))
            f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    obj.data.materials.append(mat)
    obj.location = Vector(shade_pos)
    obj.rotation_euler = Euler(shade_rot, "XYZ")
    return obj


def build_curved_lamp_sticky_note(scene, shade_pos, shade_rot, mat, r_bot=0.102, r_top=0.036, depth=0.150):
    """Casually stuck butter-cream handwritten sticky note conforming mathematically to the conical surface
    of the copper desk lamp shade, with top adhesive hugging the metal and lower-right corner curling out softly!"""
    mesh = bpy.data.meshes.new("Lamp_StickyNote")
    obj = bpy.data.objects.new("Lamp_StickyNote", mesh)
    scene.collection.objects.link(obj)
    bm = bmesh.new()

    nx, nv = 16, 16
    note_w = 0.048
    note_h = 0.048
    theta_ctr = -math.pi * 0.5 + 0.14   # Front-camera-facing outer face of tilted cone!
    z_ctr = -0.010                      # Just below mid-height of 15cm cone (matches user red box!)
    skew = -0.075                       # Subtle casual human tilt (~4.3 deg)
    cs, sn = math.cos(skew), math.sin(skew)
    slope_cos = depth / math.hypot(depth, r_bot - r_top)

    grid = []
    for iv in range(nv + 1):
        v = iv / nv  # 0 bottom -> 1 top (adhesive edge!)
        row = []
        for ix in range(nx + 1):
            u = ix / nx  # 0 left -> 1 right
            lx = (u - 0.5) * note_w
            lz = (v - 0.5) * note_h
            # Slight casual hand-stuck skew in tangent plane
            sx = lx * cs - lz * sn
            sz = lx * sn + lz * cs

            z_c = z_ctr + sz * slope_cos
            t_cone = max(0.0, min(1.0, (z_c + depth * 0.5) / depth))
            r_c = r_bot + (r_top - r_bot) * t_cone
            theta = theta_ctr + sx / max(0.030, r_c)

            # Top strip hugs metal tightly (+1.1mm clear), bottom-right peels organically (+4.2mm) casting a crisp soft shadow!
            peel_v = (1.0 - v) ** 1.75
            peel_u = 0.35 + 0.65 * (u ** 1.45)
            ripple = 0.0005 * math.sin(u * 5.2 + v * 3.6) * (1.0 - v)
            r_out = r_c + 0.0012 + 0.0044 * peel_v * peel_u + ripple

            x = r_out * math.cos(theta)
            y = r_out * math.sin(theta)
            row.append(bm.verts.new((x, y, z_c)))
        grid.append(row)

    uv_l = bm.loops.layers.uv.new("UVMap")
    for iv in range(nv):
        for ix in range(nx):
            f = bm.faces.new((grid[iv][ix], grid[iv][ix + 1], grid[iv + 1][ix + 1], grid[iv + 1][ix]))
            f.smooth = True
            for loop in f.loops:
                # Assign exact (u, v) by locating vertex index back or direct corner UV
                pass
            u0, u1 = ix / nx, (ix + 1) / nx
            v0, v1 = iv / nv, (iv + 1) / nv
            for loop, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                loop[uv_l].uv = uv
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj.data.materials.append(mat)
    mod = obj.modifiers.new("NoteThick", "SOLIDIFY")
    mod.thickness = 0.0005
    mod.offset = 1.0
    obj.location = Vector(shade_pos)
    obj.rotation_euler = Euler(shade_rot, "XYZ")
    return obj


def build_blackberry_pink_keyboard(scene, pos, rot_z, mats):
    """Custom 75% Blackberry-Pink Gradient mechanical keyboard (`media_1796897745448_c859d3b3.jpg`):
    - Sleek anodized matte dark-charcoal CNC frame with 5.8° ergonomic typing rake & recessed switch plate
    - Top-right brushed-silver pill module housing a glowing `96% 2.4G` mini OLED screen + knurled rotary volume knob
    - 81 individually sculpted tapered concave-top PBT keycaps transitioning cleanly row-by-row from
      blackberry charcoal -> deep plum -> dusky mulberry -> smoky berry rose -> petal pink -> pale sakura blush!
    - Paired with a smooth high-density braided coiled aviator cable tucking cleanly under the walnut monitor shelf!"""
    root = bpy.data.objects.new("Hero_BlackberryKB_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0.0, 0.0, rot_z), "XYZ")

    # Tilted keyboard body assembly (+0.10 rad around +X lifts rear +Y upward into authentic typing angle!)
    tilt = bpy.data.objects.new("KB_TiltAssembly", None)
    scene.collection.objects.link(tilt)
    tilt.parent = root
    tilt.location = Vector((0.0, 0.0, 0.0095))
    tilt.rotation_euler = Euler((0.095, 0.0, 0.0), "XYZ")

    ch = mats["mon_chassis"]
    dv = mats["dark_vent"]
    sv = mats["bike_silver"]
    m_caps = mats["kb_blackberry_caps"]
    m_oled = mats["kb_mini_oled"]

    PITCH = 0.01905
    INNER_W = 16.0 * PITCH          # 0.3048 m
    INNER_D = 6.22 * PITCH          # 0.1185 m (6 rows + small F-row breathing gap!)
    BEZEL_X = 0.0105
    BEZEL_Y = 0.0095
    CASE_W = INNER_W + BEZEL_X * 2  # ~0.326 m
    CASE_D = INNER_D + BEZEL_Y * 2  # ~0.1375 m
    CASE_H = 0.0165

    # 1. Sleek rounded dark-charcoal CNC aluminum chassis + dark recessed switch plate well
    _add_box(scene, "KB_ChassisBot", (CASE_W - 0.006, CASE_D - 0.006, 0.006), (0.0, 0.0, -CASE_H * 0.5 + 0.002), dv, bevel=0.0025, parent=tilt)
    _add_box(scene, "KB_ChassisMain", (CASE_W, CASE_D, CASE_H), (0.0, 0.0, 0.0), ch, bevel=0.0046, bevel_seg=4, parent=tilt)
    # Recessed switch plate slightly below top rim so keycaps sit cleanly inside dark shadow bezel
    Z_PLATE = CASE_H * 0.5 - 0.0012
    _add_box(scene, "KB_SwitchPlate", (INNER_W + 0.003, INNER_D + 0.003, 0.002), (0.0, 0.0, Z_PLATE), dv, parent=tilt)

    # 2. Exact 75% 6-Row Keycap Layout (1:1 synchronized with `make_blackberry_keyboard_textures` UV atlas!)
    KB_ROWS = [
        [("ESC", 1.0, 0.0), ("F1", 1.0, 1.25), ("F2", 1.0, 2.25), ("F3", 1.0, 3.25), ("F4", 1.0, 4.25),
         ("F5", 1.0, 5.50), ("F6", 1.0, 6.50), ("F7", 1.0, 7.50), ("F8", 1.0, 8.50),
         ("F9", 1.0, 9.75), ("F10", 1.0, 10.75), ("DEL", 1.0, 11.75)],
        [("~", 1.0, 0.0), ("1", 1.0, 1.0), ("2", 1.0, 2.0), ("3", 1.0, 3.0), ("4", 1.0, 4.0),
         ("5", 1.0, 5.0), ("6", 1.0, 6.0), ("7", 1.0, 7.0), ("8", 1.0, 8.0), ("9", 1.0, 9.0),
         ("0", 1.0, 10.0), ("-", 1.0, 11.0), ("=", 1.0, 12.0), ("BKSP", 2.0, 13.0), ("HOME", 1.0, 15.0)],
        [("TAB", 1.5, 0.0), ("Q", 1.0, 1.5), ("W", 1.0, 2.5), ("E", 1.0, 3.5), ("R", 1.0, 4.5),
         ("T", 1.0, 5.5), ("Y", 1.0, 6.5), ("U", 1.0, 7.5), ("I", 1.0, 8.5), ("O", 1.0, 9.5),
         ("P", 1.0, 10.5), ("[", 1.0, 11.5), ("]", 1.0, 12.5), ("\\", 1.5, 13.5), ("PGUP", 1.0, 15.0)],
        [("CAPS", 1.75, 0.0), ("A", 1.0, 1.75), ("S", 1.0, 2.75), ("D", 1.0, 3.75), ("F", 1.0, 4.75),
         ("G", 1.0, 5.75), ("H", 1.0, 6.75), ("J", 1.0, 7.75), ("K", 1.0, 8.75), ("L", 1.0, 9.75),
         (";", 1.0, 10.75), ("'", 1.0, 11.75), ("ENTER", 2.25, 12.75), ("PGDN", 1.0, 15.0)],
        [("SHIFT", 2.25, 0.0), ("Z", 1.0, 2.25), ("X", 1.0, 3.25), ("C", 1.0, 4.25), ("V", 1.0, 5.25),
         ("B", 1.0, 6.25), ("N", 1.0, 7.25), ("M", 1.0, 8.25), (",", 1.0, 9.25), (".", 1.0, 10.25),
         ("/", 1.0, 11.25), ("SHIFT", 1.75, 12.25), ("^", 1.0, 14.0), ("END", 1.0, 15.0)],
        [("CTRL", 1.25, 0.0), ("WIN", 1.25, 1.25), ("ALT", 1.25, 2.50), ("", 6.25, 3.75),
         ("ALT", 1.0, 10.0), ("FN", 1.0, 11.0), ("CTRL", 1.0, 12.0),
         ("<", 1.0, 13.0), ("v", 1.0, 14.0), (">", 1.0, 15.0)],
    ]

    # Build ALL 81 sculpted frustum keycaps into one ultra-clean shared mesh (zero viewport clutter & fast GLB!)
    kc_mesh = bpy.data.meshes.new("KB_BlackberryKeycaps")
    kc_obj = bpy.data.objects.new("KB_BlackberryKeycaps", kc_mesh)
    scene.collection.objects.link(kc_obj)
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")

    # Row Y centers: row 0 (F-row) at rear (+Y), row 5 (spacebar) at front (-Y)
    row_ys = [
        ( 2.61) * PITCH,
        ( 1.44) * PITCH,
        ( 0.44) * PITCH,
        (-0.56) * PITCH,
        (-1.56) * PITCH,
        (-2.56) * PITCH,
    ]
    # Sculpted profile heights per row (subtle Cherry/XDA hybrid curvature!)
    row_hs = [0.0086, 0.0082, 0.0076, 0.0074, 0.0078, 0.0082]

    for ri, row in enumerate(KB_ROWS):
        yc = row_ys[ri]
        kh = row_hs[ri]
        # PIL row 0 is top of image -> Blender UV v in [5/6, 1.0]; row 5 is bottom -> v in [0, 1/6]
        v_top = 1.0 - ri / 6.0
        v_bot = 1.0 - (ri + 1) / 6.0
        # Safe solid-color margin UV inside row for keycap walls (zero legend letters ever wrap onto skirts!)
        v_wall = v_bot + 0.012
        for label, wu, ux in row:
            xc = -INNER_W * 0.5 + (ux + wu * 0.5) * PITCH
            bw = wu * PITCH - 0.0014
            bd = PITCH - 0.0014
            tw = max(0.009, bw - 0.0038)
            td = max(0.009, bd - 0.0038)
            z0 = Z_PLATE + 0.0005
            z1 = z0 + kh

            # 4 base skirt verts + 4 rounded-top bevel shoulder verts + 4 concave inner top dish verts
            b0 = bm.verts.new((xc - bw * 0.5, yc - bd * 0.5, z0))
            b1 = bm.verts.new((xc + bw * 0.5, yc - bd * 0.5, z0))
            b2 = bm.verts.new((xc + bw * 0.5, yc + bd * 0.5, z0))
            b3 = bm.verts.new((xc - bw * 0.5, yc + bd * 0.5, z0))

            s0 = bm.verts.new((xc - tw * 0.5, yc - td * 0.5, z1))
            s1 = bm.verts.new((xc + tw * 0.5, yc - td * 0.5, z1))
            s2 = bm.verts.new((xc + tw * 0.5, yc + td * 0.5, z1))
            s3 = bm.verts.new((xc - tw * 0.5, yc + td * 0.5, z1))

            # Subtle gentle ergonomic dish center (slight dip on top face!)
            vc = bm.verts.new((xc, yc, z1 - 0.0006))

            u0 = ux / 16.0 + 0.0022
            u1 = (ux + wu) / 16.0 - 0.0022
            u_mid = 0.5 * (u0 + u1)
            v0_c = v_bot + 0.012
            v1_c = v_top - 0.012
            v_mid = 0.5 * (v0_c + v1_c)
            u_wall = u0 + 0.0015  # Guaranteed solid color corner in cell (matches Enter tint too!)

            # 4 sloped keycap walls -> sample clean solid row PBT color (ZERO legend bleed!)
            for quad in [(b0, b1, s1, s0), (b1, b2, s2, s1), (b2, b3, s3, s2), (b3, b0, s0, s3)]:
                f = bm.faces.new(quad)
                f.smooth = True
                for lp in f.loops:
                    lp[uv_l].uv = (u_wall, v_wall)

            # 4 smooth dished top triangles mapped cleanly to keycap legend cell!
            top_tris = [
                ((s0, s1, vc), [(u0, v0_c), (u1, v0_c), (u_mid, v_mid)]),
                ((s1, s2, vc), [(u1, v0_c), (u1, v1_c), (u_mid, v_mid)]),
                ((s2, s3, vc), [(u1, v1_c), (u0, v1_c), (u_mid, v_mid)]),
                ((s3, s0, vc), [(u0, v1_c), (u0, v0_c), (u_mid, v_mid)]),
            ]
            for verts_t, uvs_t in top_tris:
                f = bm.faces.new(verts_t)
                f.smooth = True
                for lp, uv_val in zip(f.loops, uvs_t):
                    lp[uv_l].uv = uv_val

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(kc_mesh)
    bm.free()
    kc_obj.data.materials.append(m_caps)
    kc_obj.parent = tilt

    # 3. Iconic Top-Right Brushed-Silver Pill Module (Mini `96%` OLED Screen + Knurled Rotary Volume Knob!)
    mod_cx = -INNER_W * 0.5 + 14.52 * PITCH
    mod_cy = row_ys[0]
    mod_w = 2.92 * PITCH
    mod_d = PITCH + 0.0015
    _add_box(scene, "KB_SilverModule", (mod_w, mod_d, 0.0052), (mod_cx, mod_cy, Z_PLATE + 0.0026), sv, bevel=0.0018, bevel_seg=3, parent=tilt)
    # Recessed dark mini OLED display bezel & screen on left side of silver module
    oled_cx = mod_cx - 0.0095
    _add_box(scene, "KB_OledBezel", (0.030, 0.0135, 0.0015), (oled_cx, mod_cy, Z_PLATE + 0.0050), dv, bevel=0.0004, parent=tilt)
    _add_plane(scene, "KB_OledScreen", 0.0275, 0.0112, (oled_cx, mod_cy, Z_PLATE + 0.0060), m_oled, parent=tilt)
    # Sleek tactile dark-charcoal & silver rotary volume knob on right end of silver module!
    knob_cx = mod_cx + 0.0175
    _add_cyl(scene, "KB_KnobCollar", 0.0066, 0.0066, 0.0025, (knob_cx, mod_cy, Z_PLATE + 0.0055), sv, verts=28, parent=tilt)
    _add_cyl(scene, "KB_KnobBody", 0.0058, 0.0055, 0.0072, (knob_cx, mod_cy, Z_PLATE + 0.0092), ch, verts=28, parent=tilt)
    _add_cyl(scene, "KB_KnobCapRing", 0.0046, 0.0046, 0.0008, (knob_cx, mod_cy, Z_PLATE + 0.0130), sv, verts=24, parent=tilt)

    # 4. Ultra-Smooth High-Density Braided Coiled Aviator Cable (180 NURBS points — ZERO jagged polygons!)
    m_rot = Euler((0.0, 0.0, rot_z), "XYZ").to_matrix()
    def _w(lx, ly, lz):
        v = Vector(pos) + m_rot @ Vector((lx, ly, lz))
        return (v.x, v.y, v.z)

    # Smooth braided coiled cable sweeping right behind top-left USB-C port -> metallic GX16 aviator barrel -> under shelf!
    coil_pts = [_w(-0.105, 0.068, 0.014), _w(-0.105, 0.100, 0.007), _w(-0.095, 0.118, 0.009)]
    n_coil = 160
    turns = 16.5
    for i in range(n_coil + 1):
        t = i / n_coil
        ang = t * turns * 2.0 * math.pi
        lx = -0.090 + t * 0.140
        ly = 0.122 + math.cos(ang) * 0.0072
        lz = 0.0096 + math.sin(ang) * 0.0072
        coil_pts.append(_w(lx, ly, lz))
    coil_pts.extend([_w(0.058, 0.122, 0.0072), _w(0.092, 0.122, 0.0065)])

    cd = bpy.data.curves.new("KB_SmoothCoiledCable", type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = 0.0024
    cd.bevel_resolution = 4
    sp = cd.splines.new("NURBS")
    sp.points.add(len(coil_pts) - 1)
    for i, p in enumerate(coil_pts):
        sp.points[i].co = (p[0], p[1], p[2], 1.0)
    sp.use_endpoint_u = True
    sp.order_u = 4
    c_obj = bpy.data.objects.new("KB_SmoothCoiledCable", cd)
    scene.collection.objects.link(c_obj)
    c_obj.data.materials.append(mats["cable"])
    bpy.context.view_layer.objects.active = c_obj
    bpy.ops.object.select_all(action="DESELECT")
    c_obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    c_obj.select_set(False)
    for p in c_obj.data.polygons:
        p.use_smooth = True

    # Machined brushed-silver GX16 Aviator Connector inline behind keyboard!
    av_p = _w(0.088, 0.122, 0.0072)
    _add_cyl(scene, "KB_AviatorBarrel", 0.0062, 0.0062, 0.036, av_p, sv, verts=22, rot=(0.0, math.pi / 2, rot_z))
    _add_cyl(scene, "KB_AviatorRing", 0.0072, 0.0072, 0.007, av_p, mats["brass"], verts=22, rot=(0.0, math.pi / 2, rot_z))
    # Rear straight cable tail running smoothly under the walnut monitor shelf!
    tail_pts = [_w(0.106, 0.122, 0.0062), _w(0.132, 0.136, 0.0040), _w(0.126, 0.215, 0.0035), _w(0.095, 0.360, 0.0035)]
    _add_cable(scene, "KB_RearTailCable", tail_pts, 0.0024, mats["cable"])
    return root


def build_ergonomic_wireless_mouse(scene, pos, rot_z, mats):
    """Sculpted sleek matte soft-touch dark-charcoal ergonomic wireless mouse (MX Master / Keychron precision silhouette):
    contoured palm arch, sculpted thumb wing, genuine recessed scroll-wheel channel, crisp L/R click seam,
    dark-knurled wheel with silver trim rings, top DPI switch & brass thumb dial!"""
    root = bpy.data.objects.new("Hero_WirelessMouse_Root", None)
    scene.collection.objects.link(root)
    root.location = Vector(pos)
    root.rotation_euler = Euler((0.0, 0.0, rot_z), "XYZ")

    sh = mats.get("mouse_shell", mats["mon_chassis"])
    ch = mats["mon_chassis"]
    dv = mats["dark_vent"]
    sv = mats["bike_silver"]
    br = mats["brass"]

    # High-res sculpted matte soft-touch ergonomic shell (`6.6cm × 11.6cm × 3.2cm`) with real recessed scroll well & L/R seam!
    m_mesh = bpy.data.meshes.new("Mouse_ErgonomicShell")
    m_obj = bpy.data.objects.new("Mouse_ErgonomicShell", m_mesh)
    scene.collection.objects.link(m_obj)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    for v in bm.verts:
        nx, ny, nz = v.co.x, v.co.y, v.co.z
        thumb_wing = 0.0090 * max(0.0, -nx) * math.exp(-((ny + 0.04) / 0.54) ** 2) * max(0.0, 1.0 - max(0.0, nz) * 2.4)
        taper_front = 1.0 - 0.15 * max(0.0, ny)
        taper_rear = 1.0 - 0.10 * max(0.0, -ny - 0.25)
        x = nx * 0.0315 * taper_front * taper_rear - thumb_wing
        y = ny * 0.058
        if nz <= 0.0:
            z = max(0.0008, 0.0042 + nz * 0.0034)
        else:
            arch_profile = 1.0 - 0.50 * max(0.0, ny) ** 1.25 - 0.22 * max(0.0, -ny - 0.32) ** 1.4
            ergo_roll = 1.0 + 0.11 * (-nx) * (1.0 - abs(ny) * 0.5)
            z = 0.0042 + (nz ** 0.78) * 0.0278 * max(0.26, arch_profile) * ergo_roll
            # Sculpt authentic recessed center scroll-wheel trench & crisp L/R click paddle groove into top shell!
            well_x = math.exp(-((x / 0.0056) ** 2))
            well_y = math.exp(-(((y - 0.026) / 0.0145) ** 2))
            z -= 0.0048 * well_x * well_y * (nz ** 1.2)
            # Crisp split L/R button seam running cleanly from scroll well forward to mouse nose
            if y > 0.036:
                seam_x = math.exp(-((x / 0.0014) ** 2))
                z -= 0.0018 * seam_x * (nz ** 1.1)
            # Subtle finger-rest scoop on left & right click paddles
            paddle_y = math.exp(-(((y - 0.030) / 0.018) ** 2))
            paddle_lr = math.exp(-(((abs(x) - 0.0145) / 0.0075) ** 2))
            z -= 0.0012 * paddle_y * paddle_lr * (nz ** 1.2)
        v.co = Vector((x, y, z))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(m_mesh)
    bm.free()
    m_obj.data.materials.append(sh)
    mod = m_obj.modifiers.new("Subd", "SUBSURF")
    mod.levels = 1
    mod.render_levels = 1
    m_obj.parent = root

    # Flush dark recessed scroll-wheel bezel liner + machined charcoal-steel wheel with twin brushed-silver rim accents!
    _add_box(scene, "Mouse_ScrollWell", (0.0102, 0.026, 0.0032), (0.0, 0.026, 0.0230), dv, bevel=0.0010, rot=(-0.22, 0.0, 0.0), parent=root)
    _add_cyl(scene, "Mouse_ScrollWheelCore", 0.0078, 0.0078, 0.0056, (0.0, 0.026, 0.0216), ch, verts=28, rot=(0.0, math.pi / 2, 0.0), parent=root)
    for sx_w in (-0.0029, 0.0029):
        _add_cyl(scene, f"Mouse_ScrollRim_{sx_w:.4f}", 0.0079, 0.0079, 0.0008, (sx_w, 0.026, 0.0216), sv, verts=28, rot=(0.0, math.pi / 2, 0.0), parent=root)
    # Visible crisp dark L/R split hairline + tactile top DPI switch + brass thumb scroll dial + side forward/back buttons!
    _add_box(scene, "Mouse_ClickSeam", (0.0011, 0.022, 0.0016), (0.0, 0.044, 0.0204), dv, rot=(-0.38, 0.0, 0.0), parent=root)
    _add_box(scene, "Mouse_ModeBtn", (0.0044, 0.0086, 0.0022), (0.0, 0.006, 0.0286), dv, bevel=0.0007, rot=(-0.10, 0.0, 0.0), parent=root)
    _add_cyl(scene, "Mouse_ThumbDial", 0.0040, 0.0040, 0.0094, (-0.0282, 0.008, 0.0158), br, verts=20, rot=(math.pi / 2, 0.0, 0.14), parent=root)
    _add_box(scene, "Mouse_SideBtnF", (0.0024, 0.011, 0.0036), (-0.0300, 0.010, 0.0112), ch, bevel=0.0008, rot=(0.0, -0.25, 0.14), parent=root)
    _add_box(scene, "Mouse_SideBtnB", (0.0024, 0.011, 0.0036), (-0.0312, -0.004, 0.0112), ch, bevel=0.0008, rot=(0.0, -0.25, 0.08), parent=root)
    return root

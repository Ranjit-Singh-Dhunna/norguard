"""
Blender 5.3.1 Artisan Upgrade Pass for ALL 11 Requested Norguard Assets:
  Buildings: longhouse, runestone, fortress, forge
  Creatures (articulated EMPTY pivots preserved for combat anims):
    creature_wolf (head_jaw)
    creature_brown_bear (head_jaw)
    creature_draugr (head_group, left_arm_shield, right_arm_weapon)
    creature_fallen_valkyrie (head_group, left_arm_shield, right_arm_weapon, wing_l, wing_r)
  Resource & Walls:
    resource_lore, border_wall_normal (1pt Timber Palisade), border_wall_rough (2pt Basalt Rampart)

Design goals:
  - Cohesive stylized Nordic tabletop miniature look matching defense_tower.glb
  - Explicit glTF-safe Principled BSDF Base Color / Roughness / Metallic / Emission (zero white-export bugs!)
  - Multi-layered bevelled silhouettes, curved roofs, ashlar masonry, mounted shields, carved knots
  - Smooth organic anatomy + layered fur/feathers on creatures (ZERO plinths!)
  - Grounded z=0.00 on ALL 11 assets, seamless interlocking wall ends
"""
import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Euler, Matrix

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "packages", "web", "public", "models")
)
PREVIEW_DIR = "/tmp/norguard_previews"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hex_str):
    h = hex_str.lstrip("#")
    vals = [int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in vals
    )


def mat(name, hex_color, roughness=0.72, metallic=0.04, emit=None, emit_strength=0.0):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    c = srgb(hex_color)
    m.diffuse_color = (*c, 1.0)
    m.roughness = roughness
    m.metallic = metallic
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*c, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emit and emit_strength > 0:
        ec = srgb(emit)
        bsdf.inputs["Emission Color"].default_value = (*ec, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    return m


def shade(obj, smooth=False):
    for p in obj.data.polygons:
        p.use_smooth = smooth


def add_bevel(obj, width=0.012, segments=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    return mod


def add_subsurf(obj, levels=1):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    return mod


def apply_mods(obj):
    if obj.type != "MESH" or not obj.modifiers:
        return
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(ev)
    old = obj.data
    obj.modifiers.clear()
    obj.data = mesh
    if old.users == 0:
        bpy.data.meshes.remove(old)


def pivot(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    bpy.context.collection.objects.link(e)
    if parent:
        bpy.context.view_layer.update()
        wm = e.matrix_world.copy()
        e.parent = parent
        e.matrix_world = wm
    return e


def attach(obj, parent):
    if parent is None:
        return obj
    bpy.context.view_layer.update()
    wm = obj.matrix_world.copy()
    obj.parent = parent
    obj.matrix_world = wm
    return obj


def box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), m=None, bevel=0.012, segs=2, smooth=False, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(o, bevel, segs)
        apply_mods(o)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def cyl(name, r1, r2, depth, verts=16, loc=(0, 0, 0), rot=(0, 0, 0), m=None, bevel=0.0, smooth=False, parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if bevel > 0:
        add_bevel(o, bevel, 2)
        apply_mods(o)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def sphere(name, r=0.1, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), segs=16, rings=12, m=None, smooth=True, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def ico(name, r=0.1, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), subdiv=2, jitter=0.0, seed=1, m=None, smooth=False, parent=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if jitter > 0:
        rng = random.Random(seed)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        for v in bm.verts:
            f = 1.0 + rng.uniform(-jitter, jitter)
            v.co *= f
        bm.to_mesh(o.data)
        bm.free()
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def torus(name, major=0.15, minor=0.025, loc=(0, 0, 0), rot=(0, 0, 0), seg_maj=20, seg_min=10, m=None, smooth=True, parent=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major,
        minor_radius=minor,
        major_segments=seg_maj,
        minor_segments=seg_min,
        location=loc,
        rotation=rot,
    )
    o = bpy.context.active_object
    o.name = name
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def loft_tube(name, points, radii, segs=14, cap=True, m=None, smooth=True, parent=None):
    """Creates a smooth organic tapered tube along a 3D spine (for tails, horns, necks, limbs, dragon heads)."""
    bm = bmesh.new()
    rings = []
    n = len(points)
    for i, (pt, rad) in enumerate(zip(points, radii)):
        p = Vector(pt)
        if i == 0:
            t = (Vector(points[1]) - p).normalized()
        elif i == n - 1:
            t = (p - Vector(points[i - 1])).normalized()
        else:
            t = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        if t.length < 1e-6:
            t = Vector((0, 0, 1))
        up = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((1, 0, 0))
        side = t.cross(up).normalized()
        norm = side.cross(t).normalized()
        rx, ry = (rad, rad) if isinstance(rad, (int, float)) else rad
        ring = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            v = p + side * (math.cos(a) * rx) + norm * (math.sin(a) * ry)
            ring.append(bm.verts.new(v))
        rings.append(ring)
    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
    if cap and len(rings) >= 1:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def extrude_profile_y(name, pts_xz, y0, y1, m=None, bevel=0.008, smooth=False, parent=None):
    """Extrudes a 2D polygon in (x, z) from y0 to y1 — great for gables, shields, runes, feathers, blades."""
    bm = bmesh.new()
    front = [bm.verts.new((x, y0, z)) for (x, z) in pts_xz]
    back = [bm.verts.new((x, y1, z)) for (x, z) in pts_xz]
    bm.faces.new(list(reversed(front)))
    bm.faces.new(back)
    n = len(pts_xz)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], front[j], back[j], back[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    if bevel > 0:
        add_bevel(o, bevel, 2)
        apply_mods(o)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def ground_all_to_zero():
    """Shifts entire scene vertically so the lowest vertex sits exactly at z = 0.00."""
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        return
    min_z = min((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    if abs(min_z) > 1e-4:
        roots = [o for o in bpy.data.objects if o.parent is None]
        for r in roots:
            r.location.z -= min_z
        bpy.context.view_layer.update()


def export_glb(name):
    ground_all_to_zero()
    path = os.path.join(OUT_DIR, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=False,
        export_yup=True,
        export_materials="EXPORT",
    )
    sz = os.path.getsize(path)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    verts = sum(len(o.data.vertices) for o in meshes)
    empties = [o.name for o in bpy.data.objects if o.type == "EMPTY"]
    print(f"EXPORTED {name:26s} {sz//1024:4d} KB  verts={verts:6d}  empties={empties}")


def render_preview(name):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    xs, ys, zs = [], [], []
    for o in meshes:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            xs.append(w.x)
            ys.append(w.y)
            zs.append(w.z)
    cx = (min(xs) + max(xs)) / 2
    cy = (min(ys) + max(ys)) / 2
    cz = (min(zs) + max(zs)) / 2
    rad = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)) * 0.72

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 45
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (cx + rad * 1.75, cy - rad * 2.05, cz + rad * 1.25)
    cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam

    bpy.context.scene.render.engine = "BLENDER_WORKBENCH"
    bpy.context.scene.display.shading.light = "STUDIO"
    bpy.context.scene.display.shading.color_type = "MATERIAL"
    bpy.context.scene.display.shading.show_cavity = True
    bpy.context.scene.render.resolution_x = 360
    bpy.context.scene.render.resolution_y = 320
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.16, 0.21, 0.25)
    bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"after_{name}.png")
    bpy.ops.render.render(write_still=True)


# =====================================================================
# Shared miniature plinth + shield helper (matches defense_tower.glb!)
# =====================================================================
def make_plinth(sx=1.34, sy=1.34):
    curb = mat("PlinthCurb", "#4c5156", 0.86)
    dirt = mat("PlinthDirt", "#5e4630", 0.90)
    grass = mat("PlinthGrass", "#5f7a3d", 0.88)
    grass_hi = mat("PlinthGrassHi", "#6f8d47", 0.86)
    rock = mat("PlinthRock", "#7b8085", 0.84)
    rock_dark = mat("PlinthRockDark", "#555b60", 0.88)

    box("PlinthBase", (sx, sy, 0.085), (0, 0, 0.042), m=curb, bevel=0.025, segs=2)
    box("PlinthSoil", (sx - 0.06, sy - 0.06, 0.04), (0, 0, 0.095), m=dirt, bevel=0.015, segs=2)
    box("PlinthTurf", (sx - 0.11, sy - 0.11, 0.045), (0, 0, 0.115), m=grass, bevel=0.022, segs=2)
    # Corner moss tufts + small river rocks so base feels lived-in
    rng = random.Random(int(sx * 100))
    for cx, cy in [(-sx * 0.41, -sy * 0.40), (sx * 0.41, -sy * 0.41), (-sx * 0.40, sy * 0.41), (sx * 0.40, sy * 0.40)]:
        ico("CornerMoss", 0.06, (1.2, 1.0, 0.42), (cx, cy, 0.145), subdiv=1, jitter=0.18, seed=rng.randint(1, 99), m=grass_hi)
        ico("CornerStone", 0.055, (1.3, 0.95, 0.55), (cx * 0.88, cy * 1.03, 0.135), subdiv=1, jitter=0.22, seed=rng.randint(1, 99), m=rock if rng.random() > 0.4 else rock_dark)
    return 0.138  # top surface z


def make_viking_shield(name, loc, rot, radius=0.085, color_hex="#9c2f29", color2_hex="#e6d6b5", parent=None):
    c1 = mat(f"ShieldA_{color_hex}", color_hex, 0.62)
    c2 = mat(f"ShieldB_{color2_hex}", color2_hex, 0.68)
    iron = mat("ForgedIron", "#4c545b", 0.36, 0.85)
    brass = mat("NordicBrass", "#c49a45", 0.34, 0.82)
    root = pivot(name, (0, 0, 0), None)
    cyl(f"{name}_Base", radius, radius, 0.022, 16, (0, 0, 0), (math.pi / 2, 0, 0), m=c1, bevel=0.004, parent=root)
    for ang in (0, math.pi):
        box(f"{name}_Tri", (radius * 0.82, 0.014, radius * 0.55), (0, -0.010, 0), (0, ang + 0.78, 0), m=c2, bevel=0.002, parent=root)
    torus(f"{name}_Rim", radius, 0.010, (0, -0.002, 0), (math.pi / 2, 0, 0), seg_maj=16, seg_min=8, m=iron, parent=root)
    sphere(f"{name}_Boss", radius * 0.28, (1.0, 0.55, 1.0), (0, -0.016, 0), segs=12, rings=8, m=brass, smooth=True, parent=root)
    root.location = loc
    root.rotation_euler = rot
    return attach(root, parent)


# =====================================================================
# 1. LONGHOUSE — Grand Jarl's Mead Hall
# =====================================================================
def build_longhouse():
    clear_scene()
    z0 = make_plinth(1.42, 1.38)
    stone = mat("LHStone", "#6b7075", 0.84)
    stone_dk = mat("LHStoneDk", "#4c5055", 0.88)
    wood = mat("LHWood", "#6b4426", 0.78)
    wood_dk = mat("LHWoodDk", "#422714", 0.82)
    wood_lt = mat("LHWoodLt", "#96653c", 0.74)
    plaster = mat("LHPlaster", "#dfd2b4", 0.88)
    roof = mat("LHRoof", "#8f3229", 0.74)
    roof_hi = mat("LHRoofHi", "#a83e33", 0.72)
    roof_dk = mat("LHRoofDk", "#66211b", 0.78)
    gold = mat("LHGold", "#d9a949", 0.30, 0.86)
    iron = mat("LHIron", "#495259", 0.38, 0.85)
    glow = mat("LHGlow", "#ffcf70", 0.25, 0.0, emit="#ffaa3b", emit_strength=2.2)
    ember = mat("LHEmber", "#ff7722", 0.3, 0.0, emit="#ff6611", emit_strength=2.4)

    # Flagstone foundation apron + front steps
    box("LH_Found", (1.14, 0.86, 0.14), (0, 0.06, z0 + 0.06), m=stone, bevel=0.018)
    for i in range(4):
        box(f"LH_Step_{i}", (0.42 - i * 0.03, 0.13, 0.05), (0, -0.40 - i * 0.045, z0 + 0.075 - i * 0.022), m=stone_dk, bevel=0.008)

    # Main half-timbered hall body (slightly bowed Nordic sides via tiered wall courses)
    box("LH_Core", (1.02, 0.72, 0.42), (0, 0.06, z0 + 0.33), m=plaster, bevel=0.012)
    # Dark lower timber wainscot band + plank lines
    box("LH_Wainscot", (1.05, 0.75, 0.14), (0, 0.06, z0 + 0.19), m=wood_dk, bevel=0.010)
    for x in (-0.51, -0.18, 0.18, 0.51):
        box("LH_PostF", (0.065, 0.065, 0.46), (x, -0.30, z0 + 0.34), m=wood_dk, bevel=0.008)
        box("LH_PostB", (0.065, 0.065, 0.46), (x, 0.42, z0 + 0.34), m=wood_dk, bevel=0.008)
    for z in (z0 + 0.27, z0 + 0.50):
        box("LH_BeltF", (1.08, 0.045, 0.045), (0, -0.31, z), m=wood, bevel=0.006)
        box("LH_BeltB", (1.08, 0.045, 0.045), (0, 0.43, z), m=wood, bevel=0.006)
    # Gable triangles on left & right ends
    for sx in (-1, 1):
        gx0 = sx * 0.49
        gx1 = sx * 0.54
        pts = [(0.06 - 0.36, z0 + 0.52), (0.06 + 0.36, z0 + 0.52), (0.06, z0 + 1.00)]
        bm = bmesh.new()
        f = [bm.verts.new((gx0, y, z)) for (y, z) in pts]
        b = [bm.verts.new((gx1, y, z)) for (y, z) in pts]
        bm.faces.new(f)
        bm.faces.new(list(reversed(b)))
        for k in range(3):
            k2 = (k + 1) % 3
            bm.faces.new((f[k], f[k2], b[k2], b[k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new("LH_Gable")
        bm.to_mesh(me)
        bm.free()
        go = bpy.data.objects.new("LH_Gable", me)
        bpy.context.collection.objects.link(go)
        go.data.materials.append(wood)
        shade(go, False)
        # Glowing round attic window on each gable
        cyl("LH_GableWin", 0.065, 0.065, 0.03, 12, (sx * 0.535, 0.06, z0 + 0.72), (0, math.pi / 2, 0), m=glow)
        torus("LH_GableWinRim", 0.068, 0.012, (sx * 0.545, 0.06, z0 + 0.72), (0, math.pi / 2, 0), m=wood_dk)

    # Multi-tiered overlapping shingled pitched roof (solid A-frame Norse sweep!)
    for side in (-1, 1):
        # Solid inner roof deck so ZERO gaps can ever show between shingles
        box(f"LH_RoofDeck_{side}", (1.26, 0.68, 0.045), (0, 0.06 + side * 0.25, z0 + 0.78), (-side * math.radians(44), 0, 0), m=roof_dk, bevel=0.008)
        for t in range(6):
            frac = t / 5.0
            y_off = 0.06 + side * (0.05 + frac * 0.44)
            z_off = z0 + 1.02 - frac * 0.48 + (frac ** 2) * 0.03
            pitch = -side * math.radians(48 - frac * 10)
            col = roof_hi if t == 0 else (roof if t % 2 == 0 else roof_dk)
            box(f"LH_Shingle_{side}_{t}", (1.30, 0.18, 0.036), (0, y_off, z_off), (pitch, 0, 0), m=col, bevel=0.007)
    # Heavy carved ridge beam with curved dragon-head finials on both ends!
    box("LH_RidgeBeam", (1.36, 0.085, 0.085), (0, 0.06, z0 + 1.04), m=wood_dk, bevel=0.012)
    for sx in (-1, 1):
        pts = [
            (sx * 0.58, 0.06, z0 + 1.03),
            (sx * 0.69, 0.06, z0 + 1.12),
            (sx * 0.74, 0.06, z0 + 1.24),
            (sx * 0.67, 0.06, z0 + 1.31),
            (sx * 0.76, 0.06, z0 + 1.34),
        ]
        loft_tube(f"LH_DragonFinial_{sx}", pts, [0.052, 0.045, 0.036, 0.030, 0.010], segs=10, m=gold)
        # Carved gilded bargeboard trim
        for side in (-1, 1):
            box(
                "LH_Barge",
                (0.055, 0.72, 0.065),
                (sx * 0.62, 0.06 + side * 0.25, z0 + 0.78),
                (-side * math.radians(44), 0, 0),
                m=wood_lt,
                bevel=0.008,
            )

    # Grand front porch entrance with carved oak columns, arched double door & gable awning
    box("LH_PorchDeck", (0.44, 0.22, 0.06), (0, -0.37, z0 + 0.14), m=wood_lt, bevel=0.008)
    box("LH_Door", (0.22, 0.05, 0.30), (0, -0.30, z0 + 0.28), m=wood_dk, bevel=0.008)
    for z in (z0 + 0.22, z0 + 0.34):
        box("LH_DoorStrap", (0.22, 0.02, 0.022), (0, -0.325, z), m=iron, bevel=0.002)
    for sx in (-0.18, 0.18):
        cyl("LH_PorchCol", 0.034, 0.028, 0.38, 10, (sx, -0.45, z0 + 0.35), m=wood_dk, bevel=0.004)
        # Glowing brass hanging lantern on each porch post
        sphere("LH_Lantern", 0.032, (1, 1, 1.2), (sx, -0.49, z0 + 0.38), m=glow)
        cyl("LH_LanternCap", 0.042, 0.008, 0.035, 8, (sx, -0.49, z0 + 0.425), m=iron)
    # Porch pitched awning (A-frame gable!)
    for side in (-1, 1):
        box("LH_Awning", (0.48, 0.20, 0.035), (0, -0.40 + side * 0.08, z0 + 0.56), (-side * math.radians(28), 0, 0), m=roof_hi, bevel=0.006)
    box("LH_PorchRidge", (0.50, 0.05, 0.05), (0, -0.40, z0 + 0.62), m=wood_dk, bevel=0.006)

    # Glowing mullioned windows along front & back walls
    for wx in (-0.34, 0.34):
        for wy, sign in ((-0.315, -1), (0.435, 1)):
            box("LH_WinGlow", (0.14, 0.02, 0.14), (wx, wy, z0 + 0.37), m=glow, bevel=0.002)
            box("LH_WinFrameV", (0.018, 0.032, 0.16), (wx, wy + sign * 0.008, z0 + 0.37), m=wood_dk, bevel=0.002)
            box("LH_WinFrameH", (0.16, 0.032, 0.018), (wx, wy + sign * 0.008, z0 + 0.37), m=wood_dk, bevel=0.002)

    # Painted Viking shields hung proudly along front eaves
    for i, sx in enumerate((-0.44, -0.27, 0.27, 0.44)):
        col = "#9e2f2b" if i % 2 == 0 else "#2f5f8f"
        make_viking_shield(f"LH_Shield_{i}", (sx, -0.32, z0 + 0.52), (0, 0, 0), radius=0.058, color_hex=col)

    # Heavy masonry stone hearth chimney with warm glowing ember core
    box("LH_ChimneyBase", (0.24, 0.22, 0.48), (-0.28, 0.38, z0 + 0.86), m=stone, bevel=0.015)
    box("LH_ChimneyCap", (0.30, 0.28, 0.065), (-0.28, 0.38, z0 + 1.12), m=stone_dk, bevel=0.012)
    box("LH_ChimneyEmber", (0.15, 0.15, 0.03), (-0.28, 0.38, z0 + 1.14), m=ember, bevel=0.004)

    # Lively yard props: oak ale barrels + stacked firewood rack
    for i, (bx, by) in enumerate(((0.40, -0.45), (0.50, -0.39))):
        cyl(f"LH_Barrel_{i}", 0.048, 0.044, 0.13, 12, (bx, by, z0 + 0.065), m=wood_lt, bevel=0.005)
        torus(f"LH_Hoop_{i}", 0.048, 0.006, (bx, by, z0 + 0.09), seg_maj=12, seg_min=6, m=iron)
    for row in range(3):
        for k in range(3 - row):
            cyl("LH_Log", 0.025, 0.025, 0.18, 8, (-0.48 + k * 0.052 + row * 0.025, -0.44, z0 + 0.025 + row * 0.042), (math.pi / 2, 0, 0), m=wood_lt)

    export_glb("longhouse")
    render_preview("longhouse")


# =====================================================================
# 2. RUNESTONE — Ancient Carved Nordic Monolith Shrine
# =====================================================================
def build_runestone():
    clear_scene()
    z0 = make_plinth(1.24, 1.24)
    stone = mat("RSStone", "#7e858c", 0.80)
    stone_lt = mat("RSStoneLt", "#9aa2a9", 0.76)
    stone_dk = mat("RSStoneDk", "#4f555c", 0.86)
    moss = mat("RSMoss", "#537338", 0.88)
    gold = mat("RSGold", "#d4a64a", 0.34, 0.84)
    rune = mat("RSRune", "#4ef2ff", 0.18, 0.0, emit="#2ee6ff", emit_strength=3.0)
    rune_soft = mat("RSRuneSoft", "#7ff6ff", 0.22, 0.0, emit="#35d9f5", emit_strength=1.9)

    # Stepped circular granite shrine dais
    cyl("RS_Dais1", 0.50, 0.46, 0.09, 12, (0, 0, z0 + 0.045), m=stone_dk, bevel=0.015)
    cyl("RS_Dais2", 0.36, 0.33, 0.08, 12, (0, 0, z0 + 0.125), m=stone, bevel=0.012)
    torus("RS_GoldRing", 0.345, 0.016, (0, 0, z0 + 0.155), seg_maj=24, seg_min=8, m=gold)

    # Central heroic carved monolith with sculpted chamfered shoulders & tapered arch top
    pts = [
        (-0.27, z0 + 0.14),
        (0.27, z0 + 0.14),
        (0.31, z0 + 0.48),
        (0.26, z0 + 0.92),
        (0.11, z0 + 1.18),
        (-0.04, z0 + 1.24),
        (-0.22, z0 + 1.12),
        (-0.30, z0 + 0.74),
    ]
    extrude_profile_y("RS_Monolith", pts, -0.13, 0.13, m=stone, bevel=0.024, smooth=False)
    # Recessed lighter stone carving face panel front & back
    pts_in = [
        (-0.19, z0 + 0.25),
        (0.19, z0 + 0.25),
        (0.22, z0 + 0.52),
        (0.18, z0 + 0.88),
        (0.06, z0 + 1.07),
        (-0.06, z0 + 1.09),
        (-0.18, z0 + 0.94),
        (-0.21, z0 + 0.65),
    ]
    extrude_profile_y("RS_Panel", pts_in, -0.145, 0.145, m=stone_lt, bevel=0.012)

    # Ornate bronze corner collars clamping the monolith waist
    box("RS_Band", (0.61, 0.30, 0.055), (0, 0, z0 + 0.32), m=gold, bevel=0.010)
    torus("RS_CrownHalo", 0.20, 0.012, (0, 0, z0 + 1.05), (math.pi / 2, 0, 0.12), seg_maj=20, seg_min=8, m=rune_soft)

    # Bold glowing cyan Elder Futhark Algiz + Othala knotwork rune on BOTH faces!
    for sy in (-0.152, 0.152):
        # Central vertical stem
        box("RS_RuneStem", (0.036, 0.018, 0.68), (0, sy, z0 + 0.68), m=rune, bevel=0.004)
        # Upper Algiz branches
        box("RS_RuneArmL", (0.030, 0.018, 0.26), (-0.09, sy, z0 + 0.88), (0, -0.68, 0), m=rune, bevel=0.004)
        box("RS_RuneArmR", (0.030, 0.018, 0.26), (0.09, sy, z0 + 0.88), (0, 0.68, 0), m=rune, bevel=0.004)
        # Middle diamond loop
        for dx, dz, ang in ((-0.065, 0.66, 0.78), (0.065, 0.66, -0.78), (-0.065, 0.53, -0.78), (0.065, 0.53, 0.78)):
            box("RS_RuneDia", (0.024, 0.018, 0.16), (dx, sy, z0 + dz), (0, ang, 0), m=rune, bevel=0.003)
        # Base glowing dot
        sphere("RS_RuneDot", 0.028, (1, 0.5, 1), (0, sy, z0 + 0.37), m=rune)

    # 3 orbiting standing rune pillar shards around the dais
    for i, ang in enumerate((0.55, 2.35, 4.15)):
        rx = math.cos(ang) * 0.43
        ry = math.sin(ang) * 0.40
        h = 0.40 + (i % 2) * 0.14
        cyl(f"RS_Shard_{i}", 0.075, 0.025, h, 5, (rx, ry, z0 + h * 0.5 + 0.04), (0.12 * math.sin(ang), -0.14 * math.cos(ang), ang), m=stone_dk, bevel=0.008)
        box(f"RS_ShardRune_{i}", (0.022, 0.022, h * 0.45), (rx * 0.88, ry * 0.88, z0 + h * 0.52 + 0.04), (0, 0, ang), m=rune_soft, bevel=0.002)

    # Hanging moss pads & small offering braziers on front flanks
    for sx in (-0.34, 0.34):
        ico("RS_Moss", 0.09, (1.2, 0.9, 0.45), (sx * 0.85, -0.22, z0 + 0.18), subdiv=1, jitter=0.22, seed=7 if sx > 0 else 13, m=moss)
        cyl("RS_BrazierStem", 0.05, 0.032, 0.14, 8, (sx, -0.36, z0 + 0.12), m=stone_dk, bevel=0.004)
        sphere("RS_BrazierOrb", 0.042, (1, 1, 0.9), (sx, -0.36, z0 + 0.22), m=rune)

    # Tiny floating carved rune chunks around apex for magic life!
    for i, (fx, fy, fz) in enumerate(((-0.28, -0.06, 1.15), (0.31, 0.08, 1.06), (0.06, -0.14, 1.38))):
        ico(f"RS_Float_{i}", 0.042, (0.8, 0.6, 1.3), (fx, fy, z0 + fz), subdiv=1, jitter=0.2, seed=30 + i, m=rune_soft)

    export_glb("runestone")
    render_preview("runestone")


# =====================================================================
# 3. FORTRESS — Grounded Nordic Stone Citadel (matches defense_tower!)
# =====================================================================
def build_fortress():
    clear_scene()
    z0 = make_plinth(1.48, 1.48)
    stone = mat("FTStone", "#747b82", 0.84)
    stone_lt = mat("FTStoneLt", "#8f969e", 0.80)
    stone_dk = mat("FTStoneDk", "#4e545b", 0.88)
    slate = mat("FTSlate", "#2f536e", 0.62, 0.10)
    slate_hi = mat("FTSlateHi", "#3f6a8a", 0.58, 0.10)
    wood = mat("FTWood", "#664123", 0.78)
    wood_dk = mat("FTWoodDk", "#3d2513", 0.82)
    iron = mat("FTIron", "#3f474f", 0.36, 0.86)
    gold = mat("FTGold", "#deb049", 0.28, 0.88)
    banner = mat("FTBanner", "#a32e27", 0.78)
    glow = mat("FTGlow", "#ffc966", 0.25, 0.0, emit="#ff9e2c", emit_strength=2.2)

    # Outer cobbled stone courtyard foundation
    box("FT_Yard", (1.22, 1.22, 0.10), (0, 0, z0 + 0.05), m=stone_dk, bevel=0.020)

    # Battered ashlar curtain walls (4 sides) with timber parapet trim & merlons
    wall_h = 0.44
    wall_z = z0 + 0.08 + wall_h * 0.5
    for ang in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
        rp = pivot("FT_WallSide", (0, 0, 0))
        rp.rotation_euler = (0, 0, ang)
        box("FT_Wall", (0.86, 0.16, wall_h), (0, -0.46, wall_z), m=stone, bevel=0.014, parent=rp)
        # Subtle protruding ashlar stone belt course
        box("FT_WallBase", (0.90, 0.20, 0.10), (0, -0.46, z0 + 0.12), m=stone_dk, bevel=0.012, parent=rp)
        box("FT_WallWalk", (0.86, 0.21, 0.05), (0, -0.46, z0 + 0.08 + wall_h), m=wood_dk, bevel=0.008, parent=rp)
        # Individual merlons along wall crest
        for mx in (-0.30, -0.10, 0.10, 0.30):
            if ang == 0 and abs(mx) < 0.18:
                continue  # leave gatehouse arch clear
            box("FT_Merlon", (0.11, 0.11, 0.11), (mx, -0.50, z0 + 0.08 + wall_h + 0.075), m=stone_lt, bevel=0.010, parent=rp)
        # Staggered relief ashlar blocks on exterior face
        for row in range(3):
            for bx in (-0.28, 0.0, 0.28):
                if ang == 0 and abs(bx) < 0.16 and row < 2:
                    continue
                ox = bx + (0.06 if row % 2 else -0.04)
                box("FT_Ashlar", (0.18, 0.035, 0.09), (ox, -0.545, z0 + 0.18 + row * 0.12), m=stone_lt if (row + int(bx * 10)) % 2 else stone_dk, bevel=0.008, parent=rp)

    # Grand projecting Gatehouse on front (-Y) side with arched oak door, iron portcullis & glowing torches
    box("FT_Gate", (0.42, 0.24, 0.56), (0, -0.51, z0 + 0.35), m=stone_lt, bevel=0.018)
    box("FT_GateRoof", (0.46, 0.28, 0.07), (0, -0.51, z0 + 0.65), m=stone_dk, bevel=0.012)
    box("FT_GateDoor", (0.22, 0.06, 0.30), (0, -0.625, z0 + 0.24), m=wood_dk, bevel=0.008)
    # Iron portcullis bars
    for px in (-0.07, 0.0, 0.07):
        box("FT_PortcullisV", (0.016, 0.025, 0.29), (px, -0.648, z0 + 0.24), m=iron)
    for pz in (z0 + 0.17, z0 + 0.28, z0 + 0.37):
        box("FT_PortcullisH", (0.22, 0.025, 0.016), (0, -0.648, pz), m=iron)
    # Two flaming gate torches
    for sx in (-0.17, 0.17):
        cyl("FT_TorchS", 0.016, 0.012, 0.10, 8, (sx, -0.65, z0 + 0.36), m=wood_dk)
        sphere("FT_TorchF", 0.032, (1, 1, 1.35), (sx, -0.65, z0 + 0.43), m=glow)

    # 4 Stout Round Corner Towers with timber hoardings, conical slate roofs & gilded finials
    for sx in (-1, 1):
        for sy in (-1, 1):
            tx, ty = sx * 0.46, sy * 0.46
            # Stepped stone footing + cylindrical shaft
            cyl("FT_TFoot", 0.205, 0.185, 0.16, 16, (tx, ty, z0 + 0.14), m=stone_dk, bevel=0.012)
            cyl("FT_TShaft", 0.18, 0.165, 0.56, 16, (tx, ty, z0 + 0.46), m=stone, bevel=0.010, smooth=False)
            # Projecting timber machicolation gallery crown
            cyl("FT_THoard", 0.205, 0.205, 0.13, 12, (tx, ty, z0 + 0.78), m=wood, bevel=0.010)
            torus("FT_TBand", 0.185, 0.016, (tx, ty, z0 + 0.71), seg_maj=16, seg_min=8, m=wood_dk)
            # Conical blue-slate roof with rim skirt & golden finial spire
            cyl("FT_TRoofSkirt", 0.26, 0.19, 0.07, 12, (tx, ty, z0 + 0.87), m=slate_hi, bevel=0.008)
            cyl("FT_TRoof", 0.215, 0.015, 0.40, 12, (tx, ty, z0 + 1.09), m=slate, bevel=0.006)
            cyl("FT_TSpire", 0.016, 0.005, 0.14, 8, (tx, ty, z0 + 1.32), m=gold)
            sphere("FT_TOrb", 0.032, (1, 1, 1), (tx, ty, z0 + 1.38), m=gold)
            # Arrow-slit glow window facing outward
            ang_out = math.atan2(ty, tx)
            wx, wy = tx + math.cos(ang_out) * 0.165, ty + math.sin(ang_out) * 0.165
            box("FT_TWin", (0.045, 0.025, 0.10), (wx, wy, z0 + 0.52), (0, 0, ang_out + math.pi / 2), m=glow, bevel=0.003)

    # Tall Central Square Keep rising dramatically above the curtain walls
    box("FT_Keep", (0.56, 0.56, 0.76), (0, 0, z0 + 0.48), m=stone_lt, bevel=0.020)
    box("FT_KeepTrim", (0.62, 0.62, 0.07), (0, 0, z0 + 0.87), m=wood_dk, bevel=0.010)
    # Steeply pitched Nordic keep slate roof (A-frame!) + gilded crest ridge
    for s in (-1, 1):
        box("FT_KeepRoof", (0.68, 0.44, 0.06), (0, s * 0.16, z0 + 1.06), (-s * math.radians(48), 0, 0), m=slate_hi if s == -1 else slate, bevel=0.008)
    box("FT_KeepRidge", (0.72, 0.068, 0.068), (0, 0, z0 + 1.24), m=gold, bevel=0.010)
    # Glowing upper arched hall windows on front & back of keep
    for sy in (-0.285, 0.285):
        for wx in (-0.13, 0.13):
            box("FT_KWin", (0.075, 0.025, 0.13), (wx, sy, z0 + 0.70), m=glow, bevel=0.004)
    # Tall crimson banner pole rising from keep apex
    cyl("FT_FlagPole", 0.015, 0.011, 0.42, 8, (0, 0, z0 + 1.44), m=wood_dk)
    box("FT_Flag", (0.24, 0.016, 0.12), (0.12, 0, z0 + 1.54), (0, 0.08, 0), m=banner, bevel=0.003)

    # Painted Viking shields decorating exterior front & side walls
    make_viking_shield("FT_ShieldFL", (-0.30, -0.555, z0 + 0.34), (0, 0, 0), 0.072, "#a32e27", "#f0e2c2")
    make_viking_shield("FT_ShieldFR", (0.30, -0.555, z0 + 0.34), (0, 0, 0), 0.072, "#2f5f8f", "#f0e2c2")
    make_viking_shield("FT_ShieldL", (-0.555, 0.0, z0 + 0.34), (0, 0, -math.pi / 2), 0.072, "#a32e27", "#f0e2c2")
    make_viking_shield("FT_ShieldR", (0.555, 0.0, z0 + 0.34), (0, 0, math.pi / 2), 0.072, "#2f5f8f", "#f0e2c2")

    export_glb("fortress")
    render_preview("fortress")


# =====================================================================
# 4. FORGE — Bustling Nordic Blacksmith Workshop
# =====================================================================
def build_forge():
    clear_scene()
    z0 = make_plinth(1.36, 1.36)
    stone = mat("FGStone", "#697077", 0.85)
    stone_lt = mat("FGStoneLt", "#888f96", 0.82)
    stone_dk = mat("FGStoneDk", "#484e54", 0.88)
    wood = mat("FGWood", "#7a4e2a", 0.76)
    wood_dk = mat("FGWoodDk", "#442a15", 0.82)
    wood_lt = mat("FGWoodLt", "#9e6b3d", 0.72)
    slate = mat("FGSlate", "#36566e", 0.62, 0.10)
    slate_hi = mat("FGSlateHi", "#456b88", 0.58, 0.10)
    iron = mat("FGIron", "#3f474f", 0.32, 0.90)
    steel = mat("FGSteel", "#a8b4be", 0.24, 0.92)
    gold = mat("FGGold", "#d9a644", 0.32, 0.86)
    coal = mat("FGCoal", "#1f2226", 0.94)
    fire = mat("FGFire", "#ff7a18", 0.2, 0.0, emit="#ff5500", emit_strength=3.6)
    ember = mat("FGEmber", "#ffd147", 0.2, 0.0, emit="#ffaa22", emit_strength=2.8)
    water = mat("FGWater", "#3a89b5", 0.14, 0.10)

    # Cobblestone forge floor slab
    box("FG_Floor", (1.10, 1.06, 0.09), (0, 0.02, z0 + 0.045), m=stone_dk, bevel=0.018)

    # Back stone-and-timber smithy wall + massive masonry hearth furnace & chimney
    box("FG_BackWall", (0.98, 0.16, 0.52), (0, 0.42, z0 + 0.32), m=stone, bevel=0.015)
    box("FG_SideWallR", (0.14, 0.76, 0.50), (0.42, 0.08, z0 + 0.31), m=wood, bevel=0.012)
    # Stone hearth furnace bulging forward on left-rear
    box("FG_HearthBase", (0.46, 0.36, 0.36), (-0.22, 0.26, z0 + 0.24), m=stone_lt, bevel=0.018)
    box("FG_HearthHood", (0.42, 0.32, 0.28), (-0.22, 0.28, z0 + 0.56), m=stone, bevel=0.016)
    cyl("FG_Chimney", 0.17, 0.13, 0.58, 8, (-0.22, 0.34, z0 + 0.96), m=stone_dk, bevel=0.012)
    box("FG_ChimneyCap", (0.34, 0.34, 0.06), (-0.22, 0.34, z0 + 1.25), m=iron, bevel=0.008)
    # Blazing glowing coals & leaping flames visible clearly from front
    box("FG_FireBox", (0.34, 0.22, 0.20), (-0.22, 0.04, z0 + 0.29), m=fire, bevel=0.012)
    ico("FG_Flame1", 0.075, (1.0, 0.7, 1.35), (-0.27, -0.02, z0 + 0.37), subdiv=1, jitter=0.22, seed=2, m=ember)
    ico("FG_Flame2", 0.068, (0.95, 0.65, 1.25), (-0.16, -0.02, z0 + 0.36), subdiv=1, jitter=0.22, seed=5, m=fire)
    make_viking_shield("FG_SideShield", (0.495, 0.08, z0 + 0.34), (0, 0, math.pi / 2), 0.078, "#9c2f29", "#f0e2c2")

    # Sturdy timber corner posts supporting pitched slate forge canopy
    for px, py in ((-0.46, -0.34), (0.42, -0.34), (-0.46, 0.36)):
        box("FG_Post", (0.075, 0.075, 0.56), (px, py, z0 + 0.34), m=wood_dk, bevel=0.008)
        # Diagonal knee brace
        box("FG_Brace", (0.05, 0.22, 0.05), (px + (0.09 if px < 0 else -0.09), py + 0.06, z0 + 0.54), (0, 0.72 if px < 0 else -0.72, 0), m=wood_lt, bevel=0.005)
    box("FG_FrontBeam", (1.02, 0.075, 0.075), (-0.02, -0.34, z0 + 0.61), m=wood_dk, bevel=0.008)

    # Tiered blue-slate gable roof (solid A-frame deck + overlapping shingle courses!)
    box("FG_RoofDeckF", (1.18, 0.58, 0.042), (0, -0.17, z0 + 0.77), (math.radians(38), 0, 0), m=slate, bevel=0.007)
    box("FG_RoofDeckB", (1.18, 0.58, 0.042), (0, 0.29, z0 + 0.77), (-math.radians(38), 0, 0), m=slate, bevel=0.007)
    for t in range(4):
        frac = t / 3.0
        box("FG_RoofF", (1.22, 0.20, 0.034), (0, 0.02 - frac * 0.38, z0 + 0.93 - frac * 0.30), (math.radians(38), 0, 0), m=slate_hi if t % 2 == 0 else slate, bevel=0.007)
        box("FG_RoofB", (1.22, 0.20, 0.034), (0, 0.10 + frac * 0.36, z0 + 0.93 - frac * 0.30), (-math.radians(38), 0, 0), m=slate if t % 2 == 0 else slate_hi, bevel=0.007)
    box("FG_RoofRidge", (1.26, 0.078, 0.078), (0, 0.06, z0 + 0.96), m=wood_dk, bevel=0.010)
    # Glowing lantern hanging from front beam
    sphere("FG_Lantern", 0.038, (1, 1, 1.2), (0.06, -0.36, z0 + 0.50), m=ember)
    cyl("FG_LanternTop", 0.048, 0.008, 0.04, 8, (0.06, -0.36, z0 + 0.55), m=iron)

    # Heroic oak-stump Anvil + heavy Hammer + red-hot sword blade being forged!
    cyl("FG_Stump", 0.125, 0.115, 0.17, 12, (-0.02, -0.08, z0 + 0.16), m=wood_lt, bevel=0.008)
    torus("FG_StumpHoop", 0.122, 0.008, (-0.02, -0.08, z0 + 0.21), seg_maj=14, seg_min=6, m=iron)
    box("FG_AnvilBase", (0.20, 0.11, 0.055), (-0.02, -0.08, z0 + 0.265), m=iron, bevel=0.008)
    box("FG_AnvilWaist", (0.12, 0.075, 0.055), (-0.02, -0.08, z0 + 0.31), m=iron, bevel=0.006)
    box("FG_AnvilTop", (0.26, 0.10, 0.065), (-0.02, -0.08, z0 + 0.36), m=steel, bevel=0.008)
    cyl("FG_AnvilHorn", 0.042, 0.008, 0.11, 10, (0.15, -0.08, z0 + 0.36), (0, math.pi / 2, 0), m=steel)
    # Red-hot blade + smithing hammer resting on anvil
    box("FG_HotBlade", (0.18, 0.032, 0.012), (-0.03, -0.08, z0 + 0.398), (0, 0, 0.22), m=fire, bevel=0.002)
    cyl("FG_HammerShaft", 0.012, 0.012, 0.20, 8, (0.04, -0.14, z0 + 0.41), (0.35, 0.72, 0.25), m=wood_lt)
    box("FG_HammerHead", (0.065, 0.038, 0.038), (0.09, -0.10, z0 + 0.44), (0.35, 0.72, 0.25), m=iron, bevel=0.005)

    # Water quenching barrel (right front)
    cyl("FG_Quench", 0.115, 0.105, 0.22, 14, (0.27, -0.16, z0 + 0.19), m=wood, bevel=0.006)
    cyl("FG_QuenchWater", 0.096, 0.096, 0.02, 14, (0.27, -0.16, z0 + 0.295), m=water)
    for hz in (z0 + 0.14, z0 + 0.24):
        torus("FG_QuenchHoop", 0.113, 0.007, (0.27, -0.16, hz), seg_maj=14, seg_min=6, m=iron)

    # Weapon rack along right wall with shining blades + mounted shield
    box("FG_Rack", (0.06, 0.36, 0.22), (0.32, 0.16, z0 + 0.19), m=wood_dk, bevel=0.006)
    for i, ry in enumerate((0.06, 0.16, 0.26)):
        cyl(f"FG_SwordBlade_{i}", 0.018, 0.006, 0.34, 6, (0.31, ry, z0 + 0.37), (0.12, -0.15, 0), m=steel)
        box(f"FG_SwordGuard_{i}", (0.015, 0.075, 0.018), (0.33, ry, z0 + 0.24), (0.12, -0.15, 0), m=gold)
    # Coal pile & gold/iron ingots beside hearth
    for i, (cx, cy) in enumerate(((-0.42, -0.14), (-0.33, -0.18), (-0.38, -0.06))):
        ico(f"FG_Coal_{i}", 0.062, (1.1, 1.0, 0.68), (cx, cy, z0 + 0.12), subdiv=1, jitter=0.28, seed=10 + i, m=coal)
    box("FG_Ingot1", (0.09, 0.045, 0.032), (0.16, 0.24, z0 + 0.105), (0, 0, 0.18), m=steel, bevel=0.004)
    box("FG_Ingot2", (0.09, 0.045, 0.032), (0.24, 0.26, z0 + 0.105), (0, 0, -0.25), m=gold, bevel=0.004)

    export_glb("forge")
    render_preview("forge")


# =====================================================================
# 5. WOLF — Fierce High-Poly Sculpted Dire Wolf (with head_jaw pivot!)
# =====================================================================
def build_wolf():
    clear_scene()
    fur = mat("WFur", "#6a737d", 0.86)
    fur_dk = mat("WFurDk", "#3d444d", 0.88)
    fur_lt = mat("WFurLt", "#aeb7bf", 0.84)
    nose = mat("WNose", "#1c1f24", 0.32)
    eye = mat("WEye", "#ffb829", 0.18, 0.0, emit="#ff9900", emit_strength=1.8)
    fang = mat("WFang", "#f2ecde", 0.28)
    mouth = mat("WMouth", "#5a1e22", 0.65)
    claw = mat("WClaw", "#2b2f36", 0.45)

    # Organic muscular body loft along spine (deep chest -> tucked waist -> strong rump!)
    spine = [
        (0, -0.44, 0.46),
        (0, -0.26, 0.50),
        (0, -0.02, 0.49),
        (0, 0.22, 0.46),
        (0, 0.42, 0.44),
        (0, 0.52, 0.42),
    ]
    radii = [
        (0.11, 0.13),
        (0.185, 0.20),
        (0.165, 0.175),
        (0.135, 0.13),
        (0.145, 0.155),
        (0.085, 0.095),
    ]
    loft_tube("WF_Torso", spine, radii, segs=18, m=fur, smooth=True)
    # Pale chest & belly ruff flowing smoothly along underside
    loft_tube("WF_Belly", [(0, -0.40, 0.38), (0, -0.18, 0.37), (0, 0.12, 0.38)], [(0.11, 0.09), (0.145, 0.10), (0.09, 0.07)], segs=14, m=fur_lt, smooth=True)
    # Dark dorsal ridge stripe & layered sculpted shoulder mane (NOT detached triangles!)
    loft_tube("WF_Dorsal", [(0, -0.42, 0.59), (0, -0.15, 0.66), (0, 0.18, 0.60), (0, 0.46, 0.55)], [(0.10, 0.06), (0.135, 0.075), (0.085, 0.045), (0.055, 0.035)], segs=14, m=fur_dk, smooth=True)
    for i, ang in enumerate((-0.7, -0.35, 0.0, 0.35, 0.7)):
        cone_x = math.sin(ang) * 0.16
        cone_z = 0.55 + math.cos(ang) * 0.08
        cyl(f"WF_Mane_{i}", 0.078, 0.015, 0.22, 9, (cone_x, -0.34, cone_z), (0.85, 0, -ang * 0.6), m=fur_dk if i % 2 == 0 else fur, smooth=True)

    # Strong sculpted neck & fierce narrow wolf head
    loft_tube("WF_Neck", [(0, -0.36, 0.50), (0, -0.50, 0.58), (0, -0.60, 0.63)], [(0.135, 0.145), (0.12, 0.125), (0.105, 0.105)], segs=16, m=fur, smooth=True)
    sphere("WF_Skull", 0.125, (0.98, 1.15, 0.92), (0, -0.66, 0.66), segs=18, rings=14, m=fur, smooth=True)
    # Cheek fur ruffs sweeping back
    for sx in (-1, 1):
        cyl("WF_Cheek", 0.068, 0.014, 0.18, 9, (sx * 0.115, -0.61, 0.62), (0.65, 0, sx * 0.85), m=fur_lt, smooth=True)
        # Fur-lined pointed wolf ears angled alertly forward
        cyl("WF_Ear", 0.050, 0.010, 0.16, 10, (sx * 0.085, -0.60, 0.80), (-0.18, sx * 0.22, 0), m=fur_dk, smooth=True)
        cyl("WF_EarIn", 0.032, 0.008, 0.11, 8, (sx * 0.085, -0.62, 0.79), (-0.18, sx * 0.22, 0), m=fur_lt, smooth=True)
        # Fierce furrowed brow + recessed glowing amber eyes
        box("WF_Brow", (0.065, 0.05, 0.025), (sx * 0.068, -0.745, 0.715), (0, sx * 0.28, -sx * 0.18), m=fur_dk, bevel=0.006, smooth=True)
        sphere("WF_Eye", 0.024, (1, 1, 0.85), (sx * 0.062, -0.75, 0.69), segs=12, rings=8, m=eye, smooth=True)

    # Upper sculpted snout + wet dark nose + upper fangs
    loft_tube("WF_Snout", [(0, -0.70, 0.64), (0, -0.84, 0.62), (0, -0.94, 0.61)], [(0.088, 0.068), (0.065, 0.052), (0.044, 0.036)], segs=14, m=fur, smooth=True)
    sphere("WF_Nose", 0.032, (1.15, 0.9, 0.85), (0, -0.96, 0.625), segs=12, rings=10, m=nose, smooth=True)
    for sx in (-1, 1):
        cyl("WF_UFang", 0.011, 0.002, 0.048, 8, (sx * 0.028, -0.90, 0.568), (math.pi, 0, 0), m=fang, smooth=True)

    # Articulated Lower Jaw pivot (`head_jaw`) for biting/snapping combat animation!
    jaw = pivot("head_jaw", (0, -0.68, 0.59))
    loft_tube("WF_Jaw", [(0, -0.69, 0.585), (0, -0.82, 0.555), (0, -0.91, 0.555)], [(0.068, 0.034), (0.050, 0.028), (0.034, 0.022)], segs=12, m=fur_lt, smooth=True, parent=jaw)
    box("WF_Tongue", (0.048, 0.14, 0.016), (0, -0.81, 0.578), m=mouth, bevel=0.005, smooth=True, parent=jaw)
    for sx in (-1, 1):
        cyl("WF_LFang", 0.010, 0.002, 0.040, 8, (sx * 0.022, -0.89, 0.582), m=fang, smooth=True, parent=jaw)

    # Sculpted muscular forelegs & angled hindlegs with paws and claws
    for sx in (-1, 1):
        # Foreleg
        loft_tube("WF_FLeg", [(sx * 0.115, -0.31, 0.44), (sx * 0.115, -0.34, 0.24), (sx * 0.115, -0.36, 0.05)], [(0.072, 0.082), (0.050, 0.055), (0.042, 0.044)], segs=12, m=fur_dk, smooth=True)
        sphere("WF_FPaw", 0.052, (0.95, 1.35, 0.62), (sx * 0.115, -0.40, 0.032), segs=12, rings=8, m=fur_lt, smooth=True)
        for cx in (-0.025, 0.0, 0.025):
            cyl("WF_FClaw", 0.009, 0.002, 0.038, 6, (sx * 0.115 + cx, -0.465, 0.022), (math.pi / 2 + 0.15, 0, 0), m=claw)
        # Hindleg (strong angled haunch)
        loft_tube("WF_HLeg", [(sx * 0.115, 0.34, 0.44), (sx * 0.12, 0.44, 0.24), (sx * 0.115, 0.38, 0.05)], [(0.095, 0.115), (0.055, 0.068), (0.042, 0.046)], segs=12, m=fur_dk, smooth=True)
        sphere("WF_HPaw", 0.052, (0.95, 1.35, 0.62), (sx * 0.115, 0.34, 0.032), segs=12, rings=8, m=fur_lt, smooth=True)

    # Thick sweeping curved bushy tail
    tail_pts = [(0, 0.49, 0.45), (0, 0.64, 0.48), (0, 0.80, 0.54), (0, 0.94, 0.66), (0, 1.02, 0.78)]
    loft_tube("WF_Tail", tail_pts, [0.072, 0.095, 0.105, 0.082, 0.024], segs=14, m=fur_dk, smooth=True)

    export_glb("creature_wolf")
    render_preview("creature_wolf")


# =====================================================================
# 6. BROWN BEAR — Massive Sculpted Nordic Grizzly (with head_jaw pivot!)
# =====================================================================
def build_brown_bear():
    clear_scene()
    fur = mat("BRFur", "#6d4528", 0.90)
    fur_dk = mat("BRFurDk", "#3d2514", 0.92)
    fur_lt = mat("BRFurLt", "#966640", 0.88)
    nose = mat("BRNose", "#1b1614", 0.30)
    eye = mat("BREye", "#1e120a", 0.14)
    fang = mat("BRFang", "#f4eedc", 0.28)
    mouth = mat("BRMouth", "#662020", 0.65)
    claw = mat("BRClaw", "#cfc2a8", 0.45)

    # Massive muscular barrel torso with iconic towering grizzly shoulder hump!
    spine = [
        (0, -0.44, 0.47),
        (0, -0.24, 0.56),
        (0, 0.02, 0.51),
        (0, 0.28, 0.49),
        (0, 0.48, 0.45),
    ]
    radii = [
        (0.22, 0.21),
        (0.275, 0.29),
        (0.285, 0.265),
        (0.265, 0.255),
        (0.18, 0.175),
    ]
    loft_tube("BR_Torso", spine, radii, segs=20, m=fur, smooth=True)
    # Towering shoulder hump blended smoothly into upper back
    sphere("BR_Hump", 0.24, (1.06, 1.32, 0.62), (0, -0.22, 0.66), segs=18, rings=14, m=fur_dk, smooth=True)
    sphere("BR_Rump", 0.21, (1.08, 1.05, 0.88), (0, 0.34, 0.55), segs=18, rings=12, m=fur, smooth=True)

    # Broad thick neck & rounded sculpted bear skull
    loft_tube("BR_Neck", [(0, -0.38, 0.52), (0, -0.54, 0.57)], [(0.21, 0.20), (0.18, 0.18)], segs=16, m=fur_dk, smooth=True)
    sphere("BR_Head", 0.185, (1.04, 1.05, 0.96), (0, -0.64, 0.59), segs=20, rings=14, m=fur, smooth=True)
    # Small iconic round bear ears
    for sx in (-1, 1):
        sphere("BR_Ear", 0.058, (0.95, 0.65, 1.0), (sx * 0.135, -0.58, 0.745), segs=12, rings=10, m=fur_dk, smooth=True)
        sphere("BR_EarIn", 0.034, (0.9, 0.55, 0.9), (sx * 0.135, -0.60, 0.745), segs=10, rings=8, m=fur_lt, smooth=True)
        # Heavy brow + small fierce dark glinting eyes
        sphere("BR_Brow", 0.048, (1.2, 0.8, 0.6), (sx * 0.088, -0.77, 0.655), segs=10, rings=8, m=fur_dk, smooth=True)
        sphere("BR_Eye", 0.022, (1, 1, 1), (sx * 0.082, -0.79, 0.635), segs=10, rings=8, m=eye, smooth=True)

    # Light tan sculpted grizzly muzzle + wet nose + upper fangs
    loft_tube("BR_Muzzle", [(0, -0.70, 0.575), (0, -0.84, 0.555), (0, -0.92, 0.545)], [(0.115, 0.088), (0.088, 0.070), (0.068, 0.055)], segs=14, m=fur_lt, smooth=True)
    sphere("BR_Nose", 0.042, (1.15, 0.9, 0.85), (0, -0.94, 0.57), segs=12, rings=10, m=nose, smooth=True)
    for sx in (-1, 1):
        cyl("BR_UFang", 0.013, 0.003, 0.048, 8, (sx * 0.036, -0.88, 0.505), (math.pi, 0, 0), m=fang, smooth=True)

    # Articulated Lower Jaw pivot (`head_jaw`) for roaring/biting animation!
    jaw = pivot("head_jaw", (0, -0.68, 0.52))
    loft_tube("BR_Jaw", [(0, -0.69, 0.515), (0, -0.82, 0.49), (0, -0.89, 0.49)], [(0.088, 0.045), (0.068, 0.038), (0.048, 0.030)], segs=12, m=fur_lt, smooth=True, parent=jaw)
    box("BR_Tongue", (0.065, 0.14, 0.02), (0, -0.80, 0.515), m=mouth, bevel=0.006, smooth=True, parent=jaw)
    for sx in (-1, 1):
        cyl("BR_LFang", 0.012, 0.003, 0.042, 8, (sx * 0.030, -0.86, 0.525), m=fang, smooth=True, parent=jaw)

    # Massive pillar legs with dark lower fur & prominent curved ivory grizzly claws
    for sx in (-1, 1):
        loft_tube("BR_FLeg", [(sx * 0.185, -0.32, 0.46), (sx * 0.19, -0.34, 0.24), (sx * 0.185, -0.35, 0.07)], [(0.135, 0.145), (0.105, 0.112), (0.095, 0.098)], segs=14, m=fur_dk, smooth=True)
        sphere("BR_FPaw", 0.095, (1.05, 1.32, 0.65), (sx * 0.185, -0.40, 0.048), segs=14, rings=10, m=fur_dk, smooth=True)
        for cx in (-0.05, -0.018, 0.018, 0.05):
            cyl("BR_FClaw", 0.014, 0.003, 0.072, 8, (sx * 0.185 + cx, -0.52, 0.032), (math.pi / 2 + 0.18, 0, 0), m=claw, smooth=True)
        loft_tube("BR_HLeg", [(sx * 0.19, 0.32, 0.46), (sx * 0.20, 0.36, 0.24), (sx * 0.19, 0.33, 0.07)], [(0.145, 0.16), (0.108, 0.118), (0.092, 0.098)], segs=14, m=fur_dk, smooth=True)
        sphere("BR_HPaw", 0.095, (1.05, 1.32, 0.65), (sx * 0.19, 0.28, 0.048), segs=14, rings=10, m=fur_dk, smooth=True)
        for cx in (-0.045, -0.015, 0.015, 0.045):
            cyl("BR_HClaw", 0.012, 0.003, 0.058, 8, (sx * 0.19 + cx, 0.16, 0.030), (math.pi / 2 + 0.18, 0, 0), m=claw, smooth=True)

    # Stubby bear tail
    sphere("BR_Tail", 0.068, (1.0, 1.1, 0.95), (0, 0.56, 0.45), segs=12, rings=8, m=fur_dk, smooth=True)

    export_glb("creature_brown_bear")
    render_preview("creature_brown_bear")


# =====================================================================
# 7. DRAUGR — Hulking Undead Viking Warrior (full combat pivots!)
# =====================================================================
def build_draugr():
    clear_scene()
    skin = mat("DRSkin", "#5b6d6c", 0.80)
    iron = mat("DRIron", "#4c565f", 0.42, 0.85)
    iron_rust = mat("DRRust", "#6e4e3a", 0.72, 0.45)
    steel = mat("DRSteel", "#8ea1ad", 0.32, 0.90)
    fur = mat("DRFur", "#423a35", 0.92)
    leather = mat("DRLeather", "#3f281a", 0.82)
    cloth = mat("DRCloth", "#2c3d42", 0.90)
    gold = mat("DRGold", "#a8833e", 0.44, 0.78)
    cyan = mat("DRCyan", "#4ff2ff", 0.15, 0.0, emit="#19e2ff", emit_strength=3.2)

    # Heavy armored boots & legs
    for sx in (-1, 1):
        box("DR_Boot", (0.145, 0.24, 0.14), (sx * 0.155, -0.04, 0.07), m=leather, bevel=0.020)
        loft_tube("DR_Leg", [(sx * 0.155, 0, 0.12), (sx * 0.15, 0.01, 0.42), (sx * 0.145, 0, 0.68)], [0.095, 0.088, 0.11], segs=14, m=iron, smooth=True)
        box("DR_Knee", (0.13, 0.07, 0.11), (sx * 0.15, -0.09, 0.43), m=iron_rust, bevel=0.014)

    # Torn wool skirt & studded war belt
    cyl("DR_Skirt", 0.29, 0.22, 0.28, 12, (0, 0, 0.74), m=cloth, bevel=0.012)
    torus("DR_Belt", 0.23, 0.036, (0, 0, 0.86), seg_maj=16, seg_min=8, m=leather)
    box("DR_Buckle", (0.10, 0.05, 0.085), (0, -0.255, 0.86), m=gold, bevel=0.008)

    # Hulking broad chest cuirass with glowing spectral frost-cyan rune fissure
    loft_tube("DR_Torso", [(0, 0, 0.86), (0, 0.01, 1.12), (0, 0.02, 1.32)], [(0.22, 0.17), (0.29, 0.21), (0.25, 0.18)], segs=16, m=iron, smooth=True)
    box("DR_RuneFissure", (0.045, 0.025, 0.24), (0, -0.20, 1.12), m=cyan, bevel=0.005)
    box("DR_RuneCross", (0.16, 0.025, 0.038), (0, -0.20, 1.16), m=cyan, bevel=0.004)
    # Tattered fur mantle across shoulders + rusted iron pauldrons
    torus("DR_FurMantle", 0.27, 0.072, (0, 0.02, 1.30), (0.10, 0, 0), seg_maj=16, seg_min=10, m=fur)
    for sx in (-1, 1):
        sphere("DR_Pauldron", 0.145, (1.1, 1.05, 0.9), (sx * 0.30, 0.0, 1.28), segs=14, rings=10, m=iron_rust, smooth=True)

    # Head Pivot (`head_group`) — horned Viking helm + glowing eyes + braided frost-grey beard
    hg = pivot("head_group", (0, 0, 1.36))
    sphere("DR_Head", 0.14, (0.95, 1.0, 1.1), (0, -0.01, 1.48), segs=16, rings=12, m=skin, smooth=True, parent=hg)
    for sx in (-1, 1):
        sphere("DR_Eye", 0.026, (1.2, 0.7, 0.8), (sx * 0.052, -0.14, 1.50), m=cyan, parent=hg)
    # Beard braids
    loft_tube("DR_Beard", [(0, -0.11, 1.43), (0, -0.14, 1.29), (0, -0.13, 1.17)], [(0.095, 0.055), (0.068, 0.045), (0.025, 0.022)], segs=10, m=fur, smooth=True, parent=hg)
    # Domed Viking spangenhelm + bronze nose guard + curving horns
    sphere("DR_Helm", 0.158, (1.02, 1.06, 0.92), (0, 0.0, 1.56), segs=16, rings=12, m=iron, smooth=True, parent=hg)
    torus("DR_HelmRim", 0.158, 0.020, (0, 0, 1.53), seg_maj=16, seg_min=8, m=gold, parent=hg)
    box("DR_NoseGuard", (0.032, 0.035, 0.11), (0, -0.158, 1.50), m=gold, bevel=0.005, parent=hg)
    for sx in (-1, 1):
        hpts = [
            (sx * 0.13, 0.0, 1.57),
            (sx * 0.25, 0.02, 1.66),
            (sx * 0.30, -0.02, 1.80),
            (sx * 0.24, -0.06, 1.92),
        ]
        loft_tube(f"DR_Horn_{sx}", hpts, [0.042, 0.032, 0.022, 0.006], segs=10, m=mat("DRHorn", "#c8bca2", 0.62), smooth=True, parent=hg)

    # Right Arm + Weapon Pivot (`right_arm_weapon`) — jagged glowing Draugr Great-Axe!
    ra = pivot("right_arm_weapon", (-0.32, 0, 1.24))
    loft_tube("DR_RArm", [(-0.32, 0, 1.24), (-0.42, -0.08, 1.04), (-0.46, -0.22, 0.96)], [0.082, 0.070, 0.062], segs=12, m=skin, smooth=True, parent=ra)
    sphere("DR_RFist", 0.072, (1, 1, 1), (-0.47, -0.25, 0.96), m=iron_rust, parent=ra)
    cyl("DR_AxeShaft", 0.028, 0.026, 1.18, 10, (-0.47, -0.25, 1.22), (0.08, 0, 0), m=leather, bevel=0.004, parent=ra)
    # Curved bearded axe head with glowing frost-cyan cutting edge hugging the blade cleanly!
    axe_pts = [(0.0, 0.05), (0.24, 0.18), (0.31, 0.02), (0.22, -0.22), (0.0, -0.05)]
    axe_h = extrude_profile_y("DR_AxeHead", axe_pts, -0.028, 0.028, m=steel, bevel=0.006, parent=None)
    axe_h.location = (-0.47, -0.26, 1.66)
    axe_h.rotation_euler = (0.08, 0, -math.pi / 2)
    attach(axe_h, ra)
    box("DR_AxeGlow", (0.026, 0.028, 0.28), (-0.47, -0.545, 1.62), (0.08, 0, 0), m=cyan, bevel=0.003, parent=ra)

    # Left Arm + Shield Pivot (`left_arm_shield`) — battle-scarred round Viking shield!
    la = pivot("left_arm_shield", (0.32, 0, 1.24))
    loft_tube("DR_LArm", [(0.32, 0, 1.24), (0.42, -0.10, 1.05), (0.40, -0.24, 0.98)], [0.082, 0.070, 0.062], segs=12, m=skin, smooth=True, parent=la)
    # Build shield in world space, then attach cleanly to `la` so pivot transform stays exact!
    sh_grp = make_viking_shield("DR_Shield", (0.42, -0.29, 1.00), (0, 0, 0.42), radius=0.28, color_hex="#3f474d", color2_hex="#8f3229", parent=None)
    attach(sh_grp, la)

    export_glb("creature_draugr")
    render_preview("creature_draugr")


# =====================================================================
# 8. FALLEN VALKYRIE — Majestic Winged Boss (full articulated pivots!)
# =====================================================================
def build_fallen_valkyrie():
    clear_scene()
    armor = mat("VKArmor", "#2d3540", 0.30, 0.90)
    gold = mat("VKGold", "#e0b14d", 0.24, 0.92)
    crimson = mat("VKCrimson", "#8c242c", 0.72)
    skin = mat("VKSkin", "#d9d2c9", 0.60)
    hair = mat("VKHair", "#23262e", 0.80)
    feather_lt = mat("VKFeatherLt", "#e2e6ea", 0.66)
    feather_md = mat("VKFeatherMd", "#9aa4b0", 0.72)
    feather_dk = mat("VKFeatherDk", "#2b323d", 0.76)
    steel = mat("VKSteel", "#d2e2ed", 0.18, 0.94)
    ice = mat("VKIce", "#70f0ff", 0.12, 0.0, emit="#38dcff", emit_strength=3.0)

    # Graceful armored legs & greaves
    for sx in (-1, 1):
        box("VK_Boot", (0.115, 0.20, 0.12), (sx * 0.115, -0.03, 0.06), m=gold, bevel=0.018)
        loft_tube("VK_Leg", [(sx * 0.115, 0, 0.12), (sx * 0.11, 0, 0.44), (sx * 0.105, 0, 0.72)], [0.068, 0.066, 0.088], segs=14, m=armor, smooth=True)
        sphere("VK_Knee", 0.064, (1, 0.9, 1.1), (sx * 0.11, -0.06, 0.45), m=gold, smooth=True)

    # Flowing layered crimson battle-skirt + gilded waist tassets
    cyl("VK_Skirt", 0.30, 0.17, 0.38, 16, (0, 0, 0.70), m=crimson, bevel=0.014, smooth=True)
    for sx in (-1, 1):
        box("VK_Tasset", (0.14, 0.04, 0.22), (sx * 0.13, -0.17, 0.76), (0.12, 0, sx * 0.22), m=gold, bevel=0.008)

    # Sculpted breastplate, gold gorget & fluted shoulder pauldrons
    loft_tube("VK_Torso", [(0, 0, 0.88), (0, 0, 1.14), (0, 0, 1.32)], [(0.16, 0.13), (0.22, 0.165), (0.18, 0.14)], segs=16, m=armor, smooth=True)
    torus("VK_Belt", 0.17, 0.028, (0, 0, 0.89), seg_maj=16, seg_min=8, m=gold)
    box("VK_BreastTrim", (0.22, 0.04, 0.16), (0, -0.155, 1.15), m=gold, bevel=0.010)
    for sx in (-1, 1):
        sphere("VK_Pauldron", 0.125, (1.15, 1.0, 0.82), (sx * 0.24, 0, 1.28), segs=14, rings=10, m=gold, smooth=True)

    # Head Pivot (`head_group`) — winged golden valkyrie helm + glowing pale-ice eyes
    hg = pivot("head_group", (0, 0, 1.36))
    sphere("VK_Head", 0.122, (0.94, 1.0, 1.08), (0, -0.01, 1.48), segs=16, rings=12, m=skin, smooth=True, parent=hg)
    loft_tube("VK_Hair", [(0, 0.08, 1.48), (0, 0.14, 1.28), (0, 0.17, 1.05)], [(0.12, 0.07), (0.14, 0.06), (0.09, 0.04)], segs=12, m=hair, smooth=True, parent=hg)
    for sx in (-1, 1):
        sphere("VK_Eye", 0.022, (1.2, 0.7, 0.8), (sx * 0.046, -0.122, 1.49), m=ice, parent=hg)
    sphere("VK_Helm", 0.136, (1.02, 1.05, 0.90), (0, 0, 1.56), segs=16, rings=12, m=gold, smooth=True, parent=hg)
    box("VK_HelmCrest", (0.036, 0.18, 0.14), (0, 0.02, 1.69), m=crimson, bevel=0.008, parent=hg)
    for sx in (-1, 1):
        # Swept miniature golden helm wings (position BEFORE attach!)
        pts = [(0, 0), (0.18, 0.16), (0.14, 0.22), (0, 0.08)]
        hw = extrude_profile_y(f"VK_HelmWing_{sx}", [(sx * x, z) for (x, z) in pts], -0.014, 0.014, m=feather_lt, bevel=0.003, parent=None)
        hw.location = (sx * 0.11, -0.01, 1.56)
        attach(hw, hg)

    # Magnificent Multi-Tiered Sculpted Feathered Wings (`wing_l`, `wing_r`)!
    for sx, wname in ((-1, "wing_r"), (1, "wing_l")):
        wp = pivot(wname, (sx * 0.14, 0.12, 1.26))
        # Curved arched wing arm bone
        arm_pts = [
            (sx * 0.14, 0.12, 1.26),
            (sx * 0.42, 0.22, 1.52),
            (sx * 0.78, 0.26, 1.66),
            (sx * 1.12, 0.22, 1.58),
        ]
        loft_tube(f"VK_WingBone_{sx}", arm_pts, [0.055, 0.046, 0.034, 0.018], segs=10, m=gold, smooth=True, parent=wp)
        # 3 overlapping tiers of tapered curved feathers attached cleanly AFTER world positioning!
        for tier, count, f_len, f_w, z_drop, y_off, mat_f in (
            (0, 9, 0.72, 0.095, 0.18, 0.03, feather_dk),
            (1, 8, 0.50, 0.082, 0.08, 0.00, feather_md),
            (2, 7, 0.32, 0.072, 0.00, -0.025, feather_lt),
        ):
            for i in range(count):
                t = i / max(1, count - 1)
                fx = sx * (0.20 + t * 0.88)
                fy = 0.20 + t * 0.06 + y_off
                fz = 1.38 + math.sin(t * math.pi * 0.82) * 0.26 - z_drop * 0.22
                sweep = sx * (0.25 + t * 0.72)
                cur_len = f_len * (0.72 + 0.38 * math.sin(t * math.pi * 0.88))
                fpts = [
                    (-f_w * 0.45, 0.0),
                    (f_w * 0.45, 0.0),
                    (f_w * 0.38, -cur_len * 0.72),
                    (0.0, -cur_len),
                    (-f_w * 0.38, -cur_len * 0.72),
                ]
                fo = extrude_profile_y(f"VK_Feath_{sx}_{tier}_{i}", fpts, -0.014, 0.014, m=mat_f, bevel=0.004, parent=None)
                fo.location = (fx, fy, fz)
                fo.rotation_euler = (0.14 + t * 0.10, -sweep * 0.62, sx * 0.10)
                attach(fo, wp)

    # Right Arm + Gleaming Ornate War Spear (`right_arm_weapon`)
    ra = pivot("right_arm_weapon", (-0.26, 0, 1.24))
    loft_tube("VK_RArm", [(-0.26, 0, 1.24), (-0.34, -0.08, 1.04), (-0.38, -0.22, 0.98)], [0.056, 0.048, 0.044], segs=12, m=armor, smooth=True, parent=ra)
    cyl("VK_SpearShaft", 0.018, 0.018, 1.98, 10, (-0.39, -0.22, 1.18), m=gold, parent=ra)
    cyl("VK_SpearTip", 0.058, 0.004, 0.34, 6, (-0.39, -0.22, 2.28), m=steel, parent=ra)
    box("VK_SpearGlow", (0.022, 0.022, 0.18), (-0.39, -0.22, 2.22), m=ice, bevel=0.003, parent=ra)

    # Left Arm + Ornate Octagonal Bronze-Rimmed Shield (`left_arm_shield`)
    la = pivot("left_arm_shield", (0.26, 0, 1.24))
    loft_tube("VK_LArm", [(0.26, 0, 1.24), (0.34, -0.10, 1.04), (0.34, -0.22, 0.98)], [0.056, 0.048, 0.044], segs=12, m=armor, smooth=True, parent=la)
    sh = pivot("VK_Shield", (0.38, -0.26, 1.02), None)
    sh.rotation_euler = (0, 0, 0.45)
    cyl("VK_ShBase", 0.24, 0.24, 0.028, 8, (0.38, -0.26, 1.02), (math.pi / 2, 0, math.pi / 8 + 0.45), m=crimson, bevel=0.005, parent=sh)
    torus("VK_ShRim", 0.24, 0.022, (0.38, -0.266, 1.02), (math.pi / 2, 0, 0.45), seg_maj=8, seg_min=8, m=gold, parent=sh)
    sphere("VK_ShBoss", 0.072, (1, 0.55, 1), (0.38, -0.282, 1.02), m=ice, parent=sh)
    attach(sh, la)

    export_glb("creature_fallen_valkyrie")
    render_preview("creature_fallen_valkyrie")


# =====================================================================
# 9. RESOURCE: STONE (RUNE) — Distinct Ley-Crystal & Carved Shard Cairn!
# =====================================================================
def build_resource_lore():
    clear_scene()
    stone = mat("RLStone", "#6b737c", 0.84)
    stone_lt = mat("RLStoneLt", "#8d96a0", 0.78)
    stone_dk = mat("RLStoneDk", "#474d54", 0.88)
    moss = mat("RLMoss", "#54763a", 0.88)
    cyan = mat("RLCyan", "#4cf2ff", 0.14, 0.0, emit="#1fd8ff", emit_strength=3.0)
    crystal = mat("RLCrystal", "#72f5ff", 0.12, 0.18, emit="#38dcff", emit_strength=1.9)

    # Low rugged granite cairn mound (NO flat square building plinth!)
    ico("RL_Mound", 0.34, (1.18, 0.96, 0.30), (0, 0, 0.08), subdiv=2, jitter=0.18, seed=4, m=stone_dk)
    ico("RL_Moss1", 0.18, (1.15, 0.85, 0.36), (-0.18, -0.14, 0.13), subdiv=1, jitter=0.22, seed=9, m=moss)
    ico("RL_Moss2", 0.16, (1.1, 0.9, 0.34), (0.20, 0.12, 0.12), subdiv=1, jitter=0.22, seed=11, m=moss)

    # 3 distinct angled carved basalt shards clustered naturally in a crescent!
    # Main tilted hero shard with runes cleanly inset inside the carved stone face!
    hero = pivot("RL_HeroGroup", (0, 0, 0))
    p1 = [(-0.17, 0.10), (0.17, 0.10), (0.20, 0.48), (0.10, 0.86), (-0.11, 0.80), (-0.20, 0.46)]
    extrude_profile_y("RL_MainShard", p1, -0.09, 0.09, m=stone, bevel=0.018, parent=hero)
    for sy in (-0.098, 0.098):
        box("RL_RuneStem", (0.028, 0.018, 0.42), (0.0, sy, 0.46), m=cyan, bevel=0.003, parent=hero)
        box("RL_RuneArmR", (0.024, 0.018, 0.15), (0.052, sy, 0.54), (0, 0.62, 0), m=cyan, bevel=0.003, parent=hero)
        box("RL_RuneArmL", (0.024, 0.018, 0.15), (-0.052, sy, 0.54), (0, -0.62, 0), m=cyan, bevel=0.003, parent=hero)
        sphere("RL_RuneDot", 0.024, (1, 0.5, 1), (0.0, sy, 0.29), m=cyan, parent=hero)
    hero.rotation_euler = (0.04, -0.08, 0.14)

    # Flanking smaller angled carved shards
    s2 = cyl("RL_LeftShard", 0.12, 0.032, 0.58, 6, (-0.24, 0.06, 0.32), (0.12, -0.34, 0.42), m=stone_lt, bevel=0.012)
    box("RL_LeftGlow", (0.022, 0.022, 0.24), (-0.26, -0.03, 0.36), (0.12, -0.34, 0.42), m=cyan, bevel=0.003)
    s3 = cyl("RL_RightShard", 0.10, 0.028, 0.46, 5, (0.23, 0.08, 0.26), (-0.10, 0.36, -0.30), m=stone_dk, bevel=0.010)
    void = (s2, s3)

    # Glowing ley-crystal clusters bursting out of rocky crevices!
    for i, (cx, cy, cz, rx, ry, h) in enumerate((
        (0.14, -0.18, 0.22, -0.35, 0.28, 0.28),
        (0.22, -0.14, 0.17, -0.25, 0.55, 0.20),
        (-0.14, -0.20, 0.19, -0.42, -0.24, 0.23),
        (0.02, 0.20, 0.20, 0.36, 0.08, 0.24),
    )):
        cyl(f"RL_Crystal_{i}", 0.048, 0.008, h, 6, (cx, cy, cz), (rx, ry, 0.2 * i), m=crystal, bevel=0.003)

    export_glb("resource_lore")
    render_preview("resource_lore")


# =====================================================================
# 10. TIMBER PALISADE · 1pt (`border_wall_normal.glb`) — Seamless & Rich!
# =====================================================================
def build_wall_normal():
    clear_scene()
    oak = mat("WNOak", "#6b3e1f", 0.80)
    oak_dk = mat("WNOakDk", "#402410", 0.85)
    oak_lt = mat("WNOakLt", "#965e33", 0.76)
    endgrain = mat("WNEnd", "#ba8956", 0.80)
    iron = mat("WNIron", "#3d454c", 0.38, 0.86)
    brass = mat("WNBrass", "#c49642", 0.36, 0.82)
    rope = mat("WNRope", "#7a5e3c", 0.90)
    soil = mat("WNSoil", "#4d3c28", 0.94)
    moss = mat("WNMoss", "#567538", 0.88)

    # Subtle grounded earth berm anchoring stakes cleanly at z=0.00
    box("WN_Berm", (0.62, 0.16, 0.045), (0, 0, 0.022), m=soil, bevel=0.015)

    # 9 stout beveled alternating sharpened oak palisade stakes spanning -0.28..+0.28
    for i in range(9):
        x = -0.256 + i * 0.064
        h = 0.36 + (0.042 if i % 2 == 0 else -0.012) + ((i % 3) - 1) * 0.008
        tilt = ((i % 3) - 1) * 0.022
        m_stake = oak if i % 2 == 0 else (oak_lt if i % 3 == 1 else oak_dk)
        cyl(f"WN_Stake_{i}", 0.036, 0.033, h - 0.075, 8, (x, 0, (h - 0.075) * 0.5 + 0.02), (0, tilt, 0), m=m_stake, bevel=0.004)
        # Sharp beveled axe-hewn point with lighter cut endgrain
        cyl(f"WN_Tip_{i}", 0.033, 0.006, 0.085, 8, (x + tilt * 0.16, 0, h - 0.015), (0, tilt, 0), m=endgrain, bevel=0.002)
        # Iron collar anchoring stake into soil
        cyl(f"WN_Foot_{i}", 0.040, 0.040, 0.032, 8, (x, 0, 0.052), m=iron)

    # Continuous front & rear oak horizontal cross-rails spanning full interlocking width (0.63)
    for z in (0.115, 0.255):
        for sy in (-0.048, 0.048):
            box("WN_Rail", (0.63, 0.036, 0.052), (0, sy, z), m=oak_dk, bevel=0.008)
        # Forged iron vertical binding straps + brass rivets
        for rx in (-0.21, 0.0, 0.21):
            box("WN_Strap", (0.026, 0.145, 0.060), (rx, 0, z), m=iron, bevel=0.004)
            for sy in (-0.076, 0.076):
                sphere("WN_Rivet", 0.009, (1, 0.65, 1), (rx, sy, z), m=brass)

    # Reinforced taller corner end-posts with wrapped tarred rope bindings for seamless tile joints
    for sx in (-0.295, 0.295):
        box("WN_EndPost", (0.068, 0.105, 0.42), (sx, 0, 0.21), m=oak_dk, bevel=0.012)
        box("WN_EndCap", (0.074, 0.110, 0.028), (sx, 0, 0.425), m=iron, bevel=0.005)
        for rz in (0.14, 0.18, 0.22):
            torus("WN_Rope", 0.052, 0.009, (sx, 0, rz), seg_maj=12, seg_min=6, m=rope)

    # Small moss tufts tucked cleanly along soil edge
    for mx, my in ((-0.16, -0.075), (0.09, 0.072), (0.20, -0.070)):
        ico("WN_Moss", 0.028, (1.3, 0.85, 0.55), (mx, my, 0.038), subdiv=1, jitter=0.22, seed=int((mx + 1) * 30), m=moss)

    export_glb("border_wall_normal")
    render_preview("border_wall_normal")


# =====================================================================
# 11. BASALT RAMPART · 2pt (`border_wall_rough.glb`) — Grounded & Seamless!
# =====================================================================
def build_wall_rough():
    clear_scene()
    basalt = mat("WRBasalt", "#4c5964", 0.82)
    basalt_lt = mat("WRBasaltLt", "#6c7b86", 0.78)
    basalt_dk = mat("WRBasaltDk", "#2e373f", 0.88)
    mortar = mat("WRMortar", "#20262b", 0.94)
    moss = mat("WRMoss", "#506e3a", 0.90)
    iron = mat("WRIron", "#444d54", 0.42, 0.85)

    # Wide battered solid foundation rooted cleanly at z = 0.00 (no floating!)
    box("WR_Base", (0.64, 0.25, 0.08), (0, 0, 0.04), m=basalt_dk, bevel=0.016)
    # Recessed dark mortar core so every joint looks genuinely deep and solid
    box("WR_Core", (0.61, 0.185, 0.34), (0, 0, 0.21), m=mortar, bevel=0.010)

    # 3 tightly staggered courses of beveled fitted ashlar basalt/granite blocks!
    rng = random.Random(2026)
    for row in range(3):
        z = 0.115 + row * 0.095
        x = -0.30 + (row % 2) * 0.055
        while x < 0.31:
            w = 0.105 + rng.uniform(-0.012, 0.018)
            if x + w * 0.5 > 0.315:
                w = max(0.06, (0.315 - x + w * 0.5))
            cy_off = rng.uniform(-0.008, 0.008)
            depth = 0.215 - row * 0.010
            m_blk = basalt_lt if (rng.random() > 0.58) else (basalt if rng.random() > 0.25 else basalt_dk)
            box(
                f"WR_Blk_{row}_{x:.2f}",
                (w - 0.010, depth, 0.088),
                (x, cy_off, z),
                (rng.uniform(-0.015, 0.015), rng.uniform(-0.02, 0.02), rng.uniform(-0.015, 0.015)),
                m=m_blk,
                bevel=0.013,
                segs=2,
            )
            x += w

    # Continuous chisel-dressed sloped crenellated coping capstones (NO ugly floating balls!)
    for i, cx in enumerate((-0.24, -0.08, 0.08, 0.24)):
        h = 0.075 if i % 2 == 0 else 0.105
        box(f"WR_Cope_{i}", (0.155, 0.21, h), (cx, 0, 0.365 + h * 0.5), m=basalt_lt if i % 2 else basalt, bevel=0.016, segs=2)
    # Continuous sloped ridge bevel cap tying corners cleanly
    box("WR_RidgeLedge", (0.63, 0.225, 0.036), (0, 0, 0.355), m=basalt_dk, bevel=0.010)

    # Sturdy low flanking buttress piers at both ends so junctions lock gaplessly
    for sx in (-0.30, 0.30):
        box("WR_Pier", (0.095, 0.245, 0.42), (sx, 0, 0.21), m=basalt_dk, bevel=0.015)
        box("WR_PierCap", (0.115, 0.265, 0.055), (sx, 0, 0.435), m=basalt_lt, bevel=0.014)
        box("WR_IronClamp", (0.045, 0.255, 0.026), (sx, 0, 0.30), m=iron, bevel=0.004)

    # Subtle natural moss cushions tucked cleanly into mortar seams
    for mx, my, mz in ((-0.16, -0.108, 0.11), (0.04, 0.106, 0.21), (0.18, -0.102, 0.33), (-0.06, -0.104, 0.36)):
        ico("WR_Moss", 0.038, (1.4, 0.42, 0.55), (mx, my, mz), subdiv=1, jitter=0.22, seed=int((mx + 2) * 40), m=moss)

    export_glb("border_wall_rough")
    render_preview("border_wall_rough")


if __name__ == "__main__":
    builders = [
        build_longhouse,
        build_runestone,
        build_fortress,
        build_forge,
        build_wolf,
        build_brown_bear,
        build_draugr,
        build_fallen_valkyrie,
        build_resource_lore,
        build_wall_normal,
        build_wall_rough,
    ]
    for fn in builders:
        fn()
    print("ALL_11_DONE")

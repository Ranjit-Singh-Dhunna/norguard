"""
Blender 5.3.1 r16 TRUE Sculptural Redesign for the 4 Creatures:
  - Uses Blender VOXEL REMESH + SMOOTH to fuse organic wolf & bear bodies into
    ONE seamless, buttery, crease-free statue (ZERO glued balloons/tubes/blotches!)
  - Uses crisp faceted-bevel angular armor plates & SOLID continuous sculpted wing fans
    for Draugr & Fallen Valkyrie (ZERO thin wire bones, ZERO gaps, ZERO sausage limbs!)
  - Preserves ALL combat animation pivots:
      creature_wolf            -> head_jaw
      creature_brown_bear      -> head_jaw
      creature_draugr          -> head_group, left_arm_shield, right_arm_weapon
      creature_fallen_valkyrie -> head_group, left_arm_shield, right_arm_weapon, wing_l, wing_r
  - Clean warm matte Dorfromantik solid-color style matching r14 buildings/walls/cow/pines!
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "packages", "web", "public", "models")
)
PREVIEW_DIR = "/tmp/norguard_r16"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb(hx):
    h = hx.lstrip("#")
    vals = [int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in vals)


def mat(name, hx, rough=0.82, metal=0.02, emit=None, emit_s=0.0):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    c = srgb(hx)
    m.diffuse_color = (*c, 1.0)
    m.roughness = rough
    m.metallic = metal
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = (*c, 1.0)
    bs.inputs["Roughness"].default_value = rough
    bs.inputs["Metallic"].default_value = metal
    if emit and emit_s > 0:
        bs.inputs["Emission Color"].default_value = (*srgb(emit), 1.0)
        bs.inputs["Emission Strength"].default_value = emit_s
    return m


def shade(obj, smooth=False):
    for p in obj.data.polygons:
        p.use_smooth = smooth


def apply_mods(obj):
    bpy.context.view_layer.update()
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = bpy.data.meshes.new_from_object(ev)
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)


def bevel_obj(obj, w=0.010, segs=2):
    mod = obj.modifiers.new("Bev", "BEVEL")
    mod.width = w
    mod.segments = segs
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    apply_mods(obj)


def join_and_remesh(objs, name, voxel=0.024, smooth_iters=6, decimate=0.45, m=None, flat=False):
    """Fuses multiple primitive masses into ONE seamless sculpted organic mesh via Voxel Remesh + Smooth!"""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    rm = joined.modifiers.new("VoxelRemesh", "REMESH")
    rm.mode = "VOXEL"
    rm.voxel_size = voxel
    rm.use_smooth_shade = not flat
    sm = joined.modifiers.new("Smooth", "SMOOTH")
    sm.factor = 0.65
    sm.iterations = smooth_iters
    dc = joined.modifiers.new("Dec", "DECIMATE")
    dc.ratio = decimate
    apply_mods(joined)
    joined.data.materials.clear()
    if m:
        joined.data.materials.append(m)
    shade(joined, not flat)
    return joined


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


def box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), m=None, bev=0.010, segs=2, smooth=False, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bev > 0:
        bevel_obj(o, bev, segs)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def cyl(name, r1, r2, depth, verts=12, loc=(0, 0, 0), rot=(0, 0, 0), m=None, bev=0.0, smooth=False, parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if bev > 0:
        bevel_obj(o, bev, 2)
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


def torus(name, maj=0.15, mn=0.025, loc=(0, 0, 0), rot=(0, 0, 0), smaj=16, smin=8, m=None, smooth=True, parent=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=maj, minor_radius=mn, major_segments=smaj, minor_segments=smin, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def loft(name, pts, radii, segs=12, cap=True, m=None, smooth=False, parent=None):
    bm = bmesh.new()
    rings = []
    n = len(pts)
    for i, (pt, rad) in enumerate(zip(pts, radii)):
        p = Vector(pt)
        t = (Vector(pts[1]) - p).normalized() if i == 0 else ((p - Vector(pts[i - 1])).normalized() if i == n - 1 else (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized())
        if t.length < 1e-6:
            t = Vector((0, 0, 1))
        up = Vector((0, 0, 1)) if abs(t.z) < 0.92 else Vector((1, 0, 0))
        side = t.cross(up).normalized()
        norm = side.cross(t).normalized()
        rx, ry = (rad, rad) if isinstance(rad, (int, float)) else rad
        rings.append([bm.verts.new(p + side * (math.cos(2 * math.pi * s / segs) * rx) + norm * (math.sin(2 * math.pi * s / segs) * ry)) for s in range(segs)])
    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            s2 = (s + 1) % segs
            bm.faces.new((r0[s], r0[s2], r1[s2], r1[s]))
    if cap and rings:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def extrude_y(name, pts_xz, y0, y1, m=None, bev=0.008, smooth=False, parent=None):
    bm = bmesh.new()
    f = [bm.verts.new((x, y0, z)) for (x, z) in pts_xz]
    b = [bm.verts.new((x, y1, z)) for (x, z) in pts_xz]
    bm.faces.new(list(reversed(f)))
    bm.faces.new(b)
    n = len(pts_xz)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((f[i], f[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    if bev > 0:
        bevel_obj(o, bev, 2)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def ground_and_export(name):
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    min_z = min((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    if abs(min_z) > 1e-4:
        for r in [o for o in bpy.data.objects if o.parent is None]:
            r.location.z -= min_z
        bpy.context.view_layer.update()
    path = os.path.join(OUT_DIR, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=False, export_yup=True, export_materials="EXPORT")
    verts = sum(len(o.data.vertices) for o in meshes)
    empties = [o.name for o in bpy.data.objects if o.type == "EMPTY"]
    print(f"EXPORTED {name:26s} {os.path.getsize(path)//1024:4d} KB  verts={verts:6d}  empties={empties}")


def render_tri(name):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    xs, ys, zs = [], [], []
    for o in meshes:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            xs.append(w.x); ys.append(w.y); zs.append(w.z)
    cx = (min(xs) + max(xs)) / 2; cy = (min(ys) + max(ys)) / 2; cz = (min(zs) + max(zs)) / 2
    rad = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)) * 0.72
    bpy.context.scene.render.engine = "BLENDER_WORKBENCH"
    bpy.context.scene.display.shading.light = "STUDIO"
    bpy.context.scene.display.shading.color_type = "MATERIAL"
    bpy.context.scene.display.shading.show_cavity = True
    bpy.context.scene.render.resolution_x = 360
    bpy.context.scene.render.resolution_y = 330
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.28, 0.44, 0.52)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 48
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    for tag, dx, dy, dz in (("front", 1.55, -2.0, 0.92), ("side", 2.4, -0.05, 0.38), ("rear", -1.65, 1.95, 1.1)):
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


# =====================================================================
# 1. WOLF — Voxel-Remeshed Seamless Sculpted Dire Wolf (`head_jaw`)
# =====================================================================
def build_wolf():
    clear()
    fur = mat("WFur", "#7a8590", 0.84)
    fur_dk = mat("WFurDk", "#48515b", 0.86)
    fur_lt = mat("WFurLt", "#e6decb", 0.82)
    nose = mat("WNose", "#1e2228", 0.28)
    eye = mat("WEye", "#f5b027", 0.18, 0.0, emit="#eb9f15", emit_s=0.35)
    pupil = mat("WPupil", "#1a140d", 0.2)
    fang = mat("WFang", "#f8f3e6", 0.28)
    mouth = mat("WMouth", "#7a2a30", 0.65)
    claw = mat("WClaw", "#31363d", 0.42)

    # ONE single seamless Voxel-Remeshed organic statue (head + neck + chest + waist + haunches + 4 legs + paws!)
    parts = [
        # Deep proud chest -> athletic tucked waist -> muscular rump
        sphere("c1", 0.185, (0.96, 1.25, 1.05), (0, -0.18, 0.45)),
        sphere("c2", 0.148, (0.92, 1.32, 0.92), (0, 0.06, 0.43)),
        sphere("c3", 0.155, (0.94, 1.18, 0.98), (0, 0.28, 0.41)),
        # High arched muscular neck & sculpted head/snout
        loft("c4", [(0, -0.26, 0.48), (0, -0.41, 0.56), (0, -0.51, 0.59)], [0.145, 0.125, 0.115], segs=12, smooth=True),
        sphere("c5", 0.125, (1.02, 1.12, 0.90), (0, -0.55, 0.60)),
        loft("c6", [(0, -0.58, 0.575), (0, -0.78, 0.545)], [(0.088, 0.068), (0.044, 0.036)], segs=12, smooth=True),
    ]
    for sx, fo, ho in ((-1, -0.05, 0.02), (1, 0.02, -0.02)):
        # Front leg fused into shoulder
        parts.append(sphere(f"fs{sx}", 0.095, (0.88, 1.10, 1.22), (sx * 0.115, -0.24, 0.40)))
        parts.append(loft(f"fl{sx}", [(sx * 0.118, -0.24, 0.36), (sx * 0.115, -0.26 + fo, 0.18), (sx * 0.112, -0.26 + fo, 0.05)], [0.068, 0.048, 0.040], segs=10, smooth=True))
        parts.append(sphere(f"fp{sx}", 0.052, (0.98, 1.38, 0.62), (sx * 0.112, -0.31 + fo, 0.032)))
        # Hind thigh fused into rump
        parts.append(sphere(f"ht{sx}", 0.115, (0.86, 1.22, 1.20), (sx * 0.118, 0.28, 0.39)))
        parts.append(loft(f"hl{sx}", [(sx * 0.118, 0.30, 0.34), (sx * 0.120, 0.37 + ho, 0.19), (sx * 0.112, 0.30 + ho * 0.6, 0.05)], [0.072, 0.046, 0.038], segs=10, smooth=True))
        parts.append(sphere(f"hp{sx}", 0.050, (0.98, 1.35, 0.62), (sx * 0.112, 0.25 + ho * 0.6, 0.032)))

    join_and_remesh(parts, "WF_BodyUnified", voxel=0.020, smooth_iters=8, decimate=0.45, m=fur, flat=False)

    # Crisp clean layered cream chest ruff (ONE clean fused ruff piece, zero Z-blotches!)
    ruff_parts = [
        sphere("r1", 0.155, (1.06, 1.0, 0.92), (0, -0.34, 0.44)),
        sphere("r2", 0.115, (1.0, 0.85, 0.88), (0, -0.43, 0.48)),
    ]
    for sx in (-1, 1):
        ruff_parts.append(cyl(f"rc{sx}", 0.068, 0.015, 0.20, 8, (sx * 0.135, -0.35, 0.46), (0.65, 0, sx * 0.52)))
        ruff_parts.append(cyl(f"rck{sx}", 0.055, 0.012, 0.16, 8, (sx * 0.115, -0.52, 0.56), (0.55, 0, sx * 0.88)))
    join_and_remesh(ruff_parts, "WF_ChestRuff", voxel=0.018, smooth_iters=5, decimate=0.5, m=fur_lt, flat=False)

    # Crisp dark dorsal crest & thick curved two-tone bushy tail
    crest = [
        sphere("cr1", 0.095, (0.85, 1.6, 0.62), (0, -0.22, 0.59)),
        sphere("cr2", 0.082, (0.78, 1.8, 0.50), (0, 0.04, 0.55)),
        sphere("cr3", 0.068, (0.76, 1.4, 0.48), (0, 0.26, 0.50)),
    ]
    join_and_remesh(crest, "WF_BackCrest", voxel=0.020, smooth_iters=4, decimate=0.5, m=fur_dk, flat=False)
    loft("WF_TailBase", [(0, 0.34, 0.42), (0, 0.49, 0.48), (0, 0.62, 0.59)], [0.068, 0.100, 0.090], segs=14, m=fur_dk, smooth=True)
    loft("WF_TailTip", [(0, 0.60, 0.57), (0, 0.70, 0.69), (0, 0.73, 0.79)], [0.084, 0.060, 0.016], segs=14, m=fur_lt, smooth=True)

    # Alert ears, fierce pinched brows, glowing amber eyes, nose, upper fangs & claws!
    for sx in (-1, 1):
        cyl(f"WF_Ear_{sx}", 0.052, 0.010, 0.17, 9, (sx * 0.088, -0.50, 0.745), (-0.20, sx * 0.18, 0), m=fur_dk, smooth=True)
        cyl(f"WF_EarIn_{sx}", 0.032, 0.008, 0.115, 7, (sx * 0.088, -0.522, 0.735), (-0.20, sx * 0.18, 0), m=fur_lt, smooth=True)
        box(f"WF_Brow_{sx}", (0.072, 0.052, 0.024), (sx * 0.062, -0.635, 0.652), (0, -sx * 0.36, sx * 0.14), m=fur_dk, bev=0.006, smooth=True)
        sphere(f"WF_Eye_{sx}", 0.024, (1, 0.9, 0.85), (sx * 0.060, -0.642, 0.626), m=eye)
        sphere(f"WF_Pupil_{sx}", 0.011, (0.7, 0.7, 1.0), (sx * 0.062, -0.662, 0.626), m=pupil)
        cyl(f"WF_UFang_{sx}", 0.012, 0.002, 0.048, 8, (sx * 0.028, -0.735, 0.508), (math.pi, 0, 0), m=fang)
        fo = -0.05 if sx == -1 else 0.02
        for cx in (-0.026, -0.008, 0.010, 0.028):
            cyl("WF_FClaw", 0.008, 0.002, 0.034, 6, (sx * 0.112 + cx, -0.375 + fo, 0.020), (math.pi / 2 + 0.16, 0, 0), m=claw)
    sphere("WF_Nose", 0.034, (1.18, 0.88, 0.84), (0, -0.79, 0.562), m=nose)

    # Articulated Lower Jaw pivot (`head_jaw`)
    jaw = pivot("head_jaw", (0, -0.57, 0.51))
    loft("WF_Jaw", [(0, -0.57, 0.515), (0, -0.67, 0.488), (0, -0.75, 0.485)], [(0.066, 0.034), (0.048, 0.028), (0.034, 0.022)], segs=12, m=fur_lt, smooth=True, parent=jaw)
    box("WF_Tongue", (0.046, 0.135, 0.018), (0, -0.67, 0.512), m=mouth, bev=0.005, smooth=True, parent=jaw)
    for sx in (-1, 1):
        cyl(f"WF_LFang_{sx}", 0.010, 0.002, 0.040, 8, (sx * 0.022, -0.73, 0.512), m=fang, parent=jaw)

    ground_and_export("creature_wolf")
    render_tri("creature_wolf")


# =====================================================================
# 2. BROWN BEAR — Voxel-Remeshed Seamless Sculpted Grizzly (`head_jaw`)
# =====================================================================
def build_brown_bear():
    clear()
    fur = mat("BRFur", "#8c5430", 0.86)
    fur_dk = mat("BRFurDk", "#543018", 0.88)
    fur_lt = mat("BRFurLt", "#dab183", 0.82)
    nose = mat("BRNose", "#201814", 0.28)
    eye = mat("BREye", "#1e1612", 0.16)
    glint = mat("BRGlint", "#fff7e4", 0.10)
    mouth = mat("BRMouth", "#732426", 0.65)
    fang = mat("BRFang", "#f6eedc", 0.28)
    claw = mat("BRClaw", "#f2e8d4", 0.38)

    # ONE single seamless Voxel-Remeshed organic grizzly sculpture (ZERO oval balloon legs!)
    parts = [
        sphere("b1", 0.29, (1.02, 1.18, 1.04), (0, -0.18, 0.52)),  # deep chest & hump base
        sphere("b2", 0.24, (1.04, 1.25, 0.72), (0, -0.22, 0.67)),  # seamless grizzly shoulder hump!
        sphere("b3", 0.27, (1.02, 1.22, 0.94), (0, 0.10, 0.49)),   # thick barrel belly
        sphere("b4", 0.25, (1.02, 1.12, 0.96), (0, 0.34, 0.46)),   # strong rounded rump
        loft("b5", [(0, -0.36, 0.52), (0, -0.52, 0.57)], [0.22, 0.185], segs=14, smooth=True),  # thick neck
        sphere("b6", 0.195, (1.08, 1.04, 0.96), (0, -0.58, 0.58)),  # skull
        sphere("b7", 0.072, (1.0, 1.05, 0.92), (0, 0.54, 0.45)),    # stubby tail
    ]
    for sx, fo, ho in ((-1, -0.05, 0.03), (1, 0.03, -0.03)):
        # Massive front leg seamlessly blended into shoulders
        parts.append(sphere(f"bs{sx}", 0.165, (0.94, 1.10, 1.18), (sx * 0.195, -0.25, 0.44)))
        parts.append(loft(f"bfl{sx}", [(sx * 0.195, -0.25, 0.40), (sx * 0.198, -0.28 + fo * 0.6, 0.20), (sx * 0.192, -0.28 + fo, 0.065)], [0.132, 0.106, 0.094], segs=12, smooth=True))
        parts.append(sphere(f"bfp{sx}", 0.102, (1.05, 1.32, 0.64), (sx * 0.192, -0.34 + fo, 0.048)))
        # Massive hind leg seamlessly blended into rump
        parts.append(sphere(f"bh{sx}", 0.175, (0.94, 1.18, 1.16), (sx * 0.198, 0.30, 0.43)))
        parts.append(loft(f"bhl{sx}", [(sx * 0.198, 0.30, 0.38), (sx * 0.202, 0.34 + ho, 0.19), (sx * 0.194, 0.29 + ho * 0.6, 0.065)], [0.136, 0.108, 0.092], segs=12, smooth=True))
        parts.append(sphere(f"bhp{sx}", 0.098, (1.04, 1.30, 0.62), (sx * 0.194, 0.24 + ho * 0.6, 0.046)))

    join_and_remesh(parts, "BR_BodyUnified", voxel=0.024, smooth_iters=8, decimate=0.45, m=fur, flat=False)

    # Warm honey-tan chest bib, pale muzzle, rounded ears, fierce angled brows, eyes & ivory claws!
    sphere("BR_ChestBib", 0.19, (1.0, 0.56, 1.06), (0, -0.42, 0.44), m=fur_lt, smooth=True)
    loft("BR_Muzzle", [(0, -0.64, 0.57), (0, -0.82, 0.542)], [(0.120, 0.092), (0.074, 0.058)], segs=16, m=fur_lt, smooth=True)
    sphere("BR_Nose", 0.045, (1.18, 0.88, 0.82), (0, -0.84, 0.566), m=nose)
    for sx in (-1, 1):
        sphere(f"BR_Ear_{sx}", 0.062, (0.95, 0.62, 1.0), (sx * 0.145, -0.52, 0.74), m=fur_dk)
        sphere(f"BR_EarIn_{sx}", 0.036, (0.9, 0.5, 0.9), (sx * 0.145, -0.542, 0.74), m=fur_lt)
        box(f"BR_Brow_{sx}", (0.092, 0.062, 0.034), (sx * 0.082, -0.73, 0.654), (0, -sx * 0.30, sx * 0.14), m=fur_dk, bev=0.008)
        sphere(f"BR_Eye_{sx}", 0.025, (1, 1, 1), (sx * 0.082, -0.742, 0.624), m=eye)
        sphere(f"BR_Glint_{sx}", 0.009, (1, 1, 1), (sx * 0.078, -0.764, 0.632), m=glint)
        cyl(f"BR_UFang_{sx}", 0.014, 0.003, 0.052, 8, (sx * 0.038, -0.78, 0.498), (math.pi, 0, 0), m=fang)
        fo = -0.05 if sx == -1 else 0.03
        for cx in (-0.060, -0.030, 0.0, 0.030, 0.060):
            cyl("BR_FClaw", 0.013, 0.003, 0.076, 8, (sx * 0.192 + cx, -0.46 + fo, 0.030), (math.pi / 2 + 0.18, 0, 0), m=claw)
        ho = 0.03 if sx == -1 else -0.03
        for cx in (-0.050, -0.017, 0.017, 0.050):
            cyl("BR_HClaw", 0.012, 0.003, 0.060, 8, (sx * 0.194 + cx, 0.12 + ho * 0.6, 0.028), (math.pi / 2 + 0.18, 0, 0), m=claw)

    # Articulated Lower Jaw pivot (`head_jaw`)
    jaw = pivot("head_jaw", (0, -0.62, 0.50))
    loft("BR_Jaw", [(0, -0.64, 0.50), (0, -0.79, 0.476)], [(0.092, 0.048), (0.054, 0.034)], segs=12, m=fur_lt, smooth=True, parent=jaw)
    box("BR_Tongue", (0.070, 0.14, 0.022), (0, -0.72, 0.505), m=mouth, bev=0.006, smooth=True, parent=jaw)
    for sx in (-1, 1):
        cyl(f"BR_LFang_{sx}", 0.013, 0.003, 0.044, 8, (sx * 0.032, -0.76, 0.512), m=fang, parent=jaw)

    ground_and_export("creature_brown_bear")
    render_tri("creature_brown_bear")


# =====================================================================
# 3. DRAUGR — Angular Faceted-Armor Barrow King (full pivots!)
# =====================================================================
def build_draugr():
    clear()
    skin = mat("DRSkin", "#7d9694", 0.80)
    iron = mat("DRIron", "#4c5763", 0.38, 0.84)
    iron_lt = mat("DRIronLt", "#6c7a88", 0.34, 0.86)
    bronze = mat("DRBronze", "#cfa04c", 0.32, 0.86)
    steel = mat("DRSteel", "#c2d2dc", 0.24, 0.92)
    cape = mat("DRCape", "#364850", 0.90)
    fur = mat("DRFur", "#54493f", 0.90)
    leather = mat("DRLeather", "#553622", 0.84)
    bone = mat("DRBone", "#e2d8c2", 0.72)
    crimson = mat("DRCrimson", "#8c322e", 0.80)
    cyan = mat("DRCyan", "#7adbe6", 0.32, 0.0, emit="#7adbe6", emit_s=0.6)

    # Angular armored boots & greaves in wide heroic battle stance
    for sx, ly in ((-1, -0.05), (1, 0.06)):
        box(f"DR_Boot_{sx}", (0.15, 0.24, 0.13), (sx * 0.21, ly - 0.04, 0.065), (0, 0, sx * 0.16), m=leather, bev=0.016)
        cyl(f"DR_Shin_{sx}", 0.092, 0.105, 0.30, 8, (sx * 0.20, ly, 0.26), m=iron, bev=0.008)
        box(f"DR_Knee_{sx}", (0.13, 0.075, 0.12), (sx * 0.19, ly - 0.092, 0.42), m=bronze, bev=0.012)
        cyl(f"DR_Thigh_{sx}", 0.108, 0.118, 0.26, 8, (sx * 0.165, ly * 0.4, 0.56), m=iron_lt, bev=0.008)

    # Layered hexagonal battle skirt + notched battered cloak (clean clearance!)
    cyl("DR_Skirt", 0.31, 0.22, 0.28, 8, (0, 0, 0.72), (0, 0, math.pi / 8), m=iron, bev=0.010)
    for k in range(6):
        a = (k / 6.0) * math.pi * 2
        box(f"DR_Fauld_{k}", (0.15, 0.036, 0.24), (math.sin(a) * 0.255, -math.cos(a) * 0.255, 0.70), (0.14, 0, a), m=bronze if k % 2 else iron_lt, bev=0.008)
    extrude_y("DR_Cape", [(-0.29, 1.32), (0.29, 1.32), (0.42, 0.36), (0.21, 0.25), (0.02, 0.42), (-0.19, 0.24), (-0.40, 0.38)], 0.24, 0.29, m=cape, bev=0.014)

    # Crisp angular V-tapered armored breastplate + bronze collar + layered winged shoulder pauldrons!
    extrude_y("DR_Chest", [(-0.20, 0.86), (0.20, 0.86), (0.31, 1.24), (0.24, 1.35), (-0.24, 1.35), (-0.31, 1.24)], -0.17, 0.19, m=iron, bev=0.024)
    extrude_y("DR_ChestPlate", [(-0.14, 0.94), (0.14, 0.94), (0.21, 1.22), (0.16, 1.30), (-0.16, 1.30), (-0.21, 1.22)], -0.20, -0.16, m=iron_lt, bev=0.014)
    box("DR_Belt", (0.48, 0.40, 0.075), (0, 0.0, 0.86), m=leather, bev=0.012)
    box("DR_Buckle", (0.12, 0.055, 0.095), (0, -0.21, 0.86), m=bronze, bev=0.010)
    sphere("DR_Core", 0.048, (1, 0.55, 1), (0, -0.215, 1.15), m=cyan)
    torus("DR_CoreRim", 0.058, 0.016, (0, -0.205, 1.15), (math.pi / 2, 0, 0), smaj=8, smin=6, m=bronze)
    # Angular faceted fur shoulder mantle + layered flared armor shoulder cops (NOT round balls!)
    box("DR_Mantle", (0.64, 0.40, 0.10), (0, 0.04, 1.32), m=fur, bev=0.032)
    for sx in (-1, 1):
        box(f"DR_Pauld1_{sx}", (0.22, 0.28, 0.10), (sx * 0.34, 0, 1.30), (0, -sx * 0.42, 0), m=iron_lt, bev=0.014)
        box(f"DR_Pauld2_{sx}", (0.18, 0.24, 0.08), (sx * 0.40, 0, 1.21), (0, -sx * 0.58, 0), m=bronze, bev=0.012)
        cyl(f"DR_Spike_{sx}", 0.036, 0.006, 0.15, 6, (sx * 0.44, 0, 1.40), (0, sx * 0.72, 0), m=bronze)

    # Head Pivot (`head_group`) — sharp Nordic spectacle helm, sweeping bone horns & twin braids
    hg = pivot("head_group", (0, 0, 1.38))
    cyl("DR_Face", 0.125, 0.140, 0.22, 8, (0, -0.01, 1.49), m=skin, bev=0.018, parent=hg)
    for sx in (-1, 1):
        box("DR_Socket", (0.056, 0.03, 0.036), (sx * 0.050, -0.132, 1.505), m=mat("DRSock", "#161d22", 0.9), parent=hg)
        sphere("DR_Eye", 0.018, (1.2, 0.7, 0.75), (sx * 0.050, -0.148, 1.505), m=cyan, parent=hg)
        loft(f"DR_Braid_{sx}", [(sx * 0.055, -0.125, 1.42), (sx * 0.072, -0.145, 1.27), (sx * 0.056, -0.13, 1.15)], [0.032, 0.024, 0.010], segs=8, m=fur, parent=hg)
        torus(f"DR_BBead_{sx}", 0.024, 0.009, (sx * 0.068, -0.142, 1.26), smaj=8, smin=6, m=bronze, parent=hg)
    cyl("DR_Helm", 0.165, 0.115, 0.17, 8, (0, 0, 1.61), (0, 0, math.pi / 8), m=iron_lt, bev=0.016, parent=hg)
    torus("DR_Crown", 0.168, 0.022, (0, 0, 1.54), smaj=8, smin=6, m=bronze, parent=hg)
    box("DR_NoseG", (0.034, 0.042, 0.115), (0, -0.165, 1.505), m=bronze, bev=0.005, parent=hg)
    box("DR_Crest", (0.032, 0.28, 0.072), (0, 0, 1.72), m=bronze, bev=0.008, parent=hg)
    for sx in (-1, 1):
        torus(f"DR_HCol_{sx}", 0.048, 0.014, (sx * 0.14, 0, 1.58), (0, sx * 1.1, 0), smaj=8, smin=6, m=bronze, parent=hg)
        loft(f"DR_Horn_{sx}", [(sx * 0.14, 0, 1.58), (sx * 0.27, 0.02, 1.66), (sx * 0.35, -0.02, 1.84), (sx * 0.28, -0.08, 1.98)], [0.044, 0.034, 0.022, 0.006], segs=8, m=bone, parent=hg)

    # Right Arm Pivot (`right_arm_weapon`) — armored octagonal arm + fullered notched runic broadsword!
    ra = pivot("right_arm_weapon", (-0.34, 0, 1.25))
    cyl("DR_RUpper", 0.078, 0.070, 0.26, 8, (-0.40, -0.05, 1.12), (0.35, 0.35, 0), m=skin, bev=0.008, parent=ra)
    cyl("DR_RVamb", 0.078, 0.068, 0.22, 8, (-0.46, -0.18, 1.00), (1.18, 0, -0.22), m=iron_lt, bev=0.008, parent=ra)
    cyl("DR_Grip", 0.028, 0.026, 0.30, 8, (-0.48, -0.26, 1.02), (0.14, 0, 0), m=leather, parent=ra)
    torus("DR_Pom", 0.042, 0.014, (-0.48, -0.24, 0.87), (0.14, 0, 0), smaj=8, smin=6, m=bronze, parent=ra)
    box("DR_CrossG", (0.26, 0.048, 0.046), (-0.48, -0.29, 1.17), (0.14, 0, 0), m=bronze, bev=0.008, parent=ra)
    blade = extrude_y("DR_Blade", [(-0.048, 0.0), (0.068, 0.0), (0.135, 0.44), (0.102, 0.56), (0.138, 0.66), (0.015, 0.82), (-0.068, 0.64)], -0.020, 0.020, m=steel, bev=0.006, parent=None)
    blade.location = (-0.48, -0.30, 1.19); blade.rotation_euler = (0.14, 0, -math.pi / 2)
    attach(blade, ra)
    fuller = box("DR_Fuller", (0.016, 0.048, 0.52), (-0.48, -0.33, 1.48), (0.14, 0, 0), m=cyan, bev=0.003, parent=ra)
    void = fuller

    # Left Arm Pivot (`left_arm_shield`) — armored arm + broad crimson/bronze kite shield!
    la = pivot("left_arm_shield", (0.34, 0, 1.25))
    cyl("DR_LUpper", 0.078, 0.070, 0.26, 8, (0.40, -0.06, 1.12), (0.40, -0.35, 0), m=skin, bev=0.008, parent=la)
    cyl("DR_LVamb", 0.078, 0.068, 0.22, 8, (0.43, -0.19, 1.00), (1.18, 0, 0.22), m=iron_lt, bev=0.008, parent=la)
    sh = pivot("DR_KiteGrp", (0, 0, 0), None)
    kp = [(0.0, 0.30), (0.24, 0.24), (0.28, 0.02), (0.19, -0.22), (0.0, -0.38), (-0.19, -0.22), (-0.28, 0.02), (-0.24, 0.24)]
    extrude_y("DR_Kite", kp, -0.024, 0.024, m=iron_lt, bev=0.008, parent=sh)
    extrude_y("DR_KiteIn", [(x * 0.80, z * 0.82) for (x, z) in kp], -0.030, 0.030, m=crimson, bev=0.005, parent=sh)
    box("DR_KV", (0.038, 0.046, 0.60), (0, -0.012, -0.02), m=bronze, bev=0.005, parent=sh)
    box("DR_KH", (0.45, 0.046, 0.038), (0, -0.012, 0.06), m=bronze, bev=0.005, parent=sh)
    sphere("DR_KBoss", 0.074, (1, 0.56, 1), (0, -0.036, 0.06), m=bronze, parent=sh)
    sh.location = (0.44, -0.32, 0.98); sh.rotation_euler = (0, 0, 0.34)
    attach(sh, la)

    ground_and_export("creature_draugr")
    render_tri("creature_draugr")


# =====================================================================
# 4. FALLEN VALKYRIE — Noble Solid-Winged Battle-Angel (full pivots!)
# =====================================================================
def build_fallen_valkyrie():
    clear()
    armor = mat("VKArmor", "#465463", 0.32, 0.86)
    armor_lt = mat("VKArmorLt", "#6a7988", 0.28, 0.88)
    gold = mat("VKGold", "#e6b852", 0.26, 0.88)
    crimson = mat("VKCrimson", "#ab353e", 0.74)
    skin = mat("VKSkin", "#e8dfd4", 0.62)
    hair = mat("VKHair", "#2e323c", 0.80)
    flt = mat("VKFLt", "#f2ede2", 0.68)
    fmd = mat("VKFMd", "#b4bec8", 0.74)
    fdk = mat("VKFDk", "#465260", 0.78)
    steel = mat("VKSteel", "#dce7f0", 0.22, 0.92)

    # Strong noble greaved legs & wide flared crimson-and-gold battle skirt (NO tiny stick legs!)
    for sx, ly in ((-1, -0.04), (1, 0.05)):
        box(f"VK_Boot_{sx}", (0.125, 0.22, 0.13), (sx * 0.135, ly - 0.03, 0.065), m=gold, bev=0.018)
        cyl(f"VK_Greave_{sx}", 0.082, 0.092, 0.34, 8, (sx * 0.13, ly, 0.26), m=armor_lt, bev=0.010)
        box(f"VK_Knee_{sx}", (0.105, 0.065, 0.10), (sx * 0.13, ly - 0.075, 0.44), m=gold, bev=0.010)
    cyl("VK_Skirt", 0.34, 0.19, 0.48, 8, (0, 0.02, 0.68), (0.04, 0, math.pi / 8), m=crimson, bev=0.014)
    torus("VK_SkirtRim", 0.335, 0.022, (0, 0.03, 0.46), (0.04, 0, 0), smaj=8, smin=6, m=gold)
    # Wide sweeping royal crimson cloak framing her figure from behind!
    extrude_y("VK_Cloak", [(-0.24, 1.34), (0.24, 1.34), (0.40, 0.26), (0.0, 0.18), (-0.40, 0.26)], 0.16, 0.21, m=crimson, bev=0.014)
    # Sculpted gold waist tassets
    for sx in (-1, 1):
        box(f"VK_Tass_{sx}", (0.16, 0.042, 0.26), (sx * 0.15, -0.18, 0.78), (0.14, 0, sx * 0.22), m=gold, bev=0.008)

    # Contoured heroic armored breastplate + gilded high gorget + angled feathered pauldrons
    extrude_y("VK_Torso", [(-0.17, 0.88), (0.17, 0.88), (0.25, 1.24), (0.20, 1.36), (-0.20, 1.36), (-0.25, 1.24)], -0.14, 0.16, m=armor, bev=0.022)
    box("VK_Breast", (0.26, 0.06, 0.22), (0, -0.155, 1.18), m=gold, bev=0.014)
    sphere("VK_Gem", 0.046, (1, 0.52, 1), (0, -0.185, 1.18), m=crimson)
    torus("VK_Gorget", 0.175, 0.030, (0, 0, 1.35), smaj=12, smin=6, m=gold)
    for sx in (-1, 1):
        box(f"VK_Pauld1_{sx}", (0.19, 0.24, 0.085), (sx * 0.27, 0, 1.31), (0, -sx * 0.40, 0), m=gold, bev=0.012)
        box(f"VK_Pauld2_{sx}", (0.16, 0.20, 0.07), (sx * 0.33, 0, 1.22), (0, -sx * 0.55, 0), m=flt, bev=0.010)

    # Head Pivot (`head_group`) — regal winged golden helm + flowing raven braids + crimson crest
    hg = pivot("head_group", (0, 0, 1.39))
    cyl("VK_Face", 0.112, 0.125, 0.21, 10, (0, -0.01, 1.50), m=skin, bev=0.020, parent=hg)
    for sx in (-1, 1):
        loft(f"VK_Braid_{sx}", [(sx * 0.08, 0.07, 1.48), (sx * 0.12, 0.18, 1.28), (sx * 0.14, 0.26, 1.04)], [0.044, 0.036, 0.016], segs=8, m=hair, parent=hg)
        torus(f"VK_HRing_{sx}", 0.038, 0.010, (sx * 0.12, 0.18, 1.28), smaj=8, smin=6, m=gold, parent=hg)
    cyl("VK_Helm", 0.148, 0.105, 0.16, 10, (0, 0, 1.62), (0, 0, math.pi / 10), m=gold, bev=0.016, parent=hg)
    box("VK_Plume", (0.044, 0.26, 0.20), (0, 0.04, 1.76), m=crimson, bev=0.012, parent=hg)
    for sx in (-1, 1):
        hw = extrude_y(f"VK_HW_{sx}", [(0, 0), (sx * 0.25, 0.22), (sx * 0.19, 0.30), (0, 0.10)], -0.016, 0.016, m=flt, bev=0.004, parent=None)
        hw.location = (sx * 0.118, -0.01, 1.59)
        attach(hw, hg)

    # SOLID, CONTINUOUS, SCALLOPED 3-TIER SCULPTED WING FANS — visible richly from BOTH front AND rear!
    for sx, wname in ((-1, "wing_r"), (1, "wing_l")):
        wp = pivot(wname, (sx * 0.16, 0.14, 1.32))
        # Tier 0: Deep dark-slate primary wing fan with carved scalloped feather silhouette along trailing edge!
        w_pts_dk = [
            (0.0, 0.08), (sx * 0.34, 0.44), (sx * 0.78, 0.74), (sx * 1.20, 0.68),
            (sx * 1.06, 0.46), (sx * 1.12, 0.28), (sx * 0.92, 0.12), (sx * 0.96, -0.04),
            (sx * 0.74, -0.18), (sx * 0.76, -0.34), (sx * 0.54, -0.44), (sx * 0.52, -0.58),
            (sx * 0.30, -0.56), (sx * 0.22, -0.46), (0.0, -0.22),
        ]
        if sx < 0:
            w_pts_dk = list(reversed(w_pts_dk))
        w0 = extrude_y(f"VK_WingSolid_{sx}", w_pts_dk, -0.020, 0.020, m=fdk, bev=0.008, parent=None)
        w0.location = (sx * 0.16, 0.21, 1.32); w0.rotation_euler = (0.08, 0, sx * 0.10)
        attach(w0, wp)
        # Tier 1: Mid silver-slate layered scalloped wing fan (THICKER so visible on BOTH front & back!)
        w_pts_md = [
            (0.0, 0.10), (sx * 0.32, 0.44), (sx * 0.72, 0.68), (sx * 1.00, 0.54),
            (sx * 0.86, 0.34), (sx * 0.90, 0.18), (sx * 0.70, 0.04), (sx * 0.72, -0.10),
            (sx * 0.50, -0.22), (sx * 0.32, -0.26), (0.0, -0.14),
        ]
        if sx < 0:
            w_pts_md = list(reversed(w_pts_md))
        w1 = extrude_y(f"VK_WingMid_{sx}", w_pts_md, -0.028, 0.028, m=fmd, bev=0.008, parent=None)
        w1.location = (sx * 0.16, 0.21, 1.35); w1.rotation_euler = (0.08, 0, sx * 0.10)
        attach(w1, wp)
        # Tier 2: Crisp pearl-ivory shoulder covert mantle (THICKEST so reads heroically from BOTH front & back!)
        w_pts_lt = [
            (0.0, 0.12), (sx * 0.30, 0.44), (sx * 0.64, 0.60), (sx * 0.78, 0.42),
            (sx * 0.60, 0.24), (sx * 0.44, 0.14), (sx * 0.24, 0.06), (0.0, -0.02),
        ]
        if sx < 0:
            w_pts_lt = list(reversed(w_pts_lt))
        w2 = extrude_y(f"VK_WingCov_{sx}", w_pts_lt, -0.036, 0.036, m=flt, bev=0.008, parent=None)
        w2.location = (sx * 0.16, 0.21, 1.37); w2.rotation_euler = (0.08, 0, sx * 0.10)
        attach(w2, wp)
        # Sculpted gold leading-edge wing trim
        loft(f"VK_WingRim_{sx}", [(sx * 0.16, 0.20, 1.44), (sx * 0.50, 0.21, 1.78), (sx * 0.90, 0.22, 2.04), (sx * 1.30, 0.20, 1.98)], [0.052, 0.044, 0.034, 0.018], segs=8, m=gold, smooth=True, parent=wp)

    # Right Arm + Gleaming Double-Winged War Spear (`right_arm_weapon`)
    ra = pivot("right_arm_weapon", (-0.28, 0, 1.27))
    cyl("VK_RUpper", 0.062, 0.056, 0.24, 8, (-0.33, -0.05, 1.14), (0.35, 0.35, 0), m=armor_lt, bev=0.006, parent=ra)
    cyl("VK_RVamb", 0.062, 0.054, 0.20, 8, (-0.39, -0.17, 1.01), (1.15, 0, -0.22), m=gold, bev=0.006, parent=ra)
    cyl("VK_Shaft", 0.022, 0.020, 2.12, 8, (-0.40, -0.22, 1.22), m=gold, parent=ra)
    cyl("VK_Butt", 0.030, 0.006, 0.16, 8, (-0.40, -0.22, 0.14), (math.pi, 0, 0), m=steel, parent=ra)
    cyl("VK_Tip", 0.072, 0.004, 0.42, 6, (-0.40, -0.22, 2.40), m=steel, parent=ra)
    for sx in (-1, 1):
        sw = extrude_y(f"VK_SpW_{sx}", [(0, 0), (sx * 0.20, 0.10), (sx * 0.14, 0.16), (0, 0.06)], -0.014, 0.014, m=gold, bev=0.004, parent=None)
        sw.location = (-0.40, -0.22, 2.14)
        attach(sw, ra)

    # Left Arm + Broad Gilded Heater Shield (`left_arm_shield`)
    la = pivot("left_arm_shield", (0.28, 0, 1.27))
    cyl("VK_LUpper", 0.062, 0.056, 0.24, 8, (0.33, -0.06, 1.14), (0.35, -0.35, 0), m=armor_lt, bev=0.006, parent=la)
    cyl("VK_LVamb", 0.062, 0.054, 0.20, 8, (0.36, -0.18, 1.01), (1.15, 0, 0.22), m=gold, bev=0.006, parent=la)
    sh = pivot("VK_ShGrp", (0, 0, 0), None)
    hp = [(0, 0.32), (0.26, 0.08), (0, -0.34), (-0.26, 0.08)]
    extrude_y("VK_DSh", hp, -0.024, 0.024, m=gold, bev=0.008, parent=sh)
    extrude_y("VK_DShIn", [(x * 0.80, z * 0.82) for (x, z) in hp], -0.030, 0.030, m=crimson, bev=0.006, parent=sh)
    for ang in (0, math.pi / 4, math.pi / 2, 3 * math.pi / 4):
        box("VK_Star", (0.030, 0.030, 0.30), (0, -0.030, 0.0), (0, ang, 0), m=gold, bev=0.004, parent=sh)
    sphere("VK_Boss", 0.060, (1, 0.54, 1), (0, -0.042, 0.0), m=flt, parent=sh)
    sh.location = (0.40, -0.28, 1.04); sh.rotation_euler = (0, 0, 0.40)
    attach(sh, la)

    ground_and_export("creature_fallen_valkyrie")
    render_tri("creature_fallen_valkyrie")


if __name__ == "__main__":
    for fn in (build_wolf, build_brown_bear, build_draugr, build_fallen_valkyrie):
        fn()
    print("ALL_4_R16_SCULPTED_DONE")

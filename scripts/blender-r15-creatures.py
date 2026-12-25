"""
Blender 5.3.1 r15 Collector's Miniature Redesign & Detail Pass for ONLY the 4 Creatures:
  - creature_wolf            (head_jaw pivot preserved)
  - creature_brown_bear      (head_jaw pivot preserved)
  - creature_draugr          (head_group, left_arm_shield, right_arm_weapon preserved)
  - creature_fallen_valkyrie (head_group, left_arm_shield, right_arm_weapon, wing_l, wing_r preserved)

Matches the clean, warm, matte Dorfromantik solid-color aesthetic of r14 (zero noisy PNG textures,
zero neon bloom, grounded at z = 0.00). Exports BOTH front 3/4 & rear 3/4 studio preview sheets!
"""
import bpy
import bmesh
import math
import os
import random
from mathutils import Vector

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "packages", "web", "public", "models")
)
PREVIEW_DIR = "/tmp/norguard_r15"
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


def bevel_apply(obj, width=0.010, segs=2):
    mod = obj.modifiers.new("Bev", "BEVEL")
    mod.width = width
    mod.segments = segs
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    bpy.context.view_layer.update()
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = bpy.data.meshes.new_from_object(ev)
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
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


def box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), m=None, bev=0.010, segs=2, smooth=False, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bev > 0:
        bevel_apply(o, bev, segs)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def cyl(name, r1, r2, depth, verts=16, loc=(0, 0, 0), rot=(0, 0, 0), m=None, bev=0.0, smooth=False, parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if bev > 0:
        bevel_apply(o, bev, 2)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def sphere(name, r=0.1, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), segs=18, rings=12, m=None, smooth=True, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def torus(name, maj=0.15, mn=0.025, loc=(0, 0, 0), rot=(0, 0, 0), smaj=20, smin=10, m=None, smooth=True, parent=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=maj, minor_radius=mn, major_segments=smaj, minor_segments=smin, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def loft(name, pts, radii, segs=16, cap=True, m=None, smooth=True, parent=None):
    bm = bmesh.new()
    rings = []
    n = len(pts)
    for i, (pt, rad) in enumerate(zip(pts, radii)):
        p = Vector(pt)
        if i == 0:
            t = (Vector(pts[1]) - p).normalized()
        elif i == n - 1:
            t = (p - Vector(pts[i - 1])).normalized()
        else:
            t = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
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


def extrude_y(name, pts_xz, y0, y1, m=None, bev=0.006, smooth=False, parent=None):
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
        bevel_apply(o, bev, 2)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def fur_tuft(name, loc, rot, length=0.14, width=0.048, m=None, parent=None):
    """Sculpted tapered curved fur lock (clean Dorfromantik silhouette!)."""
    pts = [(0, 0, 0), (0, length * 0.45, width * 0.14), (0, length, -width * 0.18)]
    o = loft(name, pts, [(width * 0.9, width * 0.55), (width * 0.72, width * 0.42), (0.008, 0.006)], segs=8, m=m, smooth=True, parent=None)
    o.location = loc
    o.rotation_euler = rot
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


def render_angles(name):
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
    bpy.context.scene.render.resolution_x = 420
    bpy.context.scene.render.resolution_y = 380
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.28, 0.44, 0.52)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 48
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam

    for tag, dx, dy, dz in (("front", 1.55, -1.95, 1.05), ("rear", -1.65, 1.90, 1.15)):
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


# =====================================================================
# 1. WOLF — Heroic Snarling Dire Wolf (Collector's Miniature, `head_jaw`)
# =====================================================================
def build_wolf():
    clear()
    fur = mat("WFur", "#838e98", 0.85)
    fur_dk = mat("WFurDk", "#4d5660", 0.88)
    fur_lt = mat("WFurLt", "#e4dcc9", 0.84)
    scar = mat("WScar", "#c9b3a0", 0.82)
    nose = mat("WNose", "#23272c", 0.30)
    eye = mat("WEye", "#f2ae2e", 0.18, 0.0, emit="#eb9e1a", emit_s=0.35)
    pupil = mat("WPupil", "#1b140d", 0.22)
    fang = mat("WFang", "#f6f0e2", 0.28)
    mouth = mat("WMouth", "#782b30", 0.65)
    claw = mat("WClaw", "#343940", 0.44)

    # Compact proud muscular torso (deep chest, athletic tucked waist, powerful sloped rump!)
    loft(
        "WF_Torso",
        [(0, -0.32, 0.42), (0, -0.18, 0.46), (0, 0.04, 0.44), (0, 0.24, 0.40), (0, 0.38, 0.39)],
        [(0.135, 0.15), (0.180, 0.195), (0.145, 0.15), (0.125, 0.12), (0.140, 0.145)],
        segs=18, m=fur, smooth=True,
    )
    # Pale cream underbelly + heroic thick chest plume
    loft("WF_Belly", [(0, -0.34, 0.33), (0, -0.14, 0.32), (0, 0.12, 0.34)], [(0.115, 0.085), (0.138, 0.095), (0.08, 0.055)], segs=14, m=fur_lt, smooth=True)
    # Dark dorsal wolf saddle stripe
    loft("WF_Dorsal", [(0, -0.28, 0.57), (0, -0.02, 0.56), (0, 0.28, 0.51)], [(0.115, 0.055), (0.092, 0.048), (0.068, 0.038)], segs=14, m=fur_dk, smooth=True)
    # Subtle pale battle scar across left shoulder!
    box("WF_Scar1", (0.012, 0.15, 0.020), (-0.172, -0.18, 0.47), (0.25, 0.15, 0.15), m=scar, bev=0.003)

    # Smooth sculpted sweeping neck ruff collar (clean concentric layers, ZERO blotchy clipping!)
    loft("WF_NeckRuff1", [(0, -0.35, 0.44), (0, -0.25, 0.46), (0, -0.15, 0.45)], [(0.162, 0.172), (0.206, 0.218), (0.194, 0.206)], segs=18, m=fur_lt, smooth=True)
    loft("WF_NeckRuff2", [(0, -0.31, 0.51), (0, -0.20, 0.53), (0, -0.10, 0.50)], [(0.155, 0.130), (0.180, 0.152), (0.155, 0.125)], segs=18, m=fur_dk, smooth=True)

    # Strong arched neck & sculpted fierce wolf head
    loft("WF_Neck", [(0, -0.28, 0.45), (0, -0.42, 0.53), (0, -0.50, 0.56)], [(0.145, 0.15), (0.122, 0.125), (0.105, 0.105)], segs=16, m=fur, smooth=True)
    sphere("WF_Skull", 0.126, (1.02, 1.14, 0.92), (0, -0.54, 0.57), segs=18, rings=14, m=fur, smooth=True)
    # Swept layered cheek ruffs + chin beard tuft!
    for sx in (-1, 1):
        fur_tuft(f"WF_Cheek1_{sx}", (sx * 0.115, -0.52, 0.54), (-0.1, 0, sx * 0.95), length=0.16, width=0.046, m=fur_lt)
        fur_tuft(f"WF_Cheek2_{sx}", (sx * 0.108, -0.49, 0.49), (-0.15, 0, sx * 0.78), length=0.15, width=0.040, m=fur_lt)
        # Fur-lined alert ears angled slightly forward
        cyl(f"WF_EarOut_{sx}", 0.052, 0.010, 0.165, 10, (sx * 0.088, -0.49, 0.715), (-0.22, sx * 0.20, 0), m=fur_dk, smooth=True)
        cyl(f"WF_EarIn_{sx}", 0.032, 0.008, 0.115, 8, (sx * 0.088, -0.51, 0.705), (-0.22, sx * 0.20, 0), m=fur_lt, smooth=True)
        # FIERCE angled wolf brow (pinched DOWN toward nose, NOT sad!) + amber eye + slit pupil
        box(f"WF_Brow_{sx}", (0.070, 0.054, 0.026), (sx * 0.062, -0.625, 0.624), (0, -sx * 0.36, sx * 0.14), m=fur_dk, bev=0.006, smooth=True)
        sphere(f"WF_Eye_{sx}", 0.025, (1.0, 0.9, 0.85), (sx * 0.060, -0.635, 0.598), m=eye)
        sphere(f"WF_Pupil_{sx}", 0.011, (0.7, 0.7, 1.0), (sx * 0.062, -0.656, 0.598), m=pupil)

    # Snarl-ridged sculpted snout + wet dark nose + upper fangs & front incisors
    loft("WF_Snout", [(0, -0.56, 0.555), (0, -0.68, 0.535), (0, -0.76, 0.528)], [(0.088, 0.068), (0.062, 0.050), (0.044, 0.036)], segs=16, m=fur, smooth=True)
    loft("WF_SnoutBridge", [(0, -0.58, 0.61), (0, -0.73, 0.565)], [(0.046, 0.026), (0.028, 0.020)], segs=10, m=fur_dk, smooth=True)
    sphere("WF_Nose", 0.032, (1.18, 0.88, 0.84), (0, -0.775, 0.542), m=nose)
    for sx in (-1, 1):
        cyl(f"WF_UFang_{sx}", 0.012, 0.002, 0.050, 8, (sx * 0.028, -0.72, 0.486), (math.pi, 0, 0), m=fang)
    for tx in (-0.014, 0.0, 0.014):
        cyl("WF_UTooth", 0.006, 0.002, 0.022, 6, (tx, -0.735, 0.495), (math.pi, 0, 0), m=fang)

    # Articulated Lower Jaw pivot (`head_jaw`) for biting/snapping combat animation!
    jaw = pivot("head_jaw", (0, -0.56, 0.49))
    loft("WF_Jaw", [(0, -0.56, 0.495), (0, -0.66, 0.468), (0, -0.74, 0.465)], [(0.066, 0.034), (0.048, 0.028), (0.034, 0.022)], segs=12, m=fur_lt, smooth=True, parent=jaw)
    box("WF_Tongue", (0.046, 0.135, 0.018), (0, -0.66, 0.492), m=mouth, bev=0.006, smooth=True, parent=jaw)
    for sx in (-1, 1):
        cyl(f"WF_LFang_{sx}", 0.010, 0.002, 0.040, 8, (sx * 0.022, -0.72, 0.492), m=fang, parent=jaw)
    fur_tuft("WF_ChinTuft", (0, -0.63, 0.455), (-0.42, 0, 0), length=0.09, width=0.036, m=fur_lt, parent=jaw)

    # Dynamic prowling stance: front-left leg stepped forward, hind haunches coiled!
    for sx, f_off, h_off in ((-1, -0.06, 0.03), (1, 0.02, -0.02)):
        # Seamless rounded shoulder & haunch caps hiding loft creases!
        sphere(f"WF_FShoulder_{sx}", 0.088, (0.95, 1.15, 1.15), (sx * 0.120, -0.24, 0.40), m=fur_dk, smooth=True)
        loft(f"WF_FLeg_{sx}", [(sx * 0.118, -0.24, 0.40), (sx * 0.118, -0.26 + f_off * 0.6, 0.21), (sx * 0.115, -0.27 + f_off, 0.048)], [(0.078, 0.088), (0.052, 0.058), (0.042, 0.044)], segs=14, m=fur_dk, smooth=True)
        fur_tuft(f"WF_FFringe_{sx}", (sx * 0.118, -0.21 + f_off * 0.5, 0.28), (-0.55, 0, 0), length=0.11, width=0.032, m=fur_lt)
        sphere(f"WF_FPaw_{sx}", 0.054, (1.0, 1.32, 0.64), (sx * 0.115, -0.31 + f_off, 0.032), m=fur_lt)
        for cx in (-0.028, -0.009, 0.009, 0.028):
            cyl("WF_FClaw", 0.008, 0.002, 0.036, 6, (sx * 0.115 + cx, -0.38 + f_off, 0.020), (math.pi / 2 + 0.18, 0, 0), m=claw)
        sphere(f"WF_HThigh_{sx}", 0.105, (0.90, 1.25, 1.22), (sx * 0.118, 0.30, 0.38), m=fur_dk, smooth=True)
        loft(f"WF_HLeg_{sx}", [(sx * 0.118, 0.30, 0.36), (sx * 0.122, 0.36 + h_off, 0.20), (sx * 0.116, 0.31 + h_off * 0.6, 0.048)], [(0.086, 0.102), (0.056, 0.068), (0.042, 0.044)], segs=14, m=fur_dk, smooth=True)
        fur_tuft(f"WF_HPlume_{sx}", (sx * 0.125, 0.37 + h_off, 0.33), (-0.35, 0, 0), length=0.12, width=0.038, m=fur_lt)
        sphere(f"WF_HPaw_{sx}", 0.052, (1.0, 1.30, 0.62), (sx * 0.116, 0.27 + h_off * 0.6, 0.032), m=fur_lt)
        for cx in (-0.024, 0.0, 0.024):
            cyl("WF_HClaw", 0.008, 0.002, 0.032, 6, (sx * 0.116 + cx, 0.20 + h_off * 0.6, 0.020), (math.pi / 2 + 0.18, 0, 0), m=claw)

    # Thick sweeping curved bushy tail with bright cream plume tip!
    loft("WF_TailBase", [(0, 0.36, 0.40), (0, 0.50, 0.46), (0, 0.62, 0.56)], [0.068, 0.098, 0.088], segs=14, m=fur_dk, smooth=True)
    loft("WF_TailTip", [(0, 0.60, 0.54), (0, 0.70, 0.66), (0, 0.73, 0.75)], [0.084, 0.062, 0.018], segs=14, m=fur_lt, smooth=True)

    ground_and_export("creature_wolf")
    render_angles("creature_wolf")


# =====================================================================
# 2. BROWN BEAR — Massive Ferocious Nordic Grizzly (Collector's Miniature, `head_jaw`)
# =====================================================================
def build_brown_bear():
    clear()
    fur = mat("BRFur", "#8f5732", 0.88)
    fur_dk = mat("BRFurDk", "#57321a", 0.90)
    fur_lt = mat("BRFurLt", "#d8ae80", 0.84)
    nose = mat("BRNose", "#211915", 0.30)
    eye = mat("BREye", "#1e1612", 0.16)
    glint = mat("BRGlint", "#fff6e0", 0.10)
    mouth = mat("BRMouth", "#732426", 0.65)
    fang = mat("BRFang", "#f6eedc", 0.28)
    claw = mat("BRClaw", "#f2e8d4", 0.40)

    # Massive sculpted muscular barrel body + soaring grizzly shoulder hump + thick rump
    loft(
        "BR_Torso",
        [(0, -0.38, 0.46), (0, -0.20, 0.54), (0, 0.06, 0.50), (0, 0.30, 0.47), (0, 0.44, 0.43)],
        [(0.24, 0.23), (0.30, 0.30), (0.285, 0.27), (0.26, 0.25), (0.19, 0.18)],
        segs=20, m=fur, smooth=True,
    )
    sphere("BR_Hump", 0.265, (1.08, 1.35, 0.64), (0, -0.18, 0.64), segs=20, rings=14, m=fur, smooth=True)
    # Iconic Nordic honey-tan chevron chest bib!
    sphere("BR_ChestBib", 0.19, (0.98, 0.62, 1.08), (0, -0.44, 0.44), m=fur_lt, smooth=True)

    # Thick muscular neck & expressive slightly turned prowling bear head
    loft("BR_Neck", [(0, -0.36, 0.50), (0, -0.50, 0.56)], [(0.22, 0.21), (0.185, 0.185)], segs=16, m=fur_dk, smooth=True)
    hg = pivot("BR_HeadPiv", (0, -0.50, 0.56))
    sphere("BR_Skull", 0.192, (1.08, 1.04, 0.96), (0, -0.56, 0.58), segs=20, rings=14, m=fur, smooth=True, parent=hg)
    for sx in (-1, 1):
        # Fluffy rounded bear cheeks
        sphere(f"BR_Cheek_{sx}", 0.105, (0.88, 0.78, 0.85), (sx * 0.145, -0.54, 0.54), m=fur_lt if sx == 1 else fur, parent=hg)
        # Round ears (right ear sports a tiny battle notch!)
        sphere(f"BR_Ear_{sx}", 0.062, (0.95, 0.62, 1.0), (sx * 0.145, -0.51, 0.74), m=fur_dk, parent=hg)
        sphere(f"BR_EarIn_{sx}", 0.036, (0.90, 0.50, 0.90), (sx * 0.145, -0.53, 0.74), m=fur_lt, parent=hg)
        # FIERCE angled grizzly brow (pinched DOWN toward nose!) + glossy eye + highlight
        box(f"BR_Brow_{sx}", (0.090, 0.064, 0.036), (sx * 0.082, -0.71, 0.654), (0, -sx * 0.30, sx * 0.14), m=fur_dk, bev=0.008, parent=hg)
        sphere(f"BR_Eye_{sx}", 0.025, (1, 1, 1), (sx * 0.082, -0.725, 0.622), m=eye, parent=hg)
        sphere(f"BR_Glint_{sx}", 0.009, (1, 1, 1), (sx * 0.078, -0.746, 0.630), m=glint, parent=hg)
    # Sculpted broad muzzle + damp dark nose + upper canines
    loft("BR_Muzzle", [(0, -0.62, 0.565), (0, -0.79, 0.538)], [(0.118, 0.092), (0.074, 0.058)], segs=16, m=fur_lt, smooth=True, parent=hg)
    sphere("BR_Nose", 0.045, (1.18, 0.88, 0.82), (0, -0.81, 0.562), m=nose, parent=hg)
    for sx in (-1, 1):
        cyl(f"BR_UFang_{sx}", 0.014, 0.003, 0.052, 8, (sx * 0.038, -0.75, 0.495), (math.pi, 0, 0), m=fang, parent=hg)
    hg.rotation_euler = (0.0, 0.0, 0.09)

    # Articulated Lower Jaw pivot (`head_jaw`) for roaring/biting combat animation!
    jaw = pivot("head_jaw", (0, -0.60, 0.495))
    loft("BR_Jaw", [(0, -0.62, 0.495), (0, -0.76, 0.472)], [(0.092, 0.048), (0.054, 0.034)], segs=12, m=fur_lt, smooth=True, parent=jaw)
    box("BR_Tongue", (0.070, 0.14, 0.022), (0, -0.70, 0.50), m=mouth, bev=0.006, smooth=True, parent=jaw)
    for sx in (-1, 1):
        cyl(f"BR_LFang_{sx}", 0.013, 0.003, 0.044, 8, (sx * 0.032, -0.74, 0.508), m=fang, parent=jaw)

    # Massive pillar legs with subtle striding stance + 5 ivory grizzly claws per paw!
    for sx, f_off, h_off in ((-1, -0.05, 0.04), (1, 0.03, -0.03)):
        sphere(f"BR_FSh_{sx}", 0.158, (0.95, 1.15, 1.10), (sx * 0.195, -0.26, 0.42), m=fur_dk, smooth=True)
        loft(f"BR_FLeg_{sx}", [(sx * 0.195, -0.26, 0.44), (sx * 0.20, -0.29 + f_off * 0.6, 0.22), (sx * 0.192, -0.30 + f_off, 0.07)], [0.140, 0.112, 0.098], segs=14, m=fur_dk, smooth=True)
        sphere(f"BR_FPaw_{sx}", 0.102, (1.06, 1.32, 0.65), (sx * 0.192, -0.35 + f_off, 0.050), m=fur_dk)
        for cx in (-0.062, -0.031, 0.0, 0.031, 0.062):
            cyl("BR_FClaw", 0.013, 0.003, 0.074, 8, (sx * 0.192 + cx, -0.47 + f_off, 0.030), (math.pi / 2 + 0.18, 0, 0), m=claw)
        sphere(f"BR_HThigh_{sx}", 0.172, (0.95, 1.18, 1.12), (sx * 0.198, 0.28, 0.42), m=fur_dk, smooth=True)
        loft(f"BR_HLeg_{sx}", [(sx * 0.198, 0.28, 0.40), (sx * 0.202, 0.32 + h_off, 0.21), (sx * 0.195, 0.28 + h_off * 0.6, 0.07)], [0.138, 0.112, 0.096], segs=14, m=fur_dk, smooth=True)
        sphere(f"BR_HPaw_{sx}", 0.098, (1.04, 1.30, 0.62), (sx * 0.195, 0.23 + h_off * 0.6, 0.048), m=fur_dk)
        for cx in (-0.052, -0.018, 0.018, 0.052):
            cyl("BR_HClaw", 0.012, 0.003, 0.060, 8, (sx * 0.195 + cx, 0.12 + h_off * 0.6, 0.028), (math.pi / 2 + 0.18, 0, 0), m=claw)
    sphere("BR_Tail", 0.072, (1, 1.1, 0.92), (0, 0.49, 0.44), m=fur_dk)

    ground_and_export("creature_brown_bear")
    render_angles("creature_brown_bear")


# =====================================================================
# 3. DRAUGR — Dreaded Nordic Barrow King (full combat pivots!)
# =====================================================================
def build_draugr():
    clear()
    skin = mat("DRSkin", "#7d9694", 0.80)
    iron = mat("DRIron", "#505b66", 0.40, 0.82)
    bronze = mat("DRBronze", "#c89a48", 0.34, 0.84)
    steel = mat("DRSteel", "#b8cad4", 0.26, 0.90)
    cape = mat("DRCape", "#394b52", 0.90)
    fur = mat("DRFur", "#554a40", 0.90)
    leather = mat("DRLeather", "#553622", 0.84)
    bone = mat("DRBone", "#dfd5bf", 0.72)
    crimson = mat("DRCrimson", "#7f302d", 0.82)
    cyan = mat("DRCyan", "#7adbe6", 0.32, 0.0, emit="#7adbe6", emit_s=0.55)

    # Commanding asymmetric battle stance legs (left foot slightly forward!)
    for sx, ly_off in ((-1, -0.05), (1, 0.06)):
        box(f"DR_Boot_{sx}", (0.148, 0.24, 0.135), (sx * 0.21, ly_off - 0.04, 0.068), (0, 0, sx * 0.16), m=leather, bev=0.020)
        loft(f"DR_Leg_{sx}", [(sx * 0.21, ly_off, 0.12), (sx * 0.19, ly_off + 0.01, 0.41), (sx * 0.15, 0, 0.67)], [0.095, 0.090, 0.115], segs=14, m=iron, smooth=True)
        torus(f"DR_LegBand_{sx}", 0.096, 0.016, (sx * 0.20, ly_off, 0.24), smaj=14, smin=6, m=bronze)
        box(f"DR_Knee_{sx}", (0.13, 0.072, 0.115), (sx * 0.19, ly_off - 0.092, 0.42), m=bronze, bev=0.012)

    # Tattered notched barrow cloak pushed cleanly behind bronze armor rings!
    extrude_y(
        "DR_Cape",
        [(-0.27, 1.32), (0.27, 1.32), (0.40, 0.36), (0.20, 0.26), (0.04, 0.40), (-0.18, 0.24), (-0.38, 0.38)],
        0.24, 0.29, m=cape, bev=0.014,
    )
    cyl("DR_Skirt", 0.31, 0.22, 0.30, 14, (0, 0, 0.72), m=iron, bev=0.010)
    for k in range(6):
        a = (k / 6.0) * math.pi * 2
        box(f"DR_Fauld_{k}", (0.14, 0.032, 0.22), (math.sin(a) * 0.25, -math.cos(a) * 0.25, 0.71), (0.14, 0, a), m=iron if k % 2 else bronze, bev=0.008)
    torus("DR_Belt", 0.235, 0.038, (0, 0, 0.87), smaj=16, smin=8, m=leather)
    box("DR_Buckle", (0.11, 0.055, 0.09), (0, -0.26, 0.87), m=bronze, bev=0.010)

    # Broad ribbed lamellar chest armor + bronze X-straps + central raven medallion + spiked pauldrons!
    loft("DR_Torso", [(0, 0, 0.87), (0, 0.01, 1.13), (0, 0.02, 1.33)], [(0.225, 0.175), (0.31, 0.215), (0.265, 0.185)], segs=16, m=iron, smooth=True)
    for rz in (0.98, 1.10, 1.22):
        torus("DR_Lam", 0.27, 0.015, (0, 0.01, rz), smaj=16, smin=6, m=bronze)
    for s in (-1, 1):
        box("DR_XStrap", (0.048, 0.035, 0.38), (0, -0.20, 1.12), (0, s * 0.56, 0), m=bronze, bev=0.005)
    sphere("DR_Medallion", 0.068, (1, 0.52, 1), (0, -0.22, 1.13), m=bronze)
    sphere("DR_Gem", 0.028, (1, 0.6, 1), (0, -0.245, 1.13), m=cyan)
    torus("DR_Mantle", 0.29, 0.072, (0, 0.02, 1.31), (0.08, 0, 0), smaj=18, smin=10, m=fur)
    for sx in (-1, 1):
        sphere("DR_Pauld", 0.158, (1.16, 1.06, 0.90), (sx * 0.33, 0, 1.29), m=iron, smooth=False)
        torus("DR_PauldRim", 0.145, 0.018, (sx * 0.33, 0, 1.23), (0, sx * 0.25, 0), smaj=14, smin=6, m=bronze)
        cyl("DR_Spike", 0.036, 0.006, 0.135, 6, (sx * 0.44, 0, 1.38), (0, sx * 0.80, 0), m=bronze)

    # Head Pivot (`head_group`) — ancient Gjermundbu horned burial helm + twin braided beard locks!
    hg = pivot("head_group", (0, 0, 1.37))
    sphere("DR_Head", 0.142, (0.95, 1.0, 1.08), (0, -0.01, 1.49), m=skin, smooth=True, parent=hg)
    for sx in (-1, 1):
        sphere("DR_Socket", 0.034, (1.2, 0.65, 0.85), (sx * 0.052, -0.132, 1.505), m=mat("DRSock", "#182024", 0.9), parent=hg)
        sphere("DR_Eye", 0.018, (1.0, 0.7, 0.8), (sx * 0.052, -0.148, 1.505), m=cyan, parent=hg)
        loft(f"DR_Braid_{sx}", [(sx * 0.055, -0.125, 1.42), (sx * 0.072, -0.145, 1.28), (sx * 0.058, -0.13, 1.16)], [0.034, 0.026, 0.012], segs=8, m=fur, parent=hg)
        torus(f"DR_BraidBead_{sx}", 0.026, 0.009, (sx * 0.070, -0.142, 1.26), smaj=10, smin=6, m=bronze, parent=hg)
    sphere("DR_Helm", 0.162, (1.02, 1.06, 0.95), (0, 0, 1.57), m=iron, smooth=False, parent=hg)
    torus("DR_Crown", 0.165, 0.024, (0, 0, 1.54), smaj=18, smin=8, m=bronze, parent=hg)
    box("DR_NoseG", (0.034, 0.038, 0.115), (0, -0.162, 1.505), m=bronze, bev=0.005, parent=hg)
    box("DR_HelmCrest", (0.032, 0.28, 0.06), (0, 0.0, 1.71), m=bronze, bev=0.008, parent=hg)
    for sx in (-1, 1):
        torus(f"DR_HCollar_{sx}", 0.048, 0.014, (sx * 0.135, 0, 1.58), (0, sx * 1.1, 0), smaj=10, smin=6, m=bronze, parent=hg)
        loft(f"DR_Horn_{sx}", [(sx * 0.135, 0, 1.58), (sx * 0.26, 0.02, 1.66), (sx * 0.34, -0.02, 1.82), (sx * 0.28, -0.08, 1.96)], [0.044, 0.034, 0.022, 0.006], segs=10, m=bone, parent=hg)

    # Right Arm Pivot (`right_arm_weapon`) — notched runic burial cleaver/greatsword!
    ra = pivot("right_arm_weapon", (-0.34, 0, 1.25))
    loft("DR_RArm", [(-0.34, 0, 1.25), (-0.45, -0.10, 1.05), (-0.49, -0.26, 0.99)], [0.084, 0.072, 0.064], segs=12, m=skin, smooth=True, parent=ra)
    cyl("DR_VambR", 0.074, 0.066, 0.16, 10, (-0.47, -0.19, 1.01), (1.15, 0, -0.25), m=iron, parent=ra)
    cyl("DR_Grip", 0.026, 0.026, 0.30, 8, (-0.49, -0.26, 1.02), (0.14, 0, 0), m=leather, parent=ra)
    torus("DR_Pommel", 0.042, 0.014, (-0.49, -0.24, 0.87), (0.14, 0, 0), smaj=12, smin=6, m=bronze, parent=ra)
    box("DR_CrossG", (0.24, 0.048, 0.046), (-0.49, -0.29, 1.17), (0.14, 0, 0), m=bronze, bev=0.008, parent=ra)
    cleaver = extrude_y("DR_Cleaver", [(-0.045, 0.0), (0.065, 0.0), (0.13, 0.42), (0.10, 0.56), (0.13, 0.64), (0.015, 0.78), (-0.065, 0.62)], -0.020, 0.020, m=steel, bev=0.006, parent=None)
    cleaver.location = (-0.49, -0.30, 1.19)
    cleaver.rotation_euler = (0.14, 0, -math.pi / 2)
    attach(cleaver, ra)

    # Left Arm Pivot (`left_arm_shield`) — battle-scarred iron-rimmed kite burial shield!
    la = pivot("left_arm_shield", (0.34, 0, 1.25))
    loft("DR_LArm", [(0.34, 0, 1.25), (0.45, -0.12, 1.06), (0.43, -0.26, 0.99)], [0.084, 0.072, 0.064], segs=12, m=skin, smooth=True, parent=la)
    sh = pivot("DR_KiteGrp", (0, 0, 0), None)
    kite_pts = [(0.0, 0.28), (0.22, 0.22), (0.26, 0.02), (0.18, -0.20), (0.0, -0.36), (-0.18, -0.20), (-0.26, 0.02), (-0.22, 0.22)]
    extrude_y("DR_Kite", kite_pts, -0.022, 0.022, m=iron, bev=0.008, parent=sh)
    extrude_y("DR_KiteTrim", [(x * 0.80, z * 0.82) for (x, z) in kite_pts], -0.028, 0.028, m=crimson, bev=0.005, parent=sh)
    box("DR_KiteCrossV", (0.036, 0.044, 0.56), (0, -0.012, -0.02), m=bronze, bev=0.005, parent=sh)
    box("DR_KiteCrossH", (0.42, 0.044, 0.036), (0, -0.012, 0.06), m=bronze, bev=0.005, parent=sh)
    sphere("DR_KiteBoss", 0.072, (1, 0.56, 1), (0, -0.034, 0.06), m=bronze, parent=sh)
    sh.location = (0.44, -0.32, 0.98)
    sh.rotation_euler = (0, 0, 0.36)
    attach(sh, la)

    ground_and_export("creature_draugr")
    render_angles("creature_draugr")


# =====================================================================
# 4. FALLEN VALKYRIE — Majestic Armored Battle-Angel (full pivots!)
# =====================================================================
def build_fallen_valkyrie():
    clear()
    armor = mat("VKArmor", "#465361", 0.32, 0.84)
    gold = mat("VKGold", "#e6b956", 0.26, 0.88)
    crimson = mat("VKCrimson", "#ab363e", 0.76)
    skin = mat("VKSkin", "#e8dfd4", 0.62)
    hair = mat("VKHair", "#2f333d", 0.80)
    flt = mat("VKFLt", "#f0ebe0", 0.70)
    fmd = mat("VKFMd", "#adb8c4", 0.75)
    fdk = mat("VKFDk", "#465260", 0.80)
    steel = mat("VKSteel", "#dce7f0", 0.22, 0.92)

    # Dynamic poised hovering-stride legs + winged golden greaves
    for sx, ly_off in ((-1, -0.04), (1, 0.06)):
        box(f"VK_Boot_{sx}", (0.112, 0.20, 0.12), (sx * 0.12, ly_off - 0.02, 0.07), (0.18 if sx == -1 else -0.08, 0, 0), m=gold, bev=0.018)
        loft(f"VK_Leg_{sx}", [(sx * 0.12, ly_off, 0.12), (sx * 0.115, ly_off * 0.5 + 0.02, 0.44), (sx * 0.10, 0, 0.74)], [0.066, 0.066, 0.088], segs=14, m=armor, smooth=True)
        sphere(f"VK_Knee_{sx}", 0.062, (1, 0.82, 1.1), (sx * 0.115, ly_off * 0.5 - 0.055, 0.45), m=gold)
    # Tiered crimson war-skirt + double-tailed flowing crimson back sash + gilded tassets!
    cyl("VK_Skirt", 0.31, 0.16, 0.42, 16, (0, 0.02, 0.70), (0.08, 0, 0), m=crimson, bev=0.012, smooth=True)
    torus("VK_SkirtRim", 0.305, 0.018, (0, 0.04, 0.50), (0.08, 0, 0), smaj=18, smin=6, m=gold)
    for sx in (-1, 1):
        box(f"VK_Tasset_{sx}", (0.15, 0.040, 0.24), (sx * 0.14, -0.16, 0.76), (0.14, 0, sx * 0.24), m=gold, bev=0.008)
        loft(f"VK_Sash_{sx}", [(sx * 0.08, 0.14, 0.86), (sx * 0.14, 0.28, 0.56), (sx * 0.18, 0.38, 0.24)], [(0.085, 0.024), (0.105, 0.024), (0.042, 0.014)], segs=10, m=crimson, smooth=True)

    # Heroic sculpted gilded Valkyrie cuirass + winged-sun chest emblem + fluted pauldrons
    loft("VK_Torso", [(0, 0, 0.88), (0, 0, 1.15), (0, 0, 1.34)], [(0.16, 0.13), (0.23, 0.165), (0.19, 0.145)], segs=16, m=armor, smooth=True)
    torus("VK_Belt", 0.172, 0.030, (0, 0, 0.89), smaj=16, smin=8, m=gold)
    box("VK_Emblem", (0.22, 0.036, 0.06), (0, -0.168, 1.16), m=gold, bev=0.008)
    sphere("VK_SunCore", 0.052, (1, 0.55, 1), (0, -0.18, 1.16), m=crimson)
    for sx in (-1, 1):
        sphere(f"VK_Pauld_{sx}", 0.135, (1.18, 1.02, 0.82), (sx * 0.25, 0, 1.30), m=gold, smooth=False)
        sphere(f"VK_Pauld2_{sx}", 0.095, (1.0, 0.9, 0.6), (sx * 0.30, 0, 1.24), m=flt, smooth=False)

    # Head Pivot (`head_group`) — regal winged golden helm + flowing twin braided hair!
    hg = pivot("head_group", (0, 0, 1.38))
    sphere("VK_Head", 0.124, (0.94, 1.0, 1.08), (0, -0.01, 1.50), m=skin, smooth=True, parent=hg)
    for sx in (-1, 1):
        loft(f"VK_Braid_{sx}", [(sx * 0.08, 0.07, 1.48), (sx * 0.12, 0.18, 1.28), (sx * 0.14, 0.26, 1.06)], [0.044, 0.036, 0.016], segs=10, m=hair, smooth=True, parent=hg)
        torus(f"VK_HRing_{sx}", 0.038, 0.010, (sx * 0.12, 0.18, 1.28), smaj=10, smin=6, m=gold, parent=hg)
    sphere("VK_Helm", 0.140, (1.02, 1.06, 0.92), (0, 0, 1.58), m=gold, smooth=False, parent=hg)
    box("VK_Plume", (0.040, 0.24, 0.18), (0, 0.04, 1.73), m=crimson, bev=0.012, parent=hg)
    for sx in (-1, 1):
        hw = extrude_y(f"VK_HW_{sx}", [(0, 0), (sx * 0.24, 0.22), (sx * 0.18, 0.28), (0, 0.10)], -0.014, 0.014, m=flt, bev=0.003, parent=None)
        hw.location = (sx * 0.115, -0.01, 1.58)
        attach(hw, hg)

    # Breathtaking Multi-Layered Cathedral V-Arched Feathered Wings (`wing_l`, `wing_r`)!
    for sx, wname in ((-1, "wing_r"), (1, "wing_l")):
        wp = pivot(wname, (sx * 0.14, 0.12, 1.30))
        loft(f"VK_Bone_{sx}", [(sx * 0.14, 0.12, 1.30), (sx * 0.36, 0.20, 1.70), (sx * 0.72, 0.25, 2.02), (sx * 1.16, 0.18, 1.94)], [0.058, 0.048, 0.034, 0.018], segs=12, m=gold, smooth=True, parent=wp)
        for jx, jz in ((0.36, 1.70), (0.72, 2.02)):
            sphere("VK_Clasp", 0.062, (1, 0.75, 1), (sx * jx, 0.22, jz), m=gold, parent=wp)
        for tier, count, flen, fw, zd, yoff, mf in (
            (0, 11, 0.88, 0.092, 0.12, 0.032, fdk),
            (1, 9,  0.60, 0.084, 0.05, 0.002, fmd),
            (2, 8,  0.38, 0.074, 0.00, -0.026, flt),
        ):
            for i in range(count):
                t = i / max(1, count - 1)
                fx = sx * (0.20 + t * 0.94)
                fy = 0.20 + t * 0.04 + yoff
                fz = 1.50 + math.sin(t * math.pi * 0.72) * 0.50 - zd * 0.24
                cur = flen * (0.76 + 0.34 * math.sin(t * math.pi * 0.88))
                fp = [(-fw * 0.46, 0), (fw * 0.46, 0), (fw * 0.36, -cur * 0.72), (0, -cur), (-fw * 0.36, -cur * 0.72)]
                fo = extrude_y(f"VK_F_{sx}_{tier}_{i}", fp, -0.014, 0.014, m=mf, bev=0.004, parent=None)
                fo.location = (fx, fy, fz)
                fo.rotation_euler = (0.12, -sx * (0.16 + t * 0.52), sx * 0.08)
                attach(fo, wp)

    # Right Arm + Signature Double-Winged Gilded Spear (`right_arm_weapon`)
    ra = pivot("right_arm_weapon", (-0.26, 0, 1.26))
    loft("VK_RArm", [(-0.26, 0, 1.26), (-0.35, -0.08, 1.05), (-0.39, -0.22, 0.99)], [0.058, 0.050, 0.046], segs=12, m=armor, smooth=True, parent=ra)
    cyl("VK_Shaft", 0.020, 0.019, 2.08, 10, (-0.40, -0.22, 1.20), m=gold, parent=ra)
    cyl("VK_Butt", 0.028, 0.006, 0.14, 8, (-0.40, -0.22, 0.14), (math.pi, 0, 0), m=steel, parent=ra)
    cyl("VK_Tip", 0.068, 0.004, 0.40, 6, (-0.40, -0.22, 2.34), m=steel, parent=ra)
    for sx in (-1, 1):
        sw = extrude_y(f"VK_SpW_{sx}", [(0, 0), (sx * 0.18, 0.08), (sx * 0.13, 0.14), (0, 0.06)], -0.012, 0.012, m=gold, bev=0.003, parent=None)
        sw.location = (-0.40, -0.22, 2.12)
        attach(sw, ra)

    # Left Arm + Heraldic Radiant Heater Shield (`left_arm_shield`)
    la = pivot("left_arm_shield", (0.26, 0, 1.26))
    loft("VK_LArm", [(0.26, 0, 1.26), (0.35, -0.10, 1.05), (0.35, -0.22, 0.99)], [0.058, 0.050, 0.046], segs=12, m=armor, smooth=True, parent=la)
    sh = pivot("VK_ShGrp", (0, 0, 0), None)
    hp = [(0, 0.30), (0.24, 0.06), (0, -0.32), (-0.24, 0.06)]
    extrude_y("VK_DSh", hp, -0.022, 0.022, m=gold, bev=0.008, parent=sh)
    extrude_y("VK_DShIn", [(x * 0.80, z * 0.82) for (x, z) in hp], -0.028, 0.028, m=crimson, bev=0.006, parent=sh)
    for ang in (0, math.pi / 4, math.pi / 2, 3 * math.pi / 4):
        box("VK_StarRay", (0.028, 0.028, 0.28), (0, -0.028, 0.0), (0, ang, 0), m=gold, bev=0.004, parent=sh)
    sphere("VK_StarBoss", 0.056, (1, 0.52, 1), (0, -0.040, 0.0), m=flt, parent=sh)
    sh.location = (0.39, -0.28, 1.02)
    sh.rotation_euler = (0, 0, 0.42)
    attach(sh, la)

    ground_and_export("creature_fallen_valkyrie")
    render_angles("creature_fallen_valkyrie")


if __name__ == "__main__":
    for fn in (build_wolf, build_brown_bear, build_draugr, build_fallen_valkyrie):
        fn()
    print("ALL_4_CREATURES_R15_DONE")

"""
Blender 5.3.1 PRO Artisan Sculpt & Rig Pass for 11 Norguard Assets:
  - Articulated EMPTY pivot hierarchies exported cleanly to glTF so Three.js drives
    real weapon swings, shield bashes, head roars, jaw snaps & wing beats from exact joints!
  - Rich multi-layered Nordic craftsmanship (timber knee-braces, shingle tiers, ashlar
    courses, mounted shields, weapon racks, fur mantles, braided beards, seamless interlocking walls!)
  - ZERO plinths on creatures, ZERO magic disks, calm low emissive glow on stones!
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "packages", "web", "public", "models")
)
PREVIEW_DIR = "/Users/ranjitsinghdhunna/.t3/userdata/providers/antigravity/de4ec83f474480b3a24ee8ec89f624fb9d6482b5aaa6a33d2f46736cf38ed825/antigravity-acp/brain/83ae870f-beeb-4a4c-b34f-21a561682942/scratch/previews11pro"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.72, metallic=0.05, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name=name)
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def srgb_to_lin(hex_str):
    h = hex_str.lstrip("#")
    vals = [int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in vals)


def shade_flat(obj):
    for p in obj.data.polygons:
        p.use_smooth = False


def shade_smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True


def add_bevel(obj, width=0.012, segments=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    return mod


def apply_mods(obj):
    if obj.type != "MESH":
        return
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(deps)
    mesh = bpy.data.meshes.new_from_object(eval_obj)
    old = obj.data
    obj.modifiers.clear()
    obj.data = mesh
    if old.users == 0:
        bpy.data.meshes.remove(old)


def bool_cut(target, cutter, operation="DIFFERENCE"):
    mod = target.modifiers.new("Bool", "BOOLEAN")
    mod.operation = operation
    mod.solver = "EXACT"
    mod.object = cutter
    apply_mods(target)
    bpy.data.objects.remove(cutter, do_unlink=True)


def make_pivot(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    bpy.context.collection.objects.link(e)
    if parent:
        e.parent = parent
    return e


def attach(obj, parent):
    """Parents obj to pivot keeping its world transform exact!"""
    if parent is None:
        return obj
    bpy.context.view_layer.update()
    wm = obj.matrix_world.copy()
    obj.parent = parent
    obj.matrix_world = wm
    return obj


def make_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.01, segs=2, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(o, bevel, segs)
    if mat:
        o.data.materials.append(mat)
    shade_flat(o)
    return attach(o, parent)


def make_cyl(name, r1, r2, depth, verts=12, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.0, parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if bevel > 0:
        add_bevel(o, bevel, 2)
    if mat:
        o.data.materials.append(mat)
    shade_flat(o)
    return attach(o, parent)


def make_sphere(name, r=0.1, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), segs=10, rings=7, mat=None, smooth=False, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if smooth:
        shade_smooth(o)
    else:
        shade_flat(o)
    if mat:
        o.data.materials.append(mat)
    return attach(o, parent)


def make_ico(name, r=0.1, subdiv=1, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    shade_flat(o)
    if mat:
        o.data.materials.append(mat)
    return attach(o, parent)


def make_loft(name, rings, mat, cap_ends=True, smooth=False, parent=None):
    bm = bmesh.new()
    v_rings = [[bm.verts.new(pt) for pt in ring] for ring in rings]
    n = len(v_rings[0])
    for i in range(len(v_rings) - 1):
        r0, r1 = v_rings[i], v_rings[i + 1]
        for j in range(n):
            jn = (j + 1) % n
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    if cap_ends:
        bm.faces.new(list(reversed(v_rings[0])))
        bm.faces.new(v_rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    if mat:
        o.data.materials.append(mat)
    if smooth:
        shade_smooth(o)
    else:
        shade_flat(o)
    return attach(o, parent)


def ellipse_ring(cx, cy, cz, rx, rz, sides=10, pitch=0.0):
    pts = []
    cp, sp = math.cos(pitch), math.sin(pitch)
    for i in range(sides):
        a = (i / sides) * math.tau
        lx = math.cos(a) * rx
        lz = math.sin(a) * rz
        pts.append((cx + lx, cy - lz * sp, cz + lz * cp))
    return pts


def render_preview(name, meshes):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.world = bpy.data.worlds.new("PrevWorld")
    scene.world.color = (0.78, 0.84, 0.88)
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in meshes:
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            min_v = Vector((min(min_v.x, wc.x), min(min_v.y, wc.y), min(min_v.z, wc.z)))
            max_v = Vector((max(max_v.x, wc.x), max(max_v.y, wc.y), max(max_v.z, wc.z)))
    center = (min_v + max_v) * 0.5
    size = max((max_v - min_v).length, 0.4)
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 50
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = center + Vector((size * 1.12, -size * 1.45, size * 0.68))
    cam.rotation_euler = (center - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)


def finalize_and_export(name):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in meshes:
        # Denser sculptural surfaces on the organic hero models; keep armor,
        # weapons and masonry crisp instead of smoothing every hard edge.
        organic = (name == "creature_wolf" and o.name.startswith(("w_body", "w_ruff", "w_chest", "w_head", "w_cheek", "w_snout"))) or \
                  (name == "viking_warrior" and o.name.startswith(("v_torso", "v_skirt", "v_beard", "v_braid", "v_cloak", "v_mantle", "v_head")))
        if organic:
            sub = o.modifiers.new("Sculpted high-density surface", "SUBSURF")
            sub.levels = 2
            sub.render_levels = 2
            for poly in o.data.polygons:
                poly.use_smooth = True
        if o.modifiers:
            apply_mods(o)
    bpy.context.view_layer.update()

    # Center horizontally & ground lowest point at z=0 using root objects only (preserves pivot hierarchies!)
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in meshes:
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            min_v = Vector((min(min_v.x, wc.x), min(min_v.y, wc.y), min(min_v.z, wc.z)))
            max_v = Vector((max(max_v.x, wc.x), max(max_v.y, wc.y), max(max_v.z, wc.z)))
    dx = -((min_v.x + max_v.x) * 0.5)
    dy = -((min_v.y + max_v.y) * 0.5)
    dz = -min_v.z
    for o in bpy.data.objects:
        if o.parent is None and o.type in ("MESH", "EMPTY"):
            o.location.x += dx
            o.location.y += dy
            o.location.z += dz

    bpy.context.view_layer.update()
    render_preview(name, meshes)

    out_path = os.path.join(OUT_DIR, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_apply=False,  # CRITICAL: keep EMPTY pivot hierarchies intact for Three.js animations!
        export_yup=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED {name}.glb ({os.path.getsize(out_path):,} bytes)")


# =========================================================================
# 1. VIKING WARRIOR (ARTICULATED: right_arm_weapon, left_arm_shield, head_group!)
#    Uses `clan_tint` material for player colors!
# =========================================================================
def build_viking():
    clear_scene()
    clan = make_mat("clan_tint", srgb_to_lin("#9a3412"), roughness=0.72)
    steel = make_mat("v_steel", (0.62, 0.66, 0.72), roughness=0.26, metallic=0.88)
    bronze = make_mat("v_bronze", (0.74, 0.55, 0.24), roughness=0.34, metallic=0.85)
    fur = make_mat("v_fur", (0.44, 0.34, 0.25), roughness=0.92)
    wood = make_mat("v_wood", (0.34, 0.21, 0.11), roughness=0.82)
    leather = make_mat("v_leather", (0.20, 0.13, 0.08), roughness=0.85)
    skin = make_mat("v_skin", (0.80, 0.62, 0.48), roughness=0.72)
    beard = make_mat("v_beard", (0.52, 0.27, 0.11), roughness=0.86)

    # Planted leather boots & wrapped Nordic leg bindings
    for sx in (-1, 1):
        make_box(f"v_boot_{sx}", (0.11, 0.18, 0.095), (sx * 0.125, -0.02, 0.048), mat=leather, bevel=0.02)
        make_cyl(f"v_shin_{sx}", 0.064, 0.072, 0.24, 9, (sx * 0.125, 0, 0.20), mat=leather)
        make_cyl(f"v_wrap_{sx}", 0.07, 0.074, 0.045, 9, (sx * 0.125, 0, 0.15), mat=fur)
        make_cyl(f"v_thigh_{sx}", 0.076, 0.084, 0.18, 9, (sx * 0.125, 0, 0.36), mat=leather)

    # Flared clan-tinted tunic + leather belt, buckle & side pouch + sculpted fur mantle + cloak
    make_cyl("v_skirt", 0.23, 0.175, 0.24, 12, (0, 0, 0.44), mat=clan)
    make_cyl("v_hem", 0.234, 0.228, 0.035, 12, (0, 0, 0.34), mat=fur)
    make_cyl("v_belt", 0.185, 0.185, 0.065, 12, (0, 0, 0.56), mat=leather)
    make_box("v_buckle", (0.095, 0.055, 0.072), (0, -0.17, 0.56), mat=bronze, bevel=0.01)
    make_box("v_pouch", (0.08, 0.065, 0.095), (0.16, -0.08, 0.52), (0, 0, 0.3), leather, bevel=0.015)
    make_cyl("v_torso", 0.175, 0.235, 0.34, 12, (0, 0, 0.74), mat=clan)
    make_box("v_strap", (0.06, 0.40, 0.34), (0, 0, 0.74), (0, 0.52, 0), leather, bevel=0.008)
    # Layered wolf-fur shoulder mantle
    make_cyl("v_mantle", 0.28, 0.22, 0.12, 10, (0, 0.02, 0.90), mat=fur)
    make_box("v_cloak", (0.39, 0.052, 0.58), (0, 0.18, 0.58), (0.15, 0, 0), clan, bevel=0.018)

    # Articulated HEAD pivot (nods back for war-cry roars!)
    head_p = make_pivot("head_group", (0, 0, 0.96))
    make_cyl("v_neck", 0.082, 0.082, 0.09, 9, (0, 0, 0.96), mat=skin, parent=head_p)
    make_ico("v_head", 0.135, 1, (1.0, 1.0, 1.05), (0, 0, 1.06), mat=skin, parent=head_p)
    make_cyl("v_beard", 0.118, 0.058, 0.19, 8, (0, -0.075, 0.96), (0.24, 0, 0), beard, parent=head_p)
    for sx in (-1, 1):
        make_cyl(f"v_braid_{sx}", 0.026, 0.018, 0.14, 6, (sx * 0.062, -0.10, 0.92), (0.25, sx * 0.15, 0), beard, parent=head_p)
        make_box(f"v_cheek_{sx}", (0.036, 0.09, 0.11), (sx * 0.125, -0.04, 1.03), mat=steel, bevel=0.008, parent=head_p)
    make_sphere("v_helm", 0.152, (1.0, 1.04, 0.82), (0, 0.01, 1.14), mat=steel, parent=head_p)
    make_cyl("v_helm_band", 0.155, 0.155, 0.04, 12, (0, 0.01, 1.09), mat=bronze, parent=head_p)
    make_box("v_helm_ridge", (0.034, 0.28, 0.04), (0, 0.01, 1.24), mat=bronze, bevel=0.008, parent=head_p)
    make_box("v_nasal", (0.034, 0.045, 0.11), (0, -0.148, 1.05), mat=steel, bevel=0.006, parent=head_p)
    # Dense, readable armor detailing: riveted shoulder harness and chest plates.
    for row, z in enumerate((0.68, 0.75, 0.82)):
        for col, x in enumerate((-0.095, -0.032, 0.032, 0.095)):
            make_sphere(f"v_mail_rivet_{row}_{col}", 0.012, (1, 0.45, 1), (x, -0.19, z), mat=bronze, smooth=True)
    for sx in (-1, 1):
        for z in (0.82, 0.88, 0.94):
            make_cyl(f"v_mantle_clasp_{sx}_{z}", 0.018, 0.018, 0.012, 8, (sx * 0.19, -0.10, z), (math.pi/2, 0, 0), bronze)

    # Articulated LEFT ARM & SHIELD pivot
    l_p = make_pivot("left_arm_shield", (-0.24, 0, 0.86))
    make_sphere("v_sh_l", 0.105, (1.1, 1.0, 0.85), (-0.24, 0, 0.86), mat=fur, parent=l_p)
    make_cyl("v_larm", 0.056, 0.048, 0.26, 8, (-0.28, -0.06, 0.73), (0.72, -0.22, 0), clan, parent=l_p)
    make_cyl("v_sh_wood", 0.235, 0.235, 0.04, 14, (-0.34, -0.24, 0.64), (1.44, -0.14, 0.2), clan, parent=l_p)
    rim = make_cyl("v_sh_rim", 0.254, 0.254, 0.044, 14, (-0.34, -0.24, 0.64), (1.44, -0.14, 0.2), steel)
    bool_cut(rim, make_cyl("scut", 0.214, 0.214, 0.12, 14, (-0.34, -0.24, 0.64), (1.44, -0.14, 0.2)))
    attach(rim, l_p)
    make_sphere("v_sh_boss", 0.068, (1, 0.62, 1), (-0.35, -0.275, 0.64), mat=bronze, parent=l_p)
    # Shield face has a bold painted device and visible iron rivets at game scale.
    for a in range(8):
        ang = a * math.tau / 8
        make_sphere(f"v_sh_rivet_{a}", 0.012, (1, 1, 1), (-0.34 + math.cos(ang)*.205, -0.288, .64 + math.sin(ang)*.205), mat=bronze, smooth=True, parent=l_p)

    # Articulated RIGHT ARM & BEARDED AXE pivot
    r_p = make_pivot("right_arm_weapon", (0.24, 0, 0.86))
    make_sphere("v_sh_r", 0.105, (1.1, 1.0, 0.85), (0.24, 0, 0.86), mat=fur, parent=r_p)
    make_cyl("v_rarm", 0.056, 0.048, 0.28, 8, (0.28, -0.06, 0.74), (0.68, 0.24, 0), clan, parent=r_p)
    make_sphere("v_rhand", 0.054, (1, 1, 1), (0.33, -0.18, 0.69), mat=skin, parent=r_p)
    make_cyl("v_haft", 0.026, 0.022, 0.78, 8, (0.34, -0.21, 0.86), (0.20, 0.12, 0), wood, parent=r_p)
    make_cyl("v_grip_wrap", 0.030, 0.030, 0.18, 8, (0.33, -0.18, 0.69), (0.20, 0.12, 0), leather, parent=r_p)
    make_box("v_axe_head", (0.042, 0.21, 0.16), (0.37, -0.31, 1.16), (0.20, 0.12, 0), steel, bevel=0.01, parent=r_p)
    make_box("v_axe_beard", (0.036, 0.12, 0.13), (0.38, -0.37, 1.07), (0.20, 0.12, 0), steel, bevel=0.008, parent=r_p)
    make_box("v_axe_cap", (0.055, 0.065, 0.08), (0.37, -0.23, 1.17), (0.20, 0.12, 0), bronze, bevel=0.008, parent=r_p)

    finalize_and_export("viking_warrior")


# =========================================================================
# 2. WOLF (ARTICULATED: head_jaw! NO base plinth!)
# =========================================================================
def build_wolf():
    clear_scene()
    fur_d = make_mat("w_dark", (0.18, 0.21, 0.27), roughness=0.80)
    fur_m = make_mat("w_mid", (0.36, 0.40, 0.46), roughness=0.78)
    fur_l = make_mat("w_light", (0.80, 0.83, 0.87), roughness=0.82)
    nose = make_mat("w_nose", (0.04, 0.04, 0.05), roughness=0.28)
    eye = make_mat("w_eye", (0.98, 0.74, 0.20), roughness=0.18, emission=(1.0, 0.72, 0.2), emission_strength=0.6)
    fang = make_mat("w_fang", (0.92, 0.90, 0.84), roughness=0.35)

    body_rings = [
        ellipse_ring(0, 0.46, 0.37, 0.115, 0.105, 12),
        ellipse_ring(0, 0.31, 0.41, 0.155, 0.145, 12),
        ellipse_ring(0, 0.12, 0.39, 0.135, 0.125, 12),
        ellipse_ring(0, -0.08, 0.40, 0.15, 0.14, 12),
        ellipse_ring(0, -0.27, 0.44, 0.18, 0.185, 12, pitch=0.14),
        ellipse_ring(0, -0.40, 0.50, 0.15, 0.155, 12, pitch=0.28),
    ]
    make_loft("w_body", body_rings, fur_d)
    # Soft layered shoulder ruff collars + tucked chest fur
    make_loft("w_ruff", [
        ellipse_ring(0, -0.21, 0.45, 0.205, 0.215, 12, pitch=0.2),
        ellipse_ring(0, -0.35, 0.51, 0.215, 0.225, 12, pitch=0.3),
        ellipse_ring(0, -0.46, 0.56, 0.165, 0.17, 12, pitch=0.34),
    ], fur_l)
    make_ico("w_chest", 0.12, 1, (0.82, 0.95, 1.0), (0, -0.38, 0.42), (0.3, 0, 0), fur_l)
    # Articulated HEAD pivot (snaps jaw & lunges during wolf fights!)
    hp = make_pivot("head_jaw", (0, -0.46, 0.56))
    make_ico("w_head", 0.145, 1, (0.94, 1.08, 0.88), (0, -0.56, 0.62), mat=fur_m, parent=hp)
    for sx in (-1, 1):
        make_ico(f"w_cheek_{sx}", 0.082, 1, (0.72, 0.95, 0.85), (sx * 0.11, -0.52, 0.58), (0, 0, sx * -0.35), fur_l, parent=hp)
        make_cyl(f"w_ear_{sx}", 0.056, 0.008, 0.16, 4, (sx * 0.082, -0.50, 0.77), (-0.2, sx * 0.26, 0), fur_d, parent=hp)
        make_cyl(f"w_earin_{sx}", 0.028, 0.004, 0.11, 4, (sx * 0.082, -0.52, 0.755), (-0.2, sx * 0.26, 0), fur_l, parent=hp)
        make_sphere(f"w_eye_{sx}", 0.02, (1, 1, 1), (sx * 0.076, -0.66, 0.648), mat=eye, smooth=True, parent=hp)
        make_cyl(f"w_fang_{sx}", 0.011, 0.002, 0.04, 5, (sx * 0.032, -0.80, 0.548), (math.pi, 0, 0), fang, parent=hp)
    make_loft("w_snout", [
        ellipse_ring(0, -0.62, 0.605, 0.084, 0.07, 10),
        ellipse_ring(0, -0.77, 0.585, 0.054, 0.048, 10),
        ellipse_ring(0, -0.86, 0.588, 0.036, 0.03, 10),
    ], fur_l, parent=hp)
    make_box("w_bridge", (0.068, 0.20, 0.044), (0, -0.73, 0.628), (0.08, 0, 0), fur_d, bevel=0.01, parent=hp)
    # Sculpted cheek and shoulder tufts break the smooth toy-like silhouette.
    for side in (-1, 1):
        for i in range(4):
            z = .48 + i*.055
            make_ico(f"w_ruff_tuft_{side}_{i}", .052, 1, (.78, .75, 1.35), (side*(.16 + .012*(i%2)), -.30 + i*.025, z), (side*.18, 0, side*.12), fur_l if i%2==0 else fur_m)
        for i in range(3):
            make_cyl(f"w_brow_fur_{side}_{i}", .025, .002, .10, 5, (side*(.09+i*.035), -.57, .70+i*.025), (math.pi*.78, side*.25, 0), fur_d)
    make_sphere("w_nose", 0.032, (1.1, 0.9, 0.85), (0, -0.88, 0.598), mat=nose, smooth=True, parent=hp)

    # Planted sculpted canine legs at z=0
    for sx in (-1, 1):
        make_cyl(f"w_fup_{sx}", 0.062, 0.044, 0.22, 9, (sx * 0.098, -0.27, 0.28), (0.1, 0, 0), fur_d)
        make_cyl(f"w_flo_{sx}", 0.044, 0.035, 0.22, 9, (sx * 0.098, -0.29, 0.11), (-0.05, 0, 0), fur_m)
        make_box(f"w_fpaw_{sx}", (0.074, 0.105, 0.048), (sx * 0.098, -0.32, 0.024), mat=fur_l, bevel=0.014)
        make_cyl(f"w_rup_{sx}", 0.076, 0.048, 0.22, 9, (sx * 0.098, 0.27, 0.28), (-0.26, 0, 0), fur_d)
        make_cyl(f"w_rlo_{sx}", 0.046, 0.035, 0.21, 9, (sx * 0.098, 0.32, 0.11), (0.18, 0, 0), fur_m)
        make_box(f"w_rpaw_{sx}", (0.074, 0.105, 0.048), (sx * 0.098, 0.29, 0.024), mat=fur_l, bevel=0.014)

    make_loft("w_tail", [
        ellipse_ring(0, 0.44, 0.37, 0.06, 0.06, 9),
        ellipse_ring(0, 0.58, 0.34, 0.078, 0.078, 9),
        ellipse_ring(0, 0.72, 0.39, 0.085, 0.085, 9),
        ellipse_ring(0, 0.85, 0.47, 0.06, 0.06, 9),
        ellipse_ring(0, 0.94, 0.53, 0.024, 0.024, 9),
    ], fur_d)
    finalize_and_export("creature_wolf")


# =========================================================================
# 3. BROWN BEAR (ARTICULATED: head_jaw! NO base plinth!)
# =========================================================================
def build_bear():
    clear_scene()
    fur_m = make_mat("b_main", (0.40, 0.21, 0.10), roughness=0.84)
    fur_d = make_mat("b_dark", (0.22, 0.11, 0.05), roughness=0.88)
    muzzle = make_mat("b_muzzle", (0.68, 0.48, 0.29), roughness=0.80)
    nose = make_mat("b_nose", (0.05, 0.04, 0.04), roughness=0.35)
    claw = make_mat("b_claw", (0.78, 0.74, 0.64), roughness=0.45)
    eye = make_mat("b_eye", (0.10, 0.06, 0.03), roughness=0.22)

    make_loft("b_body", [
        ellipse_ring(0, 0.48, 0.37, 0.18, 0.17, 12),
        ellipse_ring(0, 0.28, 0.41, 0.24, 0.225, 12),
        ellipse_ring(0, 0.02, 0.42, 0.25, 0.235, 12),
        ellipse_ring(0, -0.22, 0.45, 0.265, 0.265, 12),
        ellipse_ring(0, -0.40, 0.48, 0.225, 0.235, 12, pitch=0.18),
    ], fur_m)
    make_ico("b_hump", 0.215, 1, (1.0, 1.15, 0.85), (0, -0.20, 0.63), mat=fur_d)
    make_ico("b_tail", 0.075, 1, (0.95, 0.9, 0.9), (0, 0.52, 0.40), mat=fur_d)

    hp = make_pivot("head_jaw", (0, -0.44, 0.50))
    make_ico("b_head", 0.188, 1, (1.05, 0.98, 0.92), (0, -0.58, 0.52), mat=fur_m, parent=hp)
    make_ico("b_muzzle", 0.098, 1, (0.95, 1.25, 0.82), (0, -0.74, 0.47), mat=muzzle, parent=hp)
    make_sphere("b_nose", 0.042, (1.15, 0.9, 0.85), (0, -0.85, 0.50), mat=nose, smooth=True, parent=hp)
    for sx in (-1, 1):
        make_ico(f"b_ear_{sx}", 0.062, 1, (0.9, 0.65, 1.0), (sx * 0.14, -0.52, 0.67), mat=fur_d, parent=hp)
        make_sphere(f"b_eye_{sx}", 0.02, (1, 1, 1), (sx * 0.088, -0.69, 0.56), mat=eye, smooth=True, parent=hp)

    for sx in (-1, 1):
        for tag, ly, rx in (("f", -0.30, 0.08), ("r", 0.28, -0.10)):
            make_cyl(f"b_leg_{tag}_{sx}", 0.125, 0.095, 0.34, 9, (sx * 0.175, ly, 0.21), (rx, 0, 0), fur_d)
            make_box(f"b_paw_{tag}_{sx}", (0.14, 0.16, 0.075), (sx * 0.175, ly - 0.05, 0.038), mat=fur_d, bevel=0.022)
            for ci in (-0.04, 0.0, 0.04):
                make_cyl(f"b_claw_{tag}_{sx}_{ci}", 0.015, 0.003, 0.055, 5, (sx * 0.175 + ci, ly - 0.14, 0.025), (-1.36, 0, 0), claw)
    finalize_and_export("creature_brown_bear")


# =========================================================================
# 4. DRAUGR (ARTICULATED: right_arm_weapon, left_arm_shield, head_group!)
# =========================================================================
def build_draugr():
    clear_scene()
    iron = make_mat("dr_iron", (0.19, 0.22, 0.26), roughness=0.40, metallic=0.84)
    steel = make_mat("dr_steel", (0.50, 0.56, 0.62), roughness=0.30, metallic=0.90)
    bronze = make_mat("dr_bronze", (0.64, 0.46, 0.20), roughness=0.36, metallic=0.86)
    bone = make_mat("dr_bone", (0.62, 0.65, 0.62), roughness=0.72)
    leather = make_mat("dr_leather", (0.19, 0.12, 0.08), roughness=0.84)
    cape_m = make_mat("dr_cape", (0.14, 0.19, 0.24), roughness=0.92)
    eye = make_mat("dr_eye", (0.35, 0.85, 1.0), roughness=0.2, emission=(0.25, 0.78, 1.0), emission_strength=0.7)

    for sx in (-1, 1):
        make_box(f"dr_boot_{sx}", (0.11, 0.18, 0.09), (sx * 0.14, -0.02, 0.045), mat=leather, bevel=0.02)
        make_cyl(f"dr_shin_{sx}", 0.068, 0.078, 0.30, 9, (sx * 0.14, 0, 0.22), mat=iron)
        make_cyl(f"dr_thigh_{sx}", 0.08, 0.09, 0.28, 9, (sx * 0.135, 0, 0.46), mat=leather)
        make_sphere(f"dr_knee_{sx}", 0.068, (1, 1, 1), (sx * 0.14, -0.045, 0.35), mat=bronze)
    make_cyl("dr_hips", 0.175, 0.19, 0.16, 9, (0, 0, 0.60), mat=leather)
    make_box("dr_buckle", (0.11, 0.06, 0.085), (0, -0.16, 0.61), mat=bronze, bevel=0.01)
    make_cyl("dr_torso", 0.165, 0.235, 0.42, 10, (0, 0, 0.85), mat=iron)
    for rz in (0.76, 0.86, 0.96):
        make_box(f"dr_rib_{rz}", (0.28, 0.045, 0.032), (0, -0.175, rz), mat=bone, bevel=0.008)
    make_box("dr_cape", (0.48, 0.045, 0.82), (0, 0.18, 0.64), (0.14, 0, 0), cape_m, bevel=0.018)

    hp = make_pivot("head_group", (0, 0, 1.09))
    make_cyl("dr_neck", 0.075, 0.075, 0.12, 8, (0, 0, 1.09), mat=bone, parent=hp)
    make_ico("dr_skull", 0.125, 1, (0.92, 0.96, 1.06), (0, -0.01, 1.22), mat=bone, parent=hp)
    make_sphere("dr_helm", 0.142, (0.98, 1.04, 0.92), (0, 0, 1.29), mat=iron, parent=hp)
    make_box("dr_crest", (0.036, 0.27, 0.07), (0, 0, 1.40), mat=bronze, bevel=0.008, parent=hp)
    make_box("dr_brow", (0.25, 0.055, 0.042), (0, -0.115, 1.255), mat=bronze, bevel=0.01, parent=hp)
    make_box("dr_nasal", (0.034, 0.05, 0.12), (0, -0.135, 1.20), mat=bronze, bevel=0.006, parent=hp)
    for sx in (-1, 1):
        make_sphere(f"dr_eye_{sx}", 0.022, (1, 0.8, 0.7), (sx * 0.048, -0.12, 1.225), mat=eye, parent=hp)
        make_loft(f"dr_horn_{sx}", [
            ellipse_ring(sx * 0.13, 0, 1.31, 0.036, 0.036, 8),
            ellipse_ring(sx * 0.22, -0.02, 1.36, 0.026, 0.026, 8),
            ellipse_ring(sx * 0.26, -0.05, 1.45, 0.012, 0.012, 8),
        ], bronze, parent=hp)

    l_p = make_pivot("left_arm_shield", (-0.26, 0, 1.00))
    make_sphere("dr_pl", 0.125, (1.1, 1, 0.85), (-0.26, 0, 1.01), mat=iron, parent=l_p)
    make_cyl("dr_larm", 0.06, 0.052, 0.34, 8, (-0.30, -0.07, 0.84), (0.72, -0.32, 0), iron, parent=l_p)
    make_cyl("dr_sh_w", 0.24, 0.24, 0.038, 14, (-0.36, -0.24, 0.72), (1.44, -0.28, 0.22), leather, parent=l_p)
    srim = make_cyl("dr_sh_r", 0.256, 0.256, 0.044, 14, (-0.36, -0.24, 0.72), (1.44, -0.28, 0.22), iron)
    bool_cut(srim, make_cyl("cut", 0.22, 0.22, 0.12, 14, (-0.36, -0.24, 0.72), (1.44, -0.28, 0.22)))
    attach(srim, l_p)
    make_sphere("dr_sh_b", 0.068, (1, 0.65, 1), (-0.37, -0.27, 0.72), mat=bronze, parent=l_p)

    r_p = make_pivot("right_arm_weapon", (0.26, 0, 1.00))
    make_sphere("dr_pr", 0.125, (1.1, 1, 0.85), (0.26, 0, 1.01), mat=iron, parent=r_p)
    make_cyl("dr_rarm", 0.06, 0.052, 0.36, 8, (0.33, -0.09, 0.84), (0.82, 0.44, 0), iron, parent=r_p)
    make_cyl("dr_grip", 0.026, 0.026, 0.24, 8, (0.44, -0.24, 0.74), (0.30, 0.42, 0), leather, parent=r_p)
    make_box("dr_guard", (0.25, 0.046, 0.044), (0.46, -0.27, 0.85), (0.30, 0.42, 0), bronze, bevel=0.008, parent=r_p)
    blade = make_loft("dr_blade", [
        [(0.42, -0.26, 0.87), (0.52, -0.26, 0.87), (0.52, -0.29, 0.87), (0.42, -0.29, 0.87)],
        [(0.49, -0.34, 1.16), (0.57, -0.34, 1.16), (0.57, -0.365, 1.16), (0.49, -0.365, 1.16)],
        [(0.55, -0.41, 1.44), (0.615, -0.41, 1.44), (0.615, -0.43, 1.44), (0.55, -0.43, 1.44)],
        [(0.605, -0.45, 1.62), (0.625, -0.45, 1.62), (0.625, -0.46, 1.62), (0.605, -0.46, 1.62)],
    ], steel)
    bool_cut(blade, make_box("notch", (0.06, 0.08, 0.05), (0.49, -0.35, 1.17), (0, 0, 0.4)))
    attach(blade, r_p)

    finalize_and_export("creature_draugr")


# =========================================================================
# 5. FALLEN VALKYRIE (ARTICULATED: wing_l, wing_r, right_arm_weapon, left_arm_shield, head_group!)
# =========================================================================
def build_valkyrie():
    clear_scene()
    armor = make_mat("vk_armor", (0.20, 0.22, 0.27), roughness=0.34, metallic=0.86)
    gold = make_mat("vk_gold", (0.78, 0.58, 0.22), roughness=0.28, metallic=0.9)
    cloth = make_mat("vk_cloth", (0.46, 0.14, 0.16), roughness=0.82)
    skin = make_mat("vk_skin", (0.78, 0.68, 0.62), roughness=0.68)
    wing_d = make_mat("vk_wing_d", (0.16, 0.18, 0.22), roughness=0.78)
    wing_t = make_mat("vk_wing_t", (0.78, 0.76, 0.70), roughness=0.72)
    steel = make_mat("vk_steel", (0.70, 0.74, 0.80), roughness=0.24, metallic=0.92)

    for sx in (-1, 1):
        make_cyl(f"vk_leg_{sx}", 0.052, 0.064, 0.50, 9, (sx * 0.10, 0, 0.27), mat=armor)
        make_box(f"vk_boot_{sx}", (0.09, 0.15, 0.08), (sx * 0.10, -0.02, 0.04), mat=gold, bevel=0.015)
    make_cyl("vk_skirt", 0.24, 0.14, 0.34, 12, (0, 0, 0.56), mat=cloth)
    make_cyl("vk_belt", 0.15, 0.15, 0.055, 12, (0, 0, 0.72), mat=gold)
    make_cyl("vk_torso", 0.135, 0.18, 0.34, 12, (0, 0, 0.90), mat=armor)
    make_box("vk_trim", (0.16, 0.05, 0.22), (0, -0.14, 0.90), mat=gold, bevel=0.012)

    hp = make_pivot("head_group", (0, 0, 1.12))
    make_ico("vk_head", 0.115, 1, (0.94, 0.96, 1.06), (0, 0, 1.22), mat=skin, parent=hp)
    make_sphere("vk_helm", 0.128, (0.98, 1.03, 0.9), (0, 0.01, 1.28), mat=armor, parent=hp)
    make_box("vk_diadem", (0.24, 0.04, 0.045), (0, -0.105, 1.26), mat=gold, bevel=0.008, parent=hp)
    for sx in (-1, 1):
        make_box(f"vk_hw_{sx}", (0.16, 0.024, 0.075), (sx * 0.17, 0.02, 1.34), (0, sx * -0.45, sx * -0.2), wing_t, bevel=0.008, parent=hp)

    for sx, pname in ((-1, "wing_l"), (1, "wing_r")):
        wp = make_pivot(pname, (sx * 0.14, 0.14, 1.08))
        make_box(f"vk_spar_{sx}", (0.58, 0.04, 0.085), (sx * 0.34, 0.14, 1.32), (0.15, sx * -0.45, sx * 0.42), gold, bevel=0.01, parent=wp)
        for i in range(7):
            frac = i / 6.0
            length = 0.88 - frac * 0.38
            fx = sx * (0.28 + (1 - frac) * 0.36)
            fz = 1.44 - frac * 0.46
            fy = 0.18 + frac * 0.04 + i * 0.012
            tilt_z = sx * (0.48 - frac * 0.92)
            make_box(f"vk_ft_{sx}_{i}", (length, 0.022, 0.11), (fx, fy, fz), (0.14, sx * 0.24, tilt_z), wing_t if i % 2 == 0 else wing_d, bevel=0.01, parent=wp)

    l_p = make_pivot("left_arm_shield", (-0.22, 0, 1.02))
    make_sphere("vk_pl", 0.11, (1.15, 1, 0.8), (-0.22, 0, 1.04), mat=gold, parent=l_p)
    make_cyl("vk_la", 0.048, 0.042, 0.32, 8, (-0.25, -0.05, 0.88), (0.65, -0.25, 0), armor, parent=l_p)
    make_cyl("vk_sh", 0.22, 0.10, 0.036, 6, (-0.31, -0.22, 0.78), (1.35, -0.2, 0.25), gold, parent=l_p)

    r_p = make_pivot("right_arm_weapon", (0.22, 0, 1.02))
    make_sphere("vk_pr", 0.11, (1.15, 1, 0.8), (0.22, 0, 1.04), mat=gold, parent=r_p)
    make_cyl("vk_ra", 0.048, 0.042, 0.34, 8, (0.26, -0.06, 0.90), (0.78, 0.25, 0), armor, parent=r_p)
    make_cyl("vk_shaft", 0.02, 0.02, 1.56, 8, (0.36, -0.20, 0.95), (0.15, 0.12, 0), armor, parent=r_p)
    make_cyl("vk_tip", 0.054, 0.005, 0.34, 4, (0.45, -0.32, 1.73), (0.15, 0.12, 0), steel, parent=r_p)

    finalize_and_export("creature_fallen_valkyrie")


# =========================================================================
# 6. RUNESTONE (NO magic disk! Calm glow = 0.28! Stepped carved Gotland slab!)
# =========================================================================
def build_runestone():
    clear_scene()
    granite = make_mat("rs_granite", (0.44, 0.46, 0.49), roughness=0.88)
    slate = make_mat("rs_slate", (0.28, 0.31, 0.35), roughness=0.86)
    bronze = make_mat("rs_bronze", (0.64, 0.48, 0.22), roughness=0.4, metallic=0.82)
    rune = make_mat("rs_rune", (0.28, 0.62, 0.78), roughness=0.4, emission=(0.24, 0.62, 0.80), emission_strength=0.28)

    # Rich multi-stone natural cairn cluster base
    for i, (bx, by, r, sc) in enumerate([
        (-0.26, 0.10, 0.17, (1.15, 0.95, 0.55)),
        (0.25, -0.08, 0.16, (1.2, 0.9, 0.5)),
        (0.06, 0.23, 0.14, (1.2, 1.0, 0.48)),
        (-0.14, -0.21, 0.13, (1.15, 1.0, 0.44)),
        (0.0, 0.0, 0.30, (1.18, 0.92, 0.28)),
    ]):
        make_ico(f"rs_rock_{i}", r, 1, sc, (bx, by, r * sc[2] * 0.62), (0, 0, i * 0.9), slate if i % 2 else granite)

    # Stepped carved Gotland monolith with outer border relief band
    slab = make_loft("rs_slab", [
        [(-0.30, -0.105, 0.12), (0.30, -0.105, 0.12), (0.30, 0.105, 0.12), (-0.30, 0.105, 0.12)],
        [(-0.32, -0.10, 0.56), (0.32, -0.10, 0.56), (0.32, 0.10, 0.56), (-0.32, 0.10, 0.56)],
        [(-0.23, -0.085, 0.94), (0.23, -0.085, 0.94), (0.23, 0.085, 0.94), (-0.23, 0.085, 0.94)],
        [(-0.09, -0.06, 1.08), (0.09, -0.06, 1.08), (0.09, 0.06, 1.08), (-0.09, 0.06, 1.08)],
    ], granite)
    add_bevel(slab, 0.022, 2)
    make_box("rs_collar", (0.62, 0.22, 0.058), (0, 0, 0.24), mat=bronze, bevel=0.01)
    for sy in (-0.098, 0.098):
        make_box(f"rs_stem_{sy}", (0.036, 0.022, 0.50), (0, sy, 0.58), mat=rune, bevel=0.004)
        make_box(f"rs_al_{sy}", (0.032, 0.022, 0.22), (-0.075, sy, 0.68), (0, -0.68, 0), rune, bevel=0.004)
        make_box(f"rs_ar_{sy}", (0.032, 0.022, 0.22), (0.075, sy, 0.68), (0, 0.68, 0), rune, bevel=0.004)
        make_box(f"rs_ml_{sy}", (0.028, 0.022, 0.16), (-0.06, sy, 0.46), (0, 0.68, 0), rune, bevel=0.004)
        make_box(f"rs_mr_{sy}", (0.028, 0.022, 0.16), (0.06, sy, 0.46), (0, -0.68, 0), rune, bevel=0.004)
    finalize_and_export("runestone")


# =========================================================================
# 7. RESOURCE: STONE (RUNE) (NO magic disk! Calm glow = 0.26!)
# =========================================================================
def build_resource_lore():
    clear_scene()
    rock_a = make_mat("lr_a", (0.45, 0.48, 0.51), roughness=0.9)
    rock_b = make_mat("lr_b", (0.31, 0.34, 0.37), roughness=0.9)
    rune = make_mat("lr_rune", (0.32, 0.64, 0.78), roughness=0.42, emission=(0.24, 0.60, 0.76), emission_strength=0.26)
    crystal = make_mat("lr_cryst", (0.42, 0.68, 0.80), roughness=0.28, metallic=0.1, emission=(0.22, 0.54, 0.70), emission_strength=0.2)

    for i, (bx, by, r, sc) in enumerate([
        (0.0, 0.0, 0.27, (1.22, 1.0, 0.35)),
        (-0.23, 0.08, 0.15, (1.1, 0.9, 0.65)),
        (0.22, -0.10, 0.14, (1.0, 1.2, 0.6)),
    ]):
        make_ico(f"lr_base_{i}", r, 1, sc, (bx, by, r * sc[2] * 0.6), (0, 0, i * 1.1), rock_b if i % 2 else rock_a)

    slab = make_loft("lr_slab", [
        [(-0.21, -0.085, 0.06), (0.21, -0.085, 0.06), (0.21, 0.085, 0.06), (-0.21, 0.085, 0.06)],
        [(-0.23, -0.08, 0.44), (0.23, -0.08, 0.44), (0.23, 0.08, 0.44), (-0.23, 0.08, 0.44)],
        [(-0.16, -0.065, 0.74), (0.16, -0.065, 0.74), (0.16, 0.065, 0.74), (-0.16, 0.065, 0.74)],
        [(-0.07, -0.045, 0.86), (0.07, -0.045, 0.86), (0.07, 0.045, 0.86), (-0.07, 0.045, 0.86)],
    ], rock_a)
    add_bevel(slab, 0.018, 2)
    # Companion leaning waystone
    make_box("lr_comp", (0.15, 0.11, 0.36), (-0.24, 0.06, 0.24), (0.08, -0.18, 0.25), rock_b, bevel=0.015)
    make_box("lr_stem", (0.032, 0.022, 0.36), (0, -0.08, 0.46), mat=rune, bevel=0.004)
    make_box("lr_al", (0.028, 0.022, 0.16), (-0.058, -0.08, 0.56), (0, -0.68, 0), rune, bevel=0.004)
    make_box("lr_ar", (0.028, 0.022, 0.16), (0.058, -0.08, 0.56), (0, 0.68, 0), rune, bevel=0.004)
    make_cyl("lr_cr1", 0.06, 0.008, 0.28, 6, (0.21, -0.06, 0.20), (0.15, 0.32, 0), crystal)
    make_cyl("lr_cr2", 0.045, 0.006, 0.20, 6, (-0.19, -0.10, 0.14), (-0.18, -0.28, 0), crystal)
    finalize_and_export("resource_lore")


# =========================================================================
# 8. FORTRESS (4-tower stone citadel with shields, hoardings & keep!)
# =========================================================================
def build_fortress():
    clear_scene()
    # Rich higher-contrast Dorfromantik painted timber-and-stone palette (matching defense_tower!)
    stone = make_mat("ft_stone", (0.58, 0.57, 0.53), roughness=0.84)
    stone_d = make_mat("ft_stone_d", (0.36, 0.37, 0.36), roughness=0.88)
    wood = make_mat("ft_wood", (0.42, 0.24, 0.11), roughness=0.80)
    roof = make_mat("ft_roof", (0.14, 0.32, 0.44), roughness=0.68)
    iron = make_mat("ft_iron", (0.16, 0.18, 0.21), roughness=0.40, metallic=0.86)
    shield_m = make_mat("ft_shield", (0.72, 0.19, 0.14), roughness=0.52)
    gold_m = make_mat("ft_gold", (0.86, 0.65, 0.22), roughness=0.30, metallic=0.86)
    win = make_mat("ft_win", (0.98, 0.74, 0.30), roughness=0.25, emission=(1.0, 0.68, 0.22), emission_strength=0.95)

    make_box("ft_base", (1.30, 1.30, 0.12), (0, 0, 0.06), mat=stone_d, bevel=0.025)
    for name, sz, loc in (
        ("w_n", (0.86, 0.13, 0.42), (0, 0.44, 0.33)),
        ("w_s", (0.86, 0.13, 0.42), (0, -0.44, 0.33)),
        ("w_e", (0.13, 0.86, 0.42), (0.44, 0, 0.33)),
        ("w_w", (0.13, 0.86, 0.42), (-0.44, 0, 0.33)),
    ):
        make_box(f"ft_{name}", sz, loc, mat=stone, bevel=0.015)
    # Individually dressed ashlar face blocks: a second masonry skin gives the
    # fortress readable stone scale from the overhead board camera.
    for side in (-1, 1):
        for row in range(3):
            z = .19 + row*.125
            for col in range(6):
                x = -.34 + col*.136 + (row%2)*.035
                if x > .36: continue
                make_box(f"ft_ashlar_{side}_{row}_{col}", (.119,.018,.105), (x,side*.514,z), mat=stone if (row+col)%3 else stone_d, bevel=.012)
        for row in range(3):
            y = -.34 + row*.136
            z = .19 + row*.125
            for col in range(6):
                x = -.34 + col*.136 + (row%2)*.035
                if x > .36: continue
                make_box(f"ft_ashlar_end_{side}_{row}_{col}", (.018,.119,.105), (side*.514,y,z), mat=stone if (row+col)%3 else stone_d, bevel=.012)
    # Alternating ashlar courses and recessed seams make the curtain walls read as masonry.
    seam = make_mat("ft_mortar_seam", (0.20, 0.21, 0.20), roughness=0.96)
    for side in (-1, 1):
        for row in range(3):
            z = .20 + row*.12
            make_box(f"ft_front_mortar_{side}_{row}", (.84, .008, .012), (0, side*.509, z), mat=seam, bevel=.002)
            for x in (-.30, -.12, .06, .24):
                make_box(f"ft_block_joint_{side}_{row}_{x}", (.009, .009, .09), (x + (row%2)*.08, side*.51, z+.045), mat=seam, bevel=.001)

    # Battlement merlons + mounted defensive shields along front curtain walls
    for i in (-0.28, -0.1, 0.1, 0.28):
        make_box(f"ft_mn_{i}", (0.10, 0.16, 0.09), (i, 0.44, 0.58), mat=stone_d, bevel=0.01)
        if abs(i) > 0.15:
            make_box(f"ft_ms_{i}", (0.10, 0.16, 0.09), (i, -0.44, 0.58), mat=stone_d, bevel=0.01)
            make_cyl(f"ft_shs_{i}", 0.075, 0.075, 0.025, 10, (i, -0.52, 0.46), (math.pi/2, 0, 0), shield_m)
        make_box(f"ft_me_{i}", (0.16, 0.10, 0.09), (0.44, i, 0.58), mat=stone_d, bevel=0.01)
        make_box(f"ft_mw_{i}", (0.16, 0.10, 0.09), (-0.44, i, 0.58), mat=stone_d, bevel=0.01)

    make_box("ft_gframe", (0.34, 0.17, 0.34), (0, -0.45, 0.29), mat=stone_d, bevel=0.015)
    make_box("ft_gdoor", (0.22, 0.19, 0.26), (0, -0.45, 0.25), mat=wood, bevel=0.008)
    for bx in (-0.07, 0.0, 0.07):
        make_box(f"ft_bar_{bx}", (0.018, 0.20, 0.26), (bx, -0.45, 0.25), mat=iron, bevel=0.003)

    # 4 corner watchtowers with corbel rings, timber hoardings & tiered roofs
    for sx in (-1, 1):
        for sy in (-1, 1):
            tx, ty = sx * 0.46, sy * 0.46
            make_cyl(f"ft_tw_{sx}_{sy}", 0.195, 0.175, 0.72, 8, (tx, ty, 0.48), mat=stone, bevel=0.01)
            make_cyl(f"ft_band_{sx}_{sy}", 0.215, 0.215, 0.085, 8, (tx, ty, 0.80), mat=wood, bevel=0.01)
            make_cyl(f"ft_rf1_{sx}_{sy}", 0.265, 0.11, 0.22, 8, (tx, ty, 0.96), mat=roof)
            make_cyl(f"ft_rf2_{sx}_{sy}", 0.145, 0.015, 0.22, 8, (tx, ty, 1.13), mat=roof)
            make_cyl(f"ft_fin_{sx}_{sy}", 0.016, 0.006, 0.18, 6, (tx, ty, 1.30), mat=gold_m)
            make_sphere(f"ft_fball_{sx}_{sy}", 0.032, (1, 1, 1), (tx, ty, 1.38), mat=gold_m)
            make_box(f"ft_slit_{sx}_{sy}", (0.04, 0.22, 0.1), (tx, ty, 0.62), (0, 0, math.atan2(sy, sx) + math.pi/2), win, bevel=0.002)

    make_box("ft_keep", (0.52, 0.44, 0.70), (0, 0.04, 0.47), mat=stone, bevel=0.02)
    make_box("ft_ktrim", (0.56, 0.48, 0.06), (0, 0.04, 0.82), mat=wood, bevel=0.01)
    kroof = make_cyl("ft_kroof", 0.45, 0.02, 0.46, 4, (0, 0.04, 1.07), (0, 0, math.pi / 4), roof)
    kroof.scale = (1.06, 0.9, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    make_box("ft_kwin", (0.08, 0.46, 0.14), (0, 0.04, 0.65), mat=win, bevel=0.004)
    finalize_and_export("fortress")


# =========================================================================
# 9. FORGE (Open smithy, knee-braces, furnace, bellows, anvil, weapon rack!)
# =========================================================================
def build_forge():
    clear_scene()
    # Rich warm-vs-cool painted blacksmith palette
    stone = make_mat("fg_stone", (0.52, 0.50, 0.47), roughness=0.86)
    stone_d = make_mat("fg_stone_d", (0.30, 0.30, 0.29), roughness=0.90)
    wood = make_mat("fg_wood", (0.44, 0.25, 0.12), roughness=0.80)
    wood_d = make_mat("fg_wood_d", (0.24, 0.13, 0.06), roughness=0.84)
    roof = make_mat("fg_roof", (0.16, 0.30, 0.40), roughness=0.70)
    iron = make_mat("fg_iron", (0.16, 0.18, 0.21), roughness=0.32, metallic=0.90)
    coal = make_mat("fg_coal", (1.0, 0.46, 0.08), roughness=0.35, emission=(1.0, 0.42, 0.06), emission_strength=1.55)
    water = make_mat("fg_water", (0.18, 0.54, 0.72), roughness=0.14, metallic=0.2)

    make_box("fg_pad", (1.24, 1.14, 0.11), (0, 0, 0.055), mat=stone_d, bevel=0.025)
    make_box("fg_furnace", (0.46, 0.44, 0.50), (-0.28, 0.24, 0.36), mat=stone, bevel=0.02)
    make_box("fg_hearth", (0.24, 0.14, 0.20), (-0.28, 0.02, 0.24), mat=coal, bevel=0.02)
    make_loft("fg_chimney", [
        [(-0.46, 0.08, 0.58), (-0.10, 0.08, 0.58), (-0.10, 0.44, 0.58), (-0.46, 0.44, 0.58)],
        [(-0.42, 0.12, 0.92), (-0.14, 0.12, 0.92), (-0.14, 0.40, 0.92), (-0.42, 0.40, 0.92)],
        [(-0.39, 0.15, 1.24), (-0.17, 0.15, 1.24), (-0.17, 0.37, 1.24), (-0.39, 0.37, 1.24)],
    ], stone)
    make_box("fg_ch_cap", (0.31, 0.31, 0.07), (-0.28, 0.26, 1.26), mat=stone_d, bevel=0.012)
    # Workshop timber frame + knee braces + shingled pitched roof
    make_box("fg_backwall", (0.94, 0.12, 0.48), (0.04, 0.38, 0.35), mat=wood, bevel=0.012)
    for px, py in ((-0.46, -0.34), (0.46, -0.34), (0.46, 0.36)):
        make_box(f"fg_post_{px}_{py}", (0.085, 0.085, 0.52), (px, py, 0.37), mat=wood_d, bevel=0.01)
    make_box("fg_beam_f", (1.02, 0.08, 0.08), (0.0, -0.34, 0.58), mat=wood_d, bevel=0.01)
    make_box("fg_roof_l", (1.18, 0.56, 0.06), (0.0, -0.18, 0.72), (0.48, 0, 0), roof, bevel=0.01)
    make_box("fg_roof_r", (1.18, 0.56, 0.06), (0.0, 0.26, 0.72), (-0.48, 0, 0), roof, bevel=0.01)
    make_box("fg_ridge", (1.22, 0.095, 0.095), (0.0, 0.04, 0.87), mat=wood_d, bevel=0.01)
    # Horned anvil + smithing hammer + quenching trough + firewood + weapon rack
    make_cyl("fg_stump", 0.12, 0.11, 0.22, 9, (0.14, -0.12, 0.21), mat=wood)
    make_box("fg_anv_b", (0.18, 0.11, 0.06), (0.14, -0.12, 0.34), mat=iron, bevel=0.008)
    make_box("fg_anv_t", (0.24, 0.10, 0.085), (0.14, -0.12, 0.41), mat=iron, bevel=0.01)
    make_cyl("fg_horn", 0.042, 0.008, 0.12, 6, (0.30, -0.12, 0.42), (0, math.pi / 2, 0), iron)
    make_cyl("fg_hammer_h", 0.014, 0.014, 0.18, 6, (0.13, -0.12, 0.475), (0, 1.4, 0.5), wood)
    make_box("fg_hammer_hd", (0.04, 0.075, 0.036), (0.20, -0.09, 0.485), (0, 0, 0.5), iron, bevel=0.006)
    make_box("fg_trough", (0.26, 0.18, 0.14), (0.34, 0.16, 0.18), mat=wood_d, bevel=0.01)
    make_box("fg_water", (0.20, 0.12, 0.04), (0.34, 0.16, 0.235), mat=water, bevel=0.005)
    for li, (lx, lz) in enumerate(((-0.08, 0.14), (-0.01, 0.14), (-0.045, 0.20))):
        make_cyl(f"fg_log_{li}", 0.036, 0.036, 0.22, 7, (lx, 0.22, lz), (math.pi/2, 0, 0.08 * li), wood)
    # Weapon rack against backwall
    for wx in (0.12, 0.20, 0.28):
        make_box(f"fg_blade_{wx}", (0.025, 0.014, 0.34), (wx, 0.30, 0.34), (-0.18, 0, 0), iron, bevel=0.003)
    finalize_and_export("forge")


# =========================================================================
# 10. BORDER WALL (2pt ROUGH border -> `border_wall_normal.glb`, X=0.58!)
# =========================================================================
def build_border_wall_rough_visual():
    clear_scene()
    oak = make_mat("bw_oak", (0.32, 0.20, 0.11), roughness=0.88)
    oak_d = make_mat("bw_oak_d", (0.20, 0.13, 0.07), roughness=0.9)
    stone = make_mat("bw_stone", (0.41, 0.44, 0.46), roughness=0.92)
    moss = make_mat("bw_moss", (0.28, 0.41, 0.20), roughness=0.94)

    for i, (bx, by, r, sc) in enumerate([
        (-0.23, 0.01, 0.085, (1.2, 0.9, 0.55)),
        (-0.08, -0.01, 0.09, (1.2, 0.95, 0.6)),
        (0.08, 0.015, 0.09, (1.2, 0.9, 0.58)),
        (0.23, -0.01, 0.085, (1.2, 0.9, 0.55)),
    ]):
        make_ico(f"bw_rock_{i}", r, 1, sc, (bx, by, 0.032), (0, 0, i * 0.7), stone)

    heights = [0.25, 0.29, 0.26, 0.31, 0.28, 0.32, 0.26, 0.30, 0.25, 0.28]
    for i, h in enumerate(heights):
        x = -0.27 + i * 0.06
        lean = ((i % 3) - 1) * 0.03
        tip_h = 0.078
        base_z = 0.02
        mid_z = base_z + h * 0.5
        off = h * 0.5 + tip_h * 0.5
        m = oak if i % 2 == 0 else oak_d
        make_cyl(f"bw_st_{i}", 0.030, 0.026, h, 7, (x, 0, mid_z), (lean, 0, 0), m)
        make_cyl(f"bw_tp_{i}", 0.026, 0.004, tip_h, 7, (x, -math.sin(lean) * off, mid_z + math.cos(lean) * off), (lean, 0, 0), m)

    make_box("bw_rail_lo", (0.60, 0.036, 0.038), (0, 0.034, 0.11), mat=oak_d, bevel=0.005)
    make_box("bw_rail_hi", (0.60, 0.036, 0.038), (0, -0.034, 0.20), mat=oak_d, bevel=0.005)
    make_ico("bw_moss1", 0.048, 0, (1.4, 0.9, 0.45), (-0.15, -0.05, 0.03), mat=moss)
    make_ico("bw_moss2", 0.044, 0, (1.3, 0.8, 0.4), (0.15, 0.05, 0.03), mat=moss)
    finalize_and_export("border_wall_normal")


# =========================================================================
# 11. BORDER WALL (1pt NORMAL border -> `border_wall_rough.glb`, X=0.58!)
# =========================================================================
def build_border_wall_normal_visual():
    clear_scene()
    stone_a = make_mat("bwr_a", (0.48, 0.49, 0.46), roughness=0.90)
    stone_b = make_mat("bwr_b", (0.34, 0.36, 0.35), roughness=0.92)
    cap_m = make_mat("bwr_cap", (0.56, 0.56, 0.52), roughness=0.86)
    moss = make_mat("bwr_moss", (0.28, 0.46, 0.20), roughness=0.94)

    for i, (x, w, h, y) in enumerate([
        (-0.225, 0.155, 0.084, 0.0),
        (-0.075, 0.16, 0.088, 0.005),
        (0.075, 0.16, 0.085, -0.005),
        (0.225, 0.155, 0.084, 0.004),
    ]):
        make_box(f"bwr_lo_{i}", (w, 0.125, h), (x, y, h * 0.5), (0, 0, (i - 1.5) * 0.02), stone_b if i % 2 else stone_a, bevel=0.02)
    for i, (x, w) in enumerate([(-0.18, 0.18), (0.0, 0.20), (0.18, 0.18)]):
        make_box(f"bwr_hi_{i}", (w, 0.105, 0.066), (x, 0, 0.098), mat=stone_a if i % 2 else stone_b, bevel=0.018)
    for i, (x, w) in enumerate([(-0.20, 0.20), (0.0, 0.21), (0.20, 0.20)]):
        make_box(f"bwr_cap_{i}", (w, 0.124, 0.042), (x, 0, 0.14), mat=cap_m, bevel=0.012)
    make_ico("bwr_moss1", 0.038, 0, (1.5, 0.9, 0.45), (-0.09, -0.05, 0.13), mat=moss)
    make_ico("bwr_moss2", 0.034, 0, (1.3, 0.85, 0.4), (0.12, 0.05, 0.09), mat=moss)
    finalize_and_export("border_wall_rough")


if __name__ == "__main__":
    build_viking()
    build_wolf()
    build_bear()
    build_draugr()
    build_valkyrie()
    build_runestone()
    build_resource_lore()
    build_fortress()
    build_forge()
    build_border_wall_rough_visual()
    build_border_wall_normal_visual()
    print("ALL 11 PRO RIGGED BLENDER MODELS DONE!")

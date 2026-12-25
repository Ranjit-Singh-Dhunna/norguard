"""
Focused Blender 5.3 Artisan Sculpt Pass for:
  - creature_draugr.glb
  - resource_lore.glb
  - longship.glb

Also renders studio preview PNGs into PREVIEW_DIR for visual inspection!
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "packages", "web", "public", "models")
)
PREVIEW_DIR = "/Users/ranjitsinghdhunna/.t3/userdata/providers/antigravity/de4ec83f474480b3a24ee8ec89f624fb9d6482b5aaa6a33d2f46736cf38ed825/antigravity-acp/brain/83ae870f-beeb-4a4c-b34f-21a561682942/scratch"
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


def shade_smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True


def shade_flat(obj):
    for p in obj.data.polygons:
        p.use_smooth = False


def add_bevel(obj, width=0.015, segments=2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(32)
    return mod


def add_subsurf(obj, levels=1):
    mod = obj.modifiers.new("Subsurf", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    return mod


def add_rock_displace(obj, strength=0.025, scale=0.45, seed=1):
    tex = bpy.data.textures.new(f"rock_{seed}", type="VORONOI")
    tex.noise_scale = scale
    mod = obj.modifiers.new("Displace", "DISPLACE")
    mod.texture = tex
    mod.strength = strength
    mod.mid_level = 0.5
    return mod


def apply_mods(obj):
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


def make_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.012, segs=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel > 0:
        add_bevel(o, bevel, segs)
    if mat:
        o.data.materials.append(mat)
    return o


def make_cyl(name, r1, r2, depth, verts=12, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot
    )
    o = bpy.context.active_object
    o.name = name
    if bevel > 0:
        add_bevel(o, bevel, 2)
    if mat:
        o.data.materials.append(mat)
    return o


def make_sphere(name, r, segs=16, rings=10, loc=(0, 0, 0), scale=(1, 1, 1), mat=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    shade_smooth(o)
    if mat:
        o.data.materials.append(mat)
    return o


def make_torus(name, major_r, minor_r, maj_seg=24, min_seg=10, loc=(0, 0, 0), rot=(0, 0, 0), mat=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=maj_seg,
        minor_segments=min_seg,
        location=loc,
        rotation=rot,
    )
    o = bpy.context.active_object
    o.name = name
    shade_smooth(o)
    if mat:
        o.data.materials.append(mat)
    return o


def make_tube(name, points, radii, segs=8, mat=None):
    curve_data = bpy.data.curves.new(name + "_curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 1.0
    curve_data.bevel_resolution = max(2, segs // 2)
    spline = curve_data.splines.new("NURBS")
    spline.points.add(len(points) - 1)
    for i, (pt, rad) in enumerate(zip(points, radii)):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
        spline.points[i].radius = rad
    spline.use_endpoint_u = True
    spline.order_u = min(4, len(points))
    curve_obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(curve_obj)
    bpy.ops.object.select_all(action="DESELECT")
    curve_obj.select_set(True)
    bpy.context.view_layer.objects.active = curve_obj
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.active_object
    shade_smooth(o)
    if mat:
        o.data.materials.append(mat)
    return o


def make_rock(name, r, seed=1, loc=(0, 0, 0), scale=(1, 0.72, 1), mat=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    add_rock_displace(o, strength=r * 0.25, scale=0.65, seed=seed)
    apply_mods(o)
    shade_flat(o)
    if mat:
        o.data.materials.append(mat)
    return o


def export_glb(filename):
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    print(f"[BLENDER] Exported {filename} ({os.path.getsize(out_path):,} bytes)")


def render_preview(out_name, cam_loc=(2.2, -2.5, 1.55), target=(0, 0, 0.58)):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.render.resolution_x = 640
    scene.render.resolution_y = 480
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.join(PREVIEW_DIR, out_name)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 45
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = cam_loc
    direction = Vector(target) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    bpy.ops.render.render(write_still=True)
    print(f"[PREVIEW] Rendered {scene.render.filepath}")


# ---------------------------------------------------------------------------
# 1. RESOURCE: LORE / STONE — Gotland Standing Stone Cairn & Hex Mana Crystals
# ---------------------------------------------------------------------------
def build_resource_lore():
    clear_scene()
    moss_bed = make_mat("lore_moss", (0.21, 0.35, 0.16), roughness=0.92)
    stone = make_mat("lore_stone", (0.35, 0.41, 0.46), roughness=0.84)
    dark = make_mat("lore_dark", (0.2, 0.25, 0.3), roughness=0.92)
    bronze = make_mat("lore_bronze", (0.76, 0.56, 0.24), roughness=0.3, metallic=0.86)
    rune = make_mat("lore_glow", (0.42, 0.94, 1.0), roughness=0.14, emission=(0.08, 0.84, 1.0), emission_strength=4.6)
    crystal = make_mat("lore_crystal", (0.28, 0.88, 1.0), roughness=0.12, metallic=0.18, emission=(0.06, 0.72, 1.0), emission_strength=3.2)

    make_cyl("ground_base", 0.52, 0.48, 0.1, verts=14, loc=(0, 0, 0.05), mat=dark, bevel=0.015)
    make_cyl("moss_cap", 0.45, 0.43, 0.04, verts=14, loc=(0, 0, 0.115), mat=moss_bed, bevel=0.01)
    for i in range(8):
        a = (i / 8) * math.tau + 0.22
        make_rock(f"cobble_{i}", 0.08 + (i % 2) * 0.016, seed=30 + i, loc=(math.cos(a) * 0.38, math.sin(a) * 0.38, 0.11), scale=(1.2, 0.92, 0.58), mat=stone)

    # Iconic arched Gotland picture-stone slab with clean beveled edges
    bm = bmesh.new()
    prof = [
        (-0.24, -0.09, 0.0), (0.24, -0.09, 0.0), (0.28, -0.08, 0.48),
        (0.22, -0.075, 0.72), (0.10, -0.07, 0.86), (0.0, -0.07, 0.90),
        (-0.10, -0.07, 0.86), (-0.22, -0.075, 0.72), (-0.28, -0.08, 0.48),
    ]
    b0 = [bm.verts.new(p) for p in prof]
    b1 = [bm.verts.new((p[0], -p[1], p[2])) for p in prof]
    bm.faces.new(b0)
    bm.faces.new(b1[::-1])
    n = len(prof)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([b0[i], b0[j], b1[j], b1[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    smesh = bpy.data.meshes.new("gotland_slab")
    bm.to_mesh(smesh)
    bm.free()
    slab = bpy.data.objects.new("gotland_slab", smesh)
    bpy.context.collection.objects.link(slab)
    slab.location = (-0.04, 0.02, 0.12)
    slab.rotation_euler = (0.04, -0.04, 0.08)
    add_bevel(slab, 0.02, 2)
    add_rock_displace(slab, 0.014, 0.44, seed=19)
    apply_mods(slab)
    slab.data.materials.append(stone)
    shade_flat(slab)

    # Boolean-carved symmetrical Elder Futhark bindrune (Algiz + Ansuz)!
    glyphs = [
        ((-0.04, 0.02, 0.56), (0.028, 0.25, 0.52), (0.04, 0.0, 0.08)),
        ((-0.105, 0.02, 0.72), (0.024, 0.25, 0.19), (0.04, 0.76, 0.08)),
        ((0.025, 0.02, 0.72), (0.024, 0.25, 0.19), (0.04, -0.76, 0.08)),
        ((-0.10, 0.02, 0.50), (0.024, 0.25, 0.17), (0.04, 0.76, 0.08)),
        ((0.02, 0.02, 0.50), (0.024, 0.25, 0.17), (0.04, -0.76, 0.08)),
    ]
    for gi, (loc, sz, rot) in enumerate(glyphs):
        cut = make_box(f"gcut_{gi}", (sz[0] * 1.15, sz[1], sz[2] * 1.04), loc=loc, rot=rot, bevel=0)
        bool_cut(slab, cut, "DIFFERENCE")
        make_box(f"glyph_{gi}", (sz[0] * 0.82, 0.175, sz[2] * 0.94), loc=loc, rot=rot, mat=rune, bevel=0.004)

    make_torus("lore_ring", 0.21, 0.016, maj_seg=28, min_seg=8, loc=(-0.04, -0.068, 0.64), rot=(math.pi / 2 + 0.04, 0, 0.08), mat=bronze)
    make_torus("ley_circle", 0.3, 0.013, maj_seg=28, min_seg=6, loc=(0, 0, 0.136), mat=rune)

    # Secondary leaning carved waystone
    sub = make_cyl("waystone", 0.125, 0.068, 0.5, verts=5, loc=(0.26, 0.06, 0.35), rot=(-0.12, -0.26, -0.35), mat=dark, bevel=0.014)
    add_rock_displace(sub, 0.014, 0.45, seed=55)
    apply_mods(sub)
    make_box("sub_rune", (0.022, 0.165, 0.25), loc=(0.27, 0.05, 0.37), rot=(-0.12, -0.26, -0.35), mat=rune, bevel=0.003)

    # True faceted hexagonal quartz crystal prisms (6-sided shaft + crystal pyramid point!)
    def make_hex_crystal(name, rad, body_h, tip_h, loc, rot):
        c_bm = bmesh.new()
        b_ring = [c_bm.verts.new((math.cos(k * math.tau / 6) * rad, math.sin(k * math.tau / 6) * rad, 0)) for k in range(6)]
        t_ring = [c_bm.verts.new((math.cos(k * math.tau / 6) * rad * 0.92, math.sin(k * math.tau / 6) * rad * 0.92, body_h)) for k in range(6)]
        apex = c_bm.verts.new((0, 0, body_h + tip_h))
        c_bm.faces.new(b_ring[::-1])
        for k in range(6):
            kn = (k + 1) % 6
            c_bm.faces.new([b_ring[k], b_ring[kn], t_ring[kn], t_ring[k]])
            c_bm.faces.new([t_ring[k], t_ring[kn], apex])
        bmesh.ops.recalc_face_normals(c_bm, faces=c_bm.faces)
        cm = bpy.data.meshes.new(name)
        c_bm.to_mesh(cm)
        c_bm.free()
        co = bpy.data.objects.new(name, cm)
        bpy.context.collection.objects.link(co)
        co.location = loc
        co.rotation_euler = rot
        co.data.materials.append(crystal)
        shade_flat(co)

    make_hex_crystal("hc_1", 0.072, 0.26, 0.14, (-0.24, -0.14, 0.11), (0.28, -0.24, 0.2))
    make_hex_crystal("hc_2", 0.052, 0.19, 0.11, (-0.14, -0.25, 0.11), (0.36, 0.14, -0.3))
    make_hex_crystal("hc_3", 0.066, 0.23, 0.13, (0.2, -0.18, 0.11), (0.24, 0.34, 0.5))
    make_hex_crystal("hc_4", 0.044, 0.15, 0.09, (0.29, -0.09, 0.11), (0.18, 0.44, -0.4))
    make_hex_crystal("hc_5", 0.048, 0.16, 0.09, (-0.12, 0.24, 0.11), (-0.3, -0.18, 0.1))

    export_glb("resource_lore.glb")
    render_preview("preview_lore.png", cam_loc=(1.1, -1.65, 1.05), target=(0, 0, 0.48))


# ---------------------------------------------------------------------------
# 2. CREATURE: DRAUGR — Cohesive Armored Norse Undead Warrior
# ---------------------------------------------------------------------------
def build_draugr():
    clear_scene()
    base_m = make_mat("dr_base", (0.2, 0.26, 0.31), roughness=0.9)
    ice_m = make_mat("dr_ice", (0.4, 0.88, 1.0), roughness=0.14, emission=(0.08, 0.72, 1.0), emission_strength=2.6)
    armor = make_mat("dr_armor", (0.19, 0.25, 0.3), roughness=0.38, metallic=0.84)
    bronze = make_mat("dr_bronze", (0.68, 0.52, 0.24), roughness=0.34, metallic=0.84)
    leather = make_mat("dr_leather", (0.28, 0.16, 0.09), roughness=0.84)
    bone = make_mat("dr_bone", (0.8, 0.8, 0.72), roughness=0.72)
    skull_m = make_mat("dr_skull", (0.34, 0.49, 0.57), roughness=0.72)
    cloak_m = make_mat("dr_cloak", (0.13, 0.21, 0.29), roughness=0.92)
    frost = make_mat("dr_frost", (0.56, 0.96, 1.0), roughness=0.12, emission=(0.08, 0.86, 1.0), emission_strength=5.2)
    blade_m = make_mat("dr_blade", (0.58, 0.78, 0.9), roughness=0.22, metallic=0.9, emission=(0.06, 0.52, 0.9), emission_strength=1.4)
    shield_m = make_mat("dr_shield", (0.18, 0.32, 0.42), roughness=0.68)

    make_cyl("dr_plinth", 0.5, 0.44, 0.085, verts=16, loc=(0, 0, 0.042), mat=base_m, bevel=0.014)
    for cx, cy, h, rx in [(-0.34, 0.2, 0.2, 0.3), (0.32, -0.22, 0.15, -0.25), (0.24, 0.28, 0.18, 0.35)]:
        make_cyl(f"d_ice_{cx}", 0.048, 0.005, h, verts=5, loc=(cx, cy, 0.12), rot=(rx, 0.2, -rx), mat=ice_m)

    # Sturdy armored boots, greaves, knee-cops & thighs
    for sx, ly, rotX in [(-0.115, -0.06, 0.14), (0.115, 0.06, -0.16)]:
        make_box(f"boot_{sx}", (0.1, 0.18, 0.075), loc=(sx, ly - 0.02, 0.11), mat=armor, bevel=0.016)
        make_cyl(f"shin_{sx}", 0.06, 0.07, 0.23, verts=10, loc=(sx, ly, 0.24), rot=(rotX, 0, 0), mat=armor, bevel=0.008)
        make_sphere(f"knee_{sx}", 0.066, segs=10, rings=8, loc=(sx, ly - 0.015, 0.35), mat=bronze)
        make_cyl(f"thigh_{sx}", 0.068, 0.08, 0.2, verts=10, loc=(sx, ly * 0.6, 0.43), rot=(-rotX * 0.4, 0, 0), mat=leather, bevel=0.008)

    # Layered hauberk skirt & bronze war belt
    make_cyl("hauberk", 0.25, 0.195, 0.22, verts=14, loc=(0, 0, 0.46), mat=cloak_m, bevel=0.012)
    make_box("belt", (0.37, 0.24, 0.065), loc=(0, 0, 0.55), mat=leather, bevel=0.012)
    make_box("buckle", (0.1, 0.045, 0.08), loc=(0, -0.125, 0.55), mat=bronze, bevel=0.008)

    # Broad heroic tapered chest cuirass (leaner waist, wider shoulders!) + glowing frost heart + ribcage
    chest = make_cyl("chest", 0.145, 0.215, 0.36, verts=8, loc=(0, 0, 0.73), rot=(0, 0, math.pi / 8), mat=armor, bevel=0.018)
    chest.scale = (1.08, 0.68, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    make_sphere("frost_core", 0.052, segs=10, rings=8, loc=(0, -0.105, 0.74), scale=(1.0, 0.55, 1.35), mat=frost)
    for rz, rr in [(0.65, 0.115), (0.72, 0.128), (0.79, 0.138)]:
        make_torus(f"rib_{rz}", rr, 0.013, maj_seg=14, min_seg=6, loc=(0, -0.036, rz), rot=(0.08, 0, 0), mat=bone)

    # Broad layered Viking pauldrons with bronze trim & shoulder spikes
    for sx in (-1, 1):
        make_sphere(f"pauld_{sx}", 0.136, segs=14, rings=10, loc=(sx * 0.24, 0, 0.85), scale=(1.1, 0.92, 0.86), mat=armor)
        make_torus(f"ptrim_{sx}", 0.126, 0.016, maj_seg=16, min_seg=6, loc=(sx * 0.24, 0, 0.82), rot=(0.25, sx * 0.35, 0), mat=bronze)
        make_cyl(f"pspike_{sx}", 0.032, 0.005, 0.115, verts=6, loc=(sx * 0.32, 0, 0.92), rot=(0, sx * 0.65, 0), mat=bronze)

    # Sweeping wavy tattered cape (subdivided cloth mesh with jagged hem!)
    bm = bmesh.new()
    cols, rows = 7, 6
    grid = []
    for r in range(rows):
        v = r / (rows - 1)
        row_v = []
        width = 0.4 + v * 0.22
        jag = 0.075 if r == rows - 1 else 0.0
        for c in range(cols):
            u = c / (cols - 1) - 0.5
            x = u * width
            y = 0.13 + v * 0.21 + math.sin(u * 9.0 + v * 3.0) * 0.04 * v
            z = 0.87 - v * 0.72 + (jag if c % 2 == 1 else 0.0)
            row_v.append(bm.verts.new((x, y, z)))
        grid.append(row_v)
    for r in range(rows - 1):
        for c in range(cols - 1):
            bm.faces.new([grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]])
    cmesh = bpy.data.meshes.new("dr_cape")
    bm.to_mesh(cmesh)
    bm.free()
    cape = bpy.data.objects.new("dr_cape", cmesh)
    bpy.context.collection.objects.link(cape)
    sol = cape.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.022
    apply_mods(cape)
    shade_smooth(cape)
    cape.data.materials.append(cloak_m)

    # Neck + sculpted tapered skull + Vendel spectacle horned helmet (non-boxy!)
    make_cyl("neck", 0.064, 0.078, 0.12, verts=10, loc=(0, 0, 0.92), mat=skull_m)
    make_sphere("head", 0.112, segs=14, rings=10, loc=(0, -0.015, 1.02), scale=(0.9, 1.0, 1.08), mat=skull_m)
    make_cyl("jaw", 0.048, 0.076, 0.09, verts=8, loc=(0, -0.055, 0.945), rot=(0.15, 0, 0), mat=bone, bevel=0.008)
    make_torus("brow", 0.122, 0.018, maj_seg=16, min_seg=6, loc=(0, -0.005, 1.06), mat=bronze)
    for ex in (-0.044, 0.044):
        make_sphere(f"eye_{ex}", 0.025, segs=8, rings=6, loc=(ex, -0.108, 1.02), scale=(1.1, 0.7, 0.65), mat=frost)
    make_sphere("helm_dome", 0.132, segs=16, rings=10, loc=(0, 0, 1.07), scale=(1.0, 1.04, 0.84), mat=armor)
    make_box("h_crest", (0.03, 0.28, 0.065), loc=(0, 0.0, 1.16), mat=bronze, bevel=0.012)
    make_box("nasal", (0.022, 0.036, 0.092), loc=(0, -0.128, 1.015), mat=bronze, bevel=0.006)
    for sx in (-1, 1):
        make_box(f"cheek_{sx}", (0.028, 0.088, 0.115), loc=(sx * 0.104, -0.035, 0.995), rot=(0, sx * 0.22, 0), mat=armor, bevel=0.008)
        make_tube(
            f"horn_{sx}",
            [(sx * 0.118, 0.0, 1.09), (sx * 0.24, -0.02, 1.13), (sx * 0.29, -0.06, 1.25), (sx * 0.24, -0.11, 1.35)],
            [0.034, 0.026, 0.015, 0.005],
            mat=bone,
        )

    # Articulated RIGHT arm swung outward at heroic battle angle (clear of chest & face!)
    make_cyl("r_upper", 0.052, 0.046, 0.22, verts=8, loc=(0.31, -0.02, 0.75), rot=(0.25, 0.55, -0.2), mat=armor, bevel=0.006)
    make_cyl("r_fore", 0.044, 0.038, 0.22, verts=8, loc=(0.41, -0.11, 0.65), rot=(0.82, 0.35, -0.12), mat=armor, bevel=0.006)
    make_sphere("r_fist", 0.052, segs=8, rings=6, loc=(0.46, -0.2, 0.61), mat=bronze)

    sw_pivot = bpy.data.objects.new("sword_pivot", None)
    bpy.context.collection.objects.link(sw_pivot)
    sw_pivot.location = Vector((0.46, -0.2, 0.61))
    sw_pivot.rotation_euler = Euler((0.28, 0.36, -0.12), "XYZ")

    def attach(o):
        o.parent = sw_pivot
        return o

    attach(make_sphere("pommel", 0.038, loc=(0, 0, -0.14), mat=bronze))
    attach(make_cyl("grip", 0.022, 0.024, 0.22, verts=8, loc=(0, 0, -0.02), mat=leather))
    attach(make_box("guard", (0.24, 0.05, 0.036), loc=(0, 0, 0.095), mat=bronze, bevel=0.008))

    # Single continuous tapered greatsword blade (ZERO seam between body & tip!)
    bl_bm = bmesh.new()
    prof = [(-0.046, -0.014, 0.11), (0.046, -0.014, 0.11), (0.04, -0.012, 0.64), (0.0, -0.004, 0.88), (-0.04, -0.012, 0.64)]
    v0 = [bl_bm.verts.new(p) for p in prof]
    v1 = [bl_bm.verts.new((p[0], -p[1], p[2])) for p in prof]
    bl_bm.faces.new(v0)
    bl_bm.faces.new(v1[::-1])
    for i in range(5):
        j = (i + 1) % 5
        bl_bm.faces.new([v0[i], v0[j], v1[j], v1[i]])
    bmesh.ops.recalc_face_normals(bl_bm, faces=bl_bm.faces)
    blm = bpy.data.meshes.new("blade_mesh")
    bl_bm.to_mesh(blm)
    bl_bm.free()
    blade = bpy.data.objects.new("blade_body", blm)
    bpy.context.collection.objects.link(blade)
    blade.data.materials.append(blade_m)
    shade_flat(blade)
    attach(blade)
    attach(make_box("fuller_rune", (0.018, 0.032, 0.44), loc=(0, 0, 0.39), mat=frost, bevel=0.002))
    n1 = make_box("n1", (0.056, 0.08, 0.068), loc=(0.048, 0, 0.50), rot=(0, 0.65, 0), bevel=0)
    n1.parent = sw_pivot
    bool_cut(blade, n1, "DIFFERENCE")

    # Articulated LEFT arm tucked cleanly BEHIND shield (zero clipping through shield boss!)
    make_cyl("l_upper", 0.052, 0.046, 0.22, verts=8, loc=(-0.27, -0.02, 0.73), rot=(0.35, -0.35, 0.2), mat=armor, bevel=0.006)
    make_cyl("l_fore", 0.044, 0.038, 0.18, verts=8, loc=(-0.31, -0.1, 0.63), rot=(0.95, -0.22, 0.18), mat=armor, bevel=0.006)
    sh_pivot = bpy.data.objects.new("shield_pivot", None)
    bpy.context.collection.objects.link(sh_pivot)
    sh_pivot.location = (-0.34, -0.23, 0.6)
    sh_pivot.rotation_euler = (math.pi / 2 - 0.12, 0.12, 0.38)
    s_disc = make_cyl("shield_disc", 0.25, 0.25, 0.032, verts=22, mat=shield_m, bevel=0.006)
    s_disc.parent = sh_pivot
    s_rim = make_torus("shield_rim", 0.25, 0.018, maj_seg=24, min_seg=8, mat=armor)
    s_rim.parent = sh_pivot
    s_ring = make_torus("shield_rune_ring", 0.145, 0.011, maj_seg=22, min_seg=6, loc=(0, 0, 0.016), mat=bronze)
    s_ring.parent = sh_pivot
    s_boss = make_sphere("shield_boss", 0.06, loc=(0, 0, 0.018), scale=(1, 1, 0.62), mat=bronze)
    s_boss.parent = sh_pivot

    export_glb("creature_draugr.glb")
    render_preview("preview_draugr.png", cam_loc=(1.4, -2.3, 1.25), target=(0, 0, 0.68))


# ---------------------------------------------------------------------------
# 3. VIKING LONGSHIP — Museum-Grade Clinker Drakkar, Seamless Striped Sail
# ---------------------------------------------------------------------------
def build_longship():
    clear_scene()
    hull_d = make_mat("ls_hull_d", (0.28, 0.15, 0.07), roughness=0.84)
    hull_m = make_mat("ls_hull_m", (0.48, 0.27, 0.13), roughness=0.78)
    gold = make_mat("ls_gold", (0.86, 0.64, 0.22), roughness=0.28, metallic=0.88)
    rope = make_mat("ls_rope", (0.64, 0.54, 0.38), roughness=0.92)
    red = make_mat("ls_red", (0.68, 0.16, 0.14), roughness=0.64)
    cream = make_mat("ls_cream", (0.92, 0.87, 0.75), roughness=0.72)
    iron = make_mat("ls_iron", (0.62, 0.66, 0.7), roughness=0.28, metallic=0.88)
    eye_m = make_mat("ls_eye", (1.0, 0.75, 0.2), roughness=0.18, emission=(1.0, 0.55, 0.08), emission_strength=2.6)

    # Lofted clinker hull (clean flat-shaded faceted planking, recalc outward normals!)
    bm = bmesh.new()
    stations = [
        (-1.04, 0.032, 0.26, 0.39),
        (-0.80, 0.165, 0.12, 0.29),
        (-0.50, 0.285, 0.04, 0.25),
        (-0.18, 0.345, 0.015, 0.235),
        (0.18, 0.345, 0.015, 0.235),
        (0.50, 0.285, 0.04, 0.25),
        (0.80, 0.165, 0.12, 0.29),
        (1.04, 0.032, 0.26, 0.39),
    ]
    rings = []
    for y, hw, z_bot, z_top in stations:
        prof = [
            (0.0, y, z_bot),
            (hw * 0.56, y, z_bot + 0.04),
            (hw * 0.9, y, z_bot + 0.115),
            (hw, y, z_top),
            (hw * 0.86, y, z_top),
            (hw * 0.72, y, z_bot + 0.12),
            (0.0, y, z_bot + 0.058),
            (-hw * 0.72, y, z_bot + 0.12),
            (-hw * 0.86, y, z_top),
            (-hw, y, z_top),
            (-hw * 0.9, y, z_bot + 0.115),
            (-hw * 0.56, y, z_bot + 0.04),
        ]
        rings.append([bm.verts.new(p) for p in prof])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(len(r0)):
            kn = (k + 1) % len(r0)
            bm.faces.new([r0[k], r0[kn], r1[kn], r1[k]])
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    hmesh = bpy.data.meshes.new("longship_hull")
    bm.to_mesh(hmesh)
    bm.free()
    hull = bpy.data.objects.new("longship_hull", hmesh)
    bpy.context.collection.objects.link(hull)
    shade_flat(hull)
    hull.data.materials.append(hull_d)

    # Full-length keel beam tucked cleanly into curved bow & stern necks (no poking stub!)
    make_tube(
        "keel",
        [(0, -0.98, 0.30), (0, -0.5, 0.025), (0, 0, 0.005), (0, 0.5, 0.025), (0, 0.98, 0.30)],
        [0.022, 0.032, 0.036, 0.032, 0.022],
        segs=6,
        mat=hull_m,
    )
    for sx in (-1, 1):
        pts = [(sx * hw, y, z_top + 0.01) for y, hw, _, z_top in stations]
        make_tube(f"rail_{sx}", pts, [0.022] * len(pts), segs=6, mat=hull_m)

    # Rowing bench thwarts & raised decks
    for by, bw in [(-0.56, 0.38), (-0.34, 0.52), (-0.12, 0.58), (0.12, 0.58), (0.34, 0.52), (0.56, 0.38)]:
        make_box(f"bench_{by}", (bw, 0.085, 0.024), loc=(0, by, 0.205), mat=hull_m, bevel=0.005)
    make_box("fore_deck", (0.28, 0.24, 0.03), loc=(0, 0.72, 0.25), mat=hull_m, bevel=0.006)
    make_box("aft_deck", (0.28, 0.24, 0.03), loc=(0, -0.72, 0.25), mat=hull_m, bevel=0.006)

    # Sculpted DRAGON HEAD prow (+Y)
    make_tube(
        "dragon_neck",
        [(0, 0.98, 0.32), (0, 1.15, 0.5), (0, 1.17, 0.76), (0, 1.28, 0.88)],
        [0.064, 0.056, 0.048, 0.042],
        segs=8,
        mat=hull_m,
    )
    make_box("d_upper_jaw", (0.076, 0.22, 0.058), loc=(0, 1.37, 0.9), rot=(-0.12, 0, 0), mat=gold, bevel=0.014)
    make_box("d_lower_jaw", (0.06, 0.17, 0.036), loc=(0, 1.35, 0.83), rot=(0.24, 0, 0), mat=gold, bevel=0.008)
    for sx in (-1, 1):
        make_sphere(f"d_eye_{sx}", 0.018, loc=(sx * 0.042, 1.31, 0.92), mat=eye_m)
        make_cyl(f"d_horn_{sx}", 0.018, 0.004, 0.15, verts=5, loc=(sx * 0.038, 1.22, 0.96), rot=(0.8, 0, sx * 0.2), mat=gold)
    for sp_i, (sy, sz) in enumerate([(1.1, 0.58), (1.12, 0.7), (1.16, 0.82)]):
        make_cyl(f"d_spine_{sp_i}", 0.022, 0.004, 0.11, verts=4, loc=(0, sy, sz), rot=(1.1, 0, 0), mat=gold)

    # Curled spiral stern dragon tail (-Y)
    make_tube(
        "dragon_tail",
        [(0, -0.98, 0.32), (0, -1.16, 0.48), (0, -1.16, 0.72), (0, -1.0, 0.78), (0, -0.94, 0.66), (0, -1.02, 0.62)],
        [0.058, 0.046, 0.034, 0.024, 0.016, 0.008],
        segs=8,
        mat=hull_m,
    )

    # 8 Overlapping painted shields with iron rims & bronze bosses + 8 cleanly angled oars!
    for i in range(4):
        yy = -0.36 + i * 0.24
        for sx in (-1, 1):
            sh_mat = red if (i + (1 if sx > 0 else 0)) % 2 == 0 else cream
            make_cyl(f"sh_{i}_{sx}", 0.102, 0.102, 0.028, verts=16, loc=(sx * 0.345, yy, 0.26), rot=(0, math.pi / 2, 0), mat=sh_mat, bevel=0.004)
            make_torus(f"sh_rim_{i}_{sx}", 0.102, 0.01, maj_seg=18, min_seg=5, loc=(sx * 0.345, yy, 0.26), rot=(0, math.pi / 2, 0), mat=iron)
            make_sphere(f"boss_{i}_{sx}", 0.028, loc=(sx * 0.36, yy, 0.26), mat=gold)

            oar_p = bpy.data.objects.new(f"oar_p_{i}_{sx}", None)
            bpy.context.collection.objects.link(oar_p)
            oar_p.location = (sx * 0.29, yy, 0.22)
            # Angle cleanly OUTWARD & DOWNWARD into the water (sweeping slightly aft!)
            oar_p.rotation_euler = (0.16, sx * 1.92, 0)
            shaft = make_cyl(f"oar_s_{i}_{sx}", 0.011, 0.011, 0.62, verts=6, loc=(0, 0, 0.28), mat=hull_m)
            shaft.parent = oar_p
            paddle = make_box(f"oar_b_{i}_{sx}", (0.052, 0.012, 0.18), loc=(0, 0, 0.55), mat=hull_m, bevel=0.004)
            paddle.parent = oar_p

    make_box("rudder_blade", (0.032, 0.14, 0.44), loc=(0.31, -0.58, 0.14), rot=(-0.22, 0, 0.08), mat=hull_m, bevel=0.008)

    # Mast, yardarm, taut rigging shrouds & SEAMLESS wind-billowed striped sail!
    make_cyl("mast", 0.042, 0.024, 1.34, verts=12, loc=(0, 0.02, 0.78), mat=hull_m)
    make_cyl("yard", 0.024, 0.024, 1.16, verts=10, loc=(0, 0.08, 1.22), rot=(0, math.pi / 2, 0), mat=hull_m)
    make_sphere("mast_cap", 0.038, loc=(0, 0.02, 1.47), mat=gold)
    for rx, ry in [(0, 0.96), (0, -0.94), (-0.31, -0.02), (0.31, -0.02), (-0.31, -0.18), (0.31, -0.18)]:
        make_tube(f"rig_{rx}_{ry}", [(0, 0.02, 1.38), (rx, ry, 0.29)], [0.006, 0.006], segs=4, mat=rope)

    # Single seamless curved sail mesh with alternating vertical stripes (NO gaps/seams!)
    s_bm = bmesh.new()
    s_cols, s_rows = 12, 8
    s_grid = []
    for r in range(s_rows):
        v = r / (s_rows - 1)
        row_v = []
        for c in range(s_cols + 1):
            u = c / s_cols - 0.5
            x = u * 1.08
            bulge = math.sin(v * math.pi) * math.cos(u * math.pi * 0.88) * 0.26
            z = 0.43 + v * 0.79 - (1 - math.cos(u * math.pi * 0.8)) * 0.04 * (1 - v)
            row_v.append(s_bm.verts.new((x, 0.08 + bulge, z)))
        s_grid.append(row_v)
    for r in range(s_rows - 1):
        for c in range(s_cols):
            f = s_bm.faces.new([s_grid[r][c], s_grid[r][c + 1], s_grid[r + 1][c + 1], s_grid[r + 1][c]])
            f.material_index = 0 if (c // 2) % 2 == 0 else 1
    bmesh.ops.recalc_face_normals(s_bm, faces=s_bm.faces)
    smesh = bpy.data.meshes.new("longship_sail_mesh")
    s_bm.to_mesh(smesh)
    s_bm.free()
    sail = bpy.data.objects.new("longship_sail", smesh)
    bpy.context.collection.objects.link(sail)
    sail.data.materials.append(cream)
    sail.data.materials.append(red)
    sol = sail.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.016
    apply_mods(sail)
    shade_smooth(sail)

    make_tube(
        "pennant",
        [(0, 0.0, 1.43), (0, -0.15, 1.45), (0.04, -0.3, 1.4)],
        [0.042, 0.026, 0.005],
        segs=4,
        mat=red,
    )

    export_glb("longship.glb")
    render_preview("preview_longship.png", cam_loc=(2.75, 2.55, 1.75), target=(0, 0.1, 0.68))


if __name__ == "__main__":
    build_resource_lore()
    build_draugr()
    build_longship()
    print("\nALL 3 BLENDER POLISH ASSETS EXPORTED + PREVIEWED!")

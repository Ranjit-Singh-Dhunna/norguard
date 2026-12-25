"""
Headless Blender (bpy) Artisan 3D Asset Builder for Norguard: Uncharted Lands
Generates true sculpted, beveled, Boolean-carved, Subsurf-smoothed .glb models:
  - runestone
  - fortress
  - forge
  - menhir
  - creature_draugr
  - creature_fallen_valkyrie
  - resource_lore
  - longship (used live on the fjord & in the asset gallery!)

Usage:
  blender --background --python scripts/blender-rework-assets.py
"""
import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, Euler

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "packages", "web", "public", "models")
)
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Helpers & PBR Principled BSDF Materials
# ---------------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.72, metallic=0.05, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return m


def link(obj, mat=None):
    if obj.name not in bpy.context.collection.objects:
        bpy.context.collection.objects.link(obj)
    if mat:
        if obj.data.materials:
            obj.data.materials[0] = mat
        else:
            obj.data.materials.append(mat)
    return obj


def shade_smooth(obj, angle_deg=38):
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


def add_rock_displace(obj, strength=0.035, scale=0.45, seed=1):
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
    curve_data.bevel_resolution = segs // 2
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
    add_rock_displace(o, strength=r * 0.28, scale=0.65, seed=seed)
    apply_mods(o)
    shade_flat(o)
    if mat:
        o.data.materials.append(mat)
    return o


def make_stone_plinth(radius=0.62, grass_col=(0.24, 0.38, 0.16), sides=8):
    stone_d = make_mat("plinth_stone", (0.22, 0.26, 0.29), roughness=0.92)
    moss = make_mat("plinth_moss", grass_col, roughness=0.9)
    trim = make_mat("plinth_trim", (0.36, 0.4, 0.42), roughness=0.86)
    base = make_cyl("plinth_base", radius * 1.06, radius * 0.98, 0.14, verts=sides, loc=(0, 0, 0.07), mat=stone_d, bevel=0.015)
    top = make_cyl("plinth_grass", radius * 0.92, radius * 0.9, 0.055, verts=sides, loc=(0, 0, 0.155), mat=moss, bevel=0.01)
    for i in range(sides):
        a = (i / sides) * math.tau + math.pi / sides
        make_box(
            f"curb_{i}",
            (radius * 0.56, 0.08, 0.095),
            loc=(math.cos(a) * radius * 0.9, math.sin(a) * radius * 0.9, 0.12),
            rot=(0, 0, a + math.pi / 2),
            mat=trim,
            bevel=0.012,
        )
    return base, top


def make_brazier(loc, scale=1.0, glow_col=(1.0, 0.45, 0.06)):
    iron = make_mat("brazier_iron", (0.14, 0.16, 0.19), roughness=0.45, metallic=0.82)
    flame_m = make_mat("brazier_flame", (1.0, 0.72, 0.2), roughness=0.2, emission=glow_col, emission_strength=4.5)
    x, y, z = loc
    make_cyl("braz_ped", 0.045 * scale, 0.072 * scale, 0.085 * scale, verts=8, loc=(x, y, z + 0.042 * scale), mat=iron, bevel=0.006 * scale)
    make_sphere("braz_core", 0.045 * scale, segs=10, rings=8, loc=(x, y, z + 0.095 * scale), scale=(1, 1, 1.35), mat=flame_m)
    make_cyl("braz_tip", 0.025 * scale, 0.003 * scale, 0.075 * scale, verts=7, loc=(x, y, z + 0.145 * scale), mat=flame_m)


def export_glb(filename):
    # Rotate from Blender Z-up -> glTF Y-up happens automatically in export_yup=True!
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    size = os.path.getsize(out_path)
    print(f"[BLENDER] Exported {filename} ({size:,} bytes)")


# ---------------------------------------------------------------------------
# 1. RUNESTONE — Boolean-Carved Elder Futhark Granite Monolith
# ---------------------------------------------------------------------------
def build_runestone():
    clear_scene()
    make_stone_plinth(0.56, grass_col=(0.2, 0.34, 0.15), sides=8)
    granite = make_mat("granite", (0.28, 0.33, 0.37), roughness=0.86)
    dark_stone = make_mat("dark_stone", (0.19, 0.23, 0.27), roughness=0.92)
    bronze = make_mat("bronze", (0.68, 0.5, 0.22), roughness=0.34, metallic=0.82)
    rune_glow = make_mat("rune_glow", (0.45, 0.92, 1.0), roughness=0.18, emission=(0.12, 0.78, 1.0), emission_strength=4.2)
    moss = make_mat("moss", (0.24, 0.42, 0.18), roughness=0.94)

    # Stepped carved altar dais
    make_cyl("dais", 0.46, 0.41, 0.09, verts=8, loc=(0, 0, 0.21), mat=dark_stone, bevel=0.015)

    # Sculpted organic asymmetrical standing stone slab
    bm = bmesh.new()
    verts = [
        (-0.26, -0.09, 0.0), (0.25, -0.09, 0.0), (0.29, -0.08, 0.48),
        (0.16, -0.07, 0.86), (-0.02, -0.06, 1.04), (-0.21, -0.07, 0.82), (-0.29, -0.08, 0.38),
        (-0.26, 0.09, 0.0), (0.25, 0.09, 0.0), (0.29, 0.08, 0.48),
        (0.16, 0.07, 0.86), (-0.02, 0.06, 1.04), (-0.21, 0.07, 0.82), (-0.29, 0.08, 0.38),
    ]
    bvs = [bm.verts.new(v) for v in verts]
    bm.faces.new(bvs[:7])
    bm.faces.new(bvs[7:][::-1])
    for i in range(7):
        j = (i + 1) % 7
        bm.faces.new([bvs[i], bvs[j], bvs[7 + j], bvs[7 + i]])
    mesh = bpy.data.meshes.new("rune_slab_mesh")
    bm.to_mesh(mesh)
    bm.free()
    slab = bpy.data.objects.new("rune_slab", mesh)
    bpy.context.collection.objects.link(slab)
    slab.location = (0, 0, 0.24)
    slab.rotation_euler = (0.04, -0.03, 0.05)
    add_bevel(slab, 0.022, 2)
    add_subsurf(slab, 2)
    add_rock_displace(slab, 0.022, 0.35, seed=7)
    apply_mods(slab)
    slab.data.materials.append(granite)
    shade_flat(slab)

    # REAL Boolean-carved recessed rune channels filled with luminous cyan inlays!
    rune_segs = [
        ((0, 0, 0.72), (0.028, 0.24, 0.56), (0, 0, 0)),
        ((0.065, 0, 0.90), (0.022, 0.24, 0.19), (0, 0.72, 0)),
        ((-0.07, 0, 0.75), (0.022, 0.24, 0.20), (0, -0.68, 0)),
        ((0.065, 0, 0.64), (0.022, 0.24, 0.18), (0, 0.74, 0)),
        ((-0.058, 0, 0.51), (0.022, 0.24, 0.16), (0, -0.64, 0)),
    ]
    for idx, (loc, sz, rot) in enumerate(rune_segs):
        cutter = make_box(f"cut_{idx}", (sz[0] * 1.15, sz[1], sz[2] * 1.05), loc=loc, rot=rot, bevel=0)
        bool_cut(slab, cutter, "DIFFERENCE")
        make_box(f"rune_{idx}", (sz[0] * 0.85, 0.175, sz[2] * 0.96), loc=loc, rot=rot, mat=rune_glow, bevel=0.004)

    # Sculpted bronze knotwork ring framing the runes
    make_torus("rune_frame", 0.24, 0.015, maj_seg=28, min_seg=8, loc=(0, -0.078, 0.73), rot=(math.pi / 2, 0, 0.05), mat=bronze)
    # Flanking mossy stones & glowing crystal clusters
    for i, (cx, cy, s) in enumerate([(-0.32, 0.14, 1.0), (0.31, -0.1, 0.9), (0.24, 0.24, 0.72)]):
        make_rock(f"flank_{i}", 0.11 * s, seed=20 + i, loc=(cx, cy, 0.24), scale=(1.1, 0.9, 1.3), mat=dark_stone)
    for i, (cx, cy, h, rx) in enumerate([(-0.24, -0.18, 0.22, 0.25), (0.26, -0.19, 0.19, -0.3), (0.18, 0.2, 0.16, 0.35)]):
        make_cyl(f"shard_{i}", 0.048, 0.005, h, verts=5, loc=(cx, cy, 0.29), rot=(rx, 0.15, rx * 0.6), mat=rune_glow)
    make_rock("moss_cap", 0.14, seed=44, loc=(-0.18, 0.04, 1.06), scale=(1.2, 0.6, 0.36), mat=moss)
    make_brazier((-0.34, -0.28, 0.24), 0.72, glow_col=(0.2, 0.85, 1.0))
    make_brazier((0.34, -0.28, 0.24), 0.72, glow_col=(0.2, 0.85, 1.0))
    export_glb("runestone.glb")


# ---------------------------------------------------------------------------
# 2. FORTRESS — True Boolean-Carved Stone Citadel, 4 Drum Turrets & Keep
# ---------------------------------------------------------------------------
def build_fortress():
    clear_scene()
    make_stone_plinth(0.76, grass_col=(0.22, 0.36, 0.16), sides=8)
    stone = make_mat("fort_stone", (0.34, 0.38, 0.42), roughness=0.88)
    dark = make_mat("fort_dark", (0.22, 0.26, 0.3), roughness=0.92)
    slate = make_mat("fort_slate", (0.13, 0.23, 0.32), roughness=0.72, metallic=0.1)
    oak = make_mat("fort_oak", (0.29, 0.17, 0.09), roughness=0.84)
    iron = make_mat("fort_iron", (0.16, 0.18, 0.21), roughness=0.38, metallic=0.86)
    gold = make_mat("fort_gold", (0.78, 0.58, 0.22), roughness=0.28, metallic=0.86)
    crimson = make_mat("fort_crimson", (0.58, 0.14, 0.14), roughness=0.72)
    window_g = make_mat("fort_win", (1.0, 0.8, 0.42), roughness=0.2, emission=(1.0, 0.55, 0.12), emission_strength=3.6)

    # Outer fortress curtain wall block with REAL Boolean courtyard hollow + gate arch!
    outer = make_box("curtain_wall", (0.94, 0.44, 0.94), loc=(0, 0, 0.39), mat=stone, bevel=0.02, segs=2)
    inner_cut = make_box("courtyard_cut", (0.72, 0.44, 0.72), loc=(0, 0, 0.49), bevel=0)
    bool_cut(outer, inner_cut, "DIFFERENCE")
    # Carved arched gate tunnel through south (-Y) curtain wall!
    gate_cut = make_box("gate_box", (0.24, 0.36, 0.24), loc=(0, -0.45, 0.28), bevel=0)
    bool_cut(outer, gate_cut, "DIFFERENCE")
    gate_arch = make_cyl("gate_arch_cut", 0.12, 0.12, 0.36, verts=16, loc=(0, -0.45, 0.40), rot=(math.pi / 2, 0, 0))
    bool_cut(outer, gate_arch, "DIFFERENCE")

    # Recessed heavy oak double gate + iron portcullis bars
    make_box("gate_door", (0.24, 0.04, 0.32), loc=(0, -0.37, 0.33), mat=oak, bevel=0.008)
    for bx in (-0.075, -0.025, 0.025, 0.075):
        make_cyl(f"port_{bx}", 0.009, 0.009, 0.32, verts=6, loc=(bx, -0.42, 0.34), mat=iron)
    for bz in (0.26, 0.35, 0.44):
        make_box(f"port_h_{bz}", (0.24, 0.018, 0.018), loc=(0, -0.42, bz), mat=iron, bevel=0)

    # Crenellated stone merlons along all 4 curtain walls
    for s in range(4):
        a = s * math.pi / 2
        for off in (-0.22, 0.0, 0.22):
            if s == 2 and off == 0.0:
                continue  # Keep clear above gate arch
            lx = off * math.cos(a) - (-0.43) * math.sin(a)
            ly = off * math.sin(a) + (-0.43) * math.cos(a)
            make_box(f"merlon_{s}_{off}", (0.11, 0.09, 0.11), loc=(lx, ly, 0.65), rot=(0, 0, a), mat=dark, bevel=0.01)

    # 4 corner battered drum turrets with corbelled machicolations & slate spires!
    for i, (tx, ty) in enumerate([(-0.46, -0.46), (0.46, -0.46), (-0.46, 0.46), (0.46, 0.46)]):
        make_cyl(f"turret_base_{i}", 0.2, 0.17, 0.56, verts=16, loc=(tx, ty, 0.45), mat=stone, bevel=0.012)
        make_cyl(f"turret_corbel_{i}", 0.17, 0.22, 0.09, verts=16, loc=(tx, ty, 0.76), mat=dark, bevel=0.008)
        make_cyl(f"turret_top_{i}", 0.22, 0.22, 0.08, verts=16, loc=(tx, ty, 0.84), mat=dark, bevel=0.008)
        make_cyl(f"turret_spire_{i}", 0.26, 0.015, 0.36, verts=16, loc=(tx, ty, 1.05), mat=slate, bevel=0.008)
        make_sphere(f"turret_fin_{i}", 0.032, loc=(tx, ty, 1.24), mat=gold)
        make_box(f"slit_{i}", (0.04, 0.08, 0.14), loc=(tx * 1.18, ty * 1.18, 0.56), rot=(0, 0, math.atan2(ty, tx)), mat=window_g, bevel=0)

    # Soaring central Jarl's Keep with vaulted Nordic dragon-finial roof
    make_box("keep_body", (0.56, 0.52, 0.62), loc=(0, 0.04, 0.78), mat=dark, bevel=0.022)
    make_box("keep_trim", (0.61, 0.57, 0.055), loc=(0, 0.04, 1.09), mat=stone, bevel=0.012)
    # Steep curved hipped roof via scaled beveled wedge
    roof = make_cyl("keep_roof", 0.44, 0.02, 0.38, verts=4, loc=(0, 0.04, 1.29), rot=(0, 0, math.pi / 4), mat=slate, bevel=0.015)
    roof.scale = (1.12, 1.04, 1.0)
    make_box("keep_ridge", (0.6, 0.05, 0.06), loc=(0, 0.04, 1.48), mat=oak, bevel=0.01)
    for sx in (-1, 1):
        make_tube(
            f"fin_{sx}",
            [(sx * 0.28, 0.04, 1.46), (sx * 0.39, 0.04, 1.56), (sx * 0.43, 0.04, 1.66)],
            [0.024, 0.018, 0.008],
            mat=gold,
        )
    # Glowing keep windows
    for wx in (-0.13, 0.13):
        make_box(f"kwin_{wx}", (0.075, 0.04, 0.15), loc=(wx, -0.22, 0.9), mat=window_g, bevel=0.005)
    make_box("kwin_back", (0.09, 0.04, 0.15), loc=(0, 0.30, 0.9), mat=window_g, bevel=0.005)

    # Royal crimson war banners + twin flaming gate braziers
    for bx in (-0.25, 0.25):
        make_box(f"banner_{bx}", (0.12, 0.018, 0.28), loc=(bx, -0.49, 0.49), mat=crimson, bevel=0.005)
        make_box(f"btrim_{bx}", (0.08, 0.024, 0.025), loc=(bx, -0.495, 0.52), mat=gold, bevel=0)
    make_brazier((-0.24, -0.60, 0.18), 0.85)
    make_brazier((0.24, -0.60, 0.18), 0.85)
    export_glb("fortress.glb")


# ---------------------------------------------------------------------------
# 3. FORGE — Boolean-Hollowed Molten Furnace, Horned Anvil & Timber Canopy
# ---------------------------------------------------------------------------
def build_forge():
    clear_scene()
    make_stone_plinth(0.68, grass_col=(0.24, 0.31, 0.18), sides=8)
    stone = make_mat("forge_stone", (0.28, 0.31, 0.35), roughness=0.9)
    soot = make_mat("forge_soot", (0.17, 0.19, 0.21), roughness=0.94)
    oak = make_mat("forge_oak", (0.28, 0.16, 0.09), roughness=0.84)
    iron = make_mat("forge_iron", (0.22, 0.26, 0.3), roughness=0.32, metallic=0.88)
    steel_hot = make_mat("hot_steel", (1.0, 0.62, 0.18), roughness=0.25, metallic=0.4, emission=(1.0, 0.38, 0.0), emission_strength=3.8)
    molten = make_mat("molten", (1.0, 0.82, 0.35), roughness=0.15, emission=(1.0, 0.42, 0.0), emission_strength=5.2)
    leather = make_mat("bellows", (0.4, 0.21, 0.12), roughness=0.8)
    water = make_mat("quench_water", (0.16, 0.46, 0.6), roughness=0.12, metallic=0.25)

    # Massive tapered stone hearth furnace with REAL Boolean-hollowed arched mouth!
    furnace = make_box("furnace_base", (0.58, 0.48, 0.44), loc=(-0.14, 0.18, 0.40), mat=stone, bevel=0.025)
    mouth_cut = make_box("mouth_box", (0.3, 0.28, 0.2), loc=(-0.14, -0.02, 0.31), bevel=0)
    bool_cut(furnace, mouth_cut, "DIFFERENCE")
    mouth_arch = make_cyl("mouth_arch", 0.15, 0.15, 0.28, verts=16, loc=(-0.14, -0.02, 0.40), rot=(math.pi / 2, 0, 0))
    bool_cut(furnace, mouth_arch, "DIFFERENCE")
    # Tapered soot chimney rising boldly above roof
    make_cyl("chimney", 0.22, 0.15, 0.68, verts=4, loc=(-0.14, 0.24, 0.92), rot=(0, 0, math.pi / 4), mat=soot, bevel=0.015)
    make_box("chimney_cap", (0.32, 0.32, 0.06), loc=(-0.14, 0.24, 1.28), mat=stone, bevel=0.012)
    # Glowing molten coal bed inside the hollowed furnace!
    make_rock("coals_1", 0.11, seed=3, loc=(-0.14, 0.12, 0.26), scale=(1.2, 0.9, 0.65), mat=molten)
    make_rock("coals_2", 0.08, seed=8, loc=(-0.18, 0.06, 0.32), scale=(1.0, 0.8, 1.1), mat=molten)

    # Sturdy timber forge pavilion posts & heavy shingled roof canopy
    for i, (px, py) in enumerate([(-0.46, -0.34), (0.42, -0.34), (0.42, 0.34), (-0.46, 0.34)]):
        make_cyl(f"post_{i}", 0.036, 0.045, 0.56, verts=8, loc=(px, py, 0.45), mat=oak, bevel=0.005)
    roof = make_box("forge_roof", (1.02, 0.82, 0.08), loc=(0, 0.0, 0.78), rot=(0.24, 0, 0), mat=make_mat("f_roof", (0.32, 0.17, 0.11), roughness=0.82), bevel=0.016)
    make_box("forge_beam", (1.06, 0.09, 0.08), loc=(0, 0.0, 0.84), mat=oak, bevel=0.01)

    # Sculpted iron-bound oak stump + TRUE horned blacksmith anvil!
    make_cyl("stump", 0.14, 0.16, 0.23, verts=12, loc=(0.18, -0.18, 0.29), mat=oak, bevel=0.01)
    make_torus("stump_hoop", 0.15, 0.011, loc=(0.18, -0.18, 0.31), mat=iron)
    make_box("anvil_foot", (0.22, 0.13, 0.055), loc=(0.18, -0.18, 0.43), mat=iron, bevel=0.008)
    make_box("anvil_waist", (0.14, 0.085, 0.075), loc=(0.18, -0.18, 0.48), mat=iron, bevel=0.01)
    make_box("anvil_top", (0.26, 0.11, 0.065), loc=(0.16, -0.18, 0.54), mat=iron, bevel=0.01)
    make_cyl("anvil_horn", 0.046, 0.008, 0.17, verts=10, loc=(0.35, -0.18, 0.545), rot=(0, math.pi / 2 + 0.08, 0), mat=iron)
    # Glowing hot forged sword blade lying across anvil + smithing hammer!
    make_box("hot_blade", (0.28, 0.04, 0.016), loc=(0.18, -0.18, 0.58), rot=(0, 0, 0.32), mat=steel_hot, bevel=0.004)
    make_cyl("hammer_handle", 0.012, 0.012, 0.2, verts=6, loc=(0.06, -0.25, 0.585), rot=(0.2, 0.7, -0.4), mat=oak)
    make_box("hammer_head", (0.065, 0.04, 0.04), loc=(0.02, -0.21, 0.62), rot=(0.2, 0.7, -0.4), mat=iron, bevel=0.006)

    # Leather bellows & quenching barrel filled with shimmering steel-blue water
    make_cyl("bellows", 0.11, 0.025, 0.26, verts=8, loc=(0.28, 0.16, 0.29), rot=(0, -math.pi / 2, 0.3), mat=leather, bevel=0.008)
    make_cyl("q_barrel", 0.088, 0.098, 0.23, verts=14, loc=(-0.34, -0.26, 0.29), mat=oak, bevel=0.008)
    make_torus("q_hoop", 0.095, 0.009, loc=(-0.34, -0.26, 0.34), mat=iron)
    make_cyl("q_water", 0.082, 0.082, 0.02, verts=14, loc=(-0.34, -0.26, 0.395), mat=water)
    export_glb("forge.glb")


# ---------------------------------------------------------------------------
# 4. MENHIR — Sculpted Standing Stone Circle, Glowing Crystal & Astrolabe
# ---------------------------------------------------------------------------
def build_menhir():
    clear_scene()
    make_stone_plinth(0.74, grass_col=(0.18, 0.32, 0.2), sides=10)
    stone = make_mat("men_stone", (0.29, 0.34, 0.38), roughness=0.88)
    dais_m = make_mat("men_dais", (0.22, 0.26, 0.3), roughness=0.92)
    gold = make_mat("men_gold", (0.78, 0.6, 0.24), roughness=0.28, metallic=0.86)
    rune = make_mat("men_rune", (0.45, 0.94, 1.0), roughness=0.14, emission=(0.1, 0.82, 1.0), emission_strength=4.5)

    make_cyl("dais", 0.6, 0.56, 0.085, verts=12, loc=(0, 0, 0.215), mat=dais_m, bevel=0.014)
    make_torus("ley_ring", 0.3, 0.014, maj_seg=32, min_seg=8, loc=(0, 0, 0.26), mat=rune)

    # 5 Boolean-carved leaning runic obelisks with Voronoï rock displacement!
    for i in range(5):
        a = (i / 5) * math.tau + 0.18
        h = 0.64 + (i % 3) * 0.14
        x = math.cos(a) * 0.44
        y = math.sin(a) * 0.44
        ob = make_cyl(f"ob_{i}", 0.11, 0.055, h, verts=5, loc=(x, y, 0.24 + h / 2), rot=((i % 2 - 0.5) * 0.16, (i % 3 - 1) * 0.1, a), mat=stone, bevel=0.014)
        add_rock_displace(ob, 0.018, 0.4, seed=100 + i)
        apply_mods(ob)
        # Luminous vertical rune inlay channel facing center
        inX = math.cos(a) * 0.39
        inY = math.sin(a) * 0.39
        make_box(f"ob_rune_{i}", (0.024, 0.04, h * 0.58), loc=(inX, inY, 0.24 + h * 0.48), rot=(0, 0, a + math.pi / 2), mat=rune, bevel=0.004)
        make_rock(f"ob_base_{i}", 0.09, seed=200 + i, loc=(x * 1.1, y * 1.1, 0.24), scale=(1.2, 0.9, 0.55), mat=dais_m)

    # Levitating faceted runic crystal surrounded by twin gimballed bronze astrolabe rings!
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.145, location=(0, 0, 0.66))
    crys = bpy.context.active_object
    crys.scale = (0.8, 0.8, 1.38)
    bpy.ops.object.transform_apply(scale=True)
    shade_flat(crys)
    crys.data.materials.append(rune)
    make_torus("astro_1", 0.25, 0.014, maj_seg=32, min_seg=10, loc=(0, 0, 0.66), rot=(0.55, 0.25, 0.4), mat=gold)
    make_torus("astro_2", 0.32, 0.011, maj_seg=32, min_seg=10, loc=(0, 0, 0.66), rot=(-0.48, 0.65, -0.3), mat=gold)
    export_glb("menhir.glb")


# ---------------------------------------------------------------------------
# 5. RESOURCE: LORE / STONE — Ancient Carved Rune Outcrop & Mana Crystals
# ---------------------------------------------------------------------------
def build_resource_lore():
    clear_scene()
    make_rock("ground_bed", 0.42, seed=9, loc=(0, 0, 0.05), scale=(1.1, 1.0, 0.26), mat=make_mat("moss_bed", (0.22, 0.35, 0.16), roughness=0.92))
    stone = make_mat("lore_stone", (0.3, 0.36, 0.41), roughness=0.86)
    dark = make_mat("lore_dark", (0.2, 0.25, 0.29), roughness=0.92)
    rune = make_mat("lore_glow", (0.45, 0.94, 1.0), roughness=0.14, emission=(0.08, 0.8, 1.0), emission_strength=4.4)

    # Sculpted leaning main rune stone with Boolean groove
    main = make_cyl("main_slab", 0.22, 0.1, 0.72, verts=6, loc=(-0.05, 0, 0.42), rot=(0.1, -0.1, 0.3), mat=stone, bevel=0.018)
    add_rock_displace(main, 0.025, 0.4, seed=31)
    apply_mods(main)
    make_box("main_rune", (0.03, 0.24, 0.46), loc=(-0.06, 0.01, 0.43), rot=(0.1, -0.1, 0.3), mat=rune, bevel=0.004)
    make_box("cross_rune", (0.15, 0.23, 0.028), loc=(-0.05, 0.01, 0.56), rot=(0.1, 0.12, 0.3), mat=rune, bevel=0.004)

    # Flanking jagged basalt slabs + faceted glowing cyan crystal cluster!
    make_rock("side_rock_1", 0.19, seed=72, loc=(0.24, 0.08, 0.22), scale=(0.8, 0.7, 1.4), mat=dark)
    make_rock("side_rock_2", 0.14, seed=85, loc=(-0.22, -0.12, 0.16), scale=(1.1, 0.85, 0.9), mat=dark)
    for i, (cx, cy, h, rx, ry) in enumerate([
        (-0.22, 0.18, 0.32, 0.28, -0.2),
        (-0.11, 0.24, 0.24, 0.36, 0.15),
        (0.16, -0.2, 0.28, -0.28, 0.28),
        (0.24, -0.1, 0.19, -0.2, -0.35),
        (0.05, 0.22, 0.17, 0.22, 0.05),
    ]):
        make_cyl(f"crys_{i}", 0.056, 0.006, h, verts=5, loc=(cx, cy, 0.12 + h * 0.44), rot=(rx, ry, i * 0.4), mat=rune)
    export_glb("resource_lore.glb")


# ---------------------------------------------------------------------------
# 6. CREATURE: DRAUGR — Subsurf-Sculpted Armored Undead Norse Warrior
# ---------------------------------------------------------------------------
def build_draugr():
    clear_scene()
    base_m = make_mat("dr_base", (0.2, 0.26, 0.29), roughness=0.92)
    armor = make_mat("dr_armor", (0.2, 0.26, 0.31), roughness=0.38, metallic=0.82)
    bronze = make_mat("dr_bronze", (0.56, 0.44, 0.22), roughness=0.4, metallic=0.8)
    bone = make_mat("dr_bone", (0.76, 0.78, 0.74), roughness=0.76)
    flesh = make_mat("dr_flesh", (0.24, 0.38, 0.46), roughness=0.78)
    cloak = make_mat("dr_cloak", (0.14, 0.2, 0.28), roughness=0.92)
    frost = make_mat("dr_frost", (0.48, 0.94, 1.0), roughness=0.14, emission=(0.08, 0.82, 1.0), emission_strength=4.5)
    steel = make_mat("dr_steel", (0.56, 0.72, 0.82), roughness=0.22, metallic=0.9, emission=(0.05, 0.55, 0.9), emission_strength=1.4)

    make_cyl("dr_plinth", 0.48, 0.42, 0.08, verts=16, loc=(0, 0, 0.04), mat=base_m, bevel=0.012)

    # Dynamic lunge legs & iron greaves
    for sx, ly, rotX in [(-0.11, -0.05, 0.2), (0.11, 0.07, -0.22)]:
        make_cyl(f"leg_{sx}", 0.062, 0.075, 0.38, verts=10, loc=(sx, ly, 0.26), rot=(rotX, 0, -sx * 0.35), mat=armor, bevel=0.008)
        make_box(f"boot_{sx}", (0.09, 0.16, 0.065), loc=(sx, ly - 0.03, 0.1), mat=armor, bevel=0.012)

    # Tapered Subsurf armored torso + sculpted bronze chest belt + exposed ribcage!
    torso = make_box("torso", (0.34, 0.21, 0.42), loc=(0, 0, 0.62), mat=armor, bevel=0.045, segs=3)
    add_subsurf(torso, 1)
    apply_mods(torso)
    make_box("belt", (0.36, 0.23, 0.06), loc=(0, 0, 0.47), mat=bronze, bevel=0.01)
    for rz in (0.57, 0.64, 0.71):
        make_torus(f"rib_{rz}", 0.115, 0.013, maj_seg=14, min_seg=6, loc=(0, -0.04, rz), rot=(0.08, 0, 0), mat=bone)

    # Flared ancient bronze pauldrons + ragged flowing cloak
    iron_spike = make_mat("dr_spike", (0.28, 0.32, 0.36), 0.38, 0.86)
    for sx in (-1, 1):
        make_sphere(f"pauld_{sx}", 0.125, segs=12, rings=8, loc=(sx * 0.24, 0, 0.78), scale=(1.05, 0.9, 0.85), mat=bronze)
        make_cyl(f"pspike_{sx}", 0.035, 0.005, 0.11, verts=6, loc=(sx * 0.31, 0, 0.86), rot=(0, sx * 0.6, 0), mat=iron_spike)
    make_box("cape", (0.4, 0.035, 0.62), loc=(0, 0.16, 0.52), rot=(-0.22, 0, 0), mat=cloak, bevel=0.01)

    # Undead skull head, ancient nasal helm, glowing frost eyes & sweeping curved horns!
    make_sphere("head", 0.12, segs=14, rings=10, loc=(0, -0.02, 0.93), mat=flesh)
    make_cyl("helm", 0.135, 0.115, 0.13, verts=12, loc=(0, -0.01, 0.99), mat=bronze, bevel=0.012)
    make_box("nasal", (0.024, 0.04, 0.09), loc=(0, -0.13, 0.94), mat=bronze, bevel=0.004)
    for ex in (-0.046, 0.046):
        make_sphere(f"eye_{ex}", 0.022, segs=8, rings=6, loc=(ex, -0.12, 0.92), mat=frost)
    for sx in (-1, 1):
        make_tube(
            f"horn_{sx}",
            [(sx * 0.11, -0.01, 0.99), (sx * 0.22, -0.02, 1.04), (sx * 0.26, -0.05, 1.18)],
            [0.032, 0.022, 0.006],
            mat=bone,
        )

    # Right arm wielding notched frost-rune greatsword!
    make_cyl("arm_r", 0.052, 0.046, 0.34, verts=8, loc=(0.28, -0.08, 0.64), rot=(0.55, 0.25, -0.25), mat=armor, bevel=0.006)
    make_box("crossguard", (0.22, 0.05, 0.035), loc=(0.35, -0.2, 0.56), rot=(0.35, 0.22, 0.1), mat=bronze, bevel=0.006)
    hilt_oak = make_mat("dr_hilt", (0.28, 0.16, 0.09), 0.84)
    make_cyl("hilt", 0.022, 0.02, 0.18, verts=8, loc=(0.35, -0.18, 0.46), rot=(0.35, 0.22, 0.1), mat=hilt_oak)
    blade = make_box("blade", (0.085, 0.024, 0.68), loc=(0.36, -0.32, 0.9), rot=(0.35, 0.22, 0.1), mat=steel, bevel=0.008)
    notch = make_box("notch", (0.05, 0.08, 0.08), loc=(0.40, -0.35, 1.0), rot=(0.35, 0.55, 0.1), bevel=0)
    bool_cut(blade, notch, "DIFFERENCE")

    # Left arm bearing splintered iron-rimmed Viking round shield
    make_cyl("shield", 0.21, 0.21, 0.028, verts=18, loc=(-0.29, -0.14, 0.58), rot=(math.pi / 2, 0.32, 0.2), mat=cloak, bevel=0.005)
    make_torus("shield_rim", 0.21, 0.014, maj_seg=22, min_seg=6, loc=(-0.29, -0.14, 0.58), rot=(math.pi / 2, 0.32, 0.2), mat=iron_spike)
    make_sphere("shield_boss", 0.05, loc=(-0.31, -0.17, 0.58), scale=(1, 0.65, 1), mat=bronze)
    export_glb("creature_draugr.glb")


# ---------------------------------------------------------------------------
# 7. CREATURE: FALLEN VALKYRIE — Iconic Winged Mythic Boss
# ---------------------------------------------------------------------------
def build_fallen_valkyrie():
    clear_scene()
    base_m = make_mat("vk_base", (0.25, 0.3, 0.34), roughness=0.88)
    gold = make_mat("vk_gold", (0.86, 0.64, 0.24), roughness=0.22, metallic=0.9)
    steel = make_mat("vk_steel", (0.76, 0.82, 0.88), roughness=0.26, metallic=0.88)
    crimson = make_mat("vk_crimson", (0.56, 0.13, 0.16), roughness=0.68)
    feather_w = make_mat("vk_fw", (0.94, 0.96, 0.98), roughness=0.58)
    feather_d = make_mat("vk_fd", (0.22, 0.28, 0.34), roughness=0.62)
    glow = make_mat("vk_glow", (1.0, 0.9, 0.55), roughness=0.14, emission=(1.0, 0.68, 0.12), emission_strength=4.6)

    make_cyl("vk_plinth", 0.5, 0.44, 0.08, verts=18, loc=(0, 0, 0.04), mat=base_m, bevel=0.012)

    # Graceful hovering pose + crimson layered war-skirt + gilded cuirass
    for sx, rx in [(-0.085, 0.26), (0.085, 0.42)]:
        make_cyl(f"vleg_{sx}", 0.046, 0.06, 0.36, verts=10, loc=(sx, rx * 0.12, 0.38), rot=(rx, 0, 0), mat=steel, bevel=0.006)
    make_cyl("vskirt", 0.26, 0.14, 0.36, verts=14, loc=(0, 0.02, 0.56), rot=(0.12, 0, 0), mat=crimson, bevel=0.012)
    cuirass = make_box("cuirass", (0.28, 0.18, 0.34), loc=(0, 0, 0.82), mat=gold, bevel=0.045, segs=3)
    add_subsurf(cuirass, 1)
    apply_mods(cuirass)
    for sx in (-1, 1):
        make_sphere(f"vp_{sx}", 0.095, segs=12, rings=8, loc=(sx * 0.19, 0, 0.94), mat=gold)

    # Winged Valkyrie helmet + radiant visor + floating halo crown!
    make_sphere("vhead", 0.11, segs=14, rings=10, loc=(0, -0.02, 1.09), mat=steel)
    make_box("vvisor", (0.1, 0.035, 0.028), loc=(0, -0.115, 1.08), mat=glow, bevel=0.004)
    for sx in (-1, 1):
        make_tube(
            f"hw_{sx}",
            [(sx * 0.09, 0, 1.12), (sx * 0.2, 0.03, 1.24), (sx * 0.17, 0.07, 1.34)],
            [0.028, 0.02, 0.005],
            mat=gold,
        )
    make_torus("vhalo", 0.22, 0.016, maj_seg=32, min_seg=10, loc=(0, 0.05, 1.3), rot=(0.24, 0, 0), mat=glow)

    # Sweeping 2-row sculpted feathered wings (9 curved feathers per wing!)
    for sx in (-1, 1):
        make_tube(
            f"wspar_{sx}",
            [(sx * 0.12, 0.12, 0.92), (sx * 0.38, 0.18, 1.18), (sx * 0.72, 0.26, 1.28)],
            [0.034, 0.024, 0.01],
            mat=gold,
        )
        for i in range(9):
            u = i / 8.0
            fx = sx * (0.16 + u * 0.56)
            fy = 0.14 + u * 0.14
            fz = 0.98 + math.sin(u * math.pi * 0.72) * 0.22
            flen = 0.28 + u * 0.32
            fm = feather_d if i >= 5 else feather_w
            f = make_box(
                f"f_{sx}_{i}",
                (0.085, 0.022, flen),
                loc=(fx, fy, fz - flen * 0.42),
                rot=(0.14, sx * (0.55 - u * 0.48), sx * -0.32),
                mat=fm,
                bevel=0.008,
            )
            add_subsurf(f, 1)

    # Long radiant spear with blazing tip!
    make_cyl("spear_shaft", 0.017, 0.017, 1.5, verts=10, loc=(0.36, -0.08, 0.88), rot=(0.22, 0.22, 0), mat=gold)
    make_cyl("spear_head", 0.058, 0.005, 0.3, verts=4, loc=(0.53, -0.24, 1.58), rot=(0.22, 0.22, 0), mat=glow, bevel=0.004)
    export_glb("creature_fallen_valkyrie.glb")


# ---------------------------------------------------------------------------
# 8. VIKING LONGSHIP — Lofted Clinker Hull, Dragon Prow, Oars & Rigged Sail
# ---------------------------------------------------------------------------
def build_longship():
    clear_scene()
    hull_d = make_mat("ls_hull_d", (0.28, 0.15, 0.08), roughness=0.84)
    hull_m = make_mat("ls_hull_m", (0.44, 0.25, 0.12), roughness=0.8)
    gold = make_mat("ls_gold", (0.82, 0.62, 0.22), roughness=0.3, metallic=0.86)
    rope = make_mat("ls_rope", (0.64, 0.54, 0.38), roughness=0.92)
    red = make_mat("ls_red", (0.64, 0.17, 0.15), roughness=0.62)
    cream = make_mat("ls_cream", (0.9, 0.85, 0.72), roughness=0.72)
    iron = make_mat("ls_iron", (0.58, 0.62, 0.66), roughness=0.3, metallic=0.88)

    # Lofted clinker hull from 9 sculpted cross-section stations (axis along Y, bow at +Y)
    bm = bmesh.new()
    stations = [
        (-0.98, 0.03, 0.26, 0.34),
        (-0.74, 0.18, 0.12, 0.26),
        (-0.42, 0.28, 0.04, 0.23),
        (0.0, 0.32, 0.02, 0.22),
        (0.42, 0.28, 0.04, 0.23),
        (0.74, 0.18, 0.12, 0.26),
        (0.98, 0.03, 0.26, 0.34),
    ]
    rings = []
    for y, hw, z_bot, z_top in stations:
        prof = [
            (0.0, y, z_bot),
            (hw * 0.65, y, z_bot + 0.05),
            (hw, y, z_top),
            (hw * 0.84, y, z_top),
            (hw * 0.52, y, z_bot + 0.09),
            (0.0, y, z_bot + 0.05),
            (-hw * 0.52, y, z_bot + 0.09),
            (-hw * 0.84, y, z_top),
            (-hw, y, z_top),
            (-hw * 0.65, y, z_bot + 0.05),
        ]
        rings.append([bm.verts.new(p) for p in prof])
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for k in range(len(r0)):
            kn = (k + 1) % len(r0)
            bm.faces.new([r0[k], r0[kn], r1[kn], r1[k]])
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    hmesh = bpy.data.meshes.new("longship_hull")
    bm.to_mesh(hmesh)
    bm.free()
    hull = bpy.data.objects.new("longship_hull", hmesh)
    bpy.context.collection.objects.link(hull)
    add_subsurf(hull, 1)
    apply_mods(hull)
    shade_flat(hull)
    hull.data.materials.append(hull_d)

    # Rowing bench thwarts inside hull
    for by, bw in [(-0.52, 0.34), (-0.26, 0.46), (0.0, 0.52), (0.26, 0.46), (0.52, 0.34)]:
        make_box(f"bench_{by}", (bw, 0.07, 0.025), loc=(0, by, 0.19), mat=hull_m, bevel=0.005)

    # Sweeping dragon-head prow (+Y) & curled spiral tail (-Y)
    make_tube(
        "prow",
        [(0, 0.9, 0.24), (0, 1.08, 0.44), (0, 1.12, 0.72), (0, 1.24, 0.82)],
        [0.058, 0.048, 0.04, 0.03],
        mat=hull_m,
    )
    make_cyl("snout", 0.052, 0.012, 0.19, verts=6, loc=(0, 1.32, 0.82), rot=(-math.pi / 2, 0, 0), mat=gold)
    make_cyl("crest", 0.028, 0.006, 0.14, verts=5, loc=(0, 1.16, 0.88), rot=(0.4, 0, 0), mat=gold)
    make_tube(
        "stern",
        [(0, -0.9, 0.24), (0, -1.08, 0.44), (0, -1.08, 0.66), (0, -0.94, 0.72), (0, -0.88, 0.60)],
        [0.052, 0.042, 0.032, 0.022, 0.014],
        mat=hull_m,
    )

    # 8 Painted shields with metallic bosses + 8 angled wooden oars!
    for i in range(4):
        yy = -0.36 + i * 0.24
        for sx in (-1, 1):
            make_cyl(f"sh_{i}_{sx}", 0.095, 0.095, 0.026, verts=14, loc=(sx * 0.325, yy, 0.24), rot=(0, math.pi / 2, 0), mat=red if (i + (1 if sx > 0 else 0)) % 2 == 0 else cream, bevel=0.004)
            make_sphere(f"boss_{i}_{sx}", 0.026, loc=(sx * 0.34, yy, 0.24), mat=iron)
            make_cyl(f"oar_{i}_{sx}", 0.011, 0.008, 0.66, verts=6, loc=(sx * 0.48, yy, 0.12), rot=(0, sx * 1.15, 0), mat=hull_m)

    # Mast, yardarm, rigging shrouds, pennant & billowing striped sail!
    make_cyl("mast", 0.038, 0.024, 1.24, verts=10, loc=(0, 0, 0.74), mat=hull_m)
    make_cyl("yard", 0.02, 0.02, 1.06, verts=8, loc=(0, 0.06, 1.16), rot=(0, math.pi / 2, 0), mat=hull_m)
    for rx, ry in [(0, 0.96), (0, -0.94), (-0.29, -0.05), (0.29, -0.05)]:
        make_tube(f"rig_{rx}_{ry}", [(0, 0, 1.32), (rx, ry, 0.29)], [0.007, 0.007], segs=4, mat=rope)

    # Curved billowing striped sail built from vertical cloth strips!
    for s in range(6):
        u0 = (s / 6) - 0.5
        u1 = ((s + 1) / 6) - 0.5
        uc = (u0 + u1) / 2
        bm = bmesh.new()
        for j in range(6):
            v = j / 5.0
            z = 0.44 + v * 0.72
            bulge = math.sin(v * math.pi) * math.cos(uc * 2.1) * 0.24
            bm.verts.new((u0 * 0.98, 0.08 + bulge, z))
            bm.verts.new((u1 * 0.98, 0.08 + bulge, z))
        bm.verts.ensure_lookup_table()
        for j in range(5):
            k = j * 2
            bm.faces.new([bm.verts[k], bm.verts[k + 1], bm.verts[k + 3], bm.verts[k + 2]])
        sm = bpy.data.meshes.new(f"sail_strip_{s}")
        bm.to_mesh(sm)
        bm.free()
        so = bpy.data.objects.new(f"sail_strip_{s}", sm)
        bpy.context.collection.objects.link(so)
        so.data.materials.append(cream if s % 2 == 0 else red)
        shade_smooth(so)

    make_cyl("pennant", 0.048, 0.004, 0.24, verts=3, loc=(0, -0.14, 1.36), rot=(-math.pi / 2, 0, 0), mat=red)
    export_glb("longship.glb")


if __name__ == "__main__":
    build_runestone()
    build_fortress()
    build_forge()
    build_menhir()
    build_resource_lore()
    build_draugr()
    build_fallen_valkyrie()
    build_longship()
    print("\nALL 8 BLENDER ASSETS EXPORTED CLEANLY!")

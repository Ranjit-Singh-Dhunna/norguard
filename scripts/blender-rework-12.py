"""
Blender 5.3.1 Artisan Sculpt Pass for 12 Norguard Assets:
  1. creature_wolf.glb            (NO green plinth, clean smooth ruff, grounded paws)
  2. creature_brown_bear.glb      (NO green plinth, muscular hunch, grounded paws)
  3. creature_draugr.glb          (NO plinth, grounded boots, Vendel helm, notched blade)
  4. creature_fallen_valkyrie.glb (NO plinth, NO halo disk, layered feathered wings)
  5. viking_warrior.glb           (NO plinth, grounded boots, `clan_tint` material!)
  6. runestone.glb                (NO magical disk, calm low rune emission 0.30)
  7. resource_lore.glb            (NO magical disk, neutral rock base, calm emission 0.28)
  8. fortress.glb                 (4-tower stone & slate citadel with portcullis & keep)
  9. forge.glb                    (Open-front smithy, stone furnace, chimney, anvil, trough)
 10. border_wall_normal.glb       (2pt ROUGH border: tall timber palisade stakes + crags, X=0.54)
 11. border_wall_rough.glb        (1pt NORMAL border: low stacked dry-stone ridge wall, X=0.54)
 12. cave.glb                     (Replaces BOTH old stone arch ruin & old cave!)

Renders studio preview PNGs into PREVIEW_DIR for visual inspection.
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "packages", "web", "public", "models")
)
PREVIEW_DIR = "/Users/ranjitsinghdhunna/.t3/userdata/providers/antigravity/de4ec83f474480b3a24ee8ec89f624fb9d6482b5aaa6a33d2f46736cf38ed825/antigravity-acp/brain/83ae870f-beeb-4a4c-b34f-21a561682942/scratch/previews12"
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


def shade_smooth(obj):
    for p in obj.data.polygons:
        p.use_smooth = True


def shade_flat(obj):
    for p in obj.data.polygons:
        p.use_smooth = False


def add_bevel(obj, width=0.012, segments=2):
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


def make_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, bevel=0.01, segs=2):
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


def make_sphere(name, r=0.1, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), segs=12, rings=8, mat=None, smooth=True):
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
    return o


def make_ico(name, r=0.1, subdiv=1, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), mat=None, flat=True):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if flat:
        shade_flat(o)
    else:
        shade_smooth(o)
    if mat:
        o.data.materials.append(mat)
    return o


def make_loft(name, rings, mat, cap_ends=True, smooth=False):
    """Creates a clean watertight organic lofted mesh from a list of vertex rings (same len)."""
    bm = bmesh.new()
    v_rings = []
    for ring in rings:
        v_rings.append([bm.verts.new(pt) for pt in ring])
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
    return o


def ellipse_ring(cx, cy, cz, rx, rz, sides=10, pitch=0.0):
    pts = []
    cp, sp = math.cos(pitch), math.sin(pitch)
    for i in range(sides):
        a = (i / sides) * math.tau
        lx = math.cos(a) * rx
        lz = math.sin(a) * rz
        ry = -lz * sp
        rz2 = lz * cp
        pts.append((cx + lx, cy + ry, cz + rz2))
    return pts


def ground_and_export(name, center_xy=True, ground_z=True):
    objs = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in objs:
        if o.modifiers:
            apply_mods(o)
    bpy.context.view_layer.update()

    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in objs:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)

    dx = -((min_v.x + max_v.x) * 0.5) if center_xy else 0.0
    dy = -((min_v.y + max_v.y) * 0.5) if center_xy else 0.0
    dz = -min_v.z if ground_z else 0.0
    for o in objs:
        o.location.x += dx
        o.location.y += dy
        o.location.z += dz

    bpy.context.view_layer.update()

    # Render crisp Workbench studio preview!
    render_preview(name, objs)

    out_path = os.path.join(OUT_DIR, f"{name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED {name}.glb ({os.path.getsize(out_path):,} bytes)")


def render_preview(name, objs):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    scene.display.shading.show_object_outline = False
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.film_transparent = False
    scene.world = bpy.data.worlds.new("PrevWorld")
    scene.world.color = (0.78, 0.84, 0.88)

    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    for o in objs:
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
    cam.location = center + Vector((size * 1.15, -size * 1.48, size * 0.72))
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)


# =========================================================================
# 1. CREATURE: WOLF (NO base plinth! Clean stylized timber wolf!)
# =========================================================================
def build_wolf():
    clear_scene()
    fur_dark = make_mat("wolf_dark", (0.14, 0.16, 0.2), roughness=0.82)
    fur_mid = make_mat("wolf_mid", (0.28, 0.31, 0.36), roughness=0.8)
    fur_light = make_mat("wolf_light", (0.64, 0.67, 0.7), roughness=0.84)
    nose_mat = make_mat("wolf_nose", (0.04, 0.04, 0.05), roughness=0.35)
    eye_mat = make_mat("wolf_eye", (0.95, 0.7, 0.18), roughness=0.2, emission=(1.0, 0.72, 0.18), emission_strength=0.85)

    # Organic lofted wolf torso (broad deep chest, narrow athletic waist, muscular rump)
    body_rings = [
        ellipse_ring(0, 0.46, 0.36, 0.11, 0.10, 10),
        ellipse_ring(0, 0.32, 0.40, 0.15, 0.14, 10),
        ellipse_ring(0, 0.14, 0.38, 0.135, 0.125, 10),
        ellipse_ring(0, -0.06, 0.39, 0.145, 0.135, 10),
        ellipse_ring(0, -0.26, 0.43, 0.175, 0.18, 10, pitch=0.14),
        ellipse_ring(0, -0.40, 0.49, 0.145, 0.15, 10, pitch=0.28),
        ellipse_ring(0, -0.50, 0.56, 0.115, 0.115, 10, pitch=0.35),
    ]
    make_loft("wolf_body", body_rings, fur_dark, smooth=False)

    # Soft light belly undercoat
    belly = make_sphere("wolf_belly", 0.12, (0.85, 2.2, 0.65), (0, -0.02, 0.32), segs=10, rings=7, mat=fur_light, smooth=False)
    # Clean sculpted shoulder mane ruff (smooth overlapping collars — NO noisy exploded spikes!)
    ruff_rings = [
        ellipse_ring(0, -0.20, 0.45, 0.21, 0.22, 10, pitch=0.22),
        ellipse_ring(0, -0.34, 0.51, 0.22, 0.23, 10, pitch=0.32),
        ellipse_ring(0, -0.46, 0.56, 0.175, 0.18, 10, pitch=0.35),
    ]
    make_loft("wolf_ruff", ruff_rings, fur_light, smooth=False)
    # Subtle chest underfur tucked smoothly under neck
    make_ico("wolf_chest_tuft", 0.125, 1, (0.85, 1.0, 1.05), (0, -0.39, 0.42), (0.35, 0, 0), fur_light, flat=True)

    # Head & expressive snout
    make_ico("wolf_head", 0.145, 1, (0.94, 1.08, 0.88), (0, -0.56, 0.62), mat=fur_mid, flat=True)
    make_ico("wolf_cheek_l", 0.085, 1, (0.7, 1.0, 0.85), (0.11, -0.52, 0.58), (0, 0, -0.35), fur_light, flat=True)
    make_ico("wolf_cheek_r", 0.085, 1, (0.7, 1.0, 0.85), (-0.11, -0.52, 0.58), (0, 0, 0.35), fur_light, flat=True)
    snout_rings = [
        ellipse_ring(0, -0.63, 0.60, 0.085, 0.072, 8),
        ellipse_ring(0, -0.78, 0.58, 0.056, 0.050, 8),
        ellipse_ring(0, -0.87, 0.585, 0.036, 0.032, 8),
    ]
    make_loft("wolf_snout", snout_rings, fur_light, smooth=False)
    make_box("wolf_bridge", (0.07, 0.2, 0.045), (0, -0.73, 0.625), (0.1, 0, 0), fur_dark, bevel=0.01)
    make_sphere("wolf_nose", 0.032, (1.1, 0.9, 0.85), (0, -0.89, 0.595), segs=8, rings=6, mat=nose_mat, smooth=True)
    # Alert pointed ears
    for sx in (-1, 1):
        make_cyl(f"wolf_ear_{sx}", 0.056, 0.008, 0.16, 4, (sx * 0.082, -0.50, 0.77), (math.radians(-12), sx * math.radians(16), 0), fur_dark)
        make_cyl(f"wolf_ear_in_{sx}", 0.028, 0.004, 0.11, 4, (sx * 0.082, -0.52, 0.755), (math.radians(-12), sx * math.radians(16), 0), fur_light)
        make_sphere(f"wolf_eye_{sx}", 0.02, (1, 1, 1), (sx * 0.078, -0.66, 0.645), segs=8, rings=6, mat=eye_mat, smooth=True)

    # 4 Articulated Muscular Legs + Grounded Paws tucked smoothly into torso!
    for sx in (-1, 1):
        # Front legs
        make_cyl(f"wolf_fup_{sx}", 0.062, 0.044, 0.22, 8, (sx * 0.098, -0.27, 0.28), (math.radians(6), 0, 0), fur_dark)
        make_cyl(f"wolf_flo_{sx}", 0.044, 0.035, 0.22, 8, (sx * 0.098, -0.29, 0.11), (math.radians(-3), 0, 0), fur_mid)
        make_box(f"wolf_fpaw_{sx}", (0.074, 0.105, 0.048), (sx * 0.098, -0.32, 0.024), mat=fur_light, bevel=0.014)
        # Rear legs (angled canine haunches tucked seamlessly under rump)
        make_cyl(f"wolf_rup_{sx}", 0.076, 0.048, 0.22, 8, (sx * 0.098, 0.27, 0.28), (math.radians(-16), 0, 0), fur_dark)
        make_cyl(f"wolf_rlo_{sx}", 0.046, 0.035, 0.21, 8, (sx * 0.098, 0.32, 0.11), (math.radians(10), 0, 0), fur_mid)
        make_box(f"wolf_rpaw_{sx}", (0.074, 0.105, 0.048), (sx * 0.098, 0.29, 0.024), mat=fur_light, bevel=0.014)

    # Lush sweeping wolf tail
    tail_rings = [
        ellipse_ring(0, 0.44, 0.37, 0.06, 0.06, 8),
        ellipse_ring(0, 0.58, 0.34, 0.075, 0.075, 8),
        ellipse_ring(0, 0.72, 0.39, 0.082, 0.082, 8),
        ellipse_ring(0, 0.85, 0.47, 0.062, 0.062, 8),
        ellipse_ring(0, 0.94, 0.53, 0.026, 0.026, 8),
    ]
    make_loft("wolf_tail", tail_rings, fur_dark, smooth=False)
    ground_and_export("creature_wolf")


# =========================================================================
# 2. CREATURE: BROWN BEAR (NO base plinth! Massive muscular hunch!)
# =========================================================================
def build_bear():
    clear_scene()
    fur_main = make_mat("bear_main", (0.28, 0.16, 0.09), roughness=0.86)
    fur_dark = make_mat("bear_dark", (0.16, 0.09, 0.05), roughness=0.88)
    fur_muzzle = make_mat("bear_muzzle", (0.50, 0.34, 0.20), roughness=0.82)
    nose_mat = make_mat("bear_nose", (0.05, 0.04, 0.04), roughness=0.35)
    claw_mat = make_mat("bear_claw", (0.76, 0.72, 0.62), roughness=0.45)
    eye_mat = make_mat("bear_eye", (0.12, 0.08, 0.04), roughness=0.25)

    body_rings = [
        ellipse_ring(0, 0.48, 0.36, 0.18, 0.17, 10),
        ellipse_ring(0, 0.28, 0.40, 0.24, 0.22, 10),
        ellipse_ring(0, 0.02, 0.41, 0.245, 0.23, 10),
        ellipse_ring(0, -0.22, 0.44, 0.26, 0.26, 10),
        ellipse_ring(0, -0.40, 0.47, 0.22, 0.23, 10, pitch=0.18),
        ellipse_ring(0, -0.52, 0.48, 0.16, 0.16, 10, pitch=0.25),
    ]
    make_loft("bear_body", body_rings, fur_main, smooth=False)
    # Iconic bear shoulder hump
    make_ico("bear_hump", 0.21, 1, (1.0, 1.15, 0.85), (0, -0.20, 0.62), mat=fur_dark, flat=True)
    # Stubby round tail
    make_ico("bear_tail", 0.075, 1, (0.95, 0.9, 0.9), (0, 0.52, 0.39), mat=fur_dark, flat=True)

    # Broad heavy bear head, rounded ears & pale muzzle
    make_ico("bear_head", 0.185, 1, (1.05, 0.98, 0.92), (0, -0.58, 0.52), mat=fur_main, flat=True)
    make_ico("bear_muzzle", 0.095, 1, (0.95, 1.25, 0.82), (0, -0.74, 0.47), mat=fur_muzzle, flat=True)
    make_sphere("bear_nose", 0.042, (1.15, 0.9, 0.85), (0, -0.85, 0.50), segs=8, rings=6, mat=nose_mat, smooth=True)
    for sx in (-1, 1):
        make_ico(f"bear_ear_{sx}", 0.062, 1, (0.9, 0.65, 1.0), (sx * 0.14, -0.52, 0.67), mat=fur_dark, flat=True)
        make_sphere(f"bear_eye_{sx}", 0.02, (1, 1, 1), (sx * 0.088, -0.69, 0.56), segs=8, rings=6, mat=eye_mat, smooth=True)

    # 4 thick sturdy column legs + clawed paws resting flat at z=0
    for sx in (-1, 1):
        for tag, ly, rot_x in (("f", -0.30, 0.08), ("r", 0.28, -0.10)):
            make_cyl(f"bear_leg_{tag}_{sx}", 0.125, 0.095, 0.34, 8, (sx * 0.175, ly, 0.21), (rot_x, 0, 0), fur_dark)
            make_box(f"bear_paw_{tag}_{sx}", (0.14, 0.16, 0.075), (sx * 0.175, ly - 0.05, 0.038), mat=fur_dark, bevel=0.022)
            for ci in (-0.04, 0.0, 0.04):
                make_cyl(f"bear_claw_{tag}_{sx}_{ci}", 0.015, 0.003, 0.055, 5, (sx * 0.175 + ci, ly - 0.14, 0.025), (math.radians(-78), 0, 0), claw_mat)

    ground_and_export("creature_brown_bear")


# =========================================================================
# 3. CREATURE: DRAUGR (NO plinth! Grounded boots, Vendel helm, greatsword!)
# =========================================================================
def build_draugr():
    clear_scene()
    iron = make_mat("dr_iron", (0.18, 0.21, 0.25), roughness=0.42, metallic=0.82)
    steel = make_mat("dr_steel", (0.48, 0.54, 0.60), roughness=0.32, metallic=0.88)
    bronze = make_mat("dr_bronze", (0.64, 0.46, 0.20), roughness=0.38, metallic=0.85)
    bone = make_mat("dr_bone", (0.60, 0.64, 0.62), roughness=0.72)
    leather = make_mat("dr_leather", (0.19, 0.12, 0.08), roughness=0.84)
    cape_mat = make_mat("dr_cape", (0.14, 0.19, 0.24), roughness=0.92)
    eye_glow = make_mat("dr_eye", (0.35, 0.85, 1.0), roughness=0.2, emission=(0.25, 0.78, 1.0), emission_strength=0.9)

    # Planted armored boots at z=0
    for sx in (-1, 1):
        make_box(f"dr_boot_{sx}", (0.11, 0.18, 0.09), (sx * 0.14, -0.02, 0.045), (0, sx * -0.1, 0), leather, bevel=0.02)
        make_cyl(f"dr_shin_{sx}", 0.068, 0.078, 0.30, 8, (sx * 0.14, 0.0, 0.22), mat=iron)
        make_cyl(f"dr_thigh_{sx}", 0.08, 0.09, 0.28, 8, (sx * 0.135, 0.0, 0.46), mat=leather)
        make_sphere(f"dr_knee_{sx}", 0.068, (1, 1, 1), (sx * 0.14, -0.045, 0.35), segs=8, rings=6, mat=bronze, smooth=False)

    # Tapered mail cuirass, belt & tattered cloak
    make_cyl("dr_hips", 0.175, 0.19, 0.16, 8, (0, 0, 0.60), mat=leather)
    make_box("dr_buckle", (0.11, 0.06, 0.085), (0, -0.16, 0.61), mat=bronze, bevel=0.01)
    make_cyl("dr_torso", 0.165, 0.235, 0.42, 8, (0, 0, 0.85), mat=iron)
    for rz in (0.76, 0.86, 0.96):
        make_box(f"dr_rib_{rz}", (0.28, 0.045, 0.032), (0, -0.175, rz), mat=bone, bevel=0.008)
    for sx in (-1, 1):
        make_sphere(f"dr_pauldron_{sx}", 0.125, (1.1, 1.0, 0.85), (sx * 0.26, 0, 1.01), segs=8, rings=6, mat=iron, smooth=False)
        make_cyl(f"dr_p_rim_{sx}", 0.128, 0.128, 0.028, 8, (sx * 0.26, 0, 0.97), mat=bronze)

    # Draped tattered cloak
    cape_rings = [
        [(-0.23, 0.11, 1.03), (-0.08, 0.14, 1.05), (0.08, 0.14, 1.05), (0.23, 0.11, 1.03)],
        [(-0.26, 0.18, 0.72), (-0.08, 0.22, 0.73), (0.09, 0.21, 0.73), (0.25, 0.17, 0.72)],
        [(-0.29, 0.24, 0.36), (-0.11, 0.29, 0.39), (0.09, 0.26, 0.34), (0.31, 0.25, 0.40)],
        [(-0.25, 0.28, 0.10), (-0.10, 0.33, 0.16), (0.10, 0.29, 0.08), (0.28, 0.29, 0.14)],
    ]
    bm = bmesh.new()
    rows = [[bm.verts.new(p) for p in row] for row in cape_rings]
    for r_i in range(len(rows) - 1):
        for c_i in range(len(rows[0]) - 1):
            bm.faces.new((rows[r_i][c_i], rows[r_i][c_i+1], rows[r_i+1][c_i+1], rows[r_i+1][c_i]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.022)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cm = bpy.data.meshes.new("dr_cape_mesh")
    bm.to_mesh(cm)
    bm.free()
    cape = bpy.data.objects.new("dr_cape", cm)
    bpy.context.collection.objects.link(cape)
    cape.data.materials.append(cape_mat)
    shade_flat(cape)

    # Skull-jaw & Vendel horned helm
    make_cyl("dr_neck", 0.075, 0.075, 0.12, 8, (0, 0, 1.09), mat=bone)
    make_ico("dr_skull", 0.125, 1, (0.92, 0.96, 1.06), (0, -0.01, 1.22), mat=bone, flat=True)
    make_sphere("dr_helm_dome", 0.14, (0.98, 1.04, 0.92), (0, 0.0, 1.29), segs=10, rings=7, mat=iron, smooth=False)
    make_box("dr_helm_crest", (0.036, 0.27, 0.07), (0, 0.0, 1.40), mat=bronze, bevel=0.008)
    make_box("dr_helm_brow", (0.25, 0.055, 0.042), (0, -0.115, 1.255), mat=bronze, bevel=0.01)
    make_box("dr_nasal", (0.034, 0.05, 0.12), (0, -0.135, 1.20), mat=bronze, bevel=0.006)
    for sx in (-1, 1):
        make_sphere(f"dr_eye_{sx}", 0.022, (1, 0.8, 0.7), (sx * 0.048, -0.12, 1.225), segs=8, rings=6, mat=eye_glow)
        # Sweeping bronze horns
        h_rings = [
            ellipse_ring(sx * 0.13, 0.0, 1.31, 0.036, 0.036, 7),
            ellipse_ring(sx * 0.22, -0.02, 1.36, 0.026, 0.026, 7),
            ellipse_ring(sx * 0.26, -0.05, 1.45, 0.012, 0.012, 7),
        ]
        make_loft(f"dr_horn_{sx}", h_rings, bronze)

    # Left arm holding weathered round shield cleanly clear of torso!
    make_cyl("dr_larm", 0.06, 0.052, 0.34, 8, (-0.30, -0.07, 0.84), (math.radians(42), math.radians(-18), 0), iron)
    make_cyl("dr_shield_wood", 0.24, 0.24, 0.036, 12, (-0.36, -0.22, 0.72), (math.radians(82), math.radians(-18), math.radians(15)), leather)
    make_cyl("dr_shield_rim", 0.255, 0.255, 0.042, 12, (-0.36, -0.22, 0.72), (math.radians(82), math.radians(-18), math.radians(15)), iron)
    bool_cut(bpy.data.objects["dr_shield_rim"], make_cyl("cut", 0.22, 0.22, 0.1, 12, (-0.36, -0.22, 0.72), (math.radians(82), math.radians(-18), math.radians(15))))
    make_sphere("dr_shield_boss", 0.068, (1, 0.65, 1), (-0.37, -0.25, 0.72), segs=8, rings=6, mat=bronze, smooth=False)

    # Right arm & continuous notched greatsword swung cleanly outward!
    make_cyl("dr_rarm", 0.06, 0.052, 0.36, 8, (0.33, -0.09, 0.84), (math.radians(48), math.radians(28), 0), iron)
    make_cyl("dr_grip", 0.026, 0.026, 0.24, 7, (0.44, -0.24, 0.74), (math.radians(18), math.radians(26), 0), leather)
    make_box("dr_guard", (0.25, 0.046, 0.044), (0.46, -0.27, 0.85), (math.radians(18), math.radians(26), 0), bronze, bevel=0.008)
    # Single continuous tapered greatsword blade
    blade_rings = [
        [(0.42, -0.26, 0.87), (0.52, -0.26, 0.87), (0.52, -0.29, 0.87), (0.42, -0.29, 0.87)],
        [(0.49, -0.34, 1.16), (0.57, -0.34, 1.16), (0.57, -0.365, 1.16), (0.49, -0.365, 1.16)],
        [(0.55, -0.41, 1.44), (0.615, -0.41, 1.44), (0.615, -0.43, 1.44), (0.55, -0.43, 1.44)],
        [(0.605, -0.45, 1.62), (0.625, -0.45, 1.62), (0.625, -0.46, 1.62), (0.605, -0.46, 1.62)],
    ]
    blade = make_loft("dr_blade", blade_rings, steel)
    bool_cut(blade, make_box("notch1", (0.06, 0.08, 0.05), (0.49, -0.35, 1.17), (0, 0, 0.4)))

    ground_and_export("creature_draugr")


# =========================================================================
# 4. CREATURE: FALLEN VALKYRIE (NO plinth! NO halo disk! Layered wings!)
# =========================================================================
def build_valkyrie():
    clear_scene()
    armor = make_mat("vk_armor", (0.20, 0.22, 0.27), roughness=0.34, metallic=0.86)
    gold = make_mat("vk_gold", (0.78, 0.58, 0.22), roughness=0.28, metallic=0.9)
    cloth = make_mat("vk_cloth", (0.46, 0.14, 0.16), roughness=0.82)
    skin = make_mat("vk_skin", (0.78, 0.68, 0.62), roughness=0.68)
    wing_dark = make_mat("vk_wing_dark", (0.16, 0.18, 0.22), roughness=0.78)
    wing_tip = make_mat("vk_wing_tip", (0.74, 0.72, 0.66), roughness=0.72)
    steel = make_mat("vk_steel", (0.68, 0.73, 0.78), roughness=0.25, metallic=0.92)

    # Planted / landing greaves & flowing armored war-skirt
    for sx in (-1, 1):
        make_cyl(f"vk_leg_{sx}", 0.052, 0.064, 0.50, 8, (sx * 0.10, 0, 0.27), mat=armor)
        make_box(f"vk_boot_{sx}", (0.09, 0.15, 0.08), (sx * 0.10, -0.02, 0.04), mat=gold, bevel=0.015)
    make_cyl("vk_skirt", 0.24, 0.14, 0.34, 10, (0, 0, 0.56), mat=cloth)
    make_cyl("vk_belt", 0.15, 0.15, 0.055, 10, (0, 0, 0.72), mat=gold)
    make_cyl("vk_torso", 0.135, 0.18, 0.34, 10, (0, 0, 0.90), mat=armor)
    make_box("vk_trim", (0.16, 0.05, 0.22), (0, -0.14, 0.90), mat=gold, bevel=0.012)
    for sx in (-1, 1):
        make_sphere(f"vk_pauldron_{sx}", 0.11, (1.15, 1.0, 0.8), (sx * 0.22, 0, 1.04), segs=8, rings=6, mat=gold, smooth=False)

    # Sculpted winged helm & face
    make_ico("vk_head", 0.115, 1, (0.94, 0.96, 1.06), (0, 0, 1.22), mat=skin, flat=True)
    make_sphere("vk_helm", 0.128, (0.98, 1.03, 0.9), (0, 0.01, 1.28), segs=10, rings=7, mat=armor, smooth=False)
    make_box("vk_diadem", (0.24, 0.04, 0.045), (0, -0.105, 1.26), mat=gold, bevel=0.008)
    for sx in (-1, 1):
        make_box(f"vk_hwing_{sx}", (0.16, 0.025, 0.075), (sx * 0.17, 0.02, 1.34), (0, sx * -0.45, sx * -0.2), wing_tip, bevel=0.008)

    # Dramatic sweeping fanned Valkyrie wings (curved gracefully upward & back!)
    for sx in (-1, 1):
        make_box(f"vk_wspar_{sx}", (0.56, 0.04, 0.085), (sx * 0.34, 0.14, 1.32), (0.15, sx * -0.45, sx * 0.42), gold, bevel=0.01)
        for i in range(6):
            frac = i / 5.0
            length = 0.84 - frac * 0.34
            fx = sx * (0.28 + (1 - frac) * 0.34)
            fz = 1.42 - frac * 0.42
            fy = 0.18 + frac * 0.04 + i * 0.012
            tilt_z = sx * (0.48 - frac * 0.92)
            tilt_y = sx * (0.28 - frac * 0.1)
            fmat = wing_tip if i % 2 == 0 else wing_dark
            make_box(f"vk_feath_{sx}_{i}", (length, 0.024, 0.115), (fx, fy, fz), (0.14, tilt_y, tilt_z), fmat, bevel=0.01)

    # Left arm kite shield + Right arm tall gilded spear
    make_cyl("vk_larm", 0.048, 0.042, 0.32, 8, (-0.25, -0.05, 0.88), (0.65, -0.25, 0), armor)
    make_cyl("vk_shield", 0.22, 0.10, 0.036, 6, (-0.31, -0.19, 0.78), (1.35, -0.2, 0.25), gold)
    make_cyl("vk_rarm", 0.048, 0.042, 0.34, 8, (0.26, -0.06, 0.90), (0.78, 0.25, 0), armor)
    make_cyl("vk_shaft", 0.02, 0.02, 1.55, 7, (0.36, -0.20, 0.95), (0.15, 0.12, 0), armor)
    make_cyl("vk_tip", 0.052, 0.005, 0.32, 4, (0.45, -0.32, 1.72), (0.15, 0.12, 0), steel)

    ground_and_export("creature_fallen_valkyrie")


# =========================================================================
# 5. VIKING WARRIOR (NO plinth! `clan_tint` material for player colors!)
# =========================================================================
def build_viking():
    clear_scene()
    clan_mat = make_mat("clan_tint", srgb_to_lin("#9a3412"), roughness=0.72)
    steel = make_mat("vk_steel", (0.58, 0.62, 0.68), roughness=0.28, metallic=0.88)
    bronze = make_mat("vk_bronze", (0.72, 0.54, 0.24), roughness=0.34, metallic=0.84)
    wood = make_mat("vk_wood", (0.34, 0.21, 0.11), roughness=0.82)
    leather = make_mat("vk_leather", (0.22, 0.14, 0.08), roughness=0.84)
    skin = make_mat("vk_skin", (0.80, 0.62, 0.48), roughness=0.72)
    beard = make_mat("vk_beard", (0.52, 0.28, 0.12), roughness=0.86)

    # Sturdy boots planted flat at z=0
    for sx in (-1, 1):
        make_box(f"v_boot_{sx}", (0.115, 0.18, 0.10), (sx * 0.125, -0.02, 0.05), mat=leather, bevel=0.02)
        make_cyl(f"v_leg_{sx}", 0.068, 0.078, 0.28, 8, (sx * 0.125, 0, 0.23), mat=leather)

    # Chunky heroic miniature proportions: clan-tinted tunic & cloak!
    make_cyl("v_tunic_low", 0.215, 0.175, 0.22, 10, (0, 0, 0.42), mat=clan_mat)
    make_cyl("v_belt", 0.182, 0.182, 0.065, 10, (0, 0, 0.54), mat=leather)
    make_box("v_buckle", (0.09, 0.05, 0.065), (0, -0.17, 0.54), mat=bronze, bevel=0.01)
    make_cyl("v_torso", 0.175, 0.23, 0.34, 10, (0, 0, 0.72), mat=clan_mat)
    make_box("v_cloak", (0.38, 0.055, 0.56), (0, 0.175, 0.60), (0.14, 0, 0), clan_mat, bevel=0.018)
    for sx in (-1, 1):
        make_sphere(f"v_sh_{sx}", 0.105, (1.1, 1.0, 0.8), (sx * 0.23, 0, 0.86), segs=8, rings=6, mat=leather, smooth=False)

    # Head, full braided beard & authentic Nordic spangenhelm (NO cartoon horns!)
    make_ico("v_head", 0.135, 1, (1, 1, 1.04), (0, 0, 1.03), mat=skin, flat=True)
    make_cyl("v_beard", 0.115, 0.055, 0.18, 7, (0, -0.075, 0.94), (0.22, 0, 0), beard)
    make_sphere("v_helm", 0.15, (1.0, 1.04, 0.82), (0, 0.01, 1.11), segs=10, rings=7, mat=steel, smooth=False)
    make_cyl("v_helm_band", 0.152, 0.152, 0.038, 10, (0, 0.01, 1.06), mat=bronze)
    make_box("v_nasal", (0.036, 0.045, 0.105), (0, -0.145, 1.02), mat=steel, bevel=0.006)

    # Left arm & clan-painted Viking round shield (positioned cleanly forward of forearm!)
    make_cyl("v_larm", 0.056, 0.048, 0.26, 8, (-0.27, -0.04, 0.72), (0.70, -0.22, 0), clan_mat)
    make_cyl("v_shield_face", 0.225, 0.225, 0.04, 12, (-0.33, -0.24, 0.63), (1.44, -0.14, 0.2), clan_mat)
    rim = make_cyl("v_shield_rim", 0.244, 0.244, 0.044, 12, (-0.33, -0.24, 0.63), (1.44, -0.14, 0.2), steel)
    bool_cut(rim, make_cyl("scut", 0.205, 0.205, 0.1, 12, (-0.33, -0.24, 0.63), (1.44, -0.14, 0.2)))
    make_sphere("v_shield_boss", 0.064, (1, 0.65, 1), (-0.34, -0.27, 0.63), segs=8, rings=6, mat=bronze, smooth=False)

    # Right arm & forged bearded battle axe (grip clearly seated inside clenched hand!)
    make_cyl("v_rarm", 0.056, 0.048, 0.28, 8, (0.28, -0.06, 0.74), (0.68, 0.24, 0), clan_mat)
    make_sphere("v_rhand", 0.054, (1, 1, 1), (0.33, -0.18, 0.69), segs=8, rings=6, mat=skin, smooth=False)
    make_cyl("v_axe_haft", 0.025, 0.022, 0.76, 7, (0.34, -0.21, 0.85), (0.20, 0.12, 0), wood)
    make_box("v_axe_head", (0.04, 0.20, 0.15), (0.37, -0.31, 1.15), (0.20, 0.12, 0), steel, bevel=0.01)
    make_box("v_axe_beard", (0.035, 0.11, 0.12), (0.38, -0.37, 1.07), (0.20, 0.12, 0), steel, bevel=0.008)

    ground_and_export("viking_warrior")


# =========================================================================
# 6. RUNESTONE (NO magical disk! Calm subtle carved rune glow = 0.30!)
# =========================================================================
def build_runestone():
    clear_scene()
    granite = make_mat("rs_granite", (0.42, 0.44, 0.47), roughness=0.88)
    slate = make_mat("rs_slate", (0.28, 0.31, 0.35), roughness=0.85)
    bronze = make_mat("rs_bronze", (0.62, 0.46, 0.22), roughness=0.4, metallic=0.8)
    rune = make_mat("rs_rune", (0.26, 0.62, 0.78), roughness=0.38, emission=(0.24, 0.64, 0.82), emission_strength=0.32)

    # Natural weathered grey stone cairn base (matches ANY tile biome!)
    for i, (bx, by, br, bs) in enumerate([
        (-0.24, 0.08, 0.16, (1.1, 0.9, 0.55)),
        (0.24, -0.06, 0.15, (1.2, 0.9, 0.5)),
        (0.05, 0.22, 0.13, (1.2, 1.0, 0.45)),
        (-0.14, -0.20, 0.12, (1.1, 1.0, 0.42)),
        (0.0, 0.0, 0.28, (1.15, 0.92, 0.28)),
    ]):
        make_ico(f"rs_rock_{i}", br, 1, bs, (bx, by, br * bs[2] * 0.62), (0, 0, i * 0.9), slate if i % 2 == 0 else granite, flat=True)

    # Stepped upright Gotland monolith
    slab_rings = [
        [(-0.28, -0.10, 0.12), (0.28, -0.10, 0.12), (0.28, 0.10, 0.12), (-0.28, 0.10, 0.12)],
        [(-0.30, -0.095, 0.56), (0.30, -0.095, 0.56), (0.30, 0.095, 0.56), (-0.30, 0.095, 0.56)],
        [(-0.22, -0.08, 0.92), (0.22, -0.08, 0.92), (0.22, 0.08, 0.92), (-0.22, 0.08, 0.92)],
        [(-0.08, -0.055, 1.06), (0.08, -0.055, 1.06), (0.08, 0.055, 1.06), (-0.08, 0.055, 1.06)],
    ]
    slab = make_loft("rs_slab", slab_rings, granite)
    add_bevel(slab, 0.022, 2)

    # Calm recessed bindrune carving (front & back!)
    for sy in (-0.092, 0.092):
        make_box(f"rs_stem_{sy}", (0.036, 0.025, 0.48), (0, sy, 0.56), mat=rune, bevel=0.004)
        make_box(f"rs_arm_l_{sy}", (0.034, 0.025, 0.22), (-0.075, sy, 0.66), (0, -0.68, 0), rune, bevel=0.004)
        make_box(f"rs_arm_r_{sy}", (0.034, 0.025, 0.22), (0.075, sy, 0.66), (0, 0.68, 0), rune, bevel=0.004)
        make_box(f"rs_mid_l_{sy}", (0.03, 0.025, 0.16), (-0.06, sy, 0.46), (0, 0.68, 0), rune, bevel=0.004)
        make_box(f"rs_mid_r_{sy}", (0.03, 0.025, 0.16), (0.06, sy, 0.46), (0, -0.68, 0), rune, bevel=0.004)

    # Subtle bronze knotwork collar
    make_box("rs_collar", (0.58, 0.21, 0.055), (0, 0, 0.24), mat=bronze, bevel=0.01)

    ground_and_export("runestone")


# =========================================================================
# 7. RESOURCE: STONE (RUNE) (NO magical disk! LOW muted glow = 0.28!)
# =========================================================================
def build_resource_lore():
    clear_scene()
    rock_a = make_mat("lr_rock_a", (0.44, 0.47, 0.50), roughness=0.9)
    rock_b = make_mat("lr_rock_b", (0.31, 0.34, 0.37), roughness=0.9)
    rune = make_mat("lr_rune", (0.32, 0.64, 0.78), roughness=0.42, emission=(0.24, 0.60, 0.76), emission_strength=0.28)
    crystal = make_mat("lr_cryst", (0.42, 0.68, 0.80), roughness=0.26, metallic=0.12, emission=(0.22, 0.54, 0.70), emission_strength=0.22)

    # Neutral natural grey stone cluster base (fits grass, snow, coast, or rocks!)
    for i, (bx, by, r, sc) in enumerate([
        (0.0, 0.0, 0.26, (1.2, 1.0, 0.35)),
        (-0.22, 0.08, 0.14, (1.1, 0.9, 0.65)),
        (0.21, -0.10, 0.13, (1.0, 1.2, 0.6)),
    ]):
        make_ico(f"lr_base_{i}", r, 1, sc, (bx, by, r * sc[2] * 0.6), (0, 0, i * 1.1), rock_b if i % 2 else rock_a, flat=True)

    # Compact weathered carved standing stone (clean flat beveled crown cap!)
    slab_rings = [
        [(-0.20, -0.08, 0.06), (0.20, -0.08, 0.06), (0.20, 0.08, 0.06), (-0.20, 0.08, 0.06)],
        [(-0.22, -0.075, 0.44), (0.22, -0.075, 0.44), (0.22, 0.075, 0.44), (-0.22, 0.075, 0.44)],
        [(-0.15, -0.06, 0.74), (0.15, -0.06, 0.74), (0.15, 0.06, 0.74), (-0.15, 0.06, 0.74)],
        [(-0.06, -0.042, 0.86), (0.06, -0.042, 0.86), (0.06, 0.042, 0.86), (-0.06, 0.042, 0.86)],
    ]
    slab = make_loft("lr_slab", slab_rings, rock_a)
    add_bevel(slab, 0.018, 2)

    # Calm etched Algiz rune on front face (subtle, never harsh glow)
    make_box("lr_stem", (0.032, 0.022, 0.36), (0, -0.075, 0.46), mat=rune, bevel=0.004)
    make_box("lr_arml", (0.028, 0.022, 0.16), (-0.058, -0.075, 0.56), (0, -0.68, 0), rune, bevel=0.004)
    make_box("lr_armr", (0.028, 0.022, 0.16), (0.058, -0.075, 0.56), (0, 0.68, 0), rune, bevel=0.004)

    # Modest faceted quartz crystal shards tucked at foot
    make_cyl("lr_cryst_1", 0.06, 0.008, 0.28, 6, (0.20, -0.06, 0.20), (0.15, 0.32, 0), crystal)
    make_cyl("lr_cryst_2", 0.045, 0.006, 0.20, 6, (-0.19, -0.10, 0.14), (-0.18, -0.28, 0), crystal)

    ground_and_export("resource_lore")


# =========================================================================
# 8. FORTRESS (Large Building — 4-tower Nordic stone & slate citadel!)
# =========================================================================
def build_fortress():
    clear_scene()
    stone = make_mat("ft_stone", (0.48, 0.50, 0.52), roughness=0.88)
    stone_dark = make_mat("ft_stone_dk", (0.31, 0.34, 0.37), roughness=0.9)
    wood = make_mat("ft_wood", (0.34, 0.21, 0.11), roughness=0.84)
    roof = make_mat("ft_roof", (0.20, 0.30, 0.38), roughness=0.72)
    iron = make_mat("ft_iron", (0.14, 0.16, 0.18), roughness=0.45, metallic=0.82)
    win = make_mat("ft_win", (0.95, 0.72, 0.32), roughness=0.3, emission=(1.0, 0.68, 0.22), emission_strength=0.9)

    # Solid stepped stone plinth foundation
    make_box("ft_base", (1.28, 1.28, 0.12), (0, 0, 0.06), mat=stone_dark, bevel=0.025)

    # 4 Curtain walls with crenellated battlements
    wall_h = 0.42
    for name, sz, loc in (
        ("w_n", (0.86, 0.13, wall_h), (0, 0.44, 0.12 + wall_h/2)),
        ("w_s", (0.86, 0.13, wall_h), (0, -0.44, 0.12 + wall_h/2)),
        ("w_e", (0.13, 0.86, wall_h), (0.44, 0, 0.12 + wall_h/2)),
        ("w_w", (0.13, 0.86, wall_h), (-0.44, 0, 0.12 + wall_h/2)),
    ):
        make_box(f"ft_{name}", sz, loc, mat=stone, bevel=0.015)

    # Battlement merlons
    for i in (-0.28, -0.1, 0.1, 0.28):
        make_box(f"ft_mn_{i}", (0.1, 0.16, 0.09), (i, 0.44, 0.58), mat=stone_dark, bevel=0.01)
        if abs(i) > 0.15:
            make_box(f"ft_ms_{i}", (0.1, 0.16, 0.09), (i, -0.44, 0.58), mat=stone_dark, bevel=0.01)
        make_box(f"ft_me_{i}", (0.16, 0.1, 0.09), (0.44, i, 0.58), mat=stone_dark, bevel=0.01)
        make_box(f"ft_mw_{i}", (0.16, 0.1, 0.09), (-0.44, i, 0.58), mat=stone_dark, bevel=0.01)

    # Recessed arched front gate + timber doors + portcullis bars
    make_box("ft_gate_frame", (0.34, 0.17, 0.34), (0, -0.45, 0.29), mat=stone_dark, bevel=0.015)
    make_box("ft_gate_door", (0.22, 0.19, 0.26), (0, -0.45, 0.25), mat=wood, bevel=0.008)
    for bx in (-0.07, 0.0, 0.07):
        make_box(f"ft_bar_{bx}", (0.018, 0.20, 0.26), (bx, -0.45, 0.25), mat=iron, bevel=0.003)

    # 4 Corner watchtowers with slate-blue shingled conical roofs & iron finials
    for sx in (-1, 1):
        for sy in (-1, 1):
            tx, ty = sx * 0.46, sy * 0.46
            make_cyl(f"ft_tw_{sx}_{sy}", 0.195, 0.175, 0.72, 8, (tx, ty, 0.48), mat=stone, bevel=0.01)
            make_cyl(f"ft_band_{sx}_{sy}", 0.21, 0.21, 0.08, 8, (tx, ty, 0.81), mat=stone_dark, bevel=0.01)
            make_cyl(f"ft_roof_{sx}_{sy}", 0.255, 0.015, 0.36, 8, (tx, ty, 1.03), mat=roof)
            make_cyl(f"ft_fin_{sx}_{sy}", 0.014, 0.006, 0.16, 6, (tx, ty, 1.24), mat=iron)
            make_box(f"ft_slit_{sx}_{sy}", (0.04, 0.22, 0.1), (tx, ty, 0.62), (0, 0, math.atan2(sy, sx) + math.pi/2), win, bevel=0.002)

    # Central elevated great keep with steep pitched timber roof
    make_box("ft_keep", (0.52, 0.44, 0.68), (0, 0.04, 0.46), mat=stone, bevel=0.02)
    make_box("ft_keep_trim", (0.56, 0.48, 0.06), (0, 0.04, 0.80), mat=wood, bevel=0.01)
    kroof = make_cyl("ft_keep_roof", 0.44, 0.02, 0.44, 4, (0, 0.04, 1.05), (0, 0, math.pi / 4), roof)
    kroof.scale = (1.06, 0.9, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    make_box("ft_kwin_f", (0.08, 0.46, 0.13), (0, 0.04, 0.64), mat=win, bevel=0.004)

    ground_and_export("fortress")


# =========================================================================
# 9. FORGE (Large Building — Open smithy, chimney, furnace, anvil, trough!)
# =========================================================================
def build_forge():
    clear_scene()
    stone = make_mat("fg_stone", (0.42, 0.44, 0.46), roughness=0.9)
    stone_dk = make_mat("fg_stone_dk", (0.26, 0.28, 0.30), roughness=0.92)
    wood = make_mat("fg_wood", (0.36, 0.22, 0.12), roughness=0.84)
    wood_dk = make_mat("fg_wood_dk", (0.22, 0.13, 0.07), roughness=0.86)
    roof = make_mat("fg_roof", (0.24, 0.22, 0.20), roughness=0.82)
    iron = make_mat("fg_iron", (0.14, 0.16, 0.18), roughness=0.38, metallic=0.86)
    coal = make_mat("fg_coal", (0.98, 0.42, 0.08), roughness=0.4, emission=(1.0, 0.38, 0.06), emission_strength=1.4)
    water = make_mat("fg_water", (0.18, 0.46, 0.60), roughness=0.18, metallic=0.15)

    # Cobblestone yard platform
    make_box("fg_pad", (1.22, 1.12, 0.11), (0, 0, 0.055), mat=stone_dk, bevel=0.025)

    # Tall tapered stone forge furnace & chimney on left-back corner
    make_box("fg_furnace", (0.46, 0.44, 0.50), (-0.28, 0.24, 0.36), mat=stone, bevel=0.02)
    make_box("fg_hearth_glow", (0.24, 0.14, 0.20), (-0.28, 0.02, 0.24), mat=coal, bevel=0.02)
    chimney_rings = [
        [(-0.46, 0.08, 0.58), (-0.10, 0.08, 0.58), (-0.10, 0.44, 0.58), (-0.46, 0.44, 0.58)],
        [(-0.42, 0.12, 0.92), (-0.14, 0.12, 0.92), (-0.14, 0.40, 0.92), (-0.42, 0.40, 0.92)],
        [(-0.39, 0.15, 1.24), (-0.17, 0.15, 1.24), (-0.17, 0.37, 1.24), (-0.39, 0.37, 1.24)],
    ]
    make_loft("fg_chimney", chimney_rings, stone)
    make_box("fg_ch_cap", (0.30, 0.30, 0.07), (-0.28, 0.26, 1.26), mat=stone_dk, bevel=0.012)

    # Open-front timber workshop frame & steep Nordic gable roof
    make_box("fg_backwall", (0.94, 0.12, 0.48), (0.04, 0.38, 0.35), mat=wood, bevel=0.012)
    for px, py in ((-0.46, -0.34), (0.46, -0.34), (0.46, 0.36)):
        make_box(f"fg_post_{px}_{py}", (0.085, 0.085, 0.52), (px, py, 0.37), mat=wood_dk, bevel=0.01)
    # Pitched timber shingle roof planes
    make_box("fg_roof_l", (1.16, 0.54, 0.06), (0.0, -0.18, 0.72), (0.48, 0, 0), roof, bevel=0.01)
    make_box("fg_roof_r", (1.16, 0.54, 0.06), (0.0, 0.26, 0.72), (-0.48, 0, 0), roof, bevel=0.01)
    make_box("fg_ridge", (1.20, 0.09, 0.09), (0.0, 0.04, 0.86), mat=wood_dk, bevel=0.01)

    # Classic horned iron anvil on oak stump block
    make_cyl("fg_stump", 0.12, 0.11, 0.22, 8, (0.14, -0.12, 0.21), mat=wood)
    make_box("fg_anvil_b", (0.18, 0.11, 0.06), (0.14, -0.12, 0.34), mat=iron, bevel=0.008)
    make_box("fg_anvil_t", (0.24, 0.10, 0.085), (0.14, -0.12, 0.41), mat=iron, bevel=0.01)
    make_cyl("fg_horn", 0.042, 0.008, 0.12, 6, (0.30, -0.12, 0.42), (0, math.pi / 2, 0), iron)

    # Quenching trough & stacked firewood logs
    make_box("fg_trough", (0.26, 0.18, 0.14), (0.34, 0.16, 0.18), mat=wood_dk, bevel=0.01)
    make_box("fg_water", (0.20, 0.12, 0.04), (0.34, 0.16, 0.235), mat=water, bevel=0.005)
    for li, (lx, lz) in enumerate(((-0.08, 0.14), (-0.01, 0.14), (-0.045, 0.20))):
        make_cyl(f"fg_log_{li}", 0.036, 0.036, 0.22, 7, (lx, 0.22, lz), (math.pi/2, 0, 0.08 * li), wood)

    ground_and_export("forge")


# =========================================================================
# 10. BORDER WALL (2pt ROUGH border -> `border_wall_normal.glb`, X len ~0.54!)
#     Tall rugged oak palisade stakes + mossy fieldstone boulders
# =========================================================================
def build_border_wall_rough_visual():
    clear_scene()
    oak = make_mat("bw_oak", (0.31, 0.20, 0.11), roughness=0.88)
    oak_dk = make_mat("bw_oak_dk", (0.20, 0.13, 0.07), roughness=0.9)
    stone = make_mat("bw_stone", (0.40, 0.43, 0.45), roughness=0.92)
    moss = make_mat("bw_moss", (0.28, 0.40, 0.20), roughness=0.94)

    # Low rugged boulder base spine along X (-0.27..+0.27)
    for i, (bx, by, r, sc) in enumerate([
        (-0.20, 0.01, 0.08, (1.15, 0.9, 0.55)),
        (-0.07, -0.01, 0.085, (1.2, 0.95, 0.6)),
        (0.07, 0.015, 0.085, (1.15, 0.9, 0.58)),
        (0.20, -0.01, 0.08, (1.1, 0.9, 0.55)),
    ]):
        make_ico(f"bw_rock_{i}", r, 1, sc, (bx, by, 0.032), (0, 0, i * 0.7), stone, flat=True)

    # 9 sharpened dark-oak vertical palisade stakes (exact aligned cone tips!)
    heights = [0.24, 0.28, 0.26, 0.30, 0.27, 0.31, 0.25, 0.29, 0.24]
    for i, h in enumerate(heights):
        x = -0.24 + i * 0.06
        lean = ((i % 3) - 1) * 0.035
        tip_h = 0.075
        base_z = 0.02
        mid_z = base_z + h * 0.5
        offset_to_tip = h * 0.5 + tip_h * 0.5
        make_cyl(f"bw_stake_{i}", 0.028, 0.025, h, 6, (x, 0, mid_z), (lean, 0, 0), oak if i % 2 == 0 else oak_dk)
        make_cyl(
            f"bw_tip_{i}", 0.025, 0.004, tip_h, 6,
            (x, -math.sin(lean) * offset_to_tip, mid_z + math.cos(lean) * offset_to_tip),
            (lean, 0, 0), oak if i % 2 == 0 else oak_dk,
        )

    # Twin horizontal lashed cross-rails
    make_box("bw_rail_lo", (0.54, 0.032, 0.035), (0, 0.032, 0.11), mat=oak_dk, bevel=0.005)
    make_box("bw_rail_hi", (0.54, 0.032, 0.035), (0, -0.032, 0.20), mat=oak_dk, bevel=0.005)
    # Tiny moss patches tucked at boulder base
    make_ico("bw_moss1", 0.045, 0, (1.4, 0.9, 0.45), (-0.14, -0.05, 0.03), mat=moss, flat=True)
    make_ico("bw_moss2", 0.042, 0, (1.3, 0.8, 0.4), (0.14, 0.05, 0.03), mat=moss, flat=True)

    ground_and_export("border_wall_normal")


# =========================================================================
# 11. BORDER WALL (1pt NORMAL border -> `border_wall_rough.glb`, X len ~0.54!)
#     Low neat stacked Nordic dry-stone meadow ridge wall
# =========================================================================
def build_border_wall_normal_visual():
    clear_scene()
    stone_a = make_mat("bwr_stone_a", (0.50, 0.52, 0.53), roughness=0.9)
    stone_b = make_mat("bwr_stone_b", (0.38, 0.41, 0.43), roughness=0.92)
    cap_mat = make_mat("bwr_cap", (0.58, 0.60, 0.58), roughness=0.88)
    moss = make_mat("bwr_moss", (0.30, 0.44, 0.22), roughness=0.94)

    # Bottom course of dressed rounded meadow fieldstones (spanning X -0.27..+0.27)
    for i, (x, w, h, y) in enumerate([
        (-0.21, 0.13, 0.08, 0.0),
        (-0.08, 0.14, 0.085, 0.006),
        (0.06, 0.135, 0.082, -0.005),
        (0.20, 0.13, 0.08, 0.004),
    ]):
        make_box(f"bwr_lo_{i}", (w, 0.115, h), (x, y, h * 0.5), (0, 0, (i - 1.5) * 0.03), stone_b if i % 2 else stone_a, bevel=0.02, segs=2)

    # Second staggered stone course + flat weathered coping slabs (seated solidly with zero gap!)
    for i, (x, w) in enumerate([(-0.15, 0.145), (0.0, 0.155), (0.15, 0.145)]):
        make_box(f"bwr_hi_{i}", (w, 0.10, 0.064), (x, 0, 0.095), (0, 0, (1 - i) * 0.025), stone_a if i % 2 else stone_b, bevel=0.018, segs=2)
    for i, (x, w) in enumerate([(-0.18, 0.155), (0.0, 0.165), (0.18, 0.155)]):
        make_box(f"bwr_cap_{i}", (w, 0.118, 0.04), (x, 0, 0.136), mat=cap_mat, bevel=0.012, segs=2)

    make_ico("bwr_moss1", 0.036, 0, (1.5, 0.9, 0.45), (-0.09, -0.048, 0.13), mat=moss, flat=True)
    make_ico("bwr_moss2", 0.032, 0, (1.3, 0.85, 0.4), (0.12, 0.045, 0.09), mat=moss, flat=True)

    ground_and_export("border_wall_rough")


# =========================================================================
# 12. CAVE (BRAND-NEW! Replaces BOTH old grey stone arch ruin & old cave!)
# =========================================================================
def build_cave():
    clear_scene()
    rock_main = make_mat("cv_rock", (0.34, 0.37, 0.40), roughness=0.92)
    rock_dark = make_mat("cv_rock_dk", (0.21, 0.24, 0.27), roughness=0.94)
    void_mat = make_mat("cv_void", (0.04, 0.035, 0.04), roughness=1.0)
    moss = make_mat("cv_moss", (0.28, 0.42, 0.22), roughness=0.92)
    timber = make_mat("cv_timber", (0.30, 0.19, 0.10), roughness=0.88)
    iron = make_mat("cv_iron", (0.16, 0.18, 0.20), roughness=0.45, metallic=0.8)
    lantern = make_mat("cv_lantern", (1.0, 0.72, 0.28), roughness=0.25, emission=(1.0, 0.65, 0.22), emission_strength=1.5)

    # Layered rocky mountain cliff outcrop mound
    mound = make_ico("cv_mound", 0.56, 2, (1.18, 0.92, 0.72), (0, 0.12, 0.26), mat=rock_main, flat=True)
    # Carve flat bottom cleanly at z=0
    bool_cut(mound, make_box("cv_bot_cut", (2.4, 2.4, 1.0), (0, 0, -0.5)))
    # Carve deep arched cavern tunnel opening facing -Y (front)
    cutter_arch = make_cyl("cv_arch_cut", 0.24, 0.24, 0.85, 12, (0, -0.22, 0.22), (math.pi/2, 0, 0))
    bool_cut(mound, cutter_arch)
    bool_cut(mound, make_box("cv_door_cut", (0.48, 0.85, 0.24), (0, -0.22, 0.11)))

    # Deep dark cavern interior backing
    make_box("cv_void_back", (0.46, 0.12, 0.44), (0, 0.08, 0.20), mat=void_mat, bevel=0.0)

    # Framing mossy crag boulders & hanging stalactite teeth
    for i, (bx, by, bz, r, sc) in enumerate([
        (-0.42, -0.20, 0.14, 0.20, (1.0, 0.9, 0.85)),
        (0.42, -0.18, 0.16, 0.22, (1.05, 0.95, 0.85)),
        (-0.34, 0.18, 0.44, 0.24, (1.2, 0.9, 0.7)),
        (0.28, 0.24, 0.48, 0.22, (1.1, 1.0, 0.75)),
        (0.0, 0.22, 0.56, 0.25, (1.3, 1.0, 0.55)),
    ]):
        make_ico(f"cv_boulder_{i}", r, 1, sc, (bx, by, bz), (i * 0.3, 0, i * 0.8), rock_dark if i % 2 else rock_main, flat=True)

    for tx, tz, h in ((-0.12, 0.42, 0.13), (0.04, 0.43, 0.16), (0.14, 0.40, 0.11)):
        make_cyl(f"cv_stal_{tx}", 0.04, 0.006, h, 5, (tx, -0.22, tz), (math.pi, 0, 0), rock_dark)

    # Mossy turf crest softening top ridge
    make_ico("cv_moss_top", 0.28, 1, (1.45, 0.95, 0.32), (-0.06, 0.08, 0.58), mat=moss, flat=True)
    make_ico("cv_moss_l", 0.15, 0, (1.2, 1.0, 0.45), (-0.36, -0.10, 0.32), mat=moss, flat=True)

    # Weathered timber mine-brace frame + small warm iron lantern!
    for sx in (-1, 1):
        make_box(f"cv_post_{sx}", (0.055, 0.055, 0.42), (sx * 0.23, -0.29, 0.21), (0, sx * 0.06, 0), timber, bevel=0.008)
    make_box("cv_lintel", (0.58, 0.065, 0.06), (0, -0.29, 0.42), mat=timber, bevel=0.008)
    make_cyl("cv_l_hook", 0.008, 0.008, 0.08, 6, (0.18, -0.34, 0.37), mat=iron)
    make_box("cv_lantern", (0.065, 0.065, 0.085), (0.18, -0.34, 0.30), mat=lantern, bevel=0.008)
    make_box("cv_l_cap", (0.085, 0.085, 0.025), (0.18, -0.34, 0.348), mat=iron, bevel=0.005)

    ground_and_export("cave")


if __name__ == "__main__":
    build_wolf()
    build_bear()
    build_draugr()
    build_valkyrie()
    build_viking()
    build_runestone()
    build_resource_lore()
    build_fortress()
    build_forge()
    build_border_wall_rough_visual()
    build_border_wall_normal_visual()
    build_cave()
    print("ALL 12 BLENDER MODELS DONE!")

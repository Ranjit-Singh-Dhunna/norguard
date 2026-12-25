"""
Blender 5.3.1 r14 Detail & Ground-Up Redesign Pass (Clean Warm Matte Dorfromantik Style!)

PART A — ADD DETAILS (keeping loved silhouettes):
  - viking_warrior       : classic r12/rework-12 silhouette + rich bronze studs, brow trim,
                           mustache, beard ring, cloak clasp, belt pouch, scabbard, boot cuffs,
                           knee pads, leather-wrapped axe haft & shield plank seams/rivets!
                           (`clan_tint` material preserved exact!)
  - border_wall_normal   : warm honey-oak 1pt palisade + rear diagonal bracing struts,
                           iron foot plates & straps, brass rivets, double rope lashings,
                           grass tufts & base pebbles!
  - border_wall_rough    : clean warm blue-slate 2pt rampart + chiseled keystone arch,
                           recessed arrow slits/weep holes, forged iron tie-rod S-plates,
                           timber lintel, stepped sloped capstones, scree pebbles & moss!

PART B — COMPLETE GROUND-UP REDESIGNS (fresh iconic silhouettes, ZERO glow on stone!):
  - longhouse            : Trelleborg boat-shaped curved whaleback Mead Hall with exterior
                           curved buttress ribs, ornate twin dragon finials, side lean-to wood shed,
                           arched leaded porch & clan shields ringing the eaves!
  - runestone            : Stepped octagonal mossy terrace + pierced circular Nordic ring-monolith
                           portal stone flanked by curved standing stones (ZERO glow/particles!)
  - fortress             : Concentric octagonal Viking Ring-Fort & elevated central Broch Keep
                           with drawbridge gatehouse, shield-lined hoardings, 3 asymmetrical towers
                           & swallowtail crimson banner!
  - forge                : L-shaped open-air Dwarven/Nordic Hearth with massive arched domed stone
                           kiln chimney, twin bellows, log anvil + hot blade + tongs, sunk cooling
                           trough, weapon rack & hanging forge sign!
  - creature_wolf        : Dynamic low crouching stalking Dire Wolf with layered matte cream/silver
                           fur ruff collar, compact fierce anatomy & sweeping tail (`head_jaw`)!
  - creature_brown_bear  : Chunky charming prowling Nordic Grizzly with broad rounded chest,
                           slightly tilted expressive head, pale muzzle & 4 ivory claws/paw (`head_jaw`)!
  - creature_draugr      : Broad-shouldered Barrow Wight Jarl in wide aggressive stance with flared
                           winged-horn helm, lamellar bronze-rimmed armor, tattered cape, curved
                           runic cleaver & teardrop iron-bound burial shield (full pivots!)
  - creature_fallen_valkyrie : Graceful soaring Battle-Angel with swept-back cloak/legs, towering
                           cathedral V-arched 3-tier feathered wings, winged golden helm, double-winged
                           spear & sculpted heater shield with gold star (full pivots!)
  - resource_lore        : Natural stacked trio of flat weathered river-granite balancing cairn
                           stones + tilted rune capstone & tiny white wildflowers (ZERO glow/particles!)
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
PREVIEW_DIR = "/tmp/norguard_r14"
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


def bevel_apply(obj, width=0.012, segs=2):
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


def box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), m=None, bev=0.012, segs=2, smooth=False, parent=None):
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


def ico(name, r=0.1, scale=(1, 1, 1), loc=(0, 0, 0), rot=(0, 0, 0), subdiv=1, jitter=0.0, seed=1, m=None, smooth=False, parent=None):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdiv, radius=r, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    if jitter > 0:
        rng = random.Random(seed)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        for v in bm.verts:
            v.co *= 1.0 + rng.uniform(-jitter, jitter)
        bm.to_mesh(o.data)
        bm.free()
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


def loft(name, pts, radii, segs=14, cap=True, m=None, smooth=True, parent=None):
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
    bm.to_mesh(me)
    bm.free()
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
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    if bev > 0:
        bevel_apply(o, bev, 2)
    if m:
        o.data.materials.append(m)
    shade(o, smooth)
    return attach(o, parent)


def shield_round(name, loc, rot, radius=0.08, c1_hx="#a83834", c2_hx="#f0e2c6", parent=None):
    c1 = mat(f"ShA_{c1_hx}", c1_hx, 0.72)
    c2 = mat(f"ShB_{c2_hx}", c2_hx, 0.74)
    iron = mat("ShIron", "#5c6670", 0.42, 0.78)
    brass = mat("ShBrass", "#d8aa4e", 0.34, 0.84)
    root = pivot(name, (0, 0, 0), None)
    cyl(f"{name}_Disc", radius, radius, 0.022, 16, (0, 0, 0), (math.pi / 2, 0, 0), m=c1, bev=0.004, parent=root)
    for ang in (0, math.pi):
        box(f"{name}_Q", (radius * 0.82, 0.015, radius * 0.56), (0, -0.009, 0), (0, ang + 0.78, 0), m=c2, bev=0.002, parent=root)
    torus(f"{name}_Rim", radius, 0.011, (0, -0.002, 0), (math.pi / 2, 0, 0), smaj=16, smin=8, m=iron, parent=root)
    sphere(f"{name}_Boss", radius * 0.28, (1, 0.55, 1), (0, -0.016, 0), m=brass, parent=root)
    root.location = loc
    root.rotation_euler = rot
    return attach(root, parent)


def turf_plinth(sx=1.38, sy=1.38, octagonal=False):
    curb = mat("PlinthCurb", "#6b737a", 0.88, 0.02)
    dirt = mat("PlinthDirt", "#826242", 0.90)
    grass = mat("PlinthGrass", "#749644", 0.88)
    grass_hi = mat("PlinthHi", "#8aad52", 0.86)
    rock = mat("PlinthRock", "#989fa6", 0.86, 0.02)
    if octagonal:
        cyl("Pl_Base", sx * 0.56, sx * 0.53, 0.09, 8, (0, 0, 0.045), (0, 0, math.pi / 8), m=curb, bev=0.022)
        cyl("Pl_Dirt", sx * 0.52, sx * 0.50, 0.04, 8, (0, 0, 0.098), (0, 0, math.pi / 8), m=dirt, bev=0.014)
        cyl("Pl_Grass", sx * 0.49, sx * 0.48, 0.04, 8, (0, 0, 0.122), (0, 0, math.pi / 8), m=grass, bev=0.018)
        for i in range(4):
            a = i * math.pi / 2 + 0.4
            ico(f"Pl_Moss_{i}", 0.068, (1.2, 0.95, 0.42), (math.cos(a) * sx * 0.41, math.sin(a) * sx * 0.41, 0.148), jitter=0.18, seed=i + 3, m=grass_hi)
            ico(f"Pl_Rock_{i}", 0.055, (1.25, 0.9, 0.55), (math.cos(a + 0.25) * sx * 0.42, math.sin(a + 0.25) * sx * 0.42, 0.14), jitter=0.22, seed=i + 15, m=rock)
    else:
        box("Pl_Base", (sx, sy, 0.088), (0, 0, 0.044), m=curb, bev=0.025)
        box("Pl_Dirt", (sx - 0.06, sy - 0.06, 0.04), (0, 0, 0.098), m=dirt, bev=0.015)
        box("Pl_Grass", (sx - 0.11, sy - 0.11, 0.044), (0, 0, 0.12), m=grass, bev=0.020)
        for i, (cx, cy) in enumerate(((-sx * 0.41, -sy * 0.40), (sx * 0.41, -sy * 0.41), (-sx * 0.40, sy * 0.41), (sx * 0.40, sy * 0.40))):
            ico(f"Pl_Moss_{i}", 0.062, (1.2, 1.0, 0.42), (cx, cy, 0.148), jitter=0.18, seed=i + 1, m=grass_hi)
            ico(f"Pl_Rock_{i}", 0.052, (1.3, 0.92, 0.55), (cx * 0.88, cy * 1.02, 0.14), jitter=0.22, seed=i + 10, m=rock)
    return 0.142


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


def render(name):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    xs, ys, zs = [], [], []
    for o in meshes:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            xs.append(w.x); ys.append(w.y); zs.append(w.z)
    cx = (min(xs) + max(xs)) / 2; cy = (min(ys) + max(ys)) / 2; cz = (min(zs) + max(zs)) / 2
    rad = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)) * 0.72
    cd = bpy.data.cameras.new("Cam"); cd.lens = 45
    cam = bpy.data.objects.new("Cam", cd)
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
    bpy.context.scene.world.color = (0.28, 0.44, 0.52)
    bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"r14_{name}.png")
    bpy.ops.render.render(write_still=True)


# =====================================================================
# PART A-1: VIKING WARRIOR — Loved Silhouette + Rich Sculpted Details!
# =====================================================================
def build_viking_warrior():
    clear()
    clan = mat("clan_tint", "#9a3412", 0.72, 0.04)  # EXACT name preserved!
    steel = mat("vk_steel", "#a4b0bc", 0.30, 0.86)
    bronze = mat("vk_bronze", "#d4a64a", 0.34, 0.84)
    wood = mat("vk_wood", "#8c5b34", 0.80, 0.02)
    leather = mat("vk_leather", "#5e3c24", 0.82, 0.0)
    leather_dk = mat("vk_leather_dk", "#3f2616", 0.86, 0.0)
    skin = mat("vk_skin", "#e6c0a0", 0.68, 0.0)
    beard = mat("vk_beard", "#b0622a", 0.86, 0.0)
    fur = mat("vk_fur", "#cfc2ad", 0.88, 0.0)
    wrap = mat("vk_wrap", "#c2b398", 0.86, 0.0)

    # Sturdy boots + fur cuffs + knee pads + leather cross straps
    for sx in (-1, 1):
        box(f"v_boot_{sx}", (0.118, 0.19, 0.10), (sx * 0.125, -0.02, 0.05), m=leather_dk, bev=0.020)
        box(f"v_boot_toe_{sx}", (0.105, 0.06, 0.065), (sx * 0.125, -0.10, 0.04), m=leather, bev=0.015)
        cyl(f"v_leg_{sx}", 0.068, 0.078, 0.28, 10, (sx * 0.125, 0, 0.23), m=leather)
        torus(f"v_cuff_{sx}", 0.078, 0.016, (sx * 0.125, 0, 0.12), smaj=12, smin=6, m=fur)
        torus(f"v_wrap_{sx}", 0.074, 0.010, (sx * 0.125, 0, 0.22), smaj=12, smin=6, m=wrap)
        sphere(f"v_knee_{sx}", 0.046, (1.1, 0.65, 0.9), (sx * 0.125, -0.065, 0.30), segs=10, rings=8, m=steel, smooth=False)

    # Clan-tinted tunic + hem fur trim + broad studded belt + pouch + dagger scabbard!
    cyl("v_tunic_low", 0.22, 0.175, 0.22, 12, (0, 0, 0.42), m=clan, bev=0.008)
    torus("v_tunic_fur", 0.218, 0.022, (0, 0, 0.32), smaj=14, smin=6, m=fur)
    cyl("v_belt", 0.186, 0.186, 0.068, 12, (0, 0, 0.54), m=leather_dk)
    box("v_buckle", (0.092, 0.052, 0.068), (0, -0.175, 0.54), m=bronze, bev=0.010)
    for ang in (-0.9, -0.45, 0.45, 0.9, 2.2, -2.2):
        sphere("v_bstud", 0.012, (1, 1, 1), (math.sin(ang) * 0.192, -math.cos(ang) * 0.192, 0.54), segs=8, rings=6, m=bronze)
    # Belt pouch & leather dagger scabbard
    box("v_pouch", (0.085, 0.058, 0.088), (-0.17, -0.06, 0.46), (0, 0.12, -0.22), m=leather, bev=0.012)
    box("v_pouch_flap", (0.088, 0.022, 0.042), (-0.195, -0.068, 0.485), (0, 0.12, -0.22), m=bronze, bev=0.005)
    box("v_scab", (0.036, 0.032, 0.24), (0.18, 0.02, 0.40), (0.35, -0.18, 0), m=leather_dk, bev=0.006)
    cyl("v_hilt", 0.018, 0.014, 0.075, 8, (0.16, -0.02, 0.54), (0.35, -0.18, 0), m=bronze)

    # Heroic torso + baldric strap + cloak + embossed cloak brooches + fur shoulder mantle
    cyl("v_torso", 0.175, 0.232, 0.34, 12, (0, 0, 0.72), m=clan, bev=0.008)
    box("v_baldric", (0.062, 0.38, 0.36), (0, 0.0, 0.73), (0, 0.56, 0), m=leather_dk, bev=0.006)
    box("v_cloak", (0.39, 0.056, 0.58), (0, 0.175, 0.60), (0.14, 0, 0), m=clan, bev=0.018)
    torus("v_cloak_hem", 0.19, 0.020, (0, 0.21, 0.33), (0.14, 0, 0), smaj=12, smin=6, m=fur)
    torus("v_mantle", 0.215, 0.046, (0, 0.02, 0.88), (0.08, 0, 0), smaj=14, smin=8, m=fur)
    for sx in (-1, 1):
        sphere(f"v_sh_{sx}", 0.11, (1.12, 1.02, 0.80), (sx * 0.235, 0, 0.86), segs=10, rings=7, m=leather, smooth=False)
        sphere(f"v_sh_trim_{sx}", 0.036, (1, 0.6, 1), (sx * 0.14, -0.175, 0.85), m=bronze)

    # Head Pivot (`head_group`) — full braided beard, mustache, clasp ring & riveted spangenhelm!
    hg = pivot("head_group", (0, 0, 0.96))
    ico("v_head", 0.135, (1, 1, 1.04), (0, 0, 1.03), subdiv=1, m=skin, parent=hg)
    cyl("v_beard", 0.118, 0.052, 0.19, 8, (0, -0.075, 0.94), (0.22, 0, 0), m=beard, parent=hg)
    torus("v_beard_ring", 0.058, 0.013, (0, -0.105, 0.88), (0.22, 0, 0), smaj=10, smin=6, m=bronze, parent=hg)
    for sx in (-1, 1):
        loft(f"v_must_{sx}", [(sx * 0.015, -0.125, 0.99), (sx * 0.075, -0.118, 0.965), (sx * 0.10, -0.09, 0.93)], [0.020, 0.018, 0.010], segs=8, m=beard, parent=hg)
    sphere("v_helm", 0.152, (1.0, 1.04, 0.82), (0, 0.01, 1.11), segs=12, rings=8, m=steel, smooth=False, parent=hg)
    cyl("v_helm_band", 0.155, 0.155, 0.040, 12, (0, 0.01, 1.06), m=bronze, parent=hg)
    box("v_helm_crest", (0.028, 0.25, 0.036), (0, 0.01, 1.225), m=bronze, bev=0.006, parent=hg)
    box("v_nasal", (0.036, 0.045, 0.108), (0, -0.145, 1.02), m=steel, bev=0.006, parent=hg)
    sphere("v_nasal_rivet", 0.014, (1, 0.6, 1), (0, -0.172, 1.055), m=bronze, parent=hg)
    for ang in (-0.85, -0.4, 0.4, 0.85, 2.3, -2.3):
        sphere("v_hrivet", 0.012, (1, 1, 1), (math.sin(ang) * 0.158, 0.01 - math.cos(ang) * 0.158, 1.06), segs=6, rings=5, m=steel, parent=hg)
    for sx in (-1, 1):
        box(f"v_cheek_{sx}", (0.028, 0.092, 0.10), (sx * 0.135, -0.02, 0.99), (0, 0, sx * 0.16), m=steel, bev=0.005, parent=hg)

    # Left Arm Pivot (`left_arm_shield`) — clan-painted round shield with plank seams & rim rivets!
    la = pivot("left_arm_shield", (-0.23, 0, 0.84))
    cyl("v_larm", 0.056, 0.048, 0.26, 10, (-0.27, -0.04, 0.72), (0.70, -0.22, 0), m=clan, parent=la)
    sh = pivot("v_shield_grp", (0, 0, 0), None)
    cyl("v_shield_face", 0.228, 0.228, 0.040, 16, (0, 0, 0), (math.pi / 2, 0, 0), m=clan, bev=0.004, parent=sh)
    torus("v_shield_rim", 0.232, 0.018, (0, -0.004, 0), (math.pi / 2, 0, 0), smaj=16, smin=8, m=steel, parent=sh)
    sphere("v_shield_boss", 0.068, (1, 0.62, 1), (0, -0.022, 0), segs=10, rings=7, m=bronze, smooth=False, parent=sh)
    for px in (-0.11, 0.0, 0.11):
        box("v_sh_seam", (0.010, 0.008, 0.41 if px == 0 else 0.34), (px, -0.020, 0), m=leather_dk, parent=sh)
    for k in range(8):
        a = k * math.pi / 4
        sphere("v_sh_riv", 0.012, (1, 0.6, 1), (math.cos(a) * 0.19, -0.020, math.sin(a) * 0.19), m=bronze, parent=sh)
    sh.location = (-0.33, -0.24, 0.63)
    sh.rotation_euler = (-0.13, -0.14, 0.20)
    attach(sh, la)

    # Right Arm Pivot (`right_arm_weapon`) — wrapped haft, steel butt-cap & bearded war-axe!
    ra = pivot("right_arm_weapon", (0.23, 0, 0.84))
    cyl("v_rarm", 0.056, 0.048, 0.28, 10, (0.28, -0.06, 0.74), (0.68, 0.24, 0), m=clan, parent=ra)
    sphere("v_rhand", 0.056, (1, 1, 1), (0.33, -0.18, 0.69), segs=10, rings=7, m=skin, smooth=False, parent=ra)
    cyl("v_axe_haft", 0.025, 0.022, 0.78, 8, (0.34, -0.21, 0.86), (0.20, 0.12, 0), m=wood, parent=ra)
    cyl("v_axe_grip", 0.030, 0.030, 0.14, 8, (0.33, -0.18, 0.69), (0.20, 0.12, 0), m=leather_dk, parent=ra)
    cyl("v_axe_pommel", 0.030, 0.022, 0.055, 8, (0.32, -0.12, 0.49), (0.20, 0.12, 0), m=bronze, parent=ra)
    box("v_axe_head", (0.042, 0.21, 0.155), (0.37, -0.31, 1.16), (0.20, 0.12, 0), m=steel, bev=0.010, parent=ra)
    box("v_axe_beard", (0.036, 0.12, 0.125), (0.38, -0.38, 1.07), (0.20, 0.12, 0), m=steel, bev=0.008, parent=ra)
    box("v_axe_collar", (0.052, 0.055, 0.055), (0.37, -0.25, 1.15), (0.20, 0.12, 0), m=bronze, bev=0.006, parent=ra)

    ground_and_export("viking_warrior")
    render("viking_warrior")


# =====================================================================
# PART A-2: TIMBER PALISADE · 1pt — Rich Handcrafted Oak Fortification!
# =====================================================================
def build_wall_normal():
    clear()
    oak = mat("WNOak", "#a66d3b", 0.82)
    oak_dk = mat("WNOakDk", "#6e4422", 0.86)
    oak_lt = mat("WNOakLt", "#c28852", 0.78)
    endg = mat("WNEnd", "#e2c398", 0.80)
    iron = mat("WNIron", "#59636c", 0.42, 0.78)
    brass = mat("WNBrass", "#d8aa4e", 0.34, 0.84)
    rope = mat("WNRope", "#a8875d", 0.90)
    soil = mat("WNSoil", "#765a3a", 0.92)
    moss = mat("WNMoss", "#749644", 0.88)
    pebble = mat("WNPebble", "#929aa2", 0.86)

    box("WN_Berm", (0.63, 0.18, 0.048), (0, 0, 0.024), m=soil, bev=0.016)
    # 9 sharpened alternating oak stakes + iron collars + chamfered grain strips
    for i in range(9):
        x = -0.256 + i * 0.064
        h = 0.36 + (0.044 if i % 2 == 0 else -0.010) + ((i % 3) - 1) * 0.009
        tilt = ((i % 3) - 1) * 0.020
        m_s = oak if i % 2 == 0 else (oak_lt if i % 3 == 1 else oak_dk)
        cyl(f"WN_Stake_{i}", 0.036, 0.033, h - 0.075, 8, (x, 0, (h - 0.075) * 0.5 + 0.022), (0, tilt, 0), m=m_s, bev=0.004)
        cyl(f"WN_Tip_{i}", 0.033, 0.006, 0.088, 8, (x + tilt * 0.16, 0, h - 0.012), (0, tilt, 0), m=endg, bev=0.002)
        cyl(f"WN_Collar_{i}", 0.041, 0.041, 0.034, 8, (x, 0, 0.055), m=iron)
        if i % 2 == 0:
            box(f"WN_Grain_{i}", (0.009, 0.010, h * 0.45), (x - 0.012, -0.033, h * 0.45), (0, tilt, 0), m=oak_lt, bev=0.002)

    # Double notched oak horizontal cross-rails + forged straps + brass rivets + wood pegs
    for z in (0.115, 0.255):
        for sy in (-0.050, 0.050):
            box("WN_Rail", (0.64, 0.036, 0.054), (0, sy, z), m=oak_dk, bev=0.008)
        for rx in (-0.20, 0.0, 0.20):
            box("WN_Strap", (0.028, 0.148, 0.062), (rx, 0, z), m=iron, bev=0.004)
            for sy in (-0.077, 0.077):
                sphere("WN_Rivet", 0.010, (1, 0.65, 1), (rx, sy, z + 0.014), m=brass)
                sphere("WN_Rivet2", 0.010, (1, 0.65, 1), (rx, sy, z - 0.014), m=brass)
    # Rear diagonal bracing struts anchored into berm!
    for sx in (-0.18, 0.18):
        box("WN_Strut", (0.038, 0.038, 0.28), (sx, 0.088, 0.14), (0.48, 0, 0), m=oak_dk, bev=0.006)
        box("WN_StrutPeg", (0.048, 0.048, 0.040), (sx, 0.13, 0.024), m=iron, bev=0.005)
    # Reinforced corner end posts with iron caps + double rope lashings
    for sx in (-0.296, 0.296):
        box("WN_Post", (0.068, 0.110, 0.43), (sx, 0, 0.215), m=oak_dk, bev=0.012)
        box("WN_PostCap", (0.076, 0.118, 0.030), (sx, 0, 0.435), m=iron, bev=0.005)
        for rz in (0.11, 0.145, 0.24, 0.275):
            torus("WN_Rope", 0.054, 0.009, (sx, 0, rz), smaj=12, smin=6, m=rope)
    # Tiny mounted decorative wood plaque shield on center!
    shield_round("WN_CenterSh", (0, -0.075, 0.185), (0, 0, 0), 0.058, "#9c3b32", "#f0e2c4")
    # Moss tufts & base pebbles
    for i, (mx, my) in enumerate(((-0.17, -0.082), (0.08, 0.082), (0.21, -0.078), (-0.06, -0.085))):
        ico(f"WN_Moss_{i}", 0.030, (1.35, 0.85, 0.55), (mx, my, 0.038), jitter=0.22, seed=i + 4, m=moss)
    for i, (px, py) in enumerate(((-0.11, -0.088), (0.15, -0.084))):
        ico(f"WN_Peb_{i}", 0.024, (1.2, 0.95, 0.65), (px, py, 0.022), jitter=0.25, seed=i + 20, m=pebble)

    ground_and_export("border_wall_normal")
    render("border_wall_normal")


# =====================================================================
# PART A-3: BASALT RAMPART · 2pt — Detailed Warm Slate Stone Wall!
# =====================================================================
def build_wall_rough():
    clear()
    st = mat("WRBasalt", "#7c8791", 0.84, 0.02)
    st_lt = mat("WRBasaltLt", "#9ba5ad", 0.82, 0.02)
    st_dk = mat("WRBasaltDk", "#5d6770", 0.88, 0.02)
    mortar = mat("WRMortar", "#404850", 0.92, 0.02)
    timber = mat("WRTimber", "#7d5330", 0.82)
    iron = mat("WRIron", "#525c64", 0.42, 0.78)
    moss = mat("WRMoss", "#749644", 0.88)

    box("WR_Base", (0.64, 0.26, 0.082), (0, 0, 0.041), m=st_dk, bev=0.016)
    box("WR_Core", (0.61, 0.188, 0.34), (0, 0, 0.21), m=mortar, bev=0.010)
    rng = random.Random(2026)
    for row in range(3):
        z = 0.115 + row * 0.095
        x = -0.30 + (row % 2) * 0.055
        while x < 0.31:
            w = 0.105 + rng.uniform(-0.012, 0.018)
            if x + w * 0.5 > 0.315:
                w = max(0.06, 0.315 - x + w * 0.5)
            d = 0.218 - row * 0.010
            m_b = st_lt if rng.random() > 0.56 else (st if rng.random() > 0.25 else st_dk)
            box(f"WR_Blk_{row}_{x:.2f}", (w - 0.010, d, 0.088), (x, rng.uniform(-0.006, 0.006), z), (rng.uniform(-0.012, 0.012), rng.uniform(-0.015, 0.015), rng.uniform(-0.012, 0.012)), m=m_b, bev=0.013)
            x += w
    # Timber reinforcement lintel + chiseled keystone crest + recessed drain/arrow slits
    box("WR_Lintel", (0.48, 0.228, 0.028), (0, 0, 0.335), m=timber, bev=0.005)
    for sx in (-0.16, 0.16):
        box("WR_Slit", (0.026, 0.232, 0.072), (sx, 0, 0.22), m=mortar, bev=0.003)
    # Forged iron S-tie-rod wall plates
    for sx in (-0.21, 0.0, 0.21):
        for sy in (-0.108, 0.108):
            box("WR_Tie", (0.016, 0.016, 0.11), (sx, sy, 0.21), (0, 0.22 if sx == 0 else -0.22, 0), m=iron, bev=0.003)
            sphere("WR_TiePin", 0.012, (1, 0.6, 1), (sx, sy * 1.05, 0.21), m=iron)
    # Layered crenellated sloped capstones + central taller keystone merlon
    for i, cx in enumerate((-0.23, -0.08, 0.08, 0.23)):
        h = 0.078 if i in (0, 3) else 0.108
        box(f"WR_Cope_{i}", (0.148, 0.215, h), (cx, 0, 0.365 + h * 0.5), m=st_lt if i % 2 else st, bev=0.016)
    box("WR_Keystone", (0.095, 0.23, 0.132), (0, 0, 0.425), m=st_lt, bev=0.016)
    box("WR_Ridge", (0.63, 0.232, 0.036), (0, 0, 0.358), m=st_dk, bev=0.010)
    # Flanking buttress piers + iron clamps
    for sx in (-0.30, 0.30):
        box("WR_Pier", (0.095, 0.250, 0.43), (sx, 0, 0.215), m=st_dk, bev=0.015)
        box("WR_PierCap", (0.118, 0.272, 0.056), (sx, 0, 0.442), m=st_lt, bev=0.014)
        box("WR_Clamp", (0.045, 0.260, 0.026), (sx, 0, 0.30), m=iron, bev=0.004)
    # Base scree pebbles & seam moss
    for i, (mx, my, mz) in enumerate(((-0.15, -0.112, 0.11), (0.05, 0.110, 0.21), (0.19, -0.106, 0.33), (-0.08, -0.112, 0.05))):
        ico(f"WR_Moss_{i}", 0.036, (1.4, 0.45, 0.55), (mx, my, mz), jitter=0.22, seed=i + 4, m=moss)
    for i, (px, py) in enumerate(((-0.18, -0.145), (0.14, -0.142), (0.02, 0.148))):
        ico(f"WR_Peb_{i}", 0.028, (1.25, 0.9, 0.62), (px, py, 0.022), jitter=0.22, seed=i + 30, m=st_lt)

    ground_and_export("border_wall_rough")
    render("border_wall_rough")


# =====================================================================
# PART B-1: LONGHOUSE REDESIGN — Bowed Trelleborg Whaleback Mead Hall!
# =====================================================================
def build_longhouse():
    clear()
    z0 = turf_plinth(1.46, 1.40)
    stone = mat("LHStone", "#8f979e", 0.86)
    stone_dk = mat("LHStoneDk", "#6b737a", 0.88)
    wood = mat("LHWood", "#9c693c", 0.80)
    wood_dk = mat("LHWoodDk", "#684222", 0.84)
    wood_lt = mat("LHWoodLt", "#c28c56", 0.78)
    plaster = mat("LHPlaster", "#f0e3ca", 0.88)
    roof = mat("LHRoof", "#b04638", 0.76)
    roof_hi = mat("LHRoofHi", "#c95848", 0.74)
    roof_dk = mat("LHRoofDk", "#8a3328", 0.80)
    gold = mat("LHGold", "#e0b04e", 0.34, 0.84)
    iron = mat("LHIron", "#58626b", 0.42, 0.80)
    glow = mat("LHGlow", "#ffd078", 0.25, 0.0, emit="#ffaa38", emit_s=1.8)

    # Curved boat-hull stone base + steps
    cyl("LH_Found", 0.56, 0.54, 0.11, 14, (0, 0.02, z0 + 0.055), m=stone_dk, bev=0.018)
    box("LH_FoundMid", (1.06, 0.72, 0.11), (0, 0.02, z0 + 0.055), m=stone, bev=0.018)
    for i in range(3):
        box(f"LH_Step_{i}", (0.38 - i * 0.03, 0.12, 0.048), (0, -0.40 - i * 0.05, z0 + 0.07 - i * 0.022), m=stone_dk, bev=0.008)

    # Bowed whaleback cream-plaster & timber hall walls (exterior curved buttress ribs!)
    loft("LH_HallBody", [(-0.52, 0.02, z0 + 0.30), (-0.26, 0.02, z0 + 0.30), (0, 0.02, z0 + 0.30), (0.26, 0.02, z0 + 0.30), (0.52, 0.02, z0 + 0.30)], [(0.26, 0.20), (0.34, 0.23), (0.38, 0.25), (0.34, 0.23), (0.26, 0.20)], segs=12, m=plaster, smooth=False)
    # 5 arched exterior Trelleborg timber buttress ribs!
    for rx, scale_y in ((-0.44, 0.86), (-0.22, 0.98), (0.0, 1.04), (0.22, 0.98), (0.44, 0.86)):
        for sy in (-1, 1):
            box(f"LH_Rib_{rx}_{sy}", (0.055, 0.065, 0.44), (rx, 0.02 + sy * 0.38 * scale_y, z0 + 0.29), (sy * 0.22, 0, 0), m=wood_dk, bev=0.008)

    # Bowed whaleback curved shingled roof (lofted Viking ship hull turned upside down!)
    roof_rings = []
    for rx, wy, hz, peak in (
        (-0.62, 0.34, z0 + 0.46, z0 + 0.92),
        (-0.34, 0.48, z0 + 0.44, z0 + 1.08),
        (0.0,   0.53, z0 + 0.42, z0 + 1.14),
        (0.34,  0.48, z0 + 0.44, z0 + 1.08),
        (0.62,  0.34, z0 + 0.46, z0 + 0.92),
    ):
        roof_rings.append([(rx, 0.02 - wy, hz), (rx, 0.02 - wy * 0.56, hz + (peak - hz) * 0.62), (rx, 0.02, peak), (rx, 0.02 + wy * 0.56, hz + (peak - hz) * 0.62), (rx, 0.02 + wy, hz)])
    bm = bmesh.new()
    v_rings = [[bm.verts.new(p) for p in rg] for rg in roof_rings]
    for i in range(len(v_rings) - 1):
        for k in range(4):
            bm.faces.new((v_rings[i][k], v_rings[i][k + 1], v_rings[i + 1][k + 1], v_rings[i + 1][k]))
    bm.faces.new(list(reversed(v_rings[0])))
    bm.faces.new(v_rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("LH_WhaleRoof")
    bm.to_mesh(me); bm.free()
    ro = bpy.data.objects.new("LH_WhaleRoof", me)
    bpy.context.collection.objects.link(ro)
    ro.data.materials.append(roof); shade(ro, False)
    bevel_apply(ro, 0.014, 2)

    # Bold contrasting shingle ridge bands + carved golden prow-dragon finials!
    loft("LH_RidgeCrest", [(-0.62, 0.02, z0 + 0.94), (0, 0.02, z0 + 1.16), (0.62, 0.02, z0 + 0.94)], [0.052, 0.068, 0.052], segs=8, m=wood_dk, smooth=False)
    for rx in (-0.36, 0.0, 0.36):
        box("LH_RoofStrap", (0.045, 0.88, 0.036), (rx, 0.02, z0 + 0.78 if rx != 0 else z0 + 0.82), (0, 0, 0), m=roof_dk, bev=0.006)
    for sx in (-1, 1):
        loft(f"LH_Drag_{sx}", [(sx * 0.56, 0.02, z0 + 0.96), (sx * 0.68, 0.02, z0 + 1.08), (sx * 0.74, 0.02, z0 + 1.24), (sx * 0.68, 0.02, z0 + 1.32), (sx * 0.77, 0.02, z0 + 1.35)], [0.052, 0.042, 0.034, 0.028, 0.012], segs=10, m=gold)

    # Grand gabled front porch with arched double oak door & glowing lanterns
    box("LH_Porch", (0.40, 0.24, 0.38), (0, -0.34, z0 + 0.30), m=wood, bev=0.012)
    box("LH_Door", (0.20, 0.05, 0.28), (0, -0.455, z0 + 0.26), m=wood_dk, bev=0.008)
    for sx in (-0.18, 0.18):
        sphere("LH_Lantern", 0.030, (1, 1, 1.2), (sx, -0.49, z0 + 0.36), m=glow)
        cyl("LH_LanternCap", 0.038, 0.008, 0.032, 8, (sx, -0.49, z0 + 0.40), m=iron)
    for s in (-1, 1):
        box("LH_PorchRoof", (0.44, 0.22, 0.036), (0, -0.37 + s * 0.08, z0 + 0.54), (-s * math.radians(32), 0, 0), m=roof_hi, bev=0.006)
    # Glowing side hall windows
    for wx in (-0.30, 0.30):
        box("LH_Win", (0.12, 0.03, 0.13), (wx, -0.345, z0 + 0.32), m=glow, bev=0.003)
    # Tall dressed fieldstone hearth chimney on rear flank
    box("LH_Chimney", (0.22, 0.22, 0.56), (-0.24, 0.38, z0 + 0.88), m=stone, bev=0.016)
    box("LH_ChimCap", (0.28, 0.28, 0.065), (-0.24, 0.38, z0 + 1.17), m=stone_dk, bev=0.012)
    # Painted Viking shields lining front eaves
    for i, sx in enumerate((-0.44, -0.26, 0.26, 0.44)):
        shield_round(f"LH_Sh_{i}", (sx, -0.43, z0 + 0.48), (0.35, 0, 0), 0.056, "#b04638" if i % 2 == 0 else "#426c8c")
    # Ale barrels + woodpile beside front porch
    for i, (bx, by) in enumerate(((0.40, -0.44), (0.50, -0.36))):
        cyl(f"LH_Barrel_{i}", 0.048, 0.044, 0.13, 12, (bx, by, z0 + 0.065), m=wood_lt, bev=0.005)
        torus(f"LH_Hoop_{i}", 0.048, 0.006, (bx, by, z0 + 0.09), smaj=12, smin=6, m=iron)
    for row in range(2):
        for k in range(3 - row):
            cyl("LH_Log", 0.025, 0.025, 0.18, 8, (-0.45 + k * 0.052 + row * 0.025, -0.44, z0 + 0.025 + row * 0.042), (math.pi / 2, 0, 0), m=wood_lt)

    ground_and_export("longhouse")
    render("longhouse")


# =====================================================================
# PART B-2: RUNESTONE REDESIGN — Pierced Nordic Ring-Portal Shrine (ZERO glow!)
# =====================================================================
def build_runestone():
    clear()
    z0 = turf_plinth(1.28, 1.28, octagonal=True)
    stone = mat("RSStone", "#99a1a8", 0.86, 0.02)
    stone_lt = mat("RSStoneLt", "#b5bcc2", 0.84, 0.02)
    stone_dk = mat("RSStoneDk", "#6e767e", 0.88, 0.02)
    carved = mat("RSCarved", "#3d4850", 0.90, 0.02)
    moss = mat("RSMoss", "#729445", 0.88)
    bronze = mat("RSBronze", "#cf9f48", 0.36, 0.82)

    # Stepped octagonal altar terrace
    cyl("RS_D1", 0.48, 0.44, 0.08, 8, (0, 0, z0 + 0.04), (0, 0, math.pi / 8), m=stone_dk, bev=0.015)
    cyl("RS_D2", 0.34, 0.31, 0.07, 8, (0, 0, z0 + 0.115), (0, 0, math.pi / 8), m=stone_lt, bev=0.012)
    # Iconic Nordic pierced ring-wheel stone arch portal (ZERO glow/floating!)
    for sx in (-1, 1):
        box(f"RS_Pillar_{sx}", (0.14, 0.18, 0.62), (sx * 0.22, 0, z0 + 0.44), (0, -sx * 0.06, 0), m=stone, bev=0.018)
        box(f"RS_Base_{sx}", (0.18, 0.22, 0.10), (sx * 0.22, 0, z0 + 0.18), m=stone_dk, bev=0.012)
    # Crowned carved arch lintel + central Celtic/Nordic bronze-bound ring!
    box("RS_Lintel", (0.64, 0.22, 0.14), (0, 0, z0 + 0.80), m=stone_lt, bev=0.020)
    torus("RS_Wheel", 0.28, 0.056, (0, 0, z0 + 0.78), (math.pi / 2, 0, 0), smaj=24, smin=10, m=stone, smooth=False)
    torus("RS_WheelBronze", 0.28, 0.022, (0, -0.050, z0 + 0.78), (math.pi / 2, 0, 0), smaj=24, smin=8, m=bronze)
    # Carved cross-spokes & dark incised runes on arch faces (ZERO emission!)
    box("RS_CrossV", (0.06, 0.09, 0.50), (0, 0, z0 + 0.78), m=stone_lt, bev=0.008)
    box("RS_CrossH", (0.50, 0.09, 0.06), (0, 0, z0 + 0.78), m=stone_lt, bev=0.008)
    sphere("RS_Hub", 0.068, (1, 0.72, 1), (0, 0, z0 + 0.78), m=bronze)
    for sx in (-0.22, 0.22):
        for sy in (-0.095, 0.095):
            box("RS_Incise", (0.026, 0.015, 0.36), (sx, sy, z0 + 0.45), m=carved, bev=0.002)
            box("RS_InciseD", (0.022, 0.015, 0.12), (sx + 0.025, sy, z0 + 0.50), (0, 0.65, 0), m=carved, bev=0.002)
    # 4 low flanking curved portal boulders + sage moss cushions
    for i, a in enumerate((0.6, 2.54, 3.74, 5.68)):
        rx, ry = math.cos(a) * 0.42, math.sin(a) * 0.40
        cyl(f"RS_Bound_{i}", 0.072, 0.036, 0.28 + (i % 2) * 0.08, 6, (rx, ry, z0 + 0.18), (0.14 * math.sin(a), -0.14 * math.cos(a), a), m=stone_dk, bev=0.010)
    for i, (mx, my) in enumerate(((-0.30, -0.16), (0.28, -0.14), (0.02, 0.30))):
        ico(f"RS_Moss_{i}", 0.082, (1.25, 0.9, 0.42), (mx, my, z0 + 0.155), jitter=0.22, seed=i + 8, m=moss)

    ground_and_export("runestone")
    render("runestone")


# =====================================================================
# PART B-3: FORTRESS REDESIGN — Concentric Octagonal Ring-Fort & Broch Keep!
# =====================================================================
def build_fortress():
    clear()
    z0 = turf_plinth(1.52, 1.52, octagonal=True)
    stone = mat("FTStone", "#8f979e", 0.86, 0.02)
    stone_lt = mat("FTStoneLt", "#abb2b8", 0.84, 0.02)
    stone_dk = mat("FTStoneDk", "#68727a", 0.88, 0.02)
    slate = mat("FTSlate", "#426c8c", 0.68, 0.06)
    slate_hi = mat("FTSlateHi", "#5682a4", 0.64, 0.06)
    wood = mat("FTWood", "#94633a", 0.80)
    wood_dk = mat("FTWoodDk", "#633f22", 0.84)
    iron = mat("FTIron", "#556068", 0.42, 0.78)
    gold = mat("FTGold", "#e0b250", 0.34, 0.84)
    banner = mat("FTBanner", "#b84036", 0.80)
    glow = mat("FTGlow", "#ffc966", 0.25, 0.0, emit="#ff9e2c", emit_s=1.8)

    # Outer octagonal ring-wall + stepped foundation!
    cyl("FT_RingBase", 0.64, 0.61, 0.10, 8, (0, 0, z0 + 0.05), (0, 0, math.pi / 8), m=stone_dk, bev=0.018)
    # 8 ring-wall segments + shield-lined timber hoardings
    for i in range(8):
        ang = i * (math.pi / 4)
        if i == 6:  # front (-Y) gatehouse slot
            continue
        cx, cy = math.cos(ang) * 0.50, math.sin(ang) * 0.50
        box(f"FT_Seg_{i}", (0.14, 0.42, 0.40), (cx, cy, z0 + 0.26), (0, 0, ang), m=stone, bev=0.012)
        box(f"FT_Hoard_{i}", (0.19, 0.42, 0.09), (cx, cy, z0 + 0.48), (0, 0, ang), m=wood, bev=0.008)
        for o in (-0.12, 0.12):
            mx, my = cx + math.cos(ang) * 0.06 - math.sin(ang) * o, cy + math.sin(ang) * 0.06 + math.cos(ang) * o
            box("FT_Merl", (0.09, 0.10, 0.09), (mx, my, z0 + 0.56), (0, 0, ang), m=stone_lt, bev=0.008)
    # Front Gatehouse with drawbridge apron, iron portcullis & flaming torches!
    box("FT_Gate", (0.38, 0.26, 0.52), (0, -0.52, z0 + 0.34), m=stone_lt, bev=0.016)
    box("FT_GateCap", (0.44, 0.32, 0.065), (0, -0.52, z0 + 0.62), m=stone_dk, bev=0.012)
    box("FT_Bridge", (0.26, 0.18, 0.045), (0, -0.68, z0 + 0.06), (0.15, 0, 0), m=wood, bev=0.006)
    box("FT_Door", (0.20, 0.06, 0.28), (0, -0.64, z0 + 0.22), m=wood_dk, bev=0.006)
    for px in (-0.06, 0.0, 0.06):
        box("FT_Bar", (0.015, 0.02, 0.27), (px, -0.665, z0 + 0.22), m=iron)
    for sx in (-0.16, 0.16):
        sphere("FT_Torch", 0.032, (1, 1, 1.3), (sx, -0.66, z0 + 0.40), m=glow)

    # 3 Asymmetrical Watchtowers (distinct heroic citadel silhouette!)
    for tx, ty, th, tr in ((-0.44, -0.34, 0.66, 0.165), (0.44, -0.34, 0.56, 0.155), (0.36, 0.40, 0.74, 0.175)):
        cyl("FT_Tow", tr * 1.08, tr * 0.96, th, 12, (tx, ty, z0 + th * 0.5 + 0.06), m=stone, bev=0.012)
        cyl("FT_TowH", tr * 1.18, tr * 1.18, 0.11, 12, (tx, ty, z0 + th + 0.06), m=wood, bev=0.008)
        cyl("FT_TowR", tr * 1.48, 0.018, 0.36, 12, (tx, ty, z0 + th + 0.28), m=slate_hi if th > 0.65 else slate, bev=0.006)
        cyl("FT_Spire", 0.015, 0.005, 0.12, 8, (tx, ty, z0 + th + 0.50), m=gold)
        sphere("FT_Orb", 0.028, (1, 1, 1), (tx, ty, z0 + th + 0.55), m=gold)

    # Elevated Central Octagonal Stone Broch Keep with timber balcony & soaring spire!
    cyl("FT_Keep", 0.32, 0.28, 0.88, 8, (-0.04, 0.04, z0 + 0.52), (0, 0, math.pi / 8), m=stone_lt, bev=0.018)
    cyl("FT_Balcony", 0.35, 0.35, 0.11, 8, (-0.04, 0.04, z0 + 0.94), (0, 0, math.pi / 8), m=wood_dk, bev=0.010)
    cyl("FT_KeepRoof1", 0.40, 0.24, 0.22, 8, (-0.04, 0.04, z0 + 1.10), (0, 0, math.pi / 8), m=slate, bev=0.008)
    cyl("FT_KeepRoof2", 0.26, 0.018, 0.36, 8, (-0.04, 0.04, z0 + 1.36), (0, 0, math.pi / 8), m=slate_hi, bev=0.006)
    for a in (0.4, 1.9, 3.5, 5.0):
        box("FT_KWin", (0.055, 0.025, 0.11), (-0.04 + math.sin(a) * 0.285, 0.04 - math.cos(a) * 0.285, z0 + 0.78), (0, 0, a), m=glow, bev=0.003)
    cyl("FT_Pole", 0.015, 0.010, 0.36, 8, (-0.04, 0.04, z0 + 1.66), m=wood_dk)
    box("FT_Flag", (0.26, 0.016, 0.12), (0.09, 0.04, z0 + 1.76), (0, 0.08, 0), m=banner, bev=0.003)

    # Mounted painted shields around outer hoarding
    for i, a in enumerate((0.2, 1.4, 2.8, 3.8, 5.8)):
        shield_round(f"FT_Sh_{i}", (math.cos(a) * 0.59, math.sin(a) * 0.59, z0 + 0.46), (0, 0, a + math.pi / 2), 0.058, "#b84036" if i % 2 == 0 else "#426c8c")

    ground_and_export("fortress")
    render("fortress")


# =====================================================================
# PART B-4: FORGE REDESIGN — Domed Stone Kiln & Open-Air Smithy Pavilion!
# =====================================================================
def build_forge():
    clear()
    z0 = turf_plinth(1.38, 1.38)
    stone = mat("FGStone", "#8d959c", 0.86, 0.02)
    stone_lt = mat("FGStoneLt", "#a8afb6", 0.84, 0.02)
    stone_dk = mat("FGStoneDk", "#666e76", 0.88, 0.02)
    wood = mat("FGWood", "#9c6b3e", 0.80)
    wood_dk = mat("FGWoodDk", "#644022", 0.84)
    slate = mat("FGSlate", "#446e8e", 0.68, 0.06)
    slate_hi = mat("FGSlateHi", "#5985a8", 0.64, 0.06)
    iron = mat("FGIron", "#525c64", 0.36, 0.84)
    steel = mat("FGSteel", "#b8c4ce", 0.26, 0.90)
    gold = mat("FGGold", "#deb04c", 0.32, 0.84)
    fire = mat("FGFire", "#ff7a18", 0.2, 0.0, emit="#ff5a00", emit_s=2.6)
    ember = mat("FGEmber", "#ffd048", 0.2, 0.0, emit="#ffaa22", emit_s=2.2)
    water = mat("FGWater", "#58a8cc", 0.18, 0.06)
    coal = mat("FGCoal", "#2b3036", 0.92)

    # L-shaped flagstone patio
    box("FG_Floor", (1.12, 1.08, 0.08), (0, 0.02, z0 + 0.04), m=stone_dk, bev=0.018)

    # Iconic Massive Arched Domed Stone Kiln Furnace anchoring left-rear!
    cyl("FG_KilnBase", 0.31, 0.28, 0.44, 12, (-0.26, 0.24, z0 + 0.28), m=stone, bev=0.018)
    sphere("FG_KilnDome", 0.29, (1.0, 1.0, 0.86), (-0.26, 0.24, z0 + 0.50), segs=12, rings=8, m=stone_lt, smooth=False)
    cyl("FG_KilnFlue", 0.15, 0.11, 0.52, 8, (-0.26, 0.24, z0 + 0.94), m=stone_dk, bev=0.010)
    torus("FG_KilnRim", 0.155, 0.026, (-0.26, 0.24, z0 + 1.18), smaj=12, smin=6, m=iron)
    # Glowing hearth arch facing front-right toward the anvil!
    box("FG_FireMouth", (0.28, 0.18, 0.20), (-0.18, 0.04, z0 + 0.24), (0, 0, -0.45), m=fire, bev=0.015)
    ico("FG_Flame", 0.072, (1.0, 0.65, 1.35), (-0.18, 0.00, z0 + 0.30), jitter=0.22, seed=4, m=ember)
    # Twin leather hand bellows beside kiln
    box("FG_Bellows", (0.16, 0.09, 0.11), (-0.44, -0.02, z0 + 0.16), (0, 0, 0.35), m=wood, bev=0.010)

    # Open-air angled slate-roofed smithy pavilion on right side
    for px, py in ((0.06, -0.34), (0.46, -0.34), (0.46, 0.34), (0.06, 0.34)):
        box("FG_Post", (0.068, 0.068, 0.56), (px, py, z0 + 0.34), m=wood_dk, bev=0.008)
    box("FG_BackWall", (0.42, 0.10, 0.46), (0.26, 0.36, z0 + 0.29), m=wood, bev=0.010)
    for s in (-1, 1):
        box("FG_Roof", (0.64, 0.52, 0.040), (0.26, s * 0.20, z0 + 0.78), (-s * math.radians(36), 0, 0), m=slate_hi if s == -1 else slate, bev=0.008)
    box("FG_Ridge", (0.68, 0.070, 0.070), (0.26, 0.0, z0 + 0.96), m=wood_dk, bev=0.008)
    # Hanging iron hammer sign on front beam
    cyl("FG_SignBar", 0.012, 0.012, 0.18, 8, (0.26, -0.42, z0 + 0.62), (math.pi / 2, 0, 0), m=iron)
    sphere("FG_Lantern", 0.036, (1, 1, 1.2), (0.26, -0.48, z0 + 0.54), m=ember)

    # Heroic log anvil + hammer + glowing red-hot blade!
    cyl("FG_Stump", 0.12, 0.11, 0.17, 12, (0.14, -0.10, z0 + 0.155), m=wood, bev=0.008)
    box("FG_Anvil", (0.24, 0.10, 0.085), (0.14, -0.10, z0 + 0.28), m=iron, bev=0.010)
    cyl("FG_Horn", 0.040, 0.008, 0.11, 10, (0.30, -0.10, z0 + 0.285), (0, math.pi / 2, 0), m=steel)
    box("FG_HotBlade", (0.18, 0.032, 0.012), (0.12, -0.10, z0 + 0.33), (0, 0, 0.25), m=fire, bev=0.002)
    cyl("FG_HamHaft", 0.012, 0.012, 0.18, 8, (0.20, -0.16, z0 + 0.35), (0.35, 0.72, 0.25), m=wood)
    box("FG_HamHead", (0.062, 0.038, 0.038), (0.25, -0.12, z0 + 0.38), (0.35, 0.72, 0.25), m=steel, bev=0.004)

    # Sunk rectangular stone cooling trough filled with bright blue water
    box("FG_Trough", (0.24, 0.18, 0.16), (-0.10, -0.34, z0 + 0.15), m=stone_lt, bev=0.012)
    box("FG_Water", (0.18, 0.12, 0.03), (-0.10, -0.34, z0 + 0.225), m=water, bev=0.004)
    # Weapon rack + charcoal heap + ingots
    for i, rx in enumerate((0.18, 0.28, 0.38)):
        cyl(f"FG_Blade_{i}", 0.018, 0.006, 0.32, 6, (rx, 0.27, z0 + 0.32), (0.12, 0, 0), m=steel)
        box(f"FG_Guard_{i}", (0.068, 0.016, 0.018), (rx, 0.28, z0 + 0.20), m=gold)
    for i, (cx, cy) in enumerate(((-0.40, -0.26), (-0.30, -0.30), (-0.36, -0.18))):
        ico(f"FG_Coal_{i}", 0.056, (1.1, 1.0, 0.65), (cx, cy, z0 + 0.115), jitter=0.26, seed=i + 3, m=coal)

    ground_and_export("forge")
    render("forge")


# =====================================================================
# PART B-5: WOLF REDESIGN — Compact Stalking Dire Wolf (with `head_jaw`)!
# =====================================================================
def build_wolf():
    clear()
    fur = mat("WFur", "#858e96", 0.86)
    fur_dk = mat("WFurDk", "#566069", 0.88)
    fur_lt = mat("WFurLt", "#dfd6c5", 0.84)
    nose = mat("WNose", "#292d33", 0.34)
    eye = mat("WEye", "#f0ae32", 0.22, 0.0, emit="#e69d20", emit_s=0.35)
    fang = mat("WFang", "#f5efe2", 0.30)
    mouth = mat("WMouth", "#69282c", 0.65)

    # Compact low crouching stalking torso (length ~1.18 so ZERO wall overhang!)
    loft("WF_Body", [(0, -0.28, 0.36), (0, -0.10, 0.42), (0, 0.14, 0.38), (0, 0.34, 0.35)], [(0.135, 0.14), (0.165, 0.17), (0.125, 0.125), (0.13, 0.13)], segs=14, m=fur, smooth=True)
    # Layered matte cream/silver ruff collar flowing gracefully around shoulders
    loft("WF_Collar", [(0, -0.26, 0.36), (0, -0.34, 0.42)], [(0.165, 0.155), (0.145, 0.14)], segs=12, m=fur_lt, smooth=True)
    loft("WF_BackStripe", [(0, -0.24, 0.50), (0, 0.05, 0.51), (0, 0.30, 0.45)], [(0.09, 0.05), (0.08, 0.045), (0.055, 0.035)], segs=10, m=fur_dk, smooth=True)
    # Lowered fierce stalking neck & sculpted triangular wolf head
    loft("WF_Neck", [(0, -0.30, 0.40), (0, -0.44, 0.46)], [(0.125, 0.125), (0.105, 0.10)], segs=12, m=fur, smooth=True)
    sphere("WF_Head", 0.118, (1.0, 1.12, 0.88), (0, -0.49, 0.48), segs=14, rings=10, m=fur, smooth=True)
    for sx in (-1, 1):
        cyl("WF_Cheek", 0.058, 0.012, 0.14, 8, (sx * 0.105, -0.45, 0.46), (0.65, 0, sx * 0.90), m=fur_lt, smooth=True)
        cyl("WF_Ear", 0.042, 0.008, 0.14, 8, (sx * 0.078, -0.44, 0.60), (-0.30, sx * 0.24, 0), m=fur_dk, smooth=True)
        sphere("WF_Eye", 0.022, (1, 1, 0.85), (sx * 0.058, -0.575, 0.505), m=eye)
    loft("WF_Snout", [(0, -0.53, 0.465), (0, -0.68, 0.445)], [(0.078, 0.058), (0.042, 0.034)], segs=12, m=fur, smooth=True)
    sphere("WF_Nose", 0.028, (1.15, 0.9, 0.85), (0, -0.70, 0.458), m=nose)
    for sx in (-1, 1):
        cyl("WF_UFang", 0.010, 0.002, 0.040, 8, (sx * 0.024, -0.65, 0.415), (math.pi, 0, 0), m=fang)
    # Articulated Lower Jaw pivot (`head_jaw`)
    jaw = pivot("head_jaw", (0, -0.50, 0.42))
    loft("WF_Jaw", [(0, -0.51, 0.415), (0, -0.66, 0.395)], [(0.060, 0.030), (0.032, 0.020)], segs=10, m=fur_lt, smooth=True, parent=jaw)
    box("WF_Tongue", (0.042, 0.12, 0.014), (0, -0.59, 0.41), m=mouth, bev=0.004, parent=jaw)
    # Braced stalking legs + pale paws
    for sx in (-1, 1):
        loft("WF_FLeg", [(sx * 0.105, -0.22, 0.36), (sx * 0.105, -0.28, 0.18), (sx * 0.105, -0.32, 0.04)], [0.068, 0.046, 0.038], segs=10, m=fur_dk, smooth=True)
        sphere("WF_FPaw", 0.048, (0.95, 1.32, 0.62), (sx * 0.105, -0.35, 0.028), m=fur_lt)
        loft("WF_HLeg", [(sx * 0.105, 0.25, 0.36), (sx * 0.11, 0.33, 0.18), (sx * 0.105, 0.28, 0.04)], [0.088, 0.052, 0.038], segs=10, m=fur_dk, smooth=True)
        sphere("WF_HPaw", 0.048, (0.95, 1.32, 0.62), (sx * 0.105, 0.24, 0.028), m=fur_lt)
    # Compact sweeping curved feathered tail
    loft("WF_Tail", [(0, 0.32, 0.36), (0, 0.46, 0.40), (0, 0.60, 0.48), (0, 0.66, 0.58)], [0.062, 0.084, 0.072, 0.022], segs=12, m=fur_dk, smooth=True)

    ground_and_export("creature_wolf")
    render("creature_wolf")


# =====================================================================
# PART B-6: BROWN BEAR REDESIGN — Chunky Charming Prowling Grizzly (`head_jaw`)!
# =====================================================================
def build_brown_bear():
    clear()
    fur = mat("BRFur", "#8f5834", 0.88)
    fur_dk = mat("BRFurDk", "#603820", 0.90)
    fur_lt = mat("BRFurLt", "#d4a87c", 0.84)
    nose = mat("BRNose", "#261e1a", 0.34)
    eye = mat("BREye", "#1e1612", 0.18)
    claw = mat("BRClaw", "#f2e8d4", 0.42)
    fang = mat("BRFang", "#f4ecdc", 0.30)

    # Chunky rounded heavy-set barrel body with broad chest & charming warm cream chest bib!
    loft("BR_Body", [(0, -0.34, 0.42), (0, -0.14, 0.49), (0, 0.12, 0.45), (0, 0.36, 0.41)], [(0.22, 0.22), (0.28, 0.27), (0.26, 0.25), (0.21, 0.20)], segs=16, m=fur, smooth=True)
    sphere("BR_ChestBib", 0.17, (0.95, 0.65, 1.05), (0, -0.40, 0.40), m=fur_lt, smooth=True)
    sphere("BR_Shoulders", 0.23, (1.06, 1.15, 0.68), (0, -0.18, 0.58), m=fur_dk, smooth=True)
    # Expressive slightly tilted head-up bear face
    hg = pivot("BR_HeadPiv", (0, -0.44, 0.52))
    sphere("BR_Head", 0.175, (1.05, 1.0, 0.95), (0, -0.52, 0.56), segs=16, rings=12, m=fur, smooth=True, parent=hg)
    for sx in (-1, 1):
        sphere("BR_Ear", 0.056, (0.95, 0.65, 1.0), (sx * 0.13, -0.47, 0.70), m=fur_dk, parent=hg)
        sphere("BR_EarIn", 0.032, (0.9, 0.55, 0.9), (sx * 0.13, -0.49, 0.70), m=fur_lt, parent=hg)
        sphere("BR_Eye", 0.022, (1, 1, 1), (sx * 0.078, -0.66, 0.60), m=eye, parent=hg)
    loft("BR_Muzzle", [(0, -0.58, 0.545), (0, -0.74, 0.52)], [(0.105, 0.082), (0.068, 0.055)], segs=12, m=fur_lt, smooth=True, parent=hg)
    sphere("BR_Nose", 0.038, (1.15, 0.9, 0.85), (0, -0.76, 0.542), m=nose, parent=hg)
    for sx in (-1, 1):
        cyl("BR_UFang", 0.011, 0.002, 0.042, 8, (sx * 0.032, -0.71, 0.485), (math.pi, 0, 0), m=fang, parent=hg)
    hg.rotation_euler = (0.0, 0.0, 0.08)

    # Articulated Lower Jaw pivot (`head_jaw`)
    jaw = pivot("head_jaw", (0, -0.56, 0.49))
    loft("BR_Jaw", [(0, -0.58, 0.485), (0, -0.72, 0.465)], [(0.082, 0.042), (0.048, 0.028)], segs=10, m=fur_lt, smooth=True, parent=jaw)
    # Massive thick flat-planted padded legs + 4 ivory claws per paw!
    for sx in (-1, 1):
        loft("BR_FLeg", [(sx * 0.175, -0.24, 0.40), (sx * 0.18, -0.27, 0.20), (sx * 0.175, -0.28, 0.06)], [0.125, 0.102, 0.092], segs=12, m=fur_dk, smooth=True)
        sphere("BR_FPaw", 0.090, (1.05, 1.30, 0.62), (sx * 0.175, -0.33, 0.044), m=fur_dk)
        for cx in (-0.048, -0.016, 0.016, 0.048):
            cyl("BR_FClaw", 0.013, 0.003, 0.068, 8, (sx * 0.175 + cx, -0.44, 0.030), (math.pi / 2 + 0.16, 0, 0), m=claw)
        loft("BR_HLeg", [(sx * 0.18, 0.24, 0.40), (sx * 0.185, 0.28, 0.20), (sx * 0.18, 0.24, 0.06)], [0.135, 0.104, 0.090], segs=12, m=fur_dk, smooth=True)
        sphere("BR_HPaw", 0.090, (1.05, 1.30, 0.62), (sx * 0.18, 0.19, 0.044), m=fur_dk)
    sphere("BR_Tail", 0.065, (1, 1.1, 0.9), (0, 0.44, 0.41), m=fur_dk)

    ground_and_export("creature_brown_bear")
    render("creature_brown_bear")


# =====================================================================
# PART B-7: DRAUGR REDESIGN — Broad Barrow Wight Jarl (wide battle stance!)
# =====================================================================
def build_draugr():
    clear()
    skin = mat("DRSkin", "#7d908e", 0.82)
    iron = mat("DRIron", "#5e6973", 0.42, 0.78)
    bronze = mat("DRBronze", "#c49648", 0.36, 0.82)
    steel = mat("DRSteel", "#b4c6d0", 0.30, 0.86)
    cape = mat("DRCape", "#3f5359", 0.90)
    fur = mat("DRFur", "#5e544b", 0.90)
    leather = mat("DRLeather", "#593924", 0.84)
    cyan = mat("DRCyan", "#7ddbe8", 0.35, 0.0, emit="#7ddbe8", emit_s=0.6)

    # Wide aggressive battle stance legs
    for sx in (-1, 1):
        box("DR_Boot", (0.145, 0.23, 0.13), (sx * 0.20, -0.04, 0.065), (0, 0, sx * 0.15), m=leather, bev=0.020)
        loft("DR_Leg", [(sx * 0.20, 0, 0.12), (sx * 0.18, 0.01, 0.40), (sx * 0.15, 0, 0.66)], [0.092, 0.088, 0.112], segs=12, m=iron, smooth=True)
        box("DR_Knee", (0.12, 0.065, 0.11), (sx * 0.18, -0.09, 0.41), m=bronze, bev=0.012)
    # Tattered flowing barrow cape + lamellar bronze-rimmed armor skirt
    extrude_y("DR_Cape", [(-0.26, 1.30), (0.26, 1.30), (0.36, 0.34), (-0.36, 0.34)], 0.17, 0.22, m=cape, bev=0.014)
    cyl("DR_Skirt", 0.30, 0.22, 0.28, 12, (0, 0, 0.72), m=iron, bev=0.010)
    torus("DR_Belt", 0.23, 0.036, (0, 0, 0.86), smaj=16, smin=8, m=bronze)
    # Layered broad chest lamellar cuirass + fur mantle + spiked pauldrons
    loft("DR_Torso", [(0, 0, 0.86), (0, 0.01, 1.12), (0, 0.02, 1.32)], [(0.22, 0.17), (0.30, 0.21), (0.26, 0.18)], segs=14, m=iron, smooth=True)
    for rz in (0.98, 1.10, 1.22):
        torus("DR_Lamellar", 0.26, 0.014, (0, 0.01, rz), smaj=14, smin=6, m=bronze)
    torus("DR_Mantle", 0.28, 0.068, (0, 0.02, 1.30), (0.08, 0, 0), smaj=16, smin=8, m=fur)
    for sx in (-1, 1):
        sphere("DR_Pauldron", 0.15, (1.15, 1.05, 0.88), (sx * 0.32, 0, 1.28), m=iron, smooth=False)
        cyl("DR_Spike", 0.032, 0.006, 0.11, 6, (sx * 0.42, 0, 1.36), (0, sx * 0.82, 0), m=bronze)

    # Head Pivot (`head_group`) — flared winged-horn burial helm + braids
    hg = pivot("head_group", (0, 0, 1.36))
    sphere("DR_Head", 0.14, (0.95, 1.0, 1.08), (0, -0.01, 1.48), m=skin, smooth=True, parent=hg)
    for sx in (-1, 1):
        sphere("DR_Eye", 0.024, (1.2, 0.7, 0.8), (sx * 0.052, -0.14, 1.50), m=cyan, parent=hg)
        loft(f"DR_Braid_{sx}", [(sx * 0.05, -0.12, 1.42), (sx * 0.07, -0.14, 1.24)], [0.032, 0.016], segs=8, m=fur, parent=hg)
    sphere("DR_Helm", 0.16, (1.02, 1.06, 0.94), (0, 0, 1.56), m=iron, smooth=False, parent=hg)
    torus("DR_Crown", 0.162, 0.022, (0, 0, 1.53), smaj=16, smin=8, m=bronze, parent=hg)
    for sx in (-1, 1):
        loft(f"DR_Horn_{sx}", [(sx * 0.13, 0, 1.57), (sx * 0.27, 0.02, 1.68), (sx * 0.30, -0.04, 1.88)], [0.044, 0.030, 0.008], segs=8, m=mat("DRHorn", "#d8ccb2", 0.68), parent=hg)

    # Right Arm Pivot (`right_arm_weapon`) — massive curved runic CLEAVER/BROADSWORD!
    ra = pivot("right_arm_weapon", (-0.34, 0, 1.24))
    loft("DR_RArm", [(-0.34, 0, 1.24), (-0.44, -0.10, 1.04), (-0.48, -0.26, 0.98)], [0.082, 0.070, 0.062], segs=12, m=skin, smooth=True, parent=ra)
    cyl("DR_Grip", 0.026, 0.026, 0.28, 8, (-0.48, -0.26, 1.02), (0.14, 0, 0), m=leather, parent=ra)
    box("DR_CrossG", (0.20, 0.045, 0.045), (-0.48, -0.29, 1.16), (0.14, 0, 0), m=bronze, bev=0.008, parent=ra)
    cleaver = extrude_y("DR_Cleaver", [(-0.04, 0.0), (0.06, 0.0), (0.12, 0.56), (0.02, 0.72), (-0.06, 0.58)], -0.018, 0.018, m=steel, bev=0.006, parent=None)
    cleaver.location = (-0.48, -0.30, 1.18)
    cleaver.rotation_euler = (0.14, 0, -math.pi / 2)
    attach(cleaver, ra)

    # Left Arm Pivot (`left_arm_shield`) — cracked teardrop/kite iron-bound burial shield!
    la = pivot("left_arm_shield", (0.34, 0, 1.24))
    loft("DR_LArm", [(0.34, 0, 1.24), (0.44, -0.12, 1.05), (0.42, -0.26, 0.98)], [0.082, 0.070, 0.062], segs=12, m=skin, smooth=True, parent=la)
    kite_pts = [(0.0, 0.26), (0.20, 0.20), (0.24, 0.0), (0.16, -0.20), (0.0, -0.34), (-0.16, -0.20), (-0.24, 0.0), (-0.20, 0.20)]
    kite = extrude_y("DR_Kite", kite_pts, -0.022, 0.022, m=iron, bev=0.008, parent=None)
    kite.location = (0.44, -0.32, 0.96)
    kite.rotation_euler = (0, 0, 0.35)
    attach(kite, la)
    boss = sphere("DR_KiteBoss", 0.068, (1, 0.55, 1), (0.44, -0.35, 1.00), m=bronze, parent=None)
    attach(boss, la)

    ground_and_export("creature_draugr")
    render("creature_draugr")


# =====================================================================
# PART B-8: FALLEN VALKYRIE REDESIGN — Soaring Cathedral-Winged Battle-Angel!
# =====================================================================
def build_fallen_valkyrie():
    clear()
    armor = mat("VKArmor", "#4a5663", 0.34, 0.82)
    gold = mat("VKGold", "#e2b554", 0.28, 0.86)
    crimson = mat("VKCrimson", "#a8383f", 0.76)
    skin = mat("VKSkin", "#e2dad0", 0.64)
    hair = mat("VKHair", "#2e323c", 0.82)
    flt = mat("VKFLt", "#ece7dc", 0.72)
    fmd = mat("VKFMd", "#b0bac4", 0.76)
    fdk = mat("VKFDk", "#4d5866", 0.80)
    steel = mat("VKSteel", "#d4e2ec", 0.24, 0.88)

    # Poised soaring stance with billowing crimson sash & greaves
    for sx in (-1, 1):
        box("VK_Boot", (0.11, 0.19, 0.12), (sx * 0.12, -0.02 + sx * 0.02, 0.08), (0.18 if sx == -1 else -0.10, 0, 0), m=gold, bev=0.018)
        loft("VK_Leg", [(sx * 0.12, 0.0, 0.12), (sx * 0.11, 0.02, 0.44), (sx * 0.10, 0, 0.72)], [0.066, 0.065, 0.086], segs=12, m=armor, smooth=True)
    cyl("VK_Skirt", 0.30, 0.16, 0.40, 14, (0, 0.02, 0.70), (0.08, 0, 0), m=crimson, bev=0.012, smooth=True)
    loft("VK_Sash", [(0, 0.14, 0.84), (0, 0.28, 0.56), (0, 0.36, 0.28)], [(0.14, 0.03), (0.18, 0.03), (0.12, 0.02)], segs=10, m=crimson, smooth=True)
    loft("VK_Torso", [(0, 0, 0.88), (0, 0, 1.14), (0, 0, 1.32)], [(0.16, 0.13), (0.22, 0.16), (0.18, 0.14)], segs=14, m=armor, smooth=True)
    torus("VK_Belt", 0.17, 0.028, (0, 0, 0.89), smaj=16, smin=8, m=gold)
    for sx in (-1, 1):
        sphere("VK_Pauld", 0.125, (1.15, 1.0, 0.82), (sx * 0.24, 0, 1.28), m=gold, smooth=False)

    # Head Pivot (`head_group`) — swan-winged golden helm + flowing braided hair
    hg = pivot("head_group", (0, 0, 1.36))
    sphere("VK_Head", 0.122, (0.94, 1.0, 1.08), (0, -0.01, 1.48), m=skin, smooth=True, parent=hg)
    loft("VK_Hair", [(0, 0.08, 1.48), (0, 0.16, 1.26), (0, 0.22, 1.02)], [(0.12, 0.065), (0.14, 0.06), (0.08, 0.04)], segs=10, m=hair, smooth=True, parent=hg)
    sphere("VK_Helm", 0.138, (1.02, 1.05, 0.90), (0, 0, 1.56), m=gold, smooth=False, parent=hg)
    for sx in (-1, 1):
        hw = extrude_y(f"VK_HW_{sx}", [(0, 0), (sx * 0.22, 0.20), (sx * 0.16, 0.26), (0, 0.10)], -0.014, 0.014, m=flt, bev=0.003, parent=None)
        hw.location = (sx * 0.11, -0.01, 1.56)
        attach(hw, hg)

    # Towering Cathedral V-Arched Feathered Wings (`wing_l`, `wing_r`)!
    for sx, wname in ((-1, "wing_r"), (1, "wing_l")):
        wp = pivot(wname, (sx * 0.14, 0.12, 1.28))
        loft(f"VK_Bone_{sx}", [(sx * 0.14, 0.12, 1.28), (sx * 0.36, 0.20, 1.66), (sx * 0.72, 0.24, 1.94), (sx * 1.08, 0.18, 1.88)], [0.055, 0.045, 0.032, 0.018], segs=10, m=gold, smooth=True, parent=wp)
        for tier, count, flen, fw, zd, yoff, mf in (
            (0, 9, 0.80, 0.095, 0.12, 0.03, fdk),
            (1, 8, 0.56, 0.084, 0.05, 0.00, fmd),
            (2, 7, 0.36, 0.072, 0.00, -0.025, flt),
        ):
            for i in range(count):
                t = i / max(1, count - 1)
                fx = sx * (0.20 + t * 0.86)
                fy = 0.20 + t * 0.04 + yoff
                fz = 1.48 + t * 0.44 - zd * 0.25
                cur = flen * (0.76 + 0.34 * math.sin(t * math.pi * 0.88))
                fp = [(-fw * 0.45, 0), (fw * 0.45, 0), (fw * 0.36, -cur * 0.72), (0, -cur), (-fw * 0.36, -cur * 0.72)]
                fo = extrude_y(f"VK_F_{sx}_{tier}_{i}", fp, -0.014, 0.014, m=mf, bev=0.004, parent=None)
                fo.location = (fx, fy, fz)
                fo.rotation_euler = (0.12, -sx * (0.18 + t * 0.48), sx * 0.08)
                attach(fo, wp)

    # Right Arm + Double-Winged Gilded Spear (`right_arm_weapon`)
    ra = pivot("right_arm_weapon", (-0.26, 0, 1.24))
    loft("VK_RArm", [(-0.26, 0, 1.24), (-0.34, -0.08, 1.04), (-0.38, -0.22, 0.98)], [0.056, 0.048, 0.044], segs=10, m=armor, smooth=True, parent=ra)
    cyl("VK_Shaft", 0.018, 0.018, 2.02, 10, (-0.39, -0.22, 1.18), m=gold, parent=ra)
    cyl("VK_Tip", 0.062, 0.004, 0.36, 6, (-0.39, -0.22, 2.30), m=steel, parent=ra)
    box("VK_SpearWing", (0.24, 0.022, 0.055), (-0.39, -0.22, 2.12), m=gold, bev=0.005, parent=ra)

    # Left Arm + Sculpted Heater/Diamond Shield (`left_arm_shield`)
    la = pivot("left_arm_shield", (0.26, 0, 1.24))
    loft("VK_LArm", [(0.26, 0, 1.24), (0.34, -0.10, 1.04), (0.34, -0.22, 0.98)], [0.056, 0.048, 0.044], segs=10, m=armor, smooth=True, parent=la)
    dsh = extrude_y("VK_DShield", [(0, 0.28), (0.22, 0.04), (0, -0.28), (-0.22, 0.04)], -0.022, 0.022, m=crimson, bev=0.008, parent=None)
    dsh.location = (0.38, -0.28, 1.02)
    dsh.rotation_euler = (0, 0, 0.42)
    attach(dsh, la)
    star = ico("VK_Star", 0.072, (1.0, 0.45, 1.0), (0.38, -0.30, 1.02), m=gold, parent=None)
    attach(star, la)

    ground_and_export("creature_fallen_valkyrie")
    render("creature_fallen_valkyrie")


# =====================================================================
# PART B-9: RESOURCE: STONE (RUNE) — Charming Stacked Cairn & Wildflowers (ZERO glow!)
# =====================================================================
def build_resource_lore():
    clear()
    stone = mat("RLStone", "#939ba2", 0.86, 0.02)
    stone_lt = mat("RLStoneLt", "#b2b9c0", 0.84, 0.02)
    stone_dk = mat("RLStoneDk", "#6d757d", 0.88, 0.02)
    carved = mat("RLCarved", "#3d4850", 0.90, 0.02)
    grass = mat("RLGrass", "#749644", 0.88)
    flower = mat("RLFlower", "#f4eedc", 0.78)
    center = mat("RLCenter", "#e6b648", 0.72)

    # Low soft mossy turf patch matching cow (`resource_food`) ground scale
    ico("RL_Turf", 0.36, (1.12, 0.96, 0.16), (0, 0, 0.04), subdiv=2, jitter=0.10, seed=2, m=grass)

    # Charming stacked trio of flat weathered river-granite cairn stones!
    ico("RL_Slab1", 0.28, (1.18, 0.95, 0.34), (0, 0, 0.14), subdiv=2, jitter=0.12, seed=5, m=stone_dk)
    ico("RL_Slab2", 0.21, (1.15, 0.92, 0.34), (0.02, -0.02, 0.28), (0.04, -0.05, 0.4), subdiv=2, jitter=0.12, seed=8, m=stone)
    # Upright tilted capstone bearing a clean dark-slate carved Elder Futhark rune (ZERO glow!)
    cap = pivot("RL_CapGrp", (0, 0, 0))
    extrude_y("RL_Cap", [(-0.14, 0.30), (0.14, 0.30), (0.16, 0.56), (0.02, 0.74), (-0.15, 0.62)], -0.075, 0.075, m=stone_lt, bev=0.018, parent=cap)
    for sy in (-0.082, 0.082):
        box("RL_RStem", (0.022, 0.012, 0.28), (0, sy, 0.50), m=carved, bev=0.002, parent=cap)
        box("RL_RArmL", (0.018, 0.012, 0.11), (-0.038, sy, 0.55), (0, -0.62, 0), m=carved, bev=0.002, parent=cap)
        box("RL_RArmR", (0.018, 0.012, 0.11), (0.038, sy, 0.55), (0, 0.62, 0), m=carved, bev=0.002, parent=cap)
    cap.rotation_euler = (0.05, -0.06, 0.18)

    # Pair of natural river pebbles & tiny white Nordic wildflowers around base
    for i, (px, py, r) in enumerate(((-0.24, -0.14, 0.08), (0.22, 0.12, 0.075), (0.18, -0.18, 0.06))):
        ico(f"RL_Peb_{i}", r, (1.2, 0.9, 0.62), (px, py, r * 0.45 + 0.06), jitter=0.18, seed=i + 12, m=stone_lt if i == 1 else stone_dk)
    for fx, fy in ((-0.16, -0.24), (0.10, -0.26), (-0.26, 0.10)):
        sphere("RL_Petal", 0.022, (1, 1, 0.55), (fx, fy, 0.105), m=flower)
        sphere("RL_Bud", 0.010, (1, 1, 0.8), (fx, fy, 0.116), m=center)

    ground_and_export("resource_lore")
    render("resource_lore")


if __name__ == "__main__":
    for fn in (
        build_viking_warrior,
        build_wall_normal,
        build_wall_rough,
        build_longhouse,
        build_runestone,
        build_fortress,
        build_forge,
        build_wolf,
        build_brown_bear,
        build_draugr,
        build_fallen_valkyrie,
        build_resource_lore,
    ):
        fn()
    print("ALL_12_R14_DONE")

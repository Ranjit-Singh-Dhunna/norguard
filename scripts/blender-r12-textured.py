"""
Blender 5.3.1 r12 Textured Artisan Pass — ALL 12 Requested Norguard Assets:
  - Upgrades viking_warrior with a brand-new heroic sculpted silhouette (preserves `clan_tint` + pivots)
  - Removes ALL floating shards, glowing orbs, neon crystals & emissive pulse from `runestone` & `resource_lore`
  - Auto box-UV maps & packs 512x512 seamless PBR albedo textures directly into every GLB!
  - Renders Workbench TEXTURE contact sheet so we inspect real embedded textures visually.
"""
import bpy
import bmesh
import importlib.util
import math
import os
from mathutils import Vector

SPEC = importlib.util.spec_from_file_location("u11", os.path.join(os.path.dirname(__file__), "blender-upgrade-11.py"))
u = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(u)

TEX_DIR = "/tmp/norguard_tex"
OUT_DIR = u.OUT_DIR
PREVIEW_DIR = "/tmp/norguard_r12"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def load_tex_mat(name, tex_name, roughness=0.78, metallic=0.04, tint=None):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    tex_path = os.path.join(TEX_DIR, f"{tex_name}.png")
    img = bpy.data.images.load(tex_path, check_existing=True)
    img.pack()
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = img
    if tint is not None:
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 0.85
        mix.inputs[7].default_value = (*u.srgb(tint), 1.0)
        nt.links.new(tex_node.outputs["Color"], mix.inputs[6])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    else:
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    m.diffuse_color = (0.7, 0.7, 0.7, 1.0)
    return m


def apply_box_uv(obj, scale=1.25):
    """Fast deterministic triplanar/box UV projection so every mesh displays seamless textures cleanly."""
    if obj.type != "MESH" or not obj.data or len(obj.data.polygons) == 0:
        return
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv_layer = me.uv_layers.active.data
    for poly in me.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv_layer[li].uv = (v.x * scale, v.y * scale)
            elif ax >= ay:
                uv_layer[li].uv = (v.y * scale, v.z * scale)
            else:
                uv_layer[li].uv = (v.x * scale, v.z * scale)


# Map material name prefixes -> (texture_file, uv_scale, roughness, metallic)
MAT_TEX_RULES = [
    # Roofs
    ("LHRoof", ("red_shingles", 1.15, 0.74, 0.04)),
    ("FTSlate", ("blue_slate", 1.25, 0.64, 0.08)),
    ("FGSlate", ("blue_slate", 1.25, 0.64, 0.08)),
    # Wood
    ("LHWoodDk", ("dark_oak", 1.25, 0.84, 0.02)),
    ("FTWoodDk", ("dark_oak", 1.25, 0.84, 0.02)),
    ("FGWoodDk", ("dark_oak", 1.25, 0.84, 0.02)),
    ("WNOakDk", ("dark_oak", 1.9, 0.86, 0.02)),
    ("WNOakLt", ("oak_wood", 1.9, 0.78, 0.02)),
    ("WNOak", ("oak_wood", 1.9, 0.80, 0.02)),
    ("LHWood", ("oak_wood", 1.35, 0.78, 0.02)),
    ("FTWood", ("oak_wood", 1.35, 0.78, 0.02)),
    ("FGWood", ("oak_wood", 1.35, 0.78, 0.02)),
    # Plaster
    ("LHPlaster", ("linen_plaster", 1.2, 0.88, 0.0)),
    # Masonry & Stone
    ("FTStone", ("ashlar_stone", 1.25, 0.86, 0.03)),
    ("LHStone", ("ashlar_stone", 1.35, 0.86, 0.03)),
    ("FGStone", ("ashlar_stone", 1.35, 0.86, 0.03)),
    ("WRBasalt", ("basalt_stone", 2.1, 0.84, 0.04)),
    ("WRMortar", ("basalt_stone", 2.4, 0.94, 0.02)),
    ("RSStone", ("carved_granite", 1.15, 0.86, 0.03)),
    ("RLStone", ("carved_granite", 1.4, 0.86, 0.03)),
    ("PlinthTurf", ("mossy_turf", 1.0, 0.90, 0.0)),
    ("PlinthGrass", ("mossy_turf", 1.1, 0.90, 0.0)),
    ("PlinthCurb", ("basalt_stone", 1.1, 0.88, 0.03)),
    ("PlinthRock", ("carved_granite", 1.6, 0.88, 0.03)),
    ("RSMoss", ("mossy_turf", 1.8, 0.92, 0.0)),
    ("RLMoss", ("mossy_turf", 1.8, 0.92, 0.0)),
    ("WNMoss", ("mossy_turf", 2.5, 0.92, 0.0)),
    ("WRMoss", ("mossy_turf", 2.5, 0.92, 0.0)),
    # Creatures & Fur
    ("WFurDk", ("wolf_fur", 1.8, 0.88, 0.02)),
    ("WFurLt", ("wolf_fur", 1.8, 0.86, 0.02)),
    ("WFur", ("wolf_fur", 1.6, 0.88, 0.02)),
    ("BRFurDk", ("bear_fur", 1.8, 0.92, 0.02)),
    ("BRFurLt", ("bear_fur", 1.8, 0.88, 0.02)),
    ("BRFur", ("bear_fur", 1.5, 0.90, 0.02)),
    ("DRFur", ("bear_fur", 2.0, 0.92, 0.02)),
    ("VFur", ("bear_fur", 2.0, 0.90, 0.02)),
    # Forged Iron / Armor
    ("DRIron", ("forged_iron", 1.8, 0.42, 0.82)),
    ("VKArmor", ("forged_iron", 1.8, 0.34, 0.88)),
    ("ForgedIron", ("forged_iron", 2.0, 0.40, 0.84)),
    ("WNIron", ("forged_iron", 2.4, 0.42, 0.84)),
    ("WRIron", ("forged_iron", 2.4, 0.42, 0.84)),
    ("FTIron", ("forged_iron", 2.0, 0.40, 0.86)),
    ("FGIron", ("forged_iron", 2.0, 0.38, 0.86)),
    ("VSteel", ("forged_iron", 2.2, 0.24, 0.94)),
]


def upgrade_materials_with_textures():
    """Attaches packed seamless PBR albedo textures to scene materials (never touches `clan_tint`!)."""
    used = {}
    for m in list(bpy.data.materials):
        if m.name == "clan_tint" or not m.use_nodes:
            continue
        matched = None
        for prefix, cfg in MAT_TEX_RULES:
            if m.name.startswith(prefix):
                matched = cfg
                break
        if matched is None:
            continue
        tex_name, uv_scale, rough, metal = matched
        nt = m.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        if bsdf is None:
            continue
        # Only attach if not already textured
        if any(n.type == "TEX_IMAGE" for n in nt.nodes):
            continue
        tex_path = os.path.join(TEX_DIR, f"{tex_name}.png")
        img = bpy.data.images.load(tex_path, check_existing=True)
        img.pack()
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = img
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        used[m.name] = uv_scale

    # Box-UV project every mesh that uses a textured material
    for obj in bpy.data.objects:
        if obj.type != "MESH" or not obj.data.materials:
            continue
        m0 = obj.data.materials[0]
        if m0 and m0.name in used:
            apply_box_uv(obj, used[m0.name])


def render_textured_preview(name):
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
    bpy.context.scene.display.shading.color_type = "TEXTURE"
    bpy.context.scene.display.shading.show_cavity = True
    bpy.context.scene.render.resolution_x = 360
    bpy.context.scene.render.resolution_y = 320
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.16, 0.21, 0.25)
    bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"r12_{name}.png")
    bpy.ops.render.render(write_still=True)


def finalize(name):
    upgrade_materials_with_textures()
    u.export_glb(name)
    render_textured_preview(name)


# =====================================================================
# OVERRIDE 1: RUNESTONE — Pure Natural Carved Granite (ZERO glow/particles/floating!)
# =====================================================================
def build_runestone_natural():
    u.clear_scene()
    z0 = u.make_plinth(1.26, 1.26)
    stone = u.mat("RSStone", "#7e858c", 0.86)
    stone_lt = u.mat("RSStoneLt", "#9aa2a9", 0.82)
    stone_dk = u.mat("RSStoneDk", "#4d535a", 0.90)
    carved = u.mat("RSCarved", "#2f3a40", 0.90)  # natural dark incised slate carving (NO glow!)
    mineral = u.mat("RSMineral", "#5b6d72", 0.84)  # subtle weathered mineral pigment
    moss = u.mat("RSMoss", "#537338", 0.90)
    bronze = u.mat("RSBronze", "#b89044", 0.36, 0.82)

    # Stepped circular granite shrine dais
    u.cyl("RS_Dais1", 0.50, 0.46, 0.09, 12, (0, 0, z0 + 0.045), m=stone_dk, bevel=0.015)
    u.cyl("RS_Dais2", 0.36, 0.33, 0.08, 12, (0, 0, z0 + 0.125), m=stone, bevel=0.012)
    u.torus("RS_BronzeRing", 0.345, 0.016, (0, 0, z0 + 0.155), seg_maj=24, seg_min=8, m=bronze)

    # Heroic weathered standing monolith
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
    u.extrude_profile_y("RS_Monolith", pts, -0.13, 0.13, m=stone, bevel=0.024)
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
    u.extrude_profile_y("RS_Panel", pts_in, -0.144, 0.144, m=stone_lt, bevel=0.012)
    u.box("RS_Band", (0.61, 0.30, 0.055), (0, 0, z0 + 0.32), m=bronze, bevel=0.010)

    # Natural carved dark-slate + weathered-ochre/slate Elder Futhark knotwork (NO emission!)
    for sy in (-0.150, 0.150):
        u.box("RS_RuneStem", (0.036, 0.016, 0.68), (0, sy, z0 + 0.68), m=carved, bevel=0.004)
        u.box("RS_RuneArmL", (0.030, 0.016, 0.24), (-0.085, sy, z0 + 0.88), (0, -0.68, 0), m=carved, bevel=0.004)
        u.box("RS_RuneArmR", (0.030, 0.016, 0.24), (0.085, sy, z0 + 0.88), (0, 0.68, 0), m=carved, bevel=0.004)
        for dx, dz, ang in ((-0.062, 0.65, 0.78), (0.062, 0.65, -0.78), (-0.062, 0.53, -0.78), (0.062, 0.53, 0.78)):
            u.box("RS_RuneDia", (0.024, 0.016, 0.155), (dx, sy, z0 + dz), (0, ang, 0), m=mineral, bevel=0.003)
        u.sphere("RS_RuneDot", 0.026, (1, 0.45, 1), (0, sy, z0 + 0.37), m=carved)

    # 3 grounded standing companion boundary stones (NO floating pieces!)
    for i, ang in enumerate((0.55, 2.35, 4.15)):
        rx = math.cos(ang) * 0.43
        ry = math.sin(ang) * 0.40
        h = 0.40 + (i % 2) * 0.14
        u.cyl(f"RS_Pillar_{i}", 0.075, 0.028, h, 5, (rx, ry, z0 + h * 0.5 + 0.04), (0.12 * math.sin(ang), -0.14 * math.cos(ang), ang), m=stone_dk, bevel=0.008)

    # Natural moss pads & carved granite offering bowls (NO glowing orbs!)
    for sx in (-0.34, 0.34):
        u.ico("RS_Moss", 0.095, (1.2, 0.9, 0.45), (sx * 0.85, -0.22, z0 + 0.18), subdiv=1, jitter=0.22, seed=7 if sx > 0 else 13, m=moss)
        u.cyl("RS_BowlPed", 0.052, 0.036, 0.13, 8, (sx, -0.36, z0 + 0.11), m=stone_dk, bevel=0.004)
        u.cyl("RS_Bowl", 0.062, 0.042, 0.05, 8, (sx, -0.36, z0 + 0.19), m=stone, bevel=0.004)

    finalize("runestone")


# =====================================================================
# OVERRIDE 2: RESOURCE: STONE (RUNE) — Pure Natural Carved Cairn (ZERO glow/crystals/particles!)
# =====================================================================
def build_resource_lore_natural():
    u.clear_scene()
    stone = u.mat("RLStone", "#70777e", 0.88)
    stone_lt = u.mat("RLStoneLt", "#90979e", 0.84)
    stone_dk = u.mat("RLStoneDk", "#484f56", 0.92)
    carved = u.mat("RLCarved", "#2c363c", 0.92)
    moss = u.mat("RLMoss", "#527238", 0.90)

    # Natural mossy granite cairn base
    u.ico("RL_Mound", 0.35, (1.18, 0.96, 0.30), (0, 0, 0.08), subdiv=2, jitter=0.18, seed=4, m=stone_dk)
    u.ico("RL_Moss1", 0.19, (1.15, 0.85, 0.36), (-0.18, -0.14, 0.13), subdiv=1, jitter=0.22, seed=9, m=moss)
    u.ico("RL_Moss2", 0.16, (1.1, 0.9, 0.34), (0.20, 0.12, 0.12), subdiv=1, jitter=0.22, seed=11, m=moss)

    # Main tilted rough-hewn standing stone with subtle dark carved Elder Futhark rune (ZERO glow!)
    hero = u.pivot("RL_HeroGroup", (0, 0, 0))
    p1 = [(-0.18, 0.10), (0.18, 0.10), (0.21, 0.48), (0.10, 0.86), (-0.12, 0.80), (-0.21, 0.46)]
    u.extrude_profile_y("RL_MainShard", p1, -0.09, 0.09, m=stone, bevel=0.018, parent=hero)
    for sy in (-0.097, 0.097):
        u.box("RL_RuneStem", (0.028, 0.015, 0.42), (0.0, sy, 0.46), m=carved, bevel=0.003, parent=hero)
        u.box("RL_RuneArmR", (0.024, 0.015, 0.15), (0.052, sy, 0.54), (0, 0.62, 0), m=carved, bevel=0.003, parent=hero)
        u.box("RL_RuneArmL", (0.024, 0.015, 0.15), (-0.052, sy, 0.54), (0, -0.62, 0), m=carved, bevel=0.003, parent=hero)
        u.sphere("RL_RuneDot", 0.024, (1, 0.45, 1), (0.0, sy, 0.29), m=carved, parent=hero)
    hero.rotation_euler = (0.04, -0.08, 0.14)

    # Flanking natural rough-hewn granite stones & small stacked cairn pebbles
    u.cyl("RL_LeftStone", 0.125, 0.036, 0.56, 6, (-0.25, 0.06, 0.30), (0.12, -0.34, 0.42), m=stone_lt, bevel=0.012)
    u.cyl("RL_RightStone", 0.105, 0.032, 0.44, 5, (0.24, 0.08, 0.24), (-0.10, 0.36, -0.30), m=stone_dk, bevel=0.010)
    for i, (bx, by, bz, r) in enumerate(((0.16, -0.20, 0.14, 0.095), (-0.15, -0.22, 0.13, 0.082), (0.03, 0.22, 0.14, 0.09))):
        u.ico(f"RL_Boulder_{i}", r, (1.15, 0.92, 0.72), (bx, by, bz), subdiv=1, jitter=0.22, seed=20 + i, m=stone_lt if i == 0 else stone_dk)

    finalize("resource_lore")


# =====================================================================
# NEW: VIKING WARRIOR — Heroic High-Craft Sculpted Miniature (`clan_tint` + pivots!)
# =====================================================================
def build_viking_warrior():
    u.clear_scene()
    clan = u.mat("clan_tint", "#9a3412", 0.62, 0.06)  # Exact name preserved for 7-clan re-tinting!
    skin = u.mat("VSkin", "#e2b895", 0.58)
    beard = u.mat("VBeard", "#b46224", 0.86)
    fur = u.mat("VFur", "#6b5442", 0.92)
    leather = u.mat("VLeather", "#4a301c", 0.78)
    wood = u.mat("VWood", "#6b4222", 0.78)
    iron = u.mat("ForgedIron", "#4b545c", 0.38, 0.86)
    steel = u.mat("VSteel", "#b4c2cd", 0.22, 0.94)
    bronze = u.mat("VBronze", "#d6a648", 0.30, 0.88)
    eye = u.mat("VEye", "#1e1612", 0.15)

    # Sturdy sculpted boots, fur cuffs & wrapped Norse leg bindings
    for sx in (-1, 1):
        u.box("VW_Boot", (0.13, 0.23, 0.12), (sx * 0.14, -0.04, 0.06), m=leather, bevel=0.025)
        u.loft_tube("VW_Leg", [(sx * 0.14, 0, 0.11), (sx * 0.135, 0.01, 0.40), (sx * 0.13, 0, 0.66)], [0.088, 0.082, 0.102], segs=14, m=leather, smooth=True)
        u.torus("VW_BootCuff", 0.092, 0.022, (sx * 0.14, 0, 0.14), seg_maj=14, seg_min=8, m=fur)

    # Flared clan-tinted tunic skirt + fur trim + broad studded leather belt
    u.cyl("VW_TunicSkirt", 0.27, 0.20, 0.28, 16, (0, 0, 0.72), m=clan, bevel=0.012, smooth=True)
    u.torus("VW_SkirtFur", 0.265, 0.028, (0, 0, 0.60), seg_maj=18, seg_min=8, m=fur)
    u.torus("VW_Belt", 0.215, 0.036, (0, 0, 0.84), seg_maj=18, seg_min=8, m=leather)
    u.box("VW_Buckle", (0.095, 0.048, 0.08), (0, -0.24, 0.84), m=bronze, bevel=0.008)

    # Broad heroic chest + cross leather baldric + thick wolf-fur shoulder mantle + back cloak!
    u.loft_tube("VW_Torso", [(0, 0, 0.85), (0, 0.01, 1.10), (0, 0.02, 1.29)], [(0.20, 0.16), (0.27, 0.20), (0.23, 0.17)], segs=16, m=clan, smooth=True)
    # Flowing sculpted back cloak (clan-tinted!)
    u.extrude_profile_y(
        "VW_Cloak",
        [(-0.22, 1.28), (0.22, 1.28), (0.31, 0.42), (-0.31, 0.42)],
        0.16,
        0.21,
        m=clan,
        bevel=0.014,
    )
    u.box("VW_Baldric", (0.068, 0.41, 0.48), (0, 0.0, 1.08), (0, 0.62, 0), m=leather, bevel=0.008)
    for rz in (0.98, 1.08, 1.18):
        u.sphere("VW_Stud", 0.016, (1, 0.7, 1), (-0.09 + (rz - 0.98) * 0.9, -0.20, rz), m=bronze)
    u.torus("VW_FurMantle", 0.26, 0.072, (0, 0.02, 1.28), (0.10, 0, 0), seg_maj=18, seg_min=10, m=fur)
    for sx in (-1, 1):
        u.sphere("VW_Pauldron", 0.13, (1.12, 1.04, 0.85), (sx * 0.28, 0, 1.25), segs=14, rings=10, m=iron, smooth=True)
        u.sphere("VW_Clasp", 0.032, (1, 0.6, 1), (sx * 0.15, -0.18, 1.25), m=bronze)

    # Head Pivot (`head_group`) — expressive sculpted face, braided beard & Nordic spectacle helm!
    hg = u.pivot("head_group", (0, 0, 1.34))
    u.sphere("VW_Head", 0.135, (0.95, 1.0, 1.08), (0, -0.01, 1.46), segs=18, rings=14, m=skin, smooth=True, parent=hg)
    u.sphere("VW_Nose", 0.028, (0.9, 1.2, 0.95), (0, -0.138, 1.45), m=skin, smooth=True, parent=hg)
    for sx in (-1, 1):
        u.sphere("VW_Eye", 0.018, (1, 0.7, 1), (sx * 0.048, -0.128, 1.48), m=eye, parent=hg)
    # Full heroic braided ginger beard + mustache
    u.loft_tube("VW_Beard", [(0, -0.11, 1.42), (0, -0.14, 1.26), (0, -0.12, 1.12)], [(0.105, 0.062), (0.072, 0.048), (0.028, 0.024)], segs=12, m=beard, smooth=True, parent=hg)
    for sx in (-1, 1):
        u.loft_tube(f"VW_Mustache_{sx}", [(sx * 0.02, -0.13, 1.41), (sx * 0.09, -0.12, 1.37), (sx * 0.11, -0.09, 1.31)], [0.024, 0.022, 0.012], segs=8, m=beard, smooth=True, parent=hg)
    # Domed Nordic spangenhelm + bronze brow band + riveted steel crest + cheekplates
    u.sphere("VW_Helm", 0.152, (1.02, 1.05, 0.90), (0, 0, 1.54), segs=18, rings=12, m=iron, smooth=True, parent=hg)
    u.torus("VW_HelmRim", 0.152, 0.020, (0, 0, 1.51), seg_maj=18, seg_min=8, m=bronze, parent=hg)
    u.box("VW_HelmCrest", (0.030, 0.24, 0.045), (0, 0, 1.66), m=bronze, bevel=0.008, parent=hg)
    u.box("VW_NoseGuard", (0.028, 0.032, 0.10), (0, -0.152, 1.49), m=bronze, bevel=0.005, parent=hg)
    for sx in (-1, 1):
        u.box("VW_Cheek", (0.036, 0.10, 0.11), (sx * 0.138, -0.04, 1.43), (0, 0, sx * 0.18), m=iron, bevel=0.006, parent=hg)

    # Right Arm + Heroic Bearded Dane War-Axe (`right_arm_weapon`)
    ra = u.pivot("right_arm_weapon", (-0.30, 0, 1.22))
    u.loft_tube("VW_RArm", [(-0.30, 0, 1.22), (-0.40, -0.08, 1.03), (-0.44, -0.22, 0.95)], [0.076, 0.066, 0.058], segs=12, m=clan, smooth=True, parent=ra)
    u.sphere("VW_RFist", 0.065, (1, 1, 1), (-0.45, -0.25, 0.95), m=leather, parent=ra)
    u.cyl("VW_AxeShaft", 0.024, 0.022, 1.06, 10, (-0.45, -0.25, 1.20), (0.08, 0, 0), m=wood, bevel=0.004, parent=ra)
    axe_pts = [(0.0, 0.045), (0.20, 0.15), (0.27, 0.01), (0.19, -0.18), (0.0, -0.045)]
    axe_h = u.extrude_profile_y("VW_AxeHead", axe_pts, -0.022, 0.022, m=steel, bevel=0.006, parent=None)
    axe_h.location = (-0.45, -0.26, 1.60)
    axe_h.rotation_euler = (0.08, 0, -math.pi / 2)
    u.attach(axe_h, ra)

    # Left Arm + Curved Painted Clan-Tinted Round Shield (`left_arm_shield`)
    la = u.pivot("left_arm_shield", (0.30, 0, 1.22))
    u.loft_tube("VW_LArm", [(0.30, 0, 1.22), (0.40, -0.10, 1.04), (0.38, -0.24, 0.98)], [0.076, 0.066, 0.058], segs=12, m=clan, smooth=True, parent=la)
    sh = u.pivot("VW_Shield", (0, 0, 0), None)
    u.cyl("VW_ShBase", 0.27, 0.27, 0.026, 18, (0, 0, 0), (math.pi / 2, 0, 0), m=clan, bevel=0.005, parent=sh)
    u.torus("VW_ShRim", 0.27, 0.018, (0, -0.004, 0), (math.pi / 2, 0, 0), seg_maj=18, seg_min=8, m=iron, parent=sh)
    u.sphere("VW_ShBoss", 0.072, (1, 0.55, 1), (0, -0.020, 0), m=bronze, parent=sh)
    for k in range(8):
        ang = k * (math.pi / 4)
        u.sphere("VW_ShRivet", 0.013, (1, 0.6, 1), (math.cos(ang) * 0.22, -0.016, math.sin(ang) * 0.22), m=bronze, parent=sh)
    sh.location = (0.41, -0.28, 1.00)
    sh.rotation_euler = (0, 0, 0.42)
    u.attach(sh, la)

    finalize("viking_warrior")


if __name__ == "__main__":
    # Rebuild all 12 requested models with packed seamless PBR textures!
    for fn in (
        u.build_longhouse,
        build_runestone_natural,
        u.build_fortress,
        u.build_forge,
        build_viking_warrior,
        u.build_wolf,
        u.build_brown_bear,
        u.build_draugr,
        u.build_fallen_valkyrie,
        build_resource_lore_natural,
        u.build_wall_normal,
        u.build_wall_rough,
    ):
        if fn in (build_runestone_natural, build_resource_lore_natural, build_viking_warrior):
            fn()
        else:
            # Reuse rich u11 geometry builder, then inject packed PBR textures & re-export!
            name_map = {
                u.build_longhouse: "longhouse",
                u.build_fortress: "fortress",
                u.build_forge: "forge",
                u.build_wolf: "creature_wolf",
                u.build_brown_bear: "creature_brown_bear",
                u.build_draugr: "creature_draugr",
                u.build_fallen_valkyrie: "creature_fallen_valkyrie",
                u.build_wall_normal: "border_wall_normal",
                u.build_wall_rough: "border_wall_rough",
            }
            orig_exp = u.export_glb
            orig_prev = u.render_preview
            u.export_glb = lambda _n: None
            u.render_preview = lambda _n: None
            fn()
            u.export_glb = orig_exp
            u.render_preview = orig_prev
            finalize(name_map[fn])
    print("ALL_12_R12_DONE")

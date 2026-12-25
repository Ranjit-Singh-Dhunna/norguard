"""
Blender 5.3.1 r17 Pass:
  - REDESIGN: longhouse (Two-Story Borgund Stave Hall), fortress (Barbican + Donjon Citadel),
              forge (Stone Chimney-Hall & Knee-Braced Courtyard Smithy)
  - DETAIL:   creature_wolf (natural wild details on seamless r16 body)
              creature_draugr (rich ancient armor/rune/weapon/shield details on r16 Barrow King)
  - REDESIGN WEAPON, ARMOR & FACE (KEEPING EXACT r16 WINGS!): creature_fallen_valkyrie

Clean warm matte Dorfromantik solid-color style (zero PNG textures, zero stone FX).
All combat animation pivots preserved identically!
"""
import bpy
import importlib.util
import math
import os
from mathutils import Vector

SPEC = importlib.util.spec_from_file_location("r16", os.path.join(os.path.dirname(__file__), "blender-r16-sculpted.py"))
r16 = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(r16)

SPEC14 = importlib.util.spec_from_file_location("r14", os.path.join(os.path.dirname(__file__), "blender-r14-redesign.py"))
r14 = importlib.util.module_from_spec(SPEC14)
SPEC14.loader.exec_module(r14)

OUT_DIR = r16.OUT_DIR
PREVIEW_DIR = "/tmp/norguard_r17"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def render_custom(name, angles=(("front", 1.55, -2.0, 1.05), ("rear", -1.65, 1.95, 1.15))):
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
    bpy.context.scene.render.resolution_x = 400
    bpy.context.scene.render.resolution_y = 360
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.28, 0.44, 0.52)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 48
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    for tag, dx, dy, dz in angles:
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


# =====================================================================
# 1. LONGHOUSE REDESIGN — Two-Story Borgund Nordic Stave Great Hall!
# =====================================================================
def build_longhouse():
    r16.clear()
    z0 = r14.turf_plinth(1.48, 1.44)
    stone = r16.mat("LHStone", "#8f979e", 0.86)
    stone_dk = r16.mat("LHStoneDk", "#687078", 0.88)
    wood = r16.mat("LHWood", "#9e6b3e", 0.80)
    wood_dk = r16.mat("LHWoodDk", "#633d1f", 0.84)
    wood_lt = r16.mat("LHWoodLt", "#c48e58", 0.76)
    plaster = r16.mat("LHPlaster", "#f1e4cb", 0.88)
    roof = r16.mat("LHRoof", "#b24739", 0.74)
    roof_hi = r16.mat("LHRoofHi", "#cc5a4a", 0.72)
    roof_dk = r16.mat("LHRoofDk", "#873226", 0.78)
    gold = r16.mat("LHGold", "#e2b24e", 0.32, 0.86)
    iron = r16.mat("LHIron", "#545f68", 0.40, 0.82)
    glow = r16.mat("LHGlow", "#ffd278", 0.25, 0.0, emit="#ffa838", emit_s=1.8)

    # Raised stone podium + broad central steps + corner lantern bollards
    r16.box("LH_Podium", (1.20, 1.02, 0.12), (0, 0.02, z0 + 0.06), m=stone, bev=0.018)
    for i in range(3):
        r16.box(f"LH_Step_{i}", (0.44 - i * 0.04, 0.12, 0.048), (0, -0.50 - i * 0.045, z0 + 0.07 - i * 0.022), m=stone_dk, bev=0.008)
    for sx in (-0.30, 0.30):
        r16.box("LH_Bollard", (0.072, 0.072, 0.22), (sx, -0.54, z0 + 0.11), m=stone_dk, bev=0.008)
        r16.sphere("LH_BolGlow", 0.030, (1, 1, 1.15), (sx, -0.54, z0 + 0.25), m=glow)

    # Lower stave-hall level (vertical dark oak corner posts + cream plaster panels!)
    r16.box("LH_Lower", (1.02, 0.78, 0.36), (0, 0.05, z0 + 0.30), m=plaster, bev=0.012)
    for sx in (-0.50, -0.18, 0.18, 0.50):
        for sy in (-0.34, 0.44):
            r16.box("LH_Post", (0.062, 0.062, 0.40), (sx, sy, z0 + 0.31), m=wood_dk, bev=0.008)
    for sy in (-0.08, 0.18):
        for sx in (-0.51, 0.51):
            r16.box("LH_SPost", (0.042, 0.042, 0.36), (sx, sy, z0 + 0.30), m=wood_dk, bev=0.005)
    # Rear glowing window so back view feels alive
    r16.box("LH_RearWin", (0.20, 0.03, 0.14), (0.14, 0.442, z0 + 0.30), m=glow, bev=0.003)
    r16.box("LH_RearWinM", (0.016, 0.04, 0.15), (0.14, 0.45, z0 + 0.30), m=wood_dk)
    # Front covered veranda colonnade
    r16.box("LH_VerandaDeck", (1.06, 0.22, 0.05), (0, -0.40, z0 + 0.145), m=wood_lt, bev=0.006)
    for sx in (-0.46, -0.22, 0.22, 0.46):
        r16.cyl("LH_Col", 0.032, 0.028, 0.34, 10, (sx, -0.47, z0 + 0.33), m=wood_dk, bev=0.004)
    # Carved double oak entry door + glowing windows
    r16.box("LH_Door", (0.24, 0.05, 0.28), (0, -0.34, z0 + 0.26), m=wood_dk, bev=0.008)
    r16.box("LH_DoorArch", (0.30, 0.06, 0.06), (0, -0.35, z0 + 0.40), m=wood_lt, bev=0.008)
    for wx in (-0.34, 0.34):
        r16.box("LH_Win", (0.14, 0.03, 0.14), (wx, -0.348, z0 + 0.32), m=glow, bev=0.003)
        r16.box("LH_WinM", (0.016, 0.04, 0.15), (wx, -0.356, z0 + 0.32), m=wood_dk)
    # Clean watertight hipped wrap-around skirt roof (zero overlapping corner wedges!)
    import bmesh
    bm = bmesh.new()
    oy, ox_e, oy_e, ix, iy, z_e, z_t = 0.05, 0.64, 0.56, 0.36, 0.26, z0 + 0.41, z0 + 0.60
    outer_b = [bm.verts.new((-ox_e, oy - oy_e, z_e)), bm.verts.new((ox_e, oy - oy_e, z_e)), bm.verts.new((ox_e, oy + oy_e, z_e)), bm.verts.new((-ox_e, oy + oy_e, z_e))]
    inner_t = [bm.verts.new((-ix, oy - iy, z_t)), bm.verts.new((ix, oy - iy, z_t)), bm.verts.new((ix, oy + iy, z_t)), bm.verts.new((-ix, oy + iy, z_t))]
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((outer_b[i], outer_b[j], inner_t[j], inner_t[i]))
    bm.faces.new(inner_t)
    bm.faces.new(list(reversed(outer_b)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    sk_me = bpy.data.meshes.new("LH_SkirtHip")
    bm.to_mesh(sk_me); bm.free()
    sk_obj = bpy.data.objects.new("LH_SkirtHip", sk_me)
    bpy.context.collection.objects.link(sk_obj)
    sk_obj.data.materials.append(roof)
    r16.bevel_obj(sk_obj, 0.008, 2)
    r16.shade(sk_obj, False)
    # Crisp mitered corner hip ridge beams
    for sx in (-1, 1):
        for sy in (-1, 1):
            r16.loft(f"LH_Hip_{sx}_{sy}", [(sx * ix, oy + sy * iy, z_t + 0.008), (sx * ox_e, oy + sy * oy_e, z_e + 0.008)], [0.022, 0.020], segs=6, m=wood_dk)
    # Painted fascia trim under front/back eaves
    r16.box("LH_FasciaF", (1.28, 0.036, 0.05), (0, oy - oy_e, z_e - 0.008), m=wood_dk, bev=0.005)
    r16.box("LH_FasciaB", (1.28, 0.036, 0.05), (0, oy + oy_e, z_e - 0.008), m=wood_dk, bev=0.005)

    # Tall Second-Story Stave Clerestory rising heroically above lower roof!
    r16.box("LH_Upper", (0.72, 0.52, 0.40), (0, 0.06, z0 + 0.72), m=wood, bev=0.014)
    for sx in (-0.35, 0.0, 0.35):
        r16.box("LH_UPost", (0.052, 0.56, 0.42), (sx, 0.06, z0 + 0.72), m=wood_dk, bev=0.006)
    # Glowing round leaded rose-window in upper front wall & gable sides
    r16.cyl("LH_Rose", 0.088, 0.088, 0.04, 14, (0, -0.205, z0 + 0.76), (math.pi / 2, 0, 0), m=glow)
    r16.torus("LH_RoseRim", 0.092, 0.016, (0, -0.22, z0 + 0.76), (math.pi / 2, 0, 0), smaj=14, smin=6, m=gold)
    # Steep upper Borgund A-frame terracotta roof + solid gables!
    for sx in (-1, 1):
        r16.extrude_y(f"LH_Gable_{sx}", [(-0.26, 0), (0.26, 0), (0, 0.46)], -0.028, 0.028, m=wood_dk, bev=0.006).location = (sx * 0.36, 0.06, z0 + 0.90)
        bpy.data.objects[f"LH_Gable_{sx}"].rotation_euler = (0, 0, math.pi / 2)
    for s in (-1, 1):
        r16.box(f"LH_URoof_{s}", (0.88, 0.56, 0.048), (0, 0.06 + s * 0.21, z0 + 1.08), (-s * math.radians(52), 0, 0), m=roof_hi if s == -1 else roof, bev=0.008)
    r16.box("LH_URidge", (0.94, 0.075, 0.075), (0, 0.06, z0 + 1.30), m=wood_dk, bev=0.010)
    # Crossed golden Borgund dragon-head finials on BOTH roof ends!
    for sx in (-1, 1):
        r16.loft(f"LH_Drag_{sx}", [(sx * 0.42, 0.06, z0 + 1.30), (sx * 0.54, 0.06, z0 + 1.44), (sx * 0.48, 0.06, z0 + 1.56), (sx * 0.58, 0.06, z0 + 1.60)], [0.046, 0.038, 0.028, 0.010], segs=8, m=gold)
    # Tall stone chimney on back slope with stepped plinth & collar
    r16.box("LH_ChimBase", (0.26, 0.26, 0.24), (-0.28, 0.36, z0 + 0.72), m=stone_dk, bev=0.014)
    r16.box("LH_Chim", (0.20, 0.20, 0.50), (-0.28, 0.36, z0 + 1.05), m=stone, bev=0.014)
    r16.box("LH_ChimBand", (0.23, 0.23, 0.045), (-0.28, 0.36, z0 + 1.22), m=stone_dk, bev=0.008)
    r16.box("LH_ChimCap", (0.27, 0.27, 0.06), (-0.28, 0.36, z0 + 1.32), m=stone_dk, bev=0.010)
    # Painted clan shields ringing veranda fascia + ale barrels
    for i, sx in enumerate((-0.44, -0.22, 0.22, 0.44)):
        r14.shield_round(f"LH_Sh_{i}", (sx, -0.535, z0 + 0.41), (0, 0, 0), 0.054, "#b24739" if i % 2 == 0 else "#426c8c")
    for i, (bx, by) in enumerate(((0.45, -0.44), (0.55, -0.34))):
        r16.cyl(f"LH_Barrel_{i}", 0.048, 0.044, 0.13, 12, (bx, by, z0 + 0.21), m=wood_lt, bev=0.005)
        r16.torus(f"LH_Hoop_{i}", 0.048, 0.006, (bx, by, z0 + 0.23), smaj=12, smin=6, m=iron)

    r16.ground_and_export("longhouse")
    render_custom("longhouse")


# =====================================================================
# 2. FORTRESS REDESIGN — Twin-Towered Barbican & Donjon Citadel!
# =====================================================================
def build_fortress():
    r16.clear()
    z0 = r14.turf_plinth(1.54, 1.50)
    stone = r16.mat("FTStone", "#8f979e", 0.86)
    stone_lt = r16.mat("FTStoneLt", "#acb3ba", 0.84)
    stone_dk = r16.mat("FTStoneDk", "#667078", 0.88)
    slate = r16.mat("FTSlate", "#426c8c", 0.66, 0.06)
    slate_hi = r16.mat("FTSlateHi", "#5682a4", 0.62, 0.06)
    wood = r16.mat("FTWood", "#94633a", 0.80)
    wood_dk = r16.mat("FTWoodDk", "#603c20", 0.84)
    iron = r16.mat("FTIron", "#525d66", 0.42, 0.78)
    gold = r16.mat("FTGold", "#e2b250", 0.32, 0.86)
    banner = r16.mat("FTBanner", "#b83e35", 0.80)
    glow = r16.mat("FTGlow", "#ffc966", 0.25, 0.0, emit="#ff9e2c", emit_s=1.8)

    # Stepped angled bastion stone platform
    r16.box("FT_Base", (1.28, 1.24, 0.12), (0, 0.02, z0 + 0.06), m=stone_dk, bev=0.022)
    # Flanking outer curtain walls with covered timber hoardings & stone coping
    for sx in (-1, 1):
        r16.box(f"FT_Bastion_{sx}", (0.30, 0.30, 0.44), (sx * 0.50, -0.44, z0 + 0.26), (0, 0, math.pi / 4), m=stone, bev=0.016)
        r16.box(f"FT_WallS_{sx}", (0.16, 0.88, 0.42), (sx * 0.52, 0.08, z0 + 0.26), m=stone, bev=0.012)
        r16.box(f"FT_HoardS_{sx}", (0.21, 0.88, 0.09), (sx * 0.52, 0.08, z0 + 0.49), m=wood, bev=0.008)
        r16.box(f"FT_CopeS_{sx}", (0.10, 0.88, 0.032), (sx * 0.56, 0.08, z0 + 0.545), m=stone_dk, bev=0.005)
        for my in (-0.18, 0.08, 0.34):
            r16.box("FT_Merl", (0.10, 0.13, 0.095), (sx * 0.56, my, z0 + 0.60), m=stone_lt, bev=0.008)
    r16.box("FT_WallBack", (1.16, 0.16, 0.44), (0, 0.50, z0 + 0.26), m=stone_dk, bev=0.012)
    r16.box("FT_HoardB", (1.18, 0.21, 0.09), (0, 0.50, z0 + 0.49), m=wood, bev=0.008)
    r16.box("FT_CopeB", (1.16, 0.10, 0.032), (0, 0.54, z0 + 0.545), m=stone_dk, bev=0.005)
    for mx in (-0.34, 0.0, 0.34):
        r16.box("FT_MerlB", (0.14, 0.10, 0.095), (mx, 0.54, z0 + 0.60), m=stone_lt, bev=0.008)
    for bx in (-0.38, 0.38):
        r16.box("FT_ButtB", (0.11, 0.10, 0.38), (bx, 0.58, z0 + 0.22), m=stone, bev=0.010)

    # Grand projecting Twin-Towered BARBICAN GATEHOUSE on front (-Y)!
    r16.box("FT_GateMid", (0.44, 0.30, 0.54), (0, -0.48, z0 + 0.34), m=stone_lt, bev=0.016)
    r16.box("FT_Bridge", (0.30, 0.24, 0.05), (0, -0.70, z0 + 0.06), (0.12, 0, 0), m=wood, bev=0.006)
    r16.box("FT_Door", (0.22, 0.06, 0.30), (0, -0.62, z0 + 0.22), m=wood_dk, bev=0.006)
    for px in (-0.07, 0.0, 0.07):
        r16.box("FT_Bar", (0.015, 0.022, 0.28), (px, -0.648, z0 + 0.22), m=iron)
    for sx in (-1, 1):
        # Twin flanking Barbican gate towers
        r16.cyl(f"FT_Barb_{sx}", 0.148, 0.132, 0.64, 12, (sx * 0.26, -0.52, z0 + 0.36), m=stone, bev=0.012)
        r16.cyl(f"FT_BarbH_{sx}", 0.165, 0.165, 0.10, 12, (sx * 0.26, -0.52, z0 + 0.70), m=wood, bev=0.008)
        r16.cyl(f"FT_BarbR_{sx}", 0.205, 0.018, 0.32, 12, (sx * 0.26, -0.52, z0 + 0.90), m=slate_hi, bev=0.006)
        r16.sphere(f"FT_BarbG_{sx}", 0.028, (1, 1, 1), (sx * 0.26, -0.52, z0 + 1.07), m=gold)
        r16.sphere(f"FT_Torch_{sx}", 0.032, (1, 1, 1.3), (sx * 0.15, -0.64, z0 + 0.40), m=glow)

    # Massive Towering DONJON Citadel Keep at rear with 4 corner Bartizan Turrets!
    r16.box("FT_Donjon", (0.64, 0.56, 0.98), (0, 0.14, z0 + 0.58), m=stone_lt, bev=0.020)
    r16.box("FT_Mach", (0.72, 0.64, 0.12), (0, 0.14, z0 + 1.06), m=wood_dk, bev=0.010)
    for sx in (-1, 1):
        for sy in (-1, 1):
            bx, by = sx * 0.34, 0.14 + sy * 0.30
            r16.cyl("FT_Bart", 0.11, 0.095, 0.32, 10, (bx, by, z0 + 1.14), m=stone, bev=0.010)
            r16.cyl("FT_BartR", 0.14, 0.012, 0.24, 10, (bx, by, z0 + 1.40), m=slate, bev=0.005)
            r16.sphere("FT_BartG", 0.022, (1, 1, 1), (bx, by, z0 + 1.53), m=gold)
    # Steep A-frame Donjon slate roof & wind-swept swallowtail crimson banner!
    for s in (-1, 1):
        r16.box(f"FT_KRoof_{s}", (0.72, 0.42, 0.055), (0, 0.14 + s * 0.16, z0 + 1.28), (-s * math.radians(48), 0, 0), m=slate_hi if s == -1 else slate, bev=0.008)
    r16.box("FT_KRidge", (0.76, 0.068, 0.068), (0, 0.14, z0 + 1.46), m=gold, bev=0.010)
    for wx in (-0.16, 0.16):
        r16.box("FT_KWin", (0.075, 0.026, 0.14), (wx, -0.145, z0 + 0.84), m=glow, bev=0.004)
        # Rear Donjon lancet windows & sills so back view looks fortress-grade
        r16.box("FT_KBWin", (0.068, 0.028, 0.16), (wx, 0.425, z0 + 0.84), m=glow, bev=0.004)
        r16.box("FT_KBSill", (0.10, 0.045, 0.028), (wx, 0.43, z0 + 0.755), m=stone_dk, bev=0.004)
    # Dark arrow slits on twin gatehouse towers
    for sx in (-1, 1):
        r16.box(f"FT_Slit_{sx}", (0.026, 0.032, 0.14), (sx * 0.26, -0.66, z0 + 0.46), m=iron, bev=0.002)
    r16.cyl("FT_Pole", 0.016, 0.010, 0.40, 8, (0, 0.14, z0 + 1.66), m=wood_dk)
    r16.extrude_y("FT_Flag", [(0, 0), (0.32, 0.02), (0.24, -0.06), (0.32, -0.14), (0, -0.12)], -0.010, 0.010, m=banner, bev=0.002).location = (0, 0.14, z0 + 1.84)

    # Mounted painted shields on bastion & side walls
    for i, (sx, sy, rot) in enumerate(((-0.58, -0.32, -math.pi / 2), (0.58, -0.32, math.pi / 2), (-0.61, 0.18, -math.pi / 2), (0.61, 0.18, math.pi / 2))):
        r14.shield_round(f"FT_Sh_{i}", (sx, sy, z0 + 0.36), (0, 0, rot), 0.064, "#b83e35" if i % 2 == 0 else "#426c8c")

    r16.ground_and_export("fortress")
    render_custom("fortress")


# =====================================================================
# 3. FORGE REDESIGN — Stone Chimney-Hall & Knee-Braced Courtyard Smithy!
# =====================================================================
def build_forge():
    r16.clear()
    z0 = r14.turf_plinth(1.42, 1.38)
    stone = r16.mat("FGStone", "#8d959c", 0.86)
    stone_lt = r16.mat("FGStoneLt", "#a8afb6", 0.84)
    stone_dk = r16.mat("FGStoneDk", "#666e76", 0.88)
    wood = r16.mat("FGWood", "#9e6b3e", 0.80)
    wood_dk = r16.mat("FGWoodDk", "#623d20", 0.84)
    wood_lt = r16.mat("FGWoodLt", "#c28c56", 0.78)
    slate = r16.mat("FGSlate", "#446e8e", 0.66, 0.06)
    slate_hi = r16.mat("FGSlateHi", "#5985a8", 0.62, 0.06)
    iron = r16.mat("FGIron", "#505a62", 0.36, 0.84)
    steel = r16.mat("FGSteel", "#bdcad4", 0.26, 0.90)
    gold = r16.mat("FGGold", "#e0b24e", 0.32, 0.86)
    fire = r16.mat("FGFire", "#ff7a18", 0.2, 0.0, emit="#ff5a00", emit_s=2.6)
    ember = r16.mat("FGEmber", "#ffd048", 0.2, 0.0, emit="#ffaa22", emit_s=2.2)
    water = r16.mat("FGWater", "#56a6ca", 0.18, 0.06)
    coal = r16.mat("FGCoal", "#2b3036", 0.92)

    # Cobble courtyard & low stone perimeter curb
    r16.box("FG_Floor", (1.16, 1.12, 0.08), (0, 0.02, z0 + 0.04), m=stone_dk, bev=0.018)
    r16.box("FG_WallL", (0.14, 0.62, 0.24), (-0.48, -0.14, z0 + 0.18), m=stone, bev=0.012)
    r16.box("FG_WallR", (0.14, 0.62, 0.24), (0.48, -0.14, z0 + 0.18), m=stone, bev=0.012)

    # Tall battered rectangular stone Chimney-Hall anchoring rear!
    r16.box("FG_RearHall", (1.02, 0.44, 0.56), (0, 0.32, z0 + 0.34), m=stone, bev=0.018)
    for bx in (-0.42, 0.42):
        r16.box("FG_RButt", (0.12, 0.10, 0.48), (bx, 0.54, z0 + 0.28), m=stone_dk, bev=0.010)
    # Stacked firewood log pile along back wall for rich rear silhouette
    for row, lz in enumerate((0.12, 0.175)):
        for i in range(4 - row):
            r16.cyl(f"FG_Log_{row}_{i}", 0.032, 0.030, 0.20, 8, (0.14 + i * 0.068 + row * 0.034, 0.57, z0 + lz), (0, math.pi / 2, 0), m=wood_lt if (i + row) % 2 == 0 else wood)
    r16.box("FG_ChimShoulder", (0.44, 0.38, 0.16), (-0.20, 0.36, z0 + 0.64), m=stone_lt, bev=0.014)
    r16.box("FG_ChimStack", (0.34, 0.30, 0.62), (-0.20, 0.36, z0 + 1.00), m=stone_dk, bev=0.016)
    r16.box("FG_ChimBand", (0.38, 0.34, 0.045), (-0.20, 0.36, z0 + 1.24), m=stone, bev=0.008)
    r16.box("FG_ChimCap", (0.44, 0.40, 0.065), (-0.20, 0.36, z0 + 1.34), m=slate, bev=0.010)
    # Deep recessed arched blazing forge hearth mouth facing front!
    r16.box("FG_HearthArch", (0.46, 0.14, 0.34), (-0.20, 0.10, z0 + 0.26), m=stone_lt, bev=0.014)
    r16.box("FG_HearthVoid", (0.30, 0.12, 0.24), (-0.20, 0.065, z0 + 0.22), m=coal, bev=0.008)
    r16.box("FG_FireBed", (0.24, 0.10, 0.09), (-0.20, 0.055, z0 + 0.16), m=fire, bev=0.008)
    r14.ico("FG_Flame1", 0.058, (0.9, 0.55, 1.3), (-0.23, 0.048, z0 + 0.22), jitter=0.22, seed=4, m=ember)
    r14.ico("FG_Flame2", 0.048, (0.85, 0.55, 1.15), (-0.16, 0.048, z0 + 0.21), jitter=0.22, seed=9, m=fire)

    # Massive double-pitched oak knee-braced smithy roof!
    for sx in (-0.46, 0.46):
        r16.box("FG_Post", (0.076, 0.076, 0.56), (sx, -0.34, z0 + 0.36), m=wood_dk, bev=0.008)
        r16.box("FG_Brace", (0.050, 0.24, 0.050), (sx, -0.22, z0 + 0.56), (0.68, 0, 0), m=wood_lt, bev=0.005)
    r16.box("FG_FrontBeam", (1.04, 0.078, 0.078), (0, -0.34, z0 + 0.62), m=wood_dk, bev=0.008)
    for s in (-1, 1):
        r16.box(f"FG_Roof_{s}", (1.16, 0.56, 0.042), (0, 0.02 + s * 0.22, z0 + 0.80), (-s * math.radians(34), 0, 0), m=slate_hi if s == -1 else slate, bev=0.008)
    r16.box("FG_Ridge", (1.22, 0.078, 0.078), (0, 0.02, z0 + 0.96), m=wood_dk, bev=0.010)

    # Oversized anvil on iron-bound stump + hot blade + hammer (clean separation!)
    r16.cyl("FG_Stump", 0.11, 0.10, 0.15, 12, (-0.12, -0.20, z0 + 0.145), m=wood, bev=0.008)
    r16.torus("FG_StumpH", 0.107, 0.008, (-0.12, -0.20, z0 + 0.195), smaj=12, smin=6, m=iron)
    r16.box("FG_Anvil", (0.28, 0.115, 0.092), (-0.12, -0.20, z0 + 0.265), m=iron, bev=0.010)
    r16.cyl("FG_Horn", 0.044, 0.008, 0.13, 10, (0.06, -0.20, z0 + 0.27), (0, math.pi / 2, 0), m=steel)
    r16.box("FG_HotBlade", (0.20, 0.036, 0.014), (-0.13, -0.20, z0 + 0.32), (0, 0, 0.22), m=fire, bev=0.003)
    r16.cyl("FG_HamHaft", 0.013, 0.013, 0.20, 8, (-0.05, -0.26, z0 + 0.345), (0.35, 0.72, 0.25), m=wood_lt)
    r16.box("FG_HamHead", (0.068, 0.042, 0.042), (0.0, -0.22, z0 + 0.375), (0.35, 0.72, 0.25), m=steel, bev=0.005)

    # Round iron-hooped quenching vat (clean air gap from anvil!) + hanging weapon display + coal/ingots
    r16.cyl("FG_Vat", 0.115, 0.108, 0.20, 14, (0.30, -0.26, z0 + 0.17), m=wood, bev=0.006)
    r16.cyl("FG_VatW", 0.094, 0.094, 0.02, 14, (0.30, -0.26, z0 + 0.262), m=water)
    r16.torus("FG_VatH", 0.113, 0.008, (0.30, -0.26, z0 + 0.215), smaj=14, smin=6, m=iron)
    r16.box("FG_Rack", (0.36, 0.055, 0.24), (0.26, 0.09, z0 + 0.22), m=wood_dk, bev=0.006)
    for i, rx in enumerate((0.15, 0.26, 0.37)):
        r16.cyl(f"FG_Wpn_{i}", 0.018, 0.006, 0.34, 6, (rx, 0.055, z0 + 0.36), (0.14, 0, 0), m=steel)
        r16.box(f"FG_Grd_{i}", (0.072, 0.016, 0.018), (rx, 0.07, z0 + 0.24), m=gold)
    for i, (cx, cy) in enumerate(((-0.34, -0.26), (-0.25, -0.32), (-0.30, -0.18))):
        r14.ico(f"FG_Coal_{i}", 0.058, (1.1, 1.0, 0.65), (cx, cy, z0 + 0.11), jitter=0.26, seed=i + 5, m=coal)
    r16.box("FG_Ing1", (0.095, 0.046, 0.034), (0.16, -0.36, z0 + 0.10), (0, 0, 0.22), m=steel, bev=0.004)
    r16.box("FG_Ing2", (0.095, 0.046, 0.034), (0.25, -0.38, z0 + 0.10), (0, 0, -0.25), m=gold, bev=0.004)
    r14.shield_round("FG_WallSh", (0.555, -0.14, z0 + 0.22), (0, 0, math.pi / 2), 0.072, "#a83834", "#f0e2c4")

    r16.ground_and_export("forge")
    render_custom("forge")


# =====================================================================
# 4. WOLF DETAILS — Keep r16 Seamless Statue + Add Tactile Wild Details!
# =====================================================================
def build_wolf_detailed():
    orig_exp, orig_ren = r16.ground_and_export, r16.render_tri
    r16.ground_and_export = lambda _n: None
    r16.render_tri = lambda _n: None
    r16.build_wolf()
    r16.ground_and_export = orig_exp
    r16.render_tri = orig_ren

    fur_dk = r16.mat("WFurDk", "#48515b", 0.86)
    fur_lt = r16.mat("WFurLt", "#e6decb", 0.82)
    scar = r16.mat("WScar", "#d2b8a8", 0.82)
    fang = r16.mat("WFang", "#f8f3e6", 0.28)
    claw = r16.mat("WClaw", "#31363d", 0.42)
    nose = r16.mat("WNose", "#1e2228", 0.28)

    # Extra crisp tactile details (flush, clean matte Dorfromantik - zero sticking-out bits!)
    for sx in (-1, 1):
        r16.sphere("WF_Nostril", 0.009, (0.8, 0.7, 1.0), (sx * 0.015, -0.822, 0.562), m=r16.mat("WF_NostDk", "#101216", 0.6))
        # Inner pale ear fur tuft nestled cleanly INSIDE ear cone!
        r16.cyl("WF_EarIn", 0.026, 0.005, 0.088, 7, (sx * 0.082, -0.542, 0.742), (0.08, sx * 0.18, 0), m=fur_lt)
        # Rear claws (matching front claws!)
        ho = 0.02 if sx == -1 else -0.02
        for cx in (-0.024, 0.0, 0.024):
            r16.cyl("WF_HClaw", 0.008, 0.002, 0.032, 6, (sx * 0.112 + cx, 0.19 + ho * 0.6, 0.020), (math.pi / 2 + 0.16, 0, 0), m=claw)
    for tx in (-0.013, 0.0, 0.013):
        r16.cyl("WF_Inc", 0.006, 0.002, 0.022, 6, (tx, -0.752, 0.518), (math.pi, 0, 0), m=fang)
    # Sleek low-profile dorsal dark spine stripe hugging the back curve seamlessly
    r16.loft("WF_SpineStripe", [(0, -0.24, 0.618), (0, -0.05, 0.578), (0, 0.14, 0.548), (0, 0.30, 0.520)], [(0.048, 0.014), (0.040, 0.012), (0.032, 0.010), (0.022, 0.009)], segs=8, m=fur_dk, smooth=True)
    # Subtle muzzle cheek fur tufts tucked cleanly against jawline
    for sx in (-1, 1):
        r16.sphere("WF_Cheek", 0.042, (0.75, 1.3, 0.55), (sx * 0.072, -0.60, 0.545), m=fur_lt)

    r16.ground_and_export("creature_wolf")
    render_custom("creature_wolf")


# =====================================================================
# 5. DRAUGR DETAILS — Keep r16 Barrow King + Add Rich Ancient Warrior Details!
# =====================================================================
def build_draugr_detailed():
    orig_exp, orig_ren = r16.ground_and_export, r16.render_tri
    r16.ground_and_export = lambda _n: None
    r16.render_tri = lambda _n: None
    r16.build_draugr()
    r16.ground_and_export = orig_exp
    r16.render_tri = orig_ren

    bronze = r16.mat("DRBronze", "#cfa04c", 0.32, 0.86)
    steel = r16.mat("DRSteel", "#c2d2dc", 0.24, 0.92)
    iron = r16.mat("DRIron", "#4c5763", 0.38, 0.84)
    bone = r16.mat("DRBone", "#e2d8c2", 0.72)
    cyan = r16.mat("DRCyan", "#7adbe6", 0.32, 0.0, emit="#7adbe6", emit_s=0.6)
    hg = bpy.data.objects.get("head_group")
    ra = bpy.data.objects.get("right_arm_weapon")
    la = bpy.data.objects.get("left_arm_shield")
    sh = bpy.data.objects.get("DR_KiteGrp")

    # Chest riveted bronze harness X-straps + hanging bone runes on belt!
    for s in (-1, 1):
        r16.box("DR_XHarness", (0.042, 0.032, 0.36), (0, -0.205, 1.13), (0, s * 0.56, 0), m=bronze, bev=0.005)
        r16.box("DR_Talisman", (0.036, 0.022, 0.095), (s * 0.14, -0.215, 0.77), (0.14, 0, s * 0.12), m=bone, bev=0.004)
        # Sabaton steel toe-caps & shin bronze ribs
        ly = -0.05 if s == -1 else 0.06
        r16.box("DR_Sabaton", (0.135, 0.065, 0.068), (s * 0.21, ly - 0.145, 0.040), (0, 0, s * 0.16), m=steel, bev=0.010)
        r16.box("DR_ShinRib", (0.032, 0.030, 0.24), (s * 0.20, ly - 0.092, 0.25), m=bronze, bev=0.004)
    # Helm brow rivets & steel cheekplates
    if hg:
        for ang in (-0.95, -0.45, 0.45, 0.95, 2.2, -2.2):
            r16.sphere("DR_HRivet", 0.014, (1, 1, 1), (math.sin(ang) * 0.172, -math.cos(ang) * 0.172, 1.54), m=steel, parent=hg)
        for sx in (-1, 1):
            r16.box("DR_Cheek", (0.032, 0.105, 0.115), (sx * 0.142, -0.02, 1.45), (0, 0, sx * 0.16), m=iron, bev=0.006, parent=hg)
    # Dragon-curl bronze quillon caps & rune dashes along broadsword fuller
    if ra:
        for sx in (-1, 1):
            r16.sphere("DR_Quillon", 0.034, (1, 1, 1), (-0.48 + sx * 0.14, -0.29, 1.18), m=bronze, parent=ra)
        for dz in (1.32, 1.46, 1.60):
            r16.box("DR_BRune", (0.028, 0.054, 0.028), (-0.48, -0.33 - (dz - 1.46) * 0.14, dz), (0.14, 0, 0), m=cyan, bev=0.002, parent=ra)
    # 8 perimeter bronze rivets around kite shield rim (in LOCAL shield coordinates!)
    if sh:
        from mathutils import Matrix
        for px, pz in ((0, 0.26), (0.18, 0.20), (0.23, 0.02), (0.15, -0.18), (0, -0.32), (-0.15, -0.18), (-0.23, 0.02), (-0.18, 0.20)):
            rv = r16.sphere("DR_ShRiv", 0.015, (1, 0.55, 1), (px, -0.032, pz), m=bronze, parent=None)
            rv.parent = sh
            rv.matrix_parent_inverse = Matrix.Identity(4)
    # Rear shoulder bronze cape clasp studs so back view has crisp metallic accents
    for sx in (-1, 1):
        r16.sphere("DR_CapeClasp", 0.024, (1, 0.6, 1), (sx * 0.21, 0.21, 1.29), m=bronze)

    r16.ground_and_export("creature_draugr")
    render_custom("creature_draugr")


# =====================================================================
# 6. FALLEN VALKYRIE — NEW Armor, Weapon & Face (EXACT r16 Wings Kept!)
# =====================================================================
def build_fallen_valkyrie_v2():
    r16.clear()
    armor = r16.mat("VKArmor", "#3d4958", 0.30, 0.88)
    armor_lt = r16.mat("VKArmorLt", "#627282", 0.26, 0.90)
    gold = r16.mat("VKGold", "#e8bb56", 0.24, 0.90)
    crimson = r16.mat("VKCrimson", "#ad343e", 0.72)
    ivory = r16.mat("VKIvory", "#f2ece0", 0.70)
    skin = r16.mat("VKSkin", "#e8cfc0", 0.60)
    lip = r16.mat("VKLip", "#b54850", 0.55)
    hair = r16.mat("VKHair", "#2b2f3a", 0.80)
    brow = r16.mat("VKBrow", "#30282a", 0.82)
    eye = r16.mat("VKEye", "#88e6f5", 0.20, 0.0, emit="#6ad8eb", emit_s=0.55)
    fdk = r16.mat("VKFDk", "#465260", 0.78)
    fmd = r16.mat("VKFMd", "#b4bec8", 0.74)
    steel = r16.mat("VKSteel", "#dce8f2", 0.20, 0.94)

    # === REDESIGNED HEROIC VALKYRIE ARMOR ===
    # Winged gilded sabatons + sculpted armored greaves
    for sx, ly in ((-1, -0.04), (1, 0.05)):
        r16.box(f"VK_Boot_{sx}", (0.125, 0.22, 0.12), (sx * 0.135, ly - 0.03, 0.06), m=gold, bev=0.018)
        r16.cyl(f"VK_Greave_{sx}", 0.082, 0.094, 0.34, 10, (sx * 0.13, ly, 0.26), m=armor_lt, bev=0.010)
        r16.box(f"VK_KneeWing_{sx}", (0.11, 0.068, 0.115), (sx * 0.13, ly - 0.078, 0.44), m=gold, bev=0.010)
    # Pleated crimson-and-ivory royal battle-skirt with split gold-trimmed front tabard!
    r16.cyl("VK_Skirt", 0.35, 0.19, 0.50, 12, (0, 0.02, 0.67), (0.04, 0, 0), m=crimson, bev=0.012)
    r16.torus("VK_SkirtRim", 0.345, 0.022, (0, 0.03, 0.44), (0.04, 0, 0), smaj=12, smin=6, m=gold)
    r16.box("VK_TabardIvory", (0.17, 0.038, 0.48), (0, -0.22, 0.66), (0.14, 0, 0), m=ivory, bev=0.008)
    r16.box("VK_TabardTrim", (0.042, 0.044, 0.44), (0, -0.23, 0.66), (0.14, 0, 0), m=gold, bev=0.004)
    # Flowing wide royal crimson cape behind armor
    r16.extrude_y("VK_Cloak", [(-0.26, 1.35), (0.26, 1.35), (0.44, 0.24), (0.0, 0.15), (-0.44, 0.24)], 0.17, 0.21, m=crimson, bev=0.014)
    # Layered curved gold-edged hip tassets
    for sx in (-1, 1):
        r16.box(f"VK_Tass1_{sx}", (0.17, 0.042, 0.18), (sx * 0.16, -0.18, 0.80), (0.16, 0, sx * 0.26), m=armor_lt, bev=0.008)
        r16.box(f"VK_Tass2_{sx}", (0.14, 0.042, 0.16), (sx * 0.18, -0.19, 0.68), (0.18, 0, sx * 0.30), m=gold, bev=0.008)
    # Hourglass fluted gunmetal & gold Valkyrie cuirass + sunburst sternum clasp + feathered gorget!
    r16.loft("VK_Waist", [(0, 0, 0.88), (0, 0, 1.08), (0, 0, 1.24), (0, 0, 1.36)], [(0.17, 0.13), (0.185, 0.14), (0.245, 0.17), (0.20, 0.145)], segs=14, m=armor, smooth=True)
    r16.box("VK_CuirassGold", (0.28, 0.075, 0.14), (0, -0.155, 1.22), m=gold, bev=0.018)
    r16.sphere("VK_SunGem", 0.052, (1, 0.55, 1), (0, -0.192, 1.22), m=eye)
    r16.torus("VK_Gorget", 0.18, 0.032, (0, 0, 1.35), smaj=14, smin=6, m=gold)
    r16.torus("VK_Belt", 0.185, 0.028, (0, 0, 0.89), smaj=14, smin=6, m=gold)
    for sx in (-1, 1):
        r16.box(f"VK_Pauld1_{sx}", (0.21, 0.25, 0.088), (sx * 0.28, 0, 1.32), (0, -sx * 0.36, 0), m=gold, bev=0.014)
        r16.box(f"VK_Pauld2_{sx}", (0.17, 0.22, 0.072), (sx * 0.34, 0, 1.22), (0, -sx * 0.54, 0), m=ivory, bev=0.010)
        r16.box(f"VK_Pauld3_{sx}", (0.14, 0.18, 0.058), (sx * 0.37, 0, 1.13), (0, -sx * 0.66, 0), m=armor_lt, bev=0.008)

    # === REDESIGNED REGAL VALKYRIE FACE & SWAN-CREST HELM (`head_group`) ===
    hg = r16.pivot("head_group", (0, 0, 1.39))
    r16.sphere("VK_Head", 0.125, (0.90, 0.96, 1.08), (0, -0.01, 1.50), segs=18, rings=14, m=skin, smooth=True, parent=hg)
    r16.sphere("VK_Nose", 0.018, (0.85, 1.15, 1.0), (0, -0.130, 1.495), m=skin, parent=hg)
    r16.box("VK_Lips", (0.044, 0.018, 0.014), (0, -0.122, 1.448), m=lip, bev=0.005, parent=hg)
    for sx in (-1, 1):
        # Expressive serene fierce ice eyes + angled dark brows!
        r16.sphere(f"VK_Eye_{sx}", 0.020, (1.15, 0.65, 0.72), (sx * 0.045, -0.122, 1.515), m=eye, parent=hg)
        r16.box(f"VK_Brow_{sx}", (0.044, 0.020, 0.012), (sx * 0.046, -0.124, 1.538), (0, -sx * 0.24, sx * 0.10), m=brow, bev=0.003, parent=hg)
        # Flowing ringed raven braids
        r16.loft(f"VK_Braid_{sx}", [(sx * 0.085, 0.07, 1.48), (sx * 0.125, 0.18, 1.28), (sx * 0.145, 0.26, 1.04)], [0.044, 0.036, 0.016], segs=10, m=hair, smooth=True, parent=hg)
        r16.torus(f"VK_HRing_{sx}", 0.038, 0.010, (sx * 0.125, 0.18, 1.28), smaj=10, smin=6, m=gold, parent=hg)
    # Sculpted open-face gilded Valkyrie tiara-helm with swept ivory swan wings & crimson crest!
    r16.sphere("VK_Helm", 0.142, (1.0, 1.04, 0.88), (0, 0.005, 1.59), segs=16, rings=10, m=gold, smooth=False, parent=hg)
    r16.torus("VK_Diadem", 0.136, 0.018, (0, -0.005, 1.555), smaj=16, smin=6, m=gold, parent=hg)
    r16.sphere("VK_DiadGem", 0.022, (0.9, 0.55, 1.2), (0, -0.142, 1.575), m=eye, parent=hg)
    r16.box("VK_Plume", (0.044, 0.28, 0.22), (0, 0.05, 1.74), m=crimson, bev=0.014, parent=hg)
    for sx in (-1, 1):
        hw = r16.extrude_y(f"VK_HW_{sx}", [(0, 0), (sx * 0.22, 0.14), (sx * 0.18, 0.24), (0, 0.08)], -0.015, 0.015, m=ivory, bev=0.004, parent=None)
        hw.location = (sx * 0.118, 0.02, 1.565)
        hw.rotation_euler = (0.12, 0, sx * 0.52)
        r16.attach(hw, hg)

    # Gilded back-medallion wing clasp connecting wing roots over the cloak
    r16.cyl("VK_BackClasp", 0.11, 0.095, 0.075, 10, (0, 0.21, 1.32), (math.pi / 2, 0, 0), m=gold, bev=0.010)
    r16.sphere("VK_BackGem", 0.048, (1, 0.65, 1), (0, 0.245, 1.32), m=eye)

    # === EXACT r16 SCALLOPED SOLID 3-TIER WINGS (USER LOVES THESE — UNCHANGED!) ===
    for sx, wname in ((-1, "wing_r"), (1, "wing_l")):
        wp = r16.pivot(wname, (sx * 0.16, 0.14, 1.32))
        w_pts_dk = [
            (0.0, 0.08), (sx * 0.34, 0.44), (sx * 0.78, 0.74), (sx * 1.20, 0.68),
            (sx * 1.06, 0.46), (sx * 1.12, 0.28), (sx * 0.92, 0.12), (sx * 0.96, -0.04),
            (sx * 0.74, -0.18), (sx * 0.76, -0.34), (sx * 0.54, -0.44), (sx * 0.52, -0.58),
            (sx * 0.30, -0.56), (sx * 0.22, -0.46), (0.0, -0.22),
        ]
        if sx < 0:
            w_pts_dk = list(reversed(w_pts_dk))
        w0 = r16.extrude_y(f"VK_WingSolid_{sx}", w_pts_dk, -0.020, 0.020, m=fdk, bev=0.008, parent=None)
        w0.location = (sx * 0.16, 0.21, 1.32); w0.rotation_euler = (0.08, 0, sx * 0.10)
        r16.attach(w0, wp)
        w_pts_md = [
            (0.0, 0.10), (sx * 0.32, 0.44), (sx * 0.72, 0.68), (sx * 1.00, 0.54),
            (sx * 0.86, 0.34), (sx * 0.90, 0.18), (sx * 0.70, 0.04), (sx * 0.72, -0.10),
            (sx * 0.50, -0.22), (sx * 0.32, -0.26), (0.0, -0.14),
        ]
        if sx < 0:
            w_pts_md = list(reversed(w_pts_md))
        w1 = r16.extrude_y(f"VK_WingMid_{sx}", w_pts_md, -0.028, 0.028, m=fmd, bev=0.008, parent=None)
        w1.location = (sx * 0.16, 0.21, 1.35); w1.rotation_euler = (0.08, 0, sx * 0.10)
        r16.attach(w1, wp)
        w_pts_lt = [
            (0.0, 0.12), (sx * 0.30, 0.44), (sx * 0.64, 0.60), (sx * 0.78, 0.42),
            (sx * 0.60, 0.24), (sx * 0.44, 0.14), (sx * 0.24, 0.06), (0.0, -0.02),
        ]
        if sx < 0:
            w_pts_lt = list(reversed(w_pts_lt))
        w2 = r16.extrude_y(f"VK_WingCov_{sx}", w_pts_lt, -0.036, 0.036, m=ivory, bev=0.008, parent=None)
        w2.location = (sx * 0.16, 0.21, 1.37); w2.rotation_euler = (0.08, 0, sx * 0.10)
        r16.attach(w2, wp)
        r16.loft(f"VK_WingRim_{sx}", [(sx * 0.16, 0.20, 1.44), (sx * 0.50, 0.21, 1.78), (sx * 0.90, 0.22, 2.04), (sx * 1.30, 0.20, 1.98)], [0.052, 0.044, 0.034, 0.018], segs=8, m=gold, smooth=True, parent=wp)

    # === REDESIGNED LEGENDARY VALKYRIE WAR GLAIVE (`right_arm_weapon`) ===
    ra = r16.pivot("right_arm_weapon", (-0.28, 0, 1.27))
    r16.cyl("VK_RUpper", 0.064, 0.056, 0.24, 10, (-0.33, -0.05, 1.14), (0.35, 0.35, 0), m=armor_lt, bev=0.006, parent=ra)
    r16.cyl("VK_RVamb", 0.064, 0.056, 0.20, 10, (-0.39, -0.17, 1.01), (1.15, 0, -0.22), m=gold, bev=0.006, parent=ra)
    r16.cyl("VK_Shaft", 0.022, 0.021, 2.02, 10, (-0.40, -0.22, 1.14), m=r16.mat("VKEbony", "#2d2624", 0.72), parent=ra)
    for bz in (0.68, 1.00, 1.34, 1.78):
        r16.torus("VK_Band", 0.028, 0.009, (-0.40, -0.22, bz), smaj=10, smin=6, m=gold, parent=ra)
    r16.cyl("VK_Butt", 0.034, 0.006, 0.20, 8, (-0.40, -0.22, 0.12), (math.pi, 0, 0), m=gold, parent=ra)
    # Sweeping curved razor-steel Glaive Blade seated straight INTO gold socket & winged collar!
    r16.cyl("VK_Socket", 0.038, 0.044, 0.18, 10, (-0.40, -0.22, 2.00), m=gold, bev=0.006, parent=ra)
    glaive = r16.extrude_y(
        "VK_GlaiveBlade",
        [(-0.042, -0.04), (0.050, -0.04), (0.145, 0.18), (0.165, 0.42), (0.09, 0.62), (0.0, 0.78), (-0.050, 0.56), (-0.040, 0.24)],
        -0.018, 0.018, m=steel, bev=0.005, parent=None,
    )
    glaive.location = (-0.40, -0.22, 2.05); glaive.rotation_euler = (0, 0, -0.28)
    r16.attach(glaive, ra)
    g_edge = r16.box("VK_GlaiveEdge", (0.022, 0.040, 0.42), (0.088, 0.0, 0.34), (0, -0.10, 0), m=eye, bev=0.003, parent=None)
    g_edge.parent = glaive
    g_edge.matrix_parent_inverse = __import__("mathutils").Matrix.Identity(4)
    for sx in (-1, 1):
        sw = r16.extrude_y(f"VK_SpW_{sx}", [(0, 0), (sx * 0.22, 0.10), (sx * 0.15, 0.18), (0, 0.07)], -0.016, 0.016, m=gold, bev=0.004, parent=None)
        sw.location = (-0.40, -0.22, 1.98); sw.rotation_euler = (0, 0, -0.28)
        r16.attach(sw, ra)

    # === REDESIGNED HEATER SHIELD (`left_arm_shield`) ===
    la = r16.pivot("left_arm_shield", (0.28, 0, 1.27))
    r16.cyl("VK_LUpper", 0.064, 0.056, 0.24, 10, (0.33, -0.06, 1.14), (0.35, -0.35, 0), m=armor_lt, bev=0.006, parent=la)
    r16.cyl("VK_LVamb", 0.064, 0.056, 0.20, 10, (0.36, -0.18, 1.01), (1.15, 0, 0.22), m=gold, bev=0.006, parent=la)
    sh = r16.pivot("VK_ShGrp", (0, 0, 0), None)
    hp = [(0, 0.33), (0.27, 0.10), (0.18, -0.18), (0, -0.35), (-0.18, -0.18), (-0.27, 0.10)]
    r16.extrude_y("VK_DSh", hp, -0.024, 0.024, m=gold, bev=0.008, parent=sh)
    r16.extrude_y("VK_DShIn", [(x * 0.80, z * 0.82) for (x, z) in hp], -0.030, 0.030, m=crimson, bev=0.006, parent=sh)
    for ang in (0, math.pi / 4, math.pi / 2, 3 * math.pi / 4):
        r16.box("VK_Star", (0.030, 0.032, 0.32), (0, -0.030, 0.0), (0, ang, 0), m=gold, bev=0.004, parent=sh)
    r16.sphere("VK_Boss", 0.062, (1, 0.56, 1), (0, -0.044, 0.0), m=eye, parent=sh)
    sh.location = (0.40, -0.28, 1.04); sh.rotation_euler = (0, 0, 0.38)
    r16.attach(sh, la)

    r16.ground_and_export("creature_fallen_valkyrie")
    render_custom("creature_fallen_valkyrie")


if __name__ == "__main__":
    for fn in (build_longhouse, build_fortress, build_forge, build_wolf_detailed, build_draugr_detailed, build_fallen_valkyrie_v2):
        fn()
    print("ALL_6_R17_DONE")

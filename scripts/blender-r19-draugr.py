"""
Blender 5.3.1 r19 Pass:
  - creature_draugr: REMOVE kite shield, replace broadsword with brutal Runic Nordic Greataxe / Battleaxe,
                     add armored clawed left gauntlet hand (all combat pivots preserved identically!).

Clean warm matte Dorfromantik solid-color style (zero PNG textures).
"""
import bpy
import importlib.util
import math
import os
from mathutils import Vector

HERE = os.path.dirname(__file__)

def _load(name, fname):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, fname))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

r18 = _load("r18", "blender-r18-pass.py")
r16 = r18.r17.r16

PREVIEW_DIR = "/tmp/norguard_r19"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def remove_matching(prefixes):
    to_rm = [o for o in list(bpy.data.objects) if any(o.name.startswith(p) for p in prefixes)]
    for o in to_rm:
        bpy.data.objects.remove(o, do_unlink=True)


def render_views(name):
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
    bpy.context.scene.render.resolution_x = 460
    bpy.context.scene.render.resolution_y = 420
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.28, 0.44, 0.52)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 48
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    for tag, dx, dy, dz in (("front", 1.50, -2.05, 0.90), ("side", 2.25, -0.10, 0.40), ("rear", -1.60, 1.95, 1.00)):
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


def build_draugr_axe():
    # Build full detailed r18 Draugr, suppressing intermediate export/render
    orig_exp, orig_ren = r16.ground_and_export, r18.render_custom
    r16.ground_and_export = lambda _n: None
    r18.render_custom = lambda _n: None
    r18.build_draugr_v2()
    r16.ground_and_export = orig_exp
    r18.render_custom = orig_ren

    # 1. Remove ALL old broadsword parts AND ALL shield parts!
    remove_matching((
        "DR_Grip", "DR_Pom", "DR_CrossG", "DR_Blade", "DR_Fuller",
        "DR_Quillon", "DR_BRune", "DR_BladeEdge", "DR_GW",
        "DR_KiteGrp", "DR_Kite", "DR_KiteIn", "DR_KV", "DR_KH",
        "DR_KBoss", "DR_ShRiv", "DR_KBossRing", "DR_KTip",
    ))

    ra = bpy.data.objects["right_arm_weapon"]
    la = bpy.data.objects["left_arm_shield"]

    iron = bpy.data.materials.get("DRIron") or r16.mat("DRIron", "#4c5763", 0.38, 0.84)
    iron_lt = bpy.data.materials.get("DRIronLt") or r16.mat("DRIronLt", "#6c7a88", 0.34, 0.86)
    bronze = bpy.data.materials.get("DRBronze") or r16.mat("DRBronze", "#cfa04c", 0.32, 0.86)
    steel = bpy.data.materials.get("DRSteel") or r16.mat("DRSteel", "#c2d2dc", 0.24, 0.92)
    steel_hi = bpy.data.materials.get("DRSteelHi") or r16.mat("DRSteelHi", "#e2f0f8", 0.18, 0.94)
    leather = bpy.data.materials.get("DRLeather") or r16.mat("DRLeather", "#553622", 0.84)
    wood_dk = r16.mat("DRWoodDk", "#3e2d24", 0.84)
    cyan = bpy.data.materials.get("DRCyan") or r16.mat("DRCyan", "#7adbe6", 0.32, 0.0, emit="#7adbe6", emit_s=0.6)
    skin = bpy.data.materials.get("DRSkin") or r16.mat("DRSkin", "#7d9694", 0.80)

    # 2. Build brutal ancient Runic Nordic BATTLEAXE on `right_arm_weapon`!
    ax_tilt = (0.14, 0.0, 0.0)
    # Right armored hand gripping shaft
    r16.sphere("DR_RHand", 0.068, (1.0, 1.05, 0.95), (-0.48, -0.27, 1.00), segs=10, rings=8, m=iron_lt, smooth=False, parent=ra)
    r16.box("DR_RKnuckle", (0.095, 0.055, 0.048), (-0.48, -0.325, 1.00), ax_tilt, m=bronze, bev=0.006, parent=ra)

    # Long heavy ash-iron haft with leather wrap, bronze bands & spiked butt-cap
    r16.cyl("DR_AxHaft", 0.032, 0.029, 1.38, 8, (-0.48, -0.30, 1.24), ax_tilt, m=wood_dk, parent=ra)
    r16.cyl("DR_AxWrap", 0.037, 0.036, 0.28, 8, (-0.48, -0.265, 1.00), ax_tilt, m=leather, parent=ra)
    for hz in (0.86, 1.14, 1.44):
        hy = -0.30 + (1.24 - hz) * math.sin(0.14)
        r16.torus("DR_AxBand", 0.038, 0.009, (-0.48, hy, hz), ax_tilt, smaj=8, smin=5, m=bronze, parent=ra)
    # Heavy bronze pommel spike at base of haft
    r16.cyl("DR_AxPomCol", 0.042, 0.036, 0.065, 8, (-0.48, -0.205, 0.56), ax_tilt, m=bronze, parent=ra)
    r16.cyl("DR_AxPomSpk", 0.034, 0.005, 0.14, 6, (-0.48, -0.188, 0.46), (math.pi + 0.14, 0, 0), m=steel, parent=ra)

    # Heavy bronze socket collar + top spear-spike finial!
    head_y = -0.30 - (1.68 - 1.24) * math.sin(0.14)
    head_z = 1.68
    r16.box("DR_AxSocket", (0.082, 0.105, 0.17), (-0.48, head_y, head_z), ax_tilt, m=bronze, bev=0.010, parent=ra)
    r16.cyl("DR_AxTopSpk", 0.042, 0.006, 0.24, 6, (-0.48, head_y - 0.025, head_z + 0.21), ax_tilt, m=steel, parent=ra)
    # Twin cheek langet straps anchoring axe head to haft
    for sx in (-1, 1):
        r16.box(f"DR_AxLang_{sx}", (0.014, 0.040, 0.24), (-0.48 + sx * 0.040, head_y + 0.022, head_z - 0.16), ax_tilt, m=steel, bev=0.003, parent=ra)

    # Massive curved bearded Nordic Cleaver Blade (angled slightly for dramatic silhouette from all views!)
    axe_rot = (0.14, 0.0, -math.pi / 2)
    blade_pts = [
        (0.02, -0.07), (0.16, -0.10), (0.28, -0.24), (0.36, -0.22),
        (0.42, -0.04), (0.43, 0.14), (0.34, 0.28), (0.22, 0.22),
        (0.14, 0.08), (0.02, 0.07),
    ]
    b_obj = r16.extrude_y("DR_AxBlade", blade_pts, -0.026, 0.026, m=iron_lt, bev=0.006, parent=None)
    b_obj.location = (-0.48, head_y, head_z); b_obj.rotation_euler = axe_rot
    r16.attach(b_obj, ra)

    # Bright silver razor cutting arc along front edge of axe head!
    edge_pts = [
        (0.30, -0.245), (0.385, -0.235), (0.455, -0.04), (0.465, 0.155),
        (0.36, 0.305), (0.325, 0.26), (0.41, 0.135), (0.40, -0.04), (0.34, -0.195),
    ]
    e_obj = r16.extrude_y("DR_AxEdge", edge_pts, -0.014, 0.014, m=steel_hi, bev=0.003, parent=None)
    e_obj.location = (-0.48, head_y, head_z); e_obj.rotation_euler = axe_rot
    r16.attach(e_obj, ra)

    # Glowing cyan runic inlay bars etched cleanly onto BOTH faces of the axe head!
    for idx, (rx, rz, ang, ln) in enumerate(((0.22, 0.01, 0.0, 0.11), (0.28, -0.06, 0.55, 0.085), (0.28, 0.08, -0.55, 0.085))):
        r_obj = r16.box(f"DR_AxRune_{idx}", (ln, 0.062, 0.022), (rx, 0.0, rz), (0, ang, 0), m=cyan, bev=0.002, parent=None)
        r_obj.parent = b_obj
        r_obj.matrix_parent_inverse = __import__("mathutils").Matrix.Identity(4)

    # Rear curved bronze-mounted hammer beak / war-pick balancing the axe!
    pick_pts = [(0.0, -0.045), (-0.16, -0.02), (-0.25, -0.10), (-0.14, 0.04), (0.0, 0.05)]
    p_obj = r16.extrude_y("DR_AxPick", pick_pts, -0.020, 0.020, m=steel, bev=0.005, parent=None)
    p_obj.location = (-0.48, head_y, head_z); p_obj.rotation_euler = axe_rot
    r16.attach(p_obj, ra)

    # 3. Free left hand (`left_arm_shield`) — intimidating armored clawed Draugr gauntlet!
    r16.sphere("DR_LHand", 0.072, (1.05, 1.15, 0.90), (0.44, -0.29, 0.96), segs=10, rings=8, m=iron_lt, smooth=False, parent=la)
    r16.box("DR_LKnuck", (0.102, 0.058, 0.048), (0.44, -0.34, 0.96), (0.2, 0, 0.2), m=bronze, bev=0.006, parent=la)
    for fi, fx in enumerate((-0.036, -0.012, 0.012, 0.036)):
        # Menacing slightly curled armored claws radiating from open gauntlet!
        r16.cyl(f"DR_LClaw_{fi}", 0.015, 0.004, 0.095, 6, (0.44 + fx, -0.355, 0.915), (math.pi - 0.38, 0, 0), m=steel_hi if fi % 2 == 0 else skin, parent=la)

    r16.ground_and_export("creature_draugr")
    render_views("creature_draugr")


if __name__ == "__main__":
    build_draugr_axe()
    print("DRAUGR_R19_DONE")

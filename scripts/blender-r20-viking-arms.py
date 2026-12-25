"""
Blender 5.3.1 r20 Pass:
  - viking_warrior: FIX disconnected tilted arm cylinders (replace with seamless joint-to-joint
                    lofted upper arm + elbow + forearm + leather bracer cuffs for BOTH arms!),
                    rebuild bearded war-axe in exact local group so blade/beard/edge/collar/langets/haft
                    align to the millimeter, fix clipping scabbard/belt & floating helm ring,
                    and seat cloak bronze trims cleanly!
                    Exact clan_tint material & all 3 animation pivots preserved identically.

Clean warm matte Dorfromantik solid-color style (zero PNG textures).
"""
import bpy
import importlib.util
import math
import os
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(__file__)

def _load(name, fname):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, fname))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

r18 = _load("r18", "blender-r18-pass.py")
r16 = r18.r17.r16

PREVIEW_DIR = "/tmp/norguard_r20"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def remove_matching(prefixes):
    for o in [o for o in list(bpy.data.objects) if any(o.name.startswith(p) for p in prefixes)]:
        bpy.data.objects.remove(o, do_unlink=True)


def render_closeups(name):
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
    bpy.context.scene.render.resolution_y = 400
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.20, 0.28, 0.34)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 50
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    angles = (
        ("front", 1.35, -1.95, 0.65),
        ("right_back", 1.75, 1.45, 0.55),   # exact angle from user's screenshot!
        ("left_back", -1.80, 1.35, 0.55),
        ("left_front", -1.85, -1.35, 0.45),
    )
    for tag, dx, dy, dz in angles:
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz + 0.05)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


def build_viking_fixed():
    # Start from full r18 detailed Viking Warrior
    orig_exp, orig_ren = r18.r16.ground_and_export, r18.render_custom
    r18.r16.ground_and_export = lambda _n: None
    r18.render_custom = lambda _n: None
    r18.build_viking_warrior_detailed()
    r18.r16.ground_and_export = orig_exp
    r18.render_custom = orig_ren

    clan = bpy.data.materials.get("clan_tint")
    steel = bpy.data.materials.get("vk_steel")
    steel_hi = bpy.data.materials.get("vk_steel_hi")
    bronze = bpy.data.materials.get("vk_bronze")
    wood = bpy.data.materials.get("vk_wood")
    leather = bpy.data.materials.get("vk_leather")
    leather_dk = bpy.data.materials.get("vk_leather_dk")
    skin = bpy.data.materials.get("vk_skin")
    fur = bpy.data.materials.get("vk_fur")

    la = bpy.data.objects["left_arm_shield"]
    ra = bpy.data.objects["right_arm_weapon"]
    sh = bpy.data.objects["v_shield_grp"]
    hg = bpy.data.objects["head_group"]

    # Remove BOTH disconnected arm cylinders, ALL old misaligned axe parts, floating helm ring, clipping scabbard & cloak trims
    remove_matching((
        "v_rarm", "v_larm", "v_rhand",
        "v_axe_", "v_haft_ring",
        "v_helm_fin",
        "v_scab", "v_hilt",
        "v_cl_trim_",
    ))

    # 1. SEAMLESS JOINT-TO-JOINT LEFT ARM (`left_arm_shield`) — shoulder -> elbow -> shield wrist!
    l_pts = [(-0.20, 0.01, 0.855), (-0.28, -0.02, 0.785), (-0.315, -0.08, 0.695), (-0.325, -0.195, 0.640)]
    r16.loft("v_larm_full", l_pts, [0.068, 0.062, 0.056, 0.048], segs=12, m=clan, smooth=True, parent=la)
    # Leather forearm bracer cuff tightly following forearm path!
    r16.loft("v_lbracer", [(-0.318, -0.105, 0.682), (-0.324, -0.185, 0.645)], [0.056, 0.051], segs=10, m=leather_dk, smooth=True, parent=la)
    r16.sphere("v_lhand", 0.052, (1, 1, 1), (-0.326, -0.215, 0.635), segs=10, rings=7, m=skin, smooth=False, parent=la)

    # 2. SEAMLESS JOINT-TO-JOINT RIGHT ARM (`right_arm_weapon`) — shoulder -> elbow -> axe fist!
    r_pts = [(0.20, 0.01, 0.855), (0.28, -0.01, 0.785), (0.315, -0.06, 0.695), (0.33, -0.175, 0.690)]
    r16.loft("v_rarm_full", r_pts, [0.068, 0.062, 0.056, 0.048], segs=12, m=clan, smooth=True, parent=ra)
    r16.loft("v_rbracer", [(0.318, -0.085, 0.694), (0.328, -0.160, 0.691)], [0.056, 0.051], segs=10, m=leather_dk, smooth=True, parent=ra)
    r16.sphere("v_rhand", 0.054, (1, 1, 1), (0.332, -0.188, 0.690), segs=10, rings=7, m=skin, smooth=False, parent=ra)

    # 3. PERFECTLY ALIGNED WAR-AXE BUILT IN LOCAL GROUP (`v_axe_grp`) AT (0,0,0) -> MOVED TO FIST!
    ag = r16.pivot("v_axe_grp", (0, 0, 0), None)
    # Haft along local Z axis (grip at z=0.0, pommel at z=-0.22, axe head at z=+0.48)
    r16.cyl("v_ax_haft", 0.025, 0.023, 0.78, 10, (0, 0, 0.17), m=wood, parent=ag)
    r16.cyl("v_ax_grip", 0.030, 0.030, 0.14, 10, (0, 0, 0.0), m=leather_dk, parent=ag)
    r16.torus("v_ax_gring1", 0.031, 0.006, (0, 0, 0.075), smaj=10, smin=5, m=bronze, parent=ag)
    r16.torus("v_ax_gring2", 0.031, 0.006, (0, 0, -0.075), smaj=10, smin=5, m=bronze, parent=ag)
    r16.cyl("v_ax_pom", 0.032, 0.024, 0.058, 10, (0, 0, -0.22), m=bronze, bev=0.004, parent=ag)
    # Bronze collar + cheek langet straps seated flush against haft sides
    r16.box("v_ax_collar", (0.060, 0.068, 0.085), (0, 0, 0.48), m=bronze, bev=0.006, parent=ag)
    for sx in (-1, 1):
        r16.box(f"v_ax_lang_{sx}", (0.012, 0.028, 0.16), (sx * 0.029, 0, 0.37), m=steel, bev=0.002, parent=ag)
    # Curved bearded Norse axe head extruded cleanly in YZ plane (blade forward toward -Y!)
    head_pts = [
        (0.01, -0.042), (0.095, -0.052), (0.165, -0.155), (0.215, -0.145),
        (0.245, -0.025), (0.240, 0.095), (0.175, 0.145), (0.095, 0.055), (0.01, 0.042),
    ]
    hd = r16.extrude_y("v_ax_head", head_pts, -0.020, 0.020, m=steel, bev=0.005, parent=None)
    hd.location = (0, 0, 0.48); hd.rotation_euler = (0, 0, -math.pi / 2)
    hd.parent = ag; hd.matrix_parent_inverse = Matrix.Identity(4)
    # Bright beveled razor edge hugging front cutting arc!
    edge_pts = [
        (0.185, -0.155), (0.232, -0.150), (0.268, -0.025), (0.262, 0.105),
        (0.192, 0.155), (0.170, 0.125), (0.225, 0.085), (0.230, -0.025), (0.200, -0.120),
    ]
    ed = r16.extrude_y("v_ax_edge", edge_pts, -0.010, 0.010, m=steel_hi, bev=0.003, parent=None)
    ed.location = (0, 0, 0.48); ed.rotation_euler = (0, 0, -math.pi / 2)
    ed.parent = ag; ed.matrix_parent_inverse = Matrix.Identity(4)
    # Rear poll hammer-lug & top spear cap cleanly centered on haft!
    r16.box("v_ax_poll", (0.042, 0.068, 0.052), (0, 0.052, 0.48), m=steel, bev=0.006, parent=ag)
    r16.cyl("v_ax_top", 0.026, 0.010, 0.055, 8, (0, 0, 0.575), m=steel, parent=ag)

    # Seat entire local axe group right inside the right fist!
    ag.location = (0.332, -0.188, 0.690)
    ag.rotation_euler = (0.20, 0.08, 0.0)
    r16.attach(ag, ra)

    # 4. Pull dagger scabbard cleanly outside red tunic skirt (zero clipping!)
    r16.box("v_scab_fix", (0.036, 0.032, 0.22), (0.228, -0.02, 0.41), (0.28, -0.14, 0), m=leather_dk, bev=0.006)
    r16.cyl("v_hilt_fix", 0.018, 0.014, 0.072, 8, (0.215, -0.052, 0.535), (0.28, -0.14, 0), m=bronze)

    # 5. Cleanly seated cloak bronze edge trims matching cloak corners (no poke-out above collar!)
    for sx in (-1, 1):
        r16.box(f"v_cl_trim_{sx}", (0.026, 0.062, 0.54), (sx * 0.184, 0.178, 0.585), (0.14, 0, 0), m=bronze, bev=0.004)

    r18.r16.ground_and_export("viking_warrior")
    render_closeups("viking_warrior")


if __name__ == "__main__":
    build_viking_fixed()
    print("VIKING_R20_DONE")

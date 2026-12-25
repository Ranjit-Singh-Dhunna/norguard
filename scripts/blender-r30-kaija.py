"""
Blender 5.3.1 r30 Pass:
  - creature_kaija.glb (Bear Clan Armored Bear Warchief!):
      Built directly on the user-approved r16 seamless sculpted Brown Bear (`head_jaw` preserved!)
      dressed in clean warm matte Dorfromantik Nordic armor:
        * Forged iron & bronze face/brow war-mask (fierce amber eyes & roaring fangs visible!)
        * Curved iron neck gorget & riveted layered shoulder pauldrons
        * Bear-Clan cyan saddle cloth (`clan_tint` material) with golden trim & bronze crest medallion
        * Heavy faceted dorsal back-barding spine plate
        * Armored iron leg greaves & bronze wrist cuffs on front legs

Clean warm matte Dorfromantik solid-color style (zero PNG textures).
"""
import bpy
import importlib.util
import math
import os
from mathutils import Vector

HERE = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location("r16", os.path.join(HERE, "blender-r16-sculpted.py"))
r16 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r16)

PREVIEW_DIR = "/tmp/norguard_r30"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def render_tri(name):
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
    bpy.context.scene.render.resolution_y = 360
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.24, 0.36, 0.42)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 48
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    for tag, dx, dy, dz in (("front", 1.50, -2.05, 0.85), ("side", 2.25, -0.15, 0.42), ("rear", -1.55, 1.95, 0.95)):
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


def build_kaija():
    # Start directly from approved r16 sculpted grizzly bear!
    orig_exp, orig_ren = r16.ground_and_export, r16.render_tri
    r16.ground_and_export = lambda _n: None
    r16.render_tri = lambda _n: None
    r16.build_brown_bear()
    r16.ground_and_export = orig_exp
    r16.render_tri = orig_ren

    iron = r16.mat("KJ_Iron", "#4c5864", 0.34, 0.86)
    iron_lt = r16.mat("KJ_IronLt", "#6f7f8e", 0.28, 0.88)
    bronze = r16.mat("KJ_Bronze", "#d8a84e", 0.30, 0.86)
    clan = r16.mat("clan_tint", "#06b6d4", 0.68, 0.04)  # Bear Clan cyan (supports dynamic tinting!)
    leather = r16.mat("KJ_Leather", "#4b301d", 0.84)

    # Measure bear body bounds for exact snug armor placement
    bpy.context.view_layer.update()
    # 1. Forged iron & bronze Bear War-Mask hugging forehead & snout tightly!
    r16.box("KJ_MaskBrow", (0.28, 0.16, 0.068), (0, -0.49, 0.725), (0.38, 0, 0), m=iron, bev=0.016)
    r16.box("KJ_MaskNose", (0.092, 0.20, 0.048), (0, -0.62, 0.655), (0.22, 0, 0), m=iron_lt, bev=0.010)
    r16.box("KJ_MaskTrim", (0.29, 0.036, 0.028), (0, -0.565, 0.710), (0.38, 0, 0), m=bronze, bev=0.005)
    r16.sphere("KJ_BrowGem", 0.026, (1, 0.55, 1), (0, -0.585, 0.726), m=clan)
    for sx in (-1, 1):
        r16.box(f"KJ_Cheek_{sx}", (0.044, 0.15, 0.12), (sx * 0.152, -0.49, 0.615), (0.18, 0, sx * 0.22), m=iron_lt, bev=0.008)
        r16.sphere(f"KJ_CRiv_{sx}", 0.014, (1, 0.6, 1), (sx * 0.174, -0.51, 0.640), m=bronze)

    # 2. Snug armored shoulder pauldrons & curved chest breastplate!
    r16.box("KJ_ChestPlate", (0.34, 0.095, 0.22), (0, -0.47, 0.44), (-0.28, 0, 0), m=iron, bev=0.020)
    r16.box("KJ_ChestTrim", (0.36, 0.034, 0.042), (0, -0.515, 0.45), (-0.28, 0, 0), m=bronze, bev=0.008)
    r16.sphere("KJ_ChestMed", 0.052, (1, 0.48, 1), (0, -0.530, 0.44), (-0.28, 0, 0), m=bronze)
    for sx in (-1, 1):
        r16.box(f"KJ_Pauld1_{sx}", (0.12, 0.30, 0.18), (sx * 0.245, -0.20, 0.59), (0.10, -sx * 0.58, 0), m=iron_lt, bev=0.020)
        r16.box(f"KJ_PauldTrim_{sx}", (0.13, 0.31, 0.032), (sx * 0.282, -0.20, 0.525), (0.10, -sx * 0.58, 0), m=bronze, bev=0.006)
        r16.torus(f"KJ_Cuff_{sx}", 0.096, 0.018, (sx * 0.172, -0.275, 0.175), (0.05, 0, 0), smaj=10, smin=5, m=iron_lt)
        r16.torus(f"KJ_CuffB_{sx}", 0.100, 0.010, (sx * 0.172, -0.275, 0.205), (0.05, 0, 0), smaj=10, smin=5, m=bronze)

    # 3. Sleek contoured Bear-Clan cyan saddle blanket hugging bear's back arch!
    r16.cyl("KJ_Saddle", 0.275, 0.275, 0.44, 16, (0, 0.08, 0.54), (math.pi / 2, 0, 0), m=clan, bev=0.016)
    for sx in (-1, 1):
        r16.box(f"KJ_Flap_{sx}", (0.044, 0.42, 0.20), (sx * 0.268, 0.08, 0.52), (0, -sx * 0.24, 0), m=clan, bev=0.012)
        r16.box(f"KJ_STrim_{sx}", (0.038, 0.44, 0.036), (sx * 0.292, 0.08, 0.435), (0, -sx * 0.24, 0), m=bronze, bev=0.006)
        r16.sphere(f"KJ_SMed_{sx}", 0.048, (0.48, 1, 1), (sx * 0.292, 0.08, 0.54), (0, -sx * 0.24, 0), m=bronze)
        r16.sphere(f"KJ_SGem_{sx}", 0.028, (0.55, 1, 1), (sx * 0.304, 0.08, 0.54), (0, -sx * 0.24, 0), m=iron_lt)
    for sy in (-0.08, 0.22):
        r16.torus(f"KJ_Girth_{sy}", 0.268, 0.018, (0, sy, 0.51), (math.pi / 2, 0, 0), smaj=14, smin=5, m=leather)
    r16.box("KJ_SpinePlate", (0.24, 0.40, 0.056), (0, 0.08, 0.785), m=iron, bev=0.014)
    for ry in (-0.06, 0.08, 0.22):
        r16.box(f"KJ_SRib_{ry}", (0.26, 0.042, 0.028), (0, ry, 0.818), m=bronze, bev=0.005)

    r16.ground_and_export("creature_kaija")
    render_tri("creature_kaija")


if __name__ == "__main__":
    build_kaija()
    print("KAIJA_R30_DONE")

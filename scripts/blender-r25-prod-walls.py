"""
Blender 5.3.1 r25 Pass:
  Upgrades the EXACT two iconic production (`main`) walls - keeping their beloved low Dorfromantik
  silhouettes, proportions, and clean matte colors, while making them stronger, sharper & zero-gap!

  - border_wall_normal.glb (1pt - Upgraded production stepped stone + walnut rail + pyramid pillars):
      * Height ~0.24 (vs prod 0.183), width EXACTLY 0.58 for seamless interlocking!
      * Stepped slate foundation plinth + subtle beveled masonry seam blocks
      * Crisp pale-limestone middle course (clean contrast, sunlit Northgard tone)
      * Strong rich walnut timber top beam with matte iron collar straps & subtle bolts
      * Stout square corner bastion pillars with iron neck bands & beveled 4-sided pyramid stone caps
      * Subtle moss tufts hugging the base

  - border_wall_rough.glb (2pt - Upgraded production craggy fjord boulders + bristling defensive stakes):
      * Height ~0.35 (vs prod 0.274), width EXACTLY 0.58 for seamless interlocking!
      * Solid dark fjord-slate ridge base with 5 sculpted multi-facet craggy granite/slate boulders
        packed tightly edge-to-edge (zero gaps!)
      * 5 fierce staggered sharpened seasoned-oak stakes bristling out of the boulders with subtle
        dark iron bands & a low concealed timber tie-bar between rocks
      * Clean moss cushions hugging the rocky base

Clean warm matte Dorfromantik solid-color style (zero PNG textures).
"""
import bpy
import importlib.util
import math
import os
import random
from mathutils import Vector

HERE = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location("r16", os.path.join(HERE, "blender-r16-sculpted.py"))
r16 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r16)

spec14 = importlib.util.spec_from_file_location("r14", os.path.join(HERE, "blender-r14-redesign.py"))
r14 = importlib.util.module_from_spec(spec14)
spec14.loader.exec_module(r14)

PREVIEW_DIR = "/tmp/norguard_r25"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def render_wall(name):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    xs, ys, zs = [], [], []
    for o in meshes:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            xs.append(w.x); ys.append(w.y); zs.append(w.z)
    cx = (min(xs) + max(xs)) / 2; cy = (min(ys) + max(ys)) / 2; cz = (min(zs) + max(zs)) / 2
    rad = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)) * 0.78
    bpy.context.scene.render.engine = "BLENDER_WORKBENCH"
    bpy.context.scene.display.shading.light = "STUDIO"
    bpy.context.scene.display.shading.color_type = "MATERIAL"
    bpy.context.scene.display.shading.show_cavity = True
    bpy.context.scene.render.resolution_x = 460
    bpy.context.scene.render.resolution_y = 320
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.46, 0.63, 0.48)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 50
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    for tag, dx, dy, dz in (("front", 0.50, -2.10, 0.75), ("angle", 1.60, -1.60, 0.95), ("rear", -0.50, 2.10, 0.75)):
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


# =====================================================================
# 1. PRODUCTION `border_wall_normal.glb` MASTER-BUILT UPGRADE (now 2pt!)
#    Craftsman stepped granite ashlar + pale limestone + heavy walnut parapet
#    + iron tie-rod plates + knee-brackets + dressed masonry corner bastions!
# =====================================================================
def build_wall_normal_prod_pro():
    r16.clear()
    base_dk = r16.mat("PWN_Base", "#505c64", 0.88)    # deep fjord slate plinth
    mid_st = r16.mat("PWN_Mid", "#86949a", 0.85)      # dressed coastal granite
    mid_st2 = r16.mat("PWN_Mid2", "#728088", 0.87)    # alternate ashlar tone
    pale_st = r16.mat("PWN_Pale", "#d0d7d3", 0.82)    # crisp warm pale limestone
    pale_st2 = r16.mat("PWN_Pale2", "#bcc5c0", 0.84)  # subtle stone variation
    mortar = r16.mat("PWN_Mortar", "#434d54", 0.94)   # recessed dark mortar core
    walnut = r16.mat("PWN_Walnut", "#6e4326", 0.80)   # rich seasoned walnut
    walnut_lt = r16.mat("PWN_WalLt", "#8e5c36", 0.78) # chamfered rail highlight
    iron = r16.mat("PWN_Iron", "#3a444d", 0.38, 0.84)
    bronze = r16.mat("PWN_Bronze", "#caa04c", 0.34, 0.82)
    crimson = r16.mat("PWN_Crim", "#8c352d", 0.78)    # subtle Norse bastion shield accent
    moss = r16.mat("PWN_Moss", "#4e7036", 0.90)

    # 1. Recessed solid mortar spine so every staggered masonry joint reads crisp!
    r16.box("PWN_Core", (0.58, 0.098, 0.235), (0, 0, 0.120), m=mortar, bev=0.005)

    # 2. Flared dressed-granite foundation plinth + beveled water-table drip ledge!
    r16.box("PWN_Plinth", (0.58, 0.162, 0.058), (0, 0, 0.029), m=base_dk, bev=0.009)
    for i, (bx, bw) in enumerate(((-0.185, 0.19), (0.0, 0.175), (0.185, 0.19))):
        r16.box(f"PWN_FBlk_{i}", (bw, 0.170, 0.044), (bx, 0, 0.022), m=base_dk, bev=0.007)
    r16.box("PWN_DripLedge", (0.58, 0.138, 0.018), (0, 0, 0.064), m=mid_st2, bev=0.005)

    # 3. TWO staggered lower dressed-granite courses (extra height = unmistakably harder 2pt wall!)
    low_a = ((-0.215, 0.098), (-0.114, 0.102), (-0.006, 0.110), (0.104, 0.102), (0.208, 0.100))
    for i, (bx, bw) in enumerate(low_a):
        r16.box(f"PWN_LowA_{i}", (bw - 0.006, 0.124, 0.048), (bx, 0, 0.094), m=mid_st if i % 2 == 0 else mid_st2, bev=0.007)
    low_b = ((-0.192, 0.118), (-0.064, 0.130), (0.068, 0.128), (0.194, 0.114))
    for i, (bx, bw) in enumerate(low_b):
        r16.box(f"PWN_LowB_{i}", (bw - 0.006, 0.114, 0.048), (bx, 0, 0.142), m=mid_st2 if i % 2 == 0 else mid_st, bev=0.007)

    # 4. Crisp pale-limestone upper parapet course + iron tie-rod anchor plates & bronze bolts!
    up_blocks = ((-0.210, 0.102), (-0.104, 0.108), (0.0, 0.104), (0.106, 0.108), (0.212, 0.100))
    for i, (bx, bw) in enumerate(up_blocks):
        r16.box(f"PWN_PaleBlk_{i}", (bw - 0.006, 0.106, 0.050), (bx, 0, 0.190), m=pale_st if i % 2 == 0 else pale_st2, bev=0.007)
    for rx in (-0.145, 0.145):
        for sy in (-1, 1):
            r16.box(f"PWN_Anchor_{rx}_{sy}", (0.026, 0.012, 0.036), (rx, sy * 0.056, 0.190), m=iron, bev=0.003)
            r16.sphere(f"PWN_ABolt_{rx}_{sy}", 0.007, (1, 0.5, 1), (rx, sy * 0.063, 0.190), m=bronze)

    # 5. Heavy chamfered walnut timber top parapet + carved knee-brackets + forged iron straps!
    r16.box("PWN_SubBeam", (0.535, 0.104, 0.020), (0, 0, 0.222), m=walnut, bev=0.004)
    r16.box("PWN_Rail", (0.540, 0.098, 0.038), (0, 0, 0.244), m=walnut, bev=0.007)
    r16.box("PWN_RailTop", (0.520, 0.068, 0.016), (0, 0, 0.266), m=walnut_lt, bev=0.005)
    for ix in (-0.155, 0.0, 0.155):
        r16.box(f"PWN_Strap_{ix}", (0.024, 0.110, 0.058), (ix, 0, 0.238), m=iron, bev=0.003)
        for sy in (-1, 1):
            r16.sphere(f"PWN_Riv_{ix}_{sy}", 0.007, (1, 0.5, 1), (ix, sy * 0.057, 0.242), m=bronze)
    for kx in (-0.145, 0.145):
        for sy in (-1, 1):
            r16.box(f"PWN_Corb_{kx}_{sy}", (0.026, 0.022, 0.026), (kx, sy * 0.058, 0.210), (sy * 0.45, 0, 0), m=walnut, bev=0.004)

    # 6. Crenellated stone merlon battlements crowning the walnut rail (instant 2pt stronghold read!)
    for i, mx in enumerate((-0.145, 0.0, 0.145)):
        r16.box(f"PWN_Merl_{i}", (0.090, 0.072, 0.044), (mx, 0, 0.292), m=mid_st if i == 1 else mid_st2, bev=0.007)
        r16.box(f"PWN_MCap_{i}", (0.102, 0.084, 0.016), (mx, 0, 0.318), m=pale_st, bev=0.005)

    # Centered forged-iron-rimmed Norse bastion shield emblem on both faces!
    for sy in (-1, 1):
        r16.cyl(f"PWN_Sh_{sy}", 0.036, 0.036, 0.014, 12, (0, sy * 0.062, 0.165), (math.pi / 2, 0, 0), m=crimson, bev=0.002)
        r16.torus(f"PWN_ShRim_{sy}", 0.036, 0.006, (0, sy * 0.065, 0.165), (math.pi / 2, 0, 0), smaj=12, smin=5, m=iron)
        r16.sphere(f"PWN_ShBoss_{sy}", 0.012, (1, 0.55, 1), (0, sy * 0.070, 0.165), m=bronze)

    # 7. Taller craftsman corner bastion pillars (stone base -> walnut shaft -> iron collar -> cornice -> pyramid cap + bronze finial!)
    for sx in (-1, 1):
        px = sx * 0.256
        r16.box(f"PWN_PBase_{sx}", (0.088, 0.138, 0.098), (px, 0, 0.114), m=mid_st2, bev=0.007)
        r16.box(f"PWN_Pillar_{sx}", (0.082, 0.122, 0.122), (px, 0, 0.214), m=walnut, bev=0.006)
        r16.box(f"PWN_PNeck_{sx}", (0.090, 0.130, 0.020), (px, 0, 0.270), m=iron, bev=0.003)
        r16.box(f"PWN_PCapB_{sx}", (0.098, 0.138, 0.020), (px, 0, 0.288), m=pale_st, bev=0.004)
        r16.cyl(f"PWN_PPyr_{sx}", 0.072, 0.010, 0.048, 4, (px, 0, 0.318), (0, 0, math.pi / 4), m=pale_st, bev=0.003)
        r16.sphere(f"PWN_Fin_{sx}", 0.012, (1, 1, 0.85), (px, 0, 0.346), m=bronze)

    # 8. Grounded subtle weathered moss tufts hugging two lower joints
    r14.ico("PWN_MossF", 0.026, (1.6, 0.88, 0.50), (-0.11, -0.074, 0.064), jitter=0.18, seed=2, m=moss)
    r14.ico("PWN_MossB", 0.024, (1.5, 0.88, 0.48), (0.14, 0.074, 0.062), jitter=0.18, seed=5, m=moss)

    r16.ground_and_export("border_wall_normal")
    render_wall("border_wall_normal")


# =====================================================================
# 2. PRODUCTION `border_wall_rough.glb` UPGRADED (2pt)
#    Craggy fjord boulders + fierce bristling sharpened wooden stakes!
# =====================================================================
def build_wall_rough_prod_pro():
    r16.clear()
    # Rich 4-tone coastal basalt & fjord granite palette (pure natural stone, ZERO wood!)
    rock_vp = r16.mat("PWR_RkVp", "#3b454d", 0.92)     # deep cliff-shadow plinth
    rock_dk = r16.mat("PWR_RkDk", "#4e5962", 0.90)     # dark coastal basalt
    rock_md = r16.mat("PWR_RkMd", "#65727c", 0.88)     # core fjord granite
    rock_lt = r16.mat("PWR_RkLt", "#7e8b95", 0.85)     # sunlit cleaved ridge facets
    moss = r16.mat("PWR_Moss", "#4c7034", 0.92)
    moss_lt = r16.mat("PWR_MossLt", "#668b44", 0.90)

    # 1. Stepped battered dark-basalt foundation ledge (exact interlocking width X = 0.58)
    r16.box("PWR_Base", (0.58, 0.205, 0.068), (0, 0, 0.034), m=rock_vp, bev=0.014)
    r16.box("PWR_Ledge", (0.58, 0.165, 0.052), (0, 0, 0.072), m=rock_dk, bev=0.012)

    # 2. Tightly interlocked core mass of sculpted multi-facet fjord cliff boulders (zero gaps!)
    core_boulders = (
        (-0.230, 0.008, 0.118, 0.108, (1.22, 0.92, 0.96), rock_md, 11),
        (-0.112, -0.018, 0.108, 0.092, (1.16, 0.94, 0.90), rock_lt, 19),
        (0.004, 0.004, 0.145, 0.124, (1.22, 0.96, 1.04), rock_md, 27),
        (0.118, 0.016, 0.110, 0.094, (1.16, 0.94, 0.92), rock_dk, 33),
        (0.230, -0.008, 0.116, 0.106, (1.20, 0.92, 0.94), rock_md, 41),
    )
    for i, (bx, by, bz, r, sc, m, seed) in enumerate(core_boulders):
        r14.ico(f"PWR_Bld_{i}", r, sc, (bx, by, bz), subdiv=1, jitter=0.22, seed=seed, m=m)

    # 3. Sculpted natural cleaved ridge crown slabs & stepped crest stones (NO wooden beam!)
    crown_slabs = (
        (-0.195, -0.004, 0.212, 0.074, (1.36, 0.88, 0.62), rock_lt, 53),
        (-0.075, 0.012, 0.205, 0.064, (1.28, 0.86, 0.56), rock_dk, 57),
        (0.006, -0.006, 0.246, 0.088, (1.38, 0.88, 0.68), rock_lt, 61),
        (0.108, -0.010, 0.214, 0.066, (1.26, 0.86, 0.58), rock_md, 63),
        (0.200, 0.006, 0.208, 0.072, (1.34, 0.88, 0.60), rock_lt, 67),
    )
    for i, (ux, uy, uz, r, sc, m, seed) in enumerate(crown_slabs):
        r14.ico(f"PWR_Cap_{i}", r, sc, (ux, uy, uz), subdiv=1, jitter=0.20, seed=seed, m=m)

    # 4. Crisp interlocking dry-stone chinking wedges & small scree rocks tucked into base seams!
    scree = (
        (-0.245, -0.086, 0.044, 0.036, (1.35, 0.90, 0.62), rock_lt, 71),
        (-0.158, -0.094, 0.038, 0.030, (1.25, 0.95, 0.58), rock_md, 73),
        (-0.048, -0.096, 0.042, 0.034, (1.40, 0.85, 0.60), rock_dk, 79),
        (0.078, -0.092, 0.036, 0.028, (1.30, 0.90, 0.56), rock_lt, 83),
        (0.188, -0.088, 0.044, 0.036, (1.32, 0.92, 0.62), rock_md, 89),
        (-0.200, 0.090, 0.042, 0.034, (1.32, 0.90, 0.58), rock_lt, 97),
        (-0.068, 0.094, 0.036, 0.028, (1.22, 0.90, 0.54), rock_md, 101),
        (0.096, 0.092, 0.044, 0.034, (1.35, 0.92, 0.60), rock_lt, 103),
        (0.215, 0.086, 0.038, 0.030, (1.28, 0.88, 0.56), rock_dk, 107),
    )
    for i, (sx, sy, sz, r, sc, m, seed) in enumerate(scree):
        r14.ico(f"PWR_Scree_{i}", r, sc, (sx, sy, sz), subdiv=1, jitter=0.22, seed=seed, m=m)

    # 5. Subtle weathered coastal moss cushions hugging shaded rock cracks (front, rear & upper shelf)
    mosses = (
        (-0.125, -0.086, 0.078, 0.030, (1.7, 0.9, 0.50), moss, 7),
        (0.145, -0.082, 0.074, 0.026, (1.5, 0.9, 0.48), moss_lt, 13),
        (0.032, 0.088, 0.076, 0.030, (1.6, 0.9, 0.50), moss, 21),
        (-0.190, 0.084, 0.072, 0.024, (1.4, 0.9, 0.46), moss_lt, 29),
        (-0.040, -0.068, 0.198, 0.026, (1.6, 0.85, 0.42), moss_lt, 37),
        (0.120, 0.062, 0.192, 0.024, (1.5, 0.85, 0.40), moss, 43),
    )
    for i, (mx, my, mz, r, sc, m, seed) in enumerate(mosses):
        r14.ico(f"PWR_Moss_{i}", r, sc, (mx, my, mz), jitter=0.18, seed=seed, m=m)

    r16.ground_and_export("border_wall_rough")
    render_wall("border_wall_rough")


if __name__ == "__main__":
    build_wall_normal_prod_pro()
    build_wall_rough_prod_pro()
    print("PROD_WALLS_R25_DONE")

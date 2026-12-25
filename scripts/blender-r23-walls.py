"""
Blender 5.3.1 r23 Pass:
  - border_wall_normal.glb (1pt · Sunlit Honey-Oak Palisade):
      Compact, airy, warm cedar/honey-oak split-log fence with pale cut ends,
      horizontal lashing rails, hemp rope ties, subtle bronze post caps & meadow grass tufts.
      Interlocking width X=0.58 preserved identically for zero-gap seams!
  - border_wall_rough.glb (2pt · Sunlit Coastal Limestone Rampart):
      Clearly taller/chunkier than the 1pt wood palisade yet compact for tabletop readability.
      Clean warm sunlit limestone & fjord-slate staggered dry-stone blocks, stepped coping
      capstones, honey-oak timber brace beam, soft meadow moss cushions & cream wildflowers.
      Interlocking width X=0.58 preserved identically for zero-gap seams!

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

PREVIEW_DIR = "/tmp/norguard_r23"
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
    bpy.context.scene.world.color = (0.48, 0.66, 0.50)  # sunlit meadow backdrop to judge game harmony!
    cd = bpy.data.cameras.new("Cam"); cd.lens = 50
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    for tag, dx, dy, dz in (("front", 0.55, -2.15, 0.78), ("angle", 1.75, -1.65, 0.95), ("rear", -0.60, 2.15, 0.80)):
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


# =====================================================================
# 1. BORDER WALL NORMAL (1pt) — Sunlit Warm Honey-Oak Palisade Fence
# =====================================================================
def build_wall_normal():
    r16.clear()
    rng = random.Random(101)
    oak_1 = r16.mat("WNOak1", "#c69056", 0.82)   # sunlit honey-oak
    oak_2 = r16.mat("WNOak2", "#b37c46", 0.84)   # warm cedar
    oak_3 = r16.mat("WNOak3", "#d6a46c", 0.80)   # golden pine
    oak_dk = r16.mat("WNOakDk", "#8e5f36", 0.86) # soft walnut rails & anchor posts
    cut_end = r16.mat("WNCut", "#eed8b2", 0.80)  # warm pale cut timber tip
    rope = r16.mat("WNRope", "#e2cfa2", 0.88)    # braided hemp rope lashing
    bronze = r16.mat("WNBronze", "#d8aa54", 0.36, 0.78)
    grass = r16.mat("WNGrass", "#7ca352", 0.90)
    pebble = r16.mat("WNPeb", "#c2c9cd", 0.86)
    flower = r16.mat("WNFlo", "#f7f1de", 0.82)

    oaks = (oak_1, oak_2, oak_3)
    # 8 interlocking sunlit split-log stakes spanning EXACTLY X = [-0.29, +0.29] (width 0.58)
    n_stakes = 8
    step = 0.58 / n_stakes
    for i in range(n_stakes):
        x = -0.29 + step * (i + 0.5)
        h = 0.235 + rng.uniform(-0.025, 0.032)
        r = 0.036 + rng.uniform(-0.002, 0.003)
        m = oaks[i % 3]
        tilt_x = rng.uniform(-0.04, 0.04)
        tilt_y = rng.uniform(-0.03, 0.03)
        # Main vertical stake log
        r16.cyl(f"WN_Stake_{i}", r, r * 0.92, h, 8, (x, rng.uniform(-0.004, 0.004), h * 0.5), (tilt_x, tilt_y, rng.uniform(0, 0.5)), m=m, bev=0.004)
        # Soft pale bevel-carved tip
        r16.cyl(f"WN_Tip_{i}", r * 0.92, 0.008, 0.068, 8, (x, 0, h + 0.032), (tilt_x, tilt_y, 0), m=cut_end, bev=0.003)

    # Stout carved end anchor posts with subtle bronze cap discs (zero dark muddy posts!)
    for sx in (-1, 1):
        px = sx * 0.275
        r16.cyl(f"WN_Anchor_{sx}", 0.046, 0.042, 0.30, 8, (px, 0, 0.15), m=oak_dk, bev=0.005)
        r16.cyl(f"WN_Cap_{sx}", 0.044, 0.034, 0.024, 8, (px, 0, 0.312), m=bronze, bev=0.004)

    # Dual sunlit horizontal lashing rails running end-to-end across BOTH faces
    for rz in (0.095, 0.195):
        r16.box(f"WN_RailF_{rz}", (0.60, 0.022, 0.036), (0, -0.038, rz), m=oak_dk, bev=0.005)
        r16.box(f"WN_RailB_{rz}", (0.60, 0.022, 0.036), (0, 0.038, rz), m=oak_dk, bev=0.005)

    # Warm cream hemp rope bindings wrapping cleanly around posts & rails
    for rx in (-0.21, 0.0, 0.21):
        for rz in (0.095, 0.195):
            r16.torus(f"WN_Rope_{rx}_{rz}", 0.048, 0.009, (rx, 0, rz), (0, math.pi / 2, 0), smaj=10, smin=5, m=rope)

    # Soft sunlit earthen plinth curb + meadow grass tufts, pebbles & wildflowers hugging base!
    r16.box("WN_Base", (0.58, 0.115, 0.036), (0, 0, 0.018), m=grass, bev=0.012)
    for i, (gx, gy, sc) in enumerate(((-0.22, -0.056, 1.0), (0.06, -0.058, 0.85), (0.20, 0.056, 0.95), (-0.10, 0.058, 0.9))):
        r16.sphere(f"WN_Tuft_{i}", 0.026 * sc, (1.4, 0.9, 0.7), (gx, gy, 0.026), m=grass)
        if i % 2 == 0:
            r16.sphere(f"WN_Flo_{i}", 0.012, (1, 1, 0.65), (gx + 0.018, gy - 0.006, 0.044), m=flower)
    for i, (px, py) in enumerate(((-0.08, -0.060), (0.14, 0.058))):
        r16.sphere(f"WN_Peb_{i}", 0.020, (1.3, 1.0, 0.62), (px, py, 0.018), m=pebble, smooth=False)

    r16.ground_and_export("border_wall_normal")
    render_wall("border_wall_normal")


# =====================================================================
# 2. BORDER WALL ROUGH (2pt) — Sunlit Coastal Limestone Rampart
# =====================================================================
def build_wall_rough():
    r16.clear()
    rng = random.Random(202)
    st_1 = r16.mat("WRSt1", "#abb5bd", 0.86)   # sunlit coastal fjord limestone
    st_2 = r16.mat("WRSt2", "#c3cbd1", 0.84)   # warm bright pale stone
    st_3 = r16.mat("WRSt3", "#929fa9", 0.88)   # soft slate-blue stone
    st_cap = r16.mat("WRCap", "#d0d7dc", 0.82) # crisp sunlit coping capstones
    mortar = r16.mat("WRMor", "#7d8890", 0.92) # subtle recessed stone core
    oak = r16.mat("WROak", "#b07b47", 0.84)    # warm honey-oak tie beam linking game palette!
    moss = r16.mat("WRMoss", "#7ea654", 0.90)  # sunlit meadow moss cushion
    flower = r16.mat("WRFlo", "#f8f2df", 0.82)

    stones = (st_1, st_2, st_3)
    # Recessed mortar core spanning EXACTLY X = [-0.29, +0.29] (width 0.58)
    r16.box("WR_Core", (0.58, 0.130, 0.36), (0, 0, 0.18), m=mortar, bev=0.010)

    # 3 crisp staggered dry-stone block courses with clean bevels (low & chunky coastal masonry!)
    courses = (
        (0.068, 0.115, 0.168, 4, 0.0),    # bottom heavy foundation course
        (0.180, 0.108, 0.150, 5, 0.048),  # middle offset course
        (0.285, 0.100, 0.136, 4, 0.015),  # upper course
    )
    for ci, (cz, ch, cw, cnt, off) in enumerate(courses):
        step = 0.58 / cnt
        for j in range(cnt):
            bx = -0.29 + step * (j + 0.5)
            # Keep outer ends flush to X=+-0.29 so neighbor segments interlock seamlessly
            bw = step * 0.96
            by = rng.uniform(-0.008, 0.008)
            m = stones[(ci + j) % 3]
            r16.box(f"WR_Blk_{ci}_{j}", (bw, cw + rng.uniform(-0.010, 0.010), ch), (bx, by, cz), (0, rng.uniform(-0.02, 0.02), rng.uniform(-0.02, 0.02)), m=m, bev=0.014)

    # Clean warm honey-oak horizontal timber bracing beams recessed slightly along both upper faces
    for sy in (-1, 1):
        r16.box(f"WR_Tie_{sy}", (0.585, 0.024, 0.032), (0, sy * 0.072, 0.342), m=oak, bev=0.005)

    # Crisp sunlit stepped capstone coping stones + 2 subtle merlon rises for unmistakable 2pt silhouette!
    for i, cx in enumerate((-0.215, -0.072, 0.072, 0.215)):
        mh = 0.068 if i in (0, 2) else 0.042
        mz = 0.362 + mh * 0.5
        r16.box(f"WR_Cap_{i}", (0.140, 0.156, mh), (cx, 0, mz), m=st_cap if i % 2 == 0 else st_2, bev=0.014)

    # Subtle flared stone buttress piers at ends (flush within interlocking seam)
    for sx in (-1, 1):
        r16.box(f"WR_Pier_{sx}", (0.088, 0.175, 0.28), (sx * 0.265, 0, 0.14), m=st_3, bev=0.014)

    # Soft sunlit meadow moss cushions & tiny cream wildflowers hugging base stones!
    for i, (mx, my, sx, sz) in enumerate(((-0.18, -0.082, 1.5, 0.8), (0.09, -0.080, 1.2, 0.7), (-0.06, 0.082, 1.4, 0.8), (0.20, 0.078, 1.1, 0.65))):
        r16.sphere(f"WR_Moss_{i}", 0.030, (sx, 0.95, sz), (mx, my, 0.026), m=moss)
        if i in (0, 2):
            r16.sphere(f"WR_Flo_{i}", 0.012, (1, 1, 0.65), (mx + 0.014, my - 0.008, 0.046), m=flower)

    # Subtle draped moss patch kissing one upper corner stone
    r16.sphere("WR_TopMoss", 0.028, (1.7, 0.9, 0.55), (-0.11, -0.062, 0.348), m=moss)

    r16.ground_and_export("border_wall_rough")
    render_wall("border_wall_rough")


if __name__ == "__main__":
    build_wall_normal()
    build_wall_rough()
    print("WALLS_R23_DONE")

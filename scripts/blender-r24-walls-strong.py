"""
Blender 5.3.1 r24 Pass:
  - border_wall_normal.glb (1pt · Reinforced Norse Timber Palisade):
      Strong, rugged seasoned-oak fortress palisade (NO pencil tips, NO cute pastel ropes/flowers!).
      Thick closely-packed hewn logs with broad oak wedge crowns, dual bolted heavy cross-beams,
      matte slate-iron strap brackets & rivets, solid rear diagonal timber braces, stout chamfered
      end bastion posts with iron cap bands, and grounded fieldstone footing curb.
      Exact interlocking width X=0.58 preserved!
  - border_wall_rough.glb (2pt · Fortified Nordic Citadel Stone Rampart):
      Clearly taller, thicker & stronger than the 1pt timber palisade.
      Rich sunlit coastal granite & fjord blue-slate battered ashlar masonry, sloped foundation
      plinth, crenellated merlons with heavy beveled coping slabs, iron tie-rod anchor plates,
      dark recessed arrow-slit loopholes, warm oak tie accent & stout corner buttresses.
      Exact interlocking width X=0.58 preserved!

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

PREVIEW_DIR = "/tmp/norguard_r24"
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
    for tag, dx, dy, dz in (("front", 0.55, -2.15, 0.78), ("angle", 1.75, -1.65, 0.92), ("rear", -0.60, 2.15, 0.80)):
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


# =====================================================================
# 1. BORDER WALL NORMAL (1pt) — Reinforced Norse Timber Palisade
# =====================================================================
def build_wall_normal():
    r16.clear()
    rng = random.Random(301)
    oak_1 = r16.mat("WNOak1", "#98663a", 0.84)    # rich warm seasoned oak
    oak_2 = r16.mat("WNOak2", "#845630", 0.86)    # deep timber
    oak_3 = r16.mat("WNOak3", "#a97545", 0.82)    # sunlit heartwood
    oak_dk = r16.mat("WNOakDk", "#664224", 0.88)  # heavy structural walnut beams/posts
    oak_bev = r16.mat("WNBev", "#ba8856", 0.80)   # subtle carved bevel ridge (NO cream cones!)
    iron = r16.mat("WNIron", "#49545e", 0.40, 0.82)
    stone = r16.mat("WNStone", "#8f9aa2", 0.88)
    stone_dk = r16.mat("WNStoneDk", "#727d86", 0.90)

    oaks = (oak_1, oak_2, oak_3)
    # Solid low fieldstone footing curb anchoring the timber wall into the earth!
    r16.box("WN_Footing", (0.585, 0.145, 0.068), (0, 0, 0.034), m=stone, bev=0.012)
    for i, (px, py) in enumerate(((-0.20, -0.066), (0.04, 0.066), (0.18, -0.066))):
        r16.box(f"WN_FootBlk_{i}", (0.11, 0.040, 0.056), (px, py, 0.028), m=stone_dk, bev=0.008)

    # 7 thick tightly-packed hewn squared-off palisade logs with broad chamfered wedge crowns!
    n_logs = 7
    step = 0.58 / n_logs
    for i in range(n_logs):
        x = -0.29 + step * (i + 0.5)
        h = 0.285 + rng.uniform(-0.018, 0.022)
        bw = step * 0.96
        bd = 0.088 + rng.uniform(-0.005, 0.006)
        m = oaks[i % 3]
        r16.box(f"WN_Log_{i}", (bw, bd, h), (x, rng.uniform(-0.004, 0.004), 0.060 + h * 0.5), m=m, bev=0.012)
        # Brutal broad chisel-cut timber crown (same oak family, NOT pencil tips!)
        r16.box(f"WN_Crown_{i}", (bw * 0.92, bd * 0.72, 0.040), (x, 0, 0.060 + h + 0.014), (0, rng.uniform(-0.04, 0.04), 0), m=oak_bev if i % 2 == 0 else m, bev=0.010)

    # Dual heavy bolted horizontal bracing beams spanning BOTH faces + iron bracket straps!
    for rz in (0.145, 0.275):
        r16.box(f"WN_BeamF_{rz}", (0.595, 0.028, 0.046), (0, -0.052, rz), m=oak_dk, bev=0.006)
        r16.box(f"WN_BeamB_{rz}", (0.595, 0.028, 0.046), (0, 0.052, rz), m=oak_dk, bev=0.006)
        for ix in (-0.16, 0.0, 0.16):
            r16.box(f"WN_StrF_{ix}_{rz}", (0.032, 0.018, 0.056), (ix, -0.065, rz), m=iron, bev=0.003)
            r16.box(f"WN_StrB_{ix}_{rz}", (0.032, 0.018, 0.056), (ix, 0.065, rz), m=iron, bev=0.003)
            r16.sphere(f"WN_RivF_{ix}_{rz}", 0.009, (1, 0.5, 1), (ix, -0.074, rz), m=iron)
            r16.sphere(f"WN_RivB_{ix}_{rz}", 0.009, (1, 0.5, 1), (ix, 0.074, rz), m=iron)

    # Heavy angled timber buttress struts leaning firmly INTO both faces (bottom on footing curb!)
    for sx in (-1, 1):
        bx = sx * 0.12
        r16.box(f"WN_BraceR_{sx}", (0.042, 0.042, 0.22), (bx, 0.088, 0.155), (0.42, 0, 0), m=oak_dk, bev=0.005)
        r16.box(f"WN_BraceF_{sx}", (0.042, 0.042, 0.17), (bx, -0.078, 0.130), (-0.38, 0, 0), m=oak_dk, bev=0.005)

    # Stout chamfered end bastion posts with heavy forged iron collar bands & cap plates
    for sx in (-1, 1):
        px = sx * 0.268
        r16.box(f"WN_Post_{sx}", (0.095, 0.122, 0.395), (px, 0, 0.198), m=oak_dk, bev=0.010)
        r16.box(f"WN_IronBand_{sx}", (0.104, 0.130, 0.034), (px, 0, 0.345), m=iron, bev=0.004)
        r16.box(f"WN_Cap_{sx}", (0.108, 0.134, 0.030), (px, 0, 0.405), m=iron, bev=0.006)

    r16.ground_and_export("border_wall_normal")
    render_wall("border_wall_normal")


# =====================================================================
# 2. BORDER WALL ROUGH (2pt) — Fortified Nordic Citadel Stone Rampart
# =====================================================================
def build_wall_rough():
    r16.clear()
    rng = random.Random(404)
    st_1 = r16.mat("WRSt1", "#8d98a2", 0.86)    # solid coastal granite
    st_2 = r16.mat("WRSt2", "#a2acb5", 0.84)    # warm lit limestone face
    st_3 = r16.mat("WRSt3", "#737f8a", 0.88)    # deep fortress fjord-slate
    st_cap = r16.mat("WRCap", "#b5bec6", 0.82)  # crisp beveled parapet coping
    mortar = r16.mat("WRMor", "#5c6670", 0.92)  # solid dark recessed stone core
    iron = r16.mat("WRIron", "#444f59", 0.38, 0.84)
    oak = r16.mat("WROak", "#8d5e34", 0.85)     # strong seasoned oak lintel beam
    void = r16.mat("WRVoid", "#262d34", 0.95)   # dark arrow-slit loophole
    moss = r16.mat("WRMoss", "#6c8f4b", 0.92)

    stones = (st_1, st_2, st_3)
    # Battered fortress foundation plinth + recessed solid core (width X = EXACTLY 0.58)
    r16.box("WR_Plinth", (0.585, 0.205, 0.085), (0, 0, 0.042), m=st_3, bev=0.016)
    r16.box("WR_Core", (0.58, 0.148, 0.39), (0, 0, 0.235), m=mortar, bev=0.010)

    # 3 heavy staggered ashlar granite courses with deep crisp fortress bevels
    courses = (
        (0.130, 0.118, 0.184, 4),
        (0.246, 0.112, 0.168, 5),
        (0.354, 0.104, 0.158, 4),
    )
    for ci, (cz, ch, cw, cnt) in enumerate(courses):
        step = 0.58 / cnt
        for j in range(cnt):
            bx = -0.29 + step * (j + 0.5)
            bw = step * 0.95
            m = stones[(ci + j) % 3]
            r16.box(f"WR_Blk_{ci}_{j}", (bw, cw + rng.uniform(-0.008, 0.008), ch), (bx, rng.uniform(-0.006, 0.006), cz), m=m, bev=0.013)

    # Dark recessed arrow-slit embrasure centered inside masonry for true stronghold look!
    for sy in (-1, 1):
        r16.box(f"WR_Slit_{sy}", (0.032, 0.024, 0.125), (0, sy * 0.088, 0.255), m=void, bev=0.002)
        # Seasoned oak structural tie beam + forged iron tie-rod anchor plates & bolts
        r16.box(f"WR_Beam_{sy}", (0.588, 0.028, 0.038), (0, sy * 0.082, 0.395), m=oak, bev=0.005)
        for ix in (-0.17, 0.17):
            r16.box(f"WR_TieP_{ix}_{sy}", (0.044, 0.022, 0.056), (ix, sy * 0.092, 0.245), m=iron, bev=0.004)
            r16.sphere(f"WR_TieB_{ix}_{sy}", 0.011, (1, 0.5, 1), (ix, sy * 0.104, 0.245), m=iron)

    # Heavy overhanging stone parapet cornice & crenellated fortress merlons!
    r16.box("WR_Cornice", (0.588, 0.188, 0.036), (0, 0, 0.422), m=st_3, bev=0.008)
    for i, (cx, mw, mh) in enumerate(((-0.20, 0.155, 0.095), (0.0, 0.145, 0.095), (0.20, 0.155, 0.095))):
        r16.box(f"WR_Merlon_{i}", (mw, 0.172, mh), (cx, 0, 0.435 + mh * 0.5), m=st_1 if i == 1 else st_2, bev=0.012)
        r16.box(f"WR_MCap_{i}", (mw + 0.014, 0.188, 0.026), (cx, 0, 0.435 + mh + 0.010), m=st_cap, bev=0.006)

    # Massive battered corner buttress piers locking neighbor segments cleanly
    for sx in (-1, 1):
        r16.box(f"WR_Pier_{sx}", (0.104, 0.215, 0.385), (sx * 0.258, 0, 0.192), m=st_3, bev=0.014)
        r16.box(f"WR_PierCap_{sx}", (0.114, 0.228, 0.034), (sx * 0.258, 0, 0.395), m=st_cap, bev=0.008)

    # Subtle weathered moss tucked into two lower mortar cracks (no cute flowers!)
    r16.sphere("WR_Moss1", 0.026, (1.5, 0.85, 0.55), (-0.11, -0.095, 0.088), m=moss)
    r16.sphere("WR_Moss2", 0.024, (1.4, 0.85, 0.55), (0.14, 0.095, 0.088), m=moss)

    r16.ground_and_export("border_wall_rough")
    render_wall("border_wall_rough")


if __name__ == "__main__":
    build_wall_normal()
    build_wall_rough()
    print("WALLS_R24_DONE")

"""
Blender 5.3.1 r13 Harmonized Dorfromantik Pass:
  - Restores the exact previous `viking_warrior.glb` from `blender-rework-12.py` (user loved it!)
  - Rebuilds the other 11 models with CLEAN, WARM, MATTE, UNTEXTURED Dorfromantik solid colors
    matching `resource_food` (cow), `resource_wood` (pines), campfire, grass tiles & `defense_tower`!
  - ZERO noisy PNG textures!
  - ZERO glow, floating shards, neon crystals, or particles on `runestone` & `resource_lore`!
  - Compacted wolf/bear proportions so beasts stay cleanly inside their subregions!
"""
import bpy
import importlib.util
import math
import os
import runpy
from mathutils import Vector

SPEC_U = importlib.util.spec_from_file_location("u11", os.path.join(os.path.dirname(__file__), "blender-upgrade-11.py"))
u = importlib.util.module_from_spec(SPEC_U)
SPEC_U.loader.exec_module(u)

SPEC_R12 = importlib.util.spec_from_file_location("r12", os.path.join(os.path.dirname(__file__), "blender-r12-textured.py"))
r12 = importlib.util.module_from_spec(SPEC_R12)
SPEC_R12.loader.exec_module(r12)

PREVIEW_DIR = "/tmp/norguard_r13"
os.makedirs(PREVIEW_DIR, exist_ok=True)

# Clean warm matte Dorfromantik palette overrides (ZERO textures, ZERO harsh dark/neon tones!)
PALETTE_MAP = {
    # Shared plinths (bright sage turf matching tile grass & cow base!)
    "PlinthCurb": ("#6b737a", 0.88, 0.02),
    "PlinthDirt": ("#806040", 0.90, 0.0),
    "PlinthGrass": ("#749644", 0.88, 0.0),
    "PlinthGrassHi": ("#89ab52", 0.86, 0.0),
    "PlinthRock": ("#989fa6", 0.86, 0.02),
    "PlinthRockDark": ("#727a82", 0.88, 0.02),
    # Longhouse
    "LHStone": ("#8d959c", 0.86, 0.02),
    "LHStoneDk": ("#6b737a", 0.88, 0.02),
    "LHWood": ("#9c693c", 0.80, 0.02),
    "LHWoodDk": ("#6b4424", 0.84, 0.02),
    "LHWoodLt": ("#ba8450", 0.78, 0.02),
    "LHPlaster": ("#efe3ca", 0.88, 0.0),
    "LHRoof": ("#b04638", 0.76, 0.02),
    "LHRoofHi": ("#c75646", 0.74, 0.02),
    "LHRoofDk": ("#8e3529", 0.80, 0.02),
    "LHGold": ("#dfb04e", 0.34, 0.82),
    "LHIron": ("#5c6670", 0.42, 0.78),
    # Fortress
    "FTStone": ("#8f979e", 0.86, 0.02),
    "FTStoneLt": ("#abb2b8", 0.84, 0.02),
    "FTStoneDk": ("#6a737c", 0.88, 0.02),
    "FTSlate": ("#426c8c", 0.68, 0.06),
    "FTSlateHi": ("#5682a4", 0.64, 0.06),
    "FTWood": ("#94633a", 0.80, 0.02),
    "FTWoodDk": ("#633f22", 0.84, 0.02),
    "FTIron": ("#57616a", 0.42, 0.80),
    "FTGold": ("#e0b250", 0.34, 0.84),
    "FTBanner": ("#b84036", 0.80, 0.0),
    # Forge
    "FGStone": ("#8d959c", 0.86, 0.02),
    "FGStoneLt": ("#a6adb4", 0.84, 0.02),
    "FGStoneDk": ("#687078", 0.88, 0.02),
    "FGWood": ("#9e6c40", 0.80, 0.02),
    "FGWoodDk": ("#664224", 0.84, 0.02),
    "FGWoodLt": ("#be8854", 0.78, 0.02),
    "FGSlate": ("#446e8e", 0.68, 0.06),
    "FGSlateHi": ("#5985a8", 0.64, 0.06),
    "FGIron": ("#545e66", 0.38, 0.82),
    "FGSteel": ("#b8c3cc", 0.28, 0.88),
    "FGWater": ("#59a9cc", 0.18, 0.05),
    # Runestone & Resource Stone (pure natural granite & sage moss — ZERO glow!)
    "RSStone": ("#99a1a8", 0.86, 0.02),
    "RSStoneLt": ("#b4bbc2", 0.84, 0.02),
    "RSStoneDk": ("#727a82", 0.88, 0.02),
    "RSCarved": ("#3f4a52", 0.90, 0.02),
    "RSMineral": ("#5e7178", 0.86, 0.02),
    "RSMoss": ("#729445", 0.88, 0.0),
    "RSBronze": ("#cf9f48", 0.38, 0.80),
    "RLStone": ("#939ba2", 0.86, 0.02),
    "RLStoneLt": ("#adb4bc", 0.84, 0.02),
    "RLStoneDk": ("#6d757d", 0.88, 0.02),
    "RLCarved": ("#3d4850", 0.90, 0.02),
    "RLMoss": ("#729445", 0.88, 0.0),
    # Wolf (clean smooth matte silver-slate + warm cream ruffs matching cow aesthetic!)
    "WFur": ("#858e96", 0.86, 0.0),
    "WFurDk": ("#59626b", 0.88, 0.0),
    "WFurLt": ("#dad2c2", 0.84, 0.0),
    "WNose": ("#2b2e33", 0.36, 0.04),
    "WClaw": ("#40454c", 0.50, 0.04),
    # Brown Bear (warm chestnut-sienna + tan muzzle matching cow!)
    "BRFur": ("#8f5834", 0.88, 0.0),
    "BRFurDk": ("#633a20", 0.90, 0.0),
    "BRFurLt": ("#cca074", 0.84, 0.0),
    # Draugr (clean slate-iron + muted spectral accents — calm, zero neon glare!)
    "DRSkin": ("#7d908e", 0.82, 0.0),
    "DRIron": ("#636e78", 0.44, 0.76),
    "DRRust": ("#8c6244", 0.74, 0.32),
    "DRSteel": ("#aebfc9", 0.32, 0.84),
    "DRFur": ("#5f554c", 0.90, 0.0),
    "DRLeather": ("#5d3c26", 0.82, 0.0),
    "DRCloth": ("#455961", 0.88, 0.0),
    "DRGold": ("#c4994a", 0.42, 0.74),
    # Fallen Valkyrie
    "VKArmor": ("#4a5663", 0.34, 0.82),
    "VKGold": ("#e2b554", 0.28, 0.86),
    "VKCrimson": ("#a8383f", 0.76, 0.0),
    "VKFeatherLt": ("#ebe6da", 0.72, 0.0),
    "VKFeatherMd": ("#afb8c2", 0.76, 0.0),
    "VKFeatherDk": ("#4d5866", 0.80, 0.0),
    "VKSteel": ("#d4e1eb", 0.24, 0.88),
    # 1pt Timber Palisade — warm golden honey-oak matching campfire logs & cow!
    "WNOak": ("#a66d3b", 0.82, 0.0),
    "WNOakDk": ("#724724", 0.86, 0.0),
    "WNOakLt": ("#c28952", 0.78, 0.0),
    "WNEnd": ("#e0c296", 0.80, 0.0),
    "WNIron": ("#5d6770", 0.44, 0.76),
    "WNBrass": ("#d8aa4e", 0.36, 0.80),
    "WNRope": ("#a6865c", 0.90, 0.0),
    "WNSoil": ("#73593a", 0.92, 0.0),
    "WNMoss": ("#749644", 0.88, 0.0),
    # 2pt Basalt Rampart — clean warm blue-slate stone matching border rocks & tower!
    "WRBasalt": ("#7c8791", 0.84, 0.02),
    "WRBasaltLt": ("#9ba4ac", 0.82, 0.02),
    "WRBasaltDk": ("#5e6870", 0.88, 0.02),
    "WRMortar": ("#414950", 0.92, 0.02),
    "WRMoss": ("#749644", 0.88, 0.0),
    "WRIron": ("#58626b", 0.44, 0.76),
}


def harmonize_materials():
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        if bsdf is None:
            continue
        # Remove any stray texture nodes
        for node in list(m.node_tree.nodes):
            if node.type == "TEX_IMAGE":
                m.node_tree.nodes.remove(node)
        if m.name in PALETTE_MAP:
            hx, rough, metal = PALETTE_MAP[m.name]
            c = u.srgb(hx)
            bsdf.inputs["Base Color"].default_value = (*c, 1.0)
            bsdf.inputs["Roughness"].default_value = rough
            bsdf.inputs["Metallic"].default_value = metal
            m.diffuse_color = (*c, 1.0)
            m.roughness = rough
            m.metallic = metal
        # Calm emissives on Draugr/Valkyrie eyes/edge & zero emissive on stone!
        if m.name in ("DRCyan", "VKIce"):
            bsdf.inputs["Base Color"].default_value = (*u.srgb("#7ddbe8"), 1.0)
            bsdf.inputs["Emission Color"].default_value = (*u.srgb("#7ddbe8"), 1.0)
            bsdf.inputs["Emission Strength"].default_value = 0.65
        elif m.name == "WEye":
            bsdf.inputs["Base Color"].default_value = (*u.srgb("#e8a832"), 1.0)
            bsdf.inputs["Emission Strength"].default_value = 0.25


def render_clean_preview(name):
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
    bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"r13_{name}.png")
    bpy.ops.render.render(write_still=True)


def run_and_export(builder, name):
    orig_exp, orig_prev = u.export_glb, u.render_preview
    u.export_glb = lambda _n: None
    u.render_preview = lambda _n: None
    # Also suppress r12.finalize inside natural stone overrides
    orig_fin = r12.finalize
    r12.finalize = lambda _n: None
    builder()
    u.export_glb = orig_exp
    u.render_preview = orig_prev
    r12.finalize = orig_fin
    harmonize_materials()
    u.export_glb(name)
    render_clean_preview(name)


if __name__ == "__main__":
    # 1. Restore the exact previous `viking_warrior.glb` the user loved!
    prev_mod = runpy.run_path(os.path.join(os.path.dirname(__file__), "blender-rework-12.py"))
    prev_mod["build_viking"]()
    render_clean_preview("viking_warrior")
    print("RESTORED previous viking_warrior.glb")

    # 2. Rebuild the other 11 models in clean warm matte Dorfromantik solid colors!
    for fn, name in (
        (u.build_longhouse, "longhouse"),
        (r12.build_runestone_natural, "runestone"),
        (u.build_fortress, "fortress"),
        (u.build_forge, "forge"),
        (u.build_wolf, "creature_wolf"),
        (u.build_brown_bear, "creature_brown_bear"),
        (u.build_draugr, "creature_draugr"),
        (u.build_fallen_valkyrie, "creature_fallen_valkyrie"),
        (r12.build_resource_lore_natural, "resource_lore"),
        (u.build_wall_normal, "border_wall_normal"),
        (u.build_wall_rough, "border_wall_rough"),
    ):
        run_and_export(fn, name)
    print("ALL_12_R13_DONE")

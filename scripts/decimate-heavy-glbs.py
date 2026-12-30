"""Gentle UV- and pivot-preserving decimation for Norguard's heaviest GLB models.

Keeps silhouettes, baked WebP textures, EMPTY pivots, and dynamic `clan_tint` intact
while cutting total triangle counts by ~60-75% (especially border_wall_normal which
is cloned 40-60x per board!).
"""

import os
import sys
import bpy

MODELS_DIR = os.path.abspath("packages/web/public/models")
OUT_DIR = "/tmp/norguard_decimated"
os.makedirs(OUT_DIR, exist_ok=True)

# (model_id, target_ratio, is_rigged_with_pivots)
TARGETS = [
    ("border_wall_normal", 0.28, False),
    ("longship", 0.30, False),
    ("defense_tower", 0.36, False),
    ("fortress", 0.38, False),
    ("woodcutters_hut", 0.38, False),
    ("food_silo", 0.38, False),
    ("longhouse", 0.40, False),
    ("altar_of_kings", 0.45, False),
    ("forge", 0.48, False),
    ("viking_warrior", 0.38, True),
    ("creature_fallen_valkyrie", 0.35, True),
    ("creature_kaija", 0.38, True),
    ("creature_draugr", 0.42, True),
    ("creature_wolf", 0.42, True),
    ("creature_brown_bear", 0.42, True),
]


def decimate_one(model_id, ratio, rigged):
    src = os.path.join(MODELS_DIR, f"{model_id}.glb")
    if not os.path.exists(src):
        print(f"SKIP missing {model_id}")
        return
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    before_faces = sum(len(o.data.polygons) for o in meshes)
    before_verts = sum(len(o.data.vertices) for o in meshes)
    before_pivots = sorted(o.name for o in bpy.data.objects if o.type == "EMPTY")

    for obj in meshes:
        if len(obj.data.polygons) < 40:
            continue
        mod = obj.modifiers.new(name="PerfDecimate", type="DECIMATE")
        if model_id == "border_wall_normal":
            mod.decimate_type = "DISSOLVE"
            mod.angle_limit = 0.14
            mod.delimit = {"UV", "MATERIAL", "SHARP"}
        else:
            mod.decimate_type = "COLLAPSE"
            mod.ratio = ratio
            mod.use_collapse_triangulate = False
            # Preserve UV seams & sharp/material boundaries so baked textures never smear!
            mod.delimit = {"MATERIAL", "SHARP"} if rigged else {"UV", "MATERIAL", "SHARP"}
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception as exc:
            print(f"WARN {model_id}/{obj.name}: {exc}")

    after_meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    after_faces = sum(len(o.data.polygons) for o in after_meshes)
    after_verts = sum(len(o.data.vertices) for o in after_meshes)
    after_pivots = sorted(o.name for o in bpy.data.objects if o.type == "EMPTY")
    assert before_pivots == after_pivots, f"Pivot mismatch on {model_id}"

    out_path = os.path.join(OUT_DIR, f"{model_id}.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_apply=not rigged,
        export_image_format="WEBP" if not rigged else "AUTO",
        export_image_quality=85,
    )
    print(
        f"OK {model_id:25s} | faces {before_faces:5d} -> {after_faces:5d} "
        f"| verts {before_verts:5d} -> {after_verts:5d} "
        f"| {os.path.getsize(src)//1024:4d}KB -> {os.path.getsize(out_path)//1024:4d}KB"
    )


def main():
    only = set(sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else None
    for m, r, rig in TARGETS:
        if only and m not in only:
            continue
        decimate_one(m, r, rig)


if __name__ == "__main__":
    main()

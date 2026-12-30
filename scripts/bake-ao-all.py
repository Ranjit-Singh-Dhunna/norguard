"""Bake soft Cycles ambient occlusion + packed PBR textures onto Norguard static GLB models.

Uses the installed `wasd_bake` Blender 5.3.1 extension (Cycles offline bake) to:
1. Unwrap each static model's joined geometry into a clean non-overlapping UV atlas.
2. Bake Base Color, Roughness, Metallic, Emission (when present), and Ambient Occlusion.
3. Multiply soft crevice AO into Base Color (ao_into_color=0.42) for rich tabletop depth.
4. Collapse dozens of separate mesh parts & materials into 1 draw call per model.
5. Export crisp, compact GLBs using WebP textures (smaller than the unbaked originals!).

Animated / clan-tinted rigs (viking_warrior, creature_*) are intentionally skipped so
their EMPTY pivot hierarchies and dynamic `clan_tint` materials remain intact.
"""

import os
import sys
import bpy
import bl_ext.user_default.wasd_bake as bake
from mathutils import Vector

MODELS_DIR = os.path.abspath("packages/web/public/models")
OUT_DIR = "/tmp/norguard_baked"
PREVIEW_DIR = os.path.join(OUT_DIR, "previews")
os.makedirs(PREVIEW_DIR, exist_ok=True)

# (model_id, atlas_size, ao_strength, allow_emission)
TARGETS = [
    # Hero buildings & ship
    ("longhouse", 1024, 0.44, True),
    ("fortress", 1024, 0.44, True),
    ("forge", 1024, 0.44, True),
    ("woodcutters_hut", 1024, 0.42, True),
    ("food_silo", 1024, 0.42, True),
    ("training_camp", 1024, 0.42, True),
    ("defense_tower", 1024, 0.42, True),
    ("altar_of_kings", 1024, 0.40, True),
    ("runestone", 1024, 0.42, True),
    ("menhir", 1024, 0.40, True),
    ("longship", 1024, 0.42, False),
    # Walls, cave & resources
    ("border_wall_normal", 768, 0.40, False),
    ("border_wall_rough", 768, 0.38, False),
    ("cave", 768, 0.42, False),
    ("resource_food", 768, 0.36, False),
    ("resource_wood", 768, 0.36, False),
    ("resource_lore", 768, 0.38, False),
]


def join_all_meshes(name):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = name
    for o in list(bpy.data.objects):
        if o != joined and o.type == "EMPTY":
            bpy.data.objects.remove(o, do_unlink=True)
    joined.parent = None
    bpy.context.view_layer.update()
    return joined


def has_meaningful_emission():
    for mat in bpy.data.materials:
        if not mat or not mat.node_tree:
            continue
        for n in mat.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                es = n.inputs.get("Emission Strength")
                if es and (es.is_linked or es.default_value > 0.05):
                    col = n.inputs.get("Emission Color")
                    if col and (col.is_linked or max(col.default_value[:3]) > 0.05):
                        return True
    return False


def render_thumb(out_path):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 400
    scene.render.resolution_y = 320
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    world = scene.world or bpy.data.worlds.new("W")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.14, 0.17, 0.21, 1.0)
        bg.inputs[1].default_value = 0.85

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    ctr = (mn + mx) * 0.5
    rad = max((mx - mn).length * 0.5, 0.1)

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 42
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = ctr + Vector((rad * 1.9, -rad * 2.1, rad * 1.25))
    cam.rotation_euler = (ctr - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    for loc, energy, col in [
        (ctr + Vector((4, -4, 6)), 4.0, (1.0, 0.96, 0.88)),
        (ctr + Vector((-5, 3, 4)), 1.6, (0.78, 0.88, 1.0)),
    ]:
        ld = bpy.data.lights.new("L", "SUN")
        ld.energy = energy
        ld.color = col
        lo = bpy.data.objects.new("L", ld)
        bpy.context.collection.objects.link(lo)
        lo.rotation_euler = (ctr - loc).to_track_quat("-Z", "Y").to_euler()

    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    for o in list(bpy.data.objects):
        if o.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.context.view_layer.update()


def main():
    only = set(sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else None
    total_before = 0
    total_after = 0
    for model_id, size, ao_amt, allow_emit in TARGETS:
        if only and model_id not in only:
            continue
        src = os.path.join(MODELS_DIR, f"{model_id}.glb")
        if not os.path.exists(src):
            print(f"SKIP missing {model_id}")
            continue

        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=src)

        before_meshes = len([o for o in bpy.data.objects if o.type == "MESH"])
        before_mats = len(bpy.data.materials)
        before_kb = os.path.getsize(src) // 1024
        use_emit = allow_emit and has_meaningful_emission()
        maps = ("color", "roughness", "metallic", "emission", "ao") if use_emit else ("color", "roughness", "metallic", "ao")

        try:
            obj = join_all_meshes(model_id)
            res = bake.textures(
                obj,
                size=size,
                maps=maps,
                margin=8,
                ao_into_color=ao_amt,
                ao_samples=48,
                samples=4,
            )
            dst = os.path.join(OUT_DIR, f"{model_id}.glb")
            bpy.ops.export_scene.gltf(
                filepath=dst,
                export_format="GLB",
                export_apply=True,
                export_image_format="WEBP",
                export_image_quality=88,
            )
            after_kb = os.path.getsize(dst) // 1024
            total_before += before_kb
            total_after += after_kb
            render_thumb(os.path.join(PREVIEW_DIR, f"{model_id}.png"))
            print(
                f"OK {model_id:20s} | meshes {before_meshes:3d}->1 | mats {before_mats:2d}->1 "
                f"| emit={str(use_emit):5s} | {before_kb:4d}KB -> {after_kb:4d}KB | {res.get('seconds', 0):.1f}s"
            )
        except Exception as exc:
            print(f"FAIL {model_id}: {exc}")

    print(f"TOTAL: {total_before}KB -> {total_after}KB")


if __name__ == "__main__":
    main()

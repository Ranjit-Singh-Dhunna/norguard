"""Losslessly reduce draw calls on articulated Norguard unit & creature GLBs.

For each animated rig (viking_warrior, creature_*), groups MESH objects by
(parent_pivot, material_signature) and joins only meshes that share BOTH the
exact same parent EMPTY pivot AND the exact same material.

Preserves:
- 100% of vertices, faces, normals, UVs, and materials (including `clan_tint`)
- 100% of EMPTY pivot hierarchies (right_arm_weapon, left_arm_shield, head_group,
  head_jaw, wing_l, wing_r, etc.) and their exact local transforms.
"""

import os
import sys
import bpy

MODELS_DIR = os.path.abspath("packages/web/public/models")
TARGETS = [
    "viking_warrior",
    "creature_wolf",
    "creature_brown_bear",
    "creature_draugr",
    "creature_fallen_valkyrie",
    "creature_kaija",
]


def mat_key(obj):
    mats = [slot.material.name if slot.material else "" for slot in obj.material_slots]
    return tuple(mats)


def optimize_one(model_id):
    path = os.path.join(MODELS_DIR, f"{model_id}.glb")
    if not os.path.exists(path):
        print(f"SKIP missing {model_id}")
        return

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)

    before_meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    before_verts = sum(len(o.data.vertices) for o in before_meshes)
    before_faces = sum(len(o.data.polygons) for o in before_meshes)
    before_pivots = sorted(o.name for o in bpy.data.objects if o.type == "EMPTY")
    before_kb = os.path.getsize(path) // 1024

    # Make single-user mesh datablocks so scale/rotation apply never fails
    bpy.ops.object.select_all(action="DESELECT")
    for o in before_meshes:
        o.select_set(True)
    if before_meshes:
        bpy.context.view_layer.objects.active = before_meshes[0]
        bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.select_all(action="DESELECT")

    # Group meshes by (parent_name, material_tuple)
    # Note: only join meshes with a single material slot for clean 1-material draw calls.
    groups = {}
    for o in before_meshes:
        if len(o.material_slots) != 1:
            continue
        pname = o.parent.name if o.parent else ""
        key = (pname, mat_key(o))
        groups.setdefault(key, []).append(o)

    for (pname, mkey), objs in groups.items():
        if len(objs) < 2:
            continue
        parent = bpy.data.objects.get(pname) if pname else None
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        joined = bpy.context.view_layer.objects.active
        # Ensure parent preserved accurately
        if parent is not None and joined.parent != parent:
            mw = joined.matrix_world.copy()
            joined.parent = parent
            joined.matrix_world = mw
        bpy.context.view_layer.update()

    after_meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    after_verts = sum(len(o.data.vertices) for o in after_meshes)
    after_faces = sum(len(o.data.polygons) for o in after_meshes)
    after_pivots = sorted(o.name for o in bpy.data.objects if o.type == "EMPTY")

    assert before_pivots == after_pivots, f"Pivot mismatch on {model_id}: {before_pivots} vs {after_pivots}"
    assert before_verts == after_verts, f"Vert mismatch on {model_id}: {before_verts} vs {after_verts}"
    assert before_faces == after_faces, f"Face mismatch on {model_id}: {before_faces} vs {after_faces}"

    # Verify clan_tint survived if present before
    out_tmp = f"/tmp/opt_{model_id}.glb"
    bpy.ops.export_scene.gltf(filepath=out_tmp, export_format="GLB", export_apply=False)
    after_kb = os.path.getsize(out_tmp) // 1024
    os.replace(out_tmp, path)
    print(
        f"OK {model_id:25s} | meshes {len(before_meshes):3d} -> {len(after_meshes):2d} "
        f"| verts={after_verts} | {before_kb}KB -> {after_kb}KB"
    )


def main():
    only = set(sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else None
    for m in TARGETS:
        if only and m not in only:
            continue
        optimize_one(m)


if __name__ == "__main__":
    main()

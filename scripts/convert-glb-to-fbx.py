"""
Batch-convert all exported .glb 3D assets in packages/web/public/models/ into .fbx.

Usage (requires Blender installed locally):
    blender --background --python scripts/convert-glb-to-fbx.py
"""
import os
import sys

try:
    import bpy
except ImportError:
    print("Blender Python (bpy) not found. Install Blender and run:")
    print("  blender --background --python scripts/convert-glb-to-fbx.py")
    sys.exit(1)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(ROOT, "packages", "web", "public", "models")

for name in sorted(os.listdir(MODELS_DIR)):
    if not name.endswith(".glb"):
        continue
    src = os.path.join(MODELS_DIR, name)
    dst = os.path.join(MODELS_DIR, name[:-4] + ".fbx")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    bpy.ops.export_scene.fbx(filepath=dst, use_selection=False, add_leaf_bones=False)
    print(f"Converted {name} -> {os.path.basename(dst)}")

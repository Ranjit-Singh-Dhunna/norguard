import runpy

assets = runpy.run_path('scripts/blender-rework-11-pro.py')
assets['build_runestone']()
assets['build_fortress']()
print('Rebuilt Runestone and Fortress with the detailed Blender pass.')

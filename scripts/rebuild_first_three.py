import runpy
assets = runpy.run_path('scripts/blender-rework-11-pro.py')
assets['build_viking']()
assets['build_wolf']()
assets['build_fortress']()
print('Rebuilt Viking Warrior, Wolf, Fortress with added authored geometry detail.')

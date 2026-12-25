import runpy

assets = runpy.run_path('scripts/blender-rework-12.py')
assets['build_viking']()
assets['build_wolf']()
assets['build_fortress']()
print('Rebuilt Viking Warrior, Wolf, and Fortress with the complete sculpted pass.')

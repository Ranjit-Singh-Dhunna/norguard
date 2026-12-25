import bpy, math
from mathutils import Vector

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
def mat(name, color, rough=.86):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.roughness=rough; m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF'); bs.inputs['Base Color'].default_value=(*color,1); bs.inputs['Roughness'].default_value=rough
    return m
wood=mat('Oiled dark oak',(.20,.105,.047)); woodlit=mat('Sun worn oak grain',(.34,.19,.075)); endgrain=mat('Fresh cut oak',(.48,.30,.13)); iron=mat('Forged iron',(.12,.15,.16),.42); rope=mat('Tarred binding',(.30,.22,.13))
def cube(name, loc, scale, material, bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o=bpy.context.object; o.name=name; o.dimensions=scale; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(material)
    if bevel:
      mod=o.modifiers.new('Worn rounded arris','BEVEL'); mod.width=bevel; mod.segments=2
      o.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL')
    return o
# distinct original: low Norse timber palisade with tapered stakes, rails and ironwork
for i in range(9):
    x=-.255+i*.064
    bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=.029, radius2=.006, depth=.34+(0.035 if i%2 else 0), location=(x,0,.19))
    stake=bpy.context.object; stake.name='Split oak pointed palisade stake'; stake.data.materials.append(wood); stake.rotation_euler[1]=.025*((i%3)-1)
    bevel=stake.modifiers.new('Soft split edges','BEVEL'); bevel.width=.006; bevel.segments=2
    stake.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    if i%2==0:
      cube('Raised grain on oak stake',(x-.008,-.010,.19),(.006,.004,.20),woodlit,.002)
    cube('Pale cut endgrain',(x,0,.355+(0.017 if i%2 else 0)),(.018,.018,.006),endgrain,.003)
for z in (.095,.245):
    cube('Continuous oak cross rail',(0,-.058,z),(.59,.055,.055),wood,.012)
    for x in (-.22,0,.22):
      cube('Forged rail strap',(x,-.089,z),(.018,.008,.055),iron,.003)
      # dark round nail heads
      bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=.009, location=(x,-.096,z)); bpy.context.object.name='Iron nail'; bpy.context.object.data.materials.append(iron)
# wrapped rope at both end posts, subtle and functional rather than decorative trim
for x in (-.285,.285):
    cube('Heavy end post',(x,0,.18),(.045,.07,.37),wood,.012)
    for z in (.13,.17,.21): cube('Rope binding',(x,-.039,z),(.052,.012,.009),rope,.003)
# visible faceted iron shoe plates make the stakes feel planted into the terrain
for i in range(9):
    x=-.255+i*.064
    cube('Iron foot collar',(x,-.036,.055),(.036,.012,.035),iron,.005)
bpy.ops.export_scene.gltf(filepath='packages/web/public/models/border_wall_normal.glb',export_format='GLB',export_apply=True)

# Rough border study: squat, interlocking basalt blocks with a broken ridge crest.
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
basalt=mat('Blue grey basalt',(.20,.25,.25)); face=mat('Lit basalt faces',(.32,.36,.34)); dark=mat('Deep joint shadow',(.095,.125,.13)); lichen=mat('Muted lichen',(.24,.29,.19))
for row in range(3):
    z=.07+row*.095; x=-.29+(row%2)*.05
    while x < .30:
        w=.085 if int((x+.4)*37+row)%3 else .12
        # Irregular stone blocks, staggered like a low dry-stone rampart.
        # Slightly irregular beveled masonry, with dark recessed joints and alternating faces.
        cube('Recessed dark mortar joint',(x,0,z),(w,.205,.102),dark,.012)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x,0,z))
        o=bpy.context.object; o.name='Rough fitted basalt block'; o.dimensions=(w-.009,.19,.092); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        o.rotation_euler[1]=((int((x+.4)*19+row)%3)-1)*.035
        o.data.materials.append(face if int((x+.4)*41+row)%3==0 else basalt)
        bevel=o.modifiers.new('Chipped softened stone arris','BEVEL'); bevel.width=.012; bevel.segments=1
        o.modifiers.new('Stone weighted normals','WEIGHTED_NORMAL')
        x += w+.006
for i,x in enumerate([-.26,-.13,0,.13,.26]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(x,-.01,.34+(0.025 if i%2 else 0)))
    o=bpy.context.object; o.name='Jagged ridge crest'; o.scale=(.07,.13,.10); o.data.materials.append(lichen if i%2 else face)
for x in (-.20,.20):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(x,-.105,.11))
    o=bpy.context.object; o.name='Lichen fleck'; o.scale=(.055,.012,.025); o.data.materials.append(lichen)
bpy.ops.export_scene.gltf(filepath='packages/web/public/models/border_wall_rough.glb',export_format='GLB',export_apply=True)

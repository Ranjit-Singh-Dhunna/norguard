"""
Blender 5.3.1 r21 Pass:
  - creature_draugr: CLEAN ground-up rebuild (zero r16/r17/r18 clutter!)
      * Crisp, cohesive Dorfromantik Barrow King silhouette (no messy stacked harness/backplates/studs)
      * Seamless joint-to-joint lofted arms for BOTH arms (shoulder -> elbow -> vambrace -> wrist!)
      * Real sculpted armored hands with thumbs & curled fingers (right hand gripping axe, left clawed gauntlet!)
      * Local-space Runic Nordic Battleaxe (zero shield, zero misalignment!)
      * All 3 combat animation pivots preserved identically: head_group, left_arm_shield, right_arm_weapon

Clean warm matte Dorfromantik solid-color style (zero PNG textures).
"""
import bpy
import importlib.util
import math
import os
from mathutils import Matrix, Vector

HERE = os.path.dirname(__file__)
spec = importlib.util.spec_from_file_location("r16", os.path.join(HERE, "blender-r16-sculpted.py"))
r16 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r16)

PREVIEW_DIR = "/tmp/norguard_r21"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def add_local(obj, parent):
    obj.parent = parent
    obj.matrix_parent_inverse = Matrix.Identity(4)
    return obj


def build_hand_fist(prefix, hand_pos, arm_dir, m_armor, m_bronze, m_skin, parent):
    """Build a solid sculpted armored right fist holding a vertical-ish weapon haft."""
    hx, hy, hz = hand_pos
    r16.box(f"{prefix}_Palm", (0.088, 0.095, 0.082), (hx, hy, hz), m=m_armor, bev=0.014, parent=parent)
    r16.box(f"{prefix}_Knuck", (0.096, 0.032, 0.056), (hx, hy - 0.044, hz + 0.008), m=m_bronze, bev=0.006, parent=parent)
    # 4 curled armored fingers wrapping front of haft
    for i, fz in enumerate((-0.028, -0.009, 0.010, 0.029)):
        r16.box(f"{prefix}_Fing_{i}", (0.082, 0.054, 0.017), (hx, hy - 0.024, hz + fz), (0.0, 0.0, 0.0), m=m_armor, bev=0.005, parent=parent)
    # Thumb tucked across top of curled fingers
    r16.box(f"{prefix}_Thumb", (0.034, 0.052, 0.028), (hx + 0.038, hy - 0.038, hz + 0.028), (0.35, 0.0, 0.35), m=m_skin, bev=0.005, parent=parent)


def build_clawed_hand(prefix, hand_pos, m_armor, m_bronze, m_claw, m_skin, parent):
    """Build an intimidating sculpted armored left gauntlet with spread curved claws."""
    hx, hy, hz = hand_pos
    # Wrist cuff transition + beveled armored palm + bronze knuckle guard
    r16.box(f"{prefix}_Palm", (0.092, 0.105, 0.082), (hx, hy, hz), (0.18, 0, -0.15), m=m_armor, bev=0.016, parent=parent)
    r16.box(f"{prefix}_Knuck", (0.098, 0.040, 0.038), (hx + 0.012, hy - 0.048, hz + 0.018), (0.18, 0, -0.15), m=m_bronze, bev=0.006, parent=parent)
    # 4 articulated segmented curled claws (proximal knuckle + tapered claw tip)
    for i, ox in enumerate((-0.036, -0.012, 0.012, 0.036)):
        cx = hx + ox
        r16.box(f"{prefix}_Dig_{i}", (0.024, 0.052, 0.028), (cx, hy - 0.056, hz - 0.010), (0.65, 0, -0.12 + i * 0.06), m=m_skin, bev=0.005, parent=parent)
        r16.cyl(f"{prefix}_Claw_{i}", 0.016, 0.004, 0.072, 6, (cx, hy - 0.074, hz - 0.044), (math.pi - 0.55, 0, 0), m=m_claw, parent=parent)
    # Opposable thumb + claw on inner side
    r16.box(f"{prefix}_Thumb", (0.030, 0.050, 0.028), (hx - 0.052, hy - 0.032, hz - 0.008), (0.45, -0.45, 0.25), m=m_skin, bev=0.005, parent=parent)
    r16.cyl(f"{prefix}_TClaw", 0.014, 0.004, 0.050, 6, (hx - 0.064, hy - 0.050, hz - 0.032), (math.pi - 0.45, 0.45, 0), m=m_claw, parent=parent)


def render_closeups(name):
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    xs, ys, zs = [], [], []
    for o in meshes:
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            xs.append(w.x); ys.append(w.y); zs.append(w.z)
    cx = (min(xs) + max(xs)) / 2; cy = (min(ys) + max(ys)) / 2; cz = (min(zs) + max(zs)) / 2
    rad = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)) * 0.72
    bpy.context.scene.render.engine = "BLENDER_WORKBENCH"
    bpy.context.scene.display.shading.light = "STUDIO"
    bpy.context.scene.display.shading.color_type = "MATERIAL"
    bpy.context.scene.display.shading.show_cavity = True
    bpy.context.scene.render.resolution_x = 420
    bpy.context.scene.render.resolution_y = 400
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.20, 0.28, 0.34)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 50
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    angles = (
        ("front", 1.25, -1.95, 0.55),
        ("right_back", 1.75, 1.45, 0.55),
        ("left_front", -1.80, -1.45, 0.48),
        ("left_back", -1.80, 1.40, 0.55),
    )
    for tag, dx, dy, dz in angles:
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz + 0.05)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


def build_draugr_clean():
    r16.clear()
    skin = r16.mat("DRSkin", "#7a9492", 0.80)
    iron = r16.mat("DRIron", "#46515c", 0.38, 0.84)
    iron_lt = r16.mat("DRIronLt", "#667482", 0.32, 0.86)
    bronze = r16.mat("DRBronze", "#cfa04c", 0.32, 0.86)
    steel = r16.mat("DRSteel", "#b8cad6", 0.24, 0.92)
    steel_hi = r16.mat("DRSteelHi", "#e0eff8", 0.18, 0.94)
    cape = r16.mat("DRCape", "#32444d", 0.90)
    fur = r16.mat("DRFur", "#4c433b", 0.90)
    leather = r16.mat("DRLeather", "#4e3320", 0.84)
    wood_dk = r16.mat("DRWoodDk", "#3e2d24", 0.84)
    bone = r16.mat("DRBone", "#e4dac4", 0.72)
    crimson = r16.mat("DRCrimson", "#8c322e", 0.82)
    cyan = r16.mat("DRCyan", "#7adbe6", 0.28, 0.0, emit="#6dd4e0", emit_s=0.65)
    dark = r16.mat("DRDark", "#151b20", 0.90)

    # === 1. CLEAN HEROIC LEGS, BOOTS & GREAVES ===
    for sx, ly in ((-1, -0.04), (1, 0.05)):
        r16.box(f"DR_Boot_{sx}", (0.145, 0.23, 0.125), (sx * 0.195, ly - 0.035, 0.062), (0, 0, sx * 0.14), m=leather, bev=0.018)
        r16.box(f"DR_Toe_{sx}", (0.130, 0.065, 0.072), (sx * 0.20, ly - 0.135, 0.040), (0, 0, sx * 0.14), m=iron_lt, bev=0.012)
        r16.cyl(f"DR_Shin_{sx}", 0.088, 0.100, 0.30, 10, (sx * 0.190, ly, 0.26), m=iron, bev=0.008)
        r16.box(f"DR_Knee_{sx}", (0.125, 0.068, 0.115), (sx * 0.185, ly - 0.088, 0.42), m=bronze, bev=0.012)
        r16.cyl(f"DR_Thigh_{sx}", 0.102, 0.114, 0.25, 10, (sx * 0.160, ly * 0.4, 0.56), m=iron_lt, bev=0.008)

    # === 2. CLEAN BATTLE SKIRT, TABARD & BELT ===
    r16.cyl("DR_Skirt", 0.295, 0.215, 0.26, 10, (0, 0, 0.72), m=iron, bev=0.010)
    r16.box("DR_Tabard", (0.165, 0.032, 0.36), (0, -0.282, 0.650), (-0.20, 0, 0), m=crimson, bev=0.008)
    r16.box("DR_TabTrim", (0.175, 0.038, 0.036), (0, -0.318, 0.478), (-0.20, 0, 0), m=bronze, bev=0.005)
    r16.box("DR_Belt", (0.45, 0.37, 0.074), (0, 0.0, 0.86), m=leather, bev=0.012)
    r16.box("DR_Buckle", (0.115, 0.052, 0.092), (0, -0.195, 0.86), m=bronze, bev=0.010)

    # === 3. CLEAN V-TAPERED BREASTPLATE & SINGLE SOUL-CORE ===
    r16.extrude_y("DR_Chest", [(-0.195, 0.86), (0.195, 0.86), (0.295, 1.24), (0.235, 1.34), (-0.235, 1.34), (-0.295, 1.24)], -0.165, 0.185, m=iron, bev=0.022)
    r16.extrude_y("DR_ChestPlate", [(-0.135, 0.94), (0.135, 0.94), (0.20, 1.22), (0.155, 1.29), (-0.155, 1.29), (-0.20, 1.22)], -0.195, -0.155, m=iron_lt, bev=0.014)
    r16.torus("DR_CoreRim", 0.068, 0.018, (0, -0.198, 1.13), (math.pi / 2, 0, 0), smaj=12, smin=6, m=bronze)
    r16.sphere("DR_Core", 0.056, (1, 0.55, 1), (0, -0.208, 1.13), m=cyan)

    # Clean fur collar & draped notched slate cape (ZERO glued backplates!)
    r16.box("DR_Mantle", (0.58, 0.36, 0.095), (0, 0.02, 1.31), m=fur, bev=0.030)
    r16.extrude_y("DR_Cape", [(-0.27, 1.31), (0.27, 1.31), (0.39, 0.34), (0.18, 0.24), (0.0, 0.40), (-0.18, 0.24), (-0.39, 0.34)], 0.25, 0.30, m=cape, bev=0.014)
    for sx in (-1, 1):
        r16.sphere(f"DR_Clasp_{sx}", 0.034, (1, 0.65, 1), (sx * 0.20, 0.29, 1.28), m=bronze)
        r16.box(f"DR_Pauld1_{sx}", (0.21, 0.26, 0.092), (sx * 0.31, 0.0, 1.285), (0, -sx * 0.40, 0), m=iron_lt, bev=0.014)
        r16.box(f"DR_Pauld2_{sx}", (0.17, 0.22, 0.074), (sx * 0.365, 0.0, 1.195), (0, -sx * 0.54, 0), m=bronze, bev=0.010)

    # === 4. CLEAN NORDIC HELM & UNDEAD FACE (`head_group`) ===
    hg = r16.pivot("head_group", (0, 0, 1.37))
    r16.cyl("DR_Face", 0.122, 0.136, 0.22, 10, (0, -0.01, 1.48), m=skin, bev=0.018, parent=hg)
    for sx in (-1, 1):
        r16.box(f"DR_Socket_{sx}", (0.052, 0.03, 0.032), (sx * 0.048, -0.130, 1.495), m=dark, parent=hg)
        r16.sphere(f"DR_Eye_{sx}", 0.017, (1.2, 0.7, 0.75), (sx * 0.048, -0.145, 1.495), m=cyan, parent=hg)
        r16.loft(f"DR_Braid_{sx}", [(sx * 0.052, -0.122, 1.41), (sx * 0.068, -0.140, 1.28), (sx * 0.052, -0.126, 1.17)], [0.030, 0.022, 0.010], segs=8, m=fur, parent=hg)
        r16.torus(f"DR_BRing_{sx}", 0.023, 0.008, (sx * 0.066, -0.138, 1.28), smaj=8, smin=5, m=bronze, parent=hg)
    r16.cyl("DR_Helm", 0.160, 0.112, 0.17, 10, (0, 0, 1.60), m=iron_lt, bev=0.016, parent=hg)
    r16.torus("DR_Crown", 0.164, 0.021, (0, 0, 1.535), smaj=12, smin=6, m=bronze, parent=hg)
    r16.box("DR_NoseG", (0.032, 0.040, 0.112), (0, -0.162, 1.495), m=bronze, bev=0.005, parent=hg)
    r16.box("DR_Crest", (0.030, 0.27, 0.068), (0, 0, 1.71), m=bronze, bev=0.008, parent=hg)
    for sx in (-1, 1):
        r16.torus(f"DR_HCol_{sx}", 0.046, 0.013, (sx * 0.138, 0, 1.575), (0, sx * 1.12, 0), smaj=8, smin=5, m=bronze, parent=hg)
        r16.loft(f"DR_Horn_{sx}", [(sx * 0.138, 0, 1.575), (sx * 0.265, 0.015, 1.655), (sx * 0.34, -0.02, 1.83), (sx * 0.275, -0.07, 1.96)], [0.042, 0.032, 0.020, 0.006], segs=8, m=bone, parent=hg)

    # === 5. RIGHT ARM + REAL FIST + LOCAL RUNIC BATTLEAXE (`right_arm_weapon`) ===
    ra = r16.pivot("right_arm_weapon", (-0.29, 0.0, 1.24))
    r_pts = [(-0.26, 0.01, 1.24), (-0.37, 0.02, 1.13), (-0.42, -0.07, 1.00), (-0.44, -0.22, 0.99)]
    r16.loft("DR_RArm", r_pts, [0.088, 0.078, 0.072, 0.064], segs=12, m=skin, smooth=True, parent=ra)
    r16.loft("DR_RVamb", [(-0.415, -0.075, 1.00), (-0.435, -0.195, 0.992)], [0.076, 0.068], segs=10, m=iron_lt, smooth=True, parent=ra)
    r16.torus("DR_RCuff", 0.070, 0.010, (-0.435, -0.195, 0.992), (math.pi / 2, 0, -0.14), smaj=10, smin=5, m=bronze, parent=ra)
    build_hand_fist("DR_R", (-0.442, -0.245, 0.990), None, iron_lt, bronze, skin, ra)

    # Axe built in pure local coords centered at grip (0,0,0), then attached into right fist!
    ag = r16.pivot("DR_AxeGrp", (0, 0, 0), None)
    r16.cyl("DR_AxHaft", 0.030, 0.028, 1.36, 10, (0, 0, 0.24), m=wood_dk, parent=ag)
    r16.cyl("DR_AxWrap", 0.036, 0.035, 0.26, 10, (0, 0, 0.0), m=leather, parent=ag)
    for hz in (-0.14, 0.14, 0.44):
        r16.torus("DR_AxBand", 0.036, 0.008, (0, 0, hz), smaj=10, smin=5, m=bronze, parent=ag)
    r16.cyl("DR_AxPom", 0.040, 0.032, 0.065, 8, (0, 0, -0.44), m=bronze, bev=0.004, parent=ag)
    r16.cyl("DR_AxPomSpk", 0.030, 0.005, 0.13, 6, (0, 0, -0.535), (math.pi, 0, 0), m=steel, parent=ag)
    # Socket + cheek langets + top spear spike
    r16.box("DR_AxSocket", (0.078, 0.100, 0.165), (0, 0, 0.68), m=bronze, bev=0.010, parent=ag)
    r16.cyl("DR_AxTopSpk", 0.038, 0.006, 0.23, 6, (0, 0, 0.87), m=steel, parent=ag)
    for sx in (-1, 1):
        r16.box(f"DR_AxLang_{sx}", (0.014, 0.038, 0.22), (sx * 0.038, 0, 0.52), m=steel, bev=0.003, parent=ag)
    # Bearded Nordic cleaver blade + silver razor edge + cyan runes + rear pick!
    blade_pts = [
        (0.02, -0.07), (0.15, -0.095), (0.27, -0.235), (0.35, -0.215),
        (0.41, -0.035), (0.42, 0.14), (0.33, 0.27), (0.21, 0.215),
        (0.13, 0.075), (0.02, 0.07),
    ]
    b_obj = r16.extrude_y("DR_AxBlade", blade_pts, -0.024, 0.024, m=iron_lt, bev=0.006, parent=None)
    b_obj.location = (0, 0, 0.68); b_obj.rotation_euler = (0, 0, -math.pi / 2)
    add_local(b_obj, ag)
    edge_pts = [
        (0.29, -0.240), (0.375, -0.230), (0.442, -0.035), (0.452, 0.150),
        (0.35, 0.295), (0.315, 0.250), (0.398, 0.130), (0.390, -0.035), (0.330, -0.190),
    ]
    e_obj = r16.extrude_y("DR_AxEdge", edge_pts, -0.012, 0.012, m=steel_hi, bev=0.003, parent=None)
    e_obj.location = (0, 0, 0.68); e_obj.rotation_euler = (0, 0, -math.pi / 2)
    add_local(e_obj, ag)
    for idx, (rx, rz, ang, ln) in enumerate(((0.22, 0.01, 0.0, 0.105), (0.275, -0.06, 0.55, 0.080), (0.275, 0.08, -0.55, 0.080))):
        ro = r16.box(f"DR_AxRune_{idx}", (ln, 0.058, 0.020), (rx, 0, rz), (0, ang, 0), m=cyan, bev=0.002, parent=None)
        add_local(ro, b_obj)
    pick_pts = [(0.0, -0.042), (-0.155, -0.018), (-0.24, -0.095), (-0.13, 0.04), (0.0, 0.048)]
    p_obj = r16.extrude_y("DR_AxPick", pick_pts, -0.018, 0.018, m=steel, bev=0.004, parent=None)
    p_obj.location = (0, 0, 0.68); p_obj.rotation_euler = (0, 0, -math.pi / 2)
    add_local(p_obj, ag)

    ag.location = (-0.442, -0.258, 0.990)
    ag.rotation_euler = (0.14, 0.0, 0.0)
    r16.attach(ag, ra)

    # === 6. LEFT ARM + CLAWED GAUNTLET (`left_arm_shield`, ZERO shield!) ===
    la = r16.pivot("left_arm_shield", (0.29, 0.0, 1.24))
    l_pts = [(0.26, 0.01, 1.24), (0.37, 0.02, 1.13), (0.415, -0.07, 0.99), (0.430, -0.215, 0.975)]
    r16.loft("DR_LArm", l_pts, [0.088, 0.078, 0.072, 0.064], segs=12, m=skin, smooth=True, parent=la)
    r16.loft("DR_LVamb", [(0.412, -0.075, 0.992), (0.428, -0.195, 0.978)], [0.076, 0.068], segs=10, m=iron_lt, smooth=True, parent=la)
    r16.torus("DR_LCuff", 0.070, 0.010, (0.428, -0.195, 0.978), (math.pi / 2, 0, 0.14), smaj=10, smin=5, m=bronze, parent=la)
    build_clawed_hand("DR_L", (0.435, -0.255, 0.968), iron_lt, bronze, steel_hi, skin, la)

    r16.ground_and_export("creature_draugr")
    render_closeups("creature_draugr")


if __name__ == "__main__":
    build_draugr_clean()
    print("DRAUGR_R21_DONE")

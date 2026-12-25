"""
Blender 5.3.1 r22 Pass:
  - creature_draugr: SCARY undead Barrow King Draugr + ANATOMICAL SCULPTED HANDS!
      * Hunched lunging menacing posture (bent knees, forward-pitched shoulders, wider predator stance)
      * Exposed dark iron & bone ribcage chest cavity glowing from within with eerie cyan soul-fire
      * Terrifying gaunt undead skull-face (deep hollow sockets, glaring narrow cyan eyes, sharp brow,
        exposed snarling bone teeth, gaunt jaw, battered crown-helm with jagged blackened horns)
      * Tattered grave-shroud cape & jagged iron pauldrons
      * REAL sculpted anatomical hands (dedicated macro close-up verified!):
          - Left: splayed reaching skeletal clawed hand (angled wrist -> palm -> 4 curved 2-joint bent
                  talon fingers + opposable curved thumb claw — zero spaghetti comb teeth!)
          - Right: crisp gripping gauntlet (palm behind haft -> 4 wrapped beveled finger tubes ->
                   angled locking thumb!)
      * Runic Battleaxe in local DR_AxeGrp (zero shield, all 3 combat pivots preserved!)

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

PREVIEW_DIR = "/tmp/norguard_r22"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def add_local(obj, parent):
    obj.parent = parent
    obj.matrix_parent_inverse = Matrix.Identity(4)
    return obj


def build_scary_claw_hand(origin, m_skin, m_iron, m_bronze, m_claw, parent):
    """Build a terrifying anatomical splayed reaching clawed hand (local group moved to wrist)."""
    grp = r16.pivot("DR_LHandGrp", (0, 0, 0), None)
    # Seamless wrist cuff joint & sculpted splayed wedge-shaped undead palm
    r16.cyl("DR_LWrist", 0.068, 0.064, 0.085, 10, (0, 0.020, 0.008), (math.pi / 2, 0, 0), m=m_iron, parent=grp)
    r16.box("DR_LPalm", (0.114, 0.120, 0.050), (0, -0.062, 0.008), (0.08, 0, 0), m=m_skin, bev=0.015, parent=grp)
    r16.box("DR_LKnuckPlate", (0.116, 0.052, 0.030), (0, -0.086, 0.026), (0.08, 0, 0), m=m_bronze, bev=0.008, parent=grp)
    # 4 splayed curved 2-joint skeletal fingers ending in sharp hooked obsidian/bone talons!
    specs = (
        (-0.044, -0.114, 0.006, -0.34, 0.90),  # pinky
        (-0.016, -0.124, 0.012, -0.12, 1.05),  # ring
        (0.014, -0.126, 0.014, 0.08, 1.12),    # middle (longest)
        (0.044, -0.118, 0.010, 0.28, 1.02),    # index
    )
    for i, (fx, fy, fz, splay, sc) in enumerate(specs):
        p0 = Vector((fx, fy + 0.016, fz))
        p1 = p0 + Vector((math.sin(splay) * 0.042 * sc, -0.052 * sc, -0.012 * sc))
        p2 = p1 + Vector((math.sin(splay) * 0.028 * sc, -0.038 * sc, -0.052 * sc))
        p3 = p2 + Vector((math.sin(splay) * 0.008 * sc, -0.006 * sc, -0.052 * sc))
        r16.loft(f"DR_LFing_{i}", [p0, p1, p2], [0.018, 0.015, 0.011], segs=8, m=m_skin, smooth=True, parent=grp)
        r16.sphere(f"DR_LKJoint_{i}", 0.016, (1, 1, 1), p1, segs=8, rings=6, m=m_skin, smooth=True, parent=grp)
        r16.loft(f"DR_LTalon_{i}", [p2, p3], [0.011, 0.002], segs=7, m=m_claw, smooth=True, parent=grp)
    # Opposable curved thumb + talon curling inward-forward
    t0 = Vector((-0.054, -0.052, 0.002))
    t1 = Vector((-0.088, -0.082, -0.020))
    t2 = Vector((-0.082, -0.105, -0.058))
    r16.loft("DR_LThumb", [t0, t1], [0.018, 0.013], segs=7, m=m_skin, smooth=True, parent=grp)
    r16.loft("DR_LThumbClaw", [t1, t2], [0.012, 0.002], segs=6, m=m_claw, smooth=True, parent=grp)

    grp.location = origin
    grp.rotation_euler = (-0.25, 0.35, 0.18)
    r16.attach(grp, parent)
    return grp


def build_grip_hand(origin, axe_rot, m_skin, m_iron, m_bronze, parent):
    """Build a sculpted anatomical right gauntlet hand wrapping cleanly AROUND the axe haft."""
    grp = r16.pivot("DR_RHandGrp", (0, 0, 0), None)
    # Local axe haft passes straight along local Z axis through (0, 0, 0)!
    # Armored back-of-hand & palm wrapping behind/beside +X side of haft
    r16.box("DR_RPalm", (0.048, 0.088, 0.086), (-0.040, 0.005, 0.0), m=m_iron, bev=0.014, parent=grp)
    r16.box("DR_RKnuck", (0.026, 0.084, 0.072), (-0.062, -0.005, 0.005), m=m_bronze, bev=0.006, parent=grp)
    # 4 distinct curled fingers wrapping tightly AROUND the front (-Y) & inner (+X) face of the haft!
    for i, fz in enumerate((-0.031, -0.010, 0.011, 0.032)):
        pts = [
            (-0.038, -0.032, fz),
            (0.0, -0.046, fz),
            (0.042, -0.028, fz),
            (0.040, 0.012, fz),
        ]
        r16.loft(f"DR_RFing_{i}", pts, [0.014, 0.013, 0.012, 0.010], segs=7, m=m_skin, smooth=True, parent=grp)
    # Opposable thumb curling cleanly over the upper side from behind (+Y) across front of index finger!
    t_pts = [(-0.032, 0.038, 0.030), (0.006, 0.048, 0.044), (0.040, 0.018, 0.042)]
    r16.loft("DR_RThumb", t_pts, [0.016, 0.014, 0.011], segs=7, m=m_skin, smooth=True, parent=grp)

    grp.location = origin
    grp.rotation_euler = axe_rot
    r16.attach(grp, parent)
    return grp


def render_sheet(name):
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
    bpy.context.scene.render.resolution_x = 460
    bpy.context.scene.render.resolution_y = 420
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.18, 0.24, 0.30)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 52
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam

    views = (
        ("front", (cx + rad * 1.15, cy - rad * 1.95, cz + rad * 0.50), (cx, cy, cz + 0.05)),
        ("rear", (cx - rad * 1.50, cy + rad * 1.85, cz + rad * 0.75), (cx, cy, cz + 0.05)),
        ("face_macro", (0.05, -0.92, 1.44), (0.0, -0.10, 1.40)),
        ("lhand_macro", (0.88, -0.78, 1.04), (0.43, -0.30, 0.94)),
        ("rhand_macro", (-0.98, -0.78, 1.06), (-0.45, -0.28, 0.98)),
        ("side", (cx + rad * 2.15, cy - rad * 0.25, cz + rad * 0.35), (cx, cy, cz + 0.05)),
    )
    for tag, loc, tgt in views:
        cam.location = loc
        cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


def build_draugr_scary():
    r16.clear()
    # Darker, colder, more terrifying undead grave palette!
    skin = r16.mat("DRSkin", "#5e7472", 0.84)       # cadaverous ash-teal flesh
    bone = r16.mat("DRBone", "#dfd3b8", 0.76)       # bleached grave bone
    iron = r16.mat("DRIron", "#303840", 0.42, 0.84) # blackened grave-iron
    iron_lt = r16.mat("DRIronLt", "#4e5a66", 0.36, 0.86)
    bronze = r16.mat("DRBronze", "#a8823c", 0.38, 0.82) # tarnished antique bronze
    steel = r16.mat("DRSteel", "#98aebc", 0.26, 0.92)
    steel_hi = r16.mat("DRSteelHi", "#d8eef8", 0.16, 0.95)
    cape = r16.mat("DRCape", "#222e34", 0.92)       # ragged grave shroud
    fur = r16.mat("DRFur", "#3b342e", 0.92)
    leather = r16.mat("DRLeather", "#3a2518", 0.86)
    wood_dk = r16.mat("DRWoodDk", "#2d211b", 0.86)
    crimson = r16.mat("DRCrimson", "#6e2220", 0.84)
    cyan = r16.mat("DRCyan", "#62f0ff", 0.16, 0.0, emit="#40e4ff", emit_s=1.8) # haunting cold soul-fire!
    dark = r16.mat("DRDark", "#0d1114", 0.95)
    claw = r16.mat("DRClaw", "#1b1f22", 0.32)

    # === 1. MENACING BENT-KNEE LUNGING STANCE (NO stiff toy soldier legs!) ===
    for sx, ly, knee_y in ((-1, -0.09, -0.15), (1, 0.09, 0.01)):
        r16.box(f"DR_Boot_{sx}", (0.145, 0.24, 0.115), (sx * 0.215, ly - 0.04, 0.058), (0, 0, sx * 0.18), m=leather, bev=0.016)
        r16.box(f"DR_Toe_{sx}", (0.130, 0.072, 0.068), (sx * 0.222, ly - 0.145, 0.036), (0, 0, sx * 0.18), m=iron_lt, bev=0.010)
        # Forward-angled shin & backward-angled thigh for crouched predatory power
        r16.loft(f"DR_Shin_{sx}", [(sx * 0.210, ly, 0.10), (sx * 0.200, knee_y, 0.42)], [0.088, 0.096], segs=10, m=iron, smooth=False)
        r16.box(f"DR_Knee_{sx}", (0.120, 0.070, 0.115), (sx * 0.200, knee_y - 0.072, 0.425), (0.12, 0, sx * 0.10), m=bronze, bev=0.010)
        r16.loft(f"DR_Thigh_{sx}", [(sx * 0.200, knee_y, 0.42), (sx * 0.165, ly * 0.25, 0.72)], [0.096, 0.110], segs=10, m=iron_lt, smooth=False)

    # Tattered grave battle-skirt & deep crimson loin banner (zero clipping!)
    r16.cyl("DR_Skirt", 0.30, 0.215, 0.25, 10, (0, -0.01, 0.71), m=iron, bev=0.010)
    r16.box("DR_Tabard", (0.165, 0.030, 0.38), (0, -0.292, 0.640), (-0.20, 0, 0), m=crimson, bev=0.008)
    r16.box("DR_TabTrim", (0.175, 0.036, 0.034), (0, -0.328, 0.460), (-0.20, 0, 0), m=bronze, bev=0.004)
    r16.box("DR_Belt", (0.45, 0.36, 0.072), (0, -0.015, 0.84), m=leather, bev=0.012)
    r16.box("DR_Buckle", (0.115, 0.056, 0.092), (0, -0.205, 0.84), m=bronze, bev=0.010)

    # === 2. HUNCHED RIBCAGE BREASTPLATE + GLOWING HOLLOW SOUL-FIRE ===
    # Dark hunched hollow torso core with eerie glowing cyan soul-fire peeking between bone ribs!
    r16.extrude_y("DR_Torso", [(-0.20, 0.84), (0.20, 0.84), (0.31, 1.24), (0.24, 1.34), (-0.24, 1.34), (-0.31, 1.24)], -0.175, 0.175, m=iron, bev=0.022)
    r16.box("DR_RibVoid", (0.25, 0.055, 0.27), (0, -0.178, 1.11), (0.10, 0, 0), m=dark, bev=0.008)
    r16.sphere("DR_SoulFire", 0.095, (0.95, 0.45, 1.15), (0, -0.172, 1.11), m=cyan)
    # 3 curved skeletal bone ribs arching across the glowing hollow chest!
    for rz, rw in ((1.03, 0.125), (1.11, 0.145), (1.19, 0.155)):
        for sx in (-1, 1):
            r16.loft(f"DR_Rib_{rz}_{sx}", [(sx * rw, -0.165, rz + 0.012), (sx * (rw * 0.55), -0.212, rz), (sx * 0.014, -0.220, rz - 0.010)], [0.020, 0.022, 0.016], segs=7, m=bone, smooth=True)
    # Sternum spine column linking ribs
    r16.box("DR_Sternum", (0.036, 0.036, 0.24), (0, -0.218, 1.11), (0.10, 0, 0), m=bone, bev=0.005)

    # Hunched ragged fur collar, jagged dark iron pauldrons & ripped grave-shroud cape!
    r16.box("DR_Mantle", (0.62, 0.40, 0.11), (0, -0.01, 1.31), (0.10, 0, 0), m=fur, bev=0.032)
    r16.extrude_y(
        "DR_Cape",
        [(-0.28, 1.31), (0.28, 1.31), (0.43, 0.36), (0.28, 0.22), (0.15, 0.44), (0.02, 0.20), (-0.12, 0.46), (-0.28, 0.24), (-0.42, 0.40)],
        0.265, 0.315, m=cape, bev=0.012,
    )
    for sx in (-1, 1):
        r16.sphere(f"DR_Clasp_{sx}", 0.034, (1, 0.65, 1), (sx * 0.21, 0.305, 1.28), m=bronze)
        r16.box(f"DR_Pauld1_{sx}", (0.23, 0.28, 0.098), (sx * 0.33, -0.03, 1.29), (0.08, -sx * 0.44, 0), m=iron_lt, bev=0.014)
        r16.box(f"DR_Pauld2_{sx}", (0.18, 0.23, 0.075), (sx * 0.39, -0.03, 1.20), (0.08, -sx * 0.58, 0), m=bronze, bev=0.010)
        # Sharp curved bone shoulder horn for savage silhouette
        r16.loft(f"DR_ShHorn_{sx}", [(sx * 0.36, -0.02, 1.32), (sx * 0.45, 0.0, 1.40), (sx * 0.48, 0.02, 1.50)], [0.032, 0.022, 0.006], segs=7, m=bone, smooth=True)

    # === 3. TERRIFYING GAUNT UNDEAD SKULL-FACE & CRACKED HORNED HELM (`head_group`) ===
    hg = r16.pivot("head_group", (0, -0.06, 1.36))
    # Forward-jutting menacing undead skull!
    r16.sphere("DR_Skull", 0.125, (0.94, 1.05, 1.08), (0, -0.08, 1.49), segs=14, rings=10, m=skin, smooth=False, parent=hg)
    # Prominent angular cheekbones & fierce tapered snarling undead skull jaw (NO boxy robot mouth!)
    r16.loft("DR_JawSide", [(-0.072, -0.105, 1.430), (-0.056, -0.155, 1.390), (0.0, -0.188, 1.372), (0.056, -0.155, 1.390), (0.072, -0.105, 1.430)], [0.024, 0.022, 0.020, 0.022, 0.024], segs=8, m=skin, smooth=False, parent=hg)
    r16.box("DR_MouthVoid", (0.088, 0.052, 0.034), (0, -0.175, 1.404), m=dark, parent=hg)
    r16.box("DR_UpperLip", (0.098, 0.032, 0.022), (0, -0.186, 1.425), m=skin, bev=0.006, parent=hg)
    for tx in (-0.034, -0.017, 0.0, 0.017, 0.034):
        uh = 0.028 if abs(tx) > 0.028 else 0.019  # sharp protruding canine fangs!
        r16.cyl(f"DR_UTooth_{tx}", 0.008, 0.002, uh, 6, (tx, -0.194, 1.414 - uh * 0.2), (math.pi, 0, 0), m=bone, parent=hg)
        r16.cyl(f"DR_LTooth_{tx}", 0.007, 0.002, 0.018, 6, (tx, -0.190, 1.388), m=bone, parent=hg)
    # Hollow triangular nasal cavity + deep dark eye sockets + GLARING narrow cyan soul-eyes!
    r16.box("DR_NoseCav", (0.028, 0.030, 0.036), (0, -0.200, 1.445), m=dark, parent=hg)
    for sx in (-1, 1):
        r16.sphere(f"DR_CheekBone_{sx}", 0.042, (1.1, 0.8, 0.72), (sx * 0.068, -0.158, 1.450), segs=8, rings=6, m=bone, smooth=False, parent=hg)
        r16.box(f"DR_Socket_{sx}", (0.056, 0.040, 0.042), (sx * 0.048, -0.182, 1.488), (0, -sx * 0.24, 0), m=dark, parent=hg)
        r16.sphere(f"DR_Eye_{sx}", 0.018, (1.35, 0.7, 0.55), (sx * 0.048, -0.196, 1.488), (0, -sx * 0.24, 0), m=cyan, parent=hg)
        # Fierce slanted brow ridge casting sinister shadow over glowing eyes
        r16.box(f"DR_Brow_{sx}", (0.068, 0.052, 0.024), (sx * 0.052, -0.186, 1.518), (0.14, -sx * 0.34, sx * 0.14), m=skin, bev=0.006, parent=hg)
    # Battered ancient Nordic iron helm with pointed brow & wild sweeping blackened horns!
    r16.cyl("DR_Helm", 0.158, 0.105, 0.18, 8, (0, -0.075, 1.60), (0.06, 0, math.pi / 8), m=iron_lt, bev=0.014, parent=hg)
    r16.torus("DR_Crown", 0.160, 0.020, (0, -0.075, 1.535), (0.06, 0, 0), smaj=8, smin=6, m=bronze, parent=hg)
    r16.box("DR_Crest", (0.030, 0.28, 0.076), (0, -0.075, 1.71), (0.06, 0, 0), m=bronze, bev=0.006, parent=hg)
    for sx in (-1, 1):
        r16.torus(f"DR_HCol_{sx}", 0.046, 0.014, (sx * 0.135, -0.075, 1.57), (0, sx * 1.15, 0), smaj=8, smin=5, m=bronze, parent=hg)
        r16.loft(f"DR_Horn_{sx}", [(sx * 0.135, -0.075, 1.57), (sx * 0.275, -0.04, 1.65), (sx * 0.36, -0.12, 1.84), (sx * 0.29, -0.22, 1.98)], [0.046, 0.036, 0.022, 0.006], segs=8, m=bone, parent=hg)

    # === 4. RIGHT ARM + ANATOMICAL GRIP HAND + RUNIC BATTLEAXE (`right_arm_weapon`) ===
    ra = r16.pivot("right_arm_weapon", (-0.31, -0.03, 1.24))
    r_pts = [(-0.27, -0.02, 1.24), (-0.39, -0.01, 1.13), (-0.43, -0.10, 1.00), (-0.45, -0.24, 0.99)]
    r16.loft("DR_RArm", r_pts, [0.088, 0.078, 0.070, 0.062], segs=12, m=skin, smooth=True, parent=ra)
    r16.loft("DR_RVamb", [(-0.425, -0.105, 1.00), (-0.450, -0.258, 0.992)], [0.074, 0.064], segs=10, m=iron_lt, smooth=True, parent=ra)
    axe_origin = (-0.452, -0.275, 0.990)
    axe_rot = (0.24, -0.06, 0.0)
    build_grip_hand(axe_origin, axe_rot, skin, iron_lt, bronze, ra)

    ag = r16.pivot("DR_AxeGrp", (0, 0, 0), None)
    r16.cyl("DR_AxHaft", 0.030, 0.028, 1.40, 10, (0, 0, 0.26), m=wood_dk, parent=ag)
    r16.cyl("DR_AxWrap", 0.036, 0.035, 0.24, 10, (0, 0, 0.0), m=leather, parent=ag)
    for hz in (-0.14, 0.14, 0.44):
        r16.torus("DR_AxBand", 0.036, 0.008, (0, 0, hz), smaj=10, smin=5, m=bronze, parent=ag)
    r16.cyl("DR_AxPom", 0.040, 0.032, 0.065, 8, (0, 0, -0.44), m=bronze, bev=0.004, parent=ag)
    r16.cyl("DR_AxPomSpk", 0.030, 0.005, 0.14, 6, (0, 0, -0.54), (math.pi, 0, 0), m=steel, parent=ag)
    r16.box("DR_AxSocket", (0.080, 0.104, 0.175), (0, 0, 0.70), m=bronze, bev=0.010, parent=ag)
    r16.cyl("DR_AxTopSpk", 0.040, 0.005, 0.26, 6, (0, 0, 0.91), m=steel, parent=ag)
    for sx in (-1, 1):
        r16.box(f"DR_AxLang_{sx}", (0.014, 0.038, 0.24), (sx * 0.038, 0, 0.54), m=steel, bev=0.003, parent=ag)
    blade_pts = [
        (0.02, -0.075), (0.16, -0.105), (0.29, -0.275), (0.37, -0.25),
        (0.44, -0.04), (0.45, 0.16), (0.35, 0.30), (0.22, 0.235),
        (0.14, 0.08), (0.02, 0.075),
    ]
    b_obj = r16.extrude_y("DR_AxBlade", blade_pts, -0.024, 0.024, m=iron_lt, bev=0.006, parent=None)
    b_obj.location = (0, 0, 0.70); b_obj.rotation_euler = (0, 0, -math.pi / 2)
    add_local(b_obj, ag)
    edge_pts = [
        (0.31, -0.280), (0.395, -0.265), (0.472, -0.04), (0.482, 0.170),
        (0.37, 0.325), (0.332, 0.278), (0.425, 0.150), (0.418, -0.04), (0.352, -0.225),
    ]
    e_obj = r16.extrude_y("DR_AxEdge", edge_pts, -0.012, 0.012, m=steel_hi, bev=0.003, parent=None)
    e_obj.location = (0, 0, 0.70); e_obj.rotation_euler = (0, 0, -math.pi / 2)
    add_local(e_obj, ag)
    for idx, (rx, rz, ang, ln) in enumerate(((0.23, 0.01, 0.0, 0.115), (0.295, -0.068, 0.55, 0.088), (0.295, 0.088, -0.55, 0.088))):
        ro = r16.box(f"DR_AxRune_{idx}", (ln, 0.058, 0.022), (rx, 0, rz), (0, ang, 0), m=cyan, bev=0.002, parent=None)
        add_local(ro, b_obj)
    pick_pts = [(0.0, -0.042), (-0.165, -0.018), (-0.265, -0.105), (-0.14, 0.045), (0.0, 0.048)]
    p_obj = r16.extrude_y("DR_AxPick", pick_pts, -0.018, 0.018, m=steel, bev=0.004, parent=None)
    p_obj.location = (0, 0, 0.70); p_obj.rotation_euler = (0, 0, -math.pi / 2)
    add_local(p_obj, ag)
    ag.location = axe_origin
    ag.rotation_euler = axe_rot
    r16.attach(ag, ra)

    # === 5. LEFT ARM + SPLAYED ANATOMICAL CLAWED HAND (`left_arm_shield`, ZERO shield!) ===
    la = r16.pivot("left_arm_shield", (0.31, -0.03, 1.24))
    l_pts = [(0.27, -0.02, 1.24), (0.39, -0.01, 1.13), (0.425, -0.10, 1.00), (0.440, -0.235, 0.995)]
    r16.loft("DR_LArm", l_pts, [0.088, 0.078, 0.070, 0.062], segs=12, m=skin, smooth=True, parent=la)
    r16.loft("DR_LVamb", [(0.422, -0.105, 1.00), (0.440, -0.225, 0.995)], [0.074, 0.066], segs=10, m=iron_lt, smooth=True, parent=la)
    build_scary_claw_hand((0.440, -0.218, 0.995), skin, iron_lt, bronze, claw, la)

    r16.ground_and_export("creature_draugr")
    render_sheet("creature_draugr")


if __name__ == "__main__":
    build_draugr_scary()
    print("DRAUGR_R22_DONE")

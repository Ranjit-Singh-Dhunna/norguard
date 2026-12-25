"""
Blender 5.3.1 r18 Pass:
  - forge: remove yellow hanging lamp (FG_Lantern)
  - viking_warrior: add rich clean Dorfromantik details (keeping exact r14 silhouette, clan_tint & pivots)
  - creature_wolf: SCARIER sculpted Dire Fenrir Wolf + rich details (keeping head_jaw pivot)
  - creature_draugr: add rich ancient Barrow King armor/helm/weapon/shield/cloak details
  - creature_fallen_valkyrie: add fine regalia/helm/cloak/glaive/shield details (EXACT r16 wings kept!)

Clean warm matte Dorfromantik solid-color style (zero PNG textures, zero stone FX).
All combat animation pivots preserved identically!
"""
import bpy
import importlib.util
import math
import os
from mathutils import Matrix, Vector

HERE = os.path.dirname(__file__)

def _load(name, fname):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, fname))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

r14 = _load("r14", "blender-r14-redesign.py")
r16 = _load("r16", "blender-r16-sculpted.py")
r17 = _load("r17", "blender-r17-pass.py")

PREVIEW_DIR = "/tmp/norguard_r18"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def add_local(obj, parent):
    """Parent obj to an already-positioned pivot using object's coordinates as LOCAL coords."""
    obj.parent = parent
    obj.matrix_parent_inverse = Matrix.Identity(4)
    return obj


def render_custom(name, angles=(("front", 1.50, -1.95, 0.96), ("side", 2.15, -0.25, 0.42), ("rear", -1.60, 1.90, 1.05))):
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
    bpy.context.scene.render.resolution_x = 400
    bpy.context.scene.render.resolution_y = 360
    bpy.context.scene.world = bpy.data.worlds.new("W")
    bpy.context.scene.world.color = (0.28, 0.44, 0.52)
    cd = bpy.data.cameras.new("Cam"); cd.lens = 48
    cam = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    for tag, dx, dy, dz in angles:
        cam.location = (cx + rad * dx, cy + rad * dy, cz + rad * dz)
        cam.rotation_euler = (Vector((cx, cy, cz)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREVIEW_DIR, f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


# =====================================================================
# 1. FORGE — r17 Forge with yellow hanging lamp REMOVED!
# =====================================================================
def build_forge_no_lamp():
    orig_ren = r17.render_custom
    r17.render_custom = lambda _n: None
    r17.build_forge()
    r17.render_custom = orig_ren
    # Safety check: ensure no FG_Lantern exists
    lan = bpy.data.objects.get("FG_Lantern")
    if lan:
        bpy.data.objects.remove(lan, do_unlink=True)
    render_custom("forge", (("front", 1.55, -2.0, 1.05), ("side", 2.15, -0.30, 0.55), ("rear", -1.65, 1.95, 1.15)))


# =====================================================================
# 2. VIKING WARRIOR — Loved r14 Silhouette + Rich Extra Details!
# =====================================================================
def build_viking_warrior_detailed():
    orig_exp, orig_ren = r14.ground_and_export, r14.render
    r14.ground_and_export = lambda _n: None
    r14.render = lambda _n: None
    r14.build_viking_warrior()
    r14.ground_and_export = orig_exp
    r14.render = orig_ren

    steel = bpy.data.materials.get("vk_steel") or r16.mat("vk_steel", "#a4b0bc", 0.30, 0.86)
    steel_hi = r16.mat("vk_steel_hi", "#d6e2ec", 0.20, 0.92)
    bronze = bpy.data.materials.get("vk_bronze") or r16.mat("vk_bronze", "#d4a64a", 0.34, 0.84)
    leather_dk = bpy.data.materials.get("vk_leather_dk") or r16.mat("vk_leather_dk", "#3f2616", 0.86)
    leather = bpy.data.materials.get("vk_leather") or r16.mat("vk_leather", "#5e3c24", 0.82)
    beard = bpy.data.materials.get("vk_beard") or r16.mat("vk_beard", "#b0622a", 0.86)
    brow_m = r16.mat("vk_brow", "#6b3b18", 0.86)
    eye_m = r16.mat("vk_eye", "#1e242c", 0.22)
    horn_m = r16.mat("vk_horn", "#e6dcc4", 0.55)
    clan = bpy.data.materials.get("clan_tint")

    hg = bpy.data.objects.get("head_group")
    la = bpy.data.objects.get("left_arm_shield")
    ra = bpy.data.objects.get("right_arm_weapon")
    sh = bpy.data.objects.get("v_shield_grp")

    # Boot straps, bronze ankle buckles & rear knee straps
    for sx in (-1, 1):
        r16.box(f"v_bstrap_{sx}", (0.128, 0.048, 0.022), (sx * 0.125, -0.06, 0.10), m=leather_dk, bev=0.004)
        r16.box(f"v_bbuck_{sx}", (0.030, 0.018, 0.028), (sx * 0.125, -0.09, 0.10), m=bronze, bev=0.003)
        r16.torus(f"v_kstrap_{sx}", 0.072, 0.009, (sx * 0.125, 0, 0.29), smaj=12, smin=6, m=leather_dk)
        # Bronze shoulder cloak-chain discs & riveted pauldron rim
        r16.torus(f"v_p_rim_{sx}", 0.088, 0.012, (sx * 0.235, 0, 0.82), (0, sx * 0.35, 0), smaj=12, smin=6, m=bronze)

    # Drinking horn slung on leather strap at right-front hip
    r16.loft("v_dhorn", [(0.16, -0.09, 0.50), (0.21, -0.05, 0.43), (0.22, 0.01, 0.36)], [0.030, 0.024, 0.010], segs=8, m=horn_m, smooth=True)
    r16.torus("v_dhorn_rim", 0.031, 0.007, (0.16, -0.09, 0.50), (0.55, 0.35, 0), smaj=10, smin=6, m=bronze)
    # Curved bronze cloak-pin chain across upper chest & bronze baldric buckle
    r16.loft("v_cchain", [(-0.14, -0.185, 0.845), (-0.07, -0.205, 0.795), (0.0, -0.210, 0.785), (0.07, -0.205, 0.795), (0.14, -0.185, 0.845)], [0.011] * 5, segs=6, m=bronze, smooth=True)
    r16.box("v_bald_buck", (0.052, 0.028, 0.064), (-0.06, -0.195, 0.69), (0, 0.56, 0), m=bronze, bev=0.005)
    # Hem bronze tunic studs & clean straight fur cloak hem (replaces floating circular r14 v_cloak_hem!)
    old_hem = bpy.data.objects.get("v_cloak_hem")
    if old_hem:
        bpy.data.objects.remove(old_hem, do_unlink=True)
    r16.box("v_cloak_fur_hem", (0.41, 0.068, 0.056), (0, 0.215, 0.315), (0.14, 0, 0), m=bpy.data.materials.get("vk_fur"), bev=0.016)
    for ang in (-0.8, 0.0, 0.8):
        r16.sphere("v_hemstud", 0.013, (1, 0.6, 1), (math.sin(ang) * 0.228, -math.cos(ang) * 0.228, 0.36), m=bronze)
    for sx in (-1, 1):
        r16.box(f"v_cl_trim_{sx}", (0.026, 0.060, 0.56), (sx * 0.184, 0.175, 0.60), (0.14, 0, 0), m=bronze, bev=0.004)
    r16.sphere("v_cl_emb", 0.046, (1, 0.45, 1), (0, 0.188, 0.68), (0.14, 0, 0), m=bronze)
    # Tiny leather tunic belt-tail hanging down front
    r16.box("v_belt_tail", (0.044, 0.022, 0.15), (0.04, -0.21, 0.44), (0.08, 0.12, 0), m=leather_dk, bev=0.004)
    r16.box("v_belt_tip", (0.046, 0.024, 0.026), (0.045, -0.218, 0.37), (0.08, 0.12, 0), m=bronze, bev=0.004)

    # Head details (`head_group`): fierce eyes, thick brows, nose bridge & side hair braids!
    if hg:
        for sx in (-1, 1):
            r16.sphere(f"v_eye_{sx}", 0.013, (1.1, 0.7, 0.85), (sx * 0.046, -0.130, 1.025), m=eye_m, parent=hg)
            r16.box(f"v_brow_{sx}", (0.048, 0.026, 0.018), (sx * 0.048, -0.130, 1.046), (0, -sx * 0.24, sx * 0.10), m=brow_m, bev=0.004, parent=hg)
            # Side braided beard locks with bronze beads
            r16.loft(f"v_sbraid_{sx}", [(sx * 0.105, -0.05, 0.99), (sx * 0.115, -0.06, 0.90), (sx * 0.10, -0.05, 0.84)], [0.020, 0.017, 0.010], segs=7, m=beard, parent=hg)
            r16.torus(f"v_sbring_{sx}", 0.019, 0.006, (sx * 0.113, -0.058, 0.90), smaj=8, smin=5, m=bronze, parent=hg)
        r16.torus("v_helm_fin", 0.024, 0.008, (0, 0.15, 1.13), (math.pi / 2, 0, 0), smaj=8, smin=5, m=bronze, parent=hg)

    # Axe details (`right_arm_weapon`): bright steel edge, leather cross-wraps, langet strips & rear poll spike!
    if ra:
        # Bright razor edge hugging front cutting arc of axe blade
        r16.box("v_axe_edge", (0.018, 0.036, 0.265), (0.375, -0.425, 1.115), (0.20, 0.12, 0), m=steel_hi, bev=0.004, parent=ra)
        # Rear poll hammer-spike behind axe collar
        r16.box("v_axe_poll", (0.036, 0.075, 0.050), (0.365, -0.20, 1.175), (0.20, 0.12, 0), m=steel, bev=0.006, parent=ra)
        # Steel langet cheek-straps extending down haft from collar
        for sx in (-1, 1):
            r16.box(f"v_axe_lang_{sx}", (0.012, 0.024, 0.16), (0.365 + sx * 0.024, -0.245, 1.07), (0.20, 0.12, 0), m=steel, bev=0.002, parent=ra)
        # Haft binding rings
        r16.torus("v_haft_ring1", 0.031, 0.006, (0.335, -0.195, 0.77), (0.20, 0.12, 0), smaj=8, smin=5, m=bronze, parent=ra)
        r16.torus("v_haft_ring2", 0.031, 0.006, (0.325, -0.155, 0.61), (0.20, 0.12, 0), smaj=8, smin=5, m=bronze, parent=ra)

    # Shield details (`v_shield_grp` — strictly LOCAL coords!): iron cross-brace & rim brackets
    if sh:
        for ang in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
            bx = r16.box("v_sh_clip", (0.038, 0.044, 0.046), (math.cos(ang) * 0.218, -0.006, math.sin(ang) * 0.218), (0, ang, 0), m=bronze, bev=0.004, parent=None)
            add_local(bx, sh)
        # Subtle inner bronze ring around shield boss
        rg = r16.torus("v_sh_bring", 0.095, 0.009, (0, -0.020, 0), (math.pi / 2, 0, 0), smaj=14, smin=5, m=bronze, parent=None)
        add_local(rg, sh)

    r16.ground_and_export("viking_warrior")
    render_custom("viking_warrior")


# =====================================================================
# 3. WOLF — SCARIER Dire Fenrir Wolf + Rich Sculpted Details (`head_jaw`)
# =====================================================================
def build_wolf_scary():
    r16.clear()
    fur = r16.mat("WFur", "#5a636e", 0.86)         # darker storm-iron wolf coat
    fur_dk = r16.mat("WFurDk", "#2d333b", 0.88)     # near-charcoal jagged hackles & paws
    fur_lt = r16.mat("WFurLt", "#cdc4b4", 0.84)     # grittier frost-ash mane (less cutesy cream)
    nose = r16.mat("WNose", "#14161a", 0.24)
    eye = r16.mat("WEye", "#ff4a1c", 0.14, 0.0, emit="#ff3a0a", emit_s=1.25)  # fierce ember-red glare!
    pupil = r16.mat("WPupil", "#120604", 0.2)
    fang = r16.mat("WFang", "#f5eedc", 0.22)
    mouth = r16.mat("WMouth", "#68191e", 0.60)
    scar = r16.mat("WScar", "#b59688", 0.82)
    claw = r16.mat("WClaw", "#1b1f24", 0.34)

    # ONE single seamless voxel-remeshed PREDATOR body: heavier hunched shoulders, lower stalking head, taut waist!
    parts = [
        # Massive hunched chest & muscular shoulders -> lean feral waist -> coiled haunches
        r16.sphere("c1", 0.205, (0.98, 1.28, 1.12), (0, -0.19, 0.47)),
        r16.sphere("c2", 0.138, (0.86, 1.38, 0.88), (0, 0.08, 0.43)),
        r16.sphere("c3", 0.155, (0.92, 1.20, 0.98), (0, 0.29, 0.42)),
        # Thick stalking neck sloping forward-low for menacing predator silhouette!
        r16.loft("c4", [(0, -0.26, 0.50), (0, -0.43, 0.55), (0, -0.55, 0.545)], [0.165, 0.140, 0.125], segs=12, smooth=True),
        # Angular broader wolf skull & longer snarling muzzle
        r16.sphere("c5", 0.132, (1.08, 1.14, 0.88), (0, -0.59, 0.555)),
        r16.loft("c6", [(0, -0.62, 0.535), (0, -0.84, 0.505)], [(0.095, 0.068), (0.048, 0.036)], segs=12, smooth=True),
    ]
    for sx, fo, ho in ((-1, -0.06, 0.02), (1, 0.03, -0.02)):
        parts.append(r16.sphere(f"fs{sx}", 0.108, (0.90, 1.12, 1.26), (sx * 0.128, -0.25, 0.42)))
        parts.append(r16.loft(f"fl{sx}", [(sx * 0.128, -0.25, 0.38), (sx * 0.122, -0.28 + fo, 0.18), (sx * 0.118, -0.28 + fo, 0.05)], [0.074, 0.050, 0.042], segs=10, smooth=True))
        parts.append(r16.sphere(f"fp{sx}", 0.056, (1.04, 1.44, 0.62), (sx * 0.118, -0.34 + fo, 0.032)))
        parts.append(r16.sphere(f"ht{sx}", 0.120, (0.86, 1.24, 1.22), (sx * 0.122, 0.28, 0.40)))
        parts.append(r16.loft(f"hl{sx}", [(sx * 0.122, 0.30, 0.35), (sx * 0.124, 0.38 + ho, 0.19), (sx * 0.116, 0.31 + ho * 0.6, 0.05)], [0.074, 0.048, 0.040], segs=10, smooth=True))
        parts.append(r16.sphere(f"hp{sx}", 0.054, (1.02, 1.38, 0.62), (sx * 0.116, 0.26 + ho * 0.6, 0.032)))
    r16.join_and_remesh(parts, "WF_BodyUnified", voxel=0.020, smooth_iters=7, decimate=0.46, m=fur, flat=False)

    # Jagged fierce frost-ash mane ruff sweeping aggressively back over shoulders & jaws!
    ruff_parts = [
        r16.sphere("r1", 0.168, (1.10, 1.05, 0.96), (0, -0.36, 0.45)),
        r16.sphere("r2", 0.125, (1.02, 0.88, 0.88), (0, -0.46, 0.47)),
    ]
    for sx in (-1, 1):
        ruff_parts.append(r16.cyl(f"rc1_{sx}", 0.076, 0.012, 0.28, 7, (sx * 0.155, -0.35, 0.47), (0.82, 0, sx * 0.56)))
        ruff_parts.append(r16.cyl(f"rc2_{sx}", 0.062, 0.010, 0.22, 7, (sx * 0.135, -0.48, 0.52), (0.72, 0, sx * 0.88)))
        ruff_parts.append(r16.cyl(f"rc3_{sx}", 0.056, 0.010, 0.19, 7, (sx * 0.132, -0.56, 0.50), (0.62, 0, sx * 1.05)))
    r16.join_and_remesh(ruff_parts, "WF_ChestRuff", voxel=0.018, smooth_iters=4, decimate=0.52, m=fur_lt, flat=False)

    # ONE single sculpted jagged charcoal HACKLE CREST flowing from skull & tapering smoothly into back!
    hackles = [
        r16.cyl("hk0", 0.088, 0.014, 0.22, 7, (0, -0.44, 0.625), (1.08, 0, 0)),
        r16.cyl("hk1", 0.095, 0.014, 0.26, 7, (0, -0.28, 0.640), (1.12, 0, 0)),
        r16.cyl("hk2", 0.080, 0.014, 0.22, 7, (0, -0.12, 0.595), (1.22, 0, 0)),
        r16.cyl("hk3", 0.058, 0.012, 0.16, 7, (0, 0.03, 0.545), (1.30, 0, 0)),
    ]
    for sx in (-1, 1):
        hackles.append(r16.cyl(f"hks_{sx}", 0.064, 0.012, 0.22, 7, (sx * 0.085, -0.27, 0.595), (1.05, 0, sx * 0.30)))
    r16.join_and_remesh(hackles, "WF_HackleCrest", voxel=0.018, smooth_iters=4, decimate=0.50, m=fur_dk, flat=False)

    # Lower dark predatory socks/ankles? Just fierce bristled two-tone wolf tail swept low-aggressive!
    r16.loft("WF_TailBase", [(0, 0.34, 0.43), (0, 0.51, 0.45), (0, 0.66, 0.51)], [0.072, 0.108, 0.092], segs=12, m=fur_dk, smooth=True)
    r16.loft("WF_TailTip", [(0, 0.64, 0.50), (0, 0.76, 0.59), (0, 0.80, 0.66)], [0.084, 0.056, 0.014], segs=12, m=fur_lt, smooth=True)

    # Sharp angled ears (one battle-notched!), heavy shadowed brows, GLOWING ember-red slit eyes!
    for sx in (-1, 1):
        eh = 0.165 if sx == 1 else 0.145  # subtle ragged battle-notch height asymmetry!
        r16.cyl(f"WF_Ear_{sx}", 0.056, 0.008, eh, 8, (sx * 0.102, -0.54, 0.695), (-0.42, sx * 0.28, 0), m=fur_dk, smooth=False)
        r16.cyl(f"WF_EarIn_{sx}", 0.030, 0.005, eh * 0.62, 6, (sx * 0.094, -0.562, 0.688), (-0.42, sx * 0.28, 0), m=fur_lt, smooth=False)
        # Heavy fierce snarling brow shelf angled sharply down toward snout
        r16.box(f"WF_Brow_{sx}", (0.084, 0.068, 0.030), (sx * 0.064, -0.682, 0.610), (0.12, -sx * 0.44, sx * 0.18), m=fur_dk, bev=0.006, smooth=False)
        r16.sphere(f"WF_Eye_{sx}", 0.025, (1.15, 0.85, 0.68), (sx * 0.064, -0.688, 0.582), m=eye)
        # Narrow sinister vertical predator slit pupil
        r16.box(f"WF_Pupil_{sx}", (0.007, 0.012, 0.030), (sx * 0.066, -0.710, 0.582), m=pupil)
        # Upper snarling snout wrinkle ridge
        r16.box(f"WF_Snarl_{sx}", (0.028, 0.11, 0.018), (sx * 0.034, -0.74, 0.548), (0.14, 0, sx * 0.12), m=fur_dk, bev=0.005)
        # Long razor-sharp DOUBLE upper fangs!
        r16.cyl(f"WF_UFang_{sx}", 0.015, 0.002, 0.072, 7, (sx * 0.032, -0.785, 0.468), (math.pi - 0.10, 0, 0), m=fang)
        r16.cyl(f"WF_UFang2_{sx}", 0.010, 0.002, 0.044, 6, (sx * 0.042, -0.725, 0.478), (math.pi - 0.08, 0, 0), m=fang)
        # Longer curved obsidian claws on BOTH front & hind paws!
        fo = -0.06 if sx == -1 else 0.03
        ho = 0.02 if sx == -1 else -0.02
        for cx in (-0.028, -0.009, 0.010, 0.029):
            r16.cyl("WF_FClaw", 0.010, 0.002, 0.056, 6, (sx * 0.118 + cx, -0.415 + fo, 0.022), (math.pi / 2 + 0.18, 0, 0), m=claw)
        for cx in (-0.025, 0.0, 0.025):
            r16.cyl("WF_HClaw", 0.009, 0.002, 0.046, 6, (sx * 0.116 + cx, 0.19 + ho * 0.6, 0.020), (math.pi / 2 + 0.16, 0, 0), m=claw)

    # Sharp upper incisors & dark wet snout + nostrils (tucked seamlessly onto snout tip!)
    for tx in (-0.015, 0.0, 0.015):
        r16.cyl("WF_Inc", 0.007, 0.002, 0.030, 6, (tx, -0.802, 0.484), (math.pi, 0, 0), m=fang)
    r16.sphere("WF_Nose", 0.036, (1.16, 0.85, 0.82), (0, -0.822, 0.520), m=nose)
    for sx in (-1, 1):
        r16.sphere("WF_Nost", 0.010, (0.8, 0.7, 1.0), (sx * 0.016, -0.850, 0.520), m=r16.mat("WF_NDk", "#08090c", 0.5))

    # Subtle contoured battle scars along right haunch (flush against surface!)
    for i, dy in enumerate((-0.02, 0.03, 0.08)):
        r16.box(f"WF_Scar_{i}", (0.012, 0.016, 0.11), (0.145, -0.14 + dy, 0.46), (0.38, 0.18, 0.0), m=scar, bev=0.003)

    # Wide-open snarling articulated LOWER JAW (`head_jaw`) with jagged lower fangs & tongue!
    jaw = r16.pivot("head_jaw", (0, -0.60, 0.48))
    r16.loft("WF_Jaw", [(0, -0.60, 0.478), (0, -0.71, 0.432), (0, -0.80, 0.415)], [(0.072, 0.036), (0.052, 0.028), (0.036, 0.022)], segs=10, m=fur_lt, smooth=True, parent=jaw)
    r16.box("WF_Tongue", (0.048, 0.155, 0.020), (0, -0.71, 0.458), (0.28, 0, 0), m=mouth, bev=0.005, smooth=True, parent=jaw)
    for sx in (-1, 1):
        r16.cyl(f"WF_LFang_{sx}", 0.013, 0.002, 0.062, 7, (sx * 0.025, -0.785, 0.456), (-0.18, 0, 0), m=fang, parent=jaw)
        r16.cyl(f"WF_LFang2_{sx}", 0.009, 0.002, 0.038, 6, (sx * 0.038, -0.725, 0.455), (-0.14, 0, 0), m=fang, parent=jaw)

    r16.ground_and_export("creature_wolf")
    render_custom("creature_wolf")


# =====================================================================
# 4. DRAUGR — r17 Barrow King + Even Richer Ancient Undead Details!
# =====================================================================
def build_draugr_v2():
    orig_exp, orig_ren = r17.r16.ground_and_export, r17.render_custom
    r17.r16.ground_and_export = lambda _n: None
    r17.render_custom = lambda _n: None
    r17.build_draugr_detailed()
    r17.r16.ground_and_export = orig_exp
    r17.render_custom = orig_ren

    bronze = bpy.data.materials.get("DRBronze") or r16.mat("DRBronze", "#cfa04c", 0.32, 0.86)
    steel = bpy.data.materials.get("DRSteel") or r16.mat("DRSteel", "#c2d2dc", 0.24, 0.92)
    steel_hi = r16.mat("DRSteelHi", "#e2f0f8", 0.18, 0.94)
    iron = bpy.data.materials.get("DRIron") or r16.mat("DRIron", "#4c5763", 0.38, 0.84)
    crimson = bpy.data.materials.get("DRCrimson") or r16.mat("DRCrimson", "#8c322e", 0.80)
    leather = bpy.data.materials.get("DRLeather") or r16.mat("DRLeather", "#553622", 0.84)
    cyan = bpy.data.materials.get("DRCyan") or r16.mat("DRCyan", "#7adbe6", 0.32, 0.0, emit="#7adbe6", emit_s=0.6)

    hg = bpy.data.objects.get("head_group")
    ra = bpy.data.objects.get("right_arm_weapon")
    la = bpy.data.objects.get("left_arm_shield")
    sh = bpy.data.objects.get("DR_KiteGrp")

    # Tattered crimson war-tabard hanging between legs with bronze trim!
    r16.box("DR_Tabard", (0.16, 0.030, 0.38), (0, -0.22, 0.61), (0.06, 0, 0), m=crimson, bev=0.006)
    r16.box("DR_TabTrim", (0.17, 0.034, 0.036), (0, -0.23, 0.43), (0.06, 0, 0), m=bronze, bev=0.004)
    r16.box("DR_TabRune", (0.036, 0.036, 0.22), (0, -0.225, 0.62), (0.06, 0, 0), m=bronze, bev=0.003)

    # Rear spine armor plates & tattered cape bottom bronze hem accents!
    for pz in (0.98, 1.12, 1.24):
        r16.box("DR_BackPlate", (0.20, 0.044, 0.08), (0, 0.295, pz), m=iron, bev=0.006)
        r16.box("DR_BackRiv", (0.050, 0.050, 0.030), (0, 0.305, pz), m=bronze, bev=0.004)
    for sx in (-1, 1):
        r16.box("DR_BeltStud", (0.034, 0.022, 0.040), (sx * 0.20, -0.195, 0.86), m=bronze, bev=0.004)
        # Spiked ankle heel-guards & knee side rivets
        ly = -0.05 if sx == -1 else 0.06
        r16.box("DR_KneeRim", (0.145, 0.028, 0.030), (sx * 0.19, ly - 0.125, 0.42), m=steel, bev=0.004)
        r16.box("DR_CapeTrim", (0.030, 0.056, 0.86), (sx * 0.345, 0.265, 0.84), (0, -sx * 0.13, 0), m=bronze, bev=0.004)
    # Shoulder fur mantle edge-rivets
    for mx in (-0.24, -0.12, 0.0, 0.12, 0.24):
        r16.sphere("DR_MStud", 0.015, (1, 0.6, 1), (mx, -0.165, 1.32), m=bronze)

    # Helm glowing cyan forehead rune, bronze horn wraps & side beard rings (`head_group`)
    if hg:
        r16.box("DR_HelmRune", (0.022, 0.024, 0.075), (0, -0.165, 1.62), m=cyan, bev=0.002, parent=hg)
        for sx in (-1, 1):
            r16.torus("DR_HornWrap", 0.038, 0.010, (sx * 0.24, 0.01, 1.645), (0, sx * 1.15, 0), smaj=8, smin=5, m=bronze, parent=hg)
            r16.torus("DR_BBeard2", 0.020, 0.007, (sx * 0.064, -0.136, 1.20), smaj=8, smin=5, m=steel, parent=hg)

    # Weapon details (`right_arm_weapon`): bright beveled blade edge, bronze grip rings & forearm spike!
    if ra:
        r16.box("DR_BladeEdge", (0.018, 0.034, 0.60), (-0.48, -0.395, 1.48), (0.14, 0, 0), m=steel_hi, bev=0.003, parent=ra)
        for gz in (0.94, 1.02, 1.10):
            r16.torus("DR_GW", 0.031, 0.007, (-0.48, -0.255 - (gz - 1.02) * 0.14, gz), (0.14, 0, 0), smaj=8, smin=5, m=bronze, parent=ra)
        r16.cyl("DR_BrSpikeR", 0.024, 0.005, 0.10, 6, (-0.53, -0.18, 1.00), (0, -math.pi / 2, 0), m=bronze, parent=ra)
    if la:
        r16.cyl("DR_BrSpikeL", 0.024, 0.005, 0.10, 6, (0.50, -0.19, 1.00), (0, math.pi / 2, 0), m=bronze, parent=la)

    # Kite shield glowing cyan boss ring & bottom point cap (strictly LOCAL coords!)
    if sh:
        rg = r16.torus("DR_KBossRing", 0.088, 0.011, (0, -0.032, 0.06), (math.pi / 2, 0, 0), smaj=12, smin=5, m=cyan, parent=None)
        add_local(rg, sh)
        tip = r16.box("DR_KTip", (0.060, 0.060, 0.070), (0, 0, -0.37), (0, math.pi / 4, 0), m=bronze, bev=0.006, parent=None)
        add_local(tip, sh)

    r17.r16.ground_and_export("creature_draugr")
    render_custom("creature_draugr")


# =====================================================================
# 5. FALLEN VALKYRIE — r17 Redesign (EXACT r16 Wings!) + Fine Regalia Details!
# =====================================================================
def build_fallen_valkyrie_v3():
    orig_exp, orig_ren = r17.r16.ground_and_export, r17.render_custom
    r17.r16.ground_and_export = lambda _n: None
    r17.render_custom = lambda _n: None
    r17.build_fallen_valkyrie_v2()
    r17.r16.ground_and_export = orig_exp
    r17.render_custom = orig_ren

    gold = bpy.data.materials.get("VKGold") or r16.mat("VKGold", "#e8bb56", 0.24, 0.90)
    ivory = bpy.data.materials.get("VKIvory") or r16.mat("VKIvory", "#f2ece0", 0.70)
    crimson = bpy.data.materials.get("VKCrimson") or r16.mat("VKCrimson", "#ad343e", 0.72)
    steel = bpy.data.materials.get("VKSteel") or r16.mat("VKSteel", "#dce8f2", 0.20, 0.94)
    eye = bpy.data.materials.get("VKEye") or r16.mat("VKEye", "#88e6f5", 0.20, 0.0, emit="#6ad8eb", emit_s=0.55)
    lash = r16.mat("VKLash", "#241e22", 0.85)

    hg = bpy.data.objects.get("head_group")
    ra = bpy.data.objects.get("right_arm_weapon")
    la = bpy.data.objects.get("left_arm_shield")
    sh = bpy.data.objects.get("VK_ShGrp")

    # Armor filigree ribs, belt diamond clasp, waist tassel cords & crimson skirt vertical gold pleats!
    r16.box("VK_BeltClasp", (0.072, 0.056, 0.072), (0, -0.195, 0.89), (0, math.pi / 4, 0), m=gold, bev=0.008)
    r16.sphere("VK_BeltGem", 0.026, (1, 0.55, 1), (0, -0.226, 0.89), m=eye)
    for sx in (-1, 1):
        r16.box(f"VK_Rib_{sx}", (0.024, 0.050, 0.22), (sx * 0.115, -0.145, 1.08), (0, sx * 0.24, 0), m=gold, bev=0.004)
        # Flowing gold waist cords
        r16.loft(f"VK_Cord_{sx}", [(sx * 0.09, -0.195, 0.88), (sx * 0.105, -0.225, 0.72), (sx * 0.115, -0.245, 0.58)], [0.013, 0.011, 0.009], segs=6, m=gold)
        r16.sphere(f"VK_Tassel_{sx}", 0.022, (0.9, 0.9, 1.3), (sx * 0.115, -0.245, 0.56), m=gold)
        # Winged gold boot heel spurs & ankle trim
        ly = -0.04 if sx == -1 else 0.05
        r16.torus(f"VK_GTrim_{sx}", 0.092, 0.013, (sx * 0.13, ly, 0.40), smaj=10, smin=5, m=gold)
        r16.box(f"VK_CloakGold_{sx}", (0.028, 0.048, 1.12), (sx * 0.345, 0.19, 0.79), (0, -sx * 0.16, 0), m=gold, bev=0.004)
    # Skirt vertical gold pleat panels around hem
    for ang in (-1.05, -0.52, 0.52, 1.05, 2.1, -2.1, 3.14):
        r16.box("VK_SkPleat", (0.024, 0.030, 0.30), (math.sin(ang) * 0.295, 0.02 - math.cos(ang) * 0.295, 0.56), (0.14, 0, ang), m=gold, bev=0.003)

    # Fine face & helm details (`head_group`): dark lash lines, gold nose-guard accent, braid beads & crest spine!
    if hg:
        for sx in (-1, 1):
            r16.box(f"VK_Lash_{sx}", (0.036, 0.016, 0.008), (sx * 0.045, -0.130, 1.525), (0, -sx * 0.12, 0), m=lash, parent=hg)
            r16.torus(f"VK_HBead2_{sx}", 0.030, 0.008, (sx * 0.138, 0.225, 1.15), smaj=10, smin=5, m=gold, parent=hg)
        r16.box("VK_NoseG", (0.018, 0.022, 0.046), (0, -0.148, 1.54), m=gold, bev=0.003, parent=hg)
        r16.box("VK_CrestSpine", (0.020, 0.30, 0.026), (0, 0.05, 1.85), m=gold, bev=0.004, parent=hg)

    # War Glaive details (`right_arm_weapon`): twin socket ice gems, rear curved parry-hook & gold elbow wing!
    if ra:
        r16.sphere("VK_SGemF", 0.026, (1, 0.65, 1), (-0.40, -0.262, 2.00), m=eye, parent=ra)
        r16.sphere("VK_SGemB", 0.026, (1, 0.65, 1), (-0.40, -0.178, 2.00), m=eye, parent=ra)
        # Sharp curved steel rear parry-hook seated straight onto gold socket!
        hook = r16.extrude_y("VK_GHook", [(0.02, -0.02), (-0.17, 0.06), (-0.23, -0.05), (-0.09, -0.01)], -0.017, 0.017, m=steel, bev=0.004, parent=None)
        hook.location = (-0.40, -0.22, 2.04); hook.rotation_euler = (0, 0, -0.28)
        r16.attach(hook, ra)
        # Gold elbow couter wing
        r16.box("VK_RCouter", (0.068, 0.095, 0.095), (-0.40, -0.10, 1.07), (0.35, 0.35, 0), m=gold, bev=0.008, parent=ra)

    if la:
        r16.box("VK_LCouter", (0.068, 0.095, 0.095), (0.38, -0.11, 1.07), (0.35, -0.35, 0), m=gold, bev=0.008, parent=la)

    # Heater shield perimeter steel studs & ivory border accent (strictly LOCAL coords!)
    if sh:
        for px, pz in ((0, 0.27), (0.21, 0.08), (0.14, -0.14), (0, -0.28), (-0.14, -0.14), (-0.21, 0.08)):
            st = r16.sphere("VK_ShStud", 0.016, (1, 0.55, 1), (px, -0.032, pz), m=ivory, parent=None)
            add_local(st, sh)

    r17.r16.ground_and_export("creature_fallen_valkyrie")
    render_custom("creature_fallen_valkyrie")


if __name__ == "__main__":
    for fn in (build_forge_no_lamp, build_viking_warrior_detailed, build_wolf_scary, build_draugr_v2, build_fallen_valkyrie_v3):
        fn()
    print("ALL_5_R18_DONE")

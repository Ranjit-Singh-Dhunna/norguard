"""Generates 12 seamless 512x512 painted-stylized PBR albedo PNG textures for Norguard GLB models."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = "/tmp/norguard_tex"
os.makedirs(OUT, exist_ok=True)
S = 512


def tileable_noise(freq, seed=0):
    rng = np.random.default_rng(seed)
    grid = rng.random((freq, freq)).astype(np.float32)
    # Periodic bilinear upscale via PIL by tiling 3x3 then cropping center
    img = Image.fromarray((grid * 255).astype(np.uint8), mode="L")
    tiled = Image.new("L", (freq * 3, freq * 3))
    for gx in range(3):
        for gy in range(3):
            tiled.paste(img, (gx * freq, gy * freq))
    big = tiled.resize((S * 3, S * 3), resample=Image.BICUBIC)
    crop = big.crop((S, S, S * 2, S * 2))
    return np.asarray(crop, dtype=np.float32) / 255.0


def fbm(base_freq=4, octaves=4, seed=1):
    acc = np.zeros((S, S), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for i in range(octaves):
        acc += tileable_noise(base_freq * (2 ** i), seed + i * 17) * amp
        norm += amp
        amp *= 0.5
    return acc / norm


def mix_rgb(c0, c1, t):
    t = np.clip(t, 0.0, 1.0)[..., None]
    a = np.array(c0, dtype=np.float32)
    b = np.array(c1, dtype=np.float32)
    return np.clip((a * (1.0 - t) + b * t) * 255.0, 0, 255).astype(np.uint8)


def save_rgb(name, arr):
    Image.fromarray(arr, mode="RGB").save(os.path.join(OUT, f"{name}.png"))


def make_wood(name, c_dark, c_mid, c_hi, seed=10, planks=6):
    y = np.linspace(0, 1, S, endpoint=False)[:, None]
    x = np.linspace(0, 1, S, endpoint=False)[None, :]
    n_long = fbm(4, 4, seed)
    # Stretch grain horizontally
    grain = np.sin((y * 42.0 + n_long * 4.2) * np.pi) * 0.5 + 0.5
    fine = tileable_noise(32, seed + 5)
    t = grain * 0.55 + n_long * 0.30 + fine * 0.15
    rgb = mix_rgb(c_dark, c_hi, t)
    # Blend midtone richness
    rgb = (rgb.astype(np.float32) * 0.72 + np.array(c_mid) * 255.0 * 0.28).astype(np.uint8)
    # Crisp painted plank seams + subtle plank tint variation
    img = Image.fromarray(rgb)
    dr = ImageDraw.Draw(img)
    rng = np.random.default_rng(seed + 99)
    step = S // planks
    arr = np.asarray(img).astype(np.float32)
    for i in range(planks):
        y0, y1 = i * step, (i + 1) * step
        arr[y0:y1] *= rng.uniform(0.88, 1.12)
        arr[max(0, y0) : y0 + 4] *= 0.42
        arr[y0 + 4 : y0 + 7] *= 1.14
    save_rgb(name, np.clip(arr, 0, 255).astype(np.uint8))


def make_shingles(name, c_dark, c_mid, c_hi, seed=20, rows=8, cols=6):
    arr = np.zeros((S, S, 3), dtype=np.float32)
    n = fbm(8, 3, seed)
    rng = np.random.default_rng(seed + 3)
    rh = S // rows
    cw = S // cols
    for r in range(rows):
        off = (cw // 2) if (r % 2) else 0
        for c in range(-1, cols + 1):
            x0 = c * cw + off
            y0 = r * rh
            tint = rng.uniform(0.82, 1.18)
            base = np.array(c_mid, dtype=np.float32) * tint
            for yy in range(max(0, y0), min(S, y0 + rh)):
                fy = (yy - y0) / rh
                shade = 0.62 + 0.50 * (1.0 - fy)
                if yy - y0 >= rh - 5:
                    shade = 0.30
                elif yy - y0 < 3:
                    shade *= 1.15
                xs0 = max(0, x0)
                xs1 = min(S, x0 + cw)
                if xs1 > xs0:
                    local_n = n[yy, xs0:xs1, None]
                    col_mix = np.clip(base * shade + (local_n - 0.5) * 0.14, 0, 1)
                    arr[yy, xs0:xs1] = col_mix * 255.0
            # Vertical shingle gap
            if 0 <= x0 < S:
                arr[max(0, y0) : min(S, y0 + rh), x0 : min(S, x0 + 3)] *= 0.38
    save_rgb(name, np.clip(arr, 0, 255).astype(np.uint8))


def make_stone_masonry(name, c_dark, c_mid, c_hi, moss_col, seed=30, rows=6, cols=4):
    n = fbm(6, 4, seed)
    arr = mix_rgb(c_dark, c_mid, n * 0.7).astype(np.float32) * 0.55
    rng = np.random.default_rng(seed + 11)
    rh = S // rows
    cw = S // cols
    for r in range(rows):
        off = (cw // 2) if (r % 2) else 0
        for c in range(-1, cols + 1):
            x0 = c * cw + off + 4
            x1 = x0 + cw - 8
            y0 = r * rh + 4
            y1 = y0 + rh - 8
            tone = rng.uniform(0.78, 1.22)
            block_c = (np.array(c_mid) * 0.65 + np.array(c_hi) * 0.35) * tone
            xs0, xs1 = max(0, x0), min(S, x1)
            ys0, ys1 = max(0, y0), min(S, y1)
            if xs1 <= xs0 or ys1 <= ys0:
                continue
            loc = n[ys0:ys1, xs0:xs1, None]
            blk = np.clip(block_c + (loc - 0.5) * 0.18, 0, 1) * 255.0
            # Soft beveled top/left highlight & bottom/right shadow
            blk[:4, :, :] = np.clip(blk[:4, :, :] * 1.20, 0, 255)
            blk[-5:, :, :] *= 0.68
            blk[:, :4, :] = np.clip(blk[:, :4, :] * 1.14, 0, 255)
            blk[:, -5:, :] *= 0.72
            arr[ys0:ys1, xs0:xs1] = blk
    # Natural subtle moss patches tucked into seams
    m_noise = fbm(8, 3, seed + 55)
    moss_mask = np.clip((m_noise - 0.62) * 3.8, 0, 0.58)[..., None]
    arr = arr * (1.0 - moss_mask) + np.array(moss_col) * 255.0 * moss_mask
    save_rgb(name, np.clip(arr, 0, 255).astype(np.uint8))


def make_granite(name, c_dark, c_mid, c_hi, moss_col, seed=40):
    n1 = fbm(6, 5, seed)
    n2 = tileable_noise(48, seed + 9)
    t = n1 * 0.68 + n2 * 0.32
    arr = mix_rgb(c_dark, c_hi, t).astype(np.float32)
    arr = arr * 0.72 + np.array(c_mid) * 255.0 * 0.28
    # Subtle natural striations
    y = np.linspace(0, 1, S, endpoint=False)[:, None]
    strata = (np.sin((y * 14 + n1 * 2.5) * np.pi) * 0.5 + 0.5)[..., None]
    arr *= 0.90 + strata * 0.18
    # Tiny lichen flecks (NO neon!)
    m_mask = np.clip((fbm(10, 3, seed + 77) - 0.68) * 3.2, 0, 0.45)[..., None]
    arr = arr * (1.0 - m_mask) + np.array(moss_col) * 255.0 * m_mask
    save_rgb(name, np.clip(arr, 0, 255).astype(np.uint8))


def make_fur(name, c_dark, c_mid, c_hi, seed=60):
    y = np.linspace(0, 1, S, endpoint=False)[:, None]
    x = np.linspace(0, 1, S, endpoint=False)[None, :]
    base = fbm(6, 4, seed)
    streaks = tileable_noise(48, seed + 21)
    # Stretch vertically like thick combed Nordic fur locks
    strand = np.sin((x * 64.0 + base * 5.0) * np.pi) * 0.5 + 0.5
    t = base * 0.45 + strand * 0.38 + streaks * 0.17
    arr = mix_rgb(c_dark, c_hi, t).astype(np.float32)
    arr = arr * 0.70 + np.array(c_mid) * 255.0 * 0.30
    save_rgb(name, np.clip(arr, 0, 255).astype(np.uint8))


def make_iron(name, c_dark, c_hi, seed=70):
    n = fbm(10, 4, seed)
    pits = tileable_noise(36, seed + 13)
    t = n * 0.65 + pits * 0.35
    arr = mix_rgb(c_dark, c_hi, t).astype(np.float32)
    save_rgb(name, np.clip(arr, 0, 255).astype(np.uint8))


def make_turf(name, c_dark, c_hi, seed=80):
    n = fbm(8, 4, seed)
    blades = tileable_noise(48, seed + 5)
    t = n * 0.62 + blades * 0.38
    save_rgb(name, mix_rgb(c_dark, c_hi, t))


def make_plaster(name, c_dark, c_hi, seed=90):
    n = fbm(6, 4, seed)
    save_rgb(name, mix_rgb(c_dark, c_hi, n))


if __name__ == "__main__":
    make_wood("oak_wood", (0.26, 0.15, 0.08), (0.48, 0.29, 0.15), (0.64, 0.41, 0.22), seed=11, planks=6)
    make_wood("dark_oak", (0.12, 0.07, 0.04), (0.24, 0.14, 0.07), (0.36, 0.22, 0.11), seed=19, planks=5)
    make_shingles("red_shingles", (0.28, 0.09, 0.07), (0.56, 0.19, 0.15), (0.72, 0.27, 0.21), seed=23, rows=8, cols=7)
    make_shingles("blue_slate", (0.12, 0.22, 0.30), (0.22, 0.36, 0.48), (0.34, 0.50, 0.63), seed=29, rows=9, cols=7)
    make_stone_masonry("ashlar_stone", (0.22, 0.24, 0.26), (0.46, 0.49, 0.52), (0.64, 0.67, 0.70), (0.30, 0.42, 0.22), seed=31, rows=6, cols=4)
    make_stone_masonry("basalt_stone", (0.12, 0.15, 0.18), (0.27, 0.32, 0.37), (0.44, 0.50, 0.56), (0.26, 0.39, 0.20), seed=37, rows=6, cols=4)
    make_granite("carved_granite", (0.26, 0.29, 0.31), (0.48, 0.51, 0.54), (0.66, 0.69, 0.72), (0.30, 0.42, 0.23), seed=43)
    make_turf("mossy_turf", (0.24, 0.36, 0.16), (0.44, 0.59, 0.26), seed=51)
    make_fur("wolf_fur", (0.22, 0.25, 0.29), (0.44, 0.48, 0.53), (0.68, 0.72, 0.76), seed=61)
    make_fur("bear_fur", (0.18, 0.11, 0.06), (0.40, 0.24, 0.13), (0.58, 0.37, 0.21), seed=67)
    make_iron("forged_iron", (0.20, 0.23, 0.26), (0.46, 0.50, 0.55), seed=73)
    make_plaster("linen_plaster", (0.68, 0.62, 0.49), (0.87, 0.81, 0.68), seed=83)
    print("GENERATED_12_TEXTURES")

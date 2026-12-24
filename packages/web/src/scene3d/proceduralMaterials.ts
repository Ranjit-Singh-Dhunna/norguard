import * as THREE from 'three';

/**
 * Shared procedural PBR texture suite (cached once globally across rebuilds).
 * Generates seamless fBm noise albedo, normal, roughness & displacement maps,
 * plus crisp alpha-masked foliage/grass cards for fractal trees & coastal edges.
 */

function hash2(ix: number, iy: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Tileable periodic value noise on [0, period) */
function tileableNoise(x: number, y: number, period: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const wrap = (v: number) => ((v % period) + period) % period;
  const a = hash2(wrap(x0), wrap(y0), seed);
  const b = hash2(wrap(x0 + 1), wrap(y0), seed);
  const c = hash2(wrap(x0), wrap(y0 + 1), seed);
  const d = hash2(wrap(x0 + 1), wrap(y0 + 1), seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Seamless tileable fractal Brownian motion (0..1) */
function tileableFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += tileableNoise(u * freq, v * freq, freq, seed + o * 17.3) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/** Converts a grayscale heightfield (Float32Array size*size) into a tangent-space normal map canvas. */
function heightToNormalCanvas(heights: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx]!;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hD = sample(x, y + 1);
      const hU = sample(x, y - 1);
      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const i = (y * size + x) * 4;
      d[i] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function heightToGrayCanvas(heights: Float32Array, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(heights[i]! * 255)));
    d[i * 4] = v;
    d[i * 4 + 1] = v;
    d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export interface ProceduralPbrMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  displacementMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

let cachedCliffMaps: ProceduralPbrMaps | null = null;
/** Layered Nordic coastal basalt/slate cliff maps with real sedimentary strata, moss lip & wet waterline roughness */
export function getProceduralCliffMaps(): ProceduralPbrMaps {
  if (cachedCliffMaps) return cachedCliffMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size; // 0 = top grassy lip, 1 = submerged wet base
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const nBig = tileableFbm(u, v, 4, 4, 11);
      const nFine = tileableFbm(u, v, 12, 3, 47);
      // Horizontal sedimentary cracks / rock ledges
      const warp = nBig * 0.16;
      const strata = Math.sin((v + warp) * Math.PI * 10) * 0.5 + 0.5;
      const crevice = Math.pow(strata, 0.55);
      const verticalCrack = Math.abs(tileableFbm(u * 2, v * 0.5, 6, 2, 91) - 0.5) * 2;
      const h = Math.max(0, Math.min(1, crevice * 0.5 + nBig * 0.32 + nFine * 0.22 - (1 - verticalCrack) * 0.18));
      heights[y * size + x] = h;

      // Upper lush moss overhang dipping organically down the cliff face
      const mossThreshold = 0.13 + (nBig - 0.5) * 0.14;
      let r: number;
      let g: number;
      let b: number;
      let rg = 0.88;
      if (v < mossThreshold) {
        r = 68 + nFine * 28;
        g = 104 + nFine * 36;
        b = 46 + nFine * 18;
        rg = 0.92;
      } else if (v > 0.72) {
        // Wet glossy dark basalt along the splashing shoreline
        const wetT = Math.min(1, (v - 0.72) / 0.28);
        const rockBase = 58 + h * 46;
        r = rockBase * (1 - wetT * 0.38);
        g = (rockBase + 7) * (1 - wetT * 0.32);
        b = (rockBase + 14) * (1 - wetT * 0.25);
        rg = 0.82 - wetT * 0.5; // noticeably glossier wet waterline rock!
      } else {
        // Warm earth-to-slate coastal rock gradient with bright ridge highlights & dark fissures
        const earthMix = Math.max(0, 1 - (v - mossThreshold) / 0.34);
        const shade = 0.62 + h * 0.58;
        r = (84 * (1 - earthMix) + 114 * earthMix) * shade;
        g = (90 * (1 - earthMix) + 92 * earthMix) * shade;
        b = (96 * (1 - earthMix) + 68 * earthMix) * shade;
        rg = 0.84 + (1 - h) * 0.14;
      }

      const idx = (y * size + x) * 4;
      d[idx] = Math.max(0, Math.min(255, Math.round(r)));
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      d[idx + 3] = 255;
      rough[y * size + x] = Math.max(0.18, Math.min(1, rg));
    }
  }
  ctx.putImageData(img, 0, 0);

  const mkTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  cachedCliffMaps = {
    map: mkTex(colorCanvas, true),
    normalMap: mkTex(heightToNormalCanvas(heights, size, 3.8), false),
    displacementMap: mkTex(heightToGrayCanvas(heights, size), false),
    roughnessMap: mkTex(heightToGrayCanvas(rough, size), false),
  };
  return cachedCliffMaps;
}

let cachedMountainMaps: { normalMap: THREE.CanvasTexture; displacementMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null = null;
/** Procedural granite/strata micro-detail maps for the distant Alpine fjord mountain massifs */
export function getProceduralMountainMaps() {
  if (cachedMountainMaps) return cachedMountainMaps;
  const size = 256;
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const n1 = tileableFbm(u, v, 5, 4, 211);
      const n2 = tileableFbm(u, v, 14, 2, 313);
      const ridge = Math.abs(Math.sin((v + n1 * 0.22) * Math.PI * 8));
      const h = Math.max(0, Math.min(1, n1 * 0.55 + ridge * 0.25 + n2 * 0.2));
      heights[y * size + x] = h;
      rough[y * size + x] = 0.72 + (1 - h) * 0.24;
    }
  }
  const mk = (canvas: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
    t.anisotropy = 4;
    return t;
  };
  cachedMountainMaps = {
    normalMap: mk(heightToNormalCanvas(heights, size, 4.2)),
    displacementMap: mk(heightToGrayCanvas(heights, size)),
    roughnessMap: mk(heightToGrayCanvas(rough, size)),
  };
  return cachedMountainMaps;
}

let cachedTerrainNormal: THREE.CanvasTexture | null = null;
/** Seamless procedural organic turf/soil micro-normal map applied across tile tops */
export function getProceduralTerrainNormalMap(): THREE.CanvasTexture {
  if (cachedTerrainNormal) return cachedTerrainNormal;
  const size = 256;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const fbm = tileableFbm(u, v, 8, 4, 67);
      const fine = tileableFbm(u, v, 24, 2, 139);
      heights[y * size + x] = fbm * 0.65 + fine * 0.35;
    }
  }
  const tex = new THREE.CanvasTexture(heightToNormalCanvas(heights, size, 2.6));
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  cachedTerrainNormal = tex;
  return tex;
}

let cachedBarkMaps: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
/** Furrowed conifer bark procedural texture + bump map */
export function getProceduralBarkMaps() {
  if (cachedBarkMaps) return cachedBarkMaps;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const heights = new Float32Array(size * size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const furrow = tileableFbm(u * 3, v * 0.5, 6, 3, 53);
      heights[y * size + x] = furrow;
      const shade = 0.62 + furrow * 0.62;
      const i = (y * size + x) * 4;
      d[i] = Math.round(92 * shade);
      d[i + 1] = Math.round(62 * shade);
      d[i + 2] = Math.round(38 * shade);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(heightToGrayCanvas(heights, size));
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  cachedBarkMaps = { map, bumpMap };
  return cachedBarkMaps;
}

let cachedSpruceBoughTex: THREE.CanvasTexture | null = null;
/**
 * Alpha-masked Nordic spruce bough frond texture (`alphaTest: 0.45`):
 * Crisp layered radiating needles with rich sunlit tip gradients for fractal conifer trees.
 */
export function getAlphaMaskedSpruceBoughTexture(): THREE.CanvasTexture {
  if (cachedSpruceBoughTex) return cachedSpruceBoughTex;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Subtle central twig spine
  ctx.strokeStyle = '#3d2a1a';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.96);
  ctx.lineTo(size * 0.5, size * 0.14);
  ctx.stroke();

  // Radiating sub-sprigs & dense needles creating a crisp feathery conifer silhouette
  const rows = 13;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1); // 0 = wide base, 1 = tapered tip
    const baseY = size * (0.9 - t * 0.74);
    const span = (1 - Math.pow(t, 1.15)) * (size * 0.42) + size * 0.06;
    for (const side of [-1, 1]) {
      const tipX = size * 0.5 + side * span * (0.86 + hash2(r, side, 7) * 0.24);
      const tipY = baseY - size * (0.04 + t * 0.055);
      // Individual needle strokes fanning out along each sub-branch
      const needles = Math.max(8, Math.round(18 * (1 - t * 0.45)));
      for (let n = 0; n < needles; n++) {
        const u = n / (needles - 1);
        const nx = size * 0.5 + (tipX - size * 0.5) * u;
        const ny = baseY + (tipY - baseY) * u;
        const nLen = (14 + hash2(r * 13 + n, side, 19) * 16) * (1 - t * 0.35);
        const ang = (side > 0 ? -0.45 : Math.PI + 0.45) + (hash2(n, r, 31) - 0.5) * 0.85;
        const tipMix = u * 0.6 + t * 0.4;
        const cr = Math.round(34 + tipMix * 38 + hash2(n, r, 3) * 12);
        const cg = Math.round(78 + tipMix * 56 + hash2(n, r, 5) * 18);
        const cb = Math.round(42 + tipMix * 24 + hash2(n, r, 9) * 10);
        ctx.strokeStyle = `rgb(${cr},${cg},${cb})`;
        ctx.lineWidth = 4.2 + (1 - u) * 2.2;
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + Math.cos(ang) * nLen, ny + Math.sin(ang) * nLen);
        ctx.stroke();

        // Opposite side fan needles for lush fullness
        const ang2 = ang + (side > 0 ? 1.1 : -1.1);
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.lineTo(nx + Math.cos(ang2) * nLen * 0.72, ny + Math.sin(ang2) * nLen * 0.72);
        ctx.stroke();
      }
    }
  }

  // Crown tip tuft
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k / 9 - 0.5) * 1.1;
    ctx.strokeStyle = k % 2 === 0 ? '#4d9254' : '#3d7c46';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.16);
    ctx.lineTo(size * 0.5 + Math.cos(a) * 28, size * 0.16 + Math.sin(a) * 32);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedSpruceBoughTex = tex;
  return tex;
}

let cachedGrassTuftTex: THREE.CanvasTexture | null = null;
/** Alpha-masked coastal meadow grass blades & tiny Nordic wildflowers */
export function getAlphaMaskedGrassTuftTexture(): THREE.CanvasTexture {
  if (cachedGrassTuftTex) return cachedGrassTuftTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const blades = 18;
  for (let i = 0; i < blades; i++) {
    const u = i / (blades - 1);
    const bx = size * (0.14 + u * 0.72);
    const h = size * (0.42 + hash2(i, 1, 23) * 0.42);
    const lean = (u - 0.5) * 36 + (hash2(i, 2, 41) - 0.5) * 18;
    const grad = ctx.createLinearGradient(bx, size, bx + lean, size - h);
    grad.addColorStop(0, '#2e4e20');
    grad.addColorStop(0.55, '#528032');
    grad.addColorStop(1, '#84ab4a');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5.5 + hash2(i, 3, 13) * 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, size);
    ctx.quadraticCurveTo(bx + lean * 0.35, size - h * 0.55, bx + lean, size - h);
    ctx.stroke();
  }

  // Subtle wildflower specks
  for (const [fx, fy, col] of [[38, 52, '#f5e6a8'], [78, 44, '#f8fafc'], [62, 62, '#f3d078']] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(fx, fy, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedGrassTuftTex = tex;
  return tex;
}

let cachedLeafCardTex: THREE.CanvasTexture | null = null;
/** Alpha-masked leafy birch/deciduous branch cluster card */
export function getAlphaMaskedLeafCardTexture(): THREE.CanvasTexture {
  if (cachedLeafCardTex) return cachedLeafCardTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const leaves = 26;
  for (let i = 0; i < leaves; i++) {
    const a = hash2(i, 1, 88) * Math.PI * 2;
    const rad = Math.sqrt(hash2(i, 2, 77)) * 38;
    const lx = size * 0.5 + Math.cos(a) * rad;
    const ly = size * 0.5 + Math.sin(a) * rad;
    const lw = 11 + hash2(i, 3, 66) * 10;
    const lh = 7 + hash2(i, 4, 55) * 6;
    const tone = hash2(i, 5, 44);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(a + 0.5);
    ctx.fillStyle = `rgb(${Math.round(78 + tone * 52)},${Math.round(130 + tone * 58)},${Math.round(52 + tone * 26)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedLeafCardTex = tex;
  return tex;
}

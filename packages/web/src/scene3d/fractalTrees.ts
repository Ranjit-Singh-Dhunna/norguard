import * as THREE from 'three';
import { getProceduralBarkMaps } from './proceduralMaterials';

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

let sharedBarkMat: THREE.MeshStandardMaterial | null = null;
let sharedBirchMat: THREE.MeshStandardMaterial | null = null;
let sharedPineMats: THREE.MeshStandardMaterial[] | null = null;
let sharedSnowMat: THREE.MeshStandardMaterial | null = null;
let sharedLeafMats: THREE.MeshStandardMaterial[] | null = null;
let sharedGrassBladeMat: THREE.MeshStandardMaterial | null = null;
let sharedGrassBladeGeo: THREE.BufferGeometry | null = null;

function getBarkMat() {
  if (!sharedBarkMat) {
    const maps = getProceduralBarkMaps();
    sharedBarkMat = new THREE.MeshStandardMaterial({
      map: maps.map,
      bumpMap: maps.bumpMap,
      bumpScale: 0.04,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
  }
  return sharedBarkMat;
}

function getBirchMat() {
  if (!sharedBirchMat) {
    const maps = getProceduralBarkMaps();
    sharedBirchMat = new THREE.MeshStandardMaterial({
      color: 0xe6e0d2,
      bumpMap: maps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.88,
      flatShading: true,
    });
  }
  return sharedBirchMat;
}

function getPineMats() {
  if (!sharedPineMats) {
    sharedPineMats = [
      new THREE.MeshStandardMaterial({ color: 0x1f4930, roughness: 0.88, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x2c613b, roughness: 0.86, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x3f7c46, roughness: 0.84, flatShading: true }),
    ];
    sharedSnowMat = new THREE.MeshStandardMaterial({ color: 0xe4eff5, roughness: 0.82, flatShading: true });
  }
  return { greens: sharedPineMats, snow: sharedSnowMat! };
}

function getLeafMats() {
  if (!sharedLeafMats) {
    sharedLeafMats = [
      new THREE.MeshStandardMaterial({ color: 0x5c9438, roughness: 0.84, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x76b044, roughness: 0.82, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x98c44f, roughness: 0.8, flatShading: true }),
    ];
  }
  return sharedLeafMats;
}

/**
 * Builds a single organic sculpted conifer bough whorl (notched drooping serrated star ring —
 * looks stunning like Dorfromantik / Bad North from EVERY 360° camera angle, zero flat cards!).
 */
function buildSculptedBoughTier(
  outerR: number,
  height: number,
  lobes: number,
  seed: number,
): THREE.BufferGeometry {
  const segR = lobes * 2;
  const geo = new THREE.ConeGeometry(outerR, height, segR, 2, false);
  const pos = geo.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const rad = Math.hypot(x, z);
    if (rad > 0.01) {
      const idxAngle = Math.atan2(z, x);
      const isTip = Math.round(((idxAngle + Math.PI) / (Math.PI * 2)) * segR) % 2 === 0;
      const uY = (y + height / 2) / height; // 0 = rim, 1 = apex
      const notch = isTip ? 1.06 + seeded(seed + i * 3.1) * 0.16 : 0.72 + seeded(seed + i * 5.7) * 0.14;
      const droop = isTip && uY < 0.25 ? -height * 0.18 : 0;
      pos.setXYZ(i, x * notch, y + droop + (seeded(seed + i * 7.3) - 0.5) * height * 0.08, z * notch);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

let sharedPineTrunkGeo: THREE.CylinderGeometry | null = null;
let sharedPineTierGeos: THREE.BufferGeometry[] | null = null;
let sharedPineCapGeos: THREE.BufferGeometry[] | null = null;
let sharedBirchTrunkGeo: THREE.CylinderGeometry | null = null;
let sharedBirchPuffGeo: THREE.BufferGeometry | null = null;

/**
 * Shared-geometry Sculpted Nordic Spruce Tree:
 * Reuses 1 trunk + 4 sculpted bough whorls across ALL distant mountains/islands
 * (~12 draw calls/tree -> 5 shared-geometry draw calls/tree, zero TubeGeometry roots!).
 */
export function buildFractalPine(seed: number, scale = 1.0, snowDusted = false): THREE.Group {
  const g = new THREE.Group();
  const barkMat = getBarkMat();
  const { greens, snow } = getPineMats();

  if (!sharedPineTrunkGeo) {
    sharedPineTrunkGeo = new THREE.CylinderGeometry(0.055, 0.13, 1.18, 6, 1);
    const tierSpecs = [
      { r: 0.64, h: 0.58, lobes: 6 },
      { r: 0.52, h: 0.54, lobes: 6 },
      { r: 0.40, h: 0.50, lobes: 5 },
      { r: 0.25, h: 0.46, lobes: 5 },
    ];
    sharedPineTierGeos = tierSpecs.map((t, i) => buildSculptedBoughTier(t.r, t.h, t.lobes, 101 + i * 31));
    sharedPineCapGeos = tierSpecs.map((t, i) => buildSculptedBoughTier(t.r * 0.84, t.h * 0.5, t.lobes, 209 + i * 19));
  }

  const trunk = new THREE.Mesh(sharedPineTrunkGeo, barkMat);
  trunk.position.y = 0.59;
  trunk.castShadow = false;
  trunk.receiveShadow = false;
  g.add(trunk);

  const tierYs = [0.64, 1.0, 1.34, 1.66];
  const tierMats = [0, 1, 1, 2];
  for (let ti = 0; ti < tierYs.length; ti++) {
    const m = new THREE.Mesh(sharedPineTierGeos![ti]!, greens[tierMats[ti]!]!);
    m.position.y = tierYs[ti]!;
    m.rotation.y = ti * 0.62 + seeded(seed + ti * 13) * 0.5;
    m.castShadow = false;
    m.receiveShadow = false;
    g.add(m);

    if (snowDusted && ti >= 2) {
      const cap = new THREE.Mesh(sharedPineCapGeos![ti]!, snow);
      cap.position.y = tierYs[ti]! + 0.12;
      cap.rotation.y = m.rotation.y + 0.08;
      g.add(cap);
    }
  }

  g.scale.setScalar(scale * (0.94 + seeded(seed * 3.1) * 0.12));
  g.rotation.y = seeded(seed * 7.3) * Math.PI * 2;
  return g;
}

/**
 * Shared-geometry Sculpted Birch Tree (drops heavy TubeGeometry limbs for fast background rendering!).
 */
export function buildFractalBirch(seed: number, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  const birchMat = getBirchMat();
  const leafMats = getLeafMats();

  if (!sharedBirchTrunkGeo) {
    sharedBirchTrunkGeo = new THREE.CylinderGeometry(0.055, 0.085, 1.1, 6, 1);
    const puffGeo = new THREE.IcosahedronGeometry(0.32, 0);
    const pos = puffGeo.attributes.position!;
    for (let v = 0; v < pos.count; v++) {
      const k = 0.88 + seeded(41 + v * 5) * 0.24;
      pos.setXYZ(v, pos.getX(v) * k, pos.getY(v) * k * 0.84, pos.getZ(v) * k);
    }
    puffGeo.computeVertexNormals();
    sharedBirchPuffGeo = puffGeo;
  }

  const trunk = new THREE.Mesh(sharedBirchTrunkGeo, birchMat);
  trunk.position.y = 0.55;
  trunk.rotation.z = (seeded(seed + 1) - 0.5) * 0.1;
  g.add(trunk);

  const offsets = [
    [0, 1.24, 0, 1.15],
    [0.24, 1.12, 0.12, 0.86],
    [-0.22, 1.16, -0.14, 0.9],
    [0.05, 1.38, -0.2, 0.76],
  ];
  offsets.forEach(([ox, oy, oz, sc], i) => {
    const puff = new THREE.Mesh(sharedBirchPuffGeo!, leafMats[(i + Math.floor(seeded(seed) * 3)) % leafMats.length]!);
    puff.position.set(ox!, oy!, oz!);
    puff.scale.setScalar(sc!);
    puff.rotation.y = seeded(seed + i * 11) * Math.PI * 2;
    g.add(puff);
  });

  g.scale.setScalar(scale);
  return g;
}

/**
 * Real 3D Curved Grass Blade & Wildflower Tuft (zero flat cross-cards!):
 * 9 sculpted gracefully arching tapered blades + tiny 3D Nordic daisies!
 */
export function buildAlphaGrassTuft(scale = 1.0): THREE.Group {
  if (!sharedGrassBladeGeo) {
    // Tapered arching 3D grass blade with vertex color gradient from dark soil base to sunlit tip
    const segs = 3;
    const verts: number[] = [];
    const cols: number[] = [];
    const idxs: number[] = [];
    const cBot = new THREE.Color(0x28471c);
    const cMid = new THREE.Color(0x4f7f31);
    const cTop = new THREE.Color(0x8db54d);
    const tmp = new THREE.Color();

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const w = 0.022 * (1 - u * 0.92);
      const y = u * 0.22;
      const z = u * u * 0.085;
      verts.push(-w, y, z, w, y, z);
      tmp.copy(u < 0.5 ? cBot : cMid).lerp(u < 0.5 ? cMid : cTop, u < 0.5 ? u * 2 : (u - 0.5) * 2);
      cols.push(tmp.r, tmp.g, tmp.b, tmp.r, tmp.g, tmp.b);
      if (i < segs) {
        const b = i * 2;
        idxs.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.setIndex(idxs);
    geo.computeVertexNormals();
    sharedGrassBladeGeo = geo;
    sharedGrassBladeMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.78,
    });
  }

  const g = new THREE.Group();
  const baseR = 0.045;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seeded(i * 11) * 0.4;
    const blade = new THREE.Mesh(sharedGrassBladeGeo!, sharedGrassBladeMat!);
    blade.position.set(Math.cos(a) * baseR * seeded(i * 5), 0, Math.sin(a) * baseR * seeded(i * 7));
    blade.rotation.y = a + (seeded(i * 3) - 0.5) * 0.5;
    blade.rotation.x = 0.12 + seeded(i * 13) * 0.26;
    blade.scale.set(0.9 + seeded(i) * 0.4, 0.72 + seeded(i * 9) * 0.65, 1);
    blade.castShadow = true;
    blade.receiveShadow = true;
    g.add(blade);
  }

  // Two charming tiny 3D Nordic meadow daisies
  const stemM = new THREE.MeshStandardMaterial({ color: 0x45732b, roughness: 0.85 });
  const petalM = new THREE.MeshStandardMaterial({ color: 0xf7f3e4, roughness: 0.6 });
  const coreM = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 });
  for (const [fx, fz, fh] of [[0.055, 0.025, 0.16], [-0.045, -0.035, 0.13]] as const) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, fh, 4), stemM);
    stem.position.set(fx, fh / 2, fz);
    g.add(stem);
    const petal = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.016, 0.008, 6), petalM);
    petal.position.set(fx, fh, fz);
    g.add(petal);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 5), coreM);
    core.position.set(fx, fh + 0.006, fz);
    g.add(core);
  }

  g.scale.setScalar(scale);
  return g;
}

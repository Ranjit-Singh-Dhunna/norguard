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

/**
 * Sculpted Volumetric Fractal Nordic Spruce Tree:
 * - Flared gnarled roots & curved bark-mapped trunk
 * - 5 staggered rotated sculpted conifer bough tiers with notched drooping silhouettes
 * - Subtle branch wood visible underneath & optional crisp snow caps on upper whorls!
 */
export function buildFractalPine(seed: number, scale = 1.0, snowDusted = false): THREE.Group {
  const g = new THREE.Group();
  const barkMat = getBarkMat();
  const { greens, snow } = getPineMats();

  const trunkH = 1.15 + seeded(seed * 3.1) * 0.22;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.13, trunkH, 7, 3),
    barkMat,
  );
  const tPos = trunk.geometry.attributes.position!;
  const leanX = (seeded(seed * 5.7) - 0.5) * 0.07;
  const leanZ = (seeded(seed * 8.3) - 0.5) * 0.07;
  for (let i = 0; i < tPos.count; i++) {
    const u = (tPos.getY(i) + trunkH / 2) / trunkH;
    tPos.setX(i, tPos.getX(i) + leanX * u * u);
    tPos.setZ(i, tPos.getZ(i) + leanZ * u * u);
  }
  trunk.geometry.computeVertexNormals();
  trunk.position.y = trunkH * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // Flared surface roots gripping the Nordic soil
  for (let r = 0; r < 4; r++) {
    const a = (r / 4) * Math.PI * 2 + seeded(seed + r * 5) * 0.45;
    const rootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.16, 0),
      new THREE.Vector3(Math.cos(a) * 0.14, 0.08, Math.sin(a) * 0.14),
      new THREE.Vector3(Math.cos(a) * 0.24, 0.01, Math.sin(a) * 0.24),
    ]);
    const rootMesh = new THREE.Mesh(new THREE.TubeGeometry(rootCurve, 5, 0.036, 5, false), barkMat);
    rootMesh.castShadow = true;
    g.add(rootMesh);
  }

  // 5 staggered sculpted scalloped conifer bough tiers
  const tiers = [
    { y: 0.62, r: 0.64, h: 0.56, lobes: 7, matIdx: 0 },
    { y: 0.94, r: 0.54, h: 0.52, lobes: 7, matIdx: 1 },
    { y: 1.24, r: 0.44, h: 0.48, lobes: 6, matIdx: 1 },
    { y: 1.52, r: 0.34, h: 0.44, lobes: 6, matIdx: 2 },
    { y: 1.78, r: 0.22, h: 0.42, lobes: 5, matIdx: 2 },
  ];

  tiers.forEach((t, ti) => {
    const geo = buildSculptedBoughTier(t.r, t.h, t.lobes, seed * 17 + ti * 31);
    const u = Math.min(1, t.y / 1.9);
    const m = new THREE.Mesh(geo, greens[t.matIdx]!);
    m.position.set(leanX * u * u, t.y, leanZ * u * u);
    m.rotation.y = ti * 0.58 + seeded(seed + ti * 13) * 0.4;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);

    // Optional thick sculpted snow cap clinging to top face of each whorl
    if (snowDusted && ti >= 1) {
      const capGeo = buildSculptedBoughTier(t.r * 0.84, t.h * 0.52, t.lobes, seed * 23 + ti * 19);
      const cap = new THREE.Mesh(capGeo, snow);
      cap.position.set(leanX * u * u, t.y + t.h * 0.21, leanZ * u * u);
      cap.rotation.y = m.rotation.y + 0.08;
      cap.castShadow = true;
      g.add(cap);
    }
  });

  g.scale.setScalar(scale);
  return g;
}

/**
 * Sculpted Volumetric Fractal Birch Tree:
 * Curved pale furrowed birch trunk bifurcating via TubeGeometry branches
 * into lush puffy multi-cluster low-poly canopies (zero flat planes!).
 */
export function buildFractalBirch(seed: number, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  const birchMat = getBirchMat();
  const leafMats = getLeafMats();

  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3((seeded(seed + 1) - 0.5) * 0.14, 0.42, (seeded(seed + 2) - 0.5) * 0.14),
    new THREE.Vector3((seeded(seed + 3) - 0.5) * 0.2, 0.88, (seeded(seed + 4) - 0.5) * 0.2),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 8, 0.068, 7, false), birchMat);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const forkOrigin = trunkCurve.getPoint(0.92);
  const limbs = 4;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + seeded(seed + i * 11) * 0.55;
    const reach = 0.28 + seeded(seed + i * 7) * 0.22;
    const topY = 1.18 + seeded(seed + i * 19) * 0.34;
    const mid = new THREE.Vector3(forkOrigin.x + Math.cos(a) * reach * 0.55, (forkOrigin.y + topY) * 0.52, forkOrigin.z + Math.sin(a) * reach * 0.55);
    const tip = new THREE.Vector3(forkOrigin.x + Math.cos(a) * reach, topY, forkOrigin.z + Math.sin(a) * reach);
    const curve = new THREE.CatmullRomCurve3([forkOrigin, mid, tip]);
    const limb = new THREE.Mesh(new THREE.TubeGeometry(curve, 6, 0.032, 6, false), birchMat);
    limb.castShadow = true;
    g.add(limb);

    // Sculpted puffy multi-lobe low-poly leaf canopy cluster at each fork tip!
    const cluster = new THREE.Group();
    cluster.position.copy(tip);
    for (let c = 0; c < 3; c++) {
      const r = 0.24 + seeded(seed + i * 31 + c * 7) * 0.14;
      const puffGeo = new THREE.IcosahedronGeometry(r, 1);
      const pos = puffGeo.attributes.position!;
      for (let v = 0; v < pos.count; v++) {
        const k = 0.86 + seeded(seed + v * 5 + c) * 0.26;
        pos.setXYZ(v, pos.getX(v) * k, pos.getY(v) * k * 0.82, pos.getZ(v) * k);
      }
      puffGeo.computeVertexNormals();
      const puff = new THREE.Mesh(puffGeo, leafMats[(i + c) % leafMats.length]!);
      puff.position.set(
        (seeded(seed + i * 9 + c * 3) - 0.5) * 0.28,
        (seeded(seed + i * 13 + c * 5) - 0.2) * 0.22,
        (seeded(seed + i * 17 + c * 7) - 0.5) * 0.28,
      );
      puff.castShadow = true;
      puff.receiveShadow = true;
      cluster.add(puff);
    }
    g.add(cluster);
  }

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

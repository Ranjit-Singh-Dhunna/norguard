import * as THREE from 'three';
import {
  getAlphaMaskedGrassTuftTexture,
  getAlphaMaskedLeafCardTexture,
  getAlphaMaskedSpruceBoughTexture,
  getProceduralBarkMaps,
} from './proceduralMaterials';

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

let sharedBarkMat: THREE.MeshStandardMaterial | null = null;
let sharedBirchMat: THREE.MeshStandardMaterial | null = null;
let sharedBoughMat: THREE.MeshStandardMaterial | null = null;
let sharedBoughLightMat: THREE.MeshStandardMaterial | null = null;
let sharedBoughSnowMat: THREE.MeshStandardMaterial | null = null;
let sharedLeafMat: THREE.MeshStandardMaterial | null = null;
let sharedGrassMat: THREE.MeshStandardMaterial | null = null;
let sharedBoughGeo: THREE.PlaneGeometry | null = null;
let sharedGrassGeo: THREE.PlaneGeometry | null = null;

function getBarkMat() {
  if (!sharedBarkMat) {
    const maps = getProceduralBarkMaps();
    sharedBarkMat = new THREE.MeshStandardMaterial({
      map: maps.map,
      bumpMap: maps.bumpMap,
      bumpScale: 0.035,
      roughness: 0.92,
      metalness: 0.02,
    });
  }
  return sharedBarkMat;
}

function getBirchMat() {
  if (!sharedBirchMat) {
    const maps = getProceduralBarkMaps();
    sharedBirchMat = new THREE.MeshStandardMaterial({
      color: 0xe6e0d4,
      bumpMap: maps.bumpMap,
      bumpScale: 0.025,
      roughness: 0.88,
    });
  }
  return sharedBirchMat;
}

function getBoughMats() {
  if (!sharedBoughMat) {
    const tex = getAlphaMaskedSpruceBoughTexture();
    sharedBoughMat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
      color: 0xd9e8d2,
    });
    sharedBoughLightMat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
      color: 0xeef5d8,
    });
    sharedBoughSnowMat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.78,
      metalness: 0.0,
      color: 0xe6f2f7,
    });
  }
  return { dark: sharedBoughMat, light: sharedBoughLightMat!, snow: sharedBoughSnowMat! };
}

function getCurvedBoughGeo() {
  if (!sharedBoughGeo) {
    // Gently arched frond card so spruce branches droop gracefully under Nordic gravity
    const geo = new THREE.PlaneGeometry(0.66, 0.76, 2, 3);
    geo.translate(0, 0.38, 0);
    const pos = geo.attributes.position!;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 0.76;
      const x = pos.getX(i);
      pos.setZ(i, -y * y * 0.14 - Math.abs(x) * 0.08);
    }
    geo.computeVertexNormals();
    sharedBoughGeo = geo;
  }
  return sharedBoughGeo;
}

/**
 * Recursive Fractal Nordic Spruce Tree:
 * - Curved tapering bark-mapped trunk
 * - Multi-tier radial fractal branch whorls (parent branch + angled child twig forks!)
 * - Crisp alpha-masked spruce needle fronds casting lacy dappled shadows!
 */
export function buildFractalPine(seed: number, scale = 1.0, snowDusted = false): THREE.Group {
  const g = new THREE.Group();
  const barkMat = getBarkMat();
  const { dark, light, snow } = getBoughMats();
  const boughGeo = getCurvedBoughGeo();

  const trunkH = 1.65 + seeded(seed * 3.1) * 0.45;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.095, trunkH, 7, 3),
    barkMat,
  );
  // Subtle organic curve in upper trunk
  const tPos = trunk.geometry.attributes.position!;
  const leanX = (seeded(seed * 5.7) - 0.5) * 0.09;
  const leanZ = (seeded(seed * 8.3) - 0.5) * 0.09;
  for (let i = 0; i < tPos.count; i++) {
    const u = (tPos.getY(i) + trunkH / 2) / trunkH;
    tPos.setX(i, tPos.getX(i) + leanX * u * u);
    tPos.setZ(i, tPos.getZ(i) + leanZ * u * u);
  }
  trunk.geometry.computeVertexNormals();
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // Recursive fractal branch whorls from lower canopy to apex
  const tiers = 4;
  for (let tier = 0; tier < tiers; tier++) {
    const u = 0.24 + (tier / (tiers - 1)) * 0.68; // vertical fraction along trunk
    const y = trunkH * u;
    const bx = leanX * u * u;
    const bz = leanZ * u * u;
    const branches = tier === tiers - 1 ? 4 : 5 + (tier % 2);
    const tierScale = (1.12 - tier * 0.22) * (0.9 + seeded(seed + tier * 11) * 0.22);

    for (let b = 0; b < branches; b++) {
      const ang = (b / branches) * Math.PI * 2 + tier * 0.65 + (seeded(seed + tier * 17 + b * 7) - 0.5) * 0.32;
      const limbLen = 0.36 * tierScale;

      // Primary wooden limb
      const pivot = new THREE.Group();
      pivot.position.set(bx, y, bz);
      pivot.rotation.y = ang;
      pivot.rotation.z = -(0.88 + tier * 0.08 + seeded(seed + b * 19 + tier) * 0.14);

      if (tier < 2) {
        const limb = new THREE.Mesh(
          new THREE.CylinderGeometry(0.012, 0.024, limbLen, 5),
          barkMat,
        );
        limb.position.y = limbLen * 0.5;
        pivot.add(limb);
      }

      // Alpha-masked conifer bough frond sitting on the fractal branch
      const mat = snowDusted && tier >= 2 ? snow : tier >= 2 || b % 2 === 0 ? light : dark;
      const card = new THREE.Mesh(boughGeo, mat);
      card.scale.set(tierScale * 1.15, tierScale * 1.05, tierScale);
      card.rotation.x = Math.PI * 0.06;
      card.castShadow = true;
      card.receiveShadow = true;
      pivot.add(card);

      // Crossed vertical-ish sub-frond for volumetric 3D depth from EVERY camera angle!
      const crossCard = new THREE.Mesh(boughGeo, mat);
      crossCard.scale.set(tierScale * 0.85, tierScale * 0.9, tierScale);
      crossCard.rotation.y = Math.PI * 0.5;
      crossCard.rotation.x = -0.22;
      crossCard.castShadow = true;
      pivot.add(crossCard);

      g.add(pivot);
    }
  }

  // Feathered top leader crown
  for (let k = 0; k < 2; k++) {
    const apex = new THREE.Mesh(boughGeo, snowDusted ? snow : light);
    apex.scale.set(0.42, 0.58, 0.42);
    apex.position.set(leanX, trunkH - 0.18, leanZ);
    apex.rotation.y = k * Math.PI * 0.5 + seed;
    apex.castShadow = true;
    g.add(apex);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Recursive L-system Birch Tree (depth 3 bifurcation) with alpha-masked leaf canopy cards!
 */
export function buildFractalBirch(seed: number, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  const birchMat = getBirchMat();
  if (!sharedLeafMat) {
    sharedLeafMat = new THREE.MeshStandardMaterial({
      map: getAlphaMaskedLeafCardTexture(),
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.82,
    });
  }
  const leafGeo = new THREE.PlaneGeometry(0.48, 0.48);

  const growBranch = (
    parent: THREE.Object3D,
    len: number,
    radBottom: number,
    depth: number,
    bSeed: number,
  ) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radBottom * 0.65, radBottom, len, depth === 0 ? 6 : 5),
      birchMat,
    );
    mesh.position.y = len / 2;
    mesh.castShadow = true;
    parent.add(mesh);

    const tip = new THREE.Group();
    tip.position.y = len;
    parent.add(tip);

    if (depth >= 2) {
      // Cluster of crossed alpha-masked leaf cards at recursive terminal twigs
      for (let c = 0; c < 3; c++) {
        const card = new THREE.Mesh(leafGeo, sharedLeafMat!);
        card.rotation.set(
          (seeded(bSeed + c * 7) - 0.5) * 0.9,
          c * (Math.PI / 3) + seeded(bSeed + c) * 0.5,
          (seeded(bSeed + c * 11) - 0.5) * 0.5,
        );
        const s = 0.72 + seeded(bSeed + c * 13) * 0.42;
        card.scale.setScalar(s);
        card.castShadow = true;
        card.receiveShadow = true;
        tip.add(card);
      }
      return;
    }

    const forks = depth === 0 ? 3 : 2;
    for (let f = 0; f < forks; f++) {
      const child = new THREE.Group();
      child.rotation.y = (f / forks) * Math.PI * 2 + seeded(bSeed + f * 17) * 1.1;
      child.rotation.z = 0.36 + seeded(bSeed + f * 29) * 0.28;
      tip.add(child);
      growBranch(child, len * (0.68 + seeded(bSeed + f * 5) * 0.14), radBottom * 0.66, depth + 1, bSeed * 13 + f + 7);
    }
  };

  growBranch(g, 0.58, 0.048, 0, seed * 19 + 3);
  g.scale.setScalar(scale);
  return g;
}

/** Crossed alpha-masked coastal grass blade & wildflower tuft card! */
export function buildAlphaGrassTuft(scale = 1.0): THREE.Group {
  if (!sharedGrassMat) {
    sharedGrassMat = new THREE.MeshStandardMaterial({
      map: getAlphaMaskedGrassTuftTexture(),
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.88,
    });
    sharedGrassGeo = new THREE.PlaneGeometry(0.26, 0.22);
    sharedGrassGeo.translate(0, 0.1, 0);
  }
  const g = new THREE.Group();
  const p1 = new THREE.Mesh(sharedGrassGeo!, sharedGrassMat);
  const p2 = new THREE.Mesh(sharedGrassGeo!, sharedGrassMat);
  p2.rotation.y = Math.PI * 0.5;
  p1.receiveShadow = true;
  p2.receiveShadow = true;
  g.add(p1, p2);
  g.scale.setScalar(scale);
  return g;
}

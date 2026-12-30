import * as THREE from 'three';

/**
 * Procedural micro-grain bump textures (cached once) so wood, stone, cliffs & walls
 * look richly sculpted up close instead of smooth plastic!
 */
let microStoneBump: THREE.CanvasTexture | null = null;
let microWoodBump: THREE.CanvasTexture | null = null;

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function getMicroStoneBump(): THREE.CanvasTexture {
  if (microStoneBump) return microStoneBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 650; i++) {
    const x = seeded(i * 3.1) * 128;
    const y = seeded(i * 7.3) * 128;
    const r = 1 + seeded(i * 2.7) * 3.5;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(210,210,210,0.38)' : 'rgba(40,40,40,0.38)';
    ctx.fillRect(x, y, r * 1.3, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  microStoneBump = tex;
  return tex;
}

export function getMicroWoodBump(): THREE.CanvasTexture {
  if (microWoodBump) return microWoodBump;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 64; i++) {
    const y = (i / 64) * 128;
    const lum = 92 + Math.floor(seeded(i * 5.9) * 72);
    ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
    ctx.fillRect(0, y, 128, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  microWoodBump = tex;
  return tex;
}

export interface AnimatedDetail {
  obj: THREE.Object3D;
  kind: 'bannerWave' | 'spinGlow' | 'hoverHalo' | 'emberPulse';
  baseY: number;
  phase: number;
}

/**
 * Enhances a freshly loaded `.glb` prototype in-place once (cached in glbCache!)
 * with refined PBR materials, micro-bump grain, richer Dorfromantik palettes,
 * and smoothed shading where appropriate.
 */
export function enhanceGlbPrototype(modelId: string, root: THREE.Group): void {
  const stoneBump = getMicroStoneBump();
  const woodBump = getMicroWoodBump();
  const isOrganic =
    modelId === 'viking_warrior' ||
    modelId.startsWith('creature_') ||
    modelId === 'resource_food';
  const isWall = modelId.startsWith('border_wall');
  const isRune =
    modelId === 'runestone' ||
    modelId === 'menhir' ||
    modelId === 'altar_of_kings' ||
    modelId === 'resource_lore';

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Smooth vertex normals on organic figurines & beasts for silky low-poly highlight gradients!
    if (isOrganic && mesh.geometry) {
      mesh.geometry.computeVertexNormals();
    }

    const oldMat = mesh.material as THREE.MeshStandardMaterial;
    if (!oldMat || !oldMat.color) return;
    const mat = oldMat.clone();
    const col = mat.color;
    const hsl = { h: 0, s: 0, l: 0 };
    col.getHSL(hsl);

    // Preserve crisp packed PBR textures on newly upgraded Blender GLBs!
    if (mat.map) {
      if (isRune) {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
        mat.roughness = Math.max(mat.roughness, 0.80);
      }
      mat.needsUpdate = true;
      mesh.material = mat;
      return;
    }

    // 1. Border Walls: transform bright plastic yellow-tan into rich weathered Nordic oak & mossy fieldstone!
    if (isWall) {
      if (hsl.h > 0.06 && hsl.h < 0.16 && hsl.l > 0.35) {
        // Warm aged weathered timber instead of saturated bright tan
        col.multiplyScalar(0.76);
        mat.bumpMap = woodBump;
        mat.bumpScale = 0.032;
        mat.roughness = 0.86;
        mat.metalness = 0.02;
      } else {
        col.multiplyScalar(0.88);
        mat.bumpMap = stoneBump;
        mat.bumpScale = 0.038;
        mat.roughness = 0.9;
        mat.metalness = 0.04;
      }
      mat.flatShading = true;
    }
    // 2. Metallic sheen on blades, armor, silver/iron trims & gold ornaments!
    else if (
      (hsl.s < 0.18 && hsl.l > 0.56) ||
      (hsl.h > 0.09 && hsl.h < 0.15 && hsl.s > 0.5 && hsl.l > 0.42)
    ) {
      mat.metalness = 0.72;
      mat.roughness = 0.28;
      mat.envMapIntensity = 1.1;
    }
    // 3. Natural carved runes on stone models (ZERO glow/particle/emissive effect per user request!)
    else if (isRune && hsl.h > 0.44 && hsl.h < 0.68) {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0.0;
      mat.roughness = 0.86;
      mat.metalness = 0.04;
    }
    // 4. Lush painterly pine & meadow foliage
    else if (hsl.h > 0.2 && hsl.h < 0.42 && hsl.s > 0.22) {
      col.setHSL(hsl.h, Math.min(1, hsl.s * 1.12), hsl.l * 0.92);
      mat.roughness = 0.88;
      mat.metalness = 0.0;
    }
    // 5. Warm timber & leather craft
    else if (hsl.h > 0.03 && hsl.h < 0.12 && hsl.l < 0.55) {
      mat.bumpMap = woodBump;
      mat.bumpScale = 0.02;
      mat.roughness = 0.8;
      mat.metalness = 0.02;
    }
    // 6. Carved stone & masonry
    else {
      mat.bumpMap = stoneBump;
      mat.bumpScale = 0.018;
      mat.roughness = 0.84;
      mat.metalness = 0.04;
    }

    // Strip ANY pre-baked emissive glow on stone models (`runestone`, `resource_lore`, etc.)
    if (isRune) {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0.0;
    }
    mat.needsUpdate = true;
    mesh.material = mat;
  });
}

/**
 * Adds a charming waving clan pennant flag on top of fortified/civic buildings!
 */
export function attachBuildingBanner(
  parent: THREE.Object3D,
  clanHex: string,
  heightY: number,
  offsetX = 0.14,
  offsetZ = 0.08,
): THREE.Mesh {
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.016, 0.42, 6),
    new THREE.MeshStandardMaterial({ color: 0x3f2b1b, roughness: 0.8 }),
  );
  pole.position.set(offsetX, heightY + 0.18, offsetZ);
  pole.castShadow = true;
  parent.add(pole);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xe6b850, metalness: 0.8, roughness: 0.25 }),
  );
  finial.position.set(offsetX, heightY + 0.4, offsetZ);
  parent.add(finial);

  const flagGeo = new THREE.PlaneGeometry(0.24, 0.12, 5, 2);
  flagGeo.translate(0.12, 0, 0);
  const flag = new THREE.Mesh(
    flagGeo,
    new THREE.MeshStandardMaterial({
      color: clanHex,
      roughness: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  flag.position.set(offsetX, heightY + 0.31, offsetZ);
  flag.castShadow = true;
  parent.add(flag);
  return flag;
}

/**
 * Adds a soft levitating runic halo ring for mystical buildings & Stone resource nodes!
 */
export function attachRunicAuraRing(
  parent: THREE.Object3D,
  colorHex: number,
  radius: number,
  y: number,
): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.018, 6, 28),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  parent.add(ring);
  return ring;
}

let sharedContactShadowGeo: THREE.CircleGeometry | null = null;
let sharedContactShadowMat: THREE.MeshBasicMaterial | null = null;

/**
 * Soft circular ground contact-shadow disc beneath miniatures so they sit solidly on grass!
 * Reuses a single shared geometry & material across all miniatures (zero GPU churn).
 */
export function createContactShadow(radius: number): THREE.Mesh {
  if (!sharedContactShadowGeo) {
    sharedContactShadowGeo = new THREE.CircleGeometry(1, 14);
    sharedContactShadowMat = new THREE.MeshBasicMaterial({
      color: 0x0b1710,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
  }
  const disc = new THREE.Mesh(sharedContactShadowGeo, sharedContactShadowMat!);
  disc.scale.setScalar(radius);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.008;
  return disc;
}

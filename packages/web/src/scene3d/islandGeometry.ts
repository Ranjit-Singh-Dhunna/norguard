import * as THREE from 'three';
import { buildAlphaGrassTuft } from './fractalTrees';

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Drastically detailed sculpted Nordic sea-cliff (ZERO cracks or gaps between adjacent tiles!):
 * - High-res 20x12x20 mesh with crisp multi-tier horizontal sedimentary rock strata ledges,
 *   vertical basalt column ribs/buttresses, organic sea-carved undercut base, and outward batter.
 * - Interior neighbor edges stay 100% flush with zero displacement so tiles fuse into one island!
 */
export function buildSculptedCliffGeometry(
  size: number,
  height: number,
  seedOffset: number,
  exposed: { n: boolean; e: boolean; s: boolean; w: boolean },
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(size, height, size, 10, 6, 10);
  const pos = geo.attributes.position!;
  const half = size / 2;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const yNorm = Math.max(0, Math.min(1, (y + height / 2) / height)); // 0 = seabed, 1 = grass rim
    const down = 1 - yNorm;

    // 1. Outward coastal batter curving gracefully into the fjord seabed
    const batter = Math.pow(down, 1.15) * 0.42;

    // 2. Stepped horizontal rock strata shelves (distinct carved Nordic cliff tiers!)
    const strataA = Math.sin(yNorm * Math.PI * 5.0 + seedOffset * 0.27) * 0.045;
    const strataB = Math.sin(yNorm * Math.PI * 10.0 + seedOffset * 0.61) * 0.018;
    const strata = (strataA + strataB) * Math.min(1, down * 1.4);

    // 3. Subtle vertical basalt column ribbing along exposed rock walls
    const ribN = Math.cos((x / half) * Math.PI * 3.5 + seedOffset * 0.43) * 0.042 * down;
    const ribZ = Math.cos((z / half) * Math.PI * 3.5 + seedOffset * 0.71) * 0.042 * down;

    // 4. Organic sea-weathered crag facets
    const crag = (seeded(seedOffset + i * 7.31) - 0.5) * 0.042 * down;

    // 5. Lower wave-shelf ledge bulging slightly right below the waterline
    const shelf = Math.exp(-Math.pow((yNorm - 0.22) / 0.14, 2)) * 0.11;

    // Flush-clamped directional weights: ZERO displacement along interior neighbor seams!
    const wN = exposed.n ? Math.max(0, Math.min(1, (-z / half - 0.04) / 0.96)) : 0;
    const wS = exposed.s ? Math.max(0, Math.min(1, (z / half - 0.04) / 0.96)) : 0;
    const wW = exposed.w ? Math.max(0, Math.min(1, (-x / half - 0.04) / 0.96)) : 0;
    const wE = exposed.e ? Math.max(0, Math.min(1, (x / half - 0.04) / 0.96)) : 0;

    if (wN > 0) z -= wN * (batter + strata + ribN + crag + shelf);
    if (wS > 0) z += wS * (batter + strata + ribN + crag + shelf);
    if (wW > 0) x -= wW * (batter + strata + ribZ + crag + shelf);
    if (wE > 0) x += wE * (batter + strata + ribZ + crag + shelf);

    // Gentle organic rounding ONLY on exposed outer ocean corners
    const cornerMask = Math.max(wN * wE, wN * wW, wS * wE, wS * wW);
    if (cornerMask > 0.22) {
      const pull = cornerMask * 0.085;
      x *= 1 - pull * 0.38;
      z *= 1 - pull * 0.38;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Drastically detailed Bad North / Dorfromantik coastal rim architecture:
 * - Submerged shallow tidal rock shelves just under waterline
 * - Multi-tier carved cliff buttress ribs & flat basalt ledges hugging the rock wall
 * - Clustered angular sea-boulders, shoreline flagstones & scree pebbles
 * - Overhanging moss/turf drapes, heather cushions, weathered driftwood & coastal shrubs
 * - Dramatic corner cliff buttress stacks & occasional offshore fjord sea-stacks
 */
const coastalMatsCache = new Map<
  boolean,
  {
    rockDeep: THREE.MeshStandardMaterial;
    rockDark: THREE.MeshStandardMaterial;
    rockMid: THREE.MeshStandardMaterial;
    rockLit: THREE.MeshStandardMaterial;
    mossMat: THREE.MeshStandardMaterial;
    turfMat: THREE.MeshStandardMaterial;
    shrubMat: THREE.MeshStandardMaterial;
    woodMat: THREE.MeshStandardMaterial;
    flowerMat: THREE.MeshStandardMaterial;
  }
>();

function getCoastalMats(isSnow: boolean) {
  let cached = coastalMatsCache.get(isSnow);
  if (!cached) {
    cached = {
      rockDeep: new THREE.MeshStandardMaterial({
        color: isSnow ? 0x4f606e : 0x3b4449,
        roughness: 0.94,
        flatShading: true,
      }),
      rockDark: new THREE.MeshStandardMaterial({
        color: isSnow ? 0x647582 : 0x4e585d,
        roughness: 0.92,
        flatShading: true,
      }),
      rockMid: new THREE.MeshStandardMaterial({
        color: isSnow ? 0x82929d : 0x6a7478,
        roughness: 0.89,
        flatShading: true,
      }),
      rockLit: new THREE.MeshStandardMaterial({
        color: isSnow ? 0xa6b5be : 0x869094,
        roughness: 0.86,
        flatShading: true,
      }),
      mossMat: new THREE.MeshStandardMaterial({
        color: isSnow ? 0xcadce4 : 0x4d7832,
        roughness: 0.88,
        flatShading: true,
      }),
      turfMat: new THREE.MeshStandardMaterial({
        color: isSnow ? 0xe0ecf2 : 0x66883c,
        roughness: 0.86,
        flatShading: true,
      }),
      shrubMat: new THREE.MeshStandardMaterial({
        color: isSnow ? 0xbdd2dc : 0x3f6b2c,
        roughness: 0.9,
        flatShading: true,
      }),
      woodMat: new THREE.MeshStandardMaterial({
        color: 0x7c5a3c,
        roughness: 0.88,
        flatShading: true,
      }),
      flowerMat: new THREE.MeshStandardMaterial({
        color: isSnow ? 0xedf6fa : 0xf4ecd0,
        roughness: 0.82,
        flatShading: true,
      }),
    };
    coastalMatsCache.set(isSnow, cached);
  }
  return cached;
}

export function buildCoastalEdgeTrim(
  cellLocalX: number,
  cellLocalZ: number,
  cellSize: number,
  topY: number,
  waterY: number,
  seedOffset: number,
  exposed: { n: boolean; e: boolean; s: boolean; w: boolean },
  isSnow: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const half = cellSize / 2;

  const { rockDeep, rockDark, rockMid, rockLit, mossMat, turfMat, shrubMat, woodMat, flowerMat } =
    getCoastalMats(isSnow);

  const sides: Array<{ key: 'n' | 'e' | 's' | 'w'; dx: number; dz: number; tx: number; tz: number }> = [
    { key: 'n', dx: 0, dz: -half, tx: 1, tz: 0 },
    { key: 's', dx: 0, dz: half, tx: 1, tz: 0 },
    { key: 'w', dx: -half, dz: 0, tx: 0, tz: 1 },
    { key: 'e', dx: half, dz: 0, tx: 0, tz: 1 },
  ];

  sides.forEach((s, si) => {
    if (!exposed[s.key]) return;
    const isEW = s.key === 'e' || s.key === 'w';
    const baseAngle = isEW ? Math.PI / 2 : 0;

    // 1. Submerged shallow tidal rock shelf hugging the cliff beneath the waves
    for (let ts = 0; ts < 3; ts++) {
      const along = ((ts - 1) * 0.30 + (seeded(seedOffset + si * 13 + ts * 7) - 0.5) * 0.10) * cellSize;
      const shelf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + seeded(seedOffset + ts * 11 + si) * 0.08, 0), rockDeep);
      shelf.scale.set(1.65, 0.28, 1.15);
      shelf.position.set(
        cellLocalX + s.dx * 1.18 + s.tx * along,
        waterY - 0.03,
        cellLocalZ + s.dz * 1.18 + s.tz * along,
      );
      shelf.rotation.y = seeded(seedOffset + ts * 19 + si) * Math.PI;
      shelf.receiveShadow = true;
      g.add(shelf);
    }

    // 2. Vertical carved basalt cliff ribs / rocky buttresses rising up the cliff face!
    for (let rb = 0; rb < 3; rb++) {
      const along = ((rb - 1) * 0.29 + (seeded(seedOffset + 40 + si * 17 + rb * 9) - 0.5) * 0.08) * cellSize;
      const ribH = (topY - waterY) * (0.68 + seeded(seedOffset + rb * 23 + si) * 0.24);
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(0.14 + seeded(seedOffset + rb * 7 + si) * 0.06, ribH, 0.16),
        rb % 2 === 0 ? rockDark : rockMid,
      );
      rib.position.set(
        cellLocalX + s.dx * 1.07 + s.tx * along,
        waterY + ribH * 0.44,
        cellLocalZ + s.dz * 1.07 + s.tz * along,
      );
      rib.rotation.y = baseAngle + (seeded(seedOffset + rb * 31 + si) - 0.5) * 0.24;
      rib.rotation.x = s.key === 'n' ? -0.14 : s.key === 's' ? 0.14 : 0;
      rib.rotation.z = s.key === 'w' ? 0.14 : s.key === 'e' ? -0.14 : 0;
      rib.castShadow = true;
      rib.receiveShadow = true;
      g.add(rib);
    }

    // 3. Flat overhanging mid-cliff slate strata ledges
    for (let lg = 0; lg < 2; lg++) {
      const along = (seeded(seedOffset + 77 + si * 29 + lg * 13) - 0.5) * (cellSize * 0.66);
      const ledgeY = waterY + (topY - waterY) * (0.34 + lg * 0.26);
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.28 + seeded(seedOffset + lg + si) * 0.14, 0.055, 0.18), rockLit);
      ledge.position.set(
        cellLocalX + s.dx * 1.09 + s.tx * along,
        ledgeY,
        cellLocalZ + s.dz * 1.09 + s.tz * along,
      );
      ledge.rotation.y = baseAngle + (seeded(seedOffset + 88 + lg + si) - 0.5) * 0.16;
      ledge.castShadow = true;
      ledge.receiveShadow = true;
      g.add(ledge);

      // Tiny moss cap resting right on top of each cliff ledge!
      const cap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.052, 0), lg === 0 ? mossMat : turfMat);
      cap.scale.set(1.6, 0.38, 1.0);
      cap.position.set(ledge.position.x, ledgeY + 0.032, ledge.position.z);
      cap.rotation.y = ledge.rotation.y;
      g.add(cap);
    }

    // 4. Clustered shoreline angular boulders & scree flagstones along waterline
    for (let k = 0; k < 7; k++) {
      const along = (seeded(seedOffset + si * 19 + k * 7) - 0.5) * (cellSize * 0.90);
      const out = 1.09 + seeded(seedOffset + si * 41 + k * 5) * 0.22;
      const r = 0.042 + seeded(seedOffset + si * 31 + k * 11) * 0.095;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 0),
        k % 3 === 0 ? rockDark : k % 3 === 1 ? rockMid : rockLit,
      );
      rock.scale.set(1.25 + seeded(k * 5 + si) * 0.3, 0.52 + seeded(k + si) * 0.36, 1.05);
      rock.position.set(
        cellLocalX + s.dx * out + s.tx * along,
        waterY + 0.02 + seeded(seedOffset + k * 9 + si) * 0.06,
        cellLocalZ + s.dz * out + s.tz * along,
      );
      rock.rotation.set(seeded(k * 3 + si) * 0.45, seeded(seedOffset + k * 43 + si) * Math.PI, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      g.add(rock);
    }

    // 5. Overhanging turf/moss lip cushions softening the straight upper grass rim!
    for (let m = 0; m < 4; m++) {
      const along = (seeded(seedOffset + 120 + si * 23 + m * 13) - 0.5) * (cellSize * 0.84);
      const r = 0.052 + seeded(seedOffset + 120 + si * 17 + m * 5) * 0.048;
      const tuft = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 0),
        m % 3 === 0 ? shrubMat : m % 3 === 1 ? mossMat : turfMat,
      );
      tuft.scale.set(1.55, 0.48 + seeded(m + si) * 0.22, 1.10);
      tuft.position.set(
        cellLocalX + s.dx * 1.01 + s.tx * along,
        topY - 0.022,
        cellLocalZ + s.dz * 1.01 + s.tz * along,
      );
      tuft.castShadow = true;
      tuft.receiveShadow = true;
      g.add(tuft);

      // Tiny coastal white wildflowers hugging mossy turf edges
      if (!isSnow && m === 1) {
        for (let fl = 0; fl < 2; fl++) {
          const flo = new THREE.Mesh(new THREE.DodecahedronGeometry(0.018, 0), flowerMat);
          flo.scale.set(1, 0.6, 1);
          flo.position.set(
            tuft.position.x + (fl === 0 ? -0.04 : 0.05),
            topY + 0.012,
            tuft.position.z + (fl === 0 ? 0.03 : -0.02),
          );
          g.add(flo);
        }
      }
    }

    // 6. Occasional weathered driftwood log or mossy timber piling resting along the rocky shoreline!
    if (seeded(seedOffset + 410 + si * 13) > 0.48) {
      const along = (seeded(seedOffset + 420 + si * 19) - 0.5) * (cellSize * 0.52);
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.26, 6), woodMat);
      log.position.set(
        cellLocalX + s.dx * 1.24 + s.tx * along,
        waterY + 0.025,
        cellLocalZ + s.dz * 1.24 + s.tz * along,
      );
      log.rotation.z = Math.PI / 2;
      log.rotation.y = baseAngle + (seeded(seedOffset + 430 + si) - 0.5) * 0.45;
      log.castShadow = true;
      g.add(log);
    }

    // 7. Coastal swaying grass blade tufts along exposed grassy rims
    if (!isSnow) {
      for (let gt = 0; gt < 3; gt++) {
        const along = (seeded(seedOffset + 220 + si * 29 + gt * 17) - 0.5) * (cellSize * 0.80);
        const grass = buildAlphaGrassTuft(0.55 + seeded(seedOffset + gt * 13 + si) * 0.35);
        grass.position.set(
          cellLocalX + s.dx * 0.95 + s.tx * along,
          topY - 0.005,
          cellLocalZ + s.dz * 0.95 + s.tz * along,
        );
        grass.rotation.y = seeded(seedOffset + 310 + gt * 7 + si) * Math.PI;
        g.add(grass);
      }
    }
  });

  // 8. Dramatic stacked corner cliff buttresses & occasional offshore fjord sea-stacks!
  const cornerDefs: Array<{ cond: boolean; cx: number; cz: number; seed: number }> = [
    { cond: exposed.n && exposed.e, cx: half, cz: -half, seed: 11 },
    { cond: exposed.n && exposed.w, cx: -half, cz: -half, seed: 23 },
    { cond: exposed.s && exposed.e, cx: half, cz: half, seed: 37 },
    { cond: exposed.s && exposed.w, cx: -half, cz: half, seed: 53 },
  ];
  for (const c of cornerDefs) {
    if (!c.cond) continue;
    // Lower massive corner boulder
    const cornerBase = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), rockDark);
    cornerBase.scale.set(1.22, 0.88, 1.22);
    cornerBase.position.set(cellLocalX + c.cx * 1.04, waterY + 0.08, cellLocalZ + c.cz * 1.04);
    cornerBase.rotation.y = seeded(seedOffset + c.seed) * Math.PI;
    cornerBase.castShadow = true;
    cornerBase.receiveShadow = true;
    g.add(cornerBase);

    // Upper stepped rocky shoulder hugging the corner seam
    const cornerMid = new THREE.Mesh(new THREE.DodecahedronGeometry(0.145, 0), rockMid);
    cornerMid.scale.set(1.12, 1.15, 1.12);
    cornerMid.position.set(cellLocalX + c.cx * 1.01, waterY + 0.24, cellLocalZ + c.cz * 1.01);
    cornerMid.rotation.y = seeded(seedOffset + c.seed * 3) * Math.PI;
    cornerMid.castShadow = true;
    cornerMid.receiveShadow = true;
    g.add(cornerMid);

    // Small mossy turf cap on corner shoulder
    const cCap = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 0), turfMat);
    cCap.scale.set(1.25, 0.45, 1.25);
    cCap.position.set(cellLocalX + c.cx * 0.99, topY - 0.015, cellLocalZ + c.cz * 0.99);
    g.add(cCap);

    // Occasional jagged offshore fjord sea-stack rising cleanly beside outer ocean corners!
    if (seeded(seedOffset + c.seed * 5) > 0.56) {
      const stackH = 0.26 + seeded(seedOffset + c.seed * 7) * 0.22;
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.11, stackH, 6), rockDark);
      stack.position.set(cellLocalX + c.cx * 1.42, waterY + stackH * 0.36, cellLocalZ + c.cz * 1.42);
      stack.rotation.set(0.08, seeded(seedOffset + c.seed) * Math.PI, -0.06);
      stack.castShadow = true;
      stack.receiveShadow = true;
      g.add(stack);
      const stackBase = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), rockLit);
      stackBase.scale.set(1.3, 0.38, 1.2);
      stackBase.position.set(stack.position.x, waterY + 0.02, stack.position.z);
      g.add(stackBase);
    }
  }

  return g;
}

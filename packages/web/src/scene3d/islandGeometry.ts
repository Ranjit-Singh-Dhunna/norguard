import * as THREE from 'three';
import { buildAlphaGrassTuft } from './fractalTrees';

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Generates a high-detail subdivided, chamfered Bad North / Dorfromantik rocky cliff block
 * plunging below waterline with organic faceted variation ready for GPU Displacement Mapping!
 */
export function buildSculptedCliffGeometry(
  size: number,
  height: number,
  seedOffset: number,
  exposed: { n: boolean; e: boolean; s: boolean; w: boolean },
): THREE.BufferGeometry {
  // Higher subdivisions (12x6x12) so real GPU displacementMap creates crisp jagged coastal rock relief!
  const geo = new THREE.BoxGeometry(size, height, size, 12, 6, 12);
  const pos = geo.attributes.position!;
  const half = size / 2;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const onNorth = z < -half + 0.04;
    const onSouth = z > half - 0.04;
    const onWest = x < -half + 0.04;
    const onEast = x > half - 0.04;
    const isBottom = y < 0;
    const yNorm = Math.max(0, Math.min(1, (y + height / 2) / height));

    // Taper lower cliff slightly inward so islands feel carved & grounded in the fjord
    const taper = isBottom ? 0.92 + yNorm * 0.08 : 1.0;
    const ledgeWave = Math.sin(yNorm * Math.PI * 3.0 + seedOffset * 0.3) * 0.028;
    const noise = (seeded(seedOffset + i * 7.31) - 0.5) * 0.055;

    if ((onNorth && exposed.n) || (onSouth && exposed.s)) {
      z = z * taper + (onSouth ? 1 : -1) * (noise + ledgeWave) * (isBottom ? 1.4 : 0.72);
    }
    if ((onWest && exposed.w) || (onEast && exposed.e)) {
      x = x * taper + (onEast ? 1 : -1) * (noise + ledgeWave) * (isBottom ? 1.4 : 0.72);
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds charming coastal boulders, tiny sea-cliff pebbles, overhanging moss cushions,
 * and alpha-masked meadow grass tufts ONLY along exposed ocean-facing edges!
 */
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

  const boulderMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0x6f7e8a : 0x5c6466,
    roughness: 0.92,
    flatShading: true,
  });
  const shrubMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xc8dce3 : 0x4b7430,
    roughness: 0.88,
    flatShading: true,
  });
  const lipRockMat = new THREE.MeshStandardMaterial({
    color: isSnow ? 0xdbe9ef : 0x618038,
    roughness: 0.88,
    flatShading: true,
  });

  const sides: Array<{ key: 'n' | 'e' | 's' | 'w'; dx: number; dz: number; tx: number; tz: number }> = [
    { key: 'n', dx: 0, dz: -half, tx: 1, tz: 0 },
    { key: 's', dx: 0, dz: half, tx: 1, tz: 0 },
    { key: 'w', dx: -half, dz: 0, tx: 0, tz: 1 },
    { key: 'e', dx: half, dz: 0, tx: 0, tz: 1 },
  ];

  sides.forEach((s, si) => {
    if (!exposed[s.key]) return;
    // 2 coastal rock clusters sitting right where the cliff meets the foaming sea
    for (let k = 0; k < 2; k++) {
      const along = (seeded(seedOffset + si * 19 + k * 7) - 0.5) * (cellSize * 0.68);
      const r = 0.08 + seeded(seedOffset + si * 31 + k * 11) * 0.09;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), boulderMat);
      rock.scale.set(1.25, 0.72, 1.0);
      rock.position.set(
        cellLocalX + s.dx * 1.04 + s.tx * along,
        waterY + 0.025,
        cellLocalZ + s.dz * 1.04 + s.tz * along,
      );
      rock.rotation.y = seeded(seedOffset + k * 43 + si) * Math.PI;
      rock.castShadow = true;
      rock.receiveShadow = true;
      g.add(rock);
    }

    // 2 tiny overhanging turf clumps / mossy cushions along the top cliff rim
    for (let m = 0; m < 2; m++) {
      const along = (seeded(seedOffset + 100 + si * 23 + m * 13) - 0.5) * (cellSize * 0.72);
      const r = 0.055 + seeded(seedOffset + 100 + si * 17 + m * 5) * 0.045;
      const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), m === 0 ? shrubMat : lipRockMat);
      tuft.scale.set(1.4, 0.55, 1.0);
      tuft.position.set(
        cellLocalX + s.dx * 0.99 + s.tx * along,
        topY - 0.02,
        cellLocalZ + s.dz * 0.99 + s.tz * along,
      );
      g.add(tuft);
    }

    // Crisp alpha-masked coastal grass blade tufts swaying along grassy tile rims!
    if (!isSnow) {
      for (let gt = 0; gt < 2; gt++) {
        const along = (seeded(seedOffset + 220 + si * 29 + gt * 17) - 0.5) * (cellSize * 0.72);
        const grass = buildAlphaGrassTuft(0.55 + seeded(seedOffset + gt * 13 + si) * 0.35);
        grass.position.set(
          cellLocalX + s.dx * 0.93 + s.tx * along,
          topY - 0.005,
          cellLocalZ + s.dz * 0.93 + s.tz * along,
        );
        grass.rotation.y = seeded(seedOffset + 310 + gt * 7 + si) * Math.PI;
        g.add(grass);
      }
    }
  });

  return g;
}

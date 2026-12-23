import * as THREE from 'three';

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Generates a softly sculpted, chamfered Bad North / Dorfromantik rocky cliff block
 * plunging below waterline with subtle organic faceted cliff variation on exposed sides.
 */
export function buildSculptedCliffGeometry(
  size: number,
  height: number,
  seedOffset: number,
  exposed: { n: boolean; e: boolean; s: boolean; w: boolean },
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(size, height, size, 4, 2, 4);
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

    // Taper lower cliff slightly inward so islands feel carved & grounded in the fjord
    const taper = isBottom ? 0.94 : 1.0;
    const noise = (seeded(seedOffset + i * 7.31) - 0.5) * 0.06;

    if ((onNorth && exposed.n) || (onSouth && exposed.s)) {
      z = z * taper + (onSouth ? 1 : -1) * noise * (isBottom ? 1.5 : 0.7);
    }
    if ((onWest && exposed.w) || (onEast && exposed.e)) {
      x = x * taper + (onEast ? 1 : -1) * noise * (isBottom ? 1.5 : 0.7);
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Adds charming coastal boulders, tiny sea-cliff pebbles & overhanging grass lip shrubs
 * ONLY along exposed ocean-facing edges (so adjacent land tiles fuse seamlessly!).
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
  });

  return g;
}

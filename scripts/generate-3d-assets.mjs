import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// Minimal FileReader polyfill so Three.js GLTFExporter works cleanly in Node.js
class NodeFileReader {
  result = null;
  onloadend = null;
  onerror = null;
  async readAsArrayBuffer(blob) {
    try {
      this.result = await blob.arrayBuffer();
      this.onloadend?.();
    } catch (err) {
      this.onerror?.(err);
    }
  }
  async readAsDataURL(blob) {
    try {
      const buf = Buffer.from(await blob.arrayBuffer());
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${buf.toString('base64')}`;
      this.onloadend?.();
    } catch (err) {
      this.onerror?.(err);
    }
  }
}
globalThis.FileReader = NodeFileReader;

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'packages', 'web', 'public', 'models');

function mat(color, roughness = 0.72, metalness = 0.08, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

function addMesh(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function squareBase(group, size = 1.16, color = 0x5f7b40) {
  addMesh(group, new THREE.BoxGeometry(size, 0.14, size), mat(0x3a3228, 0.9), [0, 0.07, 0]);
  addMesh(group, new THREE.BoxGeometry(size * 0.94, 0.07, size * 0.94), mat(color, 0.86), [0, 0.165, 0]);
}

function octagonBase(group, radius = 0.78, color = 0x58723d) {
  addMesh(group, new THREE.CylinderGeometry(radius, radius * 1.06, 0.16, 8), mat(0x36312a, 0.9), [0, 0.08, 0]);
  addMesh(group, new THREE.CylinderGeometry(radius * 0.92, radius * 0.95, 0.07, 8), mat(color, 0.86), [0, 0.185, 0]);
}

function roundBase(group, radius = 0.5, color = 0x58723d) {
  addMesh(group, new THREE.CylinderGeometry(radius, radius * 1.08, 0.11, 20), mat(0x473322, 0.82), [0, 0.055, 0]);
  addMesh(group, new THREE.CylinderGeometry(radius * 0.88, radius * 0.92, 0.05, 20), mat(color, 0.86), [0, 0.125, 0]);
}

/** Cozy glowing Nordic window helper */
function addWindow(parent, pos, rotY = 0) {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);
  g.rotation.y = rotY;
  addMesh(g, new THREE.BoxGeometry(0.14, 0.15, 0.03), mat(0x3c2715, 0.85), [0, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(0.1, 0.11, 0.036), mat(0xffd27a, 0.25, 0, 0xf59e0b, 1.35), [0, 0, 0]);
  parent.add(g);
}

/** Pitched shingle timber roof with overhang + ridge beam */
function addGabledRoof(parent, width, depth, height, pos, roofColor = 0xb55331, beamColor = 0x4b2f19) {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);
  const rMat = mat(roofColor, 0.8);
  const bMat = mat(beamColor, 0.85);
  const slopeLen = Math.hypot(depth / 2, height) + 0.08;
  const angle = Math.atan2(height, depth / 2);
  addMesh(g, new THREE.BoxGeometry(width + 0.12, 0.075, slopeLen), rMat, [0, height / 2, -depth / 4 - 0.02], [-angle, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(width + 0.12, 0.075, slopeLen), rMat, [0, height / 2, depth / 4 + 0.02], [angle, 0, 0]);
  addMesh(g, new THREE.BoxGeometry(width + 0.2, 0.08, 0.08), bMat, [0, height + 0.02, 0]);
  // Gable infill triangles
  const triGeo = new THREE.ConeGeometry(depth / 2 + 0.02, height, 4);
  addMesh(g, triGeo, mat(0xd8ccb3, 0.9), [-width / 2 + 0.02, height / 2, 0], [0, Math.PI / 4, 0], [0.08, 1, 0.72]);
  addMesh(g, triGeo, mat(0xd8ccb3, 0.9), [width / 2 - 0.02, height / 2, 0], [0, Math.PI / 4, 0], [0.08, 1, 0.72]);
  parent.add(g);
}

const BUILDERS = {
  // === 9 Charming Hand-Crafted Diorama Buildings ===
  food_silo() {
    const g = new THREE.Group();
    squareBase(g, 1.18, 0x6f8c46);
    const plaster = mat(0xe6d9be, 0.88);
    const wood = mat(0x7c502b, 0.82);
    const apple = mat(0xd93829, 0.42);
    const barrel = mat(0x634022, 0.84);
    const hoop = mat(0x475569, 0.4, 0.8);
    // Stone foundation + timber granary
    addMesh(g, new THREE.BoxGeometry(0.76, 0.12, 0.66), mat(0x7c827b, 0.9), [0, 0.25, -0.04]);
    addMesh(g, new THREE.BoxGeometry(0.7, 0.4, 0.6), plaster, [0, 0.48, -0.04]);
    // Corner timber framing
    for (const [cx, cz] of [[-0.35, -0.34], [0.35, -0.34], [-0.35, 0.26], [0.35, 0.26]]) {
      addMesh(g, new THREE.BoxGeometry(0.06, 0.44, 0.06), wood, [cx, 0.48, cz]);
    }
    addGabledRoof(g, 0.74, 0.66, 0.36, [0, 0.66, -0.04], 0xd9a841);
    // Door + cozy glowing window
    addMesh(g, new THREE.BoxGeometry(0.18, 0.28, 0.04), mat(0x472c16), [0, 0.4, 0.27]);
    addWindow(g, [0.36, 0.5, -0.04], Math.PI / 2);
    addWindow(g, [-0.36, 0.5, -0.04], -Math.PI / 2);
    // Chimney + tiny puff
    addMesh(g, new THREE.BoxGeometry(0.12, 0.26, 0.12), mat(0x706c66), [0.22, 0.94, -0.14]);
    addMesh(g, new THREE.SphereGeometry(0.07, 8, 8), mat(0xf8fafc, 0.95), [0.22, 1.16, -0.14]);
    // Wooden barrel + overflowing apple crate
    addMesh(g, new THREE.CylinderGeometry(0.095, 0.09, 0.2, 12), barrel, [0.36, 0.3, 0.36]);
    addMesh(g, new THREE.TorusGeometry(0.094, 0.012, 6, 12), hoop, [0.36, 0.34, 0.36], [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.BoxGeometry(0.22, 0.11, 0.18), wood, [-0.32, 0.25, 0.38]);
    for (const [ax, ay, az] of [[-0.36, 0.33, 0.37], [-0.28, 0.33, 0.38], [-0.32, 0.37, 0.4]]) {
      addMesh(g, new THREE.SphereGeometry(0.052, 8, 8), apple, [ax, ay, az]);
    }
    return g;
  },

  woodcutters_hut() {
    const g = new THREE.Group();
    squareBase(g, 1.18, 0x5d7a3c);
    const log = mat(0x734927, 0.86);
    const iron = mat(0x94a3b8, 0.28, 0.85);
    addMesh(g, new THREE.BoxGeometry(0.68, 0.38, 0.56), log, [-0.1, 0.38, -0.06]);
    addGabledRoof(g, 0.72, 0.62, 0.32, [-0.1, 0.55, -0.06], 0x4b633c);
    addMesh(g, new THREE.BoxGeometry(0.16, 0.26, 0.04), mat(0x3a2310), [-0.1, 0.32, 0.23]);
    addWindow(g, [-0.1, 0.44, -0.35], Math.PI);
    addWindow(g, [-0.45, 0.42, -0.06], -Math.PI / 2);
    // Stone chimney + warm smoke puff
    addMesh(g, new THREE.BoxGeometry(0.13, 0.3, 0.13), mat(0x6c7270), [0.1, 0.82, -0.18]);
    addMesh(g, new THREE.SphereGeometry(0.065, 8, 8), mat(0xf1f5f9, 0.95), [0.1, 1.05, -0.18]);
    // Neat pyramid of chopped firewood
    for (let i = 0; i < 3; i++) {
      addMesh(g, new THREE.CylinderGeometry(0.058, 0.058, 0.36, 8), mat(0x8a5b32), [0.35, 0.25, 0.04 + i * 0.13], [0, 0, Math.PI / 2]);
    }
    for (let i = 0; i < 2; i++) {
      addMesh(g, new THREE.CylinderGeometry(0.055, 0.055, 0.36, 8), mat(0x9b6b3e), [0.35, 0.35, 0.11 + i * 0.13], [0, 0, Math.PI / 2]);
    }
    // Chopping stump + gleaming embedded axe
    addMesh(g, new THREE.CylinderGeometry(0.12, 0.13, 0.19, 12), mat(0x9a6d42), [-0.34, 0.29, 0.34]);
    addMesh(g, new THREE.CylinderGeometry(0.095, 0.095, 0.015, 12), mat(0xd8b583), [-0.34, 0.39, 0.34]);
    addMesh(g, new THREE.BoxGeometry(0.036, 0.28, 0.036), mat(0x4b2f17), [-0.34, 0.48, 0.34], [0, 0, 0.38]);
    addMesh(g, new THREE.BoxGeometry(0.14, 0.09, 0.028), iron, [-0.39, 0.56, 0.34], [0, 0, 0.38]);
    return g;
  },

  training_camp() {
    const g = new THREE.Group();
    squareBase(g, 1.18, 0x627c3e);
    const canvas = mat(0xe3d4b4, 0.9);
    const stripe = mat(0xb93728, 0.85);
    const wood = mat(0x6e4726, 0.84);
    const straw = mat(0xdcb45c, 0.92);
    const iron = mat(0xcbd5e1, 0.28, 0.86);
    // Striped A-frame Viking tent
    addMesh(g, new THREE.ConeGeometry(0.38, 0.6, 3), canvas, [-0.2, 0.49, -0.16], [0, 0.4, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6), wood, [-0.2, 0.54, -0.16]);
    addMesh(g, new THREE.BoxGeometry(0.24, 0.09, 0.03), stripe, [-0.2, 0.84, -0.05]);
    // Straw dummy with shield ring
    addMesh(g, new THREE.CylinderGeometry(0.048, 0.048, 0.56, 8), wood, [0.28, 0.45, 0.14]);
    addMesh(g, new THREE.BoxGeometry(0.36, 0.07, 0.07), wood, [0.28, 0.57, 0.14]);
    addMesh(g, new THREE.CylinderGeometry(0.105, 0.105, 0.26, 12), straw, [0.28, 0.54, 0.14]);
    addMesh(g, new THREE.SphereGeometry(0.095, 10, 10), straw, [0.28, 0.74, 0.14]);
    // Weapon rack + spears + painted shield
    addMesh(g, new THREE.BoxGeometry(0.42, 0.045, 0.06), wood, [-0.18, 0.44, 0.34]);
    addMesh(g, new THREE.CylinderGeometry(0.02, 0.02, 0.66, 6), wood, [-0.3, 0.5, 0.34], [0.1, 0, -0.12]);
    addMesh(g, new THREE.ConeGeometry(0.045, 0.11, 4), iron, [-0.26, 0.84, 0.38], [0.1, 0, -0.12]);
    addMesh(g, new THREE.CylinderGeometry(0.13, 0.13, 0.04, 14), stripe, [0.02, 0.34, 0.38], [Math.PI / 2 - 0.2, 0, 0]);
    return g;
  },

  defense_tower() {
    const g = new THREE.Group();
    squareBase(g, 1.18, 0x5c753d);
    const stone = mat(0x7c8380, 0.88);
    const timber = mat(0x7b4f2b, 0.82);
    const roof = mat(0x3f2918, 0.85);
    const flame = mat(0xfbbf24, 0.2, 0, 0xf59e0b, 1.5);
    const shield = mat(0xc23527, 0.52, 0.22);
    addMesh(g, new THREE.CylinderGeometry(0.36, 0.42, 0.42, 8), stone, [0, 0.4, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.28, 0.33, 0.66, 8), timber, [0, 0.86, 0]);
    addMesh(g, new THREE.BoxGeometry(0.76, 0.12, 0.76), timber, [0, 1.2, 0]);
    // 4 watch corner posts + pitched lookout roof
    for (const [cx, cz] of [[-0.31, -0.31], [0.31, -0.31], [-0.31, 0.31], [0.31, 0.31]]) {
      addMesh(g, new THREE.BoxGeometry(0.085, 0.36, 0.085), timber, [cx, 1.42, cz]);
    }
    addMesh(g, new THREE.ConeGeometry(0.62, 0.38, 4), roof, [0, 1.78, 0], [0, Math.PI / 4, 0]);
    // Torch brazier + painted shield
    addMesh(g, new THREE.SphereGeometry(0.085, 8, 8), flame, [0, 1.38, 0.32]);
    addMesh(g, new THREE.CylinderGeometry(0.14, 0.14, 0.045, 14), shield, [0, 1.18, 0.41], [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.SphereGeometry(0.04, 8, 8), mat(0xeab308, 0.3, 0.85), [0, 1.18, 0.44]);
    return g;
  },

  runestone() {
    const g = new THREE.Group();
    squareBase(g, 1.1, 0x5c7154);
    const stone = mat(0x748088, 0.8);
    const rune = mat(0x38bdf8, 0.2, 0.1, 0x0ea5e9, 1.6);
    addMesh(g, new THREE.DodecahedronGeometry(0.32, 0), mat(0x5d6760, 0.9), [0, 0.22, 0], [0, 0.4, 0], [1.2, 0.45, 1.0]);
    addMesh(g, new THREE.BoxGeometry(0.38, 0.96, 0.18), stone, [0, 0.68, 0], [0, 0.1, 0.03]);
    addMesh(g, new THREE.ConeGeometry(0.24, 0.28, 4), stone, [0.02, 1.28, 0], [0, Math.PI / 4, 0.03]);
    addMesh(g, new THREE.BoxGeometry(0.055, 0.58, 0.205), rune, [0, 0.7, 0], [0, 0.1, 0.03]);
    addMesh(g, new THREE.BoxGeometry(0.2, 0.048, 0.205), rune, [0.01, 0.86, 0], [0, 0.1, 0.3]);
    addMesh(g, new THREE.BoxGeometry(0.18, 0.048, 0.205), rune, [-0.01, 0.56, 0], [0, 0.1, -0.3]);
    return g;
  },

  longhouse() {
    const g = new THREE.Group();
    squareBase(g, 1.22, 0x627d42);
    const timber = mat(0x6e4323, 0.84);
    const plank = mat(0x8c5930, 0.8);
    const stone = mat(0x6d7470, 0.9);
    const roof = mat(0x3f6b3a, 0.86); // mossy Norse turf roof
    const beam = mat(0x3d2412, 0.86);
    const gold = mat(0xfbbf24, 0.35, 0.78);
    // Low stone plinth + elongated hall walls
    addMesh(g, new THREE.BoxGeometry(0.96, 0.12, 0.58), stone, [0, 0.24, 0]);
    addMesh(g, new THREE.BoxGeometry(0.9, 0.32, 0.5), plank, [0, 0.44, 0]);
    // Buttress posts along front & back
    for (const bx of [-0.36, -0.12, 0.12, 0.36]) {
      addMesh(g, new THREE.BoxGeometry(0.055, 0.34, 0.54), timber, [bx, 0.44, 0]);
    }
    // Curved/steep gabled Norse turf roof
    addGabledRoof(g, 0.94, 0.58, 0.42, [0, 0.58, 0], 0x3e6e3c, 0x432712);
    // Crossed dragon-head ridge finials at both gable ends
    for (const sx of [-0.49, 0.49]) {
      addMesh(g, new THREE.BoxGeometry(0.045, 0.22, 0.05), beam, [sx, 1.06, 0.05], [0.55, 0, sx > 0 ? -0.18 : 0.18]);
      addMesh(g, new THREE.BoxGeometry(0.045, 0.22, 0.05), beam, [sx, 1.06, -0.05], [-0.55, 0, sx > 0 ? -0.18 : 0.18]);
      addMesh(g, new THREE.SphereGeometry(0.04, 8, 8), gold, [sx * 1.06, 1.12, 0]);
    }
    // Center smoke vent + cozy chimney puff
    addMesh(g, new THREE.BoxGeometry(0.24, 0.09, 0.18), beam, [0, 1.02, 0]);
    addMesh(g, new THREE.SphereGeometry(0.065, 8, 8), mat(0xe2e8f0, 0.95), [0, 1.14, 0]);
    addMesh(g, new THREE.SphereGeometry(0.05, 8, 8), mat(0xf1f5f9, 0.95), [0.05, 1.23, 0.02]);
    // Recessed doorway + warm hearth windows
    addMesh(g, new THREE.BoxGeometry(0.16, 0.26, 0.04), mat(0x2f1c0e), [0, 0.39, 0.265]);
    addMesh(g, new THREE.BoxGeometry(0.2, 0.04, 0.06), gold, [0, 0.53, 0.27]);
    addWindow(g, [-0.26, 0.46, 0.26]);
    addWindow(g, [0.26, 0.46, 0.26]);
    addWindow(g, [-0.26, 0.46, -0.26], Math.PI);
    addWindow(g, [0.26, 0.46, -0.26], Math.PI);
    // Warm wall shields mounted near door
    for (const sx of [-0.14, 0.14]) {
      addMesh(g, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), mat(0xb91c1c, 0.6), [sx, 0.42, 0.28], [Math.PI / 2, 0, 0]);
    }
    // Small roof lantern / timber awning detail for depth
    addMesh(g, new THREE.BoxGeometry(0.26, 0.035, 0.14), roof, [0, 0.58, 0.31], [0.42, 0, 0]);
    return g;
  },

  fortress() {
    const g = new THREE.Group();
    octagonBase(g, 0.88, 0x576d3f);
    const wall = mat(0x737b80, 0.84);
    const keepRoof = mat(0x9a3420, 0.75);
    const towerRoof = mat(0x334155, 0.72);
    const gold = mat(0xf59e0b, 0.3, 0.88);
    addMesh(g, new THREE.CylinderGeometry(0.64, 0.68, 0.44, 8), wall, [0, 0.42, 0]);
    addMesh(g, new THREE.BoxGeometry(0.48, 0.86, 0.48), mat(0x838a8e, 0.82), [0, 0.72, 0]);
    addMesh(g, new THREE.ConeGeometry(0.44, 0.42, 4), keepRoof, [0, 1.34, 0], [0, Math.PI / 4, 0]);
    addWindow(g, [0, 0.86, 0.245]);
    addMesh(g, new THREE.BoxGeometry(0.22, 0.26, 0.08), mat(0x1e2428), [0, 0.34, 0.64]);
    for (const [tx, tz] of [[-0.47, -0.47], [0.47, -0.47], [-0.47, 0.47], [0.47, 0.47]]) {
      addMesh(g, new THREE.CylinderGeometry(0.165, 0.185, 0.7, 10), wall, [tx, 0.55, tz]);
      addMesh(g, new THREE.ConeGeometry(0.22, 0.26, 10), towerRoof, [tx, 1.02, tz]);
    }
    addMesh(g, new THREE.CylinderGeometry(0.024, 0.024, 0.48, 6), gold, [0, 1.68, 0]);
    addMesh(g, new THREE.BoxGeometry(0.3, 0.16, 0.03), mat(0xdc2626, 0.6), [0.16, 1.78, 0]);
    return g;
  },

  altar_of_kings() {
    const g = new THREE.Group();
    octagonBase(g, 0.88, 0x5f7744);
    const stone = mat(0x9ca3a8, 0.74);
    const wood = mat(0x85522d, 0.8);
    const gold = mat(0xfbbf24, 0.26, 0.9, 0xd97706, 0.65);
    addMesh(g, new THREE.CylinderGeometry(0.6, 0.66, 0.15, 8), stone, [0, 0.28, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.46, 0.5, 0.15, 8), stone, [0, 0.43, 0]);
    addMesh(g, new THREE.BoxGeometry(0.62, 0.42, 0.5), wood, [0, 0.72, 0]);
    addGabledRoof(g, 0.66, 0.56, 0.36, [0, 0.92, 0], 0xb4532a, 0x452b16);
    addWindow(g, [0, 0.74, 0.255]);
    addMesh(g, new THREE.OctahedronGeometry(0.18, 0), gold, [0, 1.54, 0]);
    addMesh(g, new THREE.TorusGeometry(0.24, 0.022, 6, 18), gold, [0, 1.54, 0], [Math.PI / 2.2, 0, 0]);
    for (const tx of [-0.5, 0.5]) {
      addMesh(g, new THREE.CylinderGeometry(0.04, 0.045, 0.38, 6), wood, [tx, 0.5, 0.34]);
      addMesh(g, new THREE.SphereGeometry(0.085, 8, 8), gold, [tx, 0.74, 0.34]);
    }
    return g;
  },

  forge() {
    const g = new THREE.Group();
    octagonBase(g, 0.84, 0x56594c);
    const stone = mat(0x525d66, 0.86);
    const ember = mat(0xf97316, 0.25, 0.1, 0xea580c, 1.7);
    const iron = mat(0x334155, 0.32, 0.88);
    addMesh(g, new THREE.BoxGeometry(0.7, 0.48, 0.54), stone, [-0.1, 0.44, -0.1]);
    addGabledRoof(g, 0.74, 0.6, 0.26, [-0.1, 0.66, -0.1], 0x3b2d22);
    addMesh(g, new THREE.BoxGeometry(0.28, 0.94, 0.28), stone, [-0.26, 0.82, -0.18]);
    addMesh(g, new THREE.SphereGeometry(0.09, 8, 8), mat(0xe2e8f0, 0.95), [-0.26, 1.38, -0.18]);
    addMesh(g, new THREE.BoxGeometry(0.32, 0.2, 0.16), ember, [-0.02, 0.36, 0.18]);
    addMesh(g, new THREE.BoxGeometry(0.18, 0.18, 0.14), iron, [0.36, 0.3, 0.22]);
    addMesh(g, new THREE.BoxGeometry(0.32, 0.095, 0.14), iron, [0.36, 0.43, 0.22]);
    return g;
  },

  menhir() {
    const g = new THREE.Group();
    octagonBase(g, 0.84, 0x4f6454);
    const stone = mat(0x74828f, 0.78);
    const glow = mat(0x38bdf8, 0.2, 0.1, 0x0284c7, 1.6);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const r = 0.48;
      const h = i % 2 === 0 ? 0.84 : 0.66;
      addMesh(g, new THREE.BoxGeometry(0.17, h, 0.12), stone, [Math.cos(a) * r, 0.2 + h / 2, Math.sin(a) * r], [0, -a, 0]);
      addMesh(g, new THREE.BoxGeometry(0.04, h * 0.55, 0.135), glow, [Math.cos(a) * r, 0.2 + h / 2, Math.sin(a) * r], [0, -a, 0]);
    }
    addMesh(g, new THREE.OctahedronGeometry(0.22, 0), glow, [0, 0.72, 0]);
    return g;
  },

  // === Hero Viking Warrior Figurine ===
  viking_warrior() {
    const g = new THREE.Group();
    roundBase(g, 0.48, 0x56693d);
    const cloak = mat(0x9a3412, 0.78);
    const tunic = mat(0x7c2d12, 0.8);
    const armor = mat(0x64748b, 0.36, 0.74);
    const belt = mat(0x3e2715, 0.85);
    const skin = mat(0xe4c09b, 0.66);
    const beard = mat(0x7c4314, 0.9);
    const wood = mat(0x8a562e, 0.8);
    const gold = mat(0xfbbf24, 0.3, 0.86);
    const steel = mat(0xdbe4ee, 0.22, 0.92);
    // Boots
    addMesh(g, new THREE.BoxGeometry(0.15, 0.15, 0.22), belt, [-0.11, 0.24, 0.03]);
    addMesh(g, new THREE.BoxGeometry(0.15, 0.15, 0.22), belt, [0.11, 0.24, 0.03]);
    // Tunic & sculpted cape
    addMesh(g, new THREE.CylinderGeometry(0.175, 0.255, 0.44, 14), tunic, [0, 0.47, 0]);
    addMesh(g, new THREE.BoxGeometry(0.44, 0.58, 0.11), cloak, [0, 0.54, -0.18], [0.16, 0, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.195, 0.195, 0.075, 14), belt, [0, 0.54, 0]);
    addMesh(g, new THREE.BoxGeometry(0.11, 0.085, 0.055), gold, [0, 0.54, 0.195]);
    // Mail torso + rounded pauldrons + arms
    addMesh(g, new THREE.CylinderGeometry(0.225, 0.185, 0.34, 14), armor, [0, 0.73, 0]);
    addMesh(g, new THREE.SphereGeometry(0.115, 12, 10), armor, [-0.24, 0.83, 0]);
    addMesh(g, new THREE.SphereGeometry(0.115, 12, 10), armor, [0.24, 0.83, 0]);
    // Head + braided beard + horned iron helm with gold trim
    addMesh(g, new THREE.SphereGeometry(0.145, 14, 12), skin, [0, 0.98, 0]);
    addMesh(g, new THREE.ConeGeometry(0.125, 0.25, 10), beard, [0, 0.86, 0.1], [Math.PI, 0, 0]);
    addMesh(g, new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), armor, [0, 1.02, 0]);
    addMesh(g, new THREE.TorusGeometry(0.152, 0.024, 8, 18), gold, [0, 1.02, 0], [Math.PI / 2, 0, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.015, 0.048, 0.19, 8), gold, [-0.155, 1.12, 0], [0, 0, 0.65]);
    addMesh(g, new THREE.CylinderGeometry(0.015, 0.048, 0.19, 8), gold, [0.155, 1.12, 0], [0, 0, -0.65]);
    // Locked layered round shield (wood disc + steel rim + gold boss)
    const sg = new THREE.Group();
    sg.position.set(-0.3, 0.65, 0.1);
    sg.rotation.set(0, 0.28, Math.PI / 2);
    addMesh(sg, new THREE.CylinderGeometry(0.245, 0.245, 0.052, 20), wood, [0, 0, 0]);
    addMesh(sg, new THREE.TorusGeometry(0.245, 0.025, 8, 20), armor, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addMesh(sg, new THREE.SphereGeometry(0.07, 10, 10), gold, [0, 0.028, 0]);
    g.add(sg);
    // Bearded battle axe
    addMesh(g, new THREE.CylinderGeometry(0.025, 0.028, 0.82, 8), wood, [0.3, 0.78, 0.06], [0.2, 0, -0.22]);
    addMesh(g, new THREE.BoxGeometry(0.21, 0.18, 0.034), steel, [0.4, 1.1, 0.02], [0.2, 0, -0.22]);
    addMesh(g, new THREE.ConeGeometry(0.095, 0.13, 3), steel, [0.51, 1.05, 0.01], [0, 0, -1.78]);
    return g;
  },

  combat_die() {
    const g = new THREE.Group();
    const bone = mat(0xe8dcc0, 0.56, 0.06);
    const trim = mat(0x5a4128, 0.72, 0.15);
    const axeMat = mat(0x4b5563, 0.35, 0.75);
    const skullMat = mat(0x1f2937, 0.4, 0.2, 0x38bdf8, 0.35);
    const hybridMat = mat(0xd97706, 0.32, 0.75);
    addMesh(g, new THREE.BoxGeometry(0.92, 0.92, 0.92), bone, [0, 0.46, 0]);
    for (const sx of [-0.46, 0.46]) {
      for (const sy of [0.02, 0.9]) {
        for (const sz of [-0.46, 0.46]) {
          addMesh(g, new THREE.SphereGeometry(0.055, 8, 8), trim, [sx, sy, sz]);
        }
      }
    }
    for (const ox of [-0.2, 0, 0.2]) {
      addMesh(g, new THREE.BoxGeometry(0.09, 0.04, 0.38), axeMat, [ox, 0.93, 0]);
    }
    addMesh(g, new THREE.CylinderGeometry(0.18, 0.14, 0.05, 12), skullMat, [0, 0.46, 0.47], [Math.PI / 2, 0, 0]);
    for (const oz of [-0.14, 0.14]) {
      addMesh(g, new THREE.BoxGeometry(0.05, 0.42, 0.09), axeMat, [0.47, 0.46, oz]);
    }
    addMesh(g, new THREE.BoxGeometry(0.05, 0.46, 0.12), axeMat, [-0.47, 0.46, 0]);
    addMesh(g, new THREE.OctahedronGeometry(0.22, 0), hybridMat, [0, 0.46, -0.47], [0, 0, Math.PI / 4]);
    return g;
  },

  // === 4 Expressive Sculpted Monsters ===
  creature_wolf() {
    const g = new THREE.Group();
    roundBase(g, 0.58, 0x566843);
    const fur = mat(0x5b6470, 0.84);
    const ruff = mat(0x88929e, 0.86);
    const dark = mat(0x252b34, 0.9);
    const eye = mat(0xfbbf24, 0.25, 0.1, 0xd97706, 1.5);
    const rock = mat(0x646e66, 0.88);
    addMesh(g, new THREE.DodecahedronGeometry(0.27, 0), rock, [-0.14, 0.22, -0.18], [0.2, 0.5, 0], [1.25, 0.68, 1.0]);
    addMesh(g, new THREE.BoxGeometry(0.33, 0.3, 0.39), fur, [0, 0.5, 0.08], [-0.12, 0, 0]);
    addMesh(g, new THREE.BoxGeometry(0.26, 0.26, 0.34), fur, [0, 0.44, -0.22], [0.12, 0, 0]);
    addMesh(g, new THREE.SphereGeometry(0.23, 12, 10), ruff, [0, 0.6, 0.2], [0, 0, 0], [1.0, 0.92, 0.86]);
    addMesh(g, new THREE.BoxGeometry(0.24, 0.22, 0.26), fur, [0, 0.69, 0.35]);
    addMesh(g, new THREE.BoxGeometry(0.13, 0.1, 0.23), dark, [0, 0.65, 0.53]);
    addMesh(g, new THREE.SphereGeometry(0.03, 6, 6), eye, [-0.075, 0.73, 0.47]);
    addMesh(g, new THREE.SphereGeometry(0.03, 6, 6), eye, [0.075, 0.73, 0.47]);
    addMesh(g, new THREE.ConeGeometry(0.055, 0.17, 4), dark, [-0.09, 0.86, 0.3]);
    addMesh(g, new THREE.ConeGeometry(0.055, 0.17, 4), dark, [0.09, 0.86, 0.3]);
    addMesh(g, new THREE.ConeGeometry(0.1, 0.46, 6), dark, [0, 0.57, -0.49], [-1.15, 0, 0]);
    for (const [lx, lz, rx] of [[-0.12, -0.26, 0.15], [0.12, -0.26, 0.15], [-0.12, 0.2, -0.15], [0.12, 0.2, -0.15]]) {
      addMesh(g, new THREE.CylinderGeometry(0.052, 0.042, 0.34, 8), fur, [lx, 0.28, lz], [rx, 0, 0]);
      addMesh(g, new THREE.SphereGeometry(0.058, 8, 6), dark, [lx, 0.14, lz + (lz > 0 ? 0.04 : -0.02)]);
    }
    return g;
  },

  creature_brown_bear() {
    const g = new THREE.Group();
    roundBase(g, 0.64, 0x4b5c39);
    const fur = mat(0x5c381f, 0.9);
    const belly = mat(0x73492a, 0.9);
    const snout = mat(0x8e613d, 0.84);
    const claw = mat(0xe5e7eb, 0.4, 0.2);
    const rock = mat(0x636b5e, 0.88);
    addMesh(g, new THREE.DodecahedronGeometry(0.28, 0), rock, [0, 0.2, -0.22], [0, 0.3, 0], [1.4, 0.55, 1.0]);
    addMesh(g, new THREE.SphereGeometry(0.35, 14, 12), fur, [0, 0.58, -0.04], [0, 0, 0], [0.98, 1.18, 0.88]);
    addMesh(g, new THREE.SphereGeometry(0.25, 12, 10), belly, [0, 0.56, 0.14], [0, 0, 0], [0.9, 1.0, 0.65]);
    addMesh(g, new THREE.SphereGeometry(0.24, 12, 10), fur, [0, 0.86, 0.02], [0, 0, 0], [1.3, 0.72, 0.9]);
    addMesh(g, new THREE.SphereGeometry(0.21, 12, 10), fur, [0, 1.06, 0.1]);
    addMesh(g, new THREE.BoxGeometry(0.16, 0.13, 0.2), snout, [0, 1.01, 0.28]);
    addMesh(g, new THREE.SphereGeometry(0.04, 8, 8), mat(0x1f140d), [0, 1.04, 0.39]);
    addMesh(g, new THREE.SphereGeometry(0.07, 8, 8), fur, [-0.15, 1.21, 0.06]);
    addMesh(g, new THREE.SphereGeometry(0.07, 8, 8), fur, [0.15, 1.21, 0.06]);
    for (const side of [-1, 1]) {
      addMesh(g, new THREE.CylinderGeometry(0.09, 0.075, 0.42, 8), fur, [side * 0.27, 0.8, 0.18], [0.85, 0, -side * 0.2]);
      for (const c of [-0.04, 0, 0.04]) {
        addMesh(g, new THREE.ConeGeometry(0.02, 0.09, 4), claw, [side * 0.31 + c, 0.76, 0.38], [1.2, 0, 0]);
      }
      addMesh(g, new THREE.CylinderGeometry(0.1, 0.11, 0.34, 8), fur, [side * 0.19, 0.3, -0.08]);
    }
    return g;
  },

  creature_draugr() {
    const g = new THREE.Group();
    roundBase(g, 0.56, 0x9cb0b8);
    const armor = mat(0x3a4a47, 0.46, 0.65);
    const bronze = mat(0x8a6d3f, 0.52, 0.58);
    const cloak = mat(0x1e2928, 0.92);
    const glow = mat(0x34d399, 0.18, 0.1, 0x10b981, 1.8);
    addMesh(g, new THREE.BoxGeometry(0.42, 0.66, 0.08), cloak, [0, 0.52, -0.18], [0.16, 0, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.2, 0.24, 0.62, 10), armor, [0, 0.5, 0]);
    addMesh(g, new THREE.SphereGeometry(0.12, 10, 8), bronze, [-0.24, 0.76, 0]);
    addMesh(g, new THREE.SphereGeometry(0.12, 10, 8), bronze, [0.24, 0.76, 0]);
    addMesh(g, new THREE.SphereGeometry(0.14, 10, 10), mat(0x6c7c79, 0.78), [0, 0.94, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.15, 0.15, 0.1, 10), armor, [0, 1.0, 0]);
    addMesh(g, new THREE.BoxGeometry(0.05, 0.14, 0.24), bronze, [0, 1.08, 0]);
    addMesh(g, new THREE.SphereGeometry(0.032, 8, 8), glow, [-0.05, 0.94, 0.125]);
    addMesh(g, new THREE.SphereGeometry(0.032, 8, 8), glow, [0.05, 0.94, 0.125]);
    const sg = new THREE.Group();
    sg.position.set(-0.29, 0.6, 0.08);
    sg.rotation.set(0, 0.26, Math.PI / 2);
    addMesh(sg, new THREE.CylinderGeometry(0.23, 0.23, 0.05, 14), bronze, [0, 0, 0]);
    addMesh(sg, new THREE.TorusGeometry(0.23, 0.022, 6, 14), armor, [0, 0, 0], [Math.PI / 2, 0, 0]);
    g.add(sg);
    addMesh(g, new THREE.CylinderGeometry(0.024, 0.024, 0.84, 8), armor, [0.3, 0.74, 0.05], [0.16, 0, -0.2]);
    addMesh(g, new THREE.BoxGeometry(0.22, 0.18, 0.034), mat(0x94a3b8, 0.3, 0.82), [0.39, 1.05, 0.02], [0.16, 0, -0.2]);
    addMesh(g, new THREE.BoxGeometry(0.03, 0.18, 0.042), glow, [0.49, 1.05, 0.02], [0.16, 0, -0.2]);
    return g;
  },

  creature_fallen_valkyrie() {
    const g = new THREE.Group();
    roundBase(g, 0.6, 0x2f3640);
    const dark = mat(0x1e2430, 0.38, 0.76);
    const wingOuter = mat(0x0f172a, 0.78, 0.28);
    const wingTip = mat(0x334155, 0.7, 0.35);
    const spear = mat(0x38bdf8, 0.2, 0.6, 0x0ea5e9, 1.7);
    const gold = mat(0xf59e0b, 0.28, 0.88);
    addMesh(g, new THREE.CylinderGeometry(0.14, 0.26, 0.26, 6), mat(0x3f4752, 0.85), [0, 0.28, 0]);
    addMesh(g, new THREE.ConeGeometry(0.26, 0.86, 10), dark, [0, 0.8, 0]);
    addMesh(g, new THREE.SphereGeometry(0.12, 10, 8), gold, [-0.18, 1.08, 0]);
    addMesh(g, new THREE.SphereGeometry(0.12, 10, 8), gold, [0.18, 1.08, 0]);
    addMesh(g, new THREE.SphereGeometry(0.135, 12, 12), gold, [0, 1.24, 0]);
    addMesh(g, new THREE.TorusGeometry(0.22, 0.022, 6, 20), spear, [0, 1.38, -0.06], [Math.PI / 2.2, 0, 0]);
    for (const side of [-1, 1]) {
      addMesh(g, new THREE.BoxGeometry(0.62, 0.22, 0.05), wingOuter, [side * 0.36, 1.18, -0.14], [0, -side * 0.32, side * 0.42]);
      addMesh(g, new THREE.BoxGeometry(0.56, 0.16, 0.04), wingTip, [side * 0.42, 1.0, -0.16], [0, -side * 0.32, side * 0.22]);
      addMesh(g, new THREE.BoxGeometry(0.42, 0.12, 0.035), wingOuter, [side * 0.34, 0.85, -0.18], [0, -side * 0.32, side * 0.02]);
    }
    addMesh(g, new THREE.CylinderGeometry(0.024, 0.024, 1.52, 8), gold, [0.32, 0.96, 0.16], [0.22, 0, -0.14]);
    addMesh(g, new THREE.ConeGeometry(0.08, 0.28, 4), spear, [0.42, 1.72, 0.32], [0.22, 0, -0.14]);
    return g;
  },

  resource_food() {
    // Sculpted 3D Nordic Cattle (replaces apple/tree for unambiguous Food readability!)
    const g = new THREE.Group();
    roundBase(g, 0.44, 0x5c7c32);
    const hide = mat(0x9a5b32, 0.82);
    const cream = mat(0xefe6d5, 0.86);
    const dark = mat(0x3a2417, 0.84);
    const hoof = mat(0x271e1a, 0.72);
    const horn = mat(0xf4eedc, 0.42);
    const pink = mat(0xdca09a, 0.65);

    // Sturdy torso + cream saddle patch
    addMesh(g, new THREE.BoxGeometry(0.56, 0.28, 0.28), hide, [0, 0.34, 0]);
    addMesh(g, new THREE.BoxGeometry(0.24, 0.295, 0.292), cream, [-0.04, 0.345, 0]);
    // 4 legs + dark hooves
    for (const [lx, lz] of [[-0.2, -0.09], [-0.2, 0.09], [0.2, -0.09], [0.2, 0.09]]) {
      addMesh(g, new THREE.CylinderGeometry(0.04, 0.036, 0.2, 7), hide, [lx, 0.14, lz]);
      addMesh(g, new THREE.CylinderGeometry(0.04, 0.042, 0.05, 7), hoof, [lx, 0.06, lz]);
    }
    // Small udder underneath
    addMesh(g, new THREE.SphereGeometry(0.055, 8, 6), pink, [-0.12, 0.19, 0]);
    // Neck & head
    addMesh(g, new THREE.BoxGeometry(0.16, 0.19, 0.2), hide, [0.3, 0.41, 0], [0, 0, -0.25]);
    addMesh(g, new THREE.BoxGeometry(0.22, 0.18, 0.18), cream, [0.42, 0.43, 0]);
    // Snout / muzzle
    addMesh(g, new THREE.BoxGeometry(0.1, 0.11, 0.15), pink, [0.53, 0.39, 0]);
    // Dark eyes
    addMesh(g, new THREE.SphereGeometry(0.02, 6, 6), dark, [0.49, 0.46, 0.088]);
    addMesh(g, new THREE.SphereGeometry(0.02, 6, 6), dark, [0.49, 0.46, -0.088]);
    // Ears
    addMesh(g, new THREE.BoxGeometry(0.05, 0.04, 0.11), hide, [0.39, 0.47, 0.13], [0.3, 0, 0]);
    addMesh(g, new THREE.BoxGeometry(0.05, 0.04, 0.11), hide, [0.39, 0.47, -0.13], [-0.3, 0, 0]);
    // Curved ivory horns
    addMesh(g, new THREE.ConeGeometry(0.028, 0.14, 6), horn, [0.39, 0.57, 0.1], [0.45, 0, -0.2]);
    addMesh(g, new THREE.ConeGeometry(0.028, 0.14, 6), horn, [0.39, 0.57, -0.1], [-0.45, 0, -0.2]);
    // Tufted tail
    addMesh(g, new THREE.CylinderGeometry(0.018, 0.016, 0.22, 6), dark, [-0.31, 0.3, 0], [0, 0, 0.35]);
    addMesh(g, new THREE.ConeGeometry(0.038, 0.08, 6), dark, [-0.36, 0.18, 0], [0, 0, 3.0]);
    return g;
  },

  resource_wood() {
    // Sculpted 3D Fruitless Nordic Pine Timber Trees (unmistakable Wood marker — zero fruit!)
    const g = new THREE.Group();
    roundBase(g, 0.44, 0x4b5d34);
    const trunk = mat(0x633d20, 0.92);
    const cutTop = mat(0xd8b580, 0.8);
    const pineDark = mat(0x234d22, 0.88);
    const pineMid = mat(0x31662c, 0.86);
    const pineLight = mat(0x417c35, 0.84);

    // Tall central pine
    addMesh(g, new THREE.CylinderGeometry(0.042, 0.06, 0.28, 7), trunk, [0, 0.18, 0]);
    addMesh(g, new THREE.ConeGeometry(0.24, 0.32, 8), pineDark, [0, 0.38, 0]);
    addMesh(g, new THREE.ConeGeometry(0.19, 0.28, 8), pineMid, [0, 0.56, 0]);
    addMesh(g, new THREE.ConeGeometry(0.13, 0.24, 8), pineLight, [0, 0.72, 0]);

    // Shorter side pine
    addMesh(g, new THREE.CylinderGeometry(0.032, 0.046, 0.22, 7), trunk, [-0.21, 0.15, 0.1]);
    addMesh(g, new THREE.ConeGeometry(0.16, 0.24, 7), pineDark, [-0.21, 0.31, 0.1]);
    addMesh(g, new THREE.ConeGeometry(0.12, 0.2, 7), pineMid, [-0.21, 0.46, 0.1]);

    // Second side pine
    addMesh(g, new THREE.CylinderGeometry(0.03, 0.042, 0.2, 7), trunk, [0.2, 0.14, -0.1]);
    addMesh(g, new THREE.ConeGeometry(0.145, 0.22, 7), pineMid, [0.2, 0.28, -0.1]);
    addMesh(g, new THREE.ConeGeometry(0.105, 0.18, 7), pineLight, [0.2, 0.42, -0.1]);

    // Small cut timber stump in foreground
    addMesh(g, new THREE.CylinderGeometry(0.068, 0.075, 0.1, 8), trunk, [0.16, 0.09, 0.16]);
    addMesh(g, new THREE.CylinderGeometry(0.062, 0.062, 0.014, 8), cutTop, [0.16, 0.142, 0.16]);
    return g;
  },

  resource_lore() {
    // Sculpted 3D Carved Standing Stone (replaces scroll/lore icon with clear Stone monolith!)
    const g = new THREE.Group();
    roundBase(g, 0.42, 0x4b5563);
    const stoneDark = mat(0x475569, 0.86);
    const stoneMid = mat(0x64748b, 0.82);
    const stoneLight = mat(0x94a3b8, 0.78);
    const moss = mat(0x4d7c3f, 0.9);
    const rune = mat(0x60d5ff, 0.22, 0.1, 0x38bdf8, 1.85);

    // Base plinth boulder cluster
    addMesh(g, new THREE.DodecahedronGeometry(0.18, 0), stoneDark, [-0.15, 0.12, 0.08], [0.2, 0.3, 0.1], [1.1, 0.7, 0.85]);
    addMesh(g, new THREE.DodecahedronGeometry(0.14, 0), moss, [0.16, 0.1, -0.06], [0, 0.5, 0], [1.1, 0.5, 0.8]);

    // Tall tapered carved standing stone monolith
    addMesh(g, new THREE.BoxGeometry(0.36, 0.62, 0.15), stoneMid, [0, 0.38, 0]);
    addMesh(g, new THREE.CylinderGeometry(0.04, 0.24, 0.24, 4), stoneLight, [0, 0.78, 0], [0, Math.PI / 4, 0], [1.06, 0.9, 0.5]);

    // Glowing carved Nordic Othala/Tyr rune visible from front & back (360°!)
    for (const sideZ of [0.079, -0.079]) {
      addMesh(g, new THREE.BoxGeometry(0.042, 0.36, 0.016), rune, [0, 0.42, sideZ]);
      addMesh(g, new THREE.BoxGeometry(0.18, 0.04, 0.016), rune, [0, 0.54, sideZ], [0, 0, 0.45]);
      addMesh(g, new THREE.BoxGeometry(0.18, 0.04, 0.016), rune, [0, 0.54, sideZ], [0, 0, -0.45]);
      addMesh(g, new THREE.BoxGeometry(0.12, 0.036, 0.016), rune, [0, 0.34, sideZ]);
    }
    return g;
  },

  /** Low carved Nordic fieldstone & oak fence wall for Normal Borders (walkable & retreatable) */
  border_wall_normal() {
    const g = new THREE.Group();
    const stoneBase = mat(0xc8cec9, 0.84);
    const stoneDark = mat(0x909895, 0.88);
    const capLight = mat(0xf2f2ec, 0.78);
    const postWood = mat(0x8e633b, 0.82);
    // Slim low dry-stone curb + crisp pale chamfered coping stone
    addMesh(g, new THREE.BoxGeometry(0.54, 0.055, 0.065), stoneDark, [0, 0.028, 0]);
    addMesh(g, new THREE.BoxGeometry(0.5, 0.045, 0.052), stoneBase, [0, 0.072, 0]);
    addMesh(g, new THREE.BoxGeometry(0.46, 0.024, 0.062), capLight, [0, 0.1, 0]);
    // Delicate short timber corner posts + single rail
    for (const px of [-0.23, 0.23]) {
      addMesh(g, new THREE.BoxGeometry(0.042, 0.145, 0.042), postWood, [px, 0.072, 0]);
      addMesh(g, new THREE.ConeGeometry(0.036, 0.032, 4), capLight, [px, 0.155, 0], [0, Math.PI / 4, 0]);
    }
    addMesh(g, new THREE.BoxGeometry(0.46, 0.018, 0.022), postWood, [0, 0.125, 0]);
    return g;
  },

  /** Low weathered sandstone & ochre-gold craggy ridge wall for Rough Borders (blocks retreats!) */
  border_wall_rough() {
    const g = new THREE.Group();
    const rockBase = mat(0x7c7461, 0.9);
    const rockMid = mat(0x9a8f74, 0.86);
    const ochre = mat(0xeab308, 0.68, 0.04, 0xb45309, 0.18);
    const moss = mat(0x61823e, 0.9);
    // Slim rugged stone spine (warm weathered granite, NOT black!)
    addMesh(g, new THREE.BoxGeometry(0.52, 0.055, 0.095), rockBase, [0, 0.028, 0]);
    addMesh(g, new THREE.DodecahedronGeometry(0.078, 0), rockMid, [-0.16, 0.078, 0.005], [0.2, 0.4, 0.1], [1.25, 0.95, 0.68]);
    addMesh(g, new THREE.DodecahedronGeometry(0.092, 0), rockBase, [0.01, 0.096, -0.005], [0.1, -0.35, 0.2], [1.15, 1.05, 0.7]);
    addMesh(g, new THREE.DodecahedronGeometry(0.076, 0), rockMid, [0.18, 0.075, 0.005], [-0.15, 0.6, -0.1], [1.2, 0.92, 0.66]);
    // Crisp ochre-gold ridge crest stones so Rough Border stands out warmly
    addMesh(g, new THREE.ConeGeometry(0.044, 0.095, 5), ochre, [-0.14, 0.145, 0], [0, 0.2, 0.14]);
    addMesh(g, new THREE.ConeGeometry(0.052, 0.125, 5), ochre, [0.02, 0.175, 0], [0, -0.4, -0.06]);
    addMesh(g, new THREE.ConeGeometry(0.042, 0.09, 5), ochre, [0.17, 0.138, 0], [0, 0.5, -0.14]);
    // Small moss cushions along base
    addMesh(g, new THREE.DodecahedronGeometry(0.036, 0), moss, [-0.08, 0.035, 0.048], [0, 0.2, 0], [1.3, 0.6, 0.65]);
    addMesh(g, new THREE.DodecahedronGeometry(0.034, 0), moss, [0.11, 0.034, -0.048], [0, 0.8, 0], [1.2, 0.6, 0.65]);
    return g;
  },
};

function exportObject(exporter, object, binary) {
  return new Promise((resolve, reject) => {
    exporter.parse(
      object,
      (res) => resolve(res),
      (err) => reject(err),
      { binary },
    );
  });
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const exporter = new GLTFExporter();
  const manifest = [];

  for (const [id, builder] of Object.entries(BUILDERS)) {
    const scene = new THREE.Scene();
    scene.name = id;
    const obj = builder();
    obj.name = id;
    scene.add(obj);

    const glb = await exportObject(exporter, scene, true);
    const gltf = await exportObject(exporter, scene, false);

    const glbBuf = Buffer.from(glb);
    await writeFile(join(OUT_DIR, `${id}.glb`), glbBuf);
    await writeFile(join(OUT_DIR, `${id}.gltf`), JSON.stringify(gltf, null, 2));

    manifest.push({
      id,
      glb: `/models/${id}.glb`,
      gltf: `/models/${id}.gltf`,
      glbBytes: glbBuf.length,
    });
    console.log(`Exported ${id}.glb (${glbBuf.length} B) + ${id}.gltf`);
  }

  await writeFile(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`\nDone! Generated ${manifest.length} .glb + ${manifest.length} .gltf files in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

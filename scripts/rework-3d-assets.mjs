import { mkdir, readFile, writeFile } from 'node:fs/promises';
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

function seeded(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

const mat = (color, roughness = 0.78, metalness = 0.06, emissive = 0x000000, emissiveIntensity = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });

const flatMat = (color, roughness = 0.84, metalness = 0.05) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });

function add(parent, geo, material, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Real chamfered/beveled box via ExtrudeGeometry (zero razor-sharp plastic cube edges!) */
function beveledBoxGeo(w, h, d, radius = 0.025, bevel = 0.014) {
  const hw = Math.max(0.01, w / 2 - bevel);
  const hh = Math.max(0.01, d / 2 - bevel);
  const r = Math.min(radius, hw * 0.45, hh * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.01, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

/** Extruded sculpted polygon plate helper */
function extrudeShape(pts, depth, bevel = 0.012) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

/** Organically displaced rocky boulder */
function rockGeo(radius, seed, sx = 1, sy = 0.72, sz = 1) {
  const geo = new THREE.DodecahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.8 + seeded(seed + i * 11.7) * 0.4;
    pos.setXYZ(i, pos.getX(i) * k * sx, pos.getY(i) * k * sy, pos.getZ(i) * k * sz);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Sculpted mossy stone plinth with beveled edges & staggered corner cobbles */
function stoneBase(parent, size = 1.22, height = 0.14, grassCol = 0x5c7c41, octagonal = false) {
  if (octagonal) {
    add(parent, new THREE.CylinderGeometry(size * 0.56, size * 0.61, height, 8), flatMat(0x4b5358, 0.92), [0, height / 2, 0]);
    add(parent, new THREE.CylinderGeometry(size * 0.51, size * 0.53, 0.06, 8), flatMat(grassCol, 0.88), [0, height + 0.025, 0]);
    // Trim stones around octagon perimeter
    const stoneM = flatMat(0x7c8486, 0.88);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      add(parent, beveledBoxGeo(0.24, 0.09, 0.1, 0.015, 0.01), stoneM, [Math.cos(a) * size * 0.53, height - 0.02, Math.sin(a) * size * 0.53], [0, -a + Math.PI / 2, 0]);
    }
  } else {
    add(parent, beveledBoxGeo(size, height, size, 0.07, 0.02), flatMat(0x4e5456, 0.92), [0, height / 2, 0]);
    add(parent, beveledBoxGeo(size * 0.93, 0.058, size * 0.93, 0.06, 0.014), flatMat(grassCol, 0.88), [0, height + 0.022, 0]);
    // Scattered edge cobbles
    const cob = flatMat(0x798182, 0.9);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.4;
      add(parent, rockGeo(0.065 + (i % 2) * 0.02, i * 19 + size * 10, 1.3, 0.55, 0.9), cob, [Math.cos(ang) * size * 0.46, height + 0.03, Math.sin(ang) * size * 0.46], [0, ang, 0]);
    }
  }
}

/** Cozy recessed leaded Nordic window with glowing amber glass */
function addWindow(parent, pos, rotY = 0, w = 0.13, h = 0.15, glowCol = 0xf7a42b) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.y = rotY;
  const frameM = mat(0x3a2515, 0.84);
  add(g, beveledBoxGeo(w + 0.04, h + 0.04, 0.036, 0.01, 0.008), frameM);
  add(g, new THREE.BoxGeometry(w, h, 0.042), mat(0xffdc8a, 0.22, 0.05, glowCol, 1.9));
  // Timber cross mullions
  add(g, new THREE.BoxGeometry(0.018, h + 0.01, 0.048), frameM);
  add(g, new THREE.BoxGeometry(w + 0.01, 0.018, 0.048), frameM);
  // Windowsill ledge
  add(g, beveledBoxGeo(w + 0.07, 0.028, 0.06, 0.008, 0.006), mat(0x523620, 0.82), [0, -h / 2 - 0.018, 0.015]);
  parent.add(g);
}

/** Arched heavy oak doorway with iron strap hinges & brass ring */
function addArchedDoor(parent, pos, rotY = 0, w = 0.22, h = 0.34, stoneFrame = true) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.y = rotY;
  if (stoneFrame) {
    const sm = flatMat(0x747c7e, 0.88);
    add(g, beveledBoxGeo(0.065, h * 0.72, 0.085, 0.01, 0.008), sm, [-w / 2 - 0.02, h * 0.36, 0]);
    add(g, beveledBoxGeo(0.065, h * 0.72, 0.085, 0.01, 0.008), sm, [w / 2 + 0.02, h * 0.36, 0]);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(w / 2 + 0.02, 0.036, 6, 12, Math.PI), sm);
    arch.position.set(0, h * 0.68, 0);
    arch.castShadow = true;
    g.add(arch);
  }
  const doorM = mat(0x4a2f18, 0.86);
  add(g, beveledBoxGeo(w, h * 0.72, 0.042, 0.01, 0.008), doorM, [0, h * 0.36, 0]);
  add(g, new THREE.CylinderGeometry(w / 2, w / 2, 0.042, 12, 1, false, 0, Math.PI), doorM, [0, h * 0.7, 0], [0, Math.PI / 2, Math.PI / 2]);
  // Iron strap hinges + bronze ring
  const iron = mat(0x30363c, 0.42, 0.82);
  add(g, new THREE.BoxGeometry(w * 0.78, 0.022, 0.052), iron, [-w * 0.08, h * 0.25, 0]);
  add(g, new THREE.BoxGeometry(w * 0.78, 0.022, 0.052), iron, [-w * 0.08, h * 0.52, 0]);
  add(g, new THREE.TorusGeometry(0.024, 0.006, 6, 12), mat(0xd8a846, 0.3, 0.85), [w * 0.24, h * 0.38, 0.032]);
  parent.add(g);
}

/** Curved stave-built barrel via LatheGeometry with twin riveted iron hoops */
function addBarrel(parent, pos, scale = 1) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.scale.setScalar(scale);
  const pts = [
    new THREE.Vector2(0.055, 0),
    new THREE.Vector2(0.072, 0.05),
    new THREE.Vector2(0.076, 0.11),
    new THREE.Vector2(0.072, 0.17),
    new THREE.Vector2(0.055, 0.22),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), mat(0x6e4726, 0.84));
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const hoop = mat(0x363e45, 0.38, 0.85);
  add(g, new THREE.TorusGeometry(0.073, 0.007, 6, 14), hoop, [0, 0.045, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.073, 0.007, 6, 14), hoop, [0, 0.175, 0], [Math.PI / 2, 0, 0]);
  parent.add(g);
}

/** Curved overlapping layered shingle Viking roof + optional dragon-head gable finials! */
function addVikingRoof(parent, width, depth, height, pos, roofColor = 0x8f3f2a, trimColor = 0x452c18, dragonFinials = false) {
  const g = new THREE.Group();
  g.position.set(...pos);
  const roofM = flatMat(roofColor, 0.8);
  const darkRoofM = flatMat(new THREE.Color(roofColor).multiplyScalar(0.82).getHex(), 0.84);
  const trimM = mat(trimColor, 0.85);

  const courses = 4;
  for (let side of [-1, 1]) {
    for (let c = 0; c < courses; c++) {
      const u = c / courses;
      const uNext = (c + 1) / courses;
      // Subtle concave sweeping stave-church curve!
      const z0 = side * (depth * 0.56 * (1 - u));
      const z1 = side * (depth * 0.56 * (1 - uNext));
      const y0 = Math.pow(u, 0.82) * height;
      const y1 = Math.pow(uNext, 0.82) * height;
      const segLen = Math.hypot(z0 - z1, y1 - y0) + 0.045;
      const ang = Math.atan2(y1 - y0, Math.abs(z0 - z1));
      const plank = add(
        g,
        beveledBoxGeo(width + 0.16, 0.042, segLen, 0.01, 0.008),
        c % 2 === 0 ? roofM : darkRoofM,
        [0, (y0 + y1) / 2, (z0 + z1) / 2],
        [side * ang, 0, 0],
      );
      plank.castShadow = true;
    }
    // Exposed wooden gable fascia boards
    for (const endX of [-width / 2 - 0.055, width / 2 + 0.055]) {
      const bargeLen = Math.hypot(depth * 0.56, height) + 0.08;
      const bargeAng = Math.atan2(height, depth * 0.56);
      add(g, beveledBoxGeo(0.05, 0.068, bargeLen, 0.008, 0.006), trimM, [endX, height * 0.5, side * depth * 0.28], [side * bargeAng, 0, 0]);
    }
  }

  // Heavy carved timber ridge beam
  add(g, beveledBoxGeo(width + 0.24, 0.075, 0.085, 0.018, 0.01), trimM, [0, height + 0.025, 0]);

  // Gable infill triangles matching concave curve
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-depth * 0.5, 0);
  gableShape.quadraticCurveTo(-depth * 0.18, height * 0.45, 0, height);
  gableShape.quadraticCurveTo(depth * 0.18, height * 0.45, depth * 0.5, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.06, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  gableGeo.center();
  const gableM = mat(0xd8c8a9, 0.88);
  add(g, gableGeo, gableM, [-width / 2 + 0.02, height * 0.46, 0]);
  add(g, gableGeo, gableM, [width / 2 - 0.02, height * 0.46, 0]);

  // Iconic sweeping carved dragon-head / stave gable finials!
  if (dragonFinials) {
    const finM = mat(0x52341c, 0.78);
    const goldM = mat(0xd9a841, 0.34, 0.78);
    for (const sx of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * (width / 2 + 0.04), height - 0.02, 0),
        new THREE.Vector3(sx * (width / 2 + 0.14), height + 0.09, 0),
        new THREE.Vector3(sx * (width / 2 + 0.19), height + 0.2, 0),
        new THREE.Vector3(sx * (width / 2 + 0.26), height + 0.22, 0),
      ]);
      add(g, new THREE.TubeGeometry(curve, 12, 0.024, 6, false), finM);
      add(g, new THREE.ConeGeometry(0.022, 0.065, 5), goldM, [sx * (width / 2 + 0.28), height + 0.22, 0], [0, 0, -sx * Math.PI / 2]);
    }
  }
  parent.add(g);
}

/** Billowing hanging cloth war banner */
function addBanner(parent, pos, colorHex, rotY = 0, w = 0.14, h = 0.3) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.y = rotY;
  add(g, new THREE.CylinderGeometry(0.012, 0.012, w + 0.06, 6), mat(0x8d6338, 0.78), [0, h / 2, 0.015], [0, 0, Math.PI / 2]);
  const s = new THREE.Shape();
  s.moveTo(-w / 2, h / 2);
  s.lineTo(w / 2, h / 2);
  s.lineTo(w / 2, -h * 0.28);
  s.lineTo(0, -h * 0.52);
  s.lineTo(-w / 2, -h * 0.28);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false });
  add(g, geo, mat(colorHex, 0.72), [0, 0, 0.008]);
  add(g, new THREE.BoxGeometry(w * 0.55, 0.016, 0.022), mat(0xe2bc5e, 0.35, 0.72), [0, h * 0.15, 0.012]);
  parent.add(g);
}

/** Painted wooden round shield with bronze rim & boss */
function addShield(parent, pos, rot, colorHex, radius = 0.1) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.rotation.set(...rot);
  add(g, new THREE.CylinderGeometry(radius, radius, 0.022, 14), mat(colorHex, 0.62), [0, 0, 0], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(radius, 0.012, 6, 16), mat(0x7c868e, 0.35, 0.8), [0, 0, 0]);
  add(g, new THREE.SphereGeometry(radius * 0.28, 8, 6), mat(0xd8a846, 0.28, 0.86), [0, 0, 0.008], [0, 0, 0], [1, 1, 0.6]);
  parent.add(g);
}

/** Iron brazier bowl with glowing HDR flame */
function addBrazier(parent, pos, scale = 1) {
  const g = new THREE.Group();
  g.position.set(...pos);
  g.scale.setScalar(scale);
  add(g, new THREE.CylinderGeometry(0.068, 0.036, 0.07, 8), mat(0x30363c, 0.45, 0.78), [0, 0.035, 0]);
  add(g, new THREE.SphereGeometry(0.048, 8, 6), mat(0xffc966, 0.2, 0, 0xff7700, 2.4), [0, 0.085, 0], [0, 0, 0], [1, 1.35, 1]);
  add(g, new THREE.ConeGeometry(0.028, 0.08, 6), mat(0xfff0aa, 0.15, 0, 0xffaa22, 3.0), [0, 0.135, 0]);
  parent.add(g);
}

const BUILDERS = {
  // === 1. LONGHOUSE — Grand Viking Mead Hall ===
  longhouse() {
    const g = new THREE.Group();
    stoneBase(g, 1.34, 0.14, 0x5d7d40);
    // Dressed stone foundation terrace
    add(g, beveledBoxGeo(1.06, 0.11, 0.68, 0.03, 0.015), flatMat(0x6d7475, 0.9), [0, 0.21, -0.02]);
    // Main half-timbered mead hall body
    const plaster = mat(0xe2d4b7, 0.88);
    const oak = mat(0x5e3b1f, 0.84);
    add(g, beveledBoxGeo(0.96, 0.36, 0.56, 0.02, 0.01), plaster, [0, 0.43, -0.02]);
    // Exposed timber studs & cross beams
    for (const tx of [-0.46, -0.18, 0.18, 0.46]) {
      for (const tz of [-0.305, 0.265]) {
        add(g, new THREE.BoxGeometry(0.046, 0.38, 0.042), oak, [tx, 0.43, tz]);
      }
    }
    add(g, new THREE.BoxGeometry(1.0, 0.04, 0.59), oak, [0, 0.6, -0.02]);

    // Grand curved shingle roof with dragon-head finials!
    addVikingRoof(g, 0.98, 0.66, 0.44, [0, 0.61, -0.02], 0x8f3825, 0x452b16, true);

    // Front entry porch with carved pillars & crimson banners
    add(g, beveledBoxGeo(0.38, 0.05, 0.22, 0.02, 0.008), flatMat(0x7d8485, 0.9), [0, 0.24, 0.36]);
    add(g, new THREE.CylinderGeometry(0.03, 0.036, 0.38, 8), oak, [-0.16, 0.42, 0.4]);
    add(g, new THREE.CylinderGeometry(0.03, 0.036, 0.38, 8), oak, [0.16, 0.42, 0.4]);
    addVikingRoof(g, 0.38, 0.26, 0.18, [0, 0.58, 0.35], 0x993e2a, 0x452b16, false);
    addArchedDoor(g, [0, 0.25, 0.27], 0, 0.2, 0.32, true);
    addBanner(g, [-0.26, 0.43, 0.28], 0x9c2f27, 0, 0.11, 0.24);
    addBanner(g, [0.26, 0.43, 0.28], 0x9c2f27, 0, 0.11, 0.24);

    // Cozy glowing windows all around
    addWindow(g, [-0.34, 0.45, 0.27], 0, 0.11, 0.13);
    addWindow(g, [0.34, 0.45, 0.27], 0, 0.11, 0.13);
    addWindow(g, [-0.3, 0.45, -0.31], Math.PI, 0.11, 0.13);
    addWindow(g, [0.3, 0.45, -0.31], Math.PI, 0.11, 0.13);
    addWindow(g, [0.49, 0.45, -0.02], Math.PI / 2, 0.13, 0.14);

    // Stone hearth chimney + warm hearth props
    add(g, beveledBoxGeo(0.18, 0.62, 0.18, 0.02, 0.012), flatMat(0x636b6e, 0.92), [-0.28, 0.85, -0.14]);
    add(g, beveledBoxGeo(0.24, 0.055, 0.24, 0.015, 0.01), flatMat(0x4c5357, 0.9), [-0.28, 1.18, -0.14]);
    addShield(g, [-0.495, 0.45, 0.12], [0, -Math.PI / 2, 0], 0x26597a, 0.085);
    addShield(g, [-0.495, 0.45, -0.12], [0, -Math.PI / 2, 0], 0xb23b2c, 0.085);
    addBarrel(g, [0.48, 0.17, 0.36], 0.9);
    addBarrel(g, [0.34, 0.17, 0.42], 0.82);
    addBrazier(g, [-0.24, 0.2, 0.44], 0.9);
    return g;
  },

  // === 2. FOOD SILO — Domed Round Grain Tower + Granary Barn ===
  food_silo() {
    const g = new THREE.Group();
    stoneBase(g, 1.24, 0.14, 0x6f8c46);
    const wood = mat(0x714724, 0.84);
    const plaster = mat(0xe6d8bc, 0.88);
    // Tapered stone-and-timber round grain silo (LatheGeometry!)
    const siloPts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.27, 0),
      new THREE.Vector2(0.255, 0.22),
      new THREE.Vector2(0.24, 0.62),
      new THREE.Vector2(0.26, 0.65),
      new THREE.Vector2(0.24, 0.69),
    ];
    add(g, new THREE.LatheGeometry(siloPts, 16), mat(0xa67c46, 0.84), [-0.22, 0.16, -0.12]);
    // Iron silo bands
    for (const y of [0.34, 0.52, 0.7]) {
      add(g, new THREE.TorusGeometry(0.248, 0.012, 6, 18), mat(0x3a4248, 0.42, 0.82), [-0.22, y, -0.12], [Math.PI / 2, 0, 0]);
    }
    // Curved conical thatched-copper dome cap
    const capPts = [
      new THREE.Vector2(0.31, 0),
      new THREE.Vector2(0.24, 0.14),
      new THREE.Vector2(0.11, 0.28),
      new THREE.Vector2(0.0, 0.36),
    ];
    add(g, new THREE.LatheGeometry(capPts, 16), flatMat(0xd4a23b, 0.78), [-0.22, 0.84, -0.12]);
    add(g, new THREE.SphereGeometry(0.04, 8, 8), mat(0xb88628, 0.35, 0.78), [-0.22, 1.22, -0.12]);

    // Attached gabled storehouse barn
    add(g, beveledBoxGeo(0.56, 0.1, 0.52, 0.02, 0.01), flatMat(0x73797a, 0.9), [0.18, 0.21, -0.05]);
    add(g, beveledBoxGeo(0.52, 0.34, 0.46, 0.02, 0.01), plaster, [0.18, 0.42, -0.05]);
    for (const cx of [-0.07, 0.43]) {
      for (const cz of [-0.27, 0.17]) add(g, new THREE.BoxGeometry(0.045, 0.36, 0.045), wood, [cx, 0.42, cz]);
    }
    addVikingRoof(g, 0.54, 0.5, 0.3, [0.18, 0.58, -0.05], 0xc99335, 0x4b2f19, false);
    addArchedDoor(g, [0.18, 0.24, 0.19], 0, 0.18, 0.26, false);
    addWindow(g, [0.45, 0.43, -0.05], Math.PI / 2, 0.1, 0.11);

    // Overflowing wooden apple crate, burlap grain sacks & barrels!
    add(g, beveledBoxGeo(0.24, 0.14, 0.2, 0.015, 0.008), wood, [0.22, 0.24, 0.36]);
    const appleM = mat(0xd43828, 0.36);
    for (const [ax, ay, az] of [[0.16, 0.32, 0.32], [0.24, 0.32, 0.33], [0.28, 0.32, 0.4], [0.19, 0.32, 0.4], [0.22, 0.36, 0.36]]) {
      add(g, new THREE.SphereGeometry(0.042, 8, 7), appleM, [ax, ay, az]);
    }
    add(g, new THREE.SphereGeometry(0.09, 10, 8), mat(0xc2a876, 0.94), [-0.22, 0.24, 0.34], [0, 0, 0], [1.1, 0.85, 0.95]);
    add(g, new THREE.SphereGeometry(0.075, 10, 8), mat(0xb59865, 0.94), [-0.1, 0.22, 0.38], [0, 0, 0], [1.0, 0.82, 0.92]);
    addBarrel(g, [-0.4, 0.17, 0.22], 0.92);
    return g;
  },

  // === 3. WOODCUTTER'S HUT — Forest Timber Lodge ===
  woodcutters_hut() {
    const g = new THREE.Group();
    stoneBase(g, 1.24, 0.14, 0x56743b);
    const logM = mat(0x7c502a, 0.86);
    const barkM = mat(0x52341c, 0.92);
    // Log-cabin stacked walls
    for (let i = 0; i < 6; i++) {
      add(g, beveledBoxGeo(0.68, 0.068, 0.56, 0.025, 0.012), i % 2 === 0 ? logM : mat(0x6f4623, 0.86), [-0.08, 0.21 + i * 0.064, -0.06]);
    }
    addVikingRoof(g, 0.72, 0.62, 0.34, [-0.08, 0.58, -0.06], 0x3b6e3c, 0x422a16, false);
    addArchedDoor(g, [-0.08, 0.18, 0.23], 0, 0.18, 0.28, false);
    addWindow(g, [-0.43, 0.4, -0.06], -Math.PI / 2, 0.11, 0.12);

    // Side lean-to awning protecting neatly stacked firewood logs
    add(g, new THREE.CylinderGeometry(0.026, 0.032, 0.38, 6), barkM, [0.46, 0.35, 0.14]);
    add(g, new THREE.CylinderGeometry(0.026, 0.032, 0.38, 6), barkM, [0.46, 0.35, -0.22]);
    add(g, beveledBoxGeo(0.32, 0.04, 0.46, 0.012, 0.008), flatMat(0x4b7740, 0.84), [0.36, 0.52, -0.04], [0, 0, -0.34]);
    const endM = mat(0xd8b982, 0.86);
    for (let row = 0; row < 3; row++) {
      const n = 4 - row;
      for (let k = 0; k < n; k++) {
        const z = -0.14 + (k - (n - 1) / 2) * 0.086 + 0.1;
        add(g, new THREE.CylinderGeometry(0.042, 0.042, 0.26, 8), barkM, [0.35, 0.22 + row * 0.072, z], [0, 0, Math.PI / 2]);
        add(g, new THREE.CircleGeometry(0.038, 8), endM, [0.482, 0.22 + row * 0.072, z], [0, Math.PI / 2, 0]);
      }
    }

    // Tall river-stone chimney
    add(g, beveledBoxGeo(0.18, 0.62, 0.18, 0.025, 0.012), flatMat(0x6c7374, 0.92), [-0.28, 0.72, -0.24]);
    add(g, beveledBoxGeo(0.24, 0.055, 0.24, 0.015, 0.01), flatMat(0x484f52, 0.92), [-0.28, 1.05, -0.24]);

    // Chopping stump with embedded bearded steel axe!
    add(g, new THREE.CylinderGeometry(0.11, 0.14, 0.19, 10), barkM, [-0.3, 0.26, 0.34]);
    add(g, new THREE.CircleGeometry(0.105, 10), endM, [-0.3, 0.358, 0.34], [-Math.PI / 2, 0, 0]);
    const axeHandle = add(g, new THREE.CylinderGeometry(0.012, 0.016, 0.34, 6), mat(0x9a6b3d, 0.78), [-0.24, 0.48, 0.34], [0, 0, -0.58]);
    void axeHandle;
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.09, 0.05);
    bladeShape.quadraticCurveTo(0.11, -0.02, 0.07, -0.08);
    bladeShape.lineTo(0, -0.04);
    bladeShape.closePath();
    add(g, new THREE.ExtrudeGeometry(bladeShape, { depth: 0.018, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }), mat(0xa8b6c2, 0.28, 0.88), [-0.32, 0.41, 0.33], [0, 0, -0.58]);
    addBarrel(g, [0.16, 0.17, 0.38], 0.82);
    return g;
  },

  // === 4. TRAINING CAMP — Palisade Yard, Shields, Target & Dummy ===
  training_camp() {
    const g = new THREE.Group();
    stoneBase(g, 1.28, 0.14, 0x6f7f46);
    const wood = mat(0x744b27, 0.86);
    const darkW = mat(0x4b3019, 0.88);
    // Pointed timber palisade back-wall stakes
    for (let i = 0; i < 9; i++) {
      const x = -0.48 + i * 0.12;
      const h = 0.42 + (i % 3 === 1 ? 0.08 : 0);
      add(g, new THREE.CylinderGeometry(0.048, 0.052, h, 7), i % 2 === 0 ? wood : darkW, [x, 0.16 + h / 2, -0.48]);
      add(g, new THREE.ConeGeometry(0.05, 0.12, 7), i % 2 === 0 ? wood : darkW, [x, 0.16 + h + 0.06, -0.48]);
    }
    add(g, new THREE.BoxGeometry(1.06, 0.05, 0.06), darkW, [0, 0.46, -0.44]);

    // Canvas field armory tent pavilion
    const tentGeo = extrudeShape([[-0.32, 0], [0, 0.32], [0.32, 0]], 0.44, 0.014);
    add(g, tentGeo, mat(0xd8c9a8, 0.88), [-0.24, 0.32, -0.14]);
    add(g, new THREE.BoxGeometry(0.66, 0.035, 0.46), mat(0xa8382c, 0.8), [-0.24, 0.33, -0.14], [0, 0, -0.02]);
    // Weapon rack with 3 painted shields + crossed spears
    add(g, new THREE.BoxGeometry(0.48, 0.04, 0.04), darkW, [-0.24, 0.32, 0.12]);
    addShield(g, [-0.39, 0.31, 0.15], [-0.15, 0, 0], 0xb23a2c, 0.085);
    addShield(g, [-0.24, 0.31, 0.15], [-0.15, 0, 0], 0x265d82, 0.085);
    addShield(g, [-0.09, 0.31, 0.15], [-0.15, 0, 0], 0xd49a2a, 0.085);

    // Woven straw archery target with red bullseye & 2 stuck arrows
    const tx = 0.34;
    const tz = -0.14;
    add(g, new THREE.CylinderGeometry(0.018, 0.022, 0.44, 6), darkW, [tx - 0.1, 0.35, tz - 0.04], [0.24, 0, -0.18]);
    add(g, new THREE.CylinderGeometry(0.018, 0.022, 0.44, 6), darkW, [tx + 0.1, 0.35, tz - 0.04], [0.24, 0, 0.18]);
    add(g, new THREE.CylinderGeometry(0.18, 0.18, 0.06, 16), mat(0xdab874, 0.92), [tx, 0.44, tz], [Math.PI / 2 - 0.15, 0, 0]);
    add(g, new THREE.CylinderGeometry(0.12, 0.12, 0.066, 16), mat(0xf4efe2, 0.88), [tx, 0.44, tz + 0.002], [Math.PI / 2 - 0.15, 0, 0]);
    add(g, new THREE.CylinderGeometry(0.06, 0.06, 0.072, 16), mat(0xc42d27, 0.8), [tx, 0.44, tz + 0.004], [Math.PI / 2 - 0.15, 0, 0]);
    add(g, new THREE.CylinderGeometry(0.007, 0.007, 0.24, 5), wood, [tx + 0.02, 0.47, tz + 0.12], [Math.PI / 2 - 0.2, 0.1, 0]);
    add(g, new THREE.CylinderGeometry(0.007, 0.007, 0.24, 5), wood, [tx - 0.04, 0.41, tz + 0.11], [Math.PI / 2 - 0.12, -0.15, 0]);

    // Wooden sparring dummy with practice sword arm
    add(g, new THREE.CylinderGeometry(0.04, 0.06, 0.44, 8), darkW, [0.28, 0.38, 0.32]);
    add(g, new THREE.CylinderGeometry(0.03, 0.03, 0.36, 6), wood, [0.28, 0.46, 0.32], [0, 0, Math.PI / 2]);
    add(g, new THREE.SphereGeometry(0.085, 10, 8), mat(0xc6a572, 0.9), [0.28, 0.62, 0.32]);
    add(g, new THREE.BoxGeometry(0.18, 0.2, 0.09), mat(0x9a3629, 0.84), [0.28, 0.45, 0.32]);
    addBanner(g, [0.46, 0.68, -0.34], 0x265d82, 0, 0.12, 0.28);
    add(g, new THREE.CylinderGeometry(0.015, 0.02, 0.72, 6), darkW, [0.46, 0.5, -0.34]);
    return g;
  },

  // === 5. DEFENSE TOWER — Bad North Battered Stone Watchtower ===
  defense_tower() {
    const g = new THREE.Group();
    stoneBase(g, 1.24, 0.14, 0x5d7a42);
    const stone = flatMat(0x7c8488, 0.9);
    const stoneDark = flatMat(0x555e64, 0.92);
    const timber = mat(0x5d3b20, 0.84);
    // Tapered battered ashlar keep shaft (LatheGeometry!)
    const towerPts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.39, 0),
      new THREE.Vector2(0.35, 0.14),
      new THREE.Vector2(0.28, 0.72),
      new THREE.Vector2(0.3, 0.76),
    ];
    add(g, new THREE.LatheGeometry(towerPts, 8), stone, [0, 0.16, 0]);
    // Corner rusticated stone quoins
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      for (let q = 0; q < 4; q++) {
        const y = 0.28 + q * 0.15;
        const r = 0.32 - q * 0.016;
        add(g, beveledBoxGeo(0.085, 0.09, 0.085, 0.01, 0.008), stoneDark, [Math.cos(a) * r, y, Math.sin(a) * r], [0, a, 0]);
      }
    }
    // Overhanging wooden hoarding & crenellated battlements!
    add(g, beveledBoxGeo(0.76, 0.12, 0.76, 0.03, 0.014), timber, [0, 0.94, 0]);
    add(g, beveledBoxGeo(0.8, 0.055, 0.8, 0.02, 0.01), stoneDark, [0, 1.02, 0]);
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2;
      const sideG = new THREE.Group();
      sideG.rotation.y = a;
      for (const mx of [-0.28, 0, 0.28]) {
        add(sideG, beveledBoxGeo(0.14, 0.14, 0.09, 0.015, 0.01), stone, [mx, 1.11, 0.35]);
      }
      addShield(sideG, [0, 0.95, 0.4], [0, 0, 0], s % 2 === 0 ? 0xa8382c : 0x265d82, 0.082);
      g.add(sideG);
    }
    // Steep pyramidal slate spire with bronze finial
    add(g, new THREE.CylinderGeometry(0.02, 0.46, 0.44, 4), flatMat(0x2d485b, 0.78), [0, 1.32, 0], [0, Math.PI / 4, 0]);
    add(g, new THREE.SphereGeometry(0.045, 8, 8), mat(0xdfa83b, 0.28, 0.85), [0, 1.56, 0]);
    add(g, new THREE.ConeGeometry(0.025, 0.16, 6), mat(0xdfa83b, 0.28, 0.85), [0, 1.66, 0]);

    // Arched fortified door + glowing arrow slits + corner brazier
    addArchedDoor(g, [0, 0.19, 0.34], 0, 0.2, 0.3, true);
    addWindow(g, [0, 0.64, 0.28], 0, 0.06, 0.16, 0xffa833);
    addWindow(g, [0.28, 0.64, 0], Math.PI / 2, 0.06, 0.16, 0xffa833);
    addWindow(g, [-0.28, 0.64, 0], -Math.PI / 2, 0.06, 0.16, 0xffa833);
    addBrazier(g, [0.36, 1.04, 0.36], 0.85);
    addBrazier(g, [-0.36, 1.04, -0.36], 0.85);
    return g;
  },

  // === 6. RUNESTONE — Carved Glowing Elder Futhark Monolith ===
  runestone() {
    const g = new THREE.Group();
    stoneBase(g, 1.1, 0.14, 0x4f703d, true);
    // Stepped ancient carved plinth
    add(g, new THREE.CylinderGeometry(0.42, 0.48, 0.1, 8), flatMat(0x5b646a, 0.9), [0, 0.22, 0]);
    // Sculpted asymmetrical tapered monolith slab (ExtrudeGeometry!)
    const slabGeo = extrudeShape([
      [-0.24, -0.46],
      [0.24, -0.46],
      [0.29, 0.06],
      [0.14, 0.42],
      [-0.02, 0.56],
      [-0.2, 0.34],
      [-0.28, -0.04],
    ], 0.17, 0.024);
    add(g, slabGeo, flatMat(0x636f78, 0.88), [0, 0.72, 0], [0, 0.08, -0.03]);

    // Deep glowing cyan Elder Futhark rune channels!
    const runeM = mat(0x7eeeff, 0.18, 0.08, 0x16b8f2, 2.4);
    const addRuneSeg = (p1, p2, z = 0.1) => {
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const ang = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]) - Math.PI / 2;
      add(g, new THREE.BoxGeometry(0.024, len, 0.026), runeM, [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, z], [0, 0.08, ang]);
    };
    addRuneSeg([0, 0.45], [0, 1.04]);
    addRuneSeg([0, 0.96], [0.13, 0.86]);
    addRuneSeg([0, 0.82], [-0.14, 0.72]);
    addRuneSeg([0, 0.72], [0.13, 0.62]);
    addRuneSeg([0, 0.56], [-0.11, 0.48]);
    // Back-side rune glow
    addRuneSeg([0, 0.48], [0, 1.0], -0.1);
    addRuneSeg([0, 0.86], [-0.12, 0.74], -0.1);

    // Carved bronze serpentine border arc & glowing base crystal shards
    add(g, new THREE.TorusGeometry(0.24, 0.014, 6, 20, Math.PI * 1.15), mat(0xc49a45, 0.34, 0.8), [0, 0.76, 0.098], [0, 0.08, Math.PI * 0.92]);
    const crysM = mat(0x6ee7ff, 0.2, 0.1, 0x0ea5e9, 1.8);
    for (const [cx, cz, s, r] of [[-0.26, 0.2, 1, 0.2], [0.27, 0.16, 0.85, -0.3], [0.22, -0.22, 0.72, 0.4]]) {
      add(g, new THREE.ConeGeometry(0.05 * s, 0.2 * s, 5), crysM, [cx, 0.34, cz], [r, 0, -r]);
    }
    addBrazier(g, [-0.34, 0.26, 0.26], 0.72);
    addBrazier(g, [0.34, 0.26, 0.26], 0.72);
    return g;
  },

  // === 7. FORTRESS — Monumental 4-Turret Jarl's Stone Citadel ===
  fortress() {
    const g = new THREE.Group();
    stoneBase(g, 1.46, 0.16, 0x56713d, true);
    const stone = flatMat(0x7c8489, 0.88);
    const dark = flatMat(0x525a60, 0.92);
    const slate = flatMat(0x2a4558, 0.78);

    // Thick beveled outer curtain walls
    add(g, beveledBoxGeo(0.92, 0.44, 0.92, 0.04, 0.016), stone, [0, 0.41, 0]);
    // Wall-walk battlements
    for (let s = 0; s < 4; s++) {
      const sg = new THREE.Group();
      sg.rotation.y = (s * Math.PI) / 2;
      for (const x of [-0.22, 0, 0.22]) {
        add(sg, beveledBoxGeo(0.11, 0.1, 0.08, 0.01, 0.008), dark, [x, 0.67, 0.43]);
      }
      g.add(sg);
    }

    // 4 Corner drum turrets with flared machicolations & slate spires!
    const turretPts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.21, 0),
      new THREE.Vector2(0.18, 0.46),
      new THREE.Vector2(0.22, 0.52),
      new THREE.Vector2(0.22, 0.58),
    ];
    for (const [tx, tz] of [[-0.44, -0.44], [0.44, -0.44], [-0.44, 0.44], [0.44, 0.44]]) {
      add(g, new THREE.LatheGeometry(turretPts, 10), stone, [tx, 0.19, tz]);
      add(g, new THREE.ConeGeometry(0.26, 0.34, 10), slate, [tx, 0.93, tz]);
      add(g, new THREE.SphereGeometry(0.032, 6, 6), mat(0xdca83b, 0.3, 0.85), [tx, 1.11, tz]);
    }

    // Soaring central jarl's keep with curved Viking dragon roof!
    add(g, beveledBoxGeo(0.56, 0.58, 0.52, 0.03, 0.014), dark, [0, 0.82, -0.04]);
    addVikingRoof(g, 0.6, 0.56, 0.34, [0, 1.1, -0.04], 0x264b64, 0x452b16, true);
    addWindow(g, [-0.14, 0.92, 0.23], 0, 0.08, 0.14, 0xffaa33);
    addWindow(g, [0.14, 0.92, 0.23], 0, 0.08, 0.14, 0xffaa33);
    addWindow(g, [0, 0.92, -0.31], Math.PI, 0.08, 0.14, 0xffaa33);

    // Grand oak gatehouse with iron portcullis bars, banners & braziers!
    addArchedDoor(g, [0, 0.2, 0.46], 0, 0.26, 0.36, true);
    for (const bx of [-0.07, 0, 0.07]) {
      add(g, new THREE.BoxGeometry(0.014, 0.26, 0.055), mat(0x272e35, 0.45, 0.85), [bx, 0.33, 0.47]);
    }
    addBanner(g, [-0.26, 0.48, 0.49], 0xa62f26, 0, 0.12, 0.26);
    addBanner(g, [0.26, 0.48, 0.49], 0xa62f26, 0, 0.12, 0.26);
    addBrazier(g, [-0.24, 0.22, 0.58], 0.85);
    addBrazier(g, [0.24, 0.22, 0.58], 0.85);
    return g;
  },

  // === 8. FORGE — Master Smithy, Hearth Furnace & Horned Anvil ===
  forge() {
    const g = new THREE.Group();
    stoneBase(g, 1.38, 0.15, 0x5c6852, true);
    const stone = flatMat(0x525a60, 0.9);
    const oak = mat(0x5e3b1f, 0.84);
    const iron = mat(0x3a424a, 0.36, 0.86);

    // Huge domed stone hearth furnace with blazing white-orange coal core!
    add(g, beveledBoxGeo(0.56, 0.34, 0.46, 0.04, 0.016), stone, [-0.14, 0.36, -0.18]);
    add(g, beveledBoxGeo(0.32, 0.58, 0.3, 0.03, 0.014), flatMat(0x3f474d, 0.92), [-0.14, 0.78, -0.22]);
    add(g, beveledBoxGeo(0.4, 0.06, 0.36, 0.015, 0.01), stone, [-0.14, 1.09, -0.22]);
    // Blazing molten hearth mouth
    add(g, new THREE.BoxGeometry(0.28, 0.18, 0.08), mat(0xffa73b, 0.15, 0, 0xff5a00, 2.8), [-0.14, 0.36, 0.04]);
    add(g, new THREE.SphereGeometry(0.08, 8, 6), mat(0xfff0aa, 0.1, 0, 0xff9d00, 3.2), [-0.14, 0.34, 0.08], [0, 0, 0], [1.2, 0.8, 0.7]);

    // Open-air timber forge pavilion roof
    for (const [px, pz] of [[-0.44, 0.34], [0.42, 0.34], [0.42, -0.34]]) {
      add(g, new THREE.CylinderGeometry(0.036, 0.044, 0.54, 7), oak, [px, 0.46, pz]);
    }
    addVikingRoof(g, 0.94, 0.76, 0.28, [0, 0.71, 0], 0x5c3626, 0x3b2414, false);

    // Sculpted horned steel anvil (ExtrudeGeometry!) on thick iron-bound oak stump
    add(g, new THREE.CylinderGeometry(0.14, 0.16, 0.22, 10), oak, [0.16, 0.29, 0.2]);
    add(g, new THREE.TorusGeometry(0.146, 0.01, 6, 14), iron, [0.16, 0.32, 0.2], [Math.PI / 2, 0, 0]);
    const anvilGeo = extrudeShape([
      [-0.14, -0.06],
      [0.14, -0.06],
      [0.09, 0.0],
      [0.14, 0.06],
      [0.24, 0.1],
      [0.12, 0.13],
      [-0.16, 0.13],
      [-0.16, 0.06],
      [-0.09, 0.0],
    ], 0.1, 0.008);
    add(g, anvilGeo, iron, [0.16, 0.46, 0.2], [0, 0.3, 0]);
    // Glowing hot steel blade resting on anvil
    add(g, new THREE.BoxGeometry(0.24, 0.02, 0.045), mat(0xffa94d, 0.25, 0.4, 0xff5a00, 2.4), [0.14, 0.535, 0.2], [0, -0.25, 0]);

    // Leather bellows beside furnace + quenching barrel with steel water
    add(g, new THREE.ConeGeometry(0.11, 0.24, 6), mat(0x7c4829, 0.82), [0.24, 0.3, -0.14], [0, 0, Math.PI / 2]);
    addBarrel(g, [-0.32, 0.19, 0.28], 1.05);
    add(g, new THREE.CircleGeometry(0.068, 12), mat(0x3b86a8, 0.18, 0.3), [-0.32, 0.425, 0.28], [-Math.PI / 2, 0, 0]);
    return g;
  },

  // === 9. MENHIR — Mystical Standing Stone Circle & Floating Astrolabe ===
  menhir() {
    const g = new THREE.Group();
    stoneBase(g, 1.44, 0.15, 0x4b6e44, true);
    const dais = flatMat(0x525c62, 0.9);
    add(g, new THREE.CylinderGeometry(0.56, 0.62, 0.08, 10), dais, [0, 0.22, 0]);
    const runeM = mat(0x7eeeff, 0.16, 0.05, 0x0ea5e9, 2.4);
    const goldM = mat(0xdcb04c, 0.3, 0.84);

    // 5 asymmetrical leaning carved obelisks with beveled faces & glowing rune veins!
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.2;
      const r = 0.42;
      const h = 0.58 + (i % 3) * 0.14;
      const og = new THREE.Group();
      og.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r);
      og.rotation.set((seeded(i * 11) - 0.5) * 0.18, -a, (seeded(i * 7) - 0.5) * 0.18);
      const obGeo = extrudeShape([
        [-0.095, -h / 2],
        [0.095, -h / 2],
        [0.072, h * 0.36],
        [0, h * 0.52],
        [-0.078, h * 0.34],
      ], 0.085, 0.014);
      add(og, obGeo, flatMat(0x616d75, 0.88), [0, h / 2, 0]);
      add(og, new THREE.BoxGeometry(0.02, h * 0.6, 0.115), runeM, [0, h * 0.48, 0]);
      add(og, new THREE.BoxGeometry(0.09, 0.018, 0.115), runeM, [0, h * 0.62, 0]);
      g.add(og);
    }

    // Glowing inlaid circle on stone dais
    add(g, new THREE.TorusGeometry(0.28, 0.012, 6, 28), runeM, [0, 0.264, 0], [Math.PI / 2, 0, 0]);
    // Levitating faceted runic crystal surrounded by twin bronze astrolabe rings!
    add(g, new THREE.OctahedronGeometry(0.145, 0), mat(0x9ff4ff, 0.12, 0.15, 0x0ea5e9, 2.5), [0, 0.62, 0], [0.3, 0.6, 0.1]);
    add(g, new THREE.TorusGeometry(0.24, 0.012, 8, 28), goldM, [0, 0.62, 0], [0.55, 0.2, 0.35]);
    add(g, new THREE.TorusGeometry(0.3, 0.01, 8, 28), goldM, [0, 0.62, 0], [-0.45, 0.6, -0.25]);
    return g;
  },

  // === 10. ALTAR OF KINGS — Royal Gilded Baldachin Coronation Shrine ===
  altar_of_kings() {
    const g = new THREE.Group();
    stoneBase(g, 1.48, 0.16, 0x5c7246, true);
    const marble = flatMat(0xd6d2c6, 0.66, 0.08);
    const gold = mat(0xe2b144, 0.26, 0.88);
    const crimson = mat(0x98292b, 0.72);

    // Grand two-tier octagonal marble dais with gilded rim & 4 stairways
    add(g, new THREE.CylinderGeometry(0.56, 0.62, 0.11, 8), marble, [0, 0.24, 0]);
    add(g, new THREE.TorusGeometry(0.57, 0.015, 6, 8), gold, [0, 0.295, 0], [Math.PI / 2, 0, Math.PI / 8]);
    add(g, new THREE.CylinderGeometry(0.38, 0.42, 0.1, 8), marble, [0, 0.34, 0]);
    for (let s = 0; s < 4; s++) {
      const sg = new THREE.Group();
      sg.rotation.y = (s * Math.PI) / 2;
      add(sg, beveledBoxGeo(0.26, 0.08, 0.18, 0.012, 0.008), marble, [0, 0.22, 0.56]);
      add(sg, new THREE.BoxGeometry(0.16, 0.02, 0.36), crimson, [0, 0.295, 0.44]);
      g.add(sg);
    }

    // 4 Fluted gilded marble columns supporting an arched ribbed royal baldachin!
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const cx = Math.cos(a) * 0.31;
      const cz = Math.sin(a) * 0.31;
      add(g, new THREE.CylinderGeometry(0.055, 0.068, 0.08, 8), gold, [cx, 0.43, cz]);
      add(g, new THREE.CylinderGeometry(0.044, 0.048, 0.48, 10), marble, [cx, 0.71, cz]);
      add(g, new THREE.CylinderGeometry(0.068, 0.052, 0.07, 8), gold, [cx, 0.97, cz]);
      // Curved ribbed dome arch rising to the crown spire
      const arch = new THREE.CatmullRomCurve3([
        new THREE.Vector3(cx, 1.0, cz),
        new THREE.Vector3(cx * 0.62, 1.24, cz * 0.62),
        new THREE.Vector3(0, 1.36, 0),
      ]);
      add(g, new THREE.TubeGeometry(arch, 12, 0.024, 6, false), gold);
    }
    // Soaring sculpted dome cap
    const domePts = [
      new THREE.Vector2(0.38, 0),
      new THREE.Vector2(0.32, 0.14),
      new THREE.Vector2(0.18, 0.28),
      new THREE.Vector2(0.0, 0.36),
    ];
    add(g, new THREE.LatheGeometry(domePts, 8), crimson, [0, 0.99, 0], [0, Math.PI / 8, 0]);
    add(g, new THREE.SphereGeometry(0.06, 10, 10), gold, [0, 1.38, 0]);
    add(g, new THREE.ConeGeometry(0.036, 0.18, 6), gold, [0, 1.5, 0]);

    // Central glowing royal crown relic & 2 flanking burning golden braziers
    add(g, beveledBoxGeo(0.24, 0.22, 0.2, 0.02, 0.01), flatMat(0x636b70, 0.85), [0, 0.49, 0]);
    add(g, new THREE.TorusGeometry(0.095, 0.022, 8, 16), mat(0xffd56a, 0.2, 0.92, 0xffaa00, 1.5), [0, 0.72, 0], [Math.PI / 2, 0, 0]);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      add(g, new THREE.ConeGeometry(0.026, 0.08, 4), mat(0xffe184, 0.18, 0.9, 0xffaa00, 1.8), [Math.cos(a) * 0.09, 0.78, Math.sin(a) * 0.09]);
    }
    addBrazier(g, [-0.46, 0.29, 0.24], 0.88);
    addBrazier(g, [0.46, 0.29, 0.24], 0.88);
    return g;
  },

  // === 11. CREATURE: WOLF — Sleek Crouching Nordic Dire Wolf ===
  creature_wolf() {
    const g = new THREE.Group();
    const furDark = flatMat(0x4b5563, 0.88);
    const furMid = flatMat(0x6b7685, 0.86);
    const furLight = flatMat(0xcbd5e1, 0.84);
    const eyeM = mat(0xfbbf24, 0.2, 0, 0xff9500, 2.4);

    // Subtle rocky turf base
    add(g, new THREE.CylinderGeometry(0.42, 0.48, 0.09, 14), flatMat(0x4f6840, 0.9), [0, 0.045, 0]);

    // Sculpted arched canine torso via LatheGeometry (deep ribcage -> slim waist!)
    const bodyPts = [
      new THREE.Vector2(0.01, -0.32),
      new THREE.Vector2(0.11, -0.26),
      new THREE.Vector2(0.125, -0.1),
      new THREE.Vector2(0.145, 0.1),
      new THREE.Vector2(0.17, 0.24),
      new THREE.Vector2(0.09, 0.34),
      new THREE.Vector2(0.01, 0.36),
    ];
    add(g, new THREE.LatheGeometry(bodyPts, 10), furMid, [0, 0.36, -0.02], [Math.PI / 2 - 0.1, 0, 0], [0.85, 1, 1.05]);

    // Layered silver-grey shaggy shoulder & chest ruff
    add(g, rockGeo(0.18, 71, 0.95, 0.9, 1.05), furLight, [0, 0.42, 0.18], [0.2, 0, 0]);
    // Muscular neck & sculpted narrow snout
    add(g, new THREE.CylinderGeometry(0.09, 0.135, 0.22, 9), furMid, [0, 0.5, 0.29], [0.7, 0, 0]);
    add(g, rockGeo(0.11, 31, 0.88, 0.82, 1.08), furDark, [0, 0.58, 0.38]);
    add(g, new THREE.CylinderGeometry(0.032, 0.072, 0.18, 8), furLight, [0, 0.54, 0.5], [Math.PI / 2 + 0.1, 0, 0]);
    add(g, new THREE.SphereGeometry(0.026, 8, 8), mat(0x181c20, 0.3), [0, 0.54, 0.59]);
    // Glowing amber predator eyes & sharp swept ears
    add(g, new THREE.SphereGeometry(0.022, 8, 8), eyeM, [-0.056, 0.61, 0.45]);
    add(g, new THREE.SphereGeometry(0.022, 8, 8), eyeM, [0.056, 0.61, 0.45]);
    add(g, new THREE.ConeGeometry(0.038, 0.13, 5), furDark, [-0.068, 0.7, 0.35], [-0.25, 0, 0.22]);
    add(g, new THREE.ConeGeometry(0.038, 0.13, 5), furDark, [0.068, 0.7, 0.35], [-0.25, 0, -0.22]);

    // 4 Articulated prowling legs with paws
    for (const [lx, lz, angX] of [[-0.1, 0.22, -0.18], [0.1, 0.22, 0.14], [-0.1, -0.22, 0.22], [0.1, -0.22, -0.12]]) {
      add(g, new THREE.CylinderGeometry(0.042, 0.062, 0.22, 7), furDark, [lx, 0.26, lz], [angX, 0, 0]);
      add(g, new THREE.CylinderGeometry(0.034, 0.04, 0.18, 7), furLight, [lx, 0.14, lz - angX * 0.12], [-angX * 0.6, 0, 0]);
      add(g, beveledBoxGeo(0.075, 0.04, 0.11, 0.02, 0.008), furDark, [lx, 0.09, lz + 0.03]);
    }
    // Thick sweeping bushy curved tail via TubeGeometry
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.37, -0.32),
      new THREE.Vector3(0, 0.42, -0.48),
      new THREE.Vector3(0.06, 0.31, -0.6),
      new THREE.Vector3(0.1, 0.26, -0.68),
    ]);
    add(g, new THREE.TubeGeometry(tailCurve, 10, 0.056, 7, false), furDark);
    return g;
  },

  // === 12. CREATURE: BROWN BEAR — Massive Hulking Grizzly ===
  creature_brown_bear() {
    const g = new THREE.Group();
    const furDark = flatMat(0x4a2e1b, 0.9);
    const furMid = flatMat(0x6b4226, 0.88);
    const muzzleM = flatMat(0x9b724c, 0.86);
    add(g, new THREE.CylinderGeometry(0.48, 0.54, 0.09, 14), flatMat(0x4f6840, 0.9), [0, 0.045, 0]);

    // Heavy broad-shouldered hulking barrel body + grizzly dorsal hump!
    const bodyPts = [
      new THREE.Vector2(0.01, -0.36),
      new THREE.Vector2(0.22, -0.26),
      new THREE.Vector2(0.25, -0.05),
      new THREE.Vector2(0.28, 0.18),
      new THREE.Vector2(0.2, 0.36),
      new THREE.Vector2(0.01, 0.4),
    ];
    add(g, new THREE.LatheGeometry(bodyPts, 10), furMid, [0, 0.42, -0.02], [Math.PI / 2 - 0.06, 0, 0], [0.95, 1, 1.05]);
    add(g, rockGeo(0.23, 88, 1.15, 0.92, 0.98), furDark, [0, 0.56, 0.14]);

    // Massive rounded grizzly head + pale broad snout + small round ears
    add(g, rockGeo(0.19, 44, 1.08, 0.94, 0.98), furMid, [0, 0.58, 0.4]);
    add(g, new THREE.CylinderGeometry(0.068, 0.11, 0.16, 9), muzzleM, [0, 0.52, 0.56], [Math.PI / 2 + 0.08, 0, 0]);
    add(g, new THREE.SphereGeometry(0.042, 8, 8), mat(0x161210, 0.32), [0, 0.535, 0.64]);
    add(g, new THREE.SphereGeometry(0.055, 8, 7), furDark, [-0.14, 0.72, 0.35], [0, 0, 0], [1, 1, 0.6]);
    add(g, new THREE.SphereGeometry(0.055, 8, 7), furDark, [0.14, 0.72, 0.35], [0, 0, 0], [1, 1, 0.6]);
    add(g, new THREE.SphereGeometry(0.022, 8, 8), mat(0xfbbf24, 0.2, 0, 0xd97706, 1.6), [-0.075, 0.62, 0.52]);
    add(g, new THREE.SphereGeometry(0.022, 8, 8), mat(0xfbbf24, 0.2, 0, 0xd97706, 1.6), [0.075, 0.62, 0.52]);

    // 4 Heavy pillar-like legs with splayed clawed paws
    for (const [lx, lz] of [[-0.17, 0.22], [0.17, 0.22], [-0.18, -0.22], [0.18, -0.22]]) {
      add(g, new THREE.CylinderGeometry(0.088, 0.11, 0.34, 8), furDark, [lx, 0.24, lz]);
      add(g, beveledBoxGeo(0.16, 0.065, 0.19, 0.03, 0.012), furDark, [lx, 0.1, lz + 0.04]);
      for (const cx of [-0.045, 0, 0.045]) {
        add(g, new THREE.ConeGeometry(0.012, 0.045, 4), mat(0xd8ceb8, 0.5), [lx + cx, 0.095, lz + 0.14], [Math.PI / 2, 0, 0]);
      }
    }
    add(g, new THREE.SphereGeometry(0.075, 7, 7), furDark, [0, 0.38, -0.38]);
    return g;
  },

  // === 13. CREATURE: DRAUGR — Armored Risen Norse Warrior ===
  creature_draugr() {
    const g = new THREE.Group();
    const armor = mat(0x3a4854, 0.42, 0.72);
    const bronze = mat(0x8c703c, 0.42, 0.76);
    const bone = mat(0xc8cec9, 0.78);
    const skin = flatMat(0x4b6a7a, 0.8);
    const glow = mat(0x8ff3ff, 0.14, 0.08, 0x0ea5e9, 2.8);
    const cape = mat(0x283645, 0.9);
    add(g, new THREE.CylinderGeometry(0.42, 0.48, 0.09, 14), flatMat(0x43525c, 0.9), [0, 0.045, 0]);

    // Stance legs & iron greaves
    add(g, new THREE.CylinderGeometry(0.065, 0.055, 0.36, 7), armor, [-0.11, 0.25, 0.04], [-0.15, 0, 0.06]);
    add(g, new THREE.CylinderGeometry(0.065, 0.055, 0.36, 7), armor, [0.11, 0.25, -0.04], [0.18, 0, -0.06]);
    // Armored torso + tattered loincloth + skeletal ribcage straps!
    add(g, beveledBoxGeo(0.32, 0.4, 0.2, 0.04, 0.014), armor, [0, 0.6, 0]);
    for (const ry of [0.54, 0.61, 0.68]) {
      add(g, new THREE.TorusGeometry(0.11, 0.012, 5, 10, Math.PI), bone, [0, ry, 0.035], [0.1, 0, 0]);
    }
    // Broad horned pauldrons + ragged flowing cape
    add(g, new THREE.SphereGeometry(0.115, 8, 7), bronze, [-0.23, 0.74, 0]);
    add(g, new THREE.SphereGeometry(0.115, 8, 7), bronze, [0.23, 0.74, 0]);
    add(g, extrudeShape([[-0.22, 0.3], [0.22, 0.3], [0.28, -0.34], [0.06, -0.24], [-0.1, -0.36], [-0.26, -0.24]], 0.03, 0.006), cape, [0, 0.5, -0.14], [0.18, 0, 0]);

    // Skull-visored horned bronze helmet + piercing cyan eye-slits!
    add(g, new THREE.SphereGeometry(0.115, 10, 8), skin, [0, 0.9, 0.02]);
    add(g, new THREE.CylinderGeometry(0.125, 0.132, 0.12, 10), armor, [0, 0.95, 0.01]);
    add(g, new THREE.BoxGeometry(0.045, 0.022, 0.04), glow, [-0.045, 0.89, 0.11]);
    add(g, new THREE.BoxGeometry(0.045, 0.022, 0.04), glow, [0.045, 0.89, 0.11]);
    for (const sx of [-1, 1]) {
      const hCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.11, 0.96, 0.02),
        new THREE.Vector3(sx * 0.22, 1.02, 0.04),
        new THREE.Vector3(sx * 0.24, 1.16, 0.02),
      ]);
      add(g, new THREE.TubeGeometry(hCurve, 8, 0.022, 6, false), bone);
    }

    // Notched frost-rune greatsword!
    const swG = new THREE.Group();
    swG.position.set(0.32, 0.56, 0.1);
    swG.rotation.set(0.32, 0, -0.28);
    add(swG, new THREE.BoxGeometry(0.18, 0.032, 0.045), bronze, [0, 0.06, 0]);
    add(swG, new THREE.CylinderGeometry(0.02, 0.024, 0.18, 6), mat(0x3a2515, 0.85), [0, -0.05, 0]);
    const bladeGeo = extrudeShape([
      [-0.042, 0],
      [0.042, 0],
      [0.045, 0.24],
      [0.02, 0.3],
      [0.048, 0.38],
      [0, 0.62],
      [-0.048, 0.4],
      [-0.032, 0.18],
    ], 0.018, 0.005);
    add(swG, bladeGeo, mat(0x88b4cc, 0.25, 0.86, 0x0ea5e9, 0.9), [0, 0.38, 0]);
    g.add(swG);

    // Battered round Norse shield
    addShield(g, [-0.28, 0.56, 0.14], [0, -0.35, 0.1], 0x3b4d5a, 0.19);
    return g;
  },

  // === 14. CREATURE: FALLEN VALKYRIE — Iconic Winged Mythic Boss ===
  creature_fallen_valkyrie() {
    const g = new THREE.Group();
    const gold = mat(0xe6b546, 0.24, 0.88);
    const steel = mat(0xc2ced8, 0.28, 0.82);
    const crimson = mat(0x8f242b, 0.68);
    const featherLight = mat(0xeef4f8, 0.62);
    const featherDark = mat(0x414f5c, 0.68);
    const glow = mat(0xfff1a8, 0.15, 0.1, 0xffaa00, 2.8);

    // Swirling stone cloud plinth
    add(g, new THREE.CylinderGeometry(0.46, 0.54, 0.09, 16), flatMat(0x56626c, 0.88), [0, 0.045, 0]);

    // Armored hovering pose
    add(g, new THREE.CylinderGeometry(0.055, 0.042, 0.36, 8), steel, [-0.08, 0.34, 0.02], [0.22, 0, 0.05]);
    add(g, new THREE.CylinderGeometry(0.055, 0.042, 0.36, 8), steel, [0.08, 0.38, -0.02], [0.35, 0, -0.05]);
    // Flowing crimson armored skirt + sculpted gilded cuirass
    add(g, new THREE.CylinderGeometry(0.14, 0.26, 0.34, 10), crimson, [0, 0.52, -0.02], [0.1, 0, 0]);
    add(g, beveledBoxGeo(0.28, 0.32, 0.18, 0.05, 0.015), gold, [0, 0.78, 0]);
    add(g, new THREE.SphereGeometry(0.09, 9, 8), gold, [-0.19, 0.9, 0]);
    add(g, new THREE.SphereGeometry(0.09, 9, 8), gold, [0.19, 0.9, 0]);

    // Winged Valkyrie helm + glowing visor + floating golden halo!
    add(g, new THREE.SphereGeometry(0.105, 10, 8), steel, [0, 1.04, 0.02]);
    add(g, new THREE.BoxGeometry(0.09, 0.026, 0.03), glow, [0, 1.04, 0.115]);
    const hWingGeo = extrudeShape([[0, 0], [0.16, 0.12], [0.12, 0.2], [0.0, 0.08]], 0.018, 0.004);
    add(g, hWingGeo, gold, [-0.13, 1.12, -0.01], [0, 0, 0.18], [-1, 1, 1]);
    add(g, hWingGeo, gold, [0.13, 1.12, -0.01], [0, 0, -0.18]);
    add(g, new THREE.TorusGeometry(0.2, 0.014, 8, 28), glow, [0, 1.24, -0.04], [Math.PI / 2 - 0.18, 0, 0]);

    // HUGE articulated multi-layered FEATHERED WINGS (7 individual sculpted feathers per wing!)
    const featherGeo = extrudeShape([[0, -0.03], [0.22, -0.015], [0.36, 0.02], [0.18, 0.055], [0, 0.03]], 0.018, 0.005);
    for (const side of [-1, 1]) {
      const wg = new THREE.Group();
      wg.position.set(side * 0.12, 0.88, -0.11);
      wg.rotation.y = side * -0.42;
      // Sweeping golden bone wing spar
      const spar = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.26, 0.22, -0.04),
        new THREE.Vector3(side * 0.56, 0.34, -0.1),
      ]);
      add(wg, new THREE.TubeGeometry(spar, 10, 0.026, 6, false), gold);
      for (let f = 0; f < 7; f++) {
        const u = f / 6;
        const fx = side * (0.08 + u * 0.44);
        const fy = 0.06 + Math.sin(u * Math.PI * 0.72) * 0.26;
        const lenScale = 0.72 + u * 0.65;
        const fm = f >= 4 ? featherDark : featherLight;
        add(wg, featherGeo, fm, [fx, fy, -u * 0.08], [0, 0, side * (-0.9 + u * 0.55)], [side * lenScale, 1.1, 1]);
      }
      g.add(wg);
    }

    // Long radiant spear with blazing golden tip!
    add(g, new THREE.CylinderGeometry(0.016, 0.018, 1.38, 6), gold, [0.34, 0.84, 0.08], [0.22, 0, -0.22]);
    add(g, new THREE.ConeGeometry(0.048, 0.26, 5), glow, [0.49, 1.48, 0.24], [0.22, 0, -0.22]);
    return g;
  },

  // === 15. RESOURCE: LORE / STONE — Ancient Glowing Rune Outcrop ===
  resource_lore() {
    const g = new THREE.Group();
    add(g, new THREE.CylinderGeometry(0.42, 0.48, 0.1, 10), flatMat(0x4c683d, 0.9), [0, 0.05, 0]);
    const stone = flatMat(0x63707a, 0.88);
    const dark = flatMat(0x49545c, 0.92);
    const runeM = mat(0x7eeeff, 0.14, 0.05, 0x0ea5e9, 2.5);

    // Sculpted asymmetrical main runic stone slab
    const mainGeo = extrudeShape([
      [-0.19, -0.34],
      [0.19, -0.34],
      [0.24, 0.08],
      [0.04, 0.42],
      [-0.18, 0.22],
    ], 0.14, 0.02);
    add(g, mainGeo, stone, [-0.04, 0.42, 0], [0.06, 0.16, -0.06]);
    add(g, new THREE.BoxGeometry(0.024, 0.44, 0.18), runeM, [-0.04, 0.44, 0], [0.06, 0.16, -0.06]);
    add(g, new THREE.BoxGeometry(0.14, 0.022, 0.18), runeM, [-0.02, 0.56, 0], [0.06, 0.16, -0.2]);

    // Flanking secondary tilted basalt stone & glowing cyan mana crystals!
    add(g, rockGeo(0.2, 51, 0.85, 1.35, 0.72), dark, [0.22, 0.22, -0.08], [0, -0.4, -0.26]);
    for (const [cx, cy, cz, s, rx, rz] of [
      [-0.24, 0.26, 0.14, 1.0, 0.22, 0.28],
      [-0.14, 0.22, 0.24, 0.78, 0.3, -0.18],
      [0.14, 0.22, 0.22, 0.9, 0.18, -0.28],
      [0.05, 0.19, -0.24, 0.72, -0.26, 0.16],
    ]) {
      add(g, new THREE.ConeGeometry(0.055 * s, 0.24 * s, 5), runeM, [cx, cy, cz], [rx, 0, rz]);
    }
    return g;
  },
};

function exportObject(exporter, object, binary) {
  return new Promise((resolve, reject) => {
    exporter.parse(object, (res) => resolve(res), (err) => reject(err), { binary });
  });
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  const exporter = new GLTFExporter();

  let manifest = [];
  try {
    manifest = JSON.parse(await readFile(join(OUT_DIR, 'manifest.json'), 'utf8'));
  } catch {
    manifest = [];
  }
  const byId = new Map(manifest.map((m) => [m.id, m]));

  const requestedIds = process.env.MODEL_IDS?.split(',').map((id) => id.trim()).filter(Boolean);
  const entries = Object.entries(BUILDERS).filter(([id]) => !requestedIds?.length || requestedIds.includes(id));
  for (const [id, builder] of entries) {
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

    byId.set(id, { id, glb: `/models/${id}.glb`, gltf: `/models/${id}.gltf`, glbBytes: glbBuf.length });
    console.log(`Reworked ${id}.glb (${glbBuf.length} B)`);
  }

  await writeFile(join(OUT_DIR, 'manifest.json'), JSON.stringify([...byId.values()], null, 2));
  console.log(`\nDone! Reworked ${entries.length} high-craft .glb/.gltf models in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

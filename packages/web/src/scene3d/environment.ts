import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from '../assetUrl';
import { buildAlphaGrassTuft, buildFractalBirch, buildFractalPine } from './fractalTrees';
import { getProceduralMountainMaps } from './proceduralMaterials';
import { buildArtisanLongship } from './proceduralProps';

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export interface SafeArchipelagoBounds {
  halfX: number;
  halfZ: number;
  maxRadius: number;
}

export interface AnimatedEnvHandle {
  update: (t: number, dt: number, boardCenter: THREE.Vector3, bounds?: SafeArchipelagoBounds) => void;
  setFogTint: (fogColor: THREE.Color) => void;
  dispose: () => void;
}

/**
 * Natural Asymmetric Nordic Fjord Backdrop (NO circular arena ring!):
 * - 3 dramatic sweeping coastal mountain ranges (18 layered snowy peaks!) framing North, West & far East,
 *   opening smoothly to the vast Nordic sea in the South so zooming out feels like a real world!
 * - Only 3 richly sculpted hero fjord islands (multi-tier cliffs, sandy cove beach, pine forest,
 *   stone beacon cairn / wooden jetty dock & cozy shore boulders) placed asymmetrically — never in a circle!
 * - Soft drifting low-poly clouds (occluding tile numbers below them!)
 * - Flapping seabirds & bobbing Viking longships sailing strictly head-first along their paths!
 */
export function buildLivingEnvironment(scene: THREE.Scene): AnimatedEnvHandle {
  const root = new THREE.Group();
  root.name = 'norguard-living-env';
  scene.add(root);

  const rockDark = new THREE.MeshStandardMaterial({ color: 0x3b4f60, roughness: 0.94, flatShading: true });
  const rockMid = new THREE.MeshStandardMaterial({ color: 0x526878, roughness: 0.92, flatShading: true });
  const rockLight = new THREE.MeshStandardMaterial({ color: 0x6f8390, roughness: 0.9, flatShading: true });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4f7146, roughness: 0.92, flatShading: true });
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xcab88c, roughness: 0.92, flatShading: true });
  const pineDark = new THREE.MeshStandardMaterial({ color: 0x244d31, roughness: 0.9, flatShading: true });
  const pineMid = new THREE.MeshStandardMaterial({ color: 0x31663c, roughness: 0.88, flatShading: true });
  const pineLight = new THREE.MeshStandardMaterial({ color: 0x437c46, roughness: 0.86, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.92 });
  const dockMat = new THREE.MeshStandardMaterial({ color: 0x7c5330, roughness: 0.86 });
  const foamCollarMat = new THREE.MeshBasicMaterial({
    color: 0xb9d8e3,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
  });

  const foamRings: Array<{ mesh: THREE.Mesh; phase: number }> = [];

  const mtnMaps = getProceduralMountainMaps();
  const peakMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap: mtnMaps.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: mtnMaps.roughnessMap,
    roughness: 0.9,
    metalness: 0.04,
    flatShading: true,
  });
  const waterfallMat = new THREE.MeshBasicMaterial({
    color: 0xcff0ff,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
  });
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdff2fa,
    transparent: true,
    opacity: 0.36,
  });
  const swayingTrees: Array<{ obj: THREE.Object3D; phase: number }> = [];

  /**
   * Sculpted Alpine fjord peak with:
   * - Multi-ring radial ridges, sharp arêtes, eroded gullies & cliff terraces
   * - Vertex-colored geology (wet dark basalt -> slate granite -> mossy ledges -> organic snow gullies!)
   */
  const buildDetailedPeak = (
    r: number,
    h: number,
    hasSnow: boolean,
    seedBase: number,
    ridgeCount = 4,
  ) => {
    const segR = 16;
    const segH = 8;
    const geo = new THREE.CylinderGeometry(r * 0.04, r, h, segR, segH, false);
    const pos = geo.attributes.position!;
    const colors = new Float32Array(pos.count * 3);

    const cWetBasalt = new THREE.Color(0x283642);
    const cSlateDark = new THREE.Color(0x3f5262);
    const cGranite = new THREE.Color(0x5b7080);
    const cSunRock = new THREE.Color(0x748591);
    const cMoss = new THREE.Color(0x4c6e45);
    const cSnow = new THREE.Color(0xeef5f8);
    const cSnowShade = new THREE.Color(0xcadbe6);
    const tmp = new THREE.Color();

    for (let v = 0; v < pos.count; v++) {
      let vx = pos.getX(v);
      let vy = pos.getY(v);
      let vz = pos.getZ(v);

      const u = Math.max(0, Math.min(1, (vy + h / 2) / h)); // 0 = sea base, 1 = sharp summit
      const angle = Math.atan2(vz, vx);
      const rad = Math.hypot(vx, vz);

      // Sharp knife-edge arêtes + gullies carved vertically down the mountain flanks!
      const ridgeWave = Math.abs(Math.sin(angle * ridgeCount * 0.5 + seedBase * 0.37));
      const fineRidge = Math.sin(angle * (ridgeCount + 3) + u * 4.2 + seedBase) * 0.09;
      const terrace = Math.sin(u * Math.PI * 5.0 + seedBase * 0.1) * 0.045 * (1 - u);
      const jitter = (seeded(seedBase + v * 13.7) - 0.5) * 0.12 * (1 - u * 0.7);

      // Dramatic sweeping concave Alpine slope profile (steep near summit, flaring broad foothills!)
      const slopeFlare = Math.pow(1 - u, 1.32) / Math.max(0.05, 1 - u);
      const profileScale = (u > 0.98 ? 1.0 : Math.min(1.42, 0.78 + slopeFlare * 0.25)) *
        (0.8 + ridgeWave * 0.32 + fineRidge + terrace + jitter);

      if (rad > 0.001) {
        vx *= profileScale;
        vz *= profileScale;
      }

      // Slight summit lean & asymmetry so no two peaks ever look like symmetrical cones
      const leanX = Math.sin(seedBase * 1.3) * u * r * 0.16;
      const leanZ = Math.cos(seedBase * 0.9) * u * r * 0.14;
      vx += leanX;
      vz += leanZ;

      // Subtle rocky ledge vertical displacement
      if (u > 0.05 && u < 0.95) {
        vy += (seeded(seedBase * 3 + v * 7.1) - 0.5) * (h * 0.032);
      }
      pos.setXYZ(v, vx, vy, vz);

      // Geological & snowline vertex coloring!
      const gullyFactor = 1 - ridgeWave; // 1 = deep gully where snow lingers lower!
      const sunFacing = Math.max(0, Math.cos(angle - 0.7));
      const snowLine = hasSnow
        ? 0.56 - gullyFactor * 0.22 + sunFacing * 0.08 + (seeded(seedBase + angle * 5) - 0.5) * 0.06
        : 1.5;

      if (u >= snowLine) {
        tmp.copy(cSnowShade).lerp(cSnow, 0.4 + sunFacing * 0.6);
      } else if (u < 0.14) {
        tmp.copy(cWetBasalt).lerp(cSlateDark, u / 0.14);
      } else if (u < 0.26 && ridgeWave < 0.65) {
        tmp.copy(cMoss).lerp(cSlateDark, (u - 0.14) / 0.12);
      } else {
        const rockMix = (u - 0.14) / 0.55;
        tmp.copy(cSlateDark).lerp(sunFacing > 0.45 ? cSunRock : cGranite, Math.max(0, Math.min(1, rockMix)));
      }
      colors[v * 3] = tmp.r;
      colors[v * 3 + 1] = tmp.g;
      colors[v * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const pg = new THREE.Group();
    const mesh = new THREE.Mesh(geo, peakMat);
    mesh.position.y = h / 2 - 0.9;
    pg.add(mesh);
    return pg;
  };

  // 1. Asymmetric Sweeping Nordic Mountain Massifs (18 richly sculpted multi-tier ranges!)
  const mountainWorld = new THREE.Group();
  const mountainSpecs: Array<[number, number, number, number, boolean, boolean]> = [
    // Northern sweeping fjord spine (tall alpine wall with sheer waterfalls!)
    [-28, -54, 8.2, 18.5, true, false],
    [-16, -58, 9.8, 23.5, true, true],
    [-3, -52, 7.8, 16.5, true, false],
    [10, -57, 9.4, 21.8, true, true],
    [23, -51, 7.6, 16.8, true, false],
    [35, -46, 6.8, 14.0, true, false],
    [-39, -44, 6.6, 13.8, true, false],
    // Western headland chain
    [-54, -28, 8.2, 17.5, true, true],
    [-58, -14, 7.2, 15.0, true, false],
    [-51, -1, 6.2, 12.0, true, false],
    [-60, 14, 7.5, 14.4, true, false],
    [-44, 24, 5.6, 9.8, false, false],
    // Far Eastern alpine ridge
    [54, -26, 8.8, 19.2, true, true],
    [60, -10, 7.4, 15.6, true, false],
    [52, 7, 6.4, 12.8, true, false],
    [62, 22, 6.8, 11.4, false, false],
  ];

  mountainSpecs.forEach(([x, z, r, h, snow, hasWaterfall], i) => {
    const cluster = new THREE.Group();
    cluster.add(buildDetailedPeak(r, h, snow, i * 131 + 7, 4 + (i % 3)));

    // Twin jagged buttress spurs & secondary sub-summits!
    const sh1 = buildDetailedPeak(r * 0.62, h * 0.62, snow && h > 13, i * 217 + 3, 3 + (i % 2));
    sh1.position.set(r * (i % 2 === 0 ? 0.56 : -0.52), 0, r * 0.22);
    cluster.add(sh1);

    const sh2 = buildDetailedPeak(r * 0.5, h * 0.44, snow && h > 17, i * 311 + 5, 4);
    sh2.position.set(r * (i % 2 === 0 ? -0.46 : 0.48), 0, -r * 0.24);
    cluster.add(sh2);

    // Broad grassy headland apron + rocky talus skirt
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.84, r * 1.24, 1.45, 10),
      grassMat,
    );
    apron.position.y = 0.22;
    cluster.add(apron);

    // Layered sea-cliff boulders around shoreline
    for (let b = 0; b < 4; b++) {
      const ba = seeded(i * 53 + b * 17) * Math.PI * 2;
      const br = r * (1.02 + seeded(i * 29 + b) * 0.25);
      const boulder = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.65 + seeded(i + b * 5) * 0.55, 0),
        b % 2 === 0 ? rockDark : rockMid,
      );
      boulder.scale.set(1.3, 0.72, 1.0);
      boulder.position.set(Math.cos(ba) * br, 0.16, Math.sin(ba) * br);
      cluster.add(boulder);
    }

    // Lush fractal Nordic conifer foothill groves (trimmed from 6 -> 3 per peak for FPS!)
    for (let tp = 0; tp < 3; tp++) {
      const ta = seeded(i * 37 + tp * 11) * Math.PI * 2;
      const tr = r * (0.58 + seeded(i * 19 + tp * 7) * 0.42);
      const tScale = 1.05 + seeded(i * 23 + tp * 3) * 0.65;
      const pine = buildFractalPine(i * 31 + tp * 7, tScale, snow && tp % 2 === 0);
      pine.position.set(Math.cos(ta) * tr, 0.85, Math.sin(ta) * tr);
      cluster.add(pine);
    }

    // Shimmering alpine waterfall ribbon plunging down sheer cliffs on tall fjord peaks!
    if (hasWaterfall) {
      const wfH = h * 0.46;
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(0.95, wfH), waterfallMat);
      wf.position.set(0, wfH / 2 + 0.2, r * 0.64);
      wf.rotation.x = -0.22;
      cluster.add(wf);
      const mist = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 6), mistMat);
      mist.scale.set(1.5, 0.42, 1.1);
      mist.position.set(0, 0.25, r * 0.92);
      cluster.add(mist);
    }

    // Subtle feathered water collar around mountains/islands (no harsh white ring)
    const collar = new THREE.Mesh(
      new THREE.RingGeometry(r * 1.15, r * 1.5, 24),
      foamCollarMat.clone(),
    );
    collar.rotation.x = -Math.PI / 2;
    collar.position.y = 0.04;
    cluster.add(collar);
    foamRings.push({ mesh: collar, phase: i * 0.9 });

    cluster.position.set(x, 0, z);
    cluster.rotation.y = seeded(i * 29.1) * Math.PI * 2;
    mountainWorld.add(cluster);
  });
  root.add(mountainWorld);

  // 2. Just 3 Richly Detailed Hero Fjord Islands (Asymmetric — zero circular ring!)
  const islandWorld = new THREE.Group();

  const heroIslandSpecs: Array<{ x: number; z: number; scale: number; hasTower: boolean; hasDock: boolean }> = [
    { x: -24, z: -18, scale: 1.35, hasTower: true, hasDock: true },
    { x: 27, z: -11, scale: 1.18, hasTower: false, hasDock: true },
    { x: -16, z: 27, scale: 1.05, hasTower: true, hasDock: false },
  ];

  heroIslandSpecs.forEach((spec, idx) => {
    const ig = new THREE.Group();

    // Multi-tier sculpted basalt cliff base + sandy cove shelf + grassy plateau
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.2, 1.1, 9), rockDark);
    base.position.y = 0.35;
    base.castShadow = true;
    base.receiveShadow = true;
    ig.add(base);

    const sand = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.85, 0.3, 8), sandMat);
    sand.position.set(1.45, 0.14, 1.05);
    ig.add(sand);

    const cliffMid = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 1.25, 8), rockMid);
    cliffMid.position.set(-0.45, 1.05, -0.35);
    cliffMid.castShadow = true;
    ig.add(cliffMid);

    const grassLow = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.6, 0.28, 9), grassMat);
    grassLow.position.y = 0.92;
    grassLow.receiveShadow = true;
    ig.add(grassLow);

    const grassHigh = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.9, 0.26, 8), grassMat);
    grassHigh.position.set(-0.45, 1.72, -0.35);
    grassHigh.receiveShadow = true;
    ig.add(grassHigh);

    // Rich fractal conifer + birch grove with alpha-masked foliage & gentle wind sway!
    const trees: Array<[number, number, number, number, boolean]> = [
      [-1.1, 1.82, -0.8, 0.92, false],
      [-0.4, 1.82, -1.25, 0.78, false],
      [-1.3, 1.82, 0.15, 0.74, true],
      [0.45, 1.82, -0.65, 0.85, false],
      [1.25, 1.02, -0.9, 0.72, true],
      [1.65, 1.02, -0.1, 0.65, false],
      [-0.1, 1.02, 1.45, 0.68, false],
    ];
    trees.forEach(([tx, ty, tz, sc, isBirch], ti) => {
      const tree = isBirch
        ? buildFractalBirch(idx * 41 + ti * 11, sc)
        : buildFractalPine(idx * 53 + ti * 13, sc, false);
      tree.position.set(tx, ty, tz);
      ig.add(tree);
      swayingTrees.push({ obj: tree, phase: idx * 2.1 + ti * 0.8 });
    });

    // Alpha-masked coastal meadow grass tufts accenting hero island plateaus
    for (let gt = 0; gt < 6; gt++) {
      const ga = seeded(idx * 71 + gt * 19) * Math.PI * 2;
      const gr = 1.2 + seeded(idx * 29 + gt * 7) * 0.8;
      const tuft = buildAlphaGrassTuft(1.1 + seeded(gt + idx) * 0.5);
      tuft.position.set(Math.cos(ga) * gr, 1.04, Math.sin(ga) * gr);
      ig.add(tuft);
    }

    // Coastal boulders
    for (let b = 0; b < 4; b++) {
      const ba = seeded(idx * 17 + b * 5) * Math.PI * 2;
      const br = 2.65 + seeded(idx * 11 + b) * 0.45;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + seeded(b) * 0.2, 0), b % 2 === 0 ? rockMid : rockLight);
      rock.scale.set(1.3, 0.65, 1.0);
      rock.position.set(Math.cos(ba) * br, 0.12, Math.sin(ba) * br);
      ig.add(rock);
    }

    // Optional stone watchtower / glowing beacon lighthouse
    if (spec.hasTower) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 1.45, 8), rockLight);
      tower.position.set(-0.35, 2.52, -0.15);
      tower.castShadow = true;
      ig.add(tower);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.56, 8), new THREE.MeshStandardMaterial({ color: 0x9e3a28, roughness: 0.78, flatShading: true }));
      roof.position.set(-0.35, 3.5, -0.15);
      roof.castShadow = true;
      ig.add(roof);
      const brazier = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 10, 10),
        new THREE.MeshStandardMaterial({
          color: 0xffe49e,
          emissive: 0xffaa33,
          emissiveIntensity: 2.8,
          roughness: 0.2,
          toneMapped: false,
        }),
      );
      brazier.position.set(-0.35, 3.16, 0.26);
      ig.add(brazier);
      const beaconGlow = new THREE.PointLight(0xffb347, 2.2, 7.5, 1.6);
      beaconGlow.position.set(-0.35, 3.25, 0.3);
      ig.add(beaconGlow);
    }

    // Optional wooden jetty pier + moored timber posts
    if (spec.hasDock) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 1.9), dockMat);
      pier.position.set(2.35, 0.26, 1.55);
      pier.rotation.y = 0.65;
      ig.add(pier);
      for (const [px, pz] of [[2.8, 2.2], [3.2, 1.9], [2.05, 1.45]]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.58, 6), trunkMat);
        post.position.set(px!, 0.24, pz!);
        ig.add(post);
      }
    }

    // Soft foam ring wrapping the shoreline
    const collar = new THREE.Mesh(new THREE.RingGeometry(2.95, 3.65, 22), foamCollarMat.clone());
    collar.rotation.x = -Math.PI / 2;
    collar.position.y = 0.04;
    ig.add(collar);
    foamRings.push({ mesh: collar, phase: idx * 2.1 });

    ig.scale.setScalar(spec.scale);
    ig.position.set(spec.x, 0, spec.z);
    ig.rotation.y = idx * 1.9 + 0.4;
    islandWorld.add(ig);
  });
  root.add(islandWorld);

  // 3. Soft Drifting Low-Poly Clouds (occluding tile numbers below them!)
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
    flatShading: true,
  });
  const clouds: Array<{ group: THREE.Group; baseX: number; baseZ: number; speed: number; range: number; baseY: number; phase: number }> = [];
  for (let i = 0; i < 14; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(seeded(i * 2.9) * 3);
    for (let p = 0; p < puffs; p++) {
      const pr = 1.05 + seeded(i * 17 + p * 3.1) * 1.25;
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(pr, 1), cloudMat);
      puff.scale.set(1.28, 0.56 + seeded(i + p) * 0.18, 0.95);
      puff.position.set(
        (p - (puffs - 1) / 2) * 1.38 + (seeded(i * 5 + p) - 0.5) * 0.45,
        (seeded(i * 7 + p) - 0.35) * 0.45,
        (seeded(i * 11 + p) - 0.5) * 0.85,
      );
      cg.add(puff);
    }
    const bx = (seeded(i * 13.7) - 0.5) * 92;
    const bz = (seeded(i * 19.3) - 0.5) * 86;
    const by = 13.5 + seeded(i * 6.3) * 5.8;
    cg.position.set(bx, by, bz);
    cg.scale.setScalar(0.85 + seeded(i * 4.7) * 0.65);
    root.add(cg);
    clouds.push({
      group: cg,
      baseX: bx,
      baseZ: bz,
      speed: 0.28 + seeded(i * 8.1) * 0.32,
      range: 62,
      baseY: by,
      phase: seeded(i * 2.3) * Math.PI * 2,
    });
  }

  // 4. Soaring Animated Seabirds (flying STRICTLY HEAD-FIRST along elliptical tangent!)
  interface Bird {
    group: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    orbitRadiusX: number;
    orbitRadiusZ: number;
    orbitSpeed: number;
    height: number;
    phase: number;
    flapSpeed: number;
  }
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, 0, 0.1, 0.36, 0, -0.05, 0, 0, -0.08]), 3),
  );
  wingGeo.computeVertexNormals();
  const birds: Bird[] = [];
  for (let i = 0; i < 3; i++) {
    const bg = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, birdMat);
    lw.scale.x = -1;
    const rw = new THREE.Mesh(wingGeo, birdMat);
    bg.add(lw, rw);
    bg.scale.setScalar(0.75 + seeded(i * 5.1) * 0.5);
    root.add(bg);
    const rx = 9 + seeded(i * 7.3) * 14;
    birds.push({
      group: bg,
      leftWing: lw,
      rightWing: rw,
      orbitRadiusX: rx,
      orbitRadiusZ: rx * 0.72,
      orbitSpeed: (0.13 + seeded(i * 3.7) * 0.11) * (i % 2 === 0 ? 1 : -1),
      height: 7.8 + seeded(i * 9.1) * 3.4,
      phase: seeded(i * 12.1) * Math.PI * 2,
      flapSpeed: 5.5 + seeded(i * 4.3) * 2.4,
    });
  }

  // 5. Bobbing Blender-Sculpted Viking Longships (sailing strictly BOW-FIRST along their tangent!)
  const shipLoader = new GLTFLoader();
  let blenderShipPromise: Promise<THREE.Group> | null = null;
  const loadBlenderShip = () => {
    if (!blenderShipPromise) {
      blenderShipPromise = new Promise((resolve, reject) => {
        shipLoader.load(assetUrl('/models/longship.glb?v=20261230-r34-ram'), (g) => resolve(g.scene), undefined, reject);
      });
    }
    return blenderShipPromise;
  };

  function buildLongship(sailColor: string): {
    ship: THREE.Group;
    sail: THREE.Mesh;
    oars: Array<{ obj: THREE.Object3D; baseRotX: number; baseRotY: number; baseRotZ: number; side: number; idx: number }>;
    blenderSail: { mesh: THREE.Mesh | null };
  } {
    const built = buildArtisanLongship(sailColor);
    const container = new THREE.Group();
    const fallbackShip = built.ship;
    container.add(fallbackShip);

    const oars: Array<{ obj: THREE.Object3D; baseRotX: number; baseRotY: number; baseRotZ: number; side: number; idx: number }> = [];
    const blenderSail: { mesh: THREE.Mesh | null } = { mesh: null };

    // Hot-swap in the sculpted Blender longship once loaded (tinted with sailColor + animated oars!)
    loadBlenderShip()
      .then((proto) => {
        const clone = proto.clone(true);
        clone.traverse((ch) => {
          // Capture real gunwale oar pivots for synchronized rowing animation!
          if (ch.name.startsWith('oar_p_')) {
            const parts = ch.name.split('_');
            const idx = Number(parts[2] ?? 0);
            const side = Number(parts[3] ?? 1);
            oars.push({
              obj: ch,
              baseRotX: ch.rotation.x,
              baseRotY: ch.rotation.y,
              baseRotZ: ch.rotation.z,
              side: side < 0 ? -1 : 1,
              idx,
            });
          }
          const m = ch as THREE.Mesh;
          if (!m.isMesh) return;
          if (m.name === 'longship_sail') blenderSail.mesh = m;
          m.castShadow = false;
          m.receiveShadow = false;
          if (m.material) {
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            const updated = mats.map((raw) => {
              const sm = raw as THREE.MeshStandardMaterial;
              if (sm.name === 'ls_red') {
                const c = sm.clone();
                c.color.set(sailColor);
                return c;
              }
              return sm;
            });
            m.material = Array.isArray(m.material) ? updated : updated[0]!;
          }
        });
        container.remove(fallbackShip);
        container.add(clone);
      })
      .catch(() => {});

    return { ship: container, sail: built.sail, oars, blenderSail };
  }

  interface ShipState {
    ship: THREE.Group;
    sail: THREE.Mesh;
    oars: Array<{ obj: THREE.Object3D; baseRotX: number; baseRotY: number; baseRotZ: number; side: number; idx: number }>;
    blenderSail: { mesh: THREE.Mesh | null };
    baseRadiusX: number;
    baseRadiusZ: number;
    curRadiusX: number;
    curRadiusZ: number;
    clearance: number;
    speed: number;
    phase: number;
  }
  const ships: ShipState[] = [];
  const shipDefs = [
    { color: '#b43c2f', baseRadiusX: 20, baseRadiusZ: 15, clearance: 9.5, speed: 0.045, phase: 0.4 },
    { color: '#2b5f8c', baseRadiusX: 25, baseRadiusZ: 19, clearance: 13.0, speed: -0.036, phase: 3.1 },
  ];
  for (const sd of shipDefs) {
    const built = buildLongship(sd.color);
    built.ship.scale.setScalar(1.08);
    root.add(built.ship);
    ships.push({
      ...built,
      ...sd,
      curRadiusX: sd.baseRadiusX,
      curRadiusZ: sd.baseRadiusZ,
    });
  }

  const update = (t: number, dt: number, boardCenter: THREE.Vector3, bounds?: SafeArchipelagoBounds) => {
    mountainWorld.position.set(boardCenter.x, 0, boardCenter.z);
    islandWorld.position.set(boardCenter.x, 0, boardCenter.z);

    // Keep hero islands & mountains pushed safely outward if the board grows huge in late years!
    const safeR = bounds?.maxRadius ?? 6;
    const targetIslandScale = Math.max(1.0, (safeR + 12) / 24);
    islandWorld.scale.setScalar(islandWorld.scale.x + (targetIslandScale - islandWorld.scale.x) * Math.min(1, dt * 1.5));
    const targetMtnScale = Math.max(1.0, (safeR + 24) / 48);
    mountainWorld.scale.setScalar(mountainWorld.scale.x + (targetMtnScale - mountainWorld.scale.x) * Math.min(1, dt * 1.5));

    for (const f of foamRings) {
      const s = 1 + Math.sin(t * 2.1 + f.phase) * 0.05;
      f.mesh.scale.set(s, s, 1);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.09 + Math.sin(t * 2.1 + f.phase) * 0.03;
    }

    for (const tr of swayingTrees) {
      tr.obj.rotation.z = Math.sin(t * 1.15 + tr.phase) * 0.032;
      tr.obj.rotation.x = Math.cos(t * 0.85 + tr.phase) * 0.018;
    }

    for (const c of clouds) {
      c.baseX += c.speed * dt;
      if (c.baseX > c.range) c.baseX = -c.range;
      c.group.position.set(
        boardCenter.x + c.baseX,
        c.baseY + Math.sin(t * 0.35 + c.phase) * 0.25,
        boardCenter.z + c.baseZ,
      );
    }

    for (const b of birds) {
      const a = t * b.orbitSpeed + b.phase;
      const nx = boardCenter.x + Math.cos(a) * b.orbitRadiusX;
      const nz = boardCenter.z + Math.sin(a) * b.orbitRadiusZ;
      const ny = b.height + Math.sin(t * 0.85 + b.phase) * 0.42;
      const vx = -Math.sin(a) * b.orbitRadiusX * b.orbitSpeed;
      const vz = Math.cos(a) * b.orbitRadiusZ * b.orbitSpeed;
      b.group.position.set(nx, ny, nz);
      b.group.rotation.y = Math.atan2(vx, vz);

      const flapCycle = Math.sin(t * b.flapSpeed + b.phase);
      const glideMask = Math.max(0.25, Math.sin(t * 0.6 + b.phase * 2) * 0.5 + 0.55);
      const flapAngle = flapCycle * 0.48 * glideMask;
      b.leftWing.rotation.z = -flapAngle;
      b.rightWing.rotation.z = flapAngle;
    }

    // Boats dynamically expand their elliptical orbit STRICTLY outside the entire tile archipelago + generous water buffer!
    // Even if a player builds a sprawling peninsula in Year 10, boats NEVER come near or phase through any tile!
    const shipLerp = Math.min(1, dt * 2.2);
    for (const sh of ships) {
      const targetRx = Math.max(sh.baseRadiusX, safeR + sh.clearance);
      const targetRz = Math.max(sh.baseRadiusZ, safeR + sh.clearance * 0.88);
      sh.curRadiusX += (targetRx - sh.curRadiusX) * shipLerp;
      sh.curRadiusZ += (targetRz - sh.curRadiusZ) * shipLerp;

      const a = t * sh.speed + sh.phase;
      const sx = boardCenter.x + Math.cos(a) * sh.curRadiusX;
      const sz = boardCenter.z + Math.sin(a) * sh.curRadiusZ;
      const vx = -Math.sin(a) * sh.curRadiusX * sh.speed;
      const vz = Math.cos(a) * sh.curRadiusZ * sh.speed;
      // Nestle keel firmly INTO the fjord waterline (no hovering!) & add +Math.PI so Blender's -Z bow sails HEAD-FIRST!
      sh.ship.position.set(sx, -0.12 + Math.sin(t * 1.45 + sh.phase) * 0.032, sz);
      sh.ship.rotation.y = Math.atan2(vx, vz) + Math.PI;
      sh.ship.rotation.z = Math.sin(t * 1.15 + sh.phase) * 0.042;
      sh.ship.rotation.x = Math.cos(t * 1.6 + sh.phase) * 0.025;
      // Gentle wind billow on the active sail
      if (sh.blenderSail.mesh) {
        sh.blenderSail.mesh.scale.z = 0.94 + Math.sin(t * 2.2 + sh.phase) * 0.1;
      } else {
        sh.sail.scale.z = 0.92 + Math.sin(t * 2.2 + sh.phase) * 0.14;
      }
      // Synchronized rowing oar strokes dipping into & pulling cleanly through the sea!
      const rowPhase = t * 2.55 + sh.phase * 2.0;
      for (const oar of sh.oars) {
        const stroke = rowPhase + oar.idx * 0.18;
        const sweep = Math.sin(stroke) * 0.34 * oar.side;
        const dip = Math.cos(stroke) * 0.16;
        oar.obj.rotation.y = oar.baseRotY + sweep;
        oar.obj.rotation.x = oar.baseRotX + dip;
      }
    }
  };

  const setFogTint = (_fogColor: THREE.Color) => {};

  const dispose = () => {
    scene.remove(root);
    const localMats = new Set<THREE.Material>([
      rockDark, rockMid, rockLight, grassMat, sandMat,
      pineDark, pineMid, pineLight, trunkMat, dockMat,
      foamCollarMat, peakMat, waterfallMat, mistMat,
    ]);
    for (const fr of foamRings) {
      if (fr.mesh.material instanceof THREE.Material) {
        localMats.add(fr.mesh.material);
      }
    }
    const disposedGeos = new Set<THREE.BufferGeometry>();
    root.traverse((ch) => {
      const m = ch as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      // Only dispose geometries owned by local procedural environment meshes (skip shared fractal/GLB caches)
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.some((mm) => localMats.has(mm)) && !disposedGeos.has(m.geometry)) {
        disposedGeos.add(m.geometry);
        m.geometry.dispose();
      }
    });
    for (const mat of localMats) mat.dispose();
  };

  return { update, setFogTint, dispose };
}

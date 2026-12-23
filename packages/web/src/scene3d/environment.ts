import * as THREE from 'three';

function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export interface AnimatedEnvHandle {
  update: (t: number, dt: number, boardCenter: THREE.Vector3) => void;
  setFogTint: (fogColor: THREE.Color) => void;
  dispose: () => void;
}

/**
 * Builds the living Nordic Archipelago world around the playable tiles:
 * - Layered faceted fjord mountains with snowy caps (Bad North × Dorfromantik silhouette!)
 * - Basalt sea stacks & tiny pine-crowned outer skerries with waterline foam collars
 * - Soft drifting multi-puff stylized low-poly clouds
 * - Soaring flapping seabirds gliding in graceful arcs above the board
 * - Bobbing miniature Viking longships with striped square sails & shields
 */
export function buildLivingEnvironment(scene: THREE.Scene): AnimatedEnvHandle {
  const root = new THREE.Group();
  root.name = 'norguard-living-env';
  scene.add(root);

  const rockColors = [0x4c6173, 0x556c7e, 0x465b6c, 0x5d7280];
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xeaf4f8,
    roughness: 0.9,
    metalness: 0.0,
    flatShading: true,
  });
  const pineMatDark = new THREE.MeshStandardMaterial({
    color: 0x2d5438,
    roughness: 0.88,
    flatShading: true,
  });
  const pineMatLight = new THREE.MeshStandardMaterial({
    color: 0x3b6e42,
    roughness: 0.88,
    flatShading: true,
  });
  const foamCollarMat = new THREE.MeshBasicMaterial({
    color: 0xeffaff,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  });

  // 1. Distant Fjord Mountain Ring (soft atmospheric peaks framing the horizon!)
  const mountainRing = new THREE.Group();
  const peakCount = 22;
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2 + (seeded(i * 5.3) - 0.5) * 0.18;
    const dist = 36 + seeded(i * 11.7) * 18;
    const height = 5.5 + seeded(i * 7.1) * 10.5;
    const radius = 5.0 + seeded(i * 3.9) * 5.8;

    const peakGroup = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({
      color: rockColors[i % rockColors.length]!,
      roughness: 0.94,
      flatShading: true,
    });
    const mGeo = new THREE.ConeGeometry(radius, height, 6 + (i % 2));
    // Subtle organic asymmetry on peak vertices
    const pos = mGeo.attributes.position!;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v);
      const vy = pos.getY(v);
      const vz = pos.getZ(v);
      if (vy < height * 0.4) {
        const j = 0.82 + seeded(i * 97 + v * 13) * 0.36;
        pos.setXYZ(v, vx * j, vy, vz * j);
      }
    }
    mGeo.computeVertexNormals();
    const base = new THREE.Mesh(mGeo, rockMat);
    base.position.y = height / 2 - 0.8;
    peakGroup.add(base);

    // Snow cap on taller peaks!
    if (height > 8.5) {
      const capH = height * 0.36;
      const capR = radius * 0.36;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(capR, capH, 6 + (i % 2)), snowMat);
      cap.position.y = height - capH / 2 - 0.72;
      peakGroup.add(cap);
    }

    // Secondary shoulder ridge
    const subH = height * (0.45 + seeded(i * 19.3) * 0.25);
    const subR = radius * 0.6;
    const sub = new THREE.Mesh(new THREE.ConeGeometry(subR, subH, 5), rockMat);
    sub.position.set(radius * 0.45, subH / 2 - 0.9, radius * 0.2);
    peakGroup.add(sub);

    peakGroup.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
    peakGroup.rotation.y = seeded(i * 23.1) * Math.PI * 2;
    mountainRing.add(peakGroup);
  }
  root.add(mountainRing);

  // 2. Mid-distance Basalt Sea Stacks & Tiny Pine Skerries (with waterline foam collars!)
  const skerryRing = new THREE.Group();
  const foamRings: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const skerryCount = 12;
  for (let i = 0; i < skerryCount; i++) {
    const angle = (i / skerryCount) * Math.PI * 2 + 0.28 + (seeded(i * 8.9) - 0.5) * 0.25;
    const dist = 22 + seeded(i * 14.3) * 9;
    const sg = new THREE.Group();
    const r = 0.85 + seeded(i * 4.1) * 1.15;
    const h = 0.9 + seeded(i * 6.7) * 1.8;

    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 0),
      new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0x5c686e : 0x4f5c63,
        roughness: 0.92,
        flatShading: true,
      }),
    );
    rock.scale.set(1.15, h / r * 0.55, 0.95);
    rock.position.y = h * 0.2 - 0.15;
    rock.castShadow = true;
    rock.receiveShadow = true;
    sg.add(rock);

    // Grassy crown & 1-2 miniature pine trees on larger skerries
    if (i % 2 === 0) {
      const tuft = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.72, r * 0.88, 0.24, 7),
        new THREE.MeshStandardMaterial({ color: 0x5e8240, roughness: 0.9, flatShading: true }),
      );
      tuft.position.y = h * 0.55;
      sg.add(tuft);
      for (let tp = 0; tp < 2; tp++) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.28 - tp * 0.06, 0.78 - tp * 0.15, 6),
          tp === 0 ? pineMatDark : pineMatLight,
        );
        cone.position.set((tp - 0.5) * 0.42, h * 0.65 + 0.42, (seeded(i + tp) - 0.5) * 0.25);
        cone.castShadow = true;
        sg.add(cone);
      }
    }

    // Animated white foam collar at waterline
    const collar = new THREE.Mesh(new THREE.RingGeometry(r * 0.98, r * 1.32, 16), foamCollarMat.clone());
    collar.rotation.x = -Math.PI / 2;
    collar.position.y = 0.04;
    sg.add(collar);
    foamRings.push({ mesh: collar, phase: seeded(i * 3.3) * Math.PI * 2 });

    sg.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
    sg.rotation.y = seeded(i * 9.7) * Math.PI * 2;
    skerryRing.add(sg);
  }
  root.add(skerryRing);

  // 3. Soft Drifting Stylized Low-Poly Clouds (Dorfromantik pastel warmth!)
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfbf8f2,
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.9,
    flatShading: true,
  });
  const clouds: Array<{ group: THREE.Group; baseX: number; baseZ: number; speed: number; range: number; baseY: number; phase: number }> = [];
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const puffs = 3 + Math.floor(seeded(i * 2.9) * 4);
    for (let p = 0; p < puffs; p++) {
      const pr = 1.0 + seeded(i * 17 + p * 3.1) * 1.25;
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(pr, 1), cloudMat);
      puff.scale.set(1.25, 0.58 + seeded(i + p) * 0.2, 0.95);
      puff.position.set(
        (p - (puffs - 1) / 2) * 1.35 + (seeded(i * 5 + p) - 0.5) * 0.5,
        (seeded(i * 7 + p) - 0.35) * 0.5,
        (seeded(i * 11 + p) - 0.5) * 0.9,
      );
      cg.add(puff);
    }
    const angle = (i / 16) * Math.PI * 2;
    const dist = 16 + seeded(i * 13.7) * 26;
    const bx = Math.cos(angle) * dist;
    const bz = Math.sin(angle) * dist;
    const by = 10.5 + seeded(i * 6.3) * 5.8;
    cg.position.set(bx, by, bz);
    cg.scale.setScalar(0.85 + seeded(i * 4.7) * 0.65);
    root.add(cg);
    clouds.push({
      group: cg,
      baseX: bx,
      baseZ: bz,
      speed: 0.28 + seeded(i * 8.1) * 0.32,
      range: 52,
      baseY: by,
      phase: seeded(i * 2.3) * Math.PI * 2,
    });
  }

  // 4. Soaring Animated Seabirds / Nordic Gulls (graceful wing-flapping flocks!)
  interface Bird {
    group: THREE.Group;
    leftWing: THREE.Mesh;
    rightWing: THREE.Mesh;
    orbitRadius: number;
    orbitSpeed: number;
    height: number;
    phase: number;
    flapSpeed: number;
  }
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([0, 0, 0.08, 0.34, 0, -0.04, 0, 0, -0.1]), 3),
  );
  wingGeo.computeVertexNormals();
  const birds: Bird[] = [];
  for (let i = 0; i < 9; i++) {
    const bg = new THREE.Group();
    const lw = new THREE.Mesh(wingGeo, birdMat);
    lw.scale.x = -1;
    const rw = new THREE.Mesh(wingGeo, birdMat);
    bg.add(lw, rw);
    const sc = 0.72 + seeded(i * 5.1) * 0.55;
    bg.scale.setScalar(sc);
    root.add(bg);
    birds.push({
      group: bg,
      leftWing: lw,
      rightWing: rw,
      orbitRadius: 7.5 + seeded(i * 7.3) * 10.5,
      orbitSpeed: (0.14 + seeded(i * 3.7) * 0.12) * (i % 2 === 0 ? 1 : -1),
      height: 3.4 + seeded(i * 9.1) * 3.2,
      phase: seeded(i * 12.1) * Math.PI * 2,
      flapSpeed: 5.5 + seeded(i * 4.3) * 2.5,
    });
  }

  // 5. Charming Miniature Bobbing Viking Longships (sailing outside the playable archipelago!)
  function createStripedSailTexture(stripeHex: string): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const stripes = 6;
    const sw = c.width / stripes;
    for (let s = 0; s < stripes; s++) {
      ctx.fillStyle = s % 2 === 0 ? '#f4ebd9' : stripeHex;
      ctx.fillRect(s * sw, 0, sw + 1, c.height);
    }
    // Subtle woven shadow gradient
    const g = ctx.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, 'rgba(0,0,0,0.08)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function buildLongship(sailColor: string): { ship: THREE.Group; sail: THREE.Mesh } {
    const ship = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x6b4326, roughness: 0.85, flatShading: true });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x9a6434, roughness: 0.8, flatShading: true });
    const mastMat = new THREE.MeshStandardMaterial({ color: 0x4f3018, roughness: 0.9 });

    // Clinker-style curved wooden hull
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 1.38), hullMat);
    hull.position.y = 0.08;
    hull.castShadow = true;
    ship.add(hull);

    // Sweeping bow & stern prows
    const prowF = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 4), trimMat);
    prowF.rotation.x = Math.PI * 0.32;
    prowF.position.set(0, 0.28, 0.78);
    ship.add(prowF);

    const prowB = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.46, 4), trimMat);
    prowB.rotation.x = -Math.PI * 0.34;
    prowB.position.set(0, 0.24, -0.76);
    ship.add(prowB);

    // Tiny painted round shields along the gunwales!
    const shieldMat1 = new THREE.MeshStandardMaterial({ color: sailColor, roughness: 0.55 });
    const shieldMat2 = new THREE.MeshStandardMaterial({ color: 0xe6c16c, roughness: 0.5 });
    for (let s = 0; s < 4; s++) {
      for (const side of [-1, 1]) {
        const sh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.085, 0.03, 10),
          (s + (side > 0 ? 1 : 0)) % 2 === 0 ? shieldMat1 : shieldMat2,
        );
        sh.rotation.z = Math.PI / 2;
        sh.position.set(side * 0.245, 0.16, -0.36 + s * 0.24);
        ship.add(sh);
      }
    }

    // Mast & billowing striped Nordic square sail
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 1.12, 6), mastMat);
    mast.position.y = 0.64;
    mast.castShadow = true;
    ship.add(mast);

    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.92, 6), mastMat);
    yard.rotation.z = Math.PI / 2;
    yard.position.set(0, 1.06, 0.02);
    ship.add(yard);

    const sailGeo = new THREE.PlaneGeometry(0.84, 0.72, 6, 6);
    const sp = sailGeo.attributes.position!;
    for (let v = 0; v < sp.count; v++) {
      const vx = sp.getX(v);
      const vy = sp.getY(v);
      const bulge = Math.cos((vx / 0.42) * 1.1) * Math.cos((vy / 0.36) * 1.05) * 0.16;
      sp.setZ(v, bulge);
    }
    sailGeo.computeVertexNormals();
    const sail = new THREE.Mesh(
      sailGeo,
      new THREE.MeshStandardMaterial({
        map: createStripedSailTexture(sailColor),
        side: THREE.DoubleSide,
        roughness: 0.78,
      }),
    );
    sail.position.set(0, 0.71, 0.06);
    sail.castShadow = true;
    ship.add(sail);

    // Subtle trailing foam wake ring beneath the hull
    const wake = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.72, 16),
      new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
    );
    wake.rotation.x = -Math.PI / 2;
    wake.scale.set(0.7, 1.45, 1);
    wake.position.y = 0.03;
    ship.add(wake);

    return { ship, sail };
  }

  const ships: Array<{ ship: THREE.Group; sail: THREE.Mesh; radius: number; speed: number; phase: number }> = [];
  const shipDefs = [
    { color: '#b43c2f', radius: 13.5, speed: 0.055, phase: 0.4 },
    { color: '#2b5f8c', radius: 15.8, speed: -0.042, phase: 3.4 },
  ];
  for (const sd of shipDefs) {
    const built = buildLongship(sd.color);
    built.ship.scale.setScalar(1.08);
    root.add(built.ship);
    ships.push({ ...built, radius: sd.radius, speed: sd.speed, phase: sd.phase });
  }

  const update = (t: number, dt: number, boardCenter: THREE.Vector3) => {
    mountainRing.position.set(boardCenter.x, 0, boardCenter.z);
    skerryRing.position.set(boardCenter.x, 0, boardCenter.z);

    // Gentle foam collar breathing around sea stacks
    for (const f of foamRings) {
      const s = 1 + Math.sin(t * 2.1 + f.phase) * 0.08;
      f.mesh.scale.set(s, s, 1);
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.42 + Math.sin(t * 2.1 + f.phase) * 0.18;
    }

    // Slow drifting clouds
    for (const c of clouds) {
      c.baseX += c.speed * dt;
      if (c.baseX > c.range) c.baseX = -c.range;
      c.group.position.set(
        boardCenter.x + c.baseX,
        c.baseY + Math.sin(t * 0.35 + c.phase) * 0.25,
        boardCenter.z + c.baseZ,
      );
    }

    // Soaring seabirds with sinusoidal wing-flapping!
    for (const b of birds) {
      const a = t * b.orbitSpeed + b.phase;
      const nx = boardCenter.x + Math.cos(a) * b.orbitRadius;
      const nz = boardCenter.z + Math.sin(a) * b.orbitRadius * 0.82;
      const ny = b.height + Math.sin(t * 0.85 + b.phase) * 0.42;
      b.group.position.set(nx, ny, nz);
      const dirSign = b.orbitSpeed >= 0 ? 1 : -1;
      b.group.rotation.y = -a + (dirSign > 0 ? Math.PI / 2 : -Math.PI / 2);
      // Occasional gliding pause between flaps
      const flapCycle = Math.sin(t * b.flapSpeed + b.phase);
      const glideMask = Math.max(0.25, Math.sin(t * 0.6 + b.phase * 2) * 0.5 + 0.55);
      const flapAngle = flapCycle * 0.48 * glideMask;
      b.leftWing.rotation.z = -flapAngle;
      b.rightWing.rotation.z = flapAngle;
    }

    // Bobbing longships cruising slowly around the outer fjord!
    for (const sh of ships) {
      const a = t * sh.speed + sh.phase;
      const sx = boardCenter.x + Math.cos(a) * sh.radius;
      const sz = boardCenter.z + Math.sin(a) * sh.radius;
      sh.ship.position.set(sx, 0.02 + Math.sin(t * 1.45 + sh.phase) * 0.06, sz);
      sh.ship.rotation.y = -a + (sh.speed >= 0 ? Math.PI : 0);
      sh.ship.rotation.z = Math.sin(t * 1.15 + sh.phase) * 0.07;
      sh.ship.rotation.x = Math.cos(t * 1.6 + sh.phase) * 0.04;
      sh.sail.scale.z = 0.92 + Math.sin(t * 2.2 + sh.phase) * 0.14;
    }
  };

  const setFogTint = (_fogColor: THREE.Color) => {
    // Cloud tint responds naturally to scene hemisphere & directional lights!
  };

  const dispose = () => {
    scene.remove(root);
  };

  return { update, setFogTint, dispose };
}

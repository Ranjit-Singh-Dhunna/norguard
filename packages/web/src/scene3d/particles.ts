import * as THREE from 'three';
import type { AmbientParticleKind } from './moods';

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  scaleStart: number;
  scaleEnd: number;
}

interface RingWave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  life: number;
  maxLife: number;
  driftX: number;
  driftZ: number;
}

/**
 * Lightweight GPU-friendly VFX & Particle System:
 * - Ambient floating pollen / autumn leaves / winter snowflakes / crimson embers
 * - Rising soft low-poly chimney smoke puffs from Longhouses, Forges, Huts & Campfires
 * - One-shot splash rings + spray droplets when new islands drop onto the sea
 * - Construction dust puffs when buildings pop into slots
 * - Continuous glowing combat sparks above active battlefields
 */
export class SceneParticles {
  private root = new THREE.Group();
  private ambientPoints: THREE.Points;
  private ambientPositions: Float32Array;
  private ambientSeeds: Float32Array;
  private ambientKind: AmbientParticleKind = 'pollen';
  private ambientMat: THREE.PointsMaterial;
  private ambientCount = 190;

  private bursts: BurstParticle[] = [];
  private rings: RingWave[] = [];
  private smokePuffs: SmokePuff[] = [];
  private smokeSources: THREE.Vector3[] = [];
  private smokeTimer = 0;

  private dotGeo = new THREE.IcosahedronGeometry(0.06, 0);
  private puffGeo = new THREE.IcosahedronGeometry(0.08, 1);

  constructor(private scene: THREE.Scene) {
    this.root.name = 'norguard-particles';
    this.scene.add(this.root);

    // Ambient atmosphere particle cloud (snow / golden pollen / autumn leaves / embers)
    const geo = new THREE.BufferGeometry();
    this.ambientPositions = new Float32Array(this.ambientCount * 3);
    this.ambientSeeds = new Float32Array(this.ambientCount);
    for (let i = 0; i < this.ambientCount; i++) {
      this.ambientPositions[i * 3] = (Math.random() - 0.5) * 24;
      this.ambientPositions[i * 3 + 1] = 0.4 + Math.random() * 8.5;
      this.ambientPositions[i * 3 + 2] = (Math.random() - 0.5) * 24;
      this.ambientSeeds[i] = Math.random() * Math.PI * 2;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.ambientPositions, 3));

    const tex = this.createSoftParticleTexture();
    this.ambientMat = new THREE.PointsMaterial({
      color: 0xfff3c4,
      map: tex,
      size: 0.22,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ambientPoints = new THREE.Points(geo, this.ambientMat);
    this.root.add(this.ambientPoints);
  }

  private createSoftParticleTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    return tex;
  }

  setAmbientMode(kind: AmbientParticleKind, colorHex: number) {
    this.ambientKind = kind;
    this.ambientMat.color.setHex(colorHex);
    if (kind === 'snow') {
      this.ambientMat.size = 0.16;
      this.ambientMat.opacity = 0.55;
      this.ambientMat.blending = THREE.NormalBlending;
    } else if (kind === 'embers') {
      this.ambientMat.size = 0.17;
      this.ambientMat.opacity = 0.78;
      this.ambientMat.blending = THREE.AdditiveBlending;
    } else if (kind === 'leaves') {
      this.ambientMat.size = 0.2;
      this.ambientMat.opacity = 0.62;
      this.ambientMat.blending = THREE.NormalBlending;
    } else {
      // Soft subtle golden sunlit motes — never harsh white snow dots during daytime!
      this.ambientMat.size = 0.12;
      this.ambientMat.opacity = 0.28;
      this.ambientMat.blending = THREE.AdditiveBlending;
    }
  }

  setSmokeSources(sources: THREE.Vector3[]) {
    this.smokeSources = sources;
  }

  /** Dramatic splash ring + spray droplets when a new map tile drops into the fjord! */
  spawnTileSplash(x: number, y: number, z: number) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf0fbff,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.25, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.05, z);
    this.root.add(ring);
    this.rings.push({ mesh: ring, life: 0, maxLife: 0.95, maxScale: 2.35 });

    const dropMat = new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0.92 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 1.6 + Math.random() * 1.4;
      const m = new THREE.Mesh(this.dotGeo, dropMat.clone());
      m.position.set(x + Math.cos(a) * 1.15, y + 0.12, z + Math.sin(a) * 1.15);
      this.root.add(m);
      this.bursts.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * spd, 2.2 + Math.random() * 1.6, Math.sin(a) * spd),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.3,
        gravity: 6.8,
        scaleStart: 1.2,
        scaleEnd: 0.2,
      });
    }
  }

  /** Puff of warm golden construction dust when a building pops into its slot! */
  spawnBuildDust(x: number, y: number, z: number) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf2e4c9,
      roughness: 0.95,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.random() * 0.3;
      const m = new THREE.Mesh(this.puffGeo, mat.clone());
      m.position.set(x + Math.cos(a) * 0.22, y + 0.12, z + Math.sin(a) * 0.22);
      this.root.add(m);
      this.bursts.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * 0.8, 0.7 + Math.random() * 0.7, Math.sin(a) * 0.8),
        life: 0,
        maxLife: 0.65 + Math.random() * 0.35,
        gravity: -0.4,
        scaleStart: 0.85,
        scaleEnd: 2.1,
      });
    }
  }

  /** Glowing sparks burst above active battlefields! */
  spawnCombatSparks(x: number, y: number, z: number, count = 4) {
    for (let i = 0; i < count; i++) {
      const isGold = i % 2 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isGold ? 0xfde047 : 0xf97316,
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(this.dotGeo, mat);
      m.position.set(x + (Math.random() - 0.5) * 0.45, y + 0.15, z + (Math.random() - 0.5) * 0.45);
      this.root.add(m);
      this.bursts.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, 1.5 + Math.random() * 1.8, (Math.random() - 0.5) * 2.2),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
        gravity: 3.4,
        scaleStart: 0.9,
        scaleEnd: 0.1,
      });
    }
  }

  update(t: number, dt: number, boardCenter: THREE.Vector3) {
    // 1. Update ambient particles relative to boardCenter
    this.ambientPoints.position.set(boardCenter.x, 0, boardCenter.z);
    const pos = this.ambientPositions;
    for (let i = 0; i < this.ambientCount; i++) {
      const idx = i * 3;
      const seed = this.ambientSeeds[i]!;
      let px = pos[idx]!;
      let py = pos[idx + 1]!;
      let pz = pos[idx + 2]!;

      if (this.ambientKind === 'snow') {
        py -= dt * (0.95 + (seed % 0.5));
        px += Math.sin(t * 0.8 + seed) * dt * 0.55;
        pz += Math.cos(t * 0.7 + seed) * dt * 0.45;
        if (py < 0.1) py = 9.0;
      } else if (this.ambientKind === 'leaves') {
        py -= dt * (0.55 + (seed % 0.35));
        px += Math.sin(t * 1.2 + seed) * dt * 0.85 + dt * 0.35;
        pz += Math.cos(t * 0.9 + seed) * dt * 0.5;
        if (py < 0.2) py = 8.2;
      } else if (this.ambientKind === 'embers') {
        py += dt * (0.9 + (seed % 0.6));
        px += Math.sin(t * 1.8 + seed) * dt * 0.5;
        pz += Math.cos(t * 1.5 + seed) * dt * 0.4;
        if (py > 8.5) py = 0.25;
      } else {
        // Gentle golden sunlit pollen motes floating slowly
        py += Math.sin(t * 0.55 + seed) * dt * 0.18;
        px += Math.cos(t * 0.4 + seed) * dt * 0.22;
        pz += Math.sin(t * 0.35 + seed * 1.3) * dt * 0.2;
      }

      if (px > 12) px = -12;
      if (px < -12) px = 12;
      if (pz > 12) pz = -12;
      if (pz < -12) pz = 12;

      pos[idx] = px;
      pos[idx + 1] = py;
      pos[idx + 2] = pz;
    }
    this.ambientPoints.geometry.attributes.position!.needsUpdate = true;

    // 2. Emit rising chimney smoke puffs
    this.smokeTimer += dt;
    if (this.smokeSources.length > 0 && this.smokeTimer >= 0.42) {
      this.smokeTimer = 0;
      // Pick up to 2 sources per tick so smoke feels cozy & staggered without spam
      const src = this.smokeSources[Math.floor(Math.random() * this.smokeSources.length)]!;
      const mat = new THREE.MeshStandardMaterial({
        color: 0xe6e1d6,
        roughness: 1,
        transparent: true,
        opacity: 0.52,
        flatShading: true,
      });
      const m = new THREE.Mesh(this.puffGeo, mat);
      m.position.copy(src);
      this.root.add(m);
      this.smokePuffs.push({
        mesh: m,
        origin: src.clone(),
        life: 0,
        maxLife: 2.3 + Math.random() * 0.7,
        driftX: 0.16 + Math.random() * 0.12,
        driftZ: (Math.random() - 0.5) * 0.12,
      });
    }

    // 3. Advance smoke puffs
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const p = this.smokePuffs[i]!;
      p.life += dt;
      const u = p.life / p.maxLife;
      if (u >= 1) {
        this.root.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.smokePuffs.splice(i, 1);
        continue;
      }
      p.mesh.position.set(
        p.origin.x + p.driftX * p.life + Math.sin(t * 2 + i) * 0.04,
        p.origin.y + p.life * 0.42,
        p.origin.z + p.driftZ * p.life,
      );
      const s = 0.6 + u * 1.9;
      p.mesh.scale.setScalar(s);
      (p.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - u) * 0.48;
    }

    // 4. Advance burst particles
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      b.life += dt;
      const u = b.life / b.maxLife;
      if (u >= 1) {
        this.root.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      b.vel.y -= b.gravity * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      const sc = b.scaleStart + (b.scaleEnd - b.scaleStart) * u;
      b.mesh.scale.setScalar(Math.max(0.05, sc));
      (b.mesh.material as THREE.Material & { opacity: number }).opacity = (1 - u);
    }

    // 5. Advance expanding water splash rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life += dt;
      const u = r.life / r.maxLife;
      if (u >= 1) {
        this.root.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        r.mesh.geometry.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - u, 3);
      const sc = 0.8 + ease * (r.maxScale - 0.8);
      r.mesh.scale.set(sc, sc, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.85;
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.dotGeo.dispose();
    this.puffGeo.dispose();
  }
}

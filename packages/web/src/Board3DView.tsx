import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { CreatureMoveEvent, MapTileDef, PlacedTile, ProjectedGameState, Rotation } from '@norguard/shared';
import {
  BUILDINGS,
  CLANS,
  CREATURES,
  TILES,
  getTileBounds,
  regionKey,
} from '@norguard/engine';
import { assetUrl } from './assetUrl';
import type { HoverInfo } from './BoardView';
import { getModelSprite, useModelSprites } from './modelSprites';
import {
  makeCountShieldSprite,
  makeCreatureBadgeSprite,
  makeCrispPillSprite,
} from './scene3d/badges';
import { buildLivingEnvironment, type AnimatedEnvHandle, type SafeArchipelagoBounds } from './scene3d/environment';
import { buildFractalPine } from './scene3d/fractalTrees';
import { buildCoastalEdgeTrim, buildSculptedCliffGeometry } from './scene3d/islandGeometry';
import {
  attachBuildingBanner,
  attachRunicAuraRing,
  createContactShadow,
  enhanceGlbPrototype,
} from './scene3d/modelEnhancer';
import { SCENE_MOODS, getMoodForPhase, type SceneMood } from './scene3d/moods';
import { SceneParticles } from './scene3d/particles';
import { getProceduralCliffMaps, getProceduralTerrainNormalMap } from './scene3d/proceduralMaterials';
import { createNordicWater, createSkyDome, createVolumetricLightShafts } from './scene3d/shaders';

export interface Board3DViewProps {
  state: ProjectedGameState;
  sourceTerritoryIds: Set<string>;
  destTerritoryIds: Set<string>;
  selectedTerritoryId: string | null;
  highlightColor?: string;
  highlightSlotRegionKeys?: Set<string>;
  explorePlacements: PlacedTile[] | null;
  exploreRotation: Rotation;
  activeCreatureMove?: CreatureMoveEvent | null;
  creatureReplay?: { events: CreatureMoveEvent[]; activeIndex: number } | null;
  onSelectTerritory: (territoryId: string) => void;
  onSelectSlot?: (regionKey: string) => void;
  onSelectPlacement: (placement: PlacedTile) => void;
  onSelectRotation?: (rotation: Rotation) => void;
  onSwitchTo2D: () => void;
}

const CELL_SIZE = 2.5;
const TILE_HEIGHT = 0.42;
const WATER_Y = 0.0;

/** Deterministic pseudo-random helper so terrain grain is stable across re-renders */
function seeded(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * High-res painterly terrain canvas texture + matching bump map!
 * Returns raw canvases so multi-cell polyomino tiles (Twin Valleys, Fjord Bend) can slice
 * their EXACT per-cell [cx, cy] quadrant instead of stretching the whole tile onto every cell!
 */
function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  if (!Number.isFinite(n)) return `rgba(125, 211, 252, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function createTileCanvases(
  tileId: string,
  highlightColors: Record<string, string>,
  floodBorderRegions?: Set<string>,
  floodBorderColor?: string,
): { colorCanvas: HTMLCanvasElement; bumpCanvas: HTMLCanvasElement; pxPerCell: number } {
  const def = TILES[tileId]!;
  const b = getTileBounds(def);
  const pxPerCell = 320;
  const c = document.createElement('canvas');
  c.width = b.width * pxPerCell;
  c.height = b.height * pxPerCell;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = c.width;
  bc.height = c.height;
  const bctx = bc.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, bc.width, bc.height);

  const scale = pxPerCell / 100;
  ctx.scale(scale, scale);
  bctx.scale(scale, scale);

  ctx.fillStyle = '#8aa844';
  ctx.fillRect(0, 0, b.width * 100, b.height * 100);

  const terrainPalette: Record<string, [string, string, string]> = {
    meadow: ['#a4be58', '#839f3b', '#637e2a'],
    forest: ['#87a541', '#65852c', '#455f1d'],
    rocks: ['#a8aa7f', '#878a5f', '#616544'],
    coast: ['#c2b886', '#8fa85e', '#698540'],
    snow: ['#ced9db', '#afc2c5', '#879fa3'],
  };

  for (const r of def.regions) {
    const [light, mid, dark] = terrainPalette[r.terrain] ?? terrainPalette['meadow']!;
    const safeAnchor = r.slot !== 'none' ? getSafeSlotAnchor(r) : { x: r.anchorCell.x * 100 + r.anchorPos.x, y: r.anchorCell.y * 100 + r.anchorPos.y };
    const cx = safeAnchor.x;
    const cy = safeAnchor.y;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 82);
    grad.addColorStop(0, light);
    grad.addColorStop(0.65, mid);
    grad.addColorStop(1, dark);

    const p2d = new Path2D(
      r.svgPath ?? `M ${r.anchorCell.x * 100} ${r.anchorCell.y * 100} h 100 v 100 h -100 Z`,
    );
    ctx.save();
    ctx.clip(p2d);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, b.width * 100, b.height * 100);

    // Rich organic grass tufts, soil mottling & rocky pebbles
    const baseSeed = tileId.length * 37 + r.id.charCodeAt(0) * 19;
    for (let i = 0; i < 160; i++) {
      const px = seeded(baseSeed + i * 2.3) * b.width * 100;
      const py = seeded(baseSeed + i * 5.7) * b.height * 100;
      const rad = 0.8 + seeded(baseSeed + i * 9.1) * 4.2;
      if (r.terrain === 'rocks' || r.terrain === 'snow') {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(40,45,35,0.16)';
        ctx.fillRect(px, py, rad * 1.4, rad);
        bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#606060';
        bctx.fillRect(px, py, rad * 1.4, rad);
      } else {
        ctx.fillStyle =
          i % 3 === 0
            ? 'rgba(235, 245, 175, 0.22)'
            : i % 3 === 1
              ? 'rgba(56, 84, 24, 0.18)'
              : 'rgba(130, 110, 62, 0.11)';
        ctx.beginPath();
        ctx.ellipse(px, py, rad * 1.3, rad * 0.7, seeded(i) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        bctx.fillStyle = i % 2 === 0 ? '#9c9c9c' : '#686868';
        bctx.beginPath();
        bctx.arc(px, py, rad * 0.9, 0, Math.PI * 2);
        bctx.fill();
      }
    }

    // Subtle tiny grass blade clusters
    if (r.terrain === 'meadow' || r.terrain === 'forest' || r.terrain === 'coast') {
      ctx.strokeStyle = 'rgba(42, 72, 18, 0.34)';
      ctx.lineWidth = 0.75;
      for (let i = 0; i < 42; i++) {
        const gx = seeded(baseSeed + 500 + i * 3.9) * b.width * 100;
        const gy = seeded(baseSeed + 500 + i * 8.1) * b.height * 100;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - 1.2, gy - 3);
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 1.3, gy - 2.8);
        ctx.stroke();
      }
    }

    // Dark recessed vignette along region interior edges for carved depth
    ctx.strokeStyle = 'rgba(28, 38, 16, 0.26)';
    ctx.lineWidth = 5;
    ctx.stroke(p2d);

    const hl = highlightColors[r.id];
    if (hl) {
      ctx.fillStyle = hl;
      ctx.fill(p2d);
    }
    // Luminous inner shoreline glow for clicked waterflow/flood-fill territory selection!
    if (floodBorderRegions?.has(r.id)) {
      ctx.strokeStyle = floodBorderColor ?? 'rgba(125, 211, 252, 0.9)';
      ctx.lineWidth = 4.5;
      ctx.stroke(p2d);
    }
    ctx.restore();

    // Dedicated recessed building pad with carved inner drop shadow (guaranteed strictly inside border!)
    if (r.slot !== 'none') {
      ctx.save();
      ctx.translate(cx, cy);
      bctx.save();
      bctx.translate(cx, cy);
      if (r.slot === 'large') {
        const s = 12.6;
        const o = 5.2;
        const drawOct = (c2: CanvasRenderingContext2D) => {
          c2.beginPath();
          c2.moveTo(-o, -s);
          c2.lineTo(o, -s);
          c2.lineTo(s, -o);
          c2.lineTo(s, o);
          c2.lineTo(o, s);
          c2.lineTo(-o, s);
          c2.lineTo(-s, o);
          c2.lineTo(-s, -o);
          c2.closePath();
        };
        drawOct(ctx);
        ctx.fillStyle = 'rgba(226, 216, 180, 0.9)';
        ctx.fill();
        ctx.lineWidth = 1.9;
        ctx.strokeStyle = '#3c422c';
        ctx.stroke();
        drawOct(bctx);
        bctx.fillStyle = '#484848';
        bctx.fill();
      } else {
        const s = 9.8;
        ctx.fillStyle = 'rgba(226, 216, 180, 0.9)';
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.lineWidth = 1.9;
        ctx.strokeStyle = '#3c422c';
        ctx.strokeRect(-s, -s, s * 2, s * 2);
        bctx.fillStyle = '#484848';
        bctx.fillRect(-s, -s, s * 2, s * 2);
        if (r.slot === 'small-stone') {
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.moveTo(0, -4.8);
          ctx.lineTo(4.2, 3.8);
          ctx.lineTo(-4.2, 3.8);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
      bctx.restore();
    }
  }

  // Painted paw print beside Cave Dens
  for (const d of def.decorations ?? []) {
    if (d.kind === 'paw') {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.scale(d.scale ?? 1, d.scale ?? 1);
      ctx.fillStyle = '#1d2219';
      ctx.beginPath();
      ctx.ellipse(0, 2, 4.2, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const [px, py] of [[-4.2, -2.8], [-1.3, -4.6], [1.8, -4.4], [4.3, -2.4]]) {
        ctx.beginPath();
        ctx.arc(px!, py!, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Subtle ground foundation seam under the real 3D stone/timber/crag walls (no dashed lines!)
  for (const br of def.internalBorders) {
    if (!br.svgPath) continue;
    const p2d = new Path2D(br.svgPath);
    ctx.lineCap = 'round';
    ctx.setLineDash([]);
    ctx.lineWidth = br.type === 'rough' ? 8 : 5.5;
    ctx.strokeStyle = br.type === 'rough' ? 'rgba(62, 52, 36, 0.58)' : 'rgba(68, 72, 62, 0.38)';
    ctx.stroke(p2d);

    if (br.type === 'rough') {
      bctx.lineWidth = 8;
      bctx.strokeStyle = '#c8c8c8';
      bctx.stroke(p2d);
    }
  }
  ctx.setLineDash([]);

  // Subtle ground seam for outer borders (real 3D walls stand along these edges!)
  for (const e of def.edges) {
    if (!e.outerBorder) continue;
    const x0 = e.cell.x * 100;
    const y0 = e.cell.y * 100;
    ctx.beginPath();
    if (e.dir === 'N') {
      ctx.moveTo(x0 + 2, y0 + 3.2);
      ctx.lineTo(x0 + 98, y0 + 3.2);
    } else if (e.dir === 'E') {
      ctx.moveTo(x0 + 96.8, y0 + 2);
      ctx.lineTo(x0 + 96.8, y0 + 98);
    } else if (e.dir === 'S') {
      ctx.moveTo(x0 + 2, y0 + 96.8);
      ctx.lineTo(x0 + 98, y0 + 96.8);
    } else {
      ctx.moveTo(x0 + 3.2, y0 + 2);
      ctx.lineTo(x0 + 3.2, y0 + 98);
    }
    ctx.setLineDash([]);
    ctx.lineWidth = e.outerBorder === 'rough' ? 7 : 5;
    ctx.strokeStyle = e.outerBorder === 'rough' ? 'rgba(62, 52, 36, 0.55)' : 'rgba(68, 72, 62, 0.35)';
    ctx.stroke();
  }
  ctx.setLineDash([]);

  return { colorCanvas: c, bumpCanvas: bc, pxPerCell };
}

/** Slices the exact [cellX, cellY] 1x1 quadrant from a multi-cell tile canvas! */
function sliceCellTexture(
  src: HTMLCanvasElement,
  cellX: number,
  cellY: number,
  pxPerCell: number,
  isColor: boolean,
): THREE.CanvasTexture {
  const out = document.createElement('canvas');
  out.width = pxPerCell;
  out.height = pxPerCell;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(
    src,
    cellX * pxPerCell,
    cellY * pxPerCell,
    pxPerCell,
    pxPerCell,
    0,
    0,
    pxPerCell,
    pxPerCell,
  );
  const tex = new THREE.CanvasTexture(out);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Builds charming 3D diorama trees, boulders, campfires, caves, ruins & ponds */
function build3DDecoration(dec: { kind: string; x: number; y: number; scale?: number }): THREE.Object3D | null {
  const g = new THREE.Group();
  const s = dec.scale ?? 1;
  g.scale.setScalar(s);

  const cast = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  };

  if (dec.kind === 'trees' || dec.kind === 'fruit_tree') {
    const pine = buildFractalPine(Math.round(dec.x * 7 + dec.y * 13), 0.28, false);
    g.add(pine);
    if (dec.kind === 'fruit_tree') {
      for (const [ax, ay, az] of [[-0.08, 0.22, 0.105], [0.075, 0.29, 0.075], [0.015, 0.37, 0.045]]) {
        const apple = new THREE.Mesh(
          new THREE.SphereGeometry(0.032, 8, 7),
          new THREE.MeshStandardMaterial({ color: 0xc52f25, roughness: 0.45 }),
        );
        apple.position.set(ax!, ay!, az!);
        cast(apple);
      }
    }
    return g;
  }

  if (dec.kind === 'rocks') {
    const r1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.13, 0),
      new THREE.MeshStandardMaterial({ color: 0x727d70, roughness: 0.9 }),
    );
    r1.position.y = 0.06;
    r1.scale.set(1.2, 0.72, 0.95);
    cast(r1);
    const r2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.08, 0),
      new THREE.MeshStandardMaterial({ color: 0x8f9a89, roughness: 0.88 }),
    );
    r2.position.set(0.1, 0.04, 0.06);
    cast(r2);
    return g;
  }

  if (dec.kind === 'cave') {
    const mound = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: 0x576348, roughness: 0.92 }),
    );
    mound.position.y = 0.1;
    mound.scale.set(1.25, 0.92, 0.95);
    cast(mound);
    const dark = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x16110e, roughness: 1 }),
    );
    dark.position.set(0, 0.08, 0.17);
    g.add(dark);
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 8),
      new THREE.MeshStandardMaterial({
        color: 0xffb36b,
        emissive: 0xff6200,
        emissiveIntensity: 2.6,
        toneMapped: false,
      }),
    );
    ember.position.set(0, 0.05, 0.18);
    g.add(ember);
    return g;
  }

  if (dec.kind === 'campfire') {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.025, 6, 10),
      new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    cast(ring);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.16, 6),
      new THREE.MeshStandardMaterial({
        color: 0xffe48f,
        emissive: 0xff8c1a,
        emissiveIntensity: 2.8,
        toneMapped: false,
      }),
    );
    flame.position.y = 0.09;
    flame.userData.flicker = true;
    g.add(flame);
    return g;
  }

  if (dec.kind === 'ruin') {
    const p1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.24, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x82909c, roughness: 0.85 }),
    );
    p1.position.set(-0.1, 0.12, 0);
    cast(p1);
    const p2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.28, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x6f7c88, roughness: 0.85 }),
    );
    p2.position.set(0.1, 0.14, 0);
    cast(p2);
    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.065, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x9aa6b2, roughness: 0.82 }),
    );
    lintel.position.y = 0.28;
    cast(lintel);
    return g;
  }

  if (dec.kind === 'pond') {
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.02, 18),
      new THREE.MeshStandardMaterial({ color: 0xd8d0a8, roughness: 0.9 }),
    );
    rim.position.y = 0.005;
    rim.receiveShadow = true;
    g.add(rim);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.025, 18),
      new THREE.MeshStandardMaterial({ color: 0x5ab1d4, roughness: 0.18, metalness: 0.22 }),
    );
    water.position.y = 0.008;
    water.receiveShadow = true;
    g.add(water);
    return g;
  }

  if (dec.kind === 'berries') {
    const bush = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.1, 1),
      new THREE.MeshStandardMaterial({ color: 0x457b28, roughness: 0.86 }),
    );
    bush.position.y = 0.07;
    cast(bush);
    for (const [bx, by, bz] of [[-0.05, 0.1, 0.07], [0.05, 0.08, 0.08], [0, 0.13, 0.04]]) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.024, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
      );
      b.position.set(bx!, by!, bz!);
      g.add(b);
    }
    return g;
  }

  return null;
}

/** Real animated 3D downward beacon arrow + ground ring pointing straight at a specific tile/sub-region! */
function build3DPointerBeacon(color: number, x: number, y: number, z: number): { group: THREE.Group; arrow: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.34, 24),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.015;
  group.add(ring);

  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.34, 6),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.25 }),
  );
  arrow.rotation.x = Math.PI; // points straight DOWN onto the target sub-region!
  arrow.position.y = 0.92;
  arrow.castShadow = true;
  group.add(arrow);

  return { group, arrow };
}

const glbCache = new Map<string, Promise<THREE.Group>>();
const sharedLoader = new GLTFLoader();

function loadGlbPrototype(modelId: string): Promise<THREE.Group> {
  let p = glbCache.get(modelId);
  if (!p) {
    p = new Promise<THREE.Group>((resolve, reject) => {
      sharedLoader.load(
        assetUrl(`/models/${modelId}.glb`),
        (gltf) => {
          // Keep Runestone, Menhir, and Altar of Kings in their exact original look per user request!
          if (modelId !== 'runestone' && modelId !== 'menhir' && modelId !== 'altar_of_kings') {
            enhanceGlbPrototype(modelId, gltf.scene);
          }
          resolve(gltf.scene);
        },
        undefined,
        (err) => reject(err),
      );
    });
    glbCache.set(modelId, p);
  }
  return p;
}

function getSquadOffsets3D(count: number): Array<{ dx: number; dz: number }> {
  const n = Math.min(count, 6);
  const cols = n <= 2 ? n : n <= 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const dx = n >= 5 ? 0.14 : 0.17;
  const dz = n >= 5 ? 0.15 : 0.18;
  return Array.from({ length: n }, (_, i) => ({
    dx: (i % cols - (cols - 1) / 2) * dx,
    dz: (Math.floor(i / cols) - (rows - 1) / 2) * dz,
  }));
}

/** Samples an SVG path into evenly-spaced 3D tangent segments for real `.glb` walls! */
function samplePathSegments(svgPath: string, spacingSvgUnits = 26): Array<{ x: number; y: number; angle: number; len: number }> {
  const ns = 'http://www.w3.org/2000/svg';
  const pathEl = document.createElementNS(ns, 'path');
  pathEl.setAttribute('d', svgPath);
  const totalLen = pathEl.getTotalLength();
  if (!Number.isFinite(totalLen) || totalLen < 4) return [];
  const count = Math.max(1, Math.round(totalLen / spacingSvgUnits));
  const segLen = totalLen / count;
  const out: Array<{ x: number; y: number; angle: number; len: number }> = [];
  for (let i = 0; i < count; i++) {
    const d0 = i * segLen;
    const d1 = Math.min(totalLen, (i + 1) * segLen);
    const p0 = pathEl.getPointAtLength(d0);
    const p1 = pathEl.getPointAtLength(d1);
    out.push({
      x: (p0.x + p1.x) / 2,
      y: (p0.y + p1.y) / 2,
      angle: Math.atan2(p1.y - p0.y, p1.x - p0.x),
      len: Math.hypot(p1.x - p0.x, p1.y - p0.y),
    });
  }
  return out;
}

/** Places real 3D normal/rough wall segments along every internal & outer bordered edge of a tile */
function attach3DBorderWalls(
  tileGroup: THREE.Group,
  tileId: string,
  topY: number,
  isCancelled: () => boolean,
  scaleMult = 1,
) {
  const def = TILES[tileId];
  if (!def) return;
  const b = getTileBounds(def);

  const wallJobs: Array<{ kind: 'normal' | 'rough'; x: number; y: number; angle: number; len: number }> = [];

  for (const br of def.internalBorders) {
    if (!br.svgPath) continue;
    const kind: 'normal' | 'rough' = br.type === 'normal' ? 'normal' : 'rough';
    const segs = samplePathSegments(br.svgPath, kind === 'rough' ? 24 : 26);
    for (const s of segs) wallJobs.push({ kind, ...s });
  }
  for (const e of def.edges) {
    if (!e.outerBorder) continue;
    const kind: 'normal' | 'rough' = e.outerBorder === 'normal' ? 'normal' : 'rough';
    const x0 = e.cell.x * 100;
    const y0 = e.cell.y * 100;
    const d =
      e.dir === 'N'
        ? `M ${x0 + 4} ${y0 + 3.5} L ${x0 + 96} ${y0 + 3.5}`
        : e.dir === 'E'
          ? `M ${x0 + 96.5} ${y0 + 4} L ${x0 + 96.5} ${y0 + 96}`
          : e.dir === 'S'
            ? `M ${x0 + 4} ${y0 + 96.5} L ${x0 + 96} ${y0 + 96.5}`
            : `M ${x0 + 3.5} ${y0 + 4} L ${x0 + 3.5} ${y0 + 96}`;
    const segs = samplePathSegments(d, kind === 'rough' ? 24 : 26);
    for (const s of segs) wallJobs.push({ kind, ...s });
  }
  if (wallJobs.length === 0) return;

  const needNormal = wallJobs.some((w) => w.kind === 'normal');
  const needRough = wallJobs.some((w) => w.kind === 'rough');
  // Switched visuals per user request: `normal` (1pt) renders the stone ridge model, `rough` (2pts) renders the wood/fieldstone fence model!
  Promise.all([
    needNormal ? loadGlbPrototype('border_wall_rough') : Promise.resolve(null),
    needRough ? loadGlbPrototype('border_wall_normal') : Promise.resolve(null),
  ]).then(([normalProto, roughProto]) => {
    if (isCancelled()) return;
    for (const w of wallJobs) {
      const proto = w.kind === 'rough' ? roughProto : normalProto;
      if (!proto) continue;
      const seg = proto.clone(true);
      const worldLen = (w.len / 100) * CELL_SIZE * 0.98;
      const sx = (worldLen / 0.54) * scaleMult;
      const sy = (w.kind === 'rough' ? 1.0 : 0.95) * scaleMult;
      const sz = (w.kind === 'rough' ? 1.05 : 0.95) * scaleMult;
      seg.scale.set(sx, sy, sz);
      seg.position.set(
        (w.x / 100 - b.width / 2) * CELL_SIZE,
        topY - 0.004,
        (w.y / 100 - b.height / 2) * CELL_SIZE,
      );
      seg.rotation.y = -w.angle;
      seg.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          ch.castShadow = true;
          ch.receiveShadow = true;
        }
      });
      tileGroup.add(seg);
    }
  });
}

function worldFromSvg(svgX: number, svgY: number): { x: number; z: number } {
  return { x: (svgX / 100) * CELL_SIZE, z: (svgY / 100) * CELL_SIZE };
}

/** Samples a region SVG path into a closed polygon in tile-local coords (0..100*W, 0..100*H). */
function sampleRegionPolygon(region: MapTileDef['regions'][number]): Array<{ x: number; y: number }> {
  const pathStr =
    region.svgPath ??
    `M ${region.anchorCell.x * 100} ${region.anchorCell.y * 100} h 100 v 100 h -100 Z`;
  const ns = 'http://www.w3.org/2000/svg';
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', pathStr);
  const length = path.getTotalLength();
  if (!Number.isFinite(length) || length < 1) return [];
  const boundary: Array<{ x: number; y: number }> = [];
  const steps = Math.max(48, Math.ceil(length / 3));
  for (let i = 0; i < steps; i++) {
    const p = path.getPointAtLength((i / steps) * length);
    boundary.push({ x: p.x, y: p.y });
  }
  return boundary;
}

function pointInPoly(x: number, y: number, poly: Array<{ x: number; y: number }>): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      hit = !hit;
    }
  }
  return hit;
}

function distanceToPoly(x: number, y: number, poly: Array<{ x: number; y: number }>): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / (vx * vx + vy * vy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - t * vx, y - a.y - t * vy));
  }
  return best;
}

/**
 * Find the safest interior point in FULL tile-local coords (0..100*W, 0..100*H)
 * maximizing clearance from ALL region boundaries & walls (never falls back onto a wall!).
 */
function getSafeSlotAnchor(region: MapTileDef['regions'][number]): { x: number; y: number } {
  const targetX = region.anchorCell.x * 100 + region.anchorPos.x;
  const targetY = region.anchorCell.y * 100 + region.anchorPos.y;
  const poly = sampleRegionPolygon(region);
  if (poly.length < 3) return { x: targetX, y: targetY };

  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const minX = Math.max(0, Math.min(...xs));
  const maxX = Math.max(...xs);
  const minY = Math.max(0, Math.min(...ys));
  const maxY = Math.max(...ys);

  let best = { x: targetX, y: targetY };
  let bestClear = -1;
  let bestScore = -Infinity;
  const preferredClear = region.slot === 'large' ? 14 : 11;

  for (let y = minY + 4; y <= maxY - 4; y += 2.5) {
    for (let x = minX + 4; x <= maxX - 4; x += 2.5) {
      if (!pointInPoly(x, y, poly)) continue;
      const edge = distanceToPoly(x, y, poly);
      // Track absolute maximum-clearance fallback in case a region is very narrow
      if (edge > bestClear && bestScore === -Infinity) {
        bestClear = edge;
        best = { x, y };
      }
      if (edge >= preferredClear) {
        const score = edge * 1.4 - Math.hypot(x - targetX, y - targetY) * 0.25;
        if (score > bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
  }
  return best;
}

/**
 * Picks N well-separated safe interior spots strictly inside a region's polygon,
 * keeping clear of building slots & borders so resources & troops never spill across walls!
 */
function pickRegionSpots(
  region: MapTileDef['regions'][number],
  avoid: Array<{ x: number; y: number; r: number }>,
  count: number,
  minWallDist = 8,
): Array<{ x: number; y: number }> {
  const poly = sampleRegionPolygon(region);
  if (poly.length < 3 || count <= 0) {
    return [{ x: region.anchorCell.x * 100 + region.anchorPos.x, y: region.anchorCell.y * 100 + region.anchorPos.y }];
  }
  const minX = Math.min(...poly.map((p) => p.x));
  const maxX = Math.max(...poly.map((p) => p.x));
  const minY = Math.min(...poly.map((p) => p.y));
  const maxY = Math.max(...poly.map((p) => p.y));

  const candidates: Array<{ x: number; y: number; wall: number }> = [];
  for (let y = minY + 5; y <= maxY - 5; y += 3.5) {
    for (let x = minX + 5; x <= maxX - 5; x += 3.5) {
      if (!pointInPoly(x, y, poly)) continue;
      const wall = distanceToPoly(x, y, poly);
      if (wall >= minWallDist - 2) {
        candidates.push({ x, y, wall });
      }
    }
  }

  const chosen: Array<{ x: number; y: number }> = [];
  for (let k = 0; k < count; k++) {
    let bestPt: { x: number; y: number } | null = null;
    let bestVal = -Infinity;
    for (const c of candidates) {
      const avoidClear = avoid.reduce((m, a) => Math.min(m, Math.hypot(c.x - a.x, c.y - a.y) - a.r), 26);
      const chosenClear = chosen.reduce((m, a) => Math.min(m, Math.hypot(c.x - a.x, c.y - a.y) - 11), 26);
      const val = Math.min(c.wall * 1.15, 22) + Math.min(avoidClear, 18) * 1.35 + Math.min(chosenClear, 18) * 1.1;
      if (val > bestVal) {
        bestVal = val;
        bestPt = { x: c.x, y: c.y };
      }
    }
    if (bestPt) chosen.push(bestPt);
  }
  return chosen.length > 0
    ? chosen
    : [{ x: region.anchorCell.x * 100 + region.anchorPos.x, y: region.anchorCell.y * 100 + region.anchorPos.y }];
}

/** Exact region hit-test inside a tile using local coords (0..100*W, 0..100*H). */
function findRegionAtTilePoint(def: MapTileDef, localX: number, localY: number): string {
  for (const r of def.regions) {
    const poly = sampleRegionPolygon(r);
    if (poly.length >= 3 && pointInPoly(localX, localY, poly)) {
      return r.id;
    }
  }
  return def.regions[0]!.id;
}

function makePillSprite(text: string, bg: string, fg: string, border: string): THREE.Sprite {
  return makeCrispPillSprite(text, bg, fg, border, 0.92, 0.24);
}

export function Board3DView({
  state,
  sourceTerritoryIds,
  destTerritoryIds,
  selectedTerritoryId,
  highlightColor,
  highlightSlotRegionKeys,
  explorePlacements,
  exploreRotation,
  activeCreatureMove,
  creatureReplay,
  onSelectTerritory,
  onSelectSlot,
  onSelectPlacement,
  onSelectRotation,
  onSwitchTo2D,
}: Board3DViewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneObjectsRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const pickablesRef = useRef<THREE.Object3D[]>([]);
  const animatedRefs = useRef<
    Array<{
      obj: THREE.Object3D;
      mode: 'bob' | 'flicker' | 'ripple' | 'creatureArc' | 'trailFade' | 'tileDrop' | 'popIn' | 'sway' | 'breathe' | 'bannerWave' | 'spinHalo' | 'pulseHalo';
      baseY: number;
      phase: number;
      from?: THREE.Vector3;
      to?: THREE.Vector3;
      startedAt?: number;
      duration?: number;
      targetScale?: number;
    }>
  >([]);
  const stateRef = useRef(state);
  stateRef.current = state;
  const clockRef = useRef<THREE.Clock | null>(null);
  const didInitialCenterRef = useRef(false);
  const prevClosedIdsRef = useRef<Set<string> | null>(null);
  const prevTileKeysRef = useRef<Set<string> | null>(null);
  const prevBuildingKeysRef = useRef<Set<string> | null>(null);
  const boardCenterVecRef = useRef(new THREE.Vector3(2.5, 0, 2.5));
  const boardSpanRef = useRef(6);
  const safeBoundsRef = useRef<SafeArchipelagoBounds>({ halfX: 3, halfZ: 3, maxRadius: 4.5 });
  const waterMaskUpdaterRef = useRef<
    ((coords: Array<{ x: number; y: number; w: number; h: number }>, cellSize: number) => void) | null
  >(null);
  const particlesRef = useRef<SceneParticles | null>(null);
  const targetMoodRef = useRef<SceneMood>(SCENE_MOODS['day']!);
  const [recentClosedIds, setRecentClosedIds] = useState<Set<string>>(new Set());
  const [panMode, setPanMode] = useState(true);
  const [hover, setHover] = useState<{ info: HoverInfo; x: number; y: number } | null>(null);

  const callbacksRef = useRef({ onSelectTerritory, onSelectSlot, onSelectPlacement, onSelectRotation });
  callbacksRef.current = { onSelectTerritory, onSelectSlot, onSelectPlacement, onSelectRotation };

  const clanColors = useMemo(() => state.players.map((p) => CLANS[p.clanId].color), [state.players]);
  useModelSprites(clanColors);

  const filteredGhosts = useMemo(() => {
    if (!explorePlacements) return [];
    const exact = explorePlacements.filter((p) => p.rotation === exploreRotation);
    return exact.length > 0 ? exact : explorePlacements;
  }, [explorePlacements, exploreRotation]);

  const boardCenter = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const pt of [...state.placedTiles, ...filteredGhosts]) {
      const def = TILES[pt.tileId];
      if (!def) continue;
      const b = getTileBounds(def);
      const w = pt.rotation === 90 || pt.rotation === 270 ? b.height : b.width;
      const h = pt.rotation === 90 || pt.rotation === 270 ? b.width : b.height;
      minX = Math.min(minX, pt.x);
      minY = Math.min(minY, pt.y);
      maxX = Math.max(maxX, pt.x + w);
      maxY = Math.max(maxY, pt.y + h);
    }
    if (!Number.isFinite(minX)) return { x: 1, z: 1, span: 4, halfX: 2, halfZ: 2, maxRadius: 3 };
    const halfX = ((maxX - minX) / 2) * CELL_SIZE;
    const halfZ = ((maxY - minY) / 2) * CELL_SIZE;
    return {
      x: ((minX + maxX) / 2) * CELL_SIZE,
      z: ((minY + maxY) / 2) * CELL_SIZE,
      span: Math.max(maxX - minX, maxY - minY, 2) * CELL_SIZE,
      halfX,
      halfZ,
      maxRadius: Math.hypot(halfX, halfZ),
    };
  }, [state.placedTiles, filteredGhosts]);

  // Detect newly closed territories so their ★ Fame badge appears TEMPORARILY (3.6s) instead of permanently!
  useEffect(() => {
    const curClosed = new Set(
      Object.values(state.territories)
        .filter((t) => t.isClosed)
        .map((t) => t.id),
    );
    if (prevClosedIdsRef.current === null) {
      prevClosedIdsRef.current = curClosed;
      return;
    }
    const newly: string[] = [];
    for (const id of curClosed) {
      if (!prevClosedIdsRef.current.has(id)) newly.push(id);
    }
    prevClosedIdsRef.current = curClosed;
    if (newly.length > 0) {
      setRecentClosedIds((prev) => new Set([...prev, ...newly]));
      const timer = window.setTimeout(() => {
        setRecentClosedIds((prev) => {
          const next = new Set(prev);
          for (const id of newly) next.delete(id);
          return next;
        });
      }, 3600);
      return () => window.clearTimeout(timer);
    }
  }, [state.territories]);

  const setCameraPreset = (preset: 'diorama' | 'low' | 'top') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const d = Math.max(7.2, boardCenter.span * 1.38);
    ctrl.target.set(boardCenter.x, 0.22, boardCenter.z);
    if (preset === 'low') {
      cam.position.set(boardCenter.x + d * 0.58, d * 0.36, boardCenter.z + d * 0.78);
    } else if (preset === 'top') {
      cam.position.set(boardCenter.x, d * 1.3, boardCenter.z + 0.01);
    } else {
      cam.position.set(boardCenter.x - d * 0.28, d * 0.78, boardCenter.z + d * 0.9);
    }
    ctrl.update();
  };

  // Switch left-drag between Orbit 360° and Pan/Move camera (super handy on laptop trackpads!)
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    ctrl.mouseButtons = panMode
      ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  }, [panMode]);

  // 1. Initialize persistent Three.js WebGL Diorama Scene once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    const initialMood = SCENE_MOODS['day']!;
    scene.background = new THREE.Color(initialMood.fogColor);
    const fog = new THREE.Fog(initialMood.fogColor, initialMood.fogNear, initialMood.fogFar);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(38, Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1), 0.1, 320);
    camera.position.set(0, 6.2, 7.6);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth || 800, host.clientHeight || 600);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initialMood.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    // Subtle real-time sky environment reflections without washing out bright snow/grass tiles!
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.22;

    // Post-processing: GTAO ambient occlusion + selective HDR emissive bloom (matte tiles never glow!)
    const initW = Math.max(host.clientWidth || 800, 1);
    const initH = Math.max(host.clientHeight || 600, 1);
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const gtaoPass = new GTAOPass(scene, camera, initW, initH);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.blendIntensity = 0.58;
    gtaoPass.updateGtaoMaterial({
      radius: 0.42,
      distanceExponent: 1.35,
      thickness: 0.9,
      distanceFallOff: 0.9,
      scale: 1.0,
      samples: 12,
    });
    gtaoPass.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 4,
      radiusExponent: 1,
      rings: 2,
      samples: 12,
    });
    composer.addPass(gtaoPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(initW, initH),
      0.22,
      0.5,
      1.15, // selective threshold: sun disc, flames, beacons & glowing runes bloom; tiles stay matte!
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    const controls = new OrbitControls(camera, renderer.domElement);
    // The mode effect runs before this one on first mount, when controlsRef is
    // still empty. Apply the current mode here too so the visible default and
    // actual left-drag behavior always agree.
    controls.mouseButtons = panMode
      ? { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
      : { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.screenSpacePanning = false; // pan smoothly along the horizontal map plane!
    controls.zoomToCursor = true; // zoom directly onto ANY tile under your cursor!
    controls.panSpeed = 1.1;
    controls.maxPolarAngle = Math.PI / 2 - 0.1; // scenic low horizon angle peeking past mountain peaks!
    controls.minDistance = 2.4;
    controls.maxDistance = 48.0; // expansive scenic zoom-out seeing beyond mountain peaks!
    controlsRef.current = controls;

    // 1. Custom GLSL Nordic Sky Dome with Sun Disc, Horizon Glow & Winter Northern Lights!
    const sky = createSkyDome();
    scene.add(sky.mesh);

    // 2. Three-point Painterly Nordic Lighting (Golden Sun + Cool Fjord Fill + Crisp Bad North Rim!)
    const hemi = new THREE.HemisphereLight(initialMood.hemiSky, initialMood.hemiGround, initialMood.hemiIntensity);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(initialMood.sunColor, initialMood.sunIntensity);
    sun.position.set(...initialMood.sunPos);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 52;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.022;
    sun.shadow.radius = 3.6;
    sun.shadow.blurSamples = 12;
    scene.add(sun);
    scene.add(sun.target);

    const fill = new THREE.DirectionalLight(initialMood.fillColor, initialMood.fillIntensity);
    fill.position.set(-12, 8, -10);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(initialMood.rimColor, initialMood.rimIntensity);
    rim.position.set(-6, 7, 14);
    scene.add(rim);

    // 3. Custom GLSL Stylized Nordic Fjord Water with Real-Time Planar Reflections & Shoreline Foam!
    const nordicWater = createNordicWater();
    nordicWater.setReflectionSize(initW, initH);
    scene.add(nordicWater.mesh);
    waterMaskUpdaterRef.current = nordicWater.updateIslandMask;

    // 3b. Volumetric Crepuscular God-Ray Shafts aligned dynamically with the sun!
    const volumetric = createVolumetricLightShafts();
    scene.add(volumetric.group);

    // 4. Living Nordic Archipelago (Snowy Fjord Mountains, Sea Stacks, Clouds, Flapping Birds & Longships!)
    const livingEnv: AnimatedEnvHandle = buildLivingEnvironment(scene);

    // 5. GPU-Friendly Particle & VFX Manager (Snow/Leaves/Pollen/Embers, Chimney Smoke, Splashes & Sparks!)
    const particles = new SceneParticles(scene);
    particlesRef.current = particles;
    let activeParticleKind = initialMood.particleKind;
    particles.setAmbientMode(initialMood.particleKind, initialMood.particleColor);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    sceneObjectsRef.current = dynamicGroup;

    // Keyboard WASD / Arrow-Key smooth camera panning
    const keysDown = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      keysDown.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => keysDown.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Raycaster for crisp hover & clicks
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const getHit = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickablesRef.current, true);

      // Build-slot hitboxes take priority when actively choosing a build location!
      for (const h of hits) {
        let cur: THREE.Object3D | null = h.object;
        while (cur) {
          if (cur.userData?.slotRegionKey) return { obj: cur, point: h.point };
          cur = cur.parent;
        }
      }
      // Placement ghost & auto-rotate hitboxes
      for (const h of hits) {
        let cur: THREE.Object3D | null = h.object;
        while (cur) {
          if (cur.userData?.placement || cur.userData?.rotateTo !== undefined) return { obj: cur, point: h.point };
          cur = cur.parent;
        }
      }
      // Exact sub-region tile hit (checks exact SVG polygon path under the 3D hit point!)
      for (const h of hits) {
        let cur: THREE.Object3D | null = h.object;
        while (cur) {
          if (cur.userData?.tileHit) return { obj: cur, point: h.point };
          cur = cur.parent;
        }
      }
      for (const h of hits) {
        let cur: THREE.Object3D | null = h.object;
        while (cur) {
          if (cur.userData?.territoryId) return { obj: cur, point: h.point };
          cur = cur.parent;
        }
      }
      for (const h of hits) {
        let cur: THREE.Object3D | null = h.object;
        while (cur) {
          if (cur.userData?.hoverInfo) return { obj: cur, point: h.point };
          cur = cur.parent;
        }
      }
      return null;
    };

    const resolveTileHit = (hitObj: THREE.Object3D, hitPoint: THREE.Vector3): { territoryId: string; hoverInfo: HoverInfo } | null => {
      const th = hitObj.userData?.tileHit as { tileId: string; placedIdx: number; ptX: number; ptY: number; rotation: Rotation; bWidth: number; bHeight: number } | undefined;
      if (!th) return null;
      const def = TILES[th.tileId];
      if (!def) return null;
      // Convert hit point into tile group's local unrotated coordinates (0..100*W, 0..100*H)
      const parent = hitObj.parent;
      if (!parent) return null;
      const local = parent.worldToLocal(hitPoint.clone());
      const svgX = (local.x / CELL_SIZE + th.bWidth / 2) * 100;
      const svgY = (local.z / CELL_SIZE + th.bHeight / 2) * 100;
      const regId = findRegionAtTilePoint(def, svgX, svgY);
      const rk = regionKey(th.tileId, th.placedIdx, regId);
      const st = stateRef.current;
      const terr = Object.values(st.territories).find((t) => t.memberRegions.includes(rk));
      if (!terr) return null;
      const rdef = def.regions.find((r) => r.id === regId);
      const resParts = [
        rdef?.resources.food ? `${rdef.resources.food} Cattle (Food)` : '',
        rdef?.resources.wood ? `${rdef.resources.wood} Timber (Wood)` : '',
        rdef?.resources.lore ? `${rdef.resources.lore} Stone` : '',
      ].filter(Boolean);
      return {
        territoryId: terr.id,
        hoverInfo: {
          title: terr.name,
          tag: terr.isClosed
            ? `Closed Territory (+${terr.closedFame}★ Harvest)`
            : `Open Territory · ${terr.tileCount} tile(s)`,
          lines: [
            `Sub-region: ${resParts.join(' · ') || 'No resources'}`,
            `Territory total: ${terr.resources.food}F · ${terr.resources.wood}W · ${terr.resources.lore}S`,
            terr.ownerId
              ? `Controlled by ${st.players.find((p) => p.id === terr.ownerId)?.name}`
              : 'Neutral / unclaimed',
          ],
        },
      };
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      const res = getHit(e);
      if (!res) {
        renderer.domElement.style.cursor = 'grab';
        setHover(null);
        return;
      }
      const { obj, point } = res;
      if (obj.userData?.tileHit) {
        // User requested: do NOT show hover info card over plain tiles!
        renderer.domElement.style.cursor = 'pointer';
        setHover(null);
        return;
      }
      if (obj.userData?.hoverInfo) {
        renderer.domElement.style.cursor = 'pointer';
        setHover({ info: obj.userData.hoverInfo as HoverInfo, x: e.clientX, y: e.clientY });
      } else if (obj.userData?.placement || obj.userData?.territoryId || obj.userData?.slotRegionKey) {
        renderer.domElement.style.cursor = 'pointer';
        setHover(null);
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHover(null);
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const res = getHit(e);
      if (!res) {
        // Clicking open blue sea clears the selected territory info card!
        callbacksRef.current.onSelectTerritory('');
        return;
      }
      const { obj, point } = res;
      if (obj.userData?.placement) {
        callbacksRef.current.onSelectPlacement(obj.userData.placement as PlacedTile);
      } else if (obj.userData?.rotateTo !== undefined) {
        callbacksRef.current.onSelectRotation?.(obj.userData.rotateTo as Rotation);
      } else if (obj.userData?.slotRegionKey && callbacksRef.current.onSelectSlot) {
        callbacksRef.current.onSelectSlot(obj.userData.slotRegionKey as string);
      } else if (obj.userData?.tileHit) {
        const th = resolveTileHit(obj, point);
        if (th) callbacksRef.current.onSelectTerritory(th.territoryId);
      } else if (obj.userData?.territoryId) {
        callbacksRef.current.onSelectTerritory(obj.userData.territoryId as string);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!host) return;
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      gtaoPass.setSize(w, h);
      bloomPass.resolution.set(w, h);
      nordicWater.setReflectionSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    const clock = new THREE.Clock();
    clockRef.current = clock;
    const fwd = new THREE.Vector3();
    const right = new THREE.Vector3();
    const tmpColor = new THREE.Color();
    const tmpSunPos = new THREE.Vector3();
    const tmpSunWorldPos = new THREE.Vector3();
    let sparkTimer = 0;
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const bc = boardCenterVecRef.current;

      // Smoothly interpolate Nordic time-of-day & seasonal lighting mood!
      const mood = targetMoodRef.current;
      const lerpAmt = Math.min(1, dt * 1.45);
      const lerpUniformCol = (u: THREE.IUniform, hex: number) => {
        tmpColor.setHex(hex);
        (u.value as THREE.Color).lerp(tmpColor, lerpAmt);
      };
      lerpUniformCol(sky.uniforms['uTopColor']!, mood.skyTop);
      lerpUniformCol(sky.uniforms['uMidColor']!, mood.skyMid);
      lerpUniformCol(sky.uniforms['uHorizonColor']!, mood.skyHorizon);
      lerpUniformCol(sky.uniforms['uBottomColor']!, mood.skyBottom);
      lerpUniformCol(sky.uniforms['uSunColor']!, mood.sunColor);
      lerpUniformCol(sky.uniforms['uSunGlowColor']!, mood.sunGlowColor);
      sky.uniforms['uTime']!.value = t;
      sky.uniforms['uAuroraOpacity']!.value +=
        (mood.auroraOpacity - (sky.uniforms['uAuroraOpacity']!.value as number)) * lerpAmt;

      tmpSunPos.set(...mood.sunPos);
      sun.target.position.copy(bc);
      tmpSunWorldPos.copy(tmpSunPos).add(bc);
      sun.position.lerp(tmpSunWorldPos, lerpAmt);
      const shadowHalf = Math.max(12, Math.min(24, (safeBoundsRef.current?.maxRadius ?? 8) + 6));
      if (Math.abs(sun.shadow.camera.right - shadowHalf) > 0.5) {
        sun.shadow.camera.left = -shadowHalf;
        sun.shadow.camera.right = shadowHalf;
        sun.shadow.camera.top = shadowHalf;
        sun.shadow.camera.bottom = -shadowHalf;
        sun.shadow.camera.updateProjectionMatrix();
      }
      (sky.uniforms['uSunDir']!.value as THREE.Vector3).copy(tmpSunPos).normalize();
      sun.color.lerp(tmpColor.setHex(mood.sunColor), lerpAmt);
      sun.intensity += (mood.sunIntensity - sun.intensity) * lerpAmt;
      hemi.color.lerp(tmpColor.setHex(mood.hemiSky), lerpAmt);
      hemi.groundColor.lerp(tmpColor.setHex(mood.hemiGround), lerpAmt);
      hemi.intensity += (mood.hemiIntensity - hemi.intensity) * lerpAmt;
      fill.color.lerp(tmpColor.setHex(mood.fillColor), lerpAmt);
      fill.intensity += (mood.fillIntensity - fill.intensity) * lerpAmt;
      rim.color.lerp(tmpColor.setHex(mood.rimColor), lerpAmt);
      rim.intensity += (mood.rimIntensity - rim.intensity) * lerpAmt;

      fog.color.lerp(tmpColor.setHex(mood.fogColor), lerpAmt);
      fog.near += (mood.fogNear - fog.near) * lerpAmt;
      fog.far += (mood.fogFar - fog.far) * lerpAmt;
      (scene.background as THREE.Color).copy(fog.color);
      renderer.toneMappingExposure += (mood.exposure - renderer.toneMappingExposure) * lerpAmt;

      nordicWater.uniforms['uTime']!.value = t;
      lerpUniformCol(nordicWater.uniforms['uDeepColor']!, mood.waterDeep);
      lerpUniformCol(nordicWater.uniforms['uShallowColor']!, mood.waterShallow);
      lerpUniformCol(nordicWater.uniforms['uFoamColor']!, mood.waterFoam);
      lerpUniformCol(nordicWater.uniforms['uGlintColor']!, mood.waterGlint);
      lerpUniformCol(nordicWater.uniforms['uSkyHorizonColor']!, mood.skyHorizon);
      lerpUniformCol(nordicWater.uniforms['uFogColor']!, mood.fogColor);
      nordicWater.uniforms['uFogNear']!.value = fog.near;
      nordicWater.uniforms['uFogFar']!.value = fog.far;
      (nordicWater.uniforms['uSunDir']!.value as THREE.Vector3).copy(tmpSunPos).normalize();
      nordicWater.mesh.position.set(bc.x, WATER_Y, bc.z);
      sky.mesh.position.set(bc.x, 0, bc.z);

      // Update volumetric lighting shafts along sun vector (softest in bright day, richest in dusk/sunset)
      const volStrength = mood.id === 'sunset' ? 0.19 : mood.id === 'creatures' ? 0.16 : mood.id === 'aurora' ? 0.1 : 0.13;
      volumetric.update(t, tmpSunPos, bc, mood.sunGlowColor, volStrength);

      if (activeParticleKind !== mood.particleKind) {
        activeParticleKind = mood.particleKind;
        particles.setAmbientMode(mood.particleKind, mood.particleColor);
      }

      // Living archipelago world & particle systems (ships & islands strictly stay outside placed tiles!)
      livingEnv.update(t, dt, bc, safeBoundsRef.current);
      particles.update(t, dt, bc);

      // Emit fiery sparks over active battlefield!
      const ab = stateRef.current.activeBattle;
      if (ab) {
        sparkTimer += dt;
        if (sparkTimer > 0.14) {
          sparkTimer = 0;
          const bt = stateRef.current.territories[ab.territoryId];
          if (bt) {
            const bp = worldFromSvg(bt.centroid.x, bt.centroid.y);
            particles.spawnCombatSparks(bp.x, TILE_HEIGHT + 0.55, bp.z, 3);
          }
        }
      }

      // Smooth WASD / Arrow camera panning across the archipelago
      const panAmount = dt * 6.8;
      if (keysDown.size > 0) {
        camera.getWorldDirection(fwd);
        fwd.y = 0;
        fwd.normalize();
        right.crossVectors(fwd, camera.up).normalize();
        const move = new THREE.Vector3();
        if (keysDown.has('w') || keysDown.has('arrowup')) move.addScaledVector(fwd, panAmount);
        if (keysDown.has('s') || keysDown.has('arrowdown')) move.addScaledVector(fwd, -panAmount);
        if (keysDown.has('d') || keysDown.has('arrowright')) move.addScaledVector(right, panAmount);
        if (keysDown.has('a') || keysDown.has('arrowleft')) move.addScaledVector(right, -panAmount);
        if (move.lengthSq() > 0) {
          camera.position.add(move);
          controls.target.add(move);
        }
      }

      // Expansive scenic pan & zoom letting players admire vistas beyond mountain peaks!
      const maxPanR = Math.min(34, Math.max(16, boardSpanRef.current * 1.05 + 12));
      const tx = controls.target.x - bc.x;
      const tz = controls.target.z - bc.z;
      const tDist = Math.hypot(tx, tz);
      if (tDist > maxPanR) {
        const s = maxPanR / tDist;
        const dx = tx * (s - 1);
        const dz = tz * (s - 1);
        controls.target.x += dx;
        controls.target.z += dz;
        camera.position.x += dx;
        camera.position.z += dz;
      }
      const maxCamR = 64;
      const cx = camera.position.x - bc.x;
      const cz = camera.position.z - bc.z;
      const cDist = Math.hypot(cx, cz);
      if (cDist > maxCamR) {
        const s = maxCamR / cDist;
        camera.position.x = bc.x + cx * s;
        camera.position.z = bc.z + cz * s;
      }
      if (camera.position.y < 1.35) camera.position.y = 1.35;

      for (const a of animatedRefs.current) {
        if (a.mode === 'bob') {
          a.obj.position.y = a.baseY + Math.sin(t * 2.8 + a.phase) * 0.085;
        } else if (a.mode === 'breathe') {
          const s = 1 + Math.sin(t * 2.4 + a.phase) * 0.032;
          a.obj.scale.y = (a.targetScale ?? 1) * s;
        } else if (a.mode === 'sway') {
          a.obj.rotation.z = Math.sin(t * 1.45 + a.phase) * 0.032;
        } else if (a.mode === 'bannerWave') {
          // Graceful waving cloth pennant in the Nordic sea breeze!
          const flag = a.obj as THREE.Mesh;
          flag.rotation.y = Math.sin(t * 4.2 + a.phase) * 0.24;
          const pos = flag.geometry.attributes.position;
          if (pos) {
            for (let vi = 0; vi < pos.count; vi++) {
              const fx = pos.getX(vi);
              pos.setZ(vi, Math.sin(fx * 16 - t * 6.5 + a.phase) * 0.025 * (fx / 0.24));
            }
            pos.needsUpdate = true;
          }
        } else if (a.mode === 'spinHalo') {
          a.obj.rotation.z = t * 0.85 + a.phase;
          a.obj.position.y = a.baseY + Math.sin(t * 2.1 + a.phase) * 0.03;
        } else if (a.mode === 'pulseHalo') {
          const ps = 0.94 + Math.sin(t * 2.4 + a.phase) * 0.09;
          a.obj.scale.setScalar(ps);
          const mat = (a.obj as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (mat) mat.opacity = 0.45 + Math.sin(t * 2.4 + a.phase) * 0.25;
        } else if (a.mode === 'flicker') {
          a.obj.scale.y = 0.86 + Math.sin(t * 15 + a.phase) * 0.18;
          a.obj.scale.x = 0.92 + Math.cos(t * 12 + a.phase) * 0.09;
        } else if (a.mode === 'ripple') {
          const cycle = (t * 0.9 + a.phase) % 1;
          const sc = 0.35 + cycle * 1.45;
          a.obj.scale.set(sc, sc, 1);
          const mat = (a.obj as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (mat) mat.opacity = (1 - cycle) * 0.72;
        } else if (a.mode === 'tileDrop') {
          const dur = a.duration ?? 0.68;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          // Springy easeOutBack sky-drop landing!
          const c1 = 1.7;
          const c3 = c1 + 1;
          const e = 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
          a.obj.position.y = a.baseY + (1 - e) * 3.8;
        } else if (a.mode === 'popIn') {
          const dur = a.duration ?? 0.48;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          const c1 = 2.1;
          const c3 = c1 + 1;
          const e = 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
          const sc = Math.max(0.01, (a.targetScale ?? 1) * e);
          a.obj.scale.setScalar(sc);
        } else if (a.mode === 'creatureArc' && a.from && a.to) {
          const dur = a.duration ?? 1.15;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          a.obj.position.lerpVectors(a.from, a.to, e);
          a.obj.position.y = a.baseY + Math.sin(u * Math.PI) * 0.85;
          a.obj.rotation.y = Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z);
        } else if (a.mode === 'trailFade') {
          const dur = a.duration ?? 1.25;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          const mat = (a.obj as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (mat) mat.opacity = u >= 1 ? 0 : (1 - u) * 0.62;
        }
      }
      controls.update();
      camera.updateMatrixWorld();
      // Real-time planar reflection pass (mountains, hero islands, sailing longships & tiles!)
      nordicWater.renderPlanarReflection(renderer, scene, camera, WATER_Y, [volumetric.group]);
      composer.render();
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      livingEnv.dispose();
      volumetric.dispose();
      nordicWater.dispose();
      particles.dispose();
      particlesRef.current = null;
      envRT.dispose();
      pmrem.dispose();
      gtaoPass.dispose();
      composer.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Keep mood synced dynamically with game phase (Fjord -> Harvest Sunset -> Winter Aurora -> Creature Dusk)
  useEffect(() => {
    targetMoodRef.current = getMoodForPhase(state.phase, state.year, Boolean(state.activeBattle), 'fjord');
  }, [state.phase, state.year, state.activeBattle]);

  useEffect(() => {
    boardCenterVecRef.current.set(boardCenter.x, 0, boardCenter.z);
    boardSpanRef.current = boardCenter.span;
    safeBoundsRef.current = {
      halfX: boardCenter.halfX,
      halfZ: boardCenter.halfZ,
      maxRadius: boardCenter.maxRadius,
    };
  }, [boardCenter.x, boardCenter.z, boardCenter.span, boardCenter.halfX, boardCenter.halfZ, boardCenter.maxRadius]);

  // Only center the camera ONCE on initial load: never rip camera away when user pans/zooms!
  useEffect(() => {
    if (!didInitialCenterRef.current) {
      didInitialCenterRef.current = true;
      setCameraPreset('diorama');
    }
  }, [boardCenter.x, boardCenter.z]);

  // 2. Rebuild dynamic 3D tiles, props, preview ghosts, pointers, buildings, monsters & armies
  useEffect(() => {
    const group = sceneObjectsRef.current;
    if (!group) return;
    let cancelled = false;

    while (group.children.length > 0) {
      group.remove(group.children[0]!);
    }
    pickablesRef.current = [];
    animatedRefs.current = [];

    const rkToTerritory = new Map<string, string>();
    for (const t of Object.values(state.territories)) {
      for (const rk of t.memberRegions) rkToTerritory.set(rk, t.id);
    }

    const cliffMaps = getProceduralCliffMaps();
    const terrainNormalMap = getProceduralTerrainNormalMap();
    const cliffMat = new THREE.MeshStandardMaterial({
      map: cliffMaps.map,
      normalMap: cliffMaps.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      displacementMap: cliffMaps.displacementMap,
      displacementScale: 0.042,
      displacementBias: -0.02,
      roughnessMap: cliffMaps.roughnessMap,
      roughness: 0.9,
      metalness: 0.04,
      flatShading: true,
    });
    const lipMat = new THREE.MeshStandardMaterial({ color: 0x526e32, roughness: 0.88 });
    const regionWorldPos = new Map<string, { x: number; z: number; slot: string }>();
    const regionTileLocalAvoid = new Map<string, Array<{ x: number; y: number; r: number }>>();
    const topY = WATER_Y + TILE_HEIGHT;
    const isBuildMode = Boolean(highlightSlotRegionKeys && highlightSlotRegionKeys.size > 0);

    // Build set of occupied grid cells so ONLY exposed outer ocean edges get sculpted cliffs & boulders!
    const occupiedCells = new Set<string>();
    const maskCoords: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (const pt of state.placedTiles) {
      const def = TILES[pt.tileId];
      if (!def) continue;
      for (const cell of def.cells) {
        let cx = cell.x;
        let cy = cell.y;
        const b = getTileBounds(def);
        if (pt.rotation === 90) {
          cx = b.height - 1 - cell.y;
          cy = cell.x;
        } else if (pt.rotation === 180) {
          cx = b.width - 1 - cell.x;
          cy = b.height - 1 - cell.y;
        } else if (pt.rotation === 270) {
          cx = cell.y;
          cy = b.width - 1 - cell.x;
        }
        const gx = pt.x + cx;
        const gy = pt.y + cy;
        occupiedCells.add(`${gx},${gy}`);
        maskCoords.push({ x: gx, y: gy, w: 1, h: 1 });
      }
    }
    waterMaskUpdaterRef.current?.(maskCoords, CELL_SIZE);

    // Track newly placed tiles & buildings to trigger juicy drop-in splash & dust pop-in animations!
    const curTileKeys = new Set(state.placedTiles.map((pt, i) => `${i}:${pt.tileId}:${pt.x}:${pt.y}`));
    const prevTileKeys = prevTileKeysRef.current;
    const isInitialTiles = prevTileKeys === null;
    prevTileKeysRef.current = curTileKeys;

    const curBuildingKeys = new Set(state.buildings.map((b) => `${b.regionKey}:${b.defId}`));
    const prevBuildingKeys = prevBuildingKeysRef.current;
    const isInitialBuildings = prevBuildingKeys === null;
    prevBuildingKeysRef.current = curBuildingKeys;

    const smokeSources: THREE.Vector3[] = [];
    const nowClock = clockRef.current?.elapsedTime ?? 0;

    // === Render every placed tile as a sculpted Bad North / Dorfromantik 3D island ===
    state.placedTiles.forEach((pt, idx) => {
      const def = TILES[pt.tileId];
      if (!def) return;
      const b = getTileBounds(def);
      const rw = pt.rotation === 90 || pt.rotation === 270 ? b.height : b.width;
      const rh = pt.rotation === 90 || pt.rotation === 270 ? b.width : b.height;

      const floodColor = highlightColor ?? '#7dd3fc';
      const floodColorNum = parseInt(floodColor.replace('#', ''), 16) || 0x7dd3fc;
      const highlightColors: Record<string, string> = {};
      const floodBorderRegions = new Set<string>();
      for (const r of def.regions) {
        const rk = regionKey(pt.tileId, idx, r.id);
        const tid = rkToTerritory.get(rk) ?? '';
        if (!isBuildMode && destTerritoryIds.has(tid)) highlightColors[r.id] = 'rgba(56, 189, 248, 0.34)';
        else if (!isBuildMode && sourceTerritoryIds.has(tid)) highlightColors[r.id] = 'rgba(250, 204, 21, 0.36)';
        else if (selectedTerritoryId === tid) {
          // Luminous waterflow flood-fill tint in the active player's clan color!
          highlightColors[r.id] = hexToRgba(floodColor, 0.3);
          floodBorderRegions.add(r.id);
        }
      }

      const { colorCanvas, bumpCanvas, pxPerCell } = createTileCanvases(
        pt.tileId,
        highlightColors,
        floodBorderRegions,
        hexToRgba(floodColor, 0.92),
      );
      void floodColorNum;

      const tileGroup = new THREE.Group();
      const tileWorldCenterX = (pt.x + rw / 2) * CELL_SIZE;
      const tileWorldCenterZ = (pt.y + rh / 2) * CELL_SIZE;
      tileGroup.position.set(tileWorldCenterX, 0, tileWorldCenterZ);
      tileGroup.rotation.y = (-pt.rotation * Math.PI) / 180;

      // Sky-drop spring-bounce animation + fjord splash burst for newly explored tiles!
      const tKey = `${idx}:${pt.tileId}:${pt.x}:${pt.y}`;
      if (!isInitialTiles && !prevTileKeys.has(tKey)) {
        tileGroup.position.y = 3.8;
        animatedRefs.current.push({
          obj: tileGroup,
          mode: 'tileDrop',
          baseY: 0,
          phase: idx,
          startedAt: nowClock,
          duration: 0.68,
        });
        particlesRef.current?.spawnTileSplash(tileWorldCenterX, WATER_Y, tileWorldCenterZ);
      }

      const dirMap = (dx: number, dy: number): { wx: number; wy: number } => {
        if (pt.rotation === 90) return { wx: -dy, wy: dx };
        if (pt.rotation === 180) return { wx: -dx, wy: -dy };
        if (pt.rotation === 270) return { wx: dy, wy: -dx };
        return { wx: dx, wy: dy };
      };

      for (const cell of def.cells) {
        const localX = (cell.x - b.width / 2 + 0.5) * CELL_SIZE;
        const localZ = (cell.y - b.height / 2 + 0.5) * CELL_SIZE;

        // Compute world grid cell & which of its 4 sides face open ocean!
        let rcx = cell.x;
        let rcy = cell.y;
        if (pt.rotation === 90) {
          rcx = b.height - 1 - cell.y;
          rcy = cell.x;
        } else if (pt.rotation === 180) {
          rcx = b.width - 1 - cell.x;
          rcy = b.height - 1 - cell.y;
        } else if (pt.rotation === 270) {
          rcx = cell.y;
          rcy = b.width - 1 - cell.x;
        }
        const gx = pt.x + rcx;
        const gy = pt.y + rcy;
        const dn = dirMap(0, -1);
        const de = dirMap(1, 0);
        const ds = dirMap(0, 1);
        const dw = dirMap(-1, 0);
        const exposed = {
          n: !occupiedCells.has(`${gx + dn.wx},${gy + dn.wy}`),
          e: !occupiedCells.has(`${gx + de.wx},${gy + de.wy}`),
          s: !occupiedCells.has(`${gx + ds.wx},${gy + ds.wy}`),
          w: !occupiedCells.has(`${gx + dw.wx},${gy + dw.wy}`),
        };

        // CRITICAL MULTI-CELL FIX: slice exact [cell.x, cell.y] quadrant from the tile canvas!
        const cellTopTex = sliceCellTexture(colorCanvas, cell.x, cell.y, pxPerCell, true);
        const cellBumpTex = sliceCellTexture(bumpCanvas, cell.x, cell.y, pxPerCell, false);
        const cellTopMat = new THREE.MeshStandardMaterial({
          map: cellTopTex,
          normalMap: terrainNormalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          bumpMap: cellBumpTex,
          bumpScale: 0.065,
          roughness: 0.86,
          metalness: 0.03,
        });

        // Sculpted rocky sea-cliff plunging BELOW waterline (so waves never reveal a floating gap!)
        const cliffHeight = TILE_HEIGHT + 0.24;
        const cliffGeo = buildSculptedCliffGeometry(
          CELL_SIZE - 0.03,
          cliffHeight,
          idx * 41 + cell.x * 7 + cell.y * 13,
          exposed,
        );
        const cliff = new THREE.Mesh(cliffGeo, cliffMat);
        cliff.position.set(localX, WATER_Y + TILE_HEIGHT - cliffHeight / 2 - 0.06, localZ);
        cliff.castShadow = true;
        cliff.receiveShadow = true;
        tileGroup.add(cliff);

        // Overhanging beveled mossy grass cap with exact per-cell UV slice!
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(CELL_SIZE + 0.008, 0.088, CELL_SIZE + 0.008),
          [lipMat, lipMat, cellTopMat, lipMat, lipMat, lipMat],
        );
        cap.position.set(localX, WATER_Y + TILE_HEIGHT - 0.044, localZ);
        cap.castShadow = true;
        cap.receiveShadow = true;
        cap.userData = {
          tileHit: {
            tileId: pt.tileId,
            placedIdx: idx,
            ptX: pt.x,
            ptY: pt.y,
            rotation: pt.rotation,
            bWidth: b.width,
            bHeight: b.height,
          },
        };
        pickablesRef.current.push(cap);
        tileGroup.add(cap);

        // Charming Bad North coastal boulders & overhanging mossy turf tufts on exposed sea edges!
        const hasSnow = def.regions.some((rr) => rr.terrain === 'snow' && rr.anchorCell.x === cell.x && rr.anchorCell.y === cell.y);
        const trim = buildCoastalEdgeTrim(
          localX,
          localZ,
          CELL_SIZE,
          topY,
          WATER_Y,
          idx * 53 + cell.x * 11 + cell.y * 17,
          exposed,
          hasSnow,
        );
        tileGroup.add(trim);
      }

      // Compute safe building slot positions FIRST so landmarks, resources & troops never overlap them!
      const slotAvoidList: Array<{ x: number; y: number; r: number }> = [];
      for (const r of def.regions) {
        const rk = regionKey(pt.tileId, idx, r.id);
        const avoids: Array<{ x: number; y: number; r: number }> = [];
        if (r.slot !== 'none') {
          const sa = getSafeSlotAnchor(r);
          avoids.push({ x: sa.x, y: sa.y, r: r.slot === 'large' ? 18 : 14 });
          slotAvoidList.push({ x: sa.x, y: sa.y, r: r.slot === 'large' ? 20 : 16 });
        }
        if (r.den) {
          avoids.push({ x: r.anchorCell.x * 100 + r.anchorPos.x, y: r.anchorCell.y * 100 + r.anchorPos.y, r: 16 });
        }
        regionTileLocalAvoid.set(rk, avoids);
      }

      // Only non-resource terrain landmarks (cave, paw, ruin, campfire): ZERO fake trees, rocks, or ponds!
      const placedProps: Array<{ x: number; y: number; radius: number }> = [];
      for (const dec of def.decorations ?? []) {
        if (dec.kind === 'trees' || dec.kind === 'rocks' || dec.kind === 'berries' || dec.kind === 'pond') continue;
        const radius = (dec.kind === 'cave' ? 15 : 9) * (dec.scale ?? 1);
        const overlapsReserved = slotAvoidList.some((p) => Math.hypot(dec.x - p.x, dec.y - p.y) < p.r + radius * 0.45);
        const overlapsProp = placedProps.some((p) => Math.hypot(dec.x - p.x, dec.y - p.y) < p.radius + radius * 0.7);
        if (overlapsReserved || overlapsProp) continue;
        placedProps.push({ x: dec.x, y: dec.y, radius });
        const obj = build3DDecoration(dec);
        if (!obj) continue;
        obj.position.set(
          (dec.x / 100 - b.width / 2) * CELL_SIZE,
          topY,
          (dec.y / 100 - b.height / 2) * CELL_SIZE,
        );
        obj.traverse((child) => {
          if (child.userData?.flicker) {
            animatedRefs.current.push({ obj: child, mode: 'flicker', baseY: child.position.y, phase: idx });
          }
        });
        if (dec.kind === 'campfire') {
          const glow = new THREE.PointLight(0xff9b3d, 1.4, 3.2, 1.6);
          glow.position.set(0, 0.3, 0);
          obj.add(glow);
          const lx = (dec.x / 100 - b.width / 2) * CELL_SIZE;
          const lz = (dec.y / 100 - b.height / 2) * CELL_SIZE;
          const rad = (pt.rotation * Math.PI) / 180;
          smokeSources.push(
            new THREE.Vector3(
              tileWorldCenterX + lx * Math.cos(rad) - lz * Math.sin(rad),
              topY + 0.22,
              tileWorldCenterZ + lx * Math.sin(rad) + lz * Math.cos(rad),
            ),
          );
        }
        tileGroup.add(obj);
      }

      // Real 3D timber-stone & jagged-crag border walls!
      attach3DBorderWalls(tileGroup, pt.tileId, topY, () => cancelled, 1);

      // Dedicated building slots, per-region 3D resources (BIG Cattle, Fruitless Pines, Standing Stone!) & golden pointers
      for (const r of def.regions) {
        const rk = regionKey(pt.tileId, idx, r.id);
        const avoids = regionTileLocalAvoid.get(rk) ?? [];
        const localSafe = r.slot !== 'none' ? getSafeSlotAnchor(r) : { x: r.anchorCell.x * 100 + r.anchorPos.x, y: r.anchorCell.y * 100 + r.anchorPos.y };
        // Transform tile-local SVG coords -> world XZ accounting for tile rotation!
        const localToWorld = (lx: number, ly: number) => {
          const rx = (lx / 100 - b.width / 2) * CELL_SIZE;
          const rz = (ly / 100 - b.height / 2) * CELL_SIZE;
          const rad = (pt.rotation * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          return {
            x: (pt.x + rw / 2) * CELL_SIZE + rx * cos - rz * sin,
            z: (pt.y + rh / 2) * CELL_SIZE + rx * sin + rz * cos,
          };
        };
        const slotWorld = localToWorld(localSafe.x, localSafe.y);
        regionWorldPos.set(rk, { x: slotWorld.x, z: slotWorld.z, slot: r.slot });

        // === Per-region BIG 3D Resource Models (Food=Cattle, Wood=Fruitless Pine Trees, Stone=Carved Runestone) ===
        const resEntries: Array<{ model: string; count: number; targetH: number }> = [];
        if ((r.resources.food ?? 0) > 0) resEntries.push({ model: 'resource_food', count: r.resources.food!, targetH: 0.44 });
        if ((r.resources.wood ?? 0) > 0) resEntries.push({ model: 'resource_wood', count: r.resources.wood!, targetH: 0.54 });
        if ((r.resources.lore ?? 0) > 0) resEntries.push({ model: 'resource_lore', count: r.resources.lore!, targetH: 0.48 });

        if (resEntries.length > 0) {
          const spots = pickRegionSpots(r, avoids, resEntries.length, 9);
          resEntries.forEach((re, ri) => {
            const sp = spots[ri % spots.length]!;
            avoids.push({ x: sp.x, y: sp.y, r: 12 });
            const resPos = localToWorld(sp.x, sp.y);
            loadGlbPrototype(re.model).then((proto) => {
              if (cancelled) return;
              const resObj = proto.clone(true);
              const box = new THREE.Box3().setFromObject(resObj);
              const sz = box.getSize(new THREE.Vector3());
              const center = box.getCenter(new THREE.Vector3());
              const sc = re.targetH / Math.max(sz.y, sz.x, 0.01);
              resObj.scale.setScalar(sc);
              resObj.position.set(resPos.x - center.x * sc, topY - box.min.y * sc, resPos.z - center.z * sc);
              resObj.rotation.y = seeded(idx * 13 + ri * 7 + r.id.charCodeAt(0)) * Math.PI * 2;
              resObj.traverse((ch) => {
                if ((ch as THREE.Mesh).isMesh) {
                  ch.castShadow = true;
                  ch.receiveShadow = true;
                }
              });
              group.add(resObj);
              // Grounded contact shadow beneath every 3D resource miniature
              const resShadow = createContactShadow(re.model === 'resource_wood' ? 0.24 : 0.2);
              resShadow.position.set(resPos.x, topY, resPos.z);
              group.add(resShadow);

              // Gentle wind sway on pine wood resource models & subtle breathing on cattle!
              if (re.model === 'resource_wood') {
                animatedRefs.current.push({
                  obj: resObj,
                  mode: 'sway',
                  baseY: resObj.position.y,
                  phase: idx * 3 + ri,
                });
              } else if (re.model === 'resource_food') {
                animatedRefs.current.push({
                  obj: resObj,
                  mode: 'breathe',
                  baseY: resObj.position.y,
                  phase: idx * 5 + ri,
                  targetScale: sc,
                });
              } else if (re.model === 'resource_lore') {
                const runeHalo = attachRunicAuraRing(group, 0x38bdf8, 0.24, topY + 0.045);
                runeHalo.position.set(resPos.x, topY + 0.045, resPos.z);
                animatedRefs.current.push({
                  obj: runeHalo,
                  mode: 'pulseHalo',
                  baseY: topY + 0.045,
                  phase: idx + ri,
                });
              }
            });
          });
        }

        if (r.slot !== 'none') {
          const isBuildTarget = Boolean(highlightSlotRegionKeys?.has(rk));
          const padHit = new THREE.Mesh(
            new THREE.CylinderGeometry(r.slot === 'large' ? 0.36 : 0.27, r.slot === 'large' ? 0.36 : 0.27, 0.08, 8),
            new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }),
          );
          padHit.position.set(slotWorld.x, topY + 0.04, slotWorld.z);
          const tid = rkToTerritory.get(rk) ?? '';
          padHit.userData = {
            territoryId: tid,
            slotRegionKey: isBuildTarget ? rk : undefined,
            hoverInfo: {
              title: r.slot === 'large' ? 'Large Building Slot' : r.slot === 'small-stone' ? 'Carved Stone Slot' : 'Small Building Slot',
              tag: r.slot === 'large' ? 'Cost: 3 Wood' : 'Cost: 1 Wood',
              lines: [
                isBuildTarget ? 'Click this slot to choose a building!' : '',
                r.slot === 'large'
                  ? 'Build Fortress, Altar of Kings, Forge, or Menhir.'
                  : r.slot === 'small-stone'
                    ? 'Carved Stone buildings ONLY (Runestone).'
                    : "Build Food Silo, Woodcutter's Hut, Training Camp, Longhouse, or Defense Tower.",
              ],
              modelUrl: getModelSprite(r.slot === 'large' ? 'altar_of_kings' : r.slot === 'small-stone' ? 'runestone' : 'defense_tower'),
            } satisfies HoverInfo,
          };
          group.add(padHit);
          pickablesRef.current.push(padHit);

          if (isBuildTarget) {
            const beacon = build3DPointerBeacon(0xfacc15, slotWorld.x, topY, slotWorld.z);
            group.add(beacon.group);
            animatedRefs.current.push({ obj: beacon.arrow, mode: 'bob', baseY: 0.72, phase: idx + r.id.charCodeAt(0) });
          }
        }
      }

      group.add(tileGroup);
    });

    // === Crystal-clear Explore / Setup 3D Preview Ghosts (EXACT per-cell UV slice, NO coordinates!) ===
    for (const gp of filteredGhosts) {
      const def = TILES[gp.tileId];
      if (!def) continue;
      const b = getTileBounds(def);
      const rw = gp.rotation === 90 || gp.rotation === 270 ? b.height : b.width;
      const rh = gp.rotation === 90 || gp.rotation === 270 ? b.width : b.height;
      const gGroup = new THREE.Group();
      gGroup.position.set((gp.x + rw / 2) * CELL_SIZE, 0, (gp.y + rh / 2) * CELL_SIZE);
      gGroup.rotation.y = (-gp.rotation * Math.PI) / 180;

      const { colorCanvas: ghostColor, pxPerCell: ghostPx } = createTileCanvases(gp.tileId, {});

      for (const cell of def.cells) {
        const localX = (cell.x - b.width / 2 + 0.5) * CELL_SIZE;
        const localZ = (cell.y - b.height / 2 + 0.5) * CELL_SIZE;
        const gCellTex = sliceCellTexture(ghostColor, cell.x, cell.y, ghostPx, true);
        const gCellMat = new THREE.MeshStandardMaterial({
          map: gCellTex,
          transparent: true,
          opacity: 0.72,
          emissive: 0xd4a442,
          emissiveIntensity: 0.06,
          roughness: 0.88,
        });
        const gSlab = new THREE.Mesh(
          new THREE.BoxGeometry(CELL_SIZE - 0.06, 0.22, CELL_SIZE - 0.06),
          [cliffMat, cliffMat, gCellMat, cliffMat, cliffMat, cliffMat],
        );
        gSlab.position.set(localX, WATER_Y + 0.18, localZ);
        gSlab.userData = {
          placement: gp,
        };
        gGroup.add(gSlab);
        pickablesRef.current.push(gSlab);

        // Crisp glowing perimeter frame instead of covering the tile art!
        const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(CELL_SIZE - 0.02, 0.26, CELL_SIZE - 0.02));
        const wire = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xfde047 }));
        wire.position.set(localX, WATER_Y + 0.18, localZ);
        gGroup.add(wire);
      }

      // Render real landmarks + border walls + PER-SUBREGION 3D RESOURCE MODELS inside preview ghost!
      for (const dec of def.decorations ?? []) {
        if (dec.kind === 'trees' || dec.kind === 'rocks' || dec.kind === 'berries' || dec.kind === 'pond') continue;
        const obj = build3DDecoration(dec);
        if (!obj) continue;
        obj.position.set(
          (dec.x / 100 - b.width / 2) * CELL_SIZE,
          WATER_Y + 0.26,
          (dec.y / 100 - b.height / 2) * CELL_SIZE,
        );
        gGroup.add(obj);
      }
      attach3DBorderWalls(gGroup, gp.tileId, WATER_Y + 0.26, () => cancelled, 0.86);

      // Show exact Cattle / Fruitless Pine / Carved Runestone previews inside each sub-region!
      for (const r of def.regions) {
        const gAvoids: Array<{ x: number; y: number; r: number }> = [];
        if (r.slot !== 'none') {
          const sa = getSafeSlotAnchor(r);
          gAvoids.push({ x: sa.x, y: sa.y, r: r.slot === 'large' ? 18 : 14 });
        }
        if (r.den) {
          gAvoids.push({ x: r.anchorCell.x * 100 + r.anchorPos.x, y: r.anchorCell.y * 100 + r.anchorPos.y, r: 16 });
        }
        const gRes: Array<{ model: string; count: number; targetH: number }> = [];
        if ((r.resources.food ?? 0) > 0) gRes.push({ model: 'resource_food', count: r.resources.food!, targetH: 0.4 });
        if ((r.resources.wood ?? 0) > 0) gRes.push({ model: 'resource_wood', count: r.resources.wood!, targetH: 0.48 });
        if ((r.resources.lore ?? 0) > 0) gRes.push({ model: 'resource_lore', count: r.resources.lore!, targetH: 0.44 });
        if (gRes.length > 0) {
          const spots = pickRegionSpots(r, gAvoids, gRes.length, 9);
          gRes.forEach((re, ri) => {
            const sp = spots[ri % spots.length]!;
            const lx = (sp.x / 100 - b.width / 2) * CELL_SIZE;
            const lz = (sp.y / 100 - b.height / 2) * CELL_SIZE;
            loadGlbPrototype(re.model).then((proto) => {
              if (cancelled) return;
              const resObj = proto.clone(true);
              const box = new THREE.Box3().setFromObject(resObj);
              const sz = box.getSize(new THREE.Vector3());
              const center = box.getCenter(new THREE.Vector3());
              const sc = re.targetH / Math.max(sz.y, sz.x, 0.01);
              resObj.scale.setScalar(sc);
              resObj.position.set(lx - center.x * sc, WATER_Y + 0.25 - box.min.y * sc, lz - center.z * sc);
              gGroup.add(resObj);
            });
          });
        }
      }

      // Put pointer beacon cleanly above the tile center (no ring slicing through curved walls!)
      const firstCell = def.cells[0]!;
      const beaconX = (firstCell.x - b.width / 2 + 0.5) * CELL_SIZE;
      const beaconZ = (firstCell.y - b.height / 2 + 0.5) * CELL_SIZE;
      const beacon = new THREE.Group();
      beacon.position.set(beaconX, WATER_Y + 0.28, beaconZ);
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(0.15, 0.32, 6),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.85, roughness: 0.25 }),
      );
      arrow.rotation.x = Math.PI;
      arrow.position.y = 0.78;
      arrow.castShadow = true;
      beacon.add(arrow);
      gGroup.add(beacon);
      animatedRefs.current.push({ obj: arrow, mode: 'bob', baseY: 0.78, phase: gp.x * 1.7 + gp.y });
      group.add(gGroup);
    }

    // === Show OTHER-ROTATION legal cells so NO valid side ever looks forbidden! ===
    // Clicking any "↻ Rotate" pad automatically rotates the tile to fit that side!
    if (explorePlacements && explorePlacements.length > 0) {
      const coveredAtCurrent = new Set<string>();
      for (const gp of filteredGhosts) {
        const def = TILES[gp.tileId];
        if (!def) continue;
        const b = getTileBounds(def);
        const rw = gp.rotation === 90 || gp.rotation === 270 ? b.height : b.width;
        const rh = gp.rotation === 90 || gp.rotation === 270 ? b.width : b.height;
        for (let dy = 0; dy < rh; dy++) {
          for (let dx = 0; dx < rw; dx++) {
            coveredAtCurrent.add(`${gp.x + dx},${gp.y + dy}`);
          }
        }
      }
      const altByCell = new Map<string, PlacedTile>();
      for (const p of explorePlacements) {
        if (p.rotation === exploreRotation) continue;
        const def = TILES[p.tileId];
        if (!def) continue;
        const b = getTileBounds(def);
        const rw = p.rotation === 90 || p.rotation === 270 ? b.height : b.width;
        const rh = p.rotation === 90 || p.rotation === 270 ? b.width : b.height;
        // Mark the primary unoccupied cell adjacent to the board
        for (let dy = 0; dy < rh; dy++) {
          for (let dx = 0; dx < rw; dx++) {
            const key = `${p.x + dx},${p.y + dy}`;
            if (!coveredAtCurrent.has(key) && !altByCell.has(key)) {
              altByCell.set(key, p);
            }
          }
        }
      }
      for (const [key, alt] of altByCell.entries()) {
        const [cx, cy] = key.split(',').map(Number) as [number, number];
        const rx = (cx + 0.5) * CELL_SIZE;
        const rz = (cy + 0.5) * CELL_SIZE;
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(CELL_SIZE - 0.14, 0.08, CELL_SIZE - 0.14),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x0ea5e9,
            emissiveIntensity: 0.32,
            transparent: true,
            opacity: 0.28,
            roughness: 0.6,
          }),
        );
        pad.position.set(rx, WATER_Y + 0.08, rz);
        pad.userData = {
          rotateTo: alt.rotation,
          hoverInfo: {
            title: `Legal at ${alt.rotation}°`,
            tag: `Click to rotate to ${alt.rotation}°`,
            lines: [
              `At ${exploreRotation}°, a border wall blocks this edge.`,
              `Click here to auto-rotate ${TILES[alt.tileId]?.name ?? 'this tile'} to ${alt.rotation}° so it fits legally!`,
            ],
          } satisfies HoverInfo,
        };
        group.add(pad);
        pickablesRef.current.push(pad);

        const outline = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(CELL_SIZE - 0.12, 0.1, CELL_SIZE - 0.12)),
          new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85 }),
        );
        outline.position.set(rx, WATER_Y + 0.08, rz);
        group.add(outline);

        const pill = makePillSprite(`↻ ${alt.rotation}°`, 'rgba(12, 34, 48, 0.9)', '#bae6fd', '#7dd3fc');
        pill.scale.set(0.76, 0.2, 1);
        pill.position.set(rx, WATER_Y + 0.42, rz);
        group.add(pill);
      }
    }

    // === Territory floating badges, waterflow ripple wave & REAL 3D Bouncing Pointer Beacons ===
    for (const t of Object.values(state.territories)) {
      const c = worldFromSvg(t.centroid.x, t.centroid.y);
      const isDest = !isBuildMode && destTerritoryIds.has(t.id);
      const isSource = !isBuildMode && sourceTerritoryIds.has(t.id);
      if (isDest || isSource) {
        const yOff = t.creatureId ? 0.34 : 0;
        const beacon = build3DPointerBeacon(isDest ? 0x38bdf8 : 0xfacc15, c.x, topY + yOff, c.z);
        group.add(beacon.group);
        animatedRefs.current.push({ obj: beacon.arrow, mode: 'bob', baseY: 0.92, phase: c.x + c.z });
      } else if (selectedTerritoryId === t.id) {
        const rippleColor = parseInt((highlightColor ?? '#7dd3fc').replace('#', ''), 16) || 0x7dd3fc;
        // Animated waterflow ripple rings in the active player's clan color!
        for (const rk of t.memberRegions) {
          const rp = regionWorldPos.get(rk);
          if (!rp) continue;
          const wave = new THREE.Mesh(
            new THREE.RingGeometry(0.18, 0.28, 32),
            new THREE.MeshBasicMaterial({ color: rippleColor, side: THREE.DoubleSide, transparent: true, opacity: 0.78 }),
          );
          wave.rotation.x = -Math.PI / 2;
          wave.position.set(rp.x, topY + 0.018, rp.z);
          group.add(wave);
          animatedRefs.current.push({ obj: wave, mode: 'ripple', baseY: topY + 0.018, phase: seeded(rp.x * 3 + rp.z) });
        }
      } else if (t.isClosed && recentClosedIds.has(t.id)) {
        // Temporary celebratory badge only: never clutters the board permanently!
        const badge = makePillSprite(`Closed +${t.closedFame}★`, '#1a150e', '#fde047', '#e5b84b');
        badge.position.set(c.x, topY + 1.08, c.z);
        group.add(badge);
        animatedRefs.current.push({ obj: badge, mode: 'bob', baseY: topY + 1.08, phase: c.x });
      }
    }

    // === 3D Clash Cloud Burst centered right over the ACTUAL fighting units/creature! ===
    if (state.activeBattle) {
      const bt = state.territories[state.activeBattle.territoryId];
      if (bt) {
        let sumX = 0;
        let sumZ = 0;
        let countPts = 0;
        for (const rk of bt.memberRegions) {
          const ru = state.regionUnits?.[rk];
          if (ru && Object.values(ru).some((n) => n > 0)) {
            const rp = regionWorldPos.get(rk);
            if (rp) {
              sumX += rp.x;
              sumZ += rp.z;
              countPts++;
            }
          }
        }
        const bp =
          countPts > 0
            ? { x: sumX / countPts, z: sumZ / countPts }
            : worldFromSvg(bt.centroid.x, bt.centroid.y);
        const cloudGroup = new THREE.Group();
        cloudGroup.position.set(bp.x, topY + 0.56, bp.z);
        const puffMat = new THREE.MeshStandardMaterial({
          color: 0xf4ead2,
          emissive: 0xd97706,
          emissiveIntensity: 0.25,
          roughness: 0.9,
          transparent: true,
          opacity: 0.84,
        });
        const puffs: Array<[number, number, number, number]> = [
          [0, 0.14, 0, 0.28],
          [-0.24, 0.04, 0.12, 0.2],
          [0.24, 0.06, -0.1, 0.22],
          [0.06, 0.02, 0.24, 0.18],
          [-0.14, 0.22, -0.16, 0.17],
        ];
        puffs.forEach(([px, py, pz, pr]) => {
          const m = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 1), puffMat);
          m.position.set(px, py, pz);
          cloudGroup.add(m);
        });
        const clashRing = new THREE.Mesh(
          new THREE.RingGeometry(0.46, 0.62, 28),
          new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
        );
        clashRing.rotation.x = -Math.PI / 2;
        clashRing.position.y = -0.52;
        cloudGroup.add(clashRing);
        group.add(cloudGroup);
        animatedRefs.current.push({ obj: cloudGroup, mode: 'bob', baseY: topY + 0.56, phase: 0 });
        animatedRefs.current.push({ obj: clashRing, mode: 'ripple', baseY: topY + 0.04, phase: 0 });
      }
    }

    // === Load & place REAL 3D .GLB Buildings snapped strictly into dedicated slots ===
    for (const b of state.buildings) {
      const pos = regionWorldPos.get(b.regionKey);
      if (!pos) continue;
      const bdef = BUILDINGS[b.defId];
      const owner = state.players.find((p) => p.id === b.ownerId);
      const clanColor = owner ? CLANS[owner.clanId].color : '#334155';

      loadGlbPrototype(b.defId).then((proto) => {
        if (cancelled) return;
        const clone = proto.clone(true);
        const targetSize = b.size === 'large' ? 0.68 : 0.54;
        const box = new THREE.Box3().setFromObject(clone);
        const sz = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const sc = targetSize / Math.max(sz.x, sz.z, 0.01);
        clone.scale.setScalar(sc);
        clone.position.set(pos.x - center.x * sc, topY - box.min.y * sc, pos.z - center.z * sc);
        clone.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        clone.userData = {
          territoryId: b.territoryId,
          hoverInfo: {
            title: bdef?.name ?? b.defId,
            tag: `${b.size === 'large' ? 'Large Building (3W)' : 'Small Building (1W)'} · ${owner?.name ?? 'Neutral'}`,
            lines: [bdef?.summary ?? '', 'Real 3D miniature in dedicated tile slot.'],
            modelUrl: getModelSprite(b.defId),
          } satisfies HoverInfo,
        };
        group.add(clone);
        pickablesRef.current.push(clone);

        // Soft grounded contact shadow beneath buildings (keep Runestone, Menhir & Altar completely original!)
        if (b.defId !== 'runestone' && b.defId !== 'menhir' && b.defId !== 'altar_of_kings') {
          const bShadow = createContactShadow(b.size === 'large' ? 0.4 : 0.31);
          bShadow.position.set(pos.x, topY, pos.z);
          group.add(bShadow);
        }

        // Animated fluttering clan pennant banner on civic & military structures!
        if (b.defId === 'fortress' || b.defId === 'longhouse' || b.defId === 'defense_tower' || b.defId === 'training_camp') {
          const flag = attachBuildingBanner(
            group,
            clanColor,
            topY + (b.size === 'large' ? 0.56 : 0.44),
            pos.x + (b.size === 'large' ? 0.14 : 0.08),
            pos.z + 0.05,
          );
          animatedRefs.current.push({
            obj: flag,
            mode: 'bannerWave',
            baseY: flag.position.y,
            phase: seeded(pos.x * 3 + pos.z * 7),
          });
        }

        // Warm cozy hearth point light inside Longhouse & Forge!
        if (b.defId === 'longhouse' || b.defId === 'forge') {
          const hearth = new THREE.PointLight(0xffa042, 0.9, 2.2, 1.8);
          hearth.position.set(pos.x, topY + 0.28, pos.z);
          group.add(hearth);
        }

        // Pop-in bounce + warm construction dust puff for newly built structures!
        const bKey = `${b.regionKey}:${b.defId}`;
        if (!isInitialBuildings && !prevBuildingKeys.has(bKey)) {
          animatedRefs.current.push({
            obj: clone,
            mode: 'popIn',
            baseY: clone.position.y,
            phase: 0,
            startedAt: clockRef.current?.elapsedTime ?? 0,
            duration: 0.48,
            targetScale: sc,
          });
          particlesRef.current?.spawnBuildDust(pos.x, topY, pos.z);
        }

        // Cozy rising chimney smoke from hearth & workshop buildings!
        if (b.defId === 'longhouse' || b.defId === 'forge' || b.defId === 'woodcutters_hut' || b.defId === 'fortress') {
          smokeSources.push(new THREE.Vector3(pos.x, topY + (b.size === 'large' ? 0.62 : 0.46), pos.z));
        }

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(targetSize * 0.44, targetSize * 0.54, b.size === 'large' ? 8 : 4),
          new THREE.MeshBasicMaterial({ color: clanColor, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        if (b.size !== 'large') ring.rotation.z = Math.PI / 4;
        ring.position.set(pos.x, topY + 0.012, pos.z);
        group.add(ring);
      });
    }

    // === Load & place REAL 3D .GLB Monsters (NO instant jump before animation!) ===
    // During Harvest/Winter/Creature replay, hold unmoved beasts at their origin (`fromCentroid`),
    // smoothly glide only the active beast with its pill attached, and settle moved beasts at `toCentroid`.
    for (const cr of state.creatures) {
      const t = state.territories[cr.territoryId];
      if (!t) continue;
      const cdef = CREATURES[cr.kind];
      const cp = worldFromSvg(t.centroid.x, t.centroid.y);
      const hasUnits = Object.values(t.units).some((n) => n > 0);
      const zOff = hasUnits ? -0.34 : 0;

      const evIdx = creatureReplay
        ? creatureReplay.events.findIndex((ev) => ev.creatureId === cr.id)
        : -1;
      const replayEv = evIdx >= 0 && creatureReplay ? creatureReplay.events[evIdx]! : null;
      const isWaitingToMove = Boolean(replayEv && creatureReplay && evIdx > creatureReplay.activeIndex);
      const isAnimatingMove = Boolean(
        replayEv && creatureReplay && evIdx === creatureReplay.activeIndex,
      ) || Boolean(!creatureReplay && activeCreatureMove && activeCreatureMove.creatureId === cr.id);
      const activeEv = replayEv ?? (activeCreatureMove?.creatureId === cr.id ? activeCreatureMove : null);

      loadGlbPrototype(`creature_${cr.kind}`).then((proto) => {
        if (cancelled) return;
        const clone = proto.clone(true);
        const box = new THREE.Box3().setFromObject(clone);
        const sz = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const sc = 0.72 / Math.max(sz.y, sz.x, 0.01);
        clone.scale.setScalar(sc);
        // Center miniature horizontally inside creatureGroup so group position = world foot anchor!
        clone.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
        clone.rotation.y = -0.35;
        clone.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        const pill = makeCreatureBadgeSprite(cdef.name.split(' ')[0]!, cdef.strength);
        pill.position.set(0, 0.96, 0);

        const creatureGroup = new THREE.Group();
        creatureGroup.add(clone);
        creatureGroup.add(pill);
        // Grounded soft contact shadow beneath every creature!
        const cShadow = createContactShadow(0.32);
        creatureGroup.add(cShadow);
        // Subtle spectral/radiant aura ring for Fallen Valkyrie & Draugr!
        if (cr.kind === 'fallen_valkyrie' || cr.kind === 'draugr') {
          const cAura = attachRunicAuraRing(
            creatureGroup,
            cr.kind === 'fallen_valkyrie' ? 0xfde047 : 0x38bdf8,
            0.34,
            cr.kind === 'fallen_valkyrie' ? 0.48 : 0.08,
          );
          animatedRefs.current.push({
            obj: cAura,
            mode: 'pulseHalo',
            baseY: cAura.position.y,
            phase: seeded(cp.x + cp.z),
          });
        }
        // Subtle idle menace breathing!
        animatedRefs.current.push({
          obj: clone,
          mode: 'breathe',
          baseY: clone.position.y,
          phase: seeded(cp.x * 5 + cp.z),
          targetScale: sc,
        });
        creatureGroup.userData = {
          territoryId: cr.territoryId,
          hoverInfo: {
            title: cdef.name,
            tag: `Creature · Tier ${cdef.tier} · STR ${cdef.strength}`,
            lines: [cdef.summary, `Defeat Reward: +${cdef.fameReward}★ Fame`],
            modelUrl: getModelSprite(`creature_${cr.kind}`),
          } satisfies HoverInfo,
        };

        if (isWaitingToMove && replayEv) {
          const fromW = worldFromSvg(replayEv.fromCentroid.x, replayEv.fromCentroid.y);
          creatureGroup.position.set(fromW.x, topY, fromW.z);
          if (cr.kind === 'fallen_valkyrie') {
            animatedRefs.current.push({ obj: creatureGroup, mode: 'bob', baseY: topY + 0.08, phase: 0 });
          }
        } else if (isAnimatingMove && activeEv) {
          const fromW = worldFromSvg(activeEv.fromCentroid.x, activeEv.fromCentroid.y);
          const toW = worldFromSvg(activeEv.toCentroid.x, activeEv.toCentroid.y);
          const fromVec = new THREE.Vector3(fromW.x, topY, fromW.z);
          const toVec = new THREE.Vector3(toW.x, topY, toW.z);
          creatureGroup.position.copy(fromVec);

          // Subtle fading crimson parabolic arc + directional arrowhead between the two adjacent regions!
          const mid = fromVec.clone().lerp(toVec, 0.5);
          mid.y = topY + 0.85;
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(fromW.x, topY + 0.05, fromW.z),
            mid,
            new THREE.Vector3(toW.x, topY + 0.05, toW.z),
          );
          const trailMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.65 });
          const trail = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 24, 0.03, 6, false),
            trailMat,
          );
          group.add(trail);

          const headMat = new THREE.MeshBasicMaterial({ color: 0xfca5a5, transparent: true, opacity: 0.9 });
          const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 8), headMat);
          const tipPos = curve.getPoint(0.95);
          const tipTan = curve.getTangent(0.95).normalize();
          head.position.copy(tipPos);
          head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipTan);
          group.add(head);

          const startT = clockRef.current?.elapsedTime ?? 0;
          animatedRefs.current.push({
            obj: trail,
            mode: 'trailFade',
            baseY: topY,
            phase: 0,
            startedAt: startT,
            duration: 1.35,
          });
          animatedRefs.current.push({
            obj: head,
            mode: 'trailFade',
            baseY: topY,
            phase: 0,
            startedAt: startT,
            duration: 1.35,
          });
          animatedRefs.current.push({
            obj: creatureGroup,
            mode: 'creatureArc',
            baseY: topY,
            phase: 0,
            from: fromVec,
            to: toVec,
            startedAt: startT,
            duration: 1.15,
          });
        } else {
          const destX = replayEv ? worldFromSvg(replayEv.toCentroid.x, replayEv.toCentroid.y).x : cp.x;
          const destZ = replayEv ? worldFromSvg(replayEv.toCentroid.x, replayEv.toCentroid.y).z : cp.z + zOff;
          creatureGroup.position.set(destX, topY, destZ);
          if (cr.kind === 'fallen_valkyrie') {
            animatedRefs.current.push({ obj: creatureGroup, mode: 'bob', baseY: topY + 0.08, phase: 0 });
          }
        }

        group.add(creatureGroup);
        pickablesRef.current.push(creatureGroup);
      });
    }

    // === Load & place REAL 3D .GLB Viking Warrior Squads strictly inside their EXACT regionKey! ===
    const placedByRegion = Object.entries(state.regionUnits ?? {});
    const fallbackEntries =
      placedByRegion.length > 0
        ? null
        : Object.values(state.territories).map((t) => [t.memberRegions[0]!, t.units] as const);

    const regionUnitList: Array<readonly [string, Record<string, number>]> = fallbackEntries
      ? [...fallbackEntries]
      : placedByRegion;

    // Lookup region metadata for safe polygon placement
    const regionMetaByKey = new Map<string, { pt: PlacedTile; def: MapTileDef; r: MapTileDef['regions'][number]; b: { width: number; height: number } }>();
    state.placedTiles.forEach((pt, idx) => {
      const def = TILES[pt.tileId];
      if (!def) return;
      const b = getTileBounds(def);
      for (const r of def.regions) {
        regionMetaByKey.set(regionKey(pt.tileId, idx, r.id), { pt, def, r, b });
      }
    });

    loadGlbPrototype('viking_warrior').then((proto) => {
      if (cancelled) return;
      for (const [rk, pMap] of regionUnitList) {
        const unitEntries = Object.entries(pMap).filter(([, n]) => n > 0);
        if (unitEntries.length === 0) continue;
        const meta = regionMetaByKey.get(rk);
        const tid = rkToTerritory.get(rk) ?? '';
        const t = state.territories[tid];
        if (!meta || !t) continue;

        const { pt, r, b } = meta;
        const rw = pt.rotation === 90 || pt.rotation === 270 ? b.height : b.width;
        const rh = pt.rotation === 90 || pt.rotation === 270 ? b.width : b.height;
        const avoids = regionTileLocalAvoid.get(rk) ?? [];
        const spots = pickRegionSpots(r, avoids, unitEntries.length, 9);

        unitEntries.forEach(([pid, count], ui) => {
          const pl = state.players.find((p) => p.id === pid);
          const clan = pl ? CLANS[pl.clanId] : null;
          const tint = new THREE.Color(clan?.color ?? '#ea580c');
          const offsets = getSquadOffsets3D(count);
          const spot = spots[ui % spots.length]!;
          const rx = (spot.x / 100 - b.width / 2) * CELL_SIZE;
          const rz = (spot.y / 100 - b.height / 2) * CELL_SIZE;
          const rad = (pt.rotation * Math.PI) / 180;
          const anchorX = (pt.x + rw / 2) * CELL_SIZE + rx * Math.cos(rad) - rz * Math.sin(rad);
          const anchorZ = (pt.y + rh / 2) * CELL_SIZE + rx * Math.sin(rad) + rz * Math.cos(rad);
          const scaleFactor = unitEntries.length >= 3 ? 0.68 : unitEntries.length === 2 ? 0.8 : 0.94;

          const squadGroup = new THREE.Group();
          squadGroup.position.set(anchorX, topY, anchorZ);
          squadGroup.userData = {
            territoryId: t.id,
            hoverInfo: {
              title: `${pl?.name ?? 'Clan'} Warband`,
              tag: `${clan?.name ?? 'Clan'} · ${count} Warrior${count === 1 ? '' : 's'}`,
              lines: [
                `Sub-region: ${r.label ?? r.id}`,
                `Base Combat Strength: ${count}`,
                clan?.powerSummary ?? '',
                `Territory: ${t.name}`,
              ],
              modelUrl: getModelSprite('viking_warrior', clan?.color),
            } satisfies HoverInfo,
          };

          // Grounded soft contact shadow disc beneath every warrior squad
          squadGroup.add(createContactShadow(0.32 * scaleFactor));

          // Crisp clan-colored ground shield ring so players instantly tell WHICH sub-region holds their army!
          const disc = new THREE.Mesh(
            new THREE.RingGeometry(0.18 * scaleFactor, 0.28 * scaleFactor, 24),
            new THREE.MeshBasicMaterial({ color: tint, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
          );
          disc.rotation.x = -Math.PI / 2;
          disc.position.y = 0.015;
          squadGroup.add(disc);

          offsets.forEach((off, fi) => {
            const w = proto.clone(true);
            const box = new THREE.Box3().setFromObject(w);
            const sz = box.getSize(new THREE.Vector3());
            const sc = (count >= 4 ? 0.34 : 0.42) * scaleFactor / Math.max(sz.y, 0.01);
            w.scale.setScalar(sc);
            w.position.set(off.dx * scaleFactor, -box.min.y * sc, off.dz * scaleFactor);
            w.rotation.y = (fi - 1) * 0.25;
            w.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const m = child as THREE.Mesh;
                const clonedMat = (m.material as THREE.MeshStandardMaterial).clone();
                const hex = clonedMat.color.getHex();
                if (hex === 0x9a3412 || hex === 0x7c2d12 || hex === 0x56693d) {
                  clonedMat.color.copy(tint);
                }
                m.material = clonedMat;
                m.castShadow = true;
                m.receiveShadow = true;
              }
            });
            squadGroup.add(w);
          });

          // ALWAYS show crystal-clear bold heraldic count shield on EVERY squad (even 1!)
          const countShield = makeCountShieldSprite(count, clan?.color ?? '#facc15');
          const shieldScale = count >= 4 ? 0.4 : 0.36;
          countShield.scale.set(shieldScale, shieldScale, 1);
          countShield.position.set(0, 0.78 * scaleFactor + 0.18, 0);
          squadGroup.add(countShield);

          // Subtle alive idle breathing on the warrior squad!
          animatedRefs.current.push({
            obj: squadGroup,
            mode: 'breathe',
            baseY: topY,
            phase: seeded(anchorX * 7 + anchorZ * 11),
            targetScale: 1,
          });

          group.add(squadGroup);
          pickablesRef.current.push(squadGroup);
        });
      }
    });

    particlesRef.current?.setSmokeSources(smokeSources);

    return () => {
      cancelled = true;
    };
  }, [state, sourceTerritoryIds, destTerritoryIds, selectedTerritoryId, highlightColor, highlightSlotRegionKeys, filteredGhosts, explorePlacements, exploreRotation, activeCreatureMove, creatureReplay, recentClosedIds]);

  return (
    <div className="board-stage">
      <div className="board-toolbar">
        <button className={!panMode ? 'primary' : ''} onClick={() => setPanMode(false)}>
          Angle
        </button>
        <button className={panMode ? 'primary' : ''} onClick={() => setPanMode(true)}>
          Move
        </button>
      </div>

      <div ref={hostRef} style={{ width: '100%', height: '100%' }} />

      {hover && (
        <div
          className="hover-popover"
          style={{
            left: Math.min(window.innerWidth - 264, hover.x + 16),
            top: Math.min(window.innerHeight - 150, hover.y + 16),
          }}
        >
          {hover.info.modelUrl && <img src={hover.info.modelUrl} alt="" />}
          <div className="hover-popover-body">
            <div className="hover-popover-title">{hover.info.title}</div>
            <div className="hover-popover-tag">{hover.info.tag}</div>
            {hover.info.lines.filter(Boolean).map((line, i) => (
              <div key={i} className="hover-popover-desc">
                {line}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

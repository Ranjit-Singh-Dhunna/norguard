import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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
import { getModelSprite } from './modelSprites';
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
  createContactShadow,
  enhanceGlbPrototype,
} from './scene3d/modelEnhancer';
import { SCENE_MOODS, getMoodForPhase, type SceneMood } from './scene3d/moods';
import { getProceduralCliffMaps, getProceduralTerrainNormalMap } from './scene3d/proceduralMaterials';
import { buildArtisanCampfire } from './scene3d/proceduralProps';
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
  lowGraphics?: boolean;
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

const baseTileCanvasCache = new Map<
  string,
  { baseColor: HTMLCanvasElement; baseBump: HTMLCanvasElement; pxPerCell: number }
>();

function createTileCanvases(
  tileId: string,
  highlightColors: Record<string, string>,
  floodBorderRegions?: Set<string>,
  floodBorderColor?: string,
): { colorCanvas: HTMLCanvasElement; bumpCanvas: HTMLCanvasElement; pxPerCell: number } {
  const def = TILES[tileId]!;
  const b = getTileBounds(def);
  const pxPerCell = 256;
  const hasHighlight =
    Object.keys(highlightColors).length > 0 || (floodBorderRegions && floodBorderRegions.size > 0);

  // Fast-path: cache the expensive un-highlighted tile painting once per tileId!
  const cached = baseTileCanvasCache.get(tileId);
  if (cached) {
    if (!hasHighlight) {
      return { colorCanvas: cached.baseColor, bumpCanvas: cached.baseBump, pxPerCell: cached.pxPerCell };
    }
    const c = document.createElement('canvas');
    c.width = cached.baseColor.width;
    c.height = cached.baseColor.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(cached.baseColor, 0, 0);
    const scale = pxPerCell / 100;
    ctx.save();
    ctx.scale(scale, scale);
    for (const r of def.regions) {
      const hl = highlightColors[r.id];
      const isBorder = Boolean(floodBorderRegions?.has(r.id));
      if (!hl && !isBorder) continue;
      const p2d = new Path2D(
        r.svgPath ?? `M ${r.anchorCell.x * 100} ${r.anchorCell.y * 100} h 100 v 100 h -100 Z`,
      );
      if (hl) {
        ctx.fillStyle = hl;
        ctx.fill(p2d);
      }
      if (isBorder) {
        ctx.strokeStyle = floodBorderColor ?? 'rgba(125, 211, 252, 0.9)';
        ctx.lineWidth = 4.5;
        ctx.stroke(p2d);
      }
    }
    ctx.restore();
    return { colorCanvas: c, bumpCanvas: cached.baseBump, pxPerCell: cached.pxPerCell };
  }

  // First time seeing this tileId: paint base canvas cleanly (without highlights) & cache it!
  if (hasHighlight) {
    createTileCanvases(tileId, {});
    return createTileCanvases(tileId, highlightColors, floodBorderRegions, floodBorderColor);
  }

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

  ctx.fillStyle = '#6c8738';
  ctx.fillRect(0, 0, b.width * 100, b.height * 100);

  const terrainPalette: Record<string, [string, string, string]> = {
    meadow: ['#9cb652', '#749236', '#4f6b23'],
    forest: ['#75943c', '#506f29', '#324b19'],
    rocks: ['#999f8d', '#737b70', '#4f5750'],
    coast: ['#d2c38f', '#899f58', '#587138'],
    snow: ['#dde8ec', '#b6cad2', '#829da9'],
  };

  for (const r of def.regions) {
    const [light, mid, dark] = terrainPalette[r.terrain] ?? terrainPalette['meadow']!;
    const safeAnchor = r.slot !== 'none' ? getSafeSlotAnchor(r) : { x: r.anchorCell.x * 100 + r.anchorPos.x, y: r.anchorCell.y * 100 + r.anchorPos.y };
    const cx = safeAnchor.x;
    const cy = safeAnchor.y;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 86);
    grad.addColorStop(0, light);
    grad.addColorStop(0.58, mid);
    grad.addColorStop(1, dark);

    const p2d = new Path2D(
      r.svgPath ?? `M ${r.anchorCell.x * 100} ${r.anchorCell.y * 100} h 100 v 100 h -100 Z`,
    );
    ctx.save();
    ctx.clip(p2d);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, b.width * 100, b.height * 100);

    // Rich painterly dappled foliage / heather / scree / snowdrift mottling
    const baseSeed = tileId.length * 43 + r.id.charCodeAt(0) * 29;
    for (let i = 0; i < 18; i++) {
      const bx = seeded(baseSeed + 900 + i * 7.1) * b.width * 100;
      const by = seeded(baseSeed + 900 + i * 11.3) * b.height * 100;
      const br = 10 + seeded(baseSeed + 900 + i * 3.7) * 18;
      const bg = ctx.createRadialGradient(bx, by, 1, bx, by, br);
      if (r.terrain === 'snow') {
        bg.addColorStop(0, i % 2 === 0 ? 'rgba(245,250,252,0.28)' : 'rgba(110,145,162,0.18)');
        bg.addColorStop(1, 'rgba(0,0,0,0)');
      } else if (r.terrain === 'rocks') {
        bg.addColorStop(0, i % 2 === 0 ? 'rgba(215,218,200,0.22)' : 'rgba(42,50,48,0.22)');
        bg.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        bg.addColorStop(
          0,
          i % 3 === 0
            ? 'rgba(205, 224, 128, 0.22)'
            : i % 3 === 1
              ? 'rgba(38, 66, 20, 0.2)'
              : 'rgba(148, 124, 72, 0.14)',
        );
        bg.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle worn dirt footpath curving toward dedicated building pads
    if (r.slot !== 'none') {
      const px = r.anchorCell.x * 100 + 50;
      const py = r.anchorCell.y * 100 + 50;
      ctx.strokeStyle = r.terrain === 'snow' ? 'rgba(148,163,172,0.34)' : 'rgba(138,118,78,0.34)';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo((cx + px) / 2 + (seeded(baseSeed) - 0.5) * 14, (cy + py) / 2 + (seeded(baseSeed + 5) - 0.5) * 14, px, py);
      ctx.stroke();
      bctx.strokeStyle = '#6b6b6b';
      bctx.lineWidth = 4.8;
      bctx.beginPath();
      bctx.moveTo(cx, cy);
      bctx.lineTo(px, py);
      bctx.stroke();
    }

    // Micro pebbles, mossy grain & fallen pine needles
    for (let i = 0; i < 240; i++) {
      const px = seeded(baseSeed + i * 2.3) * b.width * 100;
      const py = seeded(baseSeed + i * 5.7) * b.height * 100;
      const rad = 0.65 + seeded(baseSeed + i * 9.1) * 3.4;
      if (r.terrain === 'rocks' || r.terrain === 'snow') {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(32,40,44,0.18)';
        ctx.fillRect(px, py, rad * 1.4, rad);
        bctx.fillStyle = i % 2 === 0 ? '#b2b2b2' : '#585858';
        bctx.fillRect(px, py, rad * 1.4, rad);
      } else {
        ctx.fillStyle =
          i % 4 === 0
            ? 'rgba(232, 240, 165, 0.22)'
            : i % 4 === 1
              ? 'rgba(42, 70, 20, 0.2)'
              : i % 4 === 2
                ? 'rgba(130, 108, 60, 0.14)'
                : 'rgba(244, 240, 218, 0.18)';
        ctx.beginPath();
        ctx.ellipse(px, py, rad * 1.25, rad * 0.68, seeded(i) * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        bctx.fillStyle = i % 2 === 0 ? '#a4a4a4' : '#626262';
        bctx.beginPath();
        bctx.arc(px, py, rad * 0.85, 0, Math.PI * 2);
        bctx.fill();
      }
    }

    // Crisp micro grass blades & tiny scattered Nordic wildflowers
    if (r.terrain === 'meadow' || r.terrain === 'forest' || r.terrain === 'coast') {
      ctx.strokeStyle = 'rgba(32, 60, 14, 0.42)';
      ctx.lineWidth = 0.72;
      for (let i = 0; i < 64; i++) {
        const gx = seeded(baseSeed + 500 + i * 3.9) * b.width * 100;
        const gy = seeded(baseSeed + 500 + i * 8.1) * b.height * 100;
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx - 1.2, gy - 2.9);
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 1.1, gy - 2.7);
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 0.1, gy - 3.3);
        ctx.stroke();
      }
      for (let f = 0; f < 14; f++) {
        const fx = seeded(baseSeed + 1200 + f * 6.3) * b.width * 100;
        const fy = seeded(baseSeed + 1200 + f * 9.7) * b.height * 100;
        ctx.fillStyle = f % 3 === 0 ? 'rgba(255,244,185,0.68)' : f % 3 === 1 ? 'rgba(248,250,252,0.65)' : 'rgba(235,195,120,0.52)';
        ctx.beginPath();
        ctx.arc(fx, fy, 0.75 + seeded(f) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft ambient-occlusion shadow hugging interior region borders
    ctx.strokeStyle = 'rgba(20, 32, 16, 0.34)';
    ctx.lineWidth = 6.2;
    ctx.stroke(p2d);
    ctx.strokeStyle = 'rgba(235, 240, 200, 0.1)';
    ctx.lineWidth = 1.6;
    ctx.stroke(p2d);

    const hl = highlightColors[r.id];
    if (hl) {
      ctx.fillStyle = hl;
      ctx.fill(p2d);
    }
    if (floodBorderRegions?.has(r.id)) {
      ctx.strokeStyle = floodBorderColor ?? 'rgba(125, 211, 252, 0.9)';
      ctx.lineWidth = 4.5;
      ctx.stroke(p2d);
    }
    ctx.restore();

    // Carved flagstone building pad (dressed masonry cobbles with recessed inner bevel!)
    if (r.slot !== 'none') {
      ctx.save();
      ctx.translate(cx, cy);
      bctx.save();
      bctx.translate(cx, cy);
      const drawPad = (c2: CanvasRenderingContext2D, padScale = 1) => {
        if (r.slot === 'large') {
          const s = 12.8 * padScale;
          const o = 5.3 * padScale;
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
        } else {
          const s = 10.0 * padScale;
          c2.beginPath();
          c2.roundRect(-s, -s, s * 2, s * 2, 1.8 * padScale);
        }
      };

      // Soft outer earth shadow rim
      drawPad(ctx, 1.12);
      ctx.fillStyle = 'rgba(28, 36, 20, 0.34)';
      ctx.fill();

      // Dressed flagstone fill clipped inside pad
      ctx.save();
      drawPad(ctx, 1.0);
      ctx.clip();
      ctx.fillStyle = r.slot === 'small-stone' ? '#b8c3c9' : '#d6cab0';
      ctx.fillRect(-16, -16, 32, 32);
      // Individual ashlar flagstone mortar lines
      ctx.strokeStyle = 'rgba(62, 60, 48, 0.34)';
      ctx.lineWidth = 0.7;
      for (let ry = -12; ry <= 12; ry += 5.5) {
        ctx.beginPath();
        ctx.moveTo(-16, ry);
        ctx.lineTo(16, ry);
        ctx.stroke();
        const off = Math.round(ry / 5.5) % 2 === 0 ? 0 : 3.2;
        for (let rx = -14 + off; rx <= 14; rx += 6.5) {
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx, ry + 5.5);
          ctx.stroke();
        }
      }
      // Subtle radial inner vignette for carved recessed depth
      const padGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
      padGrad.addColorStop(0, 'rgba(255,250,235,0.22)');
      padGrad.addColorStop(1, 'rgba(42,40,30,0.25)');
      ctx.fillStyle = padGrad;
      ctx.fillRect(-16, -16, 32, 32);
      ctx.restore();

      // Crisp chamfered border stone curb
      drawPad(ctx, 1.0);
      ctx.lineWidth = 1.65;
      ctx.strokeStyle = r.slot === 'small-stone' ? '#334155' : '#4a4734';
      ctx.stroke();

      drawPad(bctx, 1.0);
      bctx.fillStyle = '#404040';
      bctx.fill();

      if (r.slot === 'small-stone') {
        ctx.fillStyle = '#1e3a4c';
        ctx.beginPath();
        ctx.moveTo(0, -5.0);
        ctx.lineTo(4.4, 3.8);
        ctx.lineTo(-4.4, 3.8);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 0.7;
        ctx.stroke();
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

  baseTileCanvasCache.set(tileId, { baseColor: c, baseBump: bc, pxPerCell });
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

  if (dec.kind === 'cave' || dec.kind === 'ruin') {
    // Both old blocky stone arch (`ruin`) & basic `cave` now use the brand-new sculpted Blender `cave.glb`!
    const holder = new THREE.Group();
    loadGlbPrototype('cave').then((proto) => {
      const cave = proto.clone(true);
      const box = new THREE.Box3().setFromObject(cave);
      const sz = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const sc = 0.68 / Math.max(sz.x, sz.z, 0.01);
      cave.scale.setScalar(sc);
      cave.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
      cave.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          ch.castShadow = true;
          ch.receiveShadow = true;
        }
      });
      holder.add(cave);
    }).catch(() => {});
    return holder;
  }

  if (dec.kind === 'campfire') {
    const cf = buildArtisanCampfire();
    cf.scale.setScalar(0.55);
    g.add(cf);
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

const EMPTY_GHOSTS: PlacedTile[] = [];
const glbCache = new Map<string, Promise<THREE.Group>>();
const sharedLoader = new GLTFLoader();

const MODEL_REV = '20261230-r34-ram';
function loadGlbPrototype(modelId: string): Promise<THREE.Group> {
  let p = glbCache.get(modelId);
  if (!p) {
    p = new Promise<THREE.Group>((resolve, reject) => {
      sharedLoader.load(
        assetUrl(`/models/${modelId}.glb?v=${MODEL_REV}`),
        (gltf) => {
          // Keep Menhir & Altar of Kings in their exact look; enhance & clamp emissives on all other models!
          if (modelId !== 'menhir' && modelId !== 'altar_of_kings') {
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

let sharedRockPostMat: THREE.MeshStandardMaterial | null = null;
let sharedBastionPostMat: THREE.MeshStandardMaterial | null = null;
let sharedBastionPostGeo: THREE.BoxGeometry | null = null;
let sharedRockPostGeo: THREE.DodecahedronGeometry | null = null;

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
  const junctions = new Map<string, { kind: 'normal' | 'rough'; x: number; y: number }>();
  const addJunction = (kind: 'normal' | 'rough', x: number, y: number) => {
    const k = `${kind}:${Math.round(x / 3)},${Math.round(y / 3)}`;
    if (!junctions.has(k)) junctions.set(k, { kind, x, y });
  };

  for (const br of def.internalBorders) {
    if (!br.svgPath) continue;
    const kind: 'normal' | 'rough' = br.type === 'normal' ? 'normal' : 'rough';
    const segs = samplePathSegments(br.svgPath, kind === 'rough' ? 22 : 24);
    for (const s of segs) {
      wallJobs.push({ kind, ...s });
      const hx = Math.cos(s.angle) * (s.len * 0.5);
      const hy = Math.sin(s.angle) * (s.len * 0.5);
      addJunction(kind, s.x - hx, s.y - hy);
      addJunction(kind, s.x + hx, s.y + hy);
    }
  }
  for (const e of def.edges) {
    if (!e.outerBorder) continue;
    const kind: 'normal' | 'rough' = e.outerBorder === 'normal' ? 'normal' : 'rough';
    const x0 = e.cell.x * 100;
    const y0 = e.cell.y * 100;
    // Extend past 0..100 so adjacent tile borders meet seamlessly with ZERO gaps!
    const d =
      e.dir === 'N'
        ? `M ${x0 - 2} ${y0 + 3.2} L ${x0 + 102} ${y0 + 3.2}`
        : e.dir === 'E'
          ? `M ${x0 + 96.8} ${y0 - 2} L ${x0 + 96.8} ${y0 + 102}`
          : e.dir === 'S'
            ? `M ${x0 - 2} ${y0 + 96.8} L ${x0 + 102} ${y0 + 96.8}`
            : `M ${x0 + 3.2} ${y0 - 2} L ${x0 + 3.2} ${y0 + 102}`;
    const segs = samplePathSegments(d, kind === 'rough' ? 22 : 24);
    for (const s of segs) {
      wallJobs.push({ kind, ...s });
      const hx = Math.cos(s.angle) * (s.len * 0.5);
      const hy = Math.sin(s.angle) * (s.len * 0.5);
      addJunction(kind, s.x - hx, s.y - hy);
      addJunction(kind, s.x + hx, s.y + hy);
    }
  }
  if (wallJobs.length === 0) return;

  const needNormal = wallJobs.some((w) => w.kind === 'normal');
  const needRough = wallJobs.some((w) => w.kind === 'rough');
  // Swapped to match production `main`: `normal` (1pt) renders the fjord rock ridge (`border_wall_rough`), `rough` (2pt) renders the fortified stone+walnut bastion wall (`border_wall_normal`)!
  Promise.all([
    needNormal ? loadGlbPrototype('border_wall_rough') : Promise.resolve(null),
    needRough ? loadGlbPrototype('border_wall_normal') : Promise.resolve(null),
  ]).then(([normalProto, roughProto]) => {
    if (isCancelled()) return;
    for (const w of wallJobs) {
      const proto = w.kind === 'rough' ? roughProto : normalProto;
      if (!proto) continue;
      const seg = proto.clone(true);
      // Production-true proportions: low natural rock ridge (1pt) vs taller craftsman bastion wall (2pt)!
      const worldLen = (w.len / 100) * CELL_SIZE * 1.18;
      const sx = (worldLen / 0.58) * scaleMult;
      const sy = (w.kind === 'rough' ? 1.12 : 0.86) * scaleMult;
      const sz = (w.kind === 'rough' ? 1.06 : 0.90) * scaleMult;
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

    // Matching corner junction capstones (hoisted singletons — zero per-tile allocs!)
    if (!sharedRockPostMat) {
      sharedRockPostMat = new THREE.MeshStandardMaterial({ color: 0x525d66, roughness: 0.9, flatShading: true });
      sharedBastionPostMat = new THREE.MeshStandardMaterial({ color: 0x6e4326, roughness: 0.82, flatShading: true });
      sharedBastionPostGeo = new THREE.BoxGeometry(0.088, 0.30, 0.088);
      sharedRockPostGeo = new THREE.DodecahedronGeometry(0.086, 0);
    }
    for (const j of junctions.values()) {
      const isRough = j.kind === 'rough';
      const post = new THREE.Mesh(
        isRough ? sharedBastionPostGeo! : sharedRockPostGeo!,
        isRough ? sharedBastionPostMat! : sharedRockPostMat!,
      );
      post.scale.setScalar(scaleMult);
      post.position.set(
        (j.x / 100 - b.width / 2) * CELL_SIZE,
        topY + (isRough ? 0.145 : 0.075) * scaleMult,
        (j.y / 100 - b.height / 2) * CELL_SIZE,
      );
      post.rotation.y = seeded(j.x * 3 + j.y * 7) * 0.6;
      post.receiveShadow = true;
      tileGroup.add(post);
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
  lowGraphics = false,
}: Board3DViewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const switchTo2DRef = useRef(onSwitchTo2D);
  switchTo2DRef.current = onSwitchTo2D;
  const sceneObjectsRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const pickablesRef = useRef<THREE.Object3D[]>([]);
  const animatedRefs = useRef<
    Array<{
      obj: THREE.Object3D;
      mode:
        | 'bob'
        | 'flicker'
        | 'ripple'
        | 'creatureArc'
        | 'trailFade'
        | 'tileDrop'
        | 'buildCraft'
        | 'unitMarch'
        | 'unitRecruit'
        | 'combatClash'
        | 'popIn'
        | 'delayReveal'
        | 'sway'
        | 'breathe'
        | 'bannerWave';
      baseY: number;
      phase: number;
      from?: THREE.Vector3;
      to?: THREE.Vector3;
      startedAt?: number;
      duration?: number;
      targetScale?: number;
      clipPlane?: THREE.Plane;
      scaffold?: THREE.Group;
      minWorldY?: number;
      maxWorldY?: number;
      lastBurstAt?: number;
      worldPos?: THREE.Vector3;
      clashDir?: THREE.Vector3;
      disc?: THREE.Mesh;
      fightKind?: 'viking' | 'wolf' | 'brown_bear' | 'draugr' | 'fallen_valkyrie';
      warriors?: Array<{ root: THREE.Object3D; tx: number; tz: number; rArm?: THREE.Object3D | null; lArm?: THREE.Object3D | null; head?: THREE.Object3D | null; phase: number }>;
    }>
  >([]);
  const prevUnitWorldRef = useRef<Map<string, { x: number; z: number; count: number }> | null>(null);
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
  const targetMoodRef = useRef<SceneMood>(SCENE_MOODS['day']!);
  const shadowDirtyRef = useRef(true);
  const shadowRefreshUntilRef = useRef(0);
  const closedBadgeTimers = useRef(new Map<string, number>());
  const [recentClosedIds, setRecentClosedIds] = useState<Set<string>>(new Set());
  const [panMode, setPanMode] = useState(true);
  const [hover, setHover] = useState<{ info: HoverInfo; x: number; y: number } | null>(null);

  const callbacksRef = useRef({ onSelectTerritory, onSelectSlot, onSelectPlacement, onSelectRotation });
  callbacksRef.current = { onSelectTerritory, onSelectSlot, onSelectPlacement, onSelectRotation };

  const filteredGhosts = useMemo(() => {
    if (!explorePlacements || explorePlacements.length === 0) return EMPTY_GHOSTS;
    const exact = explorePlacements.filter((p) => p.rotation === exploreRotation);
    return exact.length > 0 ? exact : explorePlacements;
  }, [explorePlacements, exploreRotation]);
  const creatureReplayRef = useRef(creatureReplay);
  creatureReplayRef.current = creatureReplay;
  const creatureReplayKey = creatureReplay
    ? `${creatureReplay.activeIndex}:${creatureReplay.events.length}`
    : '';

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
    if (newly.length === 0) return;
    setRecentClosedIds((prev) => new Set([...prev, ...newly]));
    for (const id of newly) {
      window.clearTimeout(closedBadgeTimers.current.get(id));
      const timer = window.setTimeout(() => {
        closedBadgeTimers.current.delete(id);
        setRecentClosedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }, 1500);
      closedBadgeTimers.current.set(id, timer);
    }
  }, [state.territories]);

  useEffect(() => {
    const timers = closedBadgeTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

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

    const dpr = Math.min(window.devicePixelRatio || 1, lowGraphics ? 1 : 1.25);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !lowGraphics, powerPreference: 'high-performance' });
    } catch {
      switchTo2DRef.current();
      return;
    }
    renderer.setPixelRatio(dpr);
    renderer.setSize(host.clientWidth || 800, host.clientHeight || 600);
    renderer.shadowMap.enabled = !lowGraphics;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.localClippingEnabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initialMood.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    // Subtle real-time sky environment reflections without washing out bright snow/grass tiles!
    const pmrem = lowGraphics ? null : new THREE.PMREMGenerator(renderer);
    const envRT = pmrem?.fromScene(new RoomEnvironment(), 0.04);
    if (envRT) scene.environment = envRT.texture;
    scene.environmentIntensity = 0.22;

    // Direct hardware rendering (no offscreen EffectComposer / UnrealBloomPass overhead!)
    const initW = Math.max(host.clientWidth || 800, 1);
    const initH = Math.max(host.clientHeight || 600, 1);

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
    const sky = lowGraphics ? null : createSkyDome();
    if (sky) scene.add(sky.mesh);

    // 2. Three-point Painterly Nordic Lighting (Golden Sun + Cool Fjord Fill + Crisp Bad North Rim!)
    const hemi = new THREE.HemisphereLight(initialMood.hemiSky, initialMood.hemiGround, initialMood.hemiIntensity);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(initialMood.sunColor, initialMood.sunIntensity);
    sun.position.set(...initialMood.sunPos);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 52;
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 2.4;
    sun.shadow.blurSamples = 4;
    scene.add(sun);
    scene.add(sun.target);

    const fill = new THREE.DirectionalLight(initialMood.fillColor, initialMood.fillIntensity);
    fill.position.set(-12, 8, -10);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(initialMood.rimColor, initialMood.rimIntensity);
    rim.position.set(-6, 7, 14);
    scene.add(rim);

    // 3. Custom GLSL Stylized Nordic Fjord Water with Real-Time Planar Reflections & Shoreline Foam!
    const nordicWater = lowGraphics ? null : createNordicWater();
    const flatWater = lowGraphics ? new THREE.Mesh(
      new THREE.PlaneGeometry(640, 640),
      new THREE.MeshBasicMaterial({ color: 0x16435b }),
    ) : null;
    if (flatWater) {
      flatWater.rotation.x = -Math.PI / 2;
      flatWater.position.y = WATER_Y;
      scene.add(flatWater);
    }
    if (nordicWater) {
      nordicWater.setReflectionSize(initW, initH);
      scene.add(nordicWater.mesh);
    }
    waterMaskUpdaterRef.current = nordicWater?.updateIslandMask ?? null;

    // 3b. Volumetric Crepuscular God-Ray Shafts aligned dynamically with the sun!
    const volumetric = lowGraphics ? null : createVolumetricLightShafts();
    if (volumetric) scene.add(volumetric.group);

    // 4. Living Nordic Archipelago (Snowy Fjord Mountains, Sea Stacks, Clouds, Flapping Birds & Longships!)
    const livingEnv: AnimatedEnvHandle | null = lowGraphics ? null : buildLivingEnvironment(scene);

    // Particles completely removed per user request (no fake smoke, dust, or floating dots!).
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
    let pendingMoveEvent: PointerEvent | null = null;
    let moveRaf = 0;
    const onPointerMove = (e: PointerEvent) => {
      // Skip expensive recursive raycasting while actively dragging/panning the camera
      if (e.buttons !== 0) return;
      pendingMoveEvent = e;
      if (moveRaf) return;
      moveRaf = requestAnimationFrame(() => {
        moveRaf = 0;
        const ev = pendingMoveEvent;
        pendingMoveEvent = null;
        if (!ev) return;
        const res = getHit(ev);
        if (!res) {
          renderer.domElement.style.cursor = 'grab';
          return;
        }
        const { obj } = res;
        if (obj.userData?.tileHit || obj.userData?.placement || obj.userData?.territoryId || obj.userData?.slotRegionKey || obj.userData?.rotateTo !== undefined) {
          renderer.domElement.style.cursor = 'pointer';
        } else {
          renderer.domElement.style.cursor = 'grab';
        }
      });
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
      nordicWater?.setReflectionSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    const clock = new THREE.Clock();
    clockRef.current = clock;
    const fwd = new THREE.Vector3();
    const right = new THREE.Vector3();
    const panMove = new THREE.Vector3();
    const tmpColor = new THREE.Color();
    const tmpSunPos = new THREE.Vector3();
    const tmpSunWorldPos = new THREE.Vector3();
    let rafId = 0;
    let frameIdx = 0;
    let lastFrameAt = 0;

    const animate = (nowMs = 0) => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      // Cap at ~60 FPS on 120Hz ProMotion displays (cuts GPU/power/heat in half!)
      if (nowMs - lastFrameAt < (lowGraphics ? 32 : 15.5)) return;
      lastFrameAt = nowMs;
      frameIdx++;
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
      if (sky) {
        lerpUniformCol(sky.uniforms['uTopColor']!, mood.skyTop);
        lerpUniformCol(sky.uniforms['uMidColor']!, mood.skyMid);
        lerpUniformCol(sky.uniforms['uHorizonColor']!, mood.skyHorizon);
        lerpUniformCol(sky.uniforms['uBottomColor']!, mood.skyBottom);
        lerpUniformCol(sky.uniforms['uSunColor']!, mood.sunColor);
        lerpUniformCol(sky.uniforms['uSunGlowColor']!, mood.sunGlowColor);
        sky.uniforms['uTime']!.value = t;
        sky.uniforms['uAuroraOpacity']!.value +=
          (mood.auroraOpacity - (sky.uniforms['uAuroraOpacity']!.value as number)) * lerpAmt;
      }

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
      if (sky) (sky.uniforms['uSunDir']!.value as THREE.Vector3).copy(tmpSunPos).normalize();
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

      if (nordicWater) {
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
      }
      sky?.mesh.position.set(bc.x, 0, bc.z);

      // Update volumetric lighting shafts along sun vector (softest in bright day, richest in dusk/sunset)
      const volStrength = mood.id === 'sunset' ? 0.19 : mood.id === 'creatures' ? 0.16 : mood.id === 'aurora' ? 0.1 : 0.13;
      volumetric?.update(t, tmpSunPos, bc, mood.sunGlowColor, volStrength);

      // Living archipelago world (ships & islands strictly stay outside placed tiles — zero particle effects!)
      livingEnv?.update(t, dt, bc, safeBoundsRef.current);

      // Smooth WASD / Arrow camera panning across the archipelago
      const panAmount = dt * 6.8;
      if (keysDown.size > 0) {
        camera.getWorldDirection(fwd);
        fwd.y = 0;
        fwd.normalize();
        right.crossVectors(fwd, camera.up).normalize();
        panMove.set(0, 0, 0);
        if (keysDown.has('w') || keysDown.has('arrowup')) panMove.addScaledVector(fwd, panAmount);
        if (keysDown.has('s') || keysDown.has('arrowdown')) panMove.addScaledVector(fwd, -panAmount);
        if (keysDown.has('d') || keysDown.has('arrowright')) panMove.addScaledVector(right, panAmount);
        if (keysDown.has('a') || keysDown.has('arrowleft')) panMove.addScaledVector(right, -panAmount);
        if (panMove.lengthSq() > 0) {
          camera.position.add(panMove);
          controls.target.add(panMove);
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

      for (const a of lowGraphics ? [] : animatedRefs.current) {
        if (a.mode === 'bob') {
          a.obj.position.y = a.baseY + Math.sin(t * 2.8 + a.phase) * 0.085;
        } else if (a.mode === 'breathe') {
          const s = 1 + Math.sin(t * 2.4 + a.phase) * 0.032;
          a.obj.scale.y = (a.targetScale ?? 1) * s;
        } else if (a.mode === 'sway') {
          a.obj.rotation.z = Math.sin(t * 1.45 + a.phase) * 0.032;
        } else if (a.mode === 'bannerWave') {
          // Smooth fluttering pennant via transform (zero per-frame CPU vertex buffer uploads!)
          const flag = a.obj as THREE.Mesh;
          flag.rotation.y = Math.sin(t * 4.2 + a.phase) * 0.28;
          flag.scale.x = 0.92 + Math.sin(t * 6.5 + a.phase) * 0.08;
        } else if (a.mode === 'flicker') {
          a.obj.scale.y = 0.86 + Math.sin(t * 15 + a.phase) * 0.18;
          a.obj.scale.x = 0.92 + Math.cos(t * 12 + a.phase) * 0.09;
        } else if (a.mode === 'ripple') {
          const cycle = (t * 0.9 + a.phase) % 1;
          const sc = 0.35 + cycle * 1.45;
          a.obj.scale.set(sc, sc, 1);
          const mat = (a.obj as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (mat) mat.opacity = (1 - cycle) * 0.55;
        } else if (a.mode === 'tileDrop') {
          // 2.2s crisp VERTICAL tile placement — zero tilt/slope, zero particles!
          const dur = a.duration ?? 2.2;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          if (u < 0.45) {
            const k = u / 0.45;
            const e = 1 - Math.pow(1 - k, 3);
            a.obj.position.y = a.baseY + (1 - e) * 3.4;
          } else {
            const k = (u - 0.45) / 0.55;
            const bob = Math.sin(k * Math.PI * 2.5) * Math.exp(-k * 4.5) * -0.14;
            a.obj.position.y = a.baseY + bob;
          }
          a.obj.rotation.x = 0;
          a.obj.rotation.z = 0;
          if (u >= 1) {
            a.obj.position.y = a.baseY;
          }
        } else if (a.mode === 'buildCraft' && a.clipPlane && a.scaffold) {
          // 3.2s real-life bottom-up construction: scaffolding rises -> walls/roof build upward -> scaffold drops (NO smoke!)
          const dur = a.duration ?? 3.2;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          const minY = a.minWorldY ?? 0.4;
          const maxY = a.maxWorldY ?? 1.1;

          const scaffIn = Math.min(1, u / 0.22);
          const scaffOut = u > 0.78 ? Math.max(0, 1 - (u - 0.78) / 0.22) : 1;
          const scaffScale = (1 - Math.pow(1 - scaffIn, 3)) * (scaffOut * scaffOut * (3 - 2 * scaffOut));
          a.scaffold.visible = u < 0.99;
          a.scaffold.scale.set(1, Math.max(0.01, scaffScale), 1);

          const buildU = Math.max(0, Math.min(1, (u - 0.14) / 0.68));
          const buildEase = buildU < 0.5 ? 2 * buildU * buildU : 1 - Math.pow(-2 * buildU + 2, 2) / 2;
          a.clipPlane.constant = minY + (maxY - minY + 0.08) * buildEase;

          if (u >= 0.82) {
            const setK = (u - 0.82) / 0.18;
            const bounce = 1 + Math.sin(setK * Math.PI) * 0.04;
            const ts = a.targetScale ?? 1;
            a.obj.scale.set(ts, ts * bounce, ts);
          }
          if (u >= 1) {
            a.clipPlane.constant = maxY + 10;
            a.scaffold.visible = false;
            a.obj.scale.setScalar(a.targetScale ?? 1);
          }
        } else if (a.mode === 'unitMarch' && a.from && a.to) {
          // 2.4s grounded warband march (disk HIDDEN while moving, RESTORED on settle, zero smoke!)
          const dur = a.duration ?? 2.4;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          a.obj.position.lerpVectors(a.from, a.to, e);
          if (a.disc) a.disc.visible = u >= 1;
          const stride = Math.abs(Math.sin(elapsed * 11.5)) * 0.045;
          a.obj.position.y = a.baseY + stride * (u < 1 ? 1 : 0);
          a.obj.rotation.z = u < 1 ? Math.sin(elapsed * 11.5) * 0.075 : 0;
          a.obj.rotation.x = u < 1 ? 0.06 : 0;
          a.obj.rotation.y = Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z);
          if (u >= 1) {
            a.obj.position.copy(a.to);
            a.obj.rotation.set(0, 0, 0);
            if (a.disc) a.disc.visible = true;
          }
        } else if (a.mode === 'unitRecruit') {
          // 2.2s grounded warband formation muster — NO jumping! Warriors step cleanly out along the ground into formation!
          const dur = a.duration ?? 2.2;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          const e = 1 - Math.pow(1 - u, 3);
          if (a.warriors) {
            for (const w of a.warriors) {
              const startX = w.tx * 0.12;
              const startZ = w.tz * 0.12 - 0.18;
              w.root.position.x = startX + (w.tx - startX) * e;
              w.root.position.z = startZ + (w.tz - startZ) * e;
              // Crisp grounded fade/scale emergence as they step into rank (zero bouncing!)
              w.root.rotation.y = (1 - e) * (w.tx >= 0 ? 0.45 : -0.45);
              if (w.rArm) w.rArm.rotation.x = u > 0.65 ? Math.sin(((u - 0.65) / 0.35) * Math.PI) * -0.95 : 0;
            }
          }
          if (a.disc) {
            a.disc.scale.setScalar(0.2 + e * 0.8);
          }
          if (u >= 1) {
            if (a.disc) a.disc.scale.setScalar(1);
            if (a.warriors) {
              for (const w of a.warriors) {
                w.root.position.x = w.tx;
                w.root.position.z = w.tz;
                w.root.rotation.y = 0;
                if (w.rArm) w.rArm.rotation.x = 0;
              }
            }
          }
        } else if (a.mode === 'combatClash' && a.clashDir && a.worldPos) {
          // Multi-beat choreographed weapon & roar fight animation tailored to the opponent type!
          const fk = a.fightKind ?? 'viking';
          if (a.warriors && a.warriors.length > 0) {
            // Squad moves subtly while INDIVIDUAL warriors chop, parry, sweep & war-cry out of sync!
            const squadSway = Math.sin(t * 2.1 + a.phase) * 0.08;
            a.obj.position.set(
              a.worldPos.x + a.clashDir.x * squadSway,
              a.baseY,
              a.worldPos.z + a.clashDir.z * squadSway,
            );
            for (const w of a.warriors) {
              const beat = (t * (fk === 'wolf' ? 1.55 : fk === 'brown_bear' ? 0.85 : 1.15) + w.phase) % 1;
              if (fk === 'wolf') {
                // Low braced shield stance + downward slashing chops against wolf!
                if (w.rArm) w.rArm.rotation.x = beat < 0.35 ? -1.1 * (beat / 0.35) : beat < 0.6 ? -1.1 + 2.0 * ((beat - 0.35) / 0.25) : 0.9 * (1 - (beat - 0.6) / 0.4);
                if (w.lArm) w.lArm.rotation.x = -0.35 + Math.sin(t * 4 + w.phase) * 0.14;
                if (w.head) w.head.rotation.x = 0.22;
              } else if (fk === 'brown_bear') {
                // Dramatic parry + heavy overhead counter-strike + war-cry roar!
                const isRoar = beat > 0.72;
                if (w.rArm) w.rArm.rotation.x = isRoar ? -1.45 : beat < 0.38 ? -1.35 * (beat / 0.38) : -1.35 + 2.1 * ((beat - 0.38) / 0.34);
                if (w.lArm) w.lArm.rotation.x = isRoar ? -0.55 : -0.45 + Math.sin(beat * Math.PI) * 0.3;
                if (w.head) w.head.rotation.x = isRoar ? -0.38 : 0;
              } else {
                // Varied Viking / Draugr / Valkyrie duel: overhead chop -> shield bash -> roar!
                const chop = Math.sin(beat * Math.PI * 2);
                if (w.rArm) {
                  w.rArm.rotation.x = chop < 0 ? chop * 1.45 : chop * 0.95;
                  w.rArm.rotation.z = Math.cos(beat * Math.PI * 2) * 0.35;
                }
                if (w.lArm) w.lArm.rotation.x = -0.28 + Math.max(0, -chop) * 0.42;
                if (w.head) w.head.rotation.x = beat > 0.76 ? -0.34 : 0.08 * chop;
              }
            }
          } else {
            // Articulated CREATURE combat choreography (Bear rear+roar, Wolf snap+lunge, Draugr cleave, Valkyrie wing-dive!)
            const rArm = a.obj.getObjectByName('right_arm_weapon');
            const lArm = a.obj.getObjectByName('left_arm_shield');
            const jaw = a.obj.getObjectByName('head_jaw') ?? a.obj.getObjectByName('head_group');
            const wL = a.obj.getObjectByName('wing_l');
            const wR = a.obj.getObjectByName('wing_r');
            const beat = (t * 0.78 + a.phase) % 1;
            if (fk === 'brown_bear') {
              // Dramatic bear rear-up & roaring slam!
              const rear = beat < 0.45 ? Math.sin((beat / 0.45) * Math.PI * 0.5) : 1 - Math.pow((beat - 0.45) / 0.55, 2);
              a.obj.rotation.x = -rear * 0.52;
              a.obj.position.set(a.worldPos.x, a.baseY + rear * 0.08, a.worldPos.z);
              if (jaw) jaw.rotation.x = -rear * 0.42;
            } else if (fk === 'wolf') {
              // Stalking wolf lunge + jaw snap!
              const lunge = Math.sin(beat * Math.PI * 2);
              a.obj.position.set(
                a.worldPos.x + a.clashDir.x * Math.max(0, lunge) * 0.2,
                a.baseY,
                a.worldPos.z + a.clashDir.z * Math.max(0, lunge) * 0.2,
              );
              a.obj.rotation.x = lunge * 0.14;
              if (jaw) jaw.rotation.x = -Math.abs(Math.sin(t * 7.5)) * 0.32;
            } else if (fk === 'fallen_valkyrie') {
              // Sweeping wing-beats + diving spear thrust!
              const flap = Math.sin(t * 6.5) * 0.45;
              if (wL) wL.rotation.z = flap;
              if (wR) wR.rotation.z = -flap;
              if (rArm) rArm.rotation.x = -0.9 + Math.sin(beat * Math.PI * 2) * 0.8;
              a.obj.position.set(a.worldPos.x, a.baseY + 0.16 + Math.sin(t * 3.2) * 0.09, a.worldPos.z);
            } else {
              // Draugr heavy greatsword cleave + shield parry!
              const swing = Math.sin(beat * Math.PI * 2);
              if (rArm) rArm.rotation.x = swing * 1.25;
              if (lArm) lArm.rotation.x = -0.3 + Math.max(0, -swing) * 0.35;
              if (jaw) jaw.rotation.x = beat > 0.7 ? -0.28 : 0;
            }
          }
        } else if (a.mode === 'delayReveal') {
          // Keep newly-placed tile's resources & creatures hidden until the tile has completely landed!
          const startAt = a.startedAt ?? 0;
          const dur = a.duration ?? 0.45;
          if (t < startAt) {
            a.obj.visible = false;
          } else {
            a.obj.visible = true;
            const u = Math.min(1, (t - startAt) / dur);
            const ease = 1 - Math.pow(1 - u, 3);
            const ts = a.targetScale ?? 1;
            a.obj.scale.setScalar(Math.max(0.01, ts * (0.25 + 0.75 * ease)));
          }
        } else if (a.mode === 'popIn') {
          const dur = a.duration ?? 1.2;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          const c1 = 1.9;
          const c3 = c1 + 1;
          const e = 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
          const sc = Math.max(0.01, (a.targetScale ?? 1) * e);
          a.obj.scale.setScalar(sc);
        } else if (a.mode === 'creatureArc' && a.from && a.to) {
          // 2.4s smooth grounded creature prowl (no fake dust puffs!)
          const dur = a.duration ?? 2.4;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          a.obj.position.lerpVectors(a.from, a.to, e);
          a.obj.position.y = a.baseY + Math.abs(Math.sin(elapsed * 7.5)) * 0.08 * (u < 1 ? 1 : 0);
          a.obj.rotation.y = Math.atan2(a.to.x - a.from.x, a.to.z - a.from.z);
          if (u >= 1) {
            a.obj.position.copy(a.to);
            a.obj.rotation.x = 0;
          }
        } else if (a.mode === 'trailFade') {
          const dur = a.duration ?? 2.4;
          const elapsed = Math.max(0, t - (a.startedAt ?? 0));
          const u = Math.min(1, elapsed / dur);
          const mat = (a.obj as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (mat) mat.opacity = u >= 1 ? 0 : (1 - u) * 0.52;
        }
      }
      controls.update();
      camera.updateMatrixWorld();

      // Re-render shadow map ONLY when the scene actually changed (rebuilds, active animations, mood shift)
      const hasMotion = animatedRefs.current.some(
        (a) =>
          a.mode === 'tileDrop' ||
          a.mode === 'buildCraft' ||
          a.mode === 'unitMarch' ||
          a.mode === 'unitRecruit' ||
          a.mode === 'combatClash' ||
          a.mode === 'creatureArc' ||
          a.mode === 'popIn' ||
          a.mode === 'delayReveal',
      );
      if (shadowDirtyRef.current || nowMs < shadowRefreshUntilRef.current || (hasMotion && frameIdx % 4 === 0)) {
        if (shadowDirtyRef.current || frameIdx % 8 === 0) {
          renderer.shadowMap.needsUpdate = true;
          shadowDirtyRef.current = false;
        }
      }

      // Smooth analytical sky/horizon Fresnel water — zero camera-drag reflection hitches!
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      if (moveRaf) cancelAnimationFrame(moveRaf);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      livingEnv?.dispose();
      volumetric?.dispose();
      nordicWater?.dispose();
      sky?.mesh.geometry.dispose();
      sky?.mesh.material.dispose();
      flatWater?.geometry.dispose();
      flatWater?.material.dispose();
      envRT?.dispose();
      pmrem?.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Keep mood synced dynamically with game phase (Fjord -> Harvest Sunset -> Winter Aurora -> Creature Dusk)
  useEffect(() => {
    targetMoodRef.current = getMoodForPhase(state.phase, state.year, Boolean(state.activeBattle), 'fjord');
    shadowDirtyRef.current = true;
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
    shadowDirtyRef.current = true;
    shadowRefreshUntilRef.current = performance.now() + 1800;
    const disposables: Array<{ dispose: () => void }> = [];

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
    const caveWorldPositions: Array<{ x: number; z: number }> = [];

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

      // 2.2s crisp VERTICAL tile placement — track newly placed regions so resources & creatures WAIT until landed!
      const tKey = `${idx}:${pt.tileId}:${pt.x}:${pt.y}`;
      const isNewTile = !lowGraphics && !isInitialTiles && !prevTileKeys.has(tKey);
      if (isNewTile) {
        tileGroup.position.y = 3.4;
        animatedRefs.current.push({
          obj: tileGroup,
          mode: 'tileDrop',
          baseY: 0,
          phase: idx,
          startedAt: nowClock,
          duration: 2.2,
          lastBurstAt: 0,
          worldPos: new THREE.Vector3(tileWorldCenterX, WATER_Y, tileWorldCenterZ),
        });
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
        disposables.push(cellTopTex, cellBumpTex, cellTopMat);

        // Sculpted rocky sea-cliff plunging BELOW waterline; slight overlap on interior edges eliminates ALL tile seams!
        const cliffHeight = TILE_HEIGHT + 0.28;
        const cliffGeo = buildSculptedCliffGeometry(
          CELL_SIZE + 0.014,
          cliffHeight,
          idx * 41 + cell.x * 7 + cell.y * 13,
          exposed,
        );
        disposables.push(cliffGeo);
        const cliff = new THREE.Mesh(cliffGeo, cliffMat);
        cliff.position.set(localX, WATER_Y + TILE_HEIGHT - cliffHeight / 2 - 0.06, localZ);
        cliff.castShadow = true;
        cliff.receiveShadow = true;
        tileGroup.add(cliff);

        // Overhanging beveled mossy grass cap with exact per-cell UV slice!
        const capGeo = new THREE.BoxGeometry(CELL_SIZE + 0.008, 0.088, CELL_SIZE + 0.008);
        disposables.push(capGeo);
        const cap = new THREE.Mesh(
          capGeo,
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
        disposables.push({
          dispose: () => {
            trim.traverse((ch) => {
              const m = ch as THREE.Mesh;
              if (m.isMesh && m.geometry && !m.geometry.userData?.shared) {
                m.geometry.dispose();
              }
            });
          },
        });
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
        const lx = (dec.x / 100 - b.width / 2) * CELL_SIZE;
        const lz = (dec.y / 100 - b.height / 2) * CELL_SIZE;
        obj.position.set(lx, topY, lz);
        if (dec.kind === 'cave' || dec.kind === 'ruin') {
          const rad = (pt.rotation * Math.PI) / 180;
          caveWorldPositions.push({
            x: tileWorldCenterX + lx * Math.cos(rad) - lz * Math.sin(rad),
            z: tileWorldCenterZ + lx * Math.sin(rad) + lz * Math.cos(rad),
          });
        }
        obj.traverse((child) => {
          if (child.userData?.flicker) {
            animatedRefs.current.push({ obj: child, mode: 'flicker', baseY: child.position.y, phase: idx });
          }
        });
        if (dec.kind === 'campfire') {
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
              if (isNewTile) {
                // Delay deployment until the newly placed tile has completely landed (~2.2s)!
                resObj.visible = false;
                animatedRefs.current.push({
                  obj: resObj,
                  mode: 'delayReveal',
                  baseY: resObj.position.y,
                  phase: 0,
                  startedAt: nowClock + 2.25,
                  duration: 0.45,
                  targetScale: sc,
                });

              }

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
              }
              // NO magical aura disk around Stone/Rune resource nodes per user request!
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
        const gSlabGeo = new THREE.BoxGeometry(CELL_SIZE - 0.06, 0.22, CELL_SIZE - 0.06);
        const gSlab = new THREE.Mesh(
          gSlabGeo,
          [cliffMat, cliffMat, gCellMat, cliffMat, cliffMat, cliffMat],
        );
        gSlab.position.set(localX, WATER_Y + 0.18, localZ);
        gSlab.userData = {
          placement: gp,
        };
        gGroup.add(gSlab);
        pickablesRef.current.push(gSlab);

        // Crisp glowing perimeter frame instead of covering the tile art!
        const wireBoxGeo = new THREE.BoxGeometry(CELL_SIZE - 0.02, 0.26, CELL_SIZE - 0.02);
        const edges = new THREE.EdgesGeometry(wireBoxGeo);
        const wireMat = new THREE.LineBasicMaterial({ color: 0xfde047 });
        const wire = new THREE.LineSegments(edges, wireMat);
        disposables.push(gCellTex, gCellMat, gSlabGeo, wireBoxGeo, edges, wireMat);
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
      if (state.scorchedTerritoryId === t.id) {
        const marker = new THREE.Group();
        marker.position.set(c.x, topY, c.z);
        const basalt = new THREE.MeshStandardMaterial({ color: 0x332b2a, roughness: 0.92 });
        const bronze = new THREE.MeshStandardMaterial({ color: 0xa56b36, roughness: 0.57, metalness: 0.4 });
        const scales = new THREE.MeshStandardMaterial({ color: 0x546b37, roughness: 0.72 });
        const eyes = new THREE.MeshBasicMaterial({ color: 0xffbe43 });
        disposables.push(basalt, bronze, scales, eyes);
        const addPart = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
          const part = new THREE.Mesh(geometry, material);
          disposables.push(geometry);
          part.position.set(x, y, z);
          part.castShadow = !lowGraphics;
          marker.add(part);
          return part;
        };

        addPart(new THREE.CylinderGeometry(0.24, 0.27, 0.065, 8), basalt, 0, 0.035, 0);
        addPart(new THREE.CylinderGeometry(0.21, 0.235, 0.02, 8), bronze, 0, 0.075, 0);
        const coilPoints = [];
        for (let index = 0; index <= 24; index++) {
          const progress = index / 24;
          const angle = -Math.PI * 2.6 * progress;
          const radius = 0.165 - progress * 0.12;
          coilPoints.push(new THREE.Vector3(Math.cos(angle) * radius, 0.11 + progress ** 5 * 0.20, Math.sin(angle) * radius));
        }
        coilPoints.push(new THREE.Vector3(0.015, 0.34, 0.075), new THREE.Vector3(0.015, 0.34, 0.133));
        const serpent = new THREE.CatmullRomCurve3(coilPoints);
        addPart(new THREE.TubeGeometry(serpent, 40, 0.034, 7), scales, 0, 0, 0);
        const head = addPart(new THREE.SphereGeometry(1, 10, 7), scales, 0.015, 0.34, 0.135);
        head.scale.set(0.057, 0.036, 0.081);
        for (const side of [-1, 1]) {
          addPart(new THREE.SphereGeometry(0.012, 7, 5), eyes, 0.015 + side * 0.044, 0.353, 0.162);
        }
        marker.userData = {
          territoryId: t.id,
          hoverInfo: {
            title: 'Scorched Earth',
            tag: 'Clan of the Snake',
            lines: [t.name, '+1 combat strength for Snake here'],
          },
        };
        group.add(marker);
        pickablesRef.current.push(marker);
      }
      const isDest = !isBuildMode && destTerritoryIds.has(t.id);
      const isSource = !isBuildMode && sourceTerritoryIds.has(t.id);
      if (isDest || isSource) {
        const yOff = t.creatureId ? 0.34 : 0;
        const beacon = build3DPointerBeacon(isDest ? 0x38bdf8 : 0xfacc15, c.x, topY + yOff, c.z);
        group.add(beacon.group);
        animatedRefs.current.push({ obj: beacon.arrow, mode: 'bob', baseY: 0.92, phase: c.x + c.z });
      } else if (!lowGraphics && selectedTerritoryId === t.id) {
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
      } else if (!lowGraphics && t.isClosed && recentClosedIds.has(t.id)) {
        // Temporary celebratory badge only: never clutters the board permanently!
        const badge = makePillSprite(`Closed +${t.closedFame}★`, '#1a150e', '#fde047', '#e5b84b');
        badge.position.set(c.x, topY + 1.08, c.z);
        group.add(badge);
        animatedRefs.current.push({ obj: badge, mode: 'bob', baseY: topY + 1.08, phase: c.x });
      }
    }

    // Active combat clash sparks & lunging warrior squads drive the battle visual directly (no cartoon ring/cloud!).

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

        // Subtle emissive clamping & contact shadow on all buildings; keep Altar of Kings/Menhir geometry untouched!
        if (b.defId !== 'menhir' && b.defId !== 'altar_of_kings') {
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

        // Real-life 3.2s bottom-up construction: timber scaffolding rises first, then walls/roof assemble upward!
        const bKey = `${b.regionKey}:${b.defId}`;
        if (!lowGraphics && !isInitialBuildings && !prevBuildingKeys.has(bKey)) {
          const builtBox = new THREE.Box3().setFromObject(clone);
          const minWorldY = builtBox.min.y;
          const maxWorldY = builtBox.max.y;
          const spanXZ = Math.max(builtBox.max.x - builtBox.min.x, builtBox.max.z - builtBox.min.z, 0.34);
          const h = Math.max(0.28, maxWorldY - minWorldY);

          const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), minWorldY);
          clone.traverse((ch) => {
            const m = ch as THREE.Mesh;
            if (!m.isMesh || !m.material) return;
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            const clipped = mats.map((mm) => {
              const cm = mm.clone();
              cm.clippingPlanes = [clipPlane];
              cm.clipShadows = true;
              return cm;
            });
            m.material = Array.isArray(m.material) ? clipped : clipped[0]!;
          });

          // Wooden carpenter scaffolding frame around the pad
          const scaffold = new THREE.Group();
          scaffold.position.set(pos.x, topY, pos.z);
          const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b6239, roughness: 0.9, flatShading: true });
          const halfS = spanXZ * 0.56;
          const corners: Array<[number, number]> = [[-halfS, -halfS], [halfS, -halfS], [halfS, halfS], [-halfS, halfS]];
          for (const [cx, cz] of corners) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.032, h + 0.08, 0.032), woodMat);
            post.position.set(cx, (h + 0.08) / 2, cz);
            post.castShadow = true;
            scaffold.add(post);
          }
          // Horizontal timber rails at 2 levels + diagonal braces
          for (const lvl of [0.35, 0.72]) {
            for (let i = 0; i < 4; i++) {
              const [x1, z1] = corners[i]!;
              const [x2, z2] = corners[(i + 1) % 4]!;
              const beam = new THREE.Mesh(new THREE.BoxGeometry(spanXZ * 1.16, 0.022, 0.022), woodMat);
              beam.position.set((x1 + x2) / 2, h * lvl, (z1 + z2) / 2);
              if (i % 2 === 1) beam.rotation.y = Math.PI / 2;
              scaffold.add(beam);
            }
          }
          scaffold.scale.set(1, 0.02, 1);
          group.add(scaffold);

          animatedRefs.current.push({
            obj: clone,
            mode: 'buildCraft',
            baseY: clone.position.y,
            phase: 0,
            startedAt: clockRef.current?.elapsedTime ?? 0,
            duration: 3.2,
            targetScale: sc,
            clipPlane,
            scaffold,
            minWorldY,
            maxWorldY,
            lastBurstAt: 0,
            worldPos: new THREE.Vector3(pos.x, topY, pos.z),
          });
        }

        // Cozy rising chimney smoke from hearth & workshop buildings!
        if (b.defId === 'longhouse' || b.defId === 'forge' || b.defId === 'woodcutters_hut' || b.defId === 'fortress') {
          smokeSources.push(new THREE.Vector3(pos.x, topY + (b.size === 'large' ? 0.62 : 0.46), pos.z));
        }

        // Subtle crisp clan border frame only on non-stone civic/military slots (zero glowing magical disks!)
        if (b.defId !== 'runestone' && b.defId !== 'menhir' && b.defId !== 'altar_of_kings') {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(targetSize * 0.47, targetSize * 0.52, b.size === 'large' ? 8 : 4),
            new THREE.MeshBasicMaterial({ color: clanColor, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
          );
          ring.rotation.x = -Math.PI / 2;
          if (b.size !== 'large') ring.rotation.z = Math.PI / 4;
          ring.position.set(pos.x, topY + 0.008, pos.z);
          group.add(ring);
        }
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

      const evIdx = !lowGraphics && creatureReplay
        ? creatureReplay.events.findIndex((ev) => ev.creatureId === cr.id)
        : -1;
      const replayEv = evIdx >= 0 && creatureReplay ? creatureReplay.events[evIdx]! : null;
      const isWaitingToMove = Boolean(replayEv && creatureReplay && evIdx > creatureReplay.activeIndex);
      const isAnimatingMove = Boolean(
        replayEv && creatureReplay && evIdx === creatureReplay.activeIndex,
      ) || Boolean(!lowGraphics && !creatureReplay && activeCreatureMove && activeCreatureMove.creatureId === cr.id);
      const activeEv = replayEv ?? (activeCreatureMove?.creatureId === cr.id ? activeCreatureMove : null);

      loadGlbPrototype(`creature_${cr.kind}`).then((proto) => {
        if (cancelled) return;
        const clone = proto.clone(true);
        const box = new THREE.Box3().setFromObject(clone);
        const sz = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const sc = 0.72 / Math.max(sz.y, sz.x, sz.z * 0.85, 0.01);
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
        // Grounded soft contact shadow beneath every creature (NO magical aura disks!)
        const cShadow = createContactShadow(0.32);
        creatureGroup.add(cShadow);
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

          const startT = clockRef.current?.elapsedTime ?? 0;
          animatedRefs.current.push({
            obj: creatureGroup,
            mode: 'creatureArc',
            baseY: topY,
            phase: 0,
            from: fromVec,
            to: toVec,
            startedAt: startT,
            duration: 2.6,
            lastBurstAt: 0,
          });
        } else {
          let destX = replayEv ? worldFromSvg(replayEv.toCentroid.x, replayEv.toCentroid.y).x : cp.x;
          let destZ = replayEv ? worldFromSvg(replayEv.toCentroid.x, replayEv.toCentroid.y).z : cp.z + zOff;
          // Push creature cleanly clear of any cave landmark so it never spawns inside the cave!
          const minCaveClear = 0.68;
          for (const cv of caveWorldPositions) {
            const dx = destX - cv.x;
            const dz = destZ - cv.z;
            const dist = Math.hypot(dx, dz);
            if (dist < minCaveClear) {
              const nx = dist > 0.02 ? dx / dist : 0.78;
              const nz = dist > 0.02 ? dz / dist : 0.62;
              destX = cv.x + nx * minCaveClear;
              destZ = cv.z + nz * minCaveClear;
            }
          }
          creatureGroup.position.set(destX, topY, destZ);
          if (cr.kind === 'fallen_valkyrie') {
            animatedRefs.current.push({ obj: creatureGroup, mode: 'bob', baseY: topY + 0.08, phase: 0 });
          }
        }

        // Delay creatures sitting on a newly placed tile until the tile finishes landing (~2.2s)!
        const onNewTile = !lowGraphics && !isInitialTiles && t.memberRegions.some((mrk) => {
          const idxStr = mrk.split(':')[1];
          const pIdx = Number(idxStr);
          const ptd = Number.isFinite(pIdx) ? state.placedTiles[pIdx] : undefined;
          return ptd ? !(prevTileKeys?.has(`${pIdx}:${ptd.tileId}:${ptd.x}:${ptd.y}`) ?? true) : false;
        });
        if (onNewTile) {
          creatureGroup.visible = false;
          animatedRefs.current.push({
            obj: creatureGroup,
            mode: 'delayReveal',
            baseY: topY,
            phase: 0,
            startedAt: nowClock + 2.25,
            duration: 0.48,
            targetScale: 1,
          });
        }

        // Hook articulated creature battle animation when fighting in the active battle!
        const ab = state.activeBattle;
        if (!lowGraphics && ab && ab.creatureId === cr.id) {
          const bt = state.territories[ab.territoryId];
          const bp = bt ? worldFromSvg(bt.centroid.x, bt.centroid.y) : cp;
          const clashDir = new THREE.Vector3(bp.x - creatureGroup.position.x, 0, bp.z - creatureGroup.position.z);
          if (clashDir.lengthSq() < 0.001) clashDir.set(0, 0, 1);
          clashDir.normalize();
          animatedRefs.current.push({
            obj: creatureGroup,
            mode: 'combatClash',
            baseY: topY,
            phase: seeded(cp.x + cp.z),
            worldPos: new THREE.Vector3(creatureGroup.position.x, topY, creatureGroup.position.z),
            clashDir,
            fightKind: cr.kind,
          });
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

    // Snapshot current squad positions so we automatically trigger 2.5s walk+jump marches & 2.2s recruit hops!
    const prevUnitsMap = prevUnitWorldRef.current;
    const isInitialUnits = prevUnitsMap === null;
    const nextUnitsMap = new Map<string, { x: number; z: number; count: number }>();
    const decreasedByPlayer = new Map<string, Array<{ x: number; z: number; lost: number }>>();

    // Precompute world anchor for every current squad
    const computedUnitAnchors = new Map<string, { x: number; z: number; count: number; pid: string }>();
    for (const [rk, pMap] of regionUnitList) {
      const unitEntries = Object.entries(pMap).filter(([, n]) => n > 0);
      if (unitEntries.length === 0) continue;
      const meta = regionMetaByKey.get(rk);
      if (!meta) continue;
      const { pt, r, b } = meta;
      const rw = pt.rotation === 90 || pt.rotation === 270 ? b.height : b.width;
      const rh = pt.rotation === 90 || pt.rotation === 270 ? b.width : b.height;
      const avoids = regionTileLocalAvoid.get(rk) ?? [];
      const spots = pickRegionSpots(r, avoids, unitEntries.length, 9);
      unitEntries.forEach(([pid, count], ui) => {
        const spot = spots[ui % spots.length]!;
        const rx = (spot.x / 100 - b.width / 2) * CELL_SIZE;
        const rz = (spot.y / 100 - b.height / 2) * CELL_SIZE;
        const rad = (pt.rotation * Math.PI) / 180;
        const ax = (pt.x + rw / 2) * CELL_SIZE + rx * Math.cos(rad) - rz * Math.sin(rad);
        const az = (pt.y + rh / 2) * CELL_SIZE + rx * Math.sin(rad) + rz * Math.cos(rad);
        const uKey = `${rk}|${pid}`;
        computedUnitAnchors.set(uKey, { x: ax, z: az, count, pid });
        nextUnitsMap.set(uKey, { x: ax, z: az, count });
      });
    }
    if (prevUnitsMap) {
      for (const [uKey, prev] of prevUnitsMap.entries()) {
        const pid = uKey.split('|')[1] ?? '';
        const curCount = nextUnitsMap.get(uKey)?.count ?? 0;
        if (prev.count > curCount) {
          const list = decreasedByPlayer.get(pid) ?? [];
          list.push({ x: prev.x, z: prev.z, lost: prev.count - curCount });
          decreasedByPlayer.set(pid, list);
        }
      }
    }
    prevUnitWorldRef.current = nextUnitsMap;

    const battleTid = lowGraphics ? null : state.activeBattle?.territoryId ?? null;
    const battleCenter = battleTid && state.territories[battleTid]
      ? worldFromSvg(state.territories[battleTid]!.centroid.x, state.territories[battleTid]!.centroid.y)
      : null;

    const warriorMatCache = new Map<string, THREE.MeshStandardMaterial>();
    loadGlbPrototype('viking_warrior').then((proto) => {
      if (cancelled) return;
      for (const [rk, pMap] of regionUnitList) {
        const unitEntries = Object.entries(pMap).filter(([, n]) => n > 0);
        if (unitEntries.length === 0) continue;
        const meta = regionMetaByKey.get(rk);
        const tid = rkToTerritory.get(rk) ?? '';
        const t = state.territories[tid];
        if (!meta || !t) continue;

        const { r } = meta;
        const unitScaleBase = unitEntries.length >= 3 ? 0.68 : unitEntries.length === 2 ? 0.8 : 0.94;

        unitEntries.forEach(([pid, count]) => {
          const pl = state.players.find((p) => p.id === pid);
          const clan = pl ? CLANS[pl.clanId] : null;
          const tint = new THREE.Color(clan?.color ?? '#ea580c');
          const offsets = getSquadOffsets3D(count);
          const uKey = `${rk}|${pid}`;
          const anc = computedUnitAnchors.get(uKey);
          if (!anc) return;
          const anchorX = anc.x;
          const anchorZ = anc.z;
          const scaleFactor = unitScaleBase;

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
          const discGeo = new THREE.RingGeometry(0.18 * scaleFactor, 0.28 * scaleFactor, 20);
          const discMat = new THREE.MeshBasicMaterial({ color: tint, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
          disposables.push(discGeo, discMat);
          const disc = new THREE.Mesh(discGeo, discMat);
          disc.rotation.x = -Math.PI / 2;
          disc.position.y = 0.015;
          squadGroup.add(disc);

          // Collect individual warrior rigs (named arm/head groups!) for choreographed weapon & muster animations
          const warriorRigs: Array<{ root: THREE.Object3D; tx: number; tz: number; rArm?: THREE.Object3D | null; lArm?: THREE.Object3D | null; head?: THREE.Object3D | null; phase: number }> = [];
          offsets.forEach((off, fi) => {
            const w = proto.clone(true);
            const box = new THREE.Box3().setFromObject(w);
            const sz = box.getSize(new THREE.Vector3());
            const sc = (count >= 4 ? 0.34 : 0.42) * scaleFactor / Math.max(sz.y, 0.01);
            w.scale.setScalar(sc);
            const tx = off.dx * scaleFactor;
            const tz = off.dz * scaleFactor;
            w.position.set(tx, -box.min.y * sc, tz);
            w.rotation.y = (fi - 1) * 0.25;
            w.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const m = child as THREE.Mesh;
                const origMat = m.material as THREE.MeshStandardMaterial;
                const hex = origMat.color.getHex();
                if (origMat.name === 'clan_tint' || hex === 0x9a3412 || hex === 0x7c2d12 || hex === 0x56693d) {
                  const key = `${origMat.uuid}:${tint.getHexString()}`;
                  let cached = warriorMatCache.get(key);
                  if (!cached) {
                    cached = origMat.clone();
                    cached.color.copy(tint);
                    warriorMatCache.set(key, cached);
                  }
                  m.material = cached;
                }
                m.castShadow = true;
                m.receiveShadow = true;
              }
            });
            squadGroup.add(w);
            warriorRigs.push({
              root: w,
              tx,
              tz,
              rArm: w.getObjectByName('right_arm_weapon') ?? null,
              lArm: w.getObjectByName('left_arm_shield') ?? null,
              head: w.getObjectByName('head_group') ?? null,
              phase: fi * 0.27 + seeded(anchorX + fi * 11) * 0.3,
            });
          });

          // ALWAYS show crystal-clear bold heraldic count shield on EVERY squad (even 1!)
          const countShield = makeCountShieldSprite(count, clan?.color ?? '#facc15');
          const shieldScale = count >= 4 ? 0.4 : 0.36;
          countShield.scale.set(shieldScale, shieldScale, 1);
          countShield.position.set(0, 0.78 * scaleFactor + 0.18, 0);
          squadGroup.add(countShield);

          // Select grounded animation: Articulated Weapon Clash > Disk-Hidden March > Grounded Muster > Idle Breathe!
          const prevCount = prevUnitsMap?.get(uKey)?.count ?? 0;
          const increased = !lowGraphics && !isInitialUnits && count > prevCount;
          const fromPool = decreasedByPlayer.get(pid);
          const marchSource = increased && fromPool && fromPool.length > 0 ? fromPool.shift()! : null;

          // Detect opponent kind for battle-specific weapon choreography!
          const abBattle = state.activeBattle;
          const oppCr = abBattle?.territoryId === t.id && abBattle.creatureId
            ? state.creatures.find((cc) => cc.id === abBattle.creatureId)
            : null;
          const fightKind: 'viking' | 'wolf' | 'brown_bear' | 'draugr' | 'fallen_valkyrie' = oppCr?.kind ?? 'viking';

          if (battleTid === t.id && battleCenter) {
            const clashDir = new THREE.Vector3(battleCenter.x - anchorX, 0, battleCenter.z - anchorZ);
            if (clashDir.lengthSq() < 0.001) clashDir.set(1, 0, 0);
            clashDir.normalize();
            squadGroup.rotation.y = Math.atan2(clashDir.x, clashDir.z);
            animatedRefs.current.push({
              obj: squadGroup,
              mode: 'combatClash',
              baseY: topY,
              phase: seeded(anchorX * 3 + anchorZ * 5),
              worldPos: new THREE.Vector3(anchorX, topY, anchorZ),
              clashDir,
              fightKind,
              warriors: warriorRigs,
            });
          } else if (marchSource) {
            disc.visible = false; // Hide clan circle while moving; restore once settled!
            squadGroup.position.set(marchSource.x, topY, marchSource.z);
            animatedRefs.current.push({
              obj: squadGroup,
              mode: 'unitMarch',
              baseY: topY,
              phase: 0,
              from: new THREE.Vector3(marchSource.x, topY, marchSource.z),
              to: new THREE.Vector3(anchorX, topY, anchorZ),
              startedAt: clockRef.current?.elapsedTime ?? 0,
              duration: 2.4,
              disc,
            });
          } else if (increased) {
            disc.scale.setScalar(0.2);
            animatedRefs.current.push({
              obj: squadGroup,
              mode: 'unitRecruit',
              baseY: topY,
              phase: 0,
              startedAt: clockRef.current?.elapsedTime ?? 0,
              duration: 2.2,
              targetScale: 1,
              disc,
              warriors: warriorRigs,
            });
          } else {
            animatedRefs.current.push({
              obj: squadGroup,
              mode: 'breathe',
              baseY: topY,
              phase: seeded(anchorX * 7 + anchorZ * 11),
              targetScale: 1,
            });
          }

          group.add(squadGroup);
          pickablesRef.current.push(squadGroup);
        });
      }
    });

    // === Load & place Bear Clan's physical Armored Bear Warchief: KAIJA (`regionWarchief`) ===
    const chiefEntries: Array<{ rk: string; pid: string; count: number }> = [];
    for (const [rk, pMap] of Object.entries(state.regionWarchief ?? {})) {
      for (const [pid, n] of Object.entries(pMap)) {
        if (n > 0) chiefEntries.push({ rk, pid, count: n });
      }
    }
    if (chiefEntries.length > 0) {
      loadGlbPrototype('creature_kaija').then((proto) => {
        if (cancelled) return;
        for (const ce of chiefEntries) {
          const meta = regionMetaByKey.get(ce.rk);
          const tid = rkToTerritory.get(ce.rk) ?? '';
          const t = state.territories[tid];
          if (!meta || !t) continue;
          const pl = state.players.find((p) => p.id === ce.pid);
          const clan = pl ? CLANS[pl.clanId] : null;
          const tint = new THREE.Color(clan?.color ?? '#06b6d4');
          const baseAnchor = computedUnitAnchors.get(`${ce.rk}|${ce.pid}`);
          let kx = baseAnchor ? baseAnchor.x + 0.34 : worldFromSvg(t.centroid.x, t.centroid.y).x + 0.30;
          let kz = baseAnchor ? baseAnchor.z + 0.16 : worldFromSvg(t.centroid.x, t.centroid.y).z + 0.18;
          for (const cv of caveWorldPositions) {
            const dx = kx - cv.x;
            const dz = kz - cv.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.62) {
              kx = cv.x + (dist > 0.02 ? dx / dist : 0.78) * 0.62;
              kz = cv.z + (dist > 0.02 ? dz / dist : 0.62) * 0.62;
            }
          }

          const clone = proto.clone(true);
          const box = new THREE.Box3().setFromObject(clone);
          const sz = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const sc = 0.66 / Math.max(sz.y, sz.x, sz.z * 0.85, 0.01);
          clone.scale.setScalar(sc);
          clone.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
          clone.rotation.y = 0.35;
          clone.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const m = child as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              const mat = m.material as THREE.MeshStandardMaterial;
              if (mat && mat.name === 'clan_tint') {
                const cloned = mat.clone();
                cloned.color.copy(tint);
                m.material = cloned;
              }
            }
          });

          const kGroup = new THREE.Group();
          kGroup.position.set(kx, topY, kz);
          kGroup.add(clone);
          kGroup.add(createContactShadow(0.30));
          const kRingGeo = new THREE.RingGeometry(0.18, 0.27, 20);
          const kRingMat = new THREE.MeshBasicMaterial({ color: tint, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
          disposables.push(kRingGeo, kRingMat);
          const ring = new THREE.Mesh(kRingGeo, kRingMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.014;
          kGroup.add(ring);
          const kBadge = makeCountShieldSprite(2, clan?.color ?? '#06b6d4');
          kBadge.position.set(0, 0.80, 0);
          kGroup.add(kBadge);
          kGroup.userData = {
            territoryId: tid,
            hoverInfo: {
              title: 'Kaija (Armored Bear)',
              tag: `${clan?.name ?? 'Bear Clan'} · Warchief · 2 STR`,
              lines: [
                'Counts as 2 Combat Strength in battle (+1 more when defending).',
                'Regular warriors are always lost before Kaija.',
                `Territory: ${t.name}`,
              ],
              modelUrl: getModelSprite('creature_kaija'),
            } satisfies HoverInfo,
          };
          animatedRefs.current.push({
            obj: clone,
            mode: 'breathe',
            baseY: clone.position.y,
            phase: seeded(kx * 5 + kz),
            targetScale: sc,
          });
          group.add(kGroup);
          pickablesRef.current.push(kGroup);
        }
      });
    }

    // All particle effects removed (no smoke/dust sources).

    return () => {
      cancelled = true;
      cliffMat.dispose();
      lipMat.dispose();
      for (const d of disposables) d.dispose();
    };
  }, [state, sourceTerritoryIds, destTerritoryIds, selectedTerritoryId, highlightColor, highlightSlotRegionKeys, filteredGhosts, explorePlacements, exploreRotation, activeCreatureMove, creatureReplayKey, recentClosedIds]);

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
      {hover && null}
    </div>
  );
}

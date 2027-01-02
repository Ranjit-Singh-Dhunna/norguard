import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import type { PlacedTile, ProjectedGameState, Rotation } from '@norguard/shared';
import {
  BUILDINGS,
  CLANS,
  CREATURES,
  TILES,
  getTileBounds,
  regionKey,
  rotateCell,
  rotateLocalPoint,
} from '@norguard/engine';
import { getModelSprite, useModelSprites } from './modelSprites';

export interface HoverInfo {
  title: string;
  tag: string;
  lines: string[];
  modelUrl?: string;
}

export interface BoardViewProps {
  state: ProjectedGameState;
  sourceTerritoryIds: Set<string>;
  destTerritoryIds: Set<string>;
  selectedTerritoryId: string | null;
  explorePlacements: PlacedTile[] | null;
  exploreRotation: Rotation;
  onSelectTerritory: (territoryId: string) => void;
  onSelectPlacement: (placement: PlacedTile) => void;
}

/** Organic wavy cardboard-edge path for a tile of width W x H (in 100px cells). */
function organicOuterPath(w: number, h: number): string {
  const W = w * 100;
  const H = h * 100;
  const seg = (x1: number, y1: number, x2: number, y2: number, nx: number, ny: number) => {
    const steps = 4;
    let d = '';
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = (i - 0.5) / steps;
      const bump = (i % 2 === 0 ? 1 : -1) * 1.5;
      const cx = x1 + (x2 - x1) * mt + nx * bump;
      const cy = y1 + (y2 - y1) * mt + ny * bump;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`;
    }
    return d;
  };
  return (
    `M 0 0` +
    seg(0, 0, W, 0, 0, -1) +
    seg(W, 0, W, H, 1, 0) +
    seg(W, H, 0, H, 0, 1) +
    seg(0, H, 0, 0, -1, 0) +
    ` Z`
  );
}

const TERRAIN_GRAD_ID: Record<string, string> = {
  meadow: 'url(#grad-meadow)',
  forest: 'url(#grad-forest)',
  rocks: 'url(#grad-rocks)',
  coast: 'url(#grad-coast)',
  snow: 'url(#grad-snow)',
};

function renderSlot(
  slot: 'none' | 'small' | 'small-stone' | 'large',
  x: number,
  y: number,
  onHover: (info: HoverInfo, e: PointerEvent) => void,
  onLeave: () => void,
) {
  if (slot === 'none') return null;
  const info: HoverInfo =
    slot === 'large'
      ? {
          title: 'Large Building Slot',
          tag: 'Cost: 3 Wood',
          lines: [
            'Build Fortress, Altar of Kings, Forge, or Menhir.',
            'In a 7-year match, control 3 closed territories with a Large Building in each at year-end to win.',
          ],
          modelUrl: getModelSprite('altar_of_kings'),
        }
      : slot === 'small-stone'
        ? {
            title: 'Carved Stone Slot',
            tag: 'Cost: 1 Wood · Special',
            lines: [
              'Allows Runestone (+1 Lore Harvest) or any Small Building.',
            ],
            modelUrl: getModelSprite('runestone'),
          }
        : {
            title: 'Small Building Slot',
            tag: 'Cost: 1 Wood',
            lines: [
              "Build Food Silo, Woodcutter's Hut, Training Camp, or Defense Tower.",
            ],
            modelUrl: getModelSprite('defense_tower'),
          };

  if (slot === 'large') {
    const s = 14;
    const o = 5.8;
    const pts = `${x - o},${y - s} ${x + o},${y - s} ${x + s},${y - o} ${x + s},${y + o} ${x + o},${y + s} ${x - o},${y + s} ${x - s},${y + o} ${x - s},${y - o}`;
    return (
      <g
        key={`slot-l-${x}-${y}`}
        onPointerMove={(e) => onHover(info, e)}
        onPointerLeave={onLeave}
      >
        <polygon points={pts} fill="rgba(244,248,218,0.72)" stroke="#23281d" strokeWidth="1.4" />
        <polygon
          points={pts}
          transform={`translate(${x},${y}) scale(0.83) translate(${-x},${-y})`}
          fill="none"
          stroke="#404b34"
          strokeWidth="0.7"
          strokeDasharray="2 1.2"
        />
      </g>
    );
  }
  const s = 10.5;
  return (
    <g
      key={`slot-s-${x}-${y}`}
      onPointerMove={(e) => onHover(info, e)}
      onPointerLeave={onLeave}
    >
      <rect
        x={x - s}
        y={y - s}
        width={s * 2}
        height={s * 2}
        fill="rgba(244,248,218,0.72)"
        stroke="#23281d"
        strokeWidth="1.4"
      />
      <rect
        x={x - s + 2}
        y={y - s + 2}
        width={(s - 2) * 2}
        height={(s - 2) * 2}
        fill="none"
        stroke="#404b34"
        strokeWidth="0.65"
        strokeDasharray="2 1.2"
      />
      {slot === 'small-stone' && (
        <polygon
          points={`${x},${y - 4.5} ${x + 3.5},${y + 3} ${x - 3.5},${y + 3}`}
          fill="#475569"
          stroke="#1e293b"
          strokeWidth="0.8"
        />
      )}
    </g>
  );
}

function renderDecoration(
  dec: { kind: string; x: number; y: number; scale?: number },
  key: string,
) {
  const s = dec.scale ?? 1;
  const tr = `translate(${dec.x}, ${dec.y}) scale(${s})`;
  switch (dec.kind) {
    case 'trees':
      return (
        <g key={key} transform={tr}>
          <ellipse cx="1" cy="5.5" rx="9" ry="3.6" fill="rgba(24,38,14,0.34)" />
          <polygon points="-5,4 -1,-6 3,4" fill="#234d18" />
          <polygon points="1,5 5,-4 9,5" fill="#2f6120" />
          <polygon points="-2,2 2,-9 6,2" fill="#3f7c28" />
          <polygon points="0,-1 2,-9 4,-1" fill="#63a13b" opacity="0.7" />
        </g>
      );
    case 'rocks':
      return (
        <g key={key} transform={tr}>
          <ellipse cx="1" cy="5.5" rx="9.5" ry="3" fill="rgba(24,28,18,0.35)" />
          <polygon points="-8,4 -3,-6 5,-4 9,5 -4,6" fill="#525f4d" stroke="#283024" strokeWidth="0.9" />
          <polygon points="-5,-1 0,-5 4,-1 0,2.5" fill="#7c8a72" />
          <polygon points="2,-3 7,1 5,4 1,2" fill="#626f5a" />
        </g>
      );
    case 'cave':
      return (
        <g key={key} transform={tr}>
          <ellipse cx="0" cy="6" rx="15" ry="5.5" fill="#4f432f" opacity="0.65" />
          <path d="M -13 6 Q -12 -10 0 -11 Q 12 -10 13 6 Z" fill="#4b5a3a" stroke="#222a19" strokeWidth="1.1" />
          <path d="M -8 6 Q -7 -5 0 -6 Q 7 -5 8 6 Z" fill="#354028" />
          <path d="M -5 6 Q -4 -3 0 -3.5 Q 4 -3 5 6 Z" fill="#18120e" />
          <ellipse cx="0" cy="3.2" rx="3" ry="1.4" fill="#ea580c" opacity="0.9" />
          <circle cx="-1.5" cy="-0.6" r="0.8" fill="#fef08a" />
          <circle cx="1.5" cy="-0.6" r="0.8" fill="#fef08a" />
        </g>
      );
    case 'paw':
      return (
        <g key={key} transform={tr} fill="#141812" opacity="0.92">
          <ellipse cx="0" cy="2" rx="4.2" ry="3.2" />
          <circle cx="-4.2" cy="-2.8" r="1.5" />
          <circle cx="-1.3" cy="-4.6" r="1.6" />
          <circle cx="1.8" cy="-4.4" r="1.5" />
          <circle cx="4.3" cy="-2.4" r="1.4" />
        </g>
      );
    case 'ruin':
      return (
        <g key={key} transform={tr}>
          <ellipse cx="0" cy="6" rx="11" ry="3" fill="rgba(15,23,42,0.35)" />
          <rect x="-8" y="-6" width="4.5" height="12" fill="#64748b" stroke="#334155" strokeWidth="0.6" />
          <rect x="3.5" y="-8" width="4.5" height="14" fill="#475569" stroke="#1e293b" strokeWidth="0.6" />
          <rect x="-10" y="-8.5" width="20" height="3.2" fill="#94a3b8" stroke="#334155" strokeWidth="0.5" />
        </g>
      );
    case 'pond':
      return (
        <g key={key} transform={tr}>
          <ellipse cx="0" cy="0" rx="11.5" ry="7.2" fill="#2563eb" opacity="0.72" stroke="#1e3a8a" strokeWidth="1.2" />
          <ellipse cx="-2" cy="-1.5" rx="6" ry="3" fill="#60a5fa" opacity="0.6" />
          <ellipse cx="3" cy="2.2" rx="3" ry="1.1" fill="#dbeafe" opacity="0.55" />
        </g>
      );
    case 'campfire':
      return (
        <g key={key} transform={tr}>
          <circle cx="0" cy="0" r="8.5" fill="#5e4b2e" opacity="0.6" />
          <polygon points="0,-7 -4.5,3.5 4.5,3.5" fill="#ea580c" />
          <polygon points="0,-4 -2.2,2.5 2.2,2.5" fill="#fde047" />
        </g>
      );
    case 'berries':
      return (
        <g key={key} transform={tr}>
          <circle cx="-3" cy="2.5" r="4.5" fill="#3a6320" />
          <circle cx="3" cy="1.5" r="5" fill="#4c7d2a" />
          <circle cx="-2" cy="1" r="1.2" fill="#ef4444" />
          <circle cx="2.2" cy="-1" r="1.2" fill="#ef4444" />
          <circle cx="4.2" cy="2.2" r="1.1" fill="#ef4444" />
        </g>
      );
    default:
      return null;
  }
}

/** Deterministic squad formation offsets around a region interior. */
function getSquadOffsets(count: number): Array<{ dx: number; dy: number }> {
  const show = Math.min(count, 6);
  if (show === 1) return [{ dx: 0, dy: 0 }];
  if (show === 2) return [{ dx: -10, dy: 0 }, { dx: 10, dy: 0 }];
  if (show === 3) return [{ dx: -11, dy: 4 }, { dx: 0, dy: -6 }, { dx: 11, dy: 4 }];
  if (show === 4) return [{ dx: -12, dy: -5 }, { dx: 12, dy: -5 }, { dx: -12, dy: 8 }, { dx: 12, dy: 8 }];
  if (show === 5) return [{ dx: -14, dy: -5 }, { dx: 0, dy: -8 }, { dx: 14, dy: -5 }, { dx: -9, dy: 8 }, { dx: 9, dy: 8 }];
  return [
    { dx: -15, dy: -6 }, { dx: 0, dy: -9 }, { dx: 15, dy: -6 },
    { dx: -15, dy: 7 }, { dx: 0, dy: 5 }, { dx: 15, dy: 7 },
  ];
}

function computeRegionWorldPositions(placedTiles: PlacedTile[]) {
  const map = new Map<
    string,
    { x: number; y: number; slot: 'none' | 'small' | 'small-stone' | 'large'; den: boolean }
  >();
  placedTiles.forEach((pt, idx) => {
    const def = TILES[pt.tileId];
    if (!def) return;
    for (const r of def.regions) {
      const rc = rotateCell(r.anchorCell, def, pt.rotation);
      const rp = rotateLocalPoint(r.anchorPos, pt.rotation);
      map.set(regionKey(pt.tileId, idx, r.id), {
        x: (pt.x + rc.x) * 100 + rp.x,
        y: (pt.y + rc.y) * 100 + rp.y,
        slot: r.slot,
        den: r.den,
      });
    }
  });
  return map;
}

export function TileMiniPreview({ tileId, rotation }: { tileId: string; rotation: Rotation }) {
  const def = TILES[tileId];
  if (!def) return null;
  const b = getTileBounds(def);
  const rotCenter = { x: (b.width * 100) / 2, y: (b.height * 100) / 2 };
  const rw = rotation === 90 || rotation === 270 ? b.height : b.width;
  const rh = rotation === 90 || rotation === 270 ? b.width : b.height;
  const tx = (rw * 100) / 2 - rotCenter.x;
  const ty = (rh * 100) / 2 - rotCenter.y;
  const clipId = `mini-preview-clip-${tileId}-${rotation}`;

  // Polygon-aware clearance picker so resource icons NEVER overlap walls, slots, or dens in 2D preview!
  const pickMiniSpots = (
    region: typeof def.regions[number],
    count: number,
  ): Array<{ x: number; y: number }> => {
    const pathStr =
      region.svgPath ??
      `M ${region.anchorCell.x * 100} ${region.anchorCell.y * 100} h 100 v 100 h -100 Z`;
    const slotX = region.anchorCell.x * 100 + region.anchorPos.x;
    const slotY = region.anchorCell.y * 100 + region.anchorPos.y;
    const avoids: Array<{ x: number; y: number; r: number }> = [];
    if (region.slot !== 'none') {
      avoids.push({ x: slotX, y: slotY, r: region.slot === 'large' ? 20 : 16 });
    }
    if (region.den) {
      avoids.push({ x: slotX, y: slotY, r: 16 });
    }
    for (const dec of def.decorations ?? []) {
      if (dec.kind === 'cave' || dec.kind === 'paw' || dec.kind === 'ruin' || dec.kind === 'campfire') {
        avoids.push({ x: dec.x, y: dec.y, r: 14 });
      }
    }

    const ns = 'http://www.w3.org/2000/svg';
    const pathEl = document.createElementNS(ns, 'path');
    pathEl.setAttribute('d', pathStr);
    const total = pathEl.getTotalLength();
    const poly: Array<{ x: number; y: number }> = [];
    if (Number.isFinite(total) && total > 1) {
      const steps = Math.max(40, Math.ceil(total / 4));
      for (let i = 0; i < steps; i++) {
        const pt = pathEl.getPointAtLength((i / steps) * total);
        poly.push({ x: pt.x, y: pt.y });
      }
    }
    if (poly.length < 3) {
      return Array.from({ length: count }, (_, i) => ({
        x: Math.max(14, Math.min(86, slotX + (i - (count - 1) / 2) * 20)),
        y: Math.max(14, Math.min(86, slotY + (region.slot !== 'none' ? 22 : 0))),
      }));
    }

    const inPoly = (px: number, py: number) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i]!.x;
        const yi = poly[i]!.y;
        const xj = poly[j]!.x;
        const yj = poly[j]!.y;
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi) {
          inside = !inside;
        }
      }
      return inside;
    };
    const wallDist = (px: number, py: number) => {
      let best = Infinity;
      for (const p of poly) {
        const d = Math.hypot(px - p.x, py - p.y);
        if (d < best) best = d;
      }
      return best;
    };

    const minX = Math.min(...poly.map((p) => p.x));
    const maxX = Math.max(...poly.map((p) => p.x));
    const minY = Math.min(...poly.map((p) => p.y));
    const maxY = Math.max(...poly.map((p) => p.y));

    const cands: Array<{ x: number; y: number; wd: number }> = [];
    for (let y = minY + 10; y <= maxY - 10; y += 4) {
      for (let x = minX + 10; x <= maxX - 10; x += 4) {
        if (!inPoly(x, y)) continue;
        cands.push({ x, y, wd: wallDist(x, y) });
      }
    }

    const chosen: Array<{ x: number; y: number }> = [];
    for (let k = 0; k < count; k++) {
      let best: { x: number; y: number } | null = null;
      let bestScore = -Infinity;
      for (const c of cands) {
        const avoidGap = avoids.reduce((m, a) => Math.min(m, Math.hypot(c.x - a.x, c.y - a.y) - a.r), 26);
        const pickGap = chosen.reduce((m, a) => Math.min(m, Math.hypot(c.x - a.x, c.y - a.y) - 18), 26);
        // Heavily penalize overlapping the building pad or crossing an internal wall!
        const score =
          Math.min(c.wd, 18) * 1.45 +
          (avoidGap < 0 ? avoidGap * 5 : Math.min(avoidGap, 16) * 1.2) +
          (pickGap < 0 ? pickGap * 4 : Math.min(pickGap, 16));
        if (score > bestScore) {
          bestScore = score;
          best = { x: c.x, y: c.y };
        }
      }
      if (best) chosen.push(best);
    }
    return chosen.length > 0 ? chosen : [{ x: slotX, y: slotY }];
  };

  return (
    <svg
      viewBox={`-10 -10 ${rw * 100 + 20} ${rh * 100 + 20}`}
      style={{ width: '100%', height: 112, background: 'transparent', borderRadius: 8 }}
    >
      <g transform={`translate(${tx}, ${ty}) rotate(${rotation}, ${rotCenter.x}, ${rotCenter.y})`}>
        <clipPath id={clipId}>
          {def.cells.map((c) => (
            <rect key={`${c.x},${c.y}`} x={c.x * 100} y={c.y * 100} width={100} height={100} rx={4} />
          ))}
        </clipPath>
        <g clipPath={`url(#${clipId})`}>
          {def.regions.map((r) => (
            <g key={r.id}>
              <path
                d={r.svgPath ?? `M ${r.anchorCell.x * 100} ${r.anchorCell.y * 100} h 100 v 100 h -100 Z`}
                fill={
                  r.terrain === 'forest' ? '#85a540' : r.terrain === 'rocks' ? '#9aa06c' : r.terrain === 'snow' ? '#cbd6d4' : '#a9c053'
                }
              />
              {renderSlot(
                r.slot,
                r.anchorCell.x * 100 + r.anchorPos.x,
                r.anchorCell.y * 100 + r.anchorPos.y,
                () => {},
                () => {},
              )}
              {(() => {
                const badges: Array<{ kind: 'food' | 'wood' | 'stone'; count: number }> = [];
                if (r.resources.food) badges.push({ kind: 'food', count: r.resources.food });
                if (r.resources.wood) badges.push({ kind: 'wood', count: r.resources.wood });
                if (r.resources.lore) badges.push({ kind: 'stone', count: r.resources.lore });
                if (badges.length === 0) return null;
                const spots = pickMiniSpots(r, badges.length);
                return (
                  <g>
                    {badges.map((bd, bi) => {
                      const pt = spots[bi % spots.length]!;
                      const bg = bd.kind === 'food' ? '#5c2d12' : bd.kind === 'wood' ? '#193d1e' : '#1b3145';
                      const stroke = bd.kind === 'food' ? '#e69b5a' : bd.kind === 'wood' ? '#6cc466' : '#7dd3fc';
                      return (
                        <g key={bd.kind} transform={`translate(${pt.x}, ${pt.y}) rotate(${-rotation})`}>
                          <rect x="-10" y="-8.5" width="20" height="17" rx="4" fill={bg} stroke={stroke} strokeWidth="1.2" />
                          {bd.kind === 'food' && (
                            <g transform="translate(-7.5, -6) scale(0.5)">
                              <path d="M5 7C3.2 5.4 3 3.2 4.5 2C5.2 4.2 6.8 5.2 8.2 5.6L9.4 7H14.6L15.8 5.6C17.2 5.2 18.8 4.2 19.5 2C21 3.2 20.8 5.4 19 7L17.4 10.5L16.2 17.8C15.9 19.6 14.3 21 12.5 21H11.5C9.7 21 8.1 19.6 7.8 17.8L6.6 10.5L5 7Z" fill="#d9894a" />
                              <path d="M8.5 14.5C8.5 13.4 9.8 12.8 12 12.8C14.2 12.8 15.5 13.4 15.5 14.5L15 17.6C14.8 18.7 13.7 19.5 12 19.5C10.3 19.5 9.2 18.7 9 17.6L8.5 14.5Z" fill="#f3dac2" />
                            </g>
                          )}
                          {bd.kind === 'wood' && (
                            <g transform="translate(-7.5, -6) scale(0.5)">
                              <rect x="10.3" y="16" width="3.4" height="6" fill="#8b552c" />
                              <path d="M12 2L17.2 9.4H14.4L19 15.2H15.6L19.8 19.2H4.2L8.4 15.2H5L9.6 9.4H6.8L12 2Z" fill="#4f9e48" />
                            </g>
                          )}
                          {bd.kind === 'stone' && (
                            <g transform="translate(-7.5, -6) scale(0.5)">
                              <path d="M7.2 21L5.8 11.4L8.5 4.2L12 2.2L15.6 4.4L18.2 11.6L16.8 21H7.2Z" fill="#8399ad" />
                              <path d="M12 7V17M9.2 10L12 7.6L14.8 10" stroke="#7dd3fc" strokeWidth="2" />
                            </g>
                          )}
                          {bd.count > 1 && (
                            <text x="5.5" y="3.5" textAnchor="middle" fill="#fff5de" fontSize="8.5" fontWeight="800" fontFamily="sans-serif">
                              {bd.count}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })()}
            </g>
          ))}
          {def.decorations?.filter((d) => d.kind !== 'pond').map((d, di) => renderDecoration(d, `pd-${di}`))}
          {def.internalBorders.map((br, bi) =>
            br.svgPath ? (
              <path
                key={bi}
                d={br.svgPath}
                fill="none"
                stroke={br.type === 'rough' ? '#e2e8e4' : '#d99b26'}
                strokeWidth={br.type === 'rough' ? 4.5 : 5.5}
              />
            ) : null,
          )}
          {def.edges
            .filter((e) => e.outerBorder)
            .map((e, ei) => {
              const x0 = e.cell.x * 100;
              const y0 = e.cell.y * 100;
              const d =
                e.dir === 'N'
                  ? `M ${x0} ${y0 + 3} L ${x0 + 100} ${y0 + 3}`
                  : e.dir === 'E'
                    ? `M ${x0 + 97} ${y0} L ${x0 + 97} ${y0 + 100}`
                    : e.dir === 'S'
                      ? `M ${x0} ${y0 + 97} L ${x0 + 100} ${y0 + 97}`
                      : `M ${x0 + 3} ${y0} L ${x0 + 3} ${y0 + 100}`;
              return (
                <path
                  key={`pob-${ei}`}
                  d={d}
                  fill="none"
                  stroke={e.outerBorder === 'rough' ? '#e2e8e4' : '#d99b26'}
                  strokeWidth="5.5"
                />
              );
            })}
        </g>
        {def.cells.map((c) => (
          <rect
            key={`ol-${c.x},${c.y}`}
            x={c.x * 100}
            y={c.y * 100}
            width={100}
            height={100}
            rx={4}
            fill="none"
            stroke="#e5b84b"
            strokeWidth="2.5"
          />
        ))}
      </g>
    </svg>
  );
}

export function BoardView({
  state,
  sourceTerritoryIds,
  destTerritoryIds,
  selectedTerritoryId,
  explorePlacements,
  exploreRotation,
  onSelectTerritory,
  onSelectPlacement,
}: BoardViewProps) {
  const clanColors = useMemo(() => state.players.map((p) => CLANS[p.clanId].color), [state.players]);
  // Re-render once offscreen Three.js finishes baking each real `.glb` 3D miniature sprite!
  useModelSprites(clanColors);

  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [tilted3D, setTilted3D] = useState(false);
  const [hoveredGhostIdx, setHoveredGhostIdx] = useState<number | null>(null);
  const [hover, setHover] = useState<{ info: HoverInfo; x: number; y: number } | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number; moved: boolean } | null>(null);

  const showHover = (info: HoverInfo, e: PointerEvent) => {
    setHover({ info, x: e.clientX, y: e.clientY });
  };
  const clearHover = () => setHover(null);

  const exploreActive = Boolean(explorePlacements && explorePlacements.length > 0);
  useEffect(() => {
    setPan({ x: 0, y: -10 });
    setZoom(exploreActive ? 0.84 : 0.9);
  }, [exploreActive, state.placedTiles.length]);

  const filteredGhosts = useMemo(() => {
    if (!explorePlacements) return [];
    const exact = explorePlacements.filter((p) => p.rotation === exploreRotation);
    return exact.length > 0 ? exact : explorePlacements;
  }, [explorePlacements, exploreRotation]);

  const bounds = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const all = [...state.placedTiles, ...filteredGhosts];
    for (const pt of all) {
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
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 2, maxY: 1 };
    return { minX, minY, maxX, maxY };
  }, [state.placedTiles, filteredGhosts]);

  const rkToTerritory = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of Object.values(state.territories)) {
      for (const rk of t.memberRegions) map.set(rk, t.id);
    }
    return map;
  }, [state.territories]);

  const regionWorldPos = useMemo(
    () => computeRegionWorldPositions(state.placedTiles),
    [state.placedTiles],
  );

  const viewBox = useMemo(() => {
    const pad = 44;
    const w = Math.max(240, (bounds.maxX - bounds.minX) * 100 + pad * 2);
    const h = Math.max(180, (bounds.maxY - bounds.minY) * 100 + pad * 2);
    const cx = bounds.minX * 100 - pad + w / 2 - pan.x / zoom;
    const cy = bounds.minY * 100 - pad + h / 2 - pan.y / zoom;
    const zw = w / zoom;
    const zh = h / zoom;
    return `${cx - zw / 2} ${cy - zh / 2} ${zw} ${zh}`;
  }, [bounds, zoom, pan]);

  const handleWheel = (e: WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom((z) => Math.max(0.45, Math.min(3.5, z * factor)));
  };

  const handlePointerDown = (e: { clientX: number; clientY: number }) => {
    dragRef.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y, moved: false };
  };

  const handlePointerMove = (e: { clientX: number; clientY: number }) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 6) dragRef.current.moved = true;
    if (dragRef.current.moved) {
      setPan({
        x: dragRef.current.panX + dx * 0.7,
        y: dragRef.current.panY + dy * 0.7,
      });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="board-stage">
      <div className="board-toolbar">
        <button onClick={() => setZoom((z) => Math.min(3.5, z * 1.2))}>+</button>
        <button onClick={() => setZoom((z) => Math.max(0.45, z * 0.85))}>-</button>
        <button
          onClick={() => {
            setZoom(0.95);
            setPan({ x: 0, y: 0 });
          }}
        >
          Fit Board
        </button>
        <button className={tilted3D ? 'primary' : ''} onClick={() => setTilted3D((v) => !v)}>
          {tilted3D ? '3D Angle' : 'Flat Top-Down'}
        </button>
      </div>

      <div className={`board-3d-tilt-wrap ${tilted3D ? 'tilted' : ''}`}>
        <svg
          viewBox={viewBox}
          style={{ width: '100%', height: '100%', display: 'block', userSelect: 'none' }}
          onWheel={handleWheel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onTouchStart={event => {
            if (!window.PointerEvent && event.touches[0]) handlePointerDown(event.touches[0]);
          }}
          onTouchMove={event => {
            if (!window.PointerEvent && event.touches[0]) handlePointerMove(event.touches[0]);
          }}
          onTouchEnd={handlePointerUp}
          onTouchCancel={handlePointerUp}
          onPointerLeave={clearHover}
        >
          <defs>
            <filter id="tile-shadow" x="-15%" y="-15%" width="130%" height="140%">
              <feDropShadow dx="0" dy="5" stdDeviation="3.5" floodColor="#000" floodOpacity="0.58" />
            </filter>
            {/* Layered sunlit painterly terrain gradients for levelled-up Explore tiles! */}
            <radialGradient id="grad-meadow" cx="35%" cy="30%" r="80%">
              <stop offset="0%" stopColor="#c4d66c" />
              <stop offset="65%" stopColor="#a0b84b" />
              <stop offset="100%" stopColor="#859d3a" />
            </radialGradient>
            <radialGradient id="grad-forest" cx="30%" cy="28%" r="82%">
              <stop offset="0%" stopColor="#9ab64d" />
              <stop offset="70%" stopColor="#779637" />
              <stop offset="100%" stopColor="#5d7829" />
            </radialGradient>
            <radialGradient id="grad-rocks" cx="45%" cy="35%" r="82%">
              <stop offset="0%" stopColor="#b5b887" />
              <stop offset="65%" stopColor="#949a67" />
              <stop offset="100%" stopColor="#787f52" />
            </radialGradient>
            <radialGradient id="grad-coast" cx="40%" cy="35%" r="82%">
              <stop offset="0%" stopColor="#b6cb7c" />
              <stop offset="70%" stopColor="#92ad60" />
              <stop offset="100%" stopColor="#75924a" />
            </radialGradient>
            <radialGradient id="grad-snow" cx="35%" cy="28%" r="85%">
              <stop offset="0%" stopColor="#e6eeee" />
              <stop offset="65%" stopColor="#c4d1d0" />
              <stop offset="100%" stopColor="#9ab0b0" />
            </radialGradient>
          </defs>

          {/* Render placed organic square/polyomino tiles */}
          {state.placedTiles.map((pt, idx) => {
            const def = TILES[pt.tileId];
            if (!def) return null;
            const b = getTileBounds(def);
            const rotCenter = { x: (b.width * 100) / 2, y: (b.height * 100) / 2 };
            const rw = pt.rotation === 90 || pt.rotation === 270 ? b.height : b.width;
            const rh = pt.rotation === 90 || pt.rotation === 270 ? b.width : b.height;
            const tx = pt.x * 100 + (rw * 100) / 2 - rotCenter.x;
            const ty = pt.y * 100 + (rh * 100) / 2 - rotCenter.y;
            const clipId = `clip-${idx}-${pt.tileId}`;

            return (
              <g
                key={`${pt.tileId}-${idx}`}
                filter="url(#tile-shadow)"
                transform={`translate(${tx}, ${ty}) rotate(${pt.rotation}, ${rotCenter.x}, ${rotCenter.y})`}
              >
                {/* 3D cardboard thickness extrusion */}
                <path
                  d={organicOuterPath(b.width, b.height)}
                  transform="translate(0, 4.4)"
                  fill="#29301e"
                  stroke="#181e12"
                  strokeWidth="1"
                  pointerEvents="none"
                />
                <path
                  d={organicOuterPath(b.width, b.height)}
                  transform="translate(0, 2.2)"
                  fill="#485232"
                  pointerEvents="none"
                />

                <clipPath id={clipId}>
                  <path d={organicOuterPath(b.width, b.height)} />
                </clipPath>

                <g clipPath={`url(#${clipId})`}>
                  {def.regions.map((r) => {
                    const rk = regionKey(pt.tileId, idx, r.id);
                    const tid = rkToTerritory.get(rk) ?? '';
                    const terr = tid ? state.territories[tid] : null;
                    const isSource = sourceTerritoryIds.has(tid);
                    const isDest = destTerritoryIds.has(tid);
                    const isSelected = selectedTerritoryId === tid;
                    const slotX = r.anchorCell.x * 100 + r.anchorPos.x;
                    const slotY = r.anchorCell.y * 100 + r.anchorPos.y;
                    const terrHover: HoverInfo | null = terr
                      ? {
                          title: terr.name,
                          tag: terr.isClosed
                            ? `Closed Territory (+${terr.closedFame}★ Harvest)`
                            : `Open Territory · ${terr.tileCount} tile(s)`,
                          lines: [
                            `Yield: ${terr.resources.food}F · ${terr.resources.wood}W · ${terr.resources.lore}L`,
                            terr.ownerId
                              ? `Controlled by ${state.players.find((p) => p.id === terr.ownerId)?.name}`
                              : 'Unclaimed / neutral',
                            `Borders: ${terr.adjacent.map((a) => a.border).join(', ') || 'none'}`,
                          ],
                        }
                      : null;

                    return (
                      <g
                        key={rk}
                        className={`svg-territory ${isSource || isDest || isSelected ? 'highlighted' : ''}`}
                        onPointerMove={(e) => terrHover && showHover(terrHover, e)}
                        onPointerLeave={clearHover}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (dragRef.current?.moved) return;
                          if (tid) onSelectTerritory(tid);
                        }}
                      >
                        <path
                          className="region-fill"
                          d={
                            r.svgPath ??
                            `M ${r.anchorCell.x * 100} ${r.anchorCell.y * 100} h 100 v 100 h -100 Z`
                          }
                          fill={TERRAIN_GRAD_ID[r.terrain] ?? '#a9c053'}
                        />
                        {(isSource || isDest || isSelected) && (
                          <path
                            d={
                              r.svgPath ??
                              `M ${r.anchorCell.x * 100} ${r.anchorCell.y * 100} h 100 v 100 h -100 Z`
                            }
                            fill={
                              isDest
                                ? 'rgba(56, 189, 248, 0.34)'
                                : isSource
                                  ? 'rgba(250, 204, 21, 0.34)'
                                  : 'rgba(255, 255, 255, 0.14)'
                            }
                            stroke={isDest ? '#38bdf8' : isSource ? '#facc15' : '#e2e8f0'}
                            strokeWidth="3.5"
                            pointerEvents="none"
                          />
                        )}
                        {renderSlot(r.slot, slotX, slotY, showHover, clearHover)}
                      </g>
                    );
                  })}

                  <g pointerEvents="none">
                    {def.decorations?.map((d, di) => renderDecoration(d, `dec-${idx}-${di}`))}
                  </g>

                  {def.internalBorders.map((br, bi) => {
                    if (!br.svgPath) return null;
                    if (br.type === 'rough') {
                      return (
                        <g key={`br-${idx}-${bi}`} pointerEvents="none">
                          <path d={br.svgPath} fill="none" stroke="#2b3322" strokeWidth="6" strokeLinecap="round" />
                          <path d={br.svgPath} fill="none" stroke="#facc15" strokeWidth="3" strokeDasharray="6 3.5" />
                        </g>
                      );
                    }
                    return (
                      <g key={`br-${idx}-${bi}`} pointerEvents="none">
                        <path d={br.svgPath} fill="none" stroke="#25301f" strokeWidth="4.4" strokeLinecap="round" />
                        <path d={br.svgPath} fill="none" stroke="#f8fafc" strokeWidth="2.5" strokeDasharray="6 3.5" />
                      </g>
                    );
                  })}

                  {def.edges
                    .filter((e) => e.outerBorder)
                    .map((e, ei) => {
                      const x0 = e.cell.x * 100;
                      const y0 = e.cell.y * 100;
                      const d =
                        e.dir === 'N'
                          ? `M ${x0 + 2} ${y0 + 3} L ${x0 + 98} ${y0 + 3}`
                          : e.dir === 'E'
                            ? `M ${x0 + 97} ${y0 + 2} L ${x0 + 97} ${y0 + 98}`
                            : e.dir === 'S'
                              ? `M ${x0 + 2} ${y0 + 97} L ${x0 + 98} ${y0 + 97}`
                              : `M ${x0 + 3} ${y0 + 2} L ${x0 + 3} ${y0 + 98}`;
                      return (
                        <g key={`ob-${idx}-${ei}`} pointerEvents="none">
                          <path d={d} fill="none" stroke="#1e2719" strokeWidth="5.4" strokeLinecap="round" />
                          <path
                            d={d}
                            fill="none"
                            stroke={e.outerBorder === 'rough' ? '#facc15' : '#f8fafc'}
                            strokeWidth="3"
                            strokeDasharray="6 3.5"
                          />
                        </g>
                      );
                    })}
                </g>

                <path
                  d={organicOuterPath(b.width, b.height)}
                  fill="none"
                  stroke="#37412d"
                  strokeWidth="1.6"
                  pointerEvents="none"
                />
              </g>
            );
          })}

          {/* Explore / Setup placement ghosts WITH live rotated tile preview */}
          {filteredGhosts.map((gp, gi) => {
            const def = TILES[gp.tileId];
            if (!def) return null;
            const b = getTileBounds(def);
            const rw = gp.rotation === 90 || gp.rotation === 270 ? b.height : b.width;
            const rh = gp.rotation === 90 || gp.rotation === 270 ? b.width : b.height;
            const rotCenter = { x: (b.width * 100) / 2, y: (b.height * 100) / 2 };
            const tx = gp.x * 100 + (rw * 100) / 2 - rotCenter.x;
            const ty = gp.y * 100 + (rh * 100) / 2 - rotCenter.y;
            const hovered = hoveredGhostIdx === gi;

            return (
              <g
                key={`ghost-${gi}-${gp.x}-${gp.y}-${gp.rotation}`}
                className="clickable-ghost"
                style={{ cursor: 'pointer' }}
                onPointerEnter={() => setHoveredGhostIdx(gi)}
                onPointerLeave={() => setHoveredGhostIdx(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (dragRef.current?.moved) return;
                  onSelectPlacement(gp);
                }}
              >
                <g
                  opacity={hovered ? 0.94 : 0.44}
                  transform={`translate(${tx}, ${ty}) rotate(${gp.rotation}, ${rotCenter.x}, ${rotCenter.y})`}
                  pointerEvents="none"
                >
                  {def.regions.map((r) => (
                    <path
                      key={r.id}
                      d={r.svgPath ?? `M ${r.anchorCell.x * 100} ${r.anchorCell.y * 100} h 100 v 100 h -100 Z`}
                      fill={TERRAIN_GRAD_ID[r.terrain] ?? '#a9c053'}
                    />
                  ))}
                  {def.internalBorders.map((br, bi) =>
                    br.svgPath ? (
                      <path
                        key={bi}
                        d={br.svgPath}
                        fill="none"
                        stroke={br.type === 'rough' ? '#facc15' : '#f8fafc'}
                        strokeWidth="3"
                        strokeDasharray="5 3"
                      />
                    ) : null,
                  )}
                </g>
                <rect
                  x={gp.x * 100 + 2}
                  y={gp.y * 100 + 2}
                  width={rw * 100 - 4}
                  height={rh * 100 - 4}
                  rx="8"
                  fill={hovered ? 'rgba(250, 204, 21, 0.24)' : 'rgba(250, 204, 21, 0.08)'}
                  stroke={hovered ? '#fef08a' : '#facc15'}
                  strokeWidth={hovered ? 3.5 : 2.5}
                  strokeDasharray="7 4"
                />
                <rect
                  x={gp.x * 100 + (rw * 100) / 2 - 34}
                  y={gp.y * 100 + (rh * 100) / 2 - 10}
                  width="68"
                  height="20"
                  rx="10"
                  fill="rgba(15, 23, 42, 0.88)"
                  stroke="#facc15"
                  strokeWidth="1.2"
                  pointerEvents="none"
                />
                <text
                  x={gp.x * 100 + (rw * 100) / 2}
                  y={gp.y * 100 + (rh * 100) / 2 + 3.5}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#fef08a"
                  pointerEvents="none"
                >
                  Place ({gp.x},{gp.y})
                </text>
              </g>
            );
          })}

          {/* Territory overlays: REAL 3D .GLB clan-tinted warrior squads + creature models */}
          {Object.values(state.territories).map((t) => {
            const { x, y } = t.centroid;
            const unitEntries = Object.entries(t.units).filter(([, n]) => n > 0);
            const creatures = state.creatures.filter(c => c.territoryId === t.id);
            const isDest = destTerritoryIds.has(t.id);
            const isSource = sourceTerritoryIds.has(t.id);
            const slotOccupiedHere = state.buildings.some((b) => b.territoryId === t.id);

            return (
              <g key={`ov-${t.id}`}>
                {state.scorchedTerritoryId === t.id && (
                  <g transform={`translate(${x}, ${y + 27})`}>
                    <title>Scorched Earth · Clan of the Snake · +1 combat strength here</title>
                    <circle r="8" fill="#302923" stroke="#a56c3f" strokeWidth="1" />
                    <path d="M-3 5 C-7 1 7 2 3 -1 S-5 -4 2 -5" fill="none" stroke="#e5a351" strokeWidth="1.6" strokeLinecap="round" />
                  </g>
                )}
                {Object.values(t.warchief ?? {}).some(count => count > 0) && (
                  <g transform={`translate(${x}, ${y - 22})`} pointerEvents="none">
                    <rect x="-23" y="-10" width="46" height="14" rx="5" fill="#203844" stroke="#c7e2ee" />
                    <text textAnchor="middle" fontSize="9" fill="#fff">Kaija</text>
                  </g>
                )}
                {t.isClosed && (
                  <g transform={`translate(${x - 16}, ${y - 38})`} pointerEvents="none">
                    <rect x="0" y="0" width="32" height="13" rx="6" fill="#0f172a" stroke="#facc15" strokeWidth="1" />
                    <text x="16" y="9.5" textAnchor="middle" fontSize="8" fill="#facc15" fontWeight="700">
                      ★{t.closedFame}
                    </text>
                  </g>
                )}

                {(isSource || isDest) && (
                  <g transform={`translate(${x - 21}, ${y - 31})`} pointerEvents="none">
                    <rect
                      x="0"
                      y="0"
                      width="42"
                      height="11.5"
                      rx="5"
                      fill={isDest ? '#0369a1' : '#854d0e'}
                      stroke={isDest ? '#7dd3fc' : '#fde047'}
                      strokeWidth="0.9"
                    />
                    <text x="21" y="8.2" textAnchor="middle" fontSize="6.5" fill="#fff" fontWeight="800">
                      {isDest ? 'TARGET' : 'CLICK'}
                    </text>
                  </g>
                )}

                {(t.resources.food > 0 || t.resources.wood > 0 || t.resources.lore > 0) && (() => {
                  const isMergedHub =
                    t.memberRegions.some((rk) => rk.includes('tile_start_hub')) &&
                    t.memberRegions.some((rk) => rk.includes('tile_den_bear_01') && rk.endsWith(':A'));
                  const rx = isMergedHub ? x - 40 : x;
                  const ry = isMergedHub ? y + 26 : y + 22;
                  return (
                    <g transform={`translate(${rx}, ${ry})`} pointerEvents="none">
                      <rect x="-22" y="-6.5" width="44" height="11" rx="4" fill="rgba(15, 23, 42, 0.78)" />
                      <text textAnchor="middle" y="1.5" fontSize="7" fontWeight="700" fill="#f8fafc">
                        {[
                          t.resources.food > 0 ? `${t.resources.food}F` : '',
                          t.resources.wood > 0 ? `${t.resources.wood}W` : '',
                          t.resources.lore > 0 ? `${t.resources.lore}L` : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      </text>
                    </g>
                  );
                })()}

                {/* REAL 3D GLB Clan-Tinted Viking Warrior Models! */}
                {unitEntries.map(([pid, count], ui) => {
                  const pl = state.players.find((p) => p.id === pid);
                  const clan = pl ? CLANS[pl.clanId] : null;
                  const modelUrl = getModelSprite('viking_warrior', clan?.color);
                  const nearSlot = t.slots.find((s) => {
                    const sp = regionWorldPos.get(s.regionKey);
                    return sp && Math.hypot(sp.x - x, sp.y - y) < 22;
                  });
                  const isNearRoughRight = t.memberRegions.some(
                    (rk) => rk.includes('tile_den_bear_01') && rk.endsWith(':B'),
                  );
                  const isMergedHubBear =
                    t.memberRegions.some((rk) => rk.includes('tile_start_hub')) &&
                    t.memberRegions.some((rk) => rk.includes('tile_den_bear_01') && rk.endsWith(':A'));

                  let armyAnchorX = x;
                  let armyAnchorY = y + (creatures.length ? 10 : 0);
                  if (unitEntries.length > 1) {
                    armyAnchorX = x + (ui === 0 ? -20 : 20);
                  } else if (isMergedHubBear) {
                    armyAnchorX = x - 10;
                    armyAnchorY = y - 10;
                  } else if (isNearRoughRight) {
                    armyAnchorX = x - 20;
                    armyAnchorY = y + 4;
                  } else if (slotOccupiedHere || nearSlot) {
                    armyAnchorX = x + 22;
                    armyAnchorY = y - 4;
                  }

                  const offsets = getSquadOffsets(count);
                  const extra = count > 6 ? count - 6 : 0;
                  const hoverInfo: HoverInfo = {
                    title: `${pl?.name ?? 'Clan'} Warband`,
                    tag: `${clan?.name ?? 'Clan'} · ${count} Warrior${count === 1 ? '' : 's'}`,
                    lines: [
                      `Base Combat Strength: ${count}`,
                      clan?.powerSummary ?? '',
                      `Territory: ${t.name}`,
                    ],
                    modelUrl,
                  };

                  return (
                    <g
                      key={`${t.id}-${pid}`}
                      transform={`translate(${armyAnchorX}, ${armyAnchorY})`}
                      onPointerMove={(e) => showHover(hoverInfo, e)}
                      onPointerLeave={clearHover}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragRef.current?.moved) return;
                        onSelectTerritory(t.id);
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      {offsets.map((off, fi) =>
                        modelUrl ? (
                          <image
                            key={fi}
                            href={modelUrl}
                            x={off.dx - 13}
                            y={off.dy - 17}
                            width="26"
                            height="26"
                            style={{ filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.6))' }}
                          />
                        ) : (
                          <circle key={fi} cx={off.dx} cy={off.dy} r="6" fill={clan?.color ?? '#334155'} stroke="#fff" strokeWidth="1.2" />
                        ),
                      )}
                      {extra > 0 && (
                        <g transform="translate(16, -12)">
                          <rect x="-9" y="-6" width="18" height="11" rx="4" fill="#0f172a" stroke={clan?.accent ?? '#fff'} strokeWidth="1" />
                          <text x="0" y="2.2" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#fff">
                            +{extra}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* REAL 3D GLB Monster / Creature Miniature Model! */}
                {creatures.map((creature, index) => {
                  const anchors = t.memberRegions.flatMap(key => regionWorldPos.get(key) ?? []);
                  const anchor = anchors.reduce((nearest, point) =>
                    Math.hypot(point.x - x, point.y - y) < Math.hypot(nearest.x - x, nearest.y - y) ? point : nearest,
                    anchors[0] ?? t.centroid);
                  const cdef = CREATURES[creature.kind];
                  const modelUrl = getModelSprite(`creature_${creature.kind}`);
                  const cHover: HoverInfo = {
                    title: cdef.name,
                    tag: `Creature · Tier ${cdef.tier} · STR ${cdef.strength}`,
                    lines: [
                      cdef.summary,
                      `Defeat Reward: +${cdef.fameReward}★ Fame`,
                      'After Winter: prefers adjacent player territories (ignores rough borders).',
                    ],
                    modelUrl,
                  };
                  return (
                    <g
                      key={creature.id}
                      transform={`translate(${anchor.x + (index - (creatures.length - 1) / 2) * 12}, ${anchor.y}) scale(${Math.min(1, 1.8 / creatures.length)})`}
                      onPointerMove={(e) => showHover(cHover, e)}
                      onPointerLeave={clearHover}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragRef.current?.moved) return;
                        onSelectTerritory(t.id);
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      {modelUrl ? (
                        <image
                          href={modelUrl}
                          x="-20"
                          y="-24"
                          width="40"
                          height="40"
                          style={{ filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.65))' }}
                        />
                      ) : (
                        <circle cx="0" cy="0" r="12" fill="#450a0a" stroke="#f87171" strokeWidth="1.5" />
                      )}
                      <rect x="-20" y="10" width="40" height="10" rx="3.5" fill="rgba(69,10,10,0.92)" stroke="#f87171" strokeWidth="0.9" />
                      <text x="0" y="17" textAnchor="middle" fontSize="6" fontWeight="800" fill="#fecaca">
                        {cdef.name.split(' ')[0]!.toUpperCase()} · {cdef.strength}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Built structures: REAL 3D GLB models snapped STRICTLY INSIDE their dedicated square/octagon slot! */}
          {state.buildings.map((b) => {
            const pos = regionWorldPos.get(b.regionKey);
            if (!pos) return null;
            const bdef = BUILDINGS[b.defId];
            const modelUrl = getModelSprite(b.defId);
            const owner = state.players.find((p) => p.id === b.ownerId);
            const color = owner ? CLANS[owner.clanId].color : '#334155';
            const isLarge = b.size === 'large';
            const half = isLarge ? 14 : 11;
            const bHover: HoverInfo = {
              title: bdef?.name ?? b.defId,
              tag: `${isLarge ? 'Large Building (3W)' : 'Small Building (1W)'} · ${owner?.name ?? 'Neutral'}`,
              lines: [
                bdef?.summary ?? '',
                isLarge ? 'Counts toward 3-Large-Building Domination win.' : 'Transfers control if territory is captured.',
              ],
              modelUrl,
            };

            return (
              <g
                key={b.id}
                onPointerMove={(e) => showHover(bHover, e)}
                onPointerLeave={clearHover}
                style={{ cursor: 'help' }}
              >
                {/* Clan-colored subtle ground ring directly inside the dedicated slot */}
                {isLarge ? (
                  <polygon
                    points={`${pos.x - 5.8},${pos.y - 14} ${pos.x + 5.8},${pos.y - 14} ${pos.x + 14},${pos.y - 5.8} ${pos.x + 14},${pos.y + 5.8} ${pos.x + 5.8},${pos.y + 14} ${pos.x - 5.8},${pos.y + 14} ${pos.x - 14},${pos.y + 5.8} ${pos.x - 14},${pos.y - 5.8}`}
                    fill="rgba(20, 26, 20, 0.35)"
                    stroke={color}
                    strokeWidth="2.2"
                  />
                ) : (
                  <rect
                    x={pos.x - half}
                    y={pos.y - half}
                    width={half * 2}
                    height={half * 2}
                    rx="1.5"
                    fill="rgba(20, 26, 20, 0.35)"
                    stroke={color}
                    strokeWidth="2.2"
                  />
                )}

                {modelUrl ? (
                  <image
                    href={modelUrl}
                    x={pos.x - (isLarge ? 19 : 16)}
                    y={pos.y - (isLarge ? 23 : 20)}
                    width={isLarge ? 38 : 32}
                    height={isLarge ? 38 : 32}
                    style={{ filter: 'drop-shadow(0 3px 3px rgba(0,0,0,0.62))' }}
                  />
                ) : (
                  <text x={pos.x} y={pos.y + 3} textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff">
                    {bdef?.name[0] ?? 'B'}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Floating Public Info Hover Inspector */}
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

      <div className="board-legend">
        <span>⬜ White dashed = Normal border (retreat OK)</span>
        <span>🟨 Yellow dashed = Rough border (no retreat; creatures ignore)</span>
        <span>⬡ Large slot (3W)</span>
        <span>□ Small slot (1W)</span>
        <span>🐾 Den (spawns creature)</span>
        <span>Hover any piece for public info</span>
      </div>
    </div>
  );
}

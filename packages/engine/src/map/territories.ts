import {
  getClosedTerritoryFame,
  type BorderType,
  type ComputedTerritory,
  type CreatureInstance,
  type Direction,
  type GridCoord,
  type MapTileDef,
  type PlacedBuilding,
  type PlacedTile,
  type Rotation,
} from '@norguard/shared';
import { TILES } from '../data/tiles.js';

const DIR_ORDER: Direction[] = ['N', 'E', 'S', 'W'];

const DIR_DELTA: Record<Direction, GridCoord> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};

const OPPOSITE_DIR: Record<Direction, Direction> = {
  N: 'S',
  E: 'W',
  S: 'N',
  W: 'E',
};

export function getTileBounds(def: MapTileDef): { width: number; height: number } {
  let maxX = 0;
  let maxY = 0;
  for (const c of def.cells) {
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  return { width: maxX + 1, height: maxY + 1 };
}

export function rotateDir(dir: Direction, rotation: Rotation): Direction {
  const steps = rotation / 90;
  const idx = DIR_ORDER.indexOf(dir);
  return DIR_ORDER[(idx + steps) % 4]!;
}

export function rotateCell(cell: GridCoord, def: MapTileDef, rotation: Rotation): GridCoord {
  const { width, height } = getTileBounds(def);
  let { x, y } = cell;
  let w = width;
  let h = height;
  const steps = rotation / 90;
  for (let i = 0; i < steps; i++) {
    const nx = h - 1 - y;
    const ny = x;
    x = nx;
    y = ny;
    const tmp = w;
    w = h;
    h = tmp;
  }
  return { x, y };
}

export function rotateLocalPoint(
  pos: { x: number; y: number },
  rotation: Rotation,
): { x: number; y: number } {
  let { x, y } = pos;
  const steps = rotation / 90;
  for (let i = 0; i < steps; i++) {
    const nx = 100 - y;
    const ny = x;
    x = nx;
    y = ny;
  }
  return { x, y };
}

export function getOccupiedCells(placement: PlacedTile): GridCoord[] {
  const def = TILES[placement.tileId];
  if (!def) throw new Error(`Unknown tileId: ${placement.tileId}`);
  return def.cells.map((c) => {
    const rc = rotateCell(c, def, placement.rotation);
    return { x: placement.x + rc.x, y: placement.y + rc.y };
  });
}

export function cellKey(c: GridCoord): string {
  return `${c.x},${c.y}`;
}

export function regionKey(tileId: string, instanceIndex: number, localRegionId: string): string {
  return `${tileId}#${instanceIndex}:${localRegionId}`;
}

function borderSeverity(a: BorderType, b: BorderType): BorderType {
  if (a === 'impassable' || b === 'impassable') return 'impassable';
  if (a === 'rough' || b === 'rough') return 'rough';
  return 'normal';
}

class UnionFind {
  private parent = new Map<string, string>();
  add(x: string) {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }
  find(x: string): string {
    const initial = this.parent.get(x);
    if (initial === undefined) {
      this.parent.set(x, x);
      return x;
    }
    let p: string = initial;
    while (p !== this.parent.get(p)) {
      const next = this.parent.get(p)!;
      const gp = this.parent.get(next) ?? next;
      this.parent.set(p, gp);
      p = gp;
    }
    return p;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    // Always pick lexicographically smallest root for deterministic IDs
    if (ra < rb) this.parent.set(rb, ra);
    else this.parent.set(ra, rb);
  }
}

export function recomputeTerritories(
  placedTiles: PlacedTile[],
  regionUnits: Record<string, Record<string, number>>,
  regionWarchief: Record<string, Record<string, number>>,
  buildings: PlacedBuilding[],
  creatures: CreatureInstance[],
): Record<string, ComputedTerritory> {
  const uf = new UnionFind();
  const regionMeta = new Map<
    string,
    {
      tileInstanceKey: string;
      tileId: string;
      def: MapTileDef;
      regionDef: MapTileDef['regions'][number];
      worldCenter: { x: number; y: number };
    }
  >();

  // Map every placed cell edge to the region touching it + optional outerBorder
  const edgeLookup = new Map<
    string,
    { regionKey: string; outerBorder?: BorderType }
  >();

  placedTiles.forEach((pt, idx) => {
    const def = TILES[pt.tileId];
    if (!def) throw new Error(`Unknown tileId: ${pt.tileId}`);
    const instanceKey = `${pt.tileId}#${idx}`;

    for (const r of def.regions) {
      const rk = regionKey(pt.tileId, idx, r.id);
      uf.add(rk);
      const rc = rotateCell(r.anchorCell, def, pt.rotation);
      const rp = rotateLocalPoint(r.anchorPos, pt.rotation);
      regionMeta.set(rk, {
        tileInstanceKey: instanceKey,
        tileId: pt.tileId,
        def,
        regionDef: r,
        worldCenter: {
          x: (pt.x + rc.x) * 100 + rp.x,
          y: (pt.y + rc.y) * 100 + rp.y,
        },
      });
    }

    for (const edge of def.edges) {
      const rc = rotateCell(edge.cell, def, pt.rotation);
      const worldCell: GridCoord = { x: pt.x + rc.x, y: pt.y + rc.y };
      const rdir = rotateDir(edge.dir, pt.rotation);
      const rk = regionKey(pt.tileId, idx, edge.regionId);
      edgeLookup.set(`${cellKey(worldCell)}:${rdir}`, {
        regionKey: rk,
        outerBorder: edge.outerBorder,
      });
    }
  });

  const openRegions = new Set<string>();
  const rawAdjacencies: Array<{ a: string; b: string; border: BorderType }> = [];

  // 1. Add internal borders within each tile
  placedTiles.forEach((pt, idx) => {
    const def = TILES[pt.tileId]!;
    for (const b of def.internalBorders) {
      rawAdjacencies.push({
        a: regionKey(pt.tileId, idx, b.fromRegion),
        b: regionKey(pt.tileId, idx, b.toRegion),
        border: b.type,
      });
    }
  });

  // 2. Inspect outer edges: merge open-to-open seams, track closed borders, mark open edges
  for (const [key, info] of edgeLookup.entries()) {
    const [coordStr, dirStr] = key.split(':') as [string, Direction];
    const [cx, cy] = coordStr.split(',').map(Number) as [number, number];
    const d = DIR_DELTA[dirStr];
    const neighborCoord = `${cx + d.x},${cy + d.y}:${OPPOSITE_DIR[dirStr]}`;
    const neighbor = edgeLookup.get(neighborCoord);

    if (!neighbor) {
      if (!info.outerBorder) {
        openRegions.add(info.regionKey);
      }
      continue;
    }

    if (info.outerBorder || neighbor.outerBorder) {
      const bt = borderSeverity(
        info.outerBorder ?? 'normal',
        neighbor.outerBorder ?? 'normal',
      );
      rawAdjacencies.push({ a: info.regionKey, b: neighbor.regionKey, border: bt });
    } else {
      // Seamless open connection -> merge into one Territory!
      uf.union(info.regionKey, neighbor.regionKey);
    }
  }

  // 3. Group merged regions into ComputedTerritory records
  const grouped = new Map<string, string[]>();
  for (const rk of regionMeta.keys()) {
    const root = uf.find(rk);
    const list = grouped.get(root) ?? [];
    list.push(rk);
    grouped.set(root, list);
  }

  const buildingByRegion = new Map<string, PlacedBuilding>();
  for (const b of buildings) {
    buildingByRegion.set(b.regionKey, b);
  }

  const territories: Record<string, ComputedTerritory> = {};
  for (const [root, members] of grouped.entries()) {
    members.sort();
    const territoryId = `T:${root}`;
    const tileSet = new Set<string>();
    let isClosed = true;
    const resources = { food: 0, wood: 0, lore: 0 };
    let fame = 0;
    const slots: ComputedTerritory['slots'] = [];
    let hasDen = false;
    let denRegionKey: string | null = null;
    const units: Record<string, number> = {};
    const warchief: Record<string, number> = {};
    let sumX = 0;
    let sumY = 0;

    for (const rk of members) {
      const meta = regionMeta.get(rk)!;
      tileSet.add(meta.tileInstanceKey);
      if (openRegions.has(rk)) isClosed = false;
      resources.food += meta.regionDef.resources.food ?? 0;
      resources.wood += meta.regionDef.resources.wood ?? 0;
      resources.lore += meta.regionDef.resources.lore ?? 0;
      fame += meta.regionDef.fame ?? 0;
      if (meta.regionDef.slot !== 'none') {
        slots.push({
          regionKey: rk,
          type: meta.regionDef.slot,
          buildingId: buildingByRegion.get(rk)?.id ?? null,
        });
      }
      if (meta.regionDef.den) {
        hasDen = true;
        denRegionKey = rk;
      }
      const ru = regionUnits[rk];
      if (ru) {
        for (const [pid, count] of Object.entries(ru)) {
          if (count > 0) units[pid] = (units[pid] ?? 0) + count;
        }
      }
      const rw = regionWarchief[rk];
      if (rw) {
        for (const [pid, count] of Object.entries(rw)) {
          if (count > 0) warchief[pid] = (warchief[pid] ?? 0) + count;
        }
      }
      sumX += meta.worldCenter.x;
      sumY += meta.worldCenter.y;
    }

    // Determine owner (only 1 player should normally occupy a territory outside battle)
    const occupants = new Set([
      ...Object.keys(units).filter((p) => (units[p] ?? 0) > 0),
      ...Object.keys(warchief).filter((p) => (warchief[p] ?? 0) > 0),
    ]);
    const ownerId = occupants.size === 1 ? ([...occupants][0] ?? null) : null;

    const tileIds = [...tileSet].sort();
    const tileCount = tileIds.length;
    const creature = creatures.find((c) => c.territoryId === territoryId) ?? null;

    // Build a clean human-readable territory name from member tiles/regions
    const labelParts: string[] = [];
    for (const rk of members) {
      const meta = regionMeta.get(rk)!;
      const part = meta.regionDef.label
        ? `${meta.def.name} (${meta.regionDef.label})`
        : meta.def.name;
      if (!labelParts.includes(part)) labelParts.push(part);
    }
    const name =
      labelParts.length <= 2
        ? labelParts.join(' + ')
        : `${labelParts[0]} +${labelParts.length - 1}`;

    territories[territoryId] = {
      id: territoryId,
      name,
      memberRegions: members,
      tileIds,
      tileCount,
      isClosed,
      closedFame: isClosed ? getClosedTerritoryFame(tileCount) : 0,
      resources,
      fame,
      slots,
      hasDen,
      denRegionKey,
      adjacent: [],
      ownerId,
      units,
      warchief,
      creatureId: creature?.id ?? null,
      centroid: { x: sumX / members.length, y: sumY / members.length },
    };
  }

  // 4. Populate territory adjacency graph (retaining 'normal' vs 'rough' border types)
  const adjMaps = new Map<string, Map<string, { border: BorderType; destinationRegionKey: string }>>();
  for (const tid of Object.keys(territories)) {
    adjMaps.set(tid, new Map());
  }
  for (const edge of rawAdjacencies) {
    const ta = `T:${uf.find(edge.a)}`;
    const tb = `T:${uf.find(edge.b)}`;
    if (ta === tb) continue;
    const ma = adjMaps.get(ta)!;
    const mb = adjMaps.get(tb)!;
    // If two territories share multiple border segments, prefer the easiest ('normal') crossing
    const existing = ma.get(tb)?.border;
    const chosen: BorderType =
      !existing
        ? edge.border
        : existing === 'normal' || edge.border === 'normal'
          ? 'normal'
          : existing === 'rough' || edge.border === 'rough'
            ? 'rough'
            : 'impassable';
    ma.set(tb, { border: chosen, destinationRegionKey: edge.b });
    mb.set(ta, { border: chosen, destinationRegionKey: edge.a });
  }
  for (const [tid, m] of adjMaps.entries()) {
    territories[tid]!.adjacent = [...m.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([territoryId, adj]) => ({ territoryId, border: adj.border, destinationRegionKey: adj.destinationRegionKey }));
  }

  return territories;
}

export function findTerritoryIdForRegionKey(
  territories: Record<string, ComputedTerritory>,
  rk: string,
): string | null {
  for (const t of Object.values(territories)) {
    if (t.memberRegions.includes(rk)) return t.id;
  }
  return null;
}

/** Returns world SVG coordinates (100 units per cell) for a placed region key. */
export function getRegionWorldCenter(
  placedTiles: PlacedTile[],
  rk: string,
): { x: number; y: number } | null {
  const hashIdx = rk.indexOf('#');
  const colonIdx = rk.indexOf(':');
  if (hashIdx === -1 || colonIdx === -1) return null;
  const tileIdx = Number(rk.slice(hashIdx + 1, colonIdx));
  const localRegionId = rk.slice(colonIdx + 1);
  const pt = placedTiles[tileIdx];
  if (!pt) return null;
  const def = TILES[pt.tileId];
  if (!def) return null;
  const r = def.regions.find((reg) => reg.id === localRegionId);
  if (!r) return null;
  const rc = rotateCell(r.anchorCell, def, pt.rotation);
  const rp = rotateLocalPoint(r.anchorPos, pt.rotation);
  return {
    x: (pt.x + rc.x) * 100 + rp.x,
    y: (pt.y + rc.y) * 100 + rp.y,
  };
}

/** Extract local corner endpoints (integer grid units) where a border SVG path starts or ends. */
function getLocalBorderCornerEndpoints(def: MapTileDef): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const snapCorner = (vx: number, vy: number): { x: number; y: number } | null => {
    const rx = Math.round(vx / 100);
    const ry = Math.round(vy / 100);
    if (Math.abs(vx - rx * 100) <= 12 && Math.abs(vy - ry * 100) <= 12) {
      return { x: rx, y: ry };
    }
    return null;
  };

  for (const br of def.internalBorders) {
    if (!br.svgPath) continue;
    const nums = br.svgPath.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
    if (nums.length >= 4) {
      const start = snapCorner(nums[0]!, nums[1]!);
      const end = snapCorner(nums[nums.length - 2]!, nums[nums.length - 1]!);
      if (start) pts.push(start);
      if (end) pts.push(end);
    }
  }
  return pts;
}

function rotateCornerPoint(c: { x: number; y: number }, def: MapTileDef, rotation: Rotation): { x: number; y: number } {
  const { width, height } = getTileBounds(def);
  let { x, y } = c;
  let w = width;
  let h = height;
  const steps = rotation / 90;
  for (let i = 0; i < steps; i++) {
    const nx = h - y;
    const ny = x;
    x = nx;
    y = ny;
    const tmp = w;
    w = h;
    h = tmp;
  }
  return { x, y };
}

/**
 * 8-way border continuity check for INTERNAL borders (4 cardinal edges + 4 corner vertices):
 * 1. Any fully enclosed 4-cell interior vertex touched by the candidate tile's cells
 *    cannot be sealed with a dangling dead-end internal wall (`deg === 1`) -- whether that
 *    dangling wall came from the candidate OR from an existing neighbor tile!
 * 2. Any diagonal-only corner contact (2 cells kissing at a vertex: NW↔SE or NE↔SW)
 *    must match: either both tiles continue an internal wall into that corner or neither does!
 *
 * Note: Outer printed edge walls (`outerBorder`, like Elder Grove) run along an entire cell
 * edge and act as closed seams between tiles; they are handled in `getValidTilePlacements`
 * so neighboring open tiles can legally sit beside an already-walled tile edge.
 */
function createsDeadEndBorderCorner(placedTiles: PlacedTile[], candidate: PlacedTile): boolean {
  const all = [...placedTiles, candidate];
  const cellSet = new Set<string>();
  const cornerDegree = new Map<string, number>();
  const internalBorderCorners = new Set<string>();
  const checkCorners = new Set<string>();
  const candInternalCorners = new Set<string>();
  const candWallCorners = new Set<string>();

  const candDef = TILES[candidate.tileId];
  if (candDef) {
    // Check ALL 4 corners of every cell placed by the candidate, so we catch BOTH:
    // - new dangling internal/candidate walls created by the candidate, AND
    // - existing dangling internal walls permanently sealed inside a 4-cell interior vertex!
    for (const c of candDef.cells) {
      const rc = rotateCell(c, candDef, candidate.rotation);
      const cx = candidate.x + rc.x;
      const cy = candidate.y + rc.y;
      checkCorners.add(`${cx},${cy}`);
      checkCorners.add(`${cx + 1},${cy}`);
      checkCorners.add(`${cx},${cy + 1}`);
      checkCorners.add(`${cx + 1},${cy + 1}`);
    }
    for (const cp of getLocalBorderCornerEndpoints(candDef)) {
      const rp = rotateCornerPoint(cp, candDef, candidate.rotation);
      const key = `${candidate.x + rp.x},${candidate.y + rp.y}`;
      candInternalCorners.add(key);
      candWallCorners.add(key);
    }
    for (const e of candDef.edges) {
      if (!e.outerBorder) continue;
      const rc = rotateCell(e.cell, candDef, candidate.rotation);
      const dir = rotateDir(e.dir, candidate.rotation);
      const cx = candidate.x + rc.x;
      const cy = candidate.y + rc.y;
      const ends: Array<[number, number]> =
        dir === 'N'
          ? [[cx, cy], [cx + 1, cy]]
          : dir === 'S'
            ? [[cx, cy + 1], [cx + 1, cy + 1]]
            : dir === 'W'
              ? [[cx, cy], [cx, cy + 1]]
              : [[cx + 1, cy], [cx + 1, cy + 1]];
      for (const [ex, ey] of ends) {
        candWallCorners.add(`${ex},${ey}`);
      }
    }
  }

  all.forEach((pt) => {
    const def = TILES[pt.tileId];
    if (!def) return;
    for (const c of def.cells) {
      const rc = rotateCell(c, def, pt.rotation);
      cellSet.add(cellKey({ x: pt.x + rc.x, y: pt.y + rc.y }));
    }
    for (const cp of getLocalBorderCornerEndpoints(def)) {
      const rp = rotateCornerPoint(cp, def, pt.rotation);
      const key = `${pt.x + rp.x},${pt.y + rp.y}`;
      cornerDegree.set(key, (cornerDegree.get(key) ?? 0) + 1);
      internalBorderCorners.add(key);
    }
    for (const e of def.edges) {
      if (!e.outerBorder) continue;
      const rc = rotateCell(e.cell, def, pt.rotation);
      const dir = rotateDir(e.dir, pt.rotation);
      const cx = pt.x + rc.x;
      const cy = pt.y + rc.y;
      const ends: Array<[number, number]> =
        dir === 'N'
          ? [[cx, cy], [cx + 1, cy]]
          : dir === 'S'
            ? [[cx, cy + 1], [cx + 1, cy + 1]]
            : dir === 'W'
              ? [[cx, cy], [cx, cy + 1]]
              : [[cx + 1, cy], [cx + 1, cy + 1]];
      for (const [ex, ey] of ends) {
        const key = `${ex},${ey}`;
        cornerDegree.set(key, (cornerDegree.get(key) ?? 0) + 1);
      }
    }
  });

  for (const ck of checkCorners) {
    const [vx, vy] = ck.split(',').map(Number) as [number, number];
    const nw = cellSet.has(`${vx - 1},${vy - 1}`);
    const ne = cellSet.has(`${vx},${vy - 1}`);
    const sw = cellSet.has(`${vx - 1},${vy}`);
    const se = cellSet.has(`${vx},${vy}`);
    const touchingCells = (nw ? 1 : 0) + (ne ? 1 : 0) + (sw ? 1 : 0) + (se ? 1 : 0);
    const deg = cornerDegree.get(ck) ?? 0;

    // 1. Fully enclosed 4-cell interior vertex: never leave a dangling internal or candidate wall (`deg === 1`).
    //    Pre-existing neighbor outerBorder edges (like Elder Grove's straight edge wall) are allowed so
    //    open-edged tiles can legally sit beside them.
    if (touchingCells === 4 && deg === 1 && (internalBorderCorners.has(ck) || candWallCorners.has(ck))) {
      return true;
    }

    // 2. Diagonal-only corner kiss (NW+SE or NE+SW): internal border endpoints must match!
    if (touchingCells === 2 && ((nw && se) || (ne && sw)) && deg === 1 && candInternalCorners.has(ck)) {
      return true;
    }
  }
  return false;
}

/**
 * Computes all legal coordinates & rotations where `tileId` can be placed.
 * Official rulebook constraints:
 * 1. Must not overlap existing cells.
 * 2. Must be orthogonally adjacent (never diagonal) to existing placed tiles.
 * 3. During Explore (`requirePlayerOpenEdge = true`), must touch at least one OPEN outer edge
 *    of a territory currently occupied by `playerId`.
 * 4. Continuous borders: shared cell edges must match (`outerBorder` touches `outerBorder`,
 *    open seam touches open seam: border lines cannot stop abruptly!).
 * 5. Explore cannot merge territories occupied by different players (no combat via Explore).
 */
export function getValidTilePlacements(
  placedTiles: PlacedTile[],
  territories: Record<string, ComputedTerritory>,
  tileId: string,
  playerId: string,
  regionUnits: Record<string, Record<string, number>> = {},
  regionWarchief: Record<string, Record<string, number>> = {},
  options?: { requirePlayerOpenEdge?: boolean; blockedSources?: Set<string> },
): PlacedTile[] {
  const def = TILES[tileId];
  if (!def) return [];
  const requirePlayerOpenEdge = options?.requirePlayerOpenEdge ?? true;

  const occupied = new Set<string>();
  const existingEdges = new Map<string, { outerBorder?: BorderType; regionKey: string }>();
  const existingWallCorners = new Set<string>();
  const playerOpenEdges = new Set<string>();

  const playerTerritories = new Set(
    Object.values(territories)
      .filter(
        (t) =>
          !options?.blockedSources?.has(t.id) && !t.isClosed &&
          ((t.units[playerId] ?? 0) > 0 || (t.warchief[playerId] ?? 0) > 0),
      )
      .map((t) => t.id),
  );

  // Build map from regionKey -> territoryId
  const rkToTid = new Map<string, string>();
  for (const t of Object.values(territories)) {
    for (const rk of t.memberRegions) rkToTid.set(rk, t.id);
  }

  placedTiles.forEach((pt, idx) => {
    const pdef = TILES[pt.tileId]!;
    for (const c of pdef.cells) {
      const rc = rotateCell(c, pdef, pt.rotation);
      occupied.add(cellKey({ x: pt.x + rc.x, y: pt.y + rc.y }));
    }
    for (const cp of getLocalBorderCornerEndpoints(pdef)) {
      const rp = rotateCornerPoint(cp, pdef, pt.rotation);
      existingWallCorners.add(`${pt.x + rp.x},${pt.y + rp.y}`);
    }
    for (const edge of pdef.edges) {
      const rc = rotateCell(edge.cell, pdef, pt.rotation);
      const rdir = rotateDir(edge.dir, pt.rotation);
      const rk = regionKey(pt.tileId, idx, edge.regionId);
      existingEdges.set(`${pt.x + rc.x},${pt.y + rc.y}:${rdir}`, {
        outerBorder: edge.outerBorder,
        regionKey: rk,
      });

      if (edge.outerBorder) {
        const cx = pt.x + rc.x;
        const cy = pt.y + rc.y;
        const ends: Array<[number, number]> =
          rdir === 'N'
            ? [[cx, cy], [cx + 1, cy]]
            : rdir === 'S'
              ? [[cx, cy + 1], [cx + 1, cy + 1]]
              : rdir === 'W'
                ? [[cx, cy], [cx, cy + 1]]
                : [[cx + 1, cy], [cx + 1, cy + 1]];
        for (const [ex, ey] of ends) existingWallCorners.add(`${ex},${ey}`);
        continue;
      }
      const tid = rkToTid.get(rk);
      if (!tid || !playerTerritories.has(tid)) continue;
      const d = DIR_DELTA[rdir];
      const targetCell = { x: pt.x + rc.x + d.x, y: pt.y + rc.y + d.y };
      playerOpenEdges.add(`${cellKey(targetCell)}:${OPPOSITE_DIR[rdir]}`);
    }
  });

  // Strict IRL rule: during Explore, you may ONLY expand from an open edge of a territory YOU occupy!
  // Never fall back to exploring on the opposite side of the board next to another player.
  const allowAnyEdge = !requirePlayerOpenEdge;
  const candidateAnchors = new Set<string>();
  for (const ck of occupied) {
    const [cx, cy] = ck.split(',').map(Number) as [number, number];
    for (const dir of DIR_ORDER) {
      const d = DIR_DELTA[dir];
      const nx = cx + d.x;
      const ny = cy + d.y;
      if (!occupied.has(`${nx},${ny}`)) {
        candidateAnchors.add(`${nx},${ny}`);
      }
    }
  }

  const rotations: Rotation[] = [0, 90, 180, 270];
  const valid: PlacedTile[] = [];
  const seen = new Set<string>();

  for (const rot of rotations) {
    const rotCells = def.cells.map((c) => rotateCell(c, def, rot));
    for (const anchorStr of candidateAnchors) {
      const [ax, ay] = anchorStr.split(',').map(Number) as [number, number];
      for (const rc of rotCells) {
        const px = ax - rc.x;
        const py = ay - rc.y;
        const pKey = `${px},${py},${rot}`;
        if (seen.has(pKey)) continue;
        seen.add(pKey);

        const placedCells = rotCells.map((c) => ({ x: px + c.x, y: py + c.y }));
        if (placedCells.some((c) => occupied.has(cellKey(c)))) continue;

        let connectsToPlayer = false;
        let connectsToAny = false;
        let borderMismatch = false;

        for (const edge of def.edges) {
          const erc = rotateCell(edge.cell, def, rot);
          const edir = rotateDir(edge.dir, rot);
          const worldKey = `${px + erc.x},${py + erc.y}:${edir}`;
          if (playerOpenEdges.has(worldKey)) connectsToPlayer = true;
          const d = DIR_DELTA[edir];
          const oppKey = `${px + erc.x + d.x},${py + erc.y + d.y}:${OPPOSITE_DIR[edir]}`;
          const neighborEdge = existingEdges.get(oppKey);
          if (neighborEdge) {
            connectsToAny = true;
            // Official border rule:
            // - A candidate tile's own `outerBorder` cannot slam onto an existing neighbor's open edge
            //   unless both endpoints connect cleanly to existing walls (sealing a corner pocket).
            // - An open edge on the candidate tile MAY sit beside an already-placed neighbor's `outerBorder`
            //   (like Elder Grove): the existing printed wall cleanly separates the two territories.
            const aIsBorder = Boolean(edge.outerBorder);
            const bIsBorder = Boolean(neighborEdge.outerBorder);
            if (aIsBorder && !bIsBorder) {
              const cx = px + erc.x;
              const cy = py + erc.y;
              const ends: Array<[number, number]> =
                edir === 'N'
                  ? [[cx, cy], [cx + 1, cy]]
                  : edir === 'S'
                    ? [[cx, cy + 1], [cx + 1, cy + 1]]
                    : edir === 'W'
                      ? [[cx, cy], [cx, cy + 1]]
                      : [[cx + 1, cy], [cx + 1, cy + 1]];
              const sealedByWalls = ends.every(([ex, ey]) => existingWallCorners.has(`${ex},${ey}`));
              if (!sealedByWalls) {
                borderMismatch = true;
                break;
              }
            }
          }
        }

        if (borderMismatch) continue;
        if (connectsToPlayer || (allowAnyEdge && connectsToAny)) {
          const candidatePlaced: PlacedTile = { tileId, x: px, y: py, rotation: rot };
          const simulated = recomputeTerritories(
            [...placedTiles, candidatePlaced],
            regionUnits,
            regionWarchief,
            [],
            [],
          );
          const createsIllegalCombat = Object.values(simulated).some((t) => {
            const owners = new Set([
              ...Object.keys(t.units).filter((p) => (t.units[p] ?? 0) > 0),
              ...Object.keys(t.warchief).filter((p) => (t.warchief[p] ?? 0) > 0),
            ]);
            return owners.size > 1;
          });
          if (!createsIllegalCombat && !createsDeadEndBorderCorner(placedTiles, candidatePlaced)) {
            valid.push(candidatePlaced);
          }
        }
      }
    }
  }

  return valid;
}

/**
 * Topology-driven dungeon generation.
 *
 * Pipeline (homotopy / graph 鈫?embedding 鈫?labels 鈫?terrain):
 * 1. **Sites** 鈥?place rooms as open disks with separation (no overlap).
 * 2. **1-skeleton** 鈥?Prim MST on room centers (connected, acyclic), then
 *    add a few proximity chords so 蟺鈧?is non-trivial (loops).
 * 3. **Roles by depth** 鈥?pick entrance on the spatial fringe; boss =
 *    graph-farthest room; shop / events / elites / chests by depth bands
 *    and branch vs critical-path membership. Normal fights are road ambushes.
 * 4. **Embed** 鈥?carve rooms + L-corridors along graph edges.
 * 5. **Terrain** 鈥?cliffs = outer boundary; ruined walls along critical
 *    corridors; river along a non-critical edge (side branch).
 *
 * Guarantees: walkable component contains entrance鈫抌oss; deterministic seed.
 */

import { mulberry32, pickInt, pickOne, type SeededRng } from '../run/path/rng';
import type { MapData, MapNode, MapNodeType } from './mapData';
import type { BlockType } from './mapRule';
import { registerMap } from './mapRegistry';

type Room = {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
};

type Edge = { a: number; b: number; weight: number };

export type GenerateDungeonOptions = {
  width?: number;
  height?: number;
  roomCount?: number;
  floor?: number;
  difficulty?: 'pilgrim' | 'delver' | 'nightmare';
  /** Reserved for deterministic callers that want to vary generation. */
  generationAttempt?: number;
};

// Keep the floor bounded so room/node topology, rather than empty canvas,
// determines exploration pacing.
const MIN_GENERATED_WIDTH = 25;
const MIN_GENERATED_HEIGHT = 17;

function idx(width: number, x: number, y: number): number {
  return y * width + x;
}

function inBounds(width: number, height: number, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < width && y < height;
}

function keyOf(x: number, y: number): string {
  return `${x},${y}`;
}

function dist2(a: Room, b: Room): number {
  const dx = a.cx - b.cx;
  const dy = a.cy - b.cy;
  return dx * dx + dy * dy;
}

function roomsOverlap(a: Room, b: Room, pad = 1): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

function tryPlaceRoom(
  rng: SeededRng,
  width: number,
  height: number,
  existing: Room[],
  nextId: number,
): Room | null {
  for (let attempt = 0; attempt < 50; attempt++) {
    const w = pickInt(rng, 3, 6);
    const h = pickInt(rng, 3, 5);
    const x = pickInt(rng, 1, width - w - 2);
    const y = pickInt(rng, 1, height - h - 2);
    const room: Room = {
      id: nextId,
      x,
      y,
      w,
      h,
      cx: x + Math.floor(w / 2),
      cy: y + Math.floor(h / 2),
    };
    if (existing.every((r) => !roomsOverlap(room, r))) {
      return room;
    }
  }
  return null;
}

function carveRoom(blocks: BlockType[], width: number, room: Room): void {
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      blocks[idx(width, x, y)] = 'road';
    }
  }
}

function carveHCorridor(
  blocks: BlockType[],
  width: number,
  x0: number,
  x1: number,
  y: number,
): void {
  const lo = Math.min(x0, x1);
  const hi = Math.max(x0, x1);
  for (let x = lo; x <= hi; x++) {
    blocks[idx(width, x, y)] = 'road';
  }
}

function carveVCorridor(
  blocks: BlockType[],
  width: number,
  y0: number,
  y1: number,
  x: number,
): void {
  const lo = Math.min(y0, y1);
  const hi = Math.max(y0, y1);
  for (let y = lo; y <= hi; y++) {
    blocks[idx(width, x, y)] = 'road';
  }
}

/** Collect cells along an L-corridor between room centers. */
function edgeCorridorCells(
  a: Room,
  b: Room,
  horizontalFirst: boolean,
  width?: number,
  height?: number,
): { x: number; y: number }[] {
  const cells: { x: number; y: number }[] = [];
  const push = (x: number, y: number) => {
    if (!cells.some((c) => c.x === x && c.y === y)) cells.push({ x, y });
  };
  // Relay links through short alternating segments. This keeps every sightline
  // readable without adding distance just to satisfy an action budget.
  const maxSegment = 2;
  let x = a.cx;
  let y = a.cy;
  let horizontal = horizontalFirst;
  push(x, y);
  while (x !== b.cx || y !== b.cy) {
    const canHorizontal = x !== b.cx;
    const canVertical = y !== b.cy;
    if ((horizontal && canHorizontal) || !canVertical) {
      const step = Math.min(maxSegment, Math.abs(b.cx - x));
      const direction = x < b.cx ? 1 : -1;
      for (let i = 0; i < step; i++) {
        x += direction;
        push(x, y);
      }
    } else {
      const step = Math.min(maxSegment, Math.abs(b.cy - y));
      const direction = y < b.cy ? 1 : -1;
      for (let i = 0; i < step; i++) {
        y += direction;
        push(x, y);
      }
    }
    horizontal = !horizontal;
  }
  return cells;
}

/** Prim MST on room centers 鈥?spanning tree of the floor. */
function buildMst(rooms: Room[]): Edge[] {
  if (rooms.length <= 1) return [];
  const n = rooms.length;
  const inTree = new Array<boolean>(n).fill(false);
  inTree[0] = true;
  const edges: Edge[] = [];
  for (let k = 0; k < n - 1; k++) {
    let best: Edge | null = null;
    for (let i = 0; i < n; i++) {
      if (!inTree[i]) continue;
      for (let j = 0; j < n; j++) {
        if (inTree[j]) continue;
        const weight = dist2(rooms[i]!, rooms[j]!);
        if (!best || weight < best.weight) {
          best = { a: i, b: j, weight };
        }
      }
    }
    if (!best) break;
    inTree[best.b] = true;
    edges.push(best);
  }
  return edges;
}

/**
 * Add chords between nearby rooms that are not already tree-adjacent,
 * creating controlled cycles (non-trivial fundamental group).
 */
function addChords(
  rooms: Room[],
  tree: Edge[],
  rng: SeededRng,
  maxChords: number,
): Edge[] {
  const linked = new Set<string>();
  for (const e of tree) {
    linked.add(`${Math.min(e.a, e.b)}:${Math.max(e.a, e.b)}`);
  }
  const candidates: Edge[] = [];
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const id = `${i}:${j}`;
      if (linked.has(id)) continue;
      const weight = dist2(rooms[i]!, rooms[j]!);
      candidates.push({ a: i, b: j, weight });
    }
  }
  candidates.sort((p, q) => p.weight - q.weight);
  const chords: Edge[] = [];
  const limit = Math.min(maxChords, candidates.length);
  for (let i = 0; i < candidates.length && chords.length < limit; i++) {
    const e = candidates[i]!;
    // Prefer short chords; accept with decreasing probability
    if (rng() < 0.55 - chords.length * 0.12) {
      chords.push(e);
      linked.add(`${e.a}:${e.b}`);
    }
  }
  return chords;
}

function buildAdj(n: number, edges: Edge[]): number[][] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const e of edges) {
    adj[e.a]!.push(e.b);
    adj[e.b]!.push(e.a);
  }
  return adj;
}

/** BFS distances + parent pointers from a root. */
function bfsFrom(
  adj: number[][],
  root: number,
): { dist: number[]; parent: number[] } {
  const n = adj.length;
  const dist = new Array<number>(n).fill(Infinity);
  const parent = new Array<number>(n).fill(-1);
  const q: number[] = [root];
  dist[root] = 0;
  while (q.length) {
    const u = q.shift()!;
    for (const v of adj[u]!) {
      if (dist[v]! < Infinity) continue;
      dist[v] = dist[u]! + 1;
      parent[v] = u;
      q.push(v);
    }
  }
  return { dist, parent };
}

/** Rooms on the unique BFS path root鈫抔oal (critical path). */
function pathNodes(parent: number[], goal: number): Set<number> {
  const path = new Set<number>();
  let cur = goal;
  while (cur >= 0) {
    path.add(cur);
    cur = parent[cur]!;
  }
  return path;
}

/** Tree edges along BFS parent chain (true critical-path 1-skeleton). */
function pathEdges(parent: number[], goal: number): { a: number; b: number }[] {
  const edges: { a: number; b: number }[] = [];
  let cur = goal;
  while (parent[cur]! >= 0) {
    const p = parent[cur]!;
    edges.push({ a: p, b: cur });
    cur = p;
  }
  return edges;
}

function fringeScore(room: Room, width: number, height: number): number {
  return Math.min(room.cx, room.cy, width - 1 - room.cx, height - 1 - room.cy);
}

function placeSpecial(
  blocks: BlockType[],
  width: number,
  cell: { x: number; y: number },
  type: MapNodeType,
  nodes: MapNode[],
): void {
  blocks[idx(width, cell.x, cell.y)] = type;
  nodes.push({ type, x: cell.x, y: cell.y });
}

function walkDistances(
  blocks: readonly BlockType[],
  width: number,
  height: number,
  start: { x: number; y: number },
): number[] {
  const distances = new Array<number>(width * height).fill(Infinity);
  const startIndex = idx(width, start.x, start.y);
  distances[startIndex] = 0;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head]!;
    const distance = distances[idx(width, cell.x, cell.y)]!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const x = cell.x + dx;
      const y = cell.y + dy;
      if (!inBounds(width, height, x, y)) continue;
      const next = idx(width, x, y);
      if (distances[next] !== Infinity || !isOpenWalk(blocks[next]!)) continue;
      distances[next] = distance + 1;
      queue.push({ x, y });
    }
  }
  return distances;
}

function roomInteriorCells(room: Room): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      out.push({ x, y });
    }
  }
  return out;
}

function isOpenWalk(t: BlockType): boolean {
  return (
    t === 'road' ||
    t === 'river' ||
    t === 'venom' ||
    t === 'lava' ||
    t === 'battle' ||
    t === 'elite' ||
    t === 'event' ||
    t === 'shop' ||
    t === 'chest' ||
    t === 'entrance' ||
    t === 'exit' ||
    t === 'boss'
  );
}

/**
 * Cliff = outer face; other partitions replace interior walls by neighborhood:
 * energy @ entrance/boss, grate @ shop/branch, pillar @ junctions,
 * ruined/debris @ critical path, plain elsewhere.
 */
function applyTerrainTopology(
  blocks: BlockType[],
  width: number,
  height: number,
  rooms: Room[],
  tree: Edge[],
  criticalPathEdges: { a: number; b: number }[],
  edgeHorizFirst: Map<string, boolean>,
  rng: SeededRng,
  reserved: Set<string>,
): void {
  // --- Boundary cliffs (outer face) ---
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        if (blocks[idx(width, x, y)] === 'wall') {
          blocks[idx(width, x, y)] = 'cliff';
        }
      }
    }
  }

  const criticalCells = new Set<string>();
  for (const e of criticalPathEdges) {
    const ek = `${Math.min(e.a, e.b)}:${Math.max(e.a, e.b)}`;
    const horiz = edgeHorizFirst.get(ek) ?? true;
    for (const c of edgeCorridorCells(rooms[e.a]!, rooms[e.b]!, horiz, width, height)) {
      criticalCells.add(keyOf(c.x, c.y));
    }
    for (const c of roomInteriorCells(rooms[e.a]!)) {
      criticalCells.add(keyOf(c.x, c.y));
    }
    for (const c of roomInteriorCells(rooms[e.b]!)) {
      criticalCells.add(keyOf(c.x, c.y));
    }
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;

  const pickPartition = (ctx: {
    nearCritical: boolean;
    nearEntrance: boolean;
    nearBoss: boolean;
    nearShop: boolean;
    nearBattle: boolean;
    openNeighbors: number;
  }): BlockType => {
    const { nearCritical, nearEntrance, nearBoss, nearShop, nearBattle, openNeighbors } =
      ctx;
    // Gateways / force walls around run anchors
    if (nearBoss || nearEntrance) {
      const r = rng();
      if (r < 0.4) return 'wall_energy';
      if (r < 0.62) return 'wall_pillar';
      if (r < 0.78) return 'wall_ruined';
      return 'wall';
    }
    if (nearShop) {
      const r = rng();
      if (r < 0.55) return 'wall_grate';
      if (r < 0.75) return 'wall_pillar';
      return 'wall';
    }
    // Corridor junctions 鈫?structural ribs
    if (openNeighbors >= 3 && rng() < 0.55) return 'wall_pillar';
    if (nearCritical) {
      const r = rng();
      if (r < 0.32) return 'wall_ruined';
      if (r < 0.52) return 'wall_debris';
      if (r < 0.68) return 'wall_pillar';
      if (r < 0.8) return 'wall_grate';
      return 'wall';
    }
    if (nearBattle) {
      const r = rng();
      if (r < 0.4) return 'wall_debris';
      if (r < 0.6) return 'wall_ruined';
      return 'wall';
    }
    const r = rng();
    if (r < 0.1) return 'wall_grate';
    if (r < 0.18) return 'wall_ruined';
    if (r < 0.26) return 'wall_pillar';
    return 'wall';
  };

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = idx(width, x, y);
      if (blocks[i] !== 'wall') continue;
      let nearOpen = false;
      let nearCritical = false;
      let nearEntrance = false;
      let nearBoss = false;
      let nearShop = false;
      let nearBattle = false;
      let openNeighbors = 0;
      for (const [dx, dy] of dirs) {
        const nx = x + dx;
        const ny = y + dy;
        const t = blocks[idx(width, nx, ny)]!;
        if (isOpenWalk(t) || t === 'river') {
          nearOpen = true;
          openNeighbors += 1;
        }
        if (criticalCells.has(keyOf(nx, ny))) nearCritical = true;
        if (t === 'entrance') nearEntrance = true;
        if (t === 'boss' || t === 'exit') nearBoss = true;
        if (t === 'shop') nearShop = true;
        if (t === 'battle' || t === 'elite') nearBattle = true;
      }
      if (!nearOpen) continue;
      blocks[i] = pickPartition({
        nearCritical,
        nearEntrance,
        nearBoss,
        nearShop,
        nearBattle,
        openNeighbors,
      });
    }
  }

  // --- River on a non-critical tree edge (side branch) ---
  const criticalEdgeKeys = new Set(
    criticalPathEdges.map(
      (e) => `${Math.min(e.a, e.b)}:${Math.max(e.a, e.b)}`,
    ),
  );
  const sideEdges = tree.filter(
    (e) => !criticalEdgeKeys.has(`${Math.min(e.a, e.b)}:${Math.max(e.a, e.b)}`),
  );
  const pool = sideEdges.length > 0 ? sideEdges : tree;
  if (pool.length === 0) return;
  const riverEdge = pickOne(rng, pool);
  const ek = `${Math.min(riverEdge.a, riverEdge.b)}:${Math.max(riverEdge.a, riverEdge.b)}`;
  const horiz = edgeHorizFirst.get(ek) ?? true;
  const corridor = edgeCorridorCells(
    rooms[riverEdge.a]!,
    rooms[riverEdge.b]!,
    horiz,
    width,
    height,
  );
  for (const c of corridor) {
    if (reserved.has(keyOf(c.x, c.y))) continue;
    const t = blocks[idx(width, c.x, c.y)]!;
    if (t === 'road') blocks[idx(width, c.x, c.y)] = 'river';
  }
}

/** Hazard pockets stay off reserved anchors but remain walkable side risks. */
function applyHazardPockets(
  blocks: BlockType[],
  width: number,
  height: number,
  rng: SeededRng,
  reserved: Set<string>,
  safeRoute: Set<string> = new Set(),
  difficulty: GenerateDungeonOptions['difficulty'] = 'delver',
): void {
  const candidates = (): { x: number; y: number }[] => {
    const cells: { x: number; y: number }[] = [];
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        if (blocks[idx(width, x, y)] !== 'road') continue;
        if (reserved.has(keyOf(x, y)) || safeRoute.has(keyOf(x, y))) continue;
        cells.push({ x, y });
      }
    }
    return cells;
  };
  const pocketCount = difficulty === 'nightmare' ? 5 : difficulty === 'pilgrim' ? 2 : 3;
  for (let pocket = 0; pocket < pocketCount; pocket++) {
    const type = (pocket % 2 === 0 ? 'venom' : 'lava') as 'venom' | 'lava';
    const pool = candidates();
    if (pool.length === 0) return;
    const first = pickOne(rng, pool);
    blocks[idx(width, first.x, first.y)] = type;
    // A small 1鈥? tile pocket makes terrain legible without sealing routes.
    if (rng() < (difficulty === 'nightmare' ? 0.8 : 0.6)) {
      const near = candidates().filter(
        (c) => Math.abs(c.x - first.x) + Math.abs(c.y - first.y) === 1,
      );
      if (near.length) {
        const second = pickOne(rng, near);
        blocks[idx(width, second.x, second.y)] = type;
      }
    }
  }
}

function pickInRoom(
  room: Room,
  reserved: Set<string>,
  rng: SeededRng,
  preferCenter = false,
): { x: number; y: number } | null {
  const cells = roomInteriorCells(room).filter(
    (c) => !reserved.has(keyOf(c.x, c.y)),
  );
  if (cells.length === 0) return null;
  if (preferCenter) {
    cells.sort(
      (p, q) =>
        Math.abs(p.x - room.cx) +
        Math.abs(p.y - room.cy) -
        (Math.abs(q.x - room.cx) + Math.abs(q.y - room.cy)),
    );
    return cells[0]!;
  }
  return pickOne(rng, cells);
}

// Optional content is a traversal cadence, not merely a room decoration.
// Keep the next point a few real steps away, but close enough to prevent a
// low-decision march across the compact floor.
const POI_MIN_WALK_STEPS = 2;
const POI_MAX_WALK_STEPS = 14;

function pickPacedPoi(
  blocks: readonly BlockType[],
  width: number,
  height: number,
  rooms: readonly Room[],
  reserved: Set<string>,
  anchors: readonly { x: number; y: number }[],
  rng: SeededRng,
  preferCenter = false,
): { x: number; y: number } | null {
  const distanceMaps = anchors.map((anchor) => walkDistances(blocks, width, height, anchor));
  const seen = new Set<string>();
  const candidates = rooms.flatMap((room) => roomInteriorCells(room).map((cell) => ({ cell, room }))).filter(({ cell }) => {
    const key = keyOf(cell.x, cell.y);
    if (seen.has(key)) return false;
    seen.add(key);
    return !reserved.has(key) && blocks[idx(width, cell.x, cell.y)] === 'road';
  }).map(({ cell, room }) => ({
    cell,
    room,
    nearest: Math.min(...distanceMaps.map((distances) => distances[idx(width, cell.x, cell.y)]!)),
  }));
  const paced = candidates.filter(({ nearest }) => nearest >= POI_MIN_WALK_STEPS && nearest <= POI_MAX_WALK_STEPS);
  if (paced.length === 0) return null;
  if (preferCenter) {
    paced.sort((a, b) => (
      Math.abs(a.cell.x - a.room.cx) + Math.abs(a.cell.y - a.room.cy)
    ) - (
      Math.abs(b.cell.x - b.room.cx) + Math.abs(b.cell.y - b.room.cy)
    ));
    return paced[0]!.cell;
  }
  return pickOne(rng, paced).cell;
}

/**
 * Seeded DRPG floor from room-graph topology.
 * Exit clears the run; boss also clears after draft (`clearsRunOnBoss`).
 */
export function generateDungeonMap(
  seed: number,
  options: GenerateDungeonOptions = {},
): MapData {
  const width = Math.max(options.width ?? MIN_GENERATED_WIDTH, MIN_GENERATED_WIDTH);
  const height = Math.max(options.height ?? MIN_GENERATED_HEIGHT, MIN_GENERATED_HEIGHT);
  const floor = options.floor ?? 1;
  const rng = mulberry32((seed ^ (floor * 0x9e3779b9)) >>> 0);
  // A denser site graph gives the player a decision or a readable landmark
  // every few corridor segments instead of making distance feel like walking
  // through blank space. Explicit roomCount remains available for tests/tools.
  const targetRooms = Math.min(8, Math.max(5, options.roomCount ?? pickInt(rng, 6, 8)));

  // 鈥斺€?1. Sites 鈥斺€?
  const rooms: Room[] = [];
  for (let i = 0; i < targetRooms; i++) {
    const room = tryPlaceRoom(rng, width, height, rooms, rooms.length);
    if (!room) break;
    rooms.push(room);
  }
  if (rooms.length < 2) {
    rooms.length = 0;
    rooms.push({
      id: 0,
      x: 2,
      y: 2,
      w: Math.min(6, width - 4),
      h: Math.min(5, height - 4),
      cx: 2 + Math.floor(Math.min(6, width - 4) / 2),
      cy: 2 + Math.floor(Math.min(5, height - 4) / 2),
    });
    rooms.push({
      id: 1,
      x: Math.max(2, width - 8),
      y: Math.max(2, height - 7),
      w: Math.min(6, width - 4),
      h: Math.min(5, height - 4),
      cx: 0,
      cy: 0,
    });
    const r1 = rooms[1]!;
    r1.cx = r1.x + Math.floor(r1.w / 2);
    r1.cy = r1.y + Math.floor(r1.h / 2);
  }

  // 鈥斺€?2. 1-skeleton: MST + chords 鈥斺€?
  const tree = buildMst(rooms);
  const chordCount = rooms.length >= 5 ? pickInt(rng, 1, 2) : rooms.length >= 4 ? 1 : 0;
  const chords = addChords(rooms, tree, rng, chordCount);
  const allEdges = [...tree, ...chords];
  const adj = buildAdj(rooms.length, allEdges);

  // 鈥斺€?3. Roles by depth 鈥斺€?
  // Entrance: room closest to map fringe (approach from outside).
  let entranceId = 0;
  let bestFringe = Infinity;
  for (const r of rooms) {
    const s = fringeScore(r, width, height);
    if (s < bestFringe) {
      bestFringe = s;
      entranceId = r.id;
    }
  }
  const { dist, parent } = bfsFrom(adj, entranceId);
  let bossId = entranceId;
  let bestDepth = -1;
  for (let i = 0; i < rooms.length; i++) {
    const d = dist[i]!;
    if (d < Infinity && d > bestDepth) {
      bestDepth = d;
      bossId = i;
    }
  }
  // If graph somehow broken, fall back to farthest Euclidean from entrance
  if (bossId === entranceId && rooms.length > 1) {
    let far = -1;
    for (const r of rooms) {
      if (r.id === entranceId) continue;
      const d = dist2(rooms[entranceId]!, r);
      if (d > far) {
        far = d;
        bossId = r.id;
      }
    }
  }

  const criticalRooms = pathNodes(parent, bossId);
  const criticalPathEdges = pathEdges(parent, bossId);
  const maxDepth = Math.max(0, ...dist.filter((d) => d < Infinity));

  // 鈥斺€?4. Embed 鈥斺€?
  const blocks: BlockType[] = Array.from(
    { length: width * height },
    () => 'wall' as BlockType,
  );
  const nodes: MapNode[] = [];
  for (const room of rooms) carveRoom(blocks, width, room);

  const edgeHorizFirst = new Map<string, boolean>();
  for (const e of allEdges) {
    const horiz = rng() < 0.5;
    const ek = `${Math.min(e.a, e.b)}:${Math.max(e.a, e.b)}`;
    edgeHorizFirst.set(ek, horiz);
    const a = rooms[e.a]!;
    const b = rooms[e.b]!;
    for (const c of edgeCorridorCells(a, b, horiz, width, height)) {
      blocks[idx(width, c.x, c.y)] = 'road';
    }
  }

  // 鈥斺€?5. Content labels 鈥斺€?
  const reserved = new Set<string>();
  const poiAnchors: { x: number; y: number }[] = [];
  const entranceRoom = rooms[entranceId]!;
  const bossRoom = rooms[bossId]!;

  placeSpecial(blocks, width, { x: entranceRoom.cx, y: entranceRoom.cy }, 'entrance', nodes);
  reserved.add(keyOf(entranceRoom.cx, entranceRoom.cy));
  poiAnchors.push({ x: entranceRoom.cx, y: entranceRoom.cy });

  placeSpecial(blocks, width, { x: bossRoom.cx, y: bossRoom.cy }, 'boss', nodes);
  reserved.add(keyOf(bossRoom.cx, bossRoom.cy));

  // Exit is selected from the actual carved topology, not from a distance
  // budget. It is simply a far reachable late-floor cell.
  const distancesFromEntrance = walkDistances(blocks, width, height, {
    x: entranceRoom.cx,
    y: entranceRoom.cy,
  });
  const exitCandidates: { x: number; y: number; distance: number }[] = [];
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const distance = distancesFromEntrance[idx(width, x, y)]!;
      if (distance < Infinity && isOpenWalk(blocks[idx(width, x, y)]!) && !reserved.has(keyOf(x, y))) {
        exitCandidates.push({ x, y, distance });
      }
    }
  }
  // Prefer the longest route so the exit remains a meaningful late-floor
  // destination while room/node placement controls the actual pacing.
  if (exitCandidates.length === 0) {
    // Deterministic safety net for unusual caller dimensions or future carving
    // changes: reconnect the two anchors with the same bounded relay router,
    // then select from the resulting reachable cells. This preserves the
    // minimum topology instead of returning a disconnected/random map.
    const fallbackEdge = edgeCorridorCells(
      entranceRoom,
      bossRoom,
      true,
      width,
      height,
    );
    for (const c of fallbackEdge) blocks[idx(width, c.x, c.y)] = 'road';
    const fallbackDistances = walkDistances(blocks, width, height, {
      x: entranceRoom.cx,
      y: entranceRoom.cy,
    });
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const distance = fallbackDistances[idx(width, x, y)]!;
        if (distance > 0 && distance < Infinity && isOpenWalk(blocks[idx(width, x, y)]!) && !reserved.has(keyOf(x, y))) {
          exitCandidates.push({ x, y, distance });
        }
      }
    }
    if (exitCandidates.length === 0) {
      throw new Error('Dungeon generation fallback could not place a reachable exit');
    }
  }
  // The floor is deliberately a compact 12-step base-budget world. Keep a
  // late destination, but never let the generated exit require a marathon;
  // optional branches remain available for the stamina/HP decision.
  const baseRouteBudget = 12;
  const budgetedExits = exitCandidates.filter((c) => c.distance <= baseRouteBudget);
  const longestExitDistance = Math.max(
    ...(budgetedExits.length > 0 ? budgetedExits : exitCandidates).map((c) => c.distance),
  );
  const exitCell = pickOne(
    rng,
    (budgetedExits.length > 0 ? budgetedExits : exitCandidates).filter(
      (c) => c.distance === longestExitDistance,
    ),
  );
  placeSpecial(blocks, width, exitCell, 'exit', nodes);
  reserved.add(keyOf(exitCell.x, exitCell.y));

  // Depth bands: early / mid / late (excluding entrance & boss rooms for clutter)
  const midRooms = rooms.filter((r) => {
    const d = dist[r.id]!;
    return (
      r.id !== entranceId &&
      r.id !== bossId &&
      d >= 1 &&
      d <= Math.max(1, maxDepth - 1)
    );
  });
  const branchRooms = midRooms.filter((r) => !criticalRooms.has(r.id));
  const pathRooms = midRooms.filter((r) => criticalRooms.has(r.id));

  // Shop: mid depth, prefer off critical path (safe pocket)
  const shopPool = branchRooms.length > 0 ? branchRooms : midRooms;
  if (shopPool.length > 0) {
    const cell = pickPacedPoi(blocks, width, height, shopPool, reserved, poiAnchors, rng, true)
      ?? pickPacedPoi(blocks, width, height, midRooms, reserved, poiAnchors, rng, true);
    if (cell) {
      placeSpecial(blocks, width, cell, 'shop', nodes);
      reserved.add(keyOf(cell.x, cell.y));
      poiAnchors.push(cell);
    }
  }

  // Elites: visible mid-tier fights (normal fights are road ambushes)
  const eliteTarget = pickInt(rng, 1, 2);
  const eliteRooms = [
    ...branchRooms,
    ...branchRooms,
    ...pathRooms,
  ];
  for (let i = 0; i < eliteTarget && eliteRooms.length > 0; i++) {
    const cell = pickPacedPoi(blocks, width, height, eliteRooms, reserved, poiAnchors, rng, false)
      ?? pickPacedPoi(blocks, width, height, midRooms, reserved, poiAnchors, rng, false);
    if (!cell) continue;
    placeSpecial(blocks, width, cell, 'elite', nodes);
    reserved.add(keyOf(cell.x, cell.y));
    poiAnchors.push(cell);
  }

  // One formal battle is a guaranteed cadence point, not an extra stamina
  // allowance. Prefer the critical path so a compact run contains a clear
  // decision/reward beat even when the player skips every side branch.
  const battlePool = pathRooms.length > 0 ? pathRooms : midRooms;
  const battleCell = pickPacedPoi(
    blocks,
    width,
    height,
    battlePool,
    reserved,
    poiAnchors,
    rng,
    false,
  ) ?? pickPacedPoi(blocks, width, height, rooms, reserved, poiAnchors, rng, false);
  if (battleCell) {
    placeSpecial(blocks, width, battleCell, 'battle', nodes);
    reserved.add(keyOf(battleCell.x, battleCell.y));
    poiAnchors.push(battleCell);
  }

  // Chests: branch leaves / off-path reward
  const chestPool = branchRooms.length > 0 ? branchRooms : midRooms;
  const chestCount = pickInt(rng, 1, 2);
  for (let i = 0; i < chestCount && chestPool.length > 0; i++) {
    const cell = pickPacedPoi(blocks, width, height, chestPool, reserved, poiAnchors, rng, false)
      ?? pickPacedPoi(blocks, width, height, midRooms, reserved, poiAnchors, rng, false);
    if (!cell) continue;
    placeSpecial(blocks, width, cell, 'chest', nodes);
    reserved.add(keyOf(cell.x, cell.y));
    poiAnchors.push(cell);
  }

  // Events: mid band
  const eventPool = midRooms.length > 0 ? midRooms : rooms.filter((r) => r.id !== entranceId);
  const eventCount = pickInt(rng, 1, 2);
  for (let i = 0; i < eventCount && eventPool.length > 0; i++) {
    const cell = pickPacedPoi(blocks, width, height, eventPool, reserved, poiAnchors, rng, false)
      ?? pickPacedPoi(blocks, width, height, rooms.filter((room) => room.id !== entranceId && room.id !== bossId), reserved, poiAnchors, rng, false);
    if (!cell) continue;
    placeSpecial(blocks, width, cell, 'event', nodes);
    reserved.add(keyOf(cell.x, cell.y));
    poiAnchors.push(cell);
  }

  // 鈥斺€?6. Terrain topology 鈥斺€?
  applyTerrainTopology(
    blocks,
    width,
    height,
    rooms,
    tree,
    criticalPathEdges,
    edgeHorizFirst,
    rng,
    reserved,
  );
  // Reserve one shortest route before adding hazards. This allows hazardous
  // shortcuts to form costly barriers without ever hard-locking the exit.
  const fromExit = walkDistances(blocks, width, height, exitCell);
  const safeRoute = new Set<string>();
  const shortest = distancesFromEntrance[idx(width, exitCell.x, exitCell.y)]!;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const fromStart = distancesFromEntrance[idx(width, x, y)]!;
      const toExit = fromExit[idx(width, x, y)]!;
      if (fromStart < Infinity && toExit < Infinity && fromStart + toExit === shortest) {
        safeRoute.add(keyOf(x, y));
      }
    }
  }
  applyHazardPockets(blocks, width, height, rng, reserved, safeRoute, options.difficulty);

  const id = `dungeon_${seed >>> 0}_f${floor}`;
  return {
    id,
    name: `Outlands · ${floor}F`,
    width,
    height,
    blocks,
    nodes,
    spawn: { x: entranceRoom.cx, y: entranceRoom.cy },
    repeatable: true,
    links: { clear: true },
    clearsRunOnBoss: true,
  };
}

/** Generate, register, and return a playable dungeon floor for this seed. */
export function prepareRunDungeon(
  seed: number,
  options?: GenerateDungeonOptions,
): MapData {
  const map = generateDungeonMap(seed, options);
  registerMap(map);
  return map;
}

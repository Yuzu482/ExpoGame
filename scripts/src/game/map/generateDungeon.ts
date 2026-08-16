/**
 * Topology-driven dungeon generation.
 *
 * Pipeline (homotopy / graph → embedding → labels → terrain):
 * 1. **Sites** — place rooms as open disks with separation (no overlap).
 * 2. **1-skeleton** — Prim MST on room centers (connected, acyclic), then
 *    add a few proximity chords so π₁ is non-trivial (loops).
 * 3. **Roles by depth** — pick entrance on the spatial fringe; boss =
 *    graph-farthest room; shop / events / elites / chests by depth bands
 *    and branch vs critical-path membership. Normal fights are road ambushes.
 * 4. **Embed** — carve rooms + L-corridors along graph edges.
 * 5. **Terrain** — cliffs = outer boundary; ruined walls along critical
 *    corridors; river along a non-critical edge (side branch).
 *
 * Guarantees: walkable component contains entrance→boss; deterministic seed.
 */

import { mulberry32, pickInt, pickOne, type SeededRng } from '../run/path/rng';
import type { MapData } from './mapData';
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
};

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
): { x: number; y: number }[] {
  const cells: { x: number; y: number }[] = [];
  const push = (x: number, y: number) => {
    if (!cells.some((c) => c.x === x && c.y === y)) cells.push({ x, y });
  };
  if (horizontalFirst) {
    const lo = Math.min(a.cx, b.cx);
    const hi = Math.max(a.cx, b.cx);
    for (let x = lo; x <= hi; x++) push(x, a.cy);
    const vlo = Math.min(a.cy, b.cy);
    const vhi = Math.max(a.cy, b.cy);
    for (let y = vlo; y <= vhi; y++) push(b.cx, y);
  } else {
    const vlo = Math.min(a.cy, b.cy);
    const vhi = Math.max(a.cy, b.cy);
    for (let y = vlo; y <= vhi; y++) push(a.cx, y);
    const lo = Math.min(a.cx, b.cx);
    const hi = Math.max(a.cx, b.cx);
    for (let x = lo; x <= hi; x++) push(x, b.cy);
  }
  return cells;
}

/** Prim MST on room centers — spanning tree of the floor. */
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

/** Rooms on the unique BFS path root→goal (critical path). */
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
  type: BlockType,
): void {
  blocks[idx(width, cell.x, cell.y)] = type;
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
    for (const c of edgeCorridorCells(rooms[e.a]!, rooms[e.b]!, horiz)) {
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
    // Corridor junctions → structural ribs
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
  );
  for (const c of corridor) {
    if (reserved.has(keyOf(c.x, c.y))) continue;
    const t = blocks[idx(width, c.x, c.y)]!;
    if (t === 'road') blocks[idx(width, c.x, c.y)] = 'river';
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

/**
 * Seeded DRPG floor from room-graph topology.
 * Exit clears the run; boss also clears after draft (`clearsRunOnBoss`).
 */
export function generateDungeonMap(
  seed: number,
  options: GenerateDungeonOptions = {},
): MapData {
  const width = options.width ?? 21;
  const height = options.height ?? 15;
  const floor = options.floor ?? 1;
  const rng = mulberry32((seed ^ (floor * 0x9e3779b9)) >>> 0);
  const targetRooms = options.roomCount ?? pickInt(rng, 5, 8);

  // —— 1. Sites ——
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

  // —— 2. 1-skeleton: MST + chords ——
  const tree = buildMst(rooms);
  const chordCount = rooms.length >= 5 ? pickInt(rng, 1, 2) : rooms.length >= 4 ? 1 : 0;
  const chords = addChords(rooms, tree, rng, chordCount);
  const allEdges = [...tree, ...chords];
  const adj = buildAdj(rooms.length, allEdges);

  // —— 3. Roles by depth ——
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

  // —— 4. Embed ——
  const blocks: BlockType[] = Array.from(
    { length: width * height },
    () => 'wall' as BlockType,
  );
  for (const room of rooms) carveRoom(blocks, width, room);

  const edgeHorizFirst = new Map<string, boolean>();
  for (const e of allEdges) {
    const horiz = rng() < 0.5;
    const ek = `${Math.min(e.a, e.b)}:${Math.max(e.a, e.b)}`;
    edgeHorizFirst.set(ek, horiz);
    const a = rooms[e.a]!;
    const b = rooms[e.b]!;
    if (horiz) {
      carveHCorridor(blocks, width, a.cx, b.cx, a.cy);
      carveVCorridor(blocks, width, a.cy, b.cy, b.cx);
    } else {
      carveVCorridor(blocks, width, a.cy, b.cy, a.cx);
      carveHCorridor(blocks, width, a.cx, b.cx, b.cy);
    }
  }

  // —— 5. Content labels ——
  const reserved = new Set<string>();
  const entranceRoom = rooms[entranceId]!;
  const bossRoom = rooms[bossId]!;

  placeSpecial(blocks, width, { x: entranceRoom.cx, y: entranceRoom.cy }, 'entrance');
  reserved.add(keyOf(entranceRoom.cx, entranceRoom.cy));

  placeSpecial(blocks, width, { x: bossRoom.cx, y: bossRoom.cy }, 'boss');
  reserved.add(keyOf(bossRoom.cx, bossRoom.cy));

  const exitCandidates = [
    { x: bossRoom.cx + 1, y: bossRoom.cy },
    { x: bossRoom.cx - 1, y: bossRoom.cy },
    { x: bossRoom.cx, y: bossRoom.cy + 1 },
    { x: bossRoom.cx, y: bossRoom.cy - 1 },
  ].filter(
    (c) =>
      inBounds(width, height, c.x, c.y) &&
      isOpenWalk(blocks[idx(width, c.x, c.y)]!) &&
      !reserved.has(keyOf(c.x, c.y)),
  );
  const exitCell =
    exitCandidates.length > 0
      ? pickOne(rng, exitCandidates)
      : { x: bossRoom.cx, y: bossRoom.cy };
  if (!reserved.has(keyOf(exitCell.x, exitCell.y))) {
    placeSpecial(blocks, width, exitCell, 'exit');
    reserved.add(keyOf(exitCell.x, exitCell.y));
  }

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
    const shopRoom = pickOne(rng, shopPool);
    const cell = pickInRoom(shopRoom, reserved, rng, true);
    if (cell) {
      placeSpecial(blocks, width, cell, 'shop');
      reserved.add(keyOf(cell.x, cell.y));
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
    const room = pickOne(rng, eliteRooms);
    const cell = pickInRoom(room, reserved, rng, false);
    if (!cell) continue;
    placeSpecial(blocks, width, cell, 'elite');
    reserved.add(keyOf(cell.x, cell.y));
  }

  // Chests: branch leaves / off-path reward
  const chestPool = branchRooms.length > 0 ? branchRooms : midRooms;
  const chestCount = pickInt(rng, 1, 2);
  for (let i = 0; i < chestCount && chestPool.length > 0; i++) {
    const room = pickOne(rng, chestPool);
    const cell = pickInRoom(room, reserved, rng, false);
    if (!cell) continue;
    placeSpecial(blocks, width, cell, 'chest');
    reserved.add(keyOf(cell.x, cell.y));
  }

  // Events: mid band
  const eventPool = midRooms.length > 0 ? midRooms : rooms.filter((r) => r.id !== entranceId);
  const eventCount = pickInt(rng, 1, 2);
  for (let i = 0; i < eventCount && eventPool.length > 0; i++) {
    const room = pickOne(rng, eventPool);
    const cell = pickInRoom(room, reserved, rng, false);
    if (!cell) continue;
    placeSpecial(blocks, width, cell, 'event');
    reserved.add(keyOf(cell.x, cell.y));
  }

  // —— 6. Terrain topology ——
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

  const id = `dungeon_${seed >>> 0}_f${floor}`;
  return {
    id,
    name: `外域地牢 · ${floor}F`,
    width,
    height,
    blocks,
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

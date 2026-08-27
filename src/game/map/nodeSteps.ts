import type { MapData, MapNode } from './mapData';
import { canWalk } from './mapRule';
import { getBlockAt, inBounds } from '../player/behaviours/movement';
import type { Position } from '../player/behaviours/movement';

/**
 * Walkable-path distance (grid steps) from `start` to every node in
 * `nodes`, via one multi-target BFS. The node under the player (already
 * reached) is skipped. Unreachable nodes are absent from the result.
 */
export function stepsToNodes(
  map: MapData,
  start: Position,
  nodes: readonly MapNode[],
): Map<MapNode, number> {
  const result = new Map<MapNode, number>();
  if (nodes.length === 0 || !inBounds(map, start.x, start.y)) return result;

  const total = map.width * map.height;
  const distances = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const startIndex = start.y * map.width + start.x;
  distances[startIndex] = 0;
  queue[tail++] = startIndex;

  const targets = new Map<number, MapNode[]>();
  for (const node of nodes) {
    const nodeIndex = node.y * map.width + node.x;
    if (nodeIndex === startIndex) continue;
    const list = targets.get(nodeIndex);
    if (list) list.push(node);
    else targets.set(nodeIndex, [node]);
  }

  while (head < tail) {
    const index = queue[head++];
    const distance = distances[index]!;
    const here = targets.get(index);
    if (here) {
      for (const node of here) result.set(node, distance);
    }
    const x = index % map.width;
    const y = Math.floor(index / map.width);
    const neighbors = [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as const;
    for (const [nx, ny] of neighbors) {
      if (!inBounds(map, nx, ny)) continue;
      const nextIndex = ny * map.width + nx;
      if (distances[nextIndex] >= 0) continue;
      if (!canWalk(getBlockAt(map, nx, ny))) continue;
      distances[nextIndex] = distance + 1;
      queue[tail++] = nextIndex;
    }
  }

  return result;
}

import type { MapData } from '../../game/map/mapData';
import type { BlockType } from '../../game/map/mapRule';
import { getBlockAt, inBounds } from '../../game/player/behaviours/movement';

/**
 * Wall accent ids packed into column A (with side bit).
 * Derived from walkable neighbors of the hit solid — special rooms tint adjacent walls.
 */
export const WALL_ACCENT = {
  plain: 0,
  entrance: 1,
  exit: 2,
  shop: 3,
  event: 4,
  battle: 5,
  chest: 6,
  boss: 7,
} as const;

export type WallAccentId = (typeof WALL_ACCENT)[keyof typeof WALL_ACCENT];

const ACCENT_PRIORITY: { type: BlockType; id: WallAccentId }[] = [
  { type: 'boss', id: WALL_ACCENT.boss },
  { type: 'exit', id: WALL_ACCENT.exit },
  { type: 'entrance', id: WALL_ACCENT.entrance },
  { type: 'shop', id: WALL_ACCENT.shop },
  { type: 'chest', id: WALL_ACCENT.chest },
  { type: 'battle', id: WALL_ACCENT.battle },
  { type: 'elite', id: WALL_ACCENT.battle },
  { type: 'event', id: WALL_ACCENT.event },
];

/** Highest-priority special tile among 4-neighbors of a solid cell. */
export function wallAccentAt(map: MapData, mapX: number, mapY: number): WallAccentId {
  let best: WallAccentId = WALL_ACCENT.plain;
  let bestRank = ACCENT_PRIORITY.length;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  for (const [dx, dy] of dirs) {
    const x = mapX + dx;
    const y = mapY + dy;
    if (!inBounds(map, x, y)) continue;
    const tile = getBlockAt(map, x, y);
    const rank = ACCENT_PRIORITY.findIndex((e) => e.type === tile);
    if (rank >= 0 && rank < bestRank) {
      bestRank = rank;
      best = ACCENT_PRIORITY[rank]!.id;
    }
  }
  return best;
}

import type { MapData } from '../../map/mapData';
import { dispatchEnter, dispatchExit } from '../../map/mapEvents';
import { canWalk, getBlockRule } from '../../map/mapRule';
import type { BlockType } from '../../map/mapRule';

export type Position = { x: number; y: number };

export type Direction = 'up' | 'down' | 'left' | 'right';

const DELTA: Record<Direction, Position> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export function inBounds(map: MapData, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.width && y < map.height;
}

export function blockIndex(map: MapData, x: number, y: number): number {
  return y * map.width + x;
}

export function getBlockAt(map: MapData, x: number, y: number): BlockType {
  return map.blocks[blockIndex(map, x, y)];
}

export type MoveResult = {
  position: Position;
  moved: boolean;
};

/**
 * Attempt a one-tile step. On success: leave-tile exit event, then enter-tile enter event.
 * Pure-ish: mutates nothing on MapData; caller keeps player position.
 */
export function tryMove(
  map: MapData,
  from: Position,
  direction: Direction,
): MoveResult {
  const { x: dx, y: dy } = DELTA[direction];
  const nx = from.x + dx;
  const ny = from.y + dy;

  if (!inBounds(map, nx, ny)) {
    return { position: from, moved: false };
  }

  const nextType = getBlockAt(map, nx, ny);
  if (!canWalk(nextType)) {
    return { position: from, moved: false };
  }

  const fromType = getBlockAt(map, from.x, from.y);
  const fromRule = getBlockRule(fromType);
  const nextRule = getBlockRule(nextType);

  dispatchExit(fromRule.onExit, {
    mapId: map.id,
    x: from.x,
    y: from.y,
  });

  dispatchEnter(nextRule.onEnter, {
    mapId: map.id,
    x: nx,
    y: ny,
  });

  return { position: { x: nx, y: ny }, moved: true };
}

/** Place the player on map.spawn (no enter event — call separately if needed). */
export function spawnPosition(map: MapData): Position {
  return { ...map.spawn };
}

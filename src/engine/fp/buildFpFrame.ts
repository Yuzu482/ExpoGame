import type { MapData } from '../../game/map/mapData';
import { canWalk, type BlockType } from '../../game/map/mapRule';
import {
  getBlockAt,
  inBounds,
  type Direction,
  type Position,
} from '../../game/player/behaviours/movement';

import { deltaOf, turnLeft, turnRight } from './facing';
import {
  FP_MAX_DEPTH,
  type FpDepthLayer,
  type FpFrame,
  type FpSight,
} from './types';

function sightAt(map: MapData, x: number, y: number): FpSight {
  if (!inBounds(map, x, y)) return { kind: 'void' };
  const tile = getBlockAt(map, x, y);
  if (!canWalk(tile)) return { kind: 'wall' };
  return { kind: 'open', tile };
}

function isSolid(map: MapData, x: number, y: number): boolean {
  const s = sightAt(map, x, y);
  return s.kind === 'wall' || s.kind === 'void';
}

/**
 * Build a first-person corridor frame from the DRPG grid.
 * Pure: no React, no RNG — safe to unit-test.
 */
export function buildFpFrame(
  map: MapData,
  position: Position,
  facing: Direction,
  maxDepth: number = FP_MAX_DEPTH,
): FpFrame {
  const forward = deltaOf(facing);
  const left = deltaOf(turnLeft(facing));
  const right = deltaOf(turnRight(facing));
  const layers: FpDepthLayer[] = [];

  for (let depth = 1; depth <= maxDepth; depth++) {
    const x = position.x + forward.x * depth;
    const y = position.y + forward.y * depth;
    const ahead = sightAt(map, x, y);

    if (ahead.kind === 'wall' || ahead.kind === 'void') {
      layers.push({
        depth,
        ahead,
        leftSolid: true,
        rightSolid: true,
      });
      break;
    }

    layers.push({
      depth,
      ahead,
      leftSolid: isSolid(map, x + left.x, y + left.y),
      rightSolid: isSolid(map, x + right.x, y + right.y),
    });
  }

  return {
    position: { ...position },
    facing,
    layers,
    maxDepth,
  };
}

/** Tile tint key for special floors in the view. */
export function tileAccent(tile: BlockType): string | null {
  switch (tile) {
    case 'battle':
      return '#5a3030';
    case 'elite':
      return '#6a2828';
    case 'boss':
      return '#5a3a20';
    case 'chest':
      return '#4a4a20';
    case 'shop':
      return '#3a4a3a';
    case 'event':
      return '#3a3a5a';
    case 'exit':
      return '#4a2a4a';
    case 'entrance':
      return '#2a4a4a';
    case 'river':
      return '#1a3a3c';
    case 'venom':
      return '#294a26';
    case 'lava':
      return '#6a2b18';
    default:
      return null;
  }
}

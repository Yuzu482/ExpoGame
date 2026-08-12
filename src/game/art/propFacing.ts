/**
 * Event prop facing + which of 4 planar faces the camera sees.
 *
 * Each prop is a cardboard box of 4 images: front / right / back / left.
 * Object stores an initial facing (Direction). Viewer position relative to
 * that facing picks the face whose outward normal points most toward the eye.
 */

import type { MapData } from '../../game/map/mapData';
import { canWalk } from '../../game/map/mapRule';
import {
  getBlockAt,
  inBounds,
  type Direction,
} from '../../game/player/behaviours/movement';

/** 0 front · 1 right · 2 back · 3 left (clockwise from object forward). */
export type PropFace = 0 | 1 | 2 | 3;

export const PROP_FACES = 4;

const FORWARD: Record<Direction, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const FACE_ORDER: Direction[] = ['down', 'right', 'up', 'left'];

/**
 * Stable initial facing for a prop cell.
 * Prefer facing a walkable neighbor (so approach sees the front);
 * else map override; else default `down`.
 */
export function resolvePropFacing(
  map: MapData,
  x: number,
  y: number,
): Direction {
  const override = map.propFacing?.[y * map.width + x];
  if (
    override === 'up' ||
    override === 'down' ||
    override === 'left' ||
    override === 'right'
  ) {
    return override;
  }

  for (const d of FACE_ORDER) {
    const f = FORWARD[d];
    const nx = x + f.x;
    const ny = y + f.y;
    if (!inBounds(map, nx, ny)) continue;
    if (canWalk(getBlockAt(map, nx, ny))) return d;
  }
  return 'down';
}

/**
 * Which face to draw: angle of (eye − object) in the object's local frame.
 * local +Y = object forward, +X = object right.
 */
export function propFaceTowardEye(
  eye: { x: number; y: number },
  obj: { x: number; y: number },
  facing: Direction,
): PropFace {
  const dx = eye.x - obj.x;
  const dy = eye.y - obj.y;
  const f = FORWARD[facing];
  const rx = -f.y;
  const ry = f.x;
  const forward = dx * f.x + dy * f.y;
  const right = dx * rx + dy * ry;
  const ang = Math.atan2(right, forward);
  const stepped = Math.round(ang / (Math.PI / 2));
  return ((((stepped % 4) + 4) % 4) as PropFace);
}

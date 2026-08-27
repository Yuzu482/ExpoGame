import type { MapData } from './mapData';
import { FP_MOBILE_FOV } from '../../engine/fp/mobilePolicy';
import { castRay } from '../../engine/fp/raycast';
import { facingAngle } from '../../engine/fp/mapTexel';
import type { Direction } from '../player/behaviours/movement';

/** Maximum depth, in cells, revealed by the first-person camera. */
export const FOG_VISION_RANGE = 6;
/** Coarse enough to remain cheap on mobile, dense enough to fill a 60° FOV. */
const FOG_VISION_RAYS = 21;

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function isCellRevealed(
  revealedCells: readonly string[],
  x: number,
  y: number,
): boolean {
  return revealedCells.includes(cellKey(x, y));
}

/**
 * Reveal exactly the cells sampled by the first-person camera. Rays stop at
 * their first solid hit, which reveals nearby boundaries without leaking the
 * room or corridor behind them.
 */
export function revealCellsInView(
  map: MapData,
  position: { x: number; y: number },
  facing: Direction,
  previous: readonly string[] = [],
  fov = FP_MOBILE_FOV,
  range = FOG_VISION_RANGE,
): string[] {
  const known = new Set(previous);
  const eye = { x: position.x + 0.5, y: position.y + 0.5 };
  known.add(cellKey(position.x, position.y));

  for (let i = 0; i < FOG_VISION_RAYS; i++) {
    const t = i / (FOG_VISION_RAYS - 1);
    const angle = facingAngle(facing) + (t - 0.5) * fov;
    const hit = castRay(map, eye, angle);
    const maxDist = Math.min(range, hit.dist + 0.08);
    for (let dist = 0.18; dist <= maxDist; dist += 0.18) {
      const x = Math.floor(eye.x + Math.cos(angle) * dist);
      const y = Math.floor(eye.y + Math.sin(angle) * dist);
      if (x < 0 || y < 0 || x >= map.width || y >= map.height) break;
      known.add(cellKey(x, y));
    }
  }
  return [...known];
}

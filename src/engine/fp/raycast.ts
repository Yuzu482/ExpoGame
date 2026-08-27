import type { MapData } from '../../game/map/mapData';
import { canWalk } from '../../game/map/mapRule';
import {
  getBlockAt,
  inBounds,
  type Direction,
  type Position,
} from '../../game/player/behaviours/movement';

import { facingAngle } from './mapTexel';
import { wallAccentAt, type WallAccentId } from './wallAccent';
import { wallMaterialOf, type WallMaterialId } from './wallMaterial';

export type RayHit = {
  /** Perpendicular wall distance (cells) — no fish-eye */
  dist: number;
  /** 0 = hit on X-side (NS wall), 1 = Y-side (EW wall) */
  side: 0 | 1;
  mapX: number;
  mapY: number;
  /** Horizontal wall UV ∈ [0,1) for panel alignment */
  wallU: number;
  /** Neighbor-room tint id */
  accent: WallAccentId;
  /** Hit solid material (plain / ruined / cliff) */
  material: WallMaterialId;
};

export type RayFrame = {
  angle: number;
  halfFov: number;
  hits: RayHit[];
};

const DEFAULT_FOV = Math.PI / 3;
const DEFAULT_LENS_WARP = 0.08;
const MAX_STEPS = 64;
/** Keep in sync with columnTexel.FP_NEAR_CLIP */
const NEAR_CLIP = 0.28;

function isSolid(map: MapData, x: number, y: number): boolean {
  if (!inBounds(map, x, y)) return true;
  return !canWalk(getBlockAt(map, x, y));
}

/**
 * DDA cast along an explicit direction vector (Lodev-style).
 *
 * Important: do **not** normalize `dir` before the perp-distance formula.
 * Camera-plane rays (`dir + plane * cameraX`) must keep their length so
 * `(map - origin) / rayDir` yields distance to the **camera plane** (no fish-eye).
 */
export function castRayDir(
  map: MapData,
  origin: { x: number; y: number },
  dirX: number,
  dirY: number,
): RayHit {
  const rdx = Math.abs(dirX) < 1e-8 ? (dirX < 0 ? -1e-8 : 1e-8) : dirX;
  const rdy = Math.abs(dirY) < 1e-8 ? (dirY < 0 ? -1e-8 : 1e-8) : dirY;

  let mapX = Math.floor(origin.x);
  let mapY = Math.floor(origin.y);

  const deltaDistX = Math.abs(1 / rdx);
  const deltaDistY = Math.abs(1 / rdy);

  const stepX = rdx < 0 ? -1 : 1;
  const stepY = rdy < 0 ? -1 : 1;

  let sideDistX =
    rdx < 0
      ? (origin.x - mapX) * deltaDistX
      : (mapX + 1 - origin.x) * deltaDistX;
  let sideDistY =
    rdy < 0
      ? (origin.y - mapY) * deltaDistY
      : (mapY + 1 - origin.y) * deltaDistY;

  let side: 0 | 1 = 0;
  for (let i = 0; i < MAX_STEPS; i++) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaDistX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaDistY;
      mapY += stepY;
      side = 1;
    }
    if (isSolid(map, mapX, mapY)) break;
  }

  const dist =
    side === 0
      ? (mapX - origin.x + (1 - stepX) / 2) / rdx
      : (mapY - origin.y + (1 - stepY) / 2) / rdy;
  const perp = Math.max(NEAR_CLIP, Math.abs(dist));

  let wallX =
    side === 0 ? origin.y + perp * rdy : origin.x + perp * rdx;
  wallX -= Math.floor(wallX);

  const hitTile = inBounds(map, mapX, mapY)
    ? getBlockAt(map, mapX, mapY)
    : 'wall';

  return {
    dist: perp,
    side,
    mapX,
    mapY,
    wallU: wallX,
    accent: wallAccentAt(map, mapX, mapY),
    material: wallMaterialOf(hitTile),
  };
}

/** Angle-based cast (tests / simple tools). */
export function castRay(
  map: MapData,
  origin: { x: number; y: number },
  angle: number,
): RayHit {
  return castRayDir(map, origin, Math.cos(angle), Math.sin(angle));
}

/**
 * Cast a fan from a continuous eye + angle (for step/turn tweens).
 */
export function buildRayFrameAt(
  map: MapData,
  origin: { x: number; y: number },
  angle: number,
  rayCount = 160,
  fov = DEFAULT_FOV,
  lensWarp = DEFAULT_LENS_WARP,
): RayFrame {
  const halfFov = fov / 2;
  const warp = Math.min(1, Math.max(0, lensWarp));

  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const planeScale = Math.tan(halfFov);
  const planeX = -dirY * planeScale;
  const planeY = dirX * planeScale;

  const hits: RayHit[] = [];
  for (let i = 0; i < rayCount; i++) {
    const cameraX = rayCount === 1 ? 0 : (2 * i) / (rayCount - 1) - 1;
    const rayDirX = dirX + planeX * cameraX;
    const rayDirY = dirY + planeY * cameraX;
    const hit = castRayDir(map, origin, rayDirX, rayDirY);
    const rayLen = Math.hypot(rayDirX, rayDirY) || 1;
    const geo = Math.max(NEAR_CLIP, hit.dist);
    // Keep near-wall projection rectilinear. Reintroduce only a mild
    // wide-angle character after the camera has cleared the wall.
    const warpFade = smoothstep(0.9, 1.8, geo);
    const dist = geo * (1 + warp * warpFade * (rayLen - 1));
    hits.push({ ...hit, dist: Math.max(NEAR_CLIP, dist) });
  }

  return { angle, halfFov, hits };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Cast a fan using a camera plane (Wolfenstein / Doom column projection).
 * @param lensWarp 0 = rectilinear perp distance; 1 = full fish-eye (euclidean).
 */
export function buildRayFrame(
  map: MapData,
  position: Position,
  facing: Direction,
  rayCount = 160,
  fov = DEFAULT_FOV,
  lensWarp = DEFAULT_LENS_WARP,
): RayFrame {
  return buildRayFrameAt(
    map,
    { x: position.x + 0.5, y: position.y + 0.5 },
    facingAngle(facing),
    rayCount,
    fov,
    lensWarp,
  );
}

/** Camera basis matching `buildRayFrameAt` (for GPU floor cast). */
export function cameraBasis(
  angle: number,
  fov: number,
): { dirX: number; dirY: number; planeX: number; planeY: number } {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const planeScale = Math.tan(fov / 2);
  return {
    dirX,
    dirY,
    planeX: -dirY * planeScale,
    planeY: dirX * planeScale,
  };
}

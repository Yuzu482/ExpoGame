import type { MapData } from '../../game/map/mapData';
import { canWalk, type BlockType } from '../../game/map/mapRule';
import { getBlockAt, type Direction } from '../../game/player/behaviours/movement';

/** Facing → radians. 0 = +X (east/right), +π/2 = +Y (south/down). */
export function facingAngle(facing: Direction): number {
  switch (facing) {
    case 'right':
      return 0;
    case 'down':
      return Math.PI / 2;
    case 'left':
      return Math.PI;
    case 'up':
      return -Math.PI / 2;
  }
}

/** Compact tile id for map texel G channel (0–255). Keep in sync with SCENE_FRAG. */
export const TILE_TEXEL = {
  unknown: 0,
  wall: 1,
  road: 2,
  entrance: 3,
  exit: 4,
  battle: 5,
  event: 6,
  shop: 7,
  boss: 8,
  chest: 9,
  wall_ruined: 10,
  cliff: 11,
  river: 12,
  wall_grate: 13,
  wall_energy: 14,
  wall_pillar: 15,
  wall_debris: 16,
  venom: 17,
  lava: 18,
} as const;

/** Compact tile id for map texel G channel (0–255). */
export function tileTexelId(tile: BlockType): number {
  switch (tile) {
    case 'wall':
      return TILE_TEXEL.wall;
    case 'road':
      return TILE_TEXEL.road;
    case 'entrance':
      return TILE_TEXEL.entrance;
    case 'exit':
      return TILE_TEXEL.exit;
    case 'battle':
      return TILE_TEXEL.battle;
    case 'elite':
      return TILE_TEXEL.battle;
    case 'event':
      return TILE_TEXEL.event;
    case 'shop':
      return TILE_TEXEL.shop;
    case 'boss':
      return TILE_TEXEL.boss;
    case 'chest':
      return TILE_TEXEL.chest;
    case 'wall_ruined':
      return TILE_TEXEL.wall_ruined;
    case 'cliff':
      return TILE_TEXEL.cliff;
    case 'river':
      return TILE_TEXEL.river;
    case 'wall_grate':
      return TILE_TEXEL.wall_grate;
    case 'wall_energy':
      return TILE_TEXEL.wall_energy;
    case 'wall_pillar':
      return TILE_TEXEL.wall_pillar;
    case 'wall_debris':
      return TILE_TEXEL.wall_debris;
    case 'venom':
      return TILE_TEXEL.venom;
    case 'lava':
      return TILE_TEXEL.lava;
    default:
      return TILE_TEXEL.unknown;
  }
}

export type MapTexelPack = {
  width: number;
  height: number;
  data: Uint8Array;
  /** Stable key for GPU re-upload (id + block fingerprint). */
  key: string;
};

function blocksFingerprint(blocks: readonly string[]): string {
  // Cheap stable digest — maps are small (≤ ~1k cells).
  let h = blocks.length | 0;
  for (let i = 0; i < blocks.length; i++) {
    const s = blocks[i]!;
    h = (Math.imul(h, 31) + s.length + s.charCodeAt(0)) | 0;
    if (i > 0 && i % 7 === 0) {
      h = (Math.imul(h, 17) + s.charCodeAt(s.length - 1)) | 0;
    }
  }
  return `${h >>> 0}`;
}

/**
 * Pack map into RGBA Uint8 (row-major, game Y=0 at first row).
 * R = solid (255 wall), G = tile id. Uploaded as NEAREST map atlas for floor cast.
 */
export function packMapTexels(map: MapData): MapTexelPack {
  const { width, height } = map;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = getBlockAt(map, x, y);
      const solid = canWalk(tile) ? 0 : 255;
      const i = (y * width + x) * 4;
      data[i] = solid;
      data[i + 1] = tileTexelId(tile);
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  return {
    width,
    height,
    data,
    key: `${map.id}:${width}x${height}:${blocksFingerprint(map.blocks)}`,
  };
}

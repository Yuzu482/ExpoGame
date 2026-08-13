import type { BlockType } from '../../game/map/mapRule';

/**
 * Hit-cell partition material (packed into column A high bits).
 * Separate from neighbor-room `wallAccent` tint.
 *
 * 0 plain · 1 ruined · 2 cliff · 3 grate · 4 energy · 5 pillar · 6 debris
 */
export const WALL_MATERIAL = {
  plain: 0,
  ruined: 1,
  cliff: 2,
  grate: 3,
  energy: 4,
  pillar: 5,
  debris: 6,
} as const;

export type WallMaterialId = (typeof WALL_MATERIAL)[keyof typeof WALL_MATERIAL];

/** Floor feature seen along a ray before the solid hit. */
export const FLOOR_FEATURE = {
  none: 0,
  river: 1,
} as const;

export type FloorFeatureId = (typeof FLOOR_FEATURE)[keyof typeof FLOOR_FEATURE];

export function wallMaterialOf(tile: BlockType): WallMaterialId {
  switch (tile) {
    case 'wall_ruined':
      return WALL_MATERIAL.ruined;
    case 'cliff':
      return WALL_MATERIAL.cliff;
    case 'wall_grate':
      return WALL_MATERIAL.grate;
    case 'wall_energy':
      return WALL_MATERIAL.energy;
    case 'wall_pillar':
      return WALL_MATERIAL.pillar;
    case 'wall_debris':
      return WALL_MATERIAL.debris;
    default:
      return WALL_MATERIAL.plain;
  }
}

export function floorFeatureOf(tile: BlockType): FloorFeatureId {
  return tile === 'river' ? FLOOR_FEATURE.river : FLOOR_FEATURE.none;
}

/** True for any solid partition BlockType. */
export function isPartitionBlock(tile: BlockType): boolean {
  return (
    tile === 'wall' ||
    tile === 'wall_ruined' ||
    tile === 'wall_grate' ||
    tile === 'wall_energy' ||
    tile === 'wall_pillar' ||
    tile === 'wall_debris' ||
    tile === 'cliff'
  );
}

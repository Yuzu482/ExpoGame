import type { BlockType } from '../../game/map/mapRule';
import { NODE_ATLAS, type NodeAtlasKey } from '../../game/art/nodeAtlas';
import { PROP_FACES } from '../../game/art/propFacing';

/**
 * World map props — 4 planar faces per object (front/right/back/left).
 * Atlas: cols = faces (4), rows = kinds (8). UV = (face, kindRow).
 */
export const MAP_PROP = {
  /** Atlas columns = face index 0..3 */
  cols: PROP_FACES,
  /** Atlas rows = prop kinds */
  rows: NODE_ATLAS.keys.length,
  faces: PROP_FACES,
  keys: NODE_ATLAS.keys,
  byBlock: {
    entrance: 'entrance',
    exit: 'exit',
    battle: 'battle',
    elite: 'battle',
    event: 'event',
    shop: 'shop',
    boss: 'boss',
    chest: 'chest',
  } as const satisfies Partial<Record<BlockType, NodeAtlasKey>>,
  heightByKey: {
    entrance: 1.65,
    exit: 1.55,
    battle: 1.25,
    event: 1.15,
    shop: 1.28,
    boss: 1.65,
    chest: 0.7,
    river: 0.35,
  } as const satisfies Record<NodeAtlasKey, number>,
  aspectByKey: {
    entrance: 1.0,
    exit: 0.95,
    battle: 0.75,
    event: 0.7,
    shop: 1.0,
    boss: 0.88,
    chest: 1.2,
    river: 1.4,
  } as const satisfies Record<NodeAtlasKey, number>,
  /** Side faces are narrower in world aspect */
  sideAspectScale: 0.72,
} as const;

export type MapPropKey = keyof typeof MAP_PROP.byBlock;

export function mapPropKeyOf(tile: BlockType): NodeAtlasKey | null {
  const k = MAP_PROP.byBlock[tile as MapPropKey];
  return k ?? null;
}

/** Row index in the 4×8 face atlas. */
export function mapPropKindRow(key: NodeAtlasKey): number {
  return MAP_PROP.keys.indexOf(key);
}

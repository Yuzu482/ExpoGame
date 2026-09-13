import type { MapData } from './mapData';
import type { BlockType } from './mapRule';

/**
 * Tiny hub used as backdrop for branching-path runs.
 * Encounters are opened from the path UI, not by walking tiles.
 */
const BLOCKS: BlockType[] = [
  'wall',
  'wall',
  'wall',
  'wall',
  'wall',
  'wall',
  'road',
  'road',
  'road',
  'wall',
  'wall',
  'road',
  'entrance',
  'road',
  'wall',
  'wall',
  'road',
  'road',
  'road',
  'wall',
  'wall',
  'wall',
  'wall',
  'wall',
  'wall',
];

export const PATH_HUB_MAP: MapData = {
  id: 'path_hub',
  name: "Crossroads",
  width: 5,
  height: 5,
  spawn: { x: 2, y: 2 },
  blocks: BLOCKS,
  nodes: [],
  repeatable: true,
};

import type { MapData } from './mapData';
import type { BlockType } from './mapRule';

/** Template + runtime block overlay for movement / render */
export function withRuntimeBlocks(
  template: MapData,
  blocks: BlockType[],
): MapData {
  return { ...template, blocks };
}

export function cloneBlocks(map: MapData): BlockType[] {
  return [...map.blocks];
}

export function setBlockAt(
  width: number,
  blocks: BlockType[],
  x: number,
  y: number,
  type: BlockType,
): BlockType[] {
  const next = [...blocks];
  next[y * width + x] = type;
  return next;
}

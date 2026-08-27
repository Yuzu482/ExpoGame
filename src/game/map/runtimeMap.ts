import { mapNodesFromBlocks, type MapData } from './mapData';
import type { BlockType } from './mapRule';

type RuntimeMapCacheEntry = {
  blocks: BlockType[];
  map: MapData;
};

// Map templates are registry singletons. Keep only the most recent runtime
// view for each template: ExplorePlay also memoizes the call, while this
// small cache protects other hot callers that ask for the same immutable
// status block array more than once.
const runtimeMapCache = new WeakMap<MapData, RuntimeMapCacheEntry>();

/** Template + runtime block overlay for movement / render */
export function withRuntimeBlocks(
  template: MapData,
  blocks: BlockType[],
): MapData {
  const cached = runtimeMapCache.get(template);
  if (cached?.blocks === blocks) return cached.map;

  const templateNodes = template.nodes ?? mapNodesFromBlocks(template.blocks, template.width);
  const nodes = templateNodes.filter(
    (node) => blocks[node.y * template.width + node.x] === node.type,
  );
  const map = { ...template, blocks, nodes };
  runtimeMapCache.set(template, { blocks, map });
  return map;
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

import type { Direction } from '../player/behaviours/movement';
import type { BlockType } from './mapRule';

export type MapNodeType =
  | 'battle'
  | 'elite'
  | 'event'
  | 'shop'
  | 'boss'
  | 'exit'
  | 'entrance'
  | 'chest';

export type MapNode = {
  type: MapNodeType;
  x: number;
  y: number;
};

const MAP_NODE_TYPES = new Set<MapNodeType>([
  'battle',
  'elite',
  'event',
  'shop',
  'boss',
  'exit',
  'entrance',
  'chest',
]);

/** Build the explicit node index for compact legacy/layout maps. */
export function mapNodesFromBlocks(
  blocks: readonly BlockType[],
  width: number,
): MapNode[] {
  const nodes: MapNode[] = [];
  for (let index = 0; index < blocks.length; index++) {
    const type = blocks[index];
    if (!MAP_NODE_TYPES.has(type as MapNodeType)) continue;
    nodes.push({
      type: type as MapNodeType,
      x: index % width,
      y: Math.floor(index / width),
    });
  }
  return nodes;
}

export type MapLinks = {
  /** Destination map when stepping on an exit tile */
  exit?: string;
  /**
   * If true, exit tile completes the run (victory) instead of traveling.
   * Takes priority over `exit`.
   */
  clear?: boolean;
};

export type MapData = {
  id: string;
  /** Short label for travel UI */
  name?: string;
  width: number;
  height: number;
  blocks: BlockType[];
  /** Explicit special-node index used by rendering and map presentation. */
  nodes: MapNode[];
  spawn: {
    x: number;
    y: number;
  };
  /**
   * Optional per-cell prop facing (same length as `blocks`).
   * `null`/omitted cell → resolved toward a walkable neighbor at runtime.
   * Used by FP 4-face props (front/right/back/left).
   */
  propFacing?: Array<Direction | null>;
  /**
   * If true, player may enter again even after `MapProgress.entered`.
   * Hubs / towns = true; one-shot floors = false.
   */
  repeatable: boolean;
  /** Floor connections (exit tile → map id / clear-run) */
  links?: MapLinks;
  /**
   * If true, beating this floor's boss ends the run after the post-battle draft.
   */
  clearsRunOnBoss?: boolean;
};

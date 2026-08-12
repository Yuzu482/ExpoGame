import type { BlockType } from '../../game/map/mapRule';
import type { Direction, Position } from '../../game/player/behaviours/movement';

/** What the eye sees in one forward cell. */
export type FpSight =
  | { kind: 'void' }
  | { kind: 'wall' }
  | { kind: 'open'; tile: BlockType };

export type FpDepthLayer = {
  /** 1 = adjacent tile in front */
  depth: number;
  ahead: FpSight;
  /** Solid wall flush on the left of this corridor cell */
  leftSolid: boolean;
  rightSolid: boolean;
};

/** Immutable camera snapshot for one paint. */
export type FpFrame = {
  position: Position;
  facing: Direction;
  /** Near → far until a blocking wall (inclusive). */
  layers: FpDepthLayer[];
  /** Max cast depth used */
  maxDepth: number;
};

export const FP_MAX_DEPTH = 6;

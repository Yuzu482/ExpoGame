import type { EnterEvent, ExitEvent, OnStayEvent } from './mapEvents';

export type BlockType =
  | 'road'
  | 'battle'
  | 'elite'
  | 'event'
  | 'shop'
  | 'boss'
  | 'exit'
  | 'entrance'
  | 'chest'
  | 'wall'
  | 'wall_ruined'
  | 'wall_grate'
  | 'wall_energy'
  | 'wall_pillar'
  | 'wall_debris'
  | 'cliff'
  | 'river'
  | 'venom'
  | 'lava';

/** Shared rules for one BlockType (not a map cell instance). */
export type BlockRule = {
  walkable: boolean;
  onEnter: EnterEvent;
  onExit: ExitEvent;
  onStay: OnStayEvent;
  blocksLos: boolean;
  sprite: string;
  sfx: string;
  moveCost: number;
  /** Can be used from an adjacent tile without standing on it */
  interactable: boolean;
};

export const BLOCK_RULES: Record<BlockType, BlockRule> = {
  road: {
    walkable: true,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_road',
    sfx: 'step_road',
    moveCost: 1,
    interactable: false,
  },
  battle: {
    walkable: true,
    onEnter: 'normal_battle',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_battle',
    sfx: 'step_battle',
    moveCost: 1,
    interactable: false,
  },
  elite: {
    walkable: true,
    onEnter: 'elite_battle',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_elite',
    sfx: 'step_elite',
    moveCost: 1,
    interactable: false,
  },
  event: {
    walkable: true,
    onEnter: 'event',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_event',
    sfx: 'step_event',
    moveCost: 1,
    interactable: false,
  },
  shop: {
    walkable: true,
    onEnter: 'shop',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_shop',
    sfx: 'step_shop',
    moveCost: 1,
    interactable: false,
  },
  boss: {
    walkable: true,
    onEnter: 'boss',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_boss',
    sfx: 'step_boss',
    moveCost: 1,
    interactable: false,
  },
  exit: {
    walkable: true,
    onEnter: 'exit',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_exit',
    sfx: 'step_exit',
    moveCost: 1,
    interactable: false,
  },
  entrance: {
    walkable: true,
    onEnter: 'entrance',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_entrance',
    sfx: 'step_entrance',
    moveCost: 1,
    interactable: false,
  },
  chest: {
    walkable: true,
    onEnter: 'reward',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_chest',
    sfx: 'step_chest',
    moveCost: 1,
    interactable: true,
  },
  wall: {
    walkable: false,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: true,
    sprite: 'tile_wall',
    sfx: 'bump_wall',
    moveCost: 0,
    interactable: false,
  },
  wall_ruined: {
    walkable: false,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: true,
    sprite: 'tile_wall_ruined',
    sfx: 'bump_wall',
    moveCost: 0,
    interactable: false,
  },
  /** Brass grate / screen — solid, visually perforated. */
  wall_grate: {
    walkable: false,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: true,
    sprite: 'tile_wall_grate',
    sfx: 'bump_grate',
    moveCost: 0,
    interactable: false,
  },
  /** Vex energy barrier — solid force wall. */
  wall_energy: {
    walkable: false,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: true,
    sprite: 'tile_wall_energy',
    sfx: 'bump_energy',
    moveCost: 0,
    interactable: false,
  },
  /** Thick structural rib / pillar segment. */
  wall_pillar: {
    walkable: false,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: true,
    sprite: 'tile_wall_pillar',
    sfx: 'bump_wall',
    moveCost: 0,
    interactable: false,
  },
  /** Collapsed rubble partition — lower silhouette. */
  wall_debris: {
    walkable: false,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: true,
    sprite: 'tile_wall_debris',
    sfx: 'bump_debris',
    moveCost: 0,
    interactable: false,
  },
  cliff: {
    walkable: false,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: true,
    sprite: 'tile_cliff',
    sfx: 'bump_cliff',
    moveCost: 0,
    interactable: false,
  },
  river: {
    walkable: true,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_river',
    sfx: 'step_river',
    moveCost: 2,
    interactable: false,
  },
  venom: {
    walkable: true,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_venom',
    sfx: 'step_venom',
    moveCost: 1,
    interactable: false,
  },
  lava: {
    walkable: true,
    onEnter: 'none',
    onExit: 'none',
    onStay: 'none',
    blocksLos: false,
    sprite: 'tile_lava',
    sfx: 'step_lava',
    moveCost: 1,
    interactable: false,
  },
};

/** Solid occluders for raycast / collision (any non-walkable). */
export function isSolidBlock(type: BlockType): boolean {
  return !BLOCK_RULES[type].walkable;
}

export function getBlockRule(type: BlockType): BlockRule {
  return BLOCK_RULES[type];
}

export function canWalk(type: BlockType): boolean {
  return BLOCK_RULES[type].walkable;
}

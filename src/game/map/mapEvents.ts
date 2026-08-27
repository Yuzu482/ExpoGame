import { runBattle } from './events/battle';
import { runMapEvent } from './events/event';
import { runInteract } from './events/interact';
import { runReward } from './events/reward';
import { runShop } from './events/shop';

/** Shared vocabulary for tile-triggered flows */
export type TileEventKind =
  | 'none'
  | 'normal_battle'
  | 'emergency_battle'
  | 'fatigue_battle'
  | 'elite_battle'
  | 'event'
  | 'shop'
  | 'boss'
  | 'exit'
  | 'entrance'
  | 'reward';

/** Fired when the player steps onto a tile */
export type EnterEvent = TileEventKind;

/**
 * Fired when the player leaves a tile.
 * Keep narrow: leaving a cell rarely starts combat/shop.
 */
export type ExitEvent = 'none';

/** Fired while the player remains on a tile (turn/tick hooks later) */
export type OnStayEvent = TileEventKind;

export type TileEventContext = {
  mapId: string;
  x: number;
  y: number;
};

export function dispatchEnter(
  event: EnterEvent,
  ctx: TileEventContext,
): void {
  switch (event) {
    case 'none':
      return;
    case 'normal_battle':
    case 'emergency_battle':
    case 'fatigue_battle':
    case 'elite_battle':
    case 'boss':
      runBattle(event, ctx);
      return;
    case 'event':
      runMapEvent(ctx);
      return;
    case 'shop':
      runShop(ctx);
      return;
    case 'reward':
      runReward(ctx);
      return;
    case 'exit':
    case 'entrance':
      // Floor travel is handled in applyMove / travelToMap
      return;
    default: {
      const _exhaustive: never = event;
      return _exhaustive;
    }
  }
}

export function dispatchExit(
  event: ExitEvent,
  _ctx: TileEventContext,
): void {
  if (event === 'none') return;
}

export function dispatchStay(
  event: OnStayEvent,
  ctx: TileEventContext,
): void {
  if (event === 'none') return;
  // Optional: lingering hazards / interact prompts
  void ctx;
}

/** Adjacent interact (chest, NPC counter, etc.) */
export function dispatchInteract(ctx: TileEventContext): void {
  runInteract(ctx);
}

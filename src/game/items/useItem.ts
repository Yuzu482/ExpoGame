import type { InMapStatus } from '../player/status/inMapStatus';
import { getItem } from './defs';

export type UseItemResult =
  | { ok: true; status: InMapStatus; itemId: string; itemName: string }
  | {
      ok: false;
      status: InMapStatus;
      reason: 'busy' | 'not_in_bag' | 'unknown_item' | 'no_effect';
    };

/**
 * Consume one backpack item while exploration is idle or picking a path node.
 * HP/stamina clamped to max.
 */
export function useItem(status: InMapStatus, itemId: string): UseItemResult {
  const onPathSelect =
    status.phase.kind === 'resolving' && !!status.phase.pathSelect;
  if (status.phase.kind !== 'idle' && !onPathSelect) {
    return { ok: false, status, reason: 'busy' };
  }

  const def = getItem(itemId);
  if (!def) {
    return { ok: false, status, reason: 'unknown_item' };
  }

  const idx = status.backpack.indexOf(itemId);
  if (idx < 0) {
    return { ok: false, status, reason: 'not_in_bag' };
  }

  const healthGain = def.effect.health ?? 0;
  const staminaGain = def.effect.stamina ?? 0;
  const nextHealth = Math.min(status.maxHealth, status.health + healthGain);
  const nextStamina = Math.min(status.maxStamina, status.stamina + staminaGain);
  const nextBurningSteps = def.effect.cleanseBurn ? 0 : status.burningStepsRemaining;
  const foodHot = def.effect.foodHot;
  const nextFoodHotHealthPerMove = foodHot
    ? Math.max(status.foodHotHealthPerMove, foodHot.healthPerMove)
    : status.foodHotHealthPerMove;
  const nextFoodHotMovesRemaining = foodHot
    ? Math.max(status.foodHotMovesRemaining, foodHot.moves)
    : status.foodHotMovesRemaining;

  if (
    nextHealth === status.health &&
    nextStamina === status.stamina &&
    nextBurningSteps === status.burningStepsRemaining
    && nextFoodHotHealthPerMove === status.foodHotHealthPerMove
    && nextFoodHotMovesRemaining === status.foodHotMovesRemaining
  ) {
    return { ok: false, status, reason: 'no_effect' };
  }

  const backpack = [...status.backpack];
  backpack.splice(idx, 1);

  return {
    ok: true,
    itemId,
    itemName: def.name,
    status: {
      ...status,
      backpack,
      health: nextHealth,
      stamina: nextStamina,
      burningStepsRemaining: nextBurningSteps,
      foodHotHealthPerMove: nextFoodHotHealthPerMove,
      foodHotMovesRemaining: nextFoodHotMovesRemaining,
    },
  };
}

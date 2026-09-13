import { getMap, hasMap } from '../map/mapRegistry';
import { startOnMap } from './startOnMap';
import type { InMapStatus } from './status/inMapStatus';

export type TravelResult =
  | { ok: true; status: InMapStatus; fromMapId: string; toMapId: string }
  | {
      ok: false;
      status: InMapStatus;
      reason: 'no_link' | 'unknown_map' | 'already_entered' | 'not_awaiting_exit';
    };

/** Destination linked from the current map's exit tile. */
export function exitDestination(mapId: string): string | undefined {
  if (!hasMap(mapId)) return undefined;
  return getMap(mapId).links?.exit;
}

/**
 * Carry run state into another floor (fresh blocks + spawn).
 * Requires resolving exit phase with mapTravel, or direct call with toMapId.
 */
export function travelToMap(
  status: InMapStatus,
  toMapId: string,
): TravelResult {
  const fromMapId = status.mapId;
  if (!hasMap(toMapId)) {
    return { ok: false, status, reason: 'unknown_map' };
  }

  const result = startOnMap(toMapId, status.mapProgress, {
    stamina: status.stamina,
    maxStamina: status.maxStamina,
    health: status.health,
    maxHealth: status.maxHealth,
    maxMana: status.maxMana,
    difficulty: status.difficulty,
    staminaStepCounter: status.staminaStepCounter,
    toxinCount: status.toxinCount,
    nonToxicSteps: status.nonToxicSteps,
    burningStepsRemaining: status.burningStepsRemaining,
    foodHotHealthPerMove: status.foodHotHealthPerMove,
    foodHotMovesRemaining: status.foodHotMovesRemaining,
    money: status.money,
    level: status.level,
    experience: status.experience,
    backpack: [...status.backpack],
    mementos: [...status.mementos],
    battleDeck: [...status.battleDeck],
    duelRules: status.duelRules ? { ...status.duelRules } : undefined,
    facing: status.facing,
    fatiguePursuitCount: status.fatiguePursuitCount,
  });

  if (!result.ok) {
    return { ok: false, status, reason: result.reason };
  }

  return {
    ok: true,
    fromMapId,
    toMapId,
    status: { ...result.status, runStats: status.runStats },
  };
}

/** Confirm pending exit travel from MapPhase.mapTravel. */
export function confirmMapTravel(status: InMapStatus): TravelResult {
  if (
    status.phase.kind !== 'resolving' ||
    status.phase.event !== 'exit' ||
    !status.phase.mapTravel
  ) {
    return { ok: false, status, reason: 'not_awaiting_exit' };
  }
  return travelToMap(status, status.phase.mapTravel.toMapId);
}

/** Back out of exit prompt; stay on exit tile idle. */
export function cancelMapTravel(status: InMapStatus): InMapStatus {
  if (
    status.phase.kind !== 'resolving' ||
    status.phase.event !== 'exit' ||
    !status.phase.mapTravel
  ) {
    return status;
  }
  return { ...status, phase: { kind: 'idle' } };
}

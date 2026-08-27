import { getMap } from '../map/mapRegistry';
import {
  canEnterMap,
  markMapEntered,
  type MapProgressTable,
} from '../map/mapProgress';
import { cloneBlocks } from '../map/runtimeMap';
import { revealCellsInView } from '../map/fogOfWar';
import { spawnPosition } from './behaviours/movement';
import { createInMapStatus, type InMapStatus } from './status/inMapStatus';

export type StartOnMapResult =
  | { ok: true; status: InMapStatus }
  | { ok: false; reason: 'already_entered' | 'unknown_map' };

/**
 * Begin (or re-enter) a floor: clone blocks, mark map entered.
 * Non-repeatable maps reject a second enter while progress.entered is true.
 */
export function startOnMap(
  mapId: string,
  mapProgress: MapProgressTable = {},
  carry?: Partial<
    Pick<
      InMapStatus,
      | 'stamina'
      | 'maxStamina'
      | 'health'
      | 'maxHealth'
      | 'maxMana'
      | 'difficulty'
      | 'staminaStepCounter'
      | 'toxinCount'
      | 'nonToxicSteps'
      | 'burningStepsRemaining'
      | 'foodHotHealthPerMove'
      | 'foodHotMovesRemaining'
      | 'money'
      | 'level'
      | 'experience'
      | 'backpack'
      | 'mementos'
      | 'battleDeck'
      | 'facing'
      | 'duelRules'
      | 'fatiguePursuitCount'
    >
  >,
): StartOnMapResult {
  let template;
  try {
    template = getMap(mapId);
  } catch {
    return { ok: false, reason: 'unknown_map' };
  }

  if (!canEnterMap(template.repeatable, mapProgress[mapId])) {
    return { ok: false, reason: 'already_entered' };
  }

  const progress = markMapEntered(mapProgress, mapId);
  const spawn = spawnPosition(template);

  return {
    ok: true,
    status: createInMapStatus({
      mapId,
      blocks: cloneBlocks(template),
      mapProgress: progress,
      position: spawn,
      revealedCells: revealCellsInView(template, spawn, carry?.facing ?? 'down'),
      facing: carry?.facing,
      stamina: carry?.stamina,
      maxStamina: carry?.maxStamina,
      health: carry?.health,
      maxHealth: carry?.maxHealth,
      maxMana: carry?.maxMana,
      difficulty: carry?.difficulty,
      staminaStepCounter: carry?.staminaStepCounter,
      toxinCount: carry?.toxinCount,
      nonToxicSteps: carry?.nonToxicSteps,
      burningStepsRemaining: carry?.burningStepsRemaining,
      foodHotHealthPerMove: carry?.foodHotHealthPerMove,
      foodHotMovesRemaining: carry?.foodHotMovesRemaining,
      money: carry?.money,
      level: carry?.level,
      experience: carry?.experience,
      backpack: carry?.backpack,
      mementos: carry?.mementos,
      battleDeck: carry?.battleDeck,
      duelRules: carry?.duelRules,
      fatiguePursuitCount: carry?.fatiguePursuitCount,
      floorFatiguePursuitCount: 0,
    }),
  };
}

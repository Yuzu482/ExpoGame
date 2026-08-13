import { getMap } from '../map/mapRegistry';
import {
  canEnterMap,
  markMapEntered,
  type MapProgressTable,
} from '../map/mapProgress';
import { cloneBlocks } from '../map/runtimeMap';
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
      | 'health'
      | 'money'
      | 'level'
      | 'experience'
      | 'backpack'
      | 'mementos'
      | 'battleDeck'
      | 'facing'
      | 'duelRules'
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

  return {
    ok: true,
    status: createInMapStatus({
      mapId,
      blocks: cloneBlocks(template),
      mapProgress: progress,
      position: spawnPosition(template),
      facing: carry?.facing,
      stamina: carry?.stamina,
      health: carry?.health,
      money: carry?.money,
      level: carry?.level,
      experience: carry?.experience,
      backpack: carry?.backpack,
      mementos: carry?.mementos,
      battleDeck: carry?.battleDeck,
      duelRules: carry?.duelRules,
    }),
  };
}

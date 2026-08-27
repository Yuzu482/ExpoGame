import { getMap } from '../map/mapRegistry';
import { setBlockAt } from '../map/runtimeMap';
import type { InMapStatus } from '../player/status/inMapStatus';
import { afterEncounterClosed } from '../run/path/pathOps';
import type { EventEffect } from './demoEvent';
import { awardExperience } from '../player/progression';

export type ChooseEventResult =
  | { ok: true; status: InMapStatus; choiceId: string }
  | {
      ok: false;
      status: InMapStatus;
      reason: 'not_in_event' | 'unknown_choice' | 'cannot_afford';
    };

function applyEffect(
  status: InMapStatus,
  effect: EventEffect,
): InMapStatus | { error: 'cannot_afford' } {
  const moneyDelta = effect.money ?? 0;
  if (moneyDelta < 0 && status.money + moneyDelta < 0) {
    return { error: 'cannot_afford' };
  }

  const backpack = [...status.backpack];
  if (effect.addItem) backpack.push(effect.addItem);

  const mementos = [...status.mementos];
  if (effect.addMemento) mementos.push(effect.addMemento);

  return awardExperience({
    ...status,
    money: status.money + moneyDelta,
    experience: status.experience,
    health: Math.max(0, status.health + (effect.health ?? 0)),
    backpack,
    mementos,
  }, effect.experience ?? 0);
}

/**
 * Pick a scripted-event choice: apply effects, clear tile → road, idle.
 */
export function chooseEventOption(
  status: InMapStatus,
  choiceId: string,
): ChooseEventResult {
  if (
    status.phase.kind !== 'resolving' ||
    status.phase.event !== 'event' ||
    !status.phase.scriptEvent
  ) {
    return { ok: false, status, reason: 'not_in_event' };
  }

  const choice = status.phase.scriptEvent.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { ok: false, status, reason: 'unknown_choice' };
  }

  const applied = applyEffect(status, choice.effect);
  if ('error' in applied) {
    return { ok: false, status, reason: 'cannot_afford' };
  }

  const template = getMap(status.mapId);
  const blocks = setBlockAt(
    template.width,
    applied.blocks,
    status.position.x,
    status.position.y,
    'road',
  );

  return {
    ok: true,
    choiceId,
    status: afterEncounterClosed({
      ...applied,
      blocks,
      phase: { kind: 'idle' },
    }),
  };
}

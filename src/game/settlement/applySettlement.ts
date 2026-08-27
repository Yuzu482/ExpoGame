import type { InMapStatus } from '../player/status/inMapStatus';
import type { SettlementResult } from './types';
import { awardExperience } from '../player/progression';

/** Write settlement into exploration status (does not touch phase). */
export function applySettlement(
  status: InMapStatus,
  result: SettlementResult,
): InMapStatus {
  const backpack = [...status.backpack];
  for (const item of result.items) {
    for (let i = 0; i < item.qty; i++) {
      backpack.push(item.id);
    }
  }

  const mementos = [...status.mementos];
  for (const m of result.mementos) {
    mementos.push(m.id);
  }

  return awardExperience({
    ...status,
    money: status.money + result.money,
    experience: status.experience,
    backpack,
    mementos,
  }, result.experience);
}

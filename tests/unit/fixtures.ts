import { DEMO_MAP } from '../../src/game/map/demo';
import { createInMapStatus, type InMapStatus } from '../../src/game/player/status/inMapStatus';

export function makeStatus(overrides: Partial<InMapStatus> = {}): InMapStatus {
  return {
    ...createInMapStatus({
      mapId: DEMO_MAP.id,
      blocks: DEMO_MAP.blocks,
      position: DEMO_MAP.spawn,
      health: 40,
      maxHealth: 100,
      stamina: 5,
      maxStamina: 17,
      money: 20,
    }),
    ...overrides,
  };
}

// A rule may return a new state, but it must not edit the state it received.
export function freezeInput<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freezeInput(child);
    Object.freeze(value);
  }
  return value;
}

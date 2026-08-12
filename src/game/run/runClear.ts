import { getMap } from '../map/mapRegistry';
import type { EnterEvent } from '../map/mapEvents';
import type { InMapStatus } from '../player/status/inMapStatus';

export type RunClearReason = 'boss' | 'exit';

/** Pending journey-complete surface. */
export type RunClearState = {
  reason: RunClearReason;
  mapId: string;
  mapName?: string;
};

export function hasRunClear(status: InMapStatus): boolean {
  return status.phase.kind === 'resolving' && !!status.phase.runClear;
}

/** True when this floor's boss win should end the run (after card draft). */
export function mapClearsOnBoss(mapId: string): boolean {
  return getMap(mapId).clearsRunOnBoss === true;
}

/**
 * Attach run-clear phase. Locked until acknowledge (mirrors game over).
 */
export function beginRunClear(
  status: InMapStatus,
  clear: RunClearState,
): InMapStatus {
  const enterEvent: EnterEvent =
    status.phase.kind === 'resolving'
      ? status.phase.event
      : clear.reason === 'boss'
        ? 'boss'
        : 'exit';
  const mapName =
    clear.mapName ?? (getMap(clear.mapId).name ?? clear.mapId);
  return {
    ...status,
    phase: {
      kind: 'resolving',
      event: enterEvent,
      runClear: { ...clear, mapName },
    },
  };
}

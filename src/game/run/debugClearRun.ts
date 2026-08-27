import { beginRunClear, type RunClearState } from './runClear';
import type { InMapStatus } from '../player/status/inMapStatus';

/** Dev-only: jump straight to victory surface. */
export function debugClearRun(
  status: InMapStatus,
  reason: RunClearState['reason'] = 'boss',
): InMapStatus {
  if (status.phase.kind === 'resolving' && status.phase.runClear) {
    return status;
  }
  return beginRunClear(status, {
    reason,
    mapId: status.mapId,
  });
}

import type { InMapStatus } from '../game/player/status/inMapStatus';

export function isCheckpoint(status: InMapStatus): boolean {
  return status.health > 0 && (status.phase.kind === 'idle' ||
    (status.phase.kind === 'resolving' && !!status.phase.pathSelect));
}

// Save the battle and its rewards together to prevent duplicate claims after reloading.
export function checkpointAction(previous: InMapStatus | null, next: InMapStatus):
  { kind: 'save'; status: InMapStatus } | { kind: 'clear' } | { kind: 'hold' } {
  if (next.health <= 0 || (next.phase.kind === 'resolving' && (next.phase.gameOver || next.phase.runClear))) {
    return { kind: 'clear' };
  }
  if (isCheckpoint(next)) return { kind: 'save', status: next };
  if (previous && isCheckpoint(previous)) return { kind: 'save', status: previous };
  return { kind: 'hold' };
}

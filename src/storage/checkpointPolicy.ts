import type { InMapStatus } from '../game/player/status/inMapStatus';

export function isCheckpoint(status: InMapStatus): boolean {
  return status.health > 0 && (status.phase.kind === 'idle' ||
    (status.phase.kind === 'resolving' && !!status.phase.pathSelect));
}

// 一场战斗连同奖励一起结算，中途不落盘，避免重进后重复领奖。
export function checkpointAction(previous: InMapStatus | null, next: InMapStatus):
  { kind: 'save'; status: InMapStatus } | { kind: 'clear' } | { kind: 'hold' } {
  if (next.health <= 0 || (next.phase.kind === 'resolving' && (next.phase.gameOver || next.phase.runClear))) {
    return { kind: 'clear' };
  }
  if (isCheckpoint(next)) return { kind: 'save', status: next };
  if (previous && isCheckpoint(previous)) return { kind: 'save', status: previous };
  return { kind: 'hold' };
}

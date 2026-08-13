import type { EnterEvent } from '../map/mapEvents';
import type { InMapStatus } from '../player/status/inMapStatus';
import type { SettlementResult } from '../settlement/types';

export type GameOverReason = 'lp_zero';

/** Pending run-failure surface after LP hits 0. */
export type GameOverState = {
  reason: GameOverReason;
  source?: SettlementResult['source'];
  enemyName?: string;
};

export function isRunFailed(status: InMapStatus): boolean {
  return status.health <= 0;
}

/** Build game-over payload from a lose settlement (or bare LP zero). */
export function gameOverFromSettlement(
  settlement: SettlementResult,
): GameOverState {
  return {
    reason: 'lp_zero',
    source: settlement.source,
    enemyName: settlement.battleSummary?.enemyName,
  };
}

/**
 * Attach game-over phase. Keeps the player locked until acknowledge.
 */
export function beginGameOver(
  status: InMapStatus,
  gameOver: GameOverState,
): InMapStatus {
  const enterEvent: EnterEvent =
    status.phase.kind === 'resolving' ? status.phase.event : 'normal_battle';
  return {
    ...status,
    health: 0,
    phase: {
      kind: 'resolving',
      event: enterEvent,
      gameOver,
    },
  };
}

export function hasGameOver(status: InMapStatus): boolean {
  return status.phase.kind === 'resolving' && !!status.phase.gameOver;
}

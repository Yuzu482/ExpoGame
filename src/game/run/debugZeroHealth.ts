import { settlementFromGridDuel } from '../battle/grid';
import type { InMapStatus } from '../player/status/inMapStatus';
import { beginGameOver } from './gameOver';

/**
 * Dev-only: force HP/LP to 0.
 * Mid-duel → lose settlement (same path as natural KO).
 * Otherwise → game-over phase immediately.
 */
export function debugZeroHealth(status: InMapStatus): InMapStatus {
  if (status.phase.kind === 'resolving' && status.phase.gameOver) {
    return { ...status, health: 0 };
  }

  if (
    status.phase.kind === 'resolving' &&
    status.phase.battle &&
    !status.phase.settlement
  ) {
    const battle = { ...status.phase.battle, playerLp: 0 };
    const settlement = settlementFromGridDuel(battle, false);
    return {
      ...status,
      health: 0,
      phase: {
        kind: 'resolving',
        event: status.phase.event,
        settlement,
      },
    };
  }

  return beginGameOver(
    { ...status, health: 0 },
    {
      reason: 'lp_zero',
      source:
        status.phase.kind === 'resolving' &&
        (status.phase.event === 'boss' ||
          status.phase.event === 'elite_battle' ||
          status.phase.event === 'normal_battle' ||
          status.phase.event === 'emergency_battle')
          ? status.phase.event === 'boss'
            ? 'boss'
            : status.phase.event === 'elite_battle'
              ? 'elite'
              : 'battle'
          : undefined,
    },
  );
}

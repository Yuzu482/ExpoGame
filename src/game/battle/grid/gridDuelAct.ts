import {
  applyGridCommand,
  settlementFromGridDuel,
  type GridCommand,
} from './index';
import { getItem } from '../../items/defs';
import type { Rng } from '../../settlement/rollSettlement';
import type { InMapStatus } from '../../player/status/inMapStatus';

export type GridDuelActResult =
  | { ok: true; status: InMapStatus; ended: boolean; won?: boolean }
  | {
      ok: false;
      status: InMapStatus;
      reason: string;
    };

function pushBattleLog(
  status: InMapStatus,
  text: string,
): InMapStatus {
  if (status.phase.kind !== 'resolving' || !status.phase.battle) return status;
  const battle = status.phase.battle;
  return {
    ...status,
    phase: {
      ...status.phase,
      battle: {
        ...battle,
        log: [
          ...battle.log,
          { turn: battle.turn, phase: battle.phase, text },
        ],
      },
    },
  };
}

function useBattleItem(
  status: InMapStatus,
  itemId: string,
): GridDuelActResult {
  if (
    status.phase.kind !== 'resolving' ||
    !status.phase.battle ||
    status.phase.settlement
  ) {
    return { ok: false, status, reason: 'not_in_battle' };
  }
  const battle = status.phase.battle;
  if (battle.phase !== 'main' || battle.pendingChain || battle.pendingEffect) {
    return { ok: false, status, reason: 'wrong_phase' };
  }
  if ((battle.itemsUsedThisTurn ?? 0) >= 1) {
    return { ok: false, status, reason: 'item_limit_reached' };
  }

  const def = getItem(itemId);
  if (!def) {
    return { ok: false, status, reason: 'unknown_item' };
  }
  const heal = def.effect.health ?? 0;
  if (heal <= 0) {
    return { ok: false, status, reason: 'no_effect' };
  }

  const idx = status.backpack.indexOf(itemId);
  if (idx < 0) {
    return { ok: false, status, reason: 'no_item' };
  }

  const nextLp = Math.min(battle.playerLpMax, battle.playerLp + heal);
  if (nextLp === battle.playerLp) {
    return { ok: false, status, reason: 'no_effect' };
  }

  const backpack = [...status.backpack];
  backpack.splice(idx, 1);
  const gained = nextLp - battle.playerLp;

  let next: InMapStatus = {
    ...status,
    backpack,
    health: nextLp,
    phase: {
      ...status.phase,
      battle: {
        ...battle,
        playerLp: nextLp,
        itemsUsedThisTurn: (battle.itemsUsedThisTurn ?? 0) + 1,
      },
      battlePending: undefined,
    },
  };
  next = pushBattleLog(
    next,
    `Use ${def.name} → LP +${gained} (${nextLp}/${battle.playerLpMax})`,
  );

  return { ok: true, ended: false, status: next };
}

/**
 * Apply a grid duel command. On KO, sync LP → health and attach settlement.
 */
export function gridDuelAct(
  status: InMapStatus,
  command: GridCommand,
  rng: Rng = Math.random,
): GridDuelActResult {
  if (
    status.phase.kind !== 'resolving' ||
    !status.phase.battle ||
    status.phase.settlement
  ) {
    return { ok: false, status, reason: 'not_in_battle' };
  }

  if (command.type === 'use_item') {
    return useBattleItem(status, command.itemId);
  }

  const result = applyGridCommand(status.phase.battle, command, rng);
  if (!result.ok) {
    return { ok: false, status, reason: result.reason };
  }

  if (!result.ended) {
    return {
      ok: true,
      ended: false,
      status: {
        ...status,
        health: result.session.playerLp,
        phase: {
          ...status.phase,
          battle: result.session,
          battlePending: undefined,
        },
      },
    };
  }

  const settlement = settlementFromGridDuel(result.session, result.won, rng);
  return {
    ok: true,
    ended: true,
    won: result.won,
    status: {
      ...status,
      health: Math.max(0, result.session.playerLp),
      phase: {
        kind: 'resolving',
        event: status.phase.event,
        settlement,
        fatiguePreviousPursuits: status.phase.event === 'fatigue_battle' ? result.session.pursuitCount : undefined,
      },
    },
  };
}

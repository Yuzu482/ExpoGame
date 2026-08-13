import { createBattleEncounter } from '../session';
import { startGridDuel, type GridDuelSession } from '../grid';
import type { InMapStatus } from '../../player/status/inMapStatus';
import type { Rng } from '../../settlement/rollSettlement';
import { ensureSpellFieldAvailability } from '../../cards/ensureSpellField';
import { cancelPathBattle } from '../../run/path/pathOps';

export type BeginDuelResult =
  | { ok: true; status: InMapStatus }
  | {
      ok: false;
      status: InMapStatus;
      reason: 'not_awaiting_battle' | 'empty_deck' | 'invalid_deck';
    };

/**
 * Open grid duel when standing on a battle tile (battlePending).
 * Requires a valid constructed battleDeck.
 */
export function beginDuel(
  status: InMapStatus,
  rng: Rng = Math.random,
): BeginDuelResult {
  if (
    status.phase.kind !== 'resolving' ||
    !status.phase.battlePending ||
    status.phase.battle ||
    status.phase.settlement
  ) {
    return { ok: false, status, reason: 'not_awaiting_battle' };
  }

  const ready = ensureSpellFieldAvailability(status);

  const encounter =
    ready.phase.kind === 'resolving'
      ? ready.phase.battlePending
      : undefined;
  if (!encounter) {
    return { ok: false, status: ready, reason: 'not_awaiting_battle' };
  }

  const duel = startGridDuel(
    encounter,
    ready.mementos,
    ready.battleDeck,
    ready.health,
    {
      handLimit: ready.duelRules?.handLimit,
      drawCount: ready.duelRules?.drawCount,
    },
    rng,
  );
  if (!duel) {
    return {
      ok: false,
      status: ready,
      reason: ready.battleDeck.length === 0 ? 'empty_deck' : 'invalid_deck',
    };
  }

  return {
    ok: true,
    status: {
      ...ready,
      phase: {
        kind: 'resolving',
        event:
          ready.phase.kind === 'resolving'
            ? ready.phase.event
            : 'normal_battle',
        battle: duel,
      },
    },
  };
}

/** Auto-start duel right after stepping on a battle tile. */
export function attachDuelOnEnter(
  status: InMapStatus,
  encounter: ReturnType<typeof createBattleEncounter>,
  rng: Rng = Math.random,
): {
  phaseBattle: GridDuelSession | null;
  reason?: 'empty_deck' | 'invalid_deck';
} {
  const duel = startGridDuel(
    encounter,
    status.mementos,
    status.battleDeck,
    status.health,
    {
      handLimit: status.duelRules?.handLimit,
      drawCount: status.duelRules?.drawCount,
    },
    rng,
  );
  if (!duel) {
    return {
      phaseBattle: null,
      reason: status.battleDeck.length === 0 ? 'empty_deck' : 'invalid_deck',
    };
  }
  return { phaseBattle: duel };
}

/**
 * Leave pre-battle deck surface without fighting.
 * Path runs return to path select; grid runs stay idle on the tile.
 */
export function cancelBattlePending(status: InMapStatus): InMapStatus {
  if (
    status.phase.kind !== 'resolving' ||
    !status.phase.battlePending ||
    status.phase.battle ||
    status.phase.settlement
  ) {
    return status;
  }
  if (status.runPath) {
    return cancelPathBattle(status);
  }
  return { ...status, phase: { kind: 'idle' } };
}

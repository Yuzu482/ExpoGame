import { deckCapacityForLevel } from '../../player/progression';
import { createBattleEncounter } from '../session';
import { startGridDuel, type GridDuelSession } from '../grid';
import type { InMapStatus } from '../../player/status/inMapStatus';
import type { Rng } from '../../settlement/rollSettlement';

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

  const ready = status;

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
    ready.maxHealth,
    { deckCapacity: deckCapacityForLevel(ready.level), bonusMaxMana: ready.maxMana },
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
    status.maxHealth,
    { deckCapacity: deckCapacityForLevel(status.level), bonusMaxMana: status.maxMana },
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
 * Pre-battle encounters are mandatory. Keep this compatibility entry point
 * side-effect free so stale callers cannot return the player to exploration.
 */
export function cancelBattlePending(status: InMapStatus): InMapStatus {
  return status;
}

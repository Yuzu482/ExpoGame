import {
  createBattleEncounter,
  type ThinBattleKind,
} from '../../battle/thinBattle';
import { getMap } from '../../map/mapRegistry';
import { getBlockRule } from '../../map/mapRule';
import { rollRandomEncounter } from '../../map/randomEncounter';
import { setBlockAt, withRuntimeBlocks } from '../../map/runtimeMap';
import { applySettlement } from '../../settlement/applySettlement';
import { rollSettlement } from '../../settlement/rollSettlement';
import type { Rng } from '../../settlement/rollSettlement';
import { getDemoShopOffers } from '../../shop/catalog';
import { getDemoMapEvent } from '../../event/demoEvent';
import { rollCardDraftOffer, type CardDraftSource } from '../../cards/cardDraft';
import {
  beginGameOver,
  gameOverFromSettlement,
} from '../../run/gameOver';
import { beginRunClear } from '../../run/runClear';
import { afterEncounterClosed } from '../../run/path/pathOps';
import type { SettlementSource } from '../../settlement/types';
import type { InMapStatus, MapPhase } from '../status/inMapStatus';
import { getBlockAt, tryMove, type Direction } from './movement';

export type ApplyMoveResult = {
  status: InMapStatus;
  moved: boolean;
  blockedReason?: 'busy' | 'wall_or_bounds';
};

export type ApplyMoveOptions = {
  rng?: Rng;
};

/** Turn in place (first-person / DRPG). Only while idle. */
export function turnInPlace(
  status: InMapStatus,
  facing: Direction,
): InMapStatus {
  if (status.phase.kind !== 'idle') {
    return status;
  }
  return { ...status, facing };
}

function activeMap(status: InMapStatus) {
  return withRuntimeBlocks(getMap(status.mapId), status.blocks);
}

function isBattleEnter(
  enter: ReturnType<typeof getBlockRule>['onEnter'],
): enter is ThinBattleKind {
  return (
    enter === 'normal_battle' ||
    enter === 'emergency_battle' ||
    enter === 'elite_battle' ||
    enter === 'boss'
  );
}

function draftSourceOf(source: SettlementSource): CardDraftSource | null {
  if (source === 'boss') return 'boss';
  if (source === 'elite') return 'elite';
  if (source === 'battle') return 'battle';
  return null;
}

function isBattleSettlement(source: SettlementSource): boolean {
  return source === 'battle' || source === 'elite' || source === 'boss';
}

function phaseForEnter(
  enter: ReturnType<typeof getBlockRule>['onEnter'],
  rng: Rng,
  status: InMapStatus,
): { phase: MapPhase; health: number } {
  if (enter === 'none' || enter === 'entrance') {
    return { phase: { kind: 'idle' }, health: status.health };
  }

  if (enter === 'exit') {
    const links = getMap(status.mapId).links;
    if (links?.clear || !links?.exit) {
      const cleared = beginRunClear(status, {
        reason: 'exit',
        mapId: status.mapId,
      });
      return { phase: cleared.phase, health: status.health };
    }
    const toMapId = links.exit;
    const dest = getMap(toMapId);
    return {
      phase: {
        kind: 'resolving',
        event: 'exit',
        mapTravel: { toMapId, toMapName: dest.name ?? toMapId },
      },
      health: status.health,
    };
  }

  if (enter === 'reward') {
    return {
      phase: {
        kind: 'resolving',
        event: enter,
        settlement: rollSettlement('chest', rng),
      },
      health: status.health,
    };
  }

  if (isBattleEnter(enter)) {
    // Always pause on pre-battle deck surface; duel starts after confirm.
    return {
      phase: {
        kind: 'resolving',
        event: enter,
        battlePending: createBattleEncounter(enter, rng),
      },
      health: status.health,
    };
  }

  if (enter === 'shop') {
    return {
      phase: {
        kind: 'resolving',
        event: enter,
        shopOffers: getDemoShopOffers(),
      },
      health: status.health,
    };
  }

  if (enter === 'event') {
    return {
      phase: {
        kind: 'resolving',
        event: enter,
        scriptEvent: getDemoMapEvent(),
      },
      health: status.health,
    };
  }

  return {
    phase: { kind: 'resolving', event: enter },
    health: status.health,
  };
}

/**
 * One exploration step.
 * Special tiles open their event; plain roads may roll a step-scaled ambush.
 */
export function applyMove(
  status: InMapStatus,
  direction: Direction,
  options: ApplyMoveOptions = {},
): ApplyMoveResult {
  const rng = options.rng ?? Math.random;

  if (status.phase.kind !== 'idle') {
    return {
      status: { ...status, facing: direction },
      moved: false,
      blockedReason: 'busy',
    };
  }

  const map = activeMap(status);
  const result = tryMove(map, status.position, direction);

  if (!result.moved) {
    return {
      status: { ...status, facing: direction },
      moved: false,
      blockedReason: 'wall_or_bounds',
    };
  }

  const tile = getBlockAt(map, result.position.x, result.position.y);
  const enter = getBlockRule(tile).onEnter;

  if (enter === 'none') {
    const steps = (status.stepsSinceBattle ?? 0) + 1;
    if (rollRandomEncounter(steps, rng)) {
      return {
        status: {
          ...status,
          position: result.position,
          facing: direction,
          stepsSinceBattle: 0,
          phase: {
            kind: 'resolving',
            event: 'emergency_battle',
            battlePending: createBattleEncounter('emergency_battle', rng),
          },
        },
        moved: true,
      };
    }
    return {
      status: {
        ...status,
        position: result.position,
        facing: direction,
        stepsSinceBattle: steps,
        phase: { kind: 'idle' },
      },
      moved: true,
    };
  }

  const { phase, health } = phaseForEnter(enter, rng, status);
  const startedBattle = isBattleEnter(enter);

  return {
    status: {
      ...status,
      position: result.position,
      facing: direction,
      health,
      phase,
      stepsSinceBattle: startedBattle ? 0 : (status.stepsSinceBattle ?? 0),
    },
    moved: true,
  };
}

/**
 * Finish resolving phase.
 * Settlement → apply + clear tile (except ambush); battle win → card draft;
 * battle lose with LP ≤ 0 → game over.
 * Mid-duel / script / mapTravel / cardDraft / gameOver / runClear → no-op.
 * Pre-battle deck surface (battlePending) → no-op until beginDuel / cancel.
 */
export function resolveEvent(
  status: InMapStatus,
  options: ApplyMoveOptions = {},
): InMapStatus {
  const rng = options.rng ?? Math.random;

  if (status.phase.kind !== 'resolving') return status;
  if (status.phase.battlePending && !status.phase.settlement) {
    return status;
  }
  if (status.phase.battle) {
    return status;
  }
  if (status.phase.scriptEvent) {
    return status;
  }
  if (status.phase.mapTravel) {
    return status;
  }
  if (status.phase.cardDraft) {
    return status;
  }
  if (status.phase.gameOver) {
    return status;
  }
  if (status.phase.runClear) {
    return status;
  }
  if (status.phase.pathSelect) {
    return status;
  }

  let next: InMapStatus = status;
  const settlement = status.phase.settlement;
  if (settlement) {
    next = applySettlement(status, settlement);
    // Ambush fires on road/river — do not rewrite the cell.
    if (status.phase.event !== 'emergency_battle') {
      const template = getMap(status.mapId);
      next = {
        ...next,
        blocks: setBlockAt(
          template.width,
          next.blocks,
          status.position.x,
          status.position.y,
          'road',
        ),
      };
    }

    const draftSource = draftSourceOf(settlement.source);
    if (settlement.outcome === 'win' && draftSource) {
      const draft = rollCardDraftOffer(draftSource, rng);
      return {
        ...next,
        phase: {
          kind: 'resolving',
          event: status.phase.event,
          cardDraft: draft,
        },
      };
    }

    if (
      settlement.outcome === 'lose' &&
      isBattleSettlement(settlement.source) &&
      next.health <= 0
    ) {
      return beginGameOver(next, gameOverFromSettlement(settlement));
    }
  }

  return afterEncounterClosed({ ...next, phase: { kind: 'idle' } });
}

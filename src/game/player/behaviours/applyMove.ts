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
import { revealCellsInView } from '../../map/fogOfWar';
import { applySurvivalStep } from '../survival';
import { getMemoryBeast } from '../../memento/defs';
import { fatigueRecovery, triggerFatiguePursuit } from '../../battle/pursuit';

export type ApplyMoveResult = {
  status: InMapStatus;
  moved: boolean;
  blockedReason?: 'busy' | 'wall_or_bounds';
};

export type ApplyMoveOptions = {
  rng?: Rng;
  /** Test-harness only: bypass road ambushes and fatigue pursuit without bypassing fixed nodes. */
  skipRandomEncounters?: boolean;
};

/** Turn in place (first-person / DRPG). Only while idle. */
export function turnInPlace(
  status: InMapStatus,
  facing: Direction,
): InMapStatus {
  if (status.phase.kind !== 'idle') {
    return status;
  }
  const map = activeMap(status);
  return {
    ...status,
    facing,
    revealedCells: revealCellsInView(map, status.position, facing, status.revealedCells),
  };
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
    enter === 'fatigue_battle' ||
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
        battlePending: createBattleEncounter(enter, rng, Math.max(0, status.fatiguePursuitCount - 1)),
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
  const revealedCells = revealCellsInView(map, result.position, direction, status.revealedCells);
  const survival = applySurvivalStep(
    status,
    tile,
    status.difficulty,
    status.maxHealth,
  );
  if (status.mementos.some((id) => getMemoryBeast(id)?.element === 'water')) {
    survival.burningStepsRemaining = 0;
  }
  const movedBase: InMapStatus = {
    ...status,
    ...survival,
    position: result.position,
    facing: direction,
    revealedCells,
  };

  if (survival.health <= 0) {
    return {
      status: beginGameOver(movedBase, { reason: 'lp_zero' }),
      moved: true,
    };
  }

  if (enter === 'none') {
    if (survival.stamina <= 0) {
      if (options.skipRandomEncounters) {
        return {
          status: {
            ...movedBase,
            stepsSinceBattle: status.stepsSinceBattle ?? 0,
            phase: { kind: 'idle' },
          },
          moved: true,
        };
      }
      const pursuit = triggerFatiguePursuit(status.difficulty, status.fatiguePursuitCount, status.floorFatiguePursuitCount);
      const pursuitBase = { ...movedBase, fatiguePursuitCount: pursuit.globalCount, floorFatiguePursuitCount: pursuit.floorCount, stepsSinceBattle: 0 };
      if (pursuit.exceedsFloorLimit) return { status: beginGameOver(pursuitBase, { reason: 'lp_zero' }), moved: true };
      return {
        status: {
          ...pursuitBase,
          stepsSinceBattle: 0,
          phase: {
            kind: 'resolving',
            event: 'fatigue_battle',
            battlePending: createBattleEncounter('fatigue_battle', rng, pursuit.previousGlobalCount),
          },
        },
        moved: true,
      };
    }
    // Environmental surfaces are traversal hazards, not encounter lanes.
    // Keep the road-distance counter unchanged so crossing a river/venom/lava
    // patch neither consumes nor extends the post-battle grace window.
    if (tile !== 'road') {
      return {
        status: {
          ...movedBase,
          stepsSinceBattle: status.stepsSinceBattle ?? 0,
          phase: { kind: 'idle' },
        },
        moved: true,
      };
    }
    const steps = (status.stepsSinceBattle ?? 0) + 1;
    if (!options.skipRandomEncounters && rollRandomEncounter(steps, rng)) {
      return {
        status: {
          ...movedBase,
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
        ...movedBase,
        stepsSinceBattle: steps,
        phase: { kind: 'idle' },
      },
      moved: true,
    };
  }

  let phaseStatus = movedBase;
  let pursuitScaleCount = status.fatiguePursuitCount;
  if (enter === 'fatigue_battle') {
    const pursuit = triggerFatiguePursuit(status.difficulty, status.fatiguePursuitCount, status.floorFatiguePursuitCount);
    pursuitScaleCount = pursuit.previousGlobalCount;
    phaseStatus = { ...movedBase, fatiguePursuitCount: pursuit.globalCount, floorFatiguePursuitCount: pursuit.floorCount };
    if (pursuit.exceedsFloorLimit) return { status: beginGameOver(phaseStatus, { reason: 'lp_zero' }), moved: true };
  }
  const { phase, health } = phaseForEnter(enter, rng, phaseStatus);
  const scaledPhase =
    enter === 'fatigue_battle' && phase.kind === 'resolving' && phase.battlePending
      ? { ...phase, battlePending: createBattleEncounter('fatigue_battle', rng, pursuitScaleCount) }
      : phase;
  const startedBattle = isBattleEnter(enter);

  return {
    status: {
      ...phaseStatus,
      health: Math.min(health, phaseStatus.health),
      phase: scaledPhase,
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
    if (
      status.phase.event === 'fatigue_battle' &&
      settlement.outcome === 'win'
    ) {
      const previousPursuits = status.phase.fatiguePreviousPursuits ?? Math.max(0, (next.fatiguePursuitCount ?? 0) - 1);
      const recovery = fatigueRecovery(next.maxStamina, previousPursuits);
      next = {
        ...next,
        stamina: Math.min(
          next.maxStamina,
          next.stamina + recovery,
        ),
        staminaStepCounter: 0,
      };
    }
    // Ambush fires on road/river — do not rewrite the cell.
    if (
      status.phase.event !== 'emergency_battle' &&
      status.phase.event !== 'fatigue_battle'
    ) {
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

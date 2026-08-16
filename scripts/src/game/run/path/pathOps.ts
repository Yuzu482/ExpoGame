import { createBattleEncounter } from '../../battle/session';
import { getDemoMapEvent } from '../../event/demoEvent';
import { rollSettlement, type Rng } from '../../settlement/rollSettlement';
import { getDemoShopOffers } from '../../shop/catalog';
import type { InMapStatus } from '../../player/status/inMapStatus';
import { beginRunClear } from '../runClear';
import {
  availablePathNodeIds,
  generateRunPath,
  getPathNode,
} from './generatePath';
import type { PathNode, RunPath } from './types';

export type ChoosePathResult =
  | { ok: true; status: InMapStatus }
  | {
      ok: false;
      status: InMapStatus;
      reason: 'no_path' | 'not_selecting' | 'unavailable' | 'unknown_node';
    };

export function openPathSelect(status: InMapStatus): InMapStatus {
  if (!status.runPath) return status;
  return {
    ...status,
    runPath: { ...status.runPath, activeNodeId: null },
    phase: {
      kind: 'resolving',
      event: 'entrance',
      pathSelect: true,
    },
  };
}

export function attachNewRunPath(
  status: InMapStatus,
  seed: number,
): InMapStatus {
  const runPath = generateRunPath(seed);
  return openPathSelect({
    ...status,
    seed: runPath.seed,
    runPath,
  });
}

function phaseForNode(
  node: PathNode,
  status: InMapStatus,
  rng: Rng,
): InMapStatus['phase'] {
  switch (node.kind) {
    case 'battle':
      return {
        kind: 'resolving',
        event: 'normal_battle',
        battlePending: createBattleEncounter('normal_battle', rng),
      };
    case 'elite':
      return {
        kind: 'resolving',
        event: 'elite_battle',
        battlePending: createBattleEncounter('elite_battle', rng),
      };
    case 'boss':
      return {
        kind: 'resolving',
        event: 'boss',
        battlePending: createBattleEncounter('boss', rng),
      };
    case 'shop':
      return {
        kind: 'resolving',
        event: 'shop',
        shopOffers: getDemoShopOffers(),
      };
    case 'event':
      return {
        kind: 'resolving',
        event: 'event',
        scriptEvent: getDemoMapEvent(),
      };
    case 'chest':
      return {
        kind: 'resolving',
        event: 'reward',
        settlement: rollSettlement('chest', rng),
      };
    case 'rest':
      return { kind: 'resolving', event: 'entrance' };
    case 'start':
      return {
        kind: 'resolving',
        event: 'entrance',
        pathSelect: true,
      };
    default: {
      const _exhaustive: never = node.kind;
      return _exhaustive;
    }
  }
}

/** Enter a reachable path node and open its encounter. */
export function choosePathNode(
  status: InMapStatus,
  nodeId: string,
  rng: Rng = Math.random,
): ChoosePathResult {
  if (!status.runPath) {
    return { ok: false, status, reason: 'no_path' };
  }
  if (status.phase.kind !== 'resolving' || !status.phase.pathSelect) {
    return { ok: false, status, reason: 'not_selecting' };
  }
  if (!availablePathNodeIds(status.runPath).includes(nodeId)) {
    return { ok: false, status, reason: 'unavailable' };
  }
  const node = getPathNode(status.runPath, nodeId);
  if (!node) {
    return { ok: false, status, reason: 'unknown_node' };
  }

  const runPath: RunPath = {
    ...status.runPath,
    activeNodeId: nodeId,
  };

  if (node.kind === 'rest') {
    const healed = Math.min(100, status.health + 30);
    const rested: InMapStatus = {
      ...status,
      health: healed,
      runPath,
      phase: { kind: 'resolving', event: 'entrance' },
    };
    return { ok: true, status: completePathNode(rested) };
  }

  return {
    ok: true,
    status: {
      ...status,
      runPath,
      phase: phaseForNode(node, status, rng),
    },
  };
}

/** Mark active node done → boss clear, or back to path select. */
export function completePathNode(status: InMapStatus): InMapStatus {
  const path = status.runPath;
  if (!path?.activeNodeId) {
    return path ? openPathSelect(status) : status;
  }

  const node = getPathNode(path, path.activeNodeId);
  const completedIds = path.completedIds.includes(path.activeNodeId)
    ? path.completedIds
    : [...path.completedIds, path.activeNodeId];

  const nextPath: RunPath = {
    ...path,
    currentId: path.activeNodeId,
    completedIds,
    activeNodeId: null,
  };

  const withPath = { ...status, runPath: nextPath };

  if (node?.kind === 'boss') {
    return beginRunClear(withPath, {
      reason: 'boss',
      mapId: status.mapId,
    });
  }

  return openPathSelect(withPath);
}

/**
 * After an encounter closes to idle: complete the active path node if any.
 * No-op when not on a branching run.
 */
export function afterEncounterClosed(status: InMapStatus): InMapStatus {
  if (!status.runPath) return status;
  if (status.runPath.activeNodeId) {
    return completePathNode(status);
  }
  if (status.phase.kind === 'idle') {
    return openPathSelect(status);
  }
  return status;
}

/** Back out of pre-battle without consuming the node. */
export function cancelPathBattle(status: InMapStatus): InMapStatus {
  if (!status.runPath) {
    return { ...status, phase: { kind: 'idle' } };
  }
  return openPathSelect({
    ...status,
    runPath: { ...status.runPath, activeNodeId: null },
  });
}

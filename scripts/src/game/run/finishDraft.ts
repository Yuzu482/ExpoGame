import type { InMapStatus } from '../player/status/inMapStatus';
import { completePathNode } from './path/pathOps';
import { beginRunClear, mapClearsOnBoss } from './runClear';

/**
 * After a draft closes: path node complete, map-finale boss clear, or idle.
 */
export function finishDraftPhase(status: InMapStatus): InMapStatus {
  if (status.phase.kind !== 'resolving' || !status.phase.cardDraft) {
    return status;
  }

  if (status.runPath?.activeNodeId) {
    return completePathNode(status);
  }

  const draft = status.phase.cardDraft;
  if (draft.source === 'boss' && mapClearsOnBoss(status.mapId)) {
    return beginRunClear(status, {
      reason: 'boss',
      mapId: status.mapId,
    });
  }
  return { ...status, phase: { kind: 'idle' } };
}

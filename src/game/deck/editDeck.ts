import { getCard, isKnownCard } from '../cards/registry';
import type { InMapStatus } from '../player/status/inMapStatus';
import {
  canAddToDeck,
  defaultDeckFromOwned,
  validateBattleDeck,
  type DeckValidationReason,
} from './build';
import { deckCapacityForLevel } from '../player/progression';

export type SetDeckResult =
  | { ok: true; status: InMapStatus }
  | {
      ok: false;
      status: InMapStatus;
      reason: DeckValidationReason | 'busy';
      detail?: string;
    };

/** Replace battle deck while idle, or while awaiting duel (invalid/empty deck). */
export function setBattleDeck(
  status: InMapStatus,
  deck: string[],
): SetDeckResult {
  const awaitingDuel =
    status.phase.kind === 'resolving' &&
    !!status.phase.battlePending &&
    !status.phase.battle &&
    !status.phase.settlement;
  const onPathSelect =
    status.phase.kind === 'resolving' && !!status.phase.pathSelect;

  if (status.phase.kind !== 'idle' && !awaitingDuel && !onPathSelect) {
    return { ok: false, status, reason: 'busy' };
  }
  const maxSize = deckCapacityForLevel(status.level);
  const check = validateBattleDeck(status.mementos, deck, isKnownCard, maxSize);
  if (!check.ok) {
    return {
      ok: false,
      status,
      reason: check.reason,
      detail: check.detail,
    };
  }
  return {
    ok: true,
    status: { ...status, battleDeck: [...deck] },
  };
}

export function addCardToDeckDraft(
  owned: string[],
  deck: string[],
  cardId: string,
): string[] | null {
  if (!canAddToDeck(owned, deck, cardId)) return null;
  return [...deck, cardId];
}

export function removeCardFromDeckDraft(
  deck: string[],
  index: number,
): string[] | null {
  if (index < 0 || index >= deck.length) return null;
  const next = [...deck];
  next.splice(index, 1);
  return next;
}

export function ensureDefaultDeck(status: InMapStatus): InMapStatus {
  if (status.battleDeck.length > 0) return status;
  const deck = defaultDeckFromOwned(status.mementos);
  const check = validateBattleDeck(status.mementos, deck, isKnownCard);
  if (!check.ok) return status;
  return { ...status, battleDeck: deck };
}

export {
  DECK_MAX_SIZE,
  DECK_MIN_SIZE,
  canAddToDeck,
  countIds,
  defaultDeckFromOwned,
  validateBattleDeck,
} from './build';

export type { DeckValidationReason } from './build';
export { getCard };

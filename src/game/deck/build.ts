/** Main-deck construction rules (collection → battleDeck). */

export const DECK_MIN_SIZE = 5;
export const DECK_MAX_SIZE = 15;
import { deckCapacityForLevel } from '../player/progression';

export type DeckValidationReason =
  | 'too_small'
  | 'too_large'
  | 'not_owned'
  | 'unknown_card'
  | 'empty';

export type DeckValidation =
  | { ok: true }
  | { ok: false; reason: DeckValidationReason; detail?: string };

export function countIds(ids: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of ids) {
    out[id] = (out[id] ?? 0) + 1;
  }
  return out;
}

/**
 * Deck cards must be subset of owned copies (by count), size in [min, max].
 */
export function validateBattleDeck(
  owned: string[],
  deck: string[],
  getKnown?: (id: string) => boolean,
  maxSize: number = DECK_MAX_SIZE,
): DeckValidation {
  if (deck.length === 0) {
    return { ok: false, reason: 'empty' };
  }
  if (deck.length < DECK_MIN_SIZE) {
    return {
      ok: false,
      reason: 'too_small',
      detail: `${deck.length}/${DECK_MIN_SIZE}`,
    };
  }
  if (deck.length > maxSize) {
    return {
      ok: false,
      reason: 'too_large',
      detail: `${deck.length}/${maxSize}`,
    };
  }

  const ownedCounts = countIds(owned);
  const deckCounts = countIds(deck);
  for (const [id, need] of Object.entries(deckCounts)) {
    if (getKnown && !getKnown(id)) {
      return { ok: false, reason: 'unknown_card', detail: id };
    }
    const have = ownedCounts[id] ?? 0;
    if (need > have) {
      return {
        ok: false,
        reason: 'not_owned',
        detail: `${id} need ${need} have ${have}`,
      };
    }
  }
  return { ok: true };
}

/** Put as many owned cards as possible into a legal starter deck. */
export function defaultDeckFromOwned(owned: string[], maxSize = DECK_MAX_SIZE): string[] {
  if (owned.length === 0) return [];
  return owned.slice(0, maxSize);
}

export function canAddToDeck(
  owned: string[],
  deck: string[],
  cardId: string,
  maxSize = DECK_MAX_SIZE,
): boolean {
  if (deck.length >= maxSize) return false;
  const ownedCounts = countIds(owned);
  const deckCounts = countIds(deck);
  return (deckCounts[cardId] ?? 0) < (ownedCounts[cardId] ?? 0);
}

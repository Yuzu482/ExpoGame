import { DECK_MAX_SIZE } from '../deck/build';
import type { InMapStatus } from '../player/status/inMapStatus';
import { isKnownCard } from './registry';
import { deckCapacityForLevel } from '../player/progression';

/** Guaranteed in new runs; also injected into older saves. */
export const STARTER_SPELL_FIELD_IDS = [
  'spell_spark',
  'spell_ward',
  'field_embers',
] as const;

/**
 * Ensure collection includes demo spell/field cards, and (if a deck already
 * exists) insert missing copies so they can be drawn in duels.
 * Does not invent a deck from an empty battleDeck — empty stays empty.
 */
export function ensureSpellFieldAvailability(
  status: InMapStatus,
): InMapStatus {
  let mementos = [...status.mementos];
  let battleDeck = [...status.battleDeck];
  let changed = false;
  const maxSize = deckCapacityForLevel(status.level);

  for (const id of STARTER_SPELL_FIELD_IDS) {
    if (!isKnownCard(id)) continue;
    if (!mementos.includes(id)) {
      mementos.push(id);
      changed = true;
    }
  }

  if (battleDeck.length > 0) {
    for (const id of STARTER_SPELL_FIELD_IDS) {
      const owned = mementos.filter((x) => x === id).length;
      const inDeck = battleDeck.filter((x) => x === id).length;
      if (owned > inDeck && battleDeck.length < maxSize) {
        battleDeck.push(id);
        changed = true;
      }
    }

    if (battleDeck.length > maxSize) {
      const keep = new Set<string>(STARTER_SPELL_FIELD_IDS);
      const extras = battleDeck.filter((id) => keep.has(id));
      const rest = battleDeck.filter((id) => !keep.has(id));
      battleDeck = [...extras, ...rest].slice(0, maxSize);
      changed = true;
    }
  }

  if (!changed) return status;
  return { ...status, mementos, battleDeck };
}

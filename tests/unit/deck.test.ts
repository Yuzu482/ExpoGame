import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canAddToDeck, validateBattleDeck } from '../../src/game/deck/build';
import { freezeInput } from './fixtures';

// Small named collections isolate ownership rules from the production card catalog.
const owned = freezeInput(Array.from({ length: 16 }, (_, i) => `card_${i}`));
const known = (id: string) => owned.includes(id);

describe('Battle deck validation', () => {
  it('reports an empty deck separately from an undersized deck', () => {
    assert.deepEqual(validateBattleDeck(owned, [], known), { ok: false, reason: 'empty' });
  });

  it('rejects four cards and accepts the five-card minimum', () => {
    assert.deepEqual(validateBattleDeck(owned, owned.slice(0, 4), known), {
      ok: false, reason: 'too_small', detail: '4/5',
    });
    assert.deepEqual(validateBattleDeck(owned, owned.slice(0, 5), known), { ok: true });
  });

  it('accepts fifteen cards and rejects sixteen at the default capacity', () => {
    assert.deepEqual(validateBattleDeck(owned, owned.slice(0, 15), known), { ok: true });
    assert.deepEqual(validateBattleDeck(owned, owned, known), {
      ok: false, reason: 'too_large', detail: '16/15',
    });
  });

  it('honours a supplied capacity instead of always using the starter limit', () => {
    assert.deepEqual(validateBattleDeck(owned, owned, known, 16), { ok: true });
    assert.equal(canAddToDeck(owned, owned.slice(0, 15), 'card_15', 16), true);
    assert.equal(canAddToDeck(owned, owned, 'card_15', 16), false);
  });

  it('rejects an unknown card even when its id appears in the collection', () => {
    const collection = [...owned, 'missing_card'];
    const deck = [...owned.slice(0, 4), 'missing_card'];
    assert.deepEqual(validateBattleDeck(collection, deck, known), {
      ok: false, reason: 'unknown_card', detail: 'missing_card',
    });
  });

  it('rejects a known card that the player does not own', () => {
    assert.deepEqual(validateBattleDeck(owned.slice(0, 5), owned.slice(1, 6), known), {
      ok: false, reason: 'not_owned', detail: 'card_5 need 1 have 0',
    });
  });

  it('counts duplicate copies instead of treating ownership as a set', () => {
    const collection = freezeInput(['a', 'a', 'b', 'c', 'd']);
    assert.deepEqual(validateBattleDeck(collection, ['a', 'a', 'b', 'c', 'd']), { ok: true });
    assert.deepEqual(validateBattleDeck(collection, ['a', 'a', 'a', 'b', 'c']), {
      ok: false, reason: 'not_owned', detail: 'a need 3 have 2',
    });
    assert.equal(canAddToDeck(collection, ['a'], 'a'), true);
    assert.equal(canAddToDeck(collection, ['a', 'a'], 'a'), false);
    assert.equal(canAddToDeck(collection, [], 'missing'), false);
  });

  it('blocks additions at capacity even when another owned copy is available', () => {
    assert.equal(canAddToDeck(owned, owned.slice(0, 15), 'card_15'), false);
  });
});

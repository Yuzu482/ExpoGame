import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { useItem } from '../../src/game/items/useItem';
import { freezeInput, makeStatus } from './fixtures';

describe('Exploration consumables', () => {
  it('heals by the potion amount and consumes only one matching copy', () => {
    const before = freezeInput(makeStatus({ backpack: ['item_potion', 'item_bandage', 'item_potion'] }));
    const result = useItem(before, 'item_potion');
    assert.equal(result.ok, true);
    assert.equal(result.status.health, 70);
    assert.deepEqual(result.status.backpack, ['item_bandage', 'item_potion']);
    assert.equal(before.health, 40);
    assert.equal(before.backpack.length, 3);
  });

  it('caps healing at maximum health', () => {
    const result = useItem(freezeInput(makeStatus({ health: 95, backpack: ['item_potion'] })), 'item_potion');
    assert.equal(result.ok, true);
    assert.equal(result.status.health, 100);
    assert.deepEqual(result.status.backpack, []);
  });

  it('keeps a potion when health is already full', () => {
    const before = freezeInput(makeStatus({ health: 100, backpack: ['item_potion'] }));
    assert.deepEqual(useItem(before, 'item_potion'), { ok: false, status: before, reason: 'no_effect' });
  });

  it('caps stamina restoration without healing the player', () => {
    const result = useItem(freezeInput(makeStatus({ stamina: 16, backpack: ['item_ration'] })), 'item_ration');
    assert.equal(result.ok, true);
    assert.equal(result.status.stamina, 17);
    assert.equal(result.status.health, 40);
    assert.deepEqual(result.status.backpack, []);
  });

  it('rejects a known item missing from the backpack', () => {
    const before = freezeInput(makeStatus());
    assert.deepEqual(useItem(before, 'item_potion'), { ok: false, status: before, reason: 'not_in_bag' });
  });

  it('rejects an unknown item even if its id is present in the backpack', () => {
    const before = freezeInput(makeStatus({ backpack: ['unknown_item'] }));
    assert.deepEqual(useItem(before, 'unknown_item'), { ok: false, status: before, reason: 'unknown_item' });
  });

  it('blocks item use during a resolving battle', () => {
    const before = freezeInput(makeStatus({ backpack: ['item_potion'], phase: { kind: 'resolving', event: 'normal_battle' } }));
    assert.deepEqual(useItem(before, 'item_potion'), { ok: false, status: before, reason: 'busy' });
  });

  it('allows item use while choosing a path', () => {
    const before = freezeInput(makeStatus({ backpack: ['item_bandage'], phase: { kind: 'resolving', event: 'none', pathSelect: true } }));
    const result = useItem(before, 'item_bandage');
    assert.equal(result.ok, true);
    assert.equal(result.status.health, 55);
    assert.deepEqual(result.status.phase, before.phase);
  });

  it('uses water only when it can extinguish burning', () => {
    const before = freezeInput(makeStatus({ burningStepsRemaining: 3, backpack: ['item_water_bottle', 'item_water_bottle'] }));
    const result = useItem(before, 'item_water_bottle');
    assert.equal(result.ok, true);
    assert.equal(result.status.burningStepsRemaining, 0);
    assert.deepEqual(result.status.backpack, ['item_water_bottle']);
    assert.deepEqual(useItem(freezeInput(result.status), 'item_water_bottle'), {
      ok: false, status: result.status, reason: 'no_effect',
    });
  });

  it('does not replace a stronger food effect with a weaker one', () => {
    const before = freezeInput(makeStatus({
      backpack: ['item_dried_meat'], foodHotHealthPerMove: 2, foodHotMovesRemaining: 6,
    }));
    const result = useItem(before, 'item_dried_meat');
    assert.equal(result.ok, true);
    assert.equal(result.status.stamina, 10);
    assert.equal(result.status.foodHotHealthPerMove, 2);
    assert.equal(result.status.foodHotMovesRemaining, 6);
    assert.deepEqual(result.status.backpack, []);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buyShopOffer } from '../../src/game/shop/buyShopOffer';
import { makeStatus, freezeInput } from './fixtures';

function shop(money = 20) {
  return freezeInput(makeStatus({
    money,
    backpack: ['item_bandage'],
    phase: { kind: 'resolving', event: 'shop', shopOffers: [
      { id: 'potion', name: 'Potion', price: 12, itemId: 'item_potion' },
    ] },
  }));
}

describe('Shop purchases', () => {
  it('deducts the listed price and adds one item without changing the input', () => {
    const before = shop();
    const result = buyShopOffer(before, 'potion');
    assert.equal(result.ok, true);
    assert.equal(result.status.money, 8);
    assert.deepEqual(result.status.backpack, ['item_bandage', 'item_potion']);
    assert.deepEqual(result.status.phase, before.phase);
    assert.equal(before.money, 20);
    assert.deepEqual(before.backpack, ['item_bandage']);
  });

  it('allows a purchase when the balance exactly equals the price', () => {
    const result = buyShopOffer(shop(12), 'potion');
    assert.equal(result.ok, true);
    assert.equal(result.status.money, 0);
    assert.equal(result.status.backpack.length, 2);
  });

  it('rejects an unaffordable purchase without spending gold or granting an item', () => {
    const before = shop(11);
    assert.deepEqual(buyShopOffer(before, 'potion'), {
      ok: false, status: before, reason: 'cannot_afford',
    });
  });

  it('rejects an unknown offer without changing the state', () => {
    const before = shop();
    assert.deepEqual(buyShopOffer(before, 'missing'), {
      ok: false, status: before, reason: 'unknown_offer',
    });
  });

  it('rejects purchases outside the shop', () => {
    const before = freezeInput(makeStatus());
    assert.deepEqual(buyShopOffer(before, 'potion'), {
      ok: false, status: before, reason: 'not_in_shop',
    });
  });

  it('prevents another purchase after the first has used the remaining gold', () => {
    const first = buyShopOffer(shop(12), 'potion');
    assert.equal(first.ok, true);
    const second = buyShopOffer(freezeInput(first.status), 'potion');
    assert.deepEqual(second, { ok: false, status: first.status, reason: 'cannot_afford' });
    assert.deepEqual(second.status.backpack, ['item_bandage', 'item_potion']);
  });
});

import type { InMapStatus } from '../player/status/inMapStatus';
import type { ShopOffer } from './catalog';

export type BuyShopResult =
  | { ok: true; status: InMapStatus; offer: ShopOffer }
  | {
      ok: false;
      status: InMapStatus;
      reason: 'not_in_shop' | 'unknown_offer' | 'cannot_afford';
    };

/** Purchase one offer while shop phase is open. Does not close the shop. */
export function buyShopOffer(
  status: InMapStatus,
  offerId: string,
): BuyShopResult {
  if (status.phase.kind !== 'resolving' || status.phase.event !== 'shop') {
    return { ok: false, status, reason: 'not_in_shop' };
  }

  const offers = status.phase.shopOffers ?? [];
  const offer = offers.find((o) => o.id === offerId);
  if (!offer) {
    return { ok: false, status, reason: 'unknown_offer' };
  }

  if (status.money < offer.price) {
    return { ok: false, status, reason: 'cannot_afford' };
  }

  return {
    ok: true,
    offer,
    status: {
      ...status,
      money: status.money - offer.price,
      backpack: [...status.backpack, offer.itemId],
    },
  };
}

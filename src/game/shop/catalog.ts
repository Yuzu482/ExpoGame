export type ShopOffer = {
  id: string;
  name: string;
  price: number;
  /** Placed into backpack on purchase */
  itemId: string;
};

/** Demo shop catalog — replace with per-map stock later */
export const DEMO_SHOP_OFFERS: ShopOffer[] = [
  {
    id: 'offer_potion',
    name: 'Potion',
    price: 12,
    itemId: 'item_potion',
  },
  {
    id: 'offer_ration',
    name: 'Ration',
    price: 8,
    itemId: 'item_ration',
  },
  {
    id: 'offer_bandage',
    name: 'Bandage',
    price: 15,
    itemId: 'item_bandage',
  },
];

export function getDemoShopOffers(): ShopOffer[] {
  return DEMO_SHOP_OFFERS.map((o) => ({ ...o }));
}

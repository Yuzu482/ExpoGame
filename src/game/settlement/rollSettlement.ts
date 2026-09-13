import type {
  SettlementItem,
  SettlementMemento,
  SettlementResult,
  SettlementSource,
} from './types';
import { LOOT_MEMENTO_IDS } from '../memento/defs';

/** Placeholder item pool — replace with real item table later */
const BATTLE_FOOD_ITEMS = ['item_dried_meat', 'item_root_stew', 'item_field_feast'] as const;
/** Normal battles provide food often enough to support travel, without making it routine. */
export const NORMAL_BATTLE_FOOD_CHANCE = 0.4;
const PLACEHOLDER_ITEMS = ['item_potion', 'item_ration', 'item_bandage'] as const;

export type Rng = () => number;

function intBetween(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pickOne<T>(rng: Rng, pool: readonly T[]): T {
  return pool[Math.floor(rng() * pool.length)]!;
}

function rollItems(rng: Rng): SettlementItem[] {
  const count = intBetween(rng, 0, 2);
  const items: SettlementItem[] = [];
  for (let i = 0; i < count; i++) {
    const id = pickOne(rng, PLACEHOLDER_ITEMS);
    const existing = items.find((x) => x.id === id);
    if (existing) existing.qty += 1;
    else items.push({ id, qty: 1 });
  }
  return items;
}

function rollBattleFood(rng: Rng): SettlementItem[] {
  return rng() < NORMAL_BATTLE_FOOD_CHANCE
    ? [{ id: pickOne(rng, BATTLE_FOOD_ITEMS), qty: 1 }]
    : [];
}

function rollMementos(rng: Rng): SettlementMemento[] {
  // ~40% chance of one memory beast.
  if (rng() >= 0.4) return [];
  return [{ id: pickOne(rng, LOOT_MEMENTO_IDS) }];
}

/** Chest / battle / boss tables. Deterministic if rng is seeded. */
export function rollSettlement(
  source: SettlementSource,
  rng: Rng = Math.random,
): SettlementResult {
  if (source === 'chest') {
    return {
      source,
      money: intBetween(rng, 10, 30),
      experience: intBetween(rng, 5, 15),
      items: rollItems(rng),
      mementos: rollMementos(rng),
    };
  }

  if (source === 'battle') {
    return {
      source,
      money: intBetween(rng, 5, 18),
      experience: intBetween(rng, 12, 28),
      items: [...rollItems(rng), ...rollBattleFood(rng)],
      // Cards come from post-battle draft, not auto memento grant
      mementos: [],
    };
  }

  if (source === 'elite') {
    return {
      source,
      money: intBetween(rng, 12, 28),
      experience: intBetween(rng, 20, 40),
      // Elite victories always include one food item.
      items: [...rollItems(rng), { id: pickOne(rng, BATTLE_FOOD_ITEMS), qty: 1 }],
      mementos: [],
    };
  }

  if (source === 'boss') {
    return {
      source,
      money: intBetween(rng, 20, 45),
      experience: intBetween(rng, 30, 55),
      // Boss victories always include one food item.
      items: [...rollItems(rng), { id: pickOne(rng, BATTLE_FOOD_ITEMS), qty: 1 }],
      mementos: [],
    };
  }

  // event stub
  return {
    source,
    money: intBetween(rng, 1, 5),
    experience: intBetween(rng, 1, 5),
    items: [],
    mementos: [],
  };
}

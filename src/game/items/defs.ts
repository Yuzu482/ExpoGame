/** Consumable item defs for backpack */

export type ItemEffect = {
  health?: number;
  stamina?: number;
};

export type ItemDef = {
  id: string;
  name: string;
  description: string;
  effect: ItemEffect;
};

export const ITEMS: Record<string, ItemDef> = {
  item_potion: {
    id: 'item_potion',
    name: 'Potion',
    description: 'Restore 30 HP',
    effect: { health: 30 },
  },
  item_ration: {
    id: 'item_ration',
    name: 'Ration',
    description: 'Restore 25 stamina',
    effect: { stamina: 25 },
  },
  item_bandage: {
    id: 'item_bandage',
    name: 'Bandage',
    description: 'Restore 15 HP',
    effect: { health: 15 },
  },
};

export const MAX_HEALTH = 100;
export const MAX_STAMINA = 100;

export function getItem(id: string): ItemDef | undefined {
  return ITEMS[id];
}

/** Count occurrences of each item id in backpack */
export function stackBackpack(
  backpack: string[],
): { id: string; qty: number; def: ItemDef }[] {
  const counts = new Map<string, number>();
  for (const id of backpack) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const rows: { id: string; qty: number; def: ItemDef }[] = [];
  for (const [id, qty] of counts) {
    const def = getItem(id);
    if (!def) continue;
    rows.push({ id, qty, def });
  }
  return rows.sort((a, b) => a.def.name.localeCompare(b.def.name));
}

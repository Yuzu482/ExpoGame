/** 忆念体 companion defs — fighters reference effect-library ids */

import { collectStatMods, listEffects } from './effects';

export type MemoryBeastId = string;

export type MemoryBeastDef = {
  id: MemoryBeastId;
  name: string;
  atk: number;
  def: number;
  level: number;
  element?: 'water' | 'fire' | 'shadow' | 'metal';
  /** Effect library ids (field-based rows) */
  effects: string[];
};

/**
 * Kit leans into chains:
 * - shade starts respond chains (弃影)
 * - ember / iron follow with after_chain
 * - link opens on_summon and after_chain barriers
 */
export const MEMORY_BEASTS: Record<MemoryBeastId, MemoryBeastDef> = {
  memento_ember: {
    id: 'memento_ember',
    name: 'Ember Wisp',
    atk: 10,
    def: 4,
    level: 2,
    element: 'fire',
    effects: ['eff_scorch', 'eff_blood_spark', 'eff_resonance'],
  },
  memento_shade: {
    id: 'memento_shade',
    name: 'Shade Pup',
    atk: 6,
    def: 8,
    level: 1,
    element: 'shadow',
    effects: ['eff_veil', 'eff_discard_shadow', 'eff_flip_ward'],
  },
  memento_iron: {
    id: 'memento_iron',
    name: 'Iron Echo',
    atk: 14,
    def: 10,
    level: 3,
    element: 'metal',
    effects: ['eff_bulk', 'eff_iron_pulse', 'eff_anchor'],
  },
  memento_link: {
    id: 'memento_link',
    name: 'Link Cub',
    atk: 7,
    def: 7,
    level: 2,
    effects: ['eff_echo_call', 'eff_link_barrier'],
  },
  memento_pulse: {
    id: 'memento_pulse',
    name: '脉冲核心',
    atk: 12,
    def: 8,
    level: 2,
    element: 'water',
    effects: ['eff_bulk'],
  },
  memento_repeater: {
    id: 'memento_repeater',
    name: '重发器',
    atk: 10,
    def: 10,
    level: 3,
    effects: ['eff_resonance'],
  },
};

/** Ids used by settlement loot tables */
export const LOOT_MEMENTO_IDS = [
  'memento_ember',
  'memento_shade',
  'memento_iron',
  'memento_link',
  'memento_pulse',
  'memento_repeater',
] as const;

export function getMemoryBeast(id: string): MemoryBeastDef | undefined {
  return MEMORY_BEASTS[id];
}

/** Battle ATK/DEF after passive field mods. */
export function getBattleStats(beast: MemoryBeastDef): {
  atk: number;
  def: number;
} {
  const mods = collectStatMods(beast.effects);
  return {
    atk: beast.atk + mods.atk,
    def: beast.def + mods.def,
  };
}

export function describeBeastEffects(beast: MemoryBeastDef): string[] {
  return listEffects(beast.effects).map((e) => `【${e.name}】${e.text}`);
}

/** Pick the highest-ATK owned 忆念体. */
export function pickFighter(mementos: string[]): MemoryBeastDef | null {
  let best: MemoryBeastDef | null = null;
  for (const id of mementos) {
    const def = getMemoryBeast(id);
    if (!def) continue;
    if (!best || def.atk > best.atk) best = def;
  }
  return best;
}

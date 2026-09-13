import type { SpellDef } from './types';

export const SPELLS: Record<string, SpellDef> = {
  spell_spark: {
    id: 'spell_spark',
    kind: 'spell',
    name: "Ember Spark",
    text: "Deal 6 damage.",
    ops: [{ op: 'damage_enemy', amount: 6 }],
  },
  spell_ward: {
    id: 'spell_ward',
    kind: 'spell',
    name: "Shade Ward",
    text: "Gain 5 block.",
    ops: [{ op: 'gain_block', amount: 5 }],
  },
  spell_draught: {
    id: 'spell_draught',
    kind: 'spell',
    name: "Echo Draught",
    text: "Restore 8 LP. Draw 1 card.",
    ops: [
      { op: 'heal_lp', amount: 8 },
      { op: 'draw', count: 1 },
    ],
  },
  spell_overload: {
    id: 'spell_overload',
    kind: 'spell',
    name: "Overload",
    text: "Deal 20 damage. Refresh spent monsters that have a refresh left. Each monster can refresh once per turn, shared with CL3.",
    ops: [{ op: 'damage_enemy', amount: 20 }, { op: 'refresh_units' }],
  },
  spell_surge: {
    id: 'spell_surge',
    kind: 'spell',
    name: "Surge",
    text: "Restore 10 LP. Gain 1 deployment this turn.",
    ops: [
      { op: 'heal_lp', amount: 10 },
      { op: 'gain_places', count: 1 },
    ],
  },
};

export function getSpell(id: string): SpellDef | undefined {
  return SPELLS[id];
}

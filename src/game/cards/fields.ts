import type { FieldSpellDef } from './types';

export const FIELD_SPELLS: Record<string, FieldSpellDef> = {
  field_embers: {
    id: 'field_embers',
    kind: 'field',
    name: "Scorched Ground",
    text: "Your monsters gain +3 ATK.",
    auras: [{ kind: 'player_atk', amount: 3 }],
  },
  field_mist: {
    id: 'field_mist',
    kind: 'field',
    name: "Mist Border",
    text: "Enemy intent damage -2.",
    auras: [{ kind: 'intent_damage_reduce', amount: 2 }],
  },
};

export function getFieldSpell(id: string): FieldSpellDef | undefined {
  return FIELD_SPELLS[id];
}

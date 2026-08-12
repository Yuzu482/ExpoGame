import type { FieldSpellDef } from './types';

export const FIELD_SPELLS: Record<string, FieldSpellDef> = {
  field_embers: {
    id: 'field_embers',
    kind: 'field',
    name: '灼热焦土',
    text: '我方怪兽攻击力 +3。',
    auras: [{ kind: 'player_atk', amount: 3 }],
  },
  field_mist: {
    id: 'field_mist',
    kind: 'field',
    name: '迷雾边境',
    text: '敌方意图伤害 −2。',
    auras: [{ kind: 'intent_damage_reduce', amount: 2 }],
  },
};

export function getFieldSpell(id: string): FieldSpellDef | undefined {
  return FIELD_SPELLS[id];
}

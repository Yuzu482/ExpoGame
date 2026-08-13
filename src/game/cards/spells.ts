import type { SpellDef } from './types';

export const SPELLS: Record<string, SpellDef> = {
  spell_spark: {
    id: 'spell_spark',
    kind: 'spell',
    name: '余烬火花',
    text: '对敌造成 6 点伤害。',
    ops: [{ op: 'damage_enemy', amount: 6 }],
  },
  spell_ward: {
    id: 'spell_ward',
    kind: 'spell',
    name: '影帷护符',
    text: '获得 5 点格挡。',
    ops: [{ op: 'gain_block', amount: 5 }],
  },
  spell_draught: {
    id: 'spell_draught',
    kind: 'spell',
    name: '回响药水',
    text: '回复 8 LP，并抽 1 张牌。',
    ops: [
      { op: 'heal_lp', amount: 8 },
      { op: 'draw', count: 1 },
    ],
  },
  spell_overload: {
    id: 'spell_overload',
    kind: 'spell',
    name: '过载充能',
    text: '造成 20 点伤害，并充能刷新全场单元。',
    ops: [{ op: 'damage_enemy', amount: 20 }],
  },
  spell_surge: {
    id: 'spell_surge',
    kind: 'spell',
    name: '能量涌动',
    text: '回复 10 LP，且本回合放置次数 +1。',
    ops: [
      { op: 'heal_lp', amount: 10 },
      { op: 'draw', count: 1 },
    ],
  },
};

export function getSpell(id: string): SpellDef | undefined {
  return SPELLS[id];
}

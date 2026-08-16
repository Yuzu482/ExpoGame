import type { EffectDef } from './types';

/**
 * Shared effect library. Cards reference ids; difference = which fields are set.
 * Chain-oriented rows use `optional` + `after_chain` / respond timings.
 */
export const EFFECT_LIBRARY: Record<string, EffectDef> = {
  eff_scorch: {
    id: 'eff_scorch',
    name: '灼热',
    text: '打击时伤害 +2',
    timing: 'on_strike',
    ops: [{ op: 'add_damage', value: 2 }],
  },
  eff_veil: {
    id: 'eff_veil',
    name: '影帷',
    text: '受到伤害时减伤 2',
    timing: 'on_take_damage',
    ops: [{ op: 'reduce_incoming', value: 2 }],
  },
  eff_iron_pulse: {
    id: 'eff_iron_pulse',
    name: '铁脉',
    text: '防御时反伤 3',
    timing: 'on_take_damage',
    when: { playerAction: 'guard' },
    ops: [{ op: 'reflect', value: 3 }],
  },
  eff_blood_spark: {
    id: 'eff_blood_spark',
    name: '血火花',
    text: '造成伤害时回复等同于伤害 25% 的 HP',
    timing: 'on_deal_damage',
    ops: [{ op: 'heal_from_damage', ratio: 0.25 }],
  },
  eff_bulk: {
    id: 'eff_bulk',
    name: '厚甲',
    text: '被动：防御力 +2',
    timing: 'passive',
    ops: [{ op: 'mod_def', value: 2 }],
  },
  /**
   * Respond window: flip face-down for defense vs enemy attack,
   * then may activate — banish self, draw 2. Classic CL1 starter.
   */
  eff_discard_shadow: {
    id: 'eff_discard_shadow',
    name: '弃影',
    text: '响应翻开防御时可以发动：除外这只怪兽，从牌堆抽 2 张',
    timing: 'on_flip_defend',
    optional: true,
    ops: [{ op: 'banish_self' }, { op: 'draw', value: 2 }],
  },
  /** Face-up summon — open a chain window */
  eff_echo_call: {
    id: 'eff_echo_call',
    name: '回响召集',
    text: '召唤成功时可以发动：抽 1 张牌',
    timing: 'on_summon',
    optional: true,
    ops: [{ op: 'draw', value: 1 }],
  },
  /** Follow-up after any chain link */
  eff_link_barrier: {
    id: 'eff_link_barrier',
    name: '连锁障壁',
    text: '连锁结算后可以发动：获得 4 点格挡（每场一次）',
    timing: 'after_chain',
    optional: true,
    when: { oncePerBattle: true },
    ops: [{ op: 'gain_block', value: 4 }],
  },
  eff_resonance: {
    id: 'eff_resonance',
    name: '余烬共鸣',
    text: '连锁结算后可以发动：回复 3 LP（每场一次）',
    timing: 'after_chain',
    optional: true,
    when: { oncePerBattle: true },
    ops: [{ op: 'heal_self', value: 3 }],
  },
  eff_anchor: {
    id: 'eff_anchor',
    name: '铁锚连锁',
    text: '连锁结算后可以发动：获得 3 点格挡（每场一次）',
    timing: 'after_chain',
    optional: true,
    when: { oncePerBattle: true },
    ops: [{ op: 'gain_block', value: 3 }],
  },
  /** Player-turn flip can also start a small chain */
  eff_flip_ward: {
    id: 'eff_flip_ward',
    name: '翻开护符',
    text: '翻开时可以发动：获得 2 点格挡',
    timing: 'on_flip',
    optional: true,
    ops: [{ op: 'gain_block', value: 2 }],
  },
};

export function getEffect(id: string): EffectDef | undefined {
  return EFFECT_LIBRARY[id];
}

export function listEffects(ids: string[]): EffectDef[] {
  const out: EffectDef[] = [];
  for (const id of ids) {
    const def = getEffect(id);
    if (def) out.push(def);
  }
  return out;
}

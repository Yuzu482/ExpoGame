import type { EffectDef } from './types';

/**
 * Shared effect library. Cards reference ids; difference = which fields are set.
 * Chain-oriented rows use `optional` + `after_chain` / respond timings.
 */
export const EFFECT_LIBRARY: Record<string, EffectDef> = {
  eff_scorch: {
    id: 'eff_scorch',
    name: "Scorch",
    text: "Deal +2 damage on hit.",
    timing: 'on_strike',
    ops: [{ op: 'add_damage', value: 2 }],
  },
  eff_veil: {
    id: 'eff_veil',
    name: "Shadow Veil",
    text: "Reduce incoming damage by 2.",
    timing: 'on_take_damage',
    ops: [{ op: 'reduce_incoming', value: 2 }],
  },
  eff_iron_pulse: {
    id: 'eff_iron_pulse',
    name: "Iron Vein",
    text: "Deal 3 counter damage when defending.",
    timing: 'on_take_damage',
    when: { playerAction: 'guard' },
    ops: [{ op: 'reflect', value: 3 }],
  },
  eff_blood_spark: {
    id: 'eff_blood_spark',
    name: "Blood Spark",
    text: "Heal for 25% of damage dealt.",
    timing: 'on_deal_damage',
    ops: [{ op: 'heal_from_damage', ratio: 0.25 }],
  },
  eff_bulk: {
    id: 'eff_bulk',
    name: "Plating",
    text: "Passive: +2 DEF.",
    timing: 'passive',
    ops: [{ op: 'mod_def', value: 2 }],
  },
  /**
   * Respond window: flip face-down for defense vs enemy attack,
   * then may activate — banish self, draw 2. Classic CL1 starter.
   */
  eff_discard_shadow: {
    id: 'eff_discard_shadow',
    name: "Shed Shadow",
    text: "When flipped to defend, you may banish this monster to draw 2 cards.",
    timing: 'on_flip_defend',
    optional: true,
    ops: [{ op: 'banish_self' }, { op: 'draw', value: 2 }],
  },
  /** Face-up summon — open a chain window */
  eff_echo_call: {
    id: 'eff_echo_call',
    name: "Echo Call",
    text: "On summon, you may draw 1 card.",
    timing: 'on_summon',
    optional: true,
    ops: [{ op: 'draw', value: 1 }],
  },
  /** Follow-up after any chain link */
  eff_link_barrier: {
    id: 'eff_link_barrier',
    name: "Chain Barrier",
    text: "After a chain resolves, you may gain 4 block. Once per battle.",
    timing: 'after_chain',
    optional: true,
    when: { oncePerBattle: true },
    ops: [{ op: 'gain_block', value: 4 }],
  },
  eff_resonance: {
    id: 'eff_resonance',
    name: "Ember Resonance",
    text: "After a chain resolves, you may restore 3 LP. Once per battle.",
    timing: 'after_chain',
    optional: true,
    when: { oncePerBattle: true },
    ops: [{ op: 'heal_self', value: 3 }],
  },
  eff_anchor: {
    id: 'eff_anchor',
    name: "Iron Anchor",
    text: "After a chain resolves, you may gain 3 block. Once per battle.",
    timing: 'after_chain',
    optional: true,
    when: { oncePerBattle: true },
    ops: [{ op: 'gain_block', value: 3 }],
  },
  /** Player-turn flip can also start a small chain */
  eff_flip_ward: {
    id: 'eff_flip_ward',
    name: "Flip Ward",
    text: "On flip, you may gain 2 block.",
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

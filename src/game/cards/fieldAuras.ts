import type { ActiveFieldSpell, FieldAura } from './types';

export function sumAura(
  auras: FieldAura[] | undefined,
  kind: FieldAura['kind'],
): number {
  if (!auras) return 0;
  return auras
    .filter((a) => a.kind === kind)
    .reduce((sum, a) => sum + a.amount, 0);
}

export function fieldPlayerAtkBonus(
  active: ActiveFieldSpell | null | undefined,
): number {
  return sumAura(active?.auras, 'player_atk');
}

export function fieldIntentReduce(
  active: ActiveFieldSpell | null | undefined,
): number {
  return sumAura(active?.auras, 'intent_damage_reduce');
}

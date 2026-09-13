/** Non-monster card ops / auras (lean TCG — not full YGO). */

export type SpellOp =
  | { op: 'heal_lp'; amount: number }
  | { op: 'damage_enemy'; amount: number }
  | { op: 'gain_block'; amount: number }
  | { op: 'draw'; count: number }
  | { op: 'refresh_units' }
  | { op: 'gain_places'; count: number };

export type FieldAura =
  | { kind: 'player_atk'; amount: number }
  | { kind: 'intent_damage_reduce'; amount: number };

export type SpellDef = {
  id: string;
  kind: 'spell';
  name: string;
  text: string;
  ops: SpellOp[];
};

export type FieldSpellDef = {
  id: string;
  kind: 'field';
  name: string;
  text: string;
  auras: FieldAura[];
};

export type ActiveFieldSpell = {
  cardId: string;
  name: string;
  text: string;
  auras: FieldAura[];
};

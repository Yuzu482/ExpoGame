/**
 * Field-based effect rows (YGO-style columns, not free scripts).
 * Engine calls standardized TimingId entry points; cards only fill rows.
 */

/** Standardized timing hooks — engine dispatches these, never card names. */
export type EffectTiming =
  | 'passive'
  | 'battle_start'
  | 'on_summon'
  | 'on_flip'
  | 'on_flip_defend'
  | 'on_strike'
  | 'on_guard'
  | 'on_deal_damage'
  | 'on_take_damage'
  | 'end_player_battle'
  | 'after_enemy_intent'
  /** After a chain link resolves — scan face-up monsters for follow-ups */
  | 'after_chain';

/** Optional condition columns — omit means always true */
export type EffectWhen = {
  /** Fighter HP / maxHP must be ≤ this (e.g. 0.5 = half or below) */
  hpRatioAtMost?: number;
  /** Fighter HP / maxHP must be ≥ this */
  hpRatioAtLeast?: number;
  /** Only the first successful resolve per battle */
  oncePerBattle?: boolean;
  /** Only if the player's chosen action this turn matches */
  playerAction?: 'strike' | 'guard';
};

/**
 * Result columns — what the row does.
 * Keep this union small; extend by adding ops, not custom functions.
 */
export type EffectOp =
  | { op: 'mod_atk'; value: number }
  | { op: 'mod_def'; value: number }
  | { op: 'add_damage'; value: number }
  | { op: 'ignore_def'; value: number }
  | { op: 'heal_self'; value: number }
  | { op: 'heal_from_damage'; ratio: number }
  | { op: 'reduce_incoming'; value: number }
  | { op: 'reflect'; value: number }
  | { op: 'draw'; value: number }
  | { op: 'banish_self' }
  | { op: 'gain_block'; value: number };

export type EffectDef = {
  id: string;
  name: string;
  /** Short rules text for UI */
  text: string;
  timing: EffectTiming;
  when?: EffectWhen;
  ops: EffectOp[];
  /**
   * If true, engine pauses for player confirm (pendingTiming offers).
   * Silent otherwise.
   */
  optional?: boolean;
};

export type EffectResolveCtx = {
  fighterHp: number;
  fighterMaxHp: number;
  playerAction: 'strike' | 'guard' | null;
  /** Effect ids already consumed by oncePerBattle */
  usedOnce: ReadonlySet<string>;
};

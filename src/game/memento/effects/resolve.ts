import { getEffect } from './library';
import type {
  EffectDef,
  EffectOp,
  EffectResolveCtx,
  EffectTiming,
} from './types';

export function effectMatchesWhen(
  effect: EffectDef,
  ctx: EffectResolveCtx,
): boolean {
  const when = effect.when;
  if (!when) return true;

  const ratio =
    ctx.fighterMaxHp <= 0 ? 0 : ctx.fighterHp / ctx.fighterMaxHp;

  if (when.hpRatioAtMost != null && ratio > when.hpRatioAtMost) {
    return false;
  }
  if (when.hpRatioAtLeast != null && ratio < when.hpRatioAtLeast) {
    return false;
  }
  if (when.oncePerBattle && ctx.usedOnce.has(effect.id)) {
    return false;
  }
  if (
    when.playerAction != null &&
    ctx.playerAction !== when.playerAction
  ) {
    return false;
  }
  return true;
}

export function effectsAt(
  effectIds: string[],
  timing: EffectTiming,
  ctx: EffectResolveCtx,
): EffectDef[] {
  const matched: EffectDef[] = [];
  for (const id of effectIds) {
    const def = getEffect(id);
    if (!def || def.timing !== timing) continue;
    if (!effectMatchesWhen(def, ctx)) continue;
    matched.push(def);
  }
  return matched;
}

export type StatMods = { atk: number; def: number };

/** Sum passive / battle_start mod_atk & mod_def. */
export function collectStatMods(effectIds: string[]): StatMods {
  let atk = 0;
  let def = 0;
  const ctx: EffectResolveCtx = {
    fighterHp: 1,
    fighterMaxHp: 1,
    playerAction: null,
    usedOnce: new Set(),
  };
  for (const timing of ['passive', 'battle_start'] as const) {
    for (const effect of effectsAt(effectIds, timing, ctx)) {
      for (const op of effect.ops) {
        if (op.op === 'mod_atk') atk += op.value;
        if (op.op === 'mod_def') def += op.value;
      }
    }
  }
  return { atk, def };
}

export type StrikeEffectResult = {
  addDamage: number;
  ignoreDef: number;
  usedOnce: string[];
};

export function collectStrikeOps(
  effectIds: string[],
  ctx: EffectResolveCtx,
): StrikeEffectResult {
  let addDamage = 0;
  let ignoreDef = 0;
  const usedOnce: string[] = [];

  for (const effect of effectsAt(effectIds, 'on_strike', ctx)) {
    for (const op of effect.ops) {
      applyStrikeOp(op, (v) => {
        addDamage += v.addDamage;
        ignoreDef += v.ignoreDef;
      });
    }
    if (effect.when?.oncePerBattle) usedOnce.push(effect.id);
  }

  return { addDamage, ignoreDef, usedOnce };
}

function applyStrikeOp(
  op: EffectOp,
  sink: (v: { addDamage: number; ignoreDef: number }) => void,
): void {
  if (op.op === 'add_damage') sink({ addDamage: op.value, ignoreDef: 0 });
  if (op.op === 'ignore_def') sink({ addDamage: 0, ignoreDef: op.value });
}

export type DealDamageEffectResult = {
  heal: number;
  usedOnce: string[];
  labels: string[];
};

export function collectDealDamageOps(
  effectIds: string[],
  damageDealt: number,
  ctx: EffectResolveCtx,
): DealDamageEffectResult {
  let heal = 0;
  const usedOnce: string[] = [];
  const labels: string[] = [];

  for (const effect of effectsAt(effectIds, 'on_deal_damage', ctx)) {
    for (const op of effect.ops) {
      if (op.op === 'heal_self') heal += op.value;
      if (op.op === 'heal_from_damage') {
        heal += Math.floor(damageDealt * op.ratio);
      }
    }
    labels.push(effect.name);
    if (effect.when?.oncePerBattle) usedOnce.push(effect.id);
  }

  return { heal, usedOnce, labels };
}

export type TakeDamageEffectResult = {
  reduceIncoming: number;
  reflect: number;
  usedOnce: string[];
  labels: string[];
};

export function collectTakeDamageOps(
  effectIds: string[],
  ctx: EffectResolveCtx,
): TakeDamageEffectResult {
  let reduceIncoming = 0;
  let reflect = 0;
  const usedOnce: string[] = [];
  const labels: string[] = [];

  for (const effect of effectsAt(effectIds, 'on_take_damage', ctx)) {
    for (const op of effect.ops) {
      if (op.op === 'reduce_incoming') reduceIncoming += op.value;
      if (op.op === 'reflect') reflect += op.value;
    }
    labels.push(effect.name);
    if (effect.when?.oncePerBattle) usedOnce.push(effect.id);
  }

  // on_guard timing rows (e.g. future effects that only care about guarding)
  if (ctx.playerAction === 'guard') {
    for (const effect of effectsAt(effectIds, 'on_guard', ctx)) {
      for (const op of effect.ops) {
        if (op.op === 'reduce_incoming') reduceIncoming += op.value;
        if (op.op === 'reflect') reflect += op.value;
        if (op.op === 'heal_self') {
          /* applied separately if needed */
        }
      }
      labels.push(effect.name);
      if (effect.when?.oncePerBattle) usedOnce.push(effect.id);
    }
  }

  return { reduceIncoming, reflect, usedOnce, labels };
}

export function formatEffectLine(effect: EffectDef): string {
  return `[${effect.name}]${effect.text}`;
}

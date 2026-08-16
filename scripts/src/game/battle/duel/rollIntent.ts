import type { Rng } from '../../settlement/rollSettlement';
import {
  formatIntent,
  type EnemyIntent,
  type EnemyMove,
  type EnemyPattern,
} from './intent';

/** Pick next move by weight; lightly avoid immediate repeat of same move id. */
export function rollEnemyMove(
  pattern: EnemyPattern,
  rng: Rng,
  lastMoveId?: string | null,
): EnemyMove {
  let pool = pattern.moves;
  if (lastMoveId && pool.length > 1) {
    const filtered = pool.filter((m) => m.id !== lastMoveId);
    if (filtered.length > 0) pool = filtered;
  }
  const total = pool.reduce((sum, m) => sum + m.weight, 0);
  let tick = rng() * total;
  for (const move of pool) {
    tick -= move.weight;
    if (tick <= 0) return move;
  }
  return pool[pool.length - 1]!;
}

export function cloneIntent(intent: EnemyIntent): EnemyIntent {
  switch (intent.kind) {
    case 'attack':
      return { kind: 'attack', damage: intent.damage };
    case 'defend':
      return { kind: 'defend', block: intent.block };
    case 'buff':
      return { kind: 'buff', atk: intent.atk };
    case 'attack_defend':
      return {
        kind: 'attack_defend',
        damage: intent.damage,
        block: intent.block,
      };
    case 'multi_attack':
      return {
        kind: 'multi_attack',
        hits: intent.hits,
        damage: intent.damage,
      };
    case 'drain':
      return {
        kind: 'drain',
        damage: intent.damage,
        heal: intent.heal,
      };
    case 'charge':
      return { kind: 'charge', damage: intent.damage };
  }
}

export function intentPreview(
  intent: EnemyIntent,
  atkBonus: number,
): string {
  return formatIntent(intent, atkBonus);
}

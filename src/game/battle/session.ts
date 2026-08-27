import {
  MINOR_ENEMIES,
  TEST_BOSS,
  TEST_ELITE,
  TEST_FATIGUE,
  type ThinEnemy,
} from '../enemies/minor/test_enemy';
import type { EnterEvent } from '../map/mapEvents';
import type { Rng } from '../settlement/rollSettlement';

export type ThinBattleKind = Extract<
  EnterEvent,
  'normal_battle' | 'emergency_battle' | 'fatigue_battle' | 'elite_battle' | 'boss'
>;

/** Pre-fight foe snapshot. */
export type BattleEncounter = {
  kind: ThinBattleKind;
  enemyId: string;
  enemyName: string;
  enemyAtk: number;
  enemyDef: number;
  enemyHp: number;
  /** Number of prior capped fatigue pursuits used for scaling this foe. */
  pursuitCount?: number;
};

/** Ambush leans slightly toward glass cannons (bat / mite). */
const AMBUSH_WEIGHTS: Record<string, number> = {
  test_slime: 2,
  cave_bat: 3,
  ember_mite: 3,
  ruin_gnoll: 2,
};

/** Legacy / path normal fights — even minor pool. */
const NORMAL_WEIGHTS: Record<string, number> = {
  test_slime: 3,
  cave_bat: 2,
  ember_mite: 2,
  ruin_gnoll: 2,
};

function pickWeighted(
  pool: readonly ThinEnemy[],
  weights: Record<string, number>,
  rng: Rng,
): ThinEnemy {
  let total = 0;
  for (const e of pool) total += weights[e.id] ?? 1;
  let tick = rng() * total;
  for (const e of pool) {
    tick -= weights[e.id] ?? 1;
    if (tick <= 0) return e;
  }
  return pool[pool.length - 1]!;
}

export function pickMinorEnemy(
  kind: 'normal_battle' | 'emergency_battle',
  rng: Rng = Math.random,
): ThinEnemy {
  const weights = kind === 'emergency_battle' ? AMBUSH_WEIGHTS : NORMAL_WEIGHTS;
  return pickWeighted(MINOR_ENEMIES, weights, rng);
}

export function enemyFor(
  kind: ThinBattleKind,
  rng: Rng = Math.random,
): ThinEnemy {
  if (kind === 'boss') return TEST_BOSS;
  if (kind === 'elite_battle') return TEST_ELITE;
  if (kind === 'fatigue_battle') return TEST_FATIGUE;
  return pickMinorEnemy(kind, rng);
}

export function createBattleEncounter(
  kind: ThinBattleKind,
  rng: Rng = Math.random,
  pursuitCount = 0,
): BattleEncounter {
  const enemy = enemyFor(kind, rng);
  const count = kind === 'fatigue_battle' ? Math.max(0, Math.floor(pursuitCount)) : 0;
  const scaleHp = 1 + 0.5 * count;
  return {
    kind,
    enemyId: enemy.id,
    enemyName: enemy.name,
    enemyAtk: enemy.atk,
    enemyDef: enemy.def,
    enemyHp: Math.ceil(enemy.hp * scaleHp),
    pursuitCount: count,
  };
}

/** Strike damage: ATK minus half DEF, at least 1. */
export function strikeDamage(atk: number, def: number): number {
  return Math.max(1, atk - Math.floor(def / 2));
}

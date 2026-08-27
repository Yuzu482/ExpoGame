import type { Rng } from '../settlement/rollSettlement';

/** Steps after a fight before ambush checks begin. */
export const ENCOUNTER_GRACE = 8;
/** Probability on the first eligible step. */
export const ENCOUNTER_BASE = 0.04;
/** Extra probability per step past grace. */
export const ENCOUNTER_GROWTH = 0.03;
/** Hard cap on ambush chance per step. */
export const ENCOUNTER_MAX = 0.4;
/** Absolute pity limit: never leave a player on eligible roads indefinitely. */
export const ENCOUNTER_GUARANTEE_STEPS = 24;

/**
 * Ambush chance after `steps` successful road steps since last battle.
 * No roll during grace; then rises linearly to ENCOUNTER_MAX.
 */
export function randomEncounterChance(steps: number): number {
  if (steps <= ENCOUNTER_GRACE) return 0;
  const p = ENCOUNTER_BASE + (steps - ENCOUNTER_GRACE) * ENCOUNTER_GROWTH;
  return Math.min(ENCOUNTER_MAX, p);
}

/** True if this step triggers a road ambush. */
export function rollRandomEncounter(steps: number, rng: Rng): boolean {
  if (steps >= ENCOUNTER_GUARANTEE_STEPS) return true;
  const p = randomEncounterChance(steps);
  if (p <= 0) return false;
  return rng() < p;
}

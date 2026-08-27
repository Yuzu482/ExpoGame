import type { BlockType } from '../map/mapRule';

export type RunDifficulty = 'pilgrim' | 'delver' | 'nightmare';

export const SURVIVAL_PRESET: Record<
  RunDifficulty,
  {
    maxHealth: number;
    maxStamina: number;
    /** Successful moves represented by one stamina point on open ground. */
    staminaStepsPerPoint: number;
    venomSteps: number;
    venomCurrentHealthPct: number;
    lavaMaxHealthPct: number;
  }
> = {
  pilgrim: {
    maxHealth: 20,
    maxStamina: 17,
    staminaStepsPerPoint: 1,
    venomSteps: 5,
    venomCurrentHealthPct: 0.1,
    lavaMaxHealthPct: 0.15,
  },
  delver: {
    maxHealth: 20,
    maxStamina: 15,
    staminaStepsPerPoint: 1,
    venomSteps: 5,
    venomCurrentHealthPct: 0.15,
    lavaMaxHealthPct: 0.2,
  },
  nightmare: {
    maxHealth: 20,
    maxStamina: 13,
    staminaStepsPerPoint: 1,
    venomSteps: 3,
    venomCurrentHealthPct: 0.2,
    lavaMaxHealthPct: 0.25,
  },
};

export function damageByPercent(value: number, percent: number): number {
  return Math.max(1, Math.ceil(value * percent));
}

export type SurvivalStep = {
  health: number;
  stamina: number;
  staminaStepCounter: number;
  toxinCount: number;
  nonToxicSteps: number;
  burningStepsRemaining: number;
  foodHotHealthPerMove?: number;
  foodHotMovesRemaining?: number;
};

/** Apply effects from one successful grid move only. */
export function applySurvivalStep(
  state: SurvivalStep,
  tile: BlockType,
  difficulty: RunDifficulty,
  maxHealth: number,
): SurvivalStep {
  const preset = SURVIVAL_PRESET[difficulty];
  const staminaStepCounter =
    (state.staminaStepCounter + 1) % preset.staminaStepsPerPoint;
  let stamina = Math.max(
    0,
    state.stamina - (staminaStepCounter === 0 ? 1 : 0),
  );
  let health = state.health;
  let toxinCount = state.toxinCount;
  let nonToxicSteps = state.nonToxicSteps;
  let burningStepsRemaining = state.burningStepsRemaining;
  let foodHotHealthPerMove = Math.max(0, state.foodHotHealthPerMove ?? 0);
  let foodHotMovesRemaining = Math.max(0, state.foodHotMovesRemaining ?? 0);

  if (foodHotMovesRemaining > 0 && foodHotHealthPerMove > 0) {
    health = Math.min(maxHealth, health + foodHotHealthPerMove);
    foodHotMovesRemaining -= 1;
    if (foodHotMovesRemaining === 0) foodHotHealthPerMove = 0;
  }

  if (burningStepsRemaining > 0) {
    health = Math.max(0, health - damageByPercent(maxHealth, 0.01));
    burningStepsRemaining -= 1;
  }

  if (tile === 'river') {
    burningStepsRemaining = 0;
  } else if (tile === 'venom') {
    nonToxicSteps = 0;
    toxinCount += 1;
    if (toxinCount >= preset.venomSteps) {
      health = Math.max(
        0,
        health - damageByPercent(health, preset.venomCurrentHealthPct),
      );
      toxinCount = 0;
    }
  } else {
    nonToxicSteps += 1;
    if (nonToxicSteps >= 15) {
      toxinCount = 0;
      nonToxicSteps = 0;
    }
  }

  if (tile === 'lava') {
    health = Math.max(0, health - damageByPercent(maxHealth, preset.lavaMaxHealthPct));
    stamina = Math.max(0, stamina - 5);
    if (difficulty === 'nightmare') burningStepsRemaining = 20;
  }

  return {
    health,
    stamina,
    staminaStepCounter,
    toxinCount,
    nonToxicSteps,
    burningStepsRemaining,
    foodHotHealthPerMove,
    foodHotMovesRemaining,
  };
}

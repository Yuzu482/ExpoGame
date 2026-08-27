import type { InMapStatus } from './status/inMapStatus';

export const XP_PER_LEVEL = 100;
export const BASE_DECK_CAPACITY = 15;

/** Carryable deck capacity grows by one card per level. */
export function deckCapacityForLevel(level: number): number {
  return BASE_DECK_CAPACITY + Math.max(0, Math.floor(level) - 1);
}

/** Apply cumulative XP and all rewards for newly crossed levels. */
export function awardExperience(status: InMapStatus, gained: number): InMapStatus {
  const experience = status.experience + Math.max(0, Math.floor(gained));
  const nextLevel = Math.max(1, Math.floor(experience / XP_PER_LEVEL) + 1);
  const gainedLevels = Math.max(0, nextLevel - status.level);
  if (gainedLevels === 0) return { ...status, experience };

  const maxStamina = status.maxStamina + gainedLevels * 4;
  const maxHealth = status.maxHealth + gainedLevels * 5;
  const healPerLevel = status.difficulty === 'nightmare' ? 5 : 10;
  const health = Math.min(maxHealth, status.health + gainedLevels * healPerLevel);
  const maxMana = (status.maxMana ?? 0) + (Math.floor(nextLevel / 2) - Math.floor(status.level / 2));
  return { ...status, experience, level: nextLevel, maxStamina, maxHealth, health, maxMana };
}

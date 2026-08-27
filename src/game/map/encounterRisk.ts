import { randomEncounterChance } from './randomEncounter';

export type EncounterRisk = {
  chance: number;
  level: 'green' | 'yellow' | 'red';
  color: string;
  pulseMs: number;
};

/** Visual contract for the exploration danger lamp. */
export function encounterRiskForSteps(stepsSinceBattle: number): EncounterRisk {
  const chance = randomEncounterChance(stepsSinceBattle);
  if (chance <= 0.1) return { chance, level: 'green', color: '#79d69a', pulseMs: 1500 };
  if (chance <= 0.25) return { chance, level: 'yellow', color: '#efc768', pulseMs: 820 };
  return { chance, level: 'red', color: '#f06d69', pulseMs: 420 };
}

import type { InMapStatus } from '../player/status/inMapStatus';
import { deckCapacityForLevel } from '../player/progression';
import { applySettlement } from '../settlement/applySettlement';
import { fatigueRecovery } from '../battle/pursuit';

export type RunStats = { steps: number; wins: number; itemsUsed: number; goldSpent: number; partial: boolean };
export const emptyRunStats = (): RunStats => ({ steps: 0, wins: 0, itemsUsed: 0, goldSpent: 0, partial: false });
export function recordRunStats(status: InMapStatus, delta: Partial<Omit<RunStats, 'partial'>>): InMapStatus {
  const stats = status.runStats ?? { ...emptyRunStats(), partial: true };
  return { ...status, runStats: { ...stats, steps: stats.steps + (delta.steps ?? 0), wins: stats.wins + (delta.wins ?? 0), itemsUsed: stats.itemsUsed + (delta.itemsUsed ?? 0), goldSpent: stats.goldSpent + (delta.goldSpent ?? 0) } };
}
export function parseRunStats(value: unknown): RunStats | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const v = value as Record<string, unknown>;
  if (!['steps', 'wins', 'itemsUsed', 'goldSpent'].every(key => typeof v[key] === 'number' && Number.isSafeInteger(v[key]) && (v[key] as number) >= 0) || typeof v.partial !== 'boolean') return undefined;
  return { steps: v.steps as number, wins: v.wins as number, itemsUsed: v.itemsUsed as number, goldSpent: v.goldSpent as number, partial: v.partial };
}
export function settlementGrowth(status: InMapStatus): string {
  if (status.phase.kind !== 'resolving' || !status.phase.settlement) return '';
  const after = applySettlement(status, status.phase.settlement);
  if (status.phase.event === 'fatigue_battle' && status.phase.settlement.outcome === 'win') {
    const previousPursuits = status.phase.fatiguePreviousPursuits ?? Math.max(0, after.fatiguePursuitCount - 1);
    after.stamina = Math.min(after.maxStamina, after.stamina + fatigueRecovery(after.maxStamina, previousPursuits));
  }
  const pairs: Array<[string, number, number]> = [
    ["Level", status.level, after.level], ["HP", status.health, after.health], ["Max HP", status.maxHealth, after.maxHealth],
    ["Stamina", status.stamina, after.stamina], ["Max Stamina", status.maxStamina, after.maxStamina],
    ["Max Mana", 3 + status.maxMana, 3 + after.maxMana], ["Deck capacity", deckCapacityForLevel(status.level), deckCapacityForLevel(after.level)],
  ];
  return pairs.filter(([, a, b]) => a !== b).map(([label, a, b]) => `${label} ${a} → ${b}`).join(' · ');
}

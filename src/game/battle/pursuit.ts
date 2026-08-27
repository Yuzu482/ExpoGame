import type { RunDifficulty } from '../player/survival';

export function fatiguePursuitCap(difficulty: RunDifficulty): number {
  return difficulty === 'pilgrim' ? 1 : difficulty === 'nightmare' ? 5 : 3;
}

/** Apply one fatigue trigger. The global count is intentionally capped, while
 * the floor count remains uncapped so the seventh-floor rule stays explicit. */
export function triggerFatiguePursuit(
  difficulty: RunDifficulty,
  globalCount: number,
  floorCount: number,
): { globalCount: number; floorCount: number; previousGlobalCount: number; exceedsFloorLimit: boolean } {
  const previousGlobalCount = Math.max(0, Math.floor(globalCount));
  return {
    previousGlobalCount,
    globalCount: Math.min(fatiguePursuitCap(difficulty), previousGlobalCount + 1),
    floorCount: Math.max(0, Math.floor(floorCount)) + 1,
    exceedsFloorLimit: Math.max(0, Math.floor(floorCount)) + 1 > 7,
  };
}

export function fatigueRecovery(maxStamina: number, previousGlobalCount: number): number {
  const base = Math.ceil(maxStamina * 0.2);
  return previousGlobalCount >= 1 ? Math.ceil(base / 2) : base;
}

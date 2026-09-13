/** Player duel resource caps (not full TCG — just encounter rules). */

export type DuelRules = {
  /** Mental load: maximum monsters on the field. */
  mentalLoad: number;
  /** Normal summon limit: summons or sets per turn (default: 1). */
  normalSummonLimit: number;
  /** Cards drawn during each turn's draw phase. */
  drawCount: number;
  /** Maximum cards kept in hand at the end of a turn. */
  handLimit: number;
};

export const DEFAULT_DUEL_RULES: DuelRules = {
  mentalLoad: 3,
  normalSummonLimit: 1,
  drawCount: 1,
  handLimit: 5,
};

export function mergeDuelRules(
  partial?: Partial<DuelRules>,
): DuelRules {
  return { ...DEFAULT_DUEL_RULES, ...partial };
}

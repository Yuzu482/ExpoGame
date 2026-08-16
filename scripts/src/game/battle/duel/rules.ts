/** Player duel resource caps (not full TCG — just encounter rules). */

export type DuelRules = {
  /** 精神负荷：场上最多几只怪兽 */
  mentalLoad: number;
  /** 通常召唤限制：每回合可通常召唤 / 盖放几次（默认 1） */
  normalSummonLimit: number;
  /** 抽牌数：每回合抽牌阶段抽几张 */
  drawCount: number;
  /** 手牌上限：回合结束时最多保留几张 */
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

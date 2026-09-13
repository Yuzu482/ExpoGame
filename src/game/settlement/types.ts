/** Settlement payload shown on reward UI, then applied to InMapStatus */

export type SettlementSource = 'chest' | 'battle' | 'elite' | 'event' | 'boss';

export type SettlementItem = {
  id: string;
  qty: number;
};

/** Memory beast reference; the full card definition is resolved later. */
export type SettlementMemento = {
  id: string;
};

export type SettlementResult = {
  source: SettlementSource;
  money: number;
  experience: number;
  items: SettlementItem[];
  /** Memory beast IDs granted by loot. */
  mementos: SettlementMemento[];
  /** Set by battle; omitted for chest */
  outcome?: 'win' | 'lose';
  /** Encounter readout for SettlementPanel */
  battleSummary?: {
    fighterId: string | null;
    fighterName: string;
    fighterAtk: number;
    enemyId: string;
    enemyName: string;
    enemyAtk: number;
    rounds?: number;
  };
};

export function formatSettlement(result: SettlementResult): string {
  const items =
    result.items.length === 0
      ? '—'
      : result.items.map((i) => `${i.id}×${i.qty}`).join(',');
  const mem =
    result.mementos.length === 0
      ? '—'
      : result.mementos.map((m) => m.id).join(',');
  return `money+${result.money} exp+${result.experience} items[${items}] Cards[${mem}]`;
}

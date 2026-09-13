import { DeckBuilderPanel } from './DeckBuilderPanel';
import type { BattleEncounter } from '../game/battle/session';

type Props = {
  visible: boolean;
  maxSize?: number;
  encounter: BattleEncounter;
  owned: string[];
  draft: string[];
  onChangeDraft: (next: string[]) => void;
  onConfirm: () => void;
  notice?: string | null;
};

/** Encounter gate shares the exact loadout surface and card-face interaction. */
export function PreBattleDeckSurface({ visible, encounter, owned, draft, onChangeDraft, onConfirm, notice, maxSize }: Props) {
  const encounterNotice = `${encounter.enemyName} · HP ${encounter.enemyHp} · ATK ${encounter.enemyAtk} / DEF ${encounter.enemyDef}${notice ? ` · ${notice}` : ''}`;
  return <DeckBuilderPanel maxSize={maxSize} visible={visible} owned={owned} draft={draft} onChangeDraft={onChangeDraft} onSave={onConfirm} onClose={() => undefined} hideClose saveLabel="Fight" notice={encounterNotice} />;
}

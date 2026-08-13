import { getMemoryBeast, type MemoryBeastDef } from '../memento/defs';
import { getFieldSpell } from './fields';
import { getSpell } from './spells';
import type { FieldSpellDef, SpellDef } from './types';

export type CardDef =
  | (MemoryBeastDef & { kind: 'monster' })
  | SpellDef
  | FieldSpellDef;

export function getCard(id: string): CardDef | undefined {
  const beast = getMemoryBeast(id);
  if (beast) return { ...beast, kind: 'monster' };
  const spell = getSpell(id);
  if (spell) return spell;
  const field = getFieldSpell(id);
  if (field) return field;
  return undefined;
}

export function isKnownCard(id: string): boolean {
  return Boolean(getCard(id));
}

export function cardDisplayName(id: string): string {
  return getCard(id)?.name ?? id;
}

export function cardKindLabel(kind: CardDef['kind']): string {
  switch (kind) {
    case 'monster':
      return '怪兽';
    case 'spell':
      return '魔法';
    case 'field':
      return '场地';
  }
}

export { SPELLS } from './spells';
export { FIELD_SPELLS } from './fields';
export type { SpellDef, FieldSpellDef, SpellOp, FieldAura, ActiveFieldSpell } from './types';

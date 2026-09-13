/**
 * Per-card kit for grid duel: arrows + how the card behaves in a chain.
 */

import { getBattleStats, getMemoryBeast } from '../../memento/defs';
import { getCard } from '../../cards/registry';
import type { ArrowDir } from './types';

export type GridCardRole = 'unit' | 'spell' | 'field';

export type GridCardKit = {
  role: GridCardRole;
  name: string;
  arrows: ArrowDir[];
  /** Defaults to the number of arrows when omitted. */
  chainLimit?: number;
  atk: number;
  def: number;
  effectIds: string[];
  /** Can activate a field directly or open a monster chain from a cell */
  canOpen: boolean;
  /** Can follow an existing chain */
  canFollow: boolean;
  /** Base damage when used in chain (units use atk; spells fixed) */
  chainDamage: number;
  /** Base block when used in chain */
  chainBlock: number;
  /** Base heal when used in chain */
  chainHeal: number;
  /** Mana paid when played from hand. Units never spend mana. */
  manaCost?: number;
};

const UNIT_KIT: Record<
  string,
  Omit<GridCardKit, 'role' | 'name' | 'atk' | 'def' | 'effectIds'>
> = {
  memento_ember: {
    arrows: ['E', 'S'],
    canOpen: true,
    canFollow: true,
    chainDamage: 0, // use atk
    chainBlock: 0,
    chainHeal: 0,
  },
  memento_shade: {
    arrows: ['W', 'N'],
    canOpen: true,
    canFollow: true,
    chainDamage: 0,
    chainBlock: 4,
    chainHeal: 0,
  },
  memento_iron: {
    arrows: ['N', 'E'],
    canOpen: true,
    canFollow: true,
    chainDamage: 0,
    chainBlock: 3,
    chainHeal: 0,
  },
  memento_link: {
    arrows: ['E', 'W'],
    canOpen: true,
    canFollow: true,
    chainDamage: 0,
    chainBlock: 2,
    chainHeal: 0,
  },
  memento_pulse: {
    arrows: ['E', 'W'],
    canOpen: true,
    canFollow: true,
    chainDamage: 0,
    chainBlock: 6,
    chainHeal: 0,
  },
  memento_repeater: {
    arrows: ['N', 'E', 'S', 'W'],
    canOpen: true,
    canFollow: true,
    chainDamage: 0,
    chainBlock: 4,
    chainHeal: 0,
  },
};

const FIELD_KIT: Record<
  string,
  Omit<GridCardKit, 'role' | 'name' | 'atk' | 'def' | 'effectIds' | 'arrows'>
> = {
  field_embers: {
    canOpen: true,
    canFollow: false,
    chainDamage: 3,
    chainBlock: 0,
    chainHeal: 0,
  },
  field_mist: {
    canOpen: true,
    canFollow: false,
    chainDamage: 0,
    chainBlock: 4,
    chainHeal: 0,
  },
};

export function getGridCardKit(cardId: string): GridCardKit | null {
  const card = getCard(cardId);
  if (!card) return null;

  if (card.kind === 'monster') {
    const beast = getMemoryBeast(cardId);
    if (!beast) return null;
    const stats = getBattleStats(beast);
    const base = UNIT_KIT[cardId] ?? {
      arrows: ['E'] as ArrowDir[],
      canOpen: true,
      canFollow: true,
      chainDamage: 0,
      chainBlock: 0,
      chainHeal: 0,
    };
    return {
      role: 'unit',
      name: beast.name,
      arrows: [...base.arrows],
      chainLimit: base.chainLimit ?? base.arrows.length,
      atk: stats.atk,
      def: stats.def,
      effectIds: [...beast.effects],
      canOpen: base.canOpen,
      canFollow: base.canFollow,
      chainDamage: base.chainDamage > 0 ? base.chainDamage : stats.atk,
      chainBlock: base.chainBlock,
      chainHeal: base.chainHeal,
    };
  }

  if (card.kind === 'spell') {
    return {
      role: 'spell',
      name: card.name,
      arrows: [],
      chainLimit: 0,
      atk: 0,
      def: 0,
      effectIds: [],
      canOpen: false,
      canFollow: false,
      chainDamage: card.ops.reduce((sum, op) => sum + (op.op === 'damage_enemy' ? op.amount : 0), 0),
      chainBlock: card.ops.reduce((sum, op) => sum + (op.op === 'gain_block' ? op.amount : 0), 0),
      chainHeal: card.ops.reduce((sum, op) => sum + (op.op === 'heal_lp' ? op.amount : 0), 0),
    };
  }

  // Fields can now be played directly from hand into the single field slot.
  const base = FIELD_KIT[cardId] ?? {
    canOpen: true,
    canFollow: false,
    chainDamage: 2,
    chainBlock: 2,
    chainHeal: 0,
  };
  return {
    role: 'field',
    name: card.name,
    arrows: [],
    chainLimit: 0,
    atk: 0,
    def: 0,
    effectIds: [],
    ...base,
  };
}

/**
 * Chain depth bonus multiplier on damage/block/heal from link.
 * CL1 = 1.0, CL2 linked = 1.2, CL3 linked = 1.35; unlinked follow = 1.0.
 * Higher-order value should primarily come from card/field synergies, not a
 * blanket scalar that makes every long chain the obvious answer.
 */
export function chainBonusMultiplier(depth: number, linked: boolean): number {
  if (!linked || depth <= 1) return 1;
  if (depth === 2) return 1.2;
  return 1.35;
}

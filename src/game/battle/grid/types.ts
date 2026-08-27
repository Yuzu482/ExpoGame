/** 3×3 summon grid + arrow links + chain bonus (S1). */

import type { ThinBattleKind } from '../session';
import type { EnemyIntent } from '../duel/intent';
import type { ActiveFieldSpell } from '../../cards/types';

export type ArrowDir = 'N' | 'E' | 'S' | 'W';

export type GridPhase = 'main' | 'chain' | 'discard';

export type GridLogLine = {
  turn: number;
  phase: GridPhase | 'open';
  text: string;
};

/** Occupant of one of nine fixed summon cells. */
export type GridUnit = {
  uid: string;
  cardId: string;
  name: string;
  atk: number;
  def: number;
  /** 1–2 link arrows toward orthogonal neighbors */
  arrows: ArrowDir[];
  /** Maximum chain links this unit may contribute during one turn. */
  chainLimit?: number;
  /** Links already contributed during the current turn. */
  chainUses?: number;
  /** Arrow directions consumed by links during the current turn. */
  spentArrows?: ArrowDir[];
  effectIds: string[];
  /** Already used as a chain link this player turn */
  chainedThisTurn: boolean;
  /** Spells may occupy a cell for the current turn; legacy units omit this. */
  role?: 'unit' | 'spell';
  expiresTurn?: number;
  incomingArrows?: number;
};

export type ChainLink = {
  depth: number;
  /** Source cell, or null if pure hand spell */
  cell: number | null;
  cardId: string;
  label: string;
  damage: number;
  blockGain: number;
  heal: number;
  /** Whether arrow-connection bonus applied */
  linked: boolean;
};

export type HandCard = {
  instanceId: string;
  cardId: string;
};

export type GridDamagePreviewLink = {
  depth: number;
  cell: number;
  label: string;
  damage: number;
  multiplier: number;
  linked: boolean;
};

export type GridDamagePreview = {
  maxDamage: number;
  links: GridDamagePreviewLink[];
};

export type PendingChain = {
  links: ChainLink[];
  /** Last link cell (for arrow follow); null if hand-only */
  tipCell: number | null;
  /** Hand instance IDs that can follow */
  followHandInstanceIds: string[];
  /** Grid cells that can follow (pointed by tip / connected) */
  followCells: number[];
};

export type GridRules = {
  handLimit: number;
  drawCount: number;
  /** Places (summons) allowed per turn */
  placeLimit: number;
  maxChain: number;
  chainRefreshThreshold?: number;
};

export const DEFAULT_GRID_RULES: GridRules = {
  handLimit: 5,
  drawCount: 1,
  placeLimit: 2,
  maxChain: 3,
  chainRefreshThreshold: 3,
};

export type GridDuelSession = {
  /** Discriminant for UI / adapters */
  mode: 'grid_v1';
  kind: ThinBattleKind;
  rules: GridRules;
  turn: number;
  phase: GridPhase;
  placesThisTurn: number;
  /** Consumables are deliberately limited to one successful use each player turn. */
  itemsUsedThisTurn?: number;

  enemyId: string;
  enemyName: string;
  enemyAtk: number;
  enemyDef: number;
  enemyHp: number;
  enemyMaxHp: number;
  pursuitCount: number;
  enemyBlock: number;
  enemyAtkBonus: number;
  intent: EnemyIntent;
  intentMoveId: string;
  lastMoveId: string | null;

  playerLp: number;
  playerLpMax: number;
  playerBlock: number;

  /** The latest field card activated during this duel. */
  activeField: ActiveFieldSpell | null;

  spellEnergy: number;
  maxSpellEnergy: number;
  /** Independent spell resource. Legacy spellEnergy remains chain charge. */
  mana?: number;
  maxMana?: number;

  deck: string[];
  hand: HandCard[];
  graveyard: string[];
  /** Length 9, row-major: 0 1 2 / 3 4 5 / 6 7 8 */
  grid: (GridUnit | null)[];

  pendingChain: PendingChain | null;
  log: GridLogLine[];
};

export type GridCommand =
  | { type: 'place'; handInstanceId: string; cell: number }
  | { type: 'rotate'; cell: number }
  | { type: 'open_cell'; cell: number }
  | { type: 'open_hand'; handInstanceId: string }
  | { type: 'follow_hand'; handInstanceId: string }
  | { type: 'follow_cell'; cell: number }
  | { type: 'pass_chain' }
  | { type: 'end_turn' }
  | { type: 'discard'; handInstanceId: string }
  | { type: 'use_item'; itemId: string }
  | { type: 'clear_field' }
  /** UI alias: end turn when main; pass chain when chaining */
  | { type: 'advance' };

export type GridCommandResult =
  | { ok: true; session: GridDuelSession; ended: false }
  | { ok: true; session: GridDuelSession; ended: true; won: boolean }
  | {
      ok: false;
      session: GridDuelSession;
      reason: string;
    };

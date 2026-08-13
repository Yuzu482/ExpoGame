/** 3×3 summon grid + arrow links + chain bonus (S1). */

import type { ThinBattleKind } from '../session';
import type { EnemyIntent } from '../duel/intent';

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

export type PendingChain = {
  links: ChainLink[];
  /** Last link cell (for arrow follow); null if hand-only */
  tipCell: number | null;
  /** Hand indexes that can follow */
  followHand: number[];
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

  enemyId: string;
  enemyName: string;
  enemyAtk: number;
  enemyDef: number;
  enemyHp: number;
  enemyMaxHp: number;
  enemyBlock: number;
  enemyAtkBonus: number;
  intent: EnemyIntent;
  intentMoveId: string;
  lastMoveId: string | null;

  playerLp: number;
  playerLpMax: number;
  playerBlock: number;

  spellEnergy: number;
  maxSpellEnergy: number;

  deck: string[];
  hand: string[];
  graveyard: string[];
  /** Length 9, row-major: 0 1 2 / 3 4 5 / 6 7 8 */
  grid: (GridUnit | null)[];

  pendingChain: PendingChain | null;
  log: GridLogLine[];
};

export type GridCommand =
  | { type: 'place'; handIndex: number; cell: number }
  | { type: 'rotate'; cell: number }
  | { type: 'open_cell'; cell: number }
  | { type: 'open_hand'; handIndex: number }
  | { type: 'follow_hand'; handIndex: number }
  | { type: 'follow_cell'; cell: number }
  | { type: 'pass_chain' }
  | { type: 'end_turn' }
  | { type: 'discard'; handIndex: number }
  | { type: 'use_item'; itemId: string }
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

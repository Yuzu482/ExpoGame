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
  /** Turn of the last in-turn refresh; CL3 and spells share one allowance. */
  refreshedTurn?: number;
  fullLinkUsedTurn?: number;
  overlayUsedTurn?: number;
  effectIds: string[];
  /** Already used as a chain link this player turn */
  chainedThisTurn: boolean;
  /** Face-down units do not participate in arrows or opening until flipped. */
  faceDown?: boolean;
  /** Spells may occupy a cell for the current turn; legacy units omit this. */
  role?: 'unit' | 'spell';
  expiresTurn?: number;
  incomingArrows?: number;
};

export type ChainLink = {
  depth: number;
  /** Source monster cell (null retained for legacy command compatibility) */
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

export type PendingEffect = {
  effectId: string;
  timing: string;
  sourceCell: number | null;
  /** Phase/action to resume after accept or reject. */
  resume: 'main' | 'chain' | 'enemy_intent' | 'end_turn';
  /** Resume an automatic pass after the last visited cell, even after CL3 refresh. */
  nextAutoCell?: number;
  /** Remaining offers from the same deterministic dispatch. */
  offerIds?: string[];
  /** Source cell for each remaining offer, aligned with offerIds. */
  offerSources?: Array<number | null>;
};

export type PendingChain = {
  links: ChainLink[];
  /** Last link cell (for arrow follow); null if hand-only */
  tipCell: number | null;
  /** Legacy field, always empty: only deployed monsters can follow */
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
  bonusPlacesThisTurn?: number;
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

  /** The sole resource spent to cast spells and fields. */
  mana?: number;
  maxMana?: number;

  deck: string[];
  hand: HandCard[];
  graveyard: string[];
  /** Length 9, row-major: 0 1 2 / 3 4 5 / 6 7 8 */
  grid: (GridUnit | null)[];

  pendingChain: PendingChain | null;
  /** Optional effect offer; legacy sessions omit this safely. */
  pendingEffect?: PendingEffect | null;
  /** Effect ids successfully resolved once in this battle. */
  usedEffects?: string[];
  /** Banish zone, stored as card ids. */
  banished?: string[];
  log: GridLogLine[];
};

export type GridCommand =
  | { type: 'full_link'; cell: number }
  | { type: 'overlay'; cell: number; materialCells: number[] }
  | { type: 'place'; handInstanceId: string; cell: number; faceDown?: boolean }
  | { type: 'flip'; cell: number }
  | { type: 'resolve_effect'; effectId: string; accept: boolean }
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

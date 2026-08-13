import type { EnterEvent } from '../../map/mapEvents';
import type { MapProgressTable } from '../../map/mapProgress';
import type { BlockType } from '../../map/mapRule';
import type { BattleEncounter } from '../../battle/session';
import type { DuelRules } from '../../battle/duel/rules';
import type { GridDuelSession } from '../../battle/grid';
import type { CardDraftOffer } from '../../cards/cardDraft';
import type { MapScriptEvent } from '../../event/demoEvent';
import type { GameOverState } from '../../run/gameOver';
import type { RunClearState } from '../../run/runClear';
import type { RunPath } from '../../run/path/types';
import type { SettlementResult } from '../../settlement/types';
import type { ShopOffer } from '../../shop/catalog';
import type { Direction, Position } from '../behaviours/movement';

/** Pending floor transition from an exit tile */
export type MapTravelPending = {
  toMapId: string;
  toMapName?: string;
};

/** Exploration session: idle on map, or locked while resolving a tile event */
export type MapPhase =
  | { kind: 'idle' }
  | {
      kind: 'resolving';
      event: EnterEvent;
      settlement?: SettlementResult;
      shopOffers?: ShopOffer[];
      /** Rare: battle tile but deck empty — show encounter only */
      battlePending?: BattleEncounter;
      /** Active formal duel (3×3 grid + arrow chains) */
      battle?: GridDuelSession;
      scriptEvent?: MapScriptEvent;
      /** Exit tile → confirm travel to linked map */
      mapTravel?: MapTravelPending;
      /** Post-battle card pick (after settlement confirm on win) */
      cardDraft?: CardDraftOffer;
      /** LP ≤ 0 — journey failed until acknowledge */
      gameOver?: GameOverState;
      /** Journey complete — acknowledge clears slot */
      runClear?: RunClearState;
      /** Branching-path pick (formal roguelike run) */
      pathSelect?: boolean;
    };

export type InMapStatus = {
  mapId: string;
  blocks: BlockType[];
  mapProgress: MapProgressTable;
  position: Position;
  facing: Direction;
  phase: MapPhase;
  stamina: number;
  health: number;
  money: number;
  level: number;
  experience: number;
  backpack: string[];
  /**
   * Owned card copies (monsters / spells / fields) by id.
   * Name kept for save compatibility; not monsters-only anymore.
   */
  mementos: string[];
  /**
   * Constructed main deck for encounters (subset of mementos by copy count).
   * Empty = not built yet; battle requires a valid deck.
   */
  battleDeck: string[];
  /** Overrides for encounter duel caps */
  duelRules?: Partial<DuelRules>;
  /** Run RNG seed (path / future loot) */
  seed?: number;
  /**
   * Successful road steps since last battle (tile or ambush).
   * Drives random-encounter chance; reset when any fight starts.
   */
  stepsSinceBattle: number;
  /** Branching path graph for the current act (formal runs) */
  runPath?: RunPath;
};

export type CreateInMapStatusInput = {
  mapId: string;
  blocks: BlockType[];
  mapProgress?: MapProgressTable;
  position: Position;
  facing?: Direction;
  stamina?: number;
  health?: number;
  money?: number;
  level?: number;
  experience?: number;
  backpack?: string[];
  mementos?: string[];
  battleDeck?: string[];
  duelRules?: Partial<DuelRules>;
  seed?: number;
  stepsSinceBattle?: number;
  runPath?: RunPath;
};

export function createInMapStatus(input: CreateInMapStatusInput): InMapStatus {
  return {
    mapId: input.mapId,
    blocks: [...input.blocks],
    mapProgress: input.mapProgress ? { ...input.mapProgress } : {},
    position: { ...input.position },
    facing: input.facing ?? 'down',
    phase: { kind: 'idle' },
    stamina: input.stamina ?? 100,
    health: input.health ?? 100,
    money: input.money ?? 0,
    level: input.level ?? 1,
    experience: input.experience ?? 0,
    backpack: input.backpack ? [...input.backpack] : [],
    mementos: input.mementos ? [...input.mementos] : [],
    battleDeck: input.battleDeck ? [...input.battleDeck] : [],
    duelRules: input.duelRules ? { ...input.duelRules } : undefined,
    seed: input.seed,
    stepsSinceBattle: input.stepsSinceBattle ?? 0,
    runPath: input.runPath
      ? {
          ...input.runPath,
          nodes: input.runPath.nodes.map((n) => ({
            ...n,
            nextIds: [...n.nextIds],
          })),
          completedIds: [...input.runPath.completedIds],
        }
      : undefined,
  };
}

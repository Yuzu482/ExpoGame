import type { EnterEvent } from '../../map/mapEvents';
import { emptyRunStats, type RunStats } from '../../run/runFeedback';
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
import { SURVIVAL_PRESET, type RunDifficulty } from '../survival';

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
      /** Prior pursuits captured by the completed encounter, before counter capping. */
      fatiguePreviousPursuits?: number;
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
  runStats?: RunStats;
  mapId: string;
  blocks: BlockType[];
  mapProgress: MapProgressTable;
  /** Persisted fog-of-war discovery keys (`x,y`) for the active floor. */
  revealedCells: string[];
  position: Position;
  facing: Direction;
  phase: MapPhase;
  stamina: number;
  maxStamina: number;
  health: number;
  maxHealth: number;
  /** Permanent bonus above the battle base mana cap of 3. */
  maxMana: number;
  difficulty: RunDifficulty;
  /** Cross-floor fatigue pursuit count, capped by difficulty. */
  fatiguePursuitCount: number;
  /** Fatigue pursuits triggered on the active floor; resets on travel. */
  floorFatiguePursuitCount: number;
  /** Successful moves modulo the configured cadence; each move costs one stamina by default. */
  staminaStepCounter: number;
  /** Pending venom movement count; clears after 15 non-venom moves. */
  toxinCount: number;
  nonToxicSteps: number;
  /** Successful moves remaining for the nightmare lava burn. */
  burningStepsRemaining: number;
  /** Move-count food regeneration, persisted across saves and floor travel. */
  foodHotHealthPerMove: number;
  foodHotMovesRemaining: number;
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
  revealedCells?: string[];
  position: Position;
  facing?: Direction;
  stamina?: number;
  maxStamina?: number;
  health?: number;
  maxHealth?: number;
  maxMana?: number;
  difficulty?: RunDifficulty;
  fatiguePursuitCount?: number;
  floorFatiguePursuitCount?: number;
  staminaStepCounter?: number;
  toxinCount?: number;
  nonToxicSteps?: number;
  burningStepsRemaining?: number;
  foodHotHealthPerMove?: number;
  foodHotMovesRemaining?: number;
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
  const difficulty = input.difficulty ?? 'delver';
  const preset = SURVIVAL_PRESET[difficulty];

  return {
    runStats: emptyRunStats(),
    mapId: input.mapId,
    blocks: [...input.blocks],
    mapProgress: input.mapProgress ? { ...input.mapProgress } : {},
    revealedCells: input.revealedCells ? [...input.revealedCells] : [],
    position: { ...input.position },
    facing: input.facing ?? 'down',
    phase: { kind: 'idle' },
    stamina: input.stamina ?? preset.maxStamina,
    maxStamina: input.maxStamina ?? preset.maxStamina,
    health: input.health ?? preset.maxHealth,
    maxHealth: input.maxHealth ?? preset.maxHealth,
    maxMana: input.maxMana ?? 0,
    difficulty,
    fatiguePursuitCount: Math.max(0, Math.floor(input.fatiguePursuitCount ?? 0)),
    floorFatiguePursuitCount: Math.max(0, Math.floor(input.floorFatiguePursuitCount ?? 0)),
    staminaStepCounter: input.staminaStepCounter ?? 0,
    toxinCount: input.toxinCount ?? 0,
    nonToxicSteps: input.nonToxicSteps ?? 0,
    burningStepsRemaining: input.burningStepsRemaining ?? 0,
    foodHotHealthPerMove: Math.max(0, Math.floor(input.foodHotHealthPerMove ?? 0)),
    foodHotMovesRemaining: Math.max(0, Math.floor(input.foodHotMovesRemaining ?? 0)),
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

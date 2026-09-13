import { checkpointAction, isCheckpoint } from '../storage/checkpointPolicy';
import { useAppLifecycleStore } from './appLifecycleStore';
import { recordRunStats } from '../game/run/runFeedback';
import { create } from 'zustand';

import { chooseEventOption, type ChooseEventResult } from '../game/event/chooseEventOption';
import {
  beginDuel,
  cancelBattlePending,
  type BeginDuelResult,
} from '../game/battle/duel/beginDuel';
import { duelAct, type DuelActResult } from '../game/battle/duel/duelAct';
import type { DuelCommand } from '../game/battle/duel/duelAct';
import {
  defaultDeckFromOwned,
  setBattleDeck,
  type SetDeckResult,
} from '../game/deck/editDeck';
import { useItem, type UseItemResult } from '../game/items/useItem';
import { DEMO_MAP } from '../game/map/demo';
import { cellKey } from '../game/map/fogOfWar';
import { prepareRunDungeon } from '../game/map/generateDungeon';
import {
  applyMove,
  type ApplyMoveOptions,
  resolveEvent,
  turnInPlace,
  type ApplyMoveResult,
} from '../game/player/behaviours/applyMove';
import type { Direction } from '../game/player/behaviours/movement';
import { startOnMap } from '../game/player/startOnMap';
import type { InMapStatus } from '../game/player/status/inMapStatus';
import { buyShopOffer, type BuyShopResult } from '../game/shop/buyShopOffer';
import {
  cancelMapTravel,
  confirmMapTravel,
  type TravelResult,
} from '../game/player/travelToMap';
import { ensureSpellFieldAvailability } from '../game/cards/ensureSpellField';
import {
  confirmCardDraft,
  skipCardDraft,
  type ApplyDraftResult,
} from '../game/cards/cardDraft';
import { beginGameOver, isRunFailed } from '../game/run/gameOver';
import { debugZeroHealth } from '../game/run/debugZeroHealth';
import { debugClearRun } from '../game/run/debugClearRun';
import {
  choosePathNode,
  type ChoosePathResult,
} from '../game/run/path/pathOps';
import {
  clearRunSave,
  peekRunSaveMeta,
  readRunSave,
  type SaveSlotId,
  writeRunSave,
} from '../storage/runSaveIO';
import type { RunSaveMeta } from '../storage/runSave';

export type Difficulty = 'pilgrim' | 'delver' | 'nightmare';

type ExploreStore = {
  status: InMapStatus | null;
  lastError: string | null;
  /** Disk slot summary for the title screen (null = none / unknown). */
  saveMeta: RunSaveMeta | null;
  saveReady: boolean;
  selectedSaveId: SaveSlotId | null;
  activeSaveSlot: SaveSlotId;
  /** True while using the disposable fixed map from the developer menu. */
  devMapActive: boolean;

  refreshSaveMeta: () => Promise<void>;
  selectSave: (saveId: SaveSlotId | null) => void;
  /** Fresh run from the title screen (clears prior session + disk). */
  beginRun: (difficulty?: Difficulty) => Promise<boolean>;
  /** Load disk slot into memory. */
  continueRun: () => Promise<boolean>;
  /** Flush current run to disk immediately (e.g. leave to menu). */
  persistNow: () => Promise<void>;
  /** Resume or start if idle; does not wipe an existing run. */
  startDemo: () => boolean;
  /** Start the fixed all-node map without touching a normal save slot. */
  startDevMap: () => boolean;
  resetDemo: () => boolean;
  /** Dev harness: force HP/LP to 0 (lose settle or game over). */
  debugZeroHealth: () => void;
  /** Dev harness: open victory surface. */
  debugClearRun: () => void;
  move: (direction: Direction, options?: ApplyMoveOptions) => ApplyMoveResult | null;
  /** Face a direction without stepping (FP controls). */
  turn: (facing: Direction) => void;
  resolve: () => { before: InMapStatus; after: InMapStatus } | null;
  buy: (offerId: string) => BuyShopResult | null;
  duel: (command: DuelCommand) => DuelActResult | null;
  setDeck: (deck: string[]) => SetDeckResult | null;
  startPendingDuel: () => BeginDuelResult | null;
  cancelPendingBattle: () => void;
  confirmTravel: () => TravelResult | null;
  cancelTravel: () => void;
  confirmDraft: (picks: string[]) => ApplyDraftResult | null;
  skipDraft: () => void;
  choosePath: (nodeId: string) => ChoosePathResult | null;
  /** Clear finished/failed run from memory + disk. */
  acknowledgeGameOver: () => Promise<void>;
  acknowledgeRunClear: () => Promise<void>;
  chooseEvent: (choiceId: string) => ChooseEventResult | null;
  useBagItem: (itemId: string) => UseItemResult | null;
  clearError: () => void;
};

const STARTER_MEMENTOS = [
  'memento_ember',
  'memento_shade',
  'memento_link',
  'memento_ember',
  'memento_shade',
  'memento_iron',
  'spell_spark',
  'spell_ward',
  'field_embers',
];
const STARTER_ITEMS = ['item_potion', 'item_ration', 'item_water_bottle', 'item_dried_meat'];
const STARTER_DECK = defaultDeckFromOwned(STARTER_MEMENTOS);

function starterCarry() {
  return {
    mementos: [...STARTER_MEMENTOS],
    battleDeck: [...STARTER_DECK],
    backpack: [...STARTER_ITEMS],
  };
}

let lastCheckpoint: { status: InMapStatus; slotId: SaveSlotId } | null = null;
let persistQueue: Promise<unknown> = Promise.resolve();
function queuePersistence(work: () => Promise<unknown>) {
  const result = persistQueue.then(work);
  persistQueue = result.catch(() => undefined);
  return result;
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(status: InMapStatus, slotId: SaveSlotId) {
  if (!isCheckpoint(status)) return;
  lastCheckpoint = { status, slotId };
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void queuePersistence(() => writeRunSave(status, slotId)).catch(() => {
      // Non-fatal: keep playing if disk write fails
    });
  }, 350);
}

async function wipeEndedRun(
  set: (
    partial:
      | Partial<ExploreStore>
      | ((state: ExploreStore) => Partial<ExploreStore>),
  ) => void,
) {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  lastCheckpoint = null;
  const slotId = useExploreStore.getState().activeSaveSlot;
  if (!useExploreStore.getState().devMapActive) await queuePersistence(() => clearRunSave(slotId)).catch(() => undefined);
  set({ status: null, lastError: null, saveMeta: null, saveReady: true, devMapActive: false });
}

function commitStatus(status: InMapStatus, extra?: Partial<ExploreStore>) {
  const devMapActive = extra?.devMapActive ?? useExploreStore.getState().devMapActive;
  if (!devMapActive) {
    const slotId = extra?.activeSaveSlot ?? useExploreStore.getState().activeSaveSlot;
    const previous = useExploreStore.getState();
    const action = checkpointAction(previous.devMapActive || previous.activeSaveSlot !== slotId ? null : previous.status, status);
    if (action.kind === 'save') schedulePersist(action.status, slotId);
    if (action.kind === 'clear') {
      if (persistTimer) clearTimeout(persistTimer);
      persistTimer = null;
      lastCheckpoint = null;
      void queuePersistence(() => clearRunSave(slotId)).catch(() => undefined);
    }
  }
  useExploreStore.setState({ status, lastError: null, ...extra });
}

export const useExploreStore = create<ExploreStore>((set, get) => ({
  status: null,
  lastError: null,
  saveMeta: null,
  saveReady: false,
  selectedSaveId: null,
  activeSaveSlot: 'slot1',
  devMapActive: false,

  selectSave: (saveId) => set({ selectedSaveId: saveId }),

  refreshSaveMeta: async () => {
    try {
      const meta = await peekRunSaveMeta();
      set({ saveMeta: meta, saveReady: true });
    } catch {
      set({ saveMeta: null, saveReady: true });
    }
  },

  beginRun: async (difficulty: Difficulty = 'delver') => {
    const targetSlot = get().selectedSaveId ?? 'slot1';
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    await clearRunSave(targetSlot).catch(() => undefined);
    const seed =
      (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    const preset = {
      pilgrim: {
        roomCount: 12,
        health: 20,
        stamina: 17,
        maxHealth: 20,
        maxStamina: 17,
        difficulty: 'pilgrim' as const,
        duelRules: { mentalLoad: 4, handLimit: 6 },
      },
      delver: {
        roomCount: 16,
        health: 20,
        stamina: 15,
        maxHealth: 20,
        maxStamina: 15,
        difficulty: 'delver' as const,
        duelRules: {},
      },
      nightmare: {
        roomCount: 20,
        health: 20,
        stamina: 13,
        maxHealth: 20,
        maxStamina: 13,
        difficulty: 'nightmare' as const,
        duelRules: { mentalLoad: 2, handLimit: 4 },
      },
    }[difficulty];
    const dungeon = prepareRunDungeon(seed, {
      floor: 1,
      roomCount: preset.roomCount,
      difficulty,
    });
    const result = startOnMap(dungeon.id, {}, {
      ...starterCarry(),
      health: preset.health,
      stamina: preset.stamina,
      maxHealth: preset.maxHealth,
      maxStamina: preset.maxStamina,
      difficulty: preset.difficulty,
      duelRules: preset.duelRules,
    });
    if (!result.ok) {
      set({ lastError: result.reason, saveMeta: null, selectedSaveId: null });
      return false;
    }
    const withSeed = { ...result.status, seed };
    set({ activeSaveSlot: targetSlot });
    commitStatus(withSeed, {
      saveMeta: null,
      selectedSaveId: null,
      activeSaveSlot: targetSlot,
      devMapActive: false,
    });
    await writeRunSave(withSeed, targetSlot).catch(() => undefined);
    const meta = await peekRunSaveMeta(targetSlot).catch(() => null);
    set({ saveMeta: meta, saveReady: true, activeSaveSlot: targetSlot });
    return true;
  },

  continueRun: async () => {
    const slotId = get().selectedSaveId ?? get().activeSaveSlot;
    const loaded = await readRunSave(slotId);
    if (!loaded.ok) {
      set({ lastError: loaded.reason });
      return false;
    }
    let status = loaded.save.status;
    if (isRunFailed(status)) {
      status = beginGameOver(status, { reason: 'lp_zero' });
      await clearRunSave(slotId).catch(() => undefined);
      set({
        status,
        lastError: null,
        saveMeta: null,
        saveReady: true,
        devMapActive: false,
      });
      return true;
    }
    set({ activeSaveSlot: slotId, devMapActive: false });
    commitStatus(status, {
      saveMeta: loaded.meta,
      saveReady: true,
      selectedSaveId: null,
      activeSaveSlot: slotId,
    });
    return true;
  },

  persistNow: async () => {
    const { status } = get();
    if (!status || get().devMapActive) return;
    if (status.health <= 0) return;
    if (status.phase.kind === 'resolving' && status.phase.gameOver) return;
    if (status.phase.kind === 'resolving' && status.phase.runClear) return;
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    const slotId = get().activeSaveSlot;
    const checkpoint = isCheckpoint(status) ? status : lastCheckpoint?.slotId === slotId ? lastCheckpoint.status : null;
    if (!checkpoint) return;
    await queuePersistence(() => writeRunSave(checkpoint, slotId));
    const meta = await peekRunSaveMeta(slotId).catch(() => null);
    set({ saveMeta: meta });
  },

  startDemo: () => {
    if (get().status) {
      const patched = ensureSpellFieldAvailability(get().status!);
      if (patched !== get().status) {
        commitStatus(patched, { devMapActive: true });
      } else {
        set({ devMapActive: true });
      }
      return true;
    }
    const result = startOnMap(DEMO_MAP.id, {}, starterCarry());
    if (!result.ok) {
      set({ lastError: result.reason });
      return false;
    }
    commitStatus(ensureSpellFieldAvailability(result.status), { devMapActive: true });
    return true;
  },

  startDevMap: () => {
    const result = startOnMap(DEMO_MAP.id, {}, {
      ...starterCarry(),
      health: 20,
      maxHealth: 20,
      stamina: 15,
      maxStamina: 15,
      money: 24,
      level: 1,
      experience: 0,
      difficulty: 'delver',
    });
    if (!result.ok) {
      set({ lastError: result.reason });
      return false;
    }
    const fullyRevealed = Array.from({ length: DEMO_MAP.width * DEMO_MAP.height }, (_, index) =>
      cellKey(index % DEMO_MAP.width, Math.floor(index / DEMO_MAP.width)),
    );
    commitStatus(ensureSpellFieldAvailability({ ...result.status, revealedCells: fullyRevealed }), {
      devMapActive: true,
      selectedSaveId: null,
    });
    return true;
  },

  resetDemo: () => {
    const current = get().status;
    const result = startOnMap(DEMO_MAP.id, current?.mapProgress ?? {}, {
      money: 0,
      experience: 0,
      backpack: [...STARTER_ITEMS],
      mementos: [...STARTER_MEMENTOS],
      battleDeck: [...STARTER_DECK],
      health: 20,
      stamina: 15,
      level: 1,
    });
    if (!result.ok) {
      set({ lastError: result.reason });
      return false;
    }
    commitStatus(result.status, { devMapActive: true });
    return true;
  },

  debugZeroHealth: () => {
    const { status } = get();
    if (!status) return;
    commitStatus(debugZeroHealth(status));
  },

  debugClearRun: () => {
    const { status } = get();
    if (!status) return;
    commitStatus(debugClearRun(status));
  },

  move: (direction, options) => {
    if (!useAppLifecycleStore.getState().active) return null;
    const { status } = get();
    if (!status) return null;
    const result = applyMove(status, direction, options);
    if (result.moved) result.status = recordRunStats(result.status, { steps: 1 });
    commitStatus(result.status);
    return result;
  },

  turn: (facing) => {
    if (!useAppLifecycleStore.getState().active) return;
    const { status } = get();
    if (!status) return;
    commitStatus(turnInPlace(status, facing));
  },

  resolve: () => {
    const { status } = get();
    if (!status || status.phase.kind !== 'resolving') return null;
    const before = status;
    const after = resolveEvent(status);
    commitStatus(after);
    return { before, after };
  },

  buy: (offerId) => {
    const { status } = get();
    if (!status) return null;
    const result = buyShopOffer(status, offerId);
    if (result.ok) result.status = recordRunStats(result.status, { goldSpent: status.money - result.status.money });
    commitStatus(result.status);
    return result;
  },

  duel: (command) => {
    if (!useAppLifecycleStore.getState().active) return null;
    const { status } = get();
    if (!status) return null;
    const result = duelAct(status, command);
    if (result.ok) result.status = recordRunStats(result.status, { wins: result.ended && result.won ? 1 : 0, itemsUsed: command.type === 'use_item' ? 1 : 0 });
    commitStatus(result.status);
    return result;
  },

  setDeck: (deck) => {
    const { status } = get();
    if (!status) return null;
    const result = setBattleDeck(status, deck);
    commitStatus(result.status);
    return result;
  },

  startPendingDuel: () => {
    const { status } = get();
    if (!status) return null;
    const result = beginDuel(status);
    commitStatus(result.status);
    return result;
  },

  cancelPendingBattle: () => {
    const { status } = get();
    if (!status) return;
    commitStatus(cancelBattlePending(status));
  },

  confirmTravel: () => {
    const { status } = get();
    if (!status) return null;
    const result = confirmMapTravel(status);
    if (result.ok) {
      commitStatus(result.status);
    } else {
      set({ lastError: result.reason });
    }
    return result;
  },

  cancelTravel: () => {
    const { status } = get();
    if (!status) return;
    commitStatus(cancelMapTravel(status));
  },

  confirmDraft: (picks) => {
    const { status } = get();
    if (!status) return null;
    const result = confirmCardDraft(status, picks);
    if (result.ok) {
      commitStatus(result.status);
    } else {
      set({ lastError: result.reason });
    }
    return result;
  },

  skipDraft: () => {
    const { status } = get();
    if (!status) return;
    commitStatus(skipCardDraft(status));
  },

  choosePath: (nodeId) => {
    const { status } = get();
    if (!status) return null;
    const result = choosePathNode(status, nodeId);
    if (result.ok) {
      commitStatus(result.status);
    } else {
      set({ lastError: result.reason });
    }
    return result;
  },

  acknowledgeGameOver: async () => {
    await wipeEndedRun(set);
  },

  acknowledgeRunClear: async () => {
    await wipeEndedRun(set);
  },

  chooseEvent: (choiceId) => {
    const { status } = get();
    if (!status) return null;
    const result = chooseEventOption(status, choiceId);
    commitStatus(result.status);
    return result;
  },

  useBagItem: (itemId) => {
    const { status } = get();
    if (!status) return null;
    const result = useItem(status, itemId);
    if (result.ok) result.status = recordRunStats(result.status, { itemsUsed: 1 });
    commitStatus(result.status);
    return result;
  },

  clearError: () => set({ lastError: null }),
}));

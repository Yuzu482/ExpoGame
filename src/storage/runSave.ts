import type { BlockType } from '../game/map/mapRule';
import { parseRunStats } from '../game/run/runFeedback';
import { BLOCK_RULES } from '../game/map/mapRule';
import { hasMap, getMap } from '../game/map/mapRegistry';
import { prepareRunDungeon } from '../game/map/generateDungeon';
import { revealCellsInView } from '../game/map/fogOfWar';
import type { MapProgressTable } from '../game/map/mapProgress';
import type { Direction, Position } from '../game/player/behaviours/movement';
import type { InMapStatus } from '../game/player/status/inMapStatus';
import { SURVIVAL_PRESET, type RunDifficulty } from '../game/player/survival';
import type { DuelRules } from '../game/battle/duel/rules';
import type { PathNode, PathNodeKind, RunPath } from '../game/run/path/types';
import { openPathSelect } from '../game/run/path/pathOps';

export const RUN_SAVE_VERSION = 1 as const;

export type RunSaveV1 = {
  version: typeof RUN_SAVE_VERSION;
  savedAt: number;
  status: InMapStatus;
};

export type RunSaveMeta = {
  savedAt: number;
  mapId: string;
  mapName?: string;
  health: number;
  money: number;
  level: number;
};

export type ParseSaveResult =
  | { ok: true; save: RunSaveV1 }
  | { ok: false; reason: string };

const BLOCK_TYPES = new Set<string>(Object.keys(BLOCK_RULES));
const DIRECTIONS = new Set<Direction>(['up', 'down', 'left', 'right']);
const RUN_DIFFICULTIES = new Set<RunDifficulty>(['pilgrim', 'delver', 'nightmare']);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

function isPosition(v: unknown): v is Position {
  return (
    isRecord(v) &&
    typeof v.x === 'number' &&
    Number.isInteger(v.x) &&
    typeof v.y === 'number' &&
    Number.isInteger(v.y)
  );
}

function isMapProgress(v: unknown): v is MapProgressTable {
  if (!isRecord(v)) return false;
  for (const key of Object.keys(v)) {
    const entry = v[key];
    if (!isRecord(entry) || typeof entry.entered !== 'boolean') return false;
  }
  return true;
}

function isBlockArray(v: unknown): v is BlockType[] {
  return (
    Array.isArray(v) &&
    v.every((x) => typeof x === 'string' && BLOCK_TYPES.has(x))
  );
}

/**
 * Mid-combat / UI phases are not restored.
 * Branching runs resume on path select; grid runs resume idle.
 */
export function sanitizeStatusForSave(status: InMapStatus): InMapStatus {
  const runPath = status.runPath
    ? {
        ...status.runPath,
        nodes: status.runPath.nodes.map((n) => ({
          ...n,
          nextIds: [...n.nextIds],
        })),
        completedIds: [...status.runPath.completedIds],
        activeNodeId: null,
      }
    : undefined;

  const base: InMapStatus = {
    ...status,
    blocks: [...status.blocks],
    mapProgress: { ...status.mapProgress },
    revealedCells: [...status.revealedCells],
    position: { ...status.position },
    backpack: [...status.backpack],
    mementos: [...status.mementos],
    battleDeck: [...status.battleDeck],
    duelRules: status.duelRules ? { ...status.duelRules } : undefined,
    seed: status.seed,
    runPath,
    phase: { kind: 'idle' },
  };

  return runPath ? openPathSelect(base) : base;
}

export function buildRunSave(status: InMapStatus, savedAt = Date.now()): RunSaveV1 {
  return {
    version: RUN_SAVE_VERSION,
    savedAt,
    status: sanitizeStatusForSave(status),
  };
}

export function runSaveMeta(save: RunSaveV1): RunSaveMeta {
  const mapName = hasMap(save.status.mapId)
    ? getMap(save.status.mapId).name
    : undefined;
  return {
    savedAt: save.savedAt,
    mapId: save.status.mapId,
    mapName,
    health: save.status.health,
    money: save.status.money,
    level: save.status.level,
  };
}

function parseDuelRules(v: unknown): Partial<DuelRules> | undefined {
  if (v === undefined) return undefined;
  if (!isRecord(v)) return undefined;
  const out: Partial<DuelRules> = {};
  for (const key of [
    'mentalLoad',
    'normalSummonLimit',
    'drawCount',
    'handLimit',
  ] as const) {
    if (typeof v[key] === 'number') {
      out[key] = v[key] as number;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

const PATH_KINDS = new Set<PathNodeKind>([
  'start',
  'battle',
  'elite',
  'event',
  'shop',
  'chest',
  'rest',
  'boss',
]);

function parseRunPath(v: unknown): RunPath | undefined {
  if (v === undefined) return undefined;
  if (!isRecord(v)) return undefined;
  if (typeof v.seed !== 'number' || typeof v.act !== 'number') return undefined;
  if (typeof v.currentId !== 'string') return undefined;
  if (!isStringArray(v.completedIds)) return undefined;
  if (v.activeNodeId !== null && typeof v.activeNodeId !== 'string') {
    return undefined;
  }
  if (!Array.isArray(v.nodes)) return undefined;

  const nodes: PathNode[] = [];
  for (const raw of v.nodes) {
    if (!isRecord(raw)) return undefined;
    if (typeof raw.id !== 'string') return undefined;
    if (typeof raw.kind !== 'string' || !PATH_KINDS.has(raw.kind as PathNodeKind)) {
      return undefined;
    }
    if (typeof raw.row !== 'number' || typeof raw.slot !== 'number') {
      return undefined;
    }
    if (!isStringArray(raw.nextIds)) return undefined;
    nodes.push({
      id: raw.id,
      kind: raw.kind as PathNodeKind,
      row: raw.row,
      slot: raw.slot,
      nextIds: [...raw.nextIds],
    });
  }

  return {
    seed: v.seed >>> 0,
    act: v.act,
    nodes,
    currentId: v.currentId,
    completedIds: [...v.completedIds],
    activeNodeId: (v.activeNodeId as string | null) ?? null,
  };
}

/** Validate JSON / unknown blob into a RunSaveV1. */
export function parseRunSave(raw: unknown): ParseSaveResult {
  if (!isRecord(raw)) {
    return { ok: false, reason: 'not_object' };
  }
  if (raw.version !== RUN_SAVE_VERSION) {
    return { ok: false, reason: 'bad_version' };
  }
  // Invalid timestamps cannot be sorted or displayed as a saved run.
  if (typeof raw.savedAt !== 'number' || !Number.isFinite(raw.savedAt)) {
    return { ok: false, reason: 'bad_savedAt' };
  }
  if (!isRecord(raw.status)) {
    return { ok: false, reason: 'missing_status' };
  }

  const s = raw.status;
  if (typeof s.mapId !== 'string') {
    return { ok: false, reason: 'unknown_map' };
  }

  // Procedural floors are not bundled — re-register from seed embedded in id.
  const dungeonMatch = /^dungeon_(\d+)_f(\d+)$/.exec(s.mapId);
  if (dungeonMatch) {
    const savedDifficulty: RunDifficulty | undefined =
      typeof s.difficulty === 'string' && RUN_DIFFICULTIES.has(s.difficulty as RunDifficulty)
        ? (s.difficulty as RunDifficulty)
        : undefined;
    prepareRunDungeon(Number(dungeonMatch[1]), {
      floor: Number(dungeonMatch[2]),
      difficulty: savedDifficulty,
    });
  }

  if (!hasMap(s.mapId)) {
    return { ok: false, reason: 'unknown_map' };
  }

  const template = getMap(s.mapId);
  if (!isBlockArray(s.blocks) || s.blocks.length !== template.width * template.height) {
    return { ok: false, reason: 'bad_blocks' };
  }
  if (!isMapProgress(s.mapProgress)) {
    return { ok: false, reason: 'bad_mapProgress' };
  }
  if (!isPosition(s.position)) {
    return { ok: false, reason: 'bad_position' };
  }
  const revealedCells = isStringArray(s.revealedCells)
    ? [...s.revealedCells]
    // Old saves predate fog-of-war. Give them a valid local reveal instead of
    // failing to load or exposing the whole floor.
    : revealCellsInView(template, s.position, s.facing as Direction);
  if (
    s.position.x < 0 ||
    s.position.y < 0 ||
    s.position.x >= template.width ||
    s.position.y >= template.height
  ) {
    return { ok: false, reason: 'out_of_bounds' };
  }
  if (typeof s.facing !== 'string' || !DIRECTIONS.has(s.facing as Direction)) {
    return { ok: false, reason: 'bad_facing' };
  }

  for (const key of ['stamina', 'health', 'money', 'level', 'experience'] as const) {
    if (typeof s[key] !== 'number' || !Number.isFinite(s[key] as number)) {
      return { ok: false, reason: `bad_${key}` };
    }
  }
  if (!isStringArray(s.backpack)) return { ok: false, reason: 'bad_backpack' };
  if (!isStringArray(s.mementos)) return { ok: false, reason: 'bad_mementos' };
  if (!isStringArray(s.battleDeck)) return { ok: false, reason: 'bad_battleDeck' };

  const runPath = parseRunPath(s.runPath);
  if (s.runPath !== undefined && !runPath) {
    return { ok: false, reason: 'bad_runPath' };
  }

  const difficulty =
    typeof s.difficulty === 'string' && RUN_DIFFICULTIES.has(s.difficulty as RunDifficulty)
      ? (s.difficulty as RunDifficulty)
      : 'delver';
  const level =
    typeof s.level === 'number' && Number.isFinite(s.level)
      ? Math.max(1, Math.floor(s.level))
      : 1;
  const legacyBaseStamina = { pilgrim: 14, delver: 12, nightmare: 10 }[difficulty];
  const expectedLegacyMax = legacyBaseStamina + (level - 1) * 4;
  const savedMaxStamina =
    typeof s.maxStamina === 'number' && Number.isFinite(s.maxStamina)
      ? Math.max(1, s.maxStamina)
      : undefined;
  // Existing v1 saves used the previous base budgets. Upgrade only values that
  // still match that deterministic progression; custom/debug budgets remain intact.
  const maxStamina =
    savedMaxStamina === undefined
      ? SURVIVAL_PRESET[difficulty].maxStamina + (level - 1) * 4
      : savedMaxStamina === expectedLegacyMax
        ? savedMaxStamina + 3
        : savedMaxStamina;
  const stamina =
    (s.stamina as number) === savedMaxStamina && savedMaxStamina === expectedLegacyMax
      ? maxStamina
      : Math.min(maxStamina, s.stamina as number);

  let status: InMapStatus = {
    mapId: s.mapId,
    blocks: s.blocks as BlockType[],
    mapProgress: s.mapProgress,
    revealedCells,
    position: s.position,
    facing: s.facing as Direction,
    phase: { kind: 'idle' },
    stamina,
    maxStamina,
    health: s.health as number,
    maxHealth:
      typeof s.maxHealth === 'number' && Number.isFinite(s.maxHealth)
        ? Math.max(1, s.maxHealth)
        : Math.max(1, s.health as number),
    maxMana:
      typeof s.maxMana === 'number' && Number.isFinite(s.maxMana)
        ? Math.max(0, s.maxMana)
        : Math.floor((s.level as number) / 2),
    difficulty,
    fatiguePursuitCount:
      typeof s.fatiguePursuitCount === 'number' && s.fatiguePursuitCount >= 0
        ? Math.floor(s.fatiguePursuitCount)
        : 0,
    floorFatiguePursuitCount:
      typeof s.floorFatiguePursuitCount === 'number' && s.floorFatiguePursuitCount >= 0
        ? Math.floor(s.floorFatiguePursuitCount)
        : 0,
    staminaStepCounter:
      typeof s.staminaStepCounter === 'number' && s.staminaStepCounter >= 0
        ? Math.floor(s.staminaStepCounter) % 2
        : 0,
    toxinCount:
      typeof s.toxinCount === 'number' && s.toxinCount >= 0
        ? Math.floor(s.toxinCount)
        : 0,
    nonToxicSteps:
      typeof s.nonToxicSteps === 'number' && s.nonToxicSteps >= 0
        ? Math.floor(s.nonToxicSteps)
        : 0,
    burningStepsRemaining:
      typeof s.burningStepsRemaining === 'number' && s.burningStepsRemaining >= 0
        ? Math.floor(s.burningStepsRemaining)
        : 0,
    foodHotHealthPerMove:
      typeof s.foodHotHealthPerMove === 'number' && s.foodHotHealthPerMove >= 0
        ? Math.floor(s.foodHotHealthPerMove)
        : 0,
    foodHotMovesRemaining:
      typeof s.foodHotMovesRemaining === 'number' && s.foodHotMovesRemaining >= 0
        ? Math.floor(s.foodHotMovesRemaining)
        : 0,
    money: s.money as number,
    level,
    experience: s.experience as number,
    backpack: [...s.backpack],
    mementos: [...s.mementos],
    battleDeck: [...s.battleDeck],
    runStats: parseRunStats(s.runStats),
    duelRules: parseDuelRules(s.duelRules),
    seed: typeof s.seed === 'number' ? s.seed : runPath?.seed,
    stepsSinceBattle:
      typeof s.stepsSinceBattle === 'number' &&
      Number.isFinite(s.stepsSinceBattle) &&
      s.stepsSinceBattle >= 0
        ? Math.floor(s.stepsSinceBattle)
        : 0,
    runPath,
  };

  if (runPath) {
    status = openPathSelect({
      ...status,
      runPath: { ...runPath, activeNodeId: null },
    });
  }

  return {
    ok: true,
    save: {
      version: RUN_SAVE_VERSION,
      savedAt: raw.savedAt,
      status,
    },
  };
}

export function serializeRunSave(save: RunSaveV1): string {
  return JSON.stringify(save);
}

export function deserializeRunSave(json: string): ParseSaveResult {
  try {
    return parseRunSave(JSON.parse(json) as unknown);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
}

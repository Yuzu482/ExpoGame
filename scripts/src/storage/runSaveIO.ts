import AsyncStorage from '@react-native-async-storage/async-storage';

import type { InMapStatus } from '../game/player/status/inMapStatus';

import { RUN_SAVE_KEY } from './keys';
import {
  buildRunSave,
  deserializeRunSave,
  runSaveMeta,
  serializeRunSave,
  type RunSaveMeta,
  type RunSaveV1,
} from './runSave';

export type SaveSlotId = 'slot1' | 'slot2' | 'slot3';
export const SAVE_SLOT_IDS: readonly SaveSlotId[] = ['slot1', 'slot2', 'slot3'];

function slotKey(slotId: SaveSlotId): string {
  return `${RUN_SAVE_KEY}.${slotId}`;
}

async function readSlotRaw(slotId: SaveSlotId): Promise<string | null> {
  const key = slotKey(slotId);
  const raw = await AsyncStorage.getItem(key);
  if (raw != null || slotId !== 'slot1') return raw;

  // Migrate the original single-slot save without losing user progress.
  const legacy = await AsyncStorage.getItem(RUN_SAVE_KEY);
  if (legacy != null) {
    await AsyncStorage.setItem(key, legacy);
    await AsyncStorage.removeItem(RUN_SAVE_KEY);
  }
  return legacy;
}

export type LoadRunResult =
  | { ok: true; save: RunSaveV1; meta: RunSaveMeta }
  | { ok: false; reason: string };

/** Write the active run (phase forced idle). */
export async function writeRunSave(
  status: InMapStatus,
  slotId: SaveSlotId = 'slot1',
): Promise<void> {
  const save = buildRunSave(status);
  await AsyncStorage.setItem(slotKey(slotId), serializeRunSave(save));
}

export async function readRunSave(slotId: SaveSlotId = 'slot1'): Promise<LoadRunResult> {
  const raw = await readSlotRaw(slotId);
  if (raw == null) {
    return { ok: false, reason: 'missing' };
  }
  const parsed = deserializeRunSave(raw);
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason };
  }
  return {
    ok: true,
    save: parsed.save,
    meta: runSaveMeta(parsed.save),
  };
}

export async function peekRunSaveMeta(slotId: SaveSlotId = 'slot1'): Promise<RunSaveMeta | null> {
  const result = await readRunSave(slotId);
  return result.ok ? result.meta : null;
}

export async function clearRunSave(slotId: SaveSlotId = 'slot1'): Promise<void> {
  await AsyncStorage.removeItem(slotKey(slotId));
  if (slotId === 'slot1') await AsyncStorage.removeItem(RUN_SAVE_KEY);
}

export async function listRunSaveMetas(): Promise<Record<SaveSlotId, RunSaveMeta | null>> {
  const entries = await Promise.all(
    SAVE_SLOT_IDS.map(async (slotId) => [slotId, await peekRunSaveMeta(slotId)] as const),
  );
  return Object.fromEntries(entries) as Record<SaveSlotId, RunSaveMeta | null>;
}

export async function hasRunSave(slotId: SaveSlotId = 'slot1'): Promise<boolean> {
  try {
    const raw = await readSlotRaw(slotId);
    if (raw == null) return false;
    return deserializeRunSave(raw).ok;
  } catch {
    return false;
  }
}

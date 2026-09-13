import assert from 'node:assert/strict';
import Module from 'node:module';
import { createInMapStatus } from '../src/game/player/status/inMapStatus';
import { DEMO_MAP } from '../src/game/map/demo';
import { cloneBlocks } from '../src/game/map/runtimeMap';
import { setAppActive } from '../src/store/appLifecycleStore';

// Exercise the real store/serializer with an in-memory native storage boundary.
const memory = new Map<string, string>();
const loader = Module as unknown as { _load: (id: string, ...args: unknown[]) => unknown };
const original = loader._load;
loader._load = function(id, ...args) {
  if (id === '@react-native-async-storage/async-storage') return {
    getItem: async (key: string) => memory.get(key) ?? null,
    setItem: async (key: string, value: string) => { memory.set(key, value); },
    removeItem: async (key: string) => { memory.delete(key); },
  };
  return original.call(this, id, ...args);
};
const { useExploreStore: store } = require('../src/store/exploreStore') as typeof import('../src/store/exploreStore');
const { readRunSave } = require('../src/storage/runSaveIO') as typeof import('../src/storage/runSaveIO');
loader._load = original;
async function main() {
  const cards = ['memento_ember', 'memento_iron', 'memento_link', 'memento_shade', 'spell_ward'];
  const idle = createInMapStatus({ mapId: DEMO_MAP.id, blocks: cloneBlocks(DEMO_MAP), position: { x: 4, y: 1 }, health: 20, maxHealth: 20, battleDeck: cards, mementos: cards });
  store.setState({ status: idle, devMapActive: false, activeSaveSlot: 'slot3' });
  await store.getState().persistNow();
  assert.equal(await store.getState().continueRun(), true);
  assert.deepEqual(store.getState().status?.battleDeck, cards, 'Loading preserves the exact edited deck');
  assert.deepEqual(store.getState().status?.mementos, cards, 'Loading does not grant demo cards');
  store.getState().move('right');
  assert.equal(store.getState().status?.runStats?.steps, 1);
  assert.equal(store.getState().status?.phase.kind, 'resolving');
  await store.getState().persistNow();
  let saved = await readRunSave('slot3'); assert.ok(saved.ok);
  assert.deepEqual(saved.save.status.position, idle.position);
  assert.equal(saved.save.status.runStats?.steps, 0);
  assert.equal(saved.save.status.health, 20);
  assert.ok(store.getState().startPendingDuel()?.ok);
  assert.deepEqual(store.getState().status?.battleDeck, cards, 'Starting a duel does not reinsert removed starter cards');
  const interruptedBattle = store.getState().status;
  setAppActive(false);
  assert.equal(store.getState().duel({ type: 'end_turn' }), null);
  assert.equal(store.getState().move('left'), null);
  assert.equal(store.getState().status, interruptedBattle);
  await store.getState().persistNow();
  saved = await readRunSave('slot3'); assert.ok(saved.ok);
  assert.equal(saved.save.status.phase.kind, 'idle');
  assert.deepEqual(saved.save.status.position, idle.position);
  const state = store.getState().status!;
  setAppActive(true);
  assert.equal(store.getState().status, interruptedBattle, 'Foreground preserves the live duel instead of loading a checkpoint');
  store.setState({ status: { ...state, money: 30, phase: { kind: 'resolving', event: 'normal_battle', cardDraft: { source: 'battle', choices: ['memento_ember'], pickLimit: 1 } } } });
  await store.getState().persistNow();
  saved = await readRunSave('slot3'); assert.ok(saved.ok); assert.equal(saved.save.status.money, idle.money);
  store.getState().skipDraft(); await store.getState().persistNow();
  saved = await readRunSave('slot3'); assert.ok(saved.ok); assert.equal(saved.save.status.money, 30);
  assert.equal(saved.save.status.runStats?.steps, 1);
  store.getState().debugZeroHealth();
  await new Promise(resolve => setTimeout(resolve, 400));
  assert.equal((await readRunSave('slot3')).ok, false);
  store.setState({ status: idle, devMapActive: false });
  await store.getState().persistNow();
  store.setState({ devMapActive: true });
  await store.getState().acknowledgeGameOver();
  assert.equal((await readRunSave('slot3')).ok, true);
  console.log('Checkpoint store integration passed: pre-encounter rollback, reward commit, terminal deletion.');
}
void main().catch(error => { console.error(error); process.exitCode = 1; });

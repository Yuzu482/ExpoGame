import assert from 'node:assert/strict';
import Module from 'node:module';
import { exploreSwipe } from '../src/platform/touchControls';

for (const [x, y, action] of [[0, -70, 'forward'], [0, 70, 'turnAround'], [-70, 4, 'turnLeft'], [70, -5, 'turnRight']] as const) {
  assert.equal(exploreSwipe(x, y), action);
}
for (const [x, y] of [[0, 0], [30, 30], [47, 0], [70, 70], [-70, 65], [NaN, 1]]) {
  assert.equal(exploreSwipe(x, y), null, 'Taps, short swipes and ambiguous diagonals do nothing');
}

const storage = new Map<string, string>();
let reads = 0;
const loader = Module as unknown as { _load: (id: string, ...args: unknown[]) => unknown };
const original = loader._load;
loader._load = function(id, ...args) {
  if (id === '@react-native-async-storage/async-storage') return {
    getItem: async (key: string) => { reads++; return storage.get(key) ?? null; },
    setItem: async (key: string, value: string) => { await new Promise(resolve => setTimeout(resolve, 2)); storage.set(key, value); },
  };
  return original.call(this, id, ...args);
};
const { useGuideStore: guide } = require('../src/store/guideStore') as typeof import('../src/store/guideStore');
loader._load = original;
async function main() {
  await Promise.all([guide.getState().hydrate(), guide.getState().hydrate()]);
  assert.equal(reads, 1, 'Concurrent guide mounts share hydration');
  assert.deepEqual(guide.getState().seen, { explore: false, battle: false });
  guide.getState().dismiss('explore');
  assert.equal(guide.getState().seen.battle, false, 'Skipping exploration does not skip battle help');
  guide.getState().dismiss('battle');
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(JSON.parse(storage.get('expogame.quick-guide.v1')!), { explore: true, battle: true }, 'Sequential writes retain both dismissals');
  assert.deepEqual([...storage.keys()], ['expogame.quick-guide.v1'], 'Tutorial preferences never write run saves');
  await guide.getState().hydrate();
  assert.equal(reads, 1);
  console.log('Touch and guide checks passed: deliberate swipe direction, shared hydration, independent topics, ordered preferences, no run-save writes.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });

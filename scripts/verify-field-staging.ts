/** Static contract checks for the arena-sized field spell staging surface. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const panel = readFileSync('src/components/GridDuelPanel.tsx', 'utf8');
const arena = readFileSync('src/components/BattleArenaStage.tsx', 'utf8');

assert.match(panel, /fieldFrameRef\.current = frame/);
assert.match(panel, /fieldDropActive=\{draggingHand != null && selectedField\}/);
assert.match(panel, /fieldDropOver=\{fieldDragOver && fieldCanPlay\}/);
assert.match(panel, /else if \(canDropField\)[\s\S]*const handInstanceId = session\.hand\[index\]\?\.instanceId[\s\S]*onOpenHand\(handInstanceId\)/);
assert.match(arena, /fieldDropTarget/);
assert.match(arena, /fieldActivationKey/);
assert.match(arena, /fieldSweepVisible/);
assert.doesNotMatch(arena, /from 'react-native-reanimated'/);

console.log('field staging checks passed');

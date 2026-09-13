import assert from 'node:assert/strict';
import { battleLayout } from '../src/platform/battleLayout';

for (const [width, height] of [[568, 320], [667, 375], [844, 390], [956, 440], [1024, 768], [1280, 720]]) {
  for (const sideInset of [0, 34, 62]) {
    for (const header of [72, 96, 140, 220]) {
      const w = width - sideInset * 2 - 20, h = height - 37;
      const l = battleLayout(w, h, header, 72);
      assert.ok(l.headerWidth + l.enemyWidth + l.gap <= w + 0.001);
      assert.ok(l.cellSize * 3 + 30 <= l.boardWidth + 0.001);
      assert.ok(l.cellSize * 3 + 30 <= l.boardHeight + 0.001);
      assert.ok(l.arena.top + l.boardHeight + l.arena.bottom <= h + 0.001);
      assert.ok(l.arena.left >= l.left && l.arena.right >= l.right);
    }
  }
}
const normal = battleLayout(647, 359, 72, 72), taller = battleLayout(647, 359, 110, 72);
assert.ok(taller.top > normal.top && taller.cellSize < normal.cellSize);
assert.ok(battleLayout(824, 374, 72, 72).right > normal.right);
console.log('Battle layout passed: 72 viewport/inset/content combinations, contained board and disjoint regions.');

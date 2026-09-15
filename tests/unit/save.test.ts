import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEMO_MAP } from '../../src/game/map/demo';
import { buildRunSave, deserializeRunSave, parseRunSave, serializeRunSave } from '../../src/storage/runSave';
import { freezeInput, makeStatus } from './fixtures';

const SAVED_AT = 1_700_000_000_000;
const makeSave = () => buildRunSave(makeStatus(), SAVED_AT);

describe('Run save validation', () => {
  it('round-trips player resources, inventory and position at a fixed timestamp', () => {
    const before = freezeInput(makeStatus({ backpack: ['item_potion'], mementos: ['card_a'], battleDeck: ['card_a'] }));
    const parsed = deserializeRunSave(serializeRunSave(buildRunSave(before, SAVED_AT)));
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.save.savedAt, SAVED_AT);
    for (const key of ['mapId', 'position', 'health', 'stamina', 'money', 'backpack', 'mementos', 'battleDeck'] as const) {
      assert.deepEqual(parsed.save.status[key], before[key], key);
    }
  });

  it('saves an idle resume state without changing the current event', () => {
    const before = freezeInput(makeStatus({ phase: { kind: 'resolving', event: 'normal_battle' } }));
    const saved = buildRunSave(before, SAVED_AT);
    assert.deepEqual(saved.status.phase, { kind: 'idle' });
    assert.deepEqual(before.phase, { kind: 'resolving', event: 'normal_battle' });
    saved.status.backpack.push('item_potion');
    saved.status.position.x += 1;
    assert.deepEqual(before.backpack, []);
    assert.deepEqual(before.position, DEMO_MAP.spawn);
  });

  it('rejects truncated JSON without throwing', () => {
    assert.deepEqual(deserializeRunSave('{"version":1,'), { ok: false, reason: 'invalid_json' });
  });

  it('rejects non-object data and unsupported save versions', () => {
    for (const raw of [null, [], 'save', 42]) {
      assert.deepEqual(parseRunSave(raw), { ok: false, reason: 'not_object' });
    }
    assert.deepEqual(parseRunSave({ ...makeSave(), version: 999 }), { ok: false, reason: 'bad_version' });
  });

  it('rejects missing or non-finite timestamps', () => {
    for (const savedAt of [undefined, 'yesterday', NaN, Infinity, -Infinity]) {
      assert.deepEqual(parseRunSave({ ...makeSave(), savedAt }), { ok: false, reason: 'bad_savedAt' });
    }
    // A valid JSON number can still overflow JavaScript's finite number range.
    const overflow = serializeRunSave(makeSave()).replace(String(SAVED_AT), '1e309');
    assert.deepEqual(deserializeRunSave(overflow), { ok: false, reason: 'bad_savedAt' });
  });

  it('rejects an unknown map', () => {
    const save = makeSave();
    save.status.mapId = 'missing_unit_test_map';
    assert.deepEqual(parseRunSave(save), { ok: false, reason: 'unknown_map' });
  });

  it('rejects truncated blocks and unrecognised tile types', () => {
    const save = makeSave();
    for (const blocks of [save.status.blocks.slice(1), save.status.blocks.map(() => 'not_a_tile')]) {
      assert.deepEqual(parseRunSave({ ...save, status: { ...save.status, blocks } }), {
        ok: false, reason: 'bad_blocks',
      });
    }
  });

  it('rejects positions just beyond each map edge', () => {
    const save = makeSave();
    for (const position of [{ x: -1, y: 0 }, { x: 0, y: -1 }, { x: DEMO_MAP.width, y: 0 }, { x: 0, y: DEMO_MAP.height }]) {
      assert.deepEqual(parseRunSave({ ...save, status: { ...save.status, position } }), {
        ok: false, reason: 'out_of_bounds',
      });
    }
  });

  it('rejects fractional positions and unknown facing directions', () => {
    const save = makeSave();
    assert.deepEqual(parseRunSave({ ...save, status: { ...save.status, position: { x: 1.5, y: 1 } } }), {
      ok: false, reason: 'bad_position',
    });
    assert.deepEqual(parseRunSave({ ...save, status: { ...save.status, facing: 'northwest' } }), {
      ok: false, reason: 'bad_facing',
    });
  });

  it('rejects non-finite player resources', () => {
    const save = makeSave();
    for (const key of ['health', 'stamina', 'money', 'level', 'experience']) {
      for (const value of [NaN, Infinity, -Infinity]) {
        assert.deepEqual(parseRunSave({ ...save, status: { ...save.status, [key]: value } }), {
          ok: false, reason: `bad_${key}`,
        });
      }
    }
  });

  it('rejects malformed inventory and deck collections', () => {
    const save = makeSave();
    for (const key of ['backpack', 'mementos', 'battleDeck']) {
      assert.deepEqual(parseRunSave({ ...save, status: { ...save.status, [key]: ['valid', 7] } }), {
        ok: false, reason: `bad_${key}`,
      });
    }
  });

  it('loads legacy saves without a reveal list with local fog-of-war discovery', () => {
    const save = makeSave();
    const parsed = parseRunSave({ ...save, status: { ...save.status, revealedCells: undefined } });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.ok(parsed.save.status.revealedCells.includes(`${save.status.position.x},${save.status.position.y}`));
    assert.ok(parsed.save.status.revealedCells.length < DEMO_MAP.width * DEMO_MAP.height);
  });
});

/**
 * Headless checks for 3×3 grid duel + arrow chains.
 * Run: npx tsx scripts/verify-grid-duel.ts
 */
import assert from 'node:assert/strict';

import { DEMO_MAP } from '../src/game/map/demo';
import { cloneBlocks } from '../src/game/map/runtimeMap';
import { applyMove } from '../src/game/player/behaviours/applyMove';
import {
  createInMapStatus,
  type InMapStatus,
} from '../src/game/player/status/inMapStatus';
import { beginDuel } from '../src/game/battle/duel/beginDuel';
import { duelAct } from '../src/game/battle/duel/duelAct';
import {
  isArrowLinked,
  neighborCell,
  rotateArrows,
  startGridDuel,
} from '../src/game/battle/grid';
import { defaultDeckFromOwned } from '../src/game/deck/build';
import { getCard } from '../src/game/cards/registry';

let passed = 0;

const DEMO_MEMENTOS = [
  'memento_ember',
  'memento_shade',
  'memento_link',
  'memento_iron',
  'spell_spark',
  'spell_ward',
  'field_embers',
];
const DEMO_DECK = defaultDeckFromOwned(DEMO_MEMENTOS);

function check(label: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  ok  ${label}`);
  } catch (err) {
    console.error(`  FAIL ${label}`);
    throw err;
  }
}

function seqRng(values: number[]): () => number {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)]!;
}

function startDuelFromTile(status: InMapStatus, rng = Math.random) {
  const started = beginDuel(status, rng);
  assert.equal(started.ok, true);
  if (!started.ok) throw new Error(started.reason);
  return started.status;
}

console.log('verify-grid-duel\n');

check('arrow neighbors and rotate', () => {
  assert.equal(neighborCell(4, 'N'), 1);
  assert.equal(neighborCell(4, 'E'), 5);
  assert.equal(neighborCell(0, 'N'), -1);
  assert.deepEqual(rotateArrows(['N', 'E']), ['E', 'S']);
  assert.equal(isArrowLinked(4, ['E'], 5), true);
  assert.equal(isArrowLinked(4, ['W'], 5), false);
});

check('startGridDuel builds 9-cell grid', () => {
  const duel = startGridDuel(
    {
      kind: 'normal_battle',
      enemyId: 'test_slime',
      enemyName: 'Slime',
      enemyAtk: 4,
      enemyDef: 2,
      enemyHp: 30,
    },
    DEMO_MEMENTOS,
    DEMO_DECK,
    100,
    undefined,
    seqRng([0.1, 0.2, 0.3, 0.4, 0.5]),
  );
  assert.ok(duel);
  assert.equal(duel!.mode, 'grid_v1');
  assert.equal(duel!.grid.length, 9);
  assert.equal(duel!.phase, 'main');
  assert.ok(duel!.hand.length > 0);
});

check('place + open_cell + arrow follow chain bonus', () => {
  let s = createInMapStatus({
    mapId: DEMO_MAP.id,
    blocks: cloneBlocks(DEMO_MAP),
    mapProgress: { demo: { entered: true } },
    position: { x: 4, y: 1 },
    health: 100,
    mementos: [...DEMO_MEMENTOS],
    battleDeck: [...DEMO_DECK],
  });
  s = applyMove(s, 'right', { rng: seqRng([0.2]) }).status;
  s = startDuelFromTile(s, seqRng([0.01]));
  assert.ok(s.phase.kind === 'resolving' && s.phase.battle);

  // Inject: ember in hand, empty grid; iron already on cell 5 (E of 4)
  const iron = {
    uid: 'g_iron',
    cardId: 'memento_iron',
    name: 'Iron Echo',
    atk: 14,
    def: 12,
    arrows: ['W'] as const,
    effectIds: [],
    chainedThisTurn: false,
  };
  s = {
    ...s,
    phase: {
      kind: 'resolving',
      event: 'normal_battle',
      battle: {
        ...s.phase.battle!,
        hand: ['memento_ember', 'spell_spark'],
        grid: [null, null, null, null, null, { ...iron, arrows: ['W'] }, null, null, null],
        enemyHp: 40,
        enemyMaxHp: 40,
        enemyDef: 0,
        phase: 'main',
        placesThisTurn: 0,
        pendingChain: null,
      },
    },
  };

  let r = duelAct(s, { type: 'place', handIndex: 0, cell: 4 });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(r.reason);
  s = r.status;
  assert.equal(s.phase.battle!.grid[4]?.cardId, 'memento_ember');
  // Ember default arrows E,S — points to cell 5 (iron)

  r = duelAct(s, { type: 'open_cell', cell: 4 });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(r.reason);
  s = r.status;
  assert.ok(s.phase.battle!.pendingChain);
  assert.ok(s.phase.battle!.pendingChain!.followCells.includes(5));

  const hpAfterOpen = s.phase.battle!.enemyHp;
  r = duelAct(s, { type: 'follow_cell', cell: 5 });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(r.reason);
  s = r.status;
  // CL2 linked should deal more than base iron alone would imply vs open
  assert.ok(s.phase.battle!.enemyHp < hpAfterOpen);
  assert.ok(
    s.phase.battle!.log.some((l) => l.text.includes('连接') || l.text.includes('CL2')),
  );
});

check('enemy does not occupy grid; end_turn resolves intent', () => {
  let s = createInMapStatus({
    mapId: DEMO_MAP.id,
    blocks: cloneBlocks(DEMO_MAP),
    mapProgress: { demo: { entered: true } },
    position: { x: 4, y: 1 },
    health: 100,
    mementos: [...DEMO_MEMENTOS],
    battleDeck: [...DEMO_DECK],
  });
  s = applyMove(s, 'right', { rng: seqRng([0.2]) }).status;
  s = startDuelFromTile(s, seqRng([0.01]));
  s = {
    ...s,
    phase: {
      kind: 'resolving',
      event: 'normal_battle',
      battle: {
        ...s.phase.battle!,
        grid: [null, null, null, null, null, null, null, null, null],
        intent: { kind: 'attack', damage: 5 },
        intentMoveId: 'tackle',
        playerLp: 100,
        playerBlock: 0,
        phase: 'main',
        pendingChain: null,
      },
    },
  };
  const r = duelAct(s, { type: 'end_turn' }, seqRng([0.5]));
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(r.reason);
  s = r.status;
  assert.ok(s.phase.kind === 'resolving' && s.phase.battle);
  assert.equal(s.phase.battle!.playerLp, 95);
  assert.ok(s.phase.battle!.grid.every((c) => c == null));
});

check('autoplay can finish a duel', () => {
  let s = createInMapStatus({
    mapId: DEMO_MAP.id,
    blocks: cloneBlocks(DEMO_MAP),
    mapProgress: { demo: { entered: true } },
    position: { x: 4, y: 1 },
    health: 100,
    mementos: [...DEMO_MEMENTOS],
    battleDeck: [...DEMO_DECK],
  });
  s = applyMove(s, 'right', { rng: seqRng([0.2]) }).status;
  s = startDuelFromTile(s, seqRng([0.01, 0.02, 0.03]));
  // Soft enemy + defend intents only via forced pattern of low damage
  s = {
    ...s,
    phase: {
      kind: 'resolving',
      event: 'normal_battle',
      battle: {
        ...s.phase.battle!,
        enemyHp: 12,
        enemyMaxHp: 12,
        enemyDef: 0,
        enemyAtk: 1,
        intent: { kind: 'defend', block: 1 },
        intentMoveId: 'gel_armor',
        playerLp: 100,
        playerBlock: 0,
      },
    },
  };

  let ended = false;
  for (let i = 0; i < 80; i++) {
    if (s.phase.kind !== 'resolving') break;
    if (s.phase.settlement) {
      ended = true;
      break;
    }
    const duel = s.phase.battle!;
    if (duel.pendingChain) {
      // Prefer follow when possible to deal more damage
      if (duel.pendingChain.followCells.length > 0) {
        const r = duelAct(
          s,
          { type: 'follow_cell', cell: duel.pendingChain.followCells[0]! },
          seqRng([0.5]),
        );
        if (!r.ok) throw new Error(r.reason);
        s = r.status;
        if (r.ended) {
          ended = true;
          break;
        }
        continue;
      }
      const r = duelAct(s, { type: 'pass_chain' }, seqRng([0.5]));
      if (!r.ok) throw new Error(r.reason);
      s = r.status;
      if (r.ended) {
        ended = true;
        break;
      }
      continue;
    }
    if (duel.phase === 'discard') {
      const r = duelAct(s, { type: 'discard', handIndex: 0 }, seqRng([0.5]));
      if (!r.ok) throw new Error(r.reason);
      s = r.status;
      continue;
    }
    const empty = duel.grid.findIndex((c) => c == null);
    const mon = duel.hand.findIndex((id) => getCard(id)?.kind === 'monster');
    if (
      duel.phase === 'main' &&
      empty >= 0 &&
      mon >= 0 &&
      duel.placesThisTurn < duel.rules.placeLimit
    ) {
      const r = duelAct(
        s,
        { type: 'place', handIndex: mon, cell: empty },
        seqRng([0.5]),
      );
      if (!r.ok) throw new Error(r.reason);
      s = r.status;
      if (r.ended) {
        ended = true;
        break;
      }
      continue;
    }
    const open = duel.grid.findIndex((u) => u && !u.chainedThisTurn);
    if (duel.phase === 'main' && open >= 0) {
      const r = duelAct(s, { type: 'open_cell', cell: open }, seqRng([0.5]));
      if (!r.ok) throw new Error(r.reason);
      s = r.status;
      if (r.ended) {
        ended = true;
        break;
      }
      continue;
    }
    const spellIdx = duel.hand.findIndex((id) => getCard(id)?.kind === 'spell');
    if (duel.phase === 'main' && spellIdx >= 0) {
      const r = duelAct(
        s,
        { type: 'open_hand', handIndex: spellIdx },
        seqRng([0.5]),
      );
      if (!r.ok) throw new Error(r.reason);
      s = r.status;
      if (r.ended) {
        ended = true;
        break;
      }
      continue;
    }
    const r = duelAct(s, { type: 'end_turn' }, seqRng([0.1]));
    if (!r.ok) throw new Error(r.reason);
    s = r.status;
    if (r.ended) {
      ended = true;
      break;
    }
  }
  assert.ok(ended);
  assert.ok(s.phase.kind === 'resolving' && s.phase.settlement);
  assert.equal(s.phase.settlement!.outcome, 'win');
});

check('CL3 chain refreshes chainedThisTurn state and adds spell energy', () => {
  let s = createInMapStatus({
    mapId: DEMO_MAP.id,
    blocks: cloneBlocks(DEMO_MAP),
    mapProgress: { demo: { entered: true } },
    position: { x: 4, y: 1 },
    health: 100,
    mementos: [...DEMO_MEMENTOS, 'memento_pulse', 'memento_repeater'],
    battleDeck: [...DEMO_DECK, 'memento_pulse', 'memento_repeater'],
  });
  s = applyMove(s, 'right', { rng: seqRng([0.2]) }).status;
  s = startDuelFromTile(s, seqRng([0.01]));
  assert.ok(s.phase.kind === 'resolving' && s.phase.battle);

  // Setup: cell 4 (ember), cell 5 (iron), cell 2 (link)
  const duel = s.phase.battle!;
  const unit4 = {
    uid: 'u4',
    cardId: 'memento_ember',
    name: 'Ember Wisp',
    atk: 10,
    def: 4,
    arrows: ['E', 'N'] as const,
    effectIds: [],
    chainedThisTurn: false,
  };
  const unit5 = {
    uid: 'u5',
    cardId: 'memento_iron',
    name: 'Iron Echo',
    atk: 14,
    def: 10,
    arrows: ['W', 'N'] as const,
    effectIds: [],
    chainedThisTurn: false,
  };
  const unit2 = {
    uid: 'u2',
    cardId: 'memento_link',
    name: 'Link Cub',
    atk: 7,
    def: 7,
    arrows: ['S'] as const,
    effectIds: [],
    chainedThisTurn: false,
  };

  s = {
    ...s,
    phase: {
      kind: 'resolving',
      event: 'normal_battle',
      battle: {
        ...duel,
        grid: [null, null, { ...unit2 }, null, { ...unit4 }, { ...unit5 }, null, null, null],
        hand: ['spell_spark'],
        enemyHp: 100,
        enemyMaxHp: 100,
        spellEnergy: 0,
      },
    },
  };

  // Open cell 4 (CL1)
  let r = duelAct(s, { type: 'open_cell', cell: 4 });
  assert.equal(r.ok, true);
  s = r.status;
  assert.equal(s.phase.battle!.grid[4]?.chainedThisTurn, true);

  // Follow cell 5 (CL2)
  r = duelAct(s, { type: 'follow_cell', cell: 5 });
  assert.equal(r.ok, true);
  s = r.status;
  assert.equal(s.phase.battle!.grid[5]?.chainedThisTurn, true);

  // Follow cell 2 (CL3)
  r = duelAct(s, { type: 'follow_cell', cell: 2 });
  assert.equal(r.ok, true);
  s = r.status;

  // CL3 reached! Check chain refresh: chainedThisTurn reset to false
  assert.equal(s.phase.battle!.grid[4]?.chainedThisTurn, false);
  assert.equal(s.phase.battle!.grid[5]?.chainedThisTurn, false);
  assert.equal(s.phase.battle!.grid[2]?.chainedThisTurn, false);

  // Check spell energy accumulated
  assert.ok(s.phase.battle!.spellEnergy >= 3);
});

check('unlinked monster deals 0 damage while arrow-linked monster deals full damage', () => {
  let s = createInMapStatus({
    mapId: DEMO_MAP.id,
    blocks: cloneBlocks(DEMO_MAP),
    mapProgress: { demo: { entered: true } },
    position: { x: 4, y: 1 },
    health: 100,
    mementos: [...DEMO_MEMENTOS],
    battleDeck: [...DEMO_DECK],
  });
  s = applyMove(s, 'right', { rng: seqRng([0.2]) }).status;
  s = startDuelFromTile(s, seqRng([0.01]));
  assert.ok(s.phase.kind === 'resolving' && s.phase.battle);

  // Standalone Ember on cell 0 with arrows S, W — points to cell 3 (empty), no unit on cell 3 or 1
  const lonelyEmber = {
    uid: 'u_lonely',
    cardId: 'memento_ember',
    name: 'Ember Wisp',
    atk: 10,
    def: 4,
    arrows: ['S', 'W'] as const,
    effectIds: [],
    chainedThisTurn: false,
  };

  s = {
    ...s,
    phase: {
      kind: 'resolving',
      event: 'normal_battle',
      battle: {
        ...s.phase.battle!,
        grid: [{ ...lonelyEmber }, null, null, null, null, null, null, null, null],
        enemyHp: 50,
        enemyMaxHp: 50,
      },
    },
  };

  // Open cell 0 (unlinked lonely monster)
  const r = duelAct(s, { type: 'open_cell', cell: 0 });
  assert.equal(r.ok, true);
  // Enemy HP should remain 50 because lonely monster is not arrow-linked
  assert.equal(r.status.phase.battle!.enemyHp, 50);
});

console.log(`\n${passed} checks passed`);



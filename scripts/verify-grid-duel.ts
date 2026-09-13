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
  applyGridCommand,
  chainBonusMultiplier,
} from '../src/game/battle/grid';
import { defaultDeckFromOwned } from '../src/game/deck/build';
import { getCard } from '../src/game/cards/registry';
import type { ArrowDir, GridDuelSession, HandCard } from '../src/game/battle/grid/types';

let passed = 0;

function makeHand(cardIds: string[], prefix = 'fixture-hand'): HandCard[] {
  return cardIds.map((cardId, index) => ({ instanceId: `${prefix}-${index}`, cardId }));
}

function handInstance(session: { hand: HandCard[] }, index: number): string {
  const card = session.hand[index];
  assert.ok(card, `expected hand card at index ${index}`);
  return card.instanceId;
}

function failureReason(result: unknown): string {
  if (typeof result === 'object' && result !== null && 'reason' in result) {
    return String((result as { reason: unknown }).reason);
  }
  return 'unexpected test operation failure';
}

function battleOf(status: InMapStatus): GridDuelSession {
  if (status.phase.kind !== 'resolving' || !status.phase.battle) {
    throw new Error('expected resolving battle');
  }
  return status.phase.battle;
}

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
  if (!started.ok) throw new Error(failureReason(started));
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
  if (!duel) throw new Error('expected grid duel');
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
  assert.ok(s.phase.kind === 'resolving' && battleOf(s));

  // Inject: ember in hand, empty grid; iron already on cell 5 (E of 4)
  const iron = {
    uid: 'g_iron',
    cardId: 'memento_iron',
    name: 'Iron Echo',
    atk: 14,
    def: 12,
    arrows: ['W'] as ArrowDir[],
    effectIds: [],
    chainedThisTurn: false,
  };
  s = {
    ...s,
    phase: {
      kind: 'resolving',
      event: 'normal_battle',
      battle: {
        ...battleOf(s),
        hand: makeHand(['memento_ember', 'spell_spark'], 'chain'),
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

  let r = duelAct(s, { type: 'place', handInstanceId: handInstance(battleOf(s), 0), cell: 4 });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  s = r.status;
  assert.equal(battleOf(s).grid[4]?.cardId, 'memento_ember');
  // Ember default arrows E,S — points to cell 5 (iron)

  r = duelAct(s, { type: 'open_cell', cell: 4 });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  s = r.status;
  assert.ok(battleOf(s).pendingChain);
  assert.ok(battleOf(s).pendingChain!.followCells.includes(5));

  const hpAfterOpen = battleOf(s).enemyHp;
  r = duelAct(s, { type: 'follow_cell', cell: 5 });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  s = r.status;
  // CL2 linked should deal more than base iron alone would imply vs open
  assert.ok(battleOf(s).enemyHp < hpAfterOpen);
  assert.ok(
    battleOf(s).log.some((l) => l.text.includes('Linked') || l.text.includes('CL2')),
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
        ...battleOf(s),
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
  if (!r.ok) throw new Error(failureReason(r));
  s = r.status;
  assert.ok(s.phase.kind === 'resolving' && battleOf(s));
  assert.equal(battleOf(s).playerLp, 95);
  assert.ok(battleOf(s).grid.every((c) => c == null));
});

check('battle consumables are limited to one successful use per turn', () => {
  let s = createInMapStatus({
    mapId: DEMO_MAP.id,
    blocks: cloneBlocks(DEMO_MAP),
    position: { x: 4, y: 1 },
    health: 20,
    backpack: ['item_potion', 'item_potion'],
    mementos: [...DEMO_MEMENTOS],
    battleDeck: [...DEMO_DECK],
  });
  s = applyMove(s, 'right', { rng: seqRng([0.2]) }).status;
  s = startDuelFromTile(s, seqRng([0.01]));
  assert.ok(s.phase.kind === 'resolving' && battleOf(s));
  s = {
    ...s,
    phase: {
      ...s.phase,
      battle: { ...battleOf(s), playerLp: 40, playerLpMax: 100, phase: 'main', pendingChain: null },
    },
  };
  let result = duelAct(s, { type: 'use_item', itemId: 'item_potion' });
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error(failureReason(result));
  s = result.status;
  assert.equal(battleOf(s).itemsUsedThisTurn, 1);
  result = duelAct(s, { type: 'use_item', itemId: 'item_potion' });
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(failureReason(result), 'item_limit_reached');
  result = duelAct(s, { type: 'end_turn' }, seqRng([0.5]));
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error(failureReason(result));
  assert.equal(battleOf(result.status).itemsUsedThisTurn, 0);
});

check('chain scaling stays deliberately modest', () => {
  assert.equal(chainBonusMultiplier(1, true), 1);
  assert.equal(chainBonusMultiplier(2, true), 1.2);
  assert.equal(chainBonusMultiplier(3, true), 1.35);
  assert.equal(chainBonusMultiplier(3, false), 1);
});

check('field cards persist and modify duel calculations', () => {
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
  assert.ok(s.phase.kind === 'resolving' && battleOf(s));

  s = {
    ...s,
    phase: {
      kind: 'resolving',
      event: 'normal_battle',
      battle: {
        ...battleOf(s),
        hand: makeHand(['spell_spark', 'field_embers', 'field_mist'], 'field'),
        grid: [null, null, null, null, null, null, null, null, null],
        enemyHp: 40,
        enemyMaxHp: 40,
        enemyDef: 0,
        playerLp: 100,
        playerBlock: 0,
        mana: 3,
        maxMana: 3,
        phase: 'main',
        pendingChain: null,
      },
    },
  };

  // Normal spells are cell receivers now; field cards remain hand actions.
  let r = duelAct(s, { type: 'open_hand', handInstanceId: handInstance(battleOf(s), 0) });
  assert.equal(r.ok, false);
  r = duelAct(s, { type: 'open_hand', handInstanceId: handInstance(battleOf(s), 1) });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  s = r.status;
  assert.ok(s.phase.kind === 'resolving' && battleOf(s));
  assert.equal(battleOf(s).activeField?.cardId, 'field_embers');
  const unit = {
    uid: 'field_test_unit',
    cardId: 'memento_ember',
    name: 'Ember Wisp',
    atk: 10,
    def: 4,
    arrows: ['E'] as ArrowDir[],
    effectIds: [],
    chainedThisTurn: false,
  };
  const linkUnit = {
    ...unit,
    uid: 'field_test_link',
    cardId: 'memento_link',
    name: 'Link Cub',
    arrows: ['W'] as ArrowDir[],
  };
  s = {
    ...s,
    phase: {
      ...s.phase,
      battle: {
        ...battleOf(s),
        grid: [unit, linkUnit, null, null, null, null, null, null, null],
        pendingChain: null,
      },
    },
  };
  r = duelAct(s, { type: 'open_cell', cell: 0 });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  assert.ok(r.status.phase.kind === 'resolving' && battleOf(r.status));
  // Ember: 10 ATK + 3 field bonus + 2 Scorch, against zero enemy DEF.
  assert.equal(battleOf(r.status).enemyHp, 25);

  r = duelAct(
    {
      ...r.status,
      phase: {
        ...r.status.phase,
        battle: {
          ...battleOf(r.status),
          hand: makeHand(['field_mist'], 'field-mist'),
          grid: [null, null, null, null, null, null, null, null, null],
          pendingChain: null,
          phase: 'main',
          intent: { kind: 'attack', damage: 8 },
        },
      },
    },
    { type: 'open_hand', handInstanceId: 'field-mist-0' },
  );
  if (!r.ok) throw new Error(failureReason(r));
  assert.ok(r.status.phase.kind === 'resolving' && battleOf(r.status));
  assert.ok(r.status.phase.kind === 'resolving' && battleOf(r.status));
  assert.equal(battleOf(r.status).activeField?.cardId, 'field_mist');
  r = duelAct(r.status, { type: 'end_turn' }, seqRng([0.5]));
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  assert.ok(r.status.phase.kind === 'resolving' && battleOf(r.status));
  assert.equal(battleOf(r.status).playerLp, 94);
});

check('field plays from hand into one slot, replaces, and can clear without using grid cells', () => {
  let duel = startGridDuel(
    { kind: 'normal_battle', enemyId: 'test_slime', enemyName: 'Slime', enemyAtk: 4, enemyDef: 0, enemyHp: 30 },
    DEMO_MEMENTOS,
    DEMO_DECK,
    100,
    undefined,
    seqRng([0.2]),
  );
  if (!duel) throw new Error('expected grid duel');
  duel = { ...duel!, hand: makeHand(['field_embers', 'field_mist'], 'field-slot'), grid: Array(9).fill(null), mana: 3, maxMana: 3 };
  let r = applyGridCommand(duel!, { type: 'open_hand', handInstanceId: handInstance(duel!, 0) });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  duel = r.session;
  assert.equal(duel.activeField?.cardId, 'field_embers');
  assert.equal(duel.grid.every((u) => u == null), true);
  r = applyGridCommand(duel, { type: 'open_hand', handInstanceId: handInstance(duel!, 0) });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  duel = r.session;
  assert.equal(duel.activeField?.cardId, 'field_mist');
  r = applyGridCommand(duel, { type: 'clear_field' });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  assert.equal(r.session.activeField, null);
});

check('spells use incoming-arrow activation and count every activated source arrow', () => {
  let duel = startGridDuel(
    { kind: 'normal_battle', enemyId: 'test_slime', enemyName: 'Slime', enemyAtk: 0, enemyDef: 0, enemyHp: 100 },
    DEMO_MEMENTOS,
    DEMO_DECK,
    100,
    undefined,
    seqRng([0.2]),
  );
  if (!duel) throw new Error('expected grid duel');
  const monster = (uid: string, cardId: string, arrows: ArrowDir[]) => ({
    uid, cardId, name: cardId, atk: 10, def: 2, arrows, effectIds: [], chainedThisTurn: false, chainUses: 0, spentArrows: [],
  });
  duel = {
    ...duel!,
    hand: makeHand(['spell_spark'], 'spell'),
    mana: 3,
    maxMana: 3,
    grid: [monster('linkA', 'memento_link', ['S']), null, monster('linkB', 'memento_link', ['S']), monster('sourceA', 'memento_ember', ['E', 'N']), null, monster('sourceB', 'memento_ember', ['W', 'N']), null, null, null],
  };
  let r = applyGridCommand(duel, { type: 'open_hand', handInstanceId: handInstance(duel!, 0) });
  assert.equal(r.ok, false);
  r = applyGridCommand(duel, { type: 'place', handInstanceId: handInstance(duel, 0), cell: 4 });
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error(failureReason(r));
  assert.equal(r.session.enemyHp, 93); // 6 base * (1 + 0.2 per second arrow)
  assert.equal(r.session.grid[3]?.chainedThisTurn, false);
  assert.equal(r.session.grid[3]?.chainUses, 0);
  assert.equal(r.session.grid[4]?.role, 'spell');
  assert.equal(r.session.placesThisTurn, 0);
  const end = applyGridCommand(r.session, { type: 'end_turn' }, seqRng([0.5]));
  assert.equal(end.ok, true);
  if (!end.ok) throw new Error(failureReason(end));
  assert.equal(end.session.grid[4], null);
  assert.ok(end.session.graveyard.includes('spell_spark'));

  const noActivation = {
    ...duel,
    grid: [monster('linkA2', 'memento_link', ['E']), null, null, monster('sourceA2', 'memento_ember', ['E', 'N']), null, null, null, null, null],
  };
  r = applyGridCommand(noActivation, { type: 'place', handInstanceId: handInstance(noActivation, 0), cell: 4 });
  assert.equal(r.ok, false);
  assert.equal(failureReason(r), 'spell_requires_activated_incoming');

  // Two monsters can consume the normal summon limit; an eligible spell still
  // uses an empty cell because it is temporary, not a third summon.
  r = applyGridCommand({ ...duel, placesThisTurn: duel.rules.placeLimit }, { type: 'place', handInstanceId: handInstance(duel, 0), cell: 4 });
  assert.equal(r.ok, true);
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
        ...battleOf(s),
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
    const duel = battleOf(s);
    if (duel.pendingEffect) {
      const r = duelAct(s, { type: 'resolve_effect', effectId: duel.pendingEffect.effectId, accept: true }, seqRng([0.5]));
      if (!r.ok) throw new Error(failureReason(r));
      s = r.status;
      if (r.ended) { ended = true; break; }
      continue;
    }
    if (duel.pendingChain) {
      // Prefer follow when possible to deal more damage
      if (duel.pendingChain.followCells.length > 0) {
        const r = duelAct(
          s,
          { type: 'follow_cell', cell: duel.pendingChain.followCells[0]! },
          seqRng([0.5]),
        );
        if (!r.ok) throw new Error(failureReason(r));
        s = r.status;
        if (r.ended) {
          ended = true;
          break;
        }
        continue;
      }
      const r = duelAct(s, { type: 'pass_chain' }, seqRng([0.5]));
      if (!r.ok) throw new Error(failureReason(r));
      s = r.status;
      if (r.ended) {
        ended = true;
        break;
      }
      continue;
    }
    if (duel.phase === 'discard') {
      const r = duelAct(s, { type: 'discard', handInstanceId: handInstance(duel, 0) }, seqRng([0.5]));
      if (!r.ok) throw new Error(failureReason(r));
      s = r.status;
      continue;
    }
    const empty = duel.grid.findIndex((c) => c == null);
    const mon = duel.hand.findIndex((card) => getCard(card.cardId)?.kind === 'monster');
    if (
      duel.phase === 'main' &&
      empty >= 0 &&
      mon >= 0 &&
      duel.placesThisTurn < duel.rules.placeLimit
    ) {
      const r = duelAct(
        s,
        { type: 'place', handInstanceId: handInstance(duel, mon), cell: empty },
        seqRng([0.5]),
      );
      if (!r.ok) throw new Error(failureReason(r));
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
      if (!r.ok) throw new Error(failureReason(r));
      s = r.status;
      if (r.ended) {
        ended = true;
        break;
      }
      continue;
    }
    const r = duelAct(s, { type: 'end_turn' }, seqRng([0.1]));
    if (!r.ok) throw new Error(failureReason(r));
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

check('CL3 refreshes monsters without minting spell resources', () => {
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
  assert.ok(s.phase.kind === 'resolving' && battleOf(s));

  // Setup: cell 4 (ember), cell 5 (iron), cell 2 (link)
  const duel = battleOf(s);
  const unit4 = {
    uid: 'u4',
    cardId: 'memento_ember',
    name: 'Ember Wisp',
    atk: 10,
    def: 4,
    arrows: ['E', 'N'] as ArrowDir[],
    effectIds: [],
    chainedThisTurn: false,
  };
  const unit5 = {
    uid: 'u5',
    cardId: 'memento_iron',
    name: 'Iron Echo',
    atk: 14,
    def: 10,
    arrows: ['W', 'N'] as ArrowDir[],
    effectIds: [],
    chainedThisTurn: false,
  };
  const unit2 = {
    uid: 'u2',
    cardId: 'memento_link',
    name: 'Link Cub',
    atk: 7,
    def: 7,
    arrows: ['S'] as ArrowDir[],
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
        hand: makeHand(['spell_spark'], 'spell'),
        enemyHp: 100,
        enemyMaxHp: 100,
        mana: 0,
      },
    },
  };

  // Open cell 4 (CL1)
  let r = duelAct(s, { type: 'open_cell', cell: 4 });
  assert.equal(r.ok, true);
  s = r.status;
  assert.equal(battleOf(s).grid[4]?.chainedThisTurn, true);

  // Follow cell 5 (CL2)
  r = duelAct(s, { type: 'follow_cell', cell: 5 });
  assert.equal(r.ok, true);
  s = r.status;
  assert.equal(battleOf(s).grid[5]?.chainedThisTurn, true);

  // Follow cell 2 (CL3)
  r = duelAct(s, { type: 'follow_cell', cell: 2 });
  assert.equal(r.ok, true);
  s = r.status;

  // CL3 reached! Check chain refresh: chainedThisTurn reset to false
  assert.equal(battleOf(s).grid[4]?.chainedThisTurn, false);
  assert.equal(battleOf(s).grid[5]?.chainedThisTurn, false);
  assert.equal(battleOf(s).grid[2]?.chainedThisTurn, false);

  // Refresh does not grant free casting resources.
  assert.equal(battleOf(s).mana, 0);
  assert.equal('spellEnergy' in battleOf(s), false);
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
  assert.ok(s.phase.kind === 'resolving' && battleOf(s));

  // Standalone Ember on cell 0 with arrows S, W — points to cell 3 (empty), no unit on cell 3 or 1
  const lonelyEmber = {
    uid: 'u_lonely',
    cardId: 'memento_ember',
    name: 'Ember Wisp',
    atk: 10,
    def: 4,
    arrows: ['S', 'W'] as ArrowDir[],
    effectIds: [],
    chainedThisTurn: false,
  };

  s = {
    ...s,
    phase: {
      kind: 'resolving',
      event: 'normal_battle',
      battle: {
        ...battleOf(s),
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
  assert.equal(battleOf(r.status).enemyHp, 50);
});

console.log(`\n${passed} checks passed`);

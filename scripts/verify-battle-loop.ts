import { battleResourceEvent, overlayCostPreview } from '../src/game/battle/grid/resourceFeedback';
import { checkpointAction } from '../src/storage/checkpointPolicy';
import { deckCapacityForLevel } from '../src/game/player/progression';
import { setBattleDeck } from '../src/game/deck/editDeck';
import { attachDuelOnEnter } from '../src/game/battle/duel/beginDuel';
import assert from 'node:assert/strict';
import { startGridDuel, applyGridCommand, gridPlacementError, previewMaxGridDamage } from '../src/game/battle/grid/engine';
import { getGridCardKit } from '../src/game/battle/grid/cardKit';
import type { GridDuelSession, GridUnit, GridCommand } from '../src/game/battle/grid/types';
import { createInMapStatus } from '../src/game/player/status/inMapStatus';
import { DEMO_MAP } from '../src/game/map/demo';
import { cloneBlocks } from '../src/game/map/runtimeMap';
import { beginDuel } from '../src/game/battle/duel/beginDuel';
import { gridDuelAct } from '../src/game/battle/grid/gridDuelAct';
import { resolveEvent } from '../src/game/player/behaviours/applyMove';
import { skipCardDraft } from '../src/game/cards/cardDraft';
import { createBattleEncounter } from '../src/game/battle/session';
import { triggerFatiguePursuit } from '../src/game/battle/pursuit';
import { settlementGrowth } from '../src/game/run/runFeedback';

const owned = ['memento_ember', 'memento_shade', 'memento_link', 'memento_iron', 'spell_spark', 'spell_draught', 'field_embers'];
const encounter = { kind: 'normal_battle' as const, enemyId: 'test_slime', enemyName: 'Fixture', enemyAtk: 4, enemyDef: 0, enemyHp: 1000 };
let passed = 0;
let uid = 0;
for (const difficulty of ['pilgrim', 'delver', 'nightmare'] as const) {
  check(`${difficulty} fatigue recovery follows encounter history even at the counter cap`, () => {
    let globalCount = 0;
    for (let fight = 0; fight < 6; fight++) {
      const pursuit = triggerFatiguePursuit(difficulty, globalCount, fight);
      globalCount = pursuit.globalCount;
      const pending = createInMapStatus({ mapId: DEMO_MAP.id, blocks: cloneBlocks(DEMO_MAP), position: { x: 1, y: 1 }, difficulty, health: 20, maxHealth: 20, stamina: 0, maxStamina: 15, battleDeck: owned, mementos: owned, fatiguePursuitCount: globalCount });
      const started = beginDuel({ ...pending, phase: { kind: 'resolving', event: 'fatigue_battle', battlePending: createBattleEncounter('fatigue_battle', () => 0.5, pursuit.previousGlobalCount) } }, () => 0.5);
      assert.ok(started.ok);
      assert.ok(started.status.phase.kind === 'resolving' && started.status.phase.battle);
      const battle = started.status.phase.battle;
      battle.enemyHp = 1; battle.enemyDef = 0; battle.enemyBlock = 0;
      battle.grid[0] = unit('memento_ember'); battle.grid[1] = unit('memento_iron');
      const won = gridDuelAct(started.status, { type: 'end_turn' }, () => 0.5);
      assert.ok(won.ok && won.ended && won.won);
      assert.ok(won.status.phase.kind === 'resolving' && won.status.phase.settlement);
      // Isolate fatigue recovery from random rewards and level-up growth.
      won.status.phase.settlement = { source: 'battle', outcome: 'win', money: 0, experience: 0, items: [], mementos: [] };
      const expected = fight === 0 ? 3 : 2;
      assert.ok(settlementGrowth(won.status).includes(`Stamina 0 → ${expected}`));
      const resolved = resolveEvent(won.status, { rng: () => 0.5 });
      assert.equal(resolved.stamina, expected);
    }
  });
}
function check(name: string, body: () => void) { body(); passed++; console.log(`  ok  ${name}`); }
function base(): GridDuelSession {
  const s = startGridDuel(encounter, owned, owned, 20, undefined, () => 0.5)!;
  return { ...s, hand: [], deck: ['spell_spark', 'spell_ward', 'memento_iron'], intent: { kind: 'attack', damage: 4 }, mana: 1 };
}
function unit(id: string, faceDown = false): GridUnit {
  const k = getGridCardKit(id)!;
  return { uid: `test-${uid++}`, cardId: id, name: k.name, atk: k.atk, def: k.def, arrows: [...k.arrows], chainLimit: k.chainLimit, chainUses: 0, spentArrows: [], effectIds: [...k.effectIds], chainedThisTurn: false, faceDown };
}
function act(s: GridDuelSession, c: GridCommand): GridDuelSession {
  const r = applyGridCommand(s, c, () => 0.5);
  assert.ok(r.ok, r.ok ? '' : r.reason);
  return r.session;
}
function drain(s: GridDuelSession, accept = true) {
  let offers = 0;
  while (s.pendingEffect) {
    assert.ok(offers++ < 30, 'effect queue must terminate');
    s = act(s, { type: 'resolve_effect', effectId: s.pendingEffect.effectId, accept });
  }
  return s;
}
function spell(id: string): GridDuelSession {
  const s = base(); s.grid[3] = unit('memento_link'); s.grid[4] = unit('memento_iron');
  s.hand = [{ instanceId: 'spell', cardId: id }]; return s;
}
function statusWithBattle(battle: GridDuelSession) {
  const status = createInMapStatus({ mapId: DEMO_MAP.id, blocks: cloneBlocks(DEMO_MAP), position: { x: 1, y: 1 }, health: 20, maxHealth: 20, mementos: owned, battleDeck: owned, backpack: ['item_potion'] });
  return { ...status, phase: { kind: 'resolving' as const, event: 'normal_battle' as const, battle } };
}

function finishFixtureChain(s: GridDuelSession, cells: number[]) {
  return drain(act({ ...s, phase: 'chain', pendingEffect: null, pendingChain: {
    links: cells.map((cell, index) => ({ depth: index + 1, cell, cardId: s.grid[cell]!.cardId, label: s.grid[cell]!.name, damage: 0, blockGain: 0, heal: 0, linked: true })),
    tipCell: cells[cells.length - 1], followCells: [], followHandInstanceIds: [],
  } }, { type: 'pass_chain' }));
}
check('resource feedback reports actual capped gains and net turn changes with their source', () => {
  const before = base(); before.mana = 2; before.maxMana = 3; before.grid[0] = unit('memento_ember');
  const event = battleResourceEvent(before, { ...before, mana: 3 }, { type: 'full_link', cell: 0 });
  assert.equal(event.source, 'Full Link · Ember Wisp');
  assert.deepEqual(event.changes, [{ label: 'Mana', delta: 1 }]);
  const spent = { ...before, placesThisTurn: 2, playerBlock: 7 };
  const turn = battleResourceEvent(spent, { ...spent, turn: 2, placesThisTurn: 0, playerBlock: 0 }, { type: 'end_turn' });
  assert.ok(turn.changes.some(change => change.label === 'Block' && change.delta === -7));
  assert.ok(turn.changes.some(change => change.label === 'Deploy' && change.delta === 2));
  assert.equal(battleResourceEvent(before, before, { type: 'rotate', cell: 0 }).changes.length, 0);
});
check('overlay cost preview counts directional live links and defensive losses without mutation', () => {
  const s = base(); s.grid[0] = unit('memento_ember'); s.grid[1] = unit('memento_iron'); s.grid[3] = unit('memento_iron', true);
  const before = JSON.stringify(s);
  const cost = overlayCostPreview(s, 0, [1, 1, 3, 0]);
  assert.equal(cost.lostArrows, 1);
  assert.equal(cost.mitigation, 3);
  assert.equal(cost.faceDownBlock, 12);
  assert.equal(cost.damageAfter, 0);
  assert.equal(JSON.stringify(s), before);
});

check('full-link rewards require every live arrow and are once per monster per turn', () => {
  let s = base(); s.mana = 0;
  s.grid[0] = unit('memento_ember'); s.grid[1] = unit('memento_iron');
  assert.equal(applyGridCommand(s, { type: 'full_link', cell: 0 }).ok, false);
  s.grid[3] = unit('memento_iron', true);
  assert.equal(applyGridCommand(s, { type: 'full_link', cell: 0 }).ok, false);
  s.grid[3] = unit('memento_iron');
  const spent = { ...s, grid: s.grid.map((u, i) => i === 0 ? { ...u!, spentArrows: ['E' as const] } : u) };
  assert.equal(applyGridCommand(spent, { type: 'full_link', cell: 0 }).ok, false);
  s = act(s, { type: 'full_link', cell: 0 });
  assert.equal(s.mana, 1);
  assert.equal(applyGridCommand(s, { type: 'full_link', cell: 0 }).ok, false);
  s.grid[0] = { ...s.grid[0]!, refreshedTurn: s.turn, chainUses: 0, spentArrows: [] };
  assert.equal(applyGridCommand(s, { type: 'full_link', cell: 0 }).ok, false);
  s = { ...s, turn: s.turn + 1 };
  assert.equal(act(s, { type: 'full_link', cell: 0 }).mana, 2);
});
check('full-link draw and deployment rewards apply exactly once', () => {
  let s = base(); s.grid[4] = unit('memento_link'); s.grid[3] = unit('memento_iron'); s.grid[5] = unit('memento_iron');
  const top = s.deck[0];
  s = act(s, { type: 'full_link', cell: 4 });
  assert.equal(s.hand.length, 1); assert.equal(s.hand[0].cardId, top);
  s.grid[4] = unit('memento_iron'); s.grid[1] = unit('memento_iron'); s.placesThisTurn = 2;
  s = act(s, { type: 'full_link', cell: 4 });
  assert.equal(s.bonusPlacesThisTurn, 1); assert.equal(s.placesThisTurn, 2);
});
check('overlay validates all materials atomically, accepts overpayment, and retains target identity', () => {
  let s = base(); s.grid[4] = unit('memento_link');
  for (const cell of [0, 1, 2]) s.grid[cell] = unit('memento_iron', cell === 0);
  for (const materials of [[0], [0, 0], [0, 4], [0, 8], [0, 9]]) {
    const before = JSON.stringify(s);
    assert.equal(applyGridCommand(s, { type: 'overlay', cell: 4, materialCells: materials }).ok, false);
    assert.equal(JSON.stringify(s), before);
  }
  const uid = s.grid[4]!.uid;
  s = act(s, { type: 'overlay', cell: 4, materialCells: [0, 1, 2] });
  assert.equal(s.graveyard.length, 3); assert.equal(s.hand.length, 1);
  assert.equal(s.grid[4]?.uid, uid); assert.equal(s.grid.filter(Boolean).length, 1);
  assert.equal(applyGridCommand(s, { type: 'overlay', cell: 4, materialCells: [0, 1] }).ok, false);
});
check('overlay mana and deployment rewards respect caps and never reset arrow refresh allowance', () => {
  for (const id of ['memento_ember', 'memento_iron']) {
    let s = base(); s.grid[4] = { ...unit(id), refreshedTurn: s.turn, chainUses: 2, spentArrows: ['N', 'E'] };
    s.grid[0] = unit('memento_link'); s.grid[1] = unit('memento_link');
    s = act(s, { type: 'overlay', cell: 4, materialCells: [0, 1] });
    assert.equal(id === 'memento_ember' ? s.mana : s.bonusPlacesThisTurn, id === 'memento_ember' ? 2 : 1);
    assert.equal(s.grid[4]?.chainUses, 2); assert.equal(s.grid[4]?.refreshedTurn, s.turn);
  }
});
check('unrewarding and interrupted skill commands consume neither materials nor allowance', () => {
  for (const id of ['memento_ember', 'memento_link']) {
    const s = base(); s.mana = s.maxMana; s.deck = []; s.grid[4] = unit(id);
    s.grid[0] = unit('memento_iron'); s.grid[1] = unit('memento_iron');
    const before = JSON.stringify(s);
    assert.equal(applyGridCommand(s, { type: 'overlay', cell: 4, materialCells: [0, 1] }).ok, false);
    assert.equal(JSON.stringify(s), before);
    assert.equal(applyGridCommand({ ...s, phase: 'discard' }, { type: 'full_link', cell: 4 }).ok, false);
  }
});

check('CL3 needs distinct monsters and cannot refresh the same monster twice per turn', () => {
  let s = base();
  for (const cell of [0, 1, 2]) s.grid[cell] = { ...unit('memento_iron'), chainUses: 2, spentArrows: ['N', 'E'] };
  const repeated = finishFixtureChain(s, [0, 1, 0]);
  assert.equal(repeated.grid[0]?.chainUses, 2);
  s = finishFixtureChain(s, [0, 1, 2]);
  for (const cell of [0, 1, 2]) {
    assert.equal(s.grid[cell]?.refreshedTurn, s.turn);
    assert.deepEqual(s.grid[cell]?.spentArrows, []);
    s.grid[cell] = { ...s.grid[cell]!, chainUses: 2, spentArrows: ['N', 'E'] };
  }
  s = finishFixtureChain(s, [0, 1, 2]);
  assert.equal(s.grid[0]?.chainUses, 2);
  assert.deepEqual(s.grid[0]?.spentArrows, ['N', 'E']);
  s = drain(act(s, { type: 'end_turn' }));
  assert.deepEqual(s.grid[0]?.spentArrows, []);
  assert.notEqual(s.grid[0]?.refreshedTurn, s.turn);
  for (const cell of [0, 1, 2]) s.grid[cell] = { ...s.grid[cell]!, chainUses: 2, spentArrows: ['N', 'E'] };
  s = finishFixtureChain(s, [0, 1, 2]);
  assert.equal(s.grid[0]?.refreshedTurn, s.turn);
});
check('overload shares refresh allowance and does not spend it on untouched monsters', () => {
  let s = spell('spell_overload');
  s.grid[0] = unit('memento_iron');
  s.grid[8] = { ...unit('memento_iron'), chainUses: 2, spentArrows: ['N', 'E'], refreshedTurn: s.turn };
  s = act(s, { type: 'place', handInstanceId: 'spell', cell: 5 });
  assert.equal(s.grid[8]?.chainUses, 2);
  assert.equal(s.grid[0]?.refreshedTurn, undefined);
  assert.equal(s.grid[4]?.refreshedTurn, s.turn);
  s.grid[4] = { ...s.grid[4]!, chainUses: 2, spentArrows: ['N', 'E'] };
  s = finishFixtureChain(s, [0, 3, 4]);
  assert.equal(s.grid[4]?.chainUses, 2);
});

check('preview excludes face-down and exhausted monsters without changing battle state', () => {
  const s = base();
  s.grid[0] = unit('memento_ember', true);
  s.grid[1] = { ...unit('memento_iron'), chainUses: 99 };
  const before = JSON.stringify(s);
  assert.deepEqual(previewMaxGridDamage(s), { maxDamage: 0, links: [] });
  assert.equal(JSON.stringify(s), before);
});

check('injured entry preserves max HP and allows a potion', () => {
  const state = createInMapStatus({ mapId: DEMO_MAP.id, blocks: cloneBlocks(DEMO_MAP), position: { x: 1, y: 1 }, health: 8, maxHealth: 20, mementos: owned, battleDeck: owned, backpack: ['item_potion'] });
  const started = beginDuel({ ...state, phase: { kind: 'resolving', event: 'normal_battle', battlePending: encounter } }, () => 0.5);
  assert.ok(started.ok);
  assert.equal(started.status.phase.kind === 'resolving' && started.status.phase.battle?.playerLpMax, 20);
  const healed = gridDuelAct(started.status, { type: 'use_item', itemId: 'item_potion' });
  assert.ok(healed.ok); assert.equal(healed.status.health, 20); assert.equal(healed.status.backpack.length, 0);
});
for (const accept of [false, true]) check(`defense response ${accept ? 'accepted' : 'rejected'} advances exactly once`, () => {
  let s = base(); s.grid[4] = unit('memento_shade', true); s.placesThisTurn = 2;
  s.intent = { kind: 'attack', damage: 20 }; s.itemsUsedThisTurn = 1;
  s = act(s, { type: 'end_turn' }); assert.equal(s.pendingEffect?.resume, 'enemy_intent');
  s = drain(s, accept);
  assert.equal(s.turn, 2); assert.equal(s.playerLp, 8); assert.equal(s.placesThisTurn, 0);
  assert.equal(s.itemsUsedThisTurn, 0); assert.equal(s.hand.length, accept ? 3 : 1);
});
check('defense response with excess hand resumes discard before drawing', () => {
  let s = base(); s.grid[4] = unit('memento_shade', true);
  s.hand = Array.from({ length: 5 }, (_, i) => ({ instanceId: `h${i}`, cardId: 'spell_spark' }));
  s = drain(act(s, { type: 'end_turn' }));
  assert.equal(s.phase, 'discard'); assert.equal(s.turn, 1);
  s = act(s, { type: 'discard', handInstanceId: s.hand[0].instanceId });
  assert.equal(s.phase, 'discard');
  s = act(s, { type: 'discard', handInstanceId: s.hand[0].instanceId });
  assert.equal(s.turn, 2); assert.equal(s.hand.length, 6);
});
check('automatic once-per-battle offers deduplicate and resume end turn', () => {
  let s = base(); s.grid[0] = unit('memento_link'); s.grid[1] = unit('memento_link');
  s = drain(act(s, { type: 'end_turn' }));
  assert.equal(s.turn, 2);
  assert.equal(s.log.filter((line) => line.text === 'Activate [Chain Barrier]').length, 1);
  assert.deepEqual(s.usedEffects, ['eff_link_barrier']);
});
check('automatic pass resumes past completed cells, including CL3 refresh', () => {
  let s = base(); s.grid[0] = unit('memento_link'); s.grid[1] = unit('memento_link'); s.grid[2] = unit('memento_link');
  s = drain(act(s, { type: 'end_turn' }));
  assert.equal(s.turn, 2); assert.ok(s.enemyHp < 1000);
  assert.equal(s.log.filter((line) => line.text.includes('Turn 2')).length, 1);
});
check('fields occupy only the active slot until replaced or cleared', () => {
  let s = base(); s.mana = 3; s.hand = [{ instanceId: 'f1', cardId: 'field_embers' }, { instanceId: 'f2', cardId: 'field_mist' }];
  s = act(s, { type: 'open_hand', handInstanceId: 'f1' }); assert.deepEqual(s.graveyard, []);
  s = act(s, { type: 'open_hand', handInstanceId: 'f2' }); assert.deepEqual(s.graveyard, ['field_embers']);
  s = act(s, { type: 'clear_field' }); assert.deepEqual(s.graveyard, ['field_embers', 'field_mist']);
});
check('draught heals, draws once, then expires into graveyard once', () => {
  let s = spell('spell_draught'); s.playerLp = 5;
  s = act(s, { type: 'place', handInstanceId: 'spell', cell: 5 });
  assert.equal(s.playerLp, 13); assert.equal(s.hand.length, 1); assert.equal(s.deck.length, 2); assert.deepEqual(s.graveyard, []);
  s = drain(s); s = drain(act(s, { type: 'end_turn' }));
  assert.equal(s.turn, 2); assert.equal(s.grid[5], null); assert.deepEqual(s.graveyard, ['spell_draught']);
});
check('spell placement remains legal after unit limit; surge grants one extra placement', () => {
  let s = spell('spell_surge'); s.placesThisTurn = 2; s.playerLp = 5;
  assert.equal(gridPlacementError(s, 'spell', 5), null);
  s = act(s, { type: 'place', handInstanceId: 'spell', cell: 5 });
  assert.equal(s.playerLp, 15); assert.equal(s.bonusPlacesThisTurn, 1); assert.equal(s.playerBlock, 0);
  s = drain(s); s.hand = [{ instanceId: 'u', cardId: 'memento_iron' }];
  assert.equal(gridPlacementError(s, 'u', 8), null);
  s = drain(act(s, { type: 'place', handInstanceId: 'u', cell: 8 }));
  assert.equal(s.placesThisTurn, 3);
  s = drain(act(s, { type: 'end_turn' })); assert.equal(s.bonusPlacesThisTurn, 0);
});
check('overload refreshes all monsters without removing its temporary spell', () => {
  let s = spell('spell_overload'); s.grid[8] = { ...unit('memento_iron'), chainUses: 2, chainedThisTurn: true, spentArrows: ['N', 'E'] };
  s = act(s, { type: 'place', handInstanceId: 'spell', cell: 5 });
  assert.equal(s.enemyHp, 980); assert.equal(s.grid[8]?.chainUses, 0); assert.deepEqual(s.grid[8]?.spentArrows, []);
  assert.equal(s.grid[5]?.role, 'spell');
});
check('Ember strike bonus and lifesteal use actual damage', () => {
  let s = base(); s.playerLp = 5; s.grid[0] = unit('memento_ember'); s.grid[1] = unit('memento_iron');
  s = act(s, { type: 'open_cell', cell: 0 });
  assert.equal(s.enemyHp, 988); assert.equal(s.playerLp, 8);
  let blocked = base(); blocked.playerLp = 5; blocked.enemyBlock = 30; blocked.grid[0] = unit('memento_ember'); blocked.grid[1] = unit('memento_iron');
  blocked = act(blocked, { type: 'open_cell', cell: 0 }); assert.equal(blocked.playerLp, 5);
});
check('face-down Iron reflects on guard', () => {
  let s = base(); s.grid[4] = unit('memento_iron', true);
  s = act(s, { type: 'end_turn' }); assert.equal(s.enemyHp, 997); assert.equal(s.turn, 2);
});
check('lethal reflection prevents enemy drain from reviving it', () => {
  let s = base(); s.enemyHp = 3; s.grid[4] = unit('memento_iron', true);
  s.intent = { kind: 'drain', damage: 20, heal: 5 };
  const result = applyGridCommand(s, { type: 'end_turn' }, () => 0.5);
  assert.ok(result.ok && result.ended && result.won);
  assert.equal(result.session.enemyHp, 0);
});
check('items cannot bypass an effect decision', () => {
  let s = base(); s.playerLp = 5; s.grid[0] = unit('memento_link');
  s.pendingEffect = { effectId: 'eff_echo_call', timing: 'on_summon', sourceCell: 0, resume: 'main' };
  const before = statusWithBattle(s); const r = gridDuelAct(before, { type: 'use_item', itemId: 'item_potion' });
  assert.equal(r.ok, false); assert.equal(r.status, before);
});
for (const won of [true, false]) check(`${won ? 'win' : 'loss'} settlement stays single-use`, () => {
  const s = base(); if (won) { s.enemyHp = 1; s.grid[0] = unit('memento_ember'); s.grid[1] = unit('memento_iron'); } else s.playerLp = 1;
  const ended = gridDuelAct(statusWithBattle(s), { type: 'end_turn' }, () => 0.5);
  assert.ok(ended.ok && ended.ended); assert.equal(ended.won, won);
  const resolved = resolveEvent(ended.status, { rng: () => 0.5 });
  const repeat = resolveEvent(resolved, { rng: () => 0.5 }); assert.equal(repeat.money, resolved.money);
  if (won) assert.equal(skipCardDraft(resolved).phase.kind, 'idle');
  else assert.ok(resolved.phase.kind === 'resolving' && resolved.phase.gameOver);
});
check('level-two 16-card deck enters through both battle paths with mana growth', () => {
  const cards = Array(16).fill('memento_ember');
  const idle = createInMapStatus({ mapId: DEMO_MAP.id, blocks: cloneBlocks(DEMO_MAP), position: { x: 1, y: 1 }, health: 20, maxHealth: 20, level: 2, maxMana: 1, mementos: cards, battleDeck: cards });
  assert.equal(deckCapacityForLevel(2), 16);
  assert.equal(setBattleDeck(idle, cards).ok, true);
  const start = beginDuel({ ...idle, phase: { kind: 'resolving', event: 'normal_battle', battlePending: encounter } });
  assert.ok(start.ok);
  const battle = start.status.phase.kind === 'resolving' && start.status.phase.battle;
  assert.ok(battle); assert.equal(battle.maxMana, 4); assert.equal(battle.mana, 1);
  const auto = attachDuelOnEnter(idle, encounter).phaseBattle;
  assert.ok(auto); assert.equal(auto.maxMana, 4);
  assert.equal(setBattleDeck({ ...idle, level: 1 }, cards).ok, false);
});
check('paid spell does not open chains, charge energy or offer after-chain effects', () => {
  const before = spell('spell_ward');
  const after = act(before, { type: 'place', handInstanceId: 'spell', cell: 5 });
  assert.equal(after.mana, 0); assert.equal(after.phase, 'main');
  assert.equal(after.pendingChain, null); assert.equal(after.pendingEffect ?? null, null);
  assert.equal('spellEnergy' in after, false);
  assert.equal(after.log.slice(before.log.length).some(line => /Chain|CL|连锁/.test(line.text)), false);
  const empty = { ...before, mana: 0 };
  const denied = applyGridCommand(empty, { type: 'place', handInstanceId: 'spell', cell: 5 });
  assert.equal(denied.ok, false); assert.equal(denied.session, empty);
});
check('all hand follow commands are rejected, including stale free-field offers', () => {
  let s = base(); s.grid[0] = unit('memento_iron'); s.grid[1] = unit('memento_link');
  s.hand = [{ instanceId: 'f', cardId: 'field_embers' }, { instanceId: 's', cardId: 'spell_ward' }, { instanceId: 'u', cardId: 'memento_link' }];
  s.mana = 0; s = act(s, { type: 'open_cell', cell: 0 });
  assert.ok(s.pendingChain); assert.deepEqual(s.pendingChain.followHandInstanceIds, []);
  const stale = { ...s, pendingChain: { ...s.pendingChain, followHandInstanceIds: ['f', 's', 'u'] } };
  for (const handInstanceId of ['f', 's', 'u']) {
    const denied = applyGridCommand(stale, { type: 'follow_hand', handInstanceId });
    assert.equal(denied.ok, false); assert.equal(denied.session, stale);
  }
  s = drain(act(s, { type: 'pass_chain' }));
  assert.equal(applyGridCommand(s, { type: 'open_hand', handInstanceId: 'f' }).ok, false);
  s = act({ ...s, mana: 1 }, { type: 'open_hand', handInstanceId: 'f' });
  assert.equal(s.mana, 0); assert.equal(s.activeField?.cardId, 'field_embers');
  assert.equal(s.pendingChain, null);
});
check('encounter checkpoint excludes partial battle and reward state; terminal clears save', () => {
  const fighting = statusWithBattle(base());
  const idle = { ...fighting, phase: { kind: 'idle' as const } };
  assert.deepEqual(checkpointAction(idle, fighting), { kind: 'save', status: idle });
  assert.deepEqual(checkpointAction(fighting, fighting), { kind: 'hold' });
  const reward = { ...fighting, money: 99, phase: { kind: 'resolving' as const, event: 'normal_battle' as const, cardDraft: { source: 'battle' as const, choices: ['memento_ember'], pickLimit: 1 } } };
  assert.deepEqual(checkpointAction(fighting, reward), { kind: 'hold' });
  const finished = skipCardDraft(reward);
  assert.deepEqual(checkpointAction(reward, finished), { kind: 'save', status: finished });
  assert.deepEqual(checkpointAction(fighting, { ...fighting, health: 0 }), { kind: 'clear' });
});

console.log(`\n${passed} battle loop checks passed`);

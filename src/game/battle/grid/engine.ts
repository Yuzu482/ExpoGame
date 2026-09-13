import { getMemoryBeast, resourceSkillText } from '../../memento/defs';
import { monsterSkillError } from './monsterSkills';
import { validateBattleDeck } from '../../deck/build';
import { isKnownCard } from '../../cards/registry';
import { getFieldSpell } from '../../cards/fields';
import { fieldIntentReduce, fieldPlayerAtkBonus } from '../../cards/fieldAuras';
import { rollSettlement, type Rng } from '../../settlement/rollSettlement';
import type { SettlementResult } from '../../settlement/types';
import type { BattleEncounter } from '../session';
import {
  formatIntent,
  intentDealsDamage,
  patternByEnemyId,
  CHARGED_RELEASE_MOVE_ID,
} from '../duel/intent';
import { scalePursuitIntent } from '../duel/intent';
import { cloneIntent, rollEnemyMove } from '../duel/rollIntent';
import { drawCards, shuffleIds } from '../duel/deck';
import { EFFECT_LIBRARY } from '../../memento/effects/library';
import { collectTakeDamageOps, collectStrikeOps, collectDealDamageOps, effectsAt } from '../../memento/effects/resolve';
import { getSpell } from '../../cards/spells';
import type { EffectDef, EffectTiming } from '../../memento/effects/types';
import {
  availableArrows,
  linkingArrows,
  neighborCell,
  rotateArrows,
} from './arrows';
import { chainBonusMultiplier, getGridCardKit, type GridCardRole } from './cardKit';
import {
  DEFAULT_GRID_RULES,
  type ChainLink,
  type GridCommand,
  type GridCommandResult,
  type GridDamagePreview,
  type GridDamagePreviewLink,
  type GridDuelSession,
  type GridPhase,
  type GridRules,
  type GridUnit,
  type HandCard,
  type ArrowDir,
  type PendingChain,
  type PendingEffect,
} from './types';

let uidSeq = 0;
function nextUid(): string {
  uidSeq += 1;
  return `g${uidSeq}`;
}

function emptyGrid(): (GridUnit | null)[] {
  return [null, null, null, null, null, null, null, null, null];
}

function pushLog(
  session: GridDuelSession,
  text: string,
  phase: GridPhase | 'open' = session.phase,
): GridDuelSession {
  return {
    ...session,
    log: [...session.log, { turn: session.turn, phase, text }],
  };
}

let handInstanceSeq = 0;
function createHandCard(cardId: string): HandCard {
  handInstanceSeq += 1;
  return { instanceId: `hand-${handInstanceSeq}`, cardId };
}

function drawGridHandCards(
  deck: string[],
  hand: HandCard[],
  count: number,
): { deck: string[]; hand: HandCard[]; drawn: string[] } {
  const nextDeck = [...deck];
  const nextHand = [...hand];
  const drawn: string[] = [];
  for (let i = 0; i < count; i++) {
    const cardId = nextDeck.shift();
    if (!cardId) break;
    nextHand.push(createHandCard(cardId));
    drawn.push(cardId);
  }
  return { deck: nextDeck, hand: nextHand, drawn };
}

function findHandIndex(session: GridDuelSession, handInstanceId: string): number {
  return session.hand.findIndex((card) => card.instanceId === handInstanceId);
}

const DEFAULT_MAX_MANA = 3;
const START_MANA = 1;

function manaOf(session: GridDuelSession): number {
  // `mana` is optional for save/test compatibility with pre-mana sessions.
  return Math.max(0, session.mana ?? START_MANA);
}

function maxManaOf(session: GridDuelSession): number {
  return Math.max(1, session.maxMana ?? DEFAULT_MAX_MANA);
}

function manaCostOf(cardId: string): number {
  const kit = getGridCardKit(cardId);
  return kit?.role === 'unit' ? 0 : Math.max(0, kit?.manaCost ?? 1);
}

function spendMana(session: GridDuelSession, cardId: string): GridDuelSession | null {
  const cost = manaCostOf(cardId);
  if (manaOf(session) < cost) return null;
  return { ...session, mana: manaOf(session) - cost, maxMana: maxManaOf(session) };
}

function mergeRules(partial?: Partial<GridRules>): GridRules {
  const base = { ...DEFAULT_GRID_RULES };
  if (!partial) return base;
  if (partial.handLimit != null) base.handLimit = partial.handLimit;
  if (partial.drawCount != null) base.drawCount = partial.drawCount;
  if (partial.placeLimit != null) base.placeLimit = partial.placeLimit;
  if (partial.maxChain != null) base.maxChain = partial.maxChain;
  return base;
}

export function startGridDuel(
  encounter: BattleEncounter,
  ownedMementos: string[],
  battleDeck: string[],
  playerLp: number,
  rulesPartial?: Partial<GridRules>,
  rng: Rng = Math.random,
  playerLpMax: number = playerLp,
  progression: { deckCapacity?: number; bonusMaxMana?: number } = {},
): GridDuelSession | null {
  const rules = mergeRules(rulesPartial);
  const check = validateBattleDeck(ownedMementos, battleDeck, isKnownCard, progression.deckCapacity);
  if (!check.ok) return null;

  const deckBuilt = shuffleIds(battleDeck, rng);
  if (deckBuilt.length === 0) return null;

  const pattern = patternByEnemyId(encounter.enemyId);
  const firstMove = rollEnemyMove(pattern, rng, null);
  const pursuitCount = encounter.pursuitCount ?? 0;
  const opened = drawCards(deckBuilt, [], rules.handLimit);

  let session: GridDuelSession = {
    mode: 'grid_v1',
    kind: encounter.kind,
    rules,
    turn: 1,
    phase: 'main',
    placesThisTurn: 0,
    itemsUsedThisTurn: 0,
    enemyId: encounter.enemyId,
    enemyName: encounter.enemyName,
    enemyAtk: encounter.enemyAtk,
    enemyDef: encounter.enemyDef,
    enemyHp: encounter.enemyHp,
    enemyMaxHp: encounter.enemyHp,
    enemyBlock: 0,
    enemyAtkBonus: 0,
    pursuitCount,
    intent: scalePursuitIntent(cloneIntent(firstMove.intent), pursuitCount),
    intentMoveId: firstMove.id,
    lastMoveId: null,
    playerLp,
    playerLpMax: Math.max(playerLp, playerLpMax),
    playerBlock: 0,
    activeField: null,
    mana: START_MANA,
    maxMana: DEFAULT_MAX_MANA + Math.max(0, progression.bonusMaxMana ?? 0),
    deck: opened.deck,
    hand: opened.hand.map(createHandCard),
    graveyard: [],
    grid: emptyGrid(),
    pendingChain: null,
    pendingEffect: null,
    usedEffects: [],
    banished: [],
    log: [
      {
        turn: 1,
        phase: 'open',
        text: `Battle · ${encounter.enemyName} · Connect arrows to chain`,
      },
    ],
  };
  session = pushLog(
    session,
    `Opening hand: ${opened.hand.length} · Intent [${formatIntent(session.intent)}]`,
    'open',
  );
  return session;
}

export function settlementFromGridDuel(
  session: GridDuelSession,
  won: boolean,
  rng: Rng = Math.random,
): SettlementResult {
  const source =
    session.kind === 'boss'
      ? 'boss'
      : session.kind === 'elite_battle'
        ? 'elite'
        : 'battle';
  const summary = {
    fighterId: null as string | null,
    fighterName: "Your monsters",
    fighterAtk: 0,
    enemyId: session.enemyId,
    enemyName: session.enemyName,
    enemyAtk: session.enemyAtk,
    rounds: session.turn,
  };
  if (won) {
    return {
      ...rollSettlement(source, rng),
      outcome: 'win',
      battleSummary: summary,
    };
  }
  return {
    source,
    money: 0,
    experience: 0,
    items: [],
    mementos: [],
    outcome: 'lose',
    battleSummary: summary,
  };
}

function finishWin(session: GridDuelSession): GridCommandResult {
  return {
    ok: true,
    ended: true,
    won: true,
    session: pushLog(session, "Victory"),
  };
}

function finishLose(session: GridDuelSession): GridCommandResult {
  return {
    ok: true,
    ended: true,
    won: false,
    session: pushLog(session, "Defeat"),
  };
}

function effectContext(session: GridDuelSession) {
  return {
    fighterHp: session.playerLp,
    fighterMaxHp: session.playerLpMax,
    playerAction: null as null,
    usedOnce: new Set(session.usedEffects ?? []),
  };
}

function effectOffers(
  session: GridDuelSession,
  timing: EffectTiming,
  resume: PendingEffect['resume'],
  sourceCell: number | null = null,
  onlyCells?: number[],
): GridDuelSession {
  const candidates: Array<{ id: string; cell: number | null }> = [];
  const cells = onlyCells ?? Array.from({ length: 9 }, (_, i) => i);
  for (const cell of cells) {
    const unit = session.grid[cell];
    if (!unit || unit.role === 'spell' || unit.faceDown) continue;
    for (const effect of effectsAt(unit.effectIds, timing, effectContext(session))) {
      if (!effect.optional || (effect.when?.oncePerBattle && (session.usedEffects ?? []).includes(effect.id))) continue;
      candidates.push({ id: effect.id, cell: sourceCell ?? cell });
    }
  }
  // Effects are a shared library: deterministic id/cell ordering avoids card/grid drift.
  const ordered = candidates.sort(
    (a, b) => a.id.localeCompare(b.id) || (a.cell ?? -1) - (b.cell ?? -1),
  );
  const first = ordered[0];
  if (!first) return session;
  const rest = ordered.slice(1);
  return {
    ...session,
    pendingEffect: {
      effectId: first.id,
      timing,
      sourceCell: first.cell,
      resume,
      offerIds: rest.map((candidate) => candidate.id),
      offerSources: rest.map((candidate) => candidate.cell),
    },
  };
}

function drawEffectCards(session: GridDuelSession, count: number): GridDuelSession {
  const drawn = drawGridHandCards(session.deck, session.hand, Math.max(0, count));
  return { ...session, deck: drawn.deck, hand: drawn.hand };
}

function resolveEffectOffer(
  session: GridDuelSession,
  effectId: string,
  accept: boolean,
  rng: Rng,
): GridCommandResult {
  const pending = session.pendingEffect;
  if (!pending || pending.effectId !== effectId) {
    return { ok: false, session, reason: 'bad_effect' };
  }
  const def = EFFECT_LIBRARY[effectId];
  if (!def) return { ok: false, session, reason: 'unknown_effect' };
  let s: GridDuelSession = { ...session, pendingEffect: null };
  const source = pending.sourceCell == null ? null : s.grid[pending.sourceCell];
  if (accept && !(def.when?.oncePerBattle && (s.usedEffects ?? []).includes(effectId))) {
    if (pending.timing === 'on_flip_defend' && pending.sourceCell != null && source) {
      const grid = [...s.grid];
      grid[pending.sourceCell] = { ...source, faceDown: false };
      s = {
        ...s,
        grid,
        // The defensive value is granted exactly once when the response is accepted.
        playerBlock: s.playerBlock + Math.max(1, source.def),
      };
    }
    for (const op of def.ops) {
      if (op.op === 'gain_block') s = { ...s, playerBlock: s.playerBlock + op.value };
      if (op.op === 'draw') s = drawEffectCards(s, op.value);
      if (op.op === 'banish_self' && pending.sourceCell != null) {
        const unit = s.grid[pending.sourceCell];
        if (unit) {
          const grid = [...s.grid]; grid[pending.sourceCell] = null;
          s = { ...s, grid, banished: [...(s.banished ?? []), unit.cardId] };
        }
      }
      if (op.op === 'heal_self') s = { ...s, playerLp: Math.min(s.playerLpMax, s.playerLp + op.value) };
    }
    if (def.when?.oncePerBattle) {
      s = { ...s, usedEffects: [...new Set([...(s.usedEffects ?? []), effectId])] };
    }
    s = pushLog(s, `Activate [${def.name}]`);
  } else {
    s = pushLog(s, `Skip [${def.name}]`);
  }
  const remaining = (pending.offerIds ?? []).map((id, i) => ({
    id, cell: pending.offerSources?.[i] ?? pending.sourceCell,
  })).filter(({id, cell}) => EFFECT_LIBRARY[id] &&
    !(EFFECT_LIBRARY[id].when?.oncePerBattle && (s.usedEffects ?? []).includes(id)) &&
    (cell == null || s.grid[cell] != null));
  const [next, ...rest] = remaining;
  if (next) {
    s = {
      ...s,
      pendingEffect: {
        ...pending,
        effectId: next.id,
        sourceCell: next.cell,
        offerIds: rest.map((offer) => offer.id),
        offerSources: rest.map((offer) => offer.cell),
      },
    };
    return { ok: true, ended: false, session: s };
  }
  if (pending.resume === 'enemy_intent') {
    s = resolveEnemyIntent(s, rng, true);
    return finishEnemyTurn(s);
  }
  if (pending.resume === 'end_turn') return endTurn(s, rng, pending.nextAutoCell ?? 9);
  return { ok: true, ended: false, session: s };
}

function damageEnemy(
  session: GridDuelSession,
  raw: number,
  ignoreDef = 0,
): { session: GridDuelSession; dealt: number; absorbed: number } {
  let block = session.enemyBlock;
  // Enemy DEF now softens every incoming payload without making low-damage
  // spells completely pointless.
  let remaining = Math.max(0, raw - Math.max(0, Math.floor(Math.max(0, session.enemyDef) / 4) - ignoreDef));
  let absorbed = 0;
  if (block > 0 && remaining > 0) {
    absorbed = Math.min(block, remaining);
    block -= absorbed;
    remaining -= absorbed;
  }
  const enemyHp = Math.max(0, session.enemyHp - remaining);
  return {
    session: { ...session, enemyBlock: block, enemyHp },
    dealt: remaining,
    absorbed,
  };
}

function applyCardPayload(
  session: GridDuelSession,
  link: ChainLink,
): GridDuelSession {
  let s = session;
  const isUnit = getGridCardKit(link.cardId)?.role === 'unit';
  const actionLabel = isUnit ? `CL${link.depth}` : "Cast";
  if (isUnit && link.cell != null) {
    const unit = s.grid[link.cell];
    // Ember/Repeater resonance converts a completed unit link into +1 mana.
    if (unit?.effectIds.includes('eff_resonance')) {
      s = {
        ...s,
        mana: Math.min(maxManaOf(s), manaOf(s) + 1),
      };
      s = pushLog(s, `Resonance: Mana +1 (${manaOf(s)}/${maxManaOf(s)})`);
    }
  }
  if (link.damage > 0) {
    const ids = isUnit ? getGridCardKit(link.cardId)!.effectIds : [];
    const strike = collectStrikeOps(ids, { ...effectContext(s), playerAction: 'strike' });
    const hit = damageEnemy(s, link.damage + strike.addDamage, strike.ignoreDef);
    s = hit.session;
    const dealt = collectDealDamageOps(ids, hit.dealt, { ...effectContext(s), playerAction: 'strike' });
    s = { ...s, playerLp: Math.min(s.playerLpMax, s.playerLp + dealt.heal),
      usedEffects: [...new Set([...(s.usedEffects ?? []), ...strike.usedOnce, ...dealt.usedOnce])],
    };
    s = pushLog(
      s,
      `${actionLabel}[${link.label}] Damage ${hit.dealt}${
        hit.absorbed > 0 ? ` (blocked ${hit.absorbed})` : ''
      }${isUnit && link.linked ? " · Linked" : ''} → Enemy HP ${s.enemyHp}`,
    );
  } else if (isUnit && !link.linked) {
    s = pushLog(
      s,
      `${actionLabel}[${link.label}] No linked arrow; no attack damage${
        link.blockGain > 0 ? ` (Block +${link.blockGain})` : ''
      }`,
    );
  }
  if (link.blockGain > 0) {
    s = {
      ...s,
      playerBlock: s.playerBlock + link.blockGain,
    };
    s = pushLog(
      s,
      `${actionLabel}[${link.label}] Block +${link.blockGain}${
        isUnit && link.linked ? " · Linked" : ''
      } (total ${s.playerBlock})`,
    );
  }
  if (link.heal > 0) {
    const playerLp = Math.min(s.playerLpMax, s.playerLp + link.heal);
    const gained = playerLp - s.playerLp;
    s = { ...s, playerLp };
    s = pushLog(
      s,
      `${actionLabel}[${link.label}] Heal ${gained}${
        isUnit && link.linked ? " · Linked" : ''
      } (LP ${playerLp})`,
    );
  }
  // Scalar payloads above come from the same SpellDef.ops; execute its non-scalar ops once.
  for (const op of getSpell(link.cardId)?.ops ?? []) {
    if (op.op === 'draw') s = drawEffectCards(s, op.count);
    if (op.op === 'gain_places') s = { ...s, bonusPlacesThisTurn: (s.bonusPlacesThisTurn ?? 0) + op.count };
    if (op.op === 'refresh_units') s = refreshMonsters(s);
  }
  if (link.damage <= 0 && link.blockGain <= 0 && link.heal <= 0 && (!isUnit || link.linked)) {
    s = pushLog(s, `${actionLabel}[${link.label}] activated`);
  }
  return s;
}

function scaleKit(
  depth: number,
  linked: boolean,
  damage: number,
  block: number,
  heal: number,
  role: GridCardRole = 'unit',
  playerAtkBonus = 0,
): { damage: number; block: number; heal: number } {
  // Requirement: Monsters ONLY deal attack damage when arrow-linked (linked === true)
  const effectiveDamage =
    role === 'unit' && !linked ? 0 : damage + (role === 'unit' ? playerAtkBonus : 0);
  const m = chainBonusMultiplier(depth, linked);
  return {
    damage: Math.floor(effectiveDamage * m),
    block: Math.floor(block * m),
    heal: Math.floor(heal * m),
  };
}

function isMonsterUnit(unit: GridUnit | null): boolean {
  return !!unit && (unit.role ?? 'unit') === 'unit' && getGridCardKit(unit.cardId)?.role === 'unit';
}

/**
 * A monster comes online as soon as another monster's live arrow points at it.
 * This is deliberately directional: its own outgoing arrows do not activate it,
 * and temporary spell receivers can never act as an activation source.
 */
export function isMonsterActivated(session: GridDuelSession, cell: number): boolean {
  const unit = session.grid[cell];
  if (!unit || !isMonsterUnit(unit) || unit.faceDown) return false;
  for (let otherCell = 0; otherCell < 9; otherCell++) {
    if (otherCell === cell) continue;
    const other = session.grid[otherCell];
    if (!other || !isMonsterUnit(other) || other.faceDown) continue;
    if (linkingArrows(otherCell, other!, cell).length > 0) return true;
  }
  return false;
}

function eligibleIncomingArrows(session: GridDuelSession, spellCell: number): Array<{ cell: number; dirs: ArrowDir[] }> {
  const result: Array<{ cell: number; dirs: ArrowDir[] }> = [];
  for (let cell = 0; cell < 9; cell++) {
    const unit = session.grid[cell];
    if (!isMonsterUnit(unit) || !isMonsterActivated(session, cell)) continue;
    const dirs = linkingArrows(cell, unit!, spellCell);
    if (dirs.length > 0) result.push({ cell, dirs });
  }
  return result;
}

function spellMultiplier(incomingArrows: number): number {
  // Spell strength is driven by every eligible incoming arrow, independently
  // of chain depth or the generic monster chain cap.
  return 1 + Math.max(0, incomingArrows - 1) * 0.2;
}

function unitChainLimit(unit: GridUnit): number {
  return Math.max(0, unit.chainLimit ?? unit.arrows.length);
}

function unitChainUses(unit: GridUnit): number {
  return Math.max(0, unit.chainUses ?? (unit.chainedThisTurn ? 1 : 0));
}

function canUnitChain(unit: GridUnit): boolean {
  return unitChainUses(unit) < unitChainLimit(unit);
}

function markUnitChainUse(
  session: GridDuelSession,
  cell: number,
  consumedArrows: ArrowDir[] = [],
): GridDuelSession {
  const unit = session.grid[cell];
  if (!unit) return session;
  const grid = [...session.grid];
  const spent = new Set(unit.spentArrows ?? []);
  for (const dir of consumedArrows) spent.add(dir);
  grid[cell] = {
    ...unit,
    chainUses: unitChainUses(unit) + 1,
    spentArrows: [...spent],
    chainedThisTurn: true,
  };
  return { ...session, grid };
}

function consumeUnitArrows(
  session: GridDuelSession,
  cell: number,
  consumedArrows: ArrowDir[],
): GridDuelSession {
  const unit = session.grid[cell];
  if (!unit || consumedArrows.length === 0) return session;
  const spent = new Set(unit.spentArrows ?? []);
  for (const dir of consumedArrows) spent.add(dir);
  const grid = [...session.grid];
  grid[cell] = { ...unit, spentArrows: [...spent] };
  return { ...session, grid };
}

function consumeLinkArrows(
  session: GridDuelSession,
  fromCell: number,
  toCell: number,
  chainCell: number,
): GridDuelSession {
  const from = session.grid[fromCell];
  const to = session.grid[toCell];
  let next = session;
  const fromDirs = from ? linkingArrows(fromCell, from, toCell) : [];
  const toDirs = to ? linkingArrows(toCell, to, fromCell) : [];
  if (from) {
    if (fromDirs.length > 0) {
      next = consumeUnitArrows(next, fromCell, fromDirs);
    }
  }
  if (to && (chainCell !== fromCell || fromDirs.length === 0)) {
    next = consumeUnitArrows(next, toCell, toDirs);
  }
  return markUnitChainUse(next, chainCell);
}

function collectFollows(
  session: GridDuelSession,
  tipCell: number | null,
): Pick<PendingChain, 'followHandInstanceIds' | 'followCells'> {
  const followHandInstanceIds: string[] = [];
  // Only deployed monsters participate. Hand cards never bypass deployment or mana.

  const followCells: number[] = [];
  if (tipCell != null) {
    const tip = session.grid[tipCell];
    if (tip) {
      for (const dir of availableArrows(tip)) {
        const n = neighborCell(tipCell, dir);
        if (n < 0) continue;
        const u = session.grid[n];
        if (!!u && isMonsterUnit(u) && !u.faceDown && canUnitChain(u!)) followCells.push(n);
      }
    }
  }
  // Also: any unit that points AT tip can follow (mutual-ish)
  if (tipCell != null) {
    for (let c = 0; c < 9; c++) {
      if (c === tipCell || followCells.includes(c)) continue;
      const u = session.grid[c];
      if (!u || !isMonsterUnit(u) || u.faceDown || !canUnitChain(u!)) continue;
      if (linkingArrows(c, u!, tipCell).length > 0) followCells.push(c);
    }
  }

  return { followHandInstanceIds, followCells };
}

/** Read-only theoretical damage preview for the currently placed grid. */
export function previewMaxGridDamage(
  session: GridDuelSession,
): GridDamagePreview {
  if (session.phase !== 'main' || session.pendingChain) {
    return { maxDamage: 0, links: [] };
  }

  let best: GridDamagePreview = { maxDamage: 0, links: [] };
  const maxDepth = Math.max(0, session.rules.maxChain);
  const isBetter = (damage: number, links: GridDamagePreviewLink[]) =>
    damage > best.maxDamage ||
    (damage === best.maxDamage && links.length > best.links.length);

  const visit = (
    current: GridDuelSession,
    tipCell: number | null,
    links: GridDamagePreviewLink[],
    damage: number,
  ) => {
    if (isBetter(damage, links)) best = { maxDamage: damage, links: [...links] };
    if (links.length >= maxDepth) return;

    const candidates = tipCell == null
      ? current.grid.flatMap((unit, cell) => (isMonsterUnit(unit) ? [cell] : []))
      : collectFollows(current, tipCell).followCells;

    for (const cell of candidates) {
      const unit = current.grid[cell];
      if (!isMonsterUnit(unit) || unit!.faceDown || !canUnitChain(unit!)) continue;
      const kit = getGridCardKit(unit!.cardId);
      if (!kit || (tipCell == null && !kit.canOpen)) continue;

      let linked = false;
      let linkedCell: number | null = null;
      if (tipCell != null) {
        linked = linkingArrows(tipCell, current.grid[tipCell]!, cell).length > 0 ||
          linkingArrows(cell, unit!, tipCell).length > 0;
        linkedCell = tipCell;
      } else {
        for (let otherCell = 0; otherCell < 9; otherCell++) {
          if (otherCell === cell) continue;
          const other = current.grid[otherCell];
          if (!other) continue;
          if (linkingArrows(cell, unit!, otherCell).length > 0 ||
              (canUnitChain(other) && linkingArrows(otherCell, other, cell).length > 0)) {
            linked = true;
            linkedCell = otherCell;
            break;
          }
        }
      }

      const depth = links.length + 1;
      const scaled = scaleKit(
        depth,
        linked,
        kit.chainDamage,
        kit.chainBlock,
        kit.chainHeal,
        kit.role,
        fieldPlayerAtkBonus(current.activeField),
      );
      const link: GridDamagePreviewLink = {
        depth,
        cell,
        label: unit!.name,
        damage: scaled.damage > 0 ? scaled.damage + collectStrikeOps(unit!.effectIds, { ...effectContext(current), playerAction: 'strike' }).addDamage : 0,
        multiplier: chainBonusMultiplier(depth, linked),
        linked,
      };
      const next = linkedCell == null
        ? markUnitChainUse(current, cell)
        : consumeLinkArrows(current, cell, linkedCell, cell);
      visit(next, cell, [...links, link], damage + link.damage);
    }
  };

  visit(session, null, [], 0);
  return best;
}

/** Refresh only spent monsters, at most once per monster in a turn. */
function refreshMonsters(session: GridDuelSession, cells?: Set<number>): GridDuelSession {
  let count = 0;
  const grid = session.grid.map((unit, cell) => {
    if (!unit || !isMonsterUnit(unit) || (cells && !cells.has(cell)) ||
        unit.refreshedTurn === session.turn ||
        (!(unit.spentArrows?.length) && unitChainUses(unit) === 0)) return unit;
    count++;
    return { ...unit, chainedThisTurn: false, chainUses: 0, spentArrows: [], refreshedTurn: session.turn };
  });
  return pushLog({ ...session, grid }, count > 0
    ? `Refreshed: ${count} monsters. Their refresh is spent for this turn.`
    : "No refresh: no spent monster has a refresh left.");
}

function onChainFinished(
  session: GridDuelSession,
  links: ChainLink[],
): GridDuelSession {
  const depth = links.length;
  if (depth <= 0) return session;

  // Chain completion can refresh monsters, but never creates a second spell currency.
  let s = session;

  const refreshThreshold = session.rules.chainRefreshThreshold ?? 3;
  if (depth >= refreshThreshold) {
    const cells = new Set(links.flatMap(link => link.cell == null ? [] : [link.cell]));
    const distinctMonsters = new Set([...cells].flatMap(cell => {
      const unit = s.grid[cell];
      return unit && isMonsterUnit(unit) && !unit.faceDown ? [unit.uid] : [];
    }));
    if (distinctMonsters.size >= refreshThreshold && links.every(link => link.linked)) {
      s = refreshMonsters(s, cells);
    } else {
      s = pushLog(s, `CL${depth} not refreshed: requires ${refreshThreshold} different face-up monsters linked together.`);
    }
  }

  return effectOffers(s, 'after_chain', 'main');
}

function openPending(
  session: GridDuelSession,
  links: ChainLink[],
  tipCell: number | null,
): GridDuelSession {
  const depth = links.length;
  if (depth >= session.rules.maxChain) {
    const finished = {
      ...session,
      phase: 'main' as const,
      pendingChain: null,
    };
    return onChainFinished(finished, links);
  }
  const { followHandInstanceIds, followCells } = collectFollows(session, tipCell);
  if (followHandInstanceIds.length === 0 && followCells.length === 0) {
    const finished = {
      ...session,
      phase: 'main' as const,
      pendingChain: null,
    };
    return onChainFinished(finished, links);
  }
  return {
    ...session,
    phase: 'chain',
    pendingChain: {
      links,
      tipCell,
      followHandInstanceIds,
      followCells,
    },
  };
}

function resolveEnemyIntent(
  session: GridDuelSession,
  rng: Rng,
  skipOffers = false,
): GridDuelSession {
  let s: GridDuelSession = { ...session, enemyBlock: 0 };
  const intent = s.intent;
  const bonus = s.enemyAtkBonus;
  const intentReduce = fieldIntentReduce(s.activeField);

  if (!skipOffers && intentDealsDamage(intent)) {
    const candidates: Array<{ id: string; cell: number }> = [];
    for (let cell = 0; cell < s.grid.length; cell++) {
      const unit = s.grid[cell];
      if (!unit?.faceDown) continue;
      for (const effect of effectsAt(unit.effectIds, 'on_flip_defend', effectContext(s))) {
        if (effect.optional && !(effect.when?.oncePerBattle && (s.usedEffects ?? []).includes(effect.id))) {
          candidates.push({ id: effect.id, cell });
        }
      }
    }
    const ordered = candidates.sort((a, b) => a.id.localeCompare(b.id) || a.cell - b.cell);
    const first = ordered[0];
    if (first) {
      const rest = ordered.slice(1);
      return {
        ...s,
        pendingEffect: {
          effectId: first.id,
          timing: 'on_flip_defend',
          sourceCell: first.cell,
          resume: 'enemy_intent',
          offerIds: rest.map((candidate) => candidate.id),
          offerSources: rest.map((candidate) => candidate.cell),
        },
      };
    }
  }
  s = pushLog(s, `${s.enemyName} uses [${formatIntent(intent, bonus)}]`);
  // Every face-down unit contributes a deterministic base guard for this intent.
  const faceDownBlock = s.grid.reduce((n, u) => n + (u?.faceDown ? Math.max(1, u.def) : 0), 0);
  if (faceDownBlock > 0) s = { ...s, playerBlock: s.playerBlock + faceDownBlock };

  const hitPlayer = (raw: number, label: string): void => {
    // Grid units: sum DEF/4 soft mitigate if any unit present
    let mitigate = 0;
    for (const u of s.grid) {
      if (!u) continue;
      // Face-down units are defensive objects; face-up DEF is a fixed reducer.
      if (!u.faceDown) mitigate += Math.floor(Math.max(0, u.def) / 4);
    }
    const veilReduce = s.grid.reduce((total, u) => {
      if (!u || u.faceDown) return total;
      return total + collectTakeDamageOps(u.effectIds, effectContext(s)).reduceIncoming;
    }, 0);
    const after = Math.max(0, raw - veilReduce - intentReduce - mitigate);
    const mitNote =
      mitigate > 0 && after < raw ? ` (board reduction ${raw - after})` : '';
    const fieldNote = intentReduce > 0 ? ` (field reduction ${intentReduce})` : '';

    let block = s.playerBlock;
    let remaining = after;
    let absorbed = 0;
    if (block > 0 && remaining > 0) {
      absorbed = Math.min(block, remaining);
      block -= absorbed;
      remaining -= absorbed;
    }
    const playerLp = Math.max(0, s.playerLp - remaining);
    s = { ...s, playerBlock: block, playerLp };
    s = pushLog(
      s,
      absorbed > 0
         ? `→ ${label} blocked ${absorbed}, LP -${remaining}${fieldNote}${mitNote} (${playerLp})`
         : `→ ${label} Player LP -${remaining}${fieldNote}${mitNote} (${playerLp})`,
    );
    // A face-down unit is the grid's explicit guard action.
    const reflected = s.grid.reduce((total, unit) => total + (unit?.faceDown
      ? collectTakeDamageOps(unit.effectIds, { ...effectContext(s), playerAction: 'guard' }).reflect : 0), 0);
    if (reflected > 0) {
      const hit = damageEnemy(s, reflected);
      s = pushLog(hit.session, `Counter damage ${hit.dealt} → Enemy HP ${hit.session.enemyHp}`);
    }
  };

  // Shade's Veil is dispatched through EFFECT_LIBRARY and also retains its
  // historical one-mana tax; the actual reduction is applied in hitPlayer.
  if (s.grid.some((u) => u?.effectIds.includes('eff_veil'))) {
    s = { ...s, mana: Math.max(0, manaOf(s) - 1) };
    s = pushLog(s, `Shadow barrier: Mana -1 (${manaOf(s)}/${maxManaOf(s)})`);
  }

  switch (intent.kind) {
    case 'attack':
      hitPlayer(intent.damage + bonus, "Attack");
      break;
    case 'multi_attack':
      for (let i = 0; i < intent.hits; i++) {
        if (s.playerLp <= 0 || s.enemyHp <= 0) break;
        hitPlayer(intent.damage + bonus, `Hit ${i + 1}`);
      }
      break;
    case 'defend':
      s = {
        ...s,
        enemyBlock: intent.block,
      };
      s = pushLog(s, `→ Enemy block +${intent.block}`);
      break;
    case 'attack_defend':
      hitPlayer(intent.damage + bonus, "Attack & block");
      s = {
        ...s,
        enemyBlock: intent.block,
      };
      s = pushLog(s, `→ Enemy block +${intent.block}`);
      break;
    case 'buff': {
      const enemyAtkBonus = s.enemyAtkBonus + intent.atk;
      s = { ...s, enemyAtkBonus };
      s = pushLog(
        s,
        `→ ATK +${intent.atk} (total +${enemyAtkBonus})`,
      );
      break;
    }
    case 'charge': {
      const releaseDamage = intent.damage;
      s = pushLog(
        s,
        `→ Charged. Next hit: ${releaseDamage + s.enemyAtkBonus}`,
      );
      s = {
        ...s,
        lastMoveId: s.intentMoveId,
        intent: { kind: 'attack', damage: releaseDamage },
        intentMoveId: CHARGED_RELEASE_MOVE_ID,
      };
      s = pushLog(
        s,
        `Next intent: ${formatIntent(s.intent, s.enemyAtkBonus)}`,
      );
      return s;
    }
    case 'drain': {
      hitPlayer(intent.damage + bonus, "Drain");
      if (s.enemyHp <= 0) break;
      const heal = Math.max(0, intent.heal);
      const enemyHp = Math.min(s.enemyMaxHp, s.enemyHp + heal);
      s = { ...s, enemyHp };
      s = pushLog(s, `→ Enemy heals ${heal} (HP ${enemyHp})`);
      break;
    }
    default:
      break;
  }

  const pattern = patternByEnemyId(s.enemyId);
  const next = rollEnemyMove(pattern, rng, s.intentMoveId);
  s = {
    ...s,
    lastMoveId: s.intentMoveId,
    intent: scalePursuitIntent(cloneIntent(next.intent), s.pursuitCount),
    intentMoveId: next.id,
  };
  s = pushLog(s, `Next intent: ${formatIntent(s.intent, s.enemyAtkBonus)}`);
  return s;
}

function beginNextTurn(session: GridDuelSession): GridDuelSession {
  const expiredSpells = session.grid.filter((u) => u?.role === 'spell').map((u) => u!.cardId);
  const grid = session.grid.map((u) =>
    u?.role === 'spell'
      ? null
      : u
      ? {
          ...u,
          chainedThisTurn: false,
          chainUses: 0,
          spentArrows: [],
        }
      : null,
  );
  let s: GridDuelSession = {
    ...session,
    turn: session.turn + 1,
    phase: 'main',
    placesThisTurn: 0,
    bonusPlacesThisTurn: 0,
    itemsUsedThisTurn: 0,
    playerBlock: 0,
    grid,
    graveyard: [...session.graveyard, ...expiredSpells],
    pendingChain: null,
    mana: Math.min(maxManaOf(session), manaOf(session) + 1),
    maxMana: maxManaOf(session),
  };
  if (session.playerBlock > 0) {
    s = pushLog(s, "Your block expired.");
  }
  s = pushLog(s, `— Turn ${s.turn} —`);
  const drawn = drawGridHandCards(s.deck, s.hand, s.rules.drawCount);
  s = {
    ...s,
    deck: drawn.deck,
    hand: drawn.hand,
  };
  s = pushLog(
    s,
    drawn.drawn.length > 0
      ? `Draw ${drawn.drawn.length} cards`
      : "Deck empty. No cards drawn.",
  );
  return s;
}

function expireTemporarySpells(session: GridDuelSession): GridDuelSession {
  const expired = session.grid.filter((u) => u?.role === 'spell').map((u) => u!.cardId);
  if (expired.length === 0) return session;
  return {
    ...session,
    grid: session.grid.map((u) => (u?.role === 'spell' ? null : u)),
    graveyard: [...session.graveyard, ...expired],
  };
}

function hasArrowConnection(session: GridDuelSession, cell: number): boolean {
  const unit = session.grid[cell];
  if (!unit || unit.faceDown) return false;
  for (let otherCell = 0; otherCell < 9; otherCell++) {
    if (otherCell === cell) continue;
    const other = session.grid[otherCell];
    if (!other) continue;
    if (
      linkingArrows(cell, unit, otherCell).length > 0 ||
      linkingArrows(otherCell, other, cell).length > 0
    ) {
      return true;
    }
  }
  return false;
}

/** Resolve one automatic arrow pass when the player ends the main phase. */
function resolveAutomaticConnections(
  session: GridDuelSession,
  startCell = 0,
): GridCommandResult {
  const candidates = session.grid.flatMap((unit, cell) => {
    const kit = unit ? getGridCardKit(unit.cardId) : null;
    return cell >= startCell && isMonsterUnit(unit) && kit?.canOpen && hasArrowConnection(session, cell) ? [cell] : [];
  });
  let s = session;
  let resolved = false;

  for (const cell of candidates) {
    if (s.phase !== 'main' || s.pendingChain) break;
    const unit = s.grid[cell];
    const kit = unit ? getGridCardKit(unit.cardId) : null;
    if (!isMonsterUnit(unit) || !kit?.canOpen || !canUnitChain(unit!) || !hasArrowConnection(s, cell)) {
      continue;
    }

    const opened = openFromCell(s, cell);
    if (!opened.ok) continue;
    if (opened.ended) return opened;
    s = opened.session;
    resolved = true;

    while (s.pendingChain) {
      const nextCell = s.pendingChain.followCells[0];
      if (nextCell == null) {
        const passed = passChain(s);
        if (!passed.ok) return passed;
        if (passed.ended) return passed;
        s = passed.session;
        break;
      }
      const followed = followCell(s, nextCell);
      if (!followed.ok) return followed;
      if (followed.ended) return followed;
      s = followed.session;
    }
    if (s.pendingEffect) {
      return { ok: true, ended: false, session: {
        ...s, pendingEffect: { ...s.pendingEffect, resume: 'end_turn', nextAutoCell: cell + 1 },
      } };
    }
  }

  if (resolved) {
    s = pushLog(s, "Turn ended. Resolving arrow links.");
  }
  return { ok: true, ended: false, session: s };
}

function endTurn(
  session: GridDuelSession,
  rng: Rng,
  startCell = 0,
): GridCommandResult {
  if (session.pendingChain) {
    return { ok: false, session, reason: 'pending_chain' };
  }
  const automatic = resolveAutomaticConnections(session, startCell);
  if (!automatic.ok || automatic.ended) return automatic;
  if (automatic.session.pendingEffect) {
    return { ok: true, ended: false, session: automatic.session };
  }

  const s = resolveEnemyIntent(expireTemporarySpells(automatic.session), rng);
  if (s.pendingEffect) return { ok: true, ended: false, session: s };
  return finishEnemyTurn(s);
}

/** Shared tail for uninterrupted enemy actions and actions resumed from an offer. */
function finishEnemyTurn(session: GridDuelSession): GridCommandResult {
  let s = session;
  if (s.enemyHp <= 0) return finishWin(s);
  if (s.playerLp <= 0) return finishLose(s);

  if (s.hand.length > s.rules.handLimit) {
    s = {
      ...s,
      phase: 'discard',
    };
    s = pushLog(
      s,
      `Hand ${s.hand.length} exceeds limit ${s.rules.handLimit}. Discard cards.`,
    );
    return { ok: true, ended: false, session: s };
  }

  s = beginNextTurn(s);
  return { ok: true, ended: false, session: s };
}

/** Shared legality for command handling, tapping, and dragging. */
export function gridPlacementError(session: GridDuelSession, handInstanceId: string, cell: number): string | null {
  if (session.phase !== 'main' || session.pendingChain || session.pendingEffect) return 'wrong_phase';
  if (!Number.isInteger(cell) || cell < 0 || cell > 8 || session.grid[cell]) return 'bad_cell';
  const card = session.hand.find((entry) => entry.instanceId === handInstanceId);
  if (!card) return 'bad_hand_index';
  const kit = getGridCardKit(card.cardId);
  if (kit?.role === 'unit') return session.placesThisTurn >= session.rules.placeLimit + (session.bonusPlacesThisTurn ?? 0) ? 'no_place_left' : null;
  if (kit?.role !== 'spell') return 'not_unit';
  if (!eligibleIncomingArrows(session, cell).length) return 'spell_requires_activated_incoming';
  return manaOf(session) < manaCostOf(card.cardId) ? 'not_enough_mana' : null;
}

function place(
  session: GridDuelSession,
  handInstanceId: string,
  cell: number,
  faceDown = false,
): GridCommandResult {
  const error = gridPlacementError(session, handInstanceId, cell);
  if (error) return { ok: false, session, reason: error };
  if (session.phase !== 'main' || session.pendingChain) {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  if (cell < 0 || cell > 8 || session.grid[cell]) {
    return { ok: false, session, reason: 'bad_cell' };
  }
  const handIndex = findHandIndex(session, handInstanceId);
  if (handIndex < 0) {
    return { ok: false, session, reason: 'bad_hand_index' };
  }
  const cardId = session.hand[handIndex]!.cardId;
  const kit = getGridCardKit(cardId);
  if (!kit || kit.role !== 'unit') {
    if (!kit || kit.role !== 'spell') return { ok: false, session, reason: 'not_unit' };
    const incoming = eligibleIncomingArrows(session, cell);
    if (incoming.length === 0) return { ok: false, session, reason: 'spell_requires_activated_incoming' };
    const paid = spendMana(session, cardId);
    if (!paid) return { ok: false, session, reason: 'not_enough_mana' };
    const multiplier = spellMultiplier(incoming.reduce((sum, edge) => sum + edge.dirs.length, 0));
    const spellUnit: GridUnit = {
      uid: nextUid(), cardId, name: kit.name, atk: 0, def: 0, arrows: [],
      chainLimit: 0, chainUses: 1, spentArrows: [], effectIds: [], chainedThisTurn: true,
      role: 'spell', expiresTurn: session.turn, incomingArrows: incoming.reduce((sum, edge) => sum + edge.dirs.length, 0),
    };
    let s: GridDuelSession = {
      ...paid,
      hand: paid.hand.filter((_, i) => i !== handIndex),
      grid: [...paid.grid],
      // A normal spell borrows an empty summon cell for this turn, but it is
      // not a summon and must remain usable after the two unit placements.
      placesThisTurn: paid.placesThisTurn,
    };
    s.grid[cell] = spellUnit;
    for (const edge of incoming) s = consumeUnitArrows(s, edge.cell, edge.dirs);
    const link: ChainLink = {
      depth: incoming.reduce((sum, edge) => sum + edge.dirs.length, 0), cell,
      cardId, label: kit.name,
      damage: Math.floor(kit.chainDamage * multiplier),
      blockGain: Math.floor(kit.chainBlock * multiplier),
      heal: Math.floor(kit.chainHeal * multiplier), linked: true,
    };
    s = applyCardPayload(s, link);
    s = pushLog(s, `Cast ${kit.name}: ${link.depth} incoming arrows, ×${multiplier}`);
    return s.enemyHp <= 0 ? finishWin(s) : { ok: true, ended: false, session: s };
  }

  if (session.placesThisTurn >= session.rules.placeLimit + (session.bonusPlacesThisTurn ?? 0)) {
    return { ok: false, session, reason: 'no_place_left' };
  }

  const unit: GridUnit = {
    uid: nextUid(),
    cardId,
    name: kit.name,
    atk: kit.atk,
    def: kit.def,
    arrows: [...kit.arrows],
    chainLimit: kit.chainLimit,
    chainUses: 0,
    spentArrows: [],
    effectIds: [...kit.effectIds],
    chainedThisTurn: false,
    faceDown,
  };
  const hand = [...session.hand];
  hand.splice(handIndex, 1);
  const grid = [...session.grid];
  grid[cell] = unit;

  let s: GridDuelSession = {
    ...session,
    hand,
    grid,
    placesThisTurn: session.placesThisTurn + 1,
  };
  const arrowText = unit.arrows.join('');
  s = pushLog(
    s,
    `Deploy ${unit.name} → Slot ${cell + 1} (${faceDown ? "Face down" : `Arrows ${arrowText}`})`,
  );
  if (!faceDown) s = effectOffers(s, 'on_summon', 'main', cell, [cell]);
  return { ok: true, ended: false, session: s };
}

function rotate(
  session: GridDuelSession,
  cell: number,
): GridCommandResult {
  if (session.phase !== 'main' || session.pendingChain) {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  const unit = session.grid[cell];
  if (!unit) return { ok: false, session, reason: 'empty_cell' };
  if (!isMonsterUnit(unit)) return { ok: false, session, reason: 'not_unit' };

  const grid = [...session.grid];
  grid[cell] = {
    ...unit,
    arrows: rotateArrows(unit.arrows),
    spentArrows: rotateArrows(unit.spentArrows ?? []),
  };
  let s: GridDuelSession = { ...session, grid };
  s = pushLog(
    s,
    `Rotate ${unit.name} → Arrows ${grid[cell]!.arrows.join('')}`,
  );
  return { ok: true, ended: false, session: s };
}

function openFromCell(
  session: GridDuelSession,
  cell: number,
): GridCommandResult {
  if (session.phase !== 'main' || session.pendingChain) {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  const unit = session.grid[cell];
  if (!unit) return { ok: false, session, reason: 'empty_cell' };
  if (unit.faceDown) return { ok: false, session, reason: 'face_down' };
  if (!canUnitChain(unit)) {
    return { ok: false, session, reason: 'already_chained' };
  }
  const kit = getGridCardKit(unit.cardId);
  if (!kit?.canOpen) {
    return { ok: false, session, reason: 'cannot_open' };
  }

  let linked = false;
  let linkedCell: number | null = null;
  for (let c = 0; c < 9; c++) {
    if (c === cell) continue;
    const neighbor = session.grid[c];
    if (!neighbor) continue;
    if (
      linkingArrows(cell, unit, c).length > 0 ||
      (canUnitChain(neighbor) &&
        linkingArrows(c, neighbor, cell).length > 0)
    ) {
      linked = true;
      linkedCell = c;
      break;
    }
  }

  const depth = 1;
  const scaled = scaleKit(
    depth,
    linked,
    kit.chainDamage,
    kit.chainBlock,
    kit.chainHeal,
    kit.role,
    fieldPlayerAtkBonus(session.activeField),
  );
  const link: ChainLink = {
    depth,
    cell,
    cardId: unit.cardId,
    label: unit.name,
    damage: scaled.damage,
    blockGain: scaled.block,
    heal: scaled.heal,
    linked,
  };

  let s = linkedCell == null
    ? markUnitChainUse(session, cell)
    : consumeLinkArrows(session, cell, linkedCell, cell);
  s = applyCardPayload(s, link);
  if (s.enemyHp <= 0) return finishWin(s);

  s = openPending(s, [link], cell);
  if (s.pendingChain) {
    s = pushLog(
      s,
      `CL1 started. Add a linked monster or pass.`,
    );
  }
  return { ok: true, ended: false, session: s };
}

function openFromHand(
  session: GridDuelSession,
  handInstanceId: string,
): GridCommandResult {
  if (session.phase !== 'main' || session.pendingChain) {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  const handIndex = findHandIndex(session, handInstanceId);
  if (handIndex < 0) {
    return { ok: false, session, reason: 'bad_hand_index' };
  }
  const cardId = session.hand[handIndex]!.cardId;
  const kit = getGridCardKit(cardId);
  if (!kit || kit.role === 'unit') {
    return { ok: false, session, reason: 'not_spell' };
  }
  if (kit.role === 'spell') {
    return { ok: false, session, reason: 'spell_requires_cell' };
  }
  if (!kit.canOpen) {
    return { ok: false, session, reason: 'cannot_open' };
  }

  const paid = spendMana(session, cardId);
  if (!paid) {
    return { ok: false, session, reason: 'not_enough_mana' };
  }

  // A field is a separate, single-slot permanent. Playing another field
  // replaces the old aura; it never occupies a summon cell or chain depth.
  if (kit.role === 'field') {
    const field = getFieldSpell(cardId);
    if (!field) return { ok: false, session, reason: 'unknown_field' };
    const hand = [...paid.hand];
    hand.splice(handIndex, 1);
    const s = pushLog(
      {
        ...paid,
        hand,
        graveyard: [...paid.graveyard, ...(paid.activeField ? [paid.activeField.cardId] : [])],
        activeField: {
          cardId: field.id,
          name: field.name,
          text: field.text,
          auras: [...field.auras],
        },
      },
      paid.activeField
        ? `Field replaced: ${paid.activeField.name} → ${field.name}`
        : `Field active: ${field.name}`,
    );
    return { ok: true, ended: false, session: s };
  }

  return { ok: false, session, reason: 'not_field' };
}

function followHand(
  session: GridDuelSession,
  handInstanceId: string,
): GridCommandResult {
  // Reject stale UI / legacy commands as well as newly generated follows.
  return { ok: false, session, reason: 'hand_chain_disabled' };
}

function followCell(
  session: GridDuelSession,
  cell: number,
): GridCommandResult {
  const pending = session.pendingChain;
  if (!pending || session.phase !== 'chain') {
    return { ok: false, session, reason: 'no_chain' };
  }
  if (!pending.followCells.includes(cell)) {
    return { ok: false, session, reason: 'bad_follow' };
  }
  const unit = session.grid[cell];
  if (!unit || !canUnitChain(unit)) {
    return { ok: false, session, reason: 'bad_follow' };
  }
  const kit = getGridCardKit(unit.cardId);
  if (!kit) return { ok: false, session, reason: 'unknown_card' };

  const depth = pending.links.length + 1;
  let linked = false;
  if (pending.tipCell != null) {
    const tip = session.grid[pending.tipCell];
    if (tip && linkingArrows(pending.tipCell, tip, cell).length > 0) {
      linked = true;
    } else if (linkingArrows(cell, unit, pending.tipCell).length > 0) {
      linked = true;
    }
  }

  const scaled = scaleKit(
    depth,
    linked,
    kit.chainDamage,
    kit.chainBlock,
    kit.chainHeal,
    kit.role,
    fieldPlayerAtkBonus(session.activeField),
  );
  const link: ChainLink = {
    depth,
    cell,
    cardId: unit.cardId,
    label: unit.name,
    damage: scaled.damage,
    blockGain: scaled.block,
    heal: scaled.heal,
    linked,
  };

  let s = consumeLinkArrows(session, pending.tipCell!, cell, cell);
  s = applyCardPayload(s, link);
  if (s.enemyHp <= 0) return finishWin(s);

  const links = [...pending.links, link];
  s = openPending(s, links, cell);
  if (s.pendingChain) {
    s = pushLog(
      s,
      `Chain CL${depth}[${unit.name}]${linked ? " (linked)" : ''} · Link or pass`,
    );
  } else {
    s = pushLog(s, `Chain resolved (CL${depth})`);
  }
  return { ok: true, ended: false, session: s };
}

function passChain(session: GridDuelSession): GridCommandResult {
  if (!session.pendingChain) {
    return { ok: false, session, reason: 'no_chain' };
  }
  const links = session.pendingChain.links;
  const depth = links.length;
  let s: GridDuelSession = {
    ...session,
    phase: 'main',
    pendingChain: null,
  };
  s = pushLog(s, `Chain passed (CL${depth})`);
  s = onChainFinished(s, links);
  return { ok: true, ended: false, session: s };
}

function flip(session: GridDuelSession, cell: number): GridCommandResult {
  if (session.phase !== 'main' || session.pendingChain || session.pendingEffect) {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  const unit = session.grid[cell];
  if (!unit) return { ok: false, session, reason: 'empty_cell' };
  if (!unit.faceDown) return { ok: false, session, reason: 'already_face_up' };
  const grid = [...session.grid];
  grid[cell] = { ...unit, faceDown: false };
  let s = pushLog({ ...session, grid }, `Flip ${unit.name} → Slot ${cell + 1}`);
  s = effectOffers(s, 'on_flip', 'main', cell, [cell]);
  return { ok: true, ended: false, session: s };
}

function discard(
  session: GridDuelSession,
  handInstanceId: string,
): GridCommandResult {
  if (session.phase !== 'discard') {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  const handIndex = findHandIndex(session, handInstanceId);
  if (handIndex < 0) {
    return { ok: false, session, reason: 'bad_hand_index' };
  }
  const hand = [...session.hand];
  const [removedCard] = hand.splice(handIndex, 1);
  const cardId = removedCard!.cardId;
  const graveyard = [...session.graveyard, cardId!];
  let s: GridDuelSession = { ...session, hand, graveyard };
  s = pushLog(s, `Discard ${getGridCardKit(cardId!)?.name ?? cardId}`);

  if (s.hand.length > s.rules.handLimit) {
    return { ok: true, ended: false, session: s };
  }
  s = beginNextTurn(s);
  return { ok: true, ended: false, session: s };
}

function clearField(session: GridDuelSession): GridCommandResult {
  if (session.phase !== 'main' || session.pendingChain) {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  if (!session.activeField) {
    return { ok: false, session, reason: 'no_field' };
  }
  const old = session.activeField;
  return {
    ok: true,
    ended: false,
    session: pushLog(
      {
        ...session,
        activeField: null,
        graveyard: [...session.graveyard, old.cardId],
      },
      `Field removed: ${old.name}`,
    ),
  };

}

function activateMonsterSkill(session: GridDuelSession, cell: number, mode: 'full_link' | 'overlay', materials: number[] = []): GridCommandResult {
  const error = monsterSkillError(session, cell, mode, mode === 'overlay' ? materials : undefined);
  if (error) return { ok: false, session, reason: error };
  const target = session.grid[cell]!;
  const def = getMemoryBeast(target.cardId)!;
  const skill = (mode === 'full_link' ? def.fullLinkSkill : def.overlaySkill)!;
  const grid = [...session.grid];
  const sacrificed = mode === 'overlay' ? materials.map(index => grid[index]!.cardId) : [];
  if (mode === 'overlay') for (const index of materials) grid[index] = null;
  grid[cell] = { ...target, ...(mode === 'full_link' ? { fullLinkUsedTurn: session.turn } : { overlayUsedTurn: session.turn }) };
  let s = { ...session, grid, graveyard: [...session.graveyard, ...sacrificed] };
  const previousMana = manaOf(s);
  const previousHand = s.hand.length;
  if (skill.kind === 'draw') s = drawEffectCards(s, skill.amount);
  if (skill.kind === 'mana') s = { ...s, mana: Math.min(maxManaOf(s), manaOf(s) + skill.amount) };
  if (skill.kind === 'summon') s = { ...s, bonusPlacesThisTurn: (s.bonusPlacesThisTurn ?? 0) + skill.amount };
  const actual = skill.kind === 'draw' ? { ...skill, amount: s.hand.length - previousHand } : skill.kind === 'mana' ? { ...skill, amount: manaOf(s) - previousMana } : skill;
  s = pushLog(s, `${target.name}[${mode === 'full_link' ? "Full Link" : "Tribute"}]${sacrificed.length ? `Tribute ${sacrificed.length} monsters sent to the graveyard; ` : ''}${resourceSkillText(actual)}`);
  return { ok: true, ended: false, session: s };
}

export function applyGridCommand(
  session: GridDuelSession,
  command: GridCommand,
  rng: Rng = Math.random,
): GridCommandResult {
  if (session.pendingEffect) {
    if (command.type !== 'resolve_effect') {
      return { ok: false, session, reason: 'pending_effect' };
    }
    return resolveEffectOffer(session, command.effectId, command.accept, rng);
  }
  if (session.pendingChain) {
    switch (command.type) {
      case 'follow_hand':
        return followHand(session, command.handInstanceId);
      case 'follow_cell':
        return followCell(session, command.cell);
      case 'pass_chain':
      case 'advance':
        return passChain(session);
      default:
        return { ok: false, session, reason: 'pending_chain' };
    }
  }

  switch (command.type) {
    case 'full_link':
      return activateMonsterSkill(session, command.cell, 'full_link');
    case 'overlay':
      return activateMonsterSkill(session, command.cell, 'overlay', command.materialCells);
    case 'place':
      return place(session, command.handInstanceId, command.cell, command.faceDown);
    case 'rotate':
      return rotate(session, command.cell);
    case 'flip':
      return flip(session, command.cell);
    case 'open_cell':
      return openFromCell(session, command.cell);
    case 'open_hand':
      return openFromHand(session, command.handInstanceId);
    case 'end_turn':
    case 'advance':
      if (session.phase === 'discard') {
        return { ok: false, session, reason: 'must_discard' };
      }
      return endTurn(session, rng);
    case 'discard':
      return discard(session, command.handInstanceId);
    case 'clear_field':
      return clearField(session);
    case 'pass_chain':
    case 'follow_hand':
    case 'follow_cell':
      return { ok: false, session, reason: 'no_chain' };
    case 'use_item':
      return { ok: false, session, reason: 'use_item_via_duelAct' };
    default:
      return { ok: false, session, reason: 'unknown_command' };
  }
}

export function phaseLabel(phase: GridPhase): string {
  switch (phase) {
    case 'main':
      return "Main";
    case 'chain':
      return "Chain";
    case 'discard':
      return "Discard";
  }
}

/** Intent still telegraphs damage — used by UI urgency. */
export { intentDealsDamage, formatIntent };

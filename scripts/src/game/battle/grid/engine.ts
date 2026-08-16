import { validateBattleDeck } from '../../deck/build';
import { isKnownCard } from '../../cards/registry';
import { rollSettlement, type Rng } from '../../settlement/rollSettlement';
import type { SettlementResult } from '../../settlement/types';
import type { BattleEncounter } from '../session';
import {
  formatIntent,
  intentDealsDamage,
  patternByEnemyId,
  CHARGED_RELEASE_MOVE_ID,
} from '../duel/intent';
import { cloneIntent, rollEnemyMove } from '../duel/rollIntent';
import { drawCards, shuffleIds } from '../duel/deck';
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
  type GridDuelSession,
  type GridPhase,
  type GridRules,
  type GridUnit,
  type ArrowDir,
  type PendingChain,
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
): GridDuelSession | null {
  const rules = mergeRules(rulesPartial);
  const check = validateBattleDeck(ownedMementos, battleDeck, isKnownCard);
  if (!check.ok) return null;

  const deckBuilt = shuffleIds(battleDeck, rng);
  if (deckBuilt.length === 0) return null;

  const pattern = patternByEnemyId(encounter.enemyId);
  const firstMove = rollEnemyMove(pattern, rng, null);
  const opened = drawCards(deckBuilt, [], rules.handLimit);

  let session: GridDuelSession = {
    mode: 'grid_v1',
    kind: encounter.kind,
    rules,
    turn: 1,
    phase: 'main',
    placesThisTurn: 0,
    enemyId: encounter.enemyId,
    enemyName: encounter.enemyName,
    enemyAtk: encounter.enemyAtk,
    enemyDef: encounter.enemyDef,
    enemyHp: encounter.enemyHp,
    enemyMaxHp: encounter.enemyHp,
    enemyBlock: 0,
    enemyAtkBonus: 0,
    intent: cloneIntent(firstMove.intent),
    intentMoveId: firstMove.id,
    lastMoveId: null,
    playerLp,
    playerLpMax: playerLp,
    playerBlock: 0,
    spellEnergy: 0,
    maxSpellEnergy: 10,
    deck: opened.deck,
    hand: opened.hand,
    graveyard: [],
    grid: emptyGrid(),
    pendingChain: null,
    log: [
      {
        turn: 1,
        phase: 'open',
        text: `九格决斗 · ${encounter.enemyName}（箭头连接接连锁）`,
      },
    ],
  };
  session = pushLog(
    session,
    `开局手牌 ${opened.hand.length} · 意图【${formatIntent(session.intent)}】`,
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
    fighterName: '九格忆念体',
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
    session: pushLog(session, '胜利'),
  };
}

function finishLose(session: GridDuelSession): GridCommandResult {
  return {
    ok: true,
    ended: true,
    won: false,
    session: pushLog(session, '败北'),
  };
}

function damageEnemy(
  session: GridDuelSession,
  raw: number,
): { session: GridDuelSession; dealt: number; absorbed: number } {
  let block = session.enemyBlock;
  let remaining = Math.max(0, raw);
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

function applyLinkPayload(
  session: GridDuelSession,
  link: ChainLink,
): GridDuelSession {
  let s = session;
  const isUnit = link.cell != null || getGridCardKit(link.cardId)?.role === 'unit';
  if (link.damage > 0) {
    const hit = damageEnemy(s, link.damage);
    s = hit.session;
    s = pushLog(
      s,
      `CL${link.depth}【${link.label}】伤害 ${link.damage}${
        hit.absorbed > 0 ? `（敌挡 ${hit.absorbed}）` : ''
      }${link.linked ? ' · 箭头连锁' : ''} → 敌 HP ${s.enemyHp}`,
    );
  } else if (isUnit && !link.linked) {
    s = pushLog(
      s,
      `CL${link.depth}【${link.label}】未处于箭头连锁状态，无法造成攻击伤害${
        link.blockGain > 0 ? `（提供格挡 +${link.blockGain}）` : ''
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
      `CL${link.depth}【${link.label}】格挡 +${link.blockGain}${
        link.linked ? ' · 箭头连锁' : ''
      }（合计 ${s.playerBlock}）`,
    );
  }
  if (link.heal > 0) {
    const playerLp = Math.min(s.playerLpMax, s.playerLp + link.heal);
    const gained = playerLp - s.playerLp;
    s = { ...s, playerLp };
    s = pushLog(
      s,
      `CL${link.depth}【${link.label}】回复 ${gained}${
        link.linked ? ' · 箭头连锁' : ''
      }（LP ${playerLp}）`,
    );
  }
  if (link.damage <= 0 && link.blockGain <= 0 && link.heal <= 0 && (!isUnit || link.linked)) {
    s = pushLog(s, `CL${link.depth}【${link.label}】发动`);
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
): { damage: number; block: number; heal: number } {
  // Requirement: Monsters ONLY deal attack damage when arrow-linked (linked === true)
  const effectiveDamage = role === 'unit' && !linked ? 0 : damage;
  const m = chainBonusMultiplier(depth, linked);
  return {
    damage: Math.floor(effectiveDamage * m),
    block: Math.floor(block * m),
    heal: Math.floor(heal * m),
  };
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
): Pick<PendingChain, 'followHand' | 'followCells'> {
  const followHand: number[] = [];
  for (let i = 0; i < session.hand.length; i++) {
    const kit = getGridCardKit(session.hand[i]!);
    if (kit?.canFollow) followHand.push(i);
  }

  const followCells: number[] = [];
  if (tipCell != null) {
    const tip = session.grid[tipCell];
    if (tip) {
      for (const dir of availableArrows(tip)) {
        const n = neighborCell(tipCell, dir);
        if (n < 0) continue;
        const u = session.grid[n];
        if (u && canUnitChain(u)) followCells.push(n);
      }
    }
  }
  // Also: any unit that points AT tip can follow (mutual-ish)
  if (tipCell != null) {
    for (let c = 0; c < 9; c++) {
      if (c === tipCell || followCells.includes(c)) continue;
      const u = session.grid[c];
      if (!u || !canUnitChain(u)) continue;
      if (linkingArrows(c, u, tipCell).length > 0) followCells.push(c);
    }
  }

  return { followHand, followCells };
}

function onChainFinished(
  session: GridDuelSession,
  links: ChainLink[],
): GridDuelSession {
  const depth = links.length;
  if (depth <= 0) return session;

  const maxEnergy = session.maxSpellEnergy ?? 10;
  const currentEnergy = session.spellEnergy ?? 0;
  const newEnergy = Math.min(maxEnergy, currentEnergy + depth);
  let s: GridDuelSession = {
    ...session,
    spellEnergy: newEnergy,
  };

  s = pushLog(s, `⚡ Chain 充能 +${depth}（法术能量 ${newEnergy}/${maxEnergy}）`);

  const refreshThreshold = session.rules.chainRefreshThreshold ?? 3;
  if (depth >= refreshThreshold) {
    const linkedCells = new Set<number>();
    for (const link of links) {
      if (link.cell != null) linkedCells.add(link.cell);
    }

    const grid = s.grid.map((u, i) => {
      if (u && (linkedCells.has(i) || linkedCells.size === 0)) {
        return {
          ...u,
          chainedThisTurn: false,
          chainUses: 0,
          spentArrows: [],
        };
      }
      return u;
    });

    s = { ...s, grid };
    s = pushLog(
      s,
      `🔥 [Chain Refresh] 连击达到 CL${depth}！重置单元连锁状态，本回合可再次开链！`,
    );
  }

  return s;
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
  const { followHand, followCells } = collectFollows(session, tipCell);
  if (followHand.length === 0 && followCells.length === 0) {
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
      followHand,
      followCells,
    },
  };
}

function resolveEnemyIntent(
  session: GridDuelSession,
  rng: Rng,
): GridDuelSession {
  let s: GridDuelSession = { ...session, enemyBlock: 0 };
  const intent = s.intent;
  const bonus = s.enemyAtkBonus;

  s = pushLog(
    s,
    `${s.enemyName} 发动意图【${formatIntent(intent, bonus)}】`,
  );

  const hitPlayer = (raw: number, label: string): void => {
    // Grid units: sum DEF/4 soft mitigate if any unit present
    let mitigate = 0;
    for (const u of s.grid) {
      if (u) mitigate += Math.floor(u.def / 4);
    }
    const after = Math.max(0, raw - mitigate);
    const mitNote =
      mitigate > 0 && after < raw ? `（九格减伤 ${raw - after}）` : '';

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
        ? `→ ${label}格挡吸收 ${absorbed}，LP -${remaining}${mitNote}（${playerLp}）`
        : `→ ${label}玩家 LP -${remaining}${mitNote}（${playerLp}）`,
    );
  };

  switch (intent.kind) {
    case 'attack':
      hitPlayer(intent.damage + bonus, '攻击');
      break;
    case 'multi_attack':
      for (let i = 0; i < intent.hits; i++) {
        if (s.playerLp <= 0) break;
        hitPlayer(intent.damage + bonus, `连击${i + 1}`);
      }
      break;
    case 'defend':
      s = {
        ...s,
        enemyBlock: intent.block,
      };
      s = pushLog(s, `→ 敌方获得格挡 ${intent.block}`);
      break;
    case 'attack_defend':
      hitPlayer(intent.damage + bonus, '攻防');
      s = {
        ...s,
        enemyBlock: intent.block,
      };
      s = pushLog(s, `→ 敌方获得格挡 ${intent.block}`);
      break;
    case 'buff': {
      const enemyAtkBonus = s.enemyAtkBonus + intent.atk;
      s = { ...s, enemyAtkBonus };
      s = pushLog(
        s,
        `→ 攻击强化 +${intent.atk}（合计 +${enemyAtkBonus}）`,
      );
      break;
    }
    case 'charge': {
      const releaseDamage = intent.damage;
      s = pushLog(
        s,
        `→ 蓄力完成，下一意图锁定重击 ${releaseDamage + s.enemyAtkBonus}`,
      );
      s = {
        ...s,
        lastMoveId: s.intentMoveId,
        intent: { kind: 'attack', damage: releaseDamage },
        intentMoveId: CHARGED_RELEASE_MOVE_ID,
      };
      s = pushLog(
        s,
        `下一意图：${formatIntent(s.intent, s.enemyAtkBonus)}`,
      );
      return s;
    }
    case 'drain': {
      hitPlayer(intent.damage + bonus, '汲取');
      const heal = Math.max(0, intent.heal);
      const enemyHp = Math.min(s.enemyMaxHp, s.enemyHp + heal);
      s = { ...s, enemyHp };
      s = pushLog(s, `→ 敌方回复 ${heal}（HP ${enemyHp}）`);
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
    intent: cloneIntent(next.intent),
    intentMoveId: next.id,
  };
  s = pushLog(s, `下一意图：${formatIntent(s.intent, s.enemyAtkBonus)}`);
  return s;
}

function beginNextTurn(session: GridDuelSession): GridDuelSession {
  const grid = session.grid.map((u) =>
    u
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
    playerBlock: 0,
    grid,
    pendingChain: null,
  };
  if (session.playerBlock > 0) {
    s = pushLog(s, '玩家格挡在回合开始时消散');
  }
  s = pushLog(s, `—— 第 ${s.turn} 回合 ——`);
  const drawn = drawCards(s.deck, s.hand, s.rules.drawCount);
  s = {
    ...s,
    deck: drawn.deck,
    hand: drawn.hand,
  };
  s = pushLog(
    s,
    drawn.drawn.length > 0
      ? `抽 ${drawn.drawn.length} 张`
      : '牌库已空，无法抽牌',
  );
  return s;
}

function hasArrowConnection(session: GridDuelSession, cell: number): boolean {
  const unit = session.grid[cell];
  if (!unit) return false;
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
): GridCommandResult {
  const candidates = session.grid.flatMap((unit, cell) => {
    const kit = unit ? getGridCardKit(unit.cardId) : null;
    return unit && kit?.canOpen && hasArrowConnection(session, cell) ? [cell] : [];
  });
  let s = session;
  let resolved = false;

  for (const cell of candidates) {
    if (s.phase !== 'main' || s.pendingChain) break;
    const unit = s.grid[cell];
    const kit = unit ? getGridCardKit(unit.cardId) : null;
    if (!unit || !kit?.canOpen || !canUnitChain(unit) || !hasArrowConnection(s, cell)) {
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
  }

  if (resolved) {
    s = pushLog(s, '结束回合：自动检查箭头连接');
  }
  return { ok: true, ended: false, session: s };
}

function endTurn(
  session: GridDuelSession,
  rng: Rng,
): GridCommandResult {
  if (session.pendingChain) {
    return { ok: false, session, reason: 'pending_chain' };
  }
  const automatic = resolveAutomaticConnections(session);
  if (!automatic.ok || automatic.ended) return automatic;

  let s = resolveEnemyIntent(automatic.session, rng);
  if (s.enemyHp <= 0) return finishWin(s);
  if (s.playerLp <= 0) return finishLose(s);

  if (s.hand.length > s.rules.handLimit) {
    s = {
      ...s,
      phase: 'discard',
    };
    s = pushLog(
      s,
      `手牌 ${s.hand.length} 超过上限 ${s.rules.handLimit}，请弃牌`,
    );
    return { ok: true, ended: false, session: s };
  }

  s = beginNextTurn(s);
  return { ok: true, ended: false, session: s };
}

function place(
  session: GridDuelSession,
  handIndex: number,
  cell: number,
): GridCommandResult {
  if (session.phase !== 'main' || session.pendingChain) {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  if (session.placesThisTurn >= session.rules.placeLimit) {
    return { ok: false, session, reason: 'no_place_left' };
  }
  if (cell < 0 || cell > 8 || session.grid[cell]) {
    return { ok: false, session, reason: 'bad_cell' };
  }
  if (handIndex < 0 || handIndex >= session.hand.length) {
    return { ok: false, session, reason: 'bad_hand_index' };
  }
  const cardId = session.hand[handIndex]!;
  const kit = getGridCardKit(cardId);
  if (!kit || kit.role !== 'unit') {
    return { ok: false, session, reason: 'not_unit' };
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
    `放置 ${unit.name} → 格 ${cell + 1}（箭头 ${arrowText}）`,
  );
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

  const grid = [...session.grid];
  grid[cell] = {
    ...unit,
    arrows: rotateArrows(unit.arrows),
    spentArrows: rotateArrows(unit.spentArrows ?? []),
  };
  let s: GridDuelSession = { ...session, grid };
  s = pushLog(
    s,
    `旋转 ${unit.name} → 箭头 ${grid[cell]!.arrows.join('')}`,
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
  s = applyLinkPayload(s, link);
  if (s.enemyHp <= 0) return finishWin(s);

  s = openPending(s, [link], cell);
  if (s.pendingChain) {
    s = pushLog(
      s,
      `连锁开启 CL1 — 可接场上箭头相连单位或手牌（通过结束）`,
    );
  }
  return { ok: true, ended: false, session: s };
}

function openFromHand(
  session: GridDuelSession,
  handIndex: number,
): GridCommandResult {
  if (session.phase !== 'main' || session.pendingChain) {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  if (handIndex < 0 || handIndex >= session.hand.length) {
    return { ok: false, session, reason: 'bad_hand_index' };
  }
  const cardId = session.hand[handIndex]!;
  const kit = getGridCardKit(cardId);
  if (!kit || kit.role === 'unit') {
    return { ok: false, session, reason: 'not_spell' };
  }
  if (!kit.canOpen) {
    return { ok: false, session, reason: 'cannot_open' };
  }

  const hand = [...session.hand];
  hand.splice(handIndex, 1);
  const graveyard = [...session.graveyard, cardId];
  let s: GridDuelSession = { ...session, hand, graveyard };

  const depth = 1;
  const scaled = scaleKit(
    depth,
    false,
    kit.chainDamage,
    kit.chainBlock,
    kit.chainHeal,
    kit.role,
  );
  const link: ChainLink = {
    depth,
    cell: null,
    cardId,
    label: kit.name,
    damage: scaled.damage,
    blockGain: scaled.block,
    heal: scaled.heal,
    linked: false,
  };
  s = applyLinkPayload(s, link);
  if (s.enemyHp <= 0) return finishWin(s);

  s = openPending(s, [link], null);
  if (s.pendingChain) {
    s = pushLog(s, `连锁开启 CL1【${kit.name}】— 可接手牌或场上单位`);
  }
  return { ok: true, ended: false, session: s };
}

function followHand(
  session: GridDuelSession,
  handIndex: number,
): GridCommandResult {
  const pending = session.pendingChain;
  if (!pending || session.phase !== 'chain') {
    return { ok: false, session, reason: 'no_chain' };
  }
  if (!pending.followHand.includes(handIndex)) {
    return { ok: false, session, reason: 'bad_follow' };
  }
  const cardId = session.hand[handIndex]!;
  const kit = getGridCardKit(cardId);
  if (!kit?.canFollow) {
    return { ok: false, session, reason: 'cannot_follow' };
  }

  const hand = [...session.hand];
  hand.splice(handIndex, 1);
  const graveyard = [...session.graveyard, cardId];
  let s: GridDuelSession = { ...session, hand, graveyard };

  const depth = pending.links.length + 1;
  const linked = pending.tipCell != null;
  const scaled = scaleKit(
    depth,
    linked,
    kit.chainDamage,
    kit.chainBlock,
    kit.chainHeal,
    kit.role,
  );
  const link: ChainLink = {
    depth,
    cell: null,
    cardId,
    label: kit.name,
    damage: scaled.damage,
    blockGain: scaled.block,
    heal: scaled.heal,
    linked,
  };
  s = applyLinkPayload(s, link);
  if (s.enemyHp <= 0) return finishWin(s);

  const links = [...pending.links, link];
  s = openPending(s, links, pending.tipCell);
  if (s.pendingChain) {
    s = pushLog(s, `连锁 CL${depth}【${kit.name}】— 可继续或通过`);
  } else {
    s = pushLog(s, `连锁结束（CL${depth}）`);
  }
  return { ok: true, ended: false, session: s };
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
  if (!unit || unit.chainedThisTurn) {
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
  s = applyLinkPayload(s, link);
  if (s.enemyHp <= 0) return finishWin(s);

  const links = [...pending.links, link];
  s = openPending(s, links, cell);
  if (s.pendingChain) {
    s = pushLog(
      s,
      `连锁 CL${depth}【${unit.name}】${linked ? '（箭头连锁）' : ''} — 可继续或通过`,
    );
  } else {
    s = pushLog(s, `连锁结束（CL${depth}）`);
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
  s = pushLog(s, `通过连锁（CL${depth}）`);
  s = onChainFinished(s, links);
  return { ok: true, ended: false, session: s };
}

function discard(
  session: GridDuelSession,
  handIndex: number,
): GridCommandResult {
  if (session.phase !== 'discard') {
    return { ok: false, session, reason: 'wrong_phase' };
  }
  if (handIndex < 0 || handIndex >= session.hand.length) {
    return { ok: false, session, reason: 'bad_hand_index' };
  }
  const hand = [...session.hand];
  const [cardId] = hand.splice(handIndex, 1);
  const graveyard = [...session.graveyard, cardId!];
  let s: GridDuelSession = { ...session, hand, graveyard };
  s = pushLog(s, `弃置 ${getGridCardKit(cardId!)?.name ?? cardId}`);

  if (s.hand.length > s.rules.handLimit) {
    return { ok: true, ended: false, session: s };
  }
  s = beginNextTurn(s);
  return { ok: true, ended: false, session: s };
}

export function applyGridCommand(
  session: GridDuelSession,
  command: GridCommand,
  rng: Rng = Math.random,
): GridCommandResult {
  if (session.pendingChain) {
    switch (command.type) {
      case 'follow_hand':
        return followHand(session, command.handIndex);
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
    case 'place':
      return place(session, command.handIndex, command.cell);
    case 'rotate':
      return rotate(session, command.cell);
    case 'open_cell':
      return openFromCell(session, command.cell);
    case 'open_hand':
      return openFromHand(session, command.handIndex);
    case 'end_turn':
    case 'advance':
      if (session.phase === 'discard') {
        return { ok: false, session, reason: 'must_discard' };
      }
      return endTurn(session, rng);
    case 'discard':
      return discard(session, command.handIndex);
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
      return '主要';
    case 'chain':
      return '连锁';
    case 'discard':
      return '弃牌';
  }
}

/** Intent still telegraphs damage — used by UI urgency. */
export { intentDealsDamage, formatIntent };

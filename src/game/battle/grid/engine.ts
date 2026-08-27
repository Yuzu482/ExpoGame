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
  return Math.max(0, session.mana ?? DEFAULT_MAX_MANA);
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
): GridDuelSession | null {
  const rules = mergeRules(rulesPartial);
  const check = validateBattleDeck(ownedMementos, battleDeck, isKnownCard);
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
    playerLpMax: playerLp,
    playerBlock: 0,
    activeField: null,
    spellEnergy: 0,
    maxSpellEnergy: 10,
    mana: START_MANA,
    maxMana: DEFAULT_MAX_MANA,
    deck: opened.deck,
    hand: opened.hand.map(createHandCard),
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
  // Enemy DEF now softens every incoming payload without making low-damage
  // spells completely pointless.
  let remaining = Math.max(0, raw - Math.floor(Math.max(0, session.enemyDef) / 4));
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
  const field = getFieldSpell(link.cardId);
  if (field) {
    s = {
      ...s,
      activeField: {
        cardId: field.id,
        name: field.name,
        text: field.text,
        auras: [...field.auras],
      },
    };
    s = pushLog(s, `场地生效：【${field.name}】${field.text}`);
  }
  const isUnit = getGridCardKit(link.cardId)?.role === 'unit';
  if (isUnit && link.cell != null) {
    const unit = s.grid[link.cell];
    // Ember/Repeater resonance converts a completed unit link into +1 mana.
    if (unit?.effectIds.includes('eff_resonance')) {
      s = {
        ...s,
        mana: Math.min(maxManaOf(s), manaOf(s) + 1),
      };
      s = pushLog(s, `共鸣：法力 +1（${manaOf(s)}/${maxManaOf(s)}）`);
    }
  }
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
  if (!isMonsterUnit(unit)) return false;
  for (let otherCell = 0; otherCell < 9; otherCell++) {
    if (otherCell === cell) continue;
    const other = session.grid[otherCell];
    if (!isMonsterUnit(other)) continue;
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
  for (let i = 0; i < session.hand.length; i++) {
    const card = session.hand[i]!;
    const kit = getGridCardKit(card.cardId);
    if (kit?.canFollow && kit.role !== 'spell') followHandInstanceIds.push(card.instanceId);
  }

  const followCells: number[] = [];
  if (tipCell != null) {
    const tip = session.grid[tipCell];
    if (tip) {
      for (const dir of availableArrows(tip)) {
        const n = neighborCell(tipCell, dir);
        if (n < 0) continue;
        const u = session.grid[n];
        if (isMonsterUnit(u) && canUnitChain(u!)) followCells.push(n);
      }
    }
  }
  // Also: any unit that points AT tip can follow (mutual-ish)
  if (tipCell != null) {
    for (let c = 0; c < 9; c++) {
      if (c === tipCell || followCells.includes(c)) continue;
      const u = session.grid[c];
      if (!isMonsterUnit(u) || !canUnitChain(u!)) continue;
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
      if (!isMonsterUnit(unit) || !canUnitChain(unit!)) continue;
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
        damage: scaled.damage,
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
): GridDuelSession {
  let s: GridDuelSession = { ...session, enemyBlock: 0 };
  const intent = s.intent;
  const bonus = s.enemyAtkBonus;
  const intentReduce = fieldIntentReduce(s.activeField);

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
    const after = Math.max(0, raw - intentReduce - mitigate);
    const mitNote =
      mitigate > 0 && after < raw ? `（九格减伤 ${raw - after}）` : '';
    const fieldNote = intentReduce > 0 ? `（场地减伤 ${intentReduce}）` : '';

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
         ? `→ ${label}格挡吸收 ${absorbed}，LP -${remaining}${fieldNote}${mitNote}（${playerLp}）`
         : `→ ${label}玩家 LP -${remaining}${fieldNote}${mitNote}（${playerLp}）`,
    );
  };

  // Shade's Veil is a defensive tradeoff: it reduces incoming damage in the
  // existing effect system, but each enemy attack also taxes 1 mana.
  if (s.grid.some((u) => u?.effectIds.includes('eff_veil'))) {
    s = { ...s, mana: Math.max(0, manaOf(s) - 1) };
    s = pushLog(s, `影障：法力 -1（${manaOf(s)}/${maxManaOf(s)}）`);
  }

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
    intent: scalePursuitIntent(cloneIntent(next.intent), s.pursuitCount),
    intentMoveId: next.id,
  };
  s = pushLog(s, `下一意图：${formatIntent(s.intent, s.enemyAtkBonus)}`);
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
    itemsUsedThisTurn: 0,
    playerBlock: 0,
    grid,
    graveyard: [...session.graveyard, ...expiredSpells],
    pendingChain: null,
    mana: Math.min(maxManaOf(session), manaOf(session) + 1),
    maxMana: maxManaOf(session),
  };
  if (session.playerBlock > 0) {
    s = pushLog(s, '玩家格挡在回合开始时消散');
  }
  s = pushLog(s, `—— 第 ${s.turn} 回合 ——`);
  const drawn = drawGridHandCards(s.deck, s.hand, s.rules.drawCount);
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
    return isMonsterUnit(unit) && kit?.canOpen && hasArrowConnection(session, cell) ? [cell] : [];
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

  let s = resolveEnemyIntent(expireTemporarySpells(automatic.session), rng);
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
  handInstanceId: string,
  cell: number,
): GridCommandResult {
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
      graveyard: [...paid.graveyard, cardId],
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
    s = applyLinkPayload(s, link);
    s = onChainFinished(s, [link]);
    s = pushLog(s, `施放 ${kit.name}：${link.depth} 条有效来箭，x${multiplier}`);
    return s.enemyHp <= 0 ? finishWin(s) : { ok: true, ended: false, session: s };
  }

  if (session.placesThisTurn >= session.rules.placeLimit) {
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
        graveyard: [...paid.graveyard, ...(paid.activeField ? [paid.activeField.cardId] : []), cardId],
        activeField: {
          cardId: field.id,
          name: field.name,
          text: field.text,
          auras: [...field.auras],
        },
      },
      paid.activeField
        ? `场地替换：${paid.activeField.name} → ${field.name}`
        : `场地生效：${field.name}`,
    );
    return { ok: true, ended: false, session: s };
  }

  const hand = [...session.hand];
  hand.splice(handIndex, 1);
  const graveyard = [...session.graveyard, cardId];
  let s: GridDuelSession = { ...paid, hand, graveyard };

  const depth = 1;
  const scaled = scaleKit(
    depth,
    false,
    kit.chainDamage,
    kit.chainBlock,
    kit.chainHeal,
    kit.role,
    fieldPlayerAtkBonus(session.activeField),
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
  handInstanceId: string,
): GridCommandResult {
  const pending = session.pendingChain;
  if (!pending || session.phase !== 'chain') {
    return { ok: false, session, reason: 'no_chain' };
  }
  if (!pending.followHandInstanceIds.includes(handInstanceId)) {
    return { ok: false, session, reason: 'bad_follow' };
  }
  const handIndex = findHandIndex(session, handInstanceId);
  if (handIndex < 0) {
    return { ok: false, session, reason: 'hand_card_missing' };
  }
  const cardId = session.hand[handIndex]!.cardId;
  const kit = getGridCardKit(cardId);
  if (!kit?.canFollow) {
    return { ok: false, session, reason: 'cannot_follow' };
  }

  // Field follow-ups are part of an already-paid chain; direct field play
  // from hand remains the mana-gated action.
  const paid = kit.role === 'field' ? session : spendMana(session, cardId);
  if (!paid) {
    return { ok: false, session, reason: 'not_enough_mana' };
  }

  const hand = [...paid.hand];
  hand.splice(handIndex, 1);
  const graveyard = [...paid.graveyard, cardId];
  let s: GridDuelSession = { ...paid, hand, graveyard };

  const depth = pending.links.length + 1;
  const linked = pending.tipCell != null;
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
  s = pushLog(s, `弃置 ${getGridCardKit(cardId!)?.name ?? cardId}`);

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
      `场地清除：${old.name}`,
    ),
  };

}

export function applyGridCommand(
  session: GridDuelSession,
  command: GridCommand,
  rng: Rng = Math.random,
): GridCommandResult {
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
    case 'place':
      return place(session, command.handInstanceId, command.cell);
    case 'rotate':
      return rotate(session, command.cell);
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
      return '主要';
    case 'chain':
      return '连锁';
    case 'discard':
      return '弃牌';
  }
}

/** Intent still telegraphs damage — used by UI urgency. */
export { intentDealsDamage, formatIntent };

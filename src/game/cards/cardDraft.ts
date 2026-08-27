import { DECK_MAX_SIZE } from '../deck/build';
import { FIELD_SPELLS } from './fields';
import { getCard } from './registry';
import { SPELLS } from './spells';
import { LOOT_MEMENTO_IDS } from '../memento/defs';
import type { InMapStatus } from '../player/status/inMapStatus';
import { finishDraftPhase } from '../run/finishDraft';
import type { Rng } from '../settlement/rollSettlement';
import { deckCapacityForLevel } from '../player/progression';

export type CardDraftSource = 'battle' | 'elite' | 'boss';

/** Post-battle draft: pick up to `pickLimit` from `choices` (or skip). */
export type CardDraftOffer = {
  source: CardDraftSource;
  /** Face-up options (default 3); always includes ≥1 monster */
  choices: string[];
  /** How many the player may take now (1 default; items/luck can raise) */
  pickLimit: number;
};

const MONSTER_POOL = [...LOOT_MEMENTO_IDS];
const SPELL_POOL = Object.keys(SPELLS);
const FIELD_POOL = Object.keys(FIELD_SPELLS);
const NON_MONSTER_POOL = [...SPELL_POOL, ...FIELD_POOL];

function pickOne(rng: Rng, pool: readonly string[]): string {
  return pool[Math.floor(rng() * pool.length)]!;
}

function shuffleInPlace(ids: string[], rng: Rng): void {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = ids[i]!;
    ids[i] = ids[j]!;
    ids[j] = tmp;
  }
}

/** Chance to allow picking 2+ cards (guaranteed at least 1 pick slot). */
export function rollDraftPickLimit(
  source: CardDraftSource,
  rng: Rng,
): number {
  if (source === 'boss') {
    if (rng() < 0.4) return 2;
    return 1;
  }
  if (source === 'elite') {
    if (rng() < 0.28) return 2;
    return 1;
  }
  // normal / ambush battle: mostly 1, sometimes 2
  if (rng() < 0.18) return 2;
  return 1;
}

/**
 * Build a draft offer: `choiceCount` options (default 3), ≥1 monster.
 */
export function rollCardDraftOffer(
  source: CardDraftSource,
  rng: Rng = Math.random,
  options: { choiceCount?: number; pickLimit?: number } = {},
): CardDraftOffer {
  const choiceCount = Math.max(1, options.choiceCount ?? 3);
  const pickLimit = Math.max(
    1,
    options.pickLimit ?? rollDraftPickLimit(source, rng),
  );

  const choices: string[] = [];
  // Guaranteed monster
  choices.push(pickOne(rng, MONSTER_POOL));

  while (choices.length < choiceCount) {
    const useMonster = rng() < 0.55 || NON_MONSTER_POOL.length === 0;
    const pool = useMonster ? MONSTER_POOL : NON_MONSTER_POOL;
    choices.push(pickOne(rng, pool));
  }

  shuffleInPlace(choices, rng);

  return {
    source,
    choices,
    pickLimit: Math.min(pickLimit, choices.length),
  };
}

export type ApplyDraftResult =
  | { ok: true; status: InMapStatus; added: string[] }
  | {
      ok: false;
      status: InMapStatus;
      reason: 'not_awaiting_draft' | 'too_many' | 'unknown_choice' | 'duplicate_pick';
    };

/** Skip draft → idle, or run-clear after finale boss. */
export function skipCardDraft(status: InMapStatus): InMapStatus {
  if (status.phase.kind !== 'resolving' || !status.phase.cardDraft) {
    return status;
  }
  return finishDraftPhase(status);
}

/**
 * Confirm picks: add to collection; append to battleDeck while under max.
 * Finale boss draft may open run-clear instead of idle.
 */
export function confirmCardDraft(
  status: InMapStatus,
  picks: string[],
): ApplyDraftResult {
  if (status.phase.kind !== 'resolving' || !status.phase.cardDraft) {
    return { ok: false, status, reason: 'not_awaiting_draft' };
  }
  const draft = status.phase.cardDraft;
  if (picks.length > draft.pickLimit) {
    return { ok: false, status, reason: 'too_many' };
  }

  const seen = new Set<string>();
  for (const id of picks) {
    if (!draft.choices.includes(id)) {
      return { ok: false, status, reason: 'unknown_choice' };
    }
    if (seen.has(id)) {
      // Allow same id twice only if choices listed it twice
      const offered = draft.choices.filter((c) => c === id).length;
      const picking = picks.filter((c) => c === id).length;
      if (picking > offered) {
        return { ok: false, status, reason: 'duplicate_pick' };
      }
    }
    seen.add(id);
    if (!getCard(id)) {
      return { ok: false, status, reason: 'unknown_choice' };
    }
  }

  const mementos = [...status.mementos, ...picks];
  const battleDeck = [...status.battleDeck];
  for (const id of picks) {
    if (battleDeck.length < deckCapacityForLevel(status.level)) {
      battleDeck.push(id);
    }
  }

  const withCards: InMapStatus = {
    ...status,
    mementos,
    battleDeck,
    phase: {
      kind: 'resolving',
      event: status.phase.event,
      cardDraft: draft,
    },
  };

  return {
    ok: true,
    added: picks,
    status: finishDraftPhase(withCards),
  };
}

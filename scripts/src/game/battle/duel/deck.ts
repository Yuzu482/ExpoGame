import type { Rng } from '../../settlement/rollSettlement';

/** Fisher–Yates using injected rng. */
export function shuffleIds(ids: string[], rng: Rng = Math.random): string[] {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i]!;
    a[i] = a[j]!;
    a[j] = tmp;
  }
  return a;
}

/**
 * @deprecated Prefer constructed battleDeck + shuffleIds.
 * Shared deck helpers used by the grid duel runtime.
 */
export function buildBattleDeck(
  owned: string[],
  minSize = 10,
  rng: Rng = Math.random,
): string[] {
  if (owned.length === 0) return [];
  const pile: string[] = [];
  while (pile.length < minSize) {
    pile.push(...owned);
  }
  return shuffleIds(pile.slice(0, Math.max(minSize, owned.length)), rng);
}

export function drawCards(
  deck: string[],
  hand: string[],
  count: number,
): { deck: string[]; hand: string[]; drawn: string[] } {
  const nextDeck = [...deck];
  const nextHand = [...hand];
  const drawn: string[] = [];
  for (let i = 0; i < count; i++) {
    const card = nextDeck.shift();
    if (!card) break;
    nextHand.push(card);
    drawn.push(card);
  }
  return { deck: nextDeck, hand: nextHand, drawn };
}

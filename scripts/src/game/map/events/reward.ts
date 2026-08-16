import type { TileEventContext } from '../mapEvents';

/**
 * Dispatch stub — real chest roll happens in applyMove (phase.settlement).
 * Keep signature for mapEvents exhaustiveness.
 */
export function runReward(ctx: TileEventContext): void {
  void ctx;
}

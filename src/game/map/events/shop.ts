import type { TileEventContext } from '../mapEvents';

/**
 * Legacy dispatch hook from tryMove.
 * Shop session is opened in applyMove (phase.shopOffers).
 */
export function runShop(ctx: TileEventContext): void {
  void ctx;
}

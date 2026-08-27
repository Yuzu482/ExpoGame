import type { TileEventContext } from '../mapEvents';

/**
 * Legacy dispatch hook from tryMove.
 * Scripted choices live in applyMove → phase.scriptEvent / chooseEventOption.
 */
export function runMapEvent(ctx: TileEventContext): void {
  void ctx;
}

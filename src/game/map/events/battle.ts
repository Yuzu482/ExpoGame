import type { EnterEvent, TileEventContext } from '../mapEvents';

/**
 * Compatibility hook for the tile-event dispatcher.
 * Encounter battles start through applyMove and the Grid Duel adapter.
 */
export function runBattle(
  kind: Extract<
    EnterEvent,
    'normal_battle' | 'emergency_battle' | 'fatigue_battle' | 'elite_battle' | 'boss'
  >,
  ctx: TileEventContext,
): void {
  void kind;
  void ctx;
}

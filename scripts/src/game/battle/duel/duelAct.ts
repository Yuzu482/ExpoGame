/**
 * In-map battle adapter — S1 uses 3×3 grid duel.
 * Re-exports grid act as duelAct for store compatibility.
 */

export {
  gridDuelAct as duelAct,
  type GridDuelActResult as DuelActResult,
} from '../grid/gridDuelAct';
export type { GridCommand as DuelCommand } from '../grid';

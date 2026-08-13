/** Branching run-path (Slay-the-Spire–style skeleton). */

export type PathNodeKind =
  | 'start'
  | 'battle'
  | 'elite'
  | 'event'
  | 'shop'
  | 'chest'
  | 'rest'
  | 'boss';

export type PathNode = {
  id: string;
  kind: PathNodeKind;
  /** 0 = start row, last = boss */
  row: number;
  /** Slot index within the row (left → right) */
  slot: number;
  /** Edges to the next row */
  nextIds: string[];
};

export type RunPath = {
  seed: number;
  act: number;
  nodes: PathNode[];
  /** Where the player is standing on the graph */
  currentId: string;
  completedIds: string[];
  /** Node whose encounter is in progress (null while picking) */
  activeNodeId: string | null;
};

export const PATH_NODE_LABEL: Record<PathNodeKind, string> = {
  start: '起点',
  battle: '战斗',
  elite: '精英',
  event: '事件',
  shop: '商店',
  chest: '宝箱',
  rest: '休整',
  boss: 'Boss',
};

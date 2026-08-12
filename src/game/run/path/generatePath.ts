import { mulberry32, pickInt, pickOne, type SeededRng } from './rng';
import type { PathNode, PathNodeKind, RunPath } from './types';

const MID_KINDS: PathNodeKind[] = [
  'battle',
  'battle',
  'battle',
  'elite',
  'event',
  'event',
  'shop',
  'chest',
  'rest',
];

function nodeId(row: number, slot: number): string {
  return `r${row}s${slot}`;
}

/**
 * Build one act: start → branching rooms → boss.
 * Default 5 mid rows + boss (7 rows total including start).
 */
export function generateRunPath(
  seed: number,
  options: { act?: number; midRows?: number } = {},
): RunPath {
  const act = options.act ?? 1;
  const midRows = Math.max(2, options.midRows ?? 5);
  const rng = mulberry32(seed >>> 0);
  const nodes: PathNode[] = [];

  // Row 0 — start
  const start: PathNode = {
    id: nodeId(0, 0),
    kind: 'start',
    row: 0,
    slot: 0,
    nextIds: [],
  };
  nodes.push(start);

  const rows: PathNode[][] = [[start]];

  for (let row = 1; row <= midRows; row++) {
    const count = pickInt(rng, 2, 4);
    const rowNodes: PathNode[] = [];
    for (let slot = 0; slot < count; slot++) {
      const kind = pickMidKind(rng, row, midRows);
      rowNodes.push({
        id: nodeId(row, slot),
        kind,
        row,
        slot,
        nextIds: [],
      });
    }
    rows.push(rowNodes);
    nodes.push(...rowNodes);
  }

  // Boss row
  const bossRow = midRows + 1;
  const boss: PathNode = {
    id: nodeId(bossRow, 0),
    kind: 'boss',
    row: bossRow,
    slot: 0,
    nextIds: [],
  };
  rows.push([boss]);
  nodes.push(boss);

  // Wire edges: each node → 1–2 children in next row (prefer nearby slots)
  for (let r = 0; r < rows.length - 1; r++) {
    const cur = rows[r]!;
    const nxt = rows[r + 1]!;
    for (const from of cur) {
      const targets = pickTargets(rng, from.slot, cur.length, nxt);
      from.nextIds = targets.map((n) => n.id);
    }
    // Ensure every next-row node is reachable
    for (const to of nxt) {
      const hasParent = cur.some((p) => p.nextIds.includes(to.id));
      if (!hasParent) {
        const parent = pickOne(rng, cur);
        if (!parent.nextIds.includes(to.id)) {
          parent.nextIds.push(to.id);
        }
      }
    }
  }

  return {
    seed: seed >>> 0,
    act,
    nodes,
    currentId: start.id,
    completedIds: [start.id],
    activeNodeId: null,
  };
}

function pickMidKind(
  rng: SeededRng,
  row: number,
  midRows: number,
): PathNodeKind {
  // Later rows lean harder
  if (row >= midRows - 1 && rng() < 0.35) return 'elite';
  if (row === 1 && rng() < 0.25) return 'battle';
  return pickOne(rng, MID_KINDS);
}

function pickTargets(
  rng: SeededRng,
  fromSlot: number,
  fromCount: number,
  nextRow: PathNode[],
): PathNode[] {
  if (nextRow.length === 0) return [];
  const ideal =
    nextRow.length <= 1
      ? 0
      : Math.round((fromSlot / Math.max(1, fromCount - 1)) * (nextRow.length - 1));
  const ranked = [...nextRow].sort(
    (a, b) => Math.abs(a.slot - ideal) - Math.abs(b.slot - ideal),
  );
  const n = pickInt(rng, 1, Math.min(2, ranked.length));
  return ranked.slice(0, n);
}

export function getPathNode(
  path: RunPath,
  id: string,
): PathNode | undefined {
  return path.nodes.find((n) => n.id === id);
}

/** Nodes the player may choose from the current position. */
export function availablePathNodeIds(path: RunPath): string[] {
  const cur = getPathNode(path, path.currentId);
  if (!cur) return [];
  return cur.nextIds.filter((id) => !path.completedIds.includes(id));
}

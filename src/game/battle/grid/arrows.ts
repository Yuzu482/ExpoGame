import type { ArrowDir, GridUnit } from './types';

/** Neighbor cell index in direction, or -1 if off-board. */
export function neighborCell(cell: number, dir: ArrowDir): number {
  if (cell < 0 || cell > 8) return -1;
  const row = Math.floor(cell / 3);
  const col = cell % 3;
  switch (dir) {
    case 'N':
      return row > 0 ? cell - 3 : -1;
    case 'S':
      return row < 2 ? cell + 3 : -1;
    case 'W':
      return col > 0 ? cell - 1 : -1;
    case 'E':
      return col < 2 ? cell + 1 : -1;
  }
}

export function opposite(dir: ArrowDir): ArrowDir {
  switch (dir) {
    case 'N':
      return 'S';
    case 'S':
      return 'N';
    case 'E':
      return 'W';
    case 'W':
      return 'E';
  }
}

/** Rotate arrows 90° clockwise. */
export function rotateArrows(arrows: ArrowDir[]): ArrowDir[] {
  const map: Record<ArrowDir, ArrowDir> = {
    N: 'E',
    E: 'S',
    S: 'W',
    W: 'N',
  };
  return arrows.map((a) => map[a]);
}

/**
 * Does unit at `from` point an arrow at `to`?
 */
export function pointsTo(
  from: number,
  arrows: ArrowDir[],
  to: number,
): boolean {
  for (const dir of arrows) {
    if (neighborCell(from, dir) === to) return true;
  }
  return false;
}

/** Return only arrows that have not been consumed by a chain this turn. */
export function availableArrows(unit: Pick<GridUnit, 'arrows' | 'spentArrows'>): ArrowDir[] {
  const spent = new Set(unit.spentArrows ?? []);
  return unit.arrows.filter((dir) => !spent.has(dir));
}

/** Return the active arrow directions from `from` that point at `to`. */
export function linkingArrows(
  from: number,
  unit: Pick<GridUnit, 'arrows' | 'spentArrows'>,
  to: number,
): ArrowDir[] {
  return availableArrows(unit).filter((dir) => neighborCell(from, dir) === to);
}

/**
 * Linked for chain bonus: tip cell's arrows point at follower cell,
 * and follower is occupied (caller checks).
 */
export function isArrowLinked(
  tipCell: number,
  tipArrows: ArrowDir[],
  followCell: number,
): boolean {
  return pointsTo(tipCell, tipArrows, followCell);
}

export const ARROW_GLYPH: Record<ArrowDir, string> = {
  N: '↑',
  E: '→',
  S: '↓',
  W: '←',
};

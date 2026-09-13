import { mapNodesFromBlocks, type MapData } from './mapData';
import type { BlockType } from './mapRule';

const LEGEND: Record<string, BlockType> = {
  '#': 'wall',
  '%': 'wall_ruined',
  '=': 'wall_grate',
  '*': 'wall_energy',
  '|': 'wall_pillar',
  ':': 'wall_debris',
  '^': 'cliff',
  '~': 'river',
  '.': 'road',
  e: 'entrance',
  x: 'exit',
  b: 'battle',
  l: 'elite',
  v: 'event',
  s: 'shop',
  o: 'boss',
  c: 'chest',
};

function parseLayout(layout: string, width: number, height: number): BlockType[] {
  const rows = layout
    .trim()
    .split('\n')
    .map((row) => row.trim())
    .filter(Boolean);

  if (rows.length !== height) {
    throw new Error(`demo2 map: expected ${height} rows, got ${rows.length}`);
  }

  const blocks: BlockType[] = [];
  for (let y = 0; y < height; y++) {
    const row = rows[y]!;
    if (row.length !== width) {
      throw new Error(
        `demo2 map: row ${y} length ${row.length}, expected ${width}`,
      );
    }
    for (let x = 0; x < width; x++) {
      const ch = row[x]!;
      const type = LEGEND[ch];
      if (!type) {
        throw new Error(`demo2 map: unknown char '${ch}' at (${x},${y})`);
      }
      blocks.push(type);
    }
  }
  return blocks;
}

/**
 * Second demo floor — reached via demo exit.
 * Exit returns to demo.
 */
const LAYOUT = `
^^^^^^
#e.~l^
#.%|=^
#c.*x^
^^^^^^
`;

const BLOCKS = parseLayout(LAYOUT, 6, 5);

export const DEMO_MAP_2: MapData = {
  id: 'demo2',
  name: "Ruins · Floor 2",
  width: 6,
  height: 5,
  spawn: { x: 1, y: 1 },
  blocks: BLOCKS,
  nodes: mapNodesFromBlocks(BLOCKS, 6),
  repeatable: true,
  links: { exit: 'demo' },
};

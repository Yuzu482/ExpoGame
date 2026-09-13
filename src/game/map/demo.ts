import type { BlockType } from './mapRule';
import { mapNodesFromBlocks, type MapData } from './mapData';

/**
 * Legend (one char → BlockType). Keep unambiguous.
 * # wall  % ruined  = grate  * energy  | pillar  : debris
 * ^ cliff  ~ river  . road
 * e entrance  x exit  l elite  v event  s shop  o boss  c chest
 * b battle tile retained for compact test layouts
 */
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
    throw new Error(`demo map: expected ${height} rows, got ${rows.length}`);
  }

  const blocks: BlockType[] = [];

  for (let y = 0; y < height; y++) {
    const row = rows[y];
    if (row.length !== width) {
      throw new Error(
        `demo map: row ${y} length ${row.length}, expected ${width}`,
      );
    }
    for (let x = 0; x < width; x++) {
      const ch = row[x];
      const type = LEGEND[ch];
      if (!type) {
        throw new Error(`demo map: unknown char '${ch}' at (${x},${y})`);
      }
      blocks.push(type);
    }
  }

  return blocks;
}

const WIDTH = 8;
const HEIGHT = 8;

/** Fixed 8×8 demo for movement / enter-event testing */
const LAYOUT = `
^^^^^^^^
#e...l.^
#.%#|#.^
#.~c...^
##.#*#x^
#..v.s.^
#...bo.^
^^^^^^^^
`;

const BLOCKS = parseLayout(LAYOUT, WIDTH, HEIGHT);

export const DEMO_MAP: MapData = {
  id: 'demo',
  name: "Ruins · Floor 1",
  width: WIDTH,
  height: HEIGHT,
  spawn: { x: 1, y: 1 }, // on entrance
  blocks: BLOCKS,
  nodes: mapNodesFromBlocks(BLOCKS, WIDTH),
  // Debug hub: allow re-entry. One-shot floors set repeatable: false.
  repeatable: true,
  links: { exit: 'demo2' },
  /** Beat the floor boss → journey clear after card draft. */
  clearsRunOnBoss: true,
};

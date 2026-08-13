/**
 * Generate tileable theme PNGs (no deps — Node zlib + raw PNG).
 * Usage: npx tsx scripts/gen-theme-textures.ts
 */
import { deflateSync } from 'node:zlib';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '..', 'assets', 'themes', 'yggdrasil-grove');

function crcTable() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}
const CRC = crcTable();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeB = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeB, Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function writePng(path: string, w: number, h: number, rgba: Uint8Array) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ]);
  writeFileSync(path, png);
}

function hash21(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function n2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const a = hash21(ix, iy);
  const b = hash21(ix + 1, iy);
  const c = hash21(ix, iy + 1);
  const d = hash21(ix + 1, iy + 1);
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function setPx(
  rgba: Uint8Array,
  w: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255,
) {
  const i = (y * w + x) * 4;
  rgba[i] = r;
  rgba[i + 1] = g;
  rgba[i + 2] = b;
  rgba[i + 3] = a;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function wallStone(size: number): Uint8Array {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const grit = n2(u * 8, v * 8);
      const panel = Math.min(u, 1 - u, v, 1 - v);
      const frame = panel < 0.08 ? 1 : 0;
      const inner = panel > 0.14 ? 1 : 0;
      let r = lerp(120, 185, 0.35 + grit * 0.45);
      let g = lerp(105, 168, 0.35 + grit * 0.4);
      let b = lerp(85, 138, 0.35 + grit * 0.35);
      if (!inner) {
        r *= 0.88;
        g *= 0.88;
        b *= 0.88;
      }
      if (frame) {
        r = lerp(r, 140, 0.75);
        g = lerp(g, 95, 0.75);
        b = lerp(b, 55, 0.75);
      }
      // soft leaf wash
      const leaf = n2(u * 3, v * 2);
      if (leaf > 0.72) {
        r = lerp(r, 70, 0.2);
        g = lerp(g, 130, 0.2);
        b = lerp(b, 60, 0.2);
      }
      // base moss
      if (v > 0.82) {
        const m = (v - 0.82) / 0.18;
        r = lerp(r, 85, m * 0.45);
        g = lerp(g, 130, m * 0.45);
        b = lerp(b, 60, m * 0.45);
      }
      setPx(rgba, size, x, y, r, g, b);
    }
  }
  return rgba;
}

function wallMoss(size: number): Uint8Array {
  const rgba = wallStone(size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const i = (y * size + x) * 4;
      const crack = Math.abs(u - 0.4 - 0.15 * v);
      if (crack < 0.03) {
        rgba[i] *= 0.55;
        rgba[i + 1] *= 0.55;
        rgba[i + 2] *= 0.55;
      }
      const vine = Math.abs(u - 0.18 - 0.06 * Math.sin(v * 18));
      if (vine < 0.025 && v > 0.15 && v < 0.9) {
        rgba[i] = 55;
        rgba[i + 1] = 120;
        rgba[i + 2] = 55;
      }
      const bite = u > 0.7 && v > 0.3 && v < 0.55;
      if (bite && n2(u * 10, v * 10) > 0.55) {
        rgba[i] = 35;
        rgba[i + 1] = 40;
        rgba[i + 2] = 32;
      }
      // extra moss carpet
      if (n2(u * 5, v * 5) > 0.6) {
        rgba[i] = lerp(rgba[i], 60, 0.35);
        rgba[i + 1] = lerp(rgba[i + 1], 125, 0.35);
        rgba[i + 2] = lerp(rgba[i + 2], 50, 0.35);
      }
    }
  }
  return rgba;
}

function wallWood(size: number): Uint8Array {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const grain = n2(u * 2, v * 14);
      const bar = Math.abs(((u * 4) % 1) - 0.5);
      const slot = bar > 0.18 ? 1 : 0;
      let r = lerp(90, 150, grain);
      let g = lerp(55, 100, grain);
      let b = lerp(30, 55, grain);
      if (slot) {
        r *= 0.45;
        g *= 0.45;
        b *= 0.4;
      }
      const band = Math.abs(((v * 3) % 1) - 0.5);
      if (band < 0.06) {
        r = lerp(r, 170, 0.35);
        g = lerp(g, 120, 0.35);
        b = lerp(b, 60, 0.35);
      }
      setPx(rgba, size, x, y, r, g, b);
    }
  }
  return rgba;
}

/** Soft moss / soil / leaf litter — organic, no grid. */
function floorMoss(size: number): Uint8Array {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Multi-octave noise for soil patches
      const n0 = n2(u * 3.0, v * 3.0);
      const n1 = n2(u * 7.0 + 2.1, v * 7.0 + 1.3);
      const n2f = n2(u * 14.0, v * 14.0);
      const n3 = n2(u * 28.0 + 0.5, v * 28.0);

      // Soft domains: dirt / moss / leaf
      const dirt = n0;
      const moss = n1;
      const leaf = n2f;

      // Base soil (warm brown)
      let r = lerp(72, 110, dirt);
      let g = lerp(52, 78, dirt);
      let b = lerp(32, 48, dirt);

      // Green moss carpet
      const mossAmt = smoothstep(0.35, 0.75, moss) * (0.55 + 0.45 * n3);
      r = lerp(r, lerp(55, 95, leaf), mossAmt);
      g = lerp(g, lerp(95, 145, leaf), mossAmt);
      b = lerp(b, lerp(40, 65, leaf), mossAmt);

      // Sparse dry leaf flecks
      if (n3 > 0.82 && mossAmt > 0.3) {
        r = lerp(r, 140, 0.35);
        g = lerp(g, 105, 0.35);
        b = lerp(b, 45, 0.35);
      }

      // Tiny pebbles
      if (n2f > 0.88 && dirt < 0.45) {
        r = lerp(r, 130, 0.4);
        g = lerp(g, 125, 0.4);
        b = lerp(b, 110, 0.4);
      }

      // Soft wear trails (slightly darker, not grid)
      const trail = Math.abs(n2(u * 1.6 + 3.0, v * 1.6) - 0.5);
      if (trail < 0.08) {
        const t = 1 - trail / 0.08;
        r *= 1 - 0.12 * t;
        g *= 1 - 0.1 * t;
        b *= 1 - 0.08 * t;
      }

      setPx(rgba, size, x, y, r, g, b);
    }
  }
  return rgba;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function sampleMossBase(size: number, x: number, y: number): [number, number, number] {
  const u = x / size;
  const v = y / size;
  const dirt = n2(u * 3.0, v * 3.0);
  const moss = n2(u * 7.0 + 2.1, v * 7.0 + 1.3);
  const leaf = n2(u * 14.0, v * 14.0);
  let r = lerp(72, 110, dirt);
  let g = lerp(52, 78, dirt);
  let b = lerp(32, 48, dirt);
  const mossAmt = smoothstep(0.35, 0.75, moss);
  r = lerp(r, lerp(55, 95, leaf), mossAmt);
  g = lerp(g, lerp(95, 145, leaf), mossAmt);
  b = lerp(b, lerp(40, 65, leaf), mossAmt);
  return [r, g, b];
}

function ringMask(u: number, v: number, radius: number, width: number): number {
  const d = Math.hypot(u - 0.5, v - 0.5);
  return smoothstep(width, 0, Math.abs(d - radius));
}

type NodePaint = (size: number, x: number, y: number, base: [number, number, number]) => [number, number, number];

const NODE_PAINTS: Record<string, NodePaint> = {
  entrance(size, x, y, base) {
    const u = x / size;
    const v = y / size;
    const ring = ringMask(u, v, 0.32, 0.05);
    let [r, g, b] = base;
    r = lerp(r, 70, ring * 0.7);
    g = lerp(g, 190, ring * 0.7);
    b = lerp(b, 150, ring * 0.7);
    const core = smoothstep(0.14, 0.0, Math.hypot(u - 0.5, v - 0.5));
    r = lerp(r, 180, core * 0.35);
    g = lerp(g, 220, core * 0.35);
    b = lerp(b, 200, core * 0.35);
    return [r, g, b];
  },
  exit(size, x, y, base) {
    const u = x / size;
    const v = y / size;
    const ring = ringMask(u, v, 0.32, 0.05);
    let [r, g, b] = base;
    r = lerp(r, 140, ring * 0.65);
    g = lerp(g, 100, ring * 0.65);
    b = lerp(b, 190, ring * 0.65);
    return [r, g, b];
  },
  battle(size, x, y, base) {
    const u = x / size;
    const v = y / size;
    let [r, g, b] = base;
    r = lerp(r, 150, 0.35);
    g = lerp(g, 55, 0.35);
    b = lerp(b, 45, 0.35);
    const crack = smoothstep(0.03, 0, Math.abs(v - 0.4 - 0.15 * Math.sin(u * 14)));
    r = lerp(r, 40, crack * 0.55);
    g = lerp(g, 30, crack * 0.55);
    b = lerp(b, 25, crack * 0.55);
    return [r, g, b];
  },
  event(size, x, y, base) {
    const u = x / size;
    const v = y / size;
    let [r, g, b] = base;
    const ring = ringMask(u, v, 0.3, 0.04);
    const rune = smoothstep(0.02, 0, Math.abs((u + v) % 0.2 - 0.1)) * smoothstep(0.45, 0.2, Math.hypot(u - 0.5, v - 0.5));
    r = lerp(r, 90, ring * 0.55);
    g = lerp(g, 180, ring * 0.55);
    b = lerp(b, 210, ring * 0.55);
    r = lerp(r, 200, rune * 0.45);
    g = lerp(g, 230, rune * 0.45);
    b = lerp(b, 255, rune * 0.45);
    return [r, g, b];
  },
  shop(size, x, y, base) {
    const u = x / size;
    const v = y / size;
    const plank = Math.floor(v * 5) / 5;
    const grain = n2(u * 2, plank * 8);
    let r = lerp(110, 160, grain);
    let g = lerp(70, 110, grain);
    let b = lerp(35, 55, grain);
    const seam = smoothstep(0.03, 0, Math.abs((v * 5) % 1 - 0.5));
    r = lerp(r, 60, seam * 0.5);
    g = lerp(g, 40, seam * 0.5);
    b = lerp(b, 20, seam * 0.5);
    // keep a bit of moss at corners
    const edge = Math.min(u, 1 - u, v, 1 - v);
    if (edge < 0.12) {
      const t = 1 - edge / 0.12;
      r = lerp(r, base[0], t * 0.45);
      g = lerp(g, base[1], t * 0.45);
      b = lerp(b, base[2], t * 0.45);
    }
    return [r, g, b];
  },
  boss(size, x, y, base) {
    const u = x / size;
    const v = y / size;
    let [r, g, b] = base;
    r = lerp(r, 55, 0.4);
    g = lerp(g, 40, 0.4);
    b = lerp(b, 60, 0.4);
    const ring = ringMask(u, v, 0.34, 0.045);
    r = lerp(r, 160, ring * 0.7);
    g = lerp(g, 70, ring * 0.7);
    b = lerp(b, 190, ring * 0.7);
    return [r, g, b];
  },
  chest(size, x, y, base) {
    const u = x / size;
    const v = y / size;
    let [r, g, b] = base;
    const frame = 1 - smoothstep(0.06, 0.14, Math.min(u, 1 - u, v, 1 - v));
    r = lerp(r, 210, frame * 0.65);
    g = lerp(g, 170, frame * 0.65);
    b = lerp(b, 60, frame * 0.65);
    const lid = smoothstep(0.08, 0, Math.abs(v - 0.42));
    r = lerp(r, 180, lid * 0.35);
    g = lerp(g, 140, lid * 0.35);
    b = lerp(b, 40, lid * 0.35);
    return [r, g, b];
  },
  river(size, x, y, _base) {
    const u = x / size;
    const v = y / size;
    const wave = 0.5 + 0.5 * Math.sin(u * 14 + v * 6);
    let r = lerp(55, 120, wave);
    let g = lerp(110, 175, wave);
    let b = lerp(120, 170, wave);
    const edge = Math.min(u, 1 - u, v, 1 - v);
    const foam = 1 - smoothstep(0.04, 0.16, edge);
    r = lerp(r, 210, foam * 0.45);
    g = lerp(g, 230, foam * 0.45);
    b = lerp(b, 220, foam * 0.45);
    return [r, g, b];
  },
};

function paintNode(kind: string, size: number): Uint8Array {
  const paint = NODE_PAINTS[kind];
  if (!paint) throw new Error(`Unknown node ${kind}`);
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const base = sampleMossBase(size, x, y);
      const [r, g, b] = paint(size, x, y, base);
      setPx(rgba, size, x, y, r, g, b);
    }
  }
  return rgba;
}

function packAtlas(
  cells: Uint8Array[],
  cellSize: number,
  cols: number,
  rows: number,
): Uint8Array {
  const aw = cols * cellSize;
  const ah = rows * cellSize;
  const out = new Uint8Array(aw * ah * 4);
  for (let i = 0; i < cells.length; i++) {
    const cx = i % cols;
    const cy = Math.floor(i / cols);
    const src = cells[i]!;
    for (let y = 0; y < cellSize; y++) {
      for (let x = 0; x < cellSize; x++) {
        const si = (y * cellSize + x) * 4;
        const dx = cx * cellSize + x;
        const dy = cy * cellSize + y;
        const di = (dy * aw + dx) * 4;
        out[di] = src[si]!;
        out[di + 1] = src[si + 1]!;
        out[di + 2] = src[si + 2]!;
        out[di + 3] = src[si + 3] ?? 255;
      }
    }
  }
  return out;
}

const NODE_KEYS = [
  'entrance',
  'exit',
  'battle',
  'event',
  'shop',
  'boss',
  'chest',
  'river',
] as const;

mkdirSync(OUT, { recursive: true });
mkdirSync(join(OUT, 'nodes'), { recursive: true });
const S = 256;
writePng(join(OUT, 'wall_stone.png'), S, S, wallStone(S));
writePng(join(OUT, 'wall_moss.png'), S, S, wallMoss(S));
writePng(join(OUT, 'wall_wood.png'), S, S, wallWood(S));
writePng(join(OUT, 'floor_moss.png'), S, S, floorMoss(S));

const CELL = 128;
const nodeCells: Uint8Array[] = [];
for (const key of NODE_KEYS) {
  const full = paintNode(key, S);
  // Downsample 256 → 128 for atlas density
  const cell = new Uint8Array(CELL * CELL * 4);
  for (let y = 0; y < CELL; y++) {
    for (let x = 0; x < CELL; x++) {
      const sx = Math.floor((x + 0.5) * (S / CELL));
      const sy = Math.floor((y + 0.5) * (S / CELL));
      const si = (sy * S + sx) * 4;
      const di = (y * CELL + x) * 4;
      cell[di] = full[si]!;
      cell[di + 1] = full[si + 1]!;
      cell[di + 2] = full[si + 2]!;
      cell[di + 3] = 255;
    }
  }
  writePng(join(OUT, 'nodes', `${key}.png`), S, S, full);
  nodeCells.push(cell);
}
const atlas = packAtlas(nodeCells, CELL, 4, 2);
writePng(join(OUT, 'nodes_atlas.png'), 4 * CELL, 2 * CELL, atlas);

/** Vertical map props (RGBA with transparency) — clear FP silhouettes. */
function paintProp(kind: string, size: number): Uint8Array {
  const rgba = new Uint8Array(size * size * 4);
  for (let i = 0; i < rgba.length; i += 4) rgba[i + 3] = 0;

  const cx = size * 0.5;
  const put = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const xi = x | 0;
    const yi = y | 0;
    const i = (yi * size + xi) * 4;
    const srcA = a / 255;
    const dstA = rgba[i + 3]! / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0.001) return;
    rgba[i] = Math.round(
      (r * srcA + rgba[i]! * dstA * (1 - srcA)) / outA,
    );
    rgba[i + 1] = Math.round(
      (g * srcA + rgba[i + 1]! * dstA * (1 - srcA)) / outA,
    );
    rgba[i + 2] = Math.round(
      (b * srcA + rgba[i + 2]! * dstA * (1 - srcA)) / outA,
    );
    rgba[i + 3] = Math.round(outA * 255);
  };
  const fillEll = (
    ex: number,
    ey: number,
    rx: number,
    ry: number,
    r: number,
    g: number,
    b: number,
    a = 255,
  ) => {
    for (let y = Math.floor(ey - ry); y <= ey + ry; y++) {
      for (let x = Math.floor(ex - rx); x <= ex + rx; x++) {
        const nx = (x - ex) / Math.max(rx, 0.001);
        const ny = (y - ey) / Math.max(ry, 0.001);
        if (nx * nx + ny * ny <= 1) put(x, y, r, g, b, a);
      }
    }
  };
  const fillRect = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    g: number,
    b: number,
    a = 255,
  ) => {
    const xa = Math.min(x0, x1) | 0;
    const xb = Math.max(x0, x1) | 0;
    const ya = Math.min(y0, y1) | 0;
    const yb = Math.max(y0, y1) | 0;
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) put(x, y, r, g, b, a);
    }
  };
  const fillTrap = (
    topY: number,
    botY: number,
    topW: number,
    botW: number,
    r: number,
    g: number,
    b: number,
    a = 255,
  ) => {
    for (let y = topY | 0; y <= (botY | 0); y++) {
      const t = (y - topY) / Math.max(botY - topY, 1);
      const half = (topW * (1 - t) + botW * t) * 0.5;
      fillRect(cx - half, y, cx + half, y, r, g, b, a);
    }
  };

  // y=0 top of image; feet near bottom (high y)
  if (kind === 'entrance') {
    // Stone arch doorway
    fillRect(size * 0.14, size * 0.18, size * 0.28, size * 0.94, 110, 100, 85);
    fillRect(size * 0.72, size * 0.18, size * 0.86, size * 0.94, 110, 100, 85);
    fillTrap(size * 0.1, size * 0.28, size * 0.78, size * 0.72, 95, 88, 72);
    fillEll(cx, size * 0.28, size * 0.32, size * 0.16, 95, 88, 72);
    fillRect(size * 0.3, size * 0.28, size * 0.7, size * 0.92, 40, 70, 65, 200);
    fillRect(size * 0.34, size * 0.34, size * 0.66, size * 0.9, 55, 140, 120, 140);
    fillRect(size * 0.12, size * 0.88, size * 0.88, size * 0.96, 70, 62, 50);
  } else if (kind === 'exit') {
    fillRect(size * 0.16, size * 0.2, size * 0.3, size * 0.94, 80, 70, 100);
    fillRect(size * 0.7, size * 0.2, size * 0.84, size * 0.94, 80, 70, 100);
    fillTrap(size * 0.12, size * 0.3, size * 0.74, size * 0.68, 70, 58, 90);
    fillEll(cx, size * 0.3, size * 0.3, size * 0.15, 70, 58, 90);
    fillRect(size * 0.32, size * 0.3, size * 0.68, size * 0.92, 30, 20, 45, 220);
    fillEll(cx, size * 0.55, size * 0.12, size * 0.22, 140, 100, 200, 160);
    fillRect(size * 0.14, size * 0.88, size * 0.86, size * 0.96, 55, 45, 70);
  } else if (kind === 'battle') {
    // Broken banner + spear
    fillRect(cx - 3, size * 0.12, cx + 3, size * 0.9, 90, 70, 50);
    fillTrap(size * 0.14, size * 0.55, size * 0.55, size * 0.42, 160, 45, 40);
    fillRect(size * 0.28, size * 0.18, size * 0.72, size * 0.22, 130, 35, 30);
    fillEll(cx, size * 0.12, size * 0.05, size * 0.05, 180, 160, 120);
    fillTrap(size * 0.72, size * 0.95, size * 0.35, size * 0.55, 60, 50, 42);
  } else if (kind === 'event') {
    // Standing rune stone
    fillTrap(size * 0.18, size * 0.88, size * 0.38, size * 0.52, 70, 85, 105);
    fillEll(cx, size * 0.38, size * 0.1, size * 0.14, 160, 220, 255, 200);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
      fillEll(
        cx + Math.cos(ang) * size * 0.16,
        size * 0.4 + Math.sin(ang) * size * 0.14,
        size * 0.03,
        size * 0.03,
        190,
        230,
        255,
        220,
      );
    }
    fillTrap(size * 0.82, size * 0.96, size * 0.55, size * 0.7, 55, 50, 45);
  } else if (kind === 'shop') {
    // Awning stall
    fillTrap(size * 0.22, size * 0.4, size * 0.78, size * 0.7, 180, 120, 55);
    fillRect(size * 0.22, size * 0.38, size * 0.78, size * 0.88, 130, 95, 55);
    fillRect(size * 0.18, size * 0.2, size * 0.24, size * 0.9, 100, 75, 45);
    fillRect(size * 0.76, size * 0.2, size * 0.82, size * 0.9, 100, 75, 45);
    fillRect(size * 0.36, size * 0.5, size * 0.64, size * 0.78, 35, 28, 22);
    fillEll(cx, size * 0.18, size * 0.07, size * 0.07, 220, 180, 60);
    fillRect(size * 0.16, size * 0.88, size * 0.84, size * 0.96, 70, 55, 40);
  } else if (kind === 'boss') {
    // Wide totem / idol
    fillTrap(size * 0.08, size * 0.35, size * 0.55, size * 0.7, 55, 40, 65);
    fillEll(cx, size * 0.28, size * 0.22, size * 0.18, 45, 32, 55);
    fillEll(cx - size * 0.08, size * 0.26, size * 0.04, size * 0.05, 200, 80, 220);
    fillEll(cx + size * 0.08, size * 0.26, size * 0.04, size * 0.05, 200, 80, 220);
    fillTrap(size * 0.32, size * 0.78, size * 0.48, size * 0.62, 50, 35, 58);
    fillTrap(size * 0.72, size * 0.96, size * 0.7, size * 0.9, 40, 30, 45);
    fillRect(size * 0.35, size * 0.45, size * 0.65, size * 0.55, 160, 70, 180, 180);
  } else if (kind === 'chest') {
    fillRect(size * 0.2, size * 0.48, size * 0.8, size * 0.86, 165, 115, 40);
    fillTrap(size * 0.34, size * 0.52, size * 0.68, size * 0.62, 195, 145, 55);
    fillRect(size * 0.18, size * 0.5, size * 0.82, size * 0.58, 210, 160, 60);
    fillEll(cx, size * 0.62, size * 0.05, size * 0.05, 240, 210, 80);
    fillRect(size * 0.22, size * 0.84, size * 0.78, size * 0.92, 90, 65, 30);
    fillRect(size * 0.48, size * 0.52, size * 0.52, size * 0.84, 120, 90, 35);
  } else if (kind === 'river') {
    fillEll(cx, size * 0.72, size * 0.42, size * 0.12, 100, 160, 175, 170);
    fillEll(cx, size * 0.68, size * 0.28, size * 0.06, 160, 210, 220, 120);
  }
  return rgba;
}

mkdirSync(join(OUT, 'props'), { recursive: true });
const propCells: Uint8Array[] = [];
for (const key of NODE_KEYS) {
  const full = paintProp(key, S);
  const cell = new Uint8Array(CELL * CELL * 4);
  for (let y = 0; y < CELL; y++) {
    for (let x = 0; x < CELL; x++) {
      const sx = Math.floor((x + 0.5) * (S / CELL));
      const sy = Math.floor((y + 0.5) * (S / CELL));
      const si = (sy * S + sx) * 4;
      const di = (y * CELL + x) * 4;
      cell[di] = full[si]!;
      cell[di + 1] = full[si + 1]!;
      cell[di + 2] = full[si + 2]!;
      cell[di + 3] = full[si + 3]!;
    }
  }
  writePng(join(OUT, 'props', `${key}.png`), S, S, full);
  propCells.push(cell);
}
const propAtlas = packAtlas(propCells, CELL, 4, 2);
writePng(join(OUT, 'props_atlas.png'), 4 * CELL, 2 * CELL, propAtlas);

const SRC_OUT = join(__dirname, '..', 'src', 'assets', 'themes', 'yggdrasil-grove');
mkdirSync(SRC_OUT, { recursive: true });
for (const name of [
  'wall_stone.png',
  'wall_moss.png',
  'wall_wood.png',
  'floor_moss.png',
  'nodes_atlas.png',
  'props_atlas.png',
]) {
  copyFileSync(join(OUT, name), join(SRC_OUT, name));
}
console.log('Wrote theme + node + prop textures to', OUT);
console.log('Synced runtime copies to', SRC_OUT);

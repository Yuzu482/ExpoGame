/**
 * Generate stone-ruins map-prop atlas — 4 faces × 8 kinds.
 * Layout: columns = face (front/right/back/left), rows = kind.
 * Usage: npx tsx scripts/gen-stone-ruins-props.ts
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '..', 'src', 'assets', 'themes', 'stone-ruins');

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
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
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
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array()),
  ]);
  writeFileSync(path, png);
}

function packAtlas(cells: Uint8Array[], cell: number, cols: number, rows: number) {
  const w = cols * cell;
  const h = rows * cell;
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < cells.length; i++) {
    const sx = (i % cols) * cell;
    const sy = Math.floor(i / cols) * cell;
    const src = cells[i]!;
    for (let y = 0; y < cell; y++) {
      for (let x = 0; x < cell; x++) {
        const si = (y * cell + x) * 4;
        const di = ((sy + y) * w + (sx + x)) * 4;
        out[di] = src[si]!;
        out[di + 1] = src[si + 1]!;
        out[di + 2] = src[si + 2]!;
        out[di + 3] = src[si + 3]!;
      }
    }
  }
  return out;
}

function flipH(src: Uint8Array, size: number): Uint8Array {
  const out = new Uint8Array(src.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const si = (y * size + x) * 4;
      const di = (y * size + (size - 1 - x)) * 4;
      out[di] = src[si]!;
      out[di + 1] = src[si + 1]!;
      out[di + 2] = src[si + 2]!;
      out[di + 3] = src[si + 3]!;
    }
  }
  return out;
}

/** Squeeze toward center X for side profile (face 1/3). */
function squashX(src: Uint8Array, size: number, scale: number): Uint8Array {
  const out = new Uint8Array(src.length);
  const cx = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const srcX = Math.round(cx + (x - cx) / scale);
      if (srcX < 0 || srcX >= size) continue;
      const si = (y * size + srcX) * 4;
      const di = (y * size + x) * 4;
      out[di] = src[si]!;
      out[di + 1] = src[si + 1]!;
      out[di + 2] = src[si + 2]!;
      out[di + 3] = src[si + 3]!;
    }
  }
  return out;
}

const KEYS = [
  'entrance',
  'exit',
  'battle',
  'event',
  'shop',
  'boss',
  'chest',
  'river',
] as const;

/** face: 0 front · 1 right · 2 back · 3 left */
function paintProp(kind: string, face: number, size: number): Uint8Array {
  const rgba = new Uint8Array(size * size * 4);
  const cx = size * 0.5;
  const put = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = ((y | 0) * size + (x | 0)) * 4;
    const srcA = a / 255;
    const dstA = rgba[i + 3]! / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0.001) return;
    rgba[i] = Math.round((r * srcA + rgba[i]! * dstA * (1 - srcA)) / outA);
    rgba[i + 1] = Math.round((g * srcA + rgba[i + 1]! * dstA * (1 - srcA)) / outA);
    rgba[i + 2] = Math.round((b * srcA + rgba[i + 2]! * dstA * (1 - srcA)) / outA);
    rgba[i + 3] = Math.round(outA * 255);
  };
  const fillEll = (
    ex: number, ey: number, rx: number, ry: number,
    r: number, g: number, b: number, a = 255,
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
    x0: number, y0: number, x1: number, y1: number,
    r: number, g: number, b: number, a = 255,
  ) => {
    for (let y = Math.min(y0, y1) | 0; y <= (Math.max(y0, y1) | 0); y++) {
      for (let x = Math.min(x0, x1) | 0; x <= (Math.max(x0, x1) | 0); x++) {
        put(x, y, r, g, b, a);
      }
    }
  };
  const fillTrap = (
    topY: number, botY: number, topW: number, botW: number,
    r: number, g: number, b: number, a = 255,
  ) => {
    for (let y = topY | 0; y <= (botY | 0); y++) {
      const t = (y - topY) / Math.max(botY - topY, 1);
      const half = (topW * (1 - t) + botW * t) * 0.5;
      fillRect(cx - half, y, cx + half, y, r, g, b, a);
    }
  };
  const fillTri = (
    ax: number, ay: number, bx: number, by: number, cx0: number, cy: number,
    r: number, g: number, b: number, a = 255,
  ) => {
    const minY = Math.floor(Math.min(ay, by, cy));
    const maxY = Math.ceil(Math.max(ay, by, cy));
    for (let y = minY; y <= maxY; y++) {
      const xs: number[] = [];
      for (const [x0, y0, x1, y1] of [[ax, ay, bx, by], [bx, by, cx0, cy], [cx0, cy, ax, ay]]) {
        if ((y0 <= y && y < y1) || (y1 <= y && y < y0)) {
          xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
        }
      }
      if (xs.length >= 2) fillRect(Math.min(...xs), y, Math.max(...xs), y, r, g, b, a);
    }
  };

  const stone = [92, 84, 72] as const;
  const stoneD = [58, 52, 44] as const;
  const stoneL = [120, 110, 96] as const;
  const iron = [70, 62, 58] as const;
  const isBack = face === 2;
  const isSide = face === 1 || face === 3;
  const isDetailedSide = isSide && (kind === 'chest' || kind === 'shop' || kind === 'entrance');

  if (kind === 'entrance') {
    if (isSide) {
      fillRect(size * 0.26, size * 0.18, size * 0.42, size * 0.9, ...stoneD);
      fillRect(size * 0.58, size * 0.2, size * 0.74, size * 0.9, ...stone);
      fillRect(size * 0.42, size * 0.2, size * 0.58, size * 0.9, 28, 30, 27, 255);
      fillTrap(size * 0.08, size * 0.26, size * 0.78, size * 0.62, stoneL[0], stoneL[1], stoneL[2]);
      fillRect(size * 0.2, size * 0.88, size * 0.8, size * 0.96, ...stoneD);
    } else if (isBack) {
      fillRect(size * 0.12, size * 0.16, size * 0.26, size * 0.94, ...stoneD);
      fillRect(size * 0.74, size * 0.16, size * 0.88, size * 0.94, ...stoneD);
      fillTrap(size * 0.08, size * 0.26, size * 0.82, size * 0.76, stone[0], stone[1], stone[2]);
      fillRect(size * 0.28, size * 0.26, size * 0.72, size * 0.92, 28, 34, 32, 230);
      fillRect(size * 0.1, size * 0.88, size * 0.9, size * 0.96, ...stoneD);
    } else {
      fillRect(size * 0.12, size * 0.16, size * 0.26, size * 0.94, ...stone);
      fillRect(size * 0.74, size * 0.16, size * 0.88, size * 0.94, ...stone);
      fillTrap(size * 0.08, size * 0.26, size * 0.82, size * 0.76, stoneL[0], stoneL[1], stoneL[2]);
      fillEll(cx, size * 0.26, size * 0.34, size * 0.15, stoneL[0], stoneL[1], stoneL[2]);
      fillRect(size * 0.28, size * 0.26, size * 0.72, size * 0.92, 36, 48, 46, 210);
      fillRect(size * 0.32, size * 0.32, size * 0.68, size * 0.9, 70, 110, 100, 130);
      fillRect(size * 0.1, size * 0.88, size * 0.9, size * 0.96, ...stoneD);
    }
  } else if (kind === 'exit') {
    if (isSide) {
      fillRect(size * 0.4, size * 0.18, size * 0.6, size * 0.94, 68, 58, 78);
      fillRect(size * 0.36, size * 0.1, size * 0.64, size * 0.24, 58, 48, 68);
      fillRect(size * 0.34, size * 0.88, size * 0.66, size * 0.96, 48, 40, 55);
    } else if (isBack) {
      fillRect(size * 0.14, size * 0.18, size * 0.28, size * 0.94, 58, 50, 68);
      fillRect(size * 0.72, size * 0.18, size * 0.86, size * 0.94, 58, 50, 68);
      fillTrap(size * 0.1, size * 0.28, size * 0.78, size * 0.7, 48, 40, 58);
      fillRect(size * 0.3, size * 0.28, size * 0.7, size * 0.92, 22, 18, 30, 240);
      fillRect(size * 0.12, size * 0.88, size * 0.88, size * 0.96, 48, 40, 55);
    } else {
      fillRect(size * 0.14, size * 0.18, size * 0.28, size * 0.94, 78, 70, 88);
      fillRect(size * 0.72, size * 0.18, size * 0.86, size * 0.94, 78, 70, 88);
      fillTrap(size * 0.1, size * 0.28, size * 0.78, size * 0.7, 68, 58, 78);
      fillEll(cx, size * 0.28, size * 0.32, size * 0.14, 68, 58, 78);
      fillRect(size * 0.3, size * 0.28, size * 0.7, size * 0.92, 28, 22, 38, 230);
      fillEll(cx, size * 0.55, size * 0.1, size * 0.2, 120, 100, 150, 140);
      fillRect(size * 0.12, size * 0.88, size * 0.88, size * 0.96, 48, 40, 55);
    }
  } else if (kind === 'battle') {
    if (isSide) {
      fillRect(cx - 3, size * 0.1, cx + 3, size * 0.9, ...iron);
      fillTrap(size * 0.14, size * 0.55, size * 0.28, size * 0.2, 100, 48, 42);
      fillTrap(size * 0.7, size * 0.95, size * 0.22, size * 0.36, ...stoneD);
    } else if (isBack) {
      fillRect(cx - 4, size * 0.1, cx + 4, size * 0.9, 50, 44, 42);
      fillTrap(size * 0.12, size * 0.52, size * 0.5, size * 0.34, 90, 42, 38);
      fillTrap(size * 0.7, size * 0.95, size * 0.32, size * 0.52, ...stoneD);
    } else {
      fillRect(cx - 4, size * 0.1, cx + 4, size * 0.9, ...iron);
      fillTrap(size * 0.12, size * 0.52, size * 0.58, size * 0.4, 120, 55, 48);
      fillRect(size * 0.26, size * 0.16, size * 0.74, size * 0.22, 100, 48, 42);
      fillEll(cx, size * 0.1, size * 0.05, size * 0.05, stoneL[0], stoneL[1], stoneL[2]);
      fillTrap(size * 0.7, size * 0.95, size * 0.32, size * 0.52, ...stoneD);
    }
  } else if (kind === 'event') {
    if (isSide) {
      fillTrap(size * 0.16, size * 0.88, size * 0.22, size * 0.3, ...stone);
      fillEll(cx, size * 0.36, size * 0.05, size * 0.12, 120, 150, 155, 180);
      fillTrap(size * 0.82, size * 0.96, size * 0.36, size * 0.48, ...stoneD);
    } else if (isBack) {
      fillTrap(size * 0.16, size * 0.88, size * 0.36, size * 0.5, ...stoneD);
      fillEll(cx, size * 0.36, size * 0.09, size * 0.12, 100, 120, 125, 160);
      fillTrap(size * 0.82, size * 0.96, size * 0.52, size * 0.68, ...stoneD);
    } else {
      fillTrap(size * 0.16, size * 0.88, size * 0.36, size * 0.5, ...stone);
      fillEll(cx, size * 0.36, size * 0.09, size * 0.12, 140, 170, 175, 190);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
        fillEll(
          cx + Math.cos(ang) * size * 0.15,
          size * 0.38 + Math.sin(ang) * size * 0.13,
          size * 0.028,
          size * 0.028,
          160, 185, 180, 210,
        );
      }
      fillTrap(size * 0.82, size * 0.96, size * 0.52, size * 0.68, ...stoneD);
    }
  } else if (kind === 'shop') {
    if (isSide) {
      fillRect(size * 0.48, size * 0.34, size * 0.56, size * 0.9, ...stone);
      fillTri(size * 0.2, size * 0.22, size * 0.8, size * 0.22, size * 0.56, size * 0.42, 140, 105, 65);
      fillRect(size * 0.2, size * 0.42, size * 0.56, size * 0.5, 105, 76, 45);
      fillRect(size * 0.24, size * 0.5, size * 0.64, size * 0.7, ...stoneD);
      fillRect(size * 0.2, size * 0.68, size * 0.7, size * 0.78, 78, 62, 42);
      fillRect(size * 0.22, size * 0.84, size * 0.78, size * 0.94, ...stoneD);
    } else if (isBack) {
      fillTrap(size * 0.2, size * 0.38, size * 0.8, size * 0.68, 120, 90, 55);
      fillRect(size * 0.2, size * 0.36, size * 0.8, size * 0.88, ...stoneD);
      fillRect(size * 0.16, size * 0.18, size * 0.24, size * 0.9, ...stoneD);
      fillRect(size * 0.76, size * 0.18, size * 0.84, size * 0.9, ...stoneD);
      fillRect(size * 0.14, size * 0.88, size * 0.86, size * 0.96, ...stoneD);
    } else {
      fillTrap(size * 0.2, size * 0.38, size * 0.8, size * 0.68, 150, 115, 70);
      fillRect(size * 0.2, size * 0.36, size * 0.8, size * 0.88, ...stone);
      fillRect(size * 0.16, size * 0.18, size * 0.24, size * 0.9, ...stoneD);
      fillRect(size * 0.76, size * 0.18, size * 0.84, size * 0.9, ...stoneD);
      fillRect(size * 0.34, size * 0.48, size * 0.66, size * 0.78, 32, 28, 24);
      fillEll(cx, size * 0.16, size * 0.06, size * 0.06, 190, 160, 80);
      fillRect(size * 0.14, size * 0.88, size * 0.86, size * 0.96, ...stoneD);
    }
  } else if (kind === 'boss') {
    if (isSide) {
      fillTrap(size * 0.06, size * 0.34, size * 0.28, size * 0.4, 48, 42, 52);
      fillTrap(size * 0.3, size * 0.76, size * 0.28, size * 0.36, ...stoneD);
      fillTrap(size * 0.7, size * 0.96, size * 0.4, size * 0.52, 40, 36, 40);
    } else if (isBack) {
      fillTrap(size * 0.06, size * 0.34, size * 0.52, size * 0.72, 40, 36, 44);
      fillEll(cx, size * 0.26, size * 0.2, size * 0.16, 36, 32, 40);
      fillTrap(size * 0.3, size * 0.76, size * 0.46, size * 0.6, ...stoneD);
      fillTrap(size * 0.7, size * 0.96, size * 0.72, size * 0.88, 34, 30, 34);
    } else {
      fillTrap(size * 0.06, size * 0.34, size * 0.52, size * 0.72, 55, 48, 58);
      fillEll(cx, size * 0.26, size * 0.2, size * 0.16, 48, 42, 52);
      fillEll(cx - size * 0.07, size * 0.24, size * 0.035, size * 0.04, 160, 90, 100, 200);
      fillEll(cx + size * 0.07, size * 0.24, size * 0.035, size * 0.04, 160, 90, 100, 200);
      fillTrap(size * 0.3, size * 0.76, size * 0.46, size * 0.6, ...stoneD);
      fillTrap(size * 0.7, size * 0.96, size * 0.72, size * 0.88, 40, 36, 40);
      fillRect(size * 0.34, size * 0.44, size * 0.66, size * 0.54, 130, 70, 80, 170);
    }
  } else if (kind === 'chest') {
    if (isSide) {
      fillRect(size * 0.22, size * 0.5, size * 0.78, size * 0.84, 130, 98, 50);
      fillEll(size * 0.5, size * 0.5, size * 0.3, size * 0.18, 150, 115, 60);
      fillRect(size * 0.2, size * 0.5, size * 0.8, size * 0.58, 165, 125, 65);
      fillRect(size * 0.2, size * 0.56, size * 0.8, size * 0.6, 92, 67, 35);
      fillRect(size * 0.22, size * 0.84, size * 0.78, size * 0.92, ...stoneD);
    } else if (isBack) {
      fillRect(size * 0.18, size * 0.48, size * 0.82, size * 0.86, 110, 82, 42);
      fillTrap(size * 0.32, size * 0.5, size * 0.7, size * 0.62, 130, 100, 50);
      fillRect(size * 0.2, size * 0.84, size * 0.8, size * 0.92, ...stoneD);
    } else {
      fillRect(size * 0.18, size * 0.48, size * 0.82, size * 0.86, 140, 105, 55);
      fillTrap(size * 0.32, size * 0.5, size * 0.7, size * 0.62, 165, 125, 65);
      fillRect(size * 0.16, size * 0.48, size * 0.84, size * 0.56, 175, 135, 70);
      fillEll(cx, size * 0.62, size * 0.045, size * 0.045, 200, 175, 90);
      fillRect(size * 0.2, size * 0.84, size * 0.8, size * 0.92, ...stoneD);
      fillRect(size * 0.48, size * 0.5, size * 0.52, size * 0.84, 100, 80, 40);
    }
  } else if (kind === 'river') {
    fillEll(cx, size * 0.72, size * 0.4, size * 0.11, 90, 130, 140, 160);
    fillEll(cx, size * 0.68, size * 0.26, size * 0.05, 140, 175, 180, 110);
  }

  if (isSide && isDetailedSide) return face === 3 ? flipH(rgba, size) : rgba;
  if (face === 1) return squashX(rgba, size, 0.78);
  if (face === 3) return squashX(flipH(rgba, size), size, 0.78);
  return rgba;
}

function downscale(full: Uint8Array, S: number, CELL: number): Uint8Array {
  if (S % CELL !== 0) throw new Error(`Expected integer downscale ratio, got ${S}/${CELL}`);
  const ratio = S / CELL;
  const cell = new Uint8Array(CELL * CELL * 4);
  for (let y = 0; y < CELL; y++) {
    for (let x = 0; x < CELL; x++) {
      const di = (y * CELL + x) * 4;
      let sumA = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      for (let oy = 0; oy < ratio; oy++) {
        for (let ox = 0; ox < ratio; ox++) {
          const si = ((y * ratio + oy) * S + x * ratio + ox) * 4;
          const a = full[si + 3]!;
          sumA += a;
          sumR += full[si]! * a;
          sumG += full[si + 1]! * a;
          sumB += full[si + 2]! * a;
        }
      }
      const samples = ratio * ratio;
      cell[di] = sumA === 0 ? 0 : Math.round(sumR / sumA);
      cell[di + 1] = sumA === 0 ? 0 : Math.round(sumG / sumA);
      cell[di + 2] = sumA === 0 ? 0 : Math.round(sumB / sumA);
      cell[di + 3] = Math.round(sumA / samples);
    }
  }
  return cell;
}

mkdirSync(OUT, { recursive: true });
const S = 512;
const CELL = 128;
const FACES = 4;
const propCells: Uint8Array[] = [];
for (const key of KEYS) {
  for (let face = 0; face < FACES; face++) {
    propCells.push(downscale(paintProp(key, face, S), S, CELL));
  }
}
const atlas = packAtlas(propCells, CELL, FACES, KEYS.length);
writePng(join(OUT, 'props_atlas.png'), FACES * CELL, KEYS.length * CELL, atlas);
console.log('Wrote', join(OUT, 'props_atlas.png'), `${FACES}x${KEYS.length} faces`);

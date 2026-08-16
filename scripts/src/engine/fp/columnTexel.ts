import type { RayHit } from './raycast';
import { WALL_ACCENT } from './wallAccent';

/**
 * Per-column GPU storage: **RGBA8** (8 bit / channel), 1×N texture, NEAREST sample.
 *
 * | Channel | Bits | Meaning |
 * |---------|------|---------|
 * | R | 8 | wall distance / DIST_PACK_MAX ∈ [0,1] |
 * | G | 8 | wallU ∈ [0,1] (horizontal UV) |
 * | B | 8 | shade ∈ [0,1] (distance + side) |
 * | A | 8 | `(mat<<4)|(accent<<1)|side` |
 *
 * Shader derives wall half-height from distance (no CPU half-cap → no near FOV pop).
 * Floor cast uses the same packed distance for occlusion.
 */

export const COLUMN_TEXEL_BIT_DEPTH = 8 as const;
export const COLUMN_TEXEL_CHANNELS = 4 as const;
/** Projection scale: halfH ≈ COLUMN_DIST_SCALE / dist (plain walls). */
export const COLUMN_DIST_SCALE = 0.85;
/** R channel packs dist in [0, this]. */
export const COLUMN_DIST_PACK_MAX = 16;
/**
 * Soft near plane (cells). Prevents 1/dist blow-up when grazing / cornering
 * walls — the usual “FOV stretches when hugging a wall” artifact.
 */
export const FP_NEAR_CLIP = 0.28;

export type ColumnTexelPack = {
  width: number;
  height: number;
  data: Uint8Array;
  bitDepth: typeof COLUMN_TEXEL_BIT_DEPTH;
  format: 'RGBA8';
};

/** All partition walls share full height — silhouettes / debris piles are shade-only. */
export function materialDistScale(_material: number): number {
  return COLUMN_DIST_SCALE;
}

/** Wall strip half-height in UV (mid±half). No artificial cap. */
export function wallHalfFromDist(dist: number, material: number): number {
  const scale = materialDistScale(material);
  return scale / Math.max(dist, FP_NEAR_CLIP);
}

function wallShade(dist: number, side: number): number {
  // Soft falloff for EO-style readable corridors.
  let s = 1 / (1 + dist * 0.14);
  if (side === 1) s *= 0.92;
  return Math.min(1, Math.max(0.48, s));
}

function toU8(unit: number): number {
  return Math.min(255, Math.max(0, Math.round(unit * 255)));
}

/** A = (material << 4) | (accent << 1) | side */
export function packAlpha(
  material: number,
  accent: number,
  side: number,
): number {
  const mat = Math.min(7, Math.max(0, material | 0));
  const a = Math.min(7, Math.max(0, accent | 0));
  return (mat << 4) | (a << 1) | (side === 1 ? 1 : 0);
}

/** Pack ray hits into an RGBA8 row (one texel per column). */
export function packColumnTexels(hits: RayHit[]): ColumnTexelPack {
  const width = hits.length;
  const data = new Uint8Array(width * COLUMN_TEXEL_CHANNELS);
  for (let i = 0; i < width; i++) {
    const hit = hits[i]!;
    const material = hit.material ?? 0;
    const dist = Math.max(FP_NEAR_CLIP, hit.dist);
    const shade = wallShade(dist, hit.side);
    const o = i * 4;
    data[o] = toU8(Math.min(1, dist / COLUMN_DIST_PACK_MAX));
    data[o + 1] = toU8(hit.wallU ?? 0);
    data[o + 2] = toU8(shade);
    data[o + 3] = packAlpha(
      material,
      hit.accent ?? WALL_ACCENT.plain,
      hit.side,
    );
  }
  return {
    width,
    height: 1,
    data,
    bitDepth: COLUMN_TEXEL_BIT_DEPTH,
    format: 'RGBA8',
  };
}

/** Decode helpers for tests (mirror shader unpack). */
export function unpackColumnTexel(data: Uint8Array, index: number): {
  dist: number;
  half: number;
  wallU: number;
  side: number;
  shade: number;
  accent: number;
  material: number;
} {
  const o = index * 4;
  const a = data[o + 3] ?? 0;
  const material = (a >> 4) & 7;
  const dist = ((data[o] ?? 0) / 255) * COLUMN_DIST_PACK_MAX;
  return {
    dist,
    half: wallHalfFromDist(dist, material),
    wallU: (data[o + 1] ?? 0) / 255,
    shade: (data[o + 2] ?? 0) / 255,
    side: (a & 1) === 1 ? 1 : 0,
    accent: (a >> 1) & 7,
    material,
  };
}

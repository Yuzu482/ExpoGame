/**
 * Vanishing-point corridor geometry (pure).
 * depthSteps 0 = camera plane; 1 = near face of first cell ahead; etc.
 */

export type FpPlane = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

const CX = 50;
/** Horizon slightly above vertical center (classic dungeon FOV). */
const CY = 46;

/**
 * Cross-section of the corridor at a given depth along the view ray.
 * Stronger foreshortening than linear insets so adjacent cells read as nearer.
 */
export function planeAt(depthSteps: number, focal = 1.05): FpPlane {
  const d = Math.max(0, depthSteps);
  const scale = focal / (d + focal);
  const halfW = 46 * scale;
  const halfUp = 34 * scale;
  const halfDown = 40 * scale;
  return {
    left: CX - halfW,
    right: CX + halfW,
    top: CY - halfUp,
    bottom: CY + halfDown,
  };
}

/** 0 = at camera, 1 = at maxDepth — for fog / desaturation. */
export function depthFog(depth: number, maxDepth: number): number {
  if (maxDepth <= 0) return 0;
  const t = Math.min(1, Math.max(0, depth / maxDepth));
  return t * t; // ease-in: near stays clear
}

/** Approximate screen % height of one floor slab between consecutive planes. */
export function floorBandHeight(near: FpPlane, far: FpPlane): number {
  return Math.max(0.4, near.bottom - far.bottom);
}

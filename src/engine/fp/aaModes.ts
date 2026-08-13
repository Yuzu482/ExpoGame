/**
 * First-person anti-aliasing modes (mobile / expo-gl constrained).
 *
 * | Mode | What it does here |
 * |------|-------------------|
 * | off | Hard wall mask |
 * | fxaa | Scene → FBO → FXAA blit (best cross-platform post AA) |
 */

export const FP_AA_MODES = [
  'off',
  'fxaa',
] as const;

export type FpAaMode = (typeof FP_AA_MODES)[number];

/** @deprecated use FpAaMode */
export type FpEdgeAaMode = FpAaMode;

export function isFpAaMode(v: string): v is FpAaMode {
  return (FP_AA_MODES as readonly string[]).includes(v);
}

export function aaNeedsPostProcess(mode: FpAaMode): boolean {
  return mode === 'fxaa';
}

export function aaShortLabel(mode: FpAaMode): string {
  return mode;
}

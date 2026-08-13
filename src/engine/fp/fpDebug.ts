import { FP_LENS_WARP, FP_MOBILE_FOV } from './mobilePolicy';
import { type FpAaMode } from './aaModes';

/** Quick FP harness knobs (`/debug-map` only). */

export const FP_DEBUG_FOV_PRESETS_DEG = [45, 52, 60, 75] as const;
export const FP_DEBUG_COLUMN_PRESETS = [64, 96, 128, 160] as const;
/** Percent of Euclidean fish-eye mixed onto correct plane distance. */
export const FP_DEBUG_WARP_PRESETS = [0, 28, 50, 100] as const;
export const FP_DEBUG_AA_MODES: FpAaMode[] = [
  'off',
  'fxaa',
];

/** @deprecated use FpAaMode from aaModes */
export type FpEdgeAaMode = FpAaMode;

export type FpDebugOverrides = {
  fovDeg: number;
  columns: number;
  aaMode: FpAaMode;
  /** 0..100 — stylized lens warp */
  lensWarpPct: number;
};

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function clampFovDeg(deg: number): number {
  return Math.min(90, Math.max(30, Math.round(deg)));
}

export function clampColumns(n: number): number {
  return Math.min(256, Math.max(32, Math.round(n / 8) * 8));
}

export function clampLensWarpPct(pct: number): number {
  return Math.min(100, Math.max(0, Math.round(pct)));
}

export function defaultFpDebugOverrides(
  columns: number,
  fovRad = FP_MOBILE_FOV,
  lensWarp = FP_LENS_WARP,
): FpDebugOverrides {
  return {
    fovDeg: Math.round(radToDeg(fovRad)),
    columns: clampColumns(columns),
    aaMode: 'off',
    lensWarpPct: clampLensWarpPct(lensWarp * 100),
  };
}

export function nudgeFovDeg(current: number, delta: number): number {
  return clampFovDeg(current + delta);
}

export function nudgeColumns(current: number, delta: number): number {
  return clampColumns(current + delta);
}

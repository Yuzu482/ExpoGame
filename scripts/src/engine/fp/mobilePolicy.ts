/**
 * Mobile-first FP render policy (phone / GLES first).
 *
 * Default pipeline: CPU DDA columns → light expo-gl shaders (shade / blit).
 * Do NOT make full-screen fragment raycasting the default path on mobile.
 *
 * Pure TS — safe for verify scripts (no react-native import).
 */

export const FP_RENDER_PIPELINE = 'cpu-cast-gpu-shade' as const;

/** Horizontal FOV (radians). 60° — wide enough for DRPG corridors without telephoto flatness. */
export const FP_MOBILE_FOV = Math.PI / 3;

/**
 * Stylized lens warp 0..1 after correct camera-plane distance.
 * 0 = rectilinear (Doom-correct); 1 = full Euclidean fish-eye.
 * Mild values (~0.2–0.35) keep some wide-angle character without ballooning.
 */
export const FP_LENS_WARP = 0.28;

/**
 * Column count vs physical viewport width. The GL surface is rasterized at
 * device-pixel resolution, so a fixed 96/128 columns becomes visibly stretched
 * on high-density landscape phones.
 */
export function fpColumnBudget(
  viewWidth: number,
  opts?: { isWeb?: boolean },
): number {
  const w = Math.max(1, viewWidth);
  const isWeb = opts?.isWeb ?? false;
  if (isWeb && w >= 900) return 256;
  if (w >= 1800) return 320;
  if (w >= 1400) return 256;
  if (w >= 900) return 256;
  if (w >= 768) return 256;
  if (w >= 420) return 192;
  return 160;
}

/** GLES-oriented shader constraints for future work. */
export const FP_SHADER_CONSTRAINTS = {
  /** Target WebGL1 / OpenGL ES 2.0 feature set unless gated. */
  api: 'webgl1-es2',
  /** Avoid long dynamic loops + map sampling in fragment as default. */
  noDefaultFragmentDda: true,
  /** Prefer highp only where distance/UV need it; colors may use mediump. */
  precision: 'mixed',
  /** Future / now: wall UV / fog; cast data from CPU as RGBA8 strip + NEAREST. */
  preferredGpuWork: [
    'rgba8-column-texel',
    'nearest-sample',
    'map-floor-sample',
    'distance-fog',
    'side-shade',
    'full-wall-uv',
    'mipmapped-albedo',
    'fxaa-post',
  ] as const,
  /** Explicit storage bit depth for column strip. */
  columnTexelBitDepth: 8,
} as const;

/**
 * First-person render engine for the DRPG grid — **mobile-first**.
 *
 * ## Pipeline (default)
 * `map + pose` → `buildRayFrame` → `packColumnTexels` → `paintFpFrame` (expo-gl)
 *
 * Layers (decoupled):
 * - `columnTexel` — RGBA8 strip schema
 * - `themeTextures` — albedo PNGs from `assets/themes/*`
 * - `collectMapProps` / `propShaders` — node billboards in world
 * - `sceneShaders` — sample theme + grade / fog / sky
 * - `aaShaders` — blit / FXAA / TAA
 * - `fpGlRuntime` — programs + FBO + paint
 * - `FirstPersonGlStage` — React shell only
 */
export { buildFpFrame, tileAccent } from './buildFpFrame';
export { deltaOf, turnLeft, turnRight } from './facing';
export { facingAngle, packMapTexels, tileTexelId, TILE_TEXEL } from './mapTexel';
export {
  COLUMN_DIST_PACK_MAX,
  COLUMN_DIST_SCALE,
  COLUMN_TEXEL_BIT_DEPTH,
  COLUMN_TEXEL_CHANNELS,
  FP_NEAR_CLIP,
  packColumnTexels,
  unpackColumnTexel,
  wallHalfFromDist,
  type ColumnTexelPack,
} from './columnTexel';
export {
  FP_LENS_WARP,
  FP_MOBILE_FOV,
  FP_RENDER_PIPELINE,
  FP_SHADER_CONSTRAINTS,
  fpColumnBudget,
} from './mobilePolicy';
export {
  aaNeedsPostProcess,
  aaShortLabel,
  FP_AA_MODES,
  isFpAaMode,
  type FpAaMode,
  type FpEdgeAaMode,
} from './aaModes';
export {
  clampColumns,
  clampFovDeg,
  clampLensWarpPct,
  defaultFpDebugOverrides,
  degToRad,
  FP_DEBUG_AA_MODES,
  FP_DEBUG_COLUMN_PRESETS,
  FP_DEBUG_FOV_PRESETS_DEG,
  FP_DEBUG_WARP_PRESETS,
  nudgeColumns,
  nudgeFovDeg,
  radToDeg,
  type FpDebugOverrides,
} from './fpDebug';
export { AA_VERT, BLIT_FRAG, FXAA_FRAG } from './aaShaders';
export { SCENE_FRAG, SCENE_UNIFORM_NAMES } from './sceneShaders';
export {
  createFpGlState,
  linkProgram,
  paintFpFrame,
  type ColumnStrip,
  type FpCamUniforms,
  type FpGlState,
  type FpMapStrip,
  type FpPaintOpts,
} from './fpGlRuntime';
export {
  depthFog,
  floorBandHeight,
  planeAt,
  type FpPlane,
} from './perspective';
export {
  buildRayFrame,
  buildRayFrameAt,
  cameraBasis,
  castRay,
  castRayDir,
  type RayFrame,
  type RayHit,
} from './raycast';
export {
  cellCenter,
  easeOutCubic,
  eyeDistance,
  FP_MOVE_MS,
  FP_TURN_MS,
  lerp,
  lerpEye,
  motionDurationMs,
  poseFromGrid,
  shouldSnapView,
  shortestAngleDelta,
  type FpViewEye,
  type FpViewPose,
} from './viewMotion';
export {
  FLOOR_FEATURE,
  WALL_MATERIAL,
  floorFeatureOf,
  isPartitionBlock,
  wallMaterialOf,
  type FloorFeatureId,
  type WallMaterialId,
} from './wallMaterial';
export {
  WALL_ACCENT,
  wallAccentAt,
  type WallAccentId,
} from './wallAccent';
export {
  FP_MAX_DEPTH,
  type FpDepthLayer,
  type FpFrame,
  type FpSight,
} from './types';

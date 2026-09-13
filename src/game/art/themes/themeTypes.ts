import type { BlockType } from '../../map/mapRule';

/**
 * Explore visual theme contract — no asset requires here
 * (keeps Metro from pulling unused theme packs).
 */
export type ThemeTextures = {
  wallStone: number;
  wallMoss: number;
  wallWood: number;
  floorMoss: number;
  nodesAtlas: number;
  propsAtlas: number;
};

/** Atmosphere / grade — keeps shaders themeable without hard-coded grove greens. */
export type ThemeLook = {
  skyZenith: readonly [number, number, number];
  skyHorizon: readonly [number, number, number];
  fog: readonly [number, number, number];
  /** Final RGB grade multiply. */
  grade: readonly [number, number, number];
  /** Wall UV repeat along U. */
  wallUv: number;
  /** Primary floor world UV scale. */
  floorUv: number;
  /** 0 = stone ridge horizon, 1 = leafy canopy silhouette. */
  canopy: number;
  /**
   * 1 = special nodes use the same floor albedo + tint (unified map style).
   * 0 = sample nodesAtlas.
   */
  nodeFromFloor?: number;
  /** 0..1 how much to mute/desaturate map props toward fog (unified palette). */
  propMute?: number;
  /** 0..1 wall multi-scale / noise variation (world-continuous, seamless). */
  wallVar?: number;
  /** Albedo saturation before lighting; 1 preserves the source texture palette. */
  wallSaturation?: number;
  /** Texture contrast around mid-grey, before lighting; 1 preserves the source. */
  wallContrast?: number;
};

export type ExploreTheme = {
  id: string;
  label: string;
  clearColor: readonly [number, number, number, number];
  textures: ThemeTextures;
  look?: ThemeLook;
  minimap: Partial<Record<BlockType, string>>;
};

export const DEFAULT_THEME_LOOK: ThemeLook = {
  skyZenith: [0.45, 0.68, 0.82],
  skyHorizon: [0.88, 0.86, 0.72],
  fog: [0.72, 0.78, 0.72],
  grade: [1.04, 1.02, 0.98],
  wallUv: 2,
  floorUv: 0.45,
  canopy: 1,
  nodeFromFloor: 0,
  propMute: 0,
  wallVar: 0.55,
};

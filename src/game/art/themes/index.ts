/**
 * Explore visual themes.
 * Only the active default pack is pulled into the bundle.
 */

export type {
  ExploreTheme,
  ThemeLook,
  ThemeTextures,
} from './themeTypes';
export { DEFAULT_THEME_LOOK } from './themeTypes';
export { STONE_RUINS } from './stoneRuins';

import { STONE_RUINS } from './stoneRuins';

/** Active default for `/game` exploration — one unified art style per map. */
export const DEFAULT_EXPLORE_THEME = STONE_RUINS;

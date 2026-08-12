/**
 * Explore visual themes.
 * Only the active default pack is pulled into the bundle.
 */

export type {
  ExploreTheme,
  ThemeLook,
  ThemeTextures,
} from '../../../game/art/themes/themeTypes';
export { DEFAULT_THEME_LOOK } from '../../../game/art/themes/themeTypes';
export { STONE_RUINS } from '../../../game/art/themes/stoneRuins';

import { STONE_RUINS } from '../../../game/art/themes/stoneRuins';

/** Active default for `/game` exploration — one unified art style per map. */
export const DEFAULT_EXPLORE_THEME = STONE_RUINS;

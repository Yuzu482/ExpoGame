import type { ExploreTheme } from './themeTypes';

/**
 * Stratum-1 Yggdrasil grove (procedural placeholders).
 * Optional pack — not loaded by DEFAULT_EXPLORE_THEME.
 * Assets live under `src/assets/themes/yggdrasil-grove`.
 */
export const YGGDRASIL_GROVE: ExploreTheme = {
  id: 'yggdrasil-grove',
  label: "Yggdrasil Grove",
  clearColor: [0.55, 0.68, 0.72, 1],
  textures: {
    wallStone: require('../../../assets/themes/yggdrasil-grove/wall_stone.png'),
    wallMoss: require('../../../assets/themes/yggdrasil-grove/wall_moss.png'),
    wallWood: require('../../../assets/themes/yggdrasil-grove/wall_wood.png'),
    floorMoss: require('../../../assets/themes/yggdrasil-grove/floor_moss.png'),
    nodesAtlas: require('../../../assets/themes/yggdrasil-grove/nodes_atlas.png'),
    propsAtlas: require('../../../assets/themes/yggdrasil-grove/props_atlas.png'),
  },
  look: {
    skyZenith: [0.45, 0.68, 0.82],
    skyHorizon: [0.88, 0.86, 0.72],
    fog: [0.72, 0.78, 0.72],
    grade: [1.04, 1.02, 0.98],
    wallUv: 2,
    floorUv: 0.45,
    canopy: 1,
  },
  minimap: {
    wall: '#5a5040',
    wall_ruined: '#4a6040',
    wall_grate: '#6a5030',
    wall_energy: '#3a6a6a',
    wall_pillar: '#6a4a28',
    wall_debris: '#5a4830',
    cliff: '#3a4038',
    river: '#3a6a70',
    venom: '#3c7a35',
    lava: '#a63b1c',
    battle: '#5a3030',
    elite: '#6a2828',
    event: '#3a3a5a',
    shop: '#3a4a3a',
    boss: '#5a3a20',
    chest: '#4a4a20',
    entrance: '#2a4a4a',
    exit: '#4a2a4a',
  },
};

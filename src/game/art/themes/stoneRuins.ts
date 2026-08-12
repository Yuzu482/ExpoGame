/**
 * Unified stone-ruin style for the active explore map.
 * One wall albedo + one ground albedo — no mixed packs (plaster/onyx/tiles).
 * Special node floors tint the same ground (no green grove atlas).
 *
 * Credit: see `assets/THIRD_PARTY.md`.
 */

import type { ExploreTheme } from '../../../game/art/themes/themeTypes';

const WALL = require('../../../assets/textures/Rocks001/Rocks001_1K-PNG_Color.png');
const FLOOR = require('../../../assets/textures/Ground037/Ground037_1K-PNG_Color.png');

export const STONE_RUINS: ExploreTheme = {
  id: 'stone-ruins',
  label: '石墟 · 统一',
  clearColor: [0.18, 0.17, 0.16, 1],
  textures: {
    // Same Color for every wall slot — material diffs are tint-only in shader
    wallStone: WALL,
    wallMoss: WALL,
    wallWood: WALL,
    floorMoss: FLOOR,
    // Atlas still required by loader; shader ignores it when nodeFromFloor=1
    nodesAtlas: require('../../../assets/themes/yggdrasil-grove/nodes_atlas.png'),
    propsAtlas: require('../../../assets/themes/stone-ruins/props_atlas.png'),
  },
  look: {
    skyZenith: [0.14, 0.16, 0.2],
    skyHorizon: [0.48, 0.44, 0.38],
    fog: [0.38, 0.36, 0.34],
    grade: [1.02, 0.99, 0.94],
    wallUv: 1.0,
    floorUv: 0.45,
    canopy: 0,
    nodeFromFloor: 1,
    propMute: 0.28,
    wallVar: 0.7,
  },
  minimap: {
    wall: '#5a5248',
    wall_ruined: '#4e483e',
    wall_grate: '#454038',
    wall_energy: '#3a4848',
    wall_pillar: '#5c5348',
    wall_debris: '#484238',
    cliff: '#3a3630',
    river: '#3a5560',
    battle: '#5a4038',
    elite: '#6a3838',
    event: '#454850',
    shop: '#504838',
    boss: '#4a4038',
    chest: '#5a5038',
    entrance: '#405048',
    exit: '#484050',
  },
};

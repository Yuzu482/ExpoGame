/**
 * Unified stone-ruin style for the active explore map.
 * Four material albedos are blended by the scene shader with soft spatial masks.
 * Special node floors tint the same ground (no green grove atlas).
 *
 * Credit: see `assets/THIRD_PARTY.md`.
 */

import type { ExploreTheme } from './themeTypes';

const WALL_STONE = require('../../../assets/textures/Rock057.png');
const WALL_MOSS = require('../../../assets/textures/Moss002.png');
const WALL_WOOD = require('../../../assets/textures/Bricks075B.png');
const FLOOR = require('../../../assets/textures/Asphalt027C.png');

export const STONE_RUINS: ExploreTheme = {
  id: 'stone-ruins',
  label: "Stone Ruins",
  clearColor: [0.18, 0.17, 0.16, 1],
  textures: {
    // Distinct materials are blended by the shader with soft spatial masks.
    wallStone: WALL_STONE,
    wallMoss: WALL_MOSS,
    wallWood: WALL_WOOD,
    floorMoss: FLOOR,
    // Atlas still required by loader; shader ignores it when nodeFromFloor=1
    nodesAtlas: require('../../../assets/themes/yggdrasil-grove/nodes_atlas.png'),
    propsAtlas: require('../../../assets/themes/stone-ruins/props_atlas.png'),
  },
  look: {
    skyZenith: [0.14, 0.16, 0.2],
    skyHorizon: [0.34, 0.39, 0.43],
    fog: [0.29, 0.34, 0.38],
    grade: [1.0, 1.0, 1.0],
    wallUv: 1.25,
    floorUv: 0.45,
    canopy: 0,
    nodeFromFloor: 1,
    propMute: 0.12,
    wallVar: 0.22,
    // Rock057 already contains bright green lichen. Keep its stone detail,
    // but reserve strong colour for hazards and points of interest.
    wallSaturation: 0.16,
    wallContrast: 0.68,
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
    venom: '#426c35',
    lava: '#9b3518',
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

/**
 * Unified stone-ruin style for the active explore map.
 * One wall albedo + one ground albedo — no mixed packs (plaster/onyx/tiles).
 * Special node floors tint the same ground (no green grove atlas).
 *
 * Credit: see `assets/THIRD_PARTY.md`.
 */

import type { ExploreTheme } from '../../../game/art/themes/themeTypes';

const WALL_STONE = require('../../../../assets/textures/Rock057.png');
const WALL_MOSS = require('../../../../assets/textures/Moss002.png');
const WALL_WOOD = require('../../../../assets/textures/Bricks075B.png');
const FLOOR = require('../../../../assets/textures/Asphalt027C.png');
// The current Snack pack has no dedicated atlas files; keep a valid fallback atlas.
const ATLAS = WALL_STONE;

export const STONE_RUINS: ExploreTheme = {
  id: 'stone-ruins',
  label: '石墟 · 统一',
  clearColor: [0.18, 0.17, 0.16, 1],
  textures: {
    // Distinct materials are blended by the shader with soft spatial masks.
    wallStone: WALL_STONE,
    wallMoss: WALL_MOSS,
    wallWood: WALL_WOOD,
    floorMoss: FLOOR,
    // Atlas still required by loader; shader ignores it when nodeFromFloor=1
    nodesAtlas: ATLAS,
    propsAtlas: ATLAS,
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

/**
 * Collect in-view map props for the FP camera.
 * Each event object is 4 planar faces (front/right/back/left).
 * Stored object facing + viewer position choose which face to draw.
 * Draw order per event: contact shadow → pedestal → face sprite.
 */

import {
  MAP_PROP,
  mapPropKeyOf,
  mapPropKindRow,
} from '../../game/art/mapProps';
import {
  propFaceTowardEye,
  resolvePropFacing,
  type PropFace,
} from '../../game/art/propFacing';
import type { MapData } from '../../game/map/mapData';
import { getBlockAt } from '../../game/player/behaviours/movement';
import { FP_NEAR_CLIP } from './columnTexel';

/** 0 = face sprite · 1 = ground shadow · 2 = stone pedestal */
export type MapPropKind = 0 | 1 | 2;

export type MapPropInstance = {
  /** Atlas row = prop kind */
  kindRow: number;
  /** Atlas col = face 0..3 */
  face: PropFace;
  dist: number;
  ndcX: number;
  ndcY: number;
  halfW: number;
  halfH: number;
  kind: MapPropKind;
  /** 1 for elite nodes, 0 for ordinary nodes. */
  accent: 0 | 1;
};

const MAX_PROPS = 48;
const MAX_DIST = 10;

/**
 * Floor contact Y in NDC at camera depth `dist`.
 * Scene walls meet the floor at UV `0.5 - camZ/dist`; UV→NDC is `2*uv-1`.
 */
function floorNdcY(camZ: number, dist: number): number {
  const y = (-2 * camZ) / Math.max(dist, FP_NEAR_CLIP);
  return Math.max(-0.92, Math.min(0, y));
}

/**
 * Project special-node props into camera space.
 * Face index comes from object facing vs eye position (not camera shear).
 */
export function collectMapProps(
  map: MapData,
  eye: { x: number; y: number },
  dirX: number,
  dirY: number,
  planeX: number,
  planeY: number,
  camZ: number,
): MapPropInstance[] {
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const out: MapPropInstance[] = [];

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const tile = getBlockAt(map, x, y);
      const key = mapPropKeyOf(tile);
      if (!key) continue;
      const accent: 0 | 1 = tile === 'elite' ? 1 : 0;

      const objX = x + 0.5;
      const objY = y + 0.5;
      const spriteX = objX - eye.x;
      const spriteY = objY - eye.y;
      const transformX = invDet * (dirY * spriteX - dirX * spriteY);
      const transformY = invDet * (-planeY * spriteX + planeX * spriteY);
      if (transformY <= FP_NEAR_CLIP || transformY > MAX_DIST) continue;

      const ndcX = transformX / transformY;
      if (ndcX < -1.35 || ndcX > 1.35) continue;

      const facing = resolvePropFacing(map, x, y);
      const face = propFaceTowardEye(eye, { x: objX, y: objY }, facing);
      const sideFace = face === 1 || face === 3;

      const hWorld = MAP_PROP.heightByKey[key];
      const aspect =
        MAP_PROP.aspectByKey[key] *
        (sideFace ? MAP_PROP.sideAspectScale : 1);
      const halfH = (hWorld * camZ) / transformY;
      const halfW = halfH * aspect;
      const kindRow = mapPropKindRow(key);
      const groundY = floorNdcY(camZ, transformY);

      const dShadow = transformY + 0.04;
      const dPed = transformY + 0.02;
      const dSprite = transformY;

      const common = { kindRow, face, ndcX, accent };

      out.push({
        ...common,
        dist: dShadow,
        ndcY: groundY + halfH * 0.02,
        halfW: halfW * 1.2,
        halfH: halfH * 0.12,
        kind: 1,
      });

      out.push({
        ...common,
        dist: dPed,
        ndcY: groundY + halfH * 0.08,
        halfW: halfW * 0.72,
        halfH: halfH * 0.1,
        kind: 2,
      });

      out.push({
        ...common,
        dist: dSprite,
        ndcY: groundY + halfH,
        halfW,
        halfH,
        kind: 0,
      });
    }
  }

  out.sort((a, b) => b.dist - a.dist);
  if (out.length > MAX_PROPS) out.length = MAX_PROPS;
  return out;
}

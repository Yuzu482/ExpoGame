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
  /** Restrained readability boost for a nearby high-priority interest point. */
  accent: number;
};

const MAX_PROPS = 48;
const MAX_DIST = 10;

type MapPropCell = {
  x: number;
  y: number;
  key: NonNullable<ReturnType<typeof mapPropKeyOf>>;
  accent: number;
  facing: ReturnType<typeof resolvePropFacing>;
};

type PropCellIndex = {
  /** Spatial buckets keep distant map nodes out of the per-pose projection pass. */
  buckets: Map<string, MapPropCell[]>;
};

/**
 * Candidate prop cells are static for one node array. Cache the index so
 * camera motion does not rescan every wall/floor cell on every frame.
 * Runtime map changes create a new filtered node array through runtimeMap helpers,
 * which naturally invalidates this cache.
 */
const PROP_CELL_CACHE = new WeakMap<MapData['nodes'], PropCellIndex>();

const PROP_BUCKET_SIZE = 8;
// transformY is camera-plane depth. Keep a conservative margin for callers
// that provide a wider debug FOV than the mobile default; the exact depth and
// horizontal-frustum checks below still decide visibility.
const PROP_QUERY_RADIUS = MAX_DIST * 1.5 + 1;

function bucketKey(x: number, y: number): string {
  return `${Math.floor(x / PROP_BUCKET_SIZE)},${Math.floor(y / PROP_BUCKET_SIZE)}`;
}

function propCellsFor(map: MapData): PropCellIndex {
  const cached = PROP_CELL_CACHE.get(map.nodes);
  if (cached) return cached;

  const buckets = new Map<string, MapPropCell[]>();
  for (const node of map.nodes) {
    const key = mapPropKeyOf(node.type);
    if (!key) continue;
    const x = node.x;
    const y = node.y;
    const bucket = bucketKey(x, y);
    const cells = buckets.get(bucket) ?? [];
    cells.push({
      x,
      y,
      key,
      facing: resolvePropFacing(map, x, y),
      accent:
        node.type === 'boss' || node.type === 'elite'
          ? 1
          : node.type === 'exit' || node.type === 'shop'
            ? 0.55
            : 0.25,
    });
    buckets.set(bucket, cells);
  }
  const index = { buckets };
  PROP_CELL_CACHE.set(map.nodes, index);
  return index;
}

function visibleCandidateCells(
  index: PropCellIndex,
  eye: { x: number; y: number },
): MapPropCell[] {
  const minX = Math.floor((eye.x - PROP_QUERY_RADIUS) / PROP_BUCKET_SIZE);
  const maxX = Math.floor((eye.x + PROP_QUERY_RADIUS) / PROP_BUCKET_SIZE);
  const minY = Math.floor((eye.y - PROP_QUERY_RADIUS) / PROP_BUCKET_SIZE);
  const maxY = Math.floor((eye.y + PROP_QUERY_RADIUS) / PROP_BUCKET_SIZE);
  const candidates: MapPropCell[] = [];
  for (let by = minY; by <= maxY; by++) {
    for (let bx = minX; bx <= maxX; bx++) {
      const cells = index.buckets.get(`${bx},${by}`);
      if (cells) candidates.push(...cells);
    }
  }
  return candidates;
}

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

  for (const cell of visibleCandidateCells(propCellsFor(map), eye)) {
    const { x, y, key, accent } = cell;

    const objX = x + 0.5;
    const objY = y + 0.5;
    const spriteX = objX - eye.x;
    const spriteY = objY - eye.y;
    const transformX = invDet * (dirY * spriteX - dirX * spriteY);
    const transformY = invDet * (-planeY * spriteX + planeX * spriteY);
    if (transformY <= FP_NEAR_CLIP || transformY > MAX_DIST) continue;

    const ndcX = transformX / transformY;
    if (ndcX < -1.35 || ndcX > 1.35) continue;

    const face = propFaceTowardEye(eye, { x: objX, y: objY }, cell.facing);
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

    // Do not turn distant/peripheral props into navigation markers. The
    // boost is limited to a clearly visible, near central interest point.
    const readableAccent =
      transformY <= 6 && Math.abs(ndcX) <= 0.75 ? accent : 0;
    const common = { kindRow, face, ndcX, accent: readableAccent };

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

  out.sort((a, b) => b.dist - a.dist);
  if (out.length > MAX_PROPS) out.length = MAX_PROPS;
  return out;
}

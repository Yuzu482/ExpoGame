import type { MapData } from '../../game/map/mapData';
import type { Direction, Position } from '../../game/player/behaviours/movement';
import { packColumnTexels, COLUMN_DIST_SCALE } from './columnTexel';
import { collectMapProps } from './collectMapProps';
import type { ColumnStrip, FpCamUniforms, FpMapStrip } from './fpGlRuntime';
import { facingAngle, packMapTexels } from './mapTexel';
import { FP_LENS_WARP, FP_MOBILE_FOV } from './mobilePolicy';
import {
  buildRayFrame,
  buildRayFrameAt,
  cameraBasis,
  type RayFrame,
} from './raycast';

export type FpStagePaintBundle = {
  frame: RayFrame;
  packed: ColumnStrip;
  map: FpMapStrip;
  cam: FpCamUniforms;
  props: ReturnType<typeof collectMapProps>;
  hitCount: number;
};

export type BuildFpStagePaintBundleOptions = {
  map: MapData;
  position: Position;
  facing: Direction;
  viewEye?: { x: number; y: number };
  viewAngle?: number;
  fov?: number;
  columns?: number;
  lensWarp?: number;
};

/**
 * Assemble the CPU-produced data consumed by the GL renderer.
 * A continuous pose is enabled only when both eye and angle are supplied;
 * otherwise grid pose remains the source of truth for every render input.
 */
export function buildFpStagePaintBundle({
  map,
  position,
  facing,
  viewEye,
  viewAngle,
  fov = FP_MOBILE_FOV,
  columns = 96,
  lensWarp = FP_LENS_WARP,
}: BuildFpStagePaintBundleOptions): FpStagePaintBundle {
  const hasContinuousPose = viewEye != null && viewAngle != null;
  const eye = hasContinuousPose
    ? viewEye!
    : { x: position.x + 0.5, y: position.y + 0.5 };
  const angle = hasContinuousPose ? viewAngle! : facingAngle(facing);
  const frame = hasContinuousPose
    ? buildRayFrameAt(map, eye, angle, columns, fov, lensWarp)
    : buildRayFrame(map, position, facing, columns, fov, lensWarp);
  const basis = cameraBasis(angle, fov);
  const packed = packColumnTexels(frame.hits);
  const mapPack = packMapTexels(map);
  const cam: FpCamUniforms = {
    posX: eye.x,
    posY: eye.y,
    dirX: basis.dirX,
    dirY: basis.dirY,
    planeX: basis.planeX,
    planeY: basis.planeY,
    camZ: COLUMN_DIST_SCALE,
    lensWarp,
  };

  return {
    frame,
    packed: { width: packed.width, data: packed.data },
    map: mapPack,
    cam,
    props: collectMapProps(
      map, eye, cam.dirX, cam.dirY, cam.planeX, cam.planeY,
      cam.camZ ?? COLUMN_DIST_SCALE,
    ),
    hitCount: frame.hits.length,
  };
}

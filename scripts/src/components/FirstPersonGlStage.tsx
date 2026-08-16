import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import {
  aaShortLabel,
  type FpAaMode,
} from '../engine/fp/aaModes';
import { packColumnTexels, COLUMN_DIST_SCALE } from '../engine/fp/columnTexel';
import { collectMapProps } from '../engine/fp/collectMapProps';
import {
  createFpGlState,
  paintFpFrame,
  type ColumnStrip,
  type FpCamUniforms,
  type FpGlState,
  type FpMapStrip,
} from '../engine/fp/fpGlRuntime';
import { facingAngle, packMapTexels } from '../engine/fp/mapTexel';
import { FP_LENS_WARP, FP_MOBILE_FOV } from '../engine/fp/mobilePolicy';
import {
  buildRayFrame,
  buildRayFrameAt,
  cameraBasis,
} from '../engine/fp/raycast';
import { loadThemeGlTextures } from '../engine/fp/themeTextures';
import {
  DEFAULT_EXPLORE_THEME,
  DEFAULT_THEME_LOOK,
  type ExploreTheme,
} from '../game/art/themes';
import type { MapData } from '../game/map/mapData';
import type { Direction, Position } from '../game/player/behaviours/movement';
import { colors } from '../theme/colors';

type Props = {
  map: MapData;
  position: Position;
  facing: Direction;
  /** Continuous eye (cell space). When set with viewAngle, overrides grid pose for casting. */
  viewEye?: { x: number; y: number };
  viewAngle?: number;
  height?: number;
  fov?: number;
  columns?: number;
  aaMode?: FpAaMode;
  /** @deprecated use aaMode */
  edgeAa?: FpAaMode;
  lensWarp?: number;
  theme?: ExploreTheme;
};

type PaintBundle = {
  packed: ColumnStrip;
  map: FpMapStrip;
  cam: FpCamUniforms;
  props: ReturnType<typeof collectMapProps>;
};

/**
 * React shell: pose → column pack + map floor → `fpGlRuntime` paint.
 * Shaders / FBO / AA live under `src/engine/fp/`.
 */
export function FirstPersonGlStage({
  map,
  position,
  facing,
  viewEye,
  viewAngle,
  height = 280,
  fov,
  columns = 96,
  aaMode: aaModeProp,
  edgeAa,
  lensWarp = FP_LENS_WARP,
  theme = DEFAULT_EXPLORE_THEME,
}: Props) {
  const aaMode = aaModeProp ?? edgeAa ?? 'off';
  const stateRef = useRef<FpGlState | null>(null);
  const paintRef = useRef<PaintBundle | null>(null);
  const aaRef = useRef(aaMode);
  aaRef.current = aaMode;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [glReady, setGlReady] = useState(false);
  const [glError, setGlError] = useState<string | null>(null);

  const fovRad = fov ?? FP_MOBILE_FOV;
  const eye = viewEye ?? { x: position.x + 0.5, y: position.y + 0.5 };
  const angle = viewAngle ?? facingAngle(facing);

  const frame = useMemo(() => {
    if (viewEye && viewAngle != null) {
      return buildRayFrameAt(
        map,
        viewEye,
        viewAngle,
        columns,
        fovRad,
        lensWarp,
      );
    }
    return buildRayFrame(map, position, facing, columns, fovRad, lensWarp);
  }, [
    map,
    position.x,
    position.y,
    facing,
    viewEye?.x,
    viewEye?.y,
    viewAngle,
    columns,
    fovRad,
    lensWarp,
  ]);

  const packed = useMemo(() => packColumnTexels(frame.hits), [frame]);
  const mapPack = useMemo(() => packMapTexels(map), [map]);
  const cam = useMemo(() => {
    const basis = cameraBasis(angle, fovRad);
    return {
      posX: eye.x,
      posY: eye.y,
      dirX: basis.dirX,
      dirY: basis.dirY,
      planeX: basis.planeX,
      planeY: basis.planeY,
      camZ: COLUMN_DIST_SCALE,
      lensWarp,
    } as FpCamUniforms;
  }, [eye.x, eye.y, angle, fovRad, lensWarp]);

  const props = useMemo(
    () =>
      collectMapProps(
        map,
        eye,
        cam.dirX,
        cam.dirY,
        cam.planeX,
        cam.planeY,
        cam.camZ ?? COLUMN_DIST_SCALE,
      ),
    [map, eye.x, eye.y, cam.dirX, cam.dirY, cam.planeX, cam.planeY, cam.camZ],
  );

  paintRef.current = {
    packed: { width: packed.width, data: packed.data },
    map: mapPack,
    cam,
    props,
  };

  const poseKey = `${eye.x},${eye.y},${angle},${columns},${fovRad},${lensWarp},${mapPack.key}`;

  const paintNow = (
    s: FpGlState,
    bundle: PaintBundle,
    opts: { aaMode: FpAaMode },
  ) => {
    paintFpFrame(s, {
      packed: bundle.packed,
      map: bundle.map,
      cam: bundle.cam,
      props: bundle.props,
      aaMode: opts.aaMode,
    });
  };

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    try {
      const state = createFpGlState(gl);
      stateRef.current = state;
      state.clearColor = themeRef.current.clearColor;
      state.themeLook = themeRef.current.look ?? DEFAULT_THEME_LOOK;
      setGlError('Theme load pending');
      setGlReady(true);
      const bundle = paintRef.current;
      if (bundle) {
        paintNow(state, bundle, {
          aaMode: aaRef.current,
        });
      }
      void loadThemeGlTextures(gl, themeRef.current)
        .then((tex) => {
          if (stateRef.current !== state) return;
          state.themeTex = tex;
          setGlError(null);
          state.clearColor = themeRef.current.clearColor;
          state.themeLook = themeRef.current.look ?? DEFAULT_THEME_LOOK;
          const b = paintRef.current;
          if (b) {
            paintNow(state, b, {
              aaMode: aaRef.current,
            });
          }
        })
        .catch((e) => {
          if (stateRef.current !== state) return;
          if (Platform.OS === 'web') {
            console.warn('[Snack GL] Web theme PNGs unavailable; using procedural fallback.', e);
            setGlError(null);
            return;
          }
          setGlError(e instanceof Error ? 'Theme: ' + e.message : 'Theme: ' + String(e));
        });
    } catch (e) {
      setGlError(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    const s = stateRef.current;
    const bundle = paintRef.current;
    if (!s || !glReady || !bundle) return;
    paintNow(s, bundle, {
      aaMode,
    });
  }, [packed, mapPack, cam, glReady, aaMode, poseKey]);

  return (
    <View style={[styles.root, { height }]}>
      <GLView
        style={styles.gl}
        onContextCreate={onContextCreate}
      />
      {glError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>GL: {glError}</Text>
        </View>
      ) : null}
      <View style={[styles.compass, styles.noHit]}>
        <Text style={styles.compassText}>
          {facing === 'up'
            ? 'N'
            : facing === 'down'
              ? 'S'
              : facing === 'left'
                ? 'W'
                : 'E'}
        </Text>
      </View>
      <View style={[styles.tag, styles.noHit]}>
        <Text style={styles.tagText}>
          {theme.label} · rgba8·{aaShortLabel(aaMode)}
          · {frame.hits.length}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.14)',
    backgroundColor: '#0c0e14',
  },
  gl: {
    ...StyleSheet.absoluteFillObject,
  },
  noHit: {
    pointerEvents: 'none',
  },
  errorBox: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(40,0,0,0.85)',
    padding: 12,
  },
  errorText: {
    color: '#f88',
    fontSize: 12,
  },
  compass: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(232,213,163,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  compassText: {
    color: '#e8d5a3',
    fontSize: 12,
    fontWeight: '800',
  },
  tag: {
    position: 'absolute',
    left: 10,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  tagText: {
    color: colors.inkMuted,
    fontSize: 10,
    letterSpacing: 0.4,
  },
});

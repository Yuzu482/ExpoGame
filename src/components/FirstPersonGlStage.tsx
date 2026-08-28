import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  aaShortLabel,
  type FpAaMode,
} from '../engine/fp/aaModes';
import {
  createFpGlState,
  destroyFpGlState,
  paintFpFrame,
  type FpGlState,
} from '../engine/fp/fpGlRuntime';
import { buildFpStagePaintBundle, type FpStagePaintBundle } from '../engine/fp/fpStageFrame';
import { FP_LENS_WARP } from '../engine/fp/mobilePolicy';
import {
  destroyThemeGlTextures,
  loadThemeGlTextures,
} from '../engine/fp/themeTextures';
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
  /** Keep the GL context mounted, but skip CPU bundle builds and paints. */
  paused?: boolean;
};

type PaintBundle = FpStagePaintBundle;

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
  paused = false,
}: Props) {
  const aaMode = aaModeProp ?? edgeAa ?? 'off';
  const stateRef = useRef<FpGlState | null>(null);
  const generationRef = useRef(0);
  const paintRef = useRef<PaintBundle | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const aaRef = useRef(aaMode);
  aaRef.current = aaMode;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const [glReady, setGlReady] = useState(false);
  const [glError, setGlError] = useState<string | null>(null);

  const bundle = useMemo(() => {
    if (paused && paintRef.current) return paintRef.current;
    return buildFpStagePaintBundle({
      map,
      position,
      facing,
      viewEye,
      viewAngle,
      fov,
      columns,
      lensWarp,
    });
  }, [
    paused,
    map,
    position.x,
    position.y,
    facing,
    viewEye?.x,
    viewEye?.y,
    viewAngle,
    columns,
    fov,
    lensWarp,
  ]);

  paintRef.current = bundle;
  const frame = bundle.frame;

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
    const generation = ++generationRef.current;
    const previous = stateRef.current;
    if (previous) destroyFpGlState(previous);
    stateRef.current = null;
    try {
      const state = createFpGlState(gl);
      stateRef.current = state;
      state.clearColor = themeRef.current.clearColor;
      state.themeLook = themeRef.current.look ?? DEFAULT_THEME_LOOK;
      state.proceduralSurfaces = false;
      setGlError(null);
      setGlReady(true);
      const bundle = paintRef.current;
      if (bundle && !pausedRef.current) {
        paintNow(state, bundle, {
          aaMode: aaRef.current,
        });
      }
      void loadThemeGlTextures(gl, themeRef.current)
        .then((tex) => {
          if (
            generationRef.current !== generation ||
            stateRef.current !== state
          ) {
            destroyThemeGlTextures(gl, tex);
            return;
          }
          state.themeTex = tex;
            state.clearColor = themeRef.current.clearColor;
            state.themeLook = themeRef.current.look ?? DEFAULT_THEME_LOOK;
            state.proceduralSurfaces = false;
          const b = paintRef.current;
          if (b && !pausedRef.current) {
            paintNow(state, b, {
              aaMode: aaRef.current,
            });
          }
        })
        .catch((e) => {
          if (
            generationRef.current !== generation ||
            stateRef.current !== state
          ) {
            return;
          }
          setGlError(
            e instanceof Error ? `Theme: ${e.message}` : `Theme: ${String(e)}`,
          );
        });
    } catch (e) {
      setGlError(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    return () => {
      generationRef.current += 1;
      const state = stateRef.current;
      if (state) destroyFpGlState(state);
      stateRef.current = null;
    };
  }, []);

  useEffect(() => {
    const s = stateRef.current;
    const bundle = paintRef.current;
    if (paused || !s || !glReady || !bundle) return;
    paintNow(s, bundle, {
      aaMode,
    });
  }, [bundle, glReady, aaMode, paused]);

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

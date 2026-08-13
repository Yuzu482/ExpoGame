import { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  ImageBackground,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { GridUnit } from '../game/battle/grid/types';
import { DEFAULT_EXPLORE_THEME } from '../game/art/themes';
import type { ExploreTheme } from '../game/art/themes/themeTypes';

export type BattleCameraMode = 'first_person' | 'tactical';

export type BattleArenaFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type Props = {
  theme?: ExploreTheme;
  cameraMode: BattleCameraMode;
  cellSize: number;
  activeCell?: number | null;
  placementActive?: boolean;
  grid: (GridUnit | null)[];
  onCameraBusyChange?: (busy: boolean) => void;
  onArenaFrameChange?: (frame: BattleArenaFrame) => void;
};

const CAMERA_MS = 420;

/**
 * One persistent 3x3 battle arena with two camera poses. The grid and units
 * never remount during camera changes; only the camera transform interpolates.
 */
export function BattleArenaStage({
  theme = DEFAULT_EXPLORE_THEME,
  cameraMode,
  cellSize,
  activeCell = null,
  placementActive = false,
  grid,
  onCameraBusyChange,
  onArenaFrameChange,
}: Props) {
  const initialModeRef = useRef(cameraMode);
  const camera = useRef(
    new Animated.Value(cameraMode === 'tactical' ? 1 : 0),
  ).current;
  const mountedRef = useRef(false);
  const useNativeDriver = Platform.OS !== 'web';
  const tacticalArenaY = 0;
  const gap = 6;
  const boardSize = cellSize * 3 + gap * 2;
  const occupiedCount = useMemo(
    () => grid.reduce((count, unit) => count + (unit ? 1 : 0), 0),
    [grid],
  );
  const mapCanvasRef = useRef<View | null>(null);

  const reportArenaFrame = () => {
    mapCanvasRef.current?.measureInWindow((x, y, width, height) => {
      onArenaFrameChange?.({ x, y, width, height });
    });
  };

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      if (initialModeRef.current === cameraMode) return;
    }
    onCameraBusyChange?.(true);
    const animation = Animated.timing(camera, {
      toValue: cameraMode === 'tactical' ? 1 : 0,
      duration: CAMERA_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver,
    });
    animation.start(({ finished }) => {
      if (finished) {
        onCameraBusyChange?.(false);
        reportArenaFrame();
      }
    });
    return () => {
      animation.stop();
      onCameraBusyChange?.(false);
    };
  }, [camera, cameraMode, onCameraBusyChange, useNativeDriver]);

  useEffect(() => {
    const timer = setTimeout(reportArenaFrame, 50);
    return () => clearTimeout(timer);
  }, [cameraMode, cellSize]);

  const sceneTransform = {
    transform: [
      { perspective: 760 },
      {
        rotateX: camera.interpolate({
          inputRange: [0, 1],
          outputRange: ['58deg', '0deg'],
        }),
      },
      {
        scale: camera.interpolate({
          inputRange: [0, 1],
          outputRange: [1.34, 1],
        }),
      },
      {
        translateY: camera.interpolate({
          inputRange: [0, 1],
          outputRange: [64, tacticalArenaY],
        }),
      },
    ],
  };
  const tacticalOpacity = camera.interpolate({
    inputRange: [0.45, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const firstPersonOpacity = camera.interpolate({
    inputRange: [0, 0.5],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.root} accessibilityLabel={`3 by 3 battle arena, ${occupiedCount} occupied cells`}>
      <View pointerEvents="none" style={styles.horizon}>
        <View style={styles.horizonGlow} />
      </View>

      <View style={styles.sceneViewport}>
        <Animated.View
          style={[
            styles.mapFrame,
            { width: boardSize + 18, height: boardSize + 18 },
            sceneTransform,
          ]}
        >
          <View
            ref={mapCanvasRef}
            onLayout={reportArenaFrame}
            style={[styles.mapCanvas, { width: boardSize, height: boardSize }]}
          >
            <ImageBackground
              source={theme.textures.floorMoss}
              resizeMode="cover"
              style={StyleSheet.absoluteFill}
              imageStyle={styles.textureImage}
            >
              <View style={styles.mapGrid}>
                {Array.from({ length: 9 }, (_, cell) => {
                const unit = grid[cell] ?? null;
                const selected = activeCell === cell;
                return (
                  <View
                    key={`arena-cell-${cell}`}
                    style={[
                      styles.mapCell,
                      { width: cellSize, height: cellSize },
                      unit && styles.occupiedCell,
                      selected && styles.activeCell,
                      placementActive && !unit && styles.placementCell,
                    ]}
                  >
                    {unit ? (
                      <View style={styles.unitMarker}>
                        <Text style={styles.unitName} numberOfLines={1}>{unit.name}</Text>
                        <Text style={styles.unitStats}>{unit.atk}/{unit.def}</Text>
                      </View>
                    ) : (
                      <View style={styles.nodeCore} />
                    )}
                    <Text style={styles.nodeLabel}>{cell + 1}</Text>
                  </View>
                );
                })}
              </View>
            </ImageBackground>
          </View>
        </Animated.View>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 12,
    backgroundColor: '#080c0e',
  },
  horizon: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 32,
    backgroundColor: '#101719',
  },
  horizonGlow: {
    position: 'absolute',
    top: '34%',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(198,224,228,0.18)',
    shadowColor: '#c6e0e4',
    shadowOpacity: 0.35,
    shadowRadius: 18,
  },
  enemyHeading: {
    color: 'rgba(217,167,162,0.7)',
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  tacticalHeader: {
    position: 'absolute',
    zIndex: 2,
    top: 28,
    width: '100%',
    maxWidth: 520,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  kicker: { color: '#c6e0e4', fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  caption: { color: 'rgba(238,243,243,0.62)', fontSize: 11, marginTop: 3 },
  orientation: { color: '#d8e5c2', fontSize: 10, fontFamily: 'monospace', fontWeight: '800' },
  sceneViewport: {
    width: '100%',
    height: '76%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginTop: -72,
  },
  mapFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(198,224,228,0.17)',
    backgroundColor: 'rgba(24,31,33,0.94)',
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 6,
  },
  mapCanvas: { position: 'relative', overflow: 'hidden', borderRadius: 9, backgroundColor: '#242a2c' },
  textureImage: { opacity: 0.72 },
  mapGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mapCell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(238,243,243,0.10)',
    backgroundColor: 'rgba(20,27,29,0.48)',
  },
  occupiedCell: { backgroundColor: 'rgba(232,213,163,0.16)', borderColor: 'rgba(232,213,163,0.76)' },
  placementCell: {
    backgroundColor: 'rgba(183,200,154,0.10)',
    borderColor: 'rgba(183,200,154,0.38)',
  },
  activeCell: {
    backgroundColor: 'rgba(198,224,228,0.28)',
    borderColor: '#eef3f3',
    borderWidth: 2.5,
    shadowColor: '#eef3f3',
    shadowOpacity: 0.8,
    shadowRadius: 9,
  },
  unitMarker: {
    width: '78%',
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(232,213,163,0.72)',
    backgroundColor: 'rgba(16,20,22,0.9)',
  },
  unitName: { color: '#eef3f3', fontSize: 9, fontWeight: '800' },
  unitStats: { color: '#e8d5a3', fontSize: 9, fontFamily: 'monospace', marginTop: 2 },
  nodeCore: { width: 6, height: 6, borderRadius: 99, backgroundColor: '#d8e5c2' },
  nodeLabel: { position: 'absolute', right: 4, bottom: 2, color: 'rgba(238,243,243,0.72)', fontSize: 8, fontFamily: 'monospace' },
  firstPersonLabel: {
    position: 'absolute',
    bottom: 20,
    color: 'rgba(198,224,228,0.58)',
    fontSize: 9,
    fontFamily: 'monospace',
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  instruction: {
    position: 'absolute',
    bottom: 18,
    color: 'rgba(238,243,243,0.64)',
    fontSize: 10,
    textAlign: 'center',
  },
});

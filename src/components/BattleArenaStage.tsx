import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  ImageBackground,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { ArrowDir, GridUnit } from '../game/battle/grid/types';
import { availableArrows, linkingArrows, neighborCell } from '../game/battle/grid';
import { DEFAULT_EXPLORE_THEME } from '../game/art/themes';
import type { ExploreTheme } from '../game/art/themes/themeTypes';
import { CardLinkEdges } from './CardLinkEdges';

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
  bottomSafeArea?: number;
  phoneLandscape?: boolean;
  activeCell?: number | null;
  placementActive?: boolean;
  placementCells?: number[];
  fieldDropActive?: boolean;
  fieldDropOver?: boolean;
  fieldActivationKey?: string | null;
  grid: (GridUnit | null)[];
  onCameraBusyChange?: (busy: boolean) => void;
  onArenaFrameChange?: (frame: BattleArenaFrame) => void;
};

const CAMERA_MS = 420;
function isVisibleMonster(unit: GridUnit | null): boolean {
  return !!unit && (unit.role ?? 'unit') === 'unit';
}

function isActivatedOnBoard(grid: (GridUnit | null)[], cell: number): boolean {
  const target = grid[cell];
  if (!isVisibleMonster(target)) return false;
  return grid.some((other, otherCell) =>
    otherCell !== cell && isVisibleMonster(other) && linkingArrows(otherCell, other!, cell).length > 0,
  );
}

function mutualLinkDirections(grid: (GridUnit | null)[], cell: number): ArrowDir[] {
  const unit = grid[cell];
  if (!unit || !isVisibleMonster(unit)) return [];
  return unit.arrows.filter((direction) => {
    const neighbor = neighborCell(cell, direction);
    const other = neighbor == null ? null : grid[neighbor];
    return neighbor != null && isVisibleMonster(other) && linkingArrows(neighbor, other!, cell).length > 0;
  });
}

/**
 * One persistent 3x3 battle arena with two camera poses. The grid and units
 * never remount during camera changes; only the camera transform interpolates.
 */
export function BattleArenaStage({
  theme = DEFAULT_EXPLORE_THEME,
  cameraMode,
  cellSize,
  bottomSafeArea = 0,
  phoneLandscape = false,
  activeCell = null,
  placementActive = false,
  placementCells,
  fieldDropActive = false,
  fieldDropOver = false,
  fieldActivationKey = null,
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
  const fieldSweep = useRef(new Animated.Value(0)).current;
  const cellAura = useRef(new Animated.Value(0)).current;
  const summonProgressRef = useRef(new Map<string, Animated.Value>());
  const [summonProgress, setSummonProgress] = useState<ReadonlyMap<string, Animated.Value>>(
    () => new Map(),
  );
  const startedSummons = useRef(new Set<string>()).current;
  const initialFieldKey = useRef(fieldActivationKey);
  const [fieldSweepVisible, setFieldSweepVisible] = useState(false);
  const fieldThemeColor = useMemo(() => {
    const rgb = theme.look?.skyHorizon;
    if (!rgb) return '#d4e6a8';
    return `rgb(${rgb.map((channel) => Math.round(channel * 255)).join(',')})`;
  }, [theme.look?.skyHorizon]);

  useEffect(() => {
    const activeUnits = new Set<string>();
    const useNativeDriver = Platform.OS !== 'web';
    let mapChanged = false;
    grid.forEach((unit, cell) => {
      if (!unit) return;
      activeUnits.add(unit.uid);
      let progress = summonProgressRef.current.get(unit.uid);
      if (!progress) {
        progress = new Animated.Value(0);
        summonProgressRef.current.set(unit.uid, progress);
        mapChanged = true;
      }
      if (!startedSummons.has(unit.uid)) {
        startedSummons.add(unit.uid);
        progress.stopAnimation();
        progress.setValue(0);
        Animated.sequence([
          Animated.delay(cell * 35),
          Animated.timing(progress, {
            toValue: 1,
            duration: 460,
            easing: Easing.out(Easing.back(1.15)),
            useNativeDriver,
          }),
        ]).start();
      }
    });
    summonProgressRef.current.forEach((progress, uid) => {
      if (!activeUnits.has(uid)) {
        progress.stopAnimation();
        summonProgressRef.current.delete(uid);
        startedSummons.delete(uid);
        mapChanged = true;
      }
    });
    if (mapChanged) {
      // The ref owns the animation lifecycle; state only publishes a stable
      // snapshot so the render tree can read values without mutating during
      // render.
      setSummonProgress(new Map(summonProgressRef.current));
    }
  }, [grid, startedSummons]);

  useEffect(() => () => {
    summonProgressRef.current.forEach((progress) => progress.stopAnimation());
    summonProgressRef.current.clear();
    startedSummons.clear();
  }, [startedSummons]);

  useEffect(() => {
    if (initialFieldKey.current === fieldActivationKey) return;
    initialFieldKey.current = fieldActivationKey;
    if (!fieldActivationKey) return;
    fieldSweep.stopAnimation();
    fieldSweep.setValue(0);
    setFieldSweepVisible(true);
    Animated.sequence([
      Animated.timing(fieldSweep, { toValue: 1, duration: 560, easing: Easing.out(Easing.cubic), useNativeDriver }),
      Animated.timing(fieldSweep, { toValue: 2, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver }),
    ]).start(({ finished }) => {
      if (finished) setFieldSweepVisible(false);
    });
    return () => fieldSweep.stopAnimation();
  }, [fieldActivationKey, fieldSweep]);

  useEffect(() => {
    if (occupiedCount === 0) {
      cellAura.stopAnimation();
      cellAura.setValue(0);
      return;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(cellAura, { toValue: 1, duration: 1150, easing: Easing.inOut(Easing.sin), useNativeDriver }),
      Animated.timing(cellAura, { toValue: 0, duration: 1150, easing: Easing.inOut(Easing.sin), useNativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [cellAura, occupiedCount, useNativeDriver]);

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
          outputRange: ['46deg', '0deg'],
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
    <View onLayout={reportArenaFrame} style={[styles.root, bottomSafeArea > 0 && { paddingBottom: bottomSafeArea }]} accessibilityLabel={`3 by 3 battle arena, ${occupiedCount} occupied cells`}>
      <View pointerEvents="none" style={styles.horizon}>
        <View style={styles.horizonGlow} />
      </View>

      <View style={[styles.sceneViewport, phoneLandscape && styles.sceneViewportPhone]}>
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
                const summon = unit ? summonProgress.get(unit.uid) ?? null : null;
                const selected = activeCell === cell;
                const activated = isActivatedOnBoard(grid, cell);
                const mutualArrows = mutualLinkDirections(grid, cell);
                const capsuleTransform = {
                  transform: [
                    { translateY: camera.interpolate({ inputRange: [0, 1], outputRange: [Math.max(8, cellSize * 0.17), 0] }) },
                    { scale: camera.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) },
                  ],
                };
                return (
                  <View
                    key={`arena-cell-${cell}`}
                    style={[
                      styles.mapCell,
                      { width: cellSize, height: cellSize },
                      unit && styles.occupiedCell,
                      selected && styles.activeCell,
                      placementActive && !unit && (!placementCells || placementCells.includes(cell)) && styles.placementCell,
                    ]}
                  >
                  {unit ? (
                      <>
                        {summon ? (
                          <Animated.View
                            pointerEvents="none"
                            style={[
                              styles.summonBurst,
                              {
                                opacity: summon.interpolate({
                                  inputRange: [0, 0.18, 0.72, 1],
                                  outputRange: [0, 0.82, 0.24, 0],
                                  extrapolate: 'clamp',
                                }),
                                transform: [{
                                  scale: summon.interpolate({
                                    inputRange: [0, 0.72, 1],
                                    outputRange: [0.62, 1.18, 1.34],
                                    extrapolate: 'clamp',
                                  }),
                                }],
                              },
                            ]}
                          />
                        ) : null}
                        <Animated.View pointerEvents="none" style={[styles.unitCellAura, { opacity: cellAura.interpolate({ inputRange: [0, 1], outputRange: [0.28, 0.48] }) }]}>
                          <View style={styles.auraTop} /><View style={styles.auraRight} /><View style={styles.auraBottom} /><View style={styles.auraLeft} />
                        </Animated.View>
                        <CardLinkEdges arrows={unit.arrows} activated={activated} spentArrows={unit.spentArrows} mutualArrows={mutualArrows} emphasized={cameraMode === 'tactical'} />
                        <Animated.View style={[styles.unitSprite, { opacity: firstPersonOpacity, transform: [{ translateY: camera.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) }] }]} pointerEvents="none">
                          <Text style={styles.unitSpriteGlyph}>✦</Text>
                        </Animated.View>
                      <Animated.View
                        style={[
                          styles.unitMarker,
                          capsuleTransform,
                          summon
                            ? {
                                opacity: summon.interpolate({
                                  inputRange: [0, 0.22, 1],
                                  outputRange: [0, 1, 1],
                                  extrapolate: 'clamp',
                                }),
                                transform: [
                                  ...capsuleTransform.transform,
                                  {
                                    translateY: summon.interpolate({
                                      inputRange: [0, 1],
                                      outputRange: [18, 0],
                                      extrapolate: 'clamp',
                                    }),
                                  },
                                  {
                                    scale: summon.interpolate({
                                      inputRange: [0, 0.32, 1],
                                      outputRange: [0.5, 1.08, 1],
                                      extrapolate: 'clamp',
                                    }),
                                  },
                                ],
                              }
                            : null,
                        ]}
                      >
                        <Text style={styles.unitName} numberOfLines={1}>{unit.name}</Text>
                        <Text style={styles.unitStats}>{unit.role === 'spell' ? "Cast" : unit.faceDown ? `Set · DEF ${unit.def}` : `${unit.atk}/${unit.def}`}</Text>
                      </Animated.View>
                      </>
                    ) : (
                      <View style={styles.nodeCore} />
                    )}
                    <Text style={styles.nodeLabel}>{cell + 1}</Text>
                  </View>
                );
                })}
              </View>
              {fieldDropActive ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.fieldDropTarget,
                    fieldDropOver && styles.fieldDropTargetOver,
                  ]}
                >
                  <Text style={styles.fieldDropLabel}>
                    {fieldDropOver ? "Release to play field" : "Field slot"}
                  </Text>
                </View>
              ) : null}
              {fieldSweepVisible ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.fieldSweep,
                    {
                      backgroundColor: fieldThemeColor,
                      opacity: fieldSweep.interpolate({ inputRange: [0, 0.45, 1, 2], outputRange: [0, 0.82, 0.5, 0] }),
                      transform: [{ translateX: fieldSweep.interpolate({ inputRange: [0, 2], outputRange: [-boardSize, boardSize] }) }, { skewX: '-18deg' }],
                    },
                  ]}
                />
              ) : null}
            </ImageBackground>
          </View>
        </Animated.View>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 12,
    backgroundColor: '#2e2b25',
  },
  horizon: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 32,
    backgroundColor: '#2e2b25',
  },
  horizonGlow: {
    position: 'absolute',
    top: '34%',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(198,113,57,0.22)',
    shadowColor: '#c67139',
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
  sceneViewportPhone: {
    height: '100%',
    marginTop: 0,
  },
  mapFrame: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(245,234,216,0.18)',
    backgroundColor: 'rgba(46,43,37,0.92)',
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 6,
  },
  mapCanvas: { position: 'relative', overflow: 'hidden', borderRadius: 20, backgroundColor: '#3a352c' },
  textureImage: { opacity: 0.52 },
  mapGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fieldDropTarget: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'rgba(212,230,168,0.78)',
    backgroundColor: 'rgba(90,112,64,0.42)',
  },
  fieldDropTargetOver: {
    borderColor: '#f3f6cf',
    backgroundColor: 'rgba(142,168,91,0.62)',
    shadowColor: '#d4e6a8',
    shadowOpacity: 0.8,
    shadowRadius: 18,
    elevation: 8,
  },
  fieldDropLabel: {
    color: '#f0fae1',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.1,
    textShadowColor: 'rgba(22,29,18,0.8)',
    textShadowRadius: 4,
  },
  fieldSweep: {
    position: 'absolute',
    top: -300,
    bottom: -300,
    left: 0,
    width: 34,
    shadowColor: '#fff',
    shadowOpacity: 0.85,
    shadowRadius: 18,
    elevation: 10,
  },
  mapCell: {
    overflow: 'visible',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(245,234,216,0.42)',
    backgroundColor: 'rgba(245,234,216,0.10)',
  },
  occupiedCell: { backgroundColor: 'rgba(245,234,216,0.16)', borderColor: '#f6a06b' },
  placementCell: {
    backgroundColor: 'rgba(198,113,57,0.26)',
    borderColor: '#f6a06b',
  },
  activeCell: {
    backgroundColor: 'rgba(198,113,57,0.34)',
    borderColor: '#ffc6a5',
    borderWidth: 2.5,
    shadowColor: '#c67139',
    shadowOpacity: 0.8,
    shadowRadius: 9,
  },
  unitMarker: {
    position: 'absolute',
    top: '50%',
    marginTop: -20,
    width: '86%',
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#f6a06b',
    backgroundColor: '#fff2eb',
    overflow: 'visible',
  },
  unitCellAura: { ...StyleSheet.absoluteFill, overflow: 'hidden', borderRadius: 20 },
  summonBurst: {
    ...StyleSheet.absoluteFill,
    margin: 7,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#d4e6a8',
    shadowColor: '#d4e6a8',
    shadowOpacity: 0.85,
    shadowRadius: 12,
    elevation: 8,
  },
  auraTop: { position: 'absolute', top: 3, left: '16%', right: '16%', height: 3, backgroundColor: 'rgba(139,223,239,0.22)', shadowColor: '#8be9f7', shadowOpacity: 0.48, shadowRadius: 7 },
  auraRight: { position: 'absolute', right: 3, top: '16%', bottom: '16%', width: 3, backgroundColor: 'rgba(139,223,239,0.18)', shadowColor: '#8be9f7', shadowOpacity: 0.44, shadowRadius: 7 },
  auraBottom: { position: 'absolute', bottom: 3, left: '16%', right: '16%', height: 3, backgroundColor: 'rgba(139,223,239,0.18)', shadowColor: '#8be9f7', shadowOpacity: 0.44, shadowRadius: 7 },
  auraLeft: { position: 'absolute', left: 3, top: '16%', bottom: '16%', width: 3, backgroundColor: 'rgba(139,223,239,0.18)', shadowColor: '#8be9f7', shadowOpacity: 0.44, shadowRadius: 7 },
  unitSprite: { position: 'absolute', top: '13%', alignSelf: 'center', width: '58%', height: '42%', alignItems: 'center', justifyContent: 'center' },
  unitSpriteGlyph: { color: 'rgba(204,244,248,0.55)', fontSize: 29, textShadowColor: '#80edff', textShadowRadius: 8 },
  unitName: { color: '#201e1d', fontSize: 11, fontWeight: '900', letterSpacing: 0.2, textShadowColor: 'rgba(255,255,255,0.95)', textShadowRadius: 1 },
  unitStats: { color: '#71340f', fontSize: 10, fontFamily: 'monospace', fontWeight: '800', marginTop: 2 },
  nodeCore: { width: 6, height: 6, borderRadius: 99, backgroundColor: '#aebf92' },
  nodeLabel: { position: 'absolute', right: 4, bottom: 2, color: 'rgba(245,234,216,0.72)', fontSize: 8, fontFamily: 'monospace' },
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

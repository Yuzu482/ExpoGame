import { useEffect, useMemo, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  Gesture,
  GestureDetector,
} from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';

import { DEFAULT_EXPLORE_THEME } from '../game/art/themes';
import type { MapData, MapNodeType } from '../game/map/mapData';
import { getBlockAt } from '../game/player/behaviours/movement';
import { isCellRevealed } from '../game/map/fogOfWar';
import { mapNodesFromBlocks } from '../game/map/mapData';
import { colors } from '../theme/colors';

const TILE_COLORS = DEFAULT_EXPLORE_THEME.minimap;

const ZOOM_MIN = 0.6;
const ZOOM_MAX = 2.4;
const ZOOM_STEP = 0.2;
const GRID_PAD = 10;
const GRID_GAP = 3;

const KEY_NODE_TYPES = new Set<MapNodeType>([
  'entrance',
  'exit',
  'elite',
  'boss',
  'shop',
]);

const NODE_COLOR: Record<MapNodeType, string> = {
  entrance: '#57a6e7',
  exit: '#52d98a',
  elite: '#b467e8',
  boss: '#ff3344',
  shop: '#f0c53f',
  event: '#45c2d9',
  chest: '#d9993f',
  battle: '#ef5b4a',
};

const NODE_LABEL_CN: Record<MapNodeType, string> = {
  entrance: "Entrance",
  exit: "Exit",
  elite: "Elite",
  boss: "Boss",
  shop: "Shop",
  event: "Event",
  chest: "Treasure",
  battle: "Battle",
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function densityTier(zoom: number): 0 | 1 | 2 {
  if (zoom < 0.9) return 0;
  if (zoom < 1.6) return 1;
  return 2;
}

function NodeIcon({
  type,
  size,
  color,
}: {
  type: MapNodeType;
  size: number;
  color: string;
}) {
  switch (type) {
    case 'entrance':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M13 8l4 4-4 4"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M9 12h8"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'exit':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M11 16l-4-4 4-4"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M15 12H3"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'elite':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <Path d="M12 2l2.9 6.9L22 9.5l-5.5 4.8L18 22l-6-3.6L6 22l1.5-7.7L2 9.5l7.1-.6L12 2Z" />
        </Svg>
      );
    case 'boss':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <Path d="M3 18h18l-1-9-4 4-4-6-4 6-4-4-1 9Z" />
        </Svg>
      );
    case 'shop':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M6 8h12l-1 12H7L6 8Z"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M9 8V6a3 3 0 0 1 6 0v2"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'event':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <Path d="M12 3l3 6 6 3-6 3-3 6-3-6-6-3 6-3 3-6Z" />
        </Svg>
      );
    case 'chest':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect
            x={4}
            y={8}
            width={16}
            height={11}
            rx={1}
            stroke={color}
            strokeWidth={2.2}
          />
          <Path
            d="M4 8l8-4 8 4"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M12 12v7"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'battle':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M5 19L19 5"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <Path
            d="M19 19L5 5"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <Circle cx={5} cy={19} r={1.6} fill={color} />
          <Circle cx={19} cy={19} r={1.6} fill={color} />
        </Svg>
      );
  }
}

function PlayerMarker({ headingDeg }: { headingDeg: number }) {
  const pulse = useMemo(() => new Animated.Value(0), []);
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.playerWrap} pointerEvents="none">
      <Animated.View
        style={[
          styles.playerPulseRing,
          {
            opacity: pulse.interpolate({
              inputRange: [0, 0.15, 1],
              outputRange: [0.55, 0.5, 0],
            }),
            transform: [
              {
                scale: pulse.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.85, 1.5],
                }),
              },
            ],
          },
        ]}
      />
      <View style={{ transform: [{ rotate: `${headingDeg}deg` }] }}>
        <Svg width={32} height={32} viewBox="0 0 100 100">
          <Path
            d="M50,50 28,6 72,6"
            fill="#8fd0ff"
            opacity={0.55}
          />
          <Circle
            cx={50}
            cy={50}
            r={16}
            fill="none"
            stroke="#57a6e7"
            strokeWidth={2}
            opacity={0.5}
          />
          <Circle
            cx={50}
            cy={50}
            r={9}
            fill="#57a6e7"
            stroke="#f5f3ee"
            strokeWidth={2.5}
          />
          <Path d="M50,30 44,42 56,42Z" fill="#f5f3ee" />
        </Svg>
      </View>
    </View>
  );
}

export type TacticalMapOverlayProps = {
  visible: boolean;
  onClose: () => void;
  map: MapData;
  mapLabel: string;
  playerPos: { x: number; y: number };
  revealedCells: readonly string[];
  /** World bearing in degrees, 0 = north, clockwise (same convention as CompassHud). */
  headingDeg: number;
  insetTop: number;
  insetBottom: number;
  insetLeft: number;
  insetRight: number;
};

export function TacticalMapOverlay({
  visible,
  onClose,
  map,
  mapLabel,
  playerPos,
  revealedCells,
  headingDeg,
  insetTop,
  insetBottom,
  insetLeft,
  insetRight,
}: TacticalMapOverlayProps) {
  const [zoom, setZoom] = useState(1.15);
  const zoomShared = useSharedValue(1.15);
  const pinchStartZoom = useSharedValue(1.15);

  useEffect(() => {
    zoomShared.value = zoom;
  }, [zoom, zoomShared]);

  const zoomIn = () =>
    setZoom((z) => clamp(Math.round((z + ZOOM_STEP) * 100) / 100, ZOOM_MIN, ZOOM_MAX));
  const zoomOut = () =>
    setZoom((z) => clamp(Math.round((z - ZOOM_STEP) * 100) / 100, ZOOM_MIN, ZOOM_MAX));

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .onStart(() => {
          'worklet';
          pinchStartZoom.value = zoomShared.value;
        })
        .onUpdate((e) => {
          'worklet';
          const next = Math.max(
            ZOOM_MIN,
            Math.min(ZOOM_MAX, pinchStartZoom.value * e.scale),
          );
          runOnJS(setZoom)(Math.round(next * 100) / 100);
        }),
    [pinchStartZoom, zoomShared],
  );

  const tier = densityTier(zoom);
  const cellSize = clamp(Math.round(30 * zoom), 18, 58);
  const badgeSize = clamp(Math.round(cellSize * 0.64), 14, 30);
  const iconPx = Math.round(badgeSize * 0.6);
  const nodeByCell = useMemo(
    () =>
      new Map(
        mapNodesFromBlocks(map.blocks, map.width).map((node) => [
          `${node.x},${node.y}`,
          node,
        ]),
      ),
    [map.blocks, map.width],
  );

  const { rows, labels } = useMemo(() => {
    const labelList: Array<{
      key: string;
      text: string;
      color: string;
      left: number;
      top: number;
    }> = [];
    const rowList = Array.from({ length: map.height }, (_, y) =>
      Array.from({ length: map.width }, (_, x) => {
        const revealed = isCellRevealed(revealedCells, x, y);
        const blockType = getBlockAt(map, x, y);
        const node = revealed ? nodeByCell.get(`${x},${y}`) : undefined;
        const isPlayer = x === playerPos.x && y === playerPos.y;
        const showGlyph =
          !isPlayer &&
          !!node &&
          (tier === 2 || KEY_NODE_TYPES.has(node.type));
        if (showGlyph && node && tier >= 1) {
          labelList.push({
            key: `label-${x}-${y}`,
            text: NODE_LABEL_CN[node.type],
            color: NODE_COLOR[node.type],
            left: GRID_PAD + x * (cellSize + GRID_GAP) + cellSize / 2,
            top: GRID_PAD + y * (cellSize + GRID_GAP) + cellSize + 2,
          });
        }
        return {
          key: `${x}-${y}`,
          x,
          y,
          isPlayer,
          showGlyph,
          node,
          bg: revealed ? (TILE_COLORS[blockType] ?? '#1a1a1a') : '#081018',
        };
      }),
    );
    return { rows: rowList, labels: labelList };
  }, [map, playerPos.x, playerPos.y, tier, cellSize, revealedCells, nodeByCell]);

  const densityLabel =
    tier === 0 ? "Overview" : tier === 1 ? "Key locations" : "All details";
  const densityHint =
    tier === 0
      ? "Terrain and key locations."
      : tier === 1
        ? "Elites, bosses, shops and exits."
        : "All locations and coordinates.";
  const densityTint =
    tier === 0
      ? 'rgba(245,245,245,0.05)'
      : tier === 1
        ? 'rgba(87,166,231,0.12)'
        : 'rgba(87,166,231,0.2)';
  const densityBorder =
    tier === 0 ? 'rgba(245,245,245,0.12)' : 'rgba(87,166,231,0.35)';

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss map" />
      <View
        style={[
          styles.panel,
          {
            marginTop: Math.max(insetTop, 12),
            marginBottom: Math.max(insetBottom, 12),
            marginLeft: Math.max(insetLeft, 14),
            marginRight: Math.max(insetRight, 14),
          },
        ]}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>TACTICAL MAP</Text>
            <Text style={styles.title}>{mapLabel}</Text>
          </View>
          <View style={styles.headerActions}>
            <View style={styles.zoomGroup}>
              <Pressable
                style={styles.zoomBtn}
                onPress={zoomOut}
                disabled={zoom <= ZOOM_MIN}
                accessibilityRole="button"
                accessibilityLabel="Zoom map out"
                accessibilityHint="Decreases the map zoom level"
                accessibilityState={{ disabled: zoom <= ZOOM_MIN }}
              >
                <Ionicons name="remove" size={13} color={colors.ink} />
              </Pressable>
              <Text style={styles.zoomPct}>{Math.round(zoom * 100)}%</Text>
              <Pressable
                style={styles.zoomBtn}
                onPress={zoomIn}
                disabled={zoom >= ZOOM_MAX}
                accessibilityRole="button"
                accessibilityLabel="Zoom map in"
                accessibilityHint="Increases the map zoom level"
                accessibilityState={{ disabled: zoom >= ZOOM_MAX }}
              >
                <Ionicons name="add" size={13} color={colors.ink} />
              </Pressable>
            </View>
            <Pressable
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close map"
              accessibilityHint="Closes the tactical map"
              accessibilityState={{ disabled: false }}
            >
              <Ionicons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>
        </View>

        <View style={styles.toolbar}>
          <View
            style={[
              styles.densityPill,
              { backgroundColor: densityTint, borderColor: densityBorder },
            ]}
          >
            <View style={styles.densityDot} />
            <Text style={styles.densityText}>Detail: {densityLabel}</Text>
          </View>
        </View>

        <GestureDetector gesture={pinchGesture}>
          <ScrollView horizontal contentContainerStyle={styles.scrollOuter}>
            <ScrollView contentContainerStyle={styles.scrollInner}>
              <View style={styles.gridWrap}>
                <View style={{ padding: GRID_PAD, gap: GRID_GAP }}>
                  {rows.map((row, y) => (
                    <View key={y} style={styles.gridRow}>
                      {row.map((cell) => (
                        <View
                          key={cell.key}
                          style={[
                            styles.cell,
                            {
                              width: cellSize,
                              height: cellSize,
                              backgroundColor: cell.isPlayer
                                ? '#1a2630'
                                : cell.bg,
                            },
                          ]}
                        >
                          {cell.isPlayer ? (
                            <PlayerMarker headingDeg={headingDeg} />
                          ) : null}
                          {cell.showGlyph && cell.node ? (
                            <View
                              style={[
                                styles.badge,
                                {
                                  width: badgeSize,
                                  height: badgeSize,
                                  borderRadius: badgeSize / 2,
                                  backgroundColor: `${NODE_COLOR[cell.node.type]}26`,
                                  borderColor: NODE_COLOR[cell.node.type],
                                },
                              ]}
                            >
                              <NodeIcon
                                type={cell.node.type}
                                size={iconPx}
                                color={NODE_COLOR[cell.node.type]}
                              />
                            </View>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                  {labels.map((l) => (
                    <Text
                      key={l.key}
                      style={[
                        styles.nodeLabel,
                        {
                          left: l.left - 40,
                          top: l.top,
                          width: 80,
                          color: l.color,
                        },
                      ]}
                    >
                      {l.text}
                    </Text>
                  ))}
                </View>
              </View>
            </ScrollView>
          </ScrollView>
        </GestureDetector>

        <View style={styles.footer}>
          <Text style={styles.footerHint}>{densityHint}</Text>
          {tier === 2 ? (
            <Text style={styles.legend}>
              E Entrance · X Exit · L Elite · O Boss · S Shop · V Event · C Chest · B Battle</Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(3,8,12,0.82)',
  },
  panel: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '92%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(232,213,163,0.22)',
    backgroundColor: 'rgba(8,9,12,0.92)',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  eyebrow: {
    color: '#57a6e7',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
  },
  title: {
    color: colors.ink,
    fontSize: 19,
    fontWeight: '700',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  zoomGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245,245,245,0.06)',
    borderRadius: 8,
    padding: 3,
  },
  zoomBtn: {
    width: 44,
    height: 44,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,245,245,0.08)',
  },
  zoomPct: {
    minWidth: 38,
    textAlign: 'center',
    fontSize: 11,
    color: 'rgba(245,243,238,0.7)',
    fontVariant: ['tabular-nums'],
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,245,245,0.06)',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  densityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  densityDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#57a6e7',
  },
  densityText: {
    fontSize: 11,
    color: 'rgba(245,243,238,0.85)',
    letterSpacing: 0.2,
  },
  scrollOuter: {
    flexGrow: 1,
  },
  scrollInner: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  gridWrap: {
    position: 'relative',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(198,224,228,0.18)',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  gridRow: {
    flexDirection: 'row',
    gap: GRID_GAP,
  },
  cell: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 3,
  },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  playerWrap: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerPulseRing: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#57a6e7',
  },
  nodeLabel: {
    position: 'absolute',
    textAlign: 'center',
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.2,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(5,7,10,0.7)',
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  footerHint: {
    fontSize: 10.5,
    color: 'rgba(245,243,238,0.4)',
  },
  legend: {
    fontSize: 10,
    color: 'rgba(245,243,238,0.32)',
    marginTop: 4,
  },
});

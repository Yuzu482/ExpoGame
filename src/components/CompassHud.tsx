import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

/** Node types the compass can plot (matches MapNodeType minus entrance). */
export type CompassBlipType =
  | 'battle'
  | 'elite'
  | 'event'
  | 'shop'
  | 'boss'
  | 'chest';

export type CompassBlip = {
  id: string;
  type: CompassBlipType;
  /** Straight-line grid steps from the player. */
  distance: number;
  /** World bearing in degrees, 0 = north, clockwise. */
  bearingDeg: number;
};

export type CompassExitInfo =
  | { kind: 'unavailable' }
  | { kind: 'undiscovered'; distance: number | null }
  | {
      kind: 'discovered';
      /** Walkable-path steps from the player. */
      distance: number;
      /** World bearing in degrees, 0 = north, clockwise. */
      bearingDeg: number;
    };

export type CompassHudProps = {
  /** Player facing, degrees, 0 = north, clockwise (matches CompassBlip.bearingDeg). */
  headingDeg: number;
  /** Points of interest other than the exit. */
  blips: CompassBlip[];
  /** Explicit availability/discovery state for the current map's exit. */
  exit: CompassExitInfo;
  width?: number;
  /** Compact ribbon used by short landscape phones; desktop keeps the full ribbon. */
  compact?: boolean;
};

function exitDistanceHint(distance: number | null): string {
  if (distance == null) return "Distance unknown";
  if (distance <= 7) return "Close";
  if (distance <= 15) return "Nearby";
  if (distance <= 27) return "Far";
  return "Distant";
}

const TYPE_STYLE: Record<
  CompassBlipType,
  { color: string; bg: string; glyph: string }
> = {
  battle: { color: '#ef5b4a', bg: 'rgba(239,91,74,0.22)', glyph: '⚔' },
  elite: { color: '#b467e8', bg: 'rgba(180,103,232,0.22)', glyph: '★' },
  event: { color: '#45c2d9', bg: 'rgba(69,194,217,0.22)', glyph: '❖' },
  shop: { color: '#f0c53f', bg: 'rgba(240,197,63,0.2)', glyph: '$' },
  boss: { color: '#ff3344', bg: 'rgba(255,51,68,0.22)', glyph: '☠' },
  chest: { color: '#d9993f', bg: 'rgba(217,153,63,0.2)', glyph: '▣' },
};

const EXIT_COLOR = '#52d98a';

const HEADING_LABEL: Record<'N' | 'E' | 'S' | 'W', string> = {
  N: "N",
  E: "E",
  S: "S",
  W: "W",
};

const DIR_LABELS = [
  "Ahead",
  "Ahead right",
  "Right",
  "Behind right",
  "Behind",
  "Behind left",
  "Left",
  "Ahead left",
] as const;

/** Signed shortest delta into (-180, 180]. */
function shortestDelta(target: number, source: number): number {
  return (((target - source + 540) % 360) + 360) % 360 - 180;
}

function headingLetter(deg: number): 'N' | 'E' | 'S' | 'W' {
  const n = ((deg % 360) + 360) % 360;
  if (n < 45 || n >= 315) return 'N';
  if (n < 135) return 'E';
  if (n < 225) return 'S';
  return 'W';
}

function bearingLabel(delta: number): string {
  const idx = (Math.round(delta / 45) + 8) % 8;
  return DIR_LABELS[idx];
}

const TRACK_HEIGHT = 56;
const HALF_SPAN_DEG = 68;
const TICK_STEP = 23;
/** Reserved width at each edge for the off-track cluster badge (see ClusterIndicator). */
const CLUSTER_ZONE = 44;

export function CompassHud({
  headingDeg,
  blips,
  exit: exitState,
  width = 480,
  compact = false,
}: CompassHudProps) {
  const center = width / 2;
  const pxPerDeg = center / HALF_SPAN_DEG;

  const placed = useMemo(() => {
    const onTrack: Array<{ blip: CompassBlip; x: number; delta: number }> = [];
    const clusterLeft: Array<{ blip: CompassBlip; delta: number }> = [];
    const clusterRight: Array<{ blip: CompassBlip; delta: number }> = [];
    for (const blip of blips) {
      const delta = shortestDelta(blip.bearingDeg, headingDeg);
      if (Math.abs(delta) <= HALF_SPAN_DEG) {
        onTrack.push({ blip, x: center + delta * pxPerDeg, delta });
      } else if (delta < 0) {
        clusterLeft.push({ blip, delta });
      } else {
        clusterRight.push({ blip, delta });
      }
    }
    onTrack.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
    clusterLeft.sort((a, b) => a.blip.distance - b.blip.distance);
    clusterRight.sort((a, b) => a.blip.distance - b.blip.distance);
    return { onTrack, clusterLeft, clusterRight };
  }, [blips, headingDeg, center, pxPerDeg]);

  const nearest = useMemo(() => {
    if (blips.length === 0) return null;
    return blips.reduce((best, b) => (b.distance < best.distance ? b : best));
  }, [blips]);

  const letter = headingLetter(headingDeg);
  const exitFound = exitState.kind === 'discovered';
  const exitUndiscovered = exitState.kind === 'undiscovered';
  // Keep the legacy ribbon rendering on a concrete position only for a
  // discovered exit. Undiscovered exits deliberately receive no direction.
  const exit = exitFound
    ? exitState
    : exitUndiscovered
      ? { distance: exitState.distance ?? 99, bearingDeg: 0 }
      : null;
  const exitDelta =
    exitState.kind === 'discovered'
      ? shortestDelta(exitState.bearingDeg, headingDeg)
      : 0;

  // A precise position marker on the ribbon itself, not just the status
  // pill's text — only once the exit reads as "found" (an undiscovered
  // exit only gets the vague pill text, no marker, so the ribbon doesn't
  // contradict "Not found"). Clamped away from the outer edges so it never
  // sits underneath an edge cluster badge when a POI is clustered nearby.
  const exitOnTrackX =
    exitFound && Math.abs(exitDelta) <= HALF_SPAN_DEG
      ? Math.min(
          width - CLUSTER_ZONE,
          Math.max(CLUSTER_ZONE, center + exitDelta * pxPerDeg),
        )
      : null;
  const exitEdgeSide: 'left' | 'right' | null =
    exitFound && exitOnTrackX === null
      ? exitDelta < 0
        ? 'left'
        : 'right'
      : null;

  const tickCount = Math.ceil(width / TICK_STEP) + 1;
  const ticks = Array.from({ length: tickCount }, (_, i) => i * TICK_STEP);
  const trackHeight = compact ? 42 : TRACK_HEIGHT;

  const cardinals: Array<{ label: string; bearing: number }> = [
    { label: 'N', bearing: 0 },
    { label: 'E', bearing: 90 },
    { label: 'S', bearing: 180 },
    { label: 'W', bearing: 270 },
  ];

  return (
    <View style={[styles.panel, compact && styles.panelCompact, { width }]}>
      <View style={styles.headerRow}>
        <View style={[styles.headingBlock, compact && styles.headingBlockCompact]}>
          <Text style={[styles.headingLetter, compact && styles.headingLetterCompact]}>{letter}</Text>
          <Text style={[styles.headingCn, compact && styles.headingCnCompact]}>{HEADING_LABEL[letter]}</Text>
        </View>

        <View style={styles.exitPill}>
          <View
            style={[
              styles.exitBadge,
              {
                borderColor: exitFound
                  ? EXIT_COLOR
                : exitUndiscovered
                    ? 'rgba(232,213,163,0.55)'
                    : 'rgba(154,161,173,0.4)',
                backgroundColor: exitFound
                  ? 'rgba(82,217,138,0.22)'
                  : 'transparent',
                borderStyle: exitUndiscovered ? 'dashed' : 'solid',
              },
            ]}
          >
            {exitFound ? (
              <MaterialCommunityIcons name="exit-run" size={11} color={EXIT_COLOR} />
            ) : (
              <Text
                style={[
                  styles.exitBadgeGlyph,
                  {
                    color: exitUndiscovered
                      ? 'rgba(232,213,163,0.6)'
                      : 'rgba(154,161,173,0.55)',
                  },
                ]}
              >
                {exit ? '?' : '–'}
              </Text>
            )}
          </View>
          <Text
            style={[
              styles.exitText,
              compact && styles.exitTextCompact,
              {
                color: exitFound
                  ? EXIT_COLOR
                  : exitUndiscovered
                    ? 'rgba(232,213,163,0.65)'
                    : 'rgba(154,161,173,0.6)',
              },
            ]}
          >
            {exitFound
              ? `Exit · ${exit!.distance} steps · ${bearingLabel(exitDelta)}`
              : exitUndiscovered
                ? `Exit unseen · ${exitDistanceHint(exitState.distance)}`
                : "No exit"}
          </Text>
          <Text
            style={[
              styles.exitText,
              { display: 'none' },
              {
                color: exitFound
                  ? EXIT_COLOR
                  : exitUndiscovered
                    ? 'rgba(232,213,163,0.65)'
                    : 'rgba(154,161,173,0.6)',
              },
            ]}
          >
            {exitFound
              ? `Exit · ${exit!.distance} steps · ${bearingLabel(exitDelta)}`
              : exit
                ? "Exit unseen · Far"
                : "No exit"}
          </Text>
        </View>

        {nearest ? (
          <View
            style={[
              styles.nearestPill,
              compact && styles.nearestPillCompact,
              {
                backgroundColor: TYPE_STYLE[nearest.type].bg,
                borderColor: TYPE_STYLE[nearest.type].color,
              },
            ]}
          >
            <View
              style={[
                styles.nearestBadge,
                compact && styles.nearestBadgeCompact,
                {
                  backgroundColor: TYPE_STYLE[nearest.type].bg,
                  borderColor: TYPE_STYLE[nearest.type].color,
                },
              ]}
            >
              <Text
                style={[
                  styles.nearestGlyph,
                  compact && styles.nearestGlyphCompact,
                  { color: TYPE_STYLE[nearest.type].color },
                ]}
              >
                {TYPE_STYLE[nearest.type].glyph}
              </Text>
            </View>
            <Text style={[styles.nearestText, compact && styles.nearestTextCompact]}>
              {nearest.distance}  steps · {bearingLabel(
                shortestDelta(nearest.bearingDeg, headingDeg),
              )}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.track, { height: trackHeight }]}>
        <Svg
          style={StyleSheet.absoluteFill}
          width={width}
          height={trackHeight}
        >
          {ticks.map((x) => (
            <Line
              key={x}
              x1={x}
              y1={0}
              x2={x}
              y2={TRACK_HEIGHT}
              stroke="rgba(232,213,163,0.14)"
              strokeWidth={1}
            />
          ))}
        </Svg>

        {cardinals.map(({ label, bearing }) => {
          const delta = shortestDelta(bearing, headingDeg);
          if (Math.abs(delta) > HALF_SPAN_DEG + 20) return null;
          const x = center + delta * pxPerDeg;
          return (
            <Text
              key={label}
              style={[
                styles.cardinalLabel,
                label === letter && styles.cardinalLabelActive,
                { left: x - 8, top: compact ? 4 : 6 },
              ]}
            >
              {label}
            </Text>
          );
        })}

        {placed.onTrack.map(({ blip, x }) => {
          const style = TYPE_STYLE[blip.type];
          const featured = nearest && blip.id === nearest.id;
          const size = featured ? 24 : 22;
          return (
            <View
              key={blip.id}
              style={[styles.blipWrap, { left: x - size / 2, top: compact ? 14 : 22 }]}
            >
              <View
                style={[
                  styles.blipDot,
                  {
                    width: size,
                    height: size,
                    borderRadius: size / 2,
                    backgroundColor: style.bg,
                    borderColor: style.color,
                  },
                ]}
              >
                <Text style={[styles.blipGlyph, { color: style.color }]}>
                  {style.glyph}
                </Text>
              </View>
              <Text style={[styles.blipDistance, { color: style.color }]}>
                {blip.distance}
              </Text>
            </View>
          );
        })}

        {exitOnTrackX != null ? (
          <View
            style={[styles.exitMarkerWrap, compact && styles.exitMarkerWrapCompact, { left: exitOnTrackX - 13 }]}
            pointerEvents="none"
          >
            <View style={[styles.exitMarkerDot, compact && styles.exitMarkerDotCompact]}>
              <MaterialCommunityIcons name="exit-run" size={compact ? 13 : 15} color={EXIT_COLOR} />
            </View>
            <Text style={[styles.exitMarkerLabel, compact && styles.exitMarkerLabelCompact]}>{exit!.distance}</Text>
          </View>
        ) : null}

        <View style={styles.headingBar} pointerEvents="none" />
        <View style={styles.headingArrow} pointerEvents="none" />

        <LinearGradient
          colors={['rgba(8,9,12,0.95)', 'rgba(8,9,12,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.edgeMaskLeft}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['rgba(8,9,12,0)', 'rgba(8,9,12,0.95)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.edgeMaskRight}
          pointerEvents="none"
        />

        {placed.clusterLeft.length > 0 ? (
          <ClusterIndicator side="left" items={placed.clusterLeft} />
        ) : null}
        {placed.clusterRight.length > 0 ? (
          <ClusterIndicator side="right" items={placed.clusterRight} />
        ) : null}

        {exitEdgeSide ? (
          <View
            style={[
              styles.exitEdgeWrap,
              compact && styles.exitEdgeWrapCompact,
              exitEdgeSide === 'left' ? { left: 34 } : { right: 34 },
            ]}
            pointerEvents="none"
          >
            <View style={[styles.exitEdgeBadge, compact && styles.exitEdgeBadgeCompact]}>
              <Ionicons
                name={
                  exitEdgeSide === 'left' ? 'chevron-back' : 'chevron-forward'
                }
                size={compact ? 10 : 11}
                color={EXIT_COLOR}
              />
            </View>
            <Text style={[styles.exitEdgeLabel, compact && styles.exitEdgeLabelCompact]}>{exit!.distance}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function ClusterIndicator({
  side,
  items,
}: {
  side: 'left' | 'right';
  items: Array<{ blip: CompassBlip; delta: number }>;
}) {
  const nearest = items[0]!.blip;
  const style = TYPE_STYLE[nearest.type];
  return (
    <View
      style={[
        styles.clusterWrap,
        side === 'left' ? { left: 4 } : { right: 4 },
      ]}
      pointerEvents="none"
    >
      <View style={styles.clusterBadgeWrap}>
        <View
          style={[
            styles.clusterBadge,
            { backgroundColor: style.bg, borderColor: style.color },
          ]}
        >
          <Ionicons
            name={side === 'left' ? 'chevron-back' : 'chevron-forward'}
            size={12}
            color={style.color}
          />
        </View>
        {items.length > 1 ? (
          <View style={[styles.clusterCount, { backgroundColor: style.color }]}>
            <Text style={styles.clusterCountText}>{items.length}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.clusterDistance, { color: style.color }]}>
        {nearest.distance}
        {items.length > 1 ? '+' : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: 10,
    backgroundColor: 'rgba(8,9,12,0.72)',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  panelCompact: {
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  headingBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  headingBlockCompact: {
    gap: 5,
  },
  headingLetter: {
    color: '#f5c56b',
    fontSize: 26,
    fontWeight: '700',
    lineHeight: 28,
  },
  headingLetterCompact: {
    fontSize: 21,
    lineHeight: 23,
  },
  headingCn: {
    color: '#e8d5a3',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  headingCnCompact: {
    fontSize: 10,
    letterSpacing: 0.4,
  },
  exitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  exitBadge: {
    width: 15,
    height: 15,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitBadgeGlyph: {
    fontSize: 8,
    fontWeight: '700',
  },
  exitText: {
    fontSize: 10,
    fontWeight: '600',
    flexShrink: 1,
  },
  exitTextCompact: {
    fontSize: 9,
  },
  nearestPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
  },
  nearestPillCompact: {
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 6,
  },
  nearestBadge: {
    width: 16,
    height: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nearestBadgeCompact: {
    width: 14,
    height: 14,
  },
  nearestGlyph: {
    fontSize: 9,
    lineHeight: 10,
  },
  nearestGlyphCompact: {
    fontSize: 8,
    lineHeight: 9,
  },
  nearestText: {
    color: '#f3eee1',
    fontSize: 11,
    fontWeight: '700',
  },
  nearestTextCompact: {
    fontSize: 9,
  },
  track: {
    position: 'relative',
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(232,213,163,0.2)',
  },
  cardinalLabel: {
    position: 'absolute',
    width: 16,
    textAlign: 'center',
    color: 'rgba(232,213,163,0.75)',
    fontSize: 10,
    fontWeight: '800',
  },
  cardinalLabelActive: {
    color: 'rgba(232,213,163,0.95)',
  },
  headingBar: {
    position: 'absolute',
    left: '50%',
    marginLeft: -1,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: '#f5c56b',
    shadowColor: '#f5c56b',
    shadowOpacity: 0.7,
    shadowRadius: 6,
  },
  headingArrow: {
    position: 'absolute',
    left: '50%',
    marginLeft: -6,
    bottom: -1,
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderBottomWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#f5c56b',
  },
  edgeMaskLeft: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 36,
  },
  edgeMaskRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 36,
  },
  blipWrap: {
    position: 'absolute',
    alignItems: 'center',
    gap: 2,
  },
  blipDot: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  blipGlyph: {
    fontSize: 11,
    lineHeight: 13,
  },
  blipDistance: {
    fontSize: 10,
    fontWeight: '700',
  },
  exitMarkerWrap: {
    position: 'absolute',
    top: 20,
    width: 26,
    alignItems: 'center',
    gap: 2,
  },
  exitMarkerWrapCompact: {
    top: 12,
    gap: 1,
  },
  exitMarkerDot: {
    width: 26,
    height: 26,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: EXIT_COLOR,
    backgroundColor: 'rgba(82,217,138,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: EXIT_COLOR,
    shadowOpacity: 0.8,
    shadowRadius: 5,
  },
  exitMarkerDotCompact: {
    width: 22,
    height: 22,
  },
  exitMarkerLabel: {
    color: EXIT_COLOR,
    fontSize: 10,
    fontWeight: '800',
  },
  exitMarkerLabelCompact: {
    fontSize: 9,
  },
  exitEdgeWrap: {
    position: 'absolute',
    top: 6,
    alignItems: 'center',
    gap: 1,
  },
  exitEdgeWrapCompact: {
    top: 4,
  },
  exitEdgeBadge: {
    width: 20,
    height: 20,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: EXIT_COLOR,
    backgroundColor: 'rgba(82,217,138,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitEdgeBadgeCompact: {
    width: 18,
    height: 18,
  },
  exitEdgeLabel: {
    color: EXIT_COLOR,
    fontSize: 8,
    fontWeight: '800',
  },
  exitEdgeLabelCompact: {
    fontSize: 7,
  },
  clusterWrap: {
    position: 'absolute',
    top: 14,
    alignItems: 'center',
    gap: 2,
  },
  clusterBadgeWrap: {
    width: 26,
    height: 26,
  },
  clusterBadge: {
    width: 26,
    height: 26,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clusterCount: {
    position: 'absolute',
    right: -6,
    top: -6,
    width: 14,
    height: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#08090c',
  },
  clusterCountText: {
    color: '#08090c',
    fontSize: 9,
    fontWeight: '800',
  },
  clusterDistance: {
    fontSize: 9,
    fontWeight: '700',
  },
});

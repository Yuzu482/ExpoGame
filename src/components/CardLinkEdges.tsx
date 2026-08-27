import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';

import type { ArrowDir } from '../game/battle/grid';

type Props = {
  arrows: ArrowDir[];
  activated?: boolean;
  /** Makes the corresponding rim links longer, brighter, and more animated. */
  emphasized?: boolean;
  spentArrows?: ArrowDir[];
  /** Directions whose neighboring monster also points back at this card. */
  mutualArrows?: ArrowDir[];
  /** Hand cards get a little more light carried onto the card-facing side of the rim. */
  variant?: 'hand' | 'board';
  /**
   * Optional screen-space vectors for future diagonal links.  ArrowDir is
   * intentionally still the game's N/E/S/W type; this prop only supplies the
   * visual direction and does not alter battle adjacency or link resolution.
   */
  directionVectors?: Partial<Record<LinkDirection, DirectionVector>>;
};

type DiagonalDirection = 'NE' | 'SE' | 'SW' | 'NW';
type LinkDirection = ArrowDir | DiagonalDirection;
type DirectionVector = { x: number; y: number };

/**
 * Link state is communicated only through the corresponding outside edge.
 * There is intentionally no glyph: the illuminated card rim is the direction marker.
 */
export function CardLinkEdges({ arrows, activated = false, emphasized = false, spentArrows = [], mutualArrows = [], variant = 'board', directionVectors = {} }: Props) {
  const pulse = useRef(new Animated.Value(0)).current;
  const hasPulseTarget = (activated || emphasized) && (
    arrows.some((direction) => !spentArrows.includes(direction)) ||
    Object.keys(directionVectors).length > 0
  );
  const useNativeDriver = Platform.OS !== 'web';
  useEffect(() => {
    if (!hasPulseTarget) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver }),
      Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.inOut(Easing.sin), useNativeDriver }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [hasPulseTarget, pulse, useNativeDriver]);

  return (
    <View pointerEvents="none" style={styles.layer}>
      {Array.from(new Set<LinkDirection>([...arrows, ...Object.keys(directionVectors) as LinkDirection[]])).map((direction) => {
        const cardinal = isCardinal(direction);
        const spent = cardinal && spentArrows.includes(direction);
        // A hand card has no board activation state yet, but its printed link
        // directions must still read clearly before it is dragged onto the arena.
        const lit = (activated || emphasized || variant === 'hand') && !spent;
        const mutual = lit && cardinal && mutualArrows.includes(direction);
        const vector = directionVectors[direction];
        const diagonalStyle = vector ? diagonal(vector) : undefined;
        const isHorizontal = direction === 'N' || direction === 'S';
        return (
          <View key={direction} style={[styles.edge, vector ? styles.vectorEdge : (cardinal ? edge[direction] : undefined), emphasized && (vector ? styles.vectorEdgeEmphasized : (cardinal ? emphasizedEdge[direction] : undefined)), diagonalStyle, variant === 'hand' && styles.handEdge, lit && styles.edgeLit, emphasized && lit && styles.edgeEmphasized, variant === 'hand' && lit && styles.handEdgeLit, mutual && styles.edgeMutual, spent && styles.edgeSpent]}>
            {variant === 'hand' ? <Text style={[styles.handLinkMarker, vector ? styles.handVectorMarker : (cardinal ? handMarker[direction] : undefined), vector ? diagonal(vector) : undefined]}>›</Text> : lit ? <Animated.View style={[styles.glint, vector ? styles.vectorGlint : (isHorizontal ? styles.glintHorizontal : styles.glintVertical), emphasized && styles.glintEmphasized, mutual && styles.glintMutual, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: emphasized ? [0.78, 1] : (mutual ? [0.62, 1] : [0.3, 0.78]) }) }]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFillObject, overflow: 'visible' },
  // Inset ends leave a rounded-cap termination at each card corner, matching the
  // card's rounded frame instead of reading as four detached square strips.
  edge: { position: 'absolute', backgroundColor: 'rgba(103,174,205,0.48)', borderRadius: 99 },
  north: { top: 0, left: 9, right: 9, height: 2 },
  east: { right: 0, top: 9, bottom: 9, width: 2 },
  south: { bottom: 0, left: 9, right: 9, height: 2 },
  west: { left: 0, top: 9, bottom: 9, width: 2 },
  edgeLit: { backgroundColor: '#a9f4ff', shadowColor: '#80edff', shadowOpacity: 0.9, shadowRadius: 7, elevation: 5 },
  edgeEmphasized: { backgroundColor: '#d9fbff', shadowColor: '#8af2ff', shadowOpacity: 1, shadowRadius: 13, elevation: 9 },
  edgeMutual: { backgroundColor: '#f4fdff', shadowColor: '#c3f9ff', shadowOpacity: 1, shadowRadius: 12, elevation: 8 },
  edgeSpent: { backgroundColor: 'rgba(126,180,207,0.18)' },
  handEdge: { backgroundColor: 'rgba(61,85,91,0.78)' },
  handEdgeLit: { backgroundColor: '#8bdde8' },
  glint: { position: 'absolute', backgroundColor: '#e7fdff', shadowColor: '#b8f5ff', shadowOpacity: 0.95, shadowRadius: 6, borderRadius: 99 },
  glintMutual: { backgroundColor: '#ffffff', shadowRadius: 11 },
  glintHorizontal: { left: 0, right: 0, height: 2 },
  glintVertical: { top: 0, bottom: 0, width: 2 },
  glintEmphasized: { height: 3, width: 3, shadowColor: '#d2fbff', shadowRadius: 10 },
  // These short rails are deliberately inside the card-facing edge for hand cards.
  innerGlow: { position: 'absolute', backgroundColor: 'rgba(217,252,255,0.8)', borderRadius: 99 },
  innerGlowMutual: { backgroundColor: '#ffffff' },
  innerNorth: { left: 9, right: 9, top: 3, height: 2 },
  innerEast: { top: 9, bottom: 9, right: 3, width: 2 },
  innerSouth: { left: 9, right: 9, bottom: 3, height: 2 },
  innerWest: { top: 9, bottom: 9, left: 3, width: 2 },
  vectorEdge: { left: '15%', top: '50%', width: '70%', height: 2 },
  vectorEdgeEmphasized: { left: '5%', width: '90%', height: 3 },
  vectorGlint: { left: 0, width: '100%', height: 2 },
  vectorInnerGlow: { left: '15%', top: '50%', width: '70%', height: 2 },
  vectorInnerGlowEmphasized: { left: '5%', width: '90%', height: 3 },
  innerGlowEmphasized: { backgroundColor: '#ffffff', shadowColor: '#c8faff', shadowOpacity: 1, shadowRadius: 8, height: 3 },
  innerNorthEmphasized: { left: 3, right: 3 },
  innerEastEmphasized: { top: 3, bottom: 3 },
  innerSouthEmphasized: { left: 3, right: 3 },
  innerWestEmphasized: { top: 3, bottom: 3 },
  handLinkMarker: { position: 'absolute', color: '#c6f2f2', fontFamily: 'monospace', fontSize: 17, fontWeight: '900', lineHeight: 17, textShadowColor: 'rgba(13,39,43,0.9)', textShadowRadius: 2 },
  handMarkerN: { top: -7, left: '50%', marginLeft: -5, transform: [{ rotate: '-90deg' }] },
  handMarkerE: { right: -5, top: '50%', marginTop: -8 },
  handMarkerS: { bottom: -7, left: '50%', marginLeft: -5, transform: [{ rotate: '90deg' }] },
  handMarkerW: { left: -5, top: '50%', marginTop: -8, transform: [{ rotate: '180deg' }] },
  handVectorMarker: { left: '50%', top: '50%', marginLeft: -5, marginTop: -8 },
});

function diagonal(vector: DirectionVector) {
  return {
    transform: [{ rotate: `${Math.atan2(vector.y, vector.x) * 180 / Math.PI}deg` }],
  };
}

const edge: Record<ArrowDir, object> = {
  N: styles.north, E: styles.east, S: styles.south, W: styles.west,
};

const emphasizedEdge: Record<ArrowDir, object> = {
  N: { top: 0, left: 4, right: 4 }, E: { right: 0, top: 4, bottom: 4 },
  S: { bottom: 0, left: 4, right: 4 }, W: { left: 0, top: 4, bottom: 4 },
};

function isCardinal(direction: LinkDirection): direction is ArrowDir {
  return direction === 'N' || direction === 'E' || direction === 'S' || direction === 'W';
}

const innerGlow: Record<ArrowDir, object> = {
  N: styles.innerNorth, E: styles.innerEast, S: styles.innerSouth, W: styles.innerWest,
};

const emphasizedInnerGlow: Record<ArrowDir, object> = {
  N: styles.innerNorthEmphasized, E: styles.innerEastEmphasized,
  S: styles.innerSouthEmphasized, W: styles.innerWestEmphasized,
};

const handMarker: Record<ArrowDir, object> = {
  N: styles.handMarkerN, E: styles.handMarkerE, S: styles.handMarkerS, W: styles.handMarkerW,
};

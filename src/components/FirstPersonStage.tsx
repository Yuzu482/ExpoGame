import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import {
  LayoutChangeEvent,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  Group,
  GuideLine,
  Poly,
  SvgSurface,
} from './fp/CorridorSvg';
import { polyPoints } from './fp/corridorSvgTypes';
import type { FpDepthLayer, FpFrame } from '../engine/fp';
import { tileAccent } from '../engine/fp';
import { depthFog, planeAt, type FpPlane } from '../engine/fp/perspective';
import type { BlockType } from '../game/map/mapRule';
import { colors } from '../theme/colors';

type Props = {
  frame: FpFrame;
  /** Viewport height hint */
  height?: number;
};

const TILE_LABEL: Partial<Record<BlockType, string>> = {
  battle: "Encounter",
  elite: "Elite",
  boss: 'Boss',
  chest: "Chest",
  shop: "Shop",
  event: "Event",
  exit: "Exit",
  entrance: "Entrance",
};

function wallShade(depth: number, fog: number, side = false): string {
  const base = side ? 44 : 40;
  const lift = depth * 9;
  const r = Math.round((base - 2 + lift) * (1 - fog * 0.5));
  const g = Math.round((base + 2 + lift) * (1 - fog * 0.48));
  const b = Math.round((base + 12 + lift) * (1 - fog * 0.45));
  return `rgb(${r},${g},${b})`;
}

function floorShade(depth: number, fog: number, accent: string | null): string {
  if (accent) return accent;
  const v = Math.round(16 + depth * 4 - fog * 10);
  return `rgb(${Math.max(8, v)},${Math.max(6, v - 2)},${Math.max(4, v - 4)})`;
}

function ceilingShade(fog: number): string {
  const v = Math.round(10 + (1 - fog) * 10);
  return `rgb(${v},${v + 2},${v + 8})`;
}

function LayerPolys({
  layer,
  near,
  far,
  maxDepth,
}: {
  layer: FpDepthLayer;
  near: FpPlane;
  far: FpPlane;
  maxDepth: number;
}) {
  const fog = depthFog(layer.depth, maxDepth);
  const accent =
    layer.ahead.kind === 'open' ? tileAccent(layer.ahead.tile) : null;
  const seam = `rgba(232,213,163,${0.14 + (1 - fog) * 0.28})`;
  const edge = `rgba(245,245,245,${0.1 + (1 - fog) * 0.12})`;

  if (layer.ahead.kind === 'wall' || layer.ahead.kind === 'void') {
    return (
      <Group>
        <Poly
          points={polyPoints(
            [far.left, far.top],
            [far.right, far.top],
            [far.right, far.bottom],
            [far.left, far.bottom],
          )}
          fill={wallShade(layer.depth, fog)}
          stroke="rgba(245,245,245,0.22)"
          strokeWidth={0.35}
        />
      </Group>
    );
  }

  const openLeft = Math.max(0, near.left - (far.left - near.left) * 0.4);
  const openRight = Math.min(100, near.right + (near.right - far.right) * 0.4);

  return (
    <Group>
      <Poly
        points={polyPoints(
          [near.left, near.top],
          [near.right, near.top],
          [far.right, far.top],
          [far.left, far.top],
        )}
        fill={ceilingShade(fog)}
        stroke="rgba(245,245,245,0.06)"
        strokeWidth={0.2}
      />
      <Poly
        points={polyPoints(
          [far.left, far.bottom],
          [far.right, far.bottom],
          [near.right, near.bottom],
          [near.left, near.bottom],
        )}
        fill={floorShade(layer.depth, fog, accent)}
        stroke={accent ? 'rgba(232,213,163,0.4)' : seam}
        strokeWidth={0.35}
      />
      {layer.leftSolid ? (
        <Poly
          points={polyPoints(
            [near.left, near.top],
            [far.left, far.top],
            [far.left, far.bottom],
            [near.left, near.bottom],
          )}
          fill={wallShade(layer.depth, fog, true)}
          stroke={edge}
          strokeWidth={0.3}
        />
      ) : (
        <Poly
          points={polyPoints(
            [openLeft, near.top + 2],
            [far.left, far.top + 1.5],
            [far.left, far.bottom - 1.5],
            [openLeft, near.bottom - 2],
          )}
          fill={`rgba(50,78,100,${0.12 + (1 - fog) * 0.14})`}
          stroke="rgba(168,196,232,0.2)"
          strokeWidth={0.25}
          strokeDasharray="1.2 1.2"
        />
      )}
      {layer.rightSolid ? (
        <Poly
          points={polyPoints(
            [far.right, far.top],
            [near.right, near.top],
            [near.right, near.bottom],
            [far.right, far.bottom],
          )}
          fill={wallShade(layer.depth, fog, true)}
          stroke={edge}
          strokeWidth={0.3}
        />
      ) : (
        <Poly
          points={polyPoints(
            [far.right, far.top + 1.5],
            [openRight, near.top + 2],
            [openRight, near.bottom - 2],
            [far.right, far.bottom - 1.5],
          )}
          fill={`rgba(50,78,100,${0.12 + (1 - fog) * 0.14})`}
          stroke="rgba(168,196,232,0.2)"
          strokeWidth={0.25}
          strokeDasharray="1.2 1.2"
        />
      )}
    </Group>
  );
}

function LayerLabels({
  layer,
  far,
  maxDepth,
}: {
  layer: FpDepthLayer;
  far: FpPlane;
  maxDepth: number;
}) {
  const fog = depthFog(layer.depth, maxDepth);
  const label =
    layer.ahead.kind === 'open' ? TILE_LABEL[layer.ahead.tile] : null;

  if (layer.ahead.kind === 'wall' || layer.ahead.kind === 'void') {
    return (
      <View
        style={[
          styles.labelAnchor,
          {
            left: `${far.left}%`,
            width: `${far.right - far.left}%`,
            top: `${(far.top + far.bottom) / 2}%`,
          },
        ]}
      >
        <Text style={[styles.depthMark, { opacity: 0.5 + (1 - fog) * 0.4 }]}>
          {layer.depth} tiles · Wall</Text>
      </View>
    );
  }

  if (label) {
    return (
      <View
        style={[
          styles.labelAnchor,
          {
            left: `${far.left}%`,
            width: `${far.right - far.left}%`,
            top: `${(far.top + far.bottom) / 2 - 3}%`,
          },
        ]}
      >
        <Text
          style={[
            styles.tileLabel,
            {
              fontSize: Math.max(9, 16 - layer.depth * 1.7),
              opacity: Math.max(0.4, 1 - fog * 0.65),
            },
          ]}
        >
          {label}
        </Text>
        <Text
          style={[
            styles.depthMark,
            { opacity: Math.max(0.35, 0.9 - fog * 0.45) },
          ]}
        >
          {layer.depth} tiles ahead</Text>
      </View>
    );
  }

  if (layer.depth > 4) return null;
  return (
    <View
      style={[
        styles.labelAnchor,
        {
          left: `${(far.left + far.right) / 2 - 3}%`,
          width: '6%',
          top: `${far.bottom - 1.5}%`,
        },
      ]}
    >
      <Text
        style={[
          styles.depthMark,
          { fontSize: 9, opacity: 0.22 + (1 - fog) * 0.2 },
        ]}
      >
        ·{layer.depth}·
      </Text>
    </View>
  );
}

/**
 * Vanishing-point DRPG corridor with true SVG trapezoids.
 */
export function FirstPersonStage({ frame, height = 280 }: Props) {
  const layersFarToNear = [...frame.layers].reverse();
  const cam = planeAt(0);
  const [size, setSize] = useState({ w: 1, h: height });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height: h } = e.nativeEvent.layout;
    if (width > 0 && h > 0) setSize({ w: width, h });
  };

  return (
    <View style={[styles.root, { height }]} onLayout={onLayout}>
      <LinearGradient
        colors={['#06080d', '#10141c', '#16121a']}
        locations={[0, 0.4, 1]}
        style={StyleSheet.absoluteFill}
      />

      <SvgSurface width={size.w} height={size.h}>
        {layersFarToNear.map((layer) => {
          const near = planeAt(layer.depth - 1);
          const far = planeAt(layer.depth);
          return (
            <LayerPolys
              key={`poly-${layer.depth}`}
              layer={layer}
              near={near}
              far={far}
              maxDepth={frame.maxDepth}
            />
          );
        })}

        <Poly
          points={polyPoints(
            [cam.left, cam.bottom - 1],
            [cam.right, cam.bottom - 1],
            [Math.min(99, cam.right + 5), Math.min(97, cam.bottom + 7)],
            [Math.max(1, cam.left - 5), Math.min(97, cam.bottom + 7)],
          )}
          fill="rgb(24,22,20)"
          stroke="rgba(232,213,163,0.25)"
          strokeWidth={0.3}
        />

        <GuideLine
          x1={18}
          y1={(cam.top + cam.bottom) / 2}
          x2={82}
          y2={(cam.top + cam.bottom) / 2}
          stroke="rgba(232,213,163,0.12)"
        />
        <GuideLine
          x1={50}
          y1={cam.top}
          x2={50}
          y2={cam.bottom}
          stroke="rgba(232,213,163,0.07)"
        />
      </SvgSurface>

      <LinearGradient
        colors={[
          'transparent',
          'rgba(5,7,10,0.15)',
          'rgba(5,7,10,0.45)',
          'rgba(3,4,6,0.72)',
        ]}
        locations={[0.25, 0.5, 0.75, 1]}
        start={{ x: 0.5, y: 1 }}
        end={{ x: 0.5, y: 0.32 }}
        style={[StyleSheet.absoluteFill, styles.noHit]}
      />

      {layersFarToNear.map((layer) => {
        const far = planeAt(layer.depth);
        return (
          <LayerLabels
            key={`label-${layer.depth}`}
            layer={layer}
            far={far}
            maxDepth={frame.maxDepth}
          />
        );
      })}

      <View style={styles.compass}>
        <Text style={styles.compassText}>
          {frame.facing === 'up'
            ? 'N'
            : frame.facing === 'down'
              ? 'S'
              : frame.facing === 'left'
                ? 'W'
                : 'E'}
        </Text>
      </View>

      <View style={[styles.rangeHud, styles.noHit]}>
        <Text style={styles.rangeHudText}>
          View {frame.layers.length}/{frame.maxDepth}  tiles</Text>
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
  noHit: {
    pointerEvents: 'none',
  },
  labelAnchor: {
    position: 'absolute',
    alignItems: 'center',
    pointerEvents: 'none',
  },
  tileLabel: {
    color: colors.ink,
    fontWeight: '700',
    letterSpacing: 1,
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  depthMark: {
    color: '#e8d5a3',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginTop: 2,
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
  rangeHud: {
    position: 'absolute',
    left: 10,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  rangeHudText: {
    color: colors.inkMuted,
    fontSize: 10,
    letterSpacing: 0.4,
  },
});

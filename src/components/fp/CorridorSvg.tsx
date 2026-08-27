import { type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { G, Line, Polygon } from 'react-native-svg';

import type { LineProps, PolyProps, SvgSurfaceProps } from './corridorSvgTypes';

/**
 * Native: react-native-svg. Children must be under <G>, not Fragments.
 */
export function SvgSurface({ width, height, children }: SvgSurfaceProps) {
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={StyleSheet.absoluteFill}
    >
      {children}
    </Svg>
  );
}

export function Group({ children }: { children: ReactNode }) {
  return <G>{children}</G>;
}

export function Poly(props: PolyProps) {
  return (
    <Polygon
      points={props.points}
      fill={props.fill}
      stroke={props.stroke ?? 'none'}
      strokeWidth={props.strokeWidth ?? 0}
      strokeDasharray={props.strokeDasharray}
    />
  );
}

export function GuideLine(props: LineProps) {
  return (
    <Line
      x1={props.x1}
      y1={props.y1}
      x2={props.x2}
      y2={props.y2}
      stroke={props.stroke}
      strokeWidth={props.strokeWidth ?? 0.15}
    />
  );
}

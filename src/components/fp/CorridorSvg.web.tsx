import { createElement, type ReactNode } from 'react';

import type { LineProps, PolyProps, SvgSurfaceProps } from './corridorSvgTypes';

/**
 * Web: real DOM SVG (no react-native-svg — avoids Metro resolve breakage).
 */
export function SvgSurface({ width, height, children }: SvgSurfaceProps) {
  return createElement(
    'svg',
    {
      width,
      height,
      viewBox: '0 0 100 100',
      preserveAspectRatio: 'none',
      style: {
        position: 'absolute',
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        display: 'block',
      },
    },
    children,
  );
}

export function Group({
  children,
}: {
  children: ReactNode;
}) {
  return createElement('g', null, children);
}

export function Poly(props: PolyProps) {
  return createElement('polygon', {
    points: props.points,
    fill: props.fill,
    stroke: props.stroke ?? 'none',
    strokeWidth: props.strokeWidth ?? 0,
    strokeDasharray: props.strokeDasharray,
  });
}

export function GuideLine(props: LineProps) {
  return createElement('line', {
    x1: props.x1,
    y1: props.y1,
    x2: props.x2,
    y2: props.y2,
    stroke: props.stroke,
    strokeWidth: props.strokeWidth ?? 0.15,
  });
}

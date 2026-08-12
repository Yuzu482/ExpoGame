import type { ReactNode } from 'react';

export type PolyProps = {
  points: string;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  strokeDasharray?: string;
};

export type LineProps = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke: string;
  strokeWidth?: number;
};

export type SvgSurfaceProps = {
  width: number;
  height: number;
  children: ReactNode;
};

/** Join %-viewBox corners into an SVG points string. */
export function polyPoints(...corners: Array<[number, number]>): string {
  return corners.map(([x, y]) => `${x},${y}`).join(' ');
}

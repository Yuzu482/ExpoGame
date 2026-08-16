import type { Direction, Position } from '../../game/player/behaviours/movement';

import { facingAngle } from './mapTexel';

/** Step tween (ms). */
export const FP_MOVE_MS = 240;
/** 90° turn tween (ms). */
export const FP_TURN_MS = 180;

export type FpViewEye = { x: number; y: number };

export type FpViewPose = {
  eye: FpViewEye;
  angle: number;
};

export function cellCenter(position: Position): FpViewEye {
  return { x: position.x + 0.5, y: position.y + 0.5 };
}

export function poseFromGrid(position: Position, facing: Direction): FpViewPose {
  return {
    eye: cellCenter(position),
    angle: facingAngle(facing),
  };
}

export function easeOutCubic(t: number): number {
  const u = 1 - Math.min(1, Math.max(0, t));
  return 1 - u * u * u;
}

/** Shortest signed delta into (-π, π]. */
export function shortestAngleDelta(from: number, to: number): number {
  let d = to - from;
  const tau = Math.PI * 2;
  while (d > Math.PI) d -= tau;
  while (d < -Math.PI) d += tau;
  return d;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpEye(a: FpViewEye, b: FpViewEye, t: number): FpViewEye {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

export function eyeDistance(a: FpViewEye, b: FpViewEye): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Snap instead of tween for teleports / reset (more than one cell). */
export function shouldSnapView(from: FpViewPose, to: FpViewPose): boolean {
  return (
    eyeDistance(from.eye, to.eye) > 1.55 ||
    (eyeDistance(from.eye, to.eye) > 0.02 &&
      Math.abs(shortestAngleDelta(from.angle, to.angle)) > Math.PI * 0.6)
  );
}

export function motionDurationMs(from: FpViewPose, to: FpViewPose): number {
  const move = eyeDistance(from.eye, to.eye) > 0.02;
  const turnAngle = Math.abs(shortestAngleDelta(from.angle, to.angle));
  const turn = turnAngle > 0.02;
  if (move && turn) return Math.max(FP_MOVE_MS, FP_TURN_MS);
  if (move) return FP_MOVE_MS;
  if (turn) {
    return Math.round(FP_TURN_MS * Math.max(1, turnAngle / (Math.PI / 2)));
  }
  return 0;
}

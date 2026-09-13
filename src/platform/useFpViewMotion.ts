import { useEffect, useRef, useState } from 'react';
import { useAppLifecycleStore } from '../store/appLifecycleStore';

import {
  easeOutCubic,
  lerpEye,
  motionDurationMs,
  poseFromGrid,
  shouldSnapView,
  shortestAngleDelta,
  type FpViewEye,
  type FpViewPose,
} from '../engine/fp/viewMotion';
import type { Direction, Position } from '../game/player/behaviours/movement';

export type FpViewMotion = {
  eye: FpViewEye;
  angle: number;
  /** True while a step/turn tween is running — block input. */
  busy: boolean;
};

/**
 * Smooth FP camera between discrete grid poses (mobile-friendly rAF tween).
 */
export function useFpViewMotion(
  position: Position,
  facing: Direction,
): FpViewMotion {
  const active = useAppLifecycleStore(s => s.active);
  const target = poseFromGrid(position, facing);
  const [view, setView] = useState<FpViewMotion>({
    eye: target.eye,
    angle: target.angle,
    busy: false,
  });
  const viewRef = useRef<FpViewPose>({ eye: target.eye, angle: target.angle });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const from: FpViewPose = {
      eye: viewRef.current.eye,
      angle: viewRef.current.angle,
    };
    const to = poseFromGrid(position, facing);

    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (!active || shouldSnapView(from, to)) {
      viewRef.current = to;
      setView({ eye: to.eye, angle: to.angle, busy: false });
      return;
    }

    const duration = motionDurationMs(from, to);
    if (duration <= 0) {
      viewRef.current = to;
      setView({ eye: to.eye, angle: to.angle, busy: false });
      return;
    }

    const deltaA = shortestAngleDelta(from.angle, to.angle);
    const start = performance.now();
    setView((v) => ({ ...v, busy: true }));

    const tick = (now: number) => {
      if (!useAppLifecycleStore.getState().active) return;
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const e = easeOutCubic(t);
      const next: FpViewPose = {
        eye: lerpEye(from.eye, to.eye, e),
        angle: from.angle + deltaA * e,
      };
      viewRef.current = next;
      if (t >= 1) {
        rafRef.current = null;
        setView({ eye: to.eye, angle: to.angle, busy: false });
        return;
      }
      setView({ eye: next.eye, angle: next.angle, busy: true });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current != null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [position.x, position.y, facing, active]);

  return view;
}

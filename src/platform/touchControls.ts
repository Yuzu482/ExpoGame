// Ignore short or ambiguous diagonal swipes. Each release triggers one step or turn.
export function exploreSwipe(dx: number, dy: number): 'forward' | 'turnAround' | 'turnLeft' | 'turnRight' | null {
  const x = Math.abs(dx), y = Math.abs(dy);
  if (!Number.isFinite(x + y) || Math.max(x, y) < 48) return null;
  if (x >= y * 1.25) return dx > 0 ? 'turnRight' : 'turnLeft';
  if (y >= x * 1.25) return dy < 0 ? 'forward' : 'turnAround';
  return null;
}

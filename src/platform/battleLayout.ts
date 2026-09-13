/** Landscape regions share one safe content box. Measurements are in logical pixels. */
export function battleLayout(width: number, height: number, headerHeight: number, enemyHeight: number) {
  const w = Math.max(0, width), h = Math.max(0, height);
  const gap = Math.max(4, Math.min(12, w * 0.014));
  const left = Math.min(210, w * 0.18);
  const right = Math.min(260, w * 0.22);
  const headerMaxHeight = h * 0.34;
  const top = Math.min(headerMaxHeight, Math.max(headerHeight, enemyHeight)) + gap;
  const boardWidth = Math.max(0, w - left - right - gap * 2);
  const boardHeight = Math.max(0, h - top - gap);
  // 12px grid gaps + 18px decorative frame; never force a minimum that overflows.
  const cellSize = Math.max(0, Math.min(116, Math.floor((Math.min(boardWidth, boardHeight) - 30) / 3)));
  const enemyWidth = Math.min(420, w * 0.42);
  return { gap, left, right, top, headerMaxHeight, enemyWidth, headerWidth: Math.max(0, w - enemyWidth - gap),
    boardWidth, boardHeight, cellSize, arena: { top, left: left + gap, right: right + gap, bottom: gap } };
}

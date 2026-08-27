/** Shared visual language for map/event surfaces.
 *
 * Keep these values deliberately low-chroma so a modal reads as part of the
 * first-person world instead of becoming a bright app-like dialog.
 */
export const eventSurface = {
  // Stitch tactical dashboard palette: cool navy surfaces, neutral ink,
  // with gold reserved for rewards/costs and cyan for event state.
  panel: 'rgba(8, 16, 24, 0.78)',
  panelRaised: '#182b3b',
  panelInset: 'rgba(10, 24, 36, 0.72)',
  backdrop: 'rgba(12, 14, 20, 0.80)',
  ink: '#f5f5f5',
  inkMuted: 'rgba(245, 245, 245, 0.65)',
  inkFaint: 'rgba(245, 245, 245, 0.42)',
  rune: '#e8d5a3',
  runeDim: 'rgba(216, 197, 148, 0.70)',
  hairline: 'rgba(245, 245, 245, 0.15)',
  primary: '#57a6e7',
  event: '#45c2d9',
  reward: '#f0c53f',
  danger: '#e8a0a0',
  success: '#9dcea8',
  spacing: 16,
  radius: 12,
} as const;

export const eventSurfaceBorder = {
  borderWidth: 1,
  borderColor: eventSurface.hairline,
} as const;

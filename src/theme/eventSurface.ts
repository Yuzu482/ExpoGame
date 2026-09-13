/** Shared visual language for map/event surfaces.
 *
 * Keep these values deliberately low-chroma so a modal reads as part of the
 * first-person world instead of becoming a bright app-like dialog.
 */
import { materials } from './materials';

export const eventSurface = {
  panel: materials.stone,
  panelRaised: materials.stoneRaised,
  panelInset: materials.stoneInset,
  backdrop: 'rgba(25, 24, 19, 0.86)',
  ink: materials.paper,
  inkMuted: 'rgba(238, 227, 206, 0.72)',
  inkFaint: 'rgba(238, 227, 206, 0.56)',
  rune: materials.gold,
  runeDim: 'rgba(216, 197, 148, 0.70)',
  hairline: 'rgba(245, 245, 245, 0.15)',
  primary: materials.copper,
  event: materials.gold,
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

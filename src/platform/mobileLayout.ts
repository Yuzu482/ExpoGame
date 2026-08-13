import { Platform } from 'react-native';

/** Native game surfaces are designed for landscape phones first. */
export function isPhoneLandscapeViewport(width: number, height: number): boolean {
  return Platform.OS !== 'web' && width > height && height <= 700 && width / Math.max(1, height) >= 1.55;
}

export function isCompactLandscapeViewport(width: number, height: number): boolean {
  return isPhoneLandscapeViewport(width, height) && height <= 430;
}

export function phoneLandscapeScale(width: number, height: number): number {
  if (!isPhoneLandscapeViewport(width, height)) return 1;
  return Math.max(0.78, Math.min(1, height / 430));
}

export const LANDSCAPE_ORIENTATIONS = ['landscape-left', 'landscape-right'] as const;

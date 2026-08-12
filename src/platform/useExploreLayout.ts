import { useMemo } from 'react';
import { PixelRatio, Platform, useWindowDimensions } from 'react-native';

import { fpColumnBudget, FP_MOBILE_FOV } from '../engine/fp/mobilePolicy';
import {
  isPhoneLandscapeViewport,
  phoneLandscapeScale,
} from '../platform/mobileLayout';

/** Phone-first; tablet / desktop web get a wider play shell. */
export const BREAKPOINT_WIDE = 768;

export type ExploreLayout = {
  platform: typeof Platform.OS;
  isWeb: boolean;
  isWide: boolean;
  isLandscape: boolean;
  winW: number;
  winH: number;
  /** First-person viewport height */
  fpHeight: number;
  /** Mobile-budgeted ray columns for FirstPersonGlStage */
  fpColumns: number;
  /** Horizontal FOV (radians) */
  fpFov: number;
  /** Cap content width on large screens */
  contentMaxWidth: number | undefined;
  /** Minimap cell size */
  miniCell: number;
  /** Show on-screen keyboard hint (web) */
  showKeyHints: boolean;
  /** Native phone landscape layout; shared by every full-screen surface. */
  isPhoneLandscape: boolean;
  /** Height-aware scale for controls and cards. */
  phoneScale: number;
};

/**
 * Shared responsive metrics for exploration / FP play (phone budgets first).
 */
export function useExploreLayout(mapWidth = 8): ExploreLayout {
  const { width: winW, height: winH } = useWindowDimensions();
  const pixelRatio = Math.min(2, PixelRatio.get());

  return useMemo(() => {
    const isWeb = Platform.OS === 'web';
    const isWide = winW >= BREAKPOINT_WIDE;
    const isLandscape = winW > winH;
    const isPhoneLandscape = isPhoneLandscapeViewport(winW, winH);
    const fpHeight = isWide
      ? Math.min(520, Math.max(280, Math.floor(winH * 0.58)))
      : Math.min(
          300,
          Math.max(200, Math.floor(Math.min(winW * 0.7, winH * 0.36))),
        );
    const gaps = Math.max(0, mapWidth - 1) * 2;
    const byWidth = Math.floor((Math.min(winW, 420) - 24 - gaps) / mapWidth);
    const miniCell = Math.max(6, Math.min(isWide ? 12 : 14, byWidth));
    const contentW = isWide ? Math.min(winW, 1100) : winW;
    // Use a bounded physical-pixel estimate for the CPU ray budget. This keeps
    // the GL surface sharp on Retina landscape devices without multiplying
    // work by the full 3x device scale.
    const renderW = isWeb
      ? contentW
      : Math.min(1800, contentW * pixelRatio);

    return {
      platform: Platform.OS,
      isWeb,
      isWide,
      isLandscape,
      winW,
      winH,
      fpHeight,
      fpColumns: fpColumnBudget(renderW, { isWeb }),
      fpFov: FP_MOBILE_FOV,
      contentMaxWidth: isWide ? 1100 : undefined,
      miniCell,
      showKeyHints: isWeb,
      isPhoneLandscape,
      phoneScale: phoneLandscapeScale(winW, winH),
    };
  }, [winW, winH, mapWidth, pixelRatio]);
}

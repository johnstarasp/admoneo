import { useWindowDimensions } from 'react-native';

import { LARGE_TEXT_SCALE } from '@/theme/useTextScale';

import {
  ILLUSTRATION_MAX,
  ILLUSTRATION_MAX_LARGE_TEXT,
  ILLUSTRATION_SHARE,
  ILLUSTRATION_SHARE_LARGE_TEXT,
  ILLUSTRATION_SIZE_TIGHT,
  SHORT_SCREEN_HEIGHT,
} from './constants';

/** A window this short (iPhone SE class) has little room for an illustration at large text. */
export const isShortScreen = (windowHeight: number): boolean => windowHeight < SHORT_SCREEN_HEIGHT;

/** The large-text size (before the short-screen cut): for a screen that makes room for it, as Home on an SE. */
export const largeTextIllustrationSize = (windowWidth: number): number =>
  Math.round(Math.min(windowWidth * ILLUSTRATION_SHARE_LARGE_TEXT, ILLUSTRATION_MAX_LARGE_TEXT));

/**
 * The illustration's size for the text scale and window: about 60% of the width at default text (capped), smaller at
 * large text, smallest at large text on a short screen, so the title (and Home's Add) stay on the first screen.
 */
export const illustrationSize = (fontScale: number, windowWidth: number, windowHeight: number): number => {
  if (fontScale < LARGE_TEXT_SCALE) return Math.round(Math.min(windowWidth * ILLUSTRATION_SHARE, ILLUSTRATION_MAX));
  if (isShortScreen(windowHeight)) return ILLUSTRATION_SIZE_TIGHT;
  return largeTextIllustrationSize(windowWidth);
};

/** illustrationSize for this window; re-renders when the text size or the window changes. */
export const useIllustrationSize = (): number => {
  const { fontScale, width, height } = useWindowDimensions();
  return illustrationSize(fontScale, width, height);
};

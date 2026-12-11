import { useWindowDimensions } from 'react-native';

import { LARGE_TEXT_SCALE } from '@/theme/useTextScale';

import {
  ILLUSTRATION_SIZE,
  ILLUSTRATION_SIZE_LARGE_TEXT,
  ILLUSTRATION_SIZE_TIGHT,
  SHORT_SCREEN_HEIGHT,
} from './constants';

/**
 * The illustration's size for the text scale and window height: full size at default text, smaller at large text,
 * smallest at large text on a short screen, so the title (and Home's Add) stay on the first screen.
 */
export const illustrationSize = (fontScale: number, windowHeight: number): number => {
  if (fontScale < LARGE_TEXT_SCALE) return ILLUSTRATION_SIZE;
  return windowHeight < SHORT_SCREEN_HEIGHT ? ILLUSTRATION_SIZE_TIGHT : ILLUSTRATION_SIZE_LARGE_TEXT;
};

/** illustrationSize for this window; re-renders when the text size or the window changes. */
export const useIllustrationSize = (): number => {
  const { fontScale, height } = useWindowDimensions();
  return illustrationSize(fontScale, height);
};

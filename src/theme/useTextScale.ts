import { useWindowDimensions } from 'react-native';

import type { TypographyVariant } from './typography';

/** Above the default sizes (iOS xL and up): text keeps its layout but may take an extra line instead of truncating. */
export const ENLARGED_TEXT_SCALE = 1.15;
/** From this text scale layouts switch to their large-text arrangement (stacked, wrapping, full-width). */
export const LARGE_TEXT_SCALE = 1.5;

/**
 * How far each variant grows with Dynamic Type / Android font scale (the shared `<Text>`'s default
 * `maxFontSizeMultiplier`): display text stops early, reading text grows the most.
 */
export const TEXT_SCALE_CAPS: Record<TypographyVariant, number> = {
  largeTitle: 1.4,
  countdown: 1.4,
  title: 1.6,
  headline: 2.0,
  body: 2.0,
  callout: 2.0,
  caption: 1.6,
  overline: 1.6,
};

/** Icons follow the text they sit beside, up to this factor. */
export const ICON_SCALE_CAP = 2;

/** A size that grows with the text scale, up to `cap`, and never shrinks below `base`. */
export function scaledSize(base: number, fontScale: number, cap: number): number {
  return Math.round(base * Math.min(Math.max(fontScale, 1), cap));
}

export type TextScale = { fontScale: number; isEnlarged: boolean; isLarge: boolean };

/** The system text scale (1 = default) and the two layout thresholds. Re-renders when the user changes it. */
export function useTextScale(): TextScale {
  const { fontScale } = useWindowDimensions();
  return { fontScale, isEnlarged: fontScale >= ENLARGED_TEXT_SCALE, isLarge: fontScale >= LARGE_TEXT_SCALE };
}

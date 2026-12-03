import type { TextStyle } from 'react-native';
import { fontFamily } from './fonts';

export type TypographyVariant =
  | 'largeTitle'
  | 'title'
  | 'headline'
  | 'body'
  | 'callout'
  | 'caption'
  | 'overline'
  | 'countdown';

export const typography: Record<TypographyVariant, TextStyle> = {
  largeTitle: { fontFamily: fontFamily.extrabold, fontSize: 34, lineHeight: 41 },
  title: { fontFamily: fontFamily.bold, fontSize: 22, lineHeight: 28 },
  headline: { fontFamily: fontFamily.bold, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 22 },
  callout: { fontFamily: fontFamily.semibold, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: fontFamily.semibold, fontSize: 12, lineHeight: 16 },
  overline: {
    fontFamily: fontFamily.extrabold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  countdown: {
    fontFamily: fontFamily.extrabold,
    fontSize: 34,
    lineHeight: 41,
    fontVariant: ['tabular-nums'],
  },
};

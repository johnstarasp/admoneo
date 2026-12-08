import { scaledSize, TEXT_SCALE_CAPS } from '@/theme/useTextScale';

import { ANDROID_HEADER_TITLE_SIZE, IOS_HEADER_TITLE_SIZE } from './constants';

/**
 * Native header titles stay at their default size whatever the text size; grow them like a title (capped).
 * Untouched at the default size. iOS takes points; Android applies the size in sp (it multiplies by the
 * font scale itself), so it gets the target divided by the scale.
 */
export const headerTitleStyleFor = (os: string, fontScale: number): { fontSize: number } | undefined =>
  os === 'ios'
    ? { fontSize: scaledSize(IOS_HEADER_TITLE_SIZE, fontScale, TEXT_SCALE_CAPS.title) }
    : os === 'android' && fontScale > 1
      ? { fontSize: Math.round(scaledSize(ANDROID_HEADER_TITLE_SIZE, fontScale, TEXT_SCALE_CAPS.title) / fontScale) }
      : undefined;

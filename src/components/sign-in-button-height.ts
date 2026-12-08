import { scaledSize } from '@/theme/useTextScale';

import { SIGN_IN_BUTTON_HEIGHT, SIGN_IN_BUTTON_SCALE_CAP } from './constants';

/**
 * One height for the Apple and Google sign-in buttons, 44 × min(fontScale, 1.6). Apple's native button scales
 * its title with its height, not with Dynamic Type, so both follow this shared value and stay the same size.
 */
export function signInButtonHeight(fontScale: number): number {
  return scaledSize(SIGN_IN_BUTTON_HEIGHT, fontScale, SIGN_IN_BUTTON_SCALE_CAP);
}

import { Easing } from 'react-native-reanimated';

import { motion } from '@/theme';

/** A bottom sheet's panel slides up into place, easing out. */
export const SHEET_SLIDE_IN = { duration: motion.normal, easing: Easing.out(Easing.cubic) };
/** It slides down out of sight (and the dim fades with it), easing in. */
export const SHEET_SLIDE_OUT = { duration: motion.normal, easing: Easing.in(Easing.cubic) };
/** With Reduce Motion it fades in and out in place instead. */
export const SHEET_FADE = { duration: motion.fast };

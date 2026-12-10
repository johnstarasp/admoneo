import { Easing } from 'react-native-reanimated';

import { motion } from '@/theme';

/** A prompt dialog's card fades and grows in, easing out. */
export const DIALOG_IN = { duration: motion.fast, easing: Easing.out(Easing.cubic) };
/** It fades out (with the dim). */
export const DIALOG_OUT = { duration: motion.fast };
/** With Reduce Motion it goes at once. */
export const DIALOG_PLAIN = { duration: 0 };

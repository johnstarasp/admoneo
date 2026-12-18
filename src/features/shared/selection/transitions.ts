import { FadeInDown, FadeOut, ReduceMotion, SlideInDown, SlideOutDown } from 'react-native-reanimated';

import { motion } from '@/theme';

/** The selection bar slides up from the bottom (no motion under Reduce Motion). */
export const BAR_ENTER = SlideInDown.duration(motion.normal).reduceMotion(ReduceMotion.System);
export const BAR_EXIT = SlideOutDown.duration(motion.fast).reduceMotion(ReduceMotion.System);
/** The Undo bar fades in rising a little. */
export const UNDO_ENTER = FadeInDown.duration(motion.normal).reduceMotion(ReduceMotion.System);
export const UNDO_EXIT = FadeOut.duration(motion.fast).reduceMotion(ReduceMotion.System);

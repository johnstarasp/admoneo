import { useCallback } from 'react';
import { useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { CHECK_DRAW_EASING, CHECK_DRAW_MS, CHECK_PATH_LENGTH } from './constants';

/**
 * A check that draws itself: `progress` 0 (hidden) → 1 (drawn), and the path's animated dash offset for
 * AnimatedCheck. With Reduce Motion `draw` shows it drawn at once.
 */
export const useCheckDraw = () => {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_PATH_LENGTH * (1 - progress.get()) }));

  const draw = useCallback(
    (delay = 0) => {
      if (reduceMotion) {
        progress.set(1);
        return;
      }
      progress.set(0);
      const timing = withTiming(1, { duration: CHECK_DRAW_MS, easing: CHECK_DRAW_EASING });
      progress.set(delay > 0 ? withDelay(delay, timing) : timing);
    },
    [reduceMotion, progress],
  );
  const reset = useCallback(() => progress.set(0), [progress]);

  return { progress, checkProps, draw, reset };
};

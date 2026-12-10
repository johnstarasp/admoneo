import { useEffect } from 'react';
import {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { FLOAT_BREATHE_SCALE, FLOAT_DISTANCE, FLOAT_EASING, FLOAT_HALF_CYCLE_MS } from './constants';

/**
 * A slow float-and-breathe loop for an empty state's illustration, only while `active` (the screen is focused and
 * the empty state shows). It stops, back at rest, otherwise and with Reduce Motion.
 */
export const useIdleFloat = (active: boolean) => {
  const reduceMotion = useReducedMotion();
  const t = useSharedValue(0);
  const running = active && !reduceMotion;

  useEffect(() => {
    if (!running) {
      cancelAnimation(t);
      t.set(0);
      return;
    }
    t.set(withRepeat(withTiming(1, { duration: FLOAT_HALF_CYCLE_MS, easing: FLOAT_EASING }), -1, true));
    return () => {
      cancelAnimation(t);
      t.set(0);
    };
  }, [running, t]);

  return useAnimatedStyle(() => ({
    transform: [{ translateY: -FLOAT_DISTANCE * t.get() }, { scale: 1 + (FLOAT_BREATHE_SCALE - 1) * t.get() }],
  }));
};

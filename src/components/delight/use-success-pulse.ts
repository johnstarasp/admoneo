import { useEffect, useRef } from 'react';
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '@/theme';

import { PULSE_MS, PULSE_SCALE } from './constants';

/**
 * A short grow-and-settle pulse each time `pulseKey` changes to a new non-zero value (never on mount). Nothing
 * moves with Reduce Motion.
 */
export const useSuccessPulse = (pulseKey: number) => {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const seen = useRef(pulseKey);

  useEffect(() => {
    if (pulseKey === seen.current) return;
    seen.current = pulseKey;
    if (pulseKey === 0 || reduceMotion) return;
    scale.set(withSequence(withTiming(PULSE_SCALE, { duration: PULSE_MS }), withSpring(1, motion.spring)));
  }, [pulseKey, reduceMotion, scale]);

  return useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
};

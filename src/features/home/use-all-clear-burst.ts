import { useEffect, useMemo, useRef, useState } from 'react';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { CONFETTI_COLOR_ROLES } from '@/components/delight/constants';
import { useCheckDraw } from '@/components/delight/use-check-draw';
import { useConfetti } from '@/components/delight/use-confetti';
import { motion, useTheme } from '@/theme';

import {
  ALL_CLEAR_BADGE_FROM,
  ALL_CLEAR_CHECK_DELAY_MS,
  ALL_CLEAR_FADE_MS,
  ALL_CLEAR_MS,
} from './components/constants';

/**
 * The All clear celebration, played each time `runKey` goes up: the badge pops in, its check draws itself and a
 * burst of confetti in the app's colours flies out, for ALL_CLEAR_MS; then it fades and goes. With Reduce Motion the
 * badge and its check just appear, with no confetti, and go.
 */
export const useAllClearBurst = (runKey: number) => {
  const reduceMotion = useReducedMotion();
  const { colors } = useTheme();
  const confettiColors = useMemo(() => CONFETTI_COLOR_ROLES.map((role) => colors[role]), [colors]);
  const { progress, pieces, burst, stop } = useConfetti(confettiColors);
  const { checkProps, draw, reset } = useCheckDraw();
  const badge = useSharedValue(0);
  // Shown from the moment the key goes up until its run ends (never for the key it mounted with).
  const [endedKey, setEndedKey] = useState(runKey);
  const visible = runKey !== 0 && runKey !== endedKey;
  const seen = useRef(runKey);

  useEffect(() => {
    if (runKey === seen.current) return;
    seen.current = runKey;
    if (runKey === 0) return;
    if (reduceMotion) {
      badge.set(1);
      draw();
    } else {
      badge.set(0);
      badge.set(withSpring(1, motion.spring));
      draw(ALL_CLEAR_CHECK_DELAY_MS);
      burst();
    }
    const fade = setTimeout(
      () => badge.set(reduceMotion ? 0 : withTiming(0, { duration: ALL_CLEAR_FADE_MS })),
      ALL_CLEAR_MS - ALL_CLEAR_FADE_MS,
    );
    const end = setTimeout(() => {
      setEndedKey(runKey);
      stop();
      reset();
    }, ALL_CLEAR_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(end);
    };
    // Only a new run key starts (and times) a run; a later change of the others must not cut it short.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey]);

  const badgeStyle = useAnimatedStyle(() => {
    const b = badge.get();
    return { opacity: Math.min(1, b), transform: [{ scale: ALL_CLEAR_BADGE_FROM + (1 - ALL_CLEAR_BADGE_FROM) * b }] };
  });

  return { visible, badgeStyle, checkProps, pieces, progress, showConfetti: !reduceMotion };
};

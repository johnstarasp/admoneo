import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import {
  CHECK_POP_SCALE,
  COMPLETE_COMMIT_MS,
  ROW_ARRIVE_DELAY_MS,
  ROW_ARRIVE_MS,
  ROW_LEAVE_MS,
  ROW_LEAVE_SCALE,
  CHECK_DRAW_MS,
} from '@/components/delight/constants';
import { useCheckDraw } from '@/components/delight/use-check-draw';
import { motion } from '@/theme';

type Pending<S> = { timer: ReturnType<typeof setTimeout>; commit: () => void; source: S };

type Options<S> = {
  /** The occurrence shown: a list may recycle the row for another one. */
  occId: string;
  isDone: boolean;
  /** Changes the data (and plays the success haptic). Called once per completion. */
  onCommit: (source: S) => void;
};

/**
 * Completing with a check: the circle pops and fills, the check draws itself, the row fades and shrinks a little,
 * and the data changes COMPLETE_COMMIT_MS after the tap (≤ 300 ms). Then the row fades back in at its new place.
 *
 * No tap is lost: a second tap while one completes is ignored, and a row that is recycled for another occurrence or
 * unmounted completes at once. With Reduce Motion the data changes at once and nothing moves.
 */
export const useCompleteWithCheck = <S>({ occId, isDone, onCommit }: Options<S>) => {
  const reduceMotion = useReducedMotion();
  const { progress, checkProps, draw, reset } = useCheckDraw();
  const pop = useSharedValue(1);
  const leave = useSharedValue(0);
  const [checking, setChecking] = useState(false);
  const pending = useRef<Pending<S> | null>(null);

  // Another occurrence in this (recycled) row starts fresh.
  const [shownId, setShownId] = useState(occId);
  if (shownId !== occId) {
    setShownId(occId);
    setChecking(false);
  }

  const flush = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    clearTimeout(p.timer);
    p.commit();
  }, []);

  useLayoutEffect(
    () => () => {
      // Leaving this occurrence (recycled or unmounted): finish its completion now, and reset the look.
      flush();
      leave.set(0);
      pop.set(1);
      reset();
    },
    [occId, flush, leave, pop, reset],
  );

  const complete = useCallback(
    (source: S) => {
      if (isDone || pending.current) return;
      if (reduceMotion) {
        onCommit(source);
        return;
      }
      setChecking(true);
      pop.set(withSequence(withTiming(CHECK_POP_SCALE, { duration: motion.fast }), withSpring(1, motion.spring)));
      draw();
      leave.set(withDelay(CHECK_DRAW_MS, withTiming(1, { duration: ROW_LEAVE_MS })));
      const commit = () => {
        onCommit(source);
        // The row is faded out now: drop the drawn check and let the row fade back in once the list has moved it.
        setChecking(false);
        reset();
        leave.set(withDelay(ROW_ARRIVE_DELAY_MS, withTiming(0, { duration: ROW_ARRIVE_MS })));
      };
      pending.current = { timer: setTimeout(flush, COMPLETE_COMMIT_MS), commit, source };
    },
    [isDone, reduceMotion, onCommit, pop, draw, leave, reset, flush],
  );

  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  // The fill grows from the centre in the first part of the draw.
  const fillStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return { opacity: p > 0 ? 1 : 0, transform: [{ scale: interpolate(p, [0, 0.4, 1], [0.3, 1, 1], 'clamp') }] };
  });
  const rowStyle = useAnimatedStyle(() => {
    const l = leave.get();
    return { opacity: 1 - l, transform: [{ scale: 1 - (1 - ROW_LEAVE_SCALE) * l }] };
  });

  return { complete, checking, checkProps, circleStyle, fillStyle, rowStyle };
};

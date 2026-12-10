import { useCallback, useMemo } from 'react';
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated';

import { makeConfettiPieces } from './confetti';
import { CONFETTI_COUNT, CONFETTI_MS } from './constants';

/**
 * A confetti burst: the pieces (made once per colour set) and one shared `progress` 0 → 1 they all fly on, so a
 * burst is a single UI-thread animation. `burst` (re)starts it; `stop` hides the pieces.
 */
export const useConfetti = (colors: readonly string[]) => {
  const progress = useSharedValue(0);
  const pieces = useMemo(() => makeConfettiPieces(CONFETTI_COUNT, colors, Math.random), [colors]);
  const burst = useCallback(() => {
    progress.set(0);
    progress.set(withTiming(1, { duration: CONFETTI_MS, easing: Easing.linear }));
  }, [progress]);
  const stop = useCallback(() => progress.set(0), [progress]);
  return { progress, pieces, burst, stop };
};

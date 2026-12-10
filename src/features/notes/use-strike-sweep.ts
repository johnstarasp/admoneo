import { useEffect, useState } from 'react';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { STRIKE_SWEEP_MS, TICK_FADE_FROM, TICK_FADE_MS } from './constants';

/**
 * A just-ticked item (`animate`, read when the row mounts in the done group): a line sweeps across its text while the
 * row fades in gently; then `sweeping` turns false and the text's own strike-through takes over. With Reduce Motion
 * (or an item that was already done) it is simply struck through.
 */
export const useStrikeSweep = (animate: boolean) => {
  const reduceMotion = useReducedMotion();
  const play = animate && !reduceMotion;
  // Read at mount only: the row plays once, when it lands in the done group.
  const [sweeping, setSweeping] = useState(play);
  const sweep = useSharedValue(play ? 0 : 1);
  const fade = useSharedValue(play ? TICK_FADE_FROM : 1);

  useEffect(() => {
    if (!sweeping) return;
    sweep.set(withTiming(1, { duration: STRIKE_SWEEP_MS }));
    fade.set(withTiming(1, { duration: TICK_FADE_MS }));
    const end = setTimeout(() => setSweeping(false), STRIKE_SWEEP_MS);
    return () => clearTimeout(end);
    // Starts once, at mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const strikeStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: sweep.get() }] }));
  const rowStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));
  return { sweeping, strikeStyle, rowStyle };
};

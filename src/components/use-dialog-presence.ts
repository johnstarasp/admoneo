import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { DIALOG_IN, DIALOG_OUT, DIALOG_PLAIN } from './dialog-motion';

/**
 * How a prompt dialog comes and goes. The dim is there the moment it opens; the card fades in from a slightly smaller
 * size. Closing fades both, and keeps the modal up until they are gone. With Reduce Motion it shows and goes plainly.
 *
 * `card` is the card's progress (0 hidden, 1 shown: its opacity, and its growth from DIALOG_START_SCALE), `scrim` the
 * dim's opacity. `mounted`: whether the modal is up. Android has no modal dismiss event, so `onDismiss` is called here
 * once the dialog has gone; on iOS the modal reports it.
 */
export const useDialogPresence = (visible: boolean, onDismiss?: () => void) => {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);

  const card = useSharedValue(reduceMotion ? 1 : 0);
  const scrim = useSharedValue(1);
  const open = useRef(false);
  const onDismissRef = useRef(onDismiss);
  useLayoutEffect(() => {
    onDismissRef.current = onDismiss;
  });

  const gone = useCallback(() => {
    setMounted(false);
    if (Platform.OS !== 'ios') onDismissRef.current?.();
  }, []);

  useLayoutEffect(() => {
    if (visible) {
      open.current = true;
      if (reduceMotion) {
        scrim.set(1);
        card.set(1);
      } else {
        scrim.set(1);
        card.set(0);
        card.set(withTiming(1, DIALOG_IN));
      }
      return;
    }
    if (!open.current) return;
    open.current = false;
    const finish = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(gone);
    };
    // With Reduce Motion it goes at once (a zero-length timing still reports when it is done).
    const out = reduceMotion ? DIALOG_PLAIN : DIALOG_OUT;
    card.set(withTiming(0, out));
    scrim.set(withTiming(0, out, finish));
    // Only an open or a close starts an animation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  return { mounted, card, scrim };
};

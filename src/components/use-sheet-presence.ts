import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { SHEET_FADE, SHEET_SLIDE_IN, SHEET_SLIDE_OUT } from './sheet-motion';

/**
 * How a bottom sheet comes and goes. The dim covers the whole screen the moment it opens (the modal itself does not
 * animate); only the panel slides up from below, once its height is known. Closing slides the panel down and fades
 * the dim with it, and keeps the modal up until both are gone. With Reduce Motion the panel fades in and out in place.
 *
 * `enter` is how far the panel sits below its resting place, `fade` its opacity, `scrim` the dim's opacity. `mounted`
 * is whether the modal is up: from the moment `visible` turns on until the close has finished. Android has no modal
 * dismiss event, so `onDismiss` is called here once the sheet has gone; on iOS the modal reports it.
 */
export const useSheetPresence = (visible: boolean, onDismiss?: () => void) => {
  const reduceMotion = useReducedMotion();
  const { height: screenHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  // Up from the first render that asks for it, so the dim never misses a frame.
  if (visible && !mounted) setMounted(true);

  const enter = useSharedValue(screenHeight);
  const fade = useSharedValue(1);
  const scrim = useSharedValue(1);
  const panelHeight = useSharedValue(0);
  /** Opened, and the panel's height is not known yet: its first layout starts the slide. */
  const awaitingLayout = useRef(false);
  /** Whether it has opened since it last went: a sheet that starts closed has nothing to close. */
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
      scrim.set(1);
      if (reduceMotion) {
        enter.set(0);
        fade.set(0);
        fade.set(withTiming(1, SHEET_FADE));
      } else if (panelHeight.get() > 0) {
        // Reopened before it had gone: slide back up from where it is.
        fade.set(1);
        enter.set(withTiming(0, SHEET_SLIDE_IN));
      } else {
        fade.set(1);
        enter.set(screenHeight);
        awaitingLayout.current = true;
      }
      return;
    }
    awaitingLayout.current = false;
    if (!open.current) return;
    open.current = false;
    const finish = (finished?: boolean) => {
      'worklet';
      if (!finished) return;
      panelHeight.set(0);
      scheduleOnRN(gone);
    };
    if (reduceMotion) {
      fade.set(withTiming(0, SHEET_FADE));
      scrim.set(withTiming(0, SHEET_FADE, finish));
    } else {
      enter.set(withTiming(panelHeight.get() || screenHeight, SHEET_SLIDE_OUT));
      scrim.set(withTiming(0, SHEET_SLIDE_OUT, finish));
    }
    // Only an open or a close starts an animation; a new screen height or motion setting waits for the next one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const onPanelLayout = useCallback(
    (height: number) => {
      panelHeight.set(height);
      if (!awaitingLayout.current) return;
      awaitingLayout.current = false;
      enter.set(height);
      enter.set(withTiming(0, SHEET_SLIDE_IN));
    },
    [enter, panelHeight],
  );

  return { mounted, enter, fade, scrim, onPanelLayout };
};

export type SheetPresence = ReturnType<typeof useSheetPresence>;
